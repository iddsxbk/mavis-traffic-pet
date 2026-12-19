# MiniMax Code 插件浮动面板扩展点（魔改包）

给 MiniMax Code 装一个**新的插件能力**：插件可以在 Code 主窗口右下角挂一个常驻浮动面板。

## 装了什么

在 `app.asar` 里加了一个主进程模块：

- `dist/main/modules/plugin-dock/index.js`（新增）
- 宿主主进程入口（末尾加一行 `require(".../modules/plugin-dock");`）

入口不是写死的：补丁器读 `package.json` 的 `main` 字段来定位真实入口。
3.1.27 起入口是 `dist/main/bundle/index.cjs`（老版本是 `dist/main/index.js`），
相对路径也跟着入口目录自动算。旧的 `dist/main/index.js` 也会顺手打一份，跨版本都兜得住。

这个模块做的事：

1. 扫描 `~/.minimax/plugins/*/`，找带 `dock/dock.json` 的插件；
2. 在 Code 主窗口（`app://./archon`）里注入面板的样式与脚本；
3. 按插件声明的 `data.command` 周期跑数据命令，把结果推给面板；
4. 接收面板回传的动作（刷新、打开插件详情、调整刷新间隔）。

宿主侧只认 `dock/dock.json` 这一个约定，**不改动插件 manifest 的校验规则**，所以别的插件完全不受影响。

## 为什么能改

- `resources` 目录与 `app.asar` 本机可写；
- Electron fuse 实测为 `101100011`，其中 `EnableEmbeddedAsarIntegrityValidation = 0`（没有开 asar 完整性校验），
  `OnlyLoadAppFromAsar = 0`，所以改包不会被 Electron 拒绝启动；
- asar 的文件头是一段 JSON，条目里的 `offset` 相对数据区。补丁把新文件追加到数据区末尾、
  重写文件头并把数据区整体后移 280 字节，**所有旧偏移量依然有效**，
  因此不需要把 28,035 个文件整个重打一遍。

实测：27,409 个打包文件逐个做 SHA256 比对，全部与原包一致，唯一差异是我们故意改的入口文件。

## 用法

```
apply.cmd       # 等 Code 退出 -> 打包 -> 安装 -> 自动重启 Code
restore.cmd     # 等 Code 退出 -> 回滚到原始 app.asar -> 自动重启 Code
check.cmd       # 体检：当前包 / 备份 / 基线 全量校验（不用退出 Code）
verify.cmd      # 全量校验当前 app.asar
run-install.cmd # 另开一个窗口跑 apply.cmd
```

### 没装 Node.js 也能跑

`run-node.cmd` 负责找运行时：**先用 PATH 里的 `node`，找不到就借 MiniMax Code 自带的 Electron**
（`ELECTRON_RUN_AS_NODE=1`，并加 `ELECTRON_NO_ASAR=1` 关掉 Electron 那层 asar-aware 的 fs 补丁，
否则它会把 `app.asar` 这个文件本身当成归档目录而读不到）。

所以只要机器上装了 MiniMax Code，双击 `apply.cmd` 就能装，不用另外装 Node.js。
借不到运行时才会提示去装 Node.js 或手工指定 `--resources`。

命令行等价物：

```
node patch-code.mjs build     # 只生成 app.asar.patched 并自检
node patch-code.mjs install   # 备份原包并替换（Code 必须已退出）
node patch-code.mjs restore   # 回滚
node patch-code.mjs verify    # 检查当前 app.asar
node patch-code.mjs status    # 看状态
```

## 插件侧怎么用

在插件目录下放 `dock/dock.json`：

```json
{
  "enabled": true,
  "title": "Mavis 流量桌宠",
  "entry": "dock/dock.js",
  "style": "dock/dock.css",
  "avatar": "assets/mavis-avatar.png",
  "width": 240,
  "height": 300,
  "data": {
    "command": ["node", "scripts/query-usage.mjs", "--json", "--no-write"],
    "intervalMs": 60000
  }
}
```

`dock/dock.js` 在渲染层主世界执行，需要暴露一个接口：

```js
window.__mavisPluginDock = {
  receive: function (payload) {},   // 宿主推送数据
  pull: function () { return JSON.stringify({ actions: [], settings: {} }); }
};
```

`pull()` 返回的 `actions` 支持 `refresh` / `set-interval` / `open-details` / `log`。

## 安装位置怎么找的

补丁器**不写死任何安装路径**，每次启动都按平台自动探测 MiniMax Code 的 `resources` 目录：

| 平台 | 探测位置 |
| --- | --- |
| Windows | `%LOCALAPPDATA%\Programs\MiniMax Code\resources`、`%ProgramFiles%\MiniMax Code\resources` |
| macOS | `/Applications/MiniMax Code.app/Contents/Resources` |
| Linux | `/opt/MiniMax Code/resources`、`/usr/lib/minimax-code/resources`、`/app/resources` |

探测不到时会打印所有试过的路径，并提示手动指定：

```
node patch-code.mjs apply --resources="<resources 目录>"
```

Windows 直接双击 `apply.cmd` 即可；macOS / Linux 用 `node patch-code.mjs apply`（需要先完全退出 Code）。

## 注意事项

- **Code 升级会覆盖补丁**：electron-builder 的整包更新会换掉 `app.asar`，升级后重跑 `apply.cmd` 即可；
- 插件里改 `dock/dock.js` / `dock/dock.css` **不需要重装补丁**，重启 Code 就生效；
- 排障日志：`~/.minimax/plugins/plugin-dock.log`；
- 原包备份：`resources/app.asar.bak-<时间戳>`（不会被删除）。

## Code 更新 / 修复之后，补丁会失效

Code 自更新或修复会把 `app.asar` 换回官方原版，顺手把 `app.asar.bak-*` 备份也清掉，
注入的 require 钩子就没了 —— 右下角挂件会跟着一起消失（两个 Skill 不受影响）。

更新完检查一下：

```
node patch-code.mjs status
```

看到「当前包带补丁：否」就重跑一次 `apply.cmd`（先从托盘右键退出 Code，它会自动装好并重启）。
官方原版包完整时可以直接在它上面重打，不用 restore。