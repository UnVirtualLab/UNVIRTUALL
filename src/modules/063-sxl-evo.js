
/* ═══ SXEVO · самосовершенствование Virtual Lab (без LLM) ═══════════════════════════════════
   Порядок, как в принципах SYNTHES: 1) внутренний анализ → 2) проверка в изоляции → 3) предложение человеку →
   4) применение ТОЛЬКО после утверждения → 5) откат в один клик.
   Что делает код:
     observe(d)  — вызывается из SXVL при каждом сообщении: короткие запросы, которые ядро не смогло обработать
                   локально, копятся как «пробелы»; успешно обработанные — как контрольный корпус.
     analyze()   — по каталогу возможностей ядра ищет повторяющиеся пробелы и строит правила-кандидаты.
                   Правило — это ДАННЫЕ (набор слов-триггеров → каноническая команда), не код; eval нет.
     validate()  — четыре проверки: покрытие примеров, отсутствие ложных срабатываний на корпусе,
                   безопасность (только разрешённые безвредные намерения), идемпотентность.
     approve()   — человек утверждает; до этого кандидат ничего не меняет в поведении.
     rewrite()   — на входе в чат: утверждённое правило переписывает фразу в каноническую команду, а потом
                   ещё раз сверяется с SXVL.decide(): если намерение не то, что обещано — не срабатывает.
   Границы v1: правила только на встроенные локальные намерения (время, дата, профиль, навигация).
   Не создаёт код, не меняет принципы мышления, не пишет память и не вызывает MCP.
   Откат: SXEVO.set('on', false) или удалить правило в панели. Состояние: localStorage['sx.evo']. */
window.SXEVO = (function () {
  var KEY = 'sx.evo';
  var st = { cfg: { on: true, min: 3 }, gaps: [], ok: [], cands: [], rules: [], rej: [], n: { obs: 0, fired: 0 }, since: 0, last: 0 };
  try { var o = JSON.parse(localStorage.getItem(KEY) || '{}'); for (var k in o) st[k] = o[k]; st.cfg = Object.assign({ on: true, min: 3 }, st.cfg); } catch (e) {}
  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function bi(u, e) { return window.SXCanon ? SXCanon.bi(u, e) : u; }
  function norm(s) { return String(s || '').toLowerCase().replace(/ё/g, 'е'); }
  function toks(s) { return norm(s).match(/[a-zа-яіїєґ0-9]+/g) || []; }
  var STOPW = {}; 'в во на к ко по о об у с со за из от до для и а но ну же ка бы мне меня мой моя мою пожалуйста плиз давай давайте надо нужно можешь можно ты вы мне ещё еще там тут это эту этот раздел страницу страница вкладку вкладка'.split(' ').forEach(function (w) { STOPW[w] = 1; });

  /* каталог того, что ядро умеет и что безопасно вызывать без подтверждения */
  var SAFE = ['time', 'date', 'recall-profile', 'navigate'];
  var CATALOG = [
    { id: 'nav', name: 'навигация', intent: 'navigate', canon: 'открой {rest}', rest: true, minTrig: 1, kw: ['зайд', 'зайт', 'глян', 'посмотр', 'запуст', 'переключ', 'вызов', 'подив'] },
    { id: 'time', name: 'время', intent: 'time', canon: 'который час', rest: false, minTrig: 1, kw: ['врем', 'час'] },
    { id: 'date', name: 'дата', intent: 'date', canon: 'какое сегодня число', rest: false, minTrig: 1, kw: ['числ', 'дат'] },
    { id: 'profile', name: 'профиль', intent: 'recall-profile', canon: 'что ты знаешь обо мне', rest: false, minTrig: 2, kw: ['помниш', 'знаеш', 'обо', 'мен'] }
  ];
  /* заведомо «чужие» фразы: правило не должно на них срабатывать */
  var NEG = ['привет', 'объясни как работает квантовая запутанность', 'сколько времени займёт разработка модуля памяти', 'напиши функцию сортировки на питоне',
    'что такое час пик', 'запомни что дедлайн 25.11', 'забудь про дедлайн', 'какой у меня город', 'погода в киеве', 'расскажи про память агента',
    'как у тебя дела', 'часть второго раздела', 'что нового', 'помоги с договором', 'какая сегодня погода', 'сделай резюме текста', '127*43'];

  /* ── ядро правила ─────────────────────────────────────────────────────── */
  function hit(words, p) { return words.some(function (w) { return w.indexOf(p) === 0; }); }
  function applyRule(rule, text) {
    var w = toks(text); if (!w.length || w.length > rule.maxw) return null;
    if (!rule.trig.every(function (p) { return hit(w, p); })) return null;
    var left = w.filter(function (x) { return !STOPW[x] && !rule.trig.some(function (p) { return x.indexOf(p) === 0; }); });
    if (rule.rest) { var rest = left.join(' '); if (!rest || rest.length > 40) return null; return rule.canon.replace('{rest}', rest); }
    return left.length <= 2 ? rule.canon : null;
  }
  function guard(rule, rewritten) {
    try { var d = SXVL.decide(rewritten); return d.route === 'local' && !!d.best && d.best.intent === rule.intent; } catch (e) { return false; }
  }
  function validate(rule, group, extraNeg) {
    var tests = [], W = 0, good = 0, bad = [], i;
    group.forEach(function (g) { W += g.n; var r = applyRule(rule, g.t); if (r && guard(rule, r)) good += g.n; });
    tests.push({ n: bi('Покриття прикладів', 'Example coverage'), ok: W > 0 && good / W >= 0.7, info: good + '/' + W });
    var inGroup = {}; group.forEach(function (g) { inGroup[norm(g.t)] = 1; });
    var neg = NEG.slice(); (extraNeg || []).forEach(function (x) { if (!inGroup[norm(x)]) neg.push(x); });
    neg.forEach(function (t) { if (applyRule(rule, t)) bad.push(t); });
    tests.push({ n: bi('Немає хибних спрацьовувань', 'No false triggers'), ok: bad.length === 0, info: neg.length + ' ' + bi('фраз', 'phrases') + (bad.length ? ' · ✕ «' + bad.slice(0, 2).join('», «') + '»' : '') });
    var safe = SAFE.indexOf(rule.intent) >= 0 && /^[a-zа-я ]+(\{rest\})?$/i.test(rule.canon) && !/запомни|забудь|удали|отправ/i.test(rule.canon);
    tests.push({ n: bi('Безпека: лише дозволені наміри', 'Safety: allowed intents only'), ok: safe, info: rule.intent });
    var idem = group.every(function (g) { var r = applyRule(rule, g.t); return !r || !applyRule(rule, r); });
    tests.push({ n: bi('Ідемпотентність', 'Idempotence'), ok: idem, info: '' });
    return tests;
  }
  function buildCands(gaps, ok, rules, rej) {
    var out = [];
    CATALOG.forEach(function (e) {
      var group = gaps.filter(function (g) { return toks(g.t).some(function (w) { return e.kw.some(function (p) { return w.indexOf(p) === 0; }); }); });
      var W = group.reduce(function (a, g) { return a + g.n; }, 0); if (W < st.cfg.min) return;
      var trig = e.kw.filter(function (p) { return group.reduce(function (a, g) { return a + (hit(toks(g.t), p) ? g.n : 0); }, 0) / W >= 0.7; });
      if (trig.length < e.minTrig) return;
      var id = e.id + ':' + trig.join('+'); if (rules.some(function (r) { return r.id === id; }) || rej.indexOf(id) >= 0) return;
      var maxw = group.reduce(function (a, g) { return Math.max(a, toks(g.t).length); }, 0) + 1;
      var rule = { id: id, entry: e.id, name: e.name, intent: e.intent, canon: e.canon, rest: e.rest, trig: trig, maxw: maxw, support: W, ex: group.slice(0, 5).map(function (g) { return g.t; }) };
      var tests = validate(rule, group, ok.concat(gaps.filter(function (g) { return group.indexOf(g) < 0; }).map(function (g) { return g.t; })));
      out.push({ rule: rule, tests: tests, pass: tests.every(function (t) { return t.ok; }), ts: Date.now() });
    });
    return out;
  }

  /* ── наблюдение ───────────────────────────────────────────────────────── */
  function observe(d) {
    if (!st.cfg.on || !d || !d.text) return;
    var t = d.text.replace(/\s+/g, ' ').trim(), n = norm(t); if (t.length > 80 || toks(t).length > 8) return;
    if (d.route === 'local') { st.ok = st.ok.filter(function (x) { return x !== n; }); st.ok.unshift(n); st.ok.length = Math.min(st.ok.length, 100); save(); return; }
    if (d.complexity >= 0.3) return;
    var g = st.gaps.filter(function (x) { return norm(x.t) === n; })[0];
    if (g) { g.n++; g.ts = Date.now(); } else { st.gaps.unshift({ t: t, n: 1, ts: Date.now() }); if (st.gaps.length > 300) st.gaps.length = 300; }
    st.n.obs++; st.since++; save();
    if (st.since >= 5) setTimeout(analyze, 80);
  }
  function analyze() {
    st.since = 0; st.last = Date.now();
    st.cands = buildCands(st.gaps, st.ok, st.rules, st.rej).slice(0, 20); save(); refresh(); return st.cands;
  }

  /* ── решение человека ─────────────────────────────────────────────────── */
  function emit(type, target, ref) { try { if (window.SXEVT) SXEVT.emit(type, { task_id: null, source: 'SXEVO', target: target, ref: ref || {} }); } catch (e) {} }
  function approve(id) {
    var c = st.cands.filter(function (x) { return x.rule.id === id; })[0]; if (!c || !c.pass) return false;
    var r = Object.assign({}, c.rule, { on: true, hits: 0, at: Date.now(), by: 'owner' });
    st.rules.push(r); st.cands = st.cands.filter(function (x) { return x !== c; }); save();
    emit('EVO_RULE_APPROVED', id, { canon: r.canon, trig: r.trig }); refresh(); return true;
  }
  function reject(id) { st.rej.push(id); st.cands = st.cands.filter(function (x) { return x.rule.id !== id; }); save(); emit('EVO_RULE_REJECTED', id); refresh(); }
  function toggle(id) { st.rules.forEach(function (r) { if (r.id === id) r.on = !r.on; }); save(); refresh(); }
  function del(id) { st.rules = st.rules.filter(function (r) { return r.id !== id; }); save(); emit('EVO_RULE_REMOVED', id); refresh(); }

  /* ── вход в чат: до MCP и SXVL ────────────────────────────────────────── */
  function rewrite(text) {
    if (!st.cfg.on || !window.SXVL || !st.rules.length) return null;
    for (var i = 0; i < st.rules.length; i++) {
      var r = st.rules[i]; if (!r.on) continue;
      var out = applyRule(r, text);
      if (out && guard(r, out)) {
        r.hits++; st.n.fired++; save(); emit('EVO_RULE_FIRED', r.id, { from: String(text).slice(0, 80), to: out });
        try { if (window.SXCanon && SXCanon.toast) SXCanon.toast('EVO · «' + String(text).slice(0, 30) + '» → «' + out + '»'); } catch (e) {}
        return out;
      }
    }
    return null;
  }

  /* ── самопроверка на изолированных данных (состояние не трогает) ──────── */
  function selftest() {
    var lines = [], ok = 0;
    function t(n, c) { lines.push((c ? '✓ ' : '✕ ') + n); if (c) ok++; }
    var minB = st.cfg.min; st.cfg.min = 3;
    try {
      var g1 = [{ t: 'зайди в память', n: 2 }, { t: 'зайди в журнал', n: 1 }], c1 = buildCands(g1, [], [], []);
      t('повторяющиеся «зайди в …» → кандидат «навигация»', c1.length === 1 && c1[0].rule.entry === 'nav');
      t('кандидат проходит все 4 проверки', c1.length === 1 && c1[0].pass);
      var r = c1[0] && c1[0].rule; t('перефразировка: «зайди в журнал» → «открой журнал»', !!r && applyRule(r, 'зайди в журнал') === 'открой журнал');
      t('чужая фраза не переписывается', !!r && applyRule(r, 'объясни как работает память') === null);
      var g2 = [{ t: 'скажи время', n: 3 }], c2 = buildCands(g2, ['время'], [], []);
      t('регрессия: «время» из корпуса ловится → кандидат отклонён проверкой', c2.length === 1 && !c2[0].pass);
      var c3 = buildCands(g2, [], [], []); t('без конфликтов «скажи время» → «который час» проходит', c3.length === 1 && c3[0].pass);
      var bad = { id: 'x', entry: 'x', intent: 'forget', canon: 'забудь {rest}', rest: true, trig: ['зайд'], maxw: 4, support: 3, ex: [] };
      t('небезопасное намерение (forget) блокируется', validate(bad, [{ t: 'зайди в память', n: 3 }], []).some(function (x) { return !x.ok; }));
      t('нет утверждённых правил → ничего не переписывается', (function () { var keep = st.rules; st.rules = []; var v = rewrite('зайди в память'); st.rules = keep; return v === null; })());
      var g4 = [{ t: 'зайди в память', n: 1 }]; t('порог поддержки: одного случая мало', buildCands(g4, [], [], []).length === 0);
    } catch (e) { t('исключение: ' + e.message, false); }
    st.cfg.min = minB; return { ok: ok, n: lines.length, lines: lines };
  }
  function runTest() { var r = selftest(), el = document.getElementById('sxevo-test'); if (el) el.innerHTML = '<b class="' + (r.ok === r.n ? 'sxl-ok' : 'sxl-bad') + '">' + r.ok + '/' + r.n + '</b><br>' + r.lines.map(esc).join('<br>'); return r; }

  /* ── панель: вставляется в «Virtual Lab → Engine» ─────────────────────── */
  var covered = function (g) { return CATALOG.some(function (e) { return toks(g.t).some(function (w) { return e.kw.some(function (p) { return w.indexOf(p) === 0; }); }); }); };
  function html() {
    var top = st.gaps.slice().sort(function (a, b) { return b.n - a.n || b.ts - a.ts; }).filter(function (g) { return g.n >= 2; }).slice(0, 8);
    var h = '<h4>' + bi('Самовдосконалення (EVO)', 'Self-improvement (EVO)') + '</h4>' +
      '<div class="sxl-row"><span class="sxl-seg"><button type="button" aria-pressed="' + st.cfg.on + '" onclick="SXEVO.set(\'on\',true)">' + bi('Увімк', 'On') + '</button><button type="button" aria-pressed="' + !st.cfg.on + '" onclick="SXEVO.set(\'on\',false)">' + bi('Вимк', 'Off') + '</button></span></div>' +
      '<p class="sxl-note">' + bi('Код сам знаходить, що не вміє, будує правила, перевіряє їх в ізоляції і пропонує вам. Нічого не вмикається без вашого «Затвердити». Правило — це дані (слова → команда), не код.',
        'The code finds what it cannot do, builds rules, tests them in isolation and proposes them to you. Nothing is enabled without your Approve. A rule is data (words → command), not code.') + '</p>' +
      '<p class="sxl-note">' + bi('Спостережено прогалин', 'Gaps observed') + ': <b>' + st.n.obs + '</b> · ' + bi('правил діє', 'active rules') + ': <b>' + st.rules.filter(function (r) { return r.on; }).length + '</b> · ' + bi('спрацювань', 'fired') + ': <b>' + st.n.fired + '</b></p>';
    h += '<h4 style="margin-top:12px">' + bi('Пропозиції', 'Proposals') + '</h4>';
    if (!st.cands.length) h += '<p class="sxl-note">' + bi('Поки немає. Потрібно ≥ ' + st.cfg.min + ' однакових прогалин, які ядро вміє закрити.', 'None yet. Needs ≥ ' + st.cfg.min + ' repeated gaps the core can cover.') + '</p>';
    st.cands.forEach(function (c) {
      var r = c.rule, ex = r.ex[0] || '';
      h += '<div class="sxl-ck" style="cursor:default;display:block"><div><b>' + esc(r.name) + '</b> · ' + bi('тригер', 'trigger') + ': ' + esc(r.trig.join(' + ')) + '* → «' + esc(r.canon) + '»<small>' + bi('приклади', 'examples') + ': ' + r.ex.map(function (x) { return '«' + esc(x) + '»'; }).join(', ') + ' · ' + bi('підтримка', 'support') + ' ' + r.support + '</small></div>' +
        '<div class="sxl-note">' + c.tests.map(function (x) { return '<span class="' + (x.ok ? 'sxl-ok' : 'sxl-bad') + '">' + (x.ok ? '✓' : '✕') + '</span> ' + esc(x.n) + (x.info ? ' <small>(' + esc(x.info) + ')</small>' : ''); }).join('<br>') + '</div>' +
        '<div class="sxl-row">' + (c.pass ? '<button class="sxl-b" type="button" onclick="(window.SXG ? SXG(\'затвердити правило мислення\') : Promise.resolve(true)).then(function(o){if(o)SXEVO.approve(\'' + esc(r.id) + '\')})">' + bi('Затвердити', 'Approve') + '</button>' : '<span class="sxl-warn">' + bi('Не пройшло перевірку — затвердити не можна', 'Failed a check — cannot approve') + '</span>') +
        '<button class="sxl-b alt" type="button" onclick="SXEVO.reject(\'' + esc(r.id) + '\')">' + bi('Відхилити', 'Reject') + '</button></div></div>';
    });
    h += '<h4 style="margin-top:12px">' + bi('Діючі правила', 'Active rules') + '</h4>';
    if (!st.rules.length) h += '<p class="sxl-note">' + bi('Немає затверджених правил.', 'No approved rules.') + '</p>';
    st.rules.forEach(function (r) {
      h += '<div class="sxl-ck" style="cursor:default"><span style="flex:1;min-width:0"><b>' + esc(r.name) + '</b> · ' + esc(r.trig.join(' + ')) + '* → «' + esc(r.canon) + '»<small>' + (r.on ? 'ON' : 'OFF') + ' · ' + bi('спрацювань', 'hits') + ' ' + r.hits + ' · ' + new Date(r.at).toLocaleDateString() + '</small></span>' +
        '<button class="sxl-b" type="button" style="min-height:32px;padding:6px 10px" onclick="SXEVO.toggle(\'' + esc(r.id) + '\')">' + (r.on ? bi('Вимк', 'Off') : bi('Увімк', 'On')) + '</button>' +
        '<button class="sxl-b alt" type="button" style="min-height:32px;padding:6px 10px" aria-label="delete" onclick="SXEVO.del(\'' + esc(r.id) + '\')">✕</button></div>';
    });
    h += '<h4 style="margin-top:12px">' + bi('Що я поки не вмію', 'What I cannot do yet') + '</h4>';
    h += top.length ? top.map(function (g) { return '<div class="sxl-note">· «' + esc(g.t) + '» ×' + g.n + (covered(g) ? '' : ' <small>(' + bi('поза каталогом можливостей — потрібна нова можливість, а не правило', 'outside the capability catalog — needs a new capability, not a rule') + ')</small>') + '</div>'; }).join('')
      : '<p class="sxl-note">' + bi('Повторюваних прогалин ще немає.', 'No repeated gaps yet.') + '</p>';
    h += '<div class="sxl-row" style="margin-top:10px"><button class="sxl-b" type="button" onclick="SXEVO.analyze()">' + bi('Аналіз зараз', 'Analyze now') + '</button><button class="sxl-b" type="button" onclick="SXEVO.runTest()">' + bi('Самоперевірка', 'Self-test') + '</button>' +
      '<button class="sxl-b alt" type="button" onclick="if(confirm(\'' + bi('Стерти прогалини, пропозиції і правила EVO?', 'Erase EVO gaps, proposals and rules?') + '\'))SXEVO.reset()">' + bi('Скинути', 'Reset') + '</button></div><div id="sxevo-test" class="sxl-note"></div>';
    return h;
  }
  function refresh() {
    var v = document.getElementById('view-engine'); if (!v) return;
    var host = document.getElementById('sxevo-host');
    if (!host) { var g = v.querySelector('.sxl-grid'); if (!g) return; host = document.createElement('div'); host.id = 'sxevo-host'; host.className = 'sxl-card'; host.style.gridColumn = '1/-1'; g.appendChild(host); }
    var keep = document.getElementById('sxevo-test'), prev = keep ? keep.innerHTML : '';
    host.innerHTML = html(); var nt = document.getElementById('sxevo-test'); if (nt && prev) nt.innerHTML = prev;
  }
  setInterval(function () { try { var v = document.getElementById('view-engine'); if (v && v.offsetParent !== null && !document.getElementById('sxevo-host')) refresh(); } catch (e) {} }, 700);
  return { observe: observe, analyze: analyze, rewrite: rewrite, approve: approve, reject: reject, toggle: toggle, del: del, selftest: selftest, runTest: runTest, render: refresh,
    set: function (k, v) { st.cfg[k] = v; save(); refresh(); }, reset: function () { st.gaps = []; st.ok = []; st.cands = []; st.rules = []; st.rej = []; st.n = { obs: 0, fired: 0 }; save(); refresh(); },
    state: function () { return st; }, _apply: applyRule };
})();
