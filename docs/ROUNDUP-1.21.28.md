# 「Mavis 流量桌宠」整轮整合纪要

> 生成时间：2026-12-21 23:5x（公司机 DESKTOP-EFDUMG1，用户 ONE）  
> 覆盖范围：1.21.25 → 1.21.28 的开发修正、飞书上架、交付全过程  
> 定位：把整轮对话压成一份**自包含**的东西 —— 不翻聊天记录也能接手

---

## 0. 一句话结论

插件 **mavis-traffic-pet（显示名「Mavis 流量桌宠」）已于 2026-12-21 正式上架飞书插件市场**：
submission_id `PLUGIN-202612190427`，版本 **1.21.28**，区域 **CN**，启用端 **桌面端**，来源 ZIP。
官方插件市场目录已能搜到它、可直接安装。
GitHub 公开仓库 `iddsxbk/mavis-traffic-pet` 已推到 `main`（HEAD `050e33a`），最新 tag `v1.21.28`。
公司机上右下角挂件在跑、桌面桌宠按你的要求已撤。
**唯一没做完的：你自己那台电脑装完整包 + 打补丁。**

---

## 1. 身份与机器前提（先对齐，后面所有路径才对得上）

| 项 | 值 |
| --- | --- |
| 你的署名 | 魔炮天王魔理沙（插件 manifest 的 author 也是这个） |
| 飞书显示名 | 蒋门神 |
| 本轮所在机器 | **公司电脑** DESKTOP-EFDUMG1，用户 ONE，Win10 19045，Node v26.15.0 |
| Code 路径（公司机） | `C:\Users\ONE\AppData\Local\Programs\MiniMax Code` |
| 你自己那台电脑 | Code 在 `D:\AI\MiniMax Code`，**没有 Node / git / gh**，用户目录 `C:\Users\jdy` |
| 插件目录（= 仓库本体，in-place） | `C:\Users\ONE\.minimax\plugins\mavis-traffic-pet\` |
| 你的连接方式 | Remote Control 连到公司机；聊天里的「打开文件」指向公司机路径，所以本文一律给绝对路径 |

因为你自己那台没有 Node/git，**这轮所有给你的东西都是可以直接拿走的文件**（zip / cmd / md），
不要求你在本地装任何工具链。

---

## 2. 这轮做了什么（按版本线）

### 2.1 1.21.25 · 按人工终审意见重做上架包

- 上架版彻底删掉「修改宿主应用」的指引与脚本，额度直查能力从上架包剥离。
- 上架版查询脚本重写成**纯离线归并器**：不联网、不读宿主任何文件、不写任何文件。
- 用量数据统一改走宿主 `app-manage` 技能的 `usage_get` 能力。
- 额度窗口直查拆成自用版 `scripts/query-usage-quota.mjs`（只随完整包分发）。
- 脚本默认不再往插件安装目录写运行时状态；要快照必须显式 `--write <路径>`。
- 接口业务错误（base_resp.status_code ≠ 0）与空额度池直接报错，不再输出「M 订阅：正常」。
- 缓存命中率分母为 0 时是「未知」而不是 0；可视化 tooltip 与 KPI 卡都判空。
- 提交号 `PLUGIN-202612180422`，已受理。

### 2.2 1.21.26 · 按市场 AI 自动代码审查的 14 条意见再修一轮

- **缺失字段不再被归并成 0**：上游没给的字段一律记为 null（未知），依赖它的区间总量与缓存命中率按未知处理，
  并在 `totals.complete` / `totals.incompleteDates` 里说明缺哪几天。
- 宠物卡气泡正文直接渲染真实用量摘要：区间总量 / 日均 / 有消耗天数 / 峰值日 / 缓存命中率。
- **没有额度数据就不说额度**：点击台词分池改成「中性 / 有 5 小时窗口 / 有周窗口 / 收敛 / 告急」五池，
  拿不到对应窗口的 used 就走中性台词，周窗口数据也不推断 5 小时窗口。
- 有效数据点不足 6 个时把图表父容器一起隐藏，不留空图表区域，也不补零凑曲线。
- 数据点计数口径统一为 `daily` 的有效行数（真实的零消耗日也算一个点）。
- 提交号 `PLUGIN-202612180423`，后被更新的提交替代。

### 2.3 1.21.27 · 文案与数据同源

- 自查揪出一处不一致：宠物卡的兜底文案里讲了模型构成（M3.1-Flash 99.99% / M4 0.01%），
  但它自己的 `<mavis-data>` 快照里根本没有 `models` 字段 —— **数字没有出处**。补上 `models`。
- 逐日补齐 `cacheHitPercent`（零消耗日写 `null` = 未知，不是 0），与数据字段表对齐。
- 数据字段表补一行 `models`，并写明「数据里没有 models，就别在文案里讲模型构成」。
- **自查脚本化**：两份模板的 summary / fallback 里每个数字都必须能从本模板的快照算出来 ——
  逐日求和、模型合计、命中率公式全部交叉验证，不通过就不发。
- 第一次提交 `PLUGIN-202612180424` **受理失败**：ZIP 提交必须恰好 1 个附件，我当时误传了 2 个。
- 重提 `PLUGIN-202612180425`，已受理 → 待 MR 审批。

### 2.4 1.21.27 · 撤掉桌面桌宠的自动开启

- 之前把 `appearance/appearance.json` 的 `pages` 预写成 pet 槽位，宿主就会自己把桌宠小窗挂出来 —— 
  按你的要求**撤回**，`pages` 恢复空数组，宿主日志实证 `closed reason=deselected`。
- 右下角挂件（dock）不受影响，照常工作。
- **上架包内容零变化**（`appearance/` 与自用技能都不进上架包），不影响在审包。

### 2.5 1.21.28 · 补丁器实战修复（来自你本地机的复现）

见第 5、6 节，那一节展开写。

### 2.6 1.21.28 · 提交飞书市场 → 已正式上架

- 上架包与已提交的 1.21.27 逐条目 SHA256 比对：**只有 `.minimax-plugin/plugin.json` 一个文件不同，且仅版本号一行**。
- 提交表单实测形态：操作类型/来源类型/区域/启用端是点选式 option（class `base-component-select-list-editor-option`），
  三个文本字段是 contenteditable，ZIP 来源选中后才出现附件字段。
- **操作类型选「新插件」而不是「更新插件」**：插件尚未真正上架（1.21.27 仍在 MR 审核），按表单自己的规则
  「已上架才选更新」；而且历史 8 次提交**全部**是「新插件」并都被受理。切到「更新插件」会多出必填的
  「维护权证明」字段，选回「新插件」后该字段自动消失，可作为佐证。
- **附件数必须实测**：`upload_files` 对这个表单恒报 `FILE_UPLOAD_NOT_OBSERVED` 假阴性，
  实际是否挂上要靠附件区叶子节点计数确认（我确认到 `attach-item-title` 恰好 1 条）。
- 上传的那份 ZIP 与仓库 `dist/` 副本 **SHA256 完全一致**（B4160A5F…，336,810 B）。
- 12-19 19:57 受理 → 待 MR 审批 → 12-20 仍待审批 → **12-21 11:12「发布中」→「已发布」**。
- 状态用官方「上架状态查询」表单复核过：submission_id + 邮箱都匹配，返回**已发布、失败原因空**。
- 官方插件市场目录（180 条）里已能搜到 `mavis-traffic-pet` / 显示名「Mavis 流量桌宠」，可安装。

---

## 3. 飞书插件市场：提交史全表

| 版本 | submission_id | 结果 |
| --- | --- | --- |
| 1.21.23 / 1.21.24 时期 | `PLUGIN-202612170406` | 已受理 → 被替代（ID 见 v1.21.24 Release 正文） |
| 1.21.25 | `PLUGIN-202612180422` | 已受理 → 被替代 |
| 1.21.26 | `PLUGIN-202612180423` | 已受理 → 发布失败（被更新的提交替代） |
| 1.21.27 | `PLUGIN-202612180424` | **受理失败**：ZIP 提交必须恰好 1 个附件（我误传 2 个） |
| 1.21.27 | `PLUGIN-202612180425` | 已受理 → 待 MR 审批 → 被 1.21.28 替代（发布失败·被替代） |
| **1.21.28** | **`PLUGIN-202612190427`** | **已正式上架（2026-12-21）** |

- 提交记录页共 **9 条**记录：操作类型**全部**是「新插件」、来源全部 ZIP，其中仅 1 条（2 个附件）受理失败；
  另有 3 条属于 1.21.23/1.21.24 时期的早期提交，ID 未留档。
- 每次提交是**快照**：换包必须**递增版本号**重交，不能原地覆盖。
- 提交号只能从飞书「多维表格助手」会话里捞（提交记录页不显示 submission_id）。
- AI 自动代码审查若打回，意见也从「多维表格助手」消息下发（已取回过一次 14 条全文）。
- 提交表单：`https://vrfi1sk8a0.feishu.cn/share/base/form/shrcnbnpeor3z72fUkeHzrOE7vb`
- 状态查询表单：`https://vrfi1sk8a0.feishu.cn/share/base/form/shrcncjiq3QJqP0IYEFOytcEqrh`
- 取 submission_id / 状态消息：`https://ncn7ofh230fu.feishu.cn/next/messenger/` → 「多维表格助手」

### 1.21.28 的提交参数（原样）

| 字段 | 值 |
| --- | --- |
| Plugin 名 | `mavis-traffic-pet` |
| 操作类型 | 新插件 |
| 来源类型 | ZIP |
| ZIP 附件 | 恰好 1 个：`mavis-traffic-pet-marketplace-1.21.28.zip` |
| 目标区域 | CN |
| 启用端 | 桌面端 |
| 组织/团队 | 魔炮天王魔理沙 |
| 联系邮箱 | 1434220361@qq.com |

---

## 4. 三种包形态（别混）

| 形态 | 作用 | 条目数 | 大小 | SHA256 |
| --- | --- | --- | --- | --- |
| 上架包 marketplace-1.21.28 | **已上架的那一份**，官方市场分发 | 23 | 336,810 B | `B4160A5FBFF70B9B21749734B6BE62318347F7AEC0FF0C772A84C7B757B3264D` |
| 完整包 full-1.21.28 | 自用：+右下角挂件 +桌面桌宠 +补丁器 +额度技能 | 78 | 2,290,417 B | `FA69A3CF76C1772C8F4F55BFD4B39C351185DFFBCAABBB52580E9133D260CEE0` |
| 补丁器启动器 code-mod-launcher | Code 更新后重打补丁（无 Node 也能跑） | 10 | 64,362 B | `D9A8A1CA6A81F541F569584126956880D7A04FC22282B3434479FEB7E0591C0E` |

### 上架包（23 条目）里有什么

- `.minimax-plugin/plugin.json`（817 B，**只有 2 个 skill，且没有 `appearance` 字段**）
- `scripts/query-usage.mjs` + 两个 Skill 目录里各一份副本（9,190 B × 3）
- `skills/mavis-usage-query/`（SKILL.md + 脚本）
- `skills/mavis-usage-query-visualizer/`（SKILL.md + genui.json + references/ 9 份 + 脚本 + 头像）
- `assets/mavis-avatar{,-alert,-happy}.png`、`icon.png`、`README.md`（上架版专属，3,605 B）

### 上架包**不含**（刻意分层，不是漏发）

- `appearance/`（桌宠槽位）、`dock/`（右下角挂件）、`pages/pet/`（桌面桌宠）
- `tools/code-mod/`（改宿主 app.asar 的补丁器）、`tools/installer/`、`tools/byok/`
- `scripts/query-usage-quota.mjs` 与 `skills/mavis-usage-query-self/`（额度直查只随完整包）

### 完整包（78 条目）比上架包多出来的

`appearance/appearance.json`、`dock/{dock.json,dock.js,dock.css}`、`pages/pet/{index.html,mavis.png}`、
`scripts/query-usage-quota.mjs`、`skills/mavis-usage-query-self/`、`tools/code-mod/`(10)、`tools/installer/`、
`tools/byok/`（js-yaml 运行时）、`tools/sync-skill-scripts.mjs`、`docs/HANDOVER.md`、`CHANGELOG.md`。

> 结论：**市场里能搜到的版本只有两个 Skill**；右下角挂件和桌面桌宠必须走 GitHub 完整包 + 打补丁。

---

## 5. 1.21.28 补丁器：两个真 bug（根因 + 修法）

这两个都是**你本地机复现出来的**，我逐行核对确认后回流到公司机仓库。

### Bug 1 · 宿主进程检测把所有 `MiniMax Code.exe` 都当成宿主 → 干等十分钟超时

**根因**：原 `isAppRunning()` 按镜像名一把梭匹配 `MiniMax Code.exe`。于是

1. GPU / 渲染 / 崩溃处理这些 `--type=` 子进程没走干净，就一直判「Code 还在运行」；
2. 更阴的是：补丁器**自己是拿 `MiniMax Code.exe` 当 node 跑的**（借 Electron 当运行时），
   命令行里没有 `--type=`，于是被自己认成宿主 —— 永远等不到你退出。

**修法**：只认主进程（命令行里**没有** `--type=` 的那个），并排除自身 PID。

### Bug 2 · 安装目录写死默认路径 → 你装在 D:\AI 根本找不到

**根因**：补丁器直接假设 Code 装在默认路径。

**修法**：新增 `detectResourcesFromRunningApp()` —— 从**运行中的 Code 主进程**反推 `resources` 目录，
任意自定义安装位置都能自动找到；另支持 `MINIMAX_CODE_EXE` 环境变量显式指定。

### 验证方式（当时就是这么测的）

把 PATH 砍到只剩 `C:\Windows\System32`，并把 `LOCALAPPDATA` / `ProgramFiles` 指向不存在的目录，
补丁器**仍然**定位到宿主并正确报出「Code 正在运行：是」「当前包带补丁：是」。

---

## 6. 1.21.28 另外 5 项改进

1. **powershell 改用绝对路径调用**（`%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe`）——
   PATH 被裁剪时（精简启动器 / 服务环境）也调得动。
2. **等待提示降频**：每 2 秒刷屏改成每 10 秒一次；超时文案改成「从系统托盘图标右键退出」。
3. **新增 `MINIMAX_CODE_FORCE_APPLY=1`**：跳过等待直接换包（包被占用时会干净失败并回滚）。
4. **挂件的 config 监听去抖**（300 ms）：Code 启动时 50 毫秒内重复触发 6 次的刷屏日志修掉了。
5. **启动器多一条探测链**：PATH 里的 node → `MINIMAX_CODE_EXE` → 运行中 Code 进程反推 → 默认路径。

另：`run-node.cmd` 借 Electron 当 node 时必须同时加 `ELECTRON_NO_ASAR=1`，
否则 Electron 的 asar-aware fs 把 `app.asar` 当目录 → ENOENT / 0 字节。

---

## 7. 桌面桌宠为什么撤

我一度把 pet 槽位写进 `appearance/appearance.json`，宿主就自动把桌宠小窗挂出来了。
你要求去掉，于是：

- `appearance/appearance.json` 的 `pages` 恢复**空数组**（当前真实状态，已核过）；
- 宿主日志实证 `18:08:02 [PluginPet] closed reason=deselected`，pet 渲染进程消失；
- 仓库与 SKILL.md 一并回退（commit `4f24ee0`）；
- **右下角挂件保留**，不受影响。

想开桌宠：自己写 pet 槽位 + 在宿主外观设置里手动选一次。

---

## 8. GitHub 侧现状

- 仓库：`https://github.com/iddsxbk/mavis-traffic-pet`（账号 iddsxbk / 显示名 mlssxbk）
- HEAD：`050e33a` · 工作区干净 · `main` 已推送
- tag：`v1.21.23` / `v1.21.24` / `v1.21.25` / `v1.21.26` / `v1.21.27` / `v1.21.28`
- **Release 只有 5 个**：v1.21.23 / .24 / .25 / .26 / **v1.21.27（Latest）**。
  **v1.21.28 没有 Release 页面**（你说过「不用了」），沿用 `dist/` 直链惯例。
- 所有 Release 的 `assets` 都是**空数组** —— GitHub 二进制附件上传口在当前界面下拿不到，
  所以正文一律写 `raw/main/dist/...` 直链。
- `dist/` 里现有 19 个包：完整包 1.21.23–1.21.28、上架包 1.21.25–1.21.28、
  单技能包（usage-query / visualizer）1.21.23–1.21.27、补丁器启动器 1 份。

### 近期提交

```
050e33a  docs: 1.21.28 飞书插件市场已正式上架 (PLUGIN-202612190427, 2026-12-21)
9c1758a  docs: 记录 1.21.28 飞书市场提交 PLUGIN-202612190427 (已受理, CN/桌面端/ZIP)
79fc6e0  docs: 并入用户本地机新踩的 7 个坑到交接文档排障清单
5c1d450  docs+installer: 同步 1.21.28 包名到一键安装器与交接文档,补第 12 节
1a591b1  fix(code-mod): 宿主进程检测重写 + 安装目录通用探测 (1.21.28)
d355ba4  docs: 补用户本地机的确定落盘路径与附件芯片说明
4f24ee0  revert: 撤掉桌面桌宠的自动开启
1ca613b  docs: 加入交接文档 HANDOVER.md
77acb2d  feat(installer): 新增 install-pet.cmd 一键安装器
9cc9006  chore(code-mod): 启动器加 v2 版本横幅并输出新文件名
0ef39f4  fix(code-mod): 启动器不再强制依赖 Node.js (新增 run-node.cmd)
9b83994  fix(code-mod): 补丁模块晚加载时扫现存窗口兜底
```

---

## 9. 公司机运行态实锤

| 检查项 | 实测值 |
| --- | --- |
| `app.asar` | 479,266,131 B，**当前包带补丁：是** |
| Code 正在运行 | 是 |
| 备份 | `app.asar.bak-20261217101855` / `-20261217102130` / `-20261217102946` |
| 挂件日志 | `plugin-dock.log` 持续刷新到 2026-12-21 15:58（`config changed, refreshing dock data`） |
| 插件 manifest | version **1.21.28**，3 个 skill，`appearance` 字段在 |
| 桌宠 | **已撤**（`pages: []`，宿主已 `deselected`） |

---

## 10. 资源总清单 ★

### 10.1 本地文件（公司机，绝对路径）

**交付给你的那一套**：`C:\Users\ONE\Downloads\mavis-dock\`

| 文件 | 大小 | SHA256 | 用途 |
| --- | --- | --- | --- |
| `mavis-traffic-pet-full-1.21.28.zip` | 2,290,417 | `FA69A3CF76C1772C…` | **完整包**：两个 Skill + 右下角挂件 + 桌面桌宠 + 补丁器 |
| `code-mod-launcher-v2-nodefree.zip` | 64,362 | `D9A8A1CA6A81F541…` | 只含打补丁那套，Code 更新后重打补丁用（无 Node 也能跑） |
| `install-pet.cmd` | 3,757 | `377E608CB10D8492…` | 一键安装器：装插件 + 打补丁 + 自动出报告 |
| `appearance.json` | 984 | `CD964938708DBE40…` | 本机外观配置（`pages` 空 = 不开桌宠） |
| `HANDOVER.md` | 21,141 | `6AE29986CCE04264…` | 仓库版交接文档（12 节，含路径速查与排障清单） |

**同一套的第二份拷贝**（拿给新对话用）：
`C:\Users\ONE\.minimax\sessions\mvs_70335650a6ac4519ba293b249de935c3\workspace\交付给你\`
（`交接文档-给新对话.md` 代替 `HANDOVER.md`，其余 4 个文件同名同哈希）

**飞书提交用的那一份上架包**（就是已上架的原件）：
`C:\Users\ONE\.minimax\sessions\mvs_70335650a6ac4519ba293b249de935c3\workspace\飞书提交\mavis-traffic-pet-marketplace-1.21.28.zip`
336,810 B，SHA256 `B4160A5FBFF70B9B21749734B6BE62318347F7AEC0FF0C772A84C7B757B3264D`（与仓库 `dist/` 副本**逐字节相同**）

**插件本体（= 仓库本体）**：`C:\Users\ONE\.minimax\plugins\mavis-traffic-pet\`

### 10.2 GitHub raw 直链（2026-12-21 实测全部 200）

```
https://raw.githubusercontent.com/iddsxbk/mavis-traffic-pet/main/dist/mavis-traffic-pet-full-1.21.28.zip
https://raw.githubusercontent.com/iddsxbk/mavis-traffic-pet/main/dist/mavis-traffic-pet-marketplace-1.21.28.zip
https://raw.githubusercontent.com/iddsxbk/mavis-traffic-pet/main/dist/mavis-traffic-pet-code-mod-launcher.zip
https://raw.githubusercontent.com/iddsxbk/mavis-traffic-pet/main/docs/HANDOVER.md
https://raw.githubusercontent.com/iddsxbk/mavis-traffic-pet/main/README.md
```

### 10.3 飞书 / 市场入口

```
插件市场安装：MiniMax Code 左侧栏「插件 · 技能」→ 搜索 Mavis 流量桌宠 → 安装
提交表单：https://vrfi1sk8a0.feishu.cn/share/base/form/shrcnbnpeor3z72fUkeHzrOE7vb
状态查询：https://vrfi1sk8a0.feishu.cn/share/base/form/shrcncjiq3QJqP0IYEFOytcEqrh
取 submission_id / 状态：飞书网页版「多维表格助手」会话
```

---

## 11. 你自己那台电脑：怎么装（照抄即可）

你那边没有 Node/git，所以走**一键安装器**这条路：

1. 把 `mavis-traffic-pet-full-1.21.28.zip` 拷到你自己电脑（怎么拷随你，U 盘 / 网盘都行）；
2. 解压，得到目录；把目录改名成 `mavis-traffic-pet`；
3. 放进 `%USERPROFILE%\.minimax\plugins\`（你那边是 `C:\Users\jdy\.minimax\plugins\`）；
4. **先从系统托盘图标右键退出 MiniMax Code**（只关窗口不算，进程还在后台，app.asar 被锁会失败）；
5. 双击 `tools\code-mod\apply.cmd` —— 它自己会：重新打包 → 全量校验 → 等你退出 → 备份原包 → 替换 → 再校验 → 自动重启 Code；
6. 右下角出现 Mavis 大头就成功了。想自检：`node tools/code-mod/patch-code.mjs status`（看「当前包带补丁」那行）。

Code 更新后补丁会失效（`app.asar` 被换回官方原版），重跑一次 `apply.cmd` 即可。
实在不想手工装，也可以用 `install-pet.cmd`（会装插件 + 打补丁 + 出报告）。

---

## 12. 踩坑清单（别再踩）

### 飞书市场

- **ZIP 提交必须恰好 1 个附件**，传 2 个直接「受理失败」（我踩过：0424）。
- `upload_files` 对这个表单**恒报 `FILE_UPLOAD_NOT_OBSERVED` 假阴性**，文件其实挂上了；
  必须用**附件区叶子节点计数**确认到底几个（看 `attach-item-title`）。
- 点选式 option：第一次点没生效是常态（DOM 重排），点完要**读回 class** 确认 `-option-checked` 在位。
- 填完 contenteditable 后索引会重排 —— 用 label 锚点定位，别用 nth 顺序。
- 提交记录页**不显示 submission_id**，只能去飞书「多维表格助手」会话里捞。
- 「操作类型」选更新会多出必填的「维护权证明」；插件还没上架就该选「新插件」。

### 补丁器 / cmd / PowerShell

- `tasklist` 按镜像名匹配会误判（已修）：子进程没走干净就判「还在运行」；补丁器自己也是 `MiniMax Code.exe`。
- **cmd 的 `echo` 行里 `>` 是重定向符**：`echo   ... -> 退出` 会把后面的中文当成文件名写出去。
- **cmd 的 `echo` 行里裸括号落在 `if (...)` 块里**会让解析中断（报「`.` was unexpected at this time」），块内后续全不执行。
- **PowerShell 5.1 没有 `< NUL` 重定向，也没有 `&&`**；`>` 重定向写文件是 UTF-16，cmd 读不了 → 用 `| Out-File -Encoding utf8`。
- `Copy-Item` 目标名含中文/括号可能静默失败 → 用 `-LiteralPath` 或 ASCII 文件名。
- 写 `app.asar` / `minimax-agent-cn-config.json` 会被安全策略拒 → **apply.cmd / patch-code 必须你本人双击**
  （会关 Code、终止会话）。

### Agent 侧工具

- **工具没注入 harness 时别硬刚**：2026-12-16 那次 `computer_*`（桌面操控）工具整个不在本会话的工具目录里
  （`tool_search` 只返回 plugin_list / mcp_browser / plugin_set_enabled / app_update_check / section_list），
  于是既点不了界面也截不了图。当时的绕行方案是**改走 文件 → 日志 → 内置浏览器**三条路，照样把问题定位完了。
  需要桌面操控能力时，正确解法是**装/启用对应插件**（`computer-use` 官方插件「电脑操控」），而不是换 harness。
  2026-12-24 复查：该插件已 enabled=true，42 个 `computer_*` 工具可被 `tool_search` 搜到，
  `computer_app_list` 实测直接可用（companion 进程 `minimax-computer-use.exe` 起于 11:30:30）。

- `tools.bash` 传 `timeout` 属性会被拒（只带 `command`）；长任务用 `run_in_background` + `task_output`。
- `run_code` 内没有顶层 import/require、没有 setTimeout → 写 `.cjs` 再 `tools.bash` 跑。
- `tools.write` 覆盖「本 session 写过但之后又被脚本改过」的文件也会被拒 → 先 `read`。
- `tools.edit` 的 `old_string` 必须与磁盘逐字符一致。
- Electron 当 node 必须同时加 `ELECTRON_NO_ASAR=1`，否则 asar-aware fs 把 `app.asar` 当目录。
- GenUI 只用 `--mw-*` token，禁止硬编码 hex / Tailwind。

---

## 13. 遗留待办

- [ ] **你自己那台电脑**：装完整包 → 打补丁 → 验证右下角挂件（唯一主线）
- [ ] **群帖**：你选的是「先不发」，等你主动提（内容方向：市场已上架、MR 卡了几天、为什么）
- [ ] 可选：给 **v1.21.28** 补一个 GitHub Release 页面（目前只有 v1.21.27 是 Latest）
- [ ] 可选：桌面桌宠要不要重新开（现在是关的）

---

## 14. 一句话记忆版

> 市场包（23 条目、只两个 Skill）**已上架**；完整包（78 条目、含挂件/桌宠/补丁器）在 GitHub；
> 补丁器的两个真 bug 已修并验证；公司机挂件在跑、桌宠已撤；
> **下一步只有一件事：把你自己那台电脑装上完整包并打补丁。**