#!/usr/bin/env node
/**
 * Mavis 流量查询 —— 查询 MiniMax Code 账号的 M Plan 额度窗口，并刷新桌宠气泡快照。
 *
 * 用法：
 *   node query-usage.mjs                 # 查询 + 写快照 + 打印摘要
 *   node query-usage.mjs --json          # 只输出 JSON
 *   node query-usage.mjs --no-write      # 不写桌宠快照
 *   node query-usage.mjs --data-dir <dir>  # 指定 MCode 数据目录
 *
 * 数据目录解析顺序：
 *   --data-dir 参数 → MINIMAX_DATA_DIR / MAVIS_DATA_DIR / MCODE_DATA_DIR / MINIMAX_HOME 环境变量 → ~/.minimax
 *
 * 快照落点：从脚本所在目录向上找带 .minimax-plugin/plugin.json 的那一层（插件根），
 *   快照写到 <插件根>/pages/pet/usage.json；找不到插件根（独立技能形态）时不写快照。
 *   本文件是唯一实现；两个 Skill 目录下的 scripts/query-usage.mjs 是它的同步副本，
 *   由 tools/sync-skill-scripts.mjs 维护。
 */

import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath } from 'node:url'

const argv = process.argv.slice(2)
const has = (f) => argv.includes(f)
const val = (f) => {
  const i = argv.indexOf(f)
  return i >= 0 && argv[i + 1] ? argv[i + 1] : null
}

function resolveDataDir() {
  const fromArg = val('--data-dir')
  if (fromArg) return path.resolve(fromArg)
  for (const key of ['MINIMAX_DATA_DIR', 'MAVIS_DATA_DIR', 'MCODE_DATA_DIR', 'MINIMAX_HOME']) {
    if (process.env[key]) return path.resolve(process.env[key])
  }
  return path.join(os.homedir(), '.minimax')
}

const DATA_DIR = resolveDataDir()

/**
 * 插件根目录 = 从脚本所在目录向上找带 `.minimax-plugin/plugin.json` 的那一层。
 * 脚本会被复制进 Skill 目录（独立发布 / 从 Git 导入），那时向上找不到插件根，
 * PLUGIN_ROOT 为 null —— 查询照常跑，只是不写桌宠快照。
 */
function resolvePluginRoot(startDir) {
  let dir = startDir
  for (let depth = 0; depth < 6; depth += 1) {
    if (fs.existsSync(path.join(dir, '.minimax-plugin', 'plugin.json'))) return dir
    const parent = path.dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  return null
}

const PLUGIN_ROOT = resolvePluginRoot(path.dirname(fileURLToPath(import.meta.url)))
const SNAPSHOT = PLUGIN_ROOT ? path.join(PLUGIN_ROOT, 'pages', 'pet', 'usage.json') : null

/** 在 auth 目录下递归找 auth.json（不同 profile 目录名可能不同） */
function findAuthFile(dir, depth = 0) {
  if (depth > 3 || !fs.existsSync(dir)) return null
  let entries = []
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true })
  } catch {
    return null
  }
  const direct = entries.find((e) => e.isFile() && e.name === 'auth.json')
  if (direct) return path.join(dir, direct.name)
  for (const e of entries) {
    if (e.isDirectory()) {
      const hit = findAuthFile(path.join(dir, e.name), depth + 1)
      if (hit) return hit
    }
  }
  return null
}

function readAccessToken() {
  const authFile = findAuthFile(path.join(DATA_DIR, 'auth'))
  if (!authFile) return { token: null, reason: '未找到登录凭据（' + path.join(DATA_DIR, 'auth') + ' 下没有 auth.json）' }
  try {
    const raw = JSON.parse(fs.readFileSync(authFile, 'utf8'))
    const records = raw.records || {}
    for (const key of Object.keys(records)) {
      const rec = records[key]
      const token = rec && rec.accessToken
      if (token) return { token, file: authFile }
    }
    return { token: null, reason: '登录凭据里没有 accessToken，可能需要重新登录' }
  } catch (err) {
    return { token: null, reason: '读取登录凭据失败：' + err.message }
  }
}

const pct = (v) => {
  const n = Number(String(v ?? '0').replace('%', ''))
  return Number.isFinite(n) ? n : 0
}
const humanDuration = (ms) => {
  if (!ms || ms < 0) return '—'
  const min = Math.floor(ms / 60000)
  const d = Math.floor(min / 1440)
  const h = Math.floor((min % 1440) / 60)
  const m = min % 60
  if (d > 0) return d + ' 天 ' + h + ' 小时'
  if (h > 0) return h + ' 小时 ' + m + ' 分'
  return m + ' 分钟'
}

/**
 * 看当前默认模型走的是哪条线。
 * 走 custom_provider（且 baseURL 不是托管网关）= 自有 API Key，不消耗 M Plan 额度。
 */
/**
 * 模型引用 -> 走法。
 *   custom_provider:<id>/<model>  自定义 provider（一般是开放平台 key）
 *   minimax_api/<model>          内置 provider 走开放平台 key
 *   其它（minimax/<model>、裸模型名）= 托管网关，吃 M Plan 额度
 */
function parseModelRef(model) {
  const out = { ownKey: false, provider: null }
  if (!model) { return out }
  if (model.startsWith('custom_provider:')) {
    out.provider = model.slice('custom_provider:'.length).split('/')[0]
    out.ownKey = true
    return out
  }
  const slash = model.indexOf('/')
  if (slash > 0) {
    const p = model.slice(0, slash)
    out.provider = p
    out.ownKey = p === 'minimax_api'
    return out
  }
  return out
}

/** 状态库里最近一次真正调用的模型 —— 这才是「现在实际在走哪条线」。 */
async function lastUsedModel() {
  let DatabaseSync = null
  try {
    const mod = await import('node:sqlite')
    DatabaseSync = mod.DatabaseSync
  } catch (e) {
    return null
  }
  const dbPath = path.join(DATA_DIR, 'v2', 'sqlite', 'runtime-state.sqlite')
  if (!fs.existsSync(dbPath)) { return null }
  let db = null
  try {
    db = new DatabaseSync(dbPath, { readOnly: true })
    const row = db.prepare('SELECT model, ts FROM local_runtime_token_usage ORDER BY id DESC LIMIT 1').get()
    if (row && row.model) { return { model: String(row.model), ts: Number(row.ts || 0) } }
  } catch (e) {
    return null
  } finally {
    try { if (db) { db.close() } } catch (e) {}
  }
  return null
}

/**
 * 走法判据：
 *   1) 优先看状态库里最近一次实际调用的模型（在界面里换模型不一定写回 defaultModel，只看 config 会误判）
 *   2) 兜底看 config.yaml 的 defaultModel
 */
/** YAML 标量可能带成对的单引号/双引号，取值时要剥掉再当模型标识用 */
function stripYamlScalar(s) {
  if (typeof s !== 'string') return s
  const t = s.trim()
  if (t.length >= 2) {
    const a = t.charCodeAt(0)
    const b = t.charCodeAt(t.length - 1)
    const DQ = 34
    const SQ = 39
    if ((a === DQ && b === DQ) || (a === SQ && b === SQ)) return t.slice(1, -1)
  }
  return t
}

async function detectRoute() {
  const out = { ownKey: false, provider: null, model: null, source: 'none', defaultModel: null, baseURL: null }
  let text = ''
  try { text = fs.readFileSync(path.join(DATA_DIR, 'config.yaml'), 'utf8') } catch (e) {}
  const cfgLines = text.split(/\r?\n/)
  for (const line of cfgLines) {
    const m = line.match(/^defaultModel:\s*(.+?)\s*$/)
    if (m) { out.defaultModel = stripYamlScalar(m[1]); break }
  }

  const last = await lastUsedModel()
  if (last) {
    out.model = last.model
    out.source = 'session'
  } else if (out.defaultModel) {
    out.model = out.defaultModel
    out.source = 'config'
  } else {
    return out
  }
  const p = parseModelRef(out.model)
  out.ownKey = p.ownKey
  out.provider = p.provider
  // 托管网关判定对「最近调用的模型」和「默认模型」一视同仁：
  // 选中哪个 provider，就对哪个 provider 做同一套 baseURL 检查
  if (out.model.startsWith('custom_provider:')) {
    const id = p.provider
    let inBlock = false
    for (const line of cfgLines) {
      if (!line.trim() || line.trim().startsWith('#')) { continue }
      const indent = line.length - line.trimStart().length
      const t2 = line.trim()
      if (!inBlock) {
        if (indent === 2 && t2 === id + ':') { inBlock = true }
        continue
      }
      if (indent <= 2 && t2 !== id + ':') { break }
      const b = t2.match(/^baseURL:\s*(.+?)\s*$/)
      if (b) { out.baseURL = stripYamlScalar(b[1]); break }
    }
    if (out.baseURL && out.baseURL.indexOf('agent.minimax.cn') >= 0) { out.ownKey = false }
  }
  return out
}

const { token, reason, file } = readAccessToken()
if (!token) {
  const out = { ok: false, error: reason, dataDir: DATA_DIR, updatedAt: new Date().toISOString() }
  console.error('查询失败：' + reason)
  console.error(JSON.stringify(out, null, 2))
  process.exit(1)
}

const ENDPOINT = 'https://api.minimax.cn/backend/account/token_plan/remains_percent'
const CREDIT_ENDPOINT = 'https://api.minimax.cn/backend/account/token_plan_credit'
let payload = null
try {
  const res = await fetch(ENDPOINT, {
    headers: { Authorization: 'Bearer ' + token },
    signal: AbortSignal.timeout(20000),
  })
  if (!res.ok) {
    console.error('额度接口返回 ' + res.status)
    process.exit(2)
  }
  payload = await res.json()
} catch (err) {
  console.error('请求额度接口失败：' + err.message)
  process.exit(3)
}

const pool = (payload.model_remains || [])[0] || {}

// 积分兜底：周额度用尽时还能不能靠积分续命（余额为 0 就没兜底）
let credits = null
try {
  const res = await fetch(CREDIT_ENDPOINT, {
    headers: { Authorization: 'Bearer ' + token },
    signal: AbortSignal.timeout(15000),
  })
  if (res.ok) {
    const j = await res.json()
    const pkg = (j.credit_packages_details || [])[0] || null
    credits = {
      remaining: Number(j.remaining_credits || 0),
      total: Number(j.total_credits || 0),
      used: Number(j.used_credits || 0),
      fallbackEnabled: j.token_plan_credit_fallback_enabled === true,
      packageName: pkg ? (pkg.package_name || '') : '',
      expiresAt: pkg ? (Number(pkg.expiration_time || 0) || null) : null,
    }
  }
} catch (err) { /* 积分查不到不影响主流程 */ }

// 开放平台账号余额：自有 API Key 模式的头牌（dsh 那套「余额 ¥xx」就是它）
const BALANCE_ENDPOINT = 'https://api.minimax.cn/account/query_balance'
let balance = null
try {
  const res = await fetch(BALANCE_ENDPOINT, {
    headers: { Authorization: 'Bearer ' + token },
    signal: AbortSignal.timeout(15000),
  })
  if (res.ok) {
    const j = await res.json()
    const br = j.base_resp || {}
    if (br.status_code === 0 || br.status_code === undefined) {
      const num = (v) => {
        const n = Number(String(v == null ? '0' : v))
        return Number.isFinite(n) ? n : 0
      }
      balance = {
        ok: true,
        currency: 'CNY',
        available: num(j.available_amount),
        cash: num(j.cash_balance),
        voucher: num(j.voucher_balance),
        credit: num(j.credit_balance),
        owed: num(j.owed_amount),
        at: Date.now(),
      }
    } else {
      balance = { ok: false, reason: br.status_msg || '余额接口返回异常', at: Date.now() }
    }
  } else {
    balance = { ok: false, reason: '余额接口返回 ' + res.status, at: Date.now() }
  }
} catch (err) {
  balance = { ok: false, reason: '余额查询失败：' + err.message, at: Date.now() }
}

// 订阅健康度：先看 M Plan 本身有没有问题，再谈走哪条线
const intervalStatus = Number(pool.current_interval_status || 0)
const weeklyStatus = Number(pool.current_weekly_status || 0)
const exhausted = weeklyStatus === 2 || intervalStatus === 2
// 积分兜底可用性：开关开着 **且** 还有余额才算数（历史已扣过积分不代表现在还能续跑）
const creditFallbackAvailable = !!(credits && credits.fallbackEnabled && credits.remaining > 0)
// 哪一档用尽了要分开说，不能把「5 小时窗口用尽」说成「周额度用尽」
const exhaustedScope = intervalStatus === 2 && weeklyStatus === 2 ? 'both'
  : (intervalStatus === 2 ? 'interval' : (weeklyStatus === 2 ? 'weekly' : ''))
const exhaustedLabel = exhaustedScope === 'both' ? '5 小时窗口与周额度都已用尽'
  : (exhaustedScope === 'interval' ? '5 小时窗口已用尽'
    : (exhaustedScope === 'weekly' ? '周额度已用尽' : '正常'))
const plan = {
  status: exhausted ? 'exhausted' : 'ok',
  exhaustedScope: exhaustedScope,
  intervalStatus: intervalStatus,
  weeklyStatus: weeklyStatus,
  credits: credits ? credits.remaining : null,
  creditsUsed: credits ? credits.used : null,
  creditsTotal: credits ? credits.total : null,
  hasFallback: creditFallbackAvailable,
  // 周额度用尽后能不能继续跑：积分兜底开着且有余额 = 能跑（自动改扣积分）
  usable: !exhausted || creditFallbackAvailable,
  // 正在用积分兜底：额度已尽 + 兜底可用 + 积分已经被扣过
  creditCovering: exhausted && creditFallbackAvailable && credits.used > 0,
  creditFallbackEnabled: credits ? !!credits.fallbackEnabled : false,
  creditPackageName: credits ? credits.packageName : '',
  creditExpiresAt: credits ? credits.expiresAt : null,
}
const intervalUsed = pct(pool.current_interval_used_percent)
const intervalTotal = pct(pool.current_interval_total_percent)
const weeklyUsed = pct(pool.current_weekly_used_percent)
const weeklyTotal = pct(pool.current_weekly_total_percent)

const provider = await detectRoute()

const snapshot = {
  ok: true,
  updatedAt: new Date().toISOString(),
  tier: 'M Plan',
  ownKey: provider.ownKey,
  provider: provider.provider,
  route: provider.ownKey ? 'own-key' : 'managed',
  model: provider.model,
  routeSource: provider.source,
  defaultModel: provider.defaultModel,
  plan: plan,
  balance: balance,
  interval: {
    label: '5 小时窗口',
    used: intervalUsed,
    total: intervalTotal,
    remaining: Math.max(0, intervalTotal - intervalUsed),
    resetInMs: pool.remains_time ?? null,
    resetIn: humanDuration(pool.remains_time),
  },
  weekly: {
    label: '周窗口',
    used: weeklyUsed,
    total: weeklyTotal,
    remaining: Math.max(0, weeklyTotal - weeklyUsed),
    resetInMs: pool.weekly_remains_time ?? null,
    resetIn: humanDuration(pool.weekly_remains_time),
  },
}

if (!has('--no-write') && SNAPSHOT) {
  try {
    fs.mkdirSync(path.dirname(SNAPSHOT), { recursive: true })
    fs.writeFileSync(SNAPSHOT, JSON.stringify(snapshot, null, 2) + '\n', 'utf8')
  } catch (err) {
    console.error('写桌宠快照失败（不影响查询结果）：' + err.message)
  }
}

if (has('--json')) {
  console.log(JSON.stringify(snapshot, null, 2))
} else {
  console.log('MiniMax Code 流量用量')
  console.log('数据时间：' + new Date().toLocaleString('zh-CN'))
  console.log('凭据来源：' + path.basename(path.dirname(file)))
  console.log('')
  console.log('5 小时窗口：已用 ' + intervalUsed + '%  /  剩余 ' + snapshot.interval.remaining + '%   （' + snapshot.interval.resetIn + '后重置）')
  console.log('周窗口    ：已用 ' + weeklyUsed + '%  /  剩余 ' + snapshot.weekly.remaining + '%   （' + snapshot.weekly.resetIn + '后重置）')
  console.log('')
  console.log('M 订阅：' + (plan.status === 'exhausted' ? exhaustedLabel : '正常') +
    (plan.credits === null ? '' : '，积分余额 ' + plan.credits + (plan.creditsUsed ? '（已用 ' + plan.creditsUsed + '）' : '')) +
    (plan.status === 'exhausted' && !plan.hasFallback ? '（无积分兜底，切回 M Plan 会 429）' :
      (plan.status === 'exhausted' && plan.creditCovering ? '（已自动改扣积分，仍可继续用）' :
       (plan.status === 'exhausted' ? '（积分兜底已开启且有余额，可用积分续跑）' : ''))))
  console.log('流量走向：' + (provider.ownKey ? ('自有 API Key（' + (provider.provider || 'api key') + '），不消耗 M Plan') : '托管 M Plan'))
  console.log('  判据：' + (provider.source === 'session' ? ('最近实际调用 ' + provider.model) : (provider.source === 'config' ? ('config.yaml 默认模型 ' + (provider.model || '未设置')) : '无法判定')))
  if (provider.source === 'session' && provider.defaultModel && provider.defaultModel !== provider.model) {
    console.log('  注意：默认模型还是 ' + provider.defaultModel + '，新会话可能走别的线路。')
  }
  if (balance && balance.ok) {
    console.log('账号余额：¥' + balance.available.toFixed(2) + '（现金 ¥' + balance.cash.toFixed(2) + ' · 券 ¥' + balance.voucher.toFixed(2) + ' · 授信 ¥' + balance.credit.toFixed(2) + '）')
  if (plan.credits) {
    console.log('积分余额：' + plan.credits + ' 点' + (plan.creditExpiresAt ? '（有效期至 ' + new Date(plan.creditExpiresAt).toLocaleDateString('zh-CN') + '）' : ''))
  }
  } else if (balance && balance.reason) {
    console.log('账号余额：查不到（' + balance.reason + '）')
  }
  if (provider.ownKey) {
    console.log('上面的 M Plan 窗口只是参考值，切回 Token Plan 才会真的扣。')
  } else if (weeklyUsed >= 90) {
    console.log('')
    console.log('⚠ 周额度已用超过 90%。5 小时窗口和周窗口是同一个 general 池子的两个维度，')
    console.log('  周额度是硬门槛，5 小时还剩多少都救不了；图片模型同样吃这个池子。')
    if (plan.creditCovering) {
      console.log('  好消息：积分兜底已生效，超出周额度的部分正在自动扣积分，**不会 429**，能继续用。')
      console.log('  已用积分 ' + plan.creditsUsed + ' / ' + plan.creditsTotal + ' 点，剩余 ' + plan.credits + ' 点。')
      console.log('  积分用完后才会真的报错；到时候要么等周额度重置（' + snapshot.weekly.resetIn + '），')
      console.log('  要么再买积分包，要么改走开放平台自有 key（config.yaml 注册 custom_provider，')
      console.log('  api: anthropic-messages + baseURL: https://api.minimax.cn/anthropic/v1 + authMode: api-key）。')
    } else if (plan.hasFallback) {
      console.log('  积分兜底已开启，额度用尽后会自动改扣积分（余额 ' + plan.credits + ' 点），不会 429。')
    } else {
      console.log('  ⚠ 没有积分兜底（积分余额为 0），切回 M Plan 会直接 429。')
      console.log('  签到积分一般不能用于图像/视频生成；建议买积分包或等周额度重置。')
    }
  }
  console.log('')
  console.log(has('--no-write') || !SNAPSHOT ? '（未写桌宠快照）' : '已刷新桌宠气泡快照：' + SNAPSHOT)
}
