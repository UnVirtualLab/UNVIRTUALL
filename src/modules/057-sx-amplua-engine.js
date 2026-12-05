
/* ═══ Unvirtuall · SYNTHES CORE · РУШІЙ АМПЛУА v1.0.0 — замість Тріади ═══
   Окремої функції «Тріада» більше немає. Будь-яку відповідь будь-якого амплуа веде цей рушій
   і сам вирішує, скільки моделей задіяти (1–3) і яких:
     1) КЛАСИФІКАЦІЯ  тип запиту (розмова/питання/код/аналіз/дія/творчість) + складність 0..1;
     2) КОШТОРИС      вхід = CORE.TRANSCODER.estimate(промпт + історія); вихід = навчена середня
                      для пари амплуа+тип; ціни та класи моделей (local/cheap/standard/premium) —
                      CORE.KEEPER; окремо для 1, 2 і 3 моделей (чернетки + зведення основною);
     3) ВИГОДА        складність × навчена розбіжність чернеток: якщо моделі зазвичай пишуть
                      те саме, ансамбль не окупається;
     4) РІШЕННЯ       k у межах бюджету на відповідь; якщо бюджет тисне — чернетки пишуть
                      дешевші моделі, а зводить основна; CODEX CREDO (C6) перевіряє витрату.
   k = 1 → звичайний LLMHub.stream (маршрут SXROUTE не змінюється).
   k ≥ 2 → механізм колишньої Тріади: чернетки паралельно в спеціальності → зведення.
   Самонавчання: після відповіді оновлюються середні вихідні токени й розбіжність чернеток.
   Більше нічого рушій не змінює.
   Стан: sx_engine_v1 (політика; при першому запуску переноситься з sx.triad) · sx_engine_stats_v1 (досвід).
   Сумісність: window.SXTRIAD — той самий рушій (старі виклики, команди Virtual Lab, історія з полем .triad).
   Без window.CORE рушій відповідає однією моделлю.
   Відкат: SXENGINE.set('mode','single') — завжди одна модель. */
window.SXENGINE = (function () {
  'use strict';
  var V = '1.1.0', KEY = 'sx_engine_v1', KSTAT = 'sx_engine_stats_v1';
  var D = { mode: 'auto', budget: 0.10, maxK: 3, cxMin: 0.3, cx3: 0.6, gainMin: 0.12, gain3: 0.25, ratioMax: 6,
            spec: 'auto', trace: true, deadline: 45, minLen: 40, budgetK3: 0.30 };
  var OUT0 = { chat: 250, question: 400, code: 1400, analysis: 1000, action: 700, creative: 700 };
  var KINDS = { chat: ['розмова', 'chat'], question: ['питання', 'question'], code: ['код', 'code'], analysis: ['аналіз', 'analysis'], action: ['дія', 'action'], creative: ['творчість', 'creative'] };
  var cfg = load(), stats = loadStats(), last = null, lastPlan = null;

  function bi(u, e) { return window.SXCanon ? SXCanon.bi(u, e) : u; }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function r2(x) { return Math.round((+x || 0) * 100) / 100; }
  function money(x) { x = +x || 0; return x >= 0.1 ? x.toFixed(2) : x >= 0.01 ? x.toFixed(3) : x.toFixed(4); }
  function load() {
    var o = null, mig = false;
    try { o = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { o = null; }
    if (!o || typeof o !== 'object') {
      o = {}; mig = true;
      try {
        var t = JSON.parse(localStorage.getItem('sx.triad') || '{}') || {};
        if (t.on === false) o.mode = 'single';
        ['spec', 'trace', 'deadline', 'minLen'].forEach(function (k) { if (k in t) o[k] = t[k]; });
      } catch (e) {}
    }
    var r = {}; for (var k in D) r[k] = (k in o) ? o[k] : D[k];
    if (r.mode !== 'auto' && r.mode !== 'single') r.mode = 'auto';
    if (mig) { try { localStorage.setItem(KEY, JSON.stringify(r)); } catch (e) {} }
    return r;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) {} }
  function loadStats() { try { return JSON.parse(localStorage.getItem(KSTAT) || '{}') || {}; } catch (e) { return {}; } }
  function saveStats() { try { localStorage.setItem(KSTAT, JSON.stringify(stats)); } catch (e) {} }
  function K() { return (window.CORE && CORE.KEEPER) ? CORE.KEEPER : null; }
  function TC() { return (window.CORE && CORE.TRANSCODER) ? CORE.TRANSCODER : null; }
  function arch(kind, d) { try { if (window.CORE && CORE.ARCHIVE) CORE.ARCHIVE.append(kind, d); } catch (e) {} }
  function rawStream() { var f = LLMHub.stream; while (f && f.__sxo) f = f.__sxo; return f; }
  function withTimeout(p, ms) {
    return new Promise(function (ok, no) {
      var t = setTimeout(function () { no(new Error('timeout ' + Math.round(ms / 1000) + 's')); }, ms);
      p.then(function (v) { clearTimeout(t); ok(v); }, function (e) { clearTimeout(t); no(e); });
    });
  }
  function lastUser(msgs) { for (var i = msgs.length - 1; i >= 0; i--) if (msgs[i].role === 'user') return String(msgs[i].content || ''); return ''; }
  function curRole() { return (typeof activeRole !== 'undefined' && activeRole) ? activeRole : { id: 'core', name: 'SYNTHES', icon: '◉', autonomy: 3, prompt: '' }; }

  /* ── 1. КЛАСИФІКАЦІЯ ─────────────────────────────────────────────────── */
  var RX = {
    code: /```|\bfunction\b|\bclass\s+\w|SELECT\s|=>|\bdef\s|\bconst\s|\bimport\s|\bкод|скрипт|script|функци|функці|\bбаг|\bbug\b|помилк|ошибк|stack ?trace|regex|регуляр|\bsql\b|\bjson\b|\bhtml\b|\bcss\b|python|javascript|typescript/i,
    analysis: /сравни|порівн|проанализ|проаналіз|аналіз|анализ|оцени|оціни|почему|чому|стратег|архитект|архітект|compare|analy[sz]|\bwhy\b|trade-?off|ризик|риск|\brisk|плюсы и минусы|за і проти|pros and cons|докажи|доведи|\bprove/i,
    creative: /придумай|вигадай|сочини|напиши (стих|вірш|пісн|песн|истори|історі|рассказ|оповідан|слоган|текст для)|слоган|назв(у|ание|а) для|нейминг|неймінг|\bstory\b|\bpoem\b|slogan|tagline|brainstorm/i,
    action: /^(сделай|зроби|создай|створи|отправь|надішли|запусти|задеплой|опубликуй|опублікуй|удали|видали|напиши письмо|запиши|додай|добавь|run|create|send|deploy|publish|delete|add)\b/i,
    question: /[?？]\s*$|^(что|как|где|когда|кто|зачем|сколько|чи|що|як|де|коли|хто|навіщо|скільки|what|how|where|when|who|which|is|are|can|does)\b/i
  };
  function complexity(t) {
    try { if (window.SXVL && SXVL.complexity) return SXVL.complexity(t); } catch (e) {}
    var n = String(t || '').replace(/\s+/g, ' ').trim(), s = Math.min(0.5, n.length / 500);
    if (RX.analysis.test(n)) s += 0.3;
    if (/```|function |class |SELECT |=>|\bdef \b/.test(t)) s += 0.25;
    if ((n.match(/[?？]/g) || []).length > 1 || (n.match(/[.!?]\s/g) || []).length > 2) s += 0.15;
    return Math.min(1, s);
  }
  function classify(text) {
    var t = String(text || ''), s = t.trim(), kind = 'chat';
    if (RX.code.test(t)) kind = 'code';
    else if (RX.analysis.test(t)) kind = 'analysis';
    else if (RX.creative.test(t)) kind = 'creative';
    else if (RX.action.test(s)) kind = 'action';
    else if (RX.question.test(s)) kind = 'question';
    return { kind: kind, cx: r2(complexity(t)), len: t.replace(/\s+/g, ' ').trim().length };
  }

  /* ── 2–4. КОШТОРИС · ВИГОДА · РІШЕННЯ ─────────────────────────────────── */
  function sk(roleId, kind) { return (roleId || 'core') + ':' + kind; }
  function expOut(roleId, c, st) {
    var s = (st || stats)[sk(roleId, c.kind)];
    if (s && s.n >= 3 && s.out > 0) return Math.round(s.out);
    return Math.round((OUT0[c.kind] || 500) * (0.7 + 0.6 * (c.cx || 0)));
  }
  /* розбіжність чернеток з досвіду; поки досвіду мало — тягнеться до 0.5 */
  function divergence(roleId, kind, st) {
    var s = (st || stats)[sk(roleId, kind)] || {}, n = s.en || 0, d = (typeof s.div === 'number') ? s.div : 0.5;
    return (n * d + 2 * 0.5) / (n + 2);
  }
  function estimate(team, k, tin, tout, pick, costFn) {
    var cost = costFn || function (x, a, b) { return K() ? K().costSafe(x.id, x.model, a, b) : 0; };
    if (!team.length) return 0;
    var c = 0, draftOut = Math.round(tout * 0.8);
    if (k <= 1) c = cost(team[0], tin, tout);
    else {
      for (var i = 0; i < k && i < team.length; i++) c += cost(team[i], tin, draftOut);
      c += cost(team[0], tin + k * draftOut, tout);                  /* зведення основною моделлю */
    }
    if (pick && k > 1) c += cost(team[0], 1500, 12);                 /* вибір спеціальності */
    return c;
  }
  /* бюджет тисне → основна лишається, чернетки пишуть дешевші моделі */
  function economize(team, k, tin, tout, pick, costFn) {
    if (k < 2 || team.length < 3) return null;
    var base = estimate(team, k, tin, tout, pick, costFn);
    if (base <= cfg.budget) return null;
    var cost = costFn || function (x, a, b) { return K() ? K().costSafe(x.id, x.model, a, b) : 0; };
    var rest = team.slice(1).sort(function (a, b) { return cost(a, 1000, 1000) - cost(b, 1000, 1000); });
    var t2 = [team[0]].concat(rest);
    return estimate(t2, k, tin, tout, pick, costFn) < base ? t2 : null;
  }
  function plan(role, c, sys, msgs, o) {
    o = o || {};
    var KP = K(), why = [], roleId = (role && role.id) || 'core', st = o.stats || stats;
    var team = o.team || (KP ? KP.team(roleId, cfg.maxK) : []);
    var tc = TC();
    var tin = (o.tin != null) ? o.tin : (tc ? tc.estimate(sys) + tc.estimateMsgs(msgs) : 0);
    var tout = expOut(roleId, c, st);
    var p = { v: V, role: roleId, roleName: role && role.name, kind: c.kind, cx: c.cx, len: c.len, tin: tin, tout: tout,
              team: team, k: 1, gain: 0, div: null, est: {}, why: why, reason: '', reduced: false, at: Date.now() };
    function fill() { p.est = {}; for (var k = 1; k <= Math.min(cfg.maxK, team.length); k++) p.est[k] = estimate(team, k, tin, tout, o.pick, o.cost); }
    function stop(code, text) { p.reason = code; if (text) why.push(text); return p; }
    if (!KP && !o.team) return stop('no-core', bi('CORE недоступне — одна модель', 'CORE unavailable — one model'));
    fill();
    if (cfg.mode === 'single') return stop('single-mode', bi('режим: завжди одна модель', 'mode: always one model'));
    if (team.length < 2) return stop('models<2', bi('в амплуа менше двох доступних моделей', 'fewer than two usable models in the persona'));
    if (c.len < cfg.minLen) return stop('short', bi('коротка репліка', 'short message') + ' (' + c.len + ' < ' + cfg.minLen + ')');
    if (c.cx < cfg.cxMin) return stop('simple', bi('складність ', 'complexity ') + c.cx + ' < ' + cfg.cxMin);
    var dv = divergence(roleId, c.kind, st); p.div = r2(dv); p.gain = r2(c.cx * dv);
    if (p.gain < cfg.gainMin) return stop('low-gain', bi('вигода ', 'gain ') + p.gain + ' < ' + cfg.gainMin + bi(' (моделі зазвичай згодні)', ' (models usually agree)'));
    var k = (c.cx >= cfg.cx3 && p.gain >= cfg.gain3 && team.length >= 3) ? 3 : 2;
    k = Math.min(k, cfg.maxK, team.length);
    var want = k;
    /* бюджет: спершу дешевші чернетки при тому самому k, потім — менше моделей */
    while (k > 1 && estimate(team, k, tin, tout, o.pick, o.cost) > cfg.budget) {
      var t2 = economize(team, k, tin, tout, o.pick, o.cost);
      if (t2) { p.team = team = t2; fill(); why.push(bi('бюджет тисне — чернетки пишуть дешевші моделі', 'budget is tight — cheaper models write drafts')); continue; }
      why.push(k + bi(' моделі: ~$', ' models: ~$') + money(estimate(team, k, tin, tout, o.pick, o.cost)) + bi(' > бюджет $', ' > budget $') + money(cfg.budget)); k--; p.reason = 'budget';
    }
    if (k > 1 && p.est[1] > 0 && estimate(team, k, tin, tout, o.pick, o.cost) / p.est[1] > cfg.ratioMax && p.gain < 0.3) {
      why.push(bi('дорожче за ', 'costlier than ') + cfg.ratioMax + bi('× без великої вигоди', '× without a big gain')); k--; p.reason = 'ratio';
    }
    var cr = (window.CORE && CORE.CREDO) ? CORE.CREDO.decide('spend', { k: k, cost: estimate(team, k, tin, tout, o.pick, o.cost), budget: cfg.budget, gain: p.gain, dry: !!o.dry }) : { verdict: 'allow' };
    if (cr.verdict !== 'allow') { why.push('Credo ' + cr.art + ': ' + cr.why); k = 1; p.reason = 'credo'; }
    p.k = k;
    if (k > 1) { p.reason = k < want ? p.reason || 'budget' : 'ensemble'; why.unshift(bi('складність ', 'complexity ') + c.cx + ' · ' + bi('вигода ', 'gain ') + p.gain + ' → ' + k + bi(' моделі', ' models') + ' · ~$' + money(estimate(team, k, tin, tout, o.pick, o.cost))); }
    else p.reduced = want > 1;
    return p;
  }

  /* ── досвід: розбіжність чернеток і довжина відповідей ─────────────────── */
  function words(t) {
    t = String(t || '').split(/\n\s*(?:СОМНЕНИЯ|СУМНІВИ|DOUBTS)\s*:/i)[0].toLowerCase();
    var set = {}, n = 0;
    (t.match(/[a-zа-яёіїєґ0-9]{4,}/gi) || []).forEach(function (w) { var s = w.slice(0, 6); if (!set[s]) { set[s] = 1; n++; } });
    return { set: set, n: n };
  }
  function nums(t) { var s = {}; (String(t || '').match(/\d+(?:[.,]\d+)?/g) || []).forEach(function (x) { if (x.length >= 2) s[x.replace(',', '.')] = 1; }); return s; }
  function draftDivergence(texts) {
    if (!texts || texts.length < 2) return null;
    var W = texts.map(words), N = texts.map(nums), sum = 0, pairs = 0, pen = 0;
    for (var i = 0; i < W.length; i++) for (var j = i + 1; j < W.length; j++) {
      var inter = 0; for (var w in W[i].set) if (W[j].set[w]) inter++;
      sum += inter / Math.max(1, Math.min(W[i].n, W[j].n)); pairs++;
      var a = Object.keys(N[i]), b = Object.keys(N[j]);
      if (a.length && b.length) { var ni = a.filter(function (x) { return N[j][x]; }).length; if (ni / (a.length + b.length - ni) < 0.5) pen += 0.15; }
    }
    return Math.max(0, Math.min(1, r2(1 - sum / pairs + pen / pairs)));
  }
  function slot(p) { var key = sk(p.role, p.kind); return stats[key] || (stats[key] = { n: 0, out: 0, en: 0, div: 0.5 }); }
  function learnOut(p, res, sysText, msgs) {
    try {
      var u = sxUsage(res, sysText, msgs.map(function (m) { return m.content; }).join(' ')), s = slot(p);
      if (!(u.tout > 0)) return;
      s.out = s.n ? s.out * 0.7 + u.tout * 0.3 : u.tout; s.n++; s.ts = Date.now(); saveStats();
    } catch (e) {}
  }
  function learnDiv(p, texts) {
    var d = draftDivergence(texts); if (d == null) return null;
    var s = slot(p); s.div = s.en ? s.div * 0.75 + d * 0.25 : d; s.en++; s.ts = Date.now(); saveStats();
    return d;
  }

  /* учёт токенов и стоимости вспомогательных вызовов — теми же функциями, что и основной ответ */
  function account(res, sysText, inText) {
    try {
      var u = sxUsage(res, sysText, inText), m = res.model || '—';
      SX_ID.addUsage(res.provider, m, u.tin, u.tout, u.est);
      var c = SX_TARIFF.cost(res.provider, m, u.tin, u.tout); sessionCost += c;
      return { tin: u.tin, tout: u.tout, cost: c, est: u.est };
    } catch (e) { return { tin: 0, tout: 0, cost: 0, est: true }; }
  }
  function swapRole(sys, role) {
    /* CORE 2.3: промпт собран SX_RUNTIME.compose — меняем содержимое тега, а не дописываем вторую роль */
    var tag = /(<ACTIVE_PERSONA_SPECIALIZATION>\n)[\s\S]*?(\n<\/ACTIVE_PERSONA_SPECIALIZATION>)/;
    if (tag.test(sys)) return sys.replace(tag, function (m, a, b) {
      return a + String(role.name).slice(0, 160) + ' · autonomy label L' + role.autonomy + '\n' + String(role.prompt || '').slice(0, 8000) + b; });
    var blk = '\n\n[РОЛЬ]\n' + role.name + ' (автономия L' + role.autonomy + ' ' +
      ((typeof AUTONOMY !== 'undefined' && AUTONOMY[role.autonomy]) ? AUTONOMY[role.autonomy].id : '') + ')\n' + role.prompt;
    var re = /\n\n\[РОЛЬ\]\n[\s\S]*?(?=\n\n\[СТАТУС РАЗРАБОТЧИКА\])/;
    return re.test(sys) ? sys.replace(re, function () { return blk; }) : sys + blk;
  }
  function draftSys(sys, role) {
    var a = sys.indexOf('\n\n[МАРШРУТЫ РАЗВИТИЯ'), b = sys.indexOf('\n[SELECTED SKILLS]');
    var s = (a >= 0 && b > a) ? sys.slice(0, a) + '\n' + sys.slice(b) : sys;
    s = s.replace(/\n\n<VARIANT_SELF_CHOICE_PROTOCOL>[\s\S]*?<\/VARIANT_SELF_CHOICE_PROTOCOL>/, '');
    s = s.replace(/\n\n<RESPONSE_STYLE_LAYER>[\s\S]*?<\/RESPONSE_STYLE_LAYER>/, '');   /* черновикам слой формы не нужен */
    return s + '\n\n[РУШІЙ АМПЛУА · ЧЕРНОВИК]\nТы один из независимых исполнителей в специальности «' + role.name +
      '». Это внутренний черновик, человек его не увидит. Дай решение по существу: ключевые факты, рассуждение, результат. ' +
      'Отдельной строкой «СОМНЕНИЯ:» перечисли то, в чём не уверен или что не проверено. ' +
      'Без вступлений, без вариантов продолжения A/B/C/D, без украшений.';
  }
  async function pickRole(text, cur, first) {
    if (cfg.spec !== 'auto') return { role: cur, how: 'active' };
    if (cur && cur.id !== 'core') return { role: cur, how: 'manual' };
    if (typeof ROLES === 'undefined' || !ROLES.length) return { role: cur, how: 'active' };
    var sys = 'Ты маршрутизатор специальностей. Выбери ОДНУ специальность из списка, которая лучше всего подходит для задачи пользователя. ' +
      'Ответь только её id — одним словом, без пояснений.\n\n' +
      ROLES.map(function (r) { return r.id + ' — ' + r.name + ': ' + r.desc; }).join('\n');
    try {
      var q = text.slice(0, 1500);
      var res = await withTimeout(rawStream()(sys, [{ role: 'user', content: q }], null, null, { chain: [first] }), 12000);
      account(res, sys, q);
      var out = ' ' + String(res.text || '').toLowerCase().replace(/[^a-z0-9_\-]+/g, ' ') + ' ';
      var hit = ROLES.filter(function (r) { return out.indexOf(' ' + String(r.id).toLowerCase() + ' ') >= 0; })[0];
      if (hit) return { role: hit, how: 'auto' };
    } catch (e) {}
    return { role: cur, how: 'fallback' };
  }
  function paint(st, role, phase) {
    try { window.dispatchEvent(new CustomEvent('sx:triad', { detail: { st: st, phase: phase } })); } catch (e) {}
    var ind = document.getElementById('typing-ind'); if (!ind) return;
    var box = ind.querySelector('.sx-triad-st');
    if (!box) { box = document.createElement('div'); box.className = 'sx-triad-st'; ind.appendChild(box); }
    box.innerHTML = '<span>◈ ' + bi('РУШІЙ', 'ENGINE') + (role ? ' · ' + esc(role.icon + ' ' + role.name) : '') + (st ? ' · ' + st.length + bi(' моделі', ' models') : '') + '</span>' +
      (st || []).map(function (s) {
        return '<span class="' + s.state + '">' + esc(s.id) + ' ' + (s.state === 'ok' ? '✓' : s.state === 'err' ? '✕' : '…') + '</span>';
      }).join('') + (phase ? '<span class="run">' + esc(phase) + '</span>' : '');
  }
  function bind(ctx) { return function (sys, msgs, onDelta, onProv, opts) {
    function end() { try { window.dispatchEvent(new CustomEvent('sx:triad', { detail: { done: true } })); } catch (e) {} }
    return run(ctx || {}, sys, msgs, onDelta, onProv, opts).then(function (r) { end(); return r; }, function (e) { end(); throw e; }); }; }

  function slim(p) { return { role: p.role, kind: p.kind, cx: p.cx, k: p.k, gain: p.gain, div: p.div, tin: p.tin, tout: p.tout, est: p.est, reason: p.reason, why: p.why.slice(), team: p.team.map(function (x) { return x.id + '/' + x.model + ' · ' + x.tier; }), at: p.at }; }
  function note(p) { lastPlan = slim(p); arch('engine.plan', { role: p.role, kind: p.kind, cx: p.cx, k: p.k, gain: p.gain, est: p.est[p.k] || 0, budget: cfg.budget, reason: p.reason }); }
  function metaOf(p, role, how) {
    return { v: 'engine', role: role.name, roleIcon: role.icon, how: how, mode: 'single-plan', final: null, ms: 0, k: p.k, kind: p.kind, cx: p.cx, gain: p.gain,
             est: p.est[p.k] || 0, cost: 0, why: p.why.slice(0, 6), drafts: [] };
  }
  /* одна модель: звичайний шлях LLMHub.stream */
  function single(p, sys, msgs, onDelta, onProv, opts, role) {
    note(p);
    var t0 = Date.now(), r = role || curRole();
    return LLMHub.stream(sys, msgs, onDelta, onProv, opts).then(function (res) {
      learnOut(p, res, sys, msgs);
      if (p.reduced && cfg.trace) {
        var meta = metaOf(p, r, 'active'); meta.final = res.provider + '/' + (res.model || '—'); meta.ms = Date.now() - t0;
        try { var u = sxUsage(res, sys, msgs.map(function (m) { return m.content; }).join(' ')); meta.cost = SX_TARIFF.cost(res.provider, res.model || '—', u.tin, u.tout); } catch (e) {}
        last = meta; setTimeout(function () { stamp(res.text, meta); }, 60);
      } else last = { v: 'engine', skipped: p.reason, plan: lastPlan, at: Date.now() };
      return res;
    });
  }

  async function run(ctx, sys, msgs, onDelta, onProv, opts) {
    var text = lastUser(msgs), cur = curRole(), c = classify(text);
    var F = takeK3(text);                       /* patch4 · /к3: примусова триада, див. 02b-k3-force.js */
    var willPick = !F && cfg.spec === 'auto' && cur.id === 'core' && typeof ROLES !== 'undefined' && ROLES.length > 0;
    var p = F ? planK3(cur, c, sys, msgs, {}) : plan(cur, c, sys, msgs, { pick: willPick });
    if (F && p.refused) { note(p); k3Audit('refused', p); throw k3Error(p); }
    if (p.k < 2) return single(p, sys, msgs, onDelta, onProv, opts, cur);
    var t0 = Date.now();
    paint(null, null, bi('вибір спеціальності', 'choosing specialty'));
    var pr = willPick ? await pickRole(text, cur, p.team[0].id) : { role: cur, how: F ? 'k3' : (cur.id === 'core' ? 'active' : 'manual') };
    var role = pr.role || cur;
    if (role !== cur) {
      var p2 = plan(role, c, sys, msgs, { pick: false });
      if (p2.k < 2) return single(p2, swapRole(sys, role), msgs, onDelta, onProv, opts, role);
      p = p2;
    }
    note(p);
    var sysR = (role !== cur) ? swapRole(sys, role) : sys, dsys = draftSys(sysR, role), raw = rawStream();
    var ctxText = msgs.map(function (m) { return m.content; }).join(' ');
    var team = p.team.slice(0, p.k), spent = 0;
    var st = team.map(function (x) { return { id: x.id, model: x.model || '—', slotModel: x.slotModel || null, tier: x.tier, src: x.src, state: 'run', ms: 0, text: '', err: '', res: null }; });
    paint(st, role, bi('чернетки', 'drafts'));
    await Promise.all(st.map(function (s0, i) {
      var id = s0.id, a0 = Date.now();
      return withTimeout(raw(dsys, msgs, null, function (pid, pdef, cand) {
        try { if (window.SXEVT) SXEVT.modelRequest(ctx.task || null, ctx.route || null, 'engine:' + pid + '/' + ((cand && cand.model) || '—')); } catch (e) {}
      }, s0.slotModel ? { candidates: [{ provider: id, model: s0.slotModel }] } : { chain: [id] }), cfg.deadline * 1000).then(function (res) {
        st[i].state = (res.text || '').trim() ? 'ok' : 'err'; st[i].text = res.text || ''; st[i].res = res;
        st[i].model = res.model || st[i].model; st[i].ms = Date.now() - a0; if (st[i].state === 'err') st[i].err = 'empty';
        paint(st, role, bi('чернетки', 'drafts'));
      }, function (e) {
        st[i].state = 'err'; st[i].err = String((e && e.message) || e).slice(0, 120); st[i].ms = Date.now() - a0;
        try { if (K()) K().reportFailure(id, e); } catch (_) {}
        paint(st, role, bi('чернетки', 'drafts'));
      });
    }));
    var ok = st.filter(function (s) { return s.state === 'ok'; });
    var meta = metaOf(p, role, pr.how); meta.mode = 'ensemble'; meta.team = st.length ? st[0].src : 'chain';
    if (F) meta.k3 = { req: 3, limit: cfg.budgetK3, est: p.est[3] || 0, ok: 0, complete: false, over: false };
    meta.drafts = st.map(function (s) { return { id: s.id, model: s.model, tier: s.tier, state: s.state, ms: s.ms, err: s.err, text: s.text.slice(0, 1500) }; });
    function done(res, mode) {
      meta.mode = mode; meta.final = res.provider + '/' + (res.model || '—'); meta.ms = Date.now() - t0;
      if (meta.k3) meta.k3.pending = true;
      try { var u = sxUsage(res, sysR, ctxText); meta.cost = spent + SX_TARIFF.cost(res.provider, res.model || '—', u.tin, u.tout); } catch (e) { meta.cost = spent; }
      learnOut(p, res, sysR, msgs);
      arch('engine.result', { role: p.role, k: p.k, ok: ok.length, mode: mode, ms: meta.ms, cost: meta.cost, div: meta.div == null ? -1 : meta.div });
      if (meta.k3) { meta.k3.ok = ok.length; meta.k3.complete = (mode === 'ensemble'); meta.k3.over = (meta.cost || 0) > meta.k3.limit; delete meta.k3.pending; k3Audit('result', p, meta); }
      last = meta; setTimeout(function () { stamp(res.text, meta); }, 60);
      return res;
    }
    function single1(s) {          /* один живий черновик становится ответом; его токены посчитает sendMsg */
      ok.forEach(function (o) { if (o !== s) spent += account(o.res, dsys, ctxText).cost; });
      try { onProv && onProv(s.id, LLMHub.def(s.id), { provider: s.id, model: s.model }); } catch (e) {}
      try { onDelta && onDelta(s.text, s.text); } catch (e) {}
      return done(s.res, 'single');
    }
    if (!ok.length && F) {         /* К3: без прихованого переходу на звичайний режим */
      meta.mode = 'fallback'; meta.k3.ok = 0; last = meta; k3Audit('result', p, meta);
      throw k3Error({ refused: { code: 'k3-failed', text: bi('жодна з трьох моделей не відповіла: ', 'none of the three models answered: ') + st.map(function (x) { return x.id + (x.err ? ' (' + x.err + ')' : ''); }).join('; ') } });
    }
    if (!ok.length) { meta.mode = 'fallback'; last = meta; arch('engine.result', { role: p.role, k: p.k, ok: 0, mode: 'fallback' }); return LLMHub.stream(sysR, msgs, onDelta, onProv, opts); }
    meta.div = learnDiv(p, ok.map(function (o) { return o.text; }));
    if (ok.length === 1) return single1(ok[0]);
    paint(st, role, bi('зведення', 'synthesis'));
    var credo = (window.CORE && CORE.CREDO && CORE.CREDO.promptBlock) ? CORE.CREDO.promptBlock('synthesis') : '';
    var fsys = sysR + '\n\n[РУШІЙ АМПЛУА · ВНУТРЕННИЕ ЧЕРНОВИКИ]\n' + ok.length + ' модели независимо решили эту задачу в специальности «' + role.name +
      '». Ниже их черновики. Собери ОДИН ответ от своего имени:\n' +
      '- то, в чём черновики сходятся, считай более надёжным, но всё равно проверь логику;\n' +
      '- расхождения разбери рассуждением и выбери обоснованный вариант; если выбрать нельзя — прямо скажи, что данные расходятся;\n' +
      '- пункты из «СОМНЕНИЯ» не выдавай за установленные факты;\n' +
      '- не пересказывай черновики по очереди и не упоминай модели, кроме случаев существенного расхождения.\n' +
      (credo ? '\n' + credo + '\n' : '') + '\n' +
      ok.map(function (s, i) { return '<черновик n="' + (i + 1) + '" модель="' + s.id + '/' + s.model + '">\n' + s.text.slice(0, 6000) + '\n</черновик>'; }).join('\n\n');
    try {
      /* К3: зведення строго основною моделлю (слот 1), без маршруту sendMsg; збій → найповніша чернетка з позначкою «НЕПОВНИЙ» */
      var synthOpts = F ? (team[0].slotModel ? { candidates: [{ provider: team[0].id, model: team[0].slotModel }] } : { chain: [team[0].id] }) : opts;
      var fin = await LLMHub.stream(fsys, msgs, onDelta, onProv, synthOpts);
      ok.forEach(function (o) { spent += account(o.res, dsys, ctxText).cost; });
      return done(fin, ok.length === st.length ? 'ensemble' : 'partial');
    } catch (e) {                  /* зведення не вдалося — віддаємо найповнішу чернетку, роботу не втрачаємо */
      var best = ok.slice().sort(function (a, b) { return b.text.length - a.text.length; })[0];
      meta.synthErr = String((e && e.message) || e).slice(0, 120);
      return single1(best);
    }
  }

  /* траса під відповіддю: зберігається в записі історії (поле .triad — сумісність зі старими чатами) */
  function stamp(text, meta) {
    try {
      for (var i = chatHistory.length - 1; i >= 0 && i >= chatHistory.length - 3; i--) {
        if (chatHistory[i].role === 'assistant' && chatHistory[i].content === text) { chatHistory[i].triad = meta; saveChat(); break; }
      }
    } catch (e) {}
    decorate();
  }
  function modeLabel(m) {
    return (m.mode === 'ensemble' || m.mode === 'triad') ? bi('усі моделі', 'all models') : m.mode === 'partial' ? bi('частина моделей', 'partial') :
           m.mode === 'single' ? bi('одна модель (інші не відповіли)', 'single (others failed)') :
           m.mode === 'single-plan' ? bi('одна модель — рішення рушія', 'one model — engine decision') : m.mode;
  }
  function decorate() {
    if (typeof chatHistory === 'undefined') return;
    chatHistory.forEach(function (m, i) {
      if (!m || !m.triad) return;
      if (!cfg.trace && !m.triad.k3) return;          /* К3-трасу ховати не можна */
      var body = document.getElementById('msg-body-' + i); if (!body) return;
      var host = body.closest('.msg') || body.parentNode; if (!host || host.querySelector('.sx-triad-tr')) return;
      var d = m.triad, drafts = d.drafts || [], okN = drafts.filter(function (x) { return x.state === 'ok'; }).length;
      var el = document.createElement('div'); el.className = 'sx-triad-tr sx-eng-tr';
      var head = d.k3 ? k3Head(d, okN) : d.v === 'engine'
        ? '◈ ' + bi('РУШІЙ', 'ENGINE') + ' · ' + esc((d.roleIcon || '') + ' ' + (d.role || '')) + ' · ' + (drafts.length ? okN + '/' + drafts.length + bi(' моделі', ' models') : bi('1 модель', '1 model')) +
          (d.cost ? ' · $' + money(d.cost) : '') + ' · ' + ((d.ms || 0) / 1000).toFixed(1) + 's ▾'
        : '◈ ' + bi('АНСАМБЛЬ (архів Тріади)', 'ENSEMBLE (Triad archive)') + ' · ' + esc((d.roleIcon || '') + ' ' + (d.role || '')) + ' · ' + okN + '/' + drafts.length + ' · ' + ((d.ms || 0) / 1000).toFixed(1) + 's ▾';
      el.innerHTML = '<details><summary>' + head + '</summary>' +
        (d.why && d.why.length ? '<div class="sx-eng-why">' + d.why.map(esc).join(' · ') + '</div>' : '') +
        '<div>' + bi('Спеціальність', 'Specialty') + ': ' + esc(d.role) + ' (' + esc(d.how || '—') + ') · ' + bi('режим', 'mode') + ': ' + esc(modeLabel(d)) +
        ' · ' + bi('відповідь', 'answer') + ': ' + esc(d.final || '—') + (d.synthErr ? ' · <span class="sxl-bad">' + esc(d.synthErr) + '</span>' : '') + '</div>' +
        drafts.map(function (x) {
          return '<details><summary class="' + (x.state === 'ok' ? 'sxl-ok' : 'sxl-bad') + '">' + esc(x.id + '/' + x.model) + (x.tier ? ' · ' + esc(x.tier) : '') + ' · ' +
            (x.state === 'ok' ? (x.ms / 1000).toFixed(1) + 's' : '✕ ' + esc(x.err)) + '</summary>' + (x.text ? '<pre>' + esc(x.text) + (x.text.length >= 1500 ? '…' : '') + '</pre>' : '') + '</details>';
        }).join('') + '</details>';
      host.appendChild(el);
    });
  }
  if (typeof window.renderChat === 'function' && !window.renderChat.__triad) {
    var __rc = window.renderChat;
    window.renderChat = function () { var r = __rc.apply(this, arguments); try { decorate(); } catch (e) {} return r; };
    window.renderChat.__triad = true;
  }

  function set(k, v) {
    if (k === 'mode') cfg.mode = (v === 'single') ? 'single' : 'auto';
    else if (k === 'spec') cfg.spec = (v === 'role') ? 'role' : 'auto';
    else if (k === 'trace') cfg.trace = !!v;
    else if (k === 'budgetK3') cfg.budgetK3 = Math.max(0.01, Math.min(10, +v || D.budgetK3));
    else if (k === 'budget') cfg.budget = Math.max(0.001, Math.min(10, +v || D.budget));
    else if (k === 'deadline') cfg.deadline = Math.max(15, Math.min(90, +v || D.deadline));
    else if (k === 'minLen') cfg.minLen = Math.max(0, Math.min(400, +v || 0));
    else if (k === 'maxK') cfg.maxK = Math.max(1, Math.min(3, Math.round(+v) || 3));
    else if (k in D && typeof D[k] === 'number') cfg[k] = +v || D[k];
    save(); arch('engine.cfg', { mode: cfg.mode, budget: cfg.budget, budgetK3: cfg.budgetK3, maxK: cfg.maxK, spec: cfg.spec }); render();
    return cfg;
  }

  /* ── картка рушія на сторінці «Амплуа» ─────────────────────────────────── */
  function tierTag(t) { return '<span class="sxe-tier ' + esc(t) + '">' + esc(t) + '</span>'; }
  function render() {
    var tab = document.getElementById('tab-roles'); if (!tab) return;
    var host = document.getElementById('sxeng-host');
    if (!host) {
      host = document.createElement('section'); host.id = 'sxeng-host';
      var list = document.getElementById('roles-list');
      if (list && list.parentNode === tab) tab.insertBefore(host, list); else tab.appendChild(host);
    }
    var KP = K(), roles = (typeof ROLES !== 'undefined' && Array.isArray(ROLES)) ? ROLES : [];
    var typical = { kind: 'analysis', cx: 0.7, len: 300 }, tin = 6000;
    function seg(key, opts) {
      return '<span class="sxe-seg">' + opts.map(function (o) {
        return '<button type="button" aria-pressed="' + (String(cfg[key]) === String(o[0])) + '" data-sxe="' + key + '" data-v="' + o[0] + '">' + o[1] + '</button>';
      }).join('') + '</span>';
    }
    var rows = roles.map(function (r) {
      var team = KP ? KP.team(r.id, cfg.maxK) : [], out = expOut(r.id, typical), cells = '';
      for (var k = 1; k <= 3; k++) {
        if (k > team.length) { cells += '<td class="na">—</td>'; continue; }
        var e = estimate(team, k, tin, out, false);
        cells += '<td class="' + (k > 1 && e > cfg.budget ? 'over' : '') + '">$' + money(e) + '</td>';
      }
      var n = 0, en = 0, dv = 0; for (var key in stats) if (key.indexOf(r.id + ':') === 0) { n += stats[key].n || 0; if (stats[key].en) { en += stats[key].en; dv += stats[key].div * stats[key].en; } }
      return '<tr><td>' + esc((r.icon || '') + ' ' + r.name) + '</td>' + cells + '<td>' + (team.length ? team.map(function (x) { return esc(x.id + '/' + x.model) + tierTag(x.tier); }).join('<br>') : bi('немає доступних моделей', 'no usable models')) + '</td>' +
        '<td>' + (n ? n + bi(' відп.', ' ans.') : '—') + (en ? ' · ' + bi('розб. ', 'div. ') + r2(dv / en) : '') + '</td></tr>';
    }).join('');
    var lp = lastPlan;
    host.innerHTML = '<h4>◈ ' + bi('РУШІЙ ВІДПОВІДІ · У КОЖНОМУ АМПЛУА', 'ANSWER ENGINE · IN EVERY PERSONA') + ' <small>v' + V + '</small></h4>' +
      '<p class="sxe-note">' + bi('Окремої Тріади більше немає. На кожну відповідь амплуа саме вирішує, скільки моделей задіяти (1–3): за складністю запиту, очікуваними вихідними токенами, ціною й класом моделей і за тим, чи окупається ансамбль. Склад амплуа — слоти моделей (SYNTHES CORE · Моделі).',
        'There is no separate Triad any more. For every answer the persona decides how many models to use (1–3): by request complexity, expected output tokens, model price and class, and whether an ensemble pays off. The persona team is its model slots (SYNTHES CORE · Models).') + '</p>' +
      '<div class="sxe-ctl">' + seg('mode', [['auto', bi('Авто', 'Auto')], ['single', bi('Завжди одна', 'Always one')]]) +
        '<label>' + bi('Бюджет відповіді, $', 'Answer budget, $') + ' <input type="number" min="0.001" max="10" step="0.01" data-sxe-in="budget" value="' + cfg.budget + '"></label>' +
        seg('spec', [['auto', bi('Спеціальність обирає SYNTHES', 'SYNTHES picks specialty')], ['role', bi('Лише активне амплуа', 'Active persona only')]]) +
        '<label><input type="checkbox" data-sxe-ck="trace"' + (cfg.trace ? ' checked' : '') + '> ' + bi('траса під відповіддю', 'trace under the answer') + '</label></div>' +
      '<details><summary>' + bi('Додатково', 'More') + '</summary><div class="sxe-ctl">' +
        '<label>' + bi('Макс. моделей', 'Max models') + ' <input type="number" min="1" max="3" step="1" data-sxe-in="maxK" value="' + cfg.maxK + '"></label>' +
        '<label>' + bi('Мін. довжина, симв.', 'Min length, chars') + ' <input type="number" min="0" max="400" step="10" data-sxe-in="minLen" value="' + cfg.minLen + '"></label>' +
        '<label>' + bi('Ліміт чернетки, с', 'Draft deadline, s') + ' <input type="number" min="15" max="90" step="5" data-sxe-in="deadline" value="' + cfg.deadline + '"></label>' +
        '<label>' + bi('Ліміт примусової Тріади, $', 'Forced-triad limit, $') + ' <input type="number" min="0.01" max="10" step="0.01" data-sxe-in="budgetK3" value="' + cfg.budgetK3 + '"></label>' +
        '</div><p class="sxe-note">' + bi('Ручний вибір трьох моделей Тріади замінено слотами амплуа: склад кожного амплуа задається в SYNTHES CORE · Моделі.', 'The Triad’s manual three-model pick is replaced by persona slots: each persona’s team is set in SYNTHES CORE · Models.') + '</p></details>' +
      '<div class="sxe-wrap"><table class="sxe-tbl"><thead><tr><th>' + bi('Амплуа', 'Persona') + '</th><th>1</th><th>2</th><th>3</th><th>' + bi('Склад · клас', 'Team · class') + '</th><th>' + bi('Досвід', 'Experience') + '</th></tr></thead><tbody>' +
        (rows || '<tr><td colspan="6">—</td></tr>') + '</tbody></table></div>' +
      '<p class="sxe-note">' + bi('Стовпці 1–3 — кошторис типової складної відповіді (аналіз, вхід ~6000 токенів). Жовтим — понад бюджет: туди рушій не піде без зміни бюджету. Невідома ціна рахується як premium.',
        'Columns 1–3 — estimate of a typical complex answer (analysis, ~6000 input tokens). Amber — over budget: the engine will not go there unless the budget changes. Unknown price counts as premium.') + '</p>' +
      (lp ? '<div class="sxe-last"><b>' + bi('Останнє рішення', 'Last decision') + ':</b> ' + esc(lp.role) + ' · ' + esc(bi((KINDS[lp.kind] || [lp.kind])[0], (KINDS[lp.kind] || [lp.kind, lp.kind])[1])) + ' · ' + bi('складність ', 'complexity ') + lp.cx + ' → ' + lp.k + bi(' мод.', ' mod.') + (lp.est && lp.est[lp.k] ? ' · ~$' + money(lp.est[lp.k]) : '') +
        (lp.why && lp.why.length ? '<br>' + lp.why.map(esc).join('<br>') : '') + '</div>' : '');
  }

  /* ═══ patch4 · ПРИМУСОВА ТРІАДА (/к3) ═════════════════════════════════════════
     Команда й розбір — у SXK3 (46a). Тут політика й виконання поверх того ж рушія:
       · k=3 завжди, склад — рівно три слоти активного амплуа (різні, доступні провайдери);
       · не вистачає складу → відмова з поясненням, жодної підміни chain/mixed/дешевшим складом;
       · ліміт — cfg.budgetK3 (за замовчуванням $0.30), НЕ cfg.budget; кошторис вище → відмова;
       · Credo C6 вирішує як завжди (gain=1: це явний запит оператора; бюджетна частина правила діє);
       · режим одна-модель, мінімальна довжина, складність і «вигода» на К3 не впливають;
       · паралельні чернетки → одне зведення основною (слот 1) — той самий механізм, що й у авто-режимі;
       · збій моделі не видається за повну триаду: у трасі «НЕПОВНИЙ n/3»; нуль чернеток → помилка, не fallback;
       · усе пишеться в CORE.ARCHIVE: engine.k3 (refused/result).
     Звичайний sendMsg без /к3 цей код не торкається. */
  var k3arm = null, K3_TTL = 120000, K3_SYS_TOKENS = 3000;
  function armK3(text) { k3arm = { text: String(text == null ? '' : text).trim(), at: Date.now() }; return true; }
  function disarmK3() { k3arm = null; }
  function takeK3(text) {
    var a = k3arm; if (!a) return null;
    if (Date.now() - a.at > K3_TTL) { k3arm = null; return null; }
    if (String(text || '').indexOf(a.text) !== 0) return null;      /* чужий запит — не чіпаємо */
    k3arm = null; return a;
  }
  /* склад: рівно три слоти амплуа, різні провайдери, всі доступні. Нічого не підмінюємо. */
  function k3Team(roleId) {
    var KP = K(), why = [];
    if (!KP) return { ok: false, team: [], why: [bi('CORE недоступне', 'CORE unavailable')] };
    var slots = (window.SX_ROLE_MODELS && SX_ROLE_MODELS.peek) ? SX_ROLE_MODELS.peek(roleId) : [];
    var u = KP.usable ? KP.usable() : [], byIdx = {}, seen = {}, good = 0;
    slots.forEach(function (s) { byIdx[s.slot] = s; });
    for (var i = 0; i < 3; i++) {
      var s = byIdx[i], n = i + 1;
      if (!s) { why.push(bi('слот ', 'slot ') + n + bi(' порожній', ' is empty')); continue; }
      if (u.indexOf(s.prov) < 0) { why.push(bi('слот ', 'slot ') + n + ': ' + s.prov + bi(' недоступний (ключ/помилка/ліміт запитів)', ' unavailable (key/error/rate limit)')); continue; }
      if (seen[s.prov]) { why.push(bi('слот ', 'slot ') + n + ': ' + s.prov + bi(' уже в слоті ', ' already in slot ') + seen[s.prov]); continue; }
      seen[s.prov] = n; good++;
    }
    var team = KP.team(roleId, 3).filter(function (x) { return x.src === 'amplua'; });
    var ok = !why.length && good === 3 && team.length === 3;
    return { ok: ok, team: ok ? team : [], why: why };
  }
  function planK3(role, c, sys, msgs, o) {
    o = o || {};
    var roleId = (role && role.id) || 'core', st = o.stats || stats, tc = TC();
    var tm = o.team ? { ok: o.team.length === 3, team: o.team, why: [bi('у складі ', 'team has ') + o.team.length + bi(' з 3 моделей', ' of 3 models')] } : k3Team(roleId);
    var tin = (o.tin != null) ? o.tin : (tc ? tc.estimate(sys) + tc.estimateMsgs(msgs) : 0);
    var tout = expOut(roleId, c, st), limit = cfg.budgetK3, team = tm.team;
    var p = { v: V, role: roleId, roleName: role && role.name, kind: c.kind, cx: c.cx, len: c.len, tin: tin, tout: tout, team: team, k: 3,
              forced: true, gain: null, div: null, est: {}, why: [], reason: 'k3', reduced: false, limit: limit, refused: null, at: Date.now() };
    function refuse(code, text) { p.refused = { code: code, text: text }; p.reason = code; p.why.push(text); return p; }
    var nm = (role && role.name) || roleId;
    if (!tm.ok) return refuse('k3-team', bi('К3 не запущено: у слотах амплуа «', 'K3 not started: persona «') + nm + bi('» потрібні три різні доступні провайдери — ', '» needs three different usable providers — ') + tm.why.join('; ') + '. ' + bi('Склад не підмінено; змінити його можна в SYNTHES CORE · Моделі.', 'The team was not substituted; change it in SYNTHES CORE · Models.'));
    var cost = o.cost;
    for (var k = 1; k <= 3; k++) p.est[k] = estimate(team, k, tin, tout, false, cost);
    var dv = divergence(roleId, c.kind, st); p.div = r2(dv); p.gain = r2(c.cx * dv);
    if (p.est[3] > limit) return refuse('k3-budget', bi('К3 не запущено: кошторис ~$', 'K3 not started: estimate ~$') + money(p.est[3]) + bi(' понад ліміт $', ' over limit $') + money(limit) + bi('. На дешевший режим не переходжу — підвищте ліміт або скоротіть запит.', '. Not falling back to a cheaper mode — raise the limit or shorten the request.'));
    var cr = (window.CORE && CORE.CREDO) ? CORE.CREDO.decide('spend', { k: 3, cost: p.est[3], budget: limit, gain: 1, dry: !!o.dry }) : { verdict: 'allow' };
    if (cr.verdict !== 'allow') return refuse('k3-credo', 'Credo ' + cr.art + ': ' + cr.why);
    p.why.unshift(bi('примусова триада · ~$', 'forced triad · ~$') + money(p.est[3]) + ' ≤ $' + money(limit));
    return p;
  }
  /* швидка перевірка до відправки: чи взагалі стартуватиме (системний промпт — оцінкою) */
  function k3Preflight(text, o) {
    o = o || {};
    var role = curRole(), c = classify(text), tc = TC(), tin = 0;
    try {
      var hist = (typeof chatHistory !== 'undefined' ? chatHistory.slice(-20) : []).map(function (m) { return { role: m.role, content: m.content }; });
      tin = (tc ? tc.estimate(String(text || '')) + tc.estimateMsgs(hist) : 0) + K3_SYS_TOKENS;
    } catch (e) {}
    var p = planK3(role, c, '', [], { tin: o.tin != null ? o.tin : tin, team: o.team, cost: o.cost, dry: true, stats: o.stats });
    if (p.refused) k3Audit('refused', p);
    return { ok: !p.refused, text: p.refused ? p.refused.text : '', plan: p };
  }
  function k3Error(p) { return Object.assign(new Error((p.refused && p.refused.text) || 'К3'), { k3: true, attempts: [] }); }
  function k3Audit(phase, p, meta) {
    var k = meta && meta.k3;
    arch('engine.k3', { phase: phase, role: p.role, kind: p.kind, limit: cfg.budgetK3, est: (p.est && p.est[3]) || 0, code: (p.refused && p.refused.code) || '',
      team: (p.team || []).map(function (x) { return x.id; }).join(','), ok: k ? k.ok : -1, complete: k ? !!k.complete : false,
      cost: meta ? (meta.cost || 0) : 0, over: k ? !!k.over : false });
  }
  function k3Head(d, okN) {
    var k = d.k3;
    return '◈ К3 · ' + esc((d.roleIcon || '') + ' ' + (d.role || '')) + ' · ' + okN + '/3' + (k.complete ? '' : ' · ⚠ ' + bi('НЕПОВНИЙ', 'INCOMPLETE')) +
      (d.cost ? ' · $' + money(d.cost) : '') + ' / ' + bi('ліміт', 'limit') + ' $' + money(k.limit) + (k.over ? ' ⚠' : '') + ' · ' + ((d.ms || 0) / 1000).toFixed(1) + 's ▾';
  }
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest && e.target.closest('[data-sxe]'); if (!b) return;
    set(b.getAttribute('data-sxe'), b.getAttribute('data-v'));
  });
  document.addEventListener('change', function (e) {
    var t = e.target; if (!t || !t.getAttribute) return;
    var a = t.getAttribute('data-sxe-in'); if (a) { set(a, t.value); return; }
    var c = t.getAttribute('data-sxe-ck'); if (c) set(c, t.checked);
  });
  /* стара панель «Тріада» (якщо її відкрили зі збереженого стану) — переадресація */
  function renderLegacy() {
    var el = document.getElementById('view-triad'); if (!el) return;
    el.innerHTML = '<div class="sec-ttl">' + bi('ТРІАДУ ВБУДОВАНО В АМПЛУА', 'TRIAD IS NOW PART OF PERSONAS') + '</div><p class="sxl-note">' +
      bi('Скільки моделей відповідає, тепер вирішує рушій кожного амплуа: за складністю, токенами й ціною.', 'How many models answer is now decided by each persona’s engine: by complexity, tokens and price.') +
      '</p><button type="button" class="sb" onclick="try{if(window.SXDOCK&&SXDOCK.open)SXDOCK.open(\'lab\',\'roles\');else SXCanon.go(\'lab\',\'roles\')}catch(e){}">' + bi('Відкрити → Амплуа', 'Open → Personas') + '</button>';
  }

  /* ── самоперевірка рішень (без мережі) ─────────────────────────────────── */
  function selftest(quiet) {
    var rows = [], ok = true; function t(n, c, d) { rows.push({ test: n, ok: !!c, note: d || '' }); if (!c) ok = false; }
    var saved = cfg; cfg = {}; for (var k in D) cfg[k] = D[k];
    try {
      var P = { cheap: { in: 0.3, out: 1.5 }, std: { in: 2, out: 10 }, prem: { in: 15, out: 75 } };
      function mk(id, cls) { return { id: id, model: id + '-m', tier: cls === 'prem' ? 'premium' : cls === 'std' ? 'standard' : 'cheap', price: P[cls] }; }
      function cost(x, a, b) { return (a * x.price.in + b * x.price.out) / 1e6; }
      var cheap3 = [mk('a', 'cheap'), mk('b', 'cheap'), mk('c', 'cheap')], prem3 = [mk('a', 'prem'), mk('b', 'prem'), mk('c', 'prem')];
      var big = 'Сравни три архитектуры памяти для ассистента, проанализируй риски и предложи стратегию миграции с планом отката. Почему именно так? Какие компромиссы?';
      var R = { id: 'architect', name: 'Архитектор' }, st0 = {};
      var o = function (team, extra) { var x = { team: team, cost: cost, tin: 6000, stats: st0, dry: true }; for (var q in extra || {}) x[q] = extra[q]; return x; };
      t('коротка репліка → 1 модель', plan(R, classify('привет'), '', [], o(cheap3)).k === 1);
      t('проста репліка → 1 модель', plan(R, classify('Как дела у проекта, всё по плану идёт сегодня у нас?'), '', [], o(cheap3)).k === 1);
      var p3 = plan(R, classify(big), '', [], o(cheap3));
      t('складна задача, дешеві моделі → 3', p3.k === 3, 'k=' + p3.k + ' $' + money(p3.est[3]));
      var pp = plan(R, classify(big), '', [], o(prem3));
      t('складна задача, premium → бюджет обмежує', pp.k < 3, 'k=' + pp.k + ' · ' + pp.why.join(' | '));
      var mix = [mk('a', 'prem'), mk('b', 'prem'), mk('c', 'cheap')]; cfg.budget = 0.5;
      var pe = plan(R, classify(big), '', [], o(mix));
      t('бюджет тисне → дешевша модель пише чернетку', pe.k >= 2 && pe.team[1].id === 'c', pe.team.map(function (x) { return x.id; }).join(','));
      cfg.budget = D.budget; cfg.mode = 'single';
      t('режим «завжди одна» → 1', plan(R, classify(big), '', [], o(cheap3)).k === 1);
      cfg.mode = 'auto';
      var agree = {}; agree['architect:analysis'] = { n: 10, out: 900, en: 12, div: 0.05 };
      t('моделі завжди згодні → ансамбль не окупається', plan(R, { kind: 'analysis', cx: 0.5, len: 300 }, '', [], o(cheap3, { stats: agree })).k === 1);
      t('досвід уточнює вихідні токени', expOut('architect', { kind: 'analysis', cx: 0.5 }, agree) === 900);
      t('розбіжність: однакові ≈ 0', draftDivergence(['Ответ: использовать MEM7 и Supabase с RLS.', 'Ответ: использовать MEM7 и Supabase с RLS.']) <= 0.05);
      t('розбіжність: різні тексти — висока', draftDivergence(['Использовать Redis кластер для кеша сессий 512 мегабайт', 'Лучше выбрать PostgreSQL материализованные представления 2048 строк']) >= 0.6);
      t('класифікація: код', classify('Почини функцию:\n```js\nfunction a(){}\n```').kind === 'code');
      t('класифікація: аналіз', classify('Сравни Supabase и Firebase для нашего случая').kind === 'analysis');
      t('Credo в зведенні', !(window.CORE && CORE.CREDO) || /CODEX_CREDO/.test(CORE.CREDO.promptBlock('synthesis')));
      t('SXTRIAD → цей рушій (сумісність)', !!(window.SXTRIAD && window.SXTRIAD.__engine));
      /* patch4 · /к3 */
      var kq = classify('Сравни архитектуры памяти');
      var k3a = planK3(R, kq, '', [], o(cheap3));
      t('К3: три моделі, forced, без відмови', !k3a.refused && k3a.k === 3 && k3a.forced === true, '$' + money(k3a.est[3]));
      t('К3: коротка/проста репліка k не знижує', !planK3(R, classify('привет'), '', [], o(cheap3)).refused);
      var k3b = planK3(R, kq, '', [], o(cheap3.slice(0, 2)));
      t('К3: менше трьох моделей → відмова, склад не підмінено', !!k3b.refused && k3b.refused.code === 'k3-team' && k3b.team.length === 2);
      cfg.budget = 0.001; var k3c = planK3(R, kq, '', [], o(cheap3)); cfg.budget = D.budget;
      t('К3: ліміт К3 незалежний від звичайного бюджету', !k3c.refused);
      var saveL = cfg.budgetK3; cfg.budgetK3 = 0.0001; var k3d = planK3(R, kq, '', [], o(mix)); cfg.budgetK3 = saveL;
      t('К3: понад ліміт → відмова без дешевшого складу', !!k3d.refused && k3d.refused.code === 'k3-budget' && k3d.team.map(function (x) { return x.id; }).join() === 'a,b,c', k3d.refused && k3d.refused.text.slice(0, 60));
      k3arm = null; armK3('питання про MEM7');
      t('К3: чужий запит не забирає зброю', takeK3('зовсім інше') === null && !!k3arm);
      t('К3: свій запит забирає раз', !!takeK3('питання про MEM7\n📎') && takeK3('питання про MEM7') === null);
      t('К3: budgetK3 у конфігу за замовчуванням', D.budgetK3 === 0.30);
    } catch (e) { t('виняток у самоперевірці', false, String(e && e.message || e)); }
    cfg = saved;
    if (!quiet && console.table) console.table(rows);
    return { ok: ok, version: V, rows: rows };
  }

  var api = { V: V, run: run, bind: bind, plan: plan, classify: classify, estimate: estimate, set: set,
              cfg: function () { return cfg; }, last: function () { return last; }, lastPlan: function () { return lastPlan; },
              stats: function () { return JSON.parse(JSON.stringify(stats)); },
              resetStats: function () { stats = {}; saveStats(); render(); return true; },
              render: render, decorate: decorate, divergence: draftDivergence, selftest: selftest,
              armK3: armK3, disarmK3: disarmK3, takeK3: takeK3, planK3: planK3, k3Team: k3Team, k3Preflight: k3Preflight };
  window.SXTRIAD = { V: V, __engine: true, run: run, bind: bind, decorate: decorate, render: renderLegacy, togglePick: function () {},
    set: function (k, v) { if (k === 'on') return set('mode', v ? 'auto' : 'single'); return set(k, v); },
    team: function () { try { return K() ? K().team(curRole().id, cfg.maxK).map(function (x) { return x.id; }) : []; } catch (e) { return []; } },
    cfg: function () { var o = {}; for (var k in cfg) o[k] = cfg[k]; o.on = cfg.mode !== 'single'; o.picks = []; return o; },
    last: function () { return last; } };
  (function boot() {
    function go() {
      render();
      var tab = document.getElementById('tab-roles');
      if (tab && window.MutationObserver) new MutationObserver(function () { if (!tab.hidden) render(); }).observe(tab, { attributes: true, attributeFilter: ['hidden'] });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go, { once: true }); else setTimeout(go, 0);
    setTimeout(function () { try { decorate(); } catch (e) {} }, 1500);
  })();
  return api;
})();

