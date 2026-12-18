---
name: mavis-usage-query-visualizer
description: 把 Mavis 用量统计拿到的数据渲染成 mavis.widget.v1 交互式组件——默认是渲染在 MiniMax Code 对话区内部的「Mavis 内部桌宠」卡片（大头形象 + 气泡 + 近 7 天柱状图），也支持完整仪表盘（KPI 卡 + 每日消耗柱状图 + 模型占比 + 可点击追问）。当用户要「桌宠」「宠物」「看看用量」「用了多少 token」「图表」「看板」「可视化」地看 token 消耗、要看近 7 天用量趋势或模型占比时使用。
---

# Mavis 流量用量可视化

把业务技能 `mavis-usage-query` 已经产出的结构化结果，渲染成 **MiniMax Code 内部** 的交互式组件。

## 两种形态（默认是宠物卡）

| 形态 | 什么时候出 | 规范 |
| --- | --- | --- |
| **内部桌宠卡片**（默认） | 用户问用量 / 桌宠 / 用了多少 | `references/pet-widget.md` |
| 完整仪表盘 | 用户要「图表」「看板」「明细」「模型构成」「趋势」 | `references/examples.md` |

两者都是 `<mavis-widget>`，只是组件形态不同；**都不会在桌面上开窗口**。

## 职责边界（硬约束）

- 本技能 **不取数**：不发任何网络请求、不重复调用鉴权接口、不自己查额度。
- 数据只能来自业务技能已经产出的结果：
  - 每日 token 用量与模型构成——来自业务技能 `mavis-usage-query` 归并后的数据集；
  - 额度窗口（5 小时 / 周限额）——**可选字段**，自用包才有；没有就整块隐藏，不要编。
- 只做转换：把已有行渲染成 Widget。**不补造行、不重算口径、不发明结论。**
- 真实数据长什么样就画什么样：某天为 0 就画 0，某个模型占比 0.0003% 就写 0.0003%，不为了「好看」补零或凑比例。

## 开始前必读

1. `references/genui-widget/GENUI-WIDGET.md` —— 完整基础契约（DSL、安全、主题、渲染器、交互）。
2. `references/genui-widget/references/color-system.md` —— `--mw-*` 令牌与 Chart.js 取色方式。
3. `references/pet-widget.md` —— **内部桌宠卡片** 的模板与硬约束（默认形态）。
4. `references/data-schema.json` —— 字段口径（哪些字段能相加、哪些不能）。
5. `references/components.md` —— 组件配方与选择规则。
6. `references/examples.md` —— 完整仪表盘的一份完整可用的示例实现。

## 何时出图，何时只出文字

出图（`kind="dashboard"`）：

- 用户明确要图表 / 看板 / 可视化 / 桌宠 / 用量；
- 近 7 天里有 ≥6 个数据点需要比较（≥6 点用 Chart.js；≤5 点用 CSS/SVG）；
- 需要同时看用量趋势与模型构成。

只出文字（**不生成 Widget**）：

- 近 7 天全部为 0 —— 没有消耗趋势可画；
- 用户只问一个具体数字（「今天用了多少 token？」）且没有任何图可画；
- 拿不到每日用量数据 —— 此时**不要**用别处的数字凑一条假曲线，改出文字表格。

## 数据准备

1. 跑业务技能的归并脚本拿结构化数据集：

   ```bash
   node "scripts/query-usage.mjs" --input <usage_get 返回的 json 路径> --days 7 --json
   ```

   路径相对本技能目录 —— 脚本就在技能目录自己的 `scripts/` 下。
   输入文件的来源与准备方式见 `mavis-usage-query` 技能（宿主 `usage_get` 的返回值，落在临时目录）。

2. 读输出里的 `daily` / `models` / `totals`，口径以 `references/data-schema.json` 为准：
   - 每日 `totalToken` = 当天 `total_input_token + total_output_token`（已含缓存读取，**不要**再加一次 `total_cache_read_token`）；
   - 每个模型的 `totalToken` = 该模型 `input_token + output_token`（同理，**不要**用它自带的 `total_token` 字段，那个口径重复计了缓存）；
   - `cacheHitPercent` = 当天 `total_cache_read_token / total_input_token * 100`（百分数；`total_input_token` 为 0 或缺失时标记为未知/null，**不要**写 0）。

3. 空数组、字段缺失或接口报错时，走「错误/空状态」处理，不要用 0 冒充真实用量。
   归并器在字段缺失时给的是 **null（未知）**，并在 `totals.complete=false` 时列出缺失日期 ——
   照实渲染成「未知」/「—」，**不要**用 0 冒充，也不要拿已知的部分累加成「正常总量」。

## 渲染规则

- `kind="dashboard"`，`capabilities="resize,sendPrompt"`，`streaming="html-first"`，`theme="app"`，`token-set="mavis.semantic.v1"`。
- 主题敏感样式只用宿主令牌：`--mw-bg` `--mw-surface` `--mw-surface-muted` `--mw-text` `--mw-text-muted` `--mw-text-subtle` `--mw-border` `--mw-accent` `--mw-success` `--mw-warning` `--mw-danger` `--mw-chart-1..6` `--mw-chart-grid` `--mw-chart-axis`。
- **禁止**自定义别名（如 `--mw-fg`）、**禁止** `var(--mw-*, #xxx)` 兜底值、**禁止**硬编码 hex。
- Chart.js 颜色从 `window.mavisTheme.tokens` 读取，并监听 `mavis:theme-change` 重刷。
- 数据只从 `window.__mavisData['main']` 读，不从 DOM 反查，不在脚本里再抄一份数据集。
- 每日消耗用 Chart.js（7 个数据点 ≥ 6）；模型占比只有 2–3 条，**用 CSS bench 条**，不另起一个 Chart.js 图。
- 每个 canvas 必须包在有显式高度的容器里（如 `height: 168px`）。
- 宠物卡的头像用 `references/mascot/mavis-avatar.datauri.txt` 的 data URI 内联（透明底粉毛 chibi，128×128 调色板 PNG，data URI 约 7.4 KB 字符），卡片里显示 120×120 且**不画底色方块**；**禁止**远程图片或本机路径。
- 可空的数值（缓存命中率、总量等）在模板里必须判空显示「—」/「未知」，**禁止**直接 `.toFixed()` 空值。
- **宠物卡的气泡正文必须渲染真实用量摘要**：区间总量 / 日均 / 有消耗天数 / 峰值日 / 缓存命中率，
  从 `d.totals` / `d.days` 取；额度窗口缺失时也不该只剩一句问候语。
- **额度数据缺失时，点击台词走中性台词池**（只谈已知的 token 用量，或提示去宿主「用量」面板看），
  不许出现「额度宽裕」「余额见底」这类没有数据支撑的说法；只有对应窗口的 `used` 存在时才按水位分档，
  周窗口的数据也不能拿来推断 5 小时窗口。
- **数据点计数口径统一**：`daily` 里的**有效行数**（真实的零消耗日也算一个数据点），
  与 `components.md`、`examples.md` 保持一致。

## 交互

**点大头必须有反馈**（参考 DeepSeek 鲸鱼挂件）：叫声 + 台词气泡 + 挤压动画。
声音用 Web Audio 现场合成，不加载任何音频文件（沙箱里也不能外链）；
台词按用量水位分档；`prefers-reduced-motion` 时只关动画，气泡和声音保留。

`sendPrompt` 只做 2–4 个高价值目标，不要每个数据点都挂：

- 宠物卡「看近 7 天明细」→ 请求展开完整仪表盘；
- 宠物卡「刷新用量数据」→ 请求重新统计一次用量；
- 峰值日（点击柱子）→ 问「这一天为什么消耗这么多」；
- 缓存命中率 KPI 卡（< 50% 时）→ 问「缓存命中率怎么提升」；
- 模型占比行 → 问「用量主要来自哪个模型」。

`sendPrompt` 的 `text` 与 `metadata.userIntent` **必须与对话语言一致**（中文会话就全中文）。必须用 `addEventListener` 绑定，禁止内联 `onclick`；禁止 `submitForm`。

## 最终输出

- 最终消息里输出**恰好一个** `<mavis-widget>` 块，发完不再调用任何工具。
- Widget 前后各最多一句人话；不要在 Widget 外重复 KPI 表格或再写一份分析。
- `<mavis-fallback>` 写 2–4 句结论 + top 3–5 个数据点，Host 渲染失败时它就是答案。
- `mavis-meta.interactions[].capability` 必须是 `"sendPrompt"`。
- **summary、可见结论、`<mavis-fallback>` 三者必须来自同一份 `<mavis-data>` 快照**；
  换快照时三处一起改，总量、峰值日、占比、命中率不能互相打架。

## 边界

- 不在 Widget 里写任何密钥、令牌、本机路径或环境变量。
- 不在 Widget 里发请求、不读 cookie / localStorage。
- 数据快照带更新时间，结论里要能看出数据截止时间。