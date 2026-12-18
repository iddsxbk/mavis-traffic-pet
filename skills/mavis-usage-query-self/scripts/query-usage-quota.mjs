#!/usr/bin/env node
/**
 * Mavis 额度查询（自用版）—— 查询 MiniMax Code 账号的 M Plan 额度窗口。
 *
 * ⚠️ 本文件只随 **GitHub 完整包** 分发（自用），**不上架包不含本文件**。
 *    上架包里的 `scripts/query-usage.mjs` 是纯离线归并器，只吃宿主 `usage_get` 的返回值。
 *
 * 用法：
 *   node query-usage-quota.mjs                 # 查询 + 打印摘要（不写任何文件）
 *   node query-usage-quota.mjs --json          # 只输出 JSON
 *   node query-usage-quota.mjs --write <path>  # 额外把快照写到指定路径（例如桌面桌宠页面目录）
 *   node query-usage-quota.mjs --data-dir <dir>          # 指定 MCode 数据目录
 *   node query-usage-quota.mjs --auth-file <path>        # 多账号时指定用哪个 auth.json
 *   node query-usage-quota.mjs --account <key>            # 同一文件里有多条账号时指定用哪条
 *
 * 数据目录解析顺序：
 *   --data-dir 参数 → MINIMAX_DATA_DIR / MAVIS_DATA_DIR / MCODE_DATA_DIR / MINIMAX_HOME 环境变量 → ~/.minimax
 *
 * 写文件策略：**默认不写任何文件**。只有显式给了 `--write <path>` 才落盘，
 * 避免往受管的插件安装目录里塞运行时状态（升级时会被原子替换）。
 */

import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'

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
const WRITE_PATH = val('--write') ? path.resolve(val('--write')) : null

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

/** 在 auth 目录下递归找所有 auth.json（不同 profile 目录名可能不同） */
function findAuthFiles(dir, depth = 0, out = []) {
  if (depth > 3 || !fs.existsSync(dir)) return out
  let entries = []
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true })
  } catch {
    return out
  }
  for (const e of entries) {
    if (e.isFile() && e.name === 'auth.json') out.push(path.join(dir, e.name))
    else if (e.isDirectory()) findAuthFiles(path.join(dir, e.name), depth + 1, out)
  }
  return out
}

/**
 * 取本机登录态。多账号 / 多环境时**不猜**：直接报错并列出候选，让调用方用 --auth-file / --account 指定。
 */
function readAccessToken() {
  const explicit = val('--auth-file')
  const candidates = explicit ? [path.resolve(explicit)] : findAuthFiles(path.join(DATA_DIR, 'auth'))
  if (!candidates.length) {
    return { token: null, reason: '未找到登录凭据（' + path.join(DATA_DIR, 'auth') + ' 下没有 auth.json）' }
  }
  const withToken = []
  for (const file of candidates) {
    let raw = null
    try {
      raw = JSON.parse(fs.readFileSync(file, 'utf8'))
    } catch (err) {
      return { token: null, reason: '读取登录凭据失败：' + err.message }
    }
    const records = raw.records || {}
    for (const key of Object.keys(records)) {
      const rec = records[key]
      if (rec && rec.accessToken) withToken.push({ file: file, key: key, token: rec.accessToken })
    }
  }
  if (!withToken.length) {
    return { token: null, reason: '登录凭据里没有 accessToken，可能需要重新登录' }
  }
  const wantAccount = val('--account')
  if (wantAccount) {
    const hit = withToken.find((c) => c.key === wantAccount)
    if (!hit) {
      return { token: null, reason: '--account ' + wantAccount + ' 不在凭据里，可选：' + withToken.map((c) => c.key).join(', ') }
    }
    return { token: hit.token, source: '本机登录态（' + hit.key + '）' }
  }
  if (withToken.length > 1) {
    const list = withToken.map((c) => c.file + ' :: ' + c.key).join(' | ')
    return { token: null, reason: '本机有多个登录账号，不敢替你猜 —— 用 --auth-file <路径> 和/或 --account <key> 指定（候选：' + list + '）' }
  }
  return { token: withToken[0].token, source: '本机登录态' }
}

/**
 * 看当前默认模型走的是哪条线。
 * 走 custom_provider（且 baseURL 不是托管网关）= 自有 API Key，不消耗 M Plan 额度。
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

const { token, reason, source } = readAccessToken()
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

/**
 * 业务错误必须当错误处理：base_resp.status_code 非 0，或额度池为空，
 * 都直接报错退出 —— 不能把缺失字段按 0% 输出成「M 订阅：正常」。
 */
const baseResp = (payload && payload.base_resp) || null
if (baseResp && baseResp.status_code != null && Number(baseResp.status_code) !== 0) {
  const msg = '额度接口返回业务错误：status_code=' + baseResp.status_code + ' status_msg=' + (baseResp.status_msg || '（无）')
  console.error(msg)
  console.error(JSON.stringify({ ok: false, error: msg, updatedAt: new Date().toISOString() }, null, 2))
  process.exit(4)
}
const modelRemains = (payload && payload.model_remains) || null
if (!Array.isArray(modelRemains) || !modelRemains.length) {
  const msg = '额度接口没有返回额度池（model_remains 为空）—— 该账号可能没有 M Plan 订阅，或接口结构变了'
  console.error(msg)
  console.error(JSON.stringify({ ok: false, error: msg, updatedAt: new Date().toISOString() }, null, 2))
  process.exit(4)
}
const pool = modelRemains[0] || {}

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

// 开放平台账号余额：自有 API Key 模式的头牌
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

const intervalStatus = Number(pool.current_interval_status || 0)
const weeklyStatus = Number(pool.current_weekly_status || 0)
const exhausted = weeklyStatus === 2 || intervalStatus === 2
const creditFallbackAvailable = !!(credits && credits.fallbackEnabled && credits.remaining > 0)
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
  usable: !exhausted || creditFallbackAvailable,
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

if (WRITE_PATH) {
  try {
    fs.mkdirSync(path.dirname(WRITE_PATH), { recursive: true })
    fs.writeFileSync(WRITE_PATH, JSON.stringify(snapshot, null, 2) + '\n', 'utf8')
  } catch (err) {
    console.error('写快照失败（不影响查询结果）：' + err.message)
  }
}

if (has('--json')) {
  console.log(JSON.stringify(snapshot, null, 2))
} else {
  console.log('MiniMax Code 流量用量')
  console.log('数据时间：' + new Date().toLocaleString('zh-CN'))
  console.log('登录态：' + source)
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
    } else if (plan.hasFallback) {
      console.log('  积分兜底已开启，额度用尽后会自动改扣积分（余额 ' + plan.credits + ' 点），不会 429。')
    } else {
      console.log('  ⚠ 没有积分兜底（积分余额为 0），切回 M Plan 会直接 429。')
    }
  }
  console.log('')
  console.log(WRITE_PATH ? '已写入快照：' + WRITE_PATH : '（未写任何文件；需要快照请加 --write <路径>）')
}