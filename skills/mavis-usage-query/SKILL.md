---
name: mavis-usage-query
description: 统计当前 MiniMax Code 账号的 token 用量（近 N 天每日消耗、模型构成、缓存命中率、活跃天数、峰值日），可配合可视化技能出图表。当用户问「近 7 天用了多少 token」「每天烧了多少」「哪个模型用得多」「缓存命中率多少」「画一张用量图表」「总结一下用量」时使用。
---

# Mavis 用量统计

统计 MiniMax Code 账号的 token 用量。数据**只来自宿主提供的 `usage_get` 能力**：
本技能不联网、不读宿主登录态、不往插件安装目录写任何东西。

## 数据来源（唯一）

宿主 `app-manage` 技能里的 `usage_get` 工具，返回当前登录账号的用量视图：

| 字段 | 含义 |
| --- | --- |
| `usage.date_model_usage` | 每日 + 每模型明细（数组，最后一条是最近一天） |
| `usage.daily_token_usage` | 每日总量序列 |
| `usage.total_token_consumed` | 区间内累计消耗 |
| `usage.active_days` / `usage.current_consecutive_days` | 有消耗的天数 / 连续消耗天数 |
| `usage.last_update_time` | 宿主统计截止时间 |
| `usage.base_resp.status_code` | `0` = 正常；非 0 是业务错误，按错误处理 |

## 口径（不要自己另算一套）

- 每日总量 = `total_input_token + total_output_token`。`total_input_token` **已经包含缓存读取**，不要再加 `total_cache_read_token`。
- 每个模型的贡献 = 该模型 `input_token + output_token`。**不要**用上游自带的 `total_token`（那个口径把缓存重复计了一次）。
- 缓存命中率 = `total_cache_read_token / total_input_token * 100`；分母为 0 或字段缺失时是**未知（null）**，绝不写 0 冒充。
- 近 N 天 = `date_model_usage` 的**最后 N 条**，按 `date` 升序（最新一天在末尾）。
- **缺失 ≠ 0**：上游没给或给了非法值的字段一律是**未知（null）**，不是 0；
  脚本会在 `totals.complete` / `totals.incompleteDates` 里标出缺哪几天，依赖缺失字段的总量与命中率也按未知处理。

## 执行步骤

1. 加载宿主 `app-manage` 技能，调用 `usage_get` 工具。

2. 把返回里的 `usage.date_model_usage`（可以只留最后 7 条）落成一个 JSON 文件。
   **写到临时目录**（系统临时目录即可），**不要写进插件安装目录** —— 那是受管目录，升级时会被原子替换。
   文件内容用下列任一形态即可：
   - `{"usage": <返回的 usage 部分>}`
   - `{"date_model_usage": [...]}`
   - 直接就是 `[{ "date": "...", ... }]` 这个数组

3. 跑归并脚本（纯计算：不联网、不读宿主文件、不写任何文件）：

   ```bash
   node "scripts/query-usage.mjs" --input <上一步的 json 路径> --days 7
   ```

   路径相对本 SKILL.md 所在目录 —— 脚本就在技能目录自己的 `scripts/` 下。
   需要结构化结果（交给可视化技能渲染）时加 `--json`。

4. 按脚本输出向用户汇报，**不要编造数字**：

   | 指标 | 取值 |
   | --- | --- |
   | 近 N 天总消耗 | `totals.totalToken`（区间内有字段缺失时为 null = 未知） |
   | 日均 | `totals.totalToken / days` |
   | 有消耗的天数 | `totals.activeDays` |
   | 峰值日 | `totals.peakDate` / `totals.peakToken` |
   | 缓存命中率 | `totals.cacheHitPercent`（null = 未知，显示「—」） |
   | 模型构成 | `models[]`（`model` + `totalToken` + 占比） |

5. 错误处理：
   - `usage_get` 报 `UI_UNAVAILABLE`：宿主窗口没开 —— 请用户打开 MiniMax Code 桌面窗口后重试。
   - `usage_get` 返回 `base_resp.status_code != 0`：原样转述服务端给的原因，不要编数字。
   - `date_model_usage` 为空、或某天没有消耗：如实说「当天没有消耗记录」，不要用 0 冒充真实用量。
   - 脚本提示「数据不完整」：说明缺哪几天，总量与命中率按**未知**报，不要补零凑一个「正常总量」。

## 额度窗口（5 小时 / 周限额）说明

宿主的 `usage_get` 只提供 **token 用量**，不提供 M Plan 的「5 小时限额 / 周限额」百分比。
本技能**不会自行读取宿主登录态**去查额度。
用户问「还剩多少额度 / 额度什么时候重置」时，如实说明：额度窗口以宿主 App 的「用量」面板为准，
并把用量统计（上面拿到的 token 数）一并给出；**不要**用用量数据反推额度百分比。

## 与可视化技能组合

本技能负责把数据**取准**，渲染交给配套技能 `mavis-usage-query-visualizer`
（插件形态下运行时技能名是 `mavis-traffic-pet:mavis-usage-query-visualizer`）。

- **触发条件**：用户明确要「图表」「看板」「可视化」，或说「画出来」。
- **组合方式**：先按上面跑完本技能，拿到归并后的数据集（`daily` / `models` / `totals`），**再**交给可视化技能渲染成一个 `<mavis-widget>`。
- 本技能**必须**能独立用文字给出完整答案：拿不到 `date_model_usage`、近 7 天全为 0、或用户只要一个具体数字时，直接出文字，不要硬凑图表。
- 运行时技能名是 `mavis-traffic-pet:mavis-usage-query-visualizer`；目录名与 frontmatter 名保持原始 `mavis-usage-query-visualizer`。

## 边界

- 不发网络请求、不读宿主任何文件（登录态 / 状态库 / 配置）、不写插件安装目录、不碰任何凭据。
- 只汇报宿主给的数据；缺数据就说缺，不推断、不补零、不造结论。
- 不在输出里写本机路径、令牌、环境变量。