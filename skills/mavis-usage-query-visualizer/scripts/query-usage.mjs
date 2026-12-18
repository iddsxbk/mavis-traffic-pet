#!/usr/bin/env node
/**
 * Mavis 用量归并器 —— 把宿主 `usage_get` 能力返回的数据整理成可直接汇报 / 渲染的数据集。
 *
 * 设计约束（官方市场分发要求，务必保持）：
 *   1. 不发起任何网络请求；
 *   2. 不读取宿主任何文件（登录态、状态库、配置一律不碰）；
 *   3. 不向插件安装目录（或任何目录）写入运行时文件；
 *   4. 只做纯计算：输入 = 宿主 usage_get 的返回值，输出 = 归并后的数据集。
 *
 * 缺失语义（重要）：**缺失 / 非法字段一律记为 null（未知），绝不当成 0**。
 *   只有上游明确给出的 0 才是 0。依赖缺失字段的比率（缓存命中率）与汇总（总量）
 *   一律标记为未知，并在 totals.complete / totals.incompleteDates 里说明缺哪几天。
 *
 * 用法：
 *   node query-usage.mjs --input usage.json            # 从文件读
 *   node query-usage.mjs --input -                     # 从 stdin 读
 *   node query-usage.mjs --input usage.json --days 7   # 取最近 N 天（默认 7）
 *   node query-usage.mjs --input usage.json --json     # 输出 JSON（可视化技能直接用）
 *
 * 输入格式（三种都认）：
 *   A. usage_get 工具的完整返回：{ "ok": true, "usage": { "date_model_usage": [...] } }
 *   B. 只含 usage 的对象：             { "date_model_usage": [...] }
 *   C. 直接是每日数组：               [ { "date": "...", "total_input_token": 0, ... } ]
 *
 * 口径见 skills/mavis-usage-query-visualizer/references/data-schema.json。
 */

import fs from 'node:fs'

const argv = process.argv.slice(2)
const has = (f) => argv.includes(f)
const val = (f) => {
  const i = argv.indexOf(f)
  return i >= 0 && argv[i + 1] ? argv[i + 1] : null
}

const DAYS = Math.max(1, Math.min(365, Number(val('--days') || 7)))

function readInput() {
  const src = val('--input')
  if (!src) {
    console.error('用法：node query-usage.mjs --input <usage_get 返回的 json 文件> [--days N] [--json]')
    process.exit(2)
  }
  let text = ''
  try {
    text = src === '-' ? fs.readFileSync(0, 'utf8') : fs.readFileSync(src, 'utf8')
  } catch (err) {
    console.error('读取输入失败：' + err.message)
    process.exit(2)
  }
  try {
    return JSON.parse(text)
  } catch (err) {
    console.error('输入不是合法 JSON：' + err.message)
    process.exit(2)
  }
}

/** 读成 number 或 null：缺失 / 空串 / 非法值一律 null（未知），明确的 0 才是 0 */
function readNum(v) {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}
const round2 = (n) => Math.round(n * 100) / 100

/** 缓存命中率：分母为 0、字段缺失或非法时是 null（未知），绝不用 0 冒充 */
function cacheHitPercent(cacheReadToken, inputToken) {
  if (cacheReadToken === null || inputToken === null) return null
  if (!(inputToken > 0)) return null
  return round2((cacheReadToken / inputToken) * 100)
}

function normalizeEntry(e) {
  const inputToken = readNum(e.total_input_token)
  const outputToken = readNum(e.total_output_token)
  const cacheReadToken = readNum(e.total_cache_read_token)
  const models = Array.isArray(e.models) ? e.models.map((m) => {
    const mi = readNum(m.input_token)
    const mo = readNum(m.output_token)
    const mc = readNum(m.cache_read_token)
    return {
      model: String(m.model || 'unknown'),
      totalToken: (mi === null || mo === null) ? null : mi + mo,
      inputToken: mi,
      cacheReadToken: mc,
      outputToken: mo
    }
  }) : []
  return {
    date: String(e.date || ''),
    totalToken: (inputToken === null || outputToken === null) ? null : inputToken + outputToken,
    inputToken: inputToken,
    cacheReadToken: cacheReadToken,
    outputToken: outputToken,
    cacheHitPercent: cacheHitPercent(cacheReadToken, inputToken),
    models: models
  }
}

const raw = readInput()
let usage = raw
if (raw && typeof raw === 'object' && !Array.isArray(raw) && raw.usage && typeof raw.usage === 'object') {
  usage = raw.usage
}

/** 业务错误要当成错误，不能把缺失字段按 0% 输出成「正常」 */
if (usage && typeof usage === 'object' && !Array.isArray(usage)) {
  const br = usage.base_resp
  if (br && br.status_code != null && Number(br.status_code) !== 0) {
    console.error('宿主用量接口返回业务错误：status_code=' + br.status_code + ' status_msg=' + (br.status_msg || '（无）'))
    process.exit(2)
  }
}

let entries = usage
if (usage && typeof usage === 'object' && !Array.isArray(usage)) {
  entries = usage.date_model_usage
}
if (!Array.isArray(entries)) {
  console.error('输入里没有 date_model_usage 数组 —— 请确认传的是宿主 usage_get 的返回值')
  process.exit(2)
}
if (!entries.length) {
  console.error('date_model_usage 是空数组 —— 宿主没有返回任何每日用量')
  process.exit(2)
}

const normalized = entries.map(normalizeEntry).filter((e) => e.date)
normalized.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
const daily = normalized.slice(-DAYS)

const modelsMap = new Map()
const incompleteDates = []
let sumTotal = 0
let sumInput = 0
let sumCacheRead = 0
let sumOutput = 0
let allComplete = true
let activeDays = 0
let peak = null
for (const d of daily) {
  const dayComplete = d.totalToken !== null && d.inputToken !== null && d.outputToken !== null && d.cacheReadToken !== null
  if (!dayComplete) {
    allComplete = false
    incompleteDates.push(d.date)
  }
  if (d.totalToken !== null) {
    sumTotal += d.totalToken
    if (d.totalToken > 0) activeDays += 1
    if (!peak || d.totalToken > peak.totalToken) peak = d
  }
  if (d.inputToken !== null) sumInput += d.inputToken
  if (d.cacheReadToken !== null) sumCacheRead += d.cacheReadToken
  if (d.outputToken !== null) sumOutput += d.outputToken
  for (const m of d.models) {
    const cur = modelsMap.get(m.model) || { model: m.model, totalToken: 0, inputToken: 0, cacheReadToken: 0, outputToken: 0, complete: true }
    if (m.totalToken === null) {
      cur.complete = false
      cur.totalToken = null
    } else if (cur.totalToken !== null) {
      cur.totalToken += m.totalToken
    }
    if (m.inputToken !== null) cur.inputToken += m.inputToken
    if (m.cacheReadToken !== null) cur.cacheReadToken += m.cacheReadToken
    if (m.outputToken !== null) cur.outputToken += m.outputToken
    modelsMap.set(m.model, cur)
  }
}
const models = [...modelsMap.values()]
  .map((m) => (m.complete ? m : { ...m, totalToken: null }))
  .sort((a, b) => (b.totalToken || 0) - (a.totalToken || 0))

const out = {
  updatedAt: new Date().toISOString(),
  source: 'usage_get',
  days: daily.length,
  complete: allComplete,
  range: { from: daily[0].date, to: daily[daily.length - 1].date },
  daily: daily,
  models: models,
  totals: {
    totalToken: allComplete ? sumTotal : null,
    inputToken: allComplete ? sumInput : null,
    cacheReadToken: allComplete ? sumCacheRead : null,
    outputToken: allComplete ? sumOutput : null,
    cacheHitPercent: allComplete && sumInput > 0 ? round2((sumCacheRead / sumInput) * 100) : null,
    activeDays: activeDays,
    peakDate: peak ? peak.date : null,
    peakToken: peak ? peak.totalToken : null,
    complete: allComplete,
    incompleteDates: incompleteDates
  }
}

if (has('--json')) {
  console.log(JSON.stringify(out, null, 2))
} else {
  const nf = new Intl.NumberFormat('zh-CN')
  const pct = (v) => (v == null ? '未知' : v.toFixed(2) + '%')
  const num = (v) => (v == null ? '未知' : nf.format(v))
  console.log('MiniMax Code 用量（宿主 usage_get · 近 ' + daily.length + ' 天 ' + out.range.from + ' ~ ' + out.range.to + '）')
  if (!allComplete) {
    console.log('⚠ 数据不完整：' + incompleteDates.join('、') + ' 有字段缺失，总量与缓存命中率按未知处理（不补零）')
  }
  console.log('总消耗：' + num(out.totals.totalToken) + ' token' + (out.totals.totalToken !== null ? ' · 日均 ' + nf.format(Math.round(out.totals.totalToken / daily.length)) + ' · 有消耗 ' + activeDays + ' 天' : ''))
  if (peak && peak.totalToken > 0) {
    const share = out.totals.totalToken ? (peak.totalToken / out.totals.totalToken * 100).toFixed(1) : '未知'
    console.log('峰值日：' + peak.date + '（' + nf.format(peak.totalToken) + ' token' + (share === '未知' ? '' : '，占 ' + share + '%') + '）')
  }
  console.log('缓存命中：' + pct(out.totals.cacheHitPercent) + (out.totals.cacheReadToken !== null ? '（' + nf.format(out.totals.cacheReadToken) + ' / ' + nf.format(out.totals.inputToken) + '）' : ''))
  console.log('模型构成：')
  if (!models.length) {
    console.log('  （无模型明细）')
  }
  for (const m of models) {
    const share = (m.totalToken !== null && out.totals.totalToken) ? (m.totalToken / out.totals.totalToken * 100).toFixed(4) : '未知'
    console.log('  ' + m.model + '  ' + num(m.totalToken) + ' token（' + share + '%）')
  }
  console.log('')
  console.log('（本脚本只做计算：不联网、不读宿主文件、不写任何文件；缺失字段一律记为未知，不补零）')
}