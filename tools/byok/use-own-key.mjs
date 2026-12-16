#!/usr/bin/env node
/**
 * 把 MiniMax Code 的默认模型切到「开放平台自有 API Key」路线（不吃 M Plan 额度）。
 *
 * 背景（实测）：
 *   - 托管网关 agent.minimax.cn/mavis/api/v1/llm/v1 只认 session token，
 *     且强制按 Token Plan 记账 -> 周额度 100% 时直接 429「已达到 Token Plan 用量上限 (2056)」。
 *   - 自有 sk-api- key 在开放平台 https://api.minimax.cn/anthropic/v1/messages 实测 200 OK。
 *   - 但 provider.minimax 会被宿主的保护逻辑钉回托管 baseURL，
 *     所以唯一可行的路径是注册一个 custom_provider。
 *
 * 用法：
 *   node use-own-key.mjs            # 写入（先备份，可回滚）
 *   node use-own-key.mjs --dry-run  # 只打印将要做什么，不写盘
 *   node use-own-key.mjs --revert   # 回滚到最近一次备份
 *
 * key 从你自己的 config.yaml 里的 minimax_api.apiKey 读取，不经命令行、不落盘到别处。
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const yaml = require(path.join(HERE, 'yaml', 'index.js'));

const PROVIDER_KEY = 'minimax-open';
const PROVIDER_ID = 'custom_provider:' + PROVIDER_KEY;
const BASE_URL = 'https://api.minimax.cn/anthropic/v1';
const MODEL_ID = 'MiniMax-M3.1-Flash';
const PROBE_URL = BASE_URL + '/messages';

function resolveDataDir() {
  for (const key of ['MINIMAX_DATA_DIR', 'MCODE_DATA_DIR', 'MINIMAX_HOME']) {
    if (process.env[key]) { return path.resolve(process.env[key]); }
  }
  return path.join(os.homedir(), '.minimax');
}

function findOwnKey(text) {
  const m = text.match(/^minimax_api:\s*\n\s*apiKey:\s*(\S+)\s*$/m);
  return m ? m[1].trim() : '';
}

function buildBlock(key) {
  return [
    'custom_provider:',
    '  ' + PROVIDER_KEY + ':',
    '    name: MiniMax 开放平台',
    '    kind: custom',
    '    enabled: true',
    '    api: anthropic-messages',
    '    options:',
    '      apiKey: ' + key,
    '      baseURL: ' + BASE_URL,
    '      authMode: api-key',
    '    models:',
    '      ' + MODEL_ID + ':',
    '        name: M3.1-Flash',
    '        enabled: true',
    '        attachment: true',
    '        tool_call: true',
    '        temperature: true',
    '        reasoning: true',
    '        modalities:',
    '          input:',
    '            - text',
    '            - image',
    '          output:',
    '            - text',
    '        limit:',
    '          context: 512000',
    '          output: 128000',
    ''
  ].join('\n');
}

async function probe(key) {
  const res = await fetch(PROBE_URL, {
    method: 'POST',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: MODEL_ID, max_tokens: 8, messages: [{ role: 'user', content: 'say ok' }] }),
    signal: AbortSignal.timeout(45000),
  });
  return res.status;
}

function newestBackup(dir) {
  const names = fs.readdirSync(dir).filter((n) => n.startsWith('config.yaml.bak-ownkey-'));
  names.sort();
  return names.length ? path.join(dir, names[names.length - 1]) : null;
}

async function main() {
  const dataDir = resolveDataDir();
  const cfgPath = path.join(dataDir, 'config.yaml');
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const revert = args.includes('--revert');

  if (revert) {
    const bak = newestBackup(dataDir);
    if (!bak) { console.log('没有找到备份，无法回滚。'); process.exit(2); }
    fs.copyFileSync(bak, cfgPath);
    console.log('已回滚到：' + bak);
    console.log('重启 MiniMax Code 后生效。');
    return;
  }

  if (!fs.existsSync(cfgPath)) { console.log('找不到 config.yaml：' + cfgPath); process.exit(2); }
  const original = fs.readFileSync(cfgPath, 'utf8');
  const key = findOwnKey(original);
  if (!key) {
    console.log('在 config.yaml 里找不到 minimax_api.apiKey。');
    console.log('请先在「设置 -> 用量 -> 模型来源」里填入你自己的 MiniMax 开放平台 API Key，');
    console.log('或者手动把 key 写进 config.yaml 的 minimax_api.apiKey。');
    process.exit(3);
  }
  console.log('已从 config.yaml 读到自有 key（不会打印内容）。');

  const status = await probe(key);
  if (status !== 200) {
    console.log('开放平台连通性预检失败：HTTP ' + status + '，不写入任何改动。');
    process.exit(4);
  }
  console.log('开放平台预检通过（HTTP 200），key 可用。');

  let next = original;
  if (/^custom_provider:/m.test(next)) {
    console.log('config.yaml 里已经有 custom_provider 节，为避免覆盖，先手动处理。');
    process.exit(5);
  }
  next = next.replace(/^defaultModel:.*$/m, 'defaultModel: ' + PROVIDER_ID + '/' + MODEL_ID);
  if (!/^defaultModel:/m.test(next)) {
    next += '\ndefaultModel: ' + PROVIDER_ID + '/' + MODEL_ID + '\n';
  }
  if (!next.endsWith('\n')) { next += '\n'; }
  next += '\n' + buildBlock(key);

  const parsed = yaml.load(next);
  const cp = parsed && parsed.custom_provider && parsed.custom_provider[PROVIDER_KEY];
  if (!cp) { console.log('写入前自检失败：custom_provider 解析不出来。'); process.exit(6); }
  if (cp.options.baseURL !== BASE_URL) { console.log('写入前自检失败：baseURL 不对。'); process.exit(6); }
  if (parsed.defaultModel !== PROVIDER_ID + '/' + MODEL_ID) { console.log('写入前自检失败：defaultModel 不对。'); process.exit(6); }
  console.log('YAML 自检通过：custom_provider.' + PROVIDER_KEY + ' 解析正常，defaultModel 已指向它。');

  if (dryRun) {
    console.log('');
    console.log('--- dry-run：将写入的内容（key 已打码） ---');
    console.log(next.split(key).join('sk-***'));
    return;
  }

  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
  const bak = path.join(dataDir, 'config.yaml.bak-ownkey-' + stamp);
  fs.copyFileSync(cfgPath, bak);
  fs.writeFileSync(cfgPath, next, 'utf8');
  console.log('');
  console.log('已写入：' + cfgPath);
  console.log('备份在：' + bak);
  console.log('');
  console.log('下一步：完全退出并重启 MiniMax Code（托盘图标右键 - 退出）。');
  console.log('重启后默认模型走自有 key，不再消耗 M Plan 额度。');
  console.log('回滚：node use-own-key.mjs --revert');
}

main().catch((e) => { console.error('失败：' + (e && e.message)); process.exit(1); });
