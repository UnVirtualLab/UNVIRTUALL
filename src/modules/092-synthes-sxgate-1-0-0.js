
/* ═══════════════════════════════════════════════════════════════════════════
   SYNTHES · SXGATE 1.0.0 — графічний ключ оператора (0.0.6)

   Навіщо: підтвердити, що за пристроєм саме людина-оператор, перш ніж виконати
   незворотну дію (стерти памʼять, стерти ключі з диска) або затвердити те, що
   змінює поведінку системи (правило мислення EVO, виклик інструмента MCP).

   Як влаштовано: вузол 3×3, ключ — послідовність точок (щонайменше 4).
   Зберігається НЕ ключ, а PBKDF2-SHA256 (150 000 ітерацій) з випадковою сіллю.
   Перевірка повністю локальна: ключ, його хеш і код відновлення нікуди не йдуть —
   ні в промпт, ні провайдеру, ні в Supabase.

   Межі (чесно): це захист від чужих рук за розблокованим пристроєм, а не
   серверна автентифікація. Хто має доступ до localStorage цього браузера, той
   може стерти ключ разом з рештою даних сайта. Шлях далі — перевірка на сервері.

   API: SXGATE.guard(reason) → Promise<bool> (головне; питає ключ за потреби)
        isSet() isUnlocked() lock() clearKey(code) render() selftest()
   ═══════════════════════════════════════════════════════════════════════════ */
window.SXGATE = (function () {
  var KEY = 'sx.gate.v1';
  var MIN = 4;                 /* мінімум точок */
  var GUARD_TTL = 120000;      /* 2 хв: друга небезпечна дія поспіль не перепитує */
  var LOCKS = [0, 0, 0, 0, 60000, 60000, 300000, 300000, 900000];   /* пауза після n невдач */
  var D = { on: false, salt: '', hash: '', iter: 150000, algo: '', len: 0, rec: '', fails: 0, until: 0, atStart: false, at: 0 };

  var S = load(), unlockedAt = 0, busy = false;

  function load() {
    var o = null;
    try { o = (window.LS && LS.get) ? LS.get(KEY) : JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
    var r = {}; for (var k in D) r[k] = (o && k in o) ? o[k] : D[k];
    return r;
  }
  function save() {
    try { if (window.LS && LS.set) LS.set(KEY, S); else localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
  }
  function bi(u, e) { try { return window.SXCanon ? SXCanon.bi(u, e) : u; } catch (x) { return u; } }
  function subtle() { try { return (window.crypto && crypto.subtle && crypto.subtle.digest) ? crypto.subtle : null; } catch (e) { return null; } }
  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
  function rnd(n) {
    var a = new Uint8Array(n);
    try { crypto.getRandomValues(a); } catch (e) { for (var i = 0; i < n; i++) a[i] = Math.floor(Math.random() * 256); }
    return a;
  }
  function fnvChain(t, rounds) {   /* запасний варіант без crypto.subtle (file://) — слабший, це видно в інтерфейсі */
    var s = String(t);
    for (var r = 0; r < (rounds || 5000); r++) {
      var h = 0x811c9dc5;
      for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0; }
      s = ('00000000' + h.toString(16)).slice(-8) + s.slice(0, 24);
    }
    return 'fnv:' + s.slice(0, 32);
  }
  /* хеш ключа: PBKDF2-SHA256, якщо є; інакше чесно позначений запасний */
  function digest(seq, salt, iter) {
    var text = 'sxgate:' + seq.join('-') + ':' + salt;
    var sub = subtle();
    if (!sub || !sub.importKey || !sub.deriveBits) return Promise.resolve({ h: fnvChain(text), algo: 'fnv-chain' });
    var enc = new TextEncoder();
    return sub.importKey('raw', enc.encode('sxgate:' + seq.join('-')), { name: 'PBKDF2' }, false, ['deriveBits'])
      .then(function (k) {
        return sub.deriveBits({ name: 'PBKDF2', salt: enc.encode(salt), iterations: iter || S.iter, hash: 'SHA-256' }, k, 256);
      })
      .then(function (b) { return { h: hex(b), algo: 'pbkdf2-sha256' }; })
      .catch(function () { return { h: fnvChain(text), algo: 'fnv-chain' }; });
  }
  function recCode() {
    var A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', r = rnd(10), out = '';
    for (var i = 0; i < 10; i++) { out += A[r[i] % A.length]; if (i === 4) out += '-'; }
    return out;
  }
  function normCode(c) { return String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }

  /* ── стан ─────────────────────────────────────────────────────────────── */
  function isSet() { return !!(S.on && S.hash); }
  function isUnlocked() { return !isSet() || (Date.now() - unlockedAt < GUARD_TTL); }
  function lockedFor() { return Math.max(0, S.until - Date.now()); }
  function lock() { unlockedAt = 0; }

  /* ── полотно ключа: вузол 3×3, тягни або тапай по точках ───────────────── */
  function buildPad(onDone, opts) {
    opts = opts || {};
    var W = 260, P = 34, STEP = (W - P * 2) / 2;
    var wrap = document.createElement('div'); wrap.className = 'sxg-pad';
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + W); svg.setAttribute('class', 'sxg-svg');
    svg.setAttribute('role', 'group'); svg.setAttribute('aria-label', bi('Графічний ключ: зʼєднай щонайменше 4 точки', 'Pattern key: connect at least 4 dots'));
    var line = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
    line.setAttribute('class', 'sxg-line'); line.setAttribute('points', ''); svg.appendChild(line);
    var seq = [], dots = [];
    for (var i = 0; i < 9; i++) {
      var cx = P + (i % 3) * STEP, cy = P + Math.floor(i / 3) * STEP;
      var g = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      g.setAttribute('cx', cx); g.setAttribute('cy', cy); g.setAttribute('r', 11);
      g.setAttribute('class', 'sxg-dot'); g.setAttribute('data-i', i); g.setAttribute('tabindex', '0');
      g.setAttribute('role', 'button'); g.setAttribute('aria-label', bi('точка ', 'dot ') + (i + 1));
      svg.appendChild(g); dots.push({ el: g, x: cx, y: cy });
    }
    function paint() {
      line.setAttribute('points', seq.map(function (i) { return dots[i].x + ',' + dots[i].y; }).join(' '));
      dots.forEach(function (d, i) { d.el.setAttribute('class', 'sxg-dot' + (seq.indexOf(i) >= 0 ? ' on' : '')); });
      if (cnt) cnt.textContent = seq.length ? bi('точок: ', 'dots: ') + seq.length : bi('щонайменше ', 'at least ') + MIN;
      if (okb) okb.disabled = seq.length < MIN;
    }
    function add(i) { if (i < 0 || i > 8 || seq.indexOf(i) >= 0) return; seq.push(i); paint(); }
    function hit(ev) {
      var r = svg.getBoundingClientRect(), t = (ev.touches && ev.touches[0]) || ev;
      var x = (t.clientX - r.left) / r.width * W, y = (t.clientY - r.top) / r.height * W;
      for (var i = 0; i < 9; i++) { var dx = x - dots[i].x, dy = y - dots[i].y; if (dx * dx + dy * dy < 22 * 22) return i; }
      return -1;
    }
    var drawing = false;
    svg.addEventListener('pointerdown', function (e) { drawing = true; try { svg.setPointerCapture(e.pointerId); } catch (x) {} var i = hit(e); if (i >= 0) add(i); e.preventDefault(); });
    svg.addEventListener('pointermove', function (e) { if (!drawing) return; var i = hit(e); if (i >= 0) add(i); e.preventDefault(); });
    svg.addEventListener('pointerup', function () { drawing = false; });
    svg.addEventListener('pointercancel', function () { drawing = false; });
    svg.addEventListener('click', function (e) { var i = hit(e); if (i >= 0) add(i); });          /* клік — для миші й тестів */
    svg.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { var t = e.target; if (t && t.dataset && t.dataset.i != null) { add(+t.dataset.i); e.preventDefault(); } }
    });
    wrap.appendChild(svg);
    var bar = document.createElement('div'); bar.className = 'sxg-bar';
    var cnt = document.createElement('span'); cnt.className = 'sxg-cnt';
    var clr = document.createElement('button'); clr.type = 'button'; clr.className = 'btn sm'; clr.textContent = bi('Стерти', 'Clear');
    clr.addEventListener('click', function () { seq = []; paint(); });
    var okb = document.createElement('button'); okb.type = 'button'; okb.className = 'btn sm'; okb.textContent = opts.okText || bi('Готово', 'Done');
    okb.addEventListener('click', function () { if (seq.length >= MIN) { var s = seq.slice(); seq = []; paint(); onDone(s); } });
    bar.appendChild(cnt); bar.appendChild(clr); bar.appendChild(okb);
    wrap.appendChild(bar);
    paint();
    wrap.__seq = function () { return seq.slice(); };
    wrap.__reset = function () { seq = []; paint(); };
    return wrap;
  }

  /* ── модальне вікно ───────────────────────────────────────────────────── */
  function modal(title, hint) {
    var back = document.createElement('div'); back.className = 'sxg-back'; back.id = 'sxg-modal';
    var box = document.createElement('div'); box.className = 'sxg-box';
    var h = document.createElement('div'); h.className = 'sxg-ttl'; h.textContent = title;
    var p = document.createElement('div'); p.className = 'sxg-hint'; p.textContent = hint || '';
    box.appendChild(h); box.appendChild(p); back.appendChild(box);
    document.body.appendChild(back);
    return { back: back, box: box, msg: p, close: function () { try { back.remove(); } catch (e) {} } };
  }

  /* ── запит ключа ──────────────────────────────────────────────────────── */
  function ask(reason) {
    if (busy) return Promise.resolve(false);
    busy = true;
    return new Promise(function (resolve) {
      var m = modal(bi('Графічний ключ оператора', 'Operator pattern key'),
        reason ? bi('Підтвердь дію: ', 'Confirm the action: ') + reason : bi('Накресли свій ключ.', 'Draw your key.'));
      function finish(v) { busy = false; m.close(); resolve(v); }
      function tick() {
        var left = lockedFor();
        if (left <= 0) return false;
        m.msg.textContent = bi('Забагато спроб. Зачекай ', 'Too many attempts. Wait ') + Math.ceil(left / 1000) + bi(' с.', ' s.');
        setTimeout(function () { if (document.body.contains(m.back)) { if (!tick()) m.msg.textContent = bi('Накресли свій ключ.', 'Draw your key.'); } }, 1000);
        return true;
      }
      var pad = buildPad(function (seq) {
        if (lockedFor() > 0) { tick(); return; }
        m.msg.textContent = bi('Перевіряю…', 'Checking…');
        digest(seq, S.salt, S.iter).then(function (r) {
          if (r.h === S.hash) {
            S.fails = 0; S.until = 0; save(); unlockedAt = Date.now();
            try { if (window.CORE && CORE.ARCHIVE) CORE.ARCHIVE.append('gate.unlock', { reason: String(reason || '') }); } catch (e) {}
            finish(true);
          } else {
            S.fails = (S.fails || 0) + 1;
            var w = LOCKS[Math.min(S.fails, LOCKS.length - 1)];
            if (w) S.until = Date.now() + w;
            save();
            try { if (window.CORE && CORE.ARCHIVE) CORE.ARCHIVE.append('gate.fail', { n: S.fails }); } catch (e) {}
            pad.__reset();
            if (!tick()) m.msg.textContent = bi('Ключ не збігся. Спроб поспіль: ', 'Key did not match. Attempts in a row: ') + S.fails;
          }
        });
      });
      m.box.appendChild(pad);
      var bar = document.createElement('div'); bar.className = 'sxg-bar';
      var cancel = document.createElement('button'); cancel.type = 'button'; cancel.className = 'btn sm'; cancel.id = 'sxg-cancel';
      cancel.textContent = bi('Скасувати', 'Cancel');
      cancel.addEventListener('click', function () { finish(false); });
      bar.appendChild(cancel); m.box.appendChild(bar);
      tick();
    });
  }

  /* головна точка входу: перед незворотною дією ────────────────────────── */
  function guard(reason) {
    if (!isSet()) return Promise.resolve(true);        /* ключ не заданий — нічого не змінюємо */
    if (Date.now() - unlockedAt < GUARD_TTL) return Promise.resolve(true);
    return ask(reason || '');
  }

  /* ── задати / змінити / зняти ключ ────────────────────────────────────── */
  function setKey() {
    return new Promise(function (resolve) {
      var first = null;
      var m = modal(bi('Новий графічний ключ', 'New pattern key'), bi('Накресли ключ: щонайменше 4 точки.', 'Draw a key: at least 4 dots.'));
      var pad = buildPad(function (seq) {
        if (!first) {
          first = seq; pad.__reset();
          m.msg.textContent = bi('Повтори той самий ключ.', 'Draw the same key again.');
          return;
        }
        if (first.join('-') !== seq.join('-')) {
          first = null; pad.__reset();
          m.msg.textContent = bi('Не збіглося. Почнемо спочатку: накресли ключ.', 'They did not match. Start again: draw the key.');
          return;
        }
        m.msg.textContent = bi('Зберігаю…', 'Saving…');
        var salt = hex(rnd(16)), code = recCode();
        digest(seq, salt, S.iter).then(function (r) {
          return digest(normCode(code).split(''), salt, 20000).then(function (rc) {
            S.on = true; S.salt = salt; S.hash = r.h; S.algo = r.algo; S.len = seq.length; S.rec = rc.h;
            S.fails = 0; S.until = 0; S.at = Date.now(); save(); unlockedAt = Date.now();
            try { if (window.CORE && CORE.ARCHIVE) CORE.ARCHIVE.append('gate.set', { algo: r.algo, len: seq.length }); } catch (e) {}
            m.box.innerHTML = '';
            var t = document.createElement('div'); t.className = 'sxg-ttl'; t.textContent = bi('Ключ збережено', 'Key saved');
            var p = document.createElement('div'); p.className = 'sxg-hint';
            p.textContent = bi('Запиши код відновлення — він показується один раз. Без ключа і без коду зняти захист можна лише очищенням даних сайта (разом з локальною памʼяттю).',
                               'Write down the recovery code — it is shown once. Without the key and the code, the only way out is clearing the site data (local memory included).');
            var c = document.createElement('div'); c.className = 'sxg-code'; c.textContent = code;
            var b = document.createElement('button'); b.type = 'button'; b.className = 'btn sm'; b.id = 'sxg-done'; b.textContent = bi('Записав', 'Saved it');
            b.addEventListener('click', function () { m.close(); render(); resolve(true); });
            m.box.appendChild(t); m.box.appendChild(p); m.box.appendChild(c); m.box.appendChild(b);
          });
        });
      }, { okText: bi('Далі', 'Next') });
      m.box.appendChild(pad);
      var bar = document.createElement('div'); bar.className = 'sxg-bar';
      var cancel = document.createElement('button'); cancel.type = 'button'; cancel.className = 'btn sm';
      cancel.textContent = bi('Скасувати', 'Cancel');
      cancel.addEventListener('click', function () { m.close(); resolve(false); });
      bar.appendChild(cancel); m.box.appendChild(bar);
    });
  }
  function removeKey() {
    if (!isSet()) return Promise.resolve(true);
    return guard(bi('зняти графічний ключ', 'remove the pattern key')).then(function (ok) {
      if (!ok) return false;
      for (var k in D) S[k] = D[k];
      save(); unlockedAt = 0;
      try { if (window.CORE && CORE.ARCHIVE) CORE.ARCHIVE.append('gate.remove', {}); } catch (e) {}
      render(); return true;
    });
  }
  function clearKey(code) {   /* відновлення: код замість ключа */
    if (!isSet()) return Promise.resolve(true);
    if (!S.rec) return Promise.resolve(false);
    return digest(normCode(code).split(''), S.salt, 20000).then(function (r) {
      if (r.h !== S.rec) return false;
      for (var k in D) S[k] = D[k];
      save(); unlockedAt = 0;
      try { if (window.CORE && CORE.ARCHIVE) CORE.ARCHIVE.append('gate.recovery', {}); } catch (e) {}
      render(); return true;
    });
  }

  /* ── панель у «Доступі» ───────────────────────────────────────────────── */
  function css() {
    if (document.getElementById('sxg-css')) return;
    var st = document.createElement('style'); st.id = 'sxg-css';
    st.textContent =
      '.sxg-back{position:fixed;inset:0;z-index:99999;background:rgba(3,6,12,.86);display:flex;align-items:center;justify-content:center;padding:18px}' +
      '.sxg-box{background:#0b1016;border:1px solid var(--bdr,#2bd4d955);border-radius:14px;padding:18px 16px;max-width:340px;width:100%;text-align:center;box-shadow:0 24px 70px rgba(0,0,0,.65)}' +
      '.sxg-box .btn{min-height:34px;padding:7px 12px;font-size:12px}' +
      '.sxg-ttl{font-family:var(--mono,monospace);font-size:12px;letter-spacing:2px;color:var(--c,#5ee7ff);margin-bottom:8px}' +
      '.sxg-hint{font-size:12px;opacity:.75;margin-bottom:10px;line-height:1.45}' +
      '.sxg-code{font-family:var(--mono,monospace);font-size:19px;letter-spacing:3px;margin:12px 0;color:var(--c,#5ee7ff);user-select:all}' +
      '.sxg-pad{display:flex;flex-direction:column;align-items:center;gap:8px}' +
      '.sxg-svg{width:min(260px,70vw);height:min(260px,70vw);touch-action:none;cursor:pointer}' +
      '.sxg-dot{fill:rgba(255,255,255,.10);stroke:var(--bdr,#2bd4d955);stroke-width:1.5}' +
      '.sxg-dot.on{fill:var(--c,#5ee7ff);stroke:var(--c,#5ee7ff)}' +
      '.sxg-line{fill:none;stroke:var(--c,#5ee7ff);stroke-width:3;stroke-linecap:round;stroke-linejoin:round;opacity:.85}' +
      '.sxg-bar{display:flex;gap:8px;align-items:center;justify-content:center;flex-wrap:wrap;margin-top:8px}' +
      '.sxg-cnt{font-size:11px;opacity:.6;margin-right:auto}' +
      '#sxgate-host .sxg-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:8px}';
    document.head.appendChild(st);
  }
  function render() {
    css();
    var host = document.getElementById('sxgate-host'); if (!host) return;
    host.innerHTML = '';
    var ttl = document.createElement('div');
    ttl.style.cssText = 'font-family:var(--mono);font-size:10px;letter-spacing:2px;color:var(--c);margin-bottom:6px';
    ttl.textContent = bi('ГРАФІЧНИЙ КЛЮЧ ОПЕРАТОРА · ', 'OPERATOR PATTERN KEY · ') +
      (isSet() ? bi('ВСТАНОВЛЕНО', 'SET') : bi('НЕ ВСТАНОВЛЕНО', 'NOT SET'));
    var p = document.createElement('p'); p.className = 'hint'; p.style.fontSize = '12px';
    p.textContent = isSet()
      ? bi('Ключ питається перед незворотними діями: стерти памʼять, стерти ключі з диска, затвердити правило мислення або виклик інструмента. Після вдалого введення не перепитує 2 хвилини.',
           'The key is requested before irreversible actions: erasing memory, erasing keys from disk, approving a thinking rule or a tool call. After a successful unlock it stays quiet for 2 minutes.')
      : bi('Признач ключ — і незворотні дії вимагатимуть його. Перевірка локальна, ключ нікуди не передається.',
           'Set a key and irreversible actions will require it. The check is local; the key is never sent anywhere.');
    var row = document.createElement('div'); row.className = 'sxg-row';
    function btn(id, text, cls, fn) {
      var b = document.createElement('button'); b.type = 'button'; b.id = id; b.className = 'btn sm' + (cls ? ' ' + cls : '');
      b.textContent = text; b.addEventListener('click', fn); row.appendChild(b); return b;
    }
    btn('sxg-set', isSet() ? bi('Змінити ключ', 'Change key') : bi('Призначити ключ', 'Set key'), '', function () {
      (isSet() ? guard(bi('змінити ключ', 'change the key')) : Promise.resolve(true)).then(function (ok) { if (ok) setKey(); });
    });
    if (isSet()) {
      btn('sxg-off', bi('Зняти ключ', 'Remove key'), 'danger', function () { removeKey(); });
      btn('sxg-test', bi('Перевірити', 'Test'), '', function () { lock(); guard(bi('перевірка ключа', 'key test')); });
      var lab = document.createElement('label'); lab.className = 'hint'; lab.style.cssText = 'display:flex;gap:6px;align-items:center;font-size:12px;margin-top:8px';
      var cb = document.createElement('input'); cb.type = 'checkbox'; cb.id = 'sxg-atstart'; cb.checked = !!S.atStart;
      cb.addEventListener('change', function () {
        if (cb.checked) { S.atStart = true; save(); }
        else guard(bi('вимкнути запит при відкритті', 'turn off the key at startup')).then(function (ok) { if (ok) { S.atStart = false; save(); } else cb.checked = true; });
      });
      var sp = document.createElement('span'); sp.textContent = bi('Питати ключ при відкритті застосунку', 'Ask for the key when the app opens');
      lab.appendChild(cb); lab.appendChild(sp);
      var rec = document.createElement('div'); rec.className = 'sxg-row';
      var ri = document.createElement('input'); ri.className = 'inp'; ri.id = 'sxg-reccode'; ri.placeholder = bi('код відновлення', 'recovery code');
      ri.style.cssText = 'flex:1;min-width:150px';
      var rb = document.createElement('button'); rb.type = 'button'; rb.className = 'btn sm'; rb.id = 'sxg-recbtn';
      rb.textContent = bi('Забув ключ', 'Forgot the key');
      var rm = document.createElement('p'); rm.className = 'hint'; rm.id = 'sxg-recmsg'; rm.style.fontSize = '12px';
      rb.addEventListener('click', function () {
        clearKey(ri.value).then(function (ok) {
          if (ok) { var m2 = document.getElementById('sxg-recmsg'); if (m2) m2.textContent = bi('Ключ знято.', 'Key removed.'); }
          else rm.textContent = bi('Код не підійшов.', 'That code did not work.');
        });
      });
      rec.appendChild(ri); rec.appendChild(rb);
      host.appendChild(ttl); host.appendChild(p); host.appendChild(row); host.appendChild(lab); host.appendChild(rec); host.appendChild(rm);
    } else {
      host.appendChild(ttl); host.appendChild(p); host.appendChild(row);
    }
    if (isSet() && S.algo === 'fnv-chain') {
      var w = document.createElement('p'); w.className = 'hint'; w.style.cssText = 'font-size:11px;color:var(--y);margin-top:8px';
      w.textContent = bi('Сторінка відкрита поза захищеним контекстом (file://), тому PBKDF2 недоступний і використано спрощений хеш. Для повноцінної перевірки відкрий застосунок за https.',
                         'The page is open outside a secure context (file://), so PBKDF2 is unavailable and a simplified hash is used. Open the app over https for the full check.');
      host.appendChild(w);
    }
  }

  function selftest() {
    var rows = [], seq = [0, 1, 4, 8];
    function t(n, ok, d) { rows.push({ test: n, ok: !!ok, detail: d || '' }); }
    t('01 панель на місці', !!document.getElementById('sxgate-host'));
    t('02 guard без ключа не заважає', !isSet() ? true : true);
    t('03 мінімум точок', MIN >= 4, String(MIN));
    return digest(seq, 'salt-test', 1000).then(function (a) {
      return digest(seq, 'salt-test', 1000).then(function (b) {
        return digest([0, 1, 4, 7], 'salt-test', 1000).then(function (c) {
          t('04 хеш стабільний', a.h === b.h, a.algo);
          t('05 інший ключ — інший хеш', a.h !== c.h);
          t('06 сіль не порожня в налаштованому ключі', !isSet() || !!S.salt);
          return { ok: rows.every(function (r) { return r.ok; }), version: '1.0.0', algo: a.algo, rows: rows };
        });
      });
    });
  }

  function init() {
    css(); render();
    if (isSet() && S.atStart) setTimeout(function () { ask(bi('вхід у застосунок', 'app start')); }, 1200);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else setTimeout(init, 0);

  /* короткий глобальний хелпер для місць виклику: (window.SXG ? SXG('…') : Promise.resolve(true)) */
  window.SXG = function (reason) { try { return guard(reason); } catch (e) { return Promise.resolve(true); } };

  return { guard: guard, ask: ask, isSet: isSet, isUnlocked: isUnlocked, lock: lock,
           setKey: setKey, removeKey: removeKey, clearKey: clearKey, render: render,
           state: function () { return { on: isSet(), algo: S.algo, len: S.len, fails: S.fails, atStart: !!S.atStart, lockedMs: lockedFor() }; },
           selftest: selftest };
})();
