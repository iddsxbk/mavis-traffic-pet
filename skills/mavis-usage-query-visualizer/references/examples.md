# 示例

下面是一份完整的 `<mavis-widget>` 实现，数据取自本机账号的真实用量：
额度窗口来自 `scripts/query-usage.mjs`，每日用量来自 `usage_get` 的 `date_model_usage` 末尾 7 条。

注意示例与实现的一致性：

- 7 个数据点（≥6）→ 每日消耗用 Chart.js 柱状图；
- 模型占比只有 2 条（≤5）→ 用 CSS bench 条，不起第二个 Chart.js 图；
- 全部取色走 `--mw-*` 令牌与 `window.mavisTheme.tokens`，无硬编码 hex；
- 4 个 `sendPrompt` 交互点，能力声明为 `sendPrompt`，文案与 `userIntent` 均为中文。

```html
<mavis-widget
  version="mavis.widget.v1"
  kind="dashboard"
  title="MiniMax Code 流量用量"
  height="800"
  min-height="560"
  max-height="1100"
  streaming="html-first"
  capabilities="resize,sendPrompt"
  theme="app"
  token-set="mavis.semantic.v1">
  <mavis-meta type="json">{"summary":"近 7 天消耗 1873.5 万 token，90% 集中在 12-15 一天；周额度已用满 100%。","dataSource":"MiniMax Code 账号 Token Plan 用量视图与额度接口 token_plan/remains_percent","chartType":"dashboard","datasetShape":{"rows":7,"dimensions":["date"],"measures":["totalToken","inputToken","cacheReadToken","outputToken"]},"interactions":[{"id":"drill-peak","label":"分析峰值日","capability":"sendPrompt"},{"id":"drill-models","label":"拆解模型构成","capability":"sendPrompt"},{"id":"drill-weekly","label":"周额度用满怎么办","capability":"sendPrompt"},{"id":"drill-summary","label":"总结近 7 天用量","capability":"sendPrompt"}]}</mavis-meta>
  <mavis-style>
body { margin:0; padding:16px; background: var(--mw-bg); color: var(--mw-text); font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; font-size:14px; }
.wrap { display:flex; flex-direction:column; gap:12px; }
.head { display:flex; align-items:baseline; justify-content:space-between; gap:12px; flex-wrap:wrap; }
.head-title { font-size:18px; font-weight:500; }
.head-meta { font-size:12px; color: var(--mw-text-muted); }
.kpi-row { display:grid; grid-template-columns: repeat(4, 1fr); gap:12px; }
.kpi { background: var(--mw-surface); border:1px solid var(--mw-border); border-radius:12px; padding:14px; }
.kpi-label { font-size:12px; color: var(--mw-text-muted); }
.kpi-value { font-size:26px; font-weight:700; margin-top:4px; }
.kpi-sub { font-size:12px; color: var(--mw-text-subtle); margin-top:4px; }
.kpi-value.danger { color: var(--mw-danger); }
.kpi-value.ok { color: var(--mw-success); }
.clickable { cursor:pointer; }
.clickable:hover { outline:2px solid var(--mw-accent); outline-offset:-2px; }
.kpi-hint { font-size:11px; color: var(--mw-accent); margin-top:8px; opacity:.65; }
.card { background: var(--mw-surface); border:1px solid var(--mw-border); border-radius:12px; padding:16px; }
.card-head { display:flex; align-items:baseline; justify-content:space-between; gap:12px; margin-bottom:12px; flex-wrap:wrap; }
.card-title { font-size:14px; font-weight:500; }
.card-meta { font-size:12px; color: var(--mw-text-muted); }
.chart-wrap { position:relative; width:100%; height:260px; }
.cols { display:grid; grid-template-columns: 1fr 1fr; gap:12px; }
.bench { display:grid; grid-template-columns: 152px 1fr 76px; gap:12px; align-items:center; padding:8px 0; }
.bench-label { font-size:13px; color: var(--mw-text); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.bench-track { height:18px; background: var(--mw-surface-muted); border-radius:6px; overflow:hidden; }
.bench-fill { height:100%; background: var(--mw-accent); border-radius:6px; min-width:3px; }
.bench-val { font-size:13px; color: var(--mw-text); text-align:right; font-variant-numeric: tabular-nums; }
.note { font-size:12px; color: var(--mw-text-subtle); margin-top:10px; }
.insight { list-style:none; margin:0; padding:0; }
.insight li { display:flex; gap:10px; padding:8px 0; border-bottom:1px solid var(--mw-border); font-size:13px; color: var(--mw-text-muted); }
.insight li:last-child { border-bottom:none; }
.i-date { flex:0 0 64px; color: var(--mw-text); font-weight:500; }
.action-bar { display:flex; gap:8px; flex-wrap:wrap; }
.action-btn { padding:7px 14px; border-radius:8px; border:1px solid var(--mw-border); background: var(--mw-surface); color: var(--mw-text-muted); font-size:12px; cursor:pointer; font-family:inherit; transition: all .15s; }
.action-btn:hover { background: var(--mw-surface-muted); color: var(--mw-accent); border-color: var(--mw-accent); }
@media (max-width: 640px) { .kpi-row { grid-template-columns: repeat(2, 1fr); } .cols { grid-template-columns: 1fr; } }
  </mavis-style>
  <mavis-html>
<div class="wrap">
  <div class="head">
    <div class="head-title">MiniMax Code 流量用量</div>
    <div class="head-meta">M Plan · 数据截至 2026-12-16 16:00 · 近 7 天 12-10 ~ 12-16</div>
  </div>
  <div class="kpi-row">
    <div class="kpi clickable" data-action="drill-weekly">
      <div class="kpi-label">周窗口已用</div>
      <div class="kpi-value danger">100%</div>
      <div class="kpi-sub">剩余 0% · 5 天 9 小时后重置</div>
      <div class="kpi-hint">点击看看怎么应对</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">5 小时窗口已用</div>
      <div class="kpi-value ok">11%</div>
      <div class="kpi-sub">剩余 89% · 3 小时 50 分后重置</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">近 7 天 token 总量</div>
      <div class="kpi-value">1873.5万</div>
      <div class="kpi-sub">日均 267.6 万 · 活跃 2 天</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">缓存命中率</div>
      <div class="kpi-value ok">96.28%</div>
      <div class="kpi-sub">命中 1783.0 万 token</div>
    </div>
  </div>
  <div class="card">
    <div class="card-head">
      <div class="card-title">近 7 天每日 token 消耗</div>
      <div class="card-meta">深色柱为区间峰值日 · 单位 token</div>
    </div>
    <div class="chart-wrap"><canvas id="daily-chart"></canvas></div>
  </div>
  <div class="cols">
    <div class="card">
      <div class="card-head">
        <div class="card-title">模型占比</div>
        <div class="card-meta">按近 7 天 token 总量</div>
      </div>
      <div class="bench clickable" data-action="drill-models">
        <span class="bench-label">MiniMax-M3.1-Flash</span>
        <div class="bench-track"><div class="bench-fill" style="width: 99.9997%;"></div></div>
        <span class="bench-val">99.9997%</span>
      </div>
      <div class="bench clickable" data-action="drill-models">
        <span class="bench-label">MiniMax-H3-768P</span>
        <div class="bench-track"><div class="bench-fill" style="width: 0.0003%;"></div></div>
        <span class="bench-val">0.0003%</span>
      </div>
      <div class="note">H3-768P 近 7 天合计 56 token，占比过小，条形按最小可见宽度绘制。</div>
    </div>
    <div class="card">
      <div class="card-head"><div class="card-title">观察</div></div>
      <ul class="insight">
        <li class="clickable" data-action="drill-peak">
          <span class="i-date">12-15</span>
          <span class="i-text">单日 1686.9 万 token，占近 7 天总量 90.0%，当天有 56 次视频生成记录</span>
        </li>
        <li>
          <span class="i-date">12-16</span>
          <span class="i-text">单日 186.6 万 token，缓存命中率 97.04%</span>
        </li>
        <li>
          <span class="i-date">12-10 起</span>
          <span class="i-text">连续 5 天无消耗，7 天里有消耗的仅 2 天</span>
        </li>
        <li>
          <span class="i-date">周额度</span>
          <span class="i-text">已用满 100%，图片走 general 池同样受两档约束，视频配额未知</span>
        </li>
      </ul>
    </div>
  </div>
  <div class="action-bar">
    <button class="action-btn" data-action="drill-summary">总结近 7 天用量</button>
    <button class="action-btn" data-action="drill-models">按模型拆解</button>
    <button class="action-btn" data-action="drill-weekly">周额度用满怎么办</button>
  </div>
</div>
  </mavis-html>
  <mavis-data name="main" type="json">{"updatedAt":"2026-12-16 16:00","tier":"M Plan","interval":{"label":"5 小时窗口","used":11,"total":100,"remaining":89,"resetIn":"3 小时 50 分"},"weekly":{"label":"周窗口","used":100,"total":100,"remaining":0,"resetIn":"5 天 9 小时"},"daily":[{"date":"2026-12-10","totalToken":0,"inputToken":0,"cacheReadToken":0,"outputToken":0,"cacheHitPercent":0,"models":[]},{"date":"2026-12-11","totalToken":0,"inputToken":0,"cacheReadToken":0,"outputToken":0,"cacheHitPercent":0,"models":[]},{"date":"2026-12-12","totalToken":0,"inputToken":0,"cacheReadToken":0,"outputToken":0,"cacheHitPercent":0,"models":[]},{"date":"2026-12-13","totalToken":0,"inputToken":0,"cacheReadToken":0,"outputToken":0,"cacheHitPercent":0,"models":[]},{"date":"2026-12-14","totalToken":0,"inputToken":0,"cacheReadToken":0,"outputToken":0,"cacheHitPercent":0,"models":[]},{"date":"2026-12-15","totalToken":16869180,"inputToken":16673429,"cacheReadToken":16040399,"outputToken":195751,"cacheHitPercent":96.2,"models":[{"model":"MiniMax-M3.1-Flash","totalToken":16869124,"inputToken":16673401,"cacheReadToken":16040399,"outputToken":195723},{"model":"MiniMax-H3-768P","totalToken":56,"inputToken":28,"cacheReadToken":0,"outputToken":28}]},{"date":"2026-12-16","totalToken":1866066,"inputToken":1844051,"cacheReadToken":1789504,"outputToken":22015,"cacheHitPercent":97.04,"models":[{"model":"MiniMax-M3.1-Flash","totalToken":1866066,"inputToken":1844051,"cacheReadToken":1789504,"outputToken":22015}]}],"models":[{"model":"MiniMax-M3.1-Flash","totalToken":18735190,"inputToken":18517452,"cacheReadToken":17829903,"outputToken":217738},{"model":"MiniMax-H3-768P","totalToken":56,"inputToken":28,"cacheReadToken":0,"outputToken":28}],"totals":{"totalToken":18735246,"cacheHitPercent":96.28,"activeDays":2,"peakDate":"2026-12-15","peakToken":16869180,"videoCountOnPeakDay":56}}</mavis-data>
  <mavis-script>
(function () {
  var d = window.__mavisData["main"];
  var t = window.mavisTheme.tokens;
  var nf = new Intl.NumberFormat("zh-CN");
  var wan = function (n) { return (n / 10000).toFixed(1); };
  var rows = d.daily;
  var values = rows.map(function (r) { return r.totalToken; });
  var total = values.reduce(function (a, b) { return a + b; }, 0);
  var peak = Math.max.apply(null, values);
  var colors = function (tk) { return values.map(function (v) { return v === peak && v > 0 ? tk.accent : tk.accent + "4D"; }); };
  var borders = function (tk) { return values.map(function (v) { return v === peak && v > 0 ? tk.accent : tk.accent + "80"; }); };
  var chart = new Chart(document.getElementById("daily-chart"), {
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
        barPercentage: 0.6,
        categoryPercentage: 0.82
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 600, easing: "easeOutQuart" },
      onClick: function (evt, els) {
        if (!els.length) return;
        askPeak(rows[els[0].index]);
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
            label: function (item) {
              var r = rows[item.dataIndex];
              return [
                "消耗 " + nf.format(r.totalToken) + " token",
                "输入 " + nf.format(r.inputToken) + " · 输出 " + nf.format(r.outputToken),
                "缓存命中 " + r.cacheHitPercent.toFixed(2) + "%"
              ];
            }
          }
        }
      },
      scales: {
        x: { grid: { display: false }, ticks: { color: t.chartAxis, font: { size: 12 } } },
        y: {
          beginAtZero: true,
          grid: { color: t.chartGrid },
          ticks: { color: t.chartAxis, font: { size: 12 }, callback: function (v) { return (v / 10000).toFixed(0) + "万"; } }
        }
      }
    }
  });
  function send(text, action, selectedData, intent) {
    window.mavis.sendPrompt(text, {
      widgetTitle: "MiniMax Code 流量用量",
      action: action,
      selectedData: selectedData,
      visibleFilters: { range: "7d", from: rows[0].date, to: rows[rows.length - 1].date },
      userIntent: intent
    });
  }
  function askPeak(row) {
    if (!row) return;
    var share = total ? (row.totalToken / total * 100).toFixed(1) : "0.0";
    send(row.date + " 这天消耗了 " + nf.format(row.totalToken) + " token，占近 7 天总量的 " + share + "%，主要是什么任务带来的？", "drill-peak", { date: row.date, totalToken: row.totalToken, inputToken: row.inputToken, cacheReadToken: row.cacheReadToken, outputToken: row.outputToken, cacheHitPercent: row.cacheHitPercent, models: row.models }, "分析峰值日的用量来源");
  }
  document.querySelectorAll("[data-action=\"drill-peak\"]").forEach(function (el) {
    el.addEventListener("click", function () {
      var row = rows.filter(function (r) { return r.date === d.totals.peakDate; })[0];
      askPeak(row);
    });
  });
  document.querySelectorAll("[data-action=\"drill-models\"]").forEach(function (el) {
    el.addEventListener("click", function () {
      send("近 7 天的 token 用量主要由哪些模型构成？分别消耗了多少？", "drill-models", { models: d.models, totalToken: total, cacheHitPercent: d.totals.cacheHitPercent }, "按模型拆解近 7 天用量构成");
    });
  });
  document.querySelectorAll("[data-action=\"drill-weekly\"]").forEach(function (el) {
    el.addEventListener("click", function () {
      send("周窗口额度已经用满 " + d.weekly.used + "%，" + d.weekly.resetIn + "后才重置，我现在还能做什么，接下来怎么安排用量？", "drill-weekly", { window: "weekly", used: d.weekly.used, total: d.weekly.total, remaining: d.weekly.remaining, resetIn: d.weekly.resetIn }, "了解周额度用满后的应对方案");
    });
  });
  document.querySelectorAll("[data-action=\"drill-summary\"]").forEach(function (el) {
    el.addEventListener("click", function () {
      send("总结一下我近 7 天的 token 用量情况，包括高峰日、缓存命中和额度消耗。", "drill-summary", { totals: d.totals, daily: rows, weekly: d.weekly, interval: d.interval }, "总结近 7 天用量情况");
    });
  });
  window.addEventListener("mavis:theme-change", function () {
    var nt = window.mavisTheme.tokens;
    chart.data.datasets[0].backgroundColor = colors(nt);
    chart.data.datasets[0].borderColor = borders(nt);
    chart.options.scales.x.ticks.color = nt.chartAxis;
    chart.options.scales.y.ticks.color = nt.chartAxis;
    chart.options.scales.y.grid.color = nt.chartGrid;
    chart.options.plugins.tooltip.backgroundColor = nt.surface;
    chart.options.plugins.tooltip.titleColor = nt.text;
    chart.options.plugins.tooltip.bodyColor = nt.textMuted;
    chart.options.plugins.tooltip.borderColor = nt.border;
    chart.update("none");
  });
}());
  </mavis-script>
  <mavis-fallback>
近 7 天（12-10 ~ 12-16）共消耗 18,735,246 token，其中 12-15 一天占 16,869,180 token（90.0%），12-16 为 1,866,066 token，其余 5 天为 0。模型构成上 MiniMax-M3.1-Flash 占 99.9997%、MiniMax-H3-768P 占 0.0003%（合计 56 token），整体缓存命中率 96.28%。额度方面：5 小时窗口已用 11%（3 小时 50 分后重置），周窗口已用满 100%（5 天 9 小时后重置）。图片走 general 池、同样受这两档约束；视频是独立配额，接口未返回、状态未知，不能由周窗口推断。

关键数据点：
- 12-15：16,869,180 token（占 90.0%），当天 56 次视频生成
- 12-16：1,866,066 token，缓存命中 97.04%
- 5 小时窗口：已用 11%，剩余 89%，3 小时 50 分后重置
- 周窗口：已用 100%，剩余 0%，5 天 9 小时后重置
- 近 7 天缓存命中：17,829,903 token（96.28%）
  </mavis-fallback>
</mavis-widget>
```
