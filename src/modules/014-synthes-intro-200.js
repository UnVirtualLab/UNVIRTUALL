
/* ═══════════════════════════════════════════════════════════════════════════
   SYNTHES INTRO · СЛОЙ 2.0.0 «BIRTH OF SYNTHES»
   Фирменная интро-анимация запуска. Аддитивный слой: снимает штатный #splash
   и рисует собственную сцену, после чего отдаёт управление интерфейсу.

   Сценарий (решение Андрея: механика варианта 03, композиция варианта 02):
     0.00–1.90  пять удалённых узлов MEMORY · TOOLS · SKILLS · MODELS · DEVICES
     1.90–2.80  потоки данных сходятся в центр, столкновение, вспышка
     2.80–3.90  из вспышки разворачивается тонкое кольцо, вертикальный скан
     3.90–5.40  SYNTHES / ONE внутри кольца · ONE HUMAN · ONE INTELLIGENCE
     5.40–6.20  кольцо сжимается в позицию аватара, сцена гаснет

   Режимы: SYNTHES_INTRO.set('full'|'short'|'off')      хранится в sx_intro_v2
   Пропуск: тап, клик, пробел, Escape.
   Диагностика: SYNTHES_INTRO.selftest()   Откат: SYNTHES_INTRO.off()
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.SYNTHES_INTRO) return;

  var V = '2.0.0', KEY = 'sx_intro_v2';
  var S = (window.LS && typeof LS.get === 'function') ? LS : {
    get: function (k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    persistent: function () { return false; }
  };

  var cfg = (function () {
    var d = { mode: 'full', sound: false, seen: 0 };
    var v = S.get(KEY);
    if (v && typeof v === 'object') { for (var k in d) if (v[k] !== undefined) d[k] = v[k]; }
    return d;
  })();
  function saveCfg() { S.set(KEY, cfg); }

  var reduced = false;
  try { reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) {}

  /* длительности фаз, мс */
  var T = { nodes: 1900, merge: 900, ring: 1100, title: 1500, morph: 800 };
  var TOTAL = T.nodes + T.merge + T.ring + T.title + T.morph;      /* 6200 */
  if (cfg.mode === 'short') { T = { nodes: 700, merge: 450, ring: 550, title: 900, morph: 500 }; TOTAL = 3100; }

  var STREAMS = [
    { k: 'MEMORY',  c: '#5aa0ff' },
    { k: 'TOOLS',   c: '#2f6bff' },
    { k: 'SKILLS',  c: '#c9d3e0' },
    { k: 'MODELS',  c: '#3b7bff' },
    { k: 'DEVICES', c: '#e8eef7' }
  ];

  var state = { running: false, t0: 0, raf: 0, root: null, cv: null, ctx: null,
                w: 0, h: 0, dpr: 1, parts: [], flash: 0, done: false, watchdog: 0 };

  /* ── стили сцены ─────────────────────────────────────────────────────── */
  var CSS = [
    '#sx-intro{position:fixed;inset:0;z-index:100000;background:radial-gradient(ellipse at 50% 42%,#0b2255 0%,#051030 52%,#02061a 100%);overflow:hidden;',
    '  display:flex;align-items:center;justify-content:center;',
    '  transition:opacity .55s ease,transform .55s ease;touch-action:none}',
    '#sx-intro.sx-out{opacity:0;transform:scale(1.08);pointer-events:none}',
    '#sx-intro canvas{position:absolute;inset:0;width:100%;height:100%}',
    '#sx-intro .sx-type{position:relative;z-index:3;text-align:center;pointer-events:none;',
    '  width:100%;padding:0 22px}',
    '#sx-intro .sx-present{font-family:var(--mono,monospace);font-size:10px;letter-spacing:6px;',
    '  color:rgba(255,255,255,.42);opacity:0;transition:opacity .7s ease}',
    '#sx-intro .sx-word{font-family:var(--orb,sans-serif);font-weight:900;',
    '  font-size:clamp(34px,13vw,74px);letter-spacing:.16em;color:#e8eef7;line-height:1;',
    '  opacity:0;transform:translateY(14px);transition:opacity .8s ease,transform .8s cubic-bezier(.2,.8,.25,1);',
    '  text-shadow:0 0 30px rgba(47,107,255,.55),0 0 70px rgba(201,211,224,.22)}',
    '#sx-intro .sx-one{font-family:var(--orb,sans-serif);font-weight:400;',
    '  font-size:clamp(15px,5.2vw,26px);letter-spacing:.62em;color:#5aa0ff;margin-top:10px;',
    '  opacity:0;transform:scale(.86);transition:opacity .7s ease .12s,transform .7s ease .12s}',
    '#sx-intro .sx-claim{font-family:var(--mono,monospace);font-size:10px;letter-spacing:3.4px;',
    '  color:rgba(255,255,255,.5);margin-top:18px;opacity:0;transition:opacity .7s ease .3s}',
    '#sx-intro .sx-by{font-family:var(--mono,monospace);font-size:9px;letter-spacing:4px;',
    '  color:rgba(255,255,255,.3);margin-top:9px;opacity:0;transition:opacity .7s ease .42s}',
    '#sx-intro .sx-linked{position:absolute;left:0;right:0;bottom:calc(30px + env(safe-area-inset-bottom,0px));',
    '  z-index:3;text-align:center;font-family:var(--mono,monospace);font-size:9px;letter-spacing:3.2px;',
    '  color:rgba(201,211,224,.62);opacity:0;transition:opacity .5s ease}',
    '#sx-intro .sx-skip{position:absolute;right:calc(14px + env(safe-area-inset-right,0px));',
    '  top:calc(14px + env(safe-area-inset-top,0px));z-index:4;font-family:var(--mono,monospace);',
    '  font-size:9px;letter-spacing:2.4px;color:rgba(255,255,255,.26);background:none;border:0;',
    '  padding:10px 12px;min-height:40px;opacity:0;transition:opacity .5s ease;cursor:pointer}',
    '#sx-intro .sx-skip:focus-visible{outline:1px solid rgba(90,160,255,.6);color:#5aa0ff}',
    '#sx-intro.sx-show-present .sx-present{opacity:1}',
    '#sx-intro.sx-show-title .sx-word{opacity:1;transform:none}',
    '#sx-intro.sx-show-title .sx-one{opacity:1;transform:none}',
    '#sx-intro.sx-show-title .sx-claim{opacity:1}',
    '#sx-intro.sx-show-title .sx-linked{opacity:1}',
    '#sx-intro.sx-ready .sx-skip{opacity:1}',
    '@media(prefers-reduced-motion:reduce){#sx-intro *{transition-duration:.01ms!important}}'
  ].join('');

  function injectCss() {
    if (document.getElementById('sx-intro-css')) return;
    var s = document.createElement('style');
    s.id = 'sx-intro-css'; s.textContent = CSS;
    (document.head || document.documentElement).appendChild(s);
  }

  /* ── разметка сцены ──────────────────────────────────────────────────── */
  function build() {
    var r = document.createElement('div');
    r.id = 'sx-intro';
    r.setAttribute('role', 'img');
    r.setAttribute('aria-label', 'Unvirtuall · Sintes Core 0.1.0');
    r.innerHTML =
      '<canvas id="sx-intro-cv"></canvas>' +
      '<div class="sx-type">' +
        '<div class="sx-present">UNVIRTUALL PRESENTS</div>' +
        '<div class="sx-word">SYNTHES</div>' +
        '<div class="sx-one">COR</div>' +
        '<div class="sx-claim">ONE HUMAN &middot; ONE INTELLIGENCE</div>' +
      '</div>' +
      '<div class="sx-linked">IDENTITY LINKED</div>' +
      '<button type="button" class="sx-skip" aria-label="Skip intro">SKIP</button>';
    return r;
  }

  /* ── геометрия ───────────────────────────────────────────────────────── */
  function resize() {
    if (!state.cv) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = state.root.clientWidth || window.innerWidth;
    var h = state.root.clientHeight || window.innerHeight;
    state.w = w; state.h = h; state.dpr = dpr;
    state.cv.width = Math.round(w * dpr);
    state.cv.height = Math.round(h * dpr);
    state.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function seedParticles() {
    var cx = state.w / 2, cy = state.h / 2;
    var R = Math.min(state.w, state.h) * 0.42;
    state.parts = [];
    /* пять узлов, равномерно по окружности, старт сверху */
    for (var i = 0; i < STREAMS.length; i++) {
      var a = -Math.PI / 2 + i * (Math.PI * 2 / STREAMS.length);
      var nx = cx + Math.cos(a) * R, ny = cy + Math.sin(a) * R;
      var pc = (cfg.mode === 'short') ? 5 : 9;
      for (var j = 0; j < pc; j++) {
        state.parts.push({
          s: i, x: nx, y: ny, nx: nx, ny: ny,
          off: j / pc, sp: 0.55 + Math.random() * 0.5,
          jx: (Math.random() - 0.5) * 26, jy: (Math.random() - 0.5) * 26
        });
      }
    }
  }

  /* ── отрисовка ───────────────────────────────────────────────────────── */
  function paint(now) {
    var ctx = state.ctx, w = state.w, h = state.h;
    var el = now - state.t0;
    var cx = w / 2, cy = h / 2;
    var R = Math.min(w, h) * 0.42;
    var ringR = Math.min(w, h) * 0.40;

    ctx.clearRect(0, 0, w, h);
    /* фон — CSS-градиент, холст прозрачный */

    /* фаза 1: узлы и подписи */
    var p1 = clamp(el / T.nodes);
    if (p1 > 0) {
      for (var i = 0; i < STREAMS.length; i++) {
        var stagger = i * 0.12;
        var a0 = clamp((p1 - stagger) / (1 - stagger || 1));
        if (a0 <= 0) continue;
        var ang = -Math.PI / 2 + i * (Math.PI * 2 / STREAMS.length);
        var nx = cx + Math.cos(ang) * R, ny = cy + Math.sin(ang) * R;
        var col = STREAMS[i].c;

        /* узел */
        ctx.globalAlpha = a0;
        ctx.beginPath(); ctx.arc(nx, ny, 2.6 + a0 * 1.6, 0, 6.2832);
        ctx.fillStyle = col; ctx.fill();
        ctx.beginPath(); ctx.arc(nx, ny, 10 + a0 * 12, 0, 6.2832);
        ctx.strokeStyle = hexa(col, 0.10 * a0); ctx.lineWidth = 1; ctx.stroke();

        /* связь к центру появляется во второй половине фазы */
        var link = clamp((p1 - 0.45 - stagger * 0.4) / 0.55);
        if (link > 0) {
          ctx.beginPath();
          ctx.moveTo(nx, ny);
          ctx.lineTo(nx + (cx - nx) * link, ny + (cy - ny) * link);
          ctx.strokeStyle = hexa(col, 0.24 * link);
          ctx.lineWidth = 0.9; ctx.stroke();
        }

        /* подпись потока */
        if (a0 > 0.25) {
          ctx.globalAlpha = Math.min(1, (a0 - 0.25) / 0.45) * (1 - clamp((el - T.nodes) / 420));
          ctx.font = '9px ' + (getCss('--mono') || 'monospace');
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillStyle = hexa(col, 0.85);
          var ty = ny + (Math.sin(ang) >= 0 ? 26 : -24);
          ctx.fillText(spaced(STREAMS[i].k), nx, ty);
        }
      }
      ctx.globalAlpha = 1;
    }

    /* фаза 2: частицы данных летят к центру */
    var mStart = T.nodes * 0.55;
    var p2 = clamp((el - mStart) / (T.nodes * 0.45 + T.merge));
    if (p2 > 0 && p2 < 1.02) {
      for (var k = 0; k < state.parts.length; k++) {
        var pt = state.parts[k];
        var t = clamp((p2 * pt.sp + pt.off) % 1.0);
        var e = t * t;                                  /* ускорение к центру */
        var px = pt.nx + (cx - pt.nx) * e + pt.jx * (1 - e);
        var py = pt.ny + (cy - pt.ny) * e + pt.jy * (1 - e);
        ctx.beginPath(); ctx.arc(px, py, 1.5, 0, 6.2832);
        ctx.fillStyle = hexa(STREAMS[pt.s].c, 0.55 * (1 - e * 0.5));
        ctx.fill();
      }
    }

    /* столкновение: вспышка */
    var fStart = T.nodes + T.merge * 0.62;
    var flash = clamp(1 - Math.abs(el - fStart) / 320);
    if (flash > 0) {
      var g = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.75);
      g.addColorStop(0, hexa('#ffffff', 0.85 * flash));
      g.addColorStop(0.18, hexa('#2f6bff', 0.35 * flash));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }

    /* фаза 3: кольцо идентичности + вертикальный скан */
    var rStart = T.nodes + T.merge;
    var p3 = clamp((el - rStart) / T.ring);
    var morphStart = TOTAL - T.morph;
    var p5 = clamp((el - morphStart) / T.morph);
    if (p3 > 0) {
      var grow = ease(p3);
      var rr = ringR * (0.22 + 0.78 * grow);
      if (p5 > 0) rr = rr * (1 - 0.72 * ease(p5));     /* морф в аватар */

      ctx.save();
      ctx.translate(cx, cy);
      ctx.beginPath(); ctx.arc(0, 0, rr, 0, 6.2832);
      ctx.strokeStyle = hexa('#ffffff', 0.16 + 0.24 * grow);
      ctx.lineWidth = 1.1; ctx.stroke();

      /* внутренний контур ядра */
      ctx.beginPath(); ctx.arc(0, 0, rr * 0.78, 0, 6.2832);
      ctx.strokeStyle = hexa('#5aa0ff', 0.10 + 0.16 * grow);
      ctx.lineWidth = 0.8; ctx.stroke();

      /* дуга-индикатор */
      var sweep = (el / 1400) % (Math.PI * 2);
      ctx.beginPath(); ctx.arc(0, 0, rr, sweep, sweep + 0.7);
      ctx.strokeStyle = hexa('#2f6bff', 0.7 * grow); ctx.lineWidth = 2; ctx.stroke();
      ctx.restore();

      /* цифровой силуэт: сетка внутри кольца, проявляется лучом */
      var scan = clamp((el - rStart - T.ring * 0.35) / (T.ring * 0.85));
      if (scan > 0 && p5 < 0.6) {
        var top = cy - rr, bot = cy + rr, line = top + (bot - top) * scan;
        ctx.save();
        ctx.beginPath(); ctx.arc(cx, cy, rr * 0.95, 0, 6.2832); ctx.clip();
        for (var yy = top; yy < line; yy += 5) {
          var d = 1 - Math.abs(yy - cy) / rr;
          ctx.beginPath(); ctx.moveTo(cx - rr * d, yy); ctx.lineTo(cx + rr * d, yy);
          ctx.strokeStyle = hexa('#5aa0ff', 0.05 + 0.05 * d);
          ctx.lineWidth = 1; ctx.stroke();
        }
        if (scan < 1) {
          ctx.beginPath(); ctx.moveTo(cx - rr, line); ctx.lineTo(cx + rr, line);
          ctx.strokeStyle = hexa('#ffffff', 0.5); ctx.lineWidth = 1.4; ctx.stroke();
        }
        ctx.restore();
      }
    }

    return el;
  }

  /* ── помощники ───────────────────────────────────────────────────────── */
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function ease(t) { return 1 - Math.pow(1 - t, 3); }
  function spaced(s) { return s.split('').join(' '); }
  function hexa(hex, a) {
    if (hex.charAt(0) !== '#') return hex;
    var h = hex.slice(1);
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  function getCss(name) {
    try { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }
    catch (e) { return ''; }
  }

  /* ── цикл ────────────────────────────────────────────────────────────── */
  function frame(now) {
    state.raf = 0;
    if (!state.running) return;
    var el;
    try { el = paint(now); } catch (e) { console.warn('[SX INTRO] paint', e && e.message); el = TOTAL; }

    var r = state.root;
    if (el > 260) r.classList.add('sx-show-present');
    if (el > T.nodes + T.merge + T.ring * 0.55) {
      r.classList.remove('sx-show-present');
      r.classList.add('sx-show-title');
    }
    if (el >= TOTAL) { finish('timeline'); return; }
    state.raf = requestAnimationFrame(frame);
  }

  /* ── завершение ──────────────────────────────────────────────────────── */
  function finish(reason) {
    if (state.done) return;
    state.done = true; state.running = false;
    if (state.raf) cancelAnimationFrame(state.raf);
    clearTimeout(state.watchdog);
    window.removeEventListener('resize', resize);
    document.removeEventListener('keydown', onKey, true);

    var r = state.root;
    if (r) {
      r.classList.add('sx-out');
      setTimeout(function () { if (r.parentNode) r.parentNode.removeChild(r); }, 600);
    }
    window.__SYNTHES_INTRO_ACTIVE = false;
    cfg.seen = (cfg.seen || 0) + 1; saveCfg();
    try { window.dispatchEvent(new CustomEvent('synthes:intro-done', { detail: { reason: reason, ms: TOTAL } })); }
    catch (e) {}
    console.log('%c[SYNTHES INTRO ' + V + '] ' + reason, 'color:#5aa0ff');
  }

  function onKey(e) {
    if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') { finish('skip:key'); }
  }

  /* ── статический экран для reduced-motion ────────────────────────────── */
  function still() {
    var r = build();
    document.body.appendChild(r);
    state.root = r; state.done = false;
    r.classList.add('sx-show-title', 'sx-ready');
    var cv = r.querySelector('#sx-intro-cv');
    if (cv && cv.getContext) {
      state.cv = cv; state.ctx = cv.getContext('2d');
      resize();
      try {
        var ctx = state.ctx, cx = state.w / 2, cy = state.h / 2;
        var rr = Math.min(state.w, state.h) * 0.40;
        ctx.clearRect(0, 0, state.w, state.h);
        ctx.beginPath(); ctx.arc(cx, cy, rr, 0, 6.2832);
        ctx.strokeStyle = 'rgba(255,255,255,.32)'; ctx.lineWidth = 1.1; ctx.stroke();
      } catch (e) {}
    }
    r.querySelector('.sx-skip').addEventListener('click', function () { finish('skip:button'); });
    state.watchdog = setTimeout(function () { finish('reduced-motion'); }, 1400);
  }

  /* ── запуск ──────────────────────────────────────────────────────────── */
  function run(force) {
    if (state.running || state.done) return false;
    if (cfg.mode === 'off' && !force) { dropSplash(); return false; }

    injectCss();
    dropSplash();
    window.__SYNTHES_INTRO_ACTIVE = true;
    try { clearTimeout(window.__SYNTHES_SPLASH_GUARD); } catch (e) {}

    if (reduced && !force) { still(); return true; }

    var r = build();
    document.body.appendChild(r);
    state.root = r;
    state.cv = r.querySelector('#sx-intro-cv');
    if (!state.cv || !state.cv.getContext) { finish('no-canvas'); return false; }
    state.ctx = state.cv.getContext('2d');
    if (!state.ctx) { finish('no-2d'); return false; }

    resize(); seedParticles();
    window.addEventListener('resize', resize);
    document.addEventListener('keydown', onKey, true);
    r.addEventListener('pointerdown', function (e) {
      if (e.target && e.target.className === 'sx-skip') return;
      finish('skip:tap');
    });
    r.querySelector('.sx-skip').addEventListener('click', function (e) {
      e.stopPropagation(); finish('skip:button');
    });
    setTimeout(function () { if (state.root) state.root.classList.add('sx-ready'); }, 900);

    /* страховка: сцена уходит, даже если кадры встали */
    state.watchdog = setTimeout(function () { finish('watchdog'); }, TOTAL + 2500);

    state.running = true; state.done = false;
    state.t0 = (window.performance && performance.now) ? performance.now() : Date.now();
    state.raf = requestAnimationFrame(frame);
    return true;
  }

  function dropSplash() {
    var s = document.getElementById('splash');
    if (!s) return;
    s.classList.add('out');
    setTimeout(function () { if (s.parentNode) s.parentNode.removeChild(s); }, 400);
  }

  function off() {
    finish('off');
    var css = document.getElementById('sx-intro-css');
    if (css && css.parentNode) css.parentNode.removeChild(css);
    delete window.SYNTHES_INTRO;
  }

  function selftest() {
    var rows = [], ok = true;
    function t(name, cond, note) { rows.push({ test: name, ok: !!cond, note: note || '' }); if (!cond) ok = false; }
    t('canvas 2d', !!(document.createElement('canvas').getContext && document.createElement('canvas').getContext('2d')));
    t('режим сохранён', ['full', 'short', 'off'].indexOf(cfg.mode) >= 0, 'режим: ' + cfg.mode);
    t('таймлайн', TOTAL > 0 && TOTAL < 12000, TOTAL + ' мс');
    t('потоков', STREAMS.length === 5, STREAMS.map(function (x) { return x.k; }).join(','));
    t('стиль внедрён', !!document.getElementById('sx-intro-css'));
    t('снятие гарантировано', !document.getElementById('sx-intro') || state.done || !!state.watchdog,
      state.done ? 'сцена завершена' : (document.getElementById('sx-intro') ? 'идёт, сторож взведён' : 'сцены нет'));
    t('штатный сплэш снят', !document.getElementById('splash'));
    t('reduced-motion учтён', typeof reduced === 'boolean', reduced ? 'включён' : 'выключен');
    if (console.table) console.table(rows);
    return { ok: ok, rows: rows, version: V, total: TOTAL };
  }

  window.SYNTHES_INTRO = {
    V: V, run: run, off: off, selftest: selftest,
    replay: function () { state.done = false; state.running = false; return run(true); },
    set: function (m) {
      if (['full', 'short', 'off'].indexOf(m) < 0) return false;
      cfg.mode = m; saveCfg();
      T = m === 'short'
        ? { nodes: 700, merge: 450, ring: 550, title: 900, morph: 500 }
        : { nodes: 1900, merge: 900, ring: 1100, title: 1500, morph: 800 };
      TOTAL = T.nodes + T.merge + T.ring + T.title + T.morph;
      return true;
    },
    mode: function () { return cfg.mode; },
    cfg: cfg
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { run(false); }, { once: true });
  } else { run(false); }
})();

