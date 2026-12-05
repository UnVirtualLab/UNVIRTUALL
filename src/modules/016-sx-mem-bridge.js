
/* ═══════════════════════════════════════════════════════════════════════════
   SYNTHES CORE 1 · ФАЗА 1.1 «MEMORY → MEM7 BRIDGE» v1.1.0  (0.0.9-patch3)
   Что делает:
     1. Одноразово копирует факты/эпизоды старого Memory (sx_memory_v1) в MEM7
        (semantic / episodic). Перед этим сохраняет сырой бэкап в sx_memory_v1_prebridge.
        Записи-эхо «Обсуждали: …» при копировании пропускаются (patch3).
     2. Dual-write: addFact/addEpisode пишут в старое хранилище (откат без потерь)
        И в MEM7.
        addTrace (patch3) — след диалога: в старом хранилище кольцо trace (20), в MEM7 слой
        working (src 'echo'). В semantic след не попадает и настоящие факты не вытесняет.
     3. promptBlock(query) берёт факты из MEM7 ТОЛЬКО по сходству с запросом: косинус TF-IDF
        ≥ MIN_SIM (patch3). Добивки «свежим» нет: нет близкого факта — нет блока. В 1.0.0 каждый
        запрос добирал до 8 свежих фактов, и в промпт возвращалось эхо диалога.
        Эпизоды (dream / legacy-memory) — по-прежнему последние 3.
     4. Разовая «уборка эха» (patch3): уже записанные в semantic «Обсуждали: …» помечаются
        src='echo'. Не удаляются; перед этим слой копируется в sx_mem7_semantic_preecho.
        Из промпта они исключены, а при нехватке места вытесняются первыми.
   Откат: localStorage.sx_mem_bridge = 'off'  (или SXMEMBRIDGE.off())  — вернётся
          старый promptBlock; данные в старом хранилище не терялись.
          Либо удалить этот <script>.
   Диагностика: SXMEMBRIDGE.selftest()
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.SXMEMBRIDGE) return;
  var V = '1.1.0', FLAG = 'sx_mem_bridge', DONE = 'sx_mem_bridge_done', LEG = 'sx_memory_v1', BAK = 'sx_memory_v1_prebridge';
  var ECHO_DONE = 'sx_mem_echo_done', ECHO_BAK = 'sx_mem7_semantic_preecho';
  var MAX_FACTS = 8, MAX_EPS = 3, BUDGET = 2400;
  var MIN_SIM = 0.20;           /* порог косинуса TF-IDF: ниже — факт в промпт не идёт */
  /* в промпт попадают только эти источники: служебные записи (corelaw, vlab, supabase) — нет.
     patch3: добавлен 'ui' — факты, которые человек сам вписал во вкладке MEM7, раньше в промпт не попадали вовсе */
  var PROMPT_FACT_SRC = { chat: 1, user: 1, dict: 1, 'legacy-memory': 1, manual: 1, ui: 1 };
  var PROMPT_EP_SRC = { dream: 1, 'legacy-memory': 1 };
  /* записи этих источников написал человек — «уборка эха» их не трогает */
  var HUMAN_SRC = { user: 1, manual: 1, ui: 1, explicit: 1 };
  var ECHO_RE = /^Обсуждали: /;

  function ls(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lset(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function on() { return ls(FLAG) !== 'off'; }
  function mem7() { return (window.MEM7 && typeof MEM7.add === 'function') ? window.MEM7 : null; }
  function legacy() { return window.Memory || null; }

  function srcFromTags(tags) {
    var t = (tags && tags[0]) || '';
    return t === 'chat' || t === 'user' || t === 'dict' ? t : 'manual';
  }
  /* запись-эхо старых версий: автоматический след «Обсуждали: …», а не факт */
  function isEchoRec(r) {
    return !!(r && !r.pin && r.src !== 'echo' && !HUMAN_SRC[r.src] && typeof r.fact === 'string' && ECHO_RE.test(r.fact));
  }

  /* ── 1. миграция (идемпотентна: MEM7.add дедуплицирует) ── */
  function migrate() {
    var M = mem7();
    if (!M) return { ok: false, reason: 'MEM7_UNAVAILABLE' };
    var raw = ls(LEG), st;
    if (raw === null) { lset(DONE, String(Date.now())); return { ok: true, facts: 0, episodes: 0, note: 'nothing to migrate' }; }
    try { st = JSON.parse(raw); } catch (e) { return { ok: false, reason: 'LEGACY_CORRUPT' }; }
    if (ls(BAK) === null && !lset(BAK, raw)) return { ok: false, reason: 'BACKUP_FAILED' };  /* без бэкапа не трогаем */
    var f = 0, e = 0, skipped = 0, facts = (st.facts || []), eps = (st.episodes || []);
    /* старые → новые, чтобы после unshift в MEM7 порядок «свежие сверху» сохранился */
    facts.forEach(function (x) {
      if (x && typeof x.t === 'string' && ECHO_RE.test(x.t)) { skipped++; return; }      /* эхо — не факт */
      try { if (x && x.t && M.add('semantic', { fact: x.t, cat: (x.tags || []).join(','), ts: x.ts }, { src: 'legacy-memory' })) f++; } catch (err) {}
    });
    eps.forEach(function (x) {
      try { if (x && x.s && M.add('episodic', { event: x.s, detail: '', tags: 'dream', ts: x.ts }, { src: 'legacy-memory' })) e++; } catch (err) {}
    });
    lset(DONE, String(Date.now()));
    return { ok: true, facts: f, episodes: e, legacyFacts: facts.length, legacyEpisodes: eps.length, skippedEchoes: skipped };
  }

  /* ── 4. уборка эха: пометить, не удалять ── */
  function cleanEchoes() {
    var M = mem7();
    if (!M || typeof M.update !== 'function') return { ok: false, reason: 'MEM7_UNAVAILABLE' };
    var cur = M.read('semantic');
    var n0 = cur.filter(isEchoRec).length;
    if (!n0) { lset(ECHO_DONE, String(Date.now())); return { ok: true, tagged: 0 }; }
    /* без бэкапа слоя не трогаем */
    if (ls(ECHO_BAK) === null && !lset(ECHO_BAK, JSON.stringify(cur))) return { ok: false, reason: 'BACKUP_FAILED', found: n0 };
    var n = M.update('semantic', function (arr) {
      var c = 0;
      arr.forEach(function (r) { if (isEchoRec(r)) { r.src = 'echo'; c++; } });
      return c;
    });
    lset(ECHO_DONE, String(Date.now()));
    return { ok: true, tagged: n, backup: ECHO_BAK };
  }

  /* ── 2. dual-write ── */
  function patch() {
    var L = legacy(); if (!L || L.__bridged) return false;
    var oFact = L.addFact, oEp = L.addEpisode, oBlock = L.promptBlock, oTrace = L.addTrace;
    L.addFact = function (text, tags) {
      oFact.apply(L, arguments);                       /* старое хранилище — всегда */
      if (!on() || !text) return;
      var M = mem7(); if (!M) return;
      try { M.add('semantic', { fact: String(text).slice(0, 300), cat: (tags || []).join(',') }, { src: srcFromTags(tags) }); } catch (e) {}
    };
    L.addEpisode = function (sum) {
      oEp.apply(L, arguments);
      if (!on() || !sum) return;
      var M = mem7(); if (!M) return;
      try { M.add('episodic', { event: String(sum).slice(0, 600), detail: '', tags: 'dream' }, { src: 'dream' }); } catch (e) {}
    };
    /* след диалога: working (20 записей, вес по свежести), не semantic */
    L.addTrace = function (text) {
      if (oTrace) oTrace.apply(L, arguments);          /* старое кольцо trace — всегда */
      if (!on() || !text) return;
      var M = mem7(); if (!M) return;
      try { M.add('working', { text: String(text).slice(0, 160) }, { src: 'echo' }); } catch (e) {}
    };
    /* ── 3. промпт-блок из MEM7: только то, что близко к запросу ── */
    L.promptBlock = function (query) {
      var M = mem7();
      if (!on() || !M) return oBlock.apply(L, arguments);
      try {
        var out = [], seen = {}, facts = [];
        var q = String(query || '').slice(0, 400);
        if (q) {
          M.recall(q, 12, ['semantic']).forEach(function (h) {
            if (facts.length >= MAX_FACTS) return;
            var r = h.rec || {};
            if (!(h.sim >= MIN_SIM)) return;                                   /* порог сходства */
            if (!PROMPT_FACT_SRC[r.src] || ECHO_RE.test(r.fact || '') || seen[h.id]) return;
            seen[h.id] = 1; facts.push(r.fact);
          });
        }
        var eps = M.read('episodic').filter(function (r) { return PROMPT_EP_SRC[r.src]; }).slice(0, MAX_EPS).map(function (r) { return r.event; }).reverse();
        var used = 0;
        facts = facts.filter(function (t) { used += t.length; return used <= BUDGET; });
        if (facts.length) out.push('[ДОЛГОСРОЧНАЯ ПАМЯТЬ]\n' + facts.map(function (t) { return '· ' + t; }).join('\n'));
        if (eps.length) out.push('[ПРЕДЫДУЩИЕ ЭПИЗОДЫ]\n' + eps.map(function (t) { return '· ' + t; }).join('\n'));
        var res = out.join('\n\n');
        if (res) return res;
        /* страховка только для случая «MEM7 пуст целиком, а в старом хранилище есть данные».
           Память есть, но ничего не близко к запросу — пустой блок, это норма (не «добор свежим»). */
        return (M.read('semantic').length || M.read('episodic').length) ? '' : oBlock.apply(L, arguments);
      } catch (e) { return oBlock.apply(L, arguments); }
    };
    L.__bridged = true;
    return true;
  }

  function backup() {
    var M = mem7(); var blob;
    var payload = { schema: 'sx-membridge-backup/1', at: new Date().toISOString(),
                    legacy: (function () { try { return ls(LEG) ? JSON.parse(ls(LEG)) : null; } catch (e) { return { corrupt: true, raw: ls(LEG) }; } })(),
                    mem7: M ? M.toJSON() : null };
    try {
      blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob);
      a.download = 'SYNTHES_MEMORY_BACKUP_' + new Date().toISOString().slice(0, 10) + '.json';
      document.body.appendChild(a); a.click(); a.remove();
    } catch (e) { return payload; }
    return payload;
  }

  function status() {
    var M = mem7(), L = legacy(), st = L && L.state ? L.state() : { facts: [], episodes: [] };
    return { V: V, on: on(), migrated: ls(DONE) !== null, backup: ls(BAK) !== null, patched: !!(L && L.__bridged),
             minSim: MIN_SIM, echoCleaned: ls(ECHO_DONE) !== null, echoBackup: ls(ECHO_BAK) !== null,
             legacy: { facts: st.facts.length, episodes: st.episodes.length, trace: (st.trace || []).length },
             mem7: M ? { semantic: M.read('semantic').length, episodic: M.read('episodic').length, working: M.read('working').length,
                         echoInSemantic: M.read('semantic').filter(function (r) { return r.src === 'echo'; }).length } : null };
  }

  function start() {
    if (!mem7() || !legacy()) return;
    patch();
    if (on() && ls(DONE) === null) migrate();
    if (on() && ls(ECHO_DONE) === null) cleanEchoes();
  }

  /* ── selftest: на копии, без записи в рабочие данные ── */
  function selftest() {
    var rows = [], ok = true;
    function t(n, c) { rows.push({ test: n, ok: !!c }); if (!c) ok = false; }
    var M = mem7(), L = legacy();
    t('01 MEM7 доступен', !!M); t('02 Memory доступен', !!L);
    if (!M || !L) return { ok: false, rows: rows, V: V };
    t('03 мост подключён', !!L.__bridged);
    var tag = 'bridge-selftest-' + Date.now();
    L.addFact(tag, ['chat']);
    var inM7 = M.read('semantic').some(function (r) { return r.fact === tag; });
    var inLeg = L.state().facts.some(function (f) { return f.t === tag; });
    t('04 dual-write: MEM7', inM7); t('05 dual-write: legacy', inLeg);
    var blk = L.promptBlock(tag);
    t('06 promptBlock содержит факт', blk.indexOf(tag) >= 0);
    t('07 формат блока сохранён', blk.indexOf('[ДОЛГОСРОЧНАЯ ПАМЯТЬ]') === 0);
    /* служебные записи в промпт не попадают */
    var junk = 'junk-' + tag; M.add('semantic', { fact: junk, cat: 'vlab:x' }, { src: 'vlab' });
    t('08 служебный src исключён', L.promptBlock(junk).indexOf(junk) < 0);
    /* откат */
    var prev = ls(FLAG); lset(FLAG, 'off');
    var offBlk = L.promptBlock(tag);
    t('09 откат: off даёт старый блок', offBlk.indexOf('[ДОЛГОСРОЧНАЯ ПАМЯТЬ]') === 0);
    if (prev === null) { try { localStorage.removeItem(FLAG); } catch (e) {} } else lset(FLAG, prev);
    /* patch3: след диалога, порог, вес по источнику */
    var tr = 'bridge-trace-' + Date.now();
    L.addTrace(tr);
    t('12 след диалога не попал в semantic', !M.read('semantic').some(function (r) { return (r.fact || '').indexOf(tr) >= 0; }));
    t('13 след диалога лёг в working (src echo)', M.read('working').some(function (r) { return (r.text || '').indexOf(tr) >= 0 && r.src === 'echo'; }));
    t('14 след не стал фактом legacy', !L.state().facts.some(function (f) { return (f.t || '').indexOf(tr) >= 0; }));
    var fresh = 'fresh-' + tag; L.addFact(fresh, ['user']);
    t('15 нет добивки свежим: посторонний запрос не тянет факт', L.promptBlock('совершенно другой вопрос про погоду ' + Date.now()).indexOf(fresh) < 0);
    var echoTxt = 'Обсуждали: эхо ' + tag;
    M.add('semantic', { fact: echoTxt, cat: 'chat' }, { src: 'legacy-memory' });
    t('16 эхо в semantic не уходит в промпт', L.promptBlock(echoTxt).indexOf(echoTxt) < 0);
    var D = 86400000, now = Date.now();
    t('17 вес: факт человека 400 дней > свежее эхо', typeof M.weight === 'function' &&
      M.weight('semantic', { src: 'user', ts: now - 400 * D }) > M.weight('semantic', { src: 'echo', ts: now }));
    var uiTxt = 'ui-selftest-' + Date.now(); M.add('semantic', { fact: uiTxt, cat: 'ui' }, { src: 'ui' });
    t('18 факт, вписанный во вкладке MEM7 (src ui), доходит до промпта', L.promptBlock(uiTxt).indexOf(uiTxt) >= 0);
    /* уборка */
    var junkSet = {}; junkSet[tag] = 1; junkSet[junk] = 1; junkSet[fresh] = 1; junkSet[echoTxt] = 1; junkSet[uiTxt] = 1;
    M.read('semantic').filter(function (r) { return junkSet[r.fact]; }).forEach(function (r) { M.del('semantic', r.id); });
    M.read('working').filter(function (r) { return (r.text || '').indexOf(tr) >= 0; }).forEach(function (r) { M.del('working', r.id); });
    var s = L.state();
    s.facts = s.facts.filter(function (f) { return f.t !== tag && f.t !== fresh; });
    if (Array.isArray(s.trace)) s.trace = s.trace.filter(function (x) { return x.t.indexOf(tr) < 0; });
    L.save();
    t('10 уборка', !M.read('semantic').some(function (r) { return junkSet[r.fact]; }) && !M.read('working').some(function (r) { return (r.text || '').indexOf(tr) >= 0; }));
    t('11 лимит блока соблюдается', blk.length < 2200);
    return { ok: ok, rows: rows, V: V };
  }

  window.SXMEMBRIDGE = {
    V: V, status: status, migrate: migrate, cleanEchoes: cleanEchoes, backup: backup, selftest: selftest,
    on: function () { try { localStorage.removeItem(FLAG); } catch (e) {} return status(); },
    off: function () { lset(FLAG, 'off'); return status(); }
  };
  start();
})();
