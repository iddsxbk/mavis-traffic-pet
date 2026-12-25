# Mavis 流量桌宠 —— 交接文档（给新对话 / 本地机器）

> 生成时间：2026-12-19 17:45（公司机器 DESKTOP-EFDUMG1）
> 用途：把这段对话的上下文一次性带到新对话。新对话在**用户自己的电脑**上操作。
> 插件名：Mavis 流量桌宠 · 仓库 `iddsxbk/mavis-traffic-pet` · 版本 **1.21.29**
> 整轮整合纪要（1.21.25→1.21.28 全过程 + 资源清单 + 踩坑）：`docs/ROUNDUP-1.21.28.md`

---

## 0. 一句话现状

插件本体已到 **1.21.29**（完整包重打，GitHub 线），飞书市场提交 **PLUGIN-202612190427（1.21.28）已正式上架**（2026-12-21），
GitHub Release **v1.21.27 已发布**。**1.21.29 只动 GitHub 完整包，不重交市场**：上架包内容与已上架的 1.21.28 逐条目 SHA256 比对**完全一致**。
**公司那台电脑上挂件 + 桌面桌宠都已跑起来并验证过**；**用户自己的电脑上还没装、没打补丁**，这是当前唯一主线待办。

---

## 1. 目标与边界

- 主线：把插件推上**飞书插件市场** + **GitHub 公开仓库**。
- 副线：在用户自己的电脑上把**右下角挂件**和**桌面桌宠**真正跑起来。
- 市场版只上架两个 Skill（用量统计 + 可视化），**不含挂件/桌宠/补丁器**——这是刻意分层，不是漏发。

---

## 2. 外部状态（可直接查证）

### 飞书插件市场

| 提交号 | 版本 | 状态 |
|---|---|---|
| PLUGIN-202612180422 | 1.21.25 | 已受理 |
| PLUGIN-202612180423 | 1.21.26 | 被 supersede |
| PLUGIN-202612180424 | 1.21.27 | **受理失败**（ZIP 提交必须恰好 1 个附件，我第一次误传了 2 个） |
| PLUGIN-202612180425 | 1.21.27 | 已受理 → 被 1.21.28 的新提交替代（superseded） |
| **PLUGIN-202612190427** | **1.21.28** | **已正式上架**（2026-12-21；官方市场目录已能搜到 `mavis-traffic-pet`） |

- 1.21.28 提交参数：操作类型「新插件」/ 来源 ZIP / 区域 CN / 启用端桌面端 / 组织「魔炮天王魔理沙」/
  邮箱 1434220361@qq.com / 附件**恰好 1 个** `mavis-traffic-pet-marketplace-1.21.28.zip`
- 状态时间线：待 MR 审批 → 2026-12-21 11:12 发布中 → **已发布**（市场目录可搜到，展示名「Mavis 流量桌宠」）

- 提交表单：`https://vrfi1sk8a0.feishu.cn/share/base/form/shrcnbnpeor3z72fUkeHzrOE7vb`
- 状态查询表单：`https://vrfi1sk8a0.feishu.cn/share/base/form/shrcncjiq3QJqP0IYEFOytcEqrh`
- 提交号只能从飞书「多维表格助手」会话里捞（提交记录页不显示 submission_id）
- AI 自动代码审查若打回，反馈从「多维表格助手」消息下发（已取回过一次 14 条全文）

### GitHub

- 仓库：`https://github.com/iddsxbk/mavis-traffic-pet`（账号 iddsxbk / 显示名 mlssxbk）
- Release **v1.21.27** 已发布（Latest）：`https://github.com/iddsxbk/mavis-traffic-pet/releases/tag/v1.21.27`
- 正文直链 `dist/` 下的四个包（1.21.23–1.21.27 + code-mod-launcher.zip），四条 raw 链接实测全 200
- tag：`v1.21.26` → `2cecedf`，`v1.21.27` → `eb73da8`
- 近期提交：
  - `956edbf` 本机开启桌面桌宠槽位（appearance.pages 写 pet 槽位）——**只影响完整包/本机，不影响在审上架包**
  - `9b83994` 补丁模块晚加载时扫现存窗口兜底（挂件失联根因修复）
  - `0ef39f4` 启动器不再强制依赖 Node.js（新增 run-node.cmd）
  - `9cc9006` 启动器加 v2 版本横幅 + 换新文件名（避开浏览器缓存）
  - 再往后：把 `install-pet.cmd` 一键安装器放进 `tools/installer/`
---

## 3. 文件地图（插件目录 = 仓库本体，in-place）

```
C:/Users/ONE/.minimax/plugins/mavis-traffic-pet/
|-- .minimax-plugin/plugin.json      # 1.21.27，3 个 skill
|-- appearance/appearance.json       # pages 已写 pet 槽位（仅本机/完整包）
|-- dock/{dock.json,dock.js,dock.css} # 右下角挂件
|-- pages/pet/{index.html,mavis.png,usage.json}  # 桌面桌宠（usage.json 是运行时快照，不入库）
|-- scripts/query-usage.mjs          # 上架版离线归并器（不联网/不读宿主/不写盘）
|-- scripts/query-usage-quota.mjs    # 自用额度脚本（默认不写盘）
|-- skills/mavis-usage-query/                # 上架版技能
|-- skills/mavis-usage-query-visualizer/     # 上架版技能
|-- skills/mavis-usage-query-self/           # 仅完整包（额度窗口/挂件自检/桌宠）
|-- tools/code-mod/                  # 补丁器 apply/check/verify/restore/run-install + run-node.cmd + module/plugin-dock.js
|-- tools/installer/install-pet.cmd # 一键安装器（新版）
|-- tools/release/build-release.mjs # 打包器（MARKETPLACE_FILES 白名单 + TRANSFORMS）
`-- dist/ release/                   # 成品包
```

---

## 4. 公司机器上已完成（**不用在新对话里重做**）

- 插件已装在 `C:/Users/ONE/.minimax/plugins/mavis-traffic-pet`（1.21.27 + pet 槽位已开）
- `app.asar` 已打补丁（479,266,131 字节，「当前包带补丁：是」），备份 `app.asar.bak-20261217101855/102130/102946`
- 17:19:48 重启过 Code；日志实锤：
  - `17:19:51 [plugin-dock] injected into window 2`（右下角挂件注入成功）
  - `18:08:02 [PluginPet] closed reason=deselected`（**桌宠已按用户要求撤掉**，appearance 的 `pages` 恢复为空数组）
- 桌宠快照已刷新：5h 13% / 周 13% / M 订阅正常 / 积分 1802 / 余额 ¥53.21
- 宿主 appearance 缓存：`C:\Users\ONE\.minimax\v2\appearance-cache\b3e26bac3a5a1895\<内容摘要>\page-pet\`
- 排障日志真实路径：**`C:\Users\ONE\.minimax\plugins\plugin-dock.log`**（不在插件目录里）

---

## 5. 用户本地机器待办（**当前主线**）

1. 把 **完整包**装到本地：`%USERPROFILE%\.minimax\plugins\mavis-traffic-pet\`
   （完整包 zip 的**根层就是插件目录本身**：`.minimax-plugin/`、`dock/`、`pages/`、`tools/`…）
2. 打补丁：本地跑免 Node 启动器的 `apply.cmd`
   - 完整包里的 `appearance/appearance.json` 的 `pages` 是**空数组** —— 桌宠默认不挂载，桌面右下角干净
3. 重开 Code → 右下角挂件应该出现（**桌宠不会出来**，这是用户明确要求的）
4. 验证并把 `install-report.txt` 贴回新对话（安装器自动生成）

**一键做法**（三个文件放同一目录、名字一字不差，然后双击 `install-pet.cmd`）：

| 文件 | 说明 |
|---|---|
| `install-pet.cmd` | 一键安装器：装插件 → 解包补丁器 → 体检 → 打补丁 → 出报告 |
| `mavis-traffic-pet-full-1.21.29.zip` | 完整包（ASCII 文件名） |
| `code-mod-launcher-v2-nodefree.zip` | 免 Node 补丁器 v2 |
| `appearance.json` | 备用：已有旧版插件时直接覆盖 `appearance\appearance.json` 补桌宠槽位 |

- 仓库里也有：`tools/installer/install-pet.cmd`
- GitHub raw：`https://raw.githubusercontent.com/iddsxbk/mavis-traffic-pet/main/tools/installer/install-pet.cmd`
- 免 Node 启动器 raw：`https://raw.githubusercontent.com/iddsxbk/mavis-traffic-pet/main/dist/mavis-traffic-pet-code-mod-launcher.zip`

---

## 6. 关键决策（别推翻）

1. **上架包与完整包能力分层**：市场包只有两个 Skill（走宿主 `usage_get`）；完整包另有 `mavis-usage-query-self`（额度窗口/挂件自检/桌宠）、dock、code-mod。市场包会删掉 manifest 的 appearance 字段，也不含 `appearance/`、`pages/` 目录 —— 所以**改本机 appearance 完全不影响在审上架包**。
2. **额度窗口无法保留在上架包**（必须用宿主登录态换，终审规则禁止）→ 上架版只给 token 用量统计，额度百分比以宿主 App「用量」面板为准。
3. **缺失 ≠ 0**：归并器、schema、组件配方、脚本、文案一律 null/未知优先，绝不补零。
4. **宠物卡必须自带用量摘要**：额度字段缺失时气泡正文仍要显示真实 token 用量。
5. **额度台词必须有数据依据**：拿不到对应窗口的 `used` 就走 `neutral` 中性池；周窗口数据不能推断 5 小时窗口。
6. **数据点计数口径**统一为 `daily` 有效行数（真实零消耗日也算一个点）。
7. **文案与数据快照同源**：summary / 可见结论 / fallback 里每个数字都必须能从该模板自己的 `<mavis-data>` 算出（已脚本化交叉验证）。
8. **每次市场提交是快照**：换包必须递增版本号重交，旧的会被平台标 superseded。
9. **桌面桌宠 pet 槽位**需宿主识别；本机写入 appearance.json 后宿主 2 秒内就开出窗口。
10. **群帖求人工 review**：用户已明确选择「**先不发**」——不要主动发。
---

## 7. 已知坑与硬性限制

**安全策略硬墙**

- 写/移动 `app.asar`、`minimax-agent-cn-config.json` 会被工具层直接拒。
- `apply.cmd` / `patch-code.mjs apply` 会写 `resources\app.asar` 且要关掉 Code（会终止当前会话）→ **必须由用户自己双击**，Agent 不要代跑。
- 禁止永久删除：删除用 `& "C:\Users\ONE\.minimax\bin\mavis-trash-dec19709238c.cmd" "<path>"`（裸 `mavis-trash` 与 `Remove-Item -Recurse -Force` 被拦）。
- Key/凭据不进聊天、不落盘、不进命令行参数。

**PowerShell 5.1（公司机器）**

- 不支持 `&&` / `||`；`>` 重定向写文件会写成 UTF-16 → 必须 `| Out-File -Encoding utf8`。
- 读文件/解析 JSON 走 Node 或读取工具，别用 Get-Content 硬啃。

**工具层**

- `tools.bash` 的 schema **拒绝 `timeout` 属性**（只带 `command`）；长任务用 `run_in_background: true` + `task_output`。
- `run_code` 内无顶层 import/require、无 setTimeout → 写 `.cjs` 再 `tools.bash` 跑。
- `tools.write` 覆盖未在本 session 读过的文件会被拒；`tools.edit` 的 `old_string` 必须与磁盘逐字符一致。
- `grep` 对某些路径/含 `|` 的 literal 模式会静默返回空 → 改用读取 + JS 分析。
- `Copy-Item` 目标名含中文/括号可能静默失败 → 用 ASCII 文件名或 `-LiteralPath`。
- 写 CHANGELOG 整段覆盖会丢历史 → `git show HEAD:CHANGELOG.md` 取回再拼接。

**cmd / 批处理（这次踩的坑）**

- **`echo` 行里的裸括号落在 `if (...)` 块里会把 cmd 解析器带沟里**（报「`.` was unexpected at this time」，块内后续语句全不执行）。要么转义，要么改成没括号。
- `tar -xf x.zip -C dir`（Win10 1803+ 自带 bsdtar）比 PowerShell `Expand-Archive` 更稳，不依赖 PATH 里有 powershell。
- `ELECTRON_RUN_AS_NODE=1` 借 MiniMax Code 自带 Electron 当 Node：**必须同时加 `ELECTRON_NO_ASAR=1`**，否则 Electron 的 asar-aware fs 会把 `app.asar` 这个文件本身当归档目录，补丁器读不到（会报 ENOENT / 0 字节）。

**飞书**

- `upload_files` 对提交表单**恒报假阴性**（`FILE_UPLOAD_NOT_OBSERVED`），文件其实挂上了 → 必须用**附件区叶子节点计数**确认恰好 1 个再提交。
- GitHub Release 无法挂二进制附件（资产上传口是隐藏的 `#releases-upload`，运行时拿不到）→ 沿用 dist 直链做法。

---

## 8. 排障速查

| 现象 | 原因 | 处理 |
|---|---|---|
| 挂件不出现，日志无 `injected into window` | 模块晚于窗口加载，错过 browser-window-created | 已修（`findDockWindow` 兜底）；旧包需重打补丁或重启 Code |
| `[x] node not found` | 本机没装 Node | 用 v2 启动器（免 Node）；或装 Node.js |
| `current package read failed: ENOENT` | Electron-as-node 没关 asar-aware fs | 加 `ELECTRON_NO_ASAR=1` |
| 补丁后挂件仍不出现 | Code 升级换掉了 `app.asar` | `node patch-code.mjs status` 看「当前包带补丁」，是「否」就重跑 apply.cmd |
| 桌宠浮窗没出来 | 正常状态 —— 桌宠已按用户要求撤掉，`pages` 为空数组 | 想开才写 pet 槽位并重启 |
| 桌宠气泡空白 | `pages/pet/usage.json` 没刷新 | `node scripts/query-usage-quota.mjs --write pages/pet/usage.json` |

---

## 9. 常用校验命令

```powershell
# 构建 + 全套校验
node "<plugin>\tools\release\build-release.mjs"
node "<ws>\validate-plugin.mjs"; node "<ws>\validate-genui.mjs"; node "<ws>\validate-pet-widget.mjs"
node "<plugin>\tools\sync-skill-scripts.mjs" --check
node "<ws>\audit-14-items.cjs" "<plugin>\release\mavis-traffic-pet-marketplace-1.21.27.zip"
node "<ws>\cross-check-templates.cjs" "<ws>\zip-extract\examples.md" "<ws>\zip-extract\pet-widget.md"
node "<ws>\audit-market-zip.cjs" "<plugin>\release\mavis-traffic-pet-marketplace-1.21.27.zip"

# 额度快照 / 预览服务
node "<plugin>\scripts\query-usage-quota.mjs" --write "<plugin>\pages\pet\usage.json"
node "<ws>\serve-pet.cjs" "<plugin>\pages\pet" 8731     # 必须走 HTTP，file:// 下 fetch 被拦

# 补丁（写 app.asar，Agent 不要代跑）
node "<plugin>\tools\code-mod\patch-code.mjs" status
node "<plugin>\tools\code-mod\patch-code.mjs" apply --resources="<resources 目录>"

# git
git -C "<plugin>" add -A; git -C "<plugin>" commit -m "..."; git -C "<plugin>" push origin main
```

> 自查脚本在会话 workspace：`audit-14-items.cjs`（18 项断言）、`cross-check-templates.cjs`（数字溯源）、
> `inspect-zip.cjs`、`diff-pkg.cjs`、`ls-zip.cjs`、`extract-refs.cjs`、`asar-check-dock.cjs`、`serve-pet.cjs`

---

## 10. 待办清单

- [ ] **用户本地机器**：装完整包 → 跑 `install-pet.cmd` → 重开 Code → 验证右下角挂件 → 贴回 `install-report.txt`
- [x] **飞书**：`PLUGIN-202612190427`（1.21.28）**已正式上架**（2026-12-21；市场目录已可搜到）
- [ ] **飞书**：若被 AI 代码审查打回，逐条修意见 → **递增版本号** → 重新提交（记住：只挂 1 个附件）
- [ ] **群帖**：用户已选「先不发」，等他主动提
- [ ] 可选：给 1.21.28 补 GitHub Release 二进制附件（当前用 dist 直链绕过）

---

## 12. 1.21.28 更新（2026-12-19 18:5x，来自用户本地机的复现）

用户本地机（Code 装在 `D:\AI\MiniMax Code`）跑补丁时复现了两个真 bug，已回流修复（commit `1a591b1`）：

1. **`isAppRunning()` 按镜像名匹配 → 永远等不到退出**：
   GPU / 渲染 / 崩溃处理这些 `--type=` 子进程没走干净就一直判「Code 还在运行」；
   而补丁器自己是拿 `MiniMax Code.exe` 当 node 跑的（命令行里没有 `--type=`），会被当成宿主。
   现在只认主进程（命令行里没有 `--type=` 的那个）并排除自身 PID。
2. **安装目录写死默认路径**：本地机的 Code 不在 `%LOCALAPPDATA%\Programs`，探测不到。
   新增「从运行中的 Code 主进程反推 `resources` 目录」，任意安装位置都能找到；
   另支持 `MINIMAX_CODE_EXE` 环境变量直接给宿主 exe。

顺手改进：

- **powershell 改用绝对路径调用**（`%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe`）——
  PATH 被裁剪时（精简启动器 / 服务环境）也能调得动；
- **等待提示 2 秒 → 10 秒**，超时文案改成「从系统托盘图标右键退出」（只关窗口不算）；
- **新增 `MINIMAX_CODE_FORCE_APPLY=1`**：跳过等待直接换包（包被占用时干净失败并回滚）；
- **挂件的 config 监听去抖**：Code 启动时 50 毫秒内重复触发 6 次的刷屏日志修掉了；
- **启动器探测顺序**：PATH 里的 node → `MINIMAX_CODE_EXE` → 运行中的 Code 进程 → 默认路径。

验证：把 PATH 砍到只剩 `C:\Windows\System32`、并把 `LOCALAPPDATA`/`ProgramFiles` 指到不存在的目录，
补丁器依然能定位宿主并正确报出「Code 正在运行：是」。

### 用户本地机新踩的坑（并入排障清单）

1. **只关窗口 ≠ 退出 Code**：点右上角 X 只是缩回托盘，宿主主进程还在 → 补丁一直等；
   必须从**系统托盘图标右键 → 退出**。
2. **`app.asar` 在 Code 运行时被锁**（`EBUSY`）：rename 不动，换包必须先退干净。
3. **`tasklist` 按镜像名匹配会误判**（已修）：子进程没走干净就判「还在运行」；
   补丁器自己也是 `MiniMax Code.exe`，也会被误判。
4. **cmd 的 `echo` 行里 `>` 是重定向符**：`echo   ... -> 退出` 会把后面的中文当成文件名写出去。
5. **独立启动的进程能活过父进程退出**：`Start-Process cmd /c ...` 起的等待窗口，
   在 Code 退出后仍能继续完成换包 + 重启 Code。
6. **PowerShell 5.1 没有 `< NUL` 重定向**，也没有 `&&`；读 UTF-8 文件要用 `Get-Content -Encoding utf8`。
7. **`tools.write` 覆盖同 session 写过的文件仍会被拒**：覆盖前必须先 `read` 一次。

**版本状态**：仓库线 **1.21.29**（仅完整包重打）；飞书在审快照仍是 **PLUGIN-202612190427（1.21.28）**，
两个上架包逐条目比对**只有 `.minimax-plugin/plugin.json` 一个文件不同，且仅版本号** ——
市场包内容零变化，但换包必须递增版本号重交，**已重交（2026-12-19 19:57 受理）→ 2026-12-21 已正式上架**。

---

## 11. 路径速查（复制粘贴用）

### 公司机器（DESKTOP-EFDUMG1）上的本次交付文件

```
C:\Users\ONE\.minimax\sessions\mvs_70335650a6ac4519ba293b249de935c3\workspace\交付给你\交接文档-给新对话.md
C:\Users\ONE\.minimax\sessions\mvs_70335650a6ac4519ba293b249de935c3\workspace\交付给你\install-pet.cmd
C:\Users\ONE\.minimax\sessions\mvs_70335650a6ac4519ba293b249de935c3\workspace\交付给你\mavis-traffic-pet-full-1.21.29.zip
C:\Users\ONE\.minimax\sessions\mvs_70335650a6ac4519ba293b249de935c3\workspace\交付给你\code-mod-launcher-v2-nodefree.zip
C:\Users\ONE\.minimax\sessions\mvs_70335650a6ac4519ba293b249de935c3\workspace\交付给你\appearance.json
```

### 用户本地机器上会用到的路径

```
%USERPROFILE%\.minimax\plugins\mavis-traffic-pet\                      # 插件安装目录（完整包解到这里）
%USERPROFILE%\.minimax\plugins\mavis-traffic-pet\.minimax-plugin\plugin.json
%USERPROFILE%\.minimax\plugins\mavis-traffic-pet\tools\code-mod\apply.cmd      # 补丁器入口
%USERPROFILE%\.minimax\plugins\mavis-traffic-pet\tools\code-mod\run-node.cmd    # 免 Node 包装器
%USERPROFILE%\.minimax\plugins\mavis-traffic-pet\tools\installer\install-pet.cmd
%USERPROFILE%\.minimax\plugins\mavis-traffic-pet\dock\dock.json           # 挂件声明
%USERPROFILE%\.minimax\plugins\mavis-traffic-pet\pages\pet\index.html     # 桌宠页面
%USERPROFILE%\.minimax\plugins\mavis-traffic-pet\pages\pet\usage.json     # 额度快照（运行时刷）
%USERPROFILE%\.minimax\plugins\mavis-traffic-pet\appearance\appearance.json
%USERPROFILE%\.minimax\plugins\plugin-dock.log                            # 挂件排障日志
%USERPROFILE%\.minimax\v2\appearance-cache\                               # 宿主缓存（桌宠页面副本）
%LOCALAPPDATA%\Programs\MiniMax Code\resources\app.asar                  # 被补丁的宿主包
%LOCALAPPDATA%\Programs\MiniMax Code\MiniMax Code.exe                     # 宿主可执行文件（也当 Node 用）
%TEMP%\mavis-dock-launcher\                                                # 补丁器临时解压目录
```

### GitHub raw 直链（本地机一条命令就能全部拉下来）

```
https://raw.githubusercontent.com/iddsxbk/mavis-traffic-pet/main/tools/installer/install-pet.cmd
https://raw.githubusercontent.com/iddsxbk/mavis-traffic-pet/main/dist/mavis-traffic-pet-code-mod-launcher.zip
https://raw.githubusercontent.com/iddsxbk/mavis-traffic-pet/main/dist/mavis-traffic-pet-full-1.21.29.zip
https://raw.githubusercontent.com/iddsxbk/mavis-traffic-pet/main/dist/mavis-traffic-pet-marketplace-1.21.27.zip
https://raw.githubusercontent.com/iddsxbk/mavis-traffic-pet/main/docs/HANDOVER.md
```

### 用户本地机的确定落盘路径（跑完命令后就是这四个）

```
%USERPROFILE%\Downloads\mavis-dock\HANDOVER.md                         # 本交接文档
%USERPROFILE%\Downloads\mavis-dock\install-pet.cmd                    # 一键安装器
%USERPROFILE%\Downloads\mavis-dock\code-mod-launcher-v2-nodefree.zip  # 免 Node 补丁器
%USERPROFILE%\Downloads\mavis-dock\mavis-traffic-pet-full-1.21.29.zip # 完整包
%USERPROFILE%\Downloads\mavis-dock\install-report.txt                 # 装完自动生成，回贴用
%USERPROFILE%\.minimax\plugins\mavis-traffic-pet\                     # 插件最终安装位置
```

> 聊天里的附件芯片（「打开文件」按钮）指向的是**公司那台机器**的路径，本地打不开；
> 一律用下面这条命令拉，路径才落在你自己电脑上。

### 本地机一条龙（PowerShell，整段复制粘贴）

```powershell
$w = "$env:USERPROFILE\Downloads\mavis-dock"
$r = "https://raw.githubusercontent.com/iddsxbk/mavis-traffic-pet/main"
New-Item -ItemType Directory -Force -Path $w | Out-Null
Invoke-WebRequest "$r/docs/HANDOVER.md" -OutFile "$w\HANDOVER.md"
Invoke-WebRequest "$r/tools/installer/install-pet.cmd" -OutFile "$w\install-pet.cmd"
Invoke-WebRequest "$r/dist/mavis-traffic-pet-code-mod-launcher.zip" -OutFile "$w\code-mod-launcher-v2-nodefree.zip"
Invoke-WebRequest "$r/dist/mavis-traffic-pet-full-1.21.29.zip" -OutFile "$w\mavis-traffic-pet-full-1.21.29.zip"
& "$w\install-pet.cmd"
```

> 装完把 `$w\install-report.txt` 的内容贴回对话即可远程定位。
