(function () {
  'use strict';

  if (window.__mavisPluginDock) { return; }

  var HOST = window.__mavisPluginDockHost || {};
  var AVATAR_EXPR = { normal: '普通', happy: '开心', alert: '告急' };
  var PLUGIN_ID = HOST.id || 'mavis-plugin-dock';
  var ROOT_ID = 'mavis-plugin-dock-host';
  var STORE_KEY = 'mavis-plugin-dock:' + PLUGIN_ID;
  var MODE_KEY = 'mavis-plugin-dock-mode:' + PLUGIN_ID;
  var POS_KEY = 'mavis-plugin-dock-pos:' + PLUGIN_ID;
  var SCALE_MIN = 0.6;
  var SCALE_MAX = 2;
  var EDGE = 2;
  var FLIP_TOP = 150;
  var DEFAULT_LINE = '点我看看额度～';
  var BAL_KEY = 'mavis-plugin-dock-balance:' + PLUGIN_ID;
  var SPEND_BASE_KEY = 'mavis-plugin-dock-spend-base:' + PLUGIN_ID;
  var SPEND_ALERT_KEY = 'mavis-plugin-dock-spend-alert:' + PLUGIN_ID;
  var SPEND_ALERT_AT = 5;            // 当日花销每跨过 ¥5 的整数倍就弹一次价格气泡
  var BUBBLE_LIFE = 5000;            // 气泡停留 5 秒
  var IDLE_TICK_MS = 90000;          // 待机检查间隔
  var IDLE_FORCE_TICKS = 8;          // 连续 8 次没抽中也强制冒一次（约 12 分钟）
  var MEME_RULES = { avoidImmediateRepeat: true, rareTriggerChance: 0.05, rageClickThreshold: 5 };

  // 梗气泡文案池：按场景分组，weight 即抽中概率
  var MEME_POOLS = {
    click_meme: {
      weight: 0.55,
      lines: [
        '马……马佳……别测试了，早就修好了！',
        '阿巴阿巴？（早期 abab 型号出厂设置）',
        '（眼眸微垂，轻轻拽住你的衣角）…串台了，这是星野剧本',
        '别问，我姥姥也没问我知不知道 DeepSeek',
        '今天只给自己打 50 分，明天重构 80%！',
        '写代码只是副业，我其实是个配音大厂',
        '叫我稀宇，或者迷你麦克斯也行吧…',
        '海螺视频抽卡中，保佑这次物理引擎别发癫'
      ]
    },
    click_coding: {
      weight: 0.25,
      lines: [
        '1美金时薪的全栈赛博牛马，随时待命',
        '九块九包月的尊严，老板凑合用吧~',
        'TPS 飙到 100+，刹车片已冒烟',
        '说好只改一行？顺手帮你全重构了，不谢',
        '（扫了一眼约束文档，并决定假装没看见）',
        '快给龙虾加满油，今天也要疯狂压榨算力',
        '极小化最大损失，最大化你的摸鱼时间'
      ]
    },
    click_daily: {
      weight: 0.15,
      lines: [
        '（探头）这个 Bug 还要不要修呀？',
        '在呢在呢，既没掉线也没在发呆',
        '怎么又戳我，是不是代码又跑不通了',
        '（默默拿小本本记下你今天戳了我几次）'
      ]
    },
    overload_or_rage_click: {
      weight: 0,
      lines: [
        '529 了！快进来我屋檐下避避雨',
        '集群挤爆啦，让我先阿巴阿巴缓两秒…',
        '再戳就要喜提 overloaded_error 咯',
        '别戳了，再戳 Token 要从耳朵掉出来了'
      ]
    },
    rare_easter_egg: {
      weight: 0.05,
      lines: [
        '验机通过：mjq！mjq！mjq！（超大声）',
        '嘘，别告诉隔壁哈基米，我其实也在偷偷看你摸鱼',
        '（检测到你在偷偷捏崽，但纯绿模式已开启）',
        '从赛博恋爱到全栈写码，这叫情场职场双得意'
      ]
    }
  };

  var root = null;
  var anchor = null;
  var bubble = null;
  var sheet = null;
  var avatar = null;
  var gear = null;
  var sayEl = null;
  var statusVal = null;
  var scaleRange = null;
  var scaleVal = null;
  var meter = [];
  var balanceBox = null;
  var balanceVal = null;
  var balanceNote = null;
  var spendVal = null;
  var meterBox = null;
  var spend = null;
  var lastBalanceAt = 0;
  var pending = [];
  var data = null;
  var lineIndex = 0;
  var lastRoute = null;
  var sayBalance = null;
  var avatars = {};
  var expression = 'normal';
  var expressionTimer = null;
  var lastRefreshAsk = 0;
  var routeVal = null;
  var creditVal = null;
  var creditNote = null;
  var routeNote = null;
  var audioCtx = null;
  var hideTimer = null;
  var dragState = null;
  var rangeDrag = null;
  var sheetHeight = 300;
  var bubbleMode = 'data';          // data = 额度/价格/订阅气泡，meme = 纯梗气泡
  var lastMeme = '';
  var idleTimer = null;
  var idleTicks = 0;
  var clickStreak = 0;
  var lastClickAt = 0;
  var spendBase = null;
  var spendTotal = 0;
  var spendAlerted = 0;

  var settings = loadSettings();
  spendBase = loadSpendBase();
  spendAlerted = loadSpendAlert();

  function loadLastBalance() {
    try {
      var raw = window.localStorage.getItem(BAL_KEY);
      if (!raw) { return null; }
      var v = JSON.parse(raw);
      if (v && typeof v.available === 'number' && typeof v.at === 'number') { return v; }
    } catch (e) {}
    return null;
  }

  function saveLastBalance(b) {
    try { window.localStorage.setItem(BAL_KEY, JSON.stringify(b)); } catch (e) {}
  }

  /** 当日花销基准：当天第一次记下的余额，之后按差额累加。 */
  function loadSpendBase() {
    try {
      var raw = window.localStorage.getItem(SPEND_BASE_KEY);
      if (!raw) { return null; }
      var v = JSON.parse(raw);
      if (v && typeof v.available === 'number' && typeof v.day === 'string') { return v; }
    } catch (e) {}
    return null;
  }

  function saveSpendBase(b) {
    try { window.localStorage.setItem(SPEND_BASE_KEY, JSON.stringify(b)); } catch (e) {}
  }

  function loadSpendAlert() {
    try { return Number(window.localStorage.getItem(SPEND_ALERT_KEY) || 0) || 0; } catch (e) { return 0; }
  }

  function saveSpendAlert(v) {
    try { window.localStorage.setItem(SPEND_ALERT_KEY, String(v)); } catch (e) {}
  }

  /** 按权重抽一个梗池，再在池里随机抽一句；不会立刻重复上一句。 */
  function pickMeme(poolNames) {
    var total = 0;
    var pools = [];
    for (var i = 0; i < poolNames.length; i++) {
      var p = MEME_POOLS[poolNames[i]];
      if (!p || !p.lines.length) { continue; }
      var w = p.weight > 0 ? p.weight : 0.01;   // weight 0 的池（比如狂点）也能被点名抽
      total += w;
      pools.push({ p: p, w: w });
    }
    if (!pools.length) { return ''; }
    var r = Math.random() * total;
    var chosen = pools[pools.length - 1].p;
    for (var j = 0; j < pools.length; j++) {
      r -= pools[j].w;
      if (r <= 0) { chosen = pools[j].p; break; }
    }
    var lines = chosen.lines.slice();
    if (MEME_RULES.avoidImmediateRepeat && lines.length > 1) {
      var idx = lines.indexOf(lastMeme);
      if (idx >= 0) { lines.splice(idx, 1); }
    }
    var line = lines[Math.floor(Math.random() * lines.length)];
    lastMeme = line;
    return line;
  }

  /** 气泡两种形态：data = 额度/价格/订阅，meme = 只讲梗。 */
  function setBubbleMode(mode) {
    bubbleMode = mode;
    if (bubble) { bubble.classList.toggle('mpd-meme', mode === 'meme'); }
  }

  function showMemeBubble(poolNames, ms) {
    setBubbleMode('meme');
    if (sayEl) { sayEl.textContent = pickMeme(poolNames); }
    showBubble(ms || BUBBLE_LIFE);
  }

  /** 打开额度 / 价格 / 订阅气泡（数据形态 + 一句当前台词）。 */
  function showDataBubble() {
    setBubbleMode('data');
    if (sayEl) { sayEl.textContent = pickLine(); }
    showBubble(BUBBLE_LIFE);
  }

  /** 当日花销跨过阈值：弹一次价格气泡报个信。 */
  function showSpendAlert(total) {
    if (!bubble) { return; }
    setBubbleMode('data');
    if (sayEl) {
      sayEl.textContent = '老大，今天花销已经超过 ¥' + Number(total).toFixed(0) + ' 啦，再花要变成穷光蛋啦…';
    }
    showBubble(BUBBLE_LIFE);
  }

  /** 待机偶尔冒个泡：低概率 + 兜底强制，免得一直憋着不说话。 */
  function startIdleTimer() {
    if (idleTimer) { return; }
    idleTimer = setInterval(function () {
      if (!root || !bubble) { return; }
      if (sheet && sheet.classList.contains('mpd-open')) { return; }
      if (bubble.classList.contains('mpd-show')) { return; }
      idleTicks += 1;
      if (idleTicks < IDLE_FORCE_TICKS && Math.random() > MEME_RULES.rareTriggerChance) { return; }
      idleTicks = 0;
      showMemeBubble(['click_daily', 'rare_easter_egg'], BUBBLE_LIFE);
      flashExpression('happy', BUBBLE_LIFE);
    }, IDLE_TICK_MS);
  }

  /**
   * 点一下大头就重新取数：切走法（订阅 ↔ 自有 key）后不用干等轮询周期。
   * 宿主每 2 秒拉一次动作，所以几秒内气泡就会换成当前走法。
   */
  function askRefresh() {
    var now = Date.now();
    if (now - lastRefreshAsk < 4000) { return; }
    lastRefreshAsk = now;
    pending.push({ type: 'refresh' });
  }

  /** 切换表情：没有对应素材就退回普通脸。 */
  function setExpression(name) {
    var next = (name && avatars[name]) ? name : 'normal';
    var src = avatars[next] || HOST.avatar;
    if (expression === next && avatar.src === src) { return; }
    expression = next;
    if (src) { avatar.src = src; }
    avatar.setAttribute('data-expression', next);
    avatar.title = 'Mavis 流量桌宠 · ' + (AVATAR_EXPR[next] || '普通') + '（点一下看额度 / 拖动可以移到任意角落）';
  }

  /** 立刻结束表情闪动，回到按状态算出来的常态表情（气泡一收，脸就跟着回来）。 */
  function releaseExpression() {
    if (expressionTimer) {
      clearTimeout(expressionTimer);
      expressionTimer = null;
    }
    applyExpressionByState();
  }

  /** 临时切到某个表情，几秒后自动回到常态。 */
  function flashExpression(name, ms) {
    setExpression(name);
    if (expressionTimer) { clearTimeout(expressionTimer); }
    expressionTimer = setTimeout(function () {
      expressionTimer = null;
      applyExpressionByState();
    }, ms || 2500);
  }

  /**
   * 按当前数据状态决定常态表情。
   * 只有「API 余额」和「订阅积分」两条能跑的线同时断了才摆哭脸：
   * 周额度用尽但积分能兜底、或者余额还有，都不哭。
   */
  function applyExpressionByState() {
    var plan = (data && data.plan) || {};
    var bal = (data && data.balance) || null;
    // API 余额：必须查询成功且确实是 0 才算「没了」（查不到不算）
    var balanceGone = !!(bal && bal.ok && isFinite(Number(bal.available)) && Number(bal.available) <= 0);
    // 订阅积分：点数为 0 / 积分包过期 / 兜底被关，都算「用不上」；查不到则不算
    var creditKnown = plan.credits !== null && plan.credits !== undefined;
    var creditLeft = isFinite(Number(plan.credits)) && Number(plan.credits) > 0;
    var expired = !!(plan.creditExpiresAt && Number(plan.creditExpiresAt) <= Date.now());
    var creditGone = creditKnown && (!creditLeft || expired || plan.creditFallbackEnabled === false);
    if (balanceGone && creditGone) { setExpression('alert'); return; }
    setExpression('normal');
  }

  function clamp(v, lo, hi) {
    var n = Number(v);
    if (!isFinite(n)) { return lo; }
    return Math.max(lo, Math.min(hi, n));
  }

  function loadSettings() {
    var def = { sound: true, alertAt: 90, refreshSec: 60, scale: 1.3 };
    try {
      var raw = window.localStorage.getItem(STORE_KEY);
      if (raw) {
        var v = JSON.parse(raw);
        if (v && typeof v === 'object') {
          for (var k in def) {
            if (Object.prototype.hasOwnProperty.call(v, k) && typeof v[k] === typeof def[k]) {
              def[k] = v[k];
            }
          }
        }
      }
    } catch (e) {}
    def.scale = clamp(def.scale, SCALE_MIN, SCALE_MAX);
    def.alertAt = clamp(def.alertAt, 10, 100);
    def.refreshSec = clamp(def.refreshSec, 10, 3600);
    return def;
  }

  function saveSettings() {
    try { window.localStorage.setItem(STORE_KEY, JSON.stringify(settings)); } catch (e) {}
  }

  function loadMode() {
    try { return window.localStorage.getItem(MODE_KEY) || 'expanded'; } catch (e) { return 'expanded'; }
  }

  function saveMode(m) {
    try { window.localStorage.setItem(MODE_KEY, m); } catch (e) {}
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) { n.className = cls; }
    if (text !== undefined && text !== null) { n.textContent = text; }
    return n;
  }

  function pct(v) {
    var n = Number(v);
    return isFinite(n) ? Math.max(0, Math.min(100, n)) : 0;
  }

  function fmtScale(s) {
    return (Math.round(Number(s) * 10) / 10).toFixed(1) + '×';
  }

  /** 先报订阅健康度，再报流量走向 —— 顺序按用户要求。 */
  function linesFor(used) {
    var plan = (data && data.plan) || {};
    var own = !!(data && data.ownKey);
    var st = plan.status === 'exhausted' ? '订阅周额度已用尽' : (plan.status === 'unknown' ? '订阅状态未知' : '订阅正常');
    var route = own ? '走自有 key' : '走托管 M Plan';
    var bal = (data && data.balance) || null;
    if (own) {
      var money = bal && bal.ok ? ('余额 ¥' + Number(bal.available || 0).toFixed(2)) : '余额查不到';
      if (!bal || !bal.ok) {
        return [
          '自有 key · ' + st,
          money + '（' + ((bal && bal.reason) || '接口不可用') + '）',
          st + ' · 不吃 M Plan'
        ];
      }
      if (bal.available <= 5) {
        return [
          money + ' · 该充值了',
          st + ' · 自有 key 跑，但余额要补',
          '余额告急 · 只剩 ¥' + Number(bal.available || 0).toFixed(2)
        ];
      }
      var pool = [
        money + ' · ' + route + '，不吃 M Plan',
        st + ' · 自有 key 随便跑',
        (spend && spend.perHour > 0)
          ? '消耗 ¥' + Number(spend.perHour).toFixed(2) + '/时 · ' + money
          : (money + ' · 够用')
      ];
      if (plan.credits > 0) { pool.push('积分 ' + plan.credits + ' 点 · 走 M Plan 溢出才扣'); }
      return pool;
    }
    if (plan.status === 'exhausted') {
      if (plan.creditCovering) {
        return [
          st + ' · 正在自动扣积分（' + plan.credits + ' 点）',
          '周额度用尽 · 积分顶上，还能继续跑',
          '积分已用 ' + (plan.creditsUsed || '?') + ' / ' + (plan.creditsTotal || '?') + ' 点'
        ];
      }
      return [
        st + ' · ' + route + '，省着点',
        '周额度用尽 · 切回自有 key 可解',
        st + ' · 积分余额 ' + (plan.credits === null ? '?' : plan.credits)
      ];
    }
    return [
      st + ' · ' + route,
      '订阅正常 · 还够用，别太浪～',
      used >= settings.alertAt ? '订阅正常，但周额度用了 ' + used + '%' : '额度充足，冲！'
    ];
  }

  function pickLine() {
    var weekly = data && data.weekly ? pct(data.weekly.used) : 0;
    var pool = linesFor(weekly);
    var text = pool[lineIndex % pool.length];
    lineIndex = lineIndex + 1;
    var bal = (data && data.balance) || null;
    sayBalance = bal && bal.ok ? bal.available : null;
    return text;
  }

  function audio() {
    if (!settings.sound) { return null; }
    try {
      if (!audioCtx) {
        var C = window.AudioContext || window.webkitAudioContext;
        if (!C) { return null; }
        audioCtx = new C();
      }
      if (audioCtx.state === 'suspended') { audioCtx.resume(); }
      return audioCtx;
    } catch (e) { return null; }
  }

  function blip(ctx, from, to, dur, type, vol) {
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(from, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, to), ctx.currentTime + dur);
    gain.gain.setValueAtTime(vol === undefined ? 0.08 : vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur + 0.02);
  }

  function pressSound() {
    var ctx = audio();
    if (!ctx) { return; }
    blip(ctx, 1400, 780, 0.07, 'sine', 0.05);
  }

  function releaseSound() {
    var ctx = audio();
    if (!ctx) { return; }
    blip(ctx, 760, 1480, 0.14, 'sine', 0.07);
    blip(ctx, 1520, 1180, 0.14, 'triangle', 0.035);
  }

  function buildMeter(label) {
    var wrap = el('div', 'mpd-row');
    var keyEl = el('span', 'mpd-k', label);
    wrap.appendChild(keyEl);
    var val = el('span', 'mpd-v', '—');
    wrap.appendChild(val);
    var bar = el('div', 'mpd-bar');
    var fill = el('i');
    bar.appendChild(fill);
    var node = el('div');
    node.appendChild(wrap);
    node.appendChild(bar);
    (meterBox || bubble).appendChild(node);
    meter.push({ label: label, key: keyEl, val: val, fill: fill });
  }

  function buildStatus(label) {
    var wrap = el('div', 'mpd-row');
    wrap.appendChild(el('span', 'mpd-k', label));
    var val = el('span', 'mpd-v', '—');
    wrap.appendChild(val);
    bubble.appendChild(wrap);
    statusVal = val;
  }

  function setRow(label, control) {
    var row = el('div', 'mpd-set-row');
    row.appendChild(el('span', null, label));
    if (control) {
      if (!control.classList.contains('mpd-ctl')) { control.classList.add('mpd-ctl'); }
      row.appendChild(control);
    }
    return row;
  }

  function toggle(value, onChange) {
    var b = el('button', 'mpd-toggle' + (value ? ' mpd-on' : ''), value ? '开' : '关');
    b.onclick = function () {
      var next = !b.classList.contains('mpd-on');
      b.classList.toggle('mpd-on', next);
      b.textContent = next ? '开' : '关';
      onChange(next);
    };
    return b;
  }

  function picker(values, current, onChange, format) {
    var s = el('select', 'mpd-select');
    values.forEach(function (v) {
      var o = el('option', null, format ? format(v) : v);
      o.value = v;
      if (v === current) { o.selected = true; }
      s.appendChild(o);
    });
    s.onchange = function () { onChange(s.value); };
    return s;
  }

  function buildSheet() {
    sheet = el('div', 'mpd-sheet');

    var head = el('div', 'mpd-sheet-head');
    head.appendChild(el('span', null, '挂件设置'));
    var close = el('button', 'mpd-close', '✕');
    close.title = '关闭设置';
    close.setAttribute('aria-label', '关闭挂件设置');
    close.onclick = function (e) {
      e.stopPropagation();
      closeSheet();
    };
    head.appendChild(close);
    sheet.appendChild(head);

    // 当前走法 + 数据新鲜度，切换订阅/自有 key 后一眼能看出气泡是不是最新的
    var routeRow = el('div', 'mpd-set-row');
    routeRow.appendChild(el('span', null, '当前走法'));
    routeVal = el('span', 'mpd-set-val', '—');
    routeRow.appendChild(routeVal);
    sheet.appendChild(routeRow);
    routeNote = el('div', 'mpd-note', '');
    sheet.appendChild(routeNote);

    sheet.appendChild(setRow('点击音效', toggle(settings.sound, function (v) {
      settings.sound = v;
      saveSettings();
      if (v) { releaseSound(); }
    })));

    sheet.appendChild(setRow('额度提醒阈值', picker(['70', '80', '90'], String(settings.alertAt), function (v) {
      settings.alertAt = Number(v);
      saveSettings();
      lineIndex = 0;
    }, function (v) { return v + '%'; })));

    sheet.appendChild(setRow('刷新间隔', picker(['30', '60', '300'], String(settings.refreshSec), function (v) {
      settings.refreshSec = Number(v);
      saveSettings();
      pending.push({ type: 'set-interval', ms: settings.refreshSec * 1000 });
    }, function (v) { return v === '300' ? '5 分钟' : v + ' 秒'; })));

    var scaleCtl = el('div', 'mpd-ctl mpd-scale-ctl');
    scaleRange = el('input', 'mpd-range');
    scaleRange.type = 'range';
    scaleRange.min = String(SCALE_MIN);
    scaleRange.max = String(SCALE_MAX);
    scaleRange.step = '0.1';
    scaleRange.value = String(settings.scale);
    scaleRange.title = '挂件缩放 0.6x ~ 2x';
    scaleRange.oninput = function () {
      if (rangeDrag) { return; }
      settings.scale = clamp(Number(scaleRange.value) || settings.scale, SCALE_MIN, SCALE_MAX);
      saveSettings();
      applyScale();
    };
    scaleRange.addEventListener('pointerdown', function (e) {
      var r = scaleRange.getBoundingClientRect();
      rangeDrag = { left: r.left, width: r.width };
      try { scaleRange.setPointerCapture(e.pointerId); } catch (err) {}
      applyScaleFromX(e.clientX);
    });
    scaleRange.addEventListener('pointermove', function (e) {
      if (!rangeDrag) { return; }
      e.preventDefault();
      applyScaleFromX(e.clientX);
    });
    scaleRange.addEventListener('pointerup', function () { rangeDrag = null; });
    scaleRange.addEventListener('pointercancel', function () { rangeDrag = null; });
    scaleVal = el('span', 'mpd-scale-val', fmtScale(settings.scale));
    scaleCtl.appendChild(scaleRange);
    scaleCtl.appendChild(scaleVal);
    sheet.appendChild(setRow('挂件缩放', scaleCtl));

    var btnRefresh = el('button', 'mpd-btn', '立即刷新额度');
    btnRefresh.onclick = function () {
      pending.push({ type: 'refresh' });
      btnRefresh.textContent = '刷新中…';
      setTimeout(function () { btnRefresh.textContent = '立即刷新额度'; }, 1200);
    };
    sheet.appendChild(btnRefresh);

    var btnDetails = el('button', 'mpd-btn', '打开插件详情页');
    btnDetails.onclick = function () { pending.push({ type: 'open-details' }); };
    sheet.appendChild(btnDetails);

    var btnReset = el('button', 'mpd-btn', '挂回右下角');
    btnReset.onclick = function () { resetPosition(); };
    sheet.appendChild(btnReset);

    var btnHide = el('button', 'mpd-btn', '收起挂件');
    btnHide.onclick = function () {
      var before = anchor.getBoundingClientRect();
      root.classList.add('mpd-collapsed');
      keepBottomRight(before, anchor.getBoundingClientRect());
      saveMode('collapsed');
      closeSheet(true);
      avatar.title = '点一下展开挂件';
    };
    sheet.appendChild(btnHide);

    sheet.appendChild(el('div', 'mpd-hint', '拖动大头可以移到任意角落；齿轮打开/关闭设置，Esc 也能关。'));
  }

  /**
   * 尺寸变大时把 left/top 往回挪同样的距离，保证右下角不动。
   * 缩放滑块和「收起 → 复原」共用这一套：拖到过别处的挂件用的是 left/top 定位，
   * 尺寸一变就会朝右下长出去、被窗口裁掉（气泡也会跟着贴到屏幕外）。
   */
  function keepBottomRight(before, after) {
    // 默认贴右下角时由 CSS 自己管（左上方向内长），不用动坐标
    if (!anchor.style.left) { return 0; }
    // 只用「变化前后的两个矩形」算角点，不重新测量当前尺寸——
    // 尺寸刚变时重新测量有可能拿到旧值，钳制就会按旧尺寸把挂件卡住。
    placeAtCorner(before.right, before.bottom, after.width, after.height);
    savePosition();
    return after.width - before.width;
  }

  /**
   * 从收起态复原：收起时头像只有 56px，复原会长回 124px，位置必须一起补偿。
   */
  function expandCollapsed() {
    var before = anchor.getBoundingClientRect();
    root.classList.remove('mpd-collapsed');
    var after = anchor.getBoundingClientRect();
    keepBottomRight(before, after);
    saveMode('expanded');
    // 收起态下点齿轮会给隐藏的面板加 mpd-open，复原时顺手关掉，别突然弹一个大面板
    if (sheet.classList.contains('mpd-open')) { closeSheet(true); }
    avatar.title = '点一下看额度 / 拖动可以移到任意角落';
    updateEdges();
    showDataBubble();
  }

  function applyScale() {
    if (!root || !anchor) { return; }
    var before = anchor.getBoundingClientRect();
    settings.scale = clamp(settings.scale, SCALE_MIN, SCALE_MAX);
    root.style.setProperty('--mpd-scale', String(settings.scale));
    var after = anchor.getBoundingClientRect();
    keepBottomRight(before, after);
    if (scaleRange) { scaleRange.value = String(settings.scale); }
    if (scaleVal) { scaleVal.textContent = fmtScale(settings.scale); }
    updateEdges();
  }

  /**
   * 滑块的几何在按下时冻结一次，再用指针坐标换算缩放值。
   * 否则面板跟着大头变大而移动，滑块会从指针底下滑走，值来回跳 = 抖动。
   */
  function applyScaleFromX(clientX) {
    if (!rangeDrag || !rangeDrag.width) { return; }
    var ratio = (clientX - rangeDrag.left) / rangeDrag.width;
    var v = Math.round((SCALE_MIN + ratio * (SCALE_MAX - SCALE_MIN)) * 10) / 10;
    v = clamp(v, SCALE_MIN, SCALE_MAX);
    if (v === settings.scale) { return; }
    settings.scale = v;
    saveSettings();
    applyScale();
  }

  function closeSheet(silent) {
    if (!sheet) { return; }
    sheet.classList.remove('mpd-open');
    if (gear) { gear.classList.remove('mpd-open'); }
    if (!silent) { showDataBubble(); }
  }

  function openSheet() {
    if (!sheet) { return; }
    sheet.classList.add('mpd-open');
    sheetHeight = sheet.getBoundingClientRect().height || sheetHeight;
    if (gear) { gear.classList.add('mpd-open'); }
    bubble.classList.remove('mpd-show');
    if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
    releaseExpression();
  }

  function resetPosition() {
    try { window.localStorage.removeItem(POS_KEY); } catch (e) {}
    anchor.style.left = '';
    anchor.style.top = '';
    anchor.style.right = '';
    anchor.style.bottom = '';
    root.classList.remove('mpd-below');
    root.classList.remove('mpd-below-sheet');
    root.classList.remove('mpd-left');
    root.classList.remove('mpd-right');
    updateEdges();
  }

  /**
   * 把挂件的右下角放到指定位置，并保证整个挂件都留在窗口内（出界会被拉回来）。
   * w/h 传的是「打算摆成多大」，不依赖当前布局是否已经刷新。
   */
  function placeAtCorner(right, bottom, w, h) {
    right = clamp(right, EDGE + w, Math.max(EDGE + w, window.innerWidth - EDGE));
    bottom = clamp(bottom, EDGE + h, Math.max(EDGE + h, window.innerHeight - EDGE));
    anchor.style.left = (right - w) + 'px';
    anchor.style.top = (bottom - h) + 'px';
    anchor.style.right = 'auto';
    anchor.style.bottom = 'auto';
    updateEdges();
  }

  /**
   * 位置存的是「右下角」而不是「左上角」：挂件有收起(56px)/展开(124px)两种尺寸，
   * 存角点才不会因为尺寸变化而漂移，也能直接算出当前尺寸下该放哪儿。
   */
  function restorePosition() {
    var pos = null;
    try { pos = JSON.parse(window.localStorage.getItem(POS_KEY) || 'null'); } catch (e) {}
    if (!pos || typeof pos !== 'object') { return; }
    var r = anchor.getBoundingClientRect();
    var right, bottom;
    if (typeof pos.right === 'number' && typeof pos.bottom === 'number' && isFinite(pos.right) && isFinite(pos.bottom)) {
      right = pos.right; bottom = pos.bottom;
    } else if (typeof pos.left === 'number' && typeof pos.top === 'number' && isFinite(pos.left) && isFinite(pos.top)) {
      // 旧格式存的是左上角，按当前尺寸折算成右下角
      right = pos.left + r.width; bottom = pos.top + r.height;
    } else { return; }
    placeAtCorner(right, bottom, r.width, r.height);
  }

  /** 贴着窗口边缘时自动调整气泡/面板的朝向和左右对齐，避免被切掉。 */
  function updateEdges() {
    if (!root || !anchor) { return; }
    var r = anchor.getBoundingClientRect();
    root.classList.toggle('mpd-below', r.top < FLIP_TOP);
    var wb = bubble ? bubble.getBoundingClientRect().width : 0;
    var ws = sheet ? sheet.getBoundingClientRect().width : 0;
    var w = Math.max(wb, ws);
    if (w > 0) {
      // 气泡默认贴锚点右缘向左排；排不下才改成贴左缘向右排，两边都不够宽时维持默认。
      var wantLeft = r.right - w < 0;
      var wantRight = wantLeft && (r.left + w > window.innerWidth);
      root.classList.toggle('mpd-left', wantLeft && !wantRight);
      root.classList.toggle('mpd-right', wantRight);
    }
    // 面板和气泡高度差很多，各自带一套翻转阈值，别让面板被挤出屏幕
    var bh = bubble ? bubble.getBoundingClientRect().height : 0;
    root.classList.toggle('mpd-below', r.top < (bh || 120) + 30);
    // 翻到下面之前得先看下面够不够：只看「上面够不够」会翻到下面去，
    // 结果面板整个掉到窗口外，✕ 和按钮全点不到。改成选空间大的一边，
    // 再按可用空间限高 + 内部滚动，这样挂件放哪都够得着。
    var roomAbove = r.top - 14 - EDGE;
    var roomBelow = window.innerHeight - r.bottom - 14 - EDGE;
    var sheetBelow = roomBelow > roomAbove;
    root.classList.toggle('mpd-below-sheet', sheetBelow);
    if (sheet) { sheet.style.maxHeight = Math.max(140, sheetBelow ? roomBelow : roomAbove) + 'px'; }
  }

  function savePosition() {
    try {
      if (!anchor.style.left) {
        window.localStorage.setItem(POS_KEY, 'null');
        return;
      }
      var r = anchor.getBoundingClientRect();
      window.localStorage.setItem(POS_KEY, JSON.stringify({ right: r.right, bottom: r.bottom }));
    } catch (err) {}
  }

  function build() {
    root = el('div');
    root.id = ROOT_ID;
    root.setAttribute('data-plugin', PLUGIN_ID);

    anchor = el('div', 'mpd-anchor');

    avatar = el('img', 'mpd-avatar');
    avatar.alt = 'Mavis 流量桌宠';
    avatar.title = '点一下看额度 / 拖动可以移到任意角落';
    avatar.draggable = false;
    avatars = HOST.avatars || {};
    if (avatars.normal) { avatar.src = avatars.normal; }
    else if (HOST.avatar) { avatar.src = HOST.avatar; }
    avatar.setAttribute('data-expression', 'normal');
    anchor.appendChild(avatar);

    gear = el('button', 'mpd-gear', '⚙');
    gear.title = '挂件设置';
    gear.setAttribute('aria-label', '挂件设置');
    gear.onclick = function (e) {
      e.stopPropagation();
      // 收起态下面板是 display:none 的，开面板等于「点了没反应」。
      // 这时点齿轮直接当成「展开挂件」。
      if (root.classList.contains('mpd-collapsed')) { expandCollapsed(); return; }
      if (sheet.classList.contains('mpd-open')) { closeSheet(); } else { openSheet(); }
    };
    anchor.appendChild(gear);

    bubble = el('div', 'mpd-bubble');

    // 自有 key 模式的头牌：账号余额（对齐 dsh 的「DeepSeek 余额 ¥xx」）
    balanceBox = el('div', 'mpd-balance');
    var balRow = el('div', 'mpd-row');
    balRow.appendChild(el('span', 'mpd-k', '账号余额'));
    balanceVal = el('span', 'mpd-v mpd-big', '—');
    balRow.appendChild(balanceVal);
    balanceBox.appendChild(balRow);
    var spendRow = el('div', 'mpd-row');
    spendRow.appendChild(el('span', 'mpd-k', '近期消耗'));
    spendVal = el('span', 'mpd-v', '—');
    spendRow.appendChild(spendVal);
    balanceBox.appendChild(spendRow);
    balanceNote = el('div', 'mpd-note', '');
    balanceBox.appendChild(balanceNote);
    bubble.appendChild(balanceBox);

    buildStatus('M 订阅');

    var creditRow = el('div', 'mpd-row');
    creditRow.appendChild(el('span', 'mpd-k', '积分余额'));
    creditVal = el('span', 'mpd-v', '—');
    creditRow.appendChild(creditVal);
    bubble.appendChild(creditRow);
    creditNote = el('div', 'mpd-note', '');
    bubble.appendChild(creditNote);

    meterBox = el('div', 'mpd-meters');
    bubble.appendChild(meterBox);
    buildMeter('5 小时');
    buildMeter('周窗口');
    sayEl = el('div', 'mpd-say', DEFAULT_LINE);
    bubble.appendChild(sayEl);
    // 气泡下方两粒小气泡，斜着指向大头（经典思考气泡尾巴）
    bubble.appendChild(el('i', 'mpd-dot mpd-dot1'));
    bubble.appendChild(el('i', 'mpd-dot mpd-dot2'));
    anchor.appendChild(bubble);

    buildSheet();
    anchor.appendChild(sheet);

    root.appendChild(anchor);
    document.body.appendChild(root);

    applyScale();
    restorePosition();
    if (loadMode() === 'collapsed') {
      var cb = anchor.getBoundingClientRect();
      root.classList.add('mpd-collapsed');
      keepBottomRight(cb, anchor.getBoundingClientRect());
    }
    updateEdges();

    bindEvents();
    startIdleTimer();
  }

  function bindEvents() {
    avatar.addEventListener('mousedown', onDragStart);
    window.addEventListener('mousemove', onDragMove);
    window.addEventListener('mouseup', onDragEnd);
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onDocMouseDown, true);
  }

  function onDragStart(e) {
    if (e.button !== 0) { return; }
    var r = anchor.getBoundingClientRect();
    dragState = {
      startX: e.clientX,
      startY: e.clientY,
      left: r.left,
      top: r.top,
      width: r.width,
      height: r.height,
      moved: false
    };
    avatar.classList.add('mpd-press');
    pressSound();
    e.preventDefault();
  }

  function onDragMove(e) {
    if (!dragState) { return; }
    var dx = e.clientX - dragState.startX;
    var dy = e.clientY - dragState.startY;
    if (!dragState.moved && Math.abs(dx) + Math.abs(dy) < 4) { return; }
    if (!dragState.moved) {
      dragState.moved = true;
      document.body.classList.add('mpd-dragging');
    }
    var maxLeft = Math.max(EDGE, window.innerWidth - dragState.width - EDGE);
    var maxTop = Math.max(EDGE, window.innerHeight - dragState.height - EDGE);
    var left = clamp(dragState.left + dx, EDGE, maxLeft);
    var top = clamp(dragState.top + dy, EDGE, maxTop);
    anchor.style.left = left + 'px';
    anchor.style.top = top + 'px';
    anchor.style.right = 'auto';
    anchor.style.bottom = 'auto';
    updateEdges();
  }

  function onDragEnd() {
    if (!dragState) { return; }
    var moved = dragState.moved;
    dragState = null;
    document.body.classList.remove('mpd-dragging');
    avatar.classList.remove('mpd-press');
    if (moved) {
      savePosition();
      return;
    }
    releaseSound();
    if (root.classList.contains('mpd-collapsed')) {
      expandCollapsed();
      return;
    }
    if (sheet.classList.contains('mpd-open')) {
      closeSheet();
      return;
    }
    // 连击计数：短时间内狂点 >= 5 次走「限流梗」
    var now = Date.now();
    clickStreak = (now - lastClickAt < 1500) ? clickStreak + 1 : 1;
    lastClickAt = now;

    if (bubble && bubble.classList.contains('mpd-show')) {
      // 气泡还开着又点了一下：换句梗，别重复念数据
      if (clickStreak >= MEME_RULES.rageClickThreshold) {
        clickStreak = 0;
        showMemeBubble(['overload_or_rage_click'], BUBBLE_LIFE);
      } else {
        showMemeBubble(['click_meme', 'click_coding', 'click_daily', 'rare_easter_egg'], BUBBLE_LIFE);
      }
      flashExpression('happy', BUBBLE_LIFE);
      return;
    }

    // 第一次点：额度 / 价格 / 订阅气泡
    showDataBubble();
    askRefresh();
    flashExpression('happy', BUBBLE_LIFE);
  }

  function onKeyDown(e) {
    if (e.key === 'Escape' && sheet && sheet.classList.contains('mpd-open')) {
      closeSheet();
    }
  }

  function onDocMouseDown(e) {
    if (!sheet || !sheet.classList.contains('mpd-open')) { return; }
    var t = e.target;
    if (t && t.nodeType === 1) {
      if (sheet.contains(t) || gear.contains(t)) { return; }
    }
    closeSheet();
  }

  function showBubble(ms) {
    if (!bubble) { return; }
    bubble.classList.add('mpd-show');
    if (hideTimer) { clearTimeout(hideTimer); }
    // 气泡只在有交互时出现，过一会儿自动收起
    hideTimer = setTimeout(function () {
      // 只摘 mpd-show；形态留到下次打开时再切。顺手摘 mpd-meme 会在淡出的那 180ms 里
      // 把数据行闪出来 —— 梗气泡消失时闪一下订阅卡就是这么来的。
      bubble.classList.remove('mpd-show');
      releaseExpression();   // 气泡收了，脸也跟着回常态，两边同进同退
    }, ms || BUBBLE_LIFE);
  }

  /** 自有 key 模式下把行标题改成「M Plan …」，让人知道这只是参考值。 */
  function updateLabels() {
    var own = !!(data && data.ownKey);
    if (meter[0]) { meter[0].key.textContent = own ? 'M Plan 5 小时' : '5 小时'; }
    if (meter[1]) { meter[1].key.textContent = own ? 'M Plan 周窗口' : '周窗口'; }
  }

  function renderBalance() {
    if (!balanceVal) { return; }
    var bal = (data && data.balance) || null;
    var money = function (v) { return Number(v || 0).toFixed(2); };
    if (!bal || !bal.ok) {
      balanceVal.textContent = '查不到';
      balanceVal.className = 'mpd-v mpd-big';
      if (spendVal) { spendVal.textContent = '—'; }
      if (balanceNote) { balanceNote.textContent = (bal && bal.reason) ? bal.reason : '余额接口不可用'; }
      return;
    }
    balanceVal.textContent = '¥' + money(bal.available);
    var tone = bal.available <= 5 ? 'mpd-bad' : (bal.available <= 20 ? 'mpd-warn' : 'mpd-good');
    balanceVal.className = 'mpd-v mpd-big ' + tone;
    if (balanceNote) {
      balanceNote.textContent = '现金 ¥' + money(bal.cash) + ' · 券 ¥' + money(bal.voucher) + ' · 授信 ¥' + money(bal.credit);
    }
    // 开放平台没有「今日已用 ¥」这种口径，只能拿两次余额差值算近期消耗
    if (bal.at && bal.at !== lastBalanceAt) {
      var prev = loadLastBalance();
      spend = null;
      if (prev && prev.at && bal.at - prev.at >= 60000) {
        var hours = (bal.at - prev.at) / 3600000;
        var delta = Math.max(0, prev.available - bal.available);
        spend = { delta: delta, hours: hours, perHour: hours > 0 ? delta / hours : 0 };
      }
      lastBalanceAt = bal.at;
      saveLastBalance({ available: bal.available, at: bal.at });

      // 当日累计花销：拿当天第一次记下的余额当基准，之后按差额累加
      var today = new Date().toLocaleDateString('zh-CN');
      if (!spendBase || spendBase.day !== today) {
        spendBase = { available: bal.available, at: bal.at, day: today };
        spendTotal = 0;
        spendAlerted = 0;
        saveSpendBase(spendBase);
        saveSpendAlert(0);
      } else {
        spendTotal = Math.max(0, spendBase.available - bal.available);
      }
      // 每跨过 ¥5 的整数倍报一次信（同一天同一档只报一次）
      if (spendTotal >= SPEND_ALERT_AT &&
          Math.floor(spendTotal / SPEND_ALERT_AT) > Math.floor(spendAlerted / SPEND_ALERT_AT)) {
        spendAlerted = spendTotal;
        saveSpendAlert(spendAlerted);
        sayBalance = bal.available;      // 别让后面的数据台词把告警这句盖掉
        showSpendAlert(spendTotal);
      }
    }
    // 台词里写着的余额数字得跟着实时余额一起变
    if (bubbleMode === 'data' && sayEl && sayBalance !== null && sayBalance !== bal.available) {
      sayEl.textContent = pickLine();
    }
    if (spendVal) {
      if (spend && spend.perHour > 0) {
        spendVal.textContent = '¥' + money(spend.delta) + '（¥' + money(spend.perHour) + '/时）';
      } else {
        spendVal.textContent = '—';
      }
    }
  }

  function render() {
    var plan = (data && data.plan) || {};
    var own = !!(data && data.ownKey);
    if (root) { root.classList.toggle('mpd-own-key', own); }
    renderBalance();
    if (!expressionTimer) { applyExpressionByState(); }
    if (routeVal) {
      if (!data || !data.ok) {
        routeVal.textContent = '—';
      } else {
        var via = own ? '自有 API Key' : '托管 M Plan';
        if (own && data.provider) { via = via + '（' + data.provider + '）'; }
        var when = '';
        if (data.updatedAt) {
          var age = Math.max(0, Math.round((Date.now() - Date.parse(data.updatedAt)) / 1000));
          when = age < 10 ? ' · 刚刚刷新' : (' · ' + Math.round(age / 60) + ' 分钟前刷新');
        }
        routeVal.textContent = via + when;
      }
      if (routeNote) {
        if (data.defaultModel && data.model && data.defaultModel !== data.model) {
          routeNote.textContent = '默认模型还是 ' + data.defaultModel + '，新会话可能走别的线路';
        } else {
          routeNote.textContent = '';
        }
      }
    }
    if (statusVal) {
      if (!data || !data.ok) {
        statusVal.textContent = '未知';
        statusVal.className = 'mpd-v';
      } else if (plan.status === 'exhausted') {
        // 周额度用尽但积分兜底开着 = 还能跑，别标成致命错误
        statusVal.textContent = plan.hasFallback ? '用尽·积分续跑' : '已用尽';
        statusVal.className = plan.hasFallback ? 'mpd-v mpd-warn' : 'mpd-v mpd-bad';
      } else if (plan.status === 'unknown') {
        statusVal.textContent = '未知';
        statusVal.className = 'mpd-v';
      } else {
        statusVal.textContent = '正常';
        statusVal.className = 'mpd-v mpd-good';
      }
    }
    if (creditVal) {
      if (!data || !data.ok || plan.credits === null || plan.credits === undefined) {
        creditVal.textContent = '—';
        creditVal.className = 'mpd-v';
      } else {
        var used = plan.creditsUsed ? (' / ' + plan.creditsUsed + ' 已用') : '';
        creditVal.textContent = plan.credits + ' 点' + used;
        creditVal.className = 'mpd-v ' + (plan.credits > 0 ? 'mpd-good' : 'mpd-bad');
      }
    }
    if (creditNote) {
      if (data && data.ok && plan.credits > 0 && plan.creditExpiresAt) {
        var cover = plan.creditCovering ? ' · 额度用尽后正自动扣它' : '';
        creditNote.textContent = '积分有效期至 ' + new Date(plan.creditExpiresAt).toLocaleDateString('zh-CN') + cover;
      } else {
        creditNote.textContent = '';
      }
    }
    if (!data || !data.ok) {
      if (meter[0]) { meter[0].val.textContent = '不可用'; }
      if (meter[1]) { meter[1].val.textContent = '不可用'; }
      if (sayEl && data && data.error) { sayEl.textContent = data.error; }
      return;
    }
    var items = [data.interval, data.weekly];
    for (var i = 0; i < meter.length && i < items.length; i++) {
      var src = items[i] || {};
      var used = pct(src.used);
      meter[i].val.textContent = used + '%';
      meter[i].fill.style.width = used + '%';
      var danger = used >= 90 && !(data && data.ownKey);
      meter[i].fill.className = danger ? 'mpd-danger' : (used >= settings.alertAt ? 'mpd-warn' : '');
    }
  }

  window.__mavisPluginDock = {
    receive: function (payload) {
      var prevRoute = lastRoute;
      data = payload;
      lastRoute = payload && (payload.route || (payload.ownKey ? 'own-key' : 'managed'));
      updateLabels();
      render();
      // 切换走法（订阅 ↔ 自有 key）时台词池也跟着换了，要立刻换成对应那句
      if (!sayEl || sayEl.textContent === DEFAULT_LINE || prevRoute !== lastRoute) {
        lineIndex = 0;
        sayEl.textContent = pickLine();
      }
    },
    pull: function () {
      var out = { actions: pending, settings: settings };
      pending = [];
      try { return JSON.stringify(out); } catch (e) { return '{}'; }
    }
  };

  if (document.body) { build(); } else { document.addEventListener('DOMContentLoaded', build); }
})();
