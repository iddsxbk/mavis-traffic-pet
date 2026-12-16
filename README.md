# Mavis 流量桌宠 · Mavis Traffic Pet

> 挂在 MiniMax Code 窗口右下角的 Mavis 大头，一眼看清 M Plan 额度烧到哪儿了。

![Mavis 大头](assets/mavis-avatar.png)

点一下大头就弹额度气泡：M 订阅健不健康、5 小时窗口剩多少、周额度用了多少、积分还剩几点，
当日花销超过 ¥5 还会主动报信。也能在聊天里把近 7 天 token 用量画成仪表盘。

<!--MP-PENDING-->
> **📌 插件市场版本还在审核中，暂未上架。**
>
> 如果你是从 GitHub 找过来的：**先别去市场里搜**，搜不到。现在直接看下面的[安装](#-安装)，
> 从 GitHub 装完整包，三条命令就能把右下角那只大头挂上。
> 市场审核通过后这段提示会撤掉，届时在市场里搜 `mavis-traffic-pet` 就能一键安装。
<!--/MP-PENDING-->

| 形态 | 在哪 | 要打补丁？ |
| --- | --- | --- |
| **窗口内浮动挂件**（主形态） | MiniMax Code 窗口右下角 | ⚠️ 要，见[安装](#-安装) |
| **对话区宠物卡** | MiniMax Code 对话区内部 | 不用 |
| **桌面桌宠**（可选，默认关） | 独立透明置顶小窗，浮在桌面右下角 | 不用 |

### 右下角浮动挂件长这样

![Mavis 大头浮动挂件](assets/dock-preview.png)

*真实渲染截图（样例数据）：Mavis 大头挂在 MiniMax Code 窗口右下角，点一下弹出额度气泡——
M 订阅状态、积分余额、5 小时窗口与周窗口进度条，外加一句嘴贫台词。*
*这个形态属于完整包，需要给宿主打一次补丁；市场安装版拿不到它（市场包不含改宿主的东西）。*

---

## ⚠️ 安装

### 方式 A · 从插件市场装（只要查额度和看图表）

<!--MP-PENDING-->
> ℹ️ **这一路暂时还走不通**：插件市场版本还在审核中，尚未上架，市场里搜不到本插件。
> 现在请直接用下面的[方式 B](#方式-b--从-github-装完整包要右下角挂件)，功能一样全。
<!--/MP-PENDING-->

1. MiniMax Code 左侧栏「插件 · 技能」→ 搜索 **Mavis 流量桌宠** → 安装
2. 装完直接问：**「我还剩多少额度？」**

- ✅ 零手动步骤、以后自动更新
- ✅ 两个 Skill + 对话区宠物卡（带大头形象）开箱可用
- ⚠️ **右下角浮动挂件不会出现** —— 它需要下面的补丁，市场装不了（市场包不含改宿主的东西）。那个挂件长什么样，上面有一张实拍图

### 方式 B · 从 GitHub 装完整包（要右下角挂件）

前置：**Node.js ≥ 18**（`node --version` 能跑通就行）

```powershell
git clone https://github.com/iddsxbk/mavis-traffic-pet.git
cd mavis-traffic-pet
tools\code-mod\apply.cmd
```

**装到哪**：把仓库目录放到 `~/.minimax/plugins/mavis-traffic-pet/`
（Windows：`%USERPROFILE%\.minimax\plugins\mavis-traffic-pet\`），装完重启 Code，
左侧栏「插件 · 技能」里就能看到它。仓库根目录直接含 `.minimax-plugin/plugin.json`，所以它本身就是一个合法的插件包。

**让 Code 里的 Agent 代劳**：把仓库地址发给它，说「帮我把这个装成插件」，
它会自己 clone 并放进插件目录；**但打补丁那一步必须你本人做**（见下）。

脚本会自己找 MiniMax Code 的安装路径（不用改任何配置），然后：重新打包 → 全量校验 → 等你退出 Code → 备份原包 → 替换 → 再校验 → 自动重启 Code。

#### 🔴 打补丁前必读

1. **必须完全退出 MiniMax Code**：托盘图标右键 →「退出」。
   只关窗口不算，进程还在后台跑，`app.asar` 被占用会失败。脚本会一直等你退出，你也可以手动退。
2. **它会修改宿主的 `app.asar`**（Electron 应用包本体）。
   原包会自动备份成 `resources/app.asar.bak-<时间戳>`，随时一键回滚：
   `tools\code-mod\restore.cmd`
3. **Code 升级会覆盖补丁**：升级后重跑一次 `apply.cmd` 就行。
4. **装完会自动重启 Code**，那几秒别手动再开一个。
5. **安全兜底**：产物必须通过全量 SHA256 校验（两万多个文件逐个比对），安装前装后各校验一次，
   任何一次不过就自动回滚，绝不会留下坏包。
6. **macOS / Linux 没有 `.cmd`**，用 `node tools/code-mod/patch-code.mjs apply`；
   安装路径会自动探测（非 Windows 平台未实测）。
7. **不想打补丁？跳过 `apply.cmd` 也完全能用** —— 两个 Skill 直接可用，对话区卡片里也有大头，
   只是右下角没有那个挂件。补丁只影响「挂件」这一层。

---

## 怎么玩

### 问额度

- 「我还剩多少额度？」→ M 订阅状态 + 5 小时 / 周窗口两条额度条 + 积分余额
- 「我的积分够不够？」→ 积分余额（单位是「点」，30 元充值 ≈ 4489 点）和有效期
- 「今天花了多少钱？」→ 当日累计花销（开放平台没有「今日已用」接口，用两次余额差值算）

### 看图表

- 「加上近 7 天的用量图表」→ KPI 行 + 每日消耗柱状图 + 模型占比 + 可点击追问
- 峰值日可以点柱子追问「这天为什么烧这么多」

### 挂件交互

- **点一下大头** → 弹额度气泡，5 秒后收起
- **气泡没消失又点一下** → 换一句俏皮话（梗气泡），狂点 5 次以上触发「限流梗」
- **平时不点**，待机时也会偶尔自己冒个泡
- **当日花销跨过 ¥5** → 主动弹价格气泡报信
- **表情随状态切换**：正常 / 开心 / 告急三套脸。
  只有「API 余额归零 **且** 订阅积分也归零/过期/兜底关闭」才摆哭脸 ——
  周额度用尽但积分能兜底时是橙色「用尽·积分续跑」，不哭。查不到余额也不哭（查不到 ≠ 没有）
- **小齿轮**里是挂件设置：缩放 0.6~2 倍、点击音效、额度提醒阈值、刷新间隔、挂回右下角
- **拖拽**大头可以挪到任意角落，位置会记住；贴边时气泡自动换方向
- **✕ 按钮 / 再点齿轮 / Esc / 点面板外** 四种方式都能关掉挂件

---

## 目录结构

```
mavis-traffic-pet/
  .minimax-plugin/plugin.json    插件清单（入口）
  icon.png                        插件图标
  dock/                           Code 窗口内浮动挂件（宿主扩展点的接入文件）
  pages/pet/                      桌面桌宠页面（透明窗口，默认不开）
  assets/                         大头形象与三套表情 PNG
  scripts/query-usage.mjs         查询额度并写快照
  skills/                         两个 Skill：流量查询 + 用量可视化
  appearance/appearance.json      外观声明（设置项、桌宠槽位）
  tools/code-mod/                 给 Code 打「插件浮动面板」扩展点的补丁器
  tools/byok/                     切到自有开放平台 API Key 的脚本
  tools/release/                  打包脚本（生成上架包 / 完整包）
```

## 常用命令

```powershell
# 查一次额度（脚本会自动定位 MCode 数据目录并写快照）
node scripts\query-usage.mjs

# 补丁器体检：全量校验当前包 / 备份 / 基线（不用退出 Code）
tools\code-mod\check.cmd
# 打补丁：等 Code 退出 → 打包+校验 → 安装+复校 → 自动重启
tools\code-mod\apply.cmd
# 回滚成原始 app.asar
tools\code-mod\restore.cmd

# 打包（发布用）：上架包 + 完整包，产物在 release/
node tools\release\build-release.mjs
```

## 常见问题

**Q：装完右下角没有大头？**
A：市场装的不会有（市场包不含补丁）。走 GitHub 完整包的话，检查 `apply.cmd` 有没有报错，
以及 Code 是不是真的退出了（托盘右键退出）。

**Q：打补丁安全吗？**
A：原包一定先备份成 `app.asar.bak-<时间戳>`；产物和安装结果都做全量 SHA256 校验；
任何一次校验不过立即回滚。另外补丁只**新增**一个模块 + 在主入口末尾加一行 `require`，
不碰插件 manifest 的校验规则，别的插件不受影响。

**Q：会不会影响 Code 升级？**
A：整包更新会换掉 `app.asar`，补丁就没了，升级后重跑一次 `apply.cmd` 即可。

**Q：额度口径到底是啥？**
A：服务端只返回一个 `general` 额度池，**5 小时窗口和周窗口是同一个池子的两个维度**，必须同时满足。
5 小时是速率闸（防短时间烧太快），周是总量闸（每 7 天重置）。
所以周窗口用满时，5 小时还剩 89% 也照样用不了 —— 但只要「自动扣除积分」开着且积分 > 0，
超出部分会自动扣积分，**不会 429**。积分也归零才真报错。

**Q：怎么判断现在走的是 M Plan 还是自有 API Key？**
A：优先读状态库里最近一次**实际调用**的模型（`minimax_api/…`、`custom_provider:…` = 走自有 key 扣账户余额；
`minimax/…` = 托管 M Plan），读不到才退回 `config.yaml` 的 `defaultModel`。
两者不一致时设置面板会提示 —— 在界面里换模型不一定写回 `defaultModel`。

---

## 额度口径（重要）

- 服务端只返回一个 `model_name: "general"` 额度池，**5 小时窗口和周窗口是同一个池子的两个维度**，不是两笔独立额度
- 两档**必须同时满足**：5 小时是**速率闸**（每 5 小时滚动重置），周是**总量闸**（每 7 天重置）
- 文本 / 编码 / **图片**模型都吃这个池子；视频另有独立一档（按周重置）
- **周额度用尽 ≠ 不能用**：超出部分改扣已购买积分（`token_plan_credit_fallback`）；
  积分余额为 0 时没有兜底，会直接提示「Token Plan 限额已达」
- **切到自有 API Key 后 M Plan 额度不再被消耗**：唯一可行路径是在 `config.yaml` 注册 `custom_provider`
  （`api: anthropic-messages` + `baseURL: https://api.minimax.cn/anthropic/v1` + `authMode: api-key`），
  并把 `defaultModel` 指向它。
  只设 `minimaxModelSource: minimax_api_key` 没有用 —— 宿主会把 baseURL 钉回托管网关。
  一键切换脚本在 `tools/byok/use-own-key.mjs`（带预检、备份、回滚）

### token 统计口径

- 每日总量 = 输入 token + 输出 token（输入已包含缓存读取，**不重复计**）
- 模型贡献 = 该模型输入 + 输出（不用上游自带的 `total_token`，那个口径重复计了缓存）
- 缓存命中率 = 缓存读取 / 输入 token

---

## 开发与打包

```powershell
node tools\release\build-release.mjs             # 两种包都生成
node tools\release\build-release.mjs marketplace # 只生成上架包
node tools\release\build-release.mjs full        # 只生成完整包
```

打包器是纯 Node（无外部依赖），自带 ZIP 写入器与规范自检：

- 文件名字符只允许 ASCII 字母/数字/点/下划线/连字符，路径分隔符统一 `/`，ZIP 根目录**不带 wrapper 目录**
- 文本文件 UTF-8 无 BOM；单文件 ≤ 16 MiB、总大小 ≤ 64 MiB、文件数 ≤ 1024
- manifest 字段、Skill frontmatter、示例条数逐项校验
- 产物回读校验，确认 ZIP 条目和源文件一一对应

**上架包**只含两个 Skill + 桌宠形象 + 素材（魔改层需要改宿主 `app.asar`，不随包分发）；
**完整包**含浮动挂件与补丁器，供本地自用与源码分发。

## 授权

`icon.png` 与 `pages/pet/mavis.png` 由作者提供；其余代码与文档随包 as-is 分发。
桌宠形象与三套表情素材为自制的同人素材。

包内不含任何 API Key、Token 或账号凭据，额度数据一律从本机登录态读取。

作者：魔炮天王魔理沙（GitHub: `iddsxbk`）。包内不写邮箱等联系方式，需要联系请走插件市场的开发者渠道。

## 相关文档

- 补丁器细节：`tools/code-mod/README.md`
- 可视化组件规范：`skills/mavis-usage-query-visualizer/references/`
- 额度查询技能：`skills/mavis-usage-query/SKILL.md`
