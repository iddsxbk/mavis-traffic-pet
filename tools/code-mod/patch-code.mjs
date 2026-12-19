#!/usr/bin/env node
/**
 * MiniMax Code 补丁器 —— 给 app.asar 装一个「插件浮动面板」扩展点。
 *
 * 原理：asar 的文件头是一段 JSON，条目里的 offset 是相对数据区的偏移量。
 * 所以可以在数据区后面追加新文件、重写文件头并把原数据区整体后移，
 * 所有旧偏移量依然有效 —— 不需要解开 40 万个文件的整包重打。
 *
 * 安全底线（v1.16.0 起）：
 *   1) 文件头与数据区必须来自同一个文件 —— 绝不混用不同包的头和数据区。
 *      （v1.15 那次事故就是基线用了干净备份、数据却读当前包，
 *        两边 dataStart 不同导致整个数据区平移，全包 SHA256 失效、入口被截断。）
 *   2) 打包产物必须通过「全量 SHA256 + 结构」双重校验，才允许被安装。
 *   3) 校验不过就把产物改名归档，绝不留下能被 install 的半成品。
 *   4) 安装前校验一次，安装后再校验一次；任何一次不过立即回滚。
 *
 * 用法：
 *   node patch-code.mjs precheck  # 体检：当前包/备份/基线 全量校验（不用退出 Code）
 *   node patch-code.mjs build     # 生成 app.asar.patched 并全量自检
 *   node patch-code.mjs install   # 备份原包并替换（需要先退出 Code）
 *   node patch-code.mjs restore   # 回滚到最近的备份
 *   node patch-code.mjs verify    # 全量校验当前 app.asar
 *   node patch-code.mjs status    # 看当前状态
 *
 * 环境变量：
 *   MINIMAX_CODE_RESOURCES=<resources 目录>      等价于 --resources=
 *   MINIMAX_CODE_EXE=<MiniMax Code.exe 完整路径>   从它反推 resources 目录
 *   MINIMAX_CODE_FORCE_APPLY=1                   跳过「等待 Code 退出」（包被占用时会干净失败）
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import vm from 'node:vm';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const RES_OVERRIDE = (process.argv.slice(2).filter((a) => a.indexOf('--resources=') === 0).map((a) => a.slice('--resources='.length))[0]) || process.env.MINIMAX_CODE_RESOURCES || '';

/**
 * 从运行中的 Code 主进程反推安装目录，兼容任意自定义安装位置。
 * 只认主进程（命令行里没有 --type= 的那个），排除 GPU / 渲染 / 崩溃处理等子进程。
 */
/** 找 powershell.exe 的绝对路径：PATH 被裁剪时（精简启动器/服务环境）也能调得动。 */
function powershellPath() {
  const root = process.env.SystemRoot || 'C:\\Windows';
  const cands = [
    path.join(root, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
    'powershell.exe'
  ];
  for (const c of cands) {
    try { if (fs.existsSync(c)) { return c; } } catch (e) { }
  }
  return 'powershell';
}

function detectResourcesFromRunningApp() {
  if (process.platform !== 'win32') { return ''; }
  try {
    const ps = "Get-CimInstance Win32_Process | Where-Object { $_.Name -like 'MiniMax Code*' -and $_.CommandLine -notlike '*--type=*' } | Select-Object -First 1 -ExpandProperty ExecutablePath";
    const exe = String(execFileSync(powershellPath(), ['-NoProfile', '-NonInteractive', '-Command', ps],
      { encoding: 'utf8', timeout: 20000, windowsHide: true })).trim();
    if (!exe) { return ''; }
    const dir = path.join(path.dirname(exe), 'resources');
    return fs.existsSync(path.join(dir, 'app.asar')) ? dir : '';
  } catch (e) { return ''; }
}

/** 候选安装目录：按平台猜；找不到就用 --resources / 环境变量手动指定。 */
function candidateResources() {
  const home = os.homedir();
  const out = [];
  if (RES_OVERRIDE) { return [RES_OVERRIDE]; }   // 手动指定时只用它，不回退
  // 运行中的宿主最准：直接从主进程可执行文件反推 resources
  const live = detectResourcesFromRunningApp();
  if (live) { out.unshift(live); }
  // 也可以用环境变量直接给宿主可执行文件
  const envExe = process.env.MINIMAX_CODE_EXE || '';
  if (envExe) { out.unshift(path.join(path.dirname(envExe), 'resources')); }
  if (process.platform === 'win32') {
    const local = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
    const pf = process.env.ProgramFiles || '';
    const pfx = process.env['ProgramFiles(x86)'] || '';
    out.push(path.join(local, 'Programs', 'MiniMax Code', 'resources'));
    out.push(path.join(local, 'Programs', 'minimax-code', 'resources'));
    if (pf) { out.push(path.join(pf, 'MiniMax Code', 'resources')); }
    if (pfx) { out.push(path.join(pfx, 'MiniMax Code', 'resources')); }
  } else if (process.platform === 'darwin') {
    out.push('/Applications/MiniMax Code.app/Contents/Resources');
    out.push(path.join(home, 'Applications', 'MiniMax Code.app', 'Contents', 'Resources'));
  } else {
    out.push('/opt/MiniMax Code/resources');
    out.push('/opt/minimax-code/resources');
    out.push('/usr/lib/minimax-code/resources');
    out.push('/app/resources');
    out.push(path.join(home, '.local', 'share', 'minimax-code', 'resources'));
  }
  return out;
}

/** 宿主可执行文件（用来重启 Code）。 */
function detectAppImage(resDir) {
  if (!resDir) { return ''; }
  const base = path.dirname(resDir);
  let cands;
  if (process.platform === 'win32') {
    cands = [path.join(base, 'MiniMax Code.exe'), path.join(base, 'minimax-code.exe')];
  } else if (process.platform === 'darwin') {
    cands = [path.join(base, 'MacOS', 'MiniMax Code'), path.join(base, 'MacOS', 'minimax-code')];
  } else {
    cands = [path.join(base, 'minimax-code'), path.join(base, 'MiniMax Code')];
  }
  for (const c of cands) { try { if (fs.existsSync(c)) { return c; } } catch (e) { } }
  return cands[0];
}

const RES_CANDIDATES = candidateResources();
let RES = '';
for (const c of RES_CANDIDATES) {
  try { if (fs.existsSync(path.join(c, 'app.asar'))) { RES = c; break; } } catch (e) { }
}
if (!RES) { RES = RES_OVERRIDE || ''; }
const ASAR = path.join(RES, 'app.asar');
const PATCHED = path.join(RES, 'app.asar.patched');
const PATCHED_TMP = path.join(RES, 'app.asar.patched.building');
const MODULE_SRC = path.join(HERE, 'module', 'plugin-dock.js');
const TARGET_DIR = 'dist/main/modules/plugin-dock';
const TARGET_PATH = TARGET_DIR + '/index.js';
const FALLBACK_ENTRY_PATH = 'dist/main/index.js';
const APP_IMAGE = process.platform === 'win32' ? 'MiniMax Code.exe' : 'MiniMax Code';
const APP_EXE = detectAppImage(RES);
const PLUGIN_ROOT = path.resolve(HERE, '..', '..');

const LOG_FILE = path.join(HERE, 'install.log');

function say(msg) {
  console.log(msg);
  try {
    fs.appendFileSync(LOG_FILE, new Date().toISOString() + ' ' + msg + String.fromCharCode(10), 'utf8');
  } catch (e) { /* 日志写不了也不影响主流程 */ }
}

/** 找不到宿主安装目录时给出可操作的提示，而不是抛一堆路径异常。 */
function requireApp() {
  if (RES && fs.existsSync(ASAR)) { return true; }
  say('找不到 MiniMax Code 的安装目录（resources/app.asar）。');
  say('已尝试：');
  for (const c of RES_CANDIDATES) { say('  ' + c); }
  say('');
  say('如果你的安装位置不在上面，手动指定：');
  say('  node patch-code.mjs <命令> --resources="<resources 目录>"');
  say('  或设置环境变量 MINIMAX_CODE_RESOURCES="<resources 目录>"');
  process.exit(2);
}

function readHeader(file) {
  const fd = fs.openSync(file, 'r');
  const head = Buffer.alloc(16);
  fs.readSync(fd, head, 0, 16, 0);
  const headerPickleSize = head.readUInt32LE(4);
  const stringLen = head.readUInt32LE(12);
  const hb = Buffer.alloc(headerPickleSize);
  fs.readSync(fd, hb, 0, headerPickleSize, 8);
  const json = hb.slice(8, 8 + stringLen).toString('utf8');
  fs.closeSync(fd);
  return { header: JSON.parse(json), headerPickleSize: headerPickleSize, stringLen: stringLen, dataStart: 8 + headerPickleSize };
}

function getEntry(root, rel) {
  const parts = rel.split('/');
  let node = root;
  for (const seg of parts) {
    if (!node || !node.files || !node.files[seg]) { return null; }
    node = node.files[seg];
  }
  return node;
}

function setFileEntry(root, rel, entry) {
  const parts = rel.split('/');
  let node = root;
  for (let i = 0; i < parts.length - 1; i++) {
    const seg = parts[i];
    if (!node.files) { node.files = {}; }
    if (!node.files[seg]) { node.files[seg] = { files: {} }; }
    node = node.files[seg];
  }
  if (!node.files) { node.files = {}; }
  node.files[parts[parts.length - 1]] = entry;
}

/**
 * 找出宿主真正会执行的入口。
 * 3.1.27 起主进程入口从 dist/main/index.js 搬到了 dist/main/bundle/index.cjs，
 * 钩子挂错文件 = 补丁装了但代码永远不执行，所以这里以 package.json 的 main 为准。
 */
function resolveEntryPaths(file, header, dataStart) {
  const paths = [];
  let main = '';
  try {
    const pkgNode = getEntry(header, 'package.json');
    if (pkgNode && !pkgNode.unpacked) {
      const j = JSON.parse(readSlice(file, dataStart, pkgNode).toString('utf8'));
      if (typeof j.main === 'string') { main = j.main.replace(/^\.\//, '').replace(/\\/g, '/'); }
    }
  } catch (e) { /* package.json 读不出来就退回默认入口 */ }
  if (main && getEntry(header, main)) { paths.push(main); }
  if (getEntry(header, FALLBACK_ENTRY_PATH) && paths.indexOf(FALLBACK_ENTRY_PATH) < 0) { paths.push(FALLBACK_ENTRY_PATH); }
  return paths;
}

/** 入口文件里 require 新模块用的相对路径（入口换了，相对路径跟着变）。 */
function requireLineFor(entryPath) {
  const i = entryPath.lastIndexOf('/');
  const dir = i >= 0 ? entryPath.slice(0, i) : '.';
  let rel = path.posix.relative(dir, TARGET_DIR);
  if (!rel.startsWith('.')) { rel = './' + rel; }
  return 'require("' + rel + '");';
}

function listFiles(root, prefix, out) {
  out = out || [];
  prefix = prefix || '';
  if (!root || !root.files) { return out; }
  for (const name of Object.keys(root.files)) {
    const node = root.files[name];
    const rel = prefix ? prefix + '/' + name : name;
    if (node.files) { listFiles(node, rel, out); } else { out.push({ rel: rel, node: node }); }
  }
  return out;
}

function readSlice(file, dataStart, node) {
  const fd = fs.openSync(file, 'r');
  const buf = Buffer.alloc(node.size);
  fs.readSync(fd, buf, 0, node.size, dataStart + Number(node.offset));
  fs.closeSync(fd);
  return buf;
}

function integrityFor(buffer) {
  const hash = crypto.createHash('sha256').update(buffer).digest('hex');
  const blockSize = 4194304;
  const blocks = [];
  for (let off = 0; off < buffer.length; off += blockSize) {
    const end = Math.min(buffer.length, off + blockSize);
    blocks.push(crypto.createHash('sha256').update(buffer.slice(off, end)).digest('hex'));
  }
  if (blocks.length === 0) { blocks.push(hash); }
  return { algorithm: 'SHA256', hash: hash, blockSize: blockSize, blocks: blocks };
}

/** 文件内容是否与 asar 头里记录的 integrity 一致。 */
function integrityMatches(buf, integrity) {
  if (!integrity) { return true; }
  const alg = String(integrity.algorithm || 'SHA256').toUpperCase();
  if (alg !== 'SHA256') { return true; }
  const whole = crypto.createHash('sha256').update(buf).digest('hex');
  const want = String(integrity.hash || '');
  if (want && want !== whole) { return false; }
  const blocks = integrity.blocks;
  if (Array.isArray(blocks) && blocks.length) {
    const bs = Number(integrity.blockSize || 4194304);
    for (let i = 0; i < blocks.length; i++) {
      const part = buf.subarray(i * bs, Math.min((i + 1) * bs, buf.length));
      if (crypto.createHash('sha256').update(part).digest('hex') !== String(blocks[i])) { return false; }
    }
  }
  return true;
}

function isAppRunning() {
  if (process.env.MINIMAX_CODE_FORCE_APPLY === '1') { return false; }
  try {
    if (process.platform === 'win32') {
      const ps = 'Get-CimInstance Win32_Process | Where-Object { $_.ProcessId -ne ' + process.pid +
        " -and $_.Name -like 'MiniMax Code*' -and $_.CommandLine -notlike '*--type=*' }" +
        ' | Select-Object -First 1 -ExpandProperty ProcessId';
      const out = execFileSync(powershellPath(), ['-NoProfile', '-NonInteractive', '-Command', ps],
        { encoding: 'utf8', timeout: 20000, windowsHide: true });
      return String(out).trim().length > 0;
    }
    const out = execFileSync('pgrep', ['-if', 'minimax.?code'], { encoding: 'utf8', timeout: 8000 });
    return String(out).trim().length > 0;
  } catch (e) {
    try {
      const out = execFileSync('tasklist', ['/FI', 'IMAGENAME eq ' + APP_IMAGE, '/NH'], { encoding: 'utf8', timeout: 8000, windowsHide: true });
      return out.toLowerCase().indexOf('minimax code.exe') >= 0;
    } catch (e2) { return false; }
  }
}

function buildHeaderBuffer(header) {
  const json = JSON.stringify(header);
  const bytes = Buffer.from(json, 'utf8');
  const pad = (4 - (bytes.length % 4)) % 4;
  const padded = Buffer.concat([bytes, Buffer.alloc(pad)]);
  const innerPayload = 4 + padded.length;
  const headerPickleSize = 4 + innerPayload;
  const prefix = Buffer.alloc(16);
  prefix.writeUInt32LE(4, 0);
  prefix.writeUInt32LE(headerPickleSize, 4);
  prefix.writeUInt32LE(innerPayload, 8);
  prefix.writeUInt32LE(bytes.length, 12);
  return { buffer: Buffer.concat([prefix, padded]), dataStart: 8 + headerPickleSize };
}

/**
 * 全包校验：偏移边界 + 每个文件内容 SHA256（对照 asar 头里的 integrity）+ 结构检查。
 * full=false 时只查偏移与结构，用来快速体检。
 */
function verifyPackage(file, opts) {
  opts = opts || {};
  const full = opts.full !== false;
  const problems = [];
  let info;
  try { info = readHeader(file); } catch (e) { return { ok: false, problems: ['文件头读不出来: ' + e.message], files: 0, checked: 0, skipped: 0, bad: 0, fileSize: 0, dataStart: 0, hasModule: false, hasRequire: false, moduleBytes: 0 }; }
  const stat = fs.statSync(file);
  const dataLen = stat.size - info.dataStart;
  const all = listFiles(info.header);
  const fd = fs.openSync(file, 'r');
  let checked = 0;
  let skipped = 0;
  let bad = 0;
  const badList = [];
  try {
    for (const item of all) {
      if (item.node.unpacked) { skipped++; continue; }
      const size = Number(item.node.size);
      const off = Number(item.node.offset);
      if (!isFinite(off) || off < 0 || !isFinite(size) || size < 0 || off + size > dataLen) {
        bad++;
        if (badList.length < 10) { badList.push(item.rel + ' —— 偏移越界'); }
        continue;
      }
      if (full) {
        const buf = Buffer.alloc(size);
        fs.readSync(fd, buf, 0, size, info.dataStart + off);
        if (!integrityMatches(buf, item.node.integrity)) {
          bad++;
          if (badList.length < 10) { badList.push(item.rel + ' —— SHA256 不符'); }
        }
      }
      checked++;
    }
  } finally {
    fs.closeSync(fd);
  }
  for (const b of badList) { problems.push(b); }
  if (bad > badList.length) { problems.push('……另有 ' + (bad - badList.length) + ' 个文件异常'); }

  const moduleNode = getEntry(info.header, TARGET_PATH);
  const entryPaths = resolveEntryPaths(file, info.header, info.dataStart);
  let moduleSrc = '';
  let entrySrc = '';
  if (moduleNode && !moduleNode.unpacked) {
    try { moduleSrc = readSlice(file, info.dataStart, moduleNode).toString('utf8'); } catch (e) { problems.push('新模块读不出来: ' + e.message); }
  } else if (moduleNode) { problems.push('新模块被标成 unpacked，位置不对'); }
  let hasRequire = false;
  const entryDetail = [];
  for (const ep of entryPaths) {
    const en = getEntry(info.header, ep);
    if (!en || en.unpacked) { continue; }
    let src = '';
    try { src = readSlice(file, info.dataStart, en).toString('utf8'); } catch (e) { problems.push('入口文件读不出来: ' + ep); continue; }
    const ok = src.indexOf(requireLineFor(ep)) >= 0;
    if (ok && !hasRequire) { hasRequire = true; entrySrc = src; }
    entryDetail.push(ep + (ok ? ' [钩子已挂]' : ' [无钩子]'));
  }
  if (moduleNode && !hasRequire) { problems.push('入口缺少 require 钩子：' + (entryDetail.join('、') || '找不到入口文件')); }
  if (moduleNode && entrySrc && entrySrc.length < 40 * 1024 * 1024) {
    try { new vm.Script(entrySrc, { filename: 'entry.js' }); } catch (e) { problems.push('入口文件语法错误: ' + e.message); }
  }
  if (moduleSrc) {
    try { new vm.Script(moduleSrc, { filename: 'plugin-dock.js' }); } catch (e) { problems.push('新模块语法错误: ' + e.message); }
  }
  return {
    ok: problems.length === 0,
    problems: problems,
    hasRequire: hasRequire,
    hasModule: !!moduleNode,
    entryPaths: entryPaths,
    entryDetail: entryDetail,
    moduleBytes: moduleSrc.length,
    files: all.length,
    checked: checked,
    skipped: skipped,
    bad: bad,
    dataStart: info.dataStart,
    fileSize: stat.size
  };
}

/** 这个包是不是已经带补丁。 */
function hasPatch(file) {
  try {
    const info = readHeader(file);
    return !!getEntry(info.header, TARGET_PATH);
  } catch (e) { return false; }
}

function stamp() {
  return new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
}

/**
 * 选基线包：必须是「没打过补丁」且「全量 SHA256 通过」的。
 * v1.15 的事故就是基线与数据源不一致，这次两条都卡死。
 */
function pickBase() {
  const cands = [];
  if (!hasPatch(ASAR)) { cands.push({ file: ASAR, why: '当前包，未打补丁' }); }
  const names = fs.readdirSync(RES).filter((n) => n.startsWith('app.asar.bak-')).sort().reverse();
  for (const n of names) {
    const file = path.join(RES, n);
    if (!hasPatch(file)) { cands.push({ file: file, why: '备份，未打补丁' }); }
  }
  if (!cands.length) { return null; }
  for (const c of cands) {
    say('  候选基线：' + path.basename(c.file) + '（' + c.why + '）');
    const v = verifyPackage(c.file, { full: true });
    if (v.ok) {
      say('    ✓ 完整可用，' + v.checked + ' 个文件 SHA256 全通过');
      return c.file;
    }
    say('    ✗ 不可用：' + (v.problems[0] || '未知问题'));
  }
  return null;
}

async function build() {
  requireApp();
  if (!fs.existsSync(ASAR)) { say('找不到 app.asar：' + ASAR); process.exit(2); }
  if (!fs.existsSync(MODULE_SRC)) { say('找不到新模块源码：' + MODULE_SRC); process.exit(2); }
  say('挑选基线包……');
  const base = pickBase();
  if (!base) { say('找不到干净且完整的基线包，请先 restore。'); process.exit(3); }
  say('');

  const stat = fs.statSync(base);
  const info = readHeader(base);
  const dataLen = stat.size - info.dataStart;
  const entryPaths = resolveEntryPaths(base, info.header, info.dataStart);
  if (!entryPaths.length) { say('基线包里找不到入口文件（package.json 的 main 与 ' + FALLBACK_ENTRY_PATH + ' 都没有）'); process.exit(3); }
  say('入口文件：' + entryPaths.join('、'));

  // 关键：头和数据必须来自同一个文件
  const moduleContent = fs.readFileSync(MODULE_SRC);
  const appended = [];
  for (const ep of entryPaths) {
    const entryNode = getEntry(info.header, ep);
    if (!entryNode || entryNode.unpacked) { continue; }
    const origEntry = readSlice(base, info.dataStart, entryNode).toString('utf8');
    const line = requireLineFor(ep);
    let patchedEntry = origEntry;
    if (patchedEntry.indexOf(line) < 0) {
      patchedEntry = patchedEntry.replace(/\s*$/, '\n\n// plugin-dock: 插件浮动面板扩展点\n' + line + '\n');
    }
    appended.push({ rel: ep, content: Buffer.from(patchedEntry, 'utf8') });
  }
  if (!appended.length) { say('入口文件读不出来，无法打补丁。'); process.exit(3); }
  appended.push({ rel: TARGET_PATH, content: moduleContent });
  let cursor = dataLen;
  for (const item of appended) { item.offset = cursor; cursor += item.content.length; }
  for (const item of appended) {
    setFileEntry(info.header, item.rel, { size: item.content.length, offset: String(item.offset), integrity: integrityFor(item.content) });
  }
  const built = buildHeaderBuffer(info.header);

  say('基线包  : ' + path.basename(base) + '（' + stat.size + ' 字节，数据区 ' + dataLen + ' 字节）');
  say('文件总数: ' + all_count(info.header));
  say('新数据区: ' + built.dataStart + '（原 ' + info.dataStart + '）');
  say('追加文件: ' + appended.map((a) => a.rel + ' ' + a.content.length + 'B').join('、'));
  say('');

  await new Promise((resolve, reject) => {
    const out = fs.createWriteStream(PATCHED_TMP);
    out.on('error', reject);
    out.on('finish', resolve);
    out.write(built.buffer);
    const rs = fs.createReadStream(base, { start: info.dataStart, end: stat.size - 1 });
    rs.on('error', reject);
    rs.on('end', () => {
      for (const item of appended) { out.write(item.content); }
      out.end();
    });
    rs.pipe(out, { end: false });
  });

  say('全量自检（SHA256 + 结构）……');
  const check = verifyPackage(PATCHED_TMP, { full: true });
  say('  核对 ' + check.checked + ' 个文件，跳过 unpacked ' + check.skipped + ' 个，异常 ' + check.bad + ' 个');
  for (const p of check.problems) { say('  ! ' + p); }
  if (!check.ok) {
    const quarantine = path.join(RES, 'app.asar.patched.bad-' + stamp());
    try { fs.renameSync(PATCHED_TMP, quarantine); } catch (e) { }
    say('产物不合格，已隔离到：' + quarantine);
    process.exit(4);
  }
  fs.renameSync(PATCHED_TMP, PATCHED);
  say('  ✓ 通过');
  say('');
  say('已生成：' + PATCHED + '（' + fs.statSync(PATCHED).size + ' 字节）');
}

function all_count(header) { return listFiles(header).length; }

/** 轮询等 Code 退出；用户也可以从托盘手动退出。 */
function waitForExit(timeoutMs) {
  const limit = timeoutMs || 600000;
  const started = Date.now();
  let nextPrint = 0;
  while (Date.now() - started < limit) {
    if (!isAppRunning()) { return true; }
    if (Date.now() >= nextPrint) {
      const left = Math.ceil((limit - (Date.now() - started)) / 1000);
      say('  还在等 MiniMax Code 退出...  剩余 ' + left + ' 秒');
      say('     要从系统托盘图标右键 MiniMax Code -> 退出；只关窗口不算，托盘里还活着就退不掉。');
      nextPrint = Date.now() + 10000;
    }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 3000);
  }
  return false;
}

function relaunch() {
  try {
    if (!APP_EXE || !fs.existsSync(APP_EXE)) { return false; }
    const child = spawn(APP_EXE, [], { detached: true, stdio: 'ignore', windowsHide: false });
    child.unref();
    return true;
  } catch (e) {
    return false;
  }
}

function install() {
  requireApp();
  if (!fs.existsSync(PATCHED)) {
    say('还没有打过包，先跑 build。');
    process.exit(2);
  }
  if (fs.statSync(MODULE_SRC).mtimeMs > fs.statSync(PATCHED).mtimeMs) {
    say('补丁包比模块源码旧，拒绝安装，请先重新跑 build。');
    process.exit(2);
  }
  say('安装前校验补丁包（全量 SHA256）……');
  const check = verifyPackage(PATCHED, { full: true });
  if (!check.ok) {
    say('补丁包校验不通过，拒绝安装：');
    for (const p of check.problems) { say('  ! ' + p); }
    process.exit(4);
  }
  say('  ✓ 通过，' + check.checked + ' 个文件');
  if (isAppRunning()) {
    say('检测到 MiniMax Code 还在运行，正在等待它退出……');
    if (!waitForExit()) {
      say('超时：Code 还在运行 —— 多半是只关掉了窗口，托盘里那个还活着。');
    say('请从系统托盘图标右键 MiniMax Code -> 退出，然后重跑本脚本。');
      process.exit(5);
    }
  }
  const ts = stamp();
  const backup = path.join(RES, 'app.asar.bak-' + ts);
  try {
    fs.renameSync(ASAR, backup);
  } catch (e) {
    say('无法备份原包（文件被占用？）：' + e.message);
    process.exit(6);
  }
  try {
    fs.renameSync(PATCHED, ASAR);
  } catch (e) {
    fs.renameSync(backup, ASAR);
    say('替换失败，已回滚：' + e.message);
    process.exit(7);
  }
  say('补丁已安装。原包备份在：' + backup);
  const post = verifyPackage(ASAR, { full: true });
  if (!post.ok) {
    say('!!! 安装后校验失败，立即回滚 !!!');
    for (const p of post.problems) { say('  ! ' + p); }
    try {
      fs.renameSync(ASAR, path.join(RES, 'app.asar.bad-' + ts));
      fs.renameSync(backup, ASAR);
      say('已回滚到安装前的包：' + backup);
    } catch (e2) {
      say('回滚失败，请手动处理：' + e2.message);
    }
    process.exit(9);
  }
  say('安装后校验通过（' + post.checked + ' 个文件）。');
  say('现在可以启动 MiniMax Code 了。');
}

function newestBackup() {
  const names = fs.readdirSync(RES).filter((n) => n.startsWith('app.asar.bak-'));
  names.sort();
  if (names.length === 0) { return null; }
  const clean = names.filter((n) => !hasPatch(path.join(RES, n)));
  const picked = clean.length ? clean[clean.length - 1] : names[names.length - 1];
  return path.join(RES, picked);
}

function restore() {
  requireApp();
  const backup = newestBackup();
  if (!backup) { say('没有找到备份，无法回滚。'); process.exit(2); }
  say('准备回滚到：' + path.basename(backup));
  say('校验备份包（全量 SHA256）……');
  const v = verifyPackage(backup, { full: true });
  if (!v.ok) {
    say('备份包本身有问题，拒绝回滚：');
    for (const p of v.problems) { say('  ! ' + p); }
    process.exit(4);
  }
  say('  ✓ 通过');
  if (isAppRunning()) {
    say('检测到 MiniMax Code 还在运行，正在等待它退出……');
    if (!waitForExit()) {
      say('超时：Code 还在运行 —— 多半是只关掉了窗口，托盘里那个还活着。');
    say('请从系统托盘图标右键 MiniMax Code -> 退出，然后重跑本脚本。');
      process.exit(5);
    }
  }
  const ts = stamp();
  const keep = path.join(RES, 'app.asar.modded-' + ts);
  fs.renameSync(ASAR, keep);
  fs.renameSync(backup, ASAR);
  say('已回滚到原始 app.asar。带补丁的那份保留在：' + keep);
}

function verify() {
  requireApp();
  const check = verifyPackage(ASAR, { full: true });
  say(check.ok ? '当前 app.asar 全量校验通过。' : '校验发现问题：');
  for (const p of check.problems) { say('  ! ' + p); }
  say('文件总数 ' + check.files + '，核对 ' + check.checked + '，跳过 unpacked ' + check.skipped + '，异常 ' + check.bad);
  say('入口钩子: ' + (check.hasRequire ? '有' : '无') + (check.entryDetail && check.entryDetail.length ? '（' + check.entryDetail.join('、') + '）' : '') + ' / 新模块: ' + (check.hasModule ? check.moduleBytes + ' 字节' : '无'));
}

function status() {
  requireApp();
  say('app.asar        : ' + (fs.existsSync(ASAR) ? fs.statSync(ASAR).size + ' 字节' : '缺失'));
  say('app.asar.patched: ' + (fs.existsSync(PATCHED) ? fs.statSync(PATCHED).size + ' 字节' : '未生成'));
  const backups = fs.readdirSync(RES).filter((n) => n.startsWith('app.asar.bak') || n.startsWith('app.asar.modded'));
  say('备份            : ' + (backups.length ? backups.join(', ') : '无'));
  say('Code 正在运行   : ' + (isAppRunning() ? '是' : '否'));
  try {
    const info = readHeader(ASAR);
    say('当前包带补丁    : ' + (getEntry(info.header, TARGET_PATH) ? '是' : '否'));
  } catch (e) { say('当前包读取失败: ' + e.message); }
}

async function precheck() {
  requireApp();
  say('=== MiniMax Code 补丁器体检 ===');
  say('');
  say('[1] 当前包 ' + ASAR);
  if (!fs.existsSync(ASAR)) { say('  ! 缺失'); process.exit(2); }
  const v = verifyPackage(ASAR, { full: true });
  say('  大小 ' + v.fileSize + ' / 文件 ' + v.files + ' / 已核对 ' + v.checked + ' / unpacked 跳过 ' + v.skipped);
  say('  带补丁：' + (v.hasModule ? '是（模块 ' + v.moduleBytes + ' 字节）' : '否'));
  say('  入口 require 钩子：' + (v.hasRequire ? '有' : '无') + (v.entryDetail && v.entryDetail.length ? '（' + v.entryDetail.join('、') + '）' : ''));
  say('  全量 SHA256：' + (v.ok ? '通过' : '失败'));
  for (const p of v.problems) { say('    ! ' + p); }
  say('');
  say('[2] 目录里的各个包');
  for (const n of fs.readdirSync(RES).filter((n) => n.startsWith('app.asar')).sort()) {
    const f = path.join(RES, n);
    let st;
    try { st = fs.statSync(f); } catch (e) { continue; }
    if (!st.isFile()) { continue; }
    let note;
    try {
      const vv = verifyPackage(f, { full: true });
      note = (vv.ok ? '完整' : '损坏 → ' + vv.problems[0]) + (vv.hasModule ? '，带补丁' : '，原始');
    } catch (e) { note = '读取失败：' + e.message; }
    say('  ' + n + '  ' + st.size + ' 字节  ' + note);
  }
  say('');
  say('[3] 基线判定');
  const base = pickBase();
  say(base ? '  可用基线：' + path.basename(base) + '  → 可以直接跑 build' : '  没有可用基线，先跑 restore');
  say('');
  say('体检结束（无需退出 Code）。');
}

async function apply() {
  try { fs.writeFileSync(LOG_FILE, ''); } catch (e) { }
  say('Mavis 流量桌宠 —— 给 MiniMax Code 装「插件浮动面板」扩展点');
  say('');
  say('[1/4] 生成补丁包（含全量校验）');
  await build();
  say('');
  say('[2/4] 等待 MiniMax Code 退出');
  if (!waitForExit()) {
    say('超时：Code 还在运行 —— 多半是只关掉了窗口，托盘里那个还活着。');
    say('请从系统托盘图标右键 MiniMax Code -> 退出，然后重跑本脚本。');
    process.exit(8);
  }
  say('  已退出。');
  say('');
  say('[3/4] 安装补丁');
  install();
  say('');
  say('[4/4] 重新启动 MiniMax Code');
  if (relaunch()) { say('  已启动。'); } else { say('  自动启动失败，请手动打开 MiniMax Code。'); }
  say('');
  say('搞定。Code 窗口右下角会出现 Mavis 大头，点小齿轮打开挂件设置。');
  say('排障日志：' + path.join(PLUGIN_ROOT, 'plugin-dock.log'));
}

const cmd = process.argv[2] || 'status';
if (cmd === 'build') { await build(); }
else if (cmd === 'apply') { await apply(); }
else if (cmd === 'install') { install(); }
else if (cmd === 'restore') { restore(); }
else if (cmd === 'verify') { verify(); }
else if (cmd === 'status') { status(); }
else if (cmd === 'precheck') { await precheck(); }
else { say('未知命令：' + cmd + '（build / apply / install / restore / verify / status / precheck）'); process.exit(1); }
