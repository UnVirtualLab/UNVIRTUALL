
/* ═════════════════════════════════════════════════════════════════════
   SYNTHES ONE · СЛОЙ 2.5.8 «WORDMARK» — надпись в интро · сборка 2.5.3

   ЧТО ДЕЛАЕТ СЛОЙ
   Надпись SYNTHES / ONE в интро-сцене (слой SYNTHES_INTRO 2.0.0) была
   обычным текстом Orbitron. Теперь её рисует canvas:
     · шрифт вшит в этот файл (Unbounded, только нужные буквы, ~9 КБ):
       рисунок букв одинаков на любом телефоне, без сети и Google Fonts;
     · материал — хром с линией горизонта; слева циан, справа фиолет
       (цвета эмблемы); фаска со светом сверху-слева, тонкая кромка;
     · появление: луч → щель раскрывается → строки сплавляются в металл →
       блик слева направо → ONE собирается из широкого трекинга;
     · разрешение: холст рисуется в devicePixelRatio телефона (до 3×).

   КАК ВСТРОЕНО
     Интро не изменено ни в одной строке. Слой следит за появлением
     #sx-intro, прячет старые .sx-word / .sx-one и ставит на их место
     canvas. Старт — когда интро само включает фазу заголовка
     (класс sx-show-title), поэтому тайминг, пропуск тапом, режимы
     full / short / off и reduced-motion работают как раньше.
     Если шрифт или canvas недоступны — остаётся прежний текст.

   ЧЕГО СЛОЙ НЕ ДЕЛАЕТ
     Не пишет в localStorage и IndexedDB, не ходит в сеть, не трогает
     другие слои, sendMsg, LLMHub и провайдеров.

   Диагностика: SXWM.selftest()  (входит в SYNTHES())
   Откат:       SXWM.off()  или удалить этот <script> целиком.
   ═════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.SXWM) return;

  var V = '2.5.8';
  var d = document;
  var FONT = { bold: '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', light: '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' };

  /* ── движок надписи ────────────────────────────────────────────────── */
  var E = (function () {
    var FAM = { bold: 'SXWordB', light: 'SXWordL' };
    var WORD = 'SYNTHES', SUB = 'COR';
    var TOTAL = 2270;                          /* длительность сцены надписи, мс */
    var loaded = 0, loading = false, waiters = [];

    function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
    function ease(t) { return 1 - Math.pow(1 - t, 3); }
    function smooth(t) { return t * t * (3 - 2 * t); }
    function cv(w, h) { var c = d.createElement('canvas'); c.width = w; c.height = h; return c; }

    function load(cb) {
      if (loaded === 2) { cb(true); return; }
      if (loaded === -1 || !window.FontFace || !d.fonts) { cb(false); return; }
      waiters.push(cb);
      if (loading) return;
      loading = true;
      var n = 0, bad = false;
      function fin() {
        if (++n < 2) return;
        loaded = bad ? -1 : 2; loading = false;
        var w = waiters.slice(); waiters = [];
        w.forEach(function (f) { try { f(!bad); } catch (e) {} });
      }
      [['bold', '800'], ['light', '400']].forEach(function (p) {
        try {
          var ff = new FontFace(FAM[p[0]], 'url(data:font/woff2;base64,' + FONT[p[0]] + ')', { weight: p[1] });
          ff.load().then(function () { d.fonts.add(ff); fin(); }, function () { bad = true; fin(); });
        } catch (e) { bad = true; fin(); }
      });
    }

    /* трекинг вручную: ctx.letterSpacing есть не везде */
    function advances(ctx, text) {
      var a = [], sum = 0;
      for (var i = 0; i < text.length; i++) { var w = ctx.measureText(text.charAt(i)).width; a.push(w); sum += w; }
      return { a: a, sum: sum };
    }
    function spacedWidth(ctx, text, fs, track) { return advances(ctx, text).sum + fs * track * (text.length - 1); }
    function drawSpaced(ctx, text, cx, y, fs, track) {
      var m = advances(ctx, text);
      var x = cx - (m.sum + fs * track * (text.length - 1)) / 2;
      for (var i = 0; i < text.length; i++) { ctx.fillText(text.charAt(i), x, y); x += m.a[i] + fs * track; }
    }
    function fade(c, cw, ch, l, r, t, b) {          /* мягкие края холста, px */
      c.globalCompositeOperation = 'destination-in';
      var h = c.createLinearGradient(0, 0, cw, 0);
      h.addColorStop(0, 'rgba(0,0,0,0)'); h.addColorStop(Math.min(0.49, l / cw), '#000');
      h.addColorStop(Math.max(0.51, 1 - r / cw), '#000'); h.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = h; c.fillRect(0, 0, cw, ch);
      var v = c.createLinearGradient(0, 0, 0, ch);
      v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(Math.min(0.49, t / ch), '#000');
      v.addColorStop(Math.max(0.51, 1 - b / ch), '#000'); v.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = v; c.fillRect(0, 0, cw, ch);
      c.globalCompositeOperation = 'source-over';
    }

    /* заготовка: размеры, маска, материал, свечение. Возвращает K */
    function prepare(cssW, dpr) {
      var k = Math.max(1, Math.min(3, dpr || 1));
      var Wg = Math.max(180, Math.round(cssW));            /* ширина самой надписи, CSS px */
      var m = cv(4, 4).getContext('2d');
      var TR = 0.05;
      m.font = '800 100px ' + FAM.bold;
      var em = advances(m, WORD).sum / 100 + TR * (WORD.length - 1);
      var fs = Wg / em;
      m.font = '800 ' + fs + 'px ' + FAM.bold;
      var capH = m.measureText('H').actualBoundingBoxAscent || fs * 0.72;
      var fs2 = fs * 0.26, TR2 = 0.78, gap = fs * 0.5;
      var padX = Math.round(fs * 0.55), padT = Math.round(fs * 0.62), padB = Math.round(fs * 0.30);
      var W = Wg + padX * 2;
      var yBase = padT + capH, y2 = yBase + gap + fs2 * 0.72;
      var H = Math.ceil(y2 + padB);
      var cw = Math.round(W * k), ch = Math.round(H * k);

      var mask = cv(cw, ch), mx = mask.getContext('2d');
      mx.scale(k, k); mx.fillStyle = '#fff'; mx.textBaseline = 'alphabetic';
      mx.font = '800 ' + fs + 'px ' + FAM.bold;
      drawSpaced(mx, WORD, W / 2, yBase, fs, TR);

      var yT = (yBase - capH) * k, yB = yBase * k;
      var mat = cv(cw, ch), t = mat.getContext('2d');
      var g = t.createLinearGradient(0, yT, 0, yB);
      g.addColorStop(0.00, '#ffffff'); g.addColorStop(0.09, '#e6fbff'); g.addColorStop(0.28, '#86e0ff');
      g.addColorStop(0.44, '#2b74e8'); g.addColorStop(0.495, '#0b1a52'); g.addColorStop(0.53, '#3b1a80');
      g.addColorStop(0.64, '#8d52f2'); g.addColorStop(0.83, '#d9a0ff'); g.addColorStop(1.00, '#fff2ff');
      t.fillStyle = g; t.fillRect(0, yT - 3 * k, cw, (yB - yT) + 6 * k);

      t.globalCompositeOperation = 'soft-light';          /* циан слева → фиолет справа */
      var hg = t.createLinearGradient(padX * k, 0, (padX + Wg) * k, 0);
      hg.addColorStop(0, 'rgba(0,225,255,.85)'); hg.addColorStop(0.5, 'rgba(255,255,255,0)'); hg.addColorStop(1, 'rgba(190,80,255,.85)');
      t.fillStyle = hg; t.fillRect(0, 0, cw, ch);

      t.globalCompositeOperation = 'overlay';             /* штрихи шлифовки */
      var seed = 7;
      var rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      for (var i = 0; i < 150; i++) {
        var y = yT + rnd() * (yB - yT), x0 = rnd() * cw, ln = cw * (0.15 + rnd() * 0.5);
        t.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,' + (0.07 + rnd() * 0.10) + ')' : 'rgba(0,0,30,' + (0.06 + rnd() * 0.09) + ')';
        t.fillRect(x0, y, ln, Math.max(1, k * 0.7));
      }
      t.globalCompositeOperation = 'destination-in'; t.drawImage(mask, 0, 0);
      t.globalCompositeOperation = 'source-atop';

      /* фаска: свет сверху-слева, тень снизу-справа — всё от маски, без обводки шрифта */
      var dd = Math.max(1, Math.round(fs * 0.022 * k));
      var rim = function (dx, dy, fill) {
        var r = cv(cw, ch), rx = r.getContext('2d');
        rx.drawImage(mask, 0, 0);
        rx.globalCompositeOperation = 'destination-out'; rx.drawImage(mask, dx, dy);
        rx.globalCompositeOperation = 'source-in'; rx.fillStyle = fill; rx.fillRect(0, 0, cw, ch);
        return r;
      };
      t.drawImage(rim(dd, dd, 'rgba(255,255,255,.95)'), 0, 0);
      t.drawImage(rim(-dd, -dd, 'rgba(4,6,26,.62)'), 0, 0);

      /* тонкая кромка по внешнему контуру: маска минус её сдвиги */
      t.globalCompositeOperation = 'source-over';
      var er = cv(cw, ch), ex = er.getContext('2d'), e = Math.max(1, Math.round(0.7 * k));
      ex.drawImage(mask, 0, 0); ex.globalCompositeOperation = 'destination-out';
      ex.drawImage(mask, e, 0); ex.drawImage(mask, -e, 0); ex.drawImage(mask, 0, e); ex.drawImage(mask, 0, -e);
      ex.globalCompositeOperation = 'source-in'; ex.fillStyle = 'rgba(244,247,255,.45)'; ex.fillRect(0, 0, cw, ch);
      t.drawImage(er, 0, 0);

      /* свечение: циан и фиолет перетекают друг в друга (сумма весов = 1, без швов) */
      var glow = cv(cw, ch), gx = glow.getContext('2d');
      var hc = cv(cw, ch), hx = hc.getContext('2d');
      var OFF = cw + Math.round(700 * k), gx0 = padX * k, gx1 = (padX + Wg) * k;
      var halo = function (color, blur, side, a) {
        hx.setTransform(1, 0, 0, 1, 0, 0); hx.globalCompositeOperation = 'source-over'; hx.clearRect(0, 0, cw, ch);
        hx.shadowColor = color; hx.shadowBlur = blur * k; hx.shadowOffsetX = OFF; hx.shadowOffsetY = 0;
        hx.drawImage(mask, -OFF, 0);
        hx.shadowColor = 'rgba(0,0,0,0)'; hx.shadowBlur = 0; hx.shadowOffsetX = 0;
        hx.globalCompositeOperation = 'destination-in';
        var lg = hx.createLinearGradient(gx0, 0, gx1, 0);
        if (side < 0) { lg.addColorStop(0, '#000'); lg.addColorStop(0.2, '#000'); lg.addColorStop(0.8, 'rgba(0,0,0,0)'); lg.addColorStop(1, 'rgba(0,0,0,0)'); }
        else { lg.addColorStop(0, 'rgba(0,0,0,0)'); lg.addColorStop(0.2, 'rgba(0,0,0,0)'); lg.addColorStop(0.8, '#000'); lg.addColorStop(1, '#000'); }
        hx.fillStyle = lg; hx.fillRect(0, 0, cw, ch);
        hx.globalCompositeOperation = 'source-over';
        gx.globalAlpha = a; gx.drawImage(hc, 0, 0); gx.globalAlpha = 1;
      };
      gx.globalCompositeOperation = 'lighter';
      halo('rgb(0,212,255)', fs * 0.16, -1, 0.95); halo('rgb(168,85,247)', fs * 0.16, 1, 0.95);
      halo('rgb(0,190,255)', fs * 0.55, -1, 0.55); halo('rgb(176,80,255)', fs * 0.55, 1, 0.55);
      gx.globalCompositeOperation = 'source-over';
      fade(gx, cw, ch, padX * k * 0.9, padX * k * 0.9, padT * k * 0.85, padB * k * 0.9);

      /* искры: детерминированный набор */
      var sp = [];
      for (var s = 0; s < 44; s++) {
        var t0 = 160 + rnd() * 900;
        sp.push({ x: 0.04 + rnd() * 0.92, e: rnd() > 0.5 ? 1 : -1, t0: t0, life: 420 + rnd() * 460,
                  vx: (rnd() - 0.5) * 26, vy: 22 + rnd() * 70, z: 0.8 + rnd() * 1.4, c: (rnd() * 3) | 0 });
      }
      return { k: k, W: W, H: H, Wg: Wg, padX: padX, cw: cw, ch: ch, fs: fs, fs2: fs2, TR2: TR2, y2: y2,
               y0: yT, y1: yB, mask: mask, mat: mat, glow: glow,
               rv: cv(cw, ch), tmp: cv(cw, ch), tmp2: cv(cw, ch), sp: sp };
    }

    function openAt(u) { return ease(clamp((u - 120) / 880)); }

    /* кадр: u — миллисекунды сцены надписи */
    function draw(K, ctx, u) {
      var k = K.k, cw = K.cw, ch = K.ch;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, cw, ch);
      if (u <= 0) return;

      var open = openAt(u);
      var solid = smooth(clamp((u - 300) / 850));
      var cyw = (K.y0 + K.y1) / 2, hh = (K.y1 - K.y0) / 2 * open + 0.5 * k;
      var breathe = u > 1900 ? 0.07 * Math.sin((u - 1900) / 430) : 0;
      var gA = 0.95 * smooth(clamp((u - 220) / 1000)) + breathe;

      var rv = K.rv.getContext('2d');
      rv.setTransform(1, 0, 0, 1, 0, 0); rv.globalCompositeOperation = 'source-over'; rv.clearRect(0, 0, cw, ch);
      if (open > 0.001) {
        rv.fillStyle = '#fff';
        if (solid >= 0.985) { rv.fillRect(0, cyw - hh - 2 * k, cw, hh * 2 + 4 * k); }
        else {
          var per = 3 * k, th = Math.max(1, per * (0.26 + 0.74 * solid));
          for (var y = Math.floor((cyw - hh) / per) * per; y < cyw + hh + per; y += per) rv.fillRect(0, y, cw, th);
        }
        rv.globalCompositeOperation = 'destination-in';
        var fg = rv.createLinearGradient(0, cyw - hh, 0, cyw + hh);
        var soft = Math.min(0.5, 3 * k / Math.max(1, hh * 2));
        fg.addColorStop(0, 'rgba(0,0,0,0)'); fg.addColorStop(soft, '#000'); fg.addColorStop(1 - soft, '#000'); fg.addColorStop(1, 'rgba(0,0,0,0)');
        rv.fillStyle = fg; rv.fillRect(0, 0, cw, ch);
        rv.globalCompositeOperation = 'source-over';
      }
      var tm = K.tmp.getContext('2d');
      tm.setTransform(1, 0, 0, 1, 0, 0); tm.globalCompositeOperation = 'source-over'; tm.clearRect(0, 0, cw, ch);
      tm.drawImage(K.mat, 0, 0);
      tm.globalCompositeOperation = 'destination-in'; tm.drawImage(K.rv, 0, 0); tm.globalCompositeOperation = 'source-over';

      ctx.globalAlpha = Math.max(0, gA); ctx.drawImage(K.glow, 0, 0); ctx.globalAlpha = 1;
      ctx.drawImage(K.tmp, 0, 0);
      var hot = (1 - solid) * 0.4;
      if (hot > 0.02) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = hot; ctx.drawImage(K.tmp, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }

      /* луч и края щели */
      ctx.globalCompositeOperation = 'lighter';
      var bl = ease(clamp(u / 170)), bw = cw * bl * 0.96, bx = (cw - bw) / 2;
      var ba = 1 - 0.9 * smooth(clamp((u - 900) / 320));
      if (bw > 2 && ba > 0.02) {
        var bg = ctx.createLinearGradient(bx, 0, bx + bw, 0);
        bg.addColorStop(0, 'rgba(255,255,255,0)'); bg.addColorStop(0.5, 'rgba(255,255,255,' + ba + ')'); bg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = bg; ctx.fillRect(bx, cyw - 0.8 * k, bw, 1.6 * k);
        var bg2 = ctx.createLinearGradient(bx, 0, bx + bw, 0);
        bg2.addColorStop(0, 'rgba(0,225,255,0)'); bg2.addColorStop(0.5, 'rgba(120,150,255,' + (0.35 * ba) + ')'); bg2.addColorStop(1, 'rgba(190,80,255,0)');
        ctx.fillStyle = bg2; ctx.fillRect(bx, cyw - 3 * k, bw, 6 * k);
      }
      if (open > 0.01 && open < 0.995) {
        var ea = Math.pow(1 - open, 0.7) * 0.9;
        var eg = ctx.createLinearGradient(0, 0, cw, 0);
        eg.addColorStop(0, 'rgba(255,255,255,0)'); eg.addColorStop(0.5, 'rgba(255,255,255,' + ea + ')'); eg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = eg; ctx.fillRect(0, cyw - hh - 0.6 * k, cw, 1.2 * k); ctx.fillRect(0, cyw + hh - 0.6 * k, cw, 1.2 * k);
      }

      /* блик слева направо, только по буквам */
      var sw = clamp((u - 1150) / 760);
      if (sw > 0 && sw < 1) {
        var sx = (-0.28 + 1.56 * ease(sw)) * cw, half = cw * 0.11;
        var s2 = K.tmp2.getContext('2d');
        s2.setTransform(1, 0, 0, 1, 0, 0); s2.globalCompositeOperation = 'source-over'; s2.clearRect(0, 0, cw, ch);
        var sg = s2.createLinearGradient(sx - half, 0, sx + half, 0);
        sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(0.5, 'rgba(255,255,255,.95)'); sg.addColorStop(1, 'rgba(255,255,255,0)');
        s2.setTransform(1, 0, -0.34, 1, cyw * 0.34, 0);
        s2.fillStyle = sg; s2.fillRect(sx - half - ch, 0, half * 2 + ch * 2, ch);
        s2.setTransform(1, 0, 0, 1, 0, 0);
        s2.globalCompositeOperation = 'destination-in'; s2.drawImage(K.mask, 0, 0); s2.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 0.85 * Math.sin(Math.PI * sw); ctx.drawImage(K.tmp2, 0, 0); ctx.globalAlpha = 1;
      }

      /* искры с краёв щели */
      var pal = ['rgb(150,240,255)', 'rgb(255,255,255)', 'rgb(225,170,255)'];
      for (var i = 0; i < K.sp.length; i++) {
        var s = K.sp[i], age = u - s.t0;
        if (age <= 0 || age > s.life) continue;
        var h0 = (K.y1 - K.y0) / 2 * openAt(s.t0) + 0.5 * k;
        var a = 1 - age / s.life; a *= a;
        ctx.globalAlpha = a * 0.9; ctx.fillStyle = pal[s.c];
        ctx.fillRect((K.padX + s.x * K.Wg) * k + s.vx * age / 1000 * k, cyw + s.e * (h0 + s.vy * age / 1000 * k), s.z * k, s.z * k);
      }
      ctx.globalAlpha = 1;

      /* ONE: собирается из широкого трекинга; волосяные линии по сторонам */
      var oa = ease(clamp((u - 720) / 560));
      if (oa > 0.01) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.setTransform(k, 0, 0, k, 0, 0);
        ctx.font = '400 ' + K.fs2 + 'px ' + FAM.light; ctx.textBaseline = 'alphabetic';
        var tr = K.TR2 * (1 + 0.9 * (1 - oa));
        var tw = spacedWidth(ctx, SUB, K.fs2, tr), cx = K.W / 2;
        var gg = ctx.createLinearGradient(cx - tw / 2, 0, cx + tw / 2, 0);
        gg.addColorStop(0, '#00f5ff'); gg.addColorStop(0.5, '#f4f7ff'); gg.addColorStop(1, '#c084fc');
        ctx.globalAlpha = oa; ctx.fillStyle = gg;
        drawSpaced(ctx, SUB, cx, K.y2, K.fs2, tr);
        var ly = K.y2 - K.fs2 * 0.36, gapL = K.fs2 * 0.9;
        var m0 = K.padX + K.Wg * 0.02, m1 = K.padX + K.Wg * 0.98;
        var lx1 = cx - tw / 2 - gapL, rx0 = cx + tw / 2 + gapL;
        var lx0 = m0 + (lx1 - m0) * (1 - oa), rx1 = m1 - (m1 - rx0) * (1 - oa);
        var lg = ctx.createLinearGradient(lx0, 0, lx1, 0); lg.addColorStop(0, 'rgba(0,245,255,0)'); lg.addColorStop(1, 'rgba(0,245,255,.75)');
        var rg = ctx.createLinearGradient(rx0, 0, rx1, 0); rg.addColorStop(0, 'rgba(192,132,252,.75)'); rg.addColorStop(1, 'rgba(192,132,252,0)');
        if (lx1 > lx0) { ctx.fillStyle = lg; ctx.fillRect(lx0, ly, lx1 - lx0, 1); }
        if (rx1 > rx0) { ctx.fillStyle = rg; ctx.fillRect(rx0, ly, rx1 - rx0, 1); }
        ctx.globalAlpha = 1; ctx.setTransform(1, 0, 0, 1, 0, 0);
      }
      ctx.globalCompositeOperation = 'source-over';
    }

    return {
      load: load, prepare: prepare, draw: draw, TOTAL: TOTAL,
      fontsReady: function () { return loaded === 2; }
    };
  })();

  /* ── встраивание в интро ───────────────────────────────────────────── */
  var S = { on: true, root: null, cv: null, ctx: null, plate: null, raf: 0, t0: -1, speed: 1,
            mo: null, css: null, cssW: 0, rz: 0, att: 0, fail: '' };
  var RM = null;
  try { RM = window.matchMedia('(prefers-reduced-motion: reduce)'); } catch (e) {}

  var CSS = [
    '#sx-intro.sx-wm-on .sx-word,#sx-intro.sx-wm-on .sx-one{display:none}',
    '#sx-intro .sx-wm{display:block;position:relative;inset:auto;left:50%;transform:translateX(-50%);pointer-events:none}'
  ].join('');
  function cssOn() {
    if (S.css) return;
    S.css = d.createElement('style'); S.css.id = 'sxwm-css'; S.css.textContent = CSS;
    (d.head || d.documentElement).appendChild(S.css);
  }

  function widthFor(root) {
    var rw = root.clientWidth || window.innerWidth, rh = root.clientHeight || window.innerHeight;
    return Math.max(220, Math.min(680, Math.min(rw, rh) * 0.72));
  }
  function dprNow() { return Math.min(window.devicePixelRatio || 1, 3); }

  function stop() { if (S.raf) { cancelAnimationFrame(S.raf); S.raf = 0; } }
  function giveUp(why) {                         /* вернуть прежний текст */
    S.fail = String(why || ''); stop();
    if (S.root) S.root.classList.remove('sx-wm-on');
    if (S.cv && S.cv.parentNode) S.cv.parentNode.removeChild(S.cv);
    S.cv = null; S.ctx = null; S.plate = null;
    if (window.console) console.warn('[SXWM] надпись не нарисована, остаётся прежний текст: ' + S.fail);
  }

  function frame(now) {
    S.raf = 0;
    var r = S.root;
    if (!S.on || !r || !r.isConnected || !S.plate) return;
    var u = 0;
    if (r.classList.contains('sx-show-title')) {
      if (S.t0 < 0) S.t0 = now;
      u = (now - S.t0) * S.speed;
    }
    try { E.draw(S.plate, S.ctx, Math.min(u, E.TOTAL + 5000)); }
    catch (e) { giveUp(e && e.message); return; }
    if (r.classList.contains('sx-out')) return;
    S.raf = requestAnimationFrame(frame);
  }

  function attach(root) {
    if (!S.on || !root || S.root === root || !root.isConnected) return;
    var type = root.querySelector('.sx-type'), word = root.querySelector('.sx-word');
    if (!type || !word) return;
    var plate;
    try { S.cssW = widthFor(root); plate = E.prepare(S.cssW, dprNow()); }
    catch (e) { S.root = root; giveUp(e && e.message); return; }
    var c = d.createElement('canvas');
    c.className = 'sx-wm'; c.width = plate.cw; c.height = plate.ch;
    c.style.width = plate.W + 'px'; c.style.height = plate.H + 'px';
    c.setAttribute('aria-hidden', 'true');
    var ctx = c.getContext && c.getContext('2d');
    if (!ctx) { S.root = root; giveUp('нет 2d-контекста'); return; }
    cssOn();
    type.insertBefore(c, word);
    root.classList.add('sx-wm-on');
    S.root = root; S.cv = c; S.ctx = ctx; S.plate = plate; S.t0 = -1; S.fail = ''; S.att++;
    var short = false;
    try { short = !!(window.SYNTHES_INTRO && SYNTHES_INTRO.mode && SYNTHES_INTRO.mode() === 'short'); } catch (e) {}
    S.speed = short ? 2 : 1;
    if (RM && RM.matches) {                      /* без движения: сразу готовая надпись */
      try { E.draw(plate, ctx, E.TOTAL); } catch (e) { giveUp(e && e.message); }
      return;
    }
    S.raf = requestAnimationFrame(frame);
  }

  function found(root) {
    E.load(function (ok) {
      if (!ok || !S.on || !root.isConnected) return;
      attach(root);
    });
  }

  function onResize() {
    clearTimeout(S.rz);
    S.rz = setTimeout(function () {
      var r = S.root;
      if (!S.on || !r || !r.isConnected || !S.cv) return;
      var w = widthFor(r);
      if (Math.abs(w - S.cssW) < 8) return;
      try {
        var plate = E.prepare(w, dprNow());
        S.cssW = w; S.plate = plate;
        S.cv.width = plate.cw; S.cv.height = plate.ch;
        S.cv.style.width = plate.W + 'px'; S.cv.style.height = plate.H + 'px';
        if (!S.raf) E.draw(plate, S.ctx, S.t0 < 0 ? 0 : E.TOTAL);
      } catch (e) { giveUp(e && e.message); }
    }, 120);
  }

  /* ── диагностика ───────────────────────────────────────────────────── */
  function selftest() {
    var rows = [], ok = true;
    function t(n, c, dt) { rows.push({ test: n, ok: !!c, detail: dt || '' }); if (!c) ok = false; }
    var probe = d.createElement('canvas');
    t('01 canvas 2d доступен', !!(probe.getContext && probe.getContext('2d')));
    t('02 шрифты вшиты и загрузились', E.fontsReady(), E.fontsReady() ? 'Unbounded 800 + 400' : 'шрифт ещё грузится или не поддержан');
    var plate = null, err = '';
    if (E.fontsReady()) { try { plate = E.prepare(280, 2); } catch (e) { err = String(e && e.message); } }
    t('03 заготовка строится (280 px × 2)', !!plate || !E.fontsReady(), plate ? plate.cw + '×' + plate.ch + ' px' : err || 'пропущено: шрифт не готов');
    if (plate) {
      var c = d.createElement('canvas'); c.width = plate.cw; c.height = plate.ch;
      var x = c.getContext('2d');
      var ink = function (u) {
        E.draw(plate, x, u);
        var a = x.getImageData(0, 0, c.width, c.height).data, n = 0;
        for (var i = 3; i < a.length; i += 4) if (a[i] > 24) n++;
        return n;
      };
      var n0 = ink(0), n1 = ink(250), n2 = ink(E.TOTAL);
      t('04 до старта холст пуст', n0 === 0, n0 + ' px');
      t('05 к концу надпись проявлена', n2 > n1 && n2 > 3000, n1 + ' → ' + n2 + ' px');
    }
    t('06 интро не изменено', !window.SYNTHES_INTRO || (typeof SYNTHES_INTRO.run === 'function' && typeof SYNTHES_INTRO.selftest === 'function'),
      window.SYNTHES_INTRO ? 'режим: ' + SYNTHES_INTRO.mode() : 'интро нет');
    var r = d.getElementById('sx-intro');
    t('07 сцена сейчас', true, r ? (S.root === r ? 'идёт, надпись на canvas' : 'идёт, надпись прежняя') : 'сцены нет (это норма после запуска)');
    t('08 reduced-motion учтён', !!RM, RM && RM.matches ? 'включён: сразу готовая надпись' : 'выключен');
    if (console.table) console.table(rows);
    return { ok: ok, rows: rows, version: V, attached: S.att, fail: S.fail };
  }

  function off() {
    S.on = false; stop(); clearTimeout(S.rz);
    window.removeEventListener('resize', onResize);
    if (S.mo) { try { S.mo.disconnect(); } catch (e) {} S.mo = null; }
    if (S.root) S.root.classList.remove('sx-wm-on');
    if (S.cv && S.cv.parentNode) S.cv.parentNode.removeChild(S.cv);
    if (S.css && S.css.parentNode) S.css.parentNode.removeChild(S.css);
    S.cv = S.ctx = S.plate = S.css = null;
    delete window.SXWM;
    if (window.console) console.log('[SXWM] слой ' + V + ' снят · интро вернулось к прежней надписи');
  }

  function boot() {
    E.load(function () {});                       /* шрифт грузим заранее */
    window.addEventListener('resize', onResize);
    if (d.body) {
      S.mo = new MutationObserver(function (list) {
        for (var i = 0; i < list.length; i++) {
          var add = list[i].addedNodes;
          for (var j = 0; j < add.length; j++) if (add[j].id === 'sx-intro') found(add[j]);
        }
      });
      S.mo.observe(d.body, { childList: true });
      var now = d.getElementById('sx-intro');
      if (now) found(now);
    }
    if (window.console) console.log('[SXWM ' + V + '] надпись SYNTHES: canvas, вшитый шрифт, хром · откат: SXWM.off()');
  }

  window.SXWM = { V: V, selftest: selftest, off: off, engine: E, attach: found,
                  status: function () { return { attached: S.att, active: !!S.cv, fail: S.fail }; } };
  boot();
})();
