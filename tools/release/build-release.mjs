import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const OUT = path.join(ROOT, 'release');
const NL = String.fromCharCode(10);
const BT = String.fromCharCode(96);

const CATEGORY = ['Office', 'Studio', 'Design & Sites', 'Code', 'Business', 'Sales', 'Productivity', 'Science & Healthcare', 'Education', 'Other'];
const MANIFEST_FIELDS = ['$schema', 'schemaVersion', 'name', 'displayName', 'version', 'description', 'author', 'icon', 'darkIcon', 'category', 'exampleQueries', 'apps', 'mcpServers', 'skills', 'hooks', 'hostBindings', 'agents', 'showcase', 'postInstall', 'appearance'];
const NAME_RE = new RegExp('^[a-z][a-z0-9]*([._-][a-z0-9]+)*$');
const SEMVER_RE = new RegExp('^(0|[1-9][0-9]*)[.](0|[1-9][0-9]*)[.](0|[1-9][0-9]*)(-[0-9A-Za-z.-]+)?([+][0-9A-Za-z.-]+)?$');
const ICON_RE = new RegExp('^([A-Za-z0-9._-]+/)*[A-Za-z0-9._-]+[.](png|jpe?g|webp)$');
const SKILL_RE = new RegExp('^skills/[A-Za-z0-9._-]+/SKILL[.]md$');
const SEG_RE = new RegExp('^[A-Za-z0-9._-]+$');
const LIMITS = { maxFiles: 1024, maxEntries: 2048, maxFileBytes: 16 * 1024 * 1024, maxTotalBytes: 64 * 1024 * 1024, maxPathBytes: 512, maxSegmentBytes: 128, maxPathSegments: 16 };

const SKILL_REFS = [
  'skills/mavis-usage-query-visualizer/references/genui-widget/GENUI-WIDGET.md',
  'skills/mavis-usage-query-visualizer/references/genui-widget/references/color-system.md',
  'skills/mavis-usage-query-visualizer/references/genui-widget/references/visual-rules.md',
  'skills/mavis-usage-query-visualizer/references/genui-widget/references/widget-patterns.md',
  'skills/mavis-usage-query-visualizer/references/genui-widget/references/widget-recipes.md',
  'skills/mavis-usage-query-visualizer/references/mascot/mavis-avatar.datauri.txt',
  'skills/mavis-usage-query-visualizer/references/components.md',
  'skills/mavis-usage-query-visualizer/references/data-schema.json',
  'skills/mavis-usage-query-visualizer/references/examples.md',
  'skills/mavis-usage-query-visualizer/references/pet-widget.md'
];

const MARKETPLACE_FILES = [
  '.minimax-plugin/plugin.json',
  'icon.png',
  'README.md',
  'assets/mavis-avatar.png',
  'assets/mavis-avatar-happy.png',
  'assets/mavis-avatar-alert.png',
  'assets/dock-preview.png',
  'scripts/query-usage.mjs',
  'skills/mavis-usage-query/SKILL.md',
  'skills/mavis-usage-query/scripts/query-usage.mjs',
  'skills/mavis-usage-query-visualizer/SKILL.md',
  'skills/mavis-usage-query-visualizer/genui.json',
  'skills/mavis-usage-query-visualizer/scripts/query-usage.mjs',
  'skills/mavis-usage-query-visualizer/assets/mavis-avatar.png'
].concat(SKILL_REFS);

const NOTICE = '> **上架包说明**：本包只含两个 Skill 与大头形象素材。' + BT + 'dock/' + BT + '（Code 窗口内浮动挂件）与 ' + BT + 'tools/code-mod/' + BT + '（给宿主打补丁的扩展点）需要改宿主 app.asar，属本地增强，不随包分发；未安装扩展点时浮动挂件不会出现，两个 Skill 照常可用。桌面桌宠（' + BT + 'appearance' + BT + ' 的 ' + BT + 'pet' + BT + ' 槽位）只有完整包才有：第三方上架不支持 ' + BT + 'appearance' + BT + ' 能力，市场版连声明都不带。**当日累计花销**（靠两次余额差值统计）同样是完整包专有，市场版不承诺这个能力。' + NL + NL;
const T1 = '宿主需要先装一次「插件浮动面板」扩展点（见包内 ' + BT + 'tools/code-mod/' + BT + '），之后每次启动 Code 自动挂上。';
const T2 = '宿主需要先装一次「插件浮动面板」扩展点。**本上架包不含该扩展点与安装脚本**（属本地增强，需自行从源码取用），未安装时这个主形态不会出现，但两个 Skill 照常可用；装好后每次启动 Code 会自动挂上。';
const NEUTRAL_USAGE = '{\n  \'ok\': false,\n  \'updatedAt\': null,\n  \'tier\': \'\',\n  \'ownKey\': false,\n  \'provider\': \'\',\n  \'route\': \'unknown\',\n  \'plan\': {\n    \'status\': \'unknown\',\n    \'intervalStatus\': 0,\n    \'weeklyStatus\': 0,\n    \'credits\': 0,\n    \'hasFallback\': false,\n    \'usable\': false\n  },\n  \'interval\': { \'label\': \'5 小时窗口\', \'used\': 0, \'total\': 100, \'remaining\': 100, \'resetInMs\': 0, \'resetIn\': \'-\' },\n  \'weekly\': { \'label\': \'周窗口\', \'used\': 0, \'total\': 100, \'remaining\': 100, \'resetInMs\': 0, \'resetIn\': \'-\' }\n}\n';
/** 市场版 README 里要抹掉的「还没上架」提示块（标记包裹）；上架后从 README 删掉标记即可。 */
const PENDING_OPEN = '<!--MP-PENDING-->';
const PENDING_CLOSE = '<!--/MP-PENDING-->';
function stripPending(t) {
  const parts = t.split(PENDING_OPEN);
  if (parts.length < 2) { return t; }
  let out = parts[0];
  for (let i = 1; i < parts.length; i++) {
    const j = parts[i].indexOf(PENDING_CLOSE);
    out += j < 0 ? parts[i] : parts[i].slice(j + PENDING_CLOSE.length);
  }
  return out;
}

/** 把 [标题A, 标题B) 之间的整块替换掉 */
function replaceSection(t, head, tail, replacement) {
  const i = t.indexOf(head);
  if (i < 0) { return t; }
  const j = t.indexOf(tail, i);
  if (j < 0) { return t; }
  return t.slice(0, i) + replacement + t.slice(j);
}

const A_HEAD = '### 方式 A · 从插件市场装（只要查额度和看图表）';
const B_HEAD = '### 方式 B · 从 GitHub 装完整包（要右下角挂件）';
const MARKETPLACE_A = [
  '### ✅ 你已经从市场装好了',
  '',
  '两个 Skill 和对话区宠物卡现在就能用，直接在对话里问：**「我还剩多少额度？」**',
  '',
  '- ✅ 两个 Skill 开箱可用，以后自动更新',
  '- ✅ 对话区宠物卡（带大头形象）开箱可用',
  '- ⚠️ **右下角浮动挂件不会出现** —— 它需要给宿主打一次补丁，市场装不了（市场包不含改宿主的东西）。那个挂件长什么样，上面有一张实拍图',
  '',
  ''
].join(NL);

/** 市场版不承诺「当日累计花销」：那是窗口内浮动挂件（完整包）用两次余额差值算的，市场包没有挂件 */
const SPEND_BALANCE_NOTE = [
  '开放平台**没有「今日已用 ¥」这种接口**（`charge_record/query` 只能按 `charge_id` 单查），',
  '所以「近期消耗」是用**两次余额差值**自己算的：挂件把上一次余额存进 localStorage，下次拉到的余额更低就说明这期间花了多少。'
].join(NL) + NL;
const SPEND_ALERT_BULLET = '- **当日累计花销每跨过 ¥5 的整数倍**会自动弹一次价格气泡报信（开放平台没有「今日已用 ¥」接口，靠两次余额差值算）；' + NL;
/** 窗口内浮动挂件需要宿主扩展点补丁，市场包没有这个形态，标题直接写清楚 */
const DOCK_HEAD = '## 窗口内浮动挂件（主形态）';
const DOCK_HEAD_MP = '## 窗口内浮动挂件（完整包形态，市场版没有）';
const TRANSFORMS = {
  marketplace: {
    'README.md': (t) => NOTICE + stripPending(replaceSection(t, A_HEAD, B_HEAD, MARKETPLACE_A)),
    'skills/mavis-usage-query/SKILL.md': (t) => t.split(T1).join(T2).split(SPEND_BALANCE_NOTE).join('').split(SPEND_ALERT_BULLET).join('').split(DOCK_HEAD).join(DOCK_HEAD_MP),
    '.minimax-plugin/plugin.json': (t) => {
      const j = JSON.parse(t);
      delete j.appearance;
      // 市场版不承诺「当日累计花销」（那是完整包挂件的能力）
      j.description = j.description.replace('，并算出当日累计花销', '').replace('。桌宠形象会随状态切换表情（正常 / 开心 / 告急）', '');
      j.exampleQueries = j.exampleQueries.filter((q) => q.indexOf('花了多少钱') < 0);
      return JSON.stringify(j, null, 2) + NL;
    }
  },
  full: { 'pages/pet/usage.json': () => NEUTRAL_USAGE }
};

function crc32(buf) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) { c = (c >>> 1) ^ (0xEDB88320 & -(c & 1)); }
  }
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function dosStamp(d) {
  const t = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const dt = ((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  return { time: t & 0xFFFF, date: dt & 0xFFFF };
}

function buildZip(entries) {
  const parts = []; const cds = []; let offset = 0;
  for (const e of entries) {
    const name = Buffer.from(e.name, 'utf8');
    const crc = crc32(e.data);
    const st = dosStamp(e.mtime);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6);
    lh.writeUInt16LE(0, 8); lh.writeUInt16LE(st.time, 10); lh.writeUInt16LE(st.date, 12);
    lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(e.data.length, 18); lh.writeUInt32LE(e.data.length, 22);
    lh.writeUInt16LE(name.length, 26); lh.writeUInt16LE(0, 28);
    parts.push(lh, name, e.data);
    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(20, 4); cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(0x0800, 8); cd.writeUInt16LE(0, 10); cd.writeUInt16LE(st.time, 12); cd.writeUInt16LE(st.date, 14);
    cd.writeUInt32LE(crc, 16); cd.writeUInt32LE(e.data.length, 20); cd.writeUInt32LE(e.data.length, 24);
    cd.writeUInt16LE(name.length, 28); cd.writeUInt16LE(0, 30); cd.writeUInt16LE(0, 32); cd.writeUInt16LE(0, 34);
    cd.writeUInt16LE(0, 36); cd.writeUInt32LE(0, 38); cd.writeUInt32LE(offset, 42);
    cds.push(cd, name);
    offset += 30 + name.length + e.data.length;
  }
  const cdBuf = Buffer.concat(cds);
  const eo = Buffer.alloc(22);
  eo.writeUInt32LE(0x06054b50, 0); eo.writeUInt16LE(0, 4); eo.writeUInt16LE(0, 6);
  eo.writeUInt16LE(entries.length, 8); eo.writeUInt16LE(entries.length, 10);
  eo.writeUInt32LE(cdBuf.length, 12); eo.writeUInt32LE(offset, 16); eo.writeUInt16LE(0, 20);
  return Buffer.concat([Buffer.concat(parts), cdBuf, eo]);
}

function inspectZip(buf) {
  let end = -1;
  for (let i = buf.length - 22; i >= 0; i--) { if (buf.readUInt32LE(i) === 0x06054b50) { end = i; break; } }
  if (end < 0) throw new Error('ZIP 里找不到 EOCD');
  const total = buf.readUInt16LE(end + 10);
  let off = buf.readUInt32LE(end + 16);
  const list = [];
  for (let i = 0; i < total; i++) {
    if (buf.readUInt32LE(off) !== 0x02014b50) throw new Error('中央目录记录损坏');
    const size = buf.readUInt32LE(off + 24);
    const nl = buf.readUInt16LE(off + 28); const el = buf.readUInt16LE(off + 30); const cl = buf.readUInt16LE(off + 32);
    const lo = buf.readUInt32LE(off + 42);
    list.push({ name: buf.toString('utf8', off + 46, off + 46 + nl), size, localOffset: lo });
    off += 46 + nl + el + cl;
  }
  return list;
}

function walk(dir, base, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? base + '/' + e.name : e.name;
    if (rel === 'release' || rel === 'tools/release' || rel === 'dist' || rel === '.git' || rel === '.gitignore' || rel === '.gitattributes' || rel === 'dock/preview.html' || rel === 'tools/code-mod/install.log') continue;
    const abs = path.join(dir, e.name);
    if (e.isDirectory()) walk(abs, rel, out); else out.push(rel);
  }
  return out;
}

function validate(entries) {
  const errs = [];
  let total = 0;
  if (entries.length > LIMITS.maxFiles) errs.push('普通文件数 ' + entries.length + ' 超过 1024');
  if (entries.length > LIMITS.maxEntries) errs.push('ZIP entries 超过 2048');
  for (const e of entries) {
    const n = e.name;
    total += e.data.length;
    if (Buffer.byteLength(n, 'utf8') > LIMITS.maxPathBytes) errs.push(n + ' 完整路径超过 512 字节');
    const segs = n.split('/');
    if (segs.length > LIMITS.maxPathSegments) errs.push(n + ' 路径深度超过 16 段');
    for (const s of segs) {
      if (!SEG_RE.test(s)) errs.push(n + ' 路径段不是便携字符: ' + s);
      if (s.endsWith('.')) errs.push(n + ' 路径段以点结尾');
      if (Buffer.byteLength(s, 'utf8') > LIMITS.maxSegmentBytes) errs.push(n + ' 路径段超过 128 字节');
    }
    if (e.data.length > LIMITS.maxFileBytes) errs.push(n + ' 单文件超过 16 MiB');
    if (e.data.length >= 3 && e.data[0] === 0xEF && e.data[1] === 0xBB && e.data[2] === 0xBF) errs.push(n + ' 带 UTF-8 BOM');
  }
  if (total > LIMITS.maxTotalBytes) errs.push('解包总大小超过 64 MiB');
  const mEntry = entries.find((e) => e.name === '.minimax-plugin/plugin.json');
  let manifest = null;
  if (!mEntry) errs.push('缺少 .minimax-plugin/plugin.json（ZIP 根目录必须直接含有它）');
  else {
    try { manifest = JSON.parse(mEntry.data.toString('utf8')); } catch (e) { errs.push('plugin.json 不是合法 JSON: ' + e.message); }
  }
  if (manifest) {
    for (const f of Object.keys(manifest)) if (!MANIFEST_FIELDS.includes(f)) errs.push('manifest 含未知字段: ' + f);
    if (manifest.schemaVersion !== 1) errs.push('schemaVersion 必须是 1');
    if (typeof manifest.name !== 'string' || !NAME_RE.test(manifest.name)) errs.push('name 不是合法机器名');
    if (typeof manifest.version !== 'string' || !SEMVER_RE.test(manifest.version)) errs.push('version 不是 SemVer');
    if (!CATEGORY.includes(manifest.category)) errs.push('category 不在可选分类里');
    if (typeof manifest.icon !== 'string' || !ICON_RE.test(manifest.icon)) errs.push('icon 路径非法');
    if (!manifest.description || !manifest.description.trim()) errs.push('description 不能为空');
    if (!manifest.author || !manifest.author.trim()) errs.push('author 不能为空');
    const q = manifest.exampleQueries;
    if (!Array.isArray(q)) errs.push('exampleQueries 必须是数组');
    else {
      if (q.length > 3) errs.push('exampleQueries 有 ' + q.length + ' 条，上限 3 条');
      for (const one of q) if (typeof one !== 'string' || !one.trim()) errs.push('exampleQueries 含空串或非字符串');
    }
    for (const key of ['apps', 'mcpServers', 'skills']) if (!Array.isArray(manifest[key])) errs.push(key + ' 必须是数组');
    const capCount = (manifest.apps || []).length + (manifest.mcpServers || []).length + (manifest.skills || []).length;
    if (capCount === 0) errs.push('至少要包含一种能力（App / MCP / Skill）');
    for (const s of (manifest.skills || [])) {
      if (!SKILL_RE.test(s)) errs.push('skill 路径非法: ' + s);
      const se = entries.find((e) => e.name === s);
      if (!se) { errs.push('manifest 引用的 skill 不在包里: ' + s); continue; }
      const head = se.data.toString('utf8').slice(0, 1200);
      const nm = head.match(new RegExp('^name:[ ]*(.+)$', 'm'));
      const ds = head.match(new RegExp('^description:[ ]*(.+)$', 'm'));
      if (!head.startsWith('---')) errs.push(s + ' 缺少 YAML frontmatter');
      if (!nm || !ds) errs.push(s + ' frontmatter 不完整');
      else if (nm[1].trim() !== s.split('/')[1]) errs.push(s + ' frontmatter 的 name 与目录名不一致');
    }
    for (const extra of [manifest.icon, manifest.appearance]) {
      if (extra && !entries.find((e) => e.name === extra)) errs.push('manifest 引用的文件不在包里: ' + extra);
    }
  }
  return { errs: errs, total: total };
}

const arg = process.argv[2] || 'all';
const want = arg === 'marketplace' ? ['marketplace'] : arg === 'full' ? ['full'] : ['marketplace', 'full'];
const mj = JSON.parse(fs.readFileSync(path.join(ROOT, '.minimax-plugin', 'plugin.json'), 'utf8'));
const version = mj.version;
let failed = false;

// Skill 目录里的脚本副本必须与源实现一致，否则包内技能会指向旧脚本
{
  const src = fs.readFileSync(path.join(ROOT, 'scripts', 'query-usage.mjs'));
  const copies = [
    'skills/mavis-usage-query/scripts/query-usage.mjs',
    'skills/mavis-usage-query-visualizer/scripts/query-usage.mjs'
  ];
  const drift = copies.filter((rel) => {
    const p = path.join(ROOT, rel.split('/').join(path.sep));
    return !fs.existsSync(p) || !fs.readFileSync(p).equals(src);
  });
  if (drift.length) {
    console.error('[sync] Skill 目录脚本副本与源不一致：' + drift.join(', ') + ' —— 先跑 node tools/sync-skill-scripts.mjs');
    process.exit(1);
  }
}
for (const v of want) {
  const files = v === 'marketplace' ? MARKETPLACE_FILES.slice() : walk(ROOT, '', []);
  const entries = [];
  const missing = [];
  for (const rel of files) {
    const abs = path.join(ROOT, rel.split('/').join(path.sep));
    if (!fs.existsSync(abs)) {
      if (rel === 'pages/pet/usage.json') {
        const pm = fs.statSync(path.join(ROOT, '.minimax-plugin', 'plugin.json')).mtime;
        entries.push({ name: rel, data: Buffer.from(NEUTRAL_USAGE, 'utf8'), mtime: pm });
        continue;
      }
      missing.push(rel); continue;
    }
    const raw = fs.readFileSync(abs);
    const tf = TRANSFORMS[v] && TRANSFORMS[v][rel];
    const data = tf ? Buffer.from(tf(raw.toString('utf8')), 'utf8') : raw;
    entries.push({ name: rel, data: data, mtime: fs.statSync(abs).mtime });
  }
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const chk = validate(entries);
  if (missing.length) console.log('[' + v + '] 跳过不存在的文件: ' + missing.join(', '));
  if (chk.errs.length) {
    console.log('[' + v + '] 校验未通过:');
    for (const e of chk.errs) console.log('   - ' + e);
    failed = true;
    continue;
  }
  const zip = buildZip(entries);
  const zipPath = path.join(OUT, 'mavis-traffic-pet-' + v + '-' + version + '.zip');
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(zipPath, zip);
  const back = inspectZip(zip);
  const names = back.map((x) => x.name);
  const expect = entries.map((x) => x.name);
  const same = names.length === expect.length && names.every((n, i) => n === expect[i]);
  console.log('[' + v + '] ' + entries.length + ' 个文件, 解包 ' + chk.total + ' 字节, zip ' + zip.length + ' 字节 -> ' + zipPath);
  console.log('         回读校验: ' + (same ? 'OK (' + back.length + ' 条目)' : '失败!'));
  if (!same) failed = true;
}
if (failed) process.exitCode = 1;
