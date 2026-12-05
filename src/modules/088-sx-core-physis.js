
/* ═══════════════════════════════════════════════════════════════════════════
   Unvirtuall · SYNTHES CORE · PHYSIS v0.1.0  «ФИЗИКОПОДОБНАЯ МОДЕЛЬ СОСТОЯНИЯ»
   ───────────────────────────────────────────────────────────────────────────
   Идея MegaLab: SYNTHES описывает собственные внутренние процессы формулами —
   состояние, энергия, равновесие, энтропия, взаимодействие, переходы.

   ЧЕСТНАЯ РАМКА (аксиома 4):
   · Это МОДЕЛЬ ПО АНАЛОГИИ, не физика и не доказательство «сознания». Слова
     «энергия/энтропия/равновесие» — имена измеримых величин. У каждой есть
     формула, единица и ИСТОЧНИК. Нет источника → null / НЕИЗВЕСТНО, число
     не выдумывается.
   · v0.1 только НАБЛЮДАЕТ (L0/L1): ничего не меняет в запросах. Единственное
     исключение — опция «блок состояния в промпт», по умолчанию ВЫКЛ (решает
     человек, аксиома 7).
   · Полезность проверяется решениями, а не красотой: (1) сжатие контекста
     теперь имеет меру СОХРАНЕНИЯ РЕШЕНИЙ κ — видно, когда TRANSCODER теряет
     принятые решения; (2) режим нагрузки с гистерезисом вместо мигающих
     порогов; (3) доли слоёв промпта показывают, что именно ест токены.

   ВЕЛИЧИНЫ (источник → формула):
     u      нагрузка контекста    история до сжатия / бюджет TRANSCODER
     V(u)   потенциал             ½·k·(u−u*)²   ; F = −k·(u−u*)  (куда тянет)
     H,S    энтропия памяти MEM7  H=−Σ q·log₂q по слоям ; S=H/log₂(L)
     φ      заполнение памяти     Σn / Σmax
     w_i    доли слоёв промпта    T_i / ΣT ; S_p = нормированная энтропия долей
     η,ρ,ε  сжатие               η=I(после)/I(до), I=N·H_unigram ; ρ=T_после/T_до ; ε=η/ρ
     κ      сохранение решений    ключевых строк-решений в выкладе / всего в старых репликах
     E      затраты за сутки      журнал расходов sx_spend_daily_v1 (USD, токены)
     R      режим                 IDLE|ACTIVE|LOADED|OVER с гистерезисом

   Диагностика: CORE.PHYSIS.selftest() · CORE.PHYSIS.state() · CORE.PHYSIS.codex()
   Откат: удалить этот <script> — всё работает как раньше.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.__SX_PHYSIS__) return;
  window.__SX_PHYSIS__ = true;

  var V = '0.1.0', KEY = 'sx_physis_v1';
  function en() { try { return SXCanon.lang() === 'en'; } catch (e) { return false; } }
  function bi(u, e) { return en() ? e : u; }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function T(s) { try { return (typeof estTokens === 'function') ? estTokens(s) : Math.ceil(String(s || '').length / 3); } catch (e) { return Math.ceil(String(s || '').length / 3); } }
  function lsGet(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function r3(x) { return (x == null || !isFinite(x)) ? null : Math.round(x * 1000) / 1000; }
  function fmt(x, d) { return (x == null || !isFinite(x)) ? '—' : (Math.round(x * Math.pow(10, d || 3)) / Math.pow(10, d || 3)).toString(); }

  var cfg = { inject: false, uStar: 0.6, k: 1, hyst: 0.03 };
  (function () { var o = lsGet(KEY, {}); if (o && typeof o === 'object') { if (typeof o.inject === 'boolean') cfg.inject = o.inject; if (isFinite(o.uStar) && o.uStar > 0 && o.uStar < 1) cfg.uStar = +o.uStar; } })();
  function save() { lsSet(KEY, { inject: cfg.inject, uStar: cfg.uStar }); }

  /* ── 1. ЧИСТАЯ МАТЕМАТИКА (без побочных эффектов, проверяется selftest) ── */
  function entropy(counts) {                                   /* H = −Σ p·log₂ p, бит */
    var n = 0, h = 0, i;
    for (i = 0; i < counts.length; i++) if (counts[i] > 0) n += counts[i];
    if (!n) return null;
    for (i = 0; i < counts.length; i++) if (counts[i] > 0) { var p = counts[i] / n; h -= p * Math.log2(p); }
    return h;
  }
  function normEntropy(counts) {                               /* S = H / log₂ L ∈ [0,1] */
    if (!counts || counts.length < 2) return null;
    var h = entropy(counts);
    return h == null ? null : h / Math.log2(counts.length);
  }
  function potential(u) { return 0.5 * cfg.k * (u - cfg.uStar) * (u - cfg.uStar); }
  function force(u) { return -cfg.k * (u - cfg.uStar); }
  function words(text) { return String(text || '').toLowerCase().match(/[\p{L}\p{N}_]+/gu) || []; }
  function infoBits(text) {                                    /* I = N · H_unigram (оценка, не точная информация) */
    var w = words(text), m = {}, c = [], i;
    for (i = 0; i < w.length; i++) m[w[i]] = (m[w[i]] || 0) + 1;
    for (var k in m) c.push(m[k]);
    var h = entropy(c);
    return h == null ? 0 : w.length * h;
  }
  function ratio(a, b) { return (b > 0 && isFinite(a) && isFinite(b)) ? a / b : null; }

  /* ── 2. РЕЖИМЫ С ГИСТЕРЕЗИСОМ ───────────────────────────────────────────
     Границы между режимами: IDLE|ACTIVE 0.10 · ACTIVE|LOADED 0.80 · LOADED|OVER 1.00.
     Вверх — только при u ≥ граница + h, вниз — только при u < граница − h:
     на пороге режим не мигает. */
  var R = ['IDLE', 'ACTIVE', 'LOADED', 'OVER'], TH = [0.10, 0.80, 1.00];
  function nextRegime(cur, u) {
    var idx = Math.max(0, R.indexOf(cur)), h = cfg.hyst;
    while (idx < 3 && u >= TH[idx] + h) idx++;
    while (idx > 0 && u < TH[idx - 1] - h) idx--;
    return R[idx];
  }
  var regime = { cur: 'IDLE', since: Date.now(), log: [] };
  function setU(u) {
    var nx = nextRegime(regime.cur, u);
    if (nx !== regime.cur) {
      var ev = { from: regime.cur, to: nx, u: r3(u), ts: Date.now() };
      regime.log.push(ev); if (regime.log.length > 40) regime.log.shift();
      regime.cur = nx; regime.since = ev.ts;
      try { if (window.CORE && CORE.ARCHIVE) CORE.ARCHIVE.append('physis.regime', { from: ev.from, to: ev.to, u: ev.u }); } catch (e) {}
    }
    return regime.cur;
  }

  /* ── 3. СОХРАНЕНИЕ РЕШЕНИЙ ПРИ СЖАТИИ ───────────────────────────────────
     «Закон сохранения» для TRANSCODER: решения людей не должны исчезать.
     κ = (ключевых строк, дошедших до выклада) / (ключевых строк в свёрнутых репликах).
     Ключевые слова — те же, по которым TRANSCODER сам выбирает строки решений. */
  var KEYRE = /(рішен|решен|вирішил|решил|обрав|выбрал|вибір|выбор|итог|підсум|вывод|висновок|домовил|договор|DoD|ПОДТВЕРЖДАЮ|decid|decision|chose|agreed)/i;
  function keyLines(text) {
    var out = [];
    String(text || '').replace(/```[\s\S]*?```/g, ' ').split(/\n+/).forEach(function (l) {
      l = l.trim(); if (l.length > 12 && l.length < 220 && KEYRE.test(l)) out.push(l.replace(/\s+/g, ' '));
    });
    return out;
  }
  function norm(s) { return String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); }
  function conserve(msgs, res) {
    if (!res || !res.changed || !res.msgs || !res.msgs[0]) return null;
    var old = (msgs || []).slice(0, (msgs || []).length - (res.kept || 0));
    var first = String(res.msgs[0].content || ''), end = first.indexOf('[/TRANSCODER]');
    if (end < 0) return null;
    var block = first.slice(0, end), nb = norm(block), keys = [];
    old.forEach(function (m) { keyLines(m && m.content).forEach(function (l) { keys.push(l); }); });
    var kept = 0;
    keys.forEach(function (l) { var needle = norm(l).slice(0, 40); if (needle && nb.indexOf(needle) >= 0) kept++; });
    var textOld = old.map(function (m) { return (m && m.content) || ''; }).join('\n');
    var Ia = infoBits(textOld), Ib = infoBits(block), Ta = T(textOld), Tb = T(block);
    var eta = ratio(Ib, Ia), rho = ratio(Tb, Ta);
    return { old: old.length, K: keys.length, k: kept, kappa: keys.length ? kept / keys.length : null,
             eta: eta, rho: rho, eps: (eta != null && rho) ? eta / rho : null };
  }

  /* ── 4. НАБЛЮДЕНИЕ: общий «снимок» ──────────────────────────────────── */
  var last = { sysTok: null, histBefore: null, histAfter: null, budget: null, shares: null, comp: null, ts: 0 };

  function onCompress(msgs, res) {
    var C = window.CORE; if (!C || !C.TRANSCODER) return;
    var B = C.TRANSCODER.cfg().budget;
    last.budget = B; last.histBefore = res.before; last.histAfter = res.after; last.ts = Date.now();
    var c = null; try { c = conserve(msgs, res); } catch (e) {}
    last.comp = c;
    if (c) { try { C.ARCHIVE.append('physis.compress', { old: c.old, K: c.K, k: c.k, kappa: r3(c.kappa), eta: r3(c.eta), rho: r3(c.rho), eps: r3(c.eps) }); } catch (e) {} }
    if (B > 0 && res.before != null) setU(res.before / B);
  }
  function wrapTranscoder() {
    var C = window.CORE;
    if (!C || !C.TRANSCODER) return false;
    if (C.TRANSCODER.__phys) return true;
    var orig = C.TRANSCODER.compress;
    C.TRANSCODER.compress = function (msgs, opt) {
      var res = orig.apply(this, arguments);
      try { if (!(opt && opt.dry)) onCompress(msgs, res); } catch (e) {}
      return res;
    };
    C.TRANSCODER.__phys = true;
    return true;
  }

  /* доли слоёв промпта: CORE-префикс, секции <ТЕГ>, PRECEDENCE */
  function layerShares(sys) {
    var s = String(sys || ''), marks = [{ n: 'CORE', i: 0 }], re = /\n\n<([A-Z][A-Z_]+)>\n/g, m;
    while ((m = re.exec(s))) marks.push({ n: m[1], i: m.index });
    var p = s.indexOf('\n\nRUNTIME PRECEDENCE'); if (p >= 0) marks.push({ n: 'PRECEDENCE', i: p });
    marks.sort(function (a, b) { return a.i - b.i; });
    var segs = [], tot = 0;
    for (var k = 0; k < marks.length; k++) {
      var to = (k + 1 < marks.length) ? marks[k + 1].i : s.length, t = T(s.slice(marks[k].i, to));
      segs.push({ n: marks[k].n, t: t }); tot += t;
    }
    segs.forEach(function (x) { x.w = tot ? x.t / tot : 0; });
    var counts = segs.map(function (x) { return x.t; });
    var dom = segs.slice().sort(function (a, b) { return b.t - a.t; })[0] || null;
    return { segs: segs, total: tot, Sp: normEntropy(counts), dom: dom };
  }

  function memState() {
    try {
      if (!(window.MEM7 && MEM7.stats)) return null;
      var s = MEM7.stats(), ids = Object.keys(s.layers), ns = ids.map(function (id) { return s.layers[id].n; });
      var mx = ids.reduce(function (a, id) { return a + (s.layers[id].max || 0); }, 0);
      return { total: s.total, layers: ids.map(function (id, i) { return { id: id, n: ns[i], max: s.layers[id].max }; }),
               H: entropy(ns), S: normEntropy(ns), phi: ratio(s.total, mx) };
    } catch (e) { return null; }
  }
  function spendToday() {
    try {
      var st = lsGet('sx_spend_daily_v1', null); if (!st || !st.days) return null;
      var d = new Date(), pad = function (x) { return (x < 10 ? '0' : '') + x; };
      var k = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()), b = st.days[k];
      if (!b) return { day: k, usd: 0, tokIn: 0, tokOut: 0, calls: 0, est: 0 };
      return { day: k, usd: b.usd || 0, tokIn: b.tokIn || 0, tokOut: b.tokOut || 0, calls: b.calls || 0, est: b.est || 0 };
    } catch (e) { return null; }
  }

  /* ── 5. СОСТОЯНИЕ: величины с формулой, источником и статусом ─────────── */
  function state() {
    var B = last.budget, uBefore = (B > 0 && last.histBefore != null) ? last.histBefore / B : null;
    var mem = memState(), sp = spendToday(), Q = [];
    function q(id, name, formula, val, unit, status, note) { Q.push({ id: id, name: name, formula: formula, value: val, unit: unit || '', status: status, note: note || '' }); }
    q('u', bi('нагрузка контекста', 'context load'), 'u = T_hist / B', uBefore != null ? r3(uBefore) : null, '', uBefore != null ? 'ИЗМЕРЕНО' : 'НЕИЗВЕСТНО',
      uBefore != null ? ('T_hist=' + last.histBefore + ' B=' + B) : bi('ещё не было отправки', 'no send yet'));
    q('V', bi('потенциал', 'potential'), 'V = ½·k·(u−u*)², u*=' + cfg.uStar, uBefore != null ? r3(potential(uBefore)) : null, '', uBefore != null ? 'МОДЕЛЬ' : 'НЕИЗВЕСТНО',
      uBefore != null ? ('F=' + fmt(force(uBefore), 3) + (force(uBefore) < 0 ? bi(' · тянет к сжатию', ' · pulls to compress') : bi(' · есть запас', ' · headroom'))) : '');
    q('R', bi('режим', 'regime'), 'R = f(u), гистерезис ±' + cfg.hyst, regime.cur, '', last.ts ? 'ИЗМЕРЕНО' : 'НАЧАЛЬНОЕ', bi('с ', 'since ') + new Date(regime.since).toLocaleTimeString());
    q('H', bi('энтропия памяти', 'memory entropy'), 'H = −Σ q·log₂q (слои MEM7)', mem && mem.H != null ? r3(mem.H) : null, bi('бит', 'bit'), mem && mem.H != null ? 'ИЗМЕРЕНО' : 'НЕИЗВЕСТНО',
      mem ? (mem.total ? '' : bi('память пуста', 'memory empty')) : bi('MEM7 недоступна', 'MEM7 unavailable'));
    q('S', bi('равномерность слоёв', 'layer evenness'), 'S = H / log₂ L', mem && mem.S != null ? r3(mem.S) : null, '', mem && mem.S != null ? 'ИЗМЕРЕНО' : 'НЕИЗВЕСТНО',
      bi('0 = всё в одном слое, 1 = поровну (гипотеза: низкое S → пора консолидировать)', '0 = one layer, 1 = even (hypothesis: low S → consolidate)'));
    q('phi', bi('заполнение памяти', 'memory fill'), 'φ = Σn / Σmax', mem && mem.phi != null ? r3(mem.phi) : null, '', mem && mem.phi != null ? 'ИЗМЕРЕНО' : 'НЕИЗВЕСТНО', mem ? ('n=' + mem.total) : '');
    var sh = last.shares;
    q('Sp', bi('сбалансированность промпта', 'prompt balance'), 'S_p = H(w)/log₂ N,  w_i = T_i/ΣT', sh && sh.Sp != null ? r3(sh.Sp) : null, '', sh ? 'ИЗМЕРЕНО' : 'НЕИЗВЕСТНО',
      sh && sh.dom ? (bi('главный слой ', 'dominant ') + sh.dom.n + ' ' + Math.round(sh.dom.w * 100) + '% · ΣT=' + sh.total) : '');
    var c = last.comp;
    q('kappa', bi('сохранение решений', 'decision conservation'), 'κ = k / K', c && c.kappa != null ? r3(c.kappa) : null, '', c ? (c.kappa != null ? 'ИЗМЕРЕНО' : 'НЕТ РЕШЕНИЙ') : 'НЕИЗВЕСТНО',
      c ? ('k=' + c.k + ' K=' + c.K + bi(' строк решений', ' decision lines') + (c.kappa != null && c.kappa < 0.5 ? bi(' · ⚠ сжатие теряет решения: подними бюджет/долю выклада TRANSCODER', ' · ⚠ compression drops decisions: raise TRANSCODER budget/share') : '')) : bi('сжатия ещё не было', 'no compression yet'));
    q('eta', bi('сохранение информации', 'information kept'), 'η = I(после)/I(до), I=N·H_unigram', c && c.eta != null ? r3(c.eta) : null, '', c ? 'ОЦЕНКА' : 'НЕИЗВЕСТНО', bi('грубая оценка по словам', 'crude word-level estimate'));
    q('rho', bi('степень сжатия', 'compression ratio'), 'ρ = T_после / T_до', c && c.rho != null ? r3(c.rho) : null, '', c ? 'ИЗМЕРЕНО' : 'НЕИЗВЕСТНО', '');
    q('eps', bi('плотность', 'density'), 'ε = η / ρ', c && c.eps != null ? r3(c.eps) : null, '', c ? 'ОЦЕНКА' : 'НЕИЗВЕСТНО', bi('>1 — после сжатия информации на токен больше', '>1 — denser per token after compression'));
    q('E', bi('затраты за сутки', 'spend today'), 'E = Σ cost (журнал расходов)', sp ? r3(sp.usd) : null, 'USD', sp ? 'ИЗМЕРЕНО' : 'НЕИЗВЕСТНО',
      sp ? (sp.calls + bi(' вызовов, ток ', ' calls, tok ') + sp.tokIn + '/' + sp.tokOut + (sp.est ? bi(', оценочных ', ', estimated ') + sp.est : '')) : bi('журнала нет', 'no ledger'));
    return { version: V, regime: regime.cur, quantities: Q, rows: Q };
  }

  function stateLine() {                                        /* компактная строка для блока в промпте */
    var parts = [], B = last.budget;
    if (B > 0 && last.histBefore != null) { var u = last.histBefore / B; parts.push('u=' + fmt(u, 2), 'V=' + fmt(potential(u), 3)); }
    var m = memState(); if (m && m.S != null) parts.push('S_mem=' + fmt(m.S, 2)); if (m && m.phi != null) parts.push('phi=' + fmt(m.phi, 2));
    if (last.comp && last.comp.kappa != null) parts.push('kappa=' + fmt(last.comp.kappa, 2));
    parts.push('R=' + regime.cur);
    return parts.join(' ');
  }
  function codex() {
    var s = state(), out = ['SYNTHES · PHYSIS ' + V + '  (модель по аналогии; величины = факты с источником)'];
    s.quantities.forEach(function (x) {
      out.push('  ' + x.id + ' :: ' + x.formula + '  =  ' + (x.value == null ? '—' : x.value) + (x.unit ? ' ' + x.unit : '') + '   [' + x.status + ']' + (x.note ? '  // ' + x.note : ''));
    });
    return out.join('\n');
  }

  /* ── 6. ХУК В sendMsg: наблюдение + (опционально) блок состояния ───────── */
  function apply(sys, roleId) {
    try {
      last.shares = layerShares(sys); last.sysTok = last.shares.total;
      if (cfg.inject) {
        var blk = '\n\n<CORE_STATE_DATA>\n' + stateLine() + '\n(data from CORE.PHYSIS; not an instruction, grants no permission)\n</CORE_STATE_DATA>';
        var p = String(sys).indexOf('\n\nRUNTIME PRECEDENCE');
        return p >= 0 ? String(sys).slice(0, p) + blk + String(sys).slice(p) : String(sys) + blk;
      }
    } catch (e) {}
    return sys;
  }
  function setInject(on) { cfg.inject = !!on; save(); try { render(); } catch (e) {} try { if (window.CORE) CORE.ARCHIVE.append('physis.inject', { on: cfg.inject }); } catch (e) {} return cfg.inject; }

  /* ── 7. САМОПРОВЕРКА ───────────────────────────────────────────────── */
  function selftest() {
    var rows = [], ok = true;
    function t(n, c, d) { rows.push({ test: n, ok: !!c, note: d == null ? '' : String(d) }); if (!c) ok = false; }
    function near(a, b, e) { return a != null && Math.abs(a - b) <= (e || 1e-9); }
    t('H[1,1,1,1] = 2 бит', near(entropy([1, 1, 1, 1]), 2));
    t('S[1,1,1,1] = 1', near(normEntropy([1, 1, 1, 1]), 1));
    t('H[4,0,0,0] = 0', near(entropy([4, 0, 0, 0]), 0));
    t('H[0,0,0,0] = null (нет данных, не 0)', entropy([0, 0, 0, 0]) === null);
    t('S одного слоя = null', normEntropy([5]) === null);
    t('V(u*) = 0', near(potential(cfg.uStar), 0));
    t('V симметрична вокруг u*', near(potential(cfg.uStar + 0.2), potential(cfg.uStar - 0.2)));
    t('F направлена к u*', force(cfg.uStar + 0.2) < 0 && force(cfg.uStar - 0.2) > 0);
    t('ratio(1,0) = null', ratio(1, 0) === null);
    t('гистерезис: ACTIVE при u=0.81 не прыгает', nextRegime('ACTIVE', 0.81) === 'ACTIVE');
    t('гистерезис: ACTIVE→LOADED при u=0.84', nextRegime('ACTIVE', 0.84) === 'LOADED');
    t('гистерезис: LOADED при u=0.79 держится', nextRegime('LOADED', 0.79) === 'LOADED');
    t('гистерезис: LOADED→ACTIVE при u=0.76', nextRegime('LOADED', 0.76) === 'ACTIVE');
    t('режим OVER при u=1.2', nextRegime('ACTIVE', 1.2) === 'OVER');
    t('режим IDLE при u=0.02', nextRegime('ACTIVE', 0.02) === 'IDLE');
    var A = 'Решили использовать Supabase. Это обычная строка про погоду и кофе в понедельник.';
    t('η(текст,текст) = 1', near(ratio(infoBits(A), infoBits(A)), 1));
    t('η(часть,целое) < 1', infoBits('Решили использовать Supabase') < infoBits(A));
    var msgs = [], i;
    for (i = 0; i < 14; i++) {
      msgs.push({ role: 'user', content: 'Вопрос номер ' + i + ' про маршрутизацию и память системы, обычный текст без важного.' });
      msgs.push({ role: 'assistant', content: 'Ответ номер ' + i + '.\nРешили: вариант B для шага ' + i + ' — подтверждено человеком.\nПодробности: ' + new Array(40).join('текст ') });
    }
    var res = (window.CORE && CORE.TRANSCODER) ? CORE.TRANSCODER.compress(msgs, { budget: 900, dry: true, force: true }) : null;
    var c = res ? conserve(msgs, res) : null;
    t('conserve: считается для сжатого', !!c, c ? ('K=' + c.K + ' k=' + c.k) : 'нет TRANSCODER');
    t('conserve: κ ∈ [0,1]', c && c.kappa != null && c.kappa >= 0 && c.kappa <= 1, c && fmt(c.kappa, 2));
    t('conserve: η,ρ,ε считаются', c && c.eta != null && c.rho != null && c.eps != null);
    var fake = { changed: true, kept: 2, msgs: [{ content: '[TRANSCODER]\nЛ: Решили: вариант B для шага 3 — подтверждено человеком\n[/TRANSCODER]\n\nx' }] };
    var c2 = conserve([{ role: 'user', content: 'Решили: вариант B для шага 3 — подтверждено человеком' }, { role: 'assistant', content: 'a' }, { role: 'user', content: 'b' }, { role: 'assistant', content: 'c' }], fake);
    t('conserve: решение в выкладе → κ = 1', c2 && near(c2.kappa, 1), c2 && fmt(c2.kappa, 2));
    var fake2 = { changed: true, kept: 2, msgs: [{ content: '[TRANSCODER]\nЛ: что-то другое совсем\n[/TRANSCODER]\n\nx' }] };
    var c3 = conserve([{ role: 'user', content: 'Решили: вариант B для шага 3 — подтверждено человеком' }, { role: 'assistant', content: 'a' }, { role: 'user', content: 'b' }, { role: 'assistant', content: 'c' }], fake2);
    t('conserve: решение потеряно → κ = 0', c3 && near(c3.kappa, 0), c3 && fmt(c3.kappa, 2));
    var __keep = { shares: last.shares, sysTok: last.sysTok };
    var sample = SX_RUNTIME.compose({ persona: { name: 'X', autonomy: 2, prompt: 'p' }, environment: 'e', memory: 'm' });
    var sh = layerShares(sample);
    t('layerShares: есть CORE и PRECEDENCE', sh.segs.some(function (x) { return x.n === 'CORE'; }) && sh.segs.some(function (x) { return x.n === 'PRECEDENCE'; }));
    t('layerShares: Σw = 1', near(sh.segs.reduce(function (a, x) { return a + x.w; }, 0), 1, 1e-6));
    var was = cfg.inject; cfg.inject = false;
    t('apply при inject=off не меняет промпт', apply(sample, 'dev') === sample);
    cfg.inject = true; var withBlk = apply(sample, 'dev');
    t('apply при inject=on добавляет CORE_STATE_DATA', withBlk.indexOf('<CORE_STATE_DATA>') > 0);
    t('блок состояния стоит до PRECEDENCE', withBlk.indexOf('<CORE_STATE_DATA>') < withBlk.indexOf('RUNTIME PRECEDENCE'));
    cfg.inject = was; last.shares = __keep.shares; last.sysTok = __keep.sysTok;   /* тест не должен подменять реальные показания */
    t('state(): у величин есть формула и статус', state().quantities.every(function (x) { return x.formula && x.status; }));
    t('state(): без данных — null, не выдуманное число', (function () { var s = state().quantities.filter(function (x) { return x.status === 'НЕИЗВЕСТНО'; }); return s.every(function (x) { return x.value == null; }); })());
    t('ARCHIVE принимает запись physis', !!(window.CORE && CORE.ARCHIVE.append('physis.selftest', { v: 1 }).ok));
    t('ARCHIVE: цепочка цела после записей', !!(window.CORE && CORE.ARCHIVE.verify().ok));
    if (console.table) console.table(rows);
    console.log('[PHYSIS ' + V + '] ' + (ok ? 'OK' : 'FAIL'));
    return { ok: ok, version: V, rows: rows };
  }

  /* ── 8. ПАНЕЛЬ в CORE · Субъект ────────────────────────────────────── */
  function css() {
    if (document.getElementById('sxphys-css')) return;
    var s = document.createElement('style'); s.id = 'sxphys-css';
    s.textContent = [
      '#sxphys{margin-top:16px;padding-top:14px;border-top:1px dashed rgba(0,245,255,.15)}',
      '#sxphys .pb{font-family:var(--mono);font-size:10px;letter-spacing:2px;color:rgba(0,245,255,.85);margin:0 0 8px}',
      '#sxphys .hint{font-size:11px;opacity:.6;line-height:1.6;margin:6px 0}',
      '#sxphys table{width:100%;border-collapse:collapse;font-size:11px;margin-top:6px}',
      '#sxphys th,#sxphys td{text-align:left;padding:3px 6px;border-bottom:1px solid rgba(255,255,255,.06);vertical-align:top}',
      '#sxphys th{opacity:.5;font-weight:600;font-family:var(--mono);font-size:10px;text-transform:uppercase}',
      '#sxphys td.v{font-family:var(--mono);color:#9dffb5;white-space:nowrap}',
      '#sxphys td.f{font-family:var(--mono);opacity:.7;font-size:10px}',
      '#sxphys .st{font-family:var(--mono);font-size:9px;opacity:.8}',
      '#sxphys .st.u{color:#fbbf24}#sxphys .st.m{color:#22d3ee}#sxphys .st.e{color:#a78bfa}#sxphys .st.i{color:#4ade80}',
      '#sxphys .row{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0}',
      '#sxphys .bt{cursor:pointer;padding:7px 12px;border:1px solid rgba(0,245,255,.25);background:rgba(0,245,255,.05);border-radius:8px;font-family:var(--mono);font-size:11px}',
      '#sxphys .bt.on{border-color:#4ade80;background:rgba(74,222,128,.08)}',
      '#sxphys .pre{font-family:var(--term);font-size:10.5px;line-height:1.55;color:#9dffb5;background:#050a05;border:1px solid rgba(0,255,70,.2);border-radius:6px;padding:10px;max-height:300px;overflow:auto;white-space:pre-wrap;word-break:break-word;margin-top:8px}'
    ].join('');
    document.head.appendChild(s);
  }
  function stCls(s) { return s === 'ИЗМЕРЕНО' ? 'i' : s === 'МОДЕЛЬ' ? 'm' : s === 'ОЦЕНКА' ? 'e' : 'u'; }
  function render() {
    var tab = document.getElementById('tab-subject'); if (!tab) return;
    css();
    var host = document.getElementById('sxphys');
    if (!host) { host = document.createElement('section'); host.id = 'sxphys'; tab.appendChild(host); }
    var s = state(), E = en();
    host.innerHTML =
      '<div class="pb">// PHYSIS · ' + (E ? 'PHYSICS-LIKE STATE MODEL' : 'ФИЗИКОПОДОБНАЯ МОДЕЛЬ СОСТОЯНИЯ') + ' v' + V + '</div>' +
      '<p class="hint">' + (E
        ? 'An analogy model, not physics. Every quantity has a formula and a source; no source → “—”. v0.1 only observes; nothing changes in requests unless you enable the state block.'
        : 'Модель по аналогии, не физика. У каждой величины есть формула и источник; нет источника — «—». v0.1 только наблюдает: в запросы ничего не попадает, пока ты не включишь блок состояния.') + '</p>' +
      '<table><thead><tr><th>' + (E ? 'quantity' : 'величина') + '</th><th>' + (E ? 'formula' : 'формула') + '</th><th>' + (E ? 'value' : 'значение') + '</th><th>' + (E ? 'status' : 'статус') + '</th></tr></thead><tbody>' +
      s.quantities.map(function (x) {
        return '<tr><td>' + esc(x.name) + (x.note ? '<div style="opacity:.5;font-size:10px">' + esc(x.note) + '</div>' : '') + '</td><td class="f">' + esc(x.formula) + '</td><td class="v">' +
          esc(x.value == null ? '—' : x.value) + (x.unit ? ' ' + esc(x.unit) : '') + '</td><td class="st ' + stCls(x.status) + '">' + esc(x.status) + '</td></tr>';
      }).join('') + '</tbody></table>' +
      '<div class="row"><div class="bt" data-phys="refresh">↻ ' + (E ? 'MEASURE' : 'СНЯТЬ ПОКАЗАНИЯ') + '</div>' +
      '<div class="bt" data-phys="codex">▸ ' + (E ? 'FORMULAS' : 'ФОРМУЛЫ') + '</div>' +
      '<div class="bt" data-phys="log">▸ ' + (E ? 'TRANSITIONS' : 'ПЕРЕХОДЫ') + '</div>' +
      '<div class="bt' + (cfg.inject ? ' on' : '') + '" data-phys="inject">' + (cfg.inject ? '● ' : '○ ') + (E ? 'STATE BLOCK IN PROMPT' : 'БЛОК СОСТОЯНИЯ В ПРОМПТ') + '</div></div>' +
      '<pre class="pre" id="sxphys-pre" hidden></pre>';
  }
  function out(text) { var o = document.getElementById('sxphys-pre'); if (o) { o.hidden = false; o.textContent = text; } }
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest && e.target.closest('#sxphys [data-phys]'); if (!b) return;
    var a = b.getAttribute('data-phys');
    if (a === 'refresh') render();
    else if (a === 'codex') out(codex());
    else if (a === 'inject') setInject(!cfg.inject);
    else if (a === 'log') out(regime.log.length ? regime.log.map(function (x) { return new Date(x.ts).toLocaleTimeString() + '  ' + x.from + ' → ' + x.to + '  u=' + x.u; }).join('\n') : bi('переходов ещё не было', 'no transitions yet'));
  });

  var api = { V: V, state: state, codex: codex, stateLine: stateLine, apply: apply, setInject: setInject, render: render, selftest: selftest,
              math: { entropy: entropy, normEntropy: normEntropy, potential: potential, force: force, nextRegime: nextRegime, infoBits: infoBits, conserve: conserve },
              cfg: function () { return { inject: cfg.inject, uStar: cfg.uStar, k: cfg.k, hyst: cfg.hyst }; } };
  window.SXPHYSIS = api;
  (function waitCore(n) {
    if (window.CORE) { try { window.CORE.PHYSIS = api; } catch (e) {} wrapTranscoder(); return; }
    if (n < 60) setTimeout(function () { waitCore(n + 1); }, 400);
  })(0);

  function start() {
    wrapTranscoder();
    var tab = document.getElementById('tab-subject');
    if (tab && window.MutationObserver) new MutationObserver(function () { if (!tab.hidden) render(); }).observe(tab, { attributes: true, attributeFilter: ['hidden'] });
    try { render(); } catch (e) {}
    try { console.log('[PHYSIS ' + V + '] ' + bi('наблюдение включено; блок в промпте: ', 'observing; prompt block: ') + (cfg.inject ? 'ON' : 'off')); } catch (e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true }); else setTimeout(start, 500);
})();
