# Mavis 内部桌宠组件（Code 内）

"内部宠物"= 渲染在 **MiniMax Code 对话区里** 的 `<mavis-widget>` 组件，不在桌面上开窗口。
桌面挂件是另一套实现，与本技能互不影响。

## 何时出宠物卡（默认形态）

- 用户问额度 / 桌宠 / 还剩多少 / 看看用量 —— **默认出这张宠物卡**；
- 用户要"图表""看板""明细""模型构成" —— 出完整仪表盘（见 `examples.md`）。

宠物卡 = 大头 + 气泡（**真实用量摘要** / 数据时间）+ 近 7 天柱状图 + 2 个按钮。
气泡正文必须能从 `d.totals` / `d.days` 渲染出区间总量、日均、有消耗天数、峰值日、缓存命中率 ——
额度窗口缺失时也不能只剩一句问候语。
结构与下面模板完全一致；换真实数值时**必须同步改三处**：`<mavis-data>` 的数据、`<mavis-meta>` 的 summary、`<mavis-fallback>` 的兜底文本 —— 三者都来自同一份当前快照，日期、额度、总量、模型占比不能互相打架。

## 头像素材

- 规范图：`assets/mavis-avatar.png`（256×256 PNG，透明底，约 15.6 KB）
- 卡片里显示 120×120，**不画底色方块**（头像本身透明底，直接浮在卡片上）；加载失败时脚本会切到 CSS 兜底头像（字母 M），不会留破图
- 已转好的 data URI：`references/mascot/mavis-avatar.datauri.txt`
  （**单行**，128×128 调色板 PNG，内容就是 `data:image/png;base64,...`，约 7.4 KB 字符）
- 把该文件的整行内容原样替换模板里的 `__MAVIS_AVATAR_DATA_URI__` 占位符。
- 宿主 widget 消毒器只拦非图片的 data URI，`data:image/png;base64,` 允许通过。
- base64 整行复制进 `src`（约 7.4 KB 字符）。**逐字复制，不要截断、不要改写**；万一抄坏了，头像会自动退化成 CSS 兜底，不影响卡片其余部分。
- 素材是**透明底**的粉毛 chibi，缩到 128×128 后用调色板量化（无抖动，RMSE ≈ 14），缩放不糊。
- 禁止改用远程图片、`file://` 路径或 base64 之外的外链。

## 点击反馈（必做）

交互照 **DS 鲸鱼挂件**（`dsh-whale-widget`）和 **Gemini 猫姬驾驶舱**（`gemini-neko-cockpit`）那套：

1. **按下 / 松开两段音**（鲸鱼的 press + release，猫姬的 `*_press` / `*_release` 成对资源）：
   - 按下 `pointerdown` → 短促轻 tick（1400→780Hz，70ms）
   - 松开 `pointerup` → 主音「啵」（760→1480Hz 上滑 + 三角波 1520→1180Hz，140ms），
     **排在按下音播完之后**再响，听感是「点下去再弹起来」
2. **台词气泡按点击循环**（猫姬的三段式）：弹一句 → 再点换一句 → 轮完一圈收起。
   台词分档**必须有数据依据**：只有拿到对应额度窗口的 `used` 才用额度台词（周窗口 ≥90 告急 / ≥70 收敛）；
   **额度未知时一律走中性台词**（只谈已知的 token 用量，或提示去宿主「用量」面板看），
   不许出现「额度宽裕」「余额见底」这类没有数据支撑的说法；
   周窗口的数据**不能**拿来推断 5 小时窗口的状态。
3. **自动收起 + 悬停暂停**：8 秒后自动收起；鼠标停在气泡上时**倒计时暂停**，移开继续。
4. **挤压动画**：`pointerdown` 压扁（scale .9），`pointerup` 回弹（420ms boop 关键帧）。

声音用 Web Audio 现场合成，不加载任何音频文件——沙箱里不能外链。
点击本身就是用户手势，所以第一次点就能出声（不用额外授权）。
`prefers-reduced-motion: reduce` 时关掉动画，但**保留气泡与声音**。

## 硬约束

- `kind="dashboard"`，`capabilities="resize,sendPrompt"`，`streaming="html-first"`，
  `theme="app"`，`token-set="mavis.semantic.v1"`。
- 样式只准用宿主令牌 `--mw-*`；**禁止**自定义别名、`var(--mw-*, #xxx)` 兜底、硬编码 hex。
- 数值只从 `window.__mavisData["main"]` 读，不在脚本里另抄一份。
- 两个按钮必须挂 `addEventListener`，`sendPrompt` 的 `text` 与 `userIntent` 用中文。
- `mavis-meta.interactions[].capability` 必须是 `"sendPrompt"`。
- 近 7 天**有效数据点** < 6 时**不画图**：隐藏 chart 的**父容器**（不只是不画 canvas），只留气泡与按钮，不要用 0 凑一条假曲线。
- 气泡正文必须渲染真实用量摘要（总量 / 日均 / 活跃天数 / 峰值日 / 缓存命中率），不能只剩问候语；额度窗口缺失时隐藏对应 meter 即可。
- 数据快照要带更新时间（气泡底部 `更新于 …`）。

## 数据字段

| 字段 | 来源 |
| --- | --- |
| `updatedAt` | 快照时间戳 |
| `greeting` | 插件设置 `greeting` 的默认值 |
| `daily[].date` | 业务技能归并结果（宿主 `usage_get` 的 `usage.date_model_usage` 最后 7 条） |
| `daily[].totalToken` | 同上；**可为空**（该天字段缺失 = 未知），显示 —，不要写 0 |
| `daily[].cacheHitPercent` | 同上；**可为空**（未知），显示 —，不要写 0；零消耗日写 `null`（分母为 0 = 未知），不是 0 |
| `totals.totalToken / cacheHitPercent / activeDays / peakDate / peakToken` | 同上；**可为空**（区间内有字段缺失时按未知处理），显示「未知」 |
| `days` | 区间天数，用来算日均 |
| `totals.complete` / `totals.incompleteDates` | 数据是否完整；不完整时要在气泡里说明，别假装正常 |
| `models[]` | 同上（区间内各模型的 token 构成）；`<mavis-fallback>` 要讲模型占比时以它为准 —— 数据里没有 `models` 就别在文案里讲模型构成 |
| `interval.*` / `weekly.*` | **可选**：额度窗口只有自用包会提供；没有就隐藏这两条 meter |

口径细则见 `references/data-schema.json`。

## 模板

```html
<mavis-widget
  version="mavis.widget.v1"
  kind="dashboard"
  title="Mavis 流量桌宠"
  height="440"
  min-height="360"
  max-height="760"
  streaming="html-first"
  capabilities="resize,sendPrompt"
  theme="app"
  token-set="mavis.semantic.v1">
  <mavis-meta type="json">{"summary":"近 7 天消耗 20642.1 万 token，68.0% 集中在 12-17 一天，整体缓存命中率 95.58%。","dataSource":"宿主 usage_get 用量视图（usage.date_model_usage）","chartType":"bar","datasetShape":{"rows":7,"dimensions":["date"],"measures":["totalToken"]},"interactions":[{"id":"pet-detail","label":"看近 7 天明细","capability":"sendPrompt"},{"id":"pet-refresh","label":"刷新用量数据","capability":"sendPrompt"}]}</mavis-meta>
  <mavis-style>
    body { margin:0; padding:16px; background: var(--mw-bg); color: var(--mw-text); font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; font-size:14px; }
    .pet-row { display:flex; gap:14px; align-items:flex-start; position:relative; }
    .say { position:absolute; left:112px; bottom:96px; max-width:280px; padding:9px 12px; border-radius:12px; background: var(--mw-surface); border:1px solid var(--mw-border); color: var(--mw-text); font-size:13px; line-height:1.45; opacity:0; transform:scale(.72) translateY(8px); transform-origin:left bottom; pointer-events:none; transition:opacity 180ms ease, transform 220ms cubic-bezier(.34,1.56,.64,1); }
    .say.is-on { opacity:1; transform:scale(1) translateY(0); pointer-events:auto; }
    .say:hover { border-color: var(--mw-accent); }
    .say::after { content:""; position:absolute; left:-6px; bottom:13px; width:11px; height:11px; background: var(--mw-surface); border-left:1px solid var(--mw-border); border-bottom:1px solid var(--mw-border); transform:rotate(45deg); }
    .avatar-wrap { position:relative; width:120px; height:120px; flex:none; cursor:pointer; user-select:none; -webkit-user-select:none; }
    .avatar-wrap { transition: transform 90ms ease-out; }
    .avatar-wrap.pressing { transform: scale(.9); }
    .avatar-wrap.booping { animation: boop 420ms cubic-bezier(.34,1.56,.64,1); }
    @keyframes boop { 0% { transform:scale(1); } 38% { transform:scale(.86) rotate(-5deg); } 70% { transform:scale(1.1) rotate(3deg); } 100% { transform:scale(1); } }
    .avatar { width:120px; height:120px; border-radius:30px; object-fit:contain; animation: bob 3.2s ease-in-out infinite; }
    .avatar-fallback { position:absolute; inset:0; display:none; align-items:center; justify-content:center; border-radius:30px; background: var(--mw-surface-muted); border:1px solid var(--mw-border); color: var(--mw-accent); font-size:48px; font-weight:600; }
    .avatar-wrap.is-fallback .avatar { display:none; }
    .avatar-wrap.is-fallback .avatar-fallback { display:flex; }
    @keyframes bob { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-7px); } }
    @media (prefers-reduced-motion: reduce) { .avatar { animation: none; } .avatar-wrap.booping { animation: none; } .say { transition: none; } }
    .bubble { flex:1; min-width:0; background: var(--mw-surface); border:1px solid var(--mw-border); border-radius:14px; padding:12px 14px; }
    .greet { font-size:13px; color: var(--mw-text-muted); margin-bottom:6px; }
    .usage { font-size:13px; color: var(--mw-text); line-height:1.5; margin-bottom:10px; }
    .meter + .meter { margin-top:9px; }
    .meter-head { display:flex; justify-content:space-between; align-items:baseline; gap:10px; font-size:12px; color: var(--mw-text-muted); }
    .meter-head b { color: var(--mw-text); font-weight:600; font-size:13px; }
    .track { height:6px; border-radius:3px; background: var(--mw-surface-muted); overflow:hidden; margin-top:5px; }
    .fill { height:100%; width:0; border-radius:3px; background: var(--mw-accent); transition: width 320ms ease; }
    .fill.is-warn { background: var(--mw-warning); }
    .fill.is-danger { background: var(--mw-danger); }
    .stamp { margin-top:9px; font-size:11px; color: var(--mw-text-subtle); }
    .chart-wrap { margin-top:10px; height:132px; background: var(--mw-surface); border:1px solid var(--mw-border); border-radius:14px; padding:10px 12px; }
    .actions { display:flex; gap:8px; margin-top:12px; flex-wrap:wrap; }
    .btn { appearance:none; cursor:pointer; font:inherit; font-size:13px; padding:7px 14px; border-radius:9px; border:1px solid var(--mw-border); background: var(--mw-surface); color: var(--mw-text); }
    .btn.primary { background: var(--mw-accent); border-color: var(--mw-accent); color: var(--mw-bg); }
    .btn:hover { border-color: var(--mw-accent); }
    .btn:focus-visible { outline:2px solid var(--mw-accent); outline-offset:2px; }
    .note { margin-top:8px; font-size:11px; color: var(--mw-text-subtle); }
  </mavis-style>
  <mavis-html>
    <div class="pet-row">
      <div class="avatar-wrap" id="pet-avatar-wrap">
        <img class="avatar" id="pet-avatar" src="__MAVIS_AVATAR_DATA_URI__" alt="Mavis 流量桌宠" width="120" height="120" />
        <div class="avatar-fallback" aria-hidden="true">M</div>
      </div>
      <div class="say" id="pet-say" role="status" aria-live="polite"></div>
      <div class="bubble">
        <div class="greet" id="pet-greet">今天也要省着点用哦～</div>
        <div class="usage" id="pet-usage">正在统计用量…</div>
        <div class="meter" id="pet-weekly-meter">
          <div class="meter-head"><span>周额度</span><b><span id="pet-weekly-used">—</span>% 已用</b></div>
          <div class="track"><div class="fill" id="pet-weekly-fill"></div></div>
        </div>
        <div class="meter" id="pet-interval-meter">
          <div class="meter-head"><span>5 小时窗口</span><b><span id="pet-interval-used">—</span>%</b></div>
          <div class="track"><div class="fill" id="pet-interval-fill"></div></div>
        </div>
        <div class="stamp" id="pet-stamp">正在统计用量…</div>
      </div>
    </div>
    <div class="chart-wrap" id="pet-chart-wrap"><canvas id="pet-chart"></canvas></div>
    <div class="actions">
      <button class="btn primary" id="pet-detail" type="button">看近 7 天明细</button>
      <button class="btn" id="pet-refresh" type="button">刷新用量数据</button>
    </div>
    <div class="note" id="pet-note"></div>
  </mavis-html>
  <mavis-data name="main" type="json">{"updatedAt":"2026-12-18 20:00","days":7,"greeting":"今天也要省着点用哦～","daily":[{"date":"2026-12-12","totalToken":0,"cacheHitPercent":null},{"date":"2026-12-13","totalToken":0,"cacheHitPercent":null},{"date":"2026-12-14","totalToken":0,"cacheHitPercent":null},{"date":"2026-12-15","totalToken":16869180,"cacheHitPercent":96.2},{"date":"2026-12-16","totalToken":1866066,"cacheHitPercent":97.04},{"date":"2026-12-17","totalToken":140456878,"cacheHitPercent":95.58},{"date":"2026-12-18","totalToken":47228587,"cacheHitPercent":95.29}],"models":[{"model":"MiniMax-M3.1-Flash","totalToken":206396046},{"model":"MiniMax-M4","totalToken":24609},{"model":"MiniMax-H3-768P","totalToken":56}],"totals":{"totalToken":206420711,"inputToken":205711586,"cacheReadToken":196610609,"outputToken":709125,"cacheHitPercent":95.58,"activeDays":4,"peakDate":"2026-12-17","peakToken":140456878,"complete":true,"incompleteDates":[]}}</mavis-data>
  <mavis-script>
(function () {
  var d = window.__mavisData["main"];
  var t = window.mavisTheme.tokens;
  var nf = new Intl.NumberFormat("zh-CN");
  var el = function (id) { return document.getElementById(id); };
  var av = el("pet-avatar");
  var aw = el("pet-avatar-wrap");
  if (av && aw) {
    av.addEventListener("error", function () { aw.classList.add("is-fallback"); });
    if (av.complete && av.naturalWidth === 0) aw.classList.add("is-fallback");
  }

  /* ---------- 点击反馈：按下/松开两段音 + 台词气泡循环 ---------- */
  var LINES = {
    /* 额度未知时的中性台词：只谈已知的 token 用量，不碰额度 / 余额 */
    neutral: ["今天用了多少，看上面那行数字～", "数据刚更新，点我看看消耗～", "额度看宿主「用量」面板，这里报消耗", "token 消耗都记着呢，我不瞎说", "想知道还剩多少，去宿主用量面板瞄一眼"],
    /* 有 5 小时窗口数据时，才能说 5 小时窗口 */
    richInterval: ["5 小时窗口还有余，放手造吧～", "这轮 5 小时窗口还空着，趁机多整点", "5 小时额度没紧张，继续也行", "记得常回来看看我"],
    /* 只有周窗口数据时说周窗口，不推断 5 小时窗口 */
    richWeekly: ["周额度还宽裕，慢慢来～", "这周还够用，别一口气造太多", "周窗口没紧张，稳着来", "记得常回来看看我"],
    mid: ["悠着点，token 也要喘口气", "今天花得有点快，收一收", "还能用，但别一口气造太多"],
    tight: ["⚠ 周额度告急，先停一停", "周窗口用满了，等它重置吧", "周额度见底了，缓一缓再冲"]
  };
  var audioCtx = null;
  var sayEl = el("pet-say");
  var sayTimer = null;
  var sayPaused = false;
  var sayRemaining = SAY_MS;
  var sayDeadline = 0;
  var sayIndex = -1;
  var sayOpen = false;
  var pressEndAt = 0;
  var SAY_MS = 8000;

  function audio() {
    try {
      if (!audioCtx) {
        var Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return null;
        audioCtx = new Ctx();
      }
      if (audioCtx.state === "suspended") audioCtx.resume();
      return audioCtx;
    } catch (e) {
      return null;
    }
  }
  function tone(at, type, f0, f1, dur, peak) {
    var c = audio();
    if (!c) return;
    var o = c.createOscillator();
    var g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, at);
    o.frequency.exponentialRampToValueAtTime(f1, at + dur * 0.85);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak, at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g);
    g.connect(c.destination);
    o.start(at);
    o.stop(at + dur + 0.02);
  }
  /* 按下音：短促轻 tick；松开音：主音「啵」，排在按下音播完之后 */
  function pressSound() {
    var c = audio();
    if (!c) return;
    var at = c.currentTime + 0.005;
    tone(at, "sine", 1400, 780, 0.07, 0.10);
    pressEndAt = at + 0.07;
  }
  function releaseSound() {
    var c = audio();
    if (!c) return;
    var at = Math.max(c.currentTime + 0.005, pressEndAt);
    tone(at, "sine", 760, 1480, 0.14, 0.15);
    tone(at + 0.02, "triangle", 1520, 1180, 0.12, 0.06);
  }
  /* 台词分档必须有数据依据：额度缺失一律走中性池 */
  function quotaUsed(w) {
    if (!w || w.used == null || typeof w.used !== "number" || !isFinite(w.used)) return null;
    return w.used;
  }
  function linePool() {
    var w = quotaUsed(d.weekly);
    var iv = quotaUsed(d.interval);
    if (w === null && iv === null) return LINES.neutral;
    if (w !== null && w >= 90) return LINES.tight;
    if (w !== null && w >= 70) return LINES.mid;
    if (iv !== null) return LINES.richInterval;
    if (w !== null) return LINES.richWeekly;
    return LINES.neutral;
  }
  function tickSayClock() {
    if (sayTimer) clearTimeout(sayTimer);
    sayTimer = setTimeout(function () {
      if (!sayOpen) return;
      if (Date.now() >= sayDeadline) { hideSay(); return; }
      tickSayClock();
    }, 400);
  }
  function pauseSayClock() {
    if (sayTimer) { clearTimeout(sayTimer); sayTimer = null; }
    // 暂停要记住剩余时间，恢复时重设 deadline，否则悬停等于没暂停
    if (sayOpen) { sayRemaining = Math.max(0, sayDeadline - Date.now()); sayPaused = true; }
  }
  function resumeSayClock() {
    if (!sayOpen) return;
    if (sayPaused) { sayDeadline = Date.now() + sayRemaining; sayPaused = false; }
    tickSayClock();
  }
  function showSay() {
    if (!sayEl) return;
    var pool = linePool();
    sayIndex = (sayIndex + 1) % pool.length;
    sayEl.textContent = pool[sayIndex];
    sayEl.classList.add("is-on");
    sayOpen = true;
    sayPaused = false;
    sayRemaining = SAY_MS;
    sayDeadline = Date.now() + SAY_MS;
    tickSayClock();
  }
  function hideSay() {
    if (!sayEl) return;
    sayEl.classList.remove("is-on");
    sayOpen = false;
    sayPaused = false;
    sayIndex = -1;
    pauseSayClock();
  }
  /* 点击循环：弹一句 → 换一句 → … 轮完一圈收起 */
  function cycleSay() {
    if (!sayOpen) { showSay(); return; }
    var pool = linePool();
    if (sayIndex + 1 >= pool.length) hideSay();
    else showSay();
  }
  function onPress() {
    if (aw) aw.classList.add("pressing");
    pressSound();
  }
  function onRelease() {
    if (aw) {
      aw.classList.remove("pressing");
      aw.classList.remove("booping");
      void aw.offsetWidth;
      aw.classList.add("booping");
    }
    releaseSound();
    cycleSay();
  }
  if (aw) {
    aw.addEventListener("pointerdown", onPress);
    aw.addEventListener("pointerup", onRelease);
    aw.addEventListener("pointercancel", function () {
      if (aw) aw.classList.remove("pressing");
    });
    aw.addEventListener("pointerleave", function () {
      if (aw) aw.classList.remove("pressing");
    });
  }
  if (sayEl) {
    sayEl.addEventListener("mouseenter", pauseSayClock);
    sayEl.addEventListener("mouseleave", resumeSayClock);
  }
  var rows = d.daily || [];
  var values = rows.map(function (r) { return r.totalToken || 0; });
  var peak = values.length ? Math.max.apply(null, values) : 0;

  var level = function (pct) { return pct >= 90 ? "is-danger" : pct >= 70 ? "is-warn" : ""; };
  var setMeter = function (id, pct, resetIn) {
    var used = el(id + "-used");
    var fill = el(id + "-fill");
    if (used) used.textContent = pct == null ? "—" : pct;
    if (fill) {
      fill.style.width = (pct == null ? 0 : Math.min(100, Math.max(0, pct))) + "%";
      fill.className = "fill " + level(pct == null ? 0 : pct);
    }
  };
  /* 额度窗口是可选字段：没有数据就把整条 meter 藏起来，别显示 0% */
  if (!d.weekly) { var wm = el("pet-weekly-meter"); if (wm) wm.style.display = "none"; }
  if (!d.interval) { var im = el("pet-interval-meter"); if (im) im.style.display = "none"; }
  setMeter("pet-weekly", d.weekly && d.weekly.used, d.weekly && d.weekly.resetIn);
  setMeter("pet-interval", d.interval && d.interval.used, d.interval && d.interval.resetIn);
  if (el("pet-greet") && d.greeting) el("pet-greet").textContent = d.greeting;
  /* 气泡正文：真实用量摘要（额度窗口缺失时也不能只剩一句问候语） */
  if (el("pet-usage")) {
    var tt = d.totals || {};
    var daysN = d.days || rows.length || 0;
    var parts2 = [];
    if (tt.totalToken != null) {
      parts2.push("近 " + daysN + " 天共 " + nf.format(tt.totalToken) + " token");
      if (daysN > 0) parts2.push("日均 " + nf.format(Math.round(tt.totalToken / daysN)));
      if (tt.activeDays != null) parts2.push("有消耗 " + tt.activeDays + " 天");
    } else {
      parts2.push("近 " + daysN + " 天用量不完整（" + ((tt.incompleteDates || []).join("、") || "部分日期") + " 字段缺失），总量未知");
    }
    if (tt.peakDate) parts2.push("峰值 " + tt.peakDate.slice(5) + "（" + nf.format(tt.peakToken || 0) + "）");
    parts2.push("缓存命中 " + (tt.cacheHitPercent == null ? "未知" : tt.cacheHitPercent.toFixed(2) + "%"));
    el("pet-usage").textContent = parts2.join(" · ");
  }
  if (el("pet-stamp")) {
    var bits = [];
    if (d.updatedAt) bits.push("更新于 " + d.updatedAt);
    if (d.interval && d.interval.resetIn) bits.push("5h " + d.interval.resetIn + "后重置");
    if (d.weekly && d.weekly.resetIn) bits.push("周窗口 " + d.weekly.resetIn + "后重置");
    el("pet-stamp").textContent = bits.join(" · ") || "暂无快照";
  }
  if (el("pet-note")) {
    var wUsed = quotaUsed(d.weekly);
    el("pet-note").textContent = (wUsed !== null && wUsed >= 90)
      ? "⚠ 周额度是硬门槛（与 5 小时窗口同一个额度池），余额不足会改扣已购买积分。"
      : (quotaUsed(d.weekly) === null && quotaUsed(d.interval) === null
        ? "额度窗口以宿主 App 的「用量」面板为准，这里只报 token 消耗。"
        : "");
  }

  var chart = null;
  /* 有效数据点不足 6 个：连父容器一起藏掉，不留空图表区域 */
  if (rows.length < 6) {
    var cwrap = el("pet-chart-wrap");
    if (cwrap) cwrap.style.display = "none";
  }
  if (rows.length >= 6 && document.getElementById("pet-chart")) {
    var colors = function (tk) { return values.map(function (v) { return v === peak && v > 0 ? tk.accent : tk.accent + "4D"; }); };
    var borders = function (tk) { return values.map(function (v) { return v === peak && v > 0 ? tk.accent : tk.accent + "80"; }); };
    chart = new Chart(document.getElementById("pet-chart"), {
      type: "bar",
      data: {
        labels: rows.map(function (r) { return r.date.slice(5); }),
        datasets: [{
          label: "每日 token 消耗",
          data: values,
          backgroundColor: colors(t),
          borderColor: borders(t),
          borderWidth: 1,
          borderRadius: 6,
          barPercentage: 0.62,
          categoryPercentage: 0.84
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 500, easing: "easeOutQuart" },
        onClick: function (evt, els) {
          if (!els.length) return;
          var row = rows[els[0].index];
          var total = values.reduce(function (a, b) { return a + b; }, 0);
          var share = total ? (row.totalToken / total * 100).toFixed(1) : "0.0";
          sendPrompt(row.date + " 这天消耗了 " + nf.format(row.totalToken) + " token，占近 7 总量 " + share + "%，主要是什么任务？", "pet-peak", { date: row.date, totalToken: row.totalToken }, "分析峰值日用量来源");
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: t.surface,
            titleColor: t.text,
            bodyColor: t.textMuted,
            borderColor: t.border,
            borderWidth: 1,
            padding: 10,
            callbacks: {
              title: function (items) { return rows[items[0].dataIndex].date; },
              label: function (item) { return "消耗 " + nf.format(item.parsed.y) + " token"; }
            }
          }
        },
        scales: {
          x: { grid: { display: false }, ticks: { color: t.chartAxis, font: { size: 11 } } },
          y: {
            beginAtZero: true,
            grid: { color: t.chartGrid },
            ticks: { color: t.chartAxis, font: { size: 11 }, callback: function (v) { return (v / 10000).toFixed(0) + "万"; } }
          }
        }
      }
    });
  }

  function sendPrompt(text, action, selectedData, intent) {
    if (!window.mavis || typeof window.mavis.sendPrompt !== "function") return;
    window.mavis.sendPrompt(text, {
      widgetTitle: "Mavis 流量桌宠",
      action: action,
      selectedData: selectedData,
      visibleFilters: { range: "7d" },
      userIntent: intent
    });
  }

  if (el("pet-detail")) {
    el("pet-detail").addEventListener("click", function () {
      sendPrompt("把 Mavis 流量桌宠的近 7 天明细展开：每日消耗、模型构成和缓存命中率。", "pet-detail", { daily: rows, totals: d.totals }, "展开近 7 天用量明细");
    });
  }
  if (el("pet-refresh")) {
    el("pet-refresh").addEventListener("click", function () {
      sendPrompt("刷新 Mavis 流量桌宠的用量数据，重新统计一次近 7 天的 token 消耗。", "pet-refresh", { window: "usage" }, "刷新桌宠用量数据");
    });
  }

  window.addEventListener("mavis:theme-change", function () {
    var nt = window.mavisTheme.tokens;
    if (!chart) return;
    chart.data.datasets[0].backgroundColor = values.map(function (v) { return v === peak && v > 0 ? nt.accent : nt.accent + "4D"; });
    chart.data.datasets[0].borderColor = values.map(function (v) { return v === peak && v > 0 ? nt.accent : nt.accent + "80"; });
    chart.options.scales.x.ticks.color = nt.chartAxis;
    chart.options.scales.y.ticks.color = nt.chartAxis;
    chart.options.scales.y.grid.color = nt.chartGrid;
    chart.options.plugins.tooltip.backgroundColor = nt.surface;
    chart.options.plugins.tooltip.titleColor = nt.text;
    chart.options.plugins.tooltip.bodyColor = nt.textMuted;
    chart.options.plugins.tooltip.borderColor = nt.border;
    chart.update("none");
  });
})();
  </mavis-script>
  <mavis-fallback>
近 7 天（12-12 ~ 12-18）共消耗 206,420,711 token：12-17 占 140,456,878（68.0%），12-18 为 47,228,587（22.9%），12-15 为 16,869,180，其余 3 天为 0。模型构成上 MiniMax-M3.1-Flash 占 99.99%、MiniMax-M4 占 0.01%。整体缓存命中率 95.58%（命中 196,610,609 / 输入 205,711,586）。
  </mavis-fallback>
</mavis-widget>
```
