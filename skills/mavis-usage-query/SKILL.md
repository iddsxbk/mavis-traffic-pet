---
name: mavis-usage-query
description: 查询当前 MiniMax Code 账号的流量与额度（5 小时窗口、周窗口的已用百分比与重置倒计时），并把最新快照刷新到 Mavis 流量桌宠的气泡里。当用户问"我还剩多少额度""流量还够吗""5 小时额度用了多少""周额度用了多少""额度什么时候重置""积分够不够""刷新桌宠数据""我的挂件呢""右下角没有大头""Mavis 大头不见了""装好了吗"，或要求把流量状态显示出来时使用。
---

# Mavis 流量查询

查询 MiniMax Code 账号的 M Plan 额度窗口，并同步刷新桌面挂件（Mavis 流量桌宠）的气泡数据。

## 数据来源

官方额度接口 `https://api.minimax.cn/backend/account/token_plan/remains_percent`，
用本机登录态（`auth.json` 里的 accessToken）鉴权，返回 5 小时窗口与周窗口的已用百分比、总额度和重置倒计时。

**账号余额**（自有 API Key 模式用）：`https://api.minimax.cn/account/query_balance`，同样用登录态鉴权，
返回 `available_amount`（可用）、`cash_balance`（现金）、`voucher_balance`（券）、`credit_balance`（授信）、`owed_amount`（欠费），单位是元。
开放平台**没有「今日已用 ¥」这种接口**（`charge_record/query` 只能按 `charge_id` 单查），
所以「近期消耗」是用**两次余额差值**自己算的：挂件把上一次余额存进 localStorage，下次拉到的余额更低就说明这期间花了多少。
注意 `GET /v1/account/balance` 只对**管理员 key** 开放（普通 key 返回 403 token_type_mismatch），别拿它当余额口。

**重要口径**（避免误答）：

- **实测结论（2026-12-16 核对接口）**：服务端只返回一个 `model_name: "general"` 额度池，**5 小时窗口和周窗口是同一个池子的两个维度**，不是两笔独立额度。
  两档**必须同时满足**——5 小时窗口是**速率闸**（每 5 小时滚动重置，防短时间烧太快），周窗口是**总量闸**（每 7 天重置）。
  所以周窗口用满时，5 小时还剩 89% **也照样用不了**。
- 文本、编码、**图片**模型都吃这个 general 池子；客户端另有第三档**视频**配额（`quotaType: 3`，按周重置），但当前账号的接口响应里没有该条目。
- 周额度用尽时，超出部分改扣**已购买积分**（`token_plan_credit_fallback`，即设置里的「自动扣除积分」开关）。
  **实测确认（2026-12-16）：兜底真的会生效** —— 周窗口 100% 用尽后 `current_weekly_status: 2`，
  但因为 `token_plan_credit_fallback_enabled: true` 且积分余额 > 0，请求**照常成功**，只是从积分池扣点
  （`credit_packages_details[0].usage_count` 随消耗同步上涨），**不会 429**。
  只有积分也扣到 0 才会真的报「Token Plan 限额已达」。
  所以「周额度用尽」≠「不能用」，要看积分：**兜底开关开着且积分余额 > 0 = 还能跑**（开关关着或余额为 0 都不算兜底）。
  判定字段：`plan.creditCovering`（正在用积分顶）、`plan.credits`（剩余点数）、`plan.creditsUsed` / `plan.creditsTotal`（已用/总量）。
- 签到获得的积分在非促销期不能用于图像/视频生成。
- **切到自有 API key 后，M Plan 额度不再被消耗**：唯一可行路径是在 `config.yaml` 注册 **`custom_provider`**
  （`api: anthropic-messages` + `baseURL: https://api.minimax.cn/anthropic/v1` + `authMode: api-key`），并把 `defaultModel` 指向它。
  **只设 `minimaxModelSource: minimax_api_key` 没有用**：宿主 `applyRequiredProviderOverrides()` 会把 `provider.minimax.options`
  钉回托管 baseURL，路由仍是 `managed_token_plan`，照样扣 M Plan。
- 脚本与挂件都按「先订阅、后走向」输出：`M 订阅：正常 / 5 小时窗口已用尽 / 周额度已用尽 / 5 小时窗口与周额度都已用尽`（附积分余额与兜底情况）—— 哪一档用尽要说清楚，别把「5 小时窗口用尽」说成「周额度用尽」
  → `流量走向：自有 API Key / 托管 M Plan`。回答额度问题时先说订阅状态，再说流量走向。
- **气泡按走法换内容**：走**订阅**时显示 5 小时 / 周窗口两条额度条；走**自有 API Key** 时改成
  dsh 那套「账号余额 ¥xx」头牌（大号余额 + 现金/券/授信拆分 + 近期消耗），M 订阅状态仍然保留在下面一行。
  走法切换时台词池也会跟着换，别拿上一句余额去回答订阅问题。
- **积分余额独立成行**（两种走法都显示）：数据来自 `/backend/account/token_plan_credit` 的 `remaining_credits`，
  **单位是「点」不是元**（30 元充值 ≈ 4489 点），有效期取 `credit_packages_details[0].expiration_time`。
  积分是 **M Plan 额度用尽后的兜底**：走托管 M Plan 时会真的被扣，走自有 API Key 时不参与计费。
- **走法判据以「最近一次实际调用的模型」为准**：脚本读状态库 `v2/sqlite/runtime-state.sqlite` 的
  `local_runtime_token_usage` 最后一行看 `model` 字段——`custom_provider:<id>/…`、`minimax_api/…` 走 API key（扣账户余额），
  `minimax/…` 或裸模型名才是托管 M Plan。读不到时才退回 `config.yaml` 的 `defaultModel`。
  **在界面里换模型不一定写回 `defaultModel`**，只看 config 会误判；两者不一致时脚本与设置面板都会提示。
  典型例子：切到内置 `minimax_api` provider（开放平台 key）看着像「回到官方模型」，实际仍然扣账户余额。

## 执行步骤

1. 运行脚本：

   ```bash
   node "scripts/query-usage.mjs"
   ```

   路径相对本 SKILL.md 所在目录 —— 脚本就在技能目录自己的 `scripts/` 下。
   脚本会自动定位 MCode 数据目录（`--data-dir` 参数 → `MINIMAX_DATA_DIR` → `MAVIS_DATA_DIR` → `MCODE_DATA_DIR` → `MINIMAX_HOME` 环境变量 → `~/.minimax`），
   并把最新结果写入插件根目录的 `pages/pet/usage.json`（插件形态下脚本会向上自动定位插件根；独立技能形态没有这个目录，加 `--no-write` 跳过写入）。

   需要纯 JSON 时加 `--json`；只想查不想刷新桌宠时加 `--no-write`。

   走法（订阅 ↔ 自有 key）是脚本每次重读 `config.yaml` 判定的，所以切完配置等一个轮询周期（默认 60 秒）
   挂件就会自己换内容；也可以直接点一下大头触发即时刷新，或点设置面板里的「立即刷新额度」。

2. 读脚本输出，按下表向用户汇报（**不要编造数字**）：

   | 指标 | 取值 | 口径 |
   | --- | --- | --- |
   | 5 小时窗口已用 | `interval.used` | 同一 general 池子的**速率闸**维度（每 5 小时重置） |
   | 周窗口已用 | `weekly.used` | 同一 general 池子的**总量闸**维度（每 7 天重置），图片模型也吃 |
   | 重置倒计时 | `interval.resetIn` / `weekly.resetIn` | 各窗口独立 |
   | 账号余额 | `balance.available` | 自有 key 时的开放平台可用余额（元）；`balance.ok` 为 false 时说明查不到 |

3. 给出**下一步建议**（按实际数字选一条）：
   - 周额度 < 90%：正常，说明还够用。
   - 周额度 ≥ 90%：提醒生图会受 general 池的总量闸影响（视频配额接口没返回、状态未知，别用周窗口推断视频还能不能用），可选 ①等周额度刷新 ②买积分包（需在设置里打开"自动扣除积分"）③升级套餐档位。
   - 脚本报错：说明具体原因（未登录 / 接口异常），不要含糊带过。

4. 刷新语义分两种，别搞混：
   - **窗口内浮动挂件**（主形态）：数据每 60 秒自动刷新，也可以点一下大头立刻重取，**不用重启任何东西**；
   - **桌面桌宠**（可选形态，默认关闭，**仅完整包有**）：Host 在桌宠启动时把页面目录复制到沙箱，页面读的是那份副本，
     所以要**关掉再打开桌宠**才会看到新数据。

## 近 N 天 token 用量（趋势类问题）

当用户问"近 7 天用了多少 token""每天烧了多少""哪个模型用得多""画一张用量图表"时，再取这一段数据：

1. 加载宿主 `app-manage` 技能，调用 `usage_get` 工具。
2. 读返回里的 `usage.date_model_usage`（每日 + 每模型明细）和 `usage.daily_token_usage`（每日总量序列）。
3. 取 `date_model_usage` **最后 7 条**，按 `date` 升序。

口径（与可视化技能一致，写文字时也必须用同一套）：

- 每日总量 = `total_input_token + total_output_token`。`total_input_token` 已经包含缓存读取，**不要**再把 `total_cache_read_token` 加一遍。
- 每个模型的贡献 = 该模型 `input_token + output_token`。**不要**用上游自带的 `total_token`，那个字段把缓存重复计了一次。
- 缓存命中率 = `total_cache_read_token / total_input_token * 100`（百分数；分母为 0 或字段缺失时标记为未知，不要写 0）。

4. 用文字汇报：7 天总量、峰值日及占比、有消耗的天数、模型占比、缓存命中率。

## 与可视化技能组合

本技能负责把数据**取准**，渲染交给配套技能 `mavis-usage-query-visualizer`（插件形态下运行时技能名是 `mavis-traffic-pet:mavis-usage-query-visualizer`）。

- **触发条件**：用户明确要"图表""看板""可视化"，或说"画出来""可视化展示"。
- **组合方式**：先按上面跑完本技能，拿到额度窗口 + `date_model_usage` 这份结构化结果，**再**交给可视化技能渲染成一个 `<mavis-widget>` 仪表盘（KPI 卡 + 每日消耗柱状图 + 模型占比 + 可点击追问）。
- 本技能**必须**能独立用文字给出完整答案：拿不到 `date_model_usage`、近 7 天全为 0、或用户只要一个具体数字时，直接出文字，不要硬凑图表。
- 运行时技能名是 `mavis-traffic-pet:mavis-usage-query-visualizer`；目录名与 frontmatter 名保持原始 `mavis-usage-query-visualizer`。

## 窗口内浮动挂件（主形态）

插件在 MiniMax Code 窗口右下角挂着一个常驻浮动面板（Mavis 大头形象）。
宿主需要先装一次「插件浮动面板」扩展点（见包内 `tools/code-mod/`），之后每次启动 Code 自动挂上。

挂件的行为，回答问题时必须知道，别和挂件显示打架：

- 气泡内容顺序固定：**先订阅健康度，后流量走向**；
- 三种触发：①第一次点大头 → 额度/价格/订阅**数据气泡**；②气泡没消失又点一下 → **梗气泡**（数据行收起，只留一句俏皮话）；
  ③平时不点，待机时每 90 秒 5% 概率自己冒泡（连续 12 分钟没冒过就强制冒一次）；
- 狂点 5 次以上触发「限流梗」（529 / overloaded_error 那几句）；
- **当日累计花销每跨过 ¥5 的整数倍**会自动弹一次价格气泡报信（开放平台没有「今日已用 ¥」接口，靠两次余额差值算）；
- 所有气泡 **5 秒**后自动收起；表情与气泡**同进同退**（笑脸的闪动时长 = 气泡时长）；
- 表情判定：**告急脸** = API 余额归零 **且** 订阅积分也归零 / 过期 / 兜底关闭；只归零一项都还是普通脸；
  周额度用尽但积分能兜底时是橙色「用尽·积分续跑」，**不摆哭脸**；余额查不到、积分为 null 一律不哭（查不到 ≠ 没有）；
- 数据每 60 秒自动刷新，点一下大头立刻重取；走法（订阅 ↔ 自有 key）切换后等一个轮询周期或点一下大头即可。

如果挂件气泡和你的结论不一致，以脚本最新输出为准。

## 挂件自检（用户说「挂件呢 / 大头不见了 / 右下角没反应 / 装好了吗」时必做）

窗口内浮动挂件需要宿主打过「插件浮动面板」扩展点补丁。**这一步 Agent 自己做不到**：
补丁要改宿主的 `app.asar`，而改之前必须完全退出 MiniMax Code —— 而 Code 就是 Agent 所在的宿主，
Agent 自己退出等于自杀。所以**只能由用户本人执行**，Agent 的职责是**查清楚状态并转述提醒**。

自检步骤：

1. 看插件目录里有没有 `tools/code-mod/patch-code.mjs`。**有** → 是完整包，跑：
   `node tools/code-mod/patch-code.mjs status`
   读输出里的「当前包带补丁：是 / 否」。**没有** → 是从插件市场装的，市场包不含魔改层。
2. 按结果转述：
   - **带补丁：是** → 挂件应该已经在右下角了。用户说看不到，多半是被关掉了
     （✕ 按钮 / 再点齿轮 / Esc / 点面板外，四种方式都能关），或者被拖到窗口边缘、或者缩得太小；
     让他点大头的齿轮看设置，必要时拖回来。
   - **带补丁：否** → 还没打补丁。明确告诉他：右下角挂件需要先给 Code 打一次扩展点补丁，
     Windows 跑 `tools\code-mod\apply.cmd`，macOS / Linux 跑 `node tools/code-mod/patch-code.mjs apply`；
     **并且必须先从托盘图标右键「退出」Code**（只关窗口不算），补丁装完会自动重启。
     提醒他原包会自动备份成 `app.asar.bak-<时间戳>`，随时能 `restore.cmd` 回滚。
   - **找不到 `tools/code-mod/`** → 市场安装版，右下角挂件不会出现。
     但两个 Skill 和对话区宠物卡照常可用；想要挂件得从 GitHub 完整包装。
3. 无论哪种情况，**都要给一条零门槛的替代路径**：直接说「打开 Mavis 桌宠」出一张对话区宠物卡
   （大头形象 + 额度条 + 近 7 天柱状图），这条路不需要任何补丁。

## 桌面桌宠（可选形态，默认关闭）

> **仅完整包（GitHub 源码版）有**。市场安装版不含桌面桌宠 —— 第三方上架不支持 `appearance`
> 能力，Marketplace 校验会拒收带 `appearance` 的包，下面的开启步骤对市场用户不适用。

`appearance/appearance.json` 的 `pages` 目前为空数组，**桌面右下角因此不会出现任何东西**——没有图标、没有占位，跟没装过一样。
开启要两步，缺一不可：

1. 把 `pages` 写成
   `[ { "slot": "pet", "entry": "pages/pet/index.html", "label": "Mavis 大头" } ]`，然后重启 Code；
2. 再到宿主的插件外观设置里**手动选一次「Mavis 大头」这个 pet 槽位**。宿主只会自动挂载 `boot` 槽位，
   `pet` 槽位不会自动选中。

漏掉第 2 步，桌面上依然什么都没有：宿主要 `selections.pet` 里有记录，才会真正创建那个 260×320 的透明置顶小窗。

这个形态的气泡按会话状态变化（`awaiting` 需要确认 / `error` 出错 / `running` 跑着 / 空闲显示额度与招呼语），
台词按周额度水位分档；双击大头打开当前最需要处理的会话，右键弹出菜单（打开主窗口 / 插件设置 / 重新读取数据）。
