# 组件配方

本插件的用量结果结构固定：两个额度窗口 + 近 7 天每日 token 用量 + 模型构成。
下面这份配方是针对这套结构的领域组件，可以直接照着用。

## 配方 A：用量仪表盘（默认）

**业务问题**：用户想知道「我这段时间烧了多少 token、烧在什么时候、烧在哪个模型上，额度还够不够」。

**选择规则**：

- 近 7 天里 ≥6 个数据点要比较 → 用本配方（Chart.js 柱状图）。
- 只有 ≤5 个有消耗的天 → 降级为配方 B。
- 完全没有 `date_model_usage` → 不出图，走文字表格。

**必需输入字段**：

| 字段 | 单位 | 空值策略 | 来源 |
| --- | --- | --- | --- |
| `interval.used` / `weekly.used` | 百分比 0–100 | 缺失显示 —，不用 0 冒充 | `query-usage.mjs` |
| `interval.resetIn` / `weekly.resetIn` | 人读时长 | 缺失显示 — | `query-usage.mjs` |
| `daily[].date` | YYYY-MM-DD（Asia/Shanghai） | 不可缺 | `usage_get` 的 `date_model_usage` |
| `daily[].totalToken` | token | 缺失则该天不画 | 同上 |
| `daily[].inputToken` / `cacheReadToken` / `outputToken` | token | 缺失显示 — | 同上 |
| `daily[].models[].model` | 模型名 | 缺模型的当天不计入模型占比 | 同上 |
| `totals.peakDate` / `totals.peakToken` | 日期 / token | 缺失则不渲染峰值日交互 | 由 `daily` 派生 |

**归并口径（必须遵守）**：

- 每日总量 = `total_input_token + total_output_token`；`total_input_token` 已经含缓存读取，**不要**再加 `total_cache_read_token`。
- 每个模型的贡献 = 该模型 `input_token + output_token`；**不要**用上游自带的 `total_token`（那个字段把缓存重复计了一次）。

**Widget kind 与布局**：`kind="dashboard"`，`capabilities="resize,sendPrompt"`，`height` 780–860、`min-height` 560–640、`max-height` ≤1200。

语义层级自上而下：

1. 标题行 —— 套餐名 + 数据截止时间 + 统计区间；
2. KPI 行 —— 周窗口已用 / 5 小时窗口已用 / 近 7 天 token 总量 / 缓存命中率（4 张卡）；
3. 主图 —— 近 7 天每日 token 消耗柱状图（Chart.js，7 个数据点，峰值日用实色、其余半透明）；
4. 双栏 —— 左「模型占比」（CSS bench 条，≤3 条模型时**不要**再起一个 Chart.js 图），右「观察」（3–4 条带日期的观察行）；
5. 动作条 —— 2–3 个按钮。

**局部交互**：

- 悬停柱子看当日明细（输入 / 输出 / 缓存命中），用 Chart.js tooltip；
- 点击柱子 → 发送峰值日追问（归入推理追问）；
- 模型占比条与周额度 KPI 卡可点击；
- 筛选、排序、开关全部留在本地，不回传模型。

**推理追问（sendPrompt）—— 固定 4 个，不要更多**：

| action | 触发元素 | selectedData | userIntent |
| --- | --- | --- | --- |
| `drill-peak` | 峰值日观察行 / 点击柱子 | `{ date, totalToken, inputToken, cacheReadToken, outputToken, cacheHitPercent, models }` | 分析峰值日的用量来源 |
| `drill-models` | 模型占比行 / 动作条按钮 | `{ models, totalToken, cacheHitPercent }` | 按模型拆解近 7 天用量构成 |
| `drill-weekly` | 周额度 KPI 卡 / 动作条按钮 | `{ window, used, total, remaining, resetIn }` | 了解周额度用满后的应对方案 |
| `drill-summary` | 动作条按钮 | `{ totals, daily, weekly, interval }` | 总结近 7 天用量情况 |

`text` 与 `userIntent` 必须和对话语言一致（中文会话就全中文）。`visibleFilters` 带上 `{ range: "7d", from, to }`。

**状态处理**：

- **Loading**：KPI 卡显示 `--`，图表容器保留 260px 高度的浅色底，数据到位后再填充。
- **Empty**：`daily` 全为 0 或数组为空 → 保留整体布局，居中一行说明「近 7 天没有 token 消耗记录」，不出空折线。
- **Error**：额度接口或 `usage_get` 报错 → 保留周边布局，在出错的那张卡里写明「额度查询失败」与原因归类，**不写原始报错堆栈、不写凭据路径**。
- **Auth**：未登录 / 拿不到 accessToken → 周额度与 5 小时窗口两张卡显示「需要登录 MiniMax Code 账号」，日用量若能取到照常显示；Widget 依然出，纯数字解读能力不受影响。

**文本兜底**：`<mavis-fallback>` 写 3 句结论 + 5 条关键数据点，Host 渲染失败时它就是最终答案；此时用同一段话回复用户，不要再在 Widget 外重复一份。

## 配方 B：单指标卡（≤5 个有消耗的天）

**业务问题**：区间很短，用户只想知道「这段时间烧了多少」。

**选择规则**：`daily` 里 `totalToken > 0` 的天数 ≤5。

**实现**：`kind="chart"` 或干脆不出图 —— 一张 KPI 卡（总量 + 日均）+ 一组 CSS bench 条（每天一行）。不要为了凑图表而用 Chart.js。

**交互**：只保留 `drill-summary` 一个追问，capabilities 写 `resize,sendPrompt`。
