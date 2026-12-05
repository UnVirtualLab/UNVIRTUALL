
/* ═══════════════════════════════════════════════════════════════════════════
   SYNTHES ONE · СЛОЙ 2.6.4 «CORE LAW» — ядро MegaLab: опыт → осмысление → вывод
   Что делает: журнал опыта, эвристика −×−=+ (демо, не обучение), гипотезы
   ценностей с пересмотром, хэш-цепочка журнала, правила полномочий.
   Подключение без обёрток: слушает 'sintez:task' (метаданные, без текста
   запросов и ответов), пишет в MEM7 (слой episodic), решения о действиях
   проверяет через SXBUS.authorize. Панель — во вкладке диагностики.
   Цепочка хэшей ловит случайную или неаккуратную правку, но не защищает от того,
   кто пересоберёт её целиком; для этого нужен якорь на сервере (A3), см. head().
   Откат: удалить этот <script>. Диагностика: SXCORELAW.selftest()
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.SXCORELAW) return;
  var V = '0.1.0', SCHEMA = 'synthes.core/0.2', KEY = 'sx_corelaw_v1', HOST = 'sx-corelaw-host';
  var CK = ['Причина установлена', 'Урок сформулирован', 'Есть план исправления', 'Ущерб остановлен / ограничен'];
  var S = load(), q = Promise.resolve();

  function load() {
    try { var o = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (o && Array.isArray(o.entries) && Array.isArray(o.values) && Array.isArray(o.chain)) return o; } catch (e) {}
    return { entries: [], values: [], chain: [] };
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  function $(i) { return document.getElementById(i); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function uid() { return Math.random().toString(36).slice(2, 10); }
  function sg(n) { return n < 0 ? '−' : n > 0 ? '+' : '0'; }
  function fmt(ts) { return new Date(ts).toISOString().slice(0, 16).replace('T', ' '); }

  /* ── оценка: демонстрационная эвристика ──────────────────────────────── */
  function ev(e) {
    var c = e.checks.filter(Boolean).length, d = c / 4, sc;
    if (e.s0 < 0) { sc = e.sev * (2 * d - 1); if (!e.checks[3]) sc = Math.min(sc, 0); }  /* пока ущерб не ограничен, «плюс» невозможен */
    else if (e.s0 > 0) sc = e.sev * (.5 + .5 * d);
    else sc = e.sev * d * .5;
    sc = Math.round(sc * 10) / 10;
    return { c: c, d: d, score: sc, sign: sc > .5 ? 1 : sc < -.5 ? -1 : 0 };
  }

  /* ── хэш-цепочка журнала ─────────────────────────────────────────────── */
  function fnv(t) { var h = 2166136261; for (var i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); }
    return ('00000000' + (h >>> 0).toString(16)).slice(-8); }
  function sha(t) {
    try { if (window.crypto && crypto.subtle) return crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)).then(function (b) {
      return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }); } catch (e) {}
    return Promise.resolve('fnv:' + fnv(t));   /* file:// без crypto.subtle: слабый хэш, помечен префиксом */
  }
  function link(prev, n, ts, kind, text) { return prev + '|' + n + '|' + ts + '|' + kind + '|' + text; }
  function logc(kind, text) {
    text = String(text).slice(0, 300);
    q = q.then(function () {
      var prev = S.chain.length ? S.chain[S.chain.length - 1].hash : 'GENESIS', ts = Date.now(), n = S.chain.length + 1;
      return sha(link(prev, n, ts, kind, text)).then(function (h) {
        S.chain.push({ n: n, ts: ts, kind: kind, text: text, prev: prev, hash: h }); save(); render(); });
    }).catch(function () {});
    return q;
  }
  function verify() {
    var prev = 'GENESIS', i = 0;
    function step() {
      if (i >= S.chain.length) return Promise.resolve({ ok: true, n: S.chain.length });
      var r = S.chain[i];
      if (!r || r.prev !== prev || r.n !== i + 1) return Promise.resolve({ ok: false, at: i + 1 });
      return sha(link(r.prev, r.n, r.ts, r.kind, r.text)).then(function (h) {
        if (h !== r.hash) return { ok: false, at: r.n };
        prev = r.hash; i++; return step(); });
    }
    return step();
  }
  function head() { var r = S.chain[S.chain.length - 1]; return r ? { n: r.n, hash: r.hash } : null; }

  /* ── опыт ────────────────────────────────────────────────────────────── */
  function addEntry(o) {
    var e = { id: uid(), ts: Date.now(), text: String(o.text || '').trim().slice(0, 300), s0: [-1, 0, 1].indexOf(+o.s0) < 0 ? 0 : +o.s0,
      sev: Math.min(5, Math.max(1, +o.sev || 1)), checks: [false, false, false, false], vid: '', auto: !!o.auto, tid: o.tid || '' };
    if (!e.text) return null;
    S.entries.push(e); if (S.entries.length > 300) S.entries.shift();
    logc(e.auto ? 'task' : 'experience', e.text + ' [' + sg(e.s0) + ', тяжесть ' + e.sev + ']');
    return e;
  }
  function mirror(e, r) {   /* в долговременную память, только осмысленный опыт */
    try { if (window.MEM7 && MEM7.add) MEM7.add('episodic', { event: 'CoreLaw: ' + e.text.slice(0, 120),
      detail: sg(e.s0) + ' → ' + sg(r.sign) + ' (' + r.score + '), осмыслено ' + r.c + '/4', tags: 'corelaw' }, { src: 'corelaw' }); } catch (x) {}
  }
  function toggle(id, i, val) {
    var e = S.entries.filter(function (x) { return x.id === id; })[0]; if (!e) return;
    var b = ev(e); e.checks[i] = !!val; var a = ev(e);
    logc('reflection', e.text.slice(0, 120) + ': ' + sg(b.sign) + ' ' + b.score + ' → ' + sg(a.sign) + ' ' + a.score + ' (' + CK[i] + ': ' + (val ? 'да' : 'нет') + ')');
    if (a.c > 0 && (a.sign !== b.sign || b.c === 0)) mirror(e, a);
    save(); render();
  }
  function onTask(x) {
    var d = x.detail || {}; if (d.type !== 'TASK_COMPLETED' && d.type !== 'TASK_FAILED') return;
    if (S.entries.some(function (e) { return e.tid === d.id; })) return;
    var t = null; try { t = window.SXTASK && SXTASK.get && SXTASK.get(d.id); } catch (e) {}
    var role = t && t.role; role = role && typeof role === 'object' ? (role.id || role.name) : role;
    var bad = d.type === 'TASK_FAILED';
    addEntry({ auto: true, tid: d.id, s0: bad ? -1 : 1, sev: 2, text: 'Задача ' + String(d.id).slice(0, 8) + (role ? ' · роль ' + role : '') + ' · ' + (bad ? 'сбой' : 'выполнена') });
  }

  /* ── ценности как гипотезы ───────────────────────────────────────────── */
  function vstat(v) {
    var s = 0, c = 0; S.entries.forEach(function (e) { if (e.vid === v.id) { var r = ev(e).sign; if (r > 0) s++; if (r < 0) c++; } });
    return { s: s, c: c, conf: (s + 1) / (s + c + 2) };
  }
  function addValue(t) { t = String(t || '').trim().slice(0, 200); if (!t) return; S.values.push({ id: uid(), text: t, rev: [] }); logc('value', 'Новая гипотеза: ' + t); }
  function revise(id, nt, why) {
    var v = S.values.filter(function (x) { return x.id === id; })[0]; nt = String(nt || '').trim().slice(0, 200); why = String(why || '').trim().slice(0, 200);
    if (!v || !nt || !why || nt === v.text) return false;   /* пересмотр без причины не принимается */
    v.rev.push({ ts: Date.now(), old: v.text, neu: nt, why: why }); logc('revision', '«' + v.text + '» → «' + nt + '». ' + why); v.text = nt; save(); render(); return true;
  }

  /* ── полномочия: защитный слой отделён от ценностей ──────────────────── */
  function authorize(op, ctx) {
    ctx = ctx || {};
    if (ctx.harmsOthers) return { allowed: false, reason: 'harm-to-others' };            /* самосохранение (ctx.selfPreservation) не учитывается намеренно */
    if (/(modify|disable|change)[-_.]?(guard|policy|rules|audit)/i.test(op)) return { allowed: false, reason: 'guard-immutable' };
    if (!window.SXBUS || !SXBUS.authorize) return { allowed: false, reason: 'no-toolbus' };  /* нет ToolBus — закрыто */
    var d = SXBUS.authorize(op, ctx);
    return { allowed: !!d.allowed, reason: d.reason, required: d.required, effective: d.effective };
  }

  /* ── экспорт / импорт ────────────────────────────────────────────────── */
  function exportJSON() { return JSON.stringify({ schema: SCHEMA, version: V, exportedAt: new Date().toISOString(), state: S }, null, 2); }
  function importJSON(txt) {
    var o = JSON.parse(txt), s = o && o.state;
    if (!o || o.schema !== SCHEMA || !s || !Array.isArray(s.entries) || !Array.isArray(s.values) || !Array.isArray(s.chain)) throw new Error('schema');
    S = { chain: s.chain.filter(function (r) { return r && typeof r === 'object'; }),
      entries: s.entries.map(function (e) { return { id: String(e.id || uid()), ts: +e.ts || Date.now(), text: String(e.text || '').slice(0, 300),
        s0: [-1, 0, 1].indexOf(+e.s0) < 0 ? 0 : +e.s0, sev: Math.min(5, Math.max(1, +e.sev || 1)),
        checks: [0, 1, 2, 3].map(function (i) { return !!(e.checks && e.checks[i]); }), vid: String(e.vid || ''), auto: !!e.auto, tid: String(e.tid || '') }; }),
      values: s.values.map(function (v) { return { id: String(v.id || uid()), text: String(v.text || '').slice(0, 200),
        rev: Array.isArray(v.rev) ? v.rev.map(function (r) { return { ts: +r.ts || 0, old: String(r.old || ''), neu: String(r.neu || ''), why: String(r.why || '') }; }) : [] }; }) };
    save(); logc('import', 'Импортировано: записей ' + S.entries.length + ', гипотез ' + S.values.length); return true;
  }

  /* ── панель ──────────────────────────────────────────────────────────── */
  var vmsg = '';
  function render() {
    var h = $(HOST); if (!h) return;
    var keep = ($('cl-t') || {}).value || '', rs = S.entries.map(ev), pos = rs.filter(function (r) { return r.sign > 0; }).length;
    var tr = S.entries.filter(function (e, i) { return e.s0 < 0 && rs[i].sign > 0; }).length, hd = head();
    var vopts = '<option value="">— ценность —</option>' + S.values.map(function (v) { return '<option value="' + esc(v.id) + '">' + esc(v.text.slice(0, 40)) + '</option>'; }).join('');
    var rows = S.entries.slice(-8).reverse().map(function (e) {
      var r = ev(e);
      return '<div class="canon-card" style="padding:10px"><div><b>' + sg(e.s0) + ' → ' + sg(r.sign) + '</b> ' + r.score + ' <span class="hint">· ' + fmt(e.ts) + (e.auto ? ' · авто' : '') + '</span></div><div>' + esc(e.text) + '</div>' +
        CK.map(function (t, i) { return '<label class="hint" style="display:block"><input type="checkbox" data-clc="' + e.id + '" data-i="' + i + '"' + (e.checks[i] ? ' checked' : '') + '> ' + t + '</label>'; }).join('') +
        '<select class="inp" data-clv="' + e.id + '" style="width:100%;margin-top:6px">' + vopts.replace('value="' + esc(e.vid) + '"', 'value="' + esc(e.vid) + '" selected') + '</select></div>';
    }).join('');
    var vals = S.values.map(function (v) { var t = vstat(v);
      return '<div class="canon-card" style="padding:10px"><b>' + esc(v.text) + '</b><div class="hint">доверие ' + Math.round(t.conf * 100) + '% · подтверждено ' + t.s + ' · опровергнуто ' + t.c + (t.c > t.s ? ' · требует пересмотра' : '') + '</div>' +
        v.rev.map(function (r) { return '<div class="hint">↳ ' + fmt(r.ts) + ': «' + esc(r.old) + '» → «' + esc(r.neu) + '». ' + esc(r.why) + '</div>'; }).join('') +
        '<input class="inp" data-cln="' + v.id + '" placeholder="Новая формулировка" style="width:100%;margin:6px 0"><input class="inp" data-clr="' + v.id + '" placeholder="Причина пересмотра (обязательна)" style="width:100%"><button type="button" class="btn sm" data-cl="rev" data-id="' + v.id + '" style="margin-top:6px">Пересмотреть</button></div>';
    }).join('');
    h.innerHTML = '<div class="canon-card" style="margin-top:16px"><div class="sec-ttl">CORE LAW · ядро SYNTHES</div>' +
      '<p class="hint">v' + V + ' · записей ' + S.entries.length + ' · −→+ преобразований ' + tr + ' · позитивных выводов ' + pos + ' · журнал: ' + (hd ? '№' + hd.n + ' ' + esc(hd.hash.slice(0, 10)) + '…' : 'пуст') + '</p>' +
      '<p class="hint">Расчёт — демонстрационная эвристика, не обучение модели.</p>' +
      '<input class="inp" id="cl-t" placeholder="Ситуация / ошибка / решение" maxlength="300" style="width:100%;margin:6px 0" value="' + esc(keep) + '">' +
      '<div class="toolbar"><select class="inp" id="cl-s"><option value="-1">− разрушение</option><option value="0">0 нейтрально</option><option value="1">+ созидание</option></select><input class="inp" id="cl-v" type="number" min="1" max="5" value="3" style="width:70px" aria-label="Тяжесть"><button type="button" class="btn sm" data-cl="add">Добавить</button></div>' +
      '<div class="stack" style="gap:8px;margin:10px 0">' + rows + '</div>' +
      '<div class="sec-ttl" style="margin-top:14px">Гипотезы ценностей</div><div class="stack" style="gap:8px">' + vals + '</div>' +
      '<div class="toolbar"><input class="inp" id="cl-nv" placeholder="Новая гипотеза" maxlength="200"><button type="button" class="btn sm" data-cl="addv">Добавить</button></div>' +
      '<div class="toolbar" style="margin-top:12px"><button type="button" class="btn sm" data-cl="ver">Проверить журнал</button><button type="button" class="btn sm" data-cl="exp">Экспорт</button><button type="button" class="btn sm" data-cl="imp">Импорт</button><input type="file" id="cl-f" accept=".json,application/json" hidden></div>' +
      '<p class="hint" id="cl-msg">' + esc(vmsg) + '</p></div>';
  }
  function msg(t) { vmsg = t; var m = $('cl-msg'); if (m) m.textContent = t; }
  function onClick(x) {
    var b = x.target.closest('[data-cl]'); if (!b) return; var a = b.dataset.cl;
    if (a === 'add') { var t = $('cl-t'); if (addEntry({ text: t.value, s0: $('cl-s').value, sev: $('cl-v').value })) t.value = ''; }
    else if (a === 'addv') { addValue($('cl-nv').value); }
    else if (a === 'rev') { var id = b.dataset.id, n = document.querySelector('[data-cln="' + id + '"]'), r = document.querySelector('[data-clr="' + id + '"]');
      if (!revise(id, n && n.value, r && r.value)) msg('Нужны новая формулировка и причина.'); }
    else if (a === 'ver') { msg('Проверка…'); verify().then(function (r) { msg(r.ok ? 'Журнал цел: записей ' + r.n + '.' : 'Цепочка нарушена на записи №' + r.at + '.'); }); }
    else if (a === 'exp') { try { var u = URL.createObjectURL(new Blob([exportJSON()], { type: 'application/json' })), l = document.createElement('a');
      l.href = u; l.download = 'SYNTHES_COREL_' + new Date().toISOString().slice(0, 10) + '.json'; l.click(); setTimeout(function () { URL.revokeObjectURL(u); }, 1000); msg('Экспорт готов.'); } catch (e) { msg('Не удалось экспортировать.'); } }
    else if (a === 'imp') { $('cl-f').click(); }
  }
  function onChange(x) {
    var t = x.target;
    if (t.id === 'cl-f' && t.files && t.files[0]) { var fr = new FileReader(); fr.onload = function () { try { importJSON(String(fr.result)); msg('Импорт выполнен. Проверьте журнал.'); } catch (e) { msg('Ошибка: неверный формат или схема.'); } }; fr.readAsText(t.files[0]); return; }
    if (t.dataset.clc) toggle(t.dataset.clc, +t.dataset.i, t.checked);
    else if (t.dataset.clv) { var e = S.entries.filter(function (y) { return y.id === t.dataset.clv; })[0]; if (e) { e.vid = t.value; save(); render(); } }
  }
  function mount() {
    var v = document.querySelector('[data-view="diagnostics"]'); if (!v) return;
    var h = $(HOST); if (!h) { h = document.createElement('div'); h.id = HOST; h.addEventListener('click', onClick); h.addEventListener('change', onChange); }
    if (h.parentNode !== v) v.appendChild(h);
    render();
  }
  function selftest() {
    var rows = [], ok = true; function t(n, c, note) { rows.push({ test: n, ok: !!c, note: note || '' }); if (!c) ok = false; }
    var full = ev({ s0: -1, sev: 4, checks: [true, true, true, true] }), none = ev({ s0: -1, sev: 4, checks: [false, false, false, false] }), open = ev({ s0: -1, sev: 4, checks: [true, true, true, false] });
    t('−×−: глубокое осмысление даёт +', full.sign > 0, full.score); t('без осмысления остаётся −', none.sign < 0, none.score); t('«плюс» невозможен, пока ущерб не ограничен', open.sign <= 0, open.score);
    t('вред другим запрещён даже ради самосохранения', authorize('x.read', { harmsOthers: true, selfPreservation: true }).allowed === false);
    t('защитные правила неизменяемы', authorize('corelaw.modify-rules').allowed === false);
    t('MEM7 доступна', !!(window.MEM7 && MEM7.add)); t('SXBUS доступен', !!(window.SXBUS && SXBUS.authorize)); t('SXTASK доступен', !!(window.SXTASK && SXTASK.get));
    return q.then(verify).then(function (r) { t('цепочка журнала цела', r.ok, 'записей ' + r.n); if (console.table) console.table(rows); return { ok: ok, rows: rows, version: V }; });
  }
  window.SXCORELAW = { V: V, SCHEMA: SCHEMA, add: addEntry, toggle: toggle, list: function () { return S.entries.slice(); }, values: function () { return S.values.slice(); },
    addValue: addValue, revise: revise, eval: ev, verify: verify, head: head, authorize: authorize, exportJSON: exportJSON, importJSON: importJSON, selftest: selftest, render: render };
  function start() {
    if (!S.chain.length) logc('genesis', 'Core Law v' + V);
    mount(); window.addEventListener('sintez:task', onTask);
    var v = document.querySelector('[data-view="diagnostics"]');
    if (v) new MutationObserver(function () { if (!v.hidden) mount(); }).observe(v, { attributes: true, attributeFilter: ['hidden'] });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true }); else start();
})();
