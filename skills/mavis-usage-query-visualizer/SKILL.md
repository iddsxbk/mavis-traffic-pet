---
name: mavis-usage-query-visualizer
description: 把 Mavis 流量查询拿到的额度窗口与近 7 天每日 token 用量渲染成 mavis.widget.v1 交互式组件——默认是渲染在 MiniMax Code 对话区内部的「Mavis 内部桌宠」卡片（大头形象 + 额度气泡 + 近 7 天柱状图），也支持完整仪表盘（KPI 卡 + 每日消耗柱状图 + 模型占比 + 可点击追问）。当用户要"桌宠""宠物""看看额度""还剩多少""图表""看板""可视化"地看额度或 token 消耗、要看近 7 天用量趋势或模型占比时使用。
---

# Mavis 流量用量可视化

把业务技能 `mavis-usage-query` 已经产出的结构化结果，渲染成 **MiniMax Code 内部** 的交互式组件。

## 两种形态（默认是宠物卡）

| 形态 | 什么时候出 | 规范 |
| --- | --- | --- |
| **内部桌宠卡片**（默认） | 用户问额度 / 桌宠 / 还剩多少 / 看看用量 | `references/pet-widget.md` |
| 完整仪表盘 | 用户要"图表""看板""明细""模型构成""趋势" | `references/examples.md` |

两者都是 `<mavis-widget>`，只是组件形态不同；**都不会在桌面上开窗口**。
桌面桌宠（`appearance` 的 `pet` 槽位，当前默认关闭）与 Code 窗口内的浮动挂件都是另外两套独立实现，与本技能互不影响。

## 职责边界（硬约束）

- 本技能 **不取数**：不发任何网络请求、不重复调用鉴权接口、不自己查额度。
- 数据只能来自业务技能已经产出的结果：
  - 额度窗口（5 小时窗口 / 周窗口的已用百分比与重置倒计时）——来自 `scripts/query-usage.mjs` 的输出；
  - 每日 token 用量与模型构成——来自宿主 `usage_get` 工具返回的 `date_model_usage`。
- 只做转换：把已有行渲染成 Widget。**不补造行、不重算口径、不发明结论。**
- 真实数据长什么样就画什么样：某天为 0 就画 0，某个模型占比 0.0003% 就写 0.0003%，不为了"好看"补零或凑比例。

## 开始前必读

1. `references/genui-widget/GENUI-WIDGET.md` —— 完整基础契约（DSL、安全、主题、渲染器、交互）。
2. `references/genui-widget/references/color-system.md` —— `--mw-*` 令牌与 Chart.js 取色方式。
3. `references/pet-widget.md` —— **内部桌宠卡片**的模板与硬约束（默认形态）。
4. `references/data-schema.json` —— 字段口径（哪些字段能相加、哪些不能）。
5. `references/components.md` —— 组件配方与选择规则。
6. `references/examples.md` —— 完整仪表盘的一份完整可用的示例实现。

## 何时出图，何时只出文字

出图（`kind="dashboard"`）：

- 用户明确要图表 / 看板 / 可视化 / 桌宠 / 额度；
- 近 7 天里有 ≥6 个数据点需要比较（≥6 点用 Chart.js；≤5 点用 CSS/SVG）；
- 需要同时看额度窗口状态与用量趋势。

只出文字（**不生成 Widget**）：

- 近 7 天全部为 0 —— 没有消耗趋势可画；
- 用户只问一个具体数字（"还剩多少额度？"）且没有任何图可画；
- 拿不到 `date_model_usage`，手里只有额度窗口 —— 此时**不要**用额度百分比凑一条假曲线，改出文字表格。

## 数据准备

1. 跑 `node "scripts/query-usage.mjs" --json` 拿额度窗口（路径相对本技能目录；独立技能形态请加 `--no-write`）。
2. 加载宿主 `app-manage` 技能，调用 `usage_get` 工具拿 `usage.date_model_usage`。
3. 取 `date_model_usage` 数组**最后 7 条**（按 `date` 升序，最新一天在末尾）。
4. 按 `references/data-schema.json` 的口径归并：
   - 每日 `totalToken` = 当天 `total_input_token + total_output_token`（`total_input_token` 已含缓存读取，**不要**再加一次 `total_cache_read_token`）；
   - 每个模型的 `totalToken` = 该模型 `input_token + output_token`（同理，**不要**用它自带的 `total_token` 字段，那个口径重复计了缓存）；
   - `cacheHitPercent` = 当天 `total_cache_read_token / total_input_token * 100`（百分数，口径以 `references/data-schema.json` 为准；`total_input_token` 为 0 或缺失时标记为未知/null，不要写 0）。
5. 空数组、字段缺失或接口报错时，走"错误/空状态"处理，不要用 0 冒充真实用量。

## 渲染规则

- `kind="dashboard"`，`capabilities="resize,sendPrompt"`，`streaming="html-first"`，`theme="app"`，`token-set="mavis.semantic.v1"`。
- 主题敏感样式只用宿主令牌：`--mw-bg` `--mw-surface` `--mw-surface-muted` `--mw-text` `--mw-text-muted` `--mw-text-subtle` `--mw-border` `--mw-accent` `--mw-success` `--mw-warning` `--mw-danger` `--mw-chart-1..6` `--mw-chart-grid` `--mw-chart-axis`。
  **禁止**自定义别名（如 `--mw-fg`）、**禁止** `var(--mw-*, #xxx)` 兜底值、**禁止**硬编码 hex。
- Chart.js 颜色从 `window.mavisTheme.tokens` 读取，并监听 `mavis:theme-change` 重刷。
- 数据只从 `window.__mavisData['main']` 读，不从 DOM 反查，不在脚本里再抄一份数据集。
- 每日消耗用 Chart.js（7 个数据点 ≥ 6）；模型占比只有 2–3 条，**用 CSS bench 条**，不另起一个 Chart.js 图。
- 每个 canvas 必须包在有显式高度的容器里（如 `height: 168px`）。
- 宠物卡的头像用 `references/mascot/mavis-avatar.datauri.txt` 的 data URI 内联（透明底粉毛 chibi，128×128 调色板 PNG，data URI 约 7.4 KB 字符），卡片里显示 120×120 且**不画底色方块**；**禁止**远程图片或本机路径。

## 交互

**点大头必须有反馈**（参考 DeepSeek 鲸鱼挂件）：叫声 + 台词气泡 + 挤压动画。
声音用 Web Audio 现场合成，不加载任何音频文件（沙箱里也不能外链）；
台词按周额度水位分档；`prefers-reduced-motion` 时只关动画，气泡和声音保留。

`sendPrompt` 只做 2–4 个高价值目标，不要每个数据点都挂：

- 宠物卡「看近 7 天明细」→ 请求展开完整仪表盘；
- 宠物卡「刷新额度数据」→ 请求重新查一次额度窗口；
- 峰值日（点击柱子）→ 问"这一天为什么消耗这么多"；
- 周额度 KPI 卡（已用 ≥90% 时）→ 问"周额度用满怎么办"；
- 模型占比行 → 问"用量主要来自哪个模型"。

`sendPrompt` 的 `text` 与 `metadata.userIntent` **必须与对话语言一致**（中文会话就全中文）。必须用 `addEventListener` 绑定，禁止内联 `onclick`；禁止 `submitForm`。

## 最终输出

- 最终消息里输出**恰好一个** `<mavis-widget>` 块，发完不再调用任何工具。
- Widget 前后各最多一句人话；不要在 Widget 外重复 KPI 表格或再写一份分析。
- `<mavis-fallback>` 写 2–4 句结论 + top 3–5 个数据点，Host 渲染失败时它就是答案。
- `mavis-meta.interactions[].capability` 必须是 `"sendPrompt"`。

## 边界

- 不在 Widget 里写任何密钥、令牌、本机路径或环境变量。
- 不在 Widget 里发请求、不读 cookie / localStorage。
- 数据快照带更新时间，结论里要能看出数据截止时间。
