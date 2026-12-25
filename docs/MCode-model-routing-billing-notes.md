# MCode 模型路由与订阅计费配置修改记录

> **日期**：2026-12-25（初稿）／**复核**：2026-12-25
> **起因**：用户发现「明明订了 M Plan，却在按量扣 API 余额」
> **结论**：已切回托管 M Plan 通道，**后续调用不再扣账户余额**
> **涉及文件**：`C:\Users\ONE\.minimax\config.yaml`（本机 MCode 配置，非项目代码）
> **⚠️ 本文档不含任何明文密钥**
> **版本说明**：本文件是公开仓库的**脱敏版**（账户余额 / 积分 / 额度百分比以 `**` 打码）；完整版在本机 `C:\Users\ONE\.minimax\MCode模型路由与订阅配置修改记录.md`（本机文件名保持中文，仓库这份为 ASCII 名以便打包与跨平台解压）。

---

## 一、结论摘要

| 项 | 状态 |
|---|---|
| 当前路由 | **托管 M Plan**（`route: managed`，`ownKey: false`） |
| 当前模型 | `minimax/MiniMax-M3.1-Flash` |
| 默认模型（全局） | `minimax/MiniMax-M3.1-Flash` |
| 自带 Key 通道 | **已禁用**（`custom_provider.minimax-open.enabled: false`） |
| 账户余额 | ¥**（切换前已扣掉的不会退） |
| 订阅额度 | 5 小时窗口 **% 已用 / 周窗口 **% 已用 —— 很充裕 |

---

## 二、根因：三处状态各自为政，改一处不够

MiniMax Code 决定「用哪条通道」的状态分散在**三个互不相通的位置**。之前只改了其中一处，所以表现为「改了配置但没生效」。

| # | 位置 | 存储形式 | 管什么 | 之前是否指向 API |
|---|---|---|---|---|
| 1 | `config.yaml` → `defaultModel` | YAML | **新建**会话的默认模型 | ✅ 是 |
| 2 | 会话的 `effective_model` | 状态库 `local_runtime_sessions` | **当前**会话用哪个模型 | ✅ 是 |
| 3 | **渲染进程 localStorage** → `mavis:model-selection` | Chromium leveldb | **UI 模型选择器当前选中项** | ✅ 是 |

### 第 3 处是真正的拦路虎

它存在 Chromium 的 leveldb 里，**完全不归 `config.yaml` 管**：

```
C:\Users\ONE\AppData\Roaming\MiniMax\Local Storage\leveldb\000204.ldb
```

里面的内容：

```
mavis:model-selection → {"providerId":"custom_provider:minimax-open","modelId":"MiniMax-M3.1-Flash"}
```

所以 UI 上那个「自定义模型」标签一直挂着 —— **改配置文件改不动它**。

另外，`config.yaml` 里 `provider.minimax`（托管）和 `custom_provider.minimax-open`（自带 Key）是**两套独立通道**，长得很像但计费口径完全不同：

| 配置块 | baseURL | authMode | 计费 |
|---|---|---|---|
| `provider.minimax` | `https://agent.minimaxi.com/mavis/api/v1/llm/v1` | 登录态（apiKey 是 `sk-xxx` 占位） | **扣订阅额度** |
| `custom_provider.minimax-open` | `https://api.minimax.cn/anthropic/v1` | `api-key`（真实自带的 key） | **扣账户余额** |

模型 key 前缀就是通道标识：`minimax/...` = 托管，`custom_provider:.../...` = 自带 Key。

---

## 三、实际调用记录（按通道拆分）

数据源：`C:\Users\ONE\.minimax\v2\sqlite\runtime-state.sqlite` → `local_runtime_token_usage` 表
按 `model` 字段分组统计（token 合计 = input + output + cache_read）：

| 通道 | 调用次数 | 时间范围 | token 合计 | 计费 |
|---|---|---|---|---|
| `minimax/MiniMax-M3.1-Flash` | 1977 | 12-16 14:51 → **12-25 19:10** | 429.5M | **订阅** |
| `custom_provider:minimax-open/MiniMax-M3.1-Flash` | 709 | **12-18 02:05** → 12-25 18:13 | 129.6M | API 按量 |
| `minimax_api/MiniMax-M3.1-Flash` | 277 | 12-16 15:18 → 12-16 22:53 | 60.4M | API 按量 |
| `minimax/MiniMax-M4` | 51 | 12-24 18:27 → 12-25 19:00 | 4.4M | **订阅** |

**读法**：API 按量通道（`custom_provider:minimax-open/...`）从 12-18 02:05 介入，一直到 **12-25 18:13 才被切断** —— 这段时间是账户余额被扣的主因。订阅通道（`minimax/...`）从 12-16 就存在，12-25 18:16 切回后已完全接管，复核时它的最后一条记录是 12-25 19:10。

**好消息**：M4 审阅子 Agent 一直走的是订阅（`minimax/MiniMax-M4`，51 次 4.4M），这块没花 API 的钱。

**切换点确认**：复核时的调用记录里 `model` 已是 `minimax/MiniMax-M3.1-Flash`，即切换已实际生效。

---

## 四、改动清单

### 4.1 `config.yaml`（3 处）

```yaml
# ① 默认模型：自带 Key 通道 → 托管 M Plan
defaultModel: minimax/MiniMax-M3.1-Flash        # 原: custom_provider:minimax-open/MiniMax-M3.1-Flash

# ② 自定义 provider 禁用（关键：堵死 UI 选择器回落到 API 通道）
custom_provider:
  minimax-open:
    name: MiniMax 开放平台
    kind: custom
    enabled: false          # 原: true
    api: anthropic-messages
    options:
      apiKey: sk-api-REPLACED_BY_AGENT    # 原: 明文 key，已打码
      baseURL: https://api.minimax.cn/anthropic/v1
      authMode: api-key
```

禁用 `custom_provider.minimax-open` 是这次的关键动作：UI 的模型选择器里不再有「自定义模型」可选，localStorage 里那条指向它的缓存自然失效，只能回到 M Plan。

### 4.2 当前会话模型

通过 `session_update` 把本会话的 `effective_model` 设为 `minimax/MiniMax-M3.1-Flash`（对**已有**会话必须单独设，改 `defaultModel` 只影响新建会话）。

### 4.3 备份与打码

| 文件 | 说明 |
|---|---|
| `config.yaml.bak-20261225` | 本次改动前的备份（key 已打码），**覆盖回 `config.yaml` 即可回滚** |
| `config.yaml.bak-ownkey-20261216132456` | 2026-12-16 的历史备份（key 已打码） |

---

## 五、⚠️ 安全事件：自带 API Key 曾被明文打印

### 发生了什么

排查过程中读取 `config.yaml` 时，PowerShell 命令把 `custom_provider.minimax-open` 的 `apiKey` **明文输出到了会话记录**。

### 泄露的真实时间与范围（2026-12-25 复核修正）

> ⚠️ 初稿把时间记成 **12-25**，是错的；中间还出现过一次「12-18」的判断，同样是错的。**以本节实测为准。**

| 项 | 实测结果 |
|---|---|
| 真实泄露日期 | **2026-12-16**（会话 `06-51-29-865`，即本文所在的这次会话） |
| 命中文件 | 2 个 tool-outputs 文件 |
| 泄露的密钥 | 3 个不同值：长度 126（4 次）、125（2 次）、23（1 次），共 **7 处** |
| 命中上下文 | 均紧跟在 `apiKey:` / `"api_key":` 之后，属**真实密钥** |

复核方法：全量扫描 `v2/sessions/**/reports/tool-outputs/`，只统计**贴着 key 字段名**的值；打印时一律打码，不落明文。

### 曾经误判、现已排除的「命中」

中间结论把这些当成了泄露，**全部是巧合子串（误报）**：

| 误报来源 | 命中次数 | 日期 | 真相 |
|---|---|---|---|
| `sweeper:risk-compatibility` | 8 | 12-18 | 英文单词里恰好含 `sk-` + 21 个字母，非密钥 |
| `…/claude/docs/ask-claude-…` 类文档路径 | 92 + 6 + 1 | 12-23 | URL 路径里的 `sk-claude-…` |
| `…/tasks-budgets-13` 类路径 | 4 | 12-23 | 文件名 |
| `sk-mT_i2…`（Googleusercontent 链接） | 4 | 12-23 | 搜索结果 URL |
| `sk-accid…`（个人站点 URL） | 4 | 12-23 | URL 片段 |
| `sk-compare…docx` | 1 | 12-16 | 文件名 |
| `msg-…Isk-…` 型 message_id | 0 | — | 本轮用 `sk-[A-Za-z0-9]{20,}` 复扫**一条都没命中**，同属巧合模式 |

### 已做的补救

| 文件 | 处理 |
|---|---|
| `config.yaml` | 明文 → `sk-api-REPLACED_BY_AGENT` |
| `config.yaml.bak-20261225` | 同上 |
| `config.yaml.bak-ownkey-20261216132456` | 同上 |

全盘复查：这三个文件里该 key 已 **0 次**残留（占位符保留，见 §6.5）。

### 仍需人工处理

**这把 key 已经进了会话记录的本地文件**（`v2/sessions/.../reports/tool-outputs/`），建议：

1. 去开放平台**重置这把 API Key**（反正自定义通道已禁用，重置最省事）；
2. 如果以后要恢复自定义通道，用新 key 填回去，**不要**复用旧的。

### 教训

1. 打印任何含密钥的配置时，**必须先把所有 key 字段打码** —— 本次只对其中一条通道打了码，漏了一条。
2. **判定「是否泄露」要先看命中是否贴着 key 字段名**，不能只靠 `sk-` 正则 —— 本次复核里 99% 的告警都是巧合子串。

---

## 六、复核结果（2026-12-25 实测）

写这份记录的同时重跑了全部验证，**初稿的结论今天依然成立**，并补上当时没记的细节。

### 6.1 路由状态

| 字段 | 实测值 |
|---|---|
| `tier` | M Plan |
| `route` | `managed` |
| `ownKey` | `false` |
| `provider` | `minimax` |
| `model` | `minimax/MiniMax-M3.1-Flash` |
| `defaultModel` | `minimax/MiniMax-M3.1-Flash` |
| `routeSource` | `session` |

### 6.2 账户侧

| 项 | 实测 |
|---|---|
| 账户余额 | ¥**（切换后**未再下降**，与切换时一致） |
| 5 小时窗口 | **% 已用 |
| 周窗口 | **% 已用 |
| 积分 | **/** |

### 6.3 最近一次实际调用

```
model = minimax/MiniMax-M3.1-Flash
```

→ 走的是**订阅通道**，不是 API 按量。

### 6.4 调用统计（复核后更新）

见 §三 的表格。相比初稿记录的 1887 / 709 / 277 / 39：

- 订阅通道 1887 → **1977**、M4 子 Agent 39 → **51**，随本轮对话继续增长；
- 两行 API 通道 **709 / 277 完全没变** —— 正好印证切换后 API 按量被彻底切断。

### 6.5 三个 config 文件的密钥残留

| 文件 | 真实密钥残留 | 占位符 |
|---|---|---|
| `config.yaml` | **0** | 2 |
| `config.yaml.bak-20261225` | **0** | 2 |
| `config.yaml.bak-ownkey-20261216132456` | **0** | 1 |

→ 三个文件里**没有任何明文密钥残留**。

---

## 七、怎么验证「现在走的是订阅」

### 方法 1：额度脚本（最权威）

```powershell
Push-Location 'C:\Users\ONE\.minimax\plugins\mavis-traffic-pet\skills\mavis-usage-query-self'
node 'scripts\query-usage-quota.mjs' --json
Pop-Location
```

看这几个字段：

| 字段 | 订阅 | API 按量 |
|---|---|---|
| `route` | `managed` | `own-key` |
| `ownKey` | `false` | `true` |
| `provider` | `minimax` | `minimax-open` |
| `model` | `minimax/...` | `custom_provider:.../...` |

**当前实测**：

```json
"tier": "M Plan",  "ownKey": false,  "provider": "minimax",
"route": "managed", "model": "minimax/MiniMax-M3.1-Flash",
"routeSource": "session", "defaultModel": "minimax/MiniMax-M3.1-Flash"
```

### 方法 2：查状态库最后一次调用

```powershell
node -e "const{DatabaseSync}=require('node:sqlite');const db=new DatabaseSync('C:\\Users\\ONE\\.minimax\\v2\\sqlite\\runtime-state.sqlite',{readOnly:true});console.log(db.prepare('SELECT model FROM local_runtime_token_usage ORDER BY id DESC LIMIT 1').get().model);db.close();"
```

`model` 字段是**最近一次实际调用**的通道 —— 这是最硬的证据（脚本的判据也是它）。

### 方法 3：看账户余额不再下降

切换前余额 ¥** → 切换后 ¥**。切换生效后再观察几轮，**余额应不再变化**；消耗会转移到订阅的「5 小时窗口 / 周窗口」上。

> ⚠️ 捆绑的 sqlite3 3.7 读不了这个库（版本太老），必须用 `node:sqlite`（Node 22+）。
> ⚠️ `local_runtime_token_usage` 表的时间列叫 `ts`（毫秒时间戳），不是 `created_at` —— 写查询时别踩这个。

---

## 八、想再切回自带 Key 通道怎么做

按依赖顺序，**三处都要改**，只改一处会出现「改了没生效」：

| 步骤 | 操作 |
|---|---|
| 1 | `config.yaml` → `custom_provider.minimax-open.enabled: true` |
| 2 | `config.yaml` → `defaultModel: custom_provider:minimax-open/MiniMax-M3.1-Flash` |
| 3 | **UI 里手动选一次模型**（会写回 localStorage 的 `mavis:model-selection`）—— 这一步漏了，新会话还是会走订阅 |
| 4 | 已有会话再单独 `session_update` 一次 |

---

## 九、给后续维护的几条经验

1. **改完必须用「最近一次实际调用」验证**，不要只看配置文件。`config.yaml` 改了 ≠ 生效。
2. **三处状态要一起看**：`defaultModel`（全局默认）、会话 `effective_model`（当前会话）、localStorage `mavis:model-selection`（UI 选择器）。
3. **localStorage 在 Chromium leveldb 里**，进程占用时文件锁住，直接改二进制危险。优先走 UI 或禁用 provider 让它自然回落。
4. **`provider.minimax` 和 `custom_provider.minimax-open` 是两套通道**，看模型 key 前缀区分：`minimax/...` = 订阅，`custom_provider:.../...` = API。
5. **打印配置前先打码**，所有 apiKey 字段都要处理，不能只处理一条通道。
6. **订阅额度用得很省**：周窗口才 **%、5 小时窗口 **%，积分 **/**。之前浪费在 API 上的额度纯属配置问题，不是用量太大。
7. **扫描密钥泄露时，别只看 `sk-` 正则**，要确认命中是否贴着 key 字段名，否则误报能淹没真结果。

---

## 十、相关文件清单

| 路径 | 说明 |
|---|---|
| `C:\Users\ONE\.minimax\config.yaml` | 主配置（本次改了 3 处） |
| `C:\Users\ONE\.minimax\.config-state.json` | app 记录的 config.yaml 哈希，用于判断是否已重载 |
| `C:\Users\ONE\.minimax\config.yaml.bak-20261225` | 本次改动前备份（回滚用） |
| `C:\Users\ONE\.minimax\model-cache.json` | provider 可用性缓存 |
| `C:\Users\ONE\.minimax\v2\sqlite\runtime-state.sqlite` | 调用记录 / 会话状态 |
| `C:\Users\ONE\AppData\Roaming\MiniMax\Local Storage\leveldb\` | UI 的模型选择缓存（`mavis:model-selection`） |
| `C:\Users\ONE\AppData\Roaming\MiniMax\minimax-agent-cn-config.json` | 桌面端 UI 配置（不含模型选择） |
| `C:\Users\ONE\.minimax\plugins\mavis-traffic-pet\skills\mavis-usage-query-self\scripts\query-usage-quota.mjs` | 额度查询脚本 |

### 相关日志

| 路径 | 内容 |
|---|---|
| `AppData\Roaming\MiniMax\logs\api-12-25.log` | IPC Proxy 请求记录（含额度接口调用） |
| `AppData\Roaming\MiniMax\logs\main-12-25.log` | 主进程日志，含 `plugin-dock watching …\config.yaml` 与 `config changed` |
| `AppData\Roaming\MiniMax\logs\chat-session-trace-12-25.log` | 会话 trace |
