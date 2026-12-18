# 示例

下面是一份完整的 `<mavis-widget>` 实现，数据取自本机账号的真实用量：
每日用量来自宿主 `usage_get` 的 `date_model_usage` 末尾 7 条，经业务技能归并脚本整理。

注意示例与实现的一致性：

- 7 个有效数据点（≥6）→ 每日消耗用 Chart.js 柱状图（**真实的零消耗日也算一个数据点**）；
- 模型占比只有 3 条（≤5）→ 用 CSS bench 条，不起第二个 Chart.js 图；
- 全部取色走 `--mw-*` 令牌与 `window.mavisTheme.tokens`，无硬编码 hex；
- 缓存命中率**可为空**（当天没有输入 token 时是 null），tooltip 与 KPI 卡都判空显示「—」；
- 3 个 `sendPrompt` 交互点，能力声明为 `sendPrompt`，文案与 `userIntent` 均为中文。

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
  <mavis-meta type="json">{"summary":"近 7 天消耗 20642.1 万 token，68.0% 集中在 12-17 一天，整体缓存命中率 95.58%。","dataSource":"宿主 usage_get 用量视图（usage.date_model_usage）","chartType":"dashboard","datasetShape":{"rows":7,"dimensions":["date"],"measures":["totalToken","inputToken","cacheReadToken","outputToken"]},"interactions":[{"id":"drill-peak","label":"分析峰值日","capability":"sendPrompt"},{"id":"drill-models","label":"拆解模型构成","capability":"sendPrompt"},{"id":"drill-cache","label":"缓存命中率","capability":"sendPrompt"},{"id":"drill-summary","label":"总结近 7 天用量","capability":"sendPrompt"}]}</mavis-meta>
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
    <div class="head-meta">数据截至 2026-12-18 20:00 · 近 7 天 12-12 ~ 12-18</div>
  </div>
  <div class="kpi-row">
    <div class="kpi">
      <div class="kpi-label">近 7 天 token 总量</div>
      <div class="kpi-value">20642.1万</div>
      <div class="kpi-sub">日均 2948.9 万 · 有消耗 4 天</div>
    </div>
    <div class="kpi clickable" data-action="drill-cache">
      <div class="kpi-label">缓存命中率</div>
      <div class="kpi-value ok">95.58%</div>
      <div class="kpi-sub">命中 19661.1 万 token</div>
      <div class="kpi-hint">点击看看怎么提升</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">峰值日</div>
      <div class="kpi-value">12-17</div>
      <div class="kpi-sub">14045.7 万 token</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">输出 token</div>
      <div class="kpi-value">70.9万</div>
      <div class="kpi-sub">输入 20571.2 万（含缓存读取）</div>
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
        <div class="bench-track"><div class="bench-fill" style="width: 99.99%;"></div></div>
        <span class="bench-val">99.99%</span>
      </div>
      <div class="bench clickable" data-action="drill-models">
        <span class="bench-label">MiniMax-M4</span>
        <div class="bench-track"><div class="bench-fill" style="width: 0.01%;"></div></div>
        <span class="bench-val">0.01%</span>
      </div>
      <div class="bench clickable" data-action="drill-models">
        <span class="bench-label">MiniMax-H3-768P</span>
        <div class="bench-track"><div class="bench-fill" style="width: 0.00003%;"></div></div>
        <span class="bench-val">0.00003%</span>
      </div>
      <div class="note">占比过小的模型条形按最小可见宽度绘制，数值按真实占比写。</div>
    </div>
    <div class="card">
      <div class="card-head"><div class="card-title">观察</div></div>
      <ul class="insight">
        <li class="clickable" data-action="drill-peak">
          <span class="i-date">12-17</span>
          <span class="i-text">单日 14045.7 万 token，占近 7 天总量 68.0%</span>
        </li>
        <li>
          <span class="i-date">12-18</span>
          <span class="i-text">单日 4722.9 万 token，缓存命中率 95.29%</span>
        </li>
        <li>
          <span class="i-date">12-15</span>
          <span class="i-text">单日 1686.9 万 token，缓存命中率 96.20%</span>
        </li>
        <li>
          <span class="i-date">12-12 起</span>
          <span class="i-text">7 天里有消耗的仅 4 天，其余 3 天为 0</span>
        </li>
      </ul>
    </div>
  </div>
  <div class="action-bar">
    <button class="action-btn" data-action="drill-summary">总结近 7 天用量</button>
    <button class="action-btn" data-action="drill-models">按模型拆解</button>
    <button class="action-btn" data-action="drill-cache">缓存命中率怎么提升</button>
  </div>
</div>
  </mavis-html>
  <mavis-data name="main" type="json">{"updatedAt":"2026-12-18 20:00","days":7,"range":{"from":"2026-12-12","to":"2026-12-18"},"daily":[{"date":"2026-12-12","totalToken":0,"inputToken":0,"cacheReadToken":0,"outputToken":0,"cacheHitPercent":null,"models":[]},{"date":"2026-12-13","totalToken":0,"inputToken":0,"cacheReadToken":0,"outputToken":0,"cacheHitPercent":null,"models":[]},{"date":"2026-12-14","totalToken":0,"inputToken":0,"cacheReadToken":0,"outputToken":0,"cacheHitPercent":null,"models":[]},{"date":"2026-12-15","totalToken":16869180,"inputToken":16673429,"cacheReadToken":16040399,"outputToken":195751,"cacheHitPercent":96.2,"models":[{"model":"MiniMax-M3.1-Flash","totalToken":16869124,"inputToken":16673401,"cacheReadToken":16040399,"outputToken":195723},{"model":"MiniMax-H3-768P","totalToken":56,"inputToken":28,"cacheReadToken":0,"outputToken":28}]},{"date":"2026-12-16","totalToken":1866066,"inputToken":1844051,"cacheReadToken":1789504,"outputToken":22015,"cacheHitPercent":97.04,"models":[{"model":"MiniMax-M3.1-Flash","totalToken":1866066,"inputToken":1844051,"cacheReadToken":1789504,"outputToken":22015}]},{"date":"2026-12-17","totalToken":140456878,"inputToken":140196309,"cacheReadToken":133995740,"outputToken":260569,"cacheHitPercent":95.58,"models":[{"model":"MiniMax-M3.1-Flash","totalToken":140456878,"inputToken":140196309,"cacheReadToken":133995740,"outputToken":260569}]},{"date":"2026-12-18","totalToken":47228587,"inputToken":46997797,"cacheReadToken":44784966,"outputToken":230790,"cacheHitPercent":95.29,"models":[{"model":"MiniMax-M3.1-Flash","totalToken":47203978,"inputToken":46973410,"cacheReadToken":44761926,"outputToken":230568},{"model":"MiniMax-M4","totalToken":24609,"inputToken":24387,"cacheReadToken":23040,"outputToken":222}]}],"models":[{"model":"MiniMax-M3.1-Flash","totalToken":206396046,"inputToken":205687171,"cacheReadToken":196587569,"outputToken":708875},{"model":"MiniMax-M4","totalToken":24609,"inputToken":24387,"cacheReadToken":23040,"outputToken":222},{"model":"MiniMax-H3-768P","totalToken":56,"inputToken":28,"cacheReadToken":0,"outputToken":28}],"totals":{"totalToken":206420711,"inputToken":205711586,"cacheReadToken":196610609,"outputToken":709125,"cacheHitPercent":95.58,"activeDays":4,"peakDate":"2026-12-17","peakToken":140456878}}</mavis-data>
  <mavis-script>
(function () {
  var d = window.__mavisData["main"];
  var t = window.mavisTheme.tokens;
  var nf = new Intl.NumberFormat("zh-CN");
  var rows = d.daily || [];
  var values = rows.map(function (r) { return r.totalToken || 0; });
  var total = values.reduce(function (a, b) { return a + b; }, 0);
  var peak = values.length ? Math.max.apply(null, values) : 0;
  var pctText = function (v) { return (v == null || isNaN(v)) ? "—" : Number(v).toFixed(2) + "%"; };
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
                "消耗 " + nf.format(r.totalToken || 0) + " token",
                "输入 " + nf.format(r.inputToken || 0) + " · 输出 " + nf.format(r.outputToken || 0),
                "缓存命中 " + pctText(r.cacheHitPercent)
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
    send(row.date + " 这天消耗了 " + nf.format(row.totalToken || 0) + " token，占近 7 天总量的 " + share + "%，主要是什么任务带来的？", "drill-peak", { date: row.date, totalToken: row.totalToken, inputToken: row.inputToken, cacheReadToken: row.cacheReadToken, outputToken: row.outputToken, cacheHitPercent: row.cacheHitPercent, models: row.models }, "分析峰值日的用量来源");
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
  document.querySelectorAll("[data-action=\"drill-cache\"]").forEach(function (el) {
    el.addEventListener("click", function () {
      send("近 7 天缓存命中率是 " + pctText(d.totals.cacheHitPercent) + "，怎么才能把缓存命中提上去？", "drill-cache", { cacheHitPercent: d.totals.cacheHitPercent, cacheReadToken: d.totals.cacheReadToken, inputToken: d.totals.inputToken }, "了解缓存命中率偏低的原因与提升办法");
    });
  });
  document.querySelectorAll("[data-action=\"drill-summary\"]").forEach(function (el) {
    el.addEventListener("click", function () {
      send("总结一下我近 7 天的 token 用量情况，包括高峰日、缓存命中和模型构成。", "drill-summary", { totals: d.totals, daily: rows }, "总结近 7 天用量情况");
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
近 7 天（12-12 ~ 12-18）共消耗 206,420,711 token，其中 12-17 一天占 140,456,878 token（68.0%），12-18 为 47,228,587 token（22.9%），12-15 为 16,869,180 token，其余 3 天为 0。模型构成上 MiniMax-M3.1-Flash 占 99.99%、MiniMax-M4 占 0.01%。整体缓存命中率 95.58%（命中 196,610,609 / 输入 205,711,586）。

关键数据点：
- 12-17：140,456,878 token（占 68.0%），缓存命中 95.58%
- 12-18：47,228,587 token（占 22.9%），缓存命中 95.29%
- 12-15：16,869,180 token，缓存命中 96.20%
- 近 7 天输出 token：709,125
- 7 天里有消耗的仅 4 天
  </mavis-fallback>
</mavis-widget>
```