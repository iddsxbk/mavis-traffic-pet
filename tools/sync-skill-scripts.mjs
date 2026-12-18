#!/usr/bin/env node
/**
 * 把脚本与素材同步进 Skill 目录，让每个 Skill 在「插件内」「独立安装 / 从 Git 导入」两种形态下都自包含。
 *
 * 用法：
 *   node tools/sync-skill-scripts.mjs          同步（覆盖目标文件）
 *   node tools/sync-skill-scripts.mjs --check  只校验，不一致时退出码 1
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const CHECK = process.argv.includes('--check')

const COPIES = [
  // 上架版归并器（纯计算：只吃宿主 usage_get 的返回值）
  { from: 'scripts/query-usage.mjs', to: 'skills/mavis-usage-query/scripts/query-usage.mjs' },
  { from: 'scripts/query-usage.mjs', to: 'skills/mavis-usage-query-visualizer/scripts/query-usage.mjs' },
  // 自用版额度脚本（仅完整包；上架包不含这个技能目录）
  { from: 'scripts/query-usage-quota.mjs', to: 'skills/mavis-usage-query-self/scripts/query-usage-quota.mjs' },
  { from: 'assets/mavis-avatar.png', to: 'skills/mavis-usage-query-visualizer/assets/mavis-avatar.png' }
]

let drift = 0
for (const c of COPIES) {
  const src = path.join(ROOT, c.from)
  const dst = path.join(ROOT, c.to)
  const data = fs.readFileSync(src)
  if (CHECK) {
    const same = fs.existsSync(dst) && fs.readFileSync(dst).equals(data)
    console.log((same ? 'OK    ' : 'DRIFT ') + c.to)
    if (!same) drift += 1
  } else {
    fs.mkdirSync(path.dirname(dst), { recursive: true })
    fs.writeFileSync(dst, data)
    console.log('SYNC  ' + c.to + '  (' + data.length + ' B)')
  }
}

if (drift > 0) {
  console.error('' + drift + ' 个文件与源不一致 —— 跑 node tools/sync-skill-scripts.mjs 同步。')
  process.exit(1)
}