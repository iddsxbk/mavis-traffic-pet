/**
 * Plugin Dock —— MiniMax Code 插件浮动面板扩展点。
 *
 * 新增的插件能力：插件只要在自己的插件目录下放一个 dock/dock.json，
 * 这个模块就会把它的面板挂到 Code 主窗口右下角，并周期性把数据推进去。
 *
 * 约定：
 *   <插件目录>/dock/dock.json   声明（entry / style / avatar / data.command …）
 *   <插件目录>/dock/dock.js     面板脚本，在渲染层主世界执行，需暴露 window.__mavisPluginDock
 *   window.__mavisPluginDock.receive(payload)   宿主推送数据
 *   window.__mavisPluginDock.pull()             渲染层回传 { actions, settings }
 */
'use strict';
Object.defineProperty(exports, '__esModule', { value: true });

const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const electron = require('electron');

const DOCK_DIR = 'dock';
const MANIFEST_NAME = 'dock.json';
const HOST_ELEMENT_ID = 'mavis-plugin-dock-host';
const STYLE_ELEMENT_ID = 'mavis-plugin-dock-style';
const SCAN_INTERVAL_MS = 15000;
const PULL_INTERVAL_MS = 2000;
const ENSURE_INTERVAL_MS = 8000;
const DEFAULT_DATA_INTERVAL_MS = 60000;
const DEFAULT_TIMEOUT_MS = 25000;

let logger = null;
let dock = null;
let dockWindowId = null;
let lastData = null;
let scanTimer = null;
let pullTimer = null;
let ensureTimer = null;
let dataTimer = null;
let dataIntervalMs = DEFAULT_DATA_INTERVAL_MS;
let injectedSignature = '';
let configWatcher = null;

function log() {
  const parts = Array.prototype.slice.call(arguments).map((v) => (typeof v === 'string' ? v : String(v)));
  const text = '[plugin-dock] ' + parts.join(' ');
  try {
    // 落一份纯文本日志，方便出问题时直接看文件，不用翻宿主日志目录。
    const stamp = new Date().toISOString();
    fs.appendFileSync(path.join(pluginsRoot(), 'plugin-dock.log'), stamp + ' ' + text + '\n', 'utf8');
  } catch (e) { /* 文件日志失败不影响功能 */ }
  try {
    // 启动早期不加载宿主 logger，避免提前拉起 signal-exit 之类的重依赖。
    if (electron.app.isReady()) {
      if (!logger) { logger = require('../../utils/logger').default; }
      logger.info(text);
    } else {
      console.log(text);
    }
  } catch (e) { /* 日志失败不能影响宿主 */ }
}

function dataDirPath() {
  try {
    const dataDir = require('../local-runtime/data-dir');
    return dataDir.resolveLocalRuntimeDataDir();
  } catch (e) {
    return path.join(require('node:os').homedir(), '.minimax');
  }
}

function pluginsRoot() {
  return path.join(dataDirPath(), 'plugins');
}

function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return null; }
}

/** 找到第一个声明了 dock 的插件。 */
function discoverDock() {
  const root = pluginsRoot();
  let entries = [];
  try { entries = fs.readdirSync(root, { withFileTypes: true }); } catch (e) { return null; }
  for (const entry of entries) {
    if (!entry.isDirectory()) { continue; }
    const dir = path.join(root, entry.name);
    const manifestPath = path.join(dir, DOCK_DIR, MANIFEST_NAME);
    if (!fs.existsSync(manifestPath)) { continue; }
    const config = readJson(manifestPath);
    if (!config || config.enabled === false) { continue; }
    return { id: entry.name, dir: dir, config: config, manifestPath: manifestPath };
  }
  return null;
}

/** 只有 Code 主界面窗口才挂挂件（排除登录 / 引导 / 小窗）。 */
function isDockWindow(win) {
  try {
    if (!win || win.isDestroyed()) { return false; }
    const url = win.webContents.getURL() || '';
    if (!url) { return false; }
    if (url.indexOf('archon-mini-chat') >= 0) { return false; }
    if (url.indexOf('login') >= 0 || url.indexOf('onboarding') >= 0) { return false; }
    return url.indexOf('archon') >= 0;
  } catch (e) { return false; }
}

function dockWindow() {
  try {
    const win = electron.BrowserWindow.getAllWindows().find((w) => w.id === dockWindowId);
    if (win && !win.isDestroyed() && isDockWindow(win)) { return win; }
  } catch (e) { /* ignore */ }
  return null;
}

/**
 * 在所有窗口里找挂件宿主窗口。
 *
 * 模块晚于窗口加载（例如插件改动触发宿主重新 require 本模块）时，
 * browser-window-created 事件已经错过，光靠 dockWindowId 永远接不上；
 * 这个兜底让轮询能直接扫现存窗口，避免重启 Code 才能恢复挂件。
 */
function findDockWindow() {
  try {
    const wins = electron.BrowserWindow.getAllWindows();
    for (const w of wins) {
      if (w && !w.isDestroyed() && isDockWindow(w)) { return w; }
    }
  } catch (e) { /* ignore */ }
  return null;
}

/** 优先用记住的窗口 id，id 失效时回退到全窗口扫描。 */
function currentDockWindow() {
  return dockWindow() || findDockWindow();
}

function mimeFor(file) {
  const ext = path.extname(file).toLowerCase();
  if (ext === '.png') { return 'image/png'; }
  if (ext === '.jpg' || ext === '.jpeg') { return 'image/jpeg'; }
  if (ext === '.webp') { return 'image/webp'; }
  if (ext === '.gif') { return 'image/gif'; }
  if (ext === '.svg') { return 'image/svg+xml'; }
  return 'application/octet-stream';
}

function buildPayload(target) {
  const config = target.config || {};
  let avatar = '';
  if (config.avatar) {
    try {
      const file = path.resolve(target.dir, config.avatar);
      if (fs.existsSync(file)) {
        avatar = 'data:' + mimeFor(file) + ';base64,' + fs.readFileSync(file).toString('base64');
      }
    } catch (e) { /* 头像缺失不影响挂件 */ }
  }
  // 多表情：dock.json 里可以用 avatars 声明 { normal, happy, alert }，键名即表情名
  const avatars = {};
  if (config.avatars && typeof config.avatars === 'object') {
    for (const name of Object.keys(config.avatars)) {
      try {
        const f = path.resolve(target.dir, config.avatars[name]);
        if (fs.existsSync(f)) {
          avatars[name] = 'data:' + mimeFor(f) + ';base64,' + fs.readFileSync(f).toString('base64');
        }
      } catch (e) { /* 单张表情缺失不影响挂件 */ }
    }
  }
  const data = config.data || {};
  return {
    id: target.id,
    title: config.title || target.id,
    pluginName: config.pluginName || target.id,
    avatar: avatar,
    avatars: avatars,
    width: Number(config.width) || 240,
    height: Number(config.height) || 300,
    position: config.position || 'bottom-right',
    refreshMs: Number(data.intervalMs) || DEFAULT_DATA_INTERVAL_MS
  };
}

async function injectDock(win, target) {
  const present = await isPresent(win);
  const signature = signatureOf(target);
  if (present && signature === injectedSignature) { return true; }
  if (present) {
    log('dock source changed, hot reloading');
    await unloadDock(win);
  }
  return installDock(win, target);
}

function dockPaths(target) {
  const config = target.config || {};
  return {
    entry: path.resolve(target.dir, config.entry || path.join(DOCK_DIR, 'dock.js')),
    style: config.style ? path.resolve(target.dir, config.style) : path.join(target.dir, DOCK_DIR, 'dock.css')
  };
}

function mtimeOf(file) {
  try { return Math.round(fs.statSync(file).mtimeMs); } catch (e) { return 0; }
}

/** 挂件源文件指纹；变了就热重载，不用重启 Code。 */
function signatureOf(target) {
  const p = dockPaths(target);
  return target.id + ':' + mtimeOf(p.entry) + ':' + mtimeOf(p.style);
}

async function execJs(win, code) {
  return win.webContents.executeJavaScript(code, true);
}

async function isPresent(win) {
  try {
    return await execJs(win, '!!document.getElementById(' + JSON.stringify(HOST_ELEMENT_ID) + ')');
  } catch (e) { return false; }
}

/** 卸载旧挂件：删样式节点、删宿主元素、清掉渲染层句柄。 */
async function unloadDock(win) {
  const code = [
    '(function(){',
    'try{var s=document.getElementById(' + JSON.stringify(STYLE_ELEMENT_ID) + ');if(s&&s.parentNode){s.parentNode.removeChild(s);}}catch(e){}',
    'try{var h=document.getElementById(' + JSON.stringify(HOST_ELEMENT_ID) + ');if(h&&h.parentNode){h.parentNode.removeChild(h);}}catch(e){}',
    'try{delete window.__mavisPluginDock;}catch(e){window.__mavisPluginDock=null;}',
    '})();'
  ].join('');
  try { await execJs(win, code); } catch (e) { /* ignore */ }
}

/** 装挂件：样式走 <style> 节点（可整体替换，支持热重载），脚本走 executeJavaScript。 */
async function installDock(win, target) {
  const paths = dockPaths(target);
  let script = '';
  let css = '';
  try { script = fs.readFileSync(paths.entry, 'utf8'); } catch (e) { log('read entry failed:', e.message); return false; }
  try { css = fs.readFileSync(paths.style, 'utf8'); } catch (e) { css = ''; }
  const payload = JSON.stringify(buildPayload(target));
  const styleCode = [
    '(function(){',
    'var id=' + JSON.stringify(STYLE_ELEMENT_ID) + ';',
    'var s=document.getElementById(id);',
    'if(!s){s=document.createElement("style");s.id=id;(document.head||document.documentElement).appendChild(s);}',
    's.textContent=' + JSON.stringify(css) + ';',
    '})();'
  ].join('');
  try {
    try {
      await execJs(win, styleCode);
    } catch (e) {
      log('style element failed, fallback insertCSS:', e && e.message);
      if (css) { await win.webContents.insertCSS(css); }
    }
    await execJs(win, 'window.__mavisPluginDockHost = ' + payload + ';');
    await execJs(win, script);
    injectedSignature = signatureOf(target);
    log('injected into window', win.id, target.id);
    return true;
  } catch (e) {
    log('inject failed:', e && e.message);
    try { return await injectDockLegacy(win, target); } catch (e2) { return false; }
  }
}

/** 旧版注入逻辑，保留作为兜底。 */
async function injectDockLegacy(win, target) {
  // 页面里已经有挂件了就别重复注入，避免 insertCSS 反复叠同样的规则。
  try {
    const present = await win.webContents.executeJavaScript('!!document.getElementById(' + JSON.stringify(HOST_ELEMENT_ID) + ')', true);
    if (present) { return true; }
  } catch (e) { /* 页面还没准备好，交给下面的注入 */ }
  const config = target.config || {};
  const entryPath = path.resolve(target.dir, config.entry || path.join(DOCK_DIR, 'dock.js'));
  const stylePath = config.style ? path.resolve(target.dir, config.style) : path.join(target.dir, DOCK_DIR, 'dock.css');
  let script = '';
  let css = '';
  try { script = fs.readFileSync(entryPath, 'utf8'); } catch (e) { log('read entry failed:', e.message); return false; }
  try { css = fs.readFileSync(stylePath, 'utf8'); } catch (e) { css = ''; }
  const payload = JSON.stringify(buildPayload(target));
  try {
    if (css) { await win.webContents.insertCSS(css); }
    await win.webContents.executeJavaScript('window.__mavisPluginDockHost = ' + payload + ';', true);
    await win.webContents.executeJavaScript(script, true);
    log('injected into window', win.id, target.id);
    return true;
  } catch (e) {
    log('inject failed:', e && e.message);
    return false;
  }
}

function pushData(win) {
  if (!win || win.isDestroyed()) { return; }
  const payload = JSON.stringify(lastData === undefined ? null : lastData);
  try {
    const p = win.webContents.executeJavaScript('window.__mavisPluginDock && window.__mavisPluginDock.receive(' + payload + ')', true);
    if (p && typeof p.catch === 'function') { p.catch(() => {}); }
  } catch (e) { /* 页面还没准备好 */ }
}

function parseJsonLoose(text) {
  if (typeof text !== 'string') { return null; }
  const trimmed = text.trim();
  if (!trimmed) { return null; }
  const first = trimmed.indexOf('{');
  const last = trimmed.lastIndexOf('}');
  if (first < 0 || last <= first) { return null; }
  try { return JSON.parse(trimmed.slice(first, last + 1)); } catch (e) { return null; }
}

function spawnCommand(command, args, cwd, env, timeoutMs) {
  return new Promise((resolve) => {
    let child = null;
    try {
      child = spawn(command, args, { cwd: cwd, env: env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (e) { resolve({ error: String(e && e.message), code: null }); return; }
    let out = '';
    let err = '';
    let settled = false;
    const finish = (value) => { if (!settled) { settled = true; resolve(value); } };
    const timer = setTimeout(() => {
      try { child.kill(); } catch (e) { /* ignore */ }
      finish({ error: 'timeout', code: null });
    }, timeoutMs);
    if (child.stdout) { child.stdout.on('data', (d) => { out += d.toString(); }); }
    if (child.stderr) { child.stderr.on('data', (d) => { err += d.toString(); }); }
    child.on('error', (e) => { clearTimeout(timer); finish({ error: String(e && e.code ? e.code + ' ' + e.message : e && e.message), code: null }); });
    child.on('close', (code) => {
      clearTimeout(timer);
      finish({ data: parseJsonLoose(out), code: code, stderr: err.slice(0, 300) });
    });
  });
}

/** 跑插件声明的数据命令；node 不在 PATH 时退回 Electron 自带的 node。 */
async function runDataCommand(target) {
  const config = target.config || {};
  const spec = config.data || {};
  const command = spec.command;
  if (!Array.isArray(command) || command.length === 0) { return null; }
  const cwd = spec.cwd ? path.resolve(target.dir, spec.cwd) : target.dir;
  const timeoutMs = Number(spec.timeoutMs) || DEFAULT_TIMEOUT_MS;
  const args = command.slice(1);
  let result = await spawnCommand(command[0], args, cwd, process.env, timeoutMs);
  if (result && result.error && /ENOENT/.test(result.error) && /node/i.test(command[0])) {
    const env = Object.assign({}, process.env, { ELECTRON_RUN_AS_NODE: '1' });
    result = await spawnCommand(process.execPath, args, cwd, env, timeoutMs);
  }
  if (result && result.error) { log('data command error:', result.error); }
  return result;
}

function scheduleData() {
  if (dataTimer) { clearInterval(dataTimer); }
  dataTimer = setInterval(() => { refreshData(); }, dataIntervalMs);
}

/**
 * 盯着 config.yaml：用户切走法（订阅 ↔ 自有 key）时立刻重取，
 * 不用等轮询周期，也不用手动点刷新。
 */
function watchConfig() {
  try {
    const file = path.join(dataDirPath(), 'config.yaml');
    if (configWatcher) { try { configWatcher.close(); } catch (e) {} configWatcher = null; }
    if (!fs.existsSync(file)) { return; }
    let debounceTimer = null;
    configWatcher = fs.watch(file, { persistent: false }, () => {
      // Code 启动时会连着触发好几次，去抖只刷一次，别把日志刷爆
      if (debounceTimer) { clearTimeout(debounceTimer); }
      debounceTimer = setTimeout(() => {
        debounceTimer = null;
        log('config changed, refreshing dock data');
        refreshData();
      }, 300);
    });
    configWatcher.on('error', () => {
      configWatcher = null;
      setTimeout(watchConfig, 2000);
    });
    log('watching ' + file);
  } catch (e) { log('watch config failed:', e.message); }
}

async function refreshData() {
  if (!dock) { return; }
  const result = await runDataCommand(dock);
  if (!result) { return; }
  lastData = result.data || null;
  const win = currentDockWindow();
  if (win) { pushData(win); }
}

async function handleAction(win, action) {
  if (!action || typeof action.type !== 'string') { return; }
  if (action.type === 'refresh') { await refreshData(); return; }
  if (action.type === 'set-interval') {
    const ms = Number(action.ms);
    if (ms >= 10000) { dataIntervalMs = ms; scheduleData(); }
    return;
  }
  if (action.type === 'open-details') {
    const id = (dock && dock.id) || '';
    try {
      await electron.shell.openExternal('minimax-cn://plugin/details?name=' + encodeURIComponent(id));
    } catch (e) { log('open details failed:', e.message); }
    return;
  }
  if (action.type === 'log') { log('panel:', action.message); }
}

async function pullActions(win) {
  if (!win || win.isDestroyed()) { return; }
  let raw = null;
  try {
    raw = await win.webContents.executeJavaScript('window.__mavisPluginDock ? window.__mavisPluginDock.pull() : \'\'', true);
  } catch (e) { return; }
  if (typeof raw !== 'string' || !raw) { return; }
  let message = null;
  try { message = JSON.parse(raw); } catch (e) { return; }
  if (!message || !Array.isArray(message.actions)) { return; }
  for (const action of message.actions) { await handleAction(win, action); }
}

async function ensureInjected(win) {
  if (!win || win.isDestroyed() || !dock) { return; }
  await injectDock(win, dock);
}

async function attach(win) {
  if (!isDockWindow(win)) { return; }
  if (!dock) {
    dock = discoverDock();
    if (!dock) { return; }
    dataIntervalMs = Number(dock.config && dock.config.data && dock.config.data.intervalMs) || DEFAULT_DATA_INTERVAL_MS;
    scheduleData();
    watchConfig();
    log('dock discovered:', dock.id);
  }
  dockWindowId = win.id;
  await injectDock(win, dock);
  await refreshData();
}

function start() {
  if (scanTimer) { return; }
  electron.app.whenReady().then(() => log('module loaded'));
  electron.app.on('browser-window-created', (_event, win) => {
    win.webContents.on('did-finish-load', () => { attach(win); });
    win.webContents.on('did-navigate', () => { setTimeout(() => { attach(win); }, 800); });
    win.on('closed', () => { if (dockWindowId === win.id) { dockWindowId = null; } });
  });
  scanTimer = setInterval(() => {
    const found = discoverDock();
    const changed = (found && (!dock || found.id !== dock.id)) || (!found && dock);
    if (changed) { dock = found; dockWindowId = null; }
    if (dock) {
      const win = currentDockWindow();
      if (win) { attach(win); }
    }
  }, SCAN_INTERVAL_MS);
  pullTimer = setInterval(() => {
    const win = currentDockWindow();
    if (win) { pullActions(win); }
  }, PULL_INTERVAL_MS);
  ensureTimer = setInterval(() => {
    const win = currentDockWindow();
    if (win && dock) { ensureInjected(win); }
  }, ENSURE_INTERVAL_MS);
  electron.app.on('will-quit', () => {
    if (scanTimer) { clearInterval(scanTimer); }
    if (pullTimer) { clearInterval(pullTimer); }
    if (ensureTimer) { clearTimeout(ensureTimer); }
    if (dataTimer) { clearInterval(dataTimer); }
  });
}

start();
