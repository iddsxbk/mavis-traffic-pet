---
name: mavis-usage-query-self
description: 自用版：查 MiniMax Code 账号的 M Plan 额度窗口（5 小时 / 周限额已用百分比、重置倒计时、积分余额、账号余额）并诊断右下角 Mavis 大头挂件。当用户问「我还剩多少额度」「额度什么时候重置」「积分够不够」「挂件呢」「大头不见了」「右下角没反应」「装好了吗」时使用。仅完整包（GitHub 源码版）自带此技能。
---

# Mavis 额度查询（自用版）

查 MiniMax Code 账号的 M Plan 额度窗口，并诊断右下角 Mavis 大头挂件。
> **仅完整包（GitHub 源码版）有**。官方市场分发包不含本技能，也不含额度直查能力。

## 数据来源

官方额度接口 `https://api.minimax.cn/backend/account/token_plan/remains_percent`，
用本机登录态鉴权，返回 5 小时窗口与周窗口的已用百分比、总额度和重置倒计时。

**账号余额**（自有 API Key 模式用）：`https://api.minimax.cn/account/query_balance`，
返回 `available_amount`（可用）、`cash_balance`（现金）、`voucher_balance`（券）、`credit_balance`（授信）、`owed_amount`（欠费），单位是元。
开放平台**没有「今日已用 ¥」这种接口**（`charge_record/query` 只能按 `charge_id` 单查），
所以「近期消耗」是用**两次余额差值**自己算的：挂件把上一次余额存进 localStorage，下次拉到的余额更低就说明这期间花了多少。

## 重要口径（避免误答）

- 服务端只返回一个 `model_name: "general"` 额度池，**5 小时窗口和周窗口是同一个池子的两个维度**，不是两笔独立额度。
  两档**必须同时满足**——5 小时窗口是**速率闸**（每 5 小时滚动重置），周窗口是**总量闸**（每 7 天重置）。
- 文本、编码、**图片**模型都吃这个 general 池子；视频另有独立配额，别用周窗口推断视频还能不能用。
- 周额度用尽时，超出部分改扣**已购买积分**（`token_plan_credit_fallback`，即设置里的「自动扣除积分」开关）。
  **兜底真的会生效**：周窗口 100% 用尽后 `current_weekly_status: 2`，但只要兜底开关开着且积分余额 > 0，请求**照常成功**，
  只是从积分池扣点，**不会 429**。只有积分也扣到 0 才真报错。
  判定字段：`plan.creditCovering`（正在用积分顶）、`plan.credits`（剩余点数）、`plan.creditsUsed` / `plan.creditsTotal`。
- 签到获得的积分在非促销期不能用于图像/视频生成。
- **积分余额独立成行**（两种走法都显示）：数据来自 `/backend/account/token_plan_credit` 的 `remaining_credits`，
  **单位是「点」不是元**（30 元充值 ≈ 4489 点），有效期取 `credit_packages_details[0].expiration_time`。
- **走法判据以「最近一次实际调用的模型」为准**：脚本读状态库 `v2/sqlite/runtime-state.sqlite` 的
  `local_runtime_token_usage` 最后一行看 `model` 字段——`custom_provider:<id>/…`、`minimax_api/…` 走 API key（扣账户余额），
  `minimax/…` 或裸模型名才是托管 M Plan。读不到时才退回 `config.yaml` 的 `defaultModel`。
- 回答额度问题时先说订阅状态，再说流量走向；哪一档用尽要说清楚。

## 执行步骤

1. 运行脚本：

   ```bash
   node "scripts/query-usage-quota.mjs" --json
   ```

   路径相对本 SKILL.md 所在目录 —— 脚本就在技能目录自己的 `scripts/` 下。
   **默认不写任何文件**；只有显式给 `--write <路径>` 才落盘（比如给桌面桌宠页面目录写快照）。
   本机有多个登录账号时脚本会拒绝瞎猜，用 `--auth-file <路径>` / `--account <key>` 指定。

2. 读脚本输出，按下表向用户汇报（**不要编造数字**）：

   | 指标 | 取值 | 口径 |
   | --- | --- | --- |
   | 5 小时窗口已用 | `interval.used` | 同一 general 池子的**速率闸**维度 |
   | 周窗口已用 | `weekly.used` | 同一 general 池子的**总量闸**维度 |
   | 重置倒计时 | `interval.resetIn` / `weekly.resetIn` | 各窗口独立 |
   | 积分余额 | `plan.credits` | 单位「点」 |
   | 账号余额 | `balance.available` | 自有 key 时的开放平台可用余额（元） |

3. 给出**下一步建议**（按实际数字选一条）：
   - 周额度 < 90%：正常，说明还够用。
   - 周额度 ≥ 90%：提醒生图会受 general 池的总量闸影响，可选 ①等周额度刷新 ②买积分包（需在设置里打开「自动扣除积分」）③升级套餐档位。
   - 脚本报错：说明具体原因（未登录 / 接口异常 / 多账号需指定），不要含糊带过。

## 窗口内浮动挂件（主形态）

插件在 MiniMax Code 窗口右下角挂着一个常驻浮动面板（Mavis 大头形象）。
宿主需要先装一次「插件浮动面板」扩展点（见包内 `tools/code-mod/`），之后每次启动 Code 自动挂上。

挂件的行为，回答问题时必须知道：

- 气泡内容顺序固定：**先订阅健康度，后流量走向**；
- 三种触发：①第一次点大头 → 额度/价格/订阅**数据气泡**；②气泡没消失又点一下 → **梗气泡**；③待机时偶尔自己冒泡；
- 狂点 5 次以上触发「限流梗」；
- 所有气泡 **5 秒**后自动收起；表情与气泡**同进同退**；
- 表情判定：**告急脸** = API 余额归零 **且** 订阅积分也归零 / 过期 / 兜底关闭；只归零一项都还是普通脸；
- 数据每 60 秒自动刷新，点一下大头立刻重取。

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
     但对话区宠物卡和用量统计照常可用。
3. 无论哪种情况，**都要给一条零门槛的替代路径**：直接说「打开 Mavis 桌宠」出一张对话区宠物卡
   （大头形象 + 近 7 天柱状图）。

## 桌面桌宠（可选形态，默认关闭）

> **仅完整包（GitHub 源码版）有**。市场安装版不含桌面桌宠 —— 第三方上架不支持 `appearance` 能力。

`appearance/appearance.json` 的 `pages` 已经写好 pet 槽位
（`[ { "slot": "pet", "entry": "pages/pet/index.html", "label": "Mavis 大头" } ]`），
但**宿主不会自动挂载 `pet` 槽位**，所以桌面右下角还是不会自己冒出来。
开启要两步，缺一不可：

1. 确认 `pages` 里是这个 pet 槽位（完整包已写好），然后重启 Code；
2. 到宿主的插件外观设置里**手动选一次「Mavis 大头」这个 pet 槽位**。宿主只会自动挂载 `boot` 槽位，
   `pet` 槽位不会自动选中。

漏掉第 2 步，桌面上依然什么都没有：宿主要 `selections.pet` 里有记录，才会真正创建那个透明置顶小窗。
桌面桌宠读的是页面目录里的 `usage.json` 快照 —— 快照需要手动生成一次：
`node "scripts/query-usage-quota.mjs" --write pages/pet/usage.json`，然后关掉再打开桌宠才会看到新数据。

## 边界

- 不在输出里写凭据路径、令牌内容；只说「本机登录态」。
- 写文件一律显式指定路径，不往插件安装目录里默认塞运行时状态。