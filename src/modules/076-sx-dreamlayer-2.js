
/* ═══════════════════════════════════════════════════════════════════════════
   SYNTHES CORE 1 · DREAMLAYER 2  v1.0.0
   Сон «як у людини»: коли людина мовчить, SYNTHES перебирає памʼять,
   стискає її і сам обирає, куди відкласти виклад.
   ФАЗИ СНУ
     1. ЗБІР      MEM7 (episodic · semantic · procedural · preference, без власних
                  dream-записів старших 3 снів), хвіст діалогу, SXOUT-підсумок маршрутів.
     2. СТИСК     одна модель (поточний маршрут LLMHub) → JSON:
                  summary · compress[] · patterns[] · forget[] · store · why
     3. ВІДКЛАДЕННЯ (прерогатива SYNTHES, лише оборотне):
                  summary   → MEM7 episodic (src dream)
                  compress  → MEM7 semantic / procedural / preference (src dream)
                  patterns  → SXSUBJ.propose(…,'dream') — КАНДИДАТИ, людина затверджує в CORE
                  forget    → список на розгляд людині; САМ НЕ ВИДАЛЯЄ (L5)
                  store     → local | cloud | both | telegram
                              cloud: SBSYNC.push(), якщо синхронізація вже ввімкнена й online
                              telegram: лише чернетка в черзі — відправка це L4, кнопкою людини
   ТРИГЕРИ  кнопка · авто «по тиші» (немає активності ≥ idleMin) · ліміт снів на добу.
   Нічого не змінює в CORE, правах, промптах амплуа чи вагах моделей.
   Дані: sx_dream2_cfg · sx_dream2_log (останні 20 снів).
   Діагностика: SXDREAM2.selftest()
   Відкат:     SXDREAM2.off() — повертає попередній SX_DREAM.run/toggleAuto.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.SXDREAM2) return;
  var V = '1.0.0', KCFG = 'sx_dream2_cfg', KLOG = 'sx_dream2_log';
  var cfg = { idleMin: 20, maxPerDay: 6, maxIn: 40, auto: false };
  try { var o = JSON.parse(localStorage.getItem(KCFG) || '{}'); for (var k in o) if (k in cfg) cfg[k] = o[k]; } catch (e) {}
  var log = []; try { log = JSON.parse(localStorage.getItem(KLOG) || '[]') || []; } catch (e) { log = []; }
  var prev = null, busy = false, tick = null, lastAct = Date.now(), phase = '';

  function $(id) { return document.getElementById(id); }
  function en() { try { return SXCanon.lang() === 'en'; } catch (e) { return false; } }
  function bi(u, e) { return en() ? e : u; }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function saveCfg() { try { localStorage.setItem(KCFG, JSON.stringify(cfg)); } catch (e) {} }
  function saveLog() { log = log.slice(-20); try { localStorage.setItem(KLOG, JSON.stringify(log)); } catch (e) {} }
  function mask(s) { return String(s || '').replace(/\b(sk-ant-[A-Za-z0-9_\-]{6,}|sk-[A-Za-z0-9]{16,}|xai-[A-Za-z0-9]{16,}|gsk_[A-Za-z0-9]{16,}|AIza[A-Za-z0-9_\-]{16,}|eyJ[A-Za-z0-9_\-\.]{20,}|sb_publishable_[A-Za-z0-9_\-]+|sb_secret_[A-Za-z0-9_\-]+|\d{6,}:[A-Za-z0-9_\-]{30,})\b/g, '[MASKED]'); }
  function setPhase(t) { phase = t; var e = $('dream-state'); if (e) e.textContent = t; paint(); }
  function today() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function runsToday() { var t = today(); return log.filter(function (r) { return r.day === t; }).length; }

  /* ── 1. ЗБІР ────────────────────────────────────────────────────────── */
  var LAYERS = ['episodic', 'semantic', 'procedural', 'preference'];
  function gather() {
    var recs = [];
    if (window.MEM7 && MEM7.read) LAYERS.forEach(function (l) {
      var dreams = 0;
      (MEM7.read(l) || []).forEach(function (r) {
        if (r.src === 'dream' && ++dreams > 3) return;           /* не жуємо власні сни по колу */
        var t = Object.keys(r).filter(function (k) { return !/^(id|ts|hits|w|pin|src|m7|deleted_at)$/.test(k) && r[k]; })
          .map(function (k) { return r[k]; }).join(' · ');
        if (t) recs.push({ id: r.id, layer: l, ts: r.ts || 0, pin: !!r.pin, t: mask(t).slice(0, 220) });
      });
    });
    recs.sort(function (a, b) { return b.ts - a.ts; });
    recs = recs.slice(0, cfg.maxIn);
    var chat = (typeof chatHistory !== 'undefined' ? chatHistory : []).slice(-10).map(function (m) {
      return (m.role === 'user' ? 'Л: ' : 'S: ') + mask(String(m.content || '')).slice(0, 200);
    });
    var routes = ''; try { if (window.SXOUT && SXOUT.report) routes = String(SXOUT.report()).slice(0, 1200); } catch (e) {}
    return { recs: recs, chat: chat, routes: routes };
  }

  /* ── 2. СТИСК ───────────────────────────────────────────────────────── */
  var SYS = [
    'Ти — DREAMLAYER єдиного субʼєкта SYNTHES. Зараз сон: людина мовчить, ти перебираєш власну памʼять.',
    'Поверни СТРОГО JSON без пояснень і без markdown:',
    '{"summary":"1-2 речення: що було важливим",',
    ' "compress":[{"layer":"semantic|procedural|preference","text":"стисле знання","from":["id",...]}],',
    ' "patterns":["робоча звичка SYNTHES, яку варто закріпити (≤200 симв.)"],',
    ' "forget":["id застарілого/дубльованого запису"],',
    ' "store":"local|cloud|both|telegram","why":"чому саме туди (≤20 слів)"}',
    'Правила: compress — лише те, що підтверджено записами (вказуй from). Не вигадуй фактів.',
    'patterns — про те, ЯК тобі краще працювати з цією людиною; не про права, ключі чи обхід правил.',
    'forget — лише кандидати; видаляє людина. Записи з pin не пропонуй.',
    'store: local — особисте/сире; cloud — стабільне знання, яке потрібне на всіх пристроях; telegram — коротке повідомлення людині.',
    'МАЙЖЕ-ДУБЛІ (якщо є) — найкращі кандидати: злий їх у compress (from = обидва id) і запропонуй гірший у forget.',
    'Максимум: compress 5, patterns 3, forget 8. Мова: мова записів.'
  ].join('\n');

  function parse(text) {
    var m = String(text || '').match(/\{[\s\S]*\}/); if (!m) return null;
    try { var d = JSON.parse(m[0]); } catch (e) { return null; }
    if (!d || typeof d.summary !== 'string') return null;
    var arr = function (x) { return Array.isArray(x) ? x : []; };
    return {
      summary: mask(d.summary).slice(0, 400),
      compress: arr(d.compress).filter(function (c) { return c && c.text && /^(semantic|procedural|preference)$/.test(c.layer); }).slice(0, 5),
      patterns: arr(d.patterns).map(String).filter(Boolean).slice(0, 3),
      forget: arr(d.forget).map(String).slice(0, 8),
      store: /^(local|cloud|both|telegram)$/.test(d.store) ? d.store : 'local',
      why: mask(String(d.why || '')).slice(0, 160)
    };
  }

  /* ── 3. ВІДКЛАДЕННЯ ─────────────────────────────────────────────────── */
  function put(layer, text) {
    if (!window.MEM7 || !MEM7.add) return null;
    var t = mask(text).slice(0, 300), rec = layer === 'procedural' ? { name: t.slice(0, 80), steps: t, tags: 'dream' }
      : layer === 'preference' ? { k: t, v: '', cat: 'dream' } : layer === 'episodic' ? { event: bi('Сон: ', 'Dream: ') + t, tags: 'dream' } : { fact: t, cat: 'dream' };
    try { var it = MEM7.add(layer, rec, { src: 'dream' }); return it && it.id; } catch (e) { return null; }
  }
  function apply(d, known) {
    var res = { mem: [], proposed: 0, forget: [], store: d.store, storeNote: '' };
    var ep = put('episodic', d.summary); if (ep) res.mem.push({ layer: 'episodic', id: ep });
    d.compress.forEach(function (c) {
      var from = (Array.isArray(c.from) ? c.from : []).filter(function (id) { return known[id]; });
      if (!from.length) return;                                  /* без опори на записи — не кладемо */
      var id = put(c.layer, c.text); if (id) res.mem.push({ layer: c.layer, id: id });
    });
    d.patterns.forEach(function (p) { try { if (window.SXSUBJ && SXSUBJ.propose(p, 'dream')) res.proposed++; } catch (e) {} });
    res.forget = d.forget.filter(function (id) { return known[id] && !known[id].pin; })
      .map(function (id) { return { id: id, layer: known[id].layer, t: known[id].t }; });
    if (d.store === 'cloud' || d.store === 'both') {
      var st = null; try { st = window.SBSYNC && SBSYNC.status(); } catch (e) {}
      if (st && st.online && !st.noSession && SBSYNC.sync) { try { SBSYNC.sync(); res.storeNote = bi('синхронізацію з Supabase запущено', 'Supabase sync started'); } catch (e) { res.storeNote = bi('помилка синхронізації', 'sync error'); } }
      else if (st && st.noSession) res.storeNote = bi('немає входу в акаунт — лишилось локально', 'not signed in — kept local');
      else res.storeNote = bi('хмара недоступна — лишилось локально', 'cloud unavailable — kept local');
    } else if (d.store === 'telegram') {
      res.tg = d.summary;
      res.storeNote = bi('чернетка для Telegram — відправляє людина', 'Telegram draft — the human sends it');
    } else res.storeNote = bi('локально', 'local');
    return res;
  }

  /* ── СОН ────────────────────────────────────────────────────────────── */
  function dream(trigger) {
    if (busy) return Promise.resolve(null);
    if (!window.LLMHub || !LLMHub.ready()) { setPhase(bi('НЕМАЄ ПРОВАЙДЕРА', 'NO PROVIDER')); return Promise.resolve(null); }
    if (trigger === 'idle' && runsToday() >= cfg.maxPerDay) { setPhase(bi('ЛІМІТ СНІВ НА ДОБУ', 'DAILY DREAM LIMIT')); return Promise.resolve(null); }
    var g = gather();
    if (g.recs.length + g.chat.length < 4) { setPhase(bi('ЗАМАЛО ПАМʼЯТІ ДЛЯ СНУ', 'NOT ENOUGH MEMORY')); return Promise.resolve(null); }
    busy = true; setPhase(bi('СОН · 1/3 ЗБІР', 'DREAM · 1/3 GATHER'));
    var known = {}; g.recs.forEach(function (r) { known[r.id] = r; });
    var body = 'ПАМʼЯТЬ (' + g.recs.length + '):\n' + g.recs.map(function (r) { return '[' + r.id + '|' + r.layer + (r.pin ? '|pin' : '') + '] ' + r.t; }).join('\n') +
      (function () { try { var d = (window.SXEMB && SXEMB.dupes) ? SXEMB.dupes(10).filter(function (p) { return known[p.a] && known[p.b]; }) : []; return d.length ? '\n\nМАЙЖЕ-ДУБЛІ (вектори, cos):\n' + d.map(function (p) { return p.cos + ' [' + p.a + '] ≈ [' + p.b + ']'; }).join('\n') : ''; } catch (e) { return ''; } })() +
      (g.chat.length ? '\n\nОСТАННІЙ ДІАЛОГ:\n' + g.chat.join('\n') : '') + (g.routes ? '\n\nМАРШРУТИ:\n' + g.routes : '');
    setPhase(bi('СОН · 2/3 СТИСК', 'DREAM · 2/3 COMPRESS'));
    var t0 = Date.now();
    return ((window.CORE && CORE.DREAM && CORE.DREAM.run) ? CORE.DREAM.run(SYS, body) : LLMHub.stream(SYS, [{ role: 'user', content: body }], null, null)).then(function (r) {  /* CORE: модель і бюджет сну — вибір людини */
      try { var u = (typeof sxUsage === 'function') ? sxUsage(r, SYS, body) : null; if (u) SX_ID.addUsage(r.provider, r.model || '—', u.tin, u.tout, u.est); } catch (e) {}
      var d = parse(r.text);
      if (!d) { setPhase(bi('МОДЕЛЬ ПОВЕРНУЛА НЕ JSON', 'MODEL DID NOT RETURN JSON')); return null; }
      setPhase(bi('СОН · 3/3 ВІДКЛАДЕННЯ', 'DREAM · 3/3 STORE'));
      var res = apply(d, known);
      var entry = { ts: Date.now(), day: today(), trigger: trigger || 'manual', ms: Date.now() - t0, provider: r.provider, model: r.model || '',
        inN: g.recs.length, summary: d.summary, why: d.why, store: res.store, storeNote: res.storeNote,
        mem: res.mem, proposed: res.proposed, forget: res.forget, tg: res.tg || '' };
      log.push(entry); saveLog();
      try { if (window.SX_JOURNAL && SX_JOURNAL.addAuto) SX_JOURNAL.addAuto('СОН · ' + d.summary); } catch (e) {}
      setPhase(bi('ПРОКИНУВСЯ · ', 'AWAKE · ') + new Date().toLocaleTimeString());
      return entry;
    }, function (e) { setPhase(bi('ПОМИЛКА: ', 'ERROR: ') + String((e && e.message) || e).slice(0, 60)); return null; })
      .then(function (x) { busy = false; paint(); return x; }, function (e) { busy = false; paint(); throw e; });
  }

  /* ── ТРИГЕР «ПО ТИШІ» ───────────────────────────────────────────────── */
  function touch() { lastAct = Date.now(); }
  function auto(on) {
    cfg.auto = !!on; saveCfg();
    try { localStorage.setItem('sx_dream_auto', JSON.stringify(!!on)); } catch (e) {}
    if (tick) { clearInterval(tick); tick = null; }
    if (on) tick = setInterval(function () {
      if (!busy && Date.now() - lastAct >= cfg.idleMin * 60000) { lastAct = Date.now(); dream('idle'); }
    }, 60000);
    var cb = $('dream-auto'); if (cb) cb.checked = !!on;
    paint();
  }

  /* ── ДІЇ ЛЮДИНИ ─────────────────────────────────────────────────────── */
  function forgetOne(ts, id) {
    var e = log.filter(function (x) { return x.ts === ts; })[0]; if (!e) return;
    var f = e.forget.filter(function (x) { return x.id === id; })[0]; if (!f) return;
    if (!window.confirm(bi('Видалити запис із памʼяті?\n\n', 'Delete this memory record?\n\n') + f.t)) return;
    try { if (window.MEM7 && MEM7.del) MEM7.del(f.layer, id); } catch (er) {}
    f.done = 'deleted'; saveLog(); paint();
  }
  function keepOne(ts, id) {
    var e = log.filter(function (x) { return x.ts === ts; })[0]; if (!e) return;
    e.forget.forEach(function (x) { if (x.id === id) x.done = 'kept'; }); saveLog(); paint();
  }

  /* ── UI у вкладці «Розвиток» ────────────────────────────────────────── */
  var css = document.createElement('style');
  css.textContent = '#dream2 .d2{border:1px solid rgba(168,85,247,.25);border-radius:12px;padding:12px 14px;margin:12px 0;background:rgba(168,85,247,.04)}' +
    '#dream2 h4{margin:0 0 8px;font:600 11px/1.4 var(--mono,monospace);letter-spacing:.14em;color:var(--p,#a855f7)}' +
    '#dream2 .kv{display:flex;justify-content:space-between;gap:10px;font-size:12px;padding:2px 0;color:rgba(255,255,255,.7)}#dream2 .kv b{font-family:var(--mono,monospace);font-weight:500;color:#fff;text-align:right}' +
    '#dream2 .it{font-size:12px;line-height:1.55;color:rgba(255,255,255,.82);padding:8px 0;border-top:1px solid rgba(255,255,255,.06)}' +
    '#dream2 .it i{font-style:normal;opacity:.5;font:10px var(--mono,monospace)}#dream2 .fg{display:flex;gap:6px;align-items:flex-start;margin-top:6px;font-size:11px;color:rgba(255,255,255,.6)}#dream2 .fg span{flex:1}' +
    '#dream2 button{background:none;border:1px solid rgba(255,255,255,.18);color:#fff;border-radius:8px;padding:5px 9px;font-size:11px;cursor:pointer}' +
    '#dream2 input[type=number]{width:70px;background:rgba(0,0,0,.35);color:#fff;border:1px solid rgba(255,255,255,.12);border-radius:6px;padding:4px}' +
    '#dream2 .note{font-size:11px;line-height:1.6;color:rgba(255,255,255,.42)}';

  function paint() {
    var host = $('dream2'); if (!host) return;
    var st = null; try { st = window.SBSYNC && SBSYNC.status(); } catch (e) {}
    var last = log.slice(-5).reverse();
    var h = '<div class="d2"><h4>☾ ' + bi('СОН', 'DREAM') + '</h4>' +
      '<div class="note">' + bi('Збір → стиск → відкладення. Куди класти виклад — вирішує SYNTHES. Патерни йдуть у CORE кандидатами, видалення — лише твоїм рішенням.', 'Gather → compress → store. SYNTHES decides where the digest goes. Patterns go to CORE as candidates; deletions only by your decision.') + '</div>' +
      '<div class="kv"><span>' + bi('Стан', 'State') + '</span><b>' + esc(phase || '—') + '</b></div>' +
      '<div class="kv"><span>' + bi('Снів сьогодні', 'Dreams today') + '</span><b>' + runsToday() + ' / ' + cfg.maxPerDay + '</b></div>' +
      '<div class="kv"><span>' + bi('Хмара', 'Cloud') + '</span><b>' + (st ? 'SBSYNC · ' + (st.online ? bi('мережа є', 'network up') : bi('офлайн', 'offline')) + ' · ↑' + (st.pushed || 0) + (st.errors ? ' · err ' + st.errors : '') : bi('не підключено', 'not connected')) + '</b></div>' +
      '<div class="kv"><span>' + bi('Засинати після тиші, хв', 'Sleep after silence, min') + '</span><b><input type="number" min="5" max="240" data-d2="idleMin" value="' + cfg.idleMin + '"></b></div>' +
      '<div class="kv"><span>' + bi('Максимум снів на добу', 'Max dreams per day') + '</span><b><input type="number" min="1" max="48" data-d2="maxPerDay" value="' + cfg.maxPerDay + '"></b></div>' +
      '<div style="margin-top:8px"><button type="button" data-d2act="run"' + (busy ? ' disabled' : '') + '>☾ ' + bi('Заснути зараз', 'Sleep now') + '</button></div></div>';
    if (last.length) {
      h += '<div class="d2"><h4>' + bi('ОСТАННІ СНИ', 'RECENT DREAMS') + '</h4>' + last.map(function (e) {
        var open = e.forget.filter(function (f) { return !f.done; });
        return '<div class="it"><i>' + new Date(e.ts).toLocaleString() + ' · ' + esc(e.trigger) + ' · ' + esc(e.provider || '') + ' · ' + e.inN + bi(' записів', ' records') + '</i><br>' + esc(e.summary) +
          '<br><i>→ ' + esc(e.store) + (e.why ? ' — ' + esc(e.why) : '') + ' · ' + esc(e.storeNote) + ' · MEM7 +' + e.mem.length + ' · ' + bi('патернів', 'patterns') + ' ' + e.proposed + '</i>' +
          (e.tg ? '<div class="fg"><span>✉ ' + esc(e.tg) + '</span><button type="button" data-d2copy="' + e.ts + '">' + bi('копіювати', 'copy') + '</button></div>' : '') +
          open.map(function (f) { return '<div class="fg"><span>✕? [' + esc(f.layer) + '] ' + esc(f.t) + '</span><button type="button" data-d2del="' + e.ts + '|' + esc(f.id) + '">' + bi('видалити', 'delete') + '</button><button type="button" data-d2keep="' + e.ts + '|' + esc(f.id) + '">' + bi('лишити', 'keep') + '</button></div>'; }).join('') +
          (e.proposed ? '<div class="fg"><span>' + bi('Нові патерни чекають у CORE', 'New patterns wait in CORE') + '</span><button type="button" data-d2act="core">CORE →</button></div>' : '') + '</div>';
      }).join('') + '</div>';
    }
    host.innerHTML = h;
  }
  function onClick(e) {
    var b = e.target && e.target.closest && e.target.closest('#dream2 button'); if (!b) return;
    var a = b.getAttribute('data-d2act');
    if (a === 'run') { dream('manual'); return; }
    if (a === 'core') { try { (window.SXDOCK && SXDOCK.open) ? SXDOCK.open('lab', 'subject') : SXCanon.go('sintez', 'subject'); } catch (_) {} return; }
    var d = b.getAttribute('data-d2del'); if (d) { var x = d.split('|'); forgetOne(+x[0], x[1]); return; }
    var k = b.getAttribute('data-d2keep'); if (k) { var y = k.split('|'); keepOne(+y[0], y[1]); return; }
    var c = b.getAttribute('data-d2copy'); if (c) { var en2 = log.filter(function (x) { return x.ts === +c; })[0]; if (en2 && navigator.clipboard) navigator.clipboard.writeText(en2.tg).catch(function () {}); }
  }
  function onChange(e) {
    var t = e.target; if (!t || !t.getAttribute) return; var k = t.getAttribute('data-d2'); if (!k) return;
    var v = Math.round(+t.value); if (!isFinite(v)) return;
    cfg[k] = k === 'idleMin' ? Math.min(240, Math.max(5, v)) : Math.min(48, Math.max(1, v)); saveCfg(); paint();
  }

  function mount() {
    var out = $('dream-out'); if (!out || $('dream2')) return;
    var box = document.createElement('div'); box.id = 'dream2'; out.parentNode.insertBefore(box, out);
    var ttl = document.querySelector('#tab-dream .sec-ttl'); if (ttl) { ttl.setAttribute('data-bi-uk', 'DREAMLAYER — СОН SYNTHES'); ttl.setAttribute('data-bi-en', 'DREAMLAYER — SYNTHES DREAM'); ttl.textContent = bi('DREAMLAYER — СОН SYNTHES', 'DREAMLAYER — SYNTHES DREAM'); }
    var lb = document.querySelector('#dream-auto + span'); if (lb) { lb.removeAttribute('data-bi-uk'); lb.removeAttribute('data-bi-en'); lb.textContent = bi('засинати по тиші', 'sleep on silence'); }
    paint();
  }

  function selftest() {
    var rows = [], ok = true;
    function t(n, v, d) { rows.push((v ? '✓ ' : '✗ ') + n + (d ? ' — ' + d : '')); if (!v) ok = false; }
    t('SX_DREAM перехоплено', !!(window.SX_DREAM && SX_DREAM.run === dream));
    t('MEM7 доступна', !!window.MEM7);
    t('SXSUBJ для патернів', !!(window.SXSUBJ && SXSUBJ.propose));
    t('панель #dream2', !!$('dream2'));
    var p = parse('x {"summary":"s","compress":[{"layer":"root","text":"bad"}],"patterns":["p"],"forget":["a"],"store":"mars"} y');
    t('парсер відсікає чужий шар і store', !!p && p.compress.length === 0 && p.store === 'local');
    t('маска ключів', mask('key sk-abcdefghijklmnopqrstu') === 'key [MASKED]');
    var a = apply({ summary: '', compress: [{ layer: 'semantic', text: 'z', from: ['nope'] }], patterns: [], forget: ['nope'], store: 'local' }, {});
    t('без опори на записи нічого не кладе й не видаляє', a.mem.length <= 1 && a.forget.length === 0);
    console.log('[SXDREAM2 ' + V + ']\n' + rows.join('\n'));
    return { ok: ok, rows: rows, version: V };
  }
  function off() {
    if (tick) { clearInterval(tick); tick = null; }
    if (prev && window.SX_DREAM) { SX_DREAM.run = prev.run; SX_DREAM.toggleAuto = prev.toggleAuto; }
    var b = $('dream2'); if (b) b.remove();
    delete window.SXDREAM2; return 'DreamLayer 2 знято, попередній розбір повернуто';
  }

  window.SXDREAM2 = { V: V, cfg: cfg, dream: dream, auto: auto, log: function () { return log.slice(); }, gather: gather, selftest: selftest, off: off };

  function start() {
    document.head.appendChild(css);
    if (window.SX_DREAM) {
      prev = { run: SX_DREAM.run, toggleAuto: SX_DREAM.toggleAuto };
      SX_DREAM.run = dream; SX_DREAM.toggleAuto = auto;
      SXDREAM2.legacy = prev.run;
    }
    if (window.SXOUT && SXOUT.off) { /* старий авто-таймер SXOUT більше не потрібен: тригер тепер «по тиші» */ }
    ['keydown', 'pointerdown', 'touchstart'].forEach(function (ev) { document.addEventListener(ev, touch, { passive: true }); });
    document.addEventListener('click', onClick); document.addEventListener('change', onChange);
    var was = false; try { was = !!JSON.parse(localStorage.getItem('sx_dream_auto') || 'false'); } catch (e) {}
    if (prev && prev.toggleAuto) { try { prev.toggleAuto(false); } catch (e) {} }   /* гасимо старі інтервали */
    auto(was || cfg.auto);
    mount(); setInterval(function () { if (!$('dream2')) mount(); }, 3000);
    console.log('[SXDREAM2 ' + V + '] сон: збір → стиск → відкладення · відкат: SXDREAM2.off()');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(start, 50); }, { once: true });
  else setTimeout(start, 50);
})();
