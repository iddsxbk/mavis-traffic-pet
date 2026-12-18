# 组件配方

本插件的用量结果结构固定：近 N 天每日 token 用量 + 模型构成 + 汇总。
额度窗口（`interval` / `weekly`）是**可选字段**——只有自用包会提供；没有就整块隐藏，不要编。
下面这份配方是针对这套结构的领域组件，可以直接照着用。

## 配方 A：用量仪表盘（默认）

**业务问题**：用户想知道「我这段时间烧了多少 token、烧在什么时候、烧在哪个模型上」。

**选择规则**：

- 有效 `daily` 数据点 ≥6 → 用本配方（Chart.js 柱状图）。
  **数据点 = `daily` 里的有效行数，真实的零消耗日也算一个数据点**（口径与 SKILL.md、examples.md 一致）。
- 有效 `daily` 数据点 ≤5 → 降级为配方 B。
- 完全没有 `daily`，或 `daily` 全部为 0 → 不出图，走文字表格。

**输入字段**：

| 字段 | 单位 | 空值策略 | 来源 |
| --- | --- | --- | --- |
| `daily[].date` | YYYY-MM-DD（Asia/Shanghai） | 不可缺 | 业务技能归并结果 |
| `daily[].totalToken` | token | 缺失则该天不画 | 同上 |
| `daily[].inputToken` / `cacheReadToken` / `outputToken` | token | 缺失显示 — | 同上 |
| `daily[].cacheHitPercent` | 百分比 | **可为 null**（分母为 0 = 未知），显示 —，不写 0 | 同上 |
| `daily[].models[].model` | 模型名 | 缺模型的当天不计入模型占比 | 同上 |
| `totals.peakDate` / `totals.peakToken` | 日期 / token | 缺失则不渲染峰值日交互 | 由 `daily` 派生 |
| `totals.cacheHitPercent` | 百分比 | 可为 null，显示 — | 由 `daily` 派生 |
| `totals.totalToken` | token | **可为 null**（区间内有字段缺失 = 未知），显示「未知」 | 由 `daily` 派生 |
| `totals.complete` / `totals.incompleteDates` | 布尔 / 日期数组 | 不完整时在卡片里说明缺哪几天 | 由 `daily` 派生 |
| `interval.*` / `weekly.*` | 百分比 / 时长 | **可选**：没有就隐藏对应的卡 | 自用包才提供 |

**归并口径（必须遵守）**：

- 每日总量 = `total_input_token + total_output_token`；`total_input_token` 已经含缓存读取，**不要**再加 `total_cache_read_token`。
- 每个模型的贡献 = 该模型 `input_token + output_token`；**不要**用上游自带的 `total_token`（那个字段把缓存重复计了一次）。
- 缓存命中率 = `total_cache_read_token / total_input_token * 100`；**分母为 0 或字段缺失时结果是 null（未知），不是 0**。
- **缺失 ≠ 0**：上游没给或给了非法值的字段一律是 `null`（未知），只有明确的 0 才是 0。
  依赖缺失字段的总量与命中率按**未知**处理，并在 `totals.complete` / `totals.incompleteDates` 里说明缺哪几天，不要补零凑一个「正常」总量。

**Widget kind 与布局**：`kind="dashboard"`，`capabilities="resize,sendPrompt"`，`height` 780–860、`min-height` 560–640、`max-height` ≤1200。

语义层级自上而下：

1. 标题行 —— 数据截止时间 + 统计区间；
2. KPI 行 —— 近 N 天 token 总量 / 缓存命中率 / 有消耗天数 / 峰值日（4 张卡）；
   额度数据可选：有 `interval` / `weekly` 才补上对应卡，没有就不加；
3. 主图 —— 每日 token 消耗柱状图（Chart.js，7 个数据点，峰值日用实色、其余半透明）；
4. 双栏 —— 左「模型占比」（CSS bench 条，≤3 条模型时**不要**再起一个 Chart.js 图），右「观察」（3–4 条带日期的观察行）；
5. 动作条 —— 2–3 个按钮。

**局部交互**：

- 悬停柱子看当日明细（输入 / 输出 / 缓存命中），用 Chart.js tooltip；
- 点击柱子 → 发送峰值日追问；
- 模型占比条与缓存命中率 KPI 卡可点击；
- 筛选、排序、开关全部留在本地，不回传模型。

**推理追问（sendPrompt）—— 固定 3–4 个，不要更多**：

| action | 触发元素 | selectedData | userIntent |
| --- | --- | --- | --- |
| `drill-peak` | 峰值日观察行 / 点击柱子 | `{ date, totalToken, inputToken, cacheReadToken, outputToken, cacheHitPercent, models }` | 分析峰值日的用量来源 |
| `drill-models` | 模型占比行 / 动作条按钮 | `{ models, totalToken, cacheHitPercent }` | 按模型拆解近 N 天用量构成 |
| `drill-cache` | 缓存命中率 KPI 卡 / 动作条按钮 | `{ cacheHitPercent, cacheReadToken, inputToken }` | 了解缓存命中率偏低的原因与提升办法 |
| `drill-summary` | 动作条按钮 | `{ totals, daily }` | 总结近 N 天用量情况 |

`text` 与 `userIntent` 必须和对话语言一致（中文会话就全中文）。`visibleFilters` 带上 `{ range: "7d", from, to }`。

**状态处理**：

- **Loading**：KPI 卡显示 `--`，图表容器保留 260px 高度的浅色底，数据到位后再填充。
- **Empty**：`daily` 全为 0 或数组为空 → 保留整体布局，居中一行说明「近 7 天没有 token 消耗记录」，不出空折线。
- **Error**：宿主能力（`usage_get`）或归并脚本报错 → 保留周边布局，在出错的那张卡里写明「用量统计失败」与原因归类，**不写原始报错堆栈、不写凭据路径、不写本机路径**。
- **Auth / Unavailable**：宿主 `usage_get` 不可用（未登录 / 桌面窗口没开）→ 顶部一行说明「需要打开 MiniMax Code 桌面窗口后重试」，Widget 仍可出，纯数字解读能力不受影响。**不要**去读登录凭据，也**不要**在界面里写凭据路径。

**文本兜底**：`<mavis-fallback>` 写 3 句结论 + 5 条关键数据点，Host 渲染失败时它就是最终答案；此时用同一段话回复用户，不要再在 Widget 外重复一份。

## 配方 B：单指标卡（≤5 个有消耗的天）

**业务问题**：区间很短，用户只想知道「这段时间烧了多少」。

**选择规则**：有效 `daily` 数据点 ≤5（数据点 = `daily` 里的有效行数；**真实的零消耗日也算一个数据点**，不是「有消耗的天数」）。

**实现**：`kind="chart"` 或干脆不出图 —— 一张 KPI 卡（总量 + 日均）+ 一组 CSS bench 条（每天一行）。不要为了凑图表而用 Chart.js。

**交互**：只保留 `drill-summary` 一个追问，capabilities 写 `resize,sendPrompt`。