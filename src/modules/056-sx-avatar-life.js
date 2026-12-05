
/* ═══════════════════════════════════════════════════════════════════════════
   SYNTHES · АВАТАР 1.0 «ЖИВОЙ» — свободное движение · паспорт (NFT-ready) · реестр памяти
   Слой поверх SXORB 2.6.0 (сфера с глазами-галактиками).

   ЧТО ДЕЛАЕТ
     1. Сфера по центру шапки, без слова SYNTHES. Время от времени «гуляет» из угла в угол
        (режимы: выкл / редко / свободно), глаза смотрят туда, куда она летит. Её можно взять
        пальцем и перенести; тап — говорить, долгое нажатие — паспорт.
     2. Геном аватара: уникальный облик выводится из SX_ID + соли (SHA-256) — палитра, число рукавов
        галактики, закрутка, расстояние между глазами, звёзды, редкость. Кнопка «Змінити вигляд» — новая соль.
     3. Паспорт: метаданные в формате ERC-721 (.json), PNG, хеш генома. МИНТ В СЕТЬ НЕ ВЫПОЛНЯЕТСЯ —
        нужны решения: сеть, кошелёк, контракт, стоимость газа, право (см. SXAVATAR.mintPlan()).
     4. Реестр SXLEDGER: хеш-цепочка «блоков» (SHA-256) — запись о каждом MEMORY_WRITE и смене облика,
        с субъектом (амплуа). Хранятся ТОЛЬКО ХЕШИ, не текст воспоминаний. Корень Меркла готов к якорению
        в публичной сети; сами воспоминания в публичный блокчейн класть нельзя (право на удаление,
        приватность) — они остаются в MEM7/Supabase.

   ЧЕГО НЕ ДЕЛАЕТ
     Не отправляет транзакции, не просит кошелёк, не пишет в MEM7/SX_ID/sendMsg. Локальные данные:
     localStorage  sx.avatar.salt · sx.avatar.roam · sx.ledger.v1 · sx.ledger.seq
   Откат: SXAVATAR.off()  или удалить этот <script> и <style id="sxa-css">.
   Диагностика: SXAVATAR.selftest()
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.SXAVATAR) return;
  var V = '1.0.0';
  var d = document, root = d.documentElement;
  function $(id) { return d.getElementById(id); }
  function bi(u, e) { try { return window.SXCanon ? SXCanon.bi(u, e) : u; } catch (x) { return u; } }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  var LS = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  var L = [];                       /* слушатели для off() */
  function on(t, ty, fn, o) { if (!t) return; t.addEventListener(ty, fn, o); L.push([t, ty, fn, o]); }
  var timers = [];

  /* ── SHA-256 (синхронный, без зависимостей) ─────────────────────────── */
  var K256 = null;
  function sha256(str) {
    var ascii = unescape(encodeURIComponent(String(str)));
    var mp = Math.pow, mw = mp(2, 32), i, j, res = '';
    var words = [], bl = ascii.length * 8, hash = sha256.h = sha256.h || [];
    var k = sha256.k = sha256.k || [], pc = k.length, comp = {};
    if (!pc) {
      for (var c = 2; pc < 64; c++) {
        if (!comp[c]) {
          for (i = 0; i < 313; i += c) comp[i] = c;
          hash[pc] = (mp(c, 0.5) * mw) | 0; k[pc++] = (mp(c, 1 / 3) * mw) | 0;
        }
      }
    }
    var H = hash.slice(0, 8);
    ascii += '\x80';
    while (ascii.length % 64 - 56) ascii += '\x00';
    for (i = 0; i < ascii.length; i++) {
      j = ascii.charCodeAt(i); if (j >> 8) return null;
      words[i >> 2] |= j << ((3 - i) % 4) * 8;
    }
    words[words.length] = ((bl / mw) | 0); words[words.length] = (bl);
    for (j = 0; j < words.length;) {
      var w = words.slice(j, j += 16), old = H;
      H = H.slice(0, 8);
      for (i = 0; i < 64; i++) {
        var w15 = w[i - 15], w2 = w[i - 2];
        var a = H[0], e = H[4];
        var t1 = H[7] + (((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))) + ((e & H[5]) ^ (~e & H[6])) + k[i] +
          (w[i] = (i < 16) ? w[i] : (w[i - 16] + (((w15 >>> 7) | (w15 << 25)) ^ ((w15 >>> 18) | (w15 << 14)) ^ (w15 >>> 3)) + w[i - 7] +
            (((w2 >>> 17) | (w2 << 15)) ^ ((w2 >>> 19) | (w2 << 13)) ^ (w2 >>> 10))) | 0);
        var t2 = (((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10))) + ((a & H[1]) ^ (a & H[2]) ^ (H[1] & H[2]));
        H = [(t1 + t2) | 0].concat(H); H[4] = (H[4] + t1) | 0;
      }
      for (i = 0; i < 8; i++) H[i] = (H[i] + old[i]) | 0;
    }
    for (i = 0; i < 8; i++) for (j = 3; j + 1; j--) { var b = (H[i] >> (j * 8)) & 255; res += ((b < 16) ? 0 : '') + b.toString(16); }
    return res;
  }
  function canon(o) {
    if (o === null || typeof o !== 'object') return JSON.stringify(o);
    if (Array.isArray(o)) return '[' + o.map(canon).join(',') + ']';
    return '{' + Object.keys(o).sort().map(function (k) { return JSON.stringify(k) + ':' + canon(o[k]); }).join(',') + '}';
  }
  function r4(x) { return Math.round(x * 10000) / 10000; }

  /* ═══ ГЕНОМ ═══════════════════════════════════════════════════════════ */
  var PALETTES = ['Deep Ocean', 'Aurora', 'Emerald Dusk', 'Glacier', 'Classic', 'Jade Bloom', 'Sapphire', 'Orchid', 'Neon Tide'];
  var DEFAULT_SALT = 'classic';   /* облик по умолчанию = тот, что утверждён владельцем; 'unique' → из SX_ID */
  var A = { salt: '', seed: '', genome: null, gid: '', tier: 'Common', palette: 'Classic', mode: 'derived' };

  function idString() {
    try { var o = window.SX_ID && SX_ID.get && SX_ID.get(); if (o && o.id) return String(o.id); } catch (e) {}
    return 'anonymous';
  }
  function derive(hex) {
    var b = []; for (var i = 0; i < 64; i += 2) b.push(parseInt(hex.substr(i, 2), 16));
    function u(n) { return b[n] / 255; }
    var roll = b[0];
    var tier = roll >= 250 ? 'Legendary' : roll >= 232 ? 'Epic' : roll >= 190 ? 'Rare' : roll >= 120 ? 'Uncommon' : 'Common';
    var arms = tier === 'Legendary' ? 5 : tier === 'Epic' ? 4 : tier === 'Rare' ? 3 : (u(1) < 0.25 ? 3 : 2);
    var g = {
      v: 1, arms: arms, twist: r4(4.4 + u(2) * 3.2), spread: r4(0.265 + u(3) * 0.05), size: r4(0.94 + u(4) * 0.14),
      plasma: r4(1.8 + u(5) * 0.8), star: r4(0.992 - u(6) * 0.016), hueA: r4((u(7) - 0.5) * 2.0), hueB: r4((u(8) - 0.5) * 2.0)
    };
    var pal = PALETTES[Math.min(2, Math.floor(u(7) * 3)) * 3 + Math.min(2, Math.floor(u(8) * 3))];
    return { genome: g, tier: tier, palette: pal };
  }
  var CLASSIC = { v: 1, arms: 2, twist: 5.5, spread: 0.29, size: 1.0, plasma: 2.1, star: 0.986, hueA: 0, hueB: 0 };
  function compute() {
    var sv = LS.get('sx.avatar.salt'); A.salt = (sv === null) ? DEFAULT_SALT : sv;
    if (A.salt === 'classic') {
      A.mode = 'classic'; A.seed = sha256('synthes-avatar/1|classic'); A.genome = CLASSIC; A.tier = 'Original'; A.palette = 'Classic';
    } else {
      A.mode = 'derived';
      A.seed = sha256('synthes-avatar/1|' + idString() + '|' + A.salt);
      var r = derive(A.seed); A.genome = r.genome; A.tier = r.tier; A.palette = r.palette;
    }
    A.gid = sha256(canon(A.genome) + '|' + A.seed);
    return A;
  }
  function applyGenome() {
    try { if (window.SXORB && SXORB.setGenome) { SXORB.setGenome(A.genome); return true; } } catch (e) {}
    return false;
  }
  function tokenName() { return 'Synthes Avatar #' + A.gid.slice(0, 6).toUpperCase(); }
  function mutate(kind) {
    var salt = kind === true || kind === 'classic' ? 'classic' : kind === 'id' ? '' : (Math.random().toString(16).slice(2, 10) + Date.now().toString(16).slice(-4));
    LS.set('sx.avatar.salt', salt);
    compute(); applyGenome();
    try { LEDGER.append('FIELD', 'AVATAR_GENOME', { gid: A.gid, tier: A.tier }); } catch (e) {}
    try { if (window.SXORB) { SXORB.emote('startle', 0.35); SXORB.flare(1); setTimeout(function () { SXORB.emote('happy', 1.6); }, 380); } } catch (e2) {}
    return A;
  }

  /* ═══ РЕЕСТР (хеш-цепочка) ════════════════════════════════════════════ */
  var LKEY = 'sx.ledger.v1', ZERO = new Array(65).join('0');
  var chain = [], saveT = 0, lastSeq = -1;
  function loadChain() {
    try { var s = LS.get(LKEY); chain = s ? JSON.parse(s) : []; if (!Array.isArray(chain)) chain = []; } catch (e) { chain = []; }
    var q = LS.get('sx.ledger.seq'); lastSeq = q == null ? -1 : (+q || 0);
  }
  function saveChain() {
    clearTimeout(saveT);
    saveT = setTimeout(function () { LS.set(LKEY, JSON.stringify(chain)); }, 500);
  }
  function blockHash(b) { return sha256([b.i, b.t, b.s, b.k, b.ph, b.pv].join('|')); }
  function merkle(hs) {
    if (!hs.length) return ZERO;
    var lvl = hs.slice();
    while (lvl.length > 1) {
      var nx = [];
      for (var i = 0; i < lvl.length; i += 2) nx.push(sha256(lvl[i] + (lvl[i + 1] || lvl[i])));
      lvl = nx;
    }
    return lvl[0];
  }
  var LEDGER = {
    append: function (subject, kind, payload) {
      var prev = chain.length ? chain[chain.length - 1] : null;
      var b = { i: prev ? prev.i + 1 : 0, t: Date.now(), s: String(subject || 'FIELD').slice(0, 40), k: String(kind || 'NOTE').slice(0, 40),
                ph: sha256(canon(payload == null ? {} : payload)), pv: prev ? prev.h : ZERO };
      b.h = blockHash(b); chain.push(b);
      if (chain.length > 4000) LEDGER.compact();
      saveChain(); return b;
    },
    compact: function () {
      var cut = chain.slice(0, 2000), rest = chain.slice(2000);
      var cp = { i: cut[cut.length - 1].i, t: cut[cut.length - 1].t, s: 'FIELD', k: 'CHECKPOINT', ph: merkle(cut.map(function (x) { return x.h; })), pv: cut[0].pv, h: cut[cut.length - 1].h, n: cut.length };
      chain = [cp].concat(rest);
    },
    verify: function (arr) {
      arr = arr || chain; var prevH = null;
      for (var i = 0; i < arr.length; i++) {
        var b = arr[i];
        if (b.k === 'CHECKPOINT') { prevH = b.h; continue; }
        if (blockHash(b) !== b.h) return { ok: false, n: arr.length, badAt: b.i, why: 'hash' };
        if (prevH !== null && b.pv !== prevH) return { ok: false, n: arr.length, badAt: b.i, why: 'link' };
        if (prevH === null && i === 0 && b.i === 0 && b.pv !== ZERO) return { ok: false, n: arr.length, badAt: b.i, why: 'genesis' };
        prevH = b.h;
      }
      return { ok: true, n: arr.length };
    },
    head: function () { return chain.length ? chain[chain.length - 1].h : ZERO; },
    root: function () { return merkle(chain.map(function (b) { return b.h; })); },
    size: function () { return chain.length; },
    list: function (n) { return chain.slice(-(n || 20)); },
    stats: function () {
      var by = {}; chain.forEach(function (b) { by[b.s] = (by[b.s] || 0) + 1; });
      return { blocks: chain.length, subjects: by, head: LEDGER.head(), root: LEDGER.root() };
    },
    export: function () {
      return { format: 'synthes-ledger/1', anchor: { merkle_root: LEDGER.root(), head: LEDGER.head(), blocks: chain.length, at: new Date().toISOString(), chain_id: null, tx: null },
               note: 'Только хеши. Якорь в публичной сети НЕ опубликован (chain_id/tx = null).', blocks: chain };
    },
    onEvent: function (e) {
      if (!e || e.type !== 'MEMORY_WRITE') return;
      var sq = +e.seq || 0; if (sq && sq <= lastSeq) return;
      if (sq) { lastSeq = sq; LS.set('sx.ledger.seq', String(sq)); }
      var subj = (e.source && e.source !== 'SYNTHES') ? e.source : roleId();
      LEDGER.append(subj, 'MEMORY_WRITE', { task_id: e.task_id || null, ref: e.ref || null, seq: sq });
    },
    _raw: function () { return chain; }
  };
  function roleId() { try { return (typeof activeRole !== 'undefined' && activeRole && (activeRole.id || activeRole.name)) || 'SYNTHES'; } catch (e) { return 'SYNTHES'; } }

  /* ═══ ДВИЖЕНИЕ ════════════════════════════════════════════════════════ */
  var R = { mode: LS.get('sx.avatar.roam') || 'rare', x: 0, y: 0, vx: 0, vy: 0, s: 1, tx: 0, ty: 0, ts: 1, phase: 'home',
            until: 0, next: 0, last: null, raf: 0, lastT: 0, drag: null, parkUntil: 0, press: null, suppress: 0, away: false };
  if (['off', 'rare', 'free'].indexOf(R.mode) < 0) R.mode = 'rare';
  var reduce = false; try { reduce = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) {}

  function ava() { return $('sx2-ava'); }
  function layoutCenter() {
    var a = ava(); if (!a) return null;
    var r = a.getBoundingClientRect();
    return { x: r.left + r.width / 2 - R.x, y: r.top + r.height / 2 - R.y, w: r.width / (R.s || 1), h: r.height / (R.s || 1) };
  }
  function bounds() {
    var W = root.clientWidth || innerWidth, H = innerHeight;
    var bottom = H - 10;
    var dock = $('sx2-dock'); if (dock) { var dr = dock.getBoundingClientRect(); if (dr.height) bottom = Math.min(bottom, dr.top - 8); }
    var inp = $('chat-inp'); if (inp && inp.offsetParent) { var ir = inp.getBoundingClientRect(); if (ir.height && ir.top > H * 0.4) bottom = Math.min(bottom, ir.top - 16); }
    var hd = d.querySelector('header'), top = 0; if (hd) top = hd.getBoundingClientRect().bottom;
    return { W: W, H: H, top: top, bottom: bottom };
  }
  function busy() {
    var vm = $('voice-modal'); if (vm && !vm.hidden && vm.offsetParent !== null) return true;
    if (root.classList.contains('sx2-open')) return true;
    var ae = d.activeElement; if (ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) && (Date.now() - (R.lastKey || 0) < 6000)) return true;
    var st = 'ready'; try { st = SXORB.status().state; } catch (e) {}
    return st !== 'ready';
  }
  function pickTarget() {
    var c = layoutCenter(); if (!c) return null;
    var B = bounds(), rad = Math.max(22, c.w * 0.5 * Math.min(R.ts, 0.85)), m = rad + 10;
    var pts = [
      { x: m, y: c.y },                                            /* верх-лево, в строке шапки */
      { x: B.W - m, y: B.top + m + 6 },                            /* верх-право, под шапкой (пилюля/меню) */
      { x: m, y: B.top + (B.bottom - B.top) * 0.45 },
      { x: B.W - m, y: B.top + (B.bottom - B.top) * 0.55 },
      { x: m, y: B.bottom - m },
      { x: B.W - m, y: B.bottom - m },
      { x: B.W * 0.5 + (Math.random() - 0.5) * B.W * 0.5, y: B.top + (B.bottom - B.top) * (0.3 + Math.random() * 0.4) }
    ];
    for (var tries = 0; tries < 6; tries++) {
      var p = pts[Math.floor(Math.random() * pts.length)];
      if (!R.last || Math.hypot(p.x - R.last.x, p.y - R.last.y) > 90) { R.last = p; return { x: p.x - c.x, y: p.y - c.y }; }
    }
    var q = pts[0]; R.last = q; return { x: q.x - c.x, y: q.y - c.y };
  }
  function awayScale() {
    var c = layoutCenter(); if (!c) return 0.8;
    return clamp(76 / c.w, 0.42, 0.9);
  }
  function schedule(first) {
    var now = performance.now();
    if (R.mode === 'free') R.next = now + (first ? 4000 : 5000 + Math.random() * 8000);
    else R.next = now + (first ? 18000 + Math.random() * 14000 : 28000 + Math.random() * 40000);
  }
  function goHome() { R.phase = 'return'; R.tx = 0; R.ty = 0; R.ts = 1; }
  function step(ts) {
    R.raf = 0;
    var a = ava(); if (!a) return;
    var dt = R.lastT ? Math.min(0.05, (ts - R.lastT) / 1000) : 1 / 60; R.lastT = ts;
    var now = ts;
    /* решения */
    var allowed = R.mode !== 'off' && !reduce && !d.hidden && !busy() && !R.drag;
    if (R.phase === 'home') {
      if (allowed && now > R.next && R.next > 0) {
        var t = pickTarget();
        if (t) { R.tx = t.x; R.ty = t.y; R.ts = awayScale(); R.phase = 'go'; R.until = now + 2600; }
        else schedule();
      }
    } else if (R.phase === 'go') {
      if (!allowed) goHome();
      else if (Math.hypot(R.tx - R.x, R.ty - R.y) < 8 && Math.hypot(R.vx, R.vy) < 40) {
        R.phase = 'linger'; R.until = now + (R.mode === 'free' ? 2500 + Math.random() * 3000 : 3500 + Math.random() * 4500);
        try { var r = Math.random(); SXORB.emote(r < 0.4 ? 'curious' : r < 0.75 ? 'happy' : 'sleepy', 1.8); if (r > 0.75) SXORB.emote('happy', 1.5); } catch (e) {}
      } else if (now > R.until + 4000) goHome();
    } else if (R.phase === 'linger') {
      if (!allowed || now > R.until) goHome();
      else if (Math.random() < dt * 0.5) { try { SXORB.lookAt((Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 1.0, 0.9); } catch (e) {} }
    } else if (R.phase === 'park') {
      if (now > R.parkUntil) goHome();
    } else if (R.phase === 'return') {
      if (Math.hypot(R.x, R.y) < 1.2 && Math.abs(R.s - 1) < 0.01) { R.x = R.y = 0; R.s = 1; R.vx = R.vy = 0; R.phase = 'home'; schedule(); }
    }
    /* пружина */
    if (!R.drag) {
      var k = 62, c = 14;
      R.vx += ((R.tx - R.x) * k - R.vx * c) * dt; R.vy += ((R.ty - R.y) * k - R.vy * c) * dt;
      R.x += R.vx * dt; R.y += R.vy * dt; R.s += (R.ts - R.s) * (1 - Math.exp(-dt / 0.25));
    }
    var sp = Math.hypot(R.vx, R.vy);
    if (sp > 60) { try { SXORB.travel(clamp(R.vx / 420, -1, 1), clamp(-R.vy / 420, -1, 1), 0.25); } catch (e) {} }
    R.away = Math.hypot(R.x, R.y) > 3;
    if (R.phase === 'home' && !R.away && Math.abs(R.s - 1) < 0.003) { a.style.transform = ''; a.style.zIndex = ''; }
    else { a.style.transform = 'translate3d(' + R.x.toFixed(2) + 'px,' + R.y.toFixed(2) + 'px,0) scale(' + R.s.toFixed(3) + ')'; a.style.zIndex = '60'; }
    kickLoop();
  }
  function needLoop() { return R.phase !== 'home' || R.drag || R.next > 0; }
  function kickLoop() {
    if (R.raf || !needLoop() || d.hidden) return;
    if (R.phase === 'home' && !R.drag && !R.away && Math.abs(R.s - 1) < 0.003) {      /* дома — просыпаемся редко */
      if (!R.tm) R.tm = setTimeout(function () { R.tm = 0; if (!R.raf) R.raf = requestAnimationFrame(step); }, 400);
      return;
    }
    R.raf = requestAnimationFrame(step);
  }

  function bindAvatar() {
    var a = ava(); if (!a || a.__sxa) return false; a.__sxa = true;
    on(a, 'pointerdown', function (ev) {
      if (ev.button > 0) return;
      R.press = { x: ev.clientX, y: ev.clientY, t: performance.now(), px: R.x, py: R.y, moved: false, long: false, id: ev.pointerId };
      R.pressTimer = setTimeout(function () {
        if (R.press && !R.press.moved) { R.press.long = true; R.suppress = performance.now() + 600; try { SXAVATAR.passport(); } catch (e) {} }
      }, 650);
    });
    on(window, 'pointermove', function (ev) {
      R.lastKey = R.lastKey || 0;
      var p = R.press; if (!p) return;
      var dx = ev.clientX - p.x, dy = ev.clientY - p.y;
      if (!p.moved && Math.hypot(dx, dy) > 9) { p.moved = true; clearTimeout(R.pressTimer); R.drag = true; R.phase = 'park'; R.vx = R.vy = 0; R.ts = Math.min(1, awayScale() + 0.1); try { a.setPointerCapture(p.id); } catch (e) {} }
      if (p.moved) {
        var B = bounds(), c = layoutCenter();
        var nx = clamp(p.px + dx, 20 - c.x, B.W - 20 - c.x), ny = clamp(p.py + dy, 8 - c.y, B.H - 20 - c.y);
        R.x = R.tx = nx; R.y = R.ty = ny; R.s += (R.ts - R.s) * 0.3;
        a.style.transform = 'translate3d(' + R.x.toFixed(2) + 'px,' + R.y.toFixed(2) + 'px,0) scale(' + R.s.toFixed(3) + ')'; a.style.zIndex = '60';
        try { SXORB.lookAt(clamp(dx / 80, -1, 1), clamp(-dy / 80, -1, 1), 0.3); } catch (e) {}
      }
    }, { passive: true });
    var up = function () {
      clearTimeout(R.pressTimer);
      var p = R.press; R.press = null;
      if (p && p.moved) { R.drag = null; R.suppress = performance.now() + 400; R.phase = 'park'; R.parkUntil = performance.now() + 45000; try { SXORB.emote('happy', 1.2); } catch (e) {} kickLoop(); }
    };
    on(window, 'pointerup', up); on(window, 'pointercancel', up);
    /* тап после перетаскивания/долгого нажатия не должен открывать голос */
    on(a, 'click', function (ev) { if (performance.now() < R.suppress) { ev.stopImmediatePropagation(); ev.preventDefault(); } }, true);
    on(window, 'keydown', function () { R.lastKey = Date.now(); }, true);
    return true;
  }
  function setRoam(m) {
    if (['off', 'rare', 'free'].indexOf(m) < 0) return false;
    R.mode = m; LS.set('sx.avatar.roam', m);
    if (m === 'off') goHome(); else schedule(true);
    kickLoop(); renderSettings(); return true;
  }

  /* ═══ ПАСПОРТ ═════════════════════════════════════════════════════════ */
  function traits() {
    var g = A.genome;
    return [
      ['Rarity', A.tier], ['Palette', A.palette], ['Galaxy arms', g.arms], ['Galaxy twist', g.twist], ['Eye spread', g.spread],
      ['Eye size', g.size], ['Plasma scale', g.plasma], ['Star density', r4((0.992 - g.star) / 0.016)]
    ];
  }
  function metadata(img) {
    return {
      name: tokenName(),
      description: 'Unique SYNTHES avatar: a sphere with galaxy eyes. Rendered deterministically from the genome below. Not minted: this is a local passport.',
      image: img || '',
      attributes: traits().map(function (t) { return { trait_type: t[0], value: t[1] }; }),
      properties: {
        standard: 'ERC-721 metadata (draft; token NOT minted)', genome_version: 1, genome: A.genome, genome_hash: A.gid,
        seed_commitment: A.seed, generator: 'SXORB ' + (function () { try { return SXORB.status && 'eyes'; } catch (e) { return ''; } })() + ' / SXAVATAR ' + V,
        created_at: new Date().toISOString(), ledger: { head: LEDGER.head(), merkle_root: LEDGER.root(), blocks: chain.length },
        chain: { id: null, contract: null, token_id: null, tx: null }
      }
    };
  }
  function download(name, mime, data) {
    var blob = new Blob([data], { type: mime }), u = URL.createObjectURL(blob), a = d.createElement('a');
    a.href = u; a.download = name; d.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(u); a.remove(); }, 400);
  }
  function dataUrlToBlob(url) {
    var p = url.split(','), bin = atob(p[1]), n = bin.length, u8 = new Uint8Array(n); while (n--) u8[n] = bin.charCodeAt(n);
    return new Blob([u8], { type: 'image/png' });
  }
  var PASS = { el: null, img: '' };
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function closePassport() { if (PASS.el) { PASS.el.remove(); PASS.el = null; } }
  function passport() {
    closePassport(); compute();
    var img = ''; try { img = (window.SXORB && SXORB.snapshot(512)) || ''; } catch (e) {} PASS.img = img;
    var v = LEDGER.verify(), tr = traits();
    var el = d.createElement('div'); el.id = 'sxa-pass'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
    el.innerHTML =
      '<div class="sxa-card">' +
      '<button type="button" class="sxa-x" aria-label="' + esc(bi('Закрити', 'Close')) + '">×</button>' +
      '<div class="sxa-prev">' + (img ? '<img alt="" src="' + img + '">' : '<div class="sxa-noimg">WebGL</div>') + '</div>' +
      '<h2>' + esc(tokenName()) + '</h2>' +
      '<div class="sxa-badge t-' + esc(A.tier) + '">' + esc(A.tier) + '</div>' +
      '<div class="sxa-status">' + esc(bi('Локальний паспорт · НЕ у блокчейні', 'Local passport · NOT on-chain')) + '</div>' +
      '<div class="sxa-grid">' + tr.map(function (t) { return '<span>' + esc(t[0]) + '</span><b>' + esc(t[1]) + '</b>'; }).join('') + '</div>' +
      '<div class="sxa-k">Genome ID</div><code>' + esc(A.gid) + '</code>' +
      '<div class="sxa-k">' + esc(bi('Реєстр пам’яті (лише хеші)', 'Memory ledger (hashes only)')) + '</div>' +
      '<div class="sxa-led"><b>' + chain.length + '</b> ' + esc(bi('блоків', 'blocks')) + ' · ' + (v.ok ? '<span class="ok">✓ ' + esc(bi('ланцюг цілий', 'chain intact')) + '</span>' : '<span class="bad">✗ ' + esc(bi('порушено на блоці ', 'broken at block ')) + v.badAt + '</span>') + '</div>' +
      '<code>' + esc(LEDGER.root()) + '</code>' +
      '<div class="sxa-btns">' +
      '<button type="button" data-a="mut">' + esc(bi('Змінити вигляд', 'New look')) + '</button>' +
      '<button type="button" data-a="cls">' + esc(bi('Класичний', 'Classic')) + '</button>' +
      '<button type="button" data-a="byid">' + esc(bi('Унікальний за ID', 'Unique by ID')) + '</button>' +
      '<button type="button" data-a="json">' + esc(bi('Метадані .json', 'Metadata .json')) + '</button>' +
      '<button type="button" data-a="png">PNG</button>' +
      '<button type="button" data-a="led">' + esc(bi('Реєстр .json', 'Ledger .json')) + '</button>' +
      '<button type="button" data-a="mint" class="sxa-dis" aria-disabled="true">' + esc(bi('Мінт у мережу — потрібні рішення', 'Mint on-chain — needs decisions')) + '</button>' +
      '</div>' +
      '<p class="sxa-note" id="sxa-note"></p>' +
      '</div>';
    d.body.appendChild(el); PASS.el = el;
    var note = el.querySelector('#sxa-note');
    el.addEventListener('click', function (ev) {
      if (ev.target === el || ev.target.closest('.sxa-x')) { closePassport(); return; }
      var b = ev.target.closest('button[data-a]'); if (!b) return;
      var a = b.getAttribute('data-a');
      if (a === 'mut') { mutate(false); passport(); }
      else if (a === 'cls') { mutate('classic'); passport(); }
      else if (a === 'byid') { mutate('id'); passport(); }
      else if (a === 'json') { download(tokenName().replace(/\W+/g, '_') + '.json', 'application/json', JSON.stringify(metadata(PASS.img), null, 2)); }
      else if (a === 'png') { if (PASS.img) { var u = URL.createObjectURL(dataUrlToBlob(PASS.img)), l = d.createElement('a'); l.href = u; l.download = tokenName().replace(/\W+/g, '_') + '.png'; d.body.appendChild(l); l.click(); setTimeout(function () { URL.revokeObjectURL(u); l.remove(); }, 400); } }
      else if (a === 'led') { download('synthes-ledger-' + chain.length + '.json', 'application/json', JSON.stringify(LEDGER.export(), null, 2)); }
      else if (a === 'mint') { note.textContent = bi(mintPlan().uk, mintPlan().en); }
    });
    on(d, 'keydown', function esck(ev) { if (ev.key === 'Escape') { closePassport(); d.removeEventListener('keydown', esck); } });
    return A;
  }
  function mintPlan() {
    return {
      status: 'DESIGNED (не реалізовано)',
      uk: 'Мінт не виконано. Щоб зробити його реальним, потрібні ваші рішення: 1) мережа (Ethereum L2 — Base/Polygon тощо; публічна чи ні), 2) гаманець і хто платить газ, 3) смарт-контракт ERC-721 із реєстром genomeHash→tokenId (саме він гарантує унікальність), 4) де зберігати картинку (IPFS/Arweave), 5) юридична оцінка. Метадані й хеш генома вже готові — їх можна завантажити кнопкою «.json».',
      en: 'Not minted. To make it real you must decide: 1) the network (an L2 such as Base/Polygon; public or not), 2) the wallet and who pays gas, 3) an ERC-721 contract with a genomeHash→tokenId registry (this is what guarantees uniqueness), 4) where the image lives (IPFS/Arweave), 5) a legal review. The metadata and genome hash are ready: download them with “.json”.'
    };
  }

  /* ═══ НАСТРОЙКИ ═══════════════════════════════════════════════════════ */
  function renderSettings() {
    var box = $('sxa-set'); if (!box) return;
    var modes = [['off', bi('Стоїть на місці', 'Stays put')], ['rare', bi('Іноді гуляє', 'Wanders sometimes')], ['free', bi('Вільно рухається', 'Roams freely')]];
    box.innerHTML =
      '<div class="sxa-sec">' + esc(bi('АВАТАР · ЖИВИЙ', 'AVATAR · LIVE')) + '</div>' +
      '<div class="sxa-row"><span>' + esc(bi('Рух по екрану', 'Movement')) + '</span><span class="sxa-seg">' +
      modes.map(function (m) { return '<button type="button" data-m="' + m[0] + '"' + (R.mode === m[0] ? ' aria-pressed="true"' : '') + '>' + esc(m[1]) + '</button>'; }).join('') + '</span></div>' +
      '<div class="sxa-row"><span>' + esc(bi('Паспорт аватара', 'Avatar passport')) + ' · ' + esc(A.tier) + ' · ' + esc(A.palette) + '</span>' +
      '<span class="sxa-seg"><button type="button" data-a="pass">' + esc(bi('Відкрити', 'Open')) + '</button><button type="button" data-a="mut">' + esc(bi('Змінити вигляд', 'New look')) + '</button></span></div>' +
      '<div class="sxa-hint">' + esc(bi('Тап по аватару — говорити · довге натискання — паспорт · потягни — перенести.', 'Tap the avatar to talk · long-press for the passport · drag to move it.')) + '</div>';
  }
  function patchSettings() {
    if ($('sxa-set')) return;
    var m = $('face-mimic'); if (!m) return;
    var panel = m.closest('.panel'); if (!panel) return;
    var box = d.createElement('div'); box.id = 'sxa-set'; panel.appendChild(box);
    box.addEventListener('click', function (ev) {
      var b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.m) setRoam(b.dataset.m);
      else if (b.dataset.a === 'pass') passport();
      else if (b.dataset.a === 'mut') { mutate(false); renderSettings(); }
    });
    renderSettings();
  }

  /* ═══ СТИЛЬ ═══════════════════════════════════════════════════════════ */
  var CSS = [
    '.sx-cosmic-avatar,.sx-energy-halo{display:none!important}',
    'html.sx2 #sx2-id .n{display:none!important}',
    'html.sx2.sx2-hero #sx2-bar::before{content:none!important}',
    'html.sx2 #sx2-bar{flex-direction:column!important;flex-wrap:nowrap!important;justify-content:center!important;align-items:center!important;gap:2px!important;padding:8px 56px 6px!important;position:relative}',
    'html.sx2.sx2-hero #sx2-bar{padding:14px 14px 14px!important}',
    'html.sx2 #sx2-ava{order:1!important;width:var(--sxa-size,72px)!important;height:var(--sxa-size,72px)!important;margin:0 auto!important;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}',
    'html.sx2.sx2-hero #sx2-ava{--sxa-size:min(46vw,210px);margin:2px auto 0!important}',
    'html.sx2 #sx2-id{order:2!important;flex:none!important;align-items:center!important;text-align:center;max-width:100%}',
    'html.sx2 #sx2-id .s{text-align:center}',
    'html.sx2 #sx2-pill{position:absolute;right:62px;top:12px}',
    'html.sx2 #sx2-menu{position:absolute;right:12px;top:10px}',
    'html.sx2 #sx2-ava .av-sphere{width:calc(var(--sxorb-sf,.8)*100%)!important;height:calc(var(--sxorb-sf,.8)*100%)!important}',
    'html.sx-cosmic-on .home-avatar .sxorb-cv,html.sx-cosmic-on .home-avatar .sxorb-ov{opacity:1!important}',
    '#sx2-ava{will-change:auto}',
    '#sxa-pass{position:fixed;inset:0;z-index:100000;background:rgba(4,5,14,.78);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:16px;overflow:auto}',
    '#sxa-pass .sxa-card{position:relative;width:min(100%,430px);background:#0e1222;border:1px solid #2a3560;border-radius:22px;padding:18px 18px 16px;color:#e6e9f5;box-shadow:0 20px 70px #000a;max-height:96vh;overflow:auto}',
    '#sxa-pass .sxa-x{position:absolute;right:10px;top:8px;background:none;border:0;color:#8d96b3;font-size:28px;line-height:1;cursor:pointer;padding:4px 10px}',
    '#sxa-pass .sxa-prev{width:min(62vw,230px);aspect-ratio:1;margin:2px auto 6px;border-radius:50%;background:radial-gradient(circle,#101733 0,#090c1a 70%);display:flex;align-items:center;justify-content:center;overflow:hidden}',
    '#sxa-pass .sxa-prev img{width:100%;height:100%;display:block}',
    '#sxa-pass h2{margin:4px 0 6px;font:800 19px/1.2 "Exo 2",system-ui,sans-serif;text-align:center;letter-spacing:.3px}',
    '#sxa-pass .sxa-badge{width:max-content;margin:0 auto 4px;padding:3px 12px;border-radius:999px;font:700 11px/1.4 monospace;letter-spacing:1.5px;text-transform:uppercase;background:#1b2447;color:#9fb3ff;border:1px solid #33427f}',
    '#sxa-pass .t-Rare{background:#10304a;color:#6fd3ff;border-color:#1f6d96}#sxa-pass .t-Epic{background:#2b1750;color:#c79bff;border-color:#6c3ec7}#sxa-pass .t-Legendary{background:#3a2a0a;color:#ffd166;border-color:#a8791c}',
    '#sxa-pass .sxa-status{text-align:center;font:600 12px/1.4 monospace;color:#ffc35a;margin-bottom:10px}',
    '#sxa-pass .sxa-grid{display:grid;grid-template-columns:1fr auto;gap:3px 12px;font:12.5px/1.45 system-ui,sans-serif;margin-bottom:10px}',
    '#sxa-pass .sxa-grid span{color:#8d96b3}#sxa-pass .sxa-grid b{font-weight:600;text-align:right}',
    '#sxa-pass .sxa-k{font:700 10.5px/1.4 monospace;letter-spacing:1.4px;color:#6b7699;text-transform:uppercase;margin:8px 0 3px}',
    '#sxa-pass code{display:block;font:11px/1.45 monospace;color:#9fb3ff;word-break:break-all;background:#0a0e1c;border:1px solid #1d2545;border-radius:8px;padding:6px 8px}',
    '#sxa-pass .sxa-led{font-size:13px;margin:2px 0 5px}#sxa-pass .ok{color:#36e39a}#sxa-pass .bad{color:#ff6a6a}',
    '#sxa-pass .sxa-btns{display:flex;flex-wrap:wrap;gap:7px;margin-top:12px}',
    '#sxa-pass .sxa-btns button,#sxa-set button{background:#161c36;color:#dfe5ff;border:1px solid #2f3b70;border-radius:999px;padding:8px 13px;font:600 12.5px/1 system-ui,sans-serif;cursor:pointer}',
    '#sxa-pass .sxa-btns button:hover,#sxa-set button:hover{border-color:#2bd4d9}',
    '#sxa-pass .sxa-dis{opacity:.62;border-style:dashed!important}',
    '#sxa-pass .sxa-note{font:12px/1.5 system-ui,sans-serif;color:#b7c0e0;margin:10px 0 0}',
    '#sxa-set{margin-top:14px;padding-top:12px;border-top:1px solid #ffffff14}',
    '#sxa-set .sxa-sec{font:700 11px/1.4 monospace;letter-spacing:2px;color:#8e74b7;margin-bottom:8px}',
    '#sxa-set .sxa-row{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin:7px 0;font-size:13px}',
    '#sxa-set .sxa-seg{display:inline-flex;gap:6px;flex-wrap:wrap}#sxa-set button[aria-pressed=true]{background:#123a44;border-color:#2bd4d9;color:#bff}',
    '#sxa-set .sxa-hint{font-size:12px;color:#8d96b3;margin-top:6px}'
  ].join('\n');
  function styleOn() { if ($('sxa-css')) return; var s = d.createElement('style'); s.id = 'sxa-css'; s.textContent = CSS; d.head.appendChild(s); }

  /* ═══ ЗАПУСК ══════════════════════════════════════════════════════════ */
  var booted = false;
  function pollSxevt() {
    try {
      if (!(window.SXEVT && SXEVT.list)) return;
      var Ls = SXEVT.list(40) || [];
      if (lastSeq < 0) { lastSeq = Ls.length ? (+Ls[Ls.length - 1].seq || 0) : 0; LS.set('sx.ledger.seq', String(lastSeq)); return; }
      Ls.forEach(function (e) { if (e && e.type === 'MEMORY_WRITE' && +e.seq > lastSeq) LEDGER.onEvent(e); });
    } catch (e) {}
  }
  function boot() {
    if (booted) return; booted = true;
    styleOn(); loadChain(); compute();
    if (!chain.length) LEDGER.append('FIELD', 'GENESIS', { v: V, gid: A.gid });
    else if (!chain.some(function (b) { return b.k === 'AVATAR_GENOME' && b.ph === sha256(canon({ gid: A.gid, tier: A.tier })); })) { /* облик не менялся с прошлой сессии — не плодим блоки */ }
    var tries = 0;
    var iv = setInterval(function () {
      tries++;
      try { if (window.SXCOSMIC && SXCOSMIC.off && d.querySelector('.sx-cosmic-avatar')) SXCOSMIC.off(); } catch (e) {}
      var okG = applyGenome();
      var okA = bindAvatar();
      patchSettings();
      if ((okG && okA && $('sxa-set')) || tries > 60) { clearInterval(iv); }
    }, 500);
    timers.push(iv);
    timers.push(setInterval(function () { applyGenome(); pollSxevt(); patchSettings(); bindAvatar(); }, 1500));
    schedule(true); kickLoop();
    on(d, 'visibilitychange', function () { if (!d.hidden) kickLoop(); });
    on(window, 'resize', function () { if (R.phase !== 'home') goHome(); });
    console.log('[SXAVATAR ' + V + '] сфера с глазами · движение: ' + R.mode + ' · облик: ' + A.tier + ' / ' + A.palette + ' · откат: SXAVATAR.off()');
  }
  function off() {
    timers.forEach(clearInterval); timers = []; cancelAnimationFrame(R.raf);
    L.forEach(function (l) { try { l[0].removeEventListener(l[1], l[2], l[3]); } catch (e) {} }); L = [];
    var a = ava(); if (a) { a.style.transform = ''; a.style.zIndex = ''; a.__sxa = false; }
    closePassport(); var s = $('sxa-css'); if (s) s.remove(); var b = $('sxa-set'); if (b) b.remove();
    delete window.SXAVATAR; console.log('[SXAVATAR] снят');
  }

  function selftest() {
    var rows = [], ok = true;
    function t(n, c, x) { rows.push({ check: n, ok: !!c, note: x || '' }); if (!c) ok = false; }
    t('01 SHA-256 тест-вектор "abc"', sha256('abc') === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    t('02 SHA-256 пустая строка', sha256('') === 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    var g1 = derive(sha256('x')), g2 = derive(sha256('x')), g3 = derive(sha256('y'));
    t('03 геном детерминирован', canon(g1.genome) === canon(g2.genome));
    t('04 разные семена → разные геномы', canon(g1.genome) !== canon(g3.genome));
    var tmp = [], pv = ZERO; for (var i = 0; i < 5; i++) { var b = { i: i, t: 1000 + i, s: 'T', k: 'X', ph: sha256(String(i)), pv: pv }; b.h = blockHash(b); tmp.push(b); pv = b.h; }
    t('05 цепочка валидна', LEDGER.verify(tmp).ok);
    var bad = JSON.parse(JSON.stringify(tmp)); bad[2].ph = sha256('tamper');
    var vb = LEDGER.verify(bad); t('06 подмена блока обнаружена', !vb.ok && vb.badAt === 2, 'блок ' + vb.badAt + ' · ' + vb.why);
    var bad2 = JSON.parse(JSON.stringify(tmp)); bad2.splice(1, 1);
    t('07 удаление блока обнаружено', !LEDGER.verify(bad2).ok);
    t('08 живая цепочка цела', LEDGER.verify().ok, chain.length + ' блоков');
    t('09 SXORB подключён', !!(window.SXORB && SXORB.setGenome), '');
    t('10 глаза: эмоции доступны', !!(window.SXORB && SXORB.emotions && SXORB.emotions().length >= 8));
    t('11 аватар в шапке (#sx2-ava)', !!ava(), '');
    t('12 картинка cosmic снята', !d.querySelector('.sx-cosmic-avatar'));
    t('13 мет. ERC-721 собирается', !!metadata('x').attributes.length);
    t('14 минт честно помечен «не выполнен»', metadata('x').properties.chain.tx === null);
    if (console.table) console.table(rows);
    return { ok: ok, rows: rows, version: V };
  }

  window.SXLEDGER = LEDGER;
  window.SXAVATAR = {
    V: V, selftest: selftest, off: off, passport: passport, closePassport: closePassport,
    genome: function () { return JSON.parse(JSON.stringify({ genome: A.genome, gid: A.gid, tier: A.tier, palette: A.palette, name: tokenName(), mode: A.mode })); },
    mutate: function () { return mutate(false); }, classic: function () { return mutate('classic'); }, byId: function () { return mutate('id'); },
    metadata: function (img) { return metadata(img); }, mintPlan: mintPlan,
    roam: function (m) { return m ? setRoam(m) : R.mode; }, goHome: goHome,
    wander: function () { var t = pickTarget(); if (!t) return false; R.tx = t.x; R.ty = t.y; R.ts = awayScale(); R.phase = 'go'; R.until = performance.now() + 2600; kickLoop(); return true; },
    state: function () { return { mode: R.mode, phase: R.phase, x: +R.x.toFixed(1), y: +R.y.toFixed(1), s: +R.s.toFixed(2), away: R.away }; },
    ledger: LEDGER, sha256: sha256
  };
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 120); }, { once: true });
  else setTimeout(boot, 120);
})();

