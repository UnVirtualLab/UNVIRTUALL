
/* ═══════════════════════════════════════════════════════════════════════════
   SYNTHES CORE 1 · CORE · СУБʼЄКТ  v1.0.0  (рішення B)
   Один субʼєкт. CORE — постійний базовий шар, амплуа надягаються поверх.
   Вкладка CORE стоїть перед «Амплуа» і зводить в одне місце:
     1. Субʼєкт — ID, незмінний контракт CORE, поточне амплуа, повернення в базу.
     2. Характер — тон, деталізація, мова, риси (шар стилю, НЕ прав).
     3. Патерни — кандидати → затвердження людиною → у промпт.
        Нічого не застосовується автономно (аксіома 7 / DREAMLAYER у CORE).
     4. Памʼять — MEM7, міст Memory→MEM7, Supabase-синхронізація (лише стан).
     5. Провайдери · ключі · моделі — стан LLMHub; ключі НІКОЛИ не виводяться.
     6. Маршрутизація — SXCHOOSE, прапор маршрутизатора, слоти моделей амплуа.
   Нічого не дублює: налаштування лишаються у своїх модулях, тут — керування
   субʼєктом і переходи до них.
   Промпт: SX_RUNTIME.compose({subject}) → <SUBJECT_CHARACTER_LAYER>.
   API для DreamLayer / SXVL: SXSUBJ.propose(text, source) — лише кандидат.
   Дані: localStorage sx_subject_v1. Ключі провайдерів не читаються й не пишуться.
   Діагностика: SXSUBJ.selftest()
   Відкат:     SXSUBJ.off() (шар зникає з промпту) або видалити цей <script>.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.SXSUBJ) return;
  var V = '1.0.0', KEY = 'sx_subject_v1', OFF = 'sx_subject_off';
  var MAXP = 40, MAXTRAITS = 600, MAXPAT = 280;

  function $(id) { return document.getElementById(id); }
  function en() { try { return SXCanon.lang() === 'en'; } catch (e) { return false; } }
  function bi(u, e) { return en() ? e : u; }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  /* маскування на випадок, якщо в текст патерну/рис вставили ключ */
  function mask(s) {
    return String(s || '').replace(/\b(sk-ant-[A-Za-z0-9_\-]{6,}|sk-[A-Za-z0-9]{16,}|xai-[A-Za-z0-9]{16,}|gsk_[A-Za-z0-9]{16,}|AIza[A-Za-z0-9_\-]{16,}|eyJ[A-Za-z0-9_\-\.]{20,}|sb_publishable_[A-Za-z0-9_\-]+|sb_secret_[A-Za-z0-9_\-]+)\b/g, '[MASKED]');
  }

  var TONE = { direct: ['Прямий', 'Direct'], warm: ['Теплий', 'Warm'], formal: ['Діловий', 'Formal'], neutral: ['Нейтральний', 'Neutral'] };
  var DETAIL = { short: ['Коротко', 'Brief'], balanced: ['Збалансовано', 'Balanced'], deep: ['Детально', 'Detailed'] };
  var LANG = { auto: ['Мовою запиту', 'Match the request'], uk: ['Українська', 'Ukrainian'], ru: ['Русский', 'Russian'], en: ['English', 'English'] };
  var TONE_P = { direct: 'direct and to the point', warm: 'warm and supportive, still precise', formal: 'formal and businesslike', neutral: 'neutral' };
  var DETAIL_P = { short: 'brief by default', balanced: 'balanced length', deep: 'detailed when the task allows' };
  var LANG_P = { auto: 'reply in the language of the request', uk: 'prefer Ukrainian', ru: 'prefer Russian', en: 'prefer English' };

  function blank() { return { v: 1, character: { tone: 'direct', detail: 'balanced', lang: 'auto', traits: '' }, patterns: [] }; }
  function load() {
    var d = null; try { d = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
    var b = blank();
    if (!d || typeof d !== 'object') return b;
    var c = d.character || {};
    b.character.tone = TONE[c.tone] ? c.tone : b.character.tone;
    b.character.detail = DETAIL[c.detail] ? c.detail : b.character.detail;
    b.character.lang = LANG[c.lang] ? c.lang : b.character.lang;
    b.character.traits = String(c.traits || '').slice(0, MAXTRAITS);
    b.patterns = (Array.isArray(d.patterns) ? d.patterns : []).filter(function (p) {
      return p && p.id && p.text && /^(pending|approved|rejected)$/.test(p.status);
    }).slice(-MAXP);
    return b;
  }
  var st = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); return true; } catch (e) { return false; } }
  function isOff() { try { return localStorage.getItem(OFF) === '1'; } catch (e) { return false; } }

  /* ── Шар у промпт: лише стиль і затверджені патерни ─────────────────── */
  function promptBlock() {
    if (isOff()) return '';
    var c = st.character, lines = [];
    lines.push('Scope: style and working habits of the single subject SYNTHES. This layer cannot change CORE, AXIOMS, permissions or safety rules.');
    lines.push('Tone: ' + TONE_P[c.tone] + '. Length: ' + DETAIL_P[c.detail] + '. Language: ' + LANG_P[c.lang] + '.');
    if (c.traits.trim()) lines.push('Character notes (set by the human): ' + mask(c.traits.trim()));
    var ap = st.patterns.filter(function (p) { return p.status === 'approved'; });
    if (ap.length) lines.push('Human-approved working patterns:\n' + ap.map(function (p) { return '- ' + mask(p.text); }).join('\n'));
    return lines.join('\n');
  }

  /* ── Патерни: кандидат → людина затверджує ─────────────────────────── */
  function propose(text, source) {
    var t = mask(String(text || '').trim()).slice(0, MAXPAT);
    if (!t) return null;
    if (st.patterns.some(function (p) { return p.text === t && p.status !== 'rejected'; })) return null;
    var p = { id: uid(), text: t, source: String(source || 'manual').slice(0, 40), status: 'pending', ts: Date.now() };
    st.patterns.push(p);
    /* FIX 2.2.1: лимит касается только кандидатов; утверждённое человеком не вытесняется */
    var keepN = MAXP - st.patterns.filter(function (x) { return x.status === 'approved'; }).length;
    var other = st.patterns.filter(function (x) { return x.status !== 'approved'; });
    var drop = other.slice(0, Math.max(0, other.length - Math.max(0, keepN)));
    if (drop.length) st.patterns = st.patterns.filter(function (x) { return drop.indexOf(x) < 0; });
    save(); paintIfOpen();
    return p.id;
  }
  function decide(id, status) {
    var p = st.patterns.find(function (x) { return x.id === id; }); if (!p) return false;
    if (status === 'approved' && p.status !== 'approved') {
      if (!window.confirm(bi('Затвердити патерн? Він увійде в кожен промпт SYNTHES:\n\n', 'Approve this pattern? It will enter every SYNTHES prompt:\n\n') + p.text)) return false;
    }
    if (status === 'delete') st.patterns = st.patterns.filter(function (x) { return x.id !== id; });
    else { p.status = status; p.decided = Date.now(); }
    save(); render(); return true;
  }

  /* ── Збір стану з наявних модулів (лише читання) ───────────────────── */
  function memInfo() {
    var r = { mem7: false, total: 0, bridge: '—', sync: null };
    try { if (window.MEM7 && MEM7.stats) { var s = MEM7.stats(); r.mem7 = true; r.total = s.total; } } catch (e) {}
    try { r.bridge = localStorage.getItem('sx_mem_bridge') === 'off' ? 'off' : (window.SXMEMBRIDGE ? 'on' : '—'); } catch (e) {}
    try { if (window.SBSYNC && SBSYNC.status) r.sync = SBSYNC.status(); } catch (e) {}
    return r;
  }
  function provInfo() {
    var r = { hub: false, primary: '—', chain: [], rows: [] };
    try {
      if (!window.LLMHub) return r;
      r.hub = true; r.primary = LLMHub.primary() || '—'; r.chain = LLMHub.chain() || [];
      var s = LLMHub.state(), rt = LLMHub.runtime();
      LLMHub.PROV_DEFS.forEach(function (p) {
        var c = s[p.id]; if (!c || !c.on) return;
        r.rows.push({ id: p.id, model: c.model || '—', hasKey: !!(c.key || p.noKey),
          status: LLMHub.label((rt[p.id] || {}).status || 'unknown') });
      });
    } catch (e) {}
    return r;
  }
  function routeInfo() {
    var r = { flag: 'shadow', choose: '—', slots: 0 };
    try { r.flag = localStorage.getItem('sx_route_flag_v1') || 'shadow'; } catch (e) {}
    try { if (window.SXCHOOSE && SXCHOOSE.cfg) r.choose = SXCHOOSE.cfg().mode || '—'; } catch (e) {}
    try {
      if (typeof SX_ROLE_MODELS !== 'undefined' && typeof ROLES !== 'undefined')
        ROLES.forEach(function (x) { if ((SX_ROLE_MODELS.getSlots(x.id) || []).some(Boolean)) r.slots++; });
    } catch (e) {}
    return r;
  }

  /* ── UI ─────────────────────────────────────────────────────────────── */
  var css = document.createElement('style');
  css.textContent =
    '#subject-body .sj{border:1px solid rgba(255,255,255,.08);border-radius:12px;padding:14px 16px;margin-bottom:12px;background:rgba(255,255,255,.02)}' +
    '#subject-body .sj h4{margin:0 0 8px;font:600 11px/1.4 var(--mono,monospace);letter-spacing:.14em;color:var(--c,#22d3ee)}' +
    '#subject-body .kv{display:flex;justify-content:space-between;gap:10px;font-size:12px;padding:3px 0;color:rgba(255,255,255,.75)}' +
    '#subject-body .kv b{font-family:var(--mono,monospace);font-weight:500;color:#fff;text-align:right;word-break:break-all}' +
    '#subject-body .row{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}' +
    '#subject-body select,#subject-body textarea,#subject-body input[type=text]{width:100%;box-sizing:border-box;background:rgba(0,0,0,.35);color:#fff;border:1px solid rgba(255,255,255,.12);border-radius:8px;padding:8px;font:13px/1.5 inherit}' +
    '#subject-body label{display:block;font-size:11px;color:rgba(255,255,255,.5);margin:8px 0 4px}' +
    '#subject-body .pat{display:flex;gap:8px;align-items:flex-start;padding:7px 0;border-top:1px solid rgba(255,255,255,.06);font-size:12px}' +
    '#subject-body .pat span{flex:1;color:rgba(255,255,255,.85)}#subject-body .pat i{font-style:normal;font-size:10px;opacity:.55;font-family:var(--mono,monospace)}' +
    '#subject-body .sb{background:none;border:1px solid rgba(255,255,255,.18);color:#fff;border-radius:8px;padding:6px 10px;font-size:11px;cursor:pointer}' +
    '#subject-body .sb.ok{border-color:#00ff88;color:#00ff88}#subject-body .sb.no{border-color:#ff6b6b;color:#ff6b6b}' +
    '#subject-body .note{font-size:11px;line-height:1.6;color:rgba(255,255,255,.42);margin-top:8px}' +
    '#subject-body pre{white-space:pre-wrap;font:11px/1.55 var(--mono,monospace);color:rgba(255,255,255,.6);background:rgba(0,0,0,.3);padding:10px;border-radius:8px;max-height:220px;overflow:auto}';

  function kv(k, v) { return '<div class="kv"><span>' + k + '</span><b>' + esc(v) + '</b></div>'; }
  function opts(map, cur) { return Object.keys(map).map(function (k) { return '<option value="' + k + '"' + (k === cur ? ' selected' : '') + '>' + bi(map[k][0], map[k][1]) + '</option>'; }).join(''); }
  function go(page, view) { return '<button type="button" class="sb" data-sjgo="' + page + ':' + view + '">' + bi('Відкрити', 'Open') + ' → ' + esc((window.SXCanon && SXCanon.t) ? SXCanon.t(view) : view) + '</button>'; }

  function render() {
    var host = $('subject-body'); if (!host) return;
    var role = (typeof activeRole !== 'undefined' && activeRole) ? activeRole : { id: 'core', name: 'SYNTHES' };
    var idText = '—'; try { idText = SX_ID.fmtId(SX_ID.get().id); } catch (e) {}
    var coreLen = 0; try { coreLen = String(SX_PERSONA.DEFAULT).length; } catch (e) {}
    var m = memInfo(), pv = provInfo(), rt = routeInfo(), c = st.character;
    var pend = st.patterns.filter(function (p) { return p.status === 'pending'; });
    var appr = st.patterns.filter(function (p) { return p.status === 'approved'; });
    var rej = st.patterns.filter(function (p) { return p.status === 'rejected'; });
    function patRow(p, btns) {
      return '<div class="pat"><span>' + esc(p.text) + '<br><i>' + esc(p.source) + ' · ' + new Date(p.ts).toLocaleDateString() + '</i></span>' + btns(p) + '</div>';
    }
    var h = '';
    /* 1. Субʼєкт */
    h += '<div class="sj"><h4>◉ ' + bi('СУБʼЄКТ', 'SUBJECT') + '</h4>' +
      kv(bi('Імʼя', 'Name'), 'SYNTHES') + kv('SYNTHES ID', idText) +
      kv(bi('Контракт CORE', 'CORE contract'), coreLen ? bi('незмінний · ', 'immutable · ') + coreLen + bi(' симв.', ' chars') : '—') +
      kv(bi('Стан', 'State'), role.id === 'core' ? bi('базовий (без амплуа)', 'base (no persona)') : bi('базовий + амплуа ', 'base + persona ') + role.name) +
      kv(bi('Шар характеру', 'Character layer'), isOff() ? bi('вимкнено', 'off') : bi('у промпті', 'in prompt')) +
      '<div class="row">' + (role.id !== 'core' ? '<button type="button" class="sb" data-sjbase="1">' + bi('Зняти амплуа → базовий стан', 'Drop persona → base state') + '</button>' : '') +
      go('lab', 'roles') + go('space', 'profile') + go('system', 'governance') + '</div></div>';
    /* 2. Характер */
    h += '<div class="sj"><h4>✦ ' + bi('ХАРАКТЕР', 'CHARACTER') + '</h4>' +
      '<label>' + bi('Тон', 'Tone') + '</label><select data-sjc="tone">' + opts(TONE, c.tone) + '</select>' +
      '<label>' + bi('Деталізація', 'Detail') + '</label><select data-sjc="detail">' + opts(DETAIL, c.detail) + '</select>' +
      '<label>' + bi('Мова відповіді', 'Reply language') + '</label><select data-sjc="lang">' + opts(LANG, c.lang) + '</select>' +
      '<label>' + bi('Риси й звички (до ' + MAXTRAITS + ' симв.)', 'Traits & habits (up to ' + MAXTRAITS + ' chars)') + '</label>' +
      '<textarea rows="3" maxlength="' + MAXTRAITS + '" data-sjc="traits" placeholder="' + bi('Напр.: спершу висновок, потім докази; без зайвих вибачень', 'E.g.: conclusion first, then evidence; no needless apologies') + '">' + esc(c.traits) + '</textarea>' +
      '<div class="note">' + bi('Це шар стилю. Він не змінює CORE, аксіоми, права чи безпеку — SX_RUNTIME ставить його нижче за контракт.', 'This is a style layer. It cannot change CORE, axioms, permissions or safety — SX_RUNTIME ranks it below the contract.') + '</div></div>';
    /* 3. Патерни */
    h += '<div class="sj"><h4>⟁ ' + bi('ПАТЕРНИ', 'PATTERNS') + ' · ' + appr.length + ' / ' + pend.length + '</h4>' +
      '<div class="note" style="margin-top:0">' + bi('Кандидат → аналіз → твоє затвердження → промпт. SYNTHES і DreamLayer можуть лише пропонувати.', 'Candidate → analysis → your approval → prompt. SYNTHES and DreamLayer can only propose.') + '</div>' +
      '<label>' + bi('Новий кандидат', 'New candidate') + '</label><input type="text" maxlength="' + MAXPAT + '" id="sj-new" placeholder="' + bi('Напр.: перед кодом — план відкату', 'E.g.: rollback plan before code') + '">' +
      '<div class="row"><button type="button" class="sb" data-sjadd="1">+ ' + bi('Запропонувати', 'Propose') + '</button></div>' +
      (pend.length ? '<label>' + bi('Чекають рішення', 'Awaiting decision') + '</label>' + pend.map(function (p) { return patRow(p, function (x) {
        return '<button type="button" class="sb ok" data-sjp="' + x.id + ':approved">✓</button><button type="button" class="sb no" data-sjp="' + x.id + ':rejected">✕</button>'; }); }).join('') : '') +
      (appr.length ? '<label>' + bi('Затверджені (у промпті)', 'Approved (in prompt)') + '</label>' + appr.map(function (p) { return patRow(p, function (x) {
        return '<button type="button" class="sb" data-sjp="' + x.id + ':pending">' + bi('відкликати', 'revoke') + '</button>'; }); }).join('') : '') +
      (rej.length ? '<label>' + bi('Відхилені', 'Rejected') + '</label>' + rej.map(function (p) { return patRow(p, function (x) {
        return '<button type="button" class="sb" data-sjp="' + x.id + ':delete">' + bi('видалити', 'delete') + '</button>'; }); }).join('') : '') +
      '</div>';
    /* 4. Памʼять */
    h += '<div class="sj"><h4>◈ ' + bi('ПАМʼЯТЬ', 'MEMORY') + '</h4>' +
      kv('MEM7', m.mem7 ? bi('активна · записів ', 'active · records ') + m.total : bi('не знайдено', 'not found')) +
      kv(bi('Міст Memory → MEM7', 'Memory → MEM7 bridge'), m.bridge) +
      kv(bi('Вектори', 'Vectors'), (function () { try { var e = SXEMB.status(); return e.model ? (e.on ? bi('у пошуку · ', 'in recall · ') : bi('вимкнено · ', 'off · ')) + e.prov + ' · ' + e.model + ' · ' + e.indexed + '/' + e.total + (e.dim ? ' · dim ' + e.dim : '') : bi('не налаштовано (TF-IDF)', 'not set (TF-IDF)'); } catch (_) { return '—'; } })()) +
      kv('Supabase sync', m.sync ? (m.sync.online ? 'online' : 'offline') + ' · ↑' + (m.sync.pushed || 0) + ' ↓' + (m.sync.pulled || 0) + (m.sync.errors ? ' · err ' + m.sync.errors : '') : bi('не підключено', 'not connected')) +
      '<div class="note">' + bi('MEM7 лишається незалежним модулем: CORE лише показує стан і веде до нього.', 'MEM7 stays an independent module: CORE only shows its state and links to it.') + '</div>' +
      '<div class="row">' + go('space', 'memory') + go('space', 'development') + '</div></div>';
    /* 5. Провайдери · ключі · моделі */
    h += '<div class="sj"><h4>⌬ ' + bi('ПРОВАЙДЕРИ · КЛЮЧІ · МОДЕЛІ', 'PROVIDERS · KEYS · MODELS') + '</h4>' +
      (pv.hub ? kv(bi('Основний', 'Primary'), pv.primary) + kv(bi('Ланцюг', 'Chain'), pv.chain.join(' → ') || '—') +
        (pv.rows.length ? pv.rows.map(function (r) { return kv(r.id + ' · ' + r.model, (r.hasKey ? bi('ключ є', 'key set') : bi('ключа нема', 'no key')) + ' · ' + r.status); }).join('')
                        : '<div class="note">' + bi('Немає ввімкнених провайдерів.', 'No enabled providers.') + '</div>')
        : '<div class="note">LLMHub ' + bi('не знайдено', 'not found') + '</div>') +
      '<div class="note">' + bi('Ключі тут ніколи не показуються — лише факт наявності. Редагування — у Моделях і Підключеннях.', 'Keys are never shown here — only whether one is set. Edit them in Models and Connections.') + '</div>' +
      '<div class="row">' + go('synth', 'models') + go('synth', 'connections') + '</div></div>';
    /* 6. Маршрутизація */
    h += '<div class="sj"><h4>⇄ ' + bi('МАРШРУТИЗАЦІЯ', 'ROUTING') + '</h4>' +
      kv(bi('Маршрутизатор', 'Router'), rt.flag) + kv('SXCHOOSE', rt.choose) +
      kv(bi('Амплуа зі слотами моделей', 'Personas with model slots'), rt.slots + (typeof ROLES !== 'undefined' ? ' / ' + ROLES.length : '')) +
      '<div class="row">' + go('lab', 'roles') + go('lab', 'engine') + '</div></div>';
    /* Прозорість */
    h += '<div class="sj"><h4>⌕ ' + bi('ЩО ЙДЕ В ПРОМПТ', 'WHAT GOES INTO THE PROMPT') + '</h4><pre>' + esc(promptBlock() || bi('(шар вимкнено)', '(layer off)')) + '</pre>' +
      '<div class="row"><button type="button" class="sb" data-sjtoggle="1">' + (isOff() ? bi('Увімкнути шар', 'Enable layer') : bi('Вимкнути шар', 'Disable layer')) + '</button></div></div>';
    host.innerHTML = h;
  }
  function paintIfOpen() { var p = $('tab-subject'); if (p && !p.hidden) render(); }

  function onEvent(e) {
    var t = e.target; if (!t || !t.closest || !t.closest('#subject-body')) return;
    if (e.type === 'change' || e.type === 'input') {
      var k = t.getAttribute('data-sjc'); if (!k) return;
      st.character[k] = k === 'traits' ? String(t.value).slice(0, MAXTRAITS) : t.value; save();
      if (e.type === 'change') render();
      return;
    }
    var b = t.closest('button'); if (!b) return;
    var g = b.getAttribute('data-sjgo');
    if (g) { var a = g.split(':'); try { if (window.SXDOCK && SXDOCK.open) SXDOCK.open(a[0], a[1]); else SXCanon.go(a[0], a[1]); } catch (_) {} return; }
    if (b.hasAttribute('data-sjbase')) { try { selectRole('core'); } catch (_) {} render(); return; }
    if (b.hasAttribute('data-sjadd')) { var i = $('sj-new'); if (i && i.value.trim()) { propose(i.value, 'manual'); render(); } return; }
    var pp = b.getAttribute('data-sjp'); if (pp) { var x = pp.split(':'); decide(x[0], x[1]); return; }
    if (b.hasAttribute('data-sjtoggle')) { try { localStorage.setItem(OFF, isOff() ? '0' : '1'); } catch (_) {} render(); }
  }

  function selftest() {
    var rows = [], ok = true;
    function t(n, v, d) { rows.push((v ? '✓ ' : '✗ ') + n + (d ? ' — ' + d : '')); if (!v) ok = false; }
    t('панель #tab-subject', !!$('tab-subject'));
    t('SXCanon знає view subject', !!(window.SXCanon));
    t('SXDOCK: subject у lab перед roles', !!(window.SXDOCK && SXDOCK.PAGES.lab.indexOf('subject') >= 0 && SXDOCK.PAGES.lab.indexOf('subject') < SXDOCK.PAGES.lab.indexOf('roles')));
    t('SXDOCK: власник subject = sintez', !!(window.SXDOCK && SXDOCK.OWNER.subject === 'sintez'));
    var probe = (window.SX_RUNTIME && SX_RUNTIME.compose) ? SX_RUNTIME.compose({ subject: 'PROBE_SUBJ' }) : '';
    t('SX_RUNTIME приймає subject', /<SUBJECT_CHARACTER_LAYER>\nPROBE_SUBJ/.test(probe));
    t('subject нижче за CORE', probe.indexOf('PROBE_SUBJ') > probe.indexOf('IMMUTABLE BASE'));
    t('у промпті немає ключів', !/sk-[A-Za-z0-9]{16,}|sb_secret_/.test(promptBlock()));
    t('непідтверджені патерни не в промпті', !st.patterns.some(function (p) { return p.status !== 'approved' && promptBlock().indexOf(p.text) >= 0 && !st.patterns.some(function (q) { return q.status === 'approved' && q.text === p.text; }); }));
    console.log('[SXSUBJ ' + V + ']\n' + rows.join('\n'));
    return { ok: ok, rows: rows, version: V };
  }
  function off() { try { localStorage.setItem(OFF, '1'); } catch (e) {} paintIfOpen(); return 'SXSUBJ: шар характеру вимкнено (промпт без SUBJECT_CHARACTER_LAYER)'; }

  window.SXSUBJ = { V: V, render: render, promptBlock: promptBlock, propose: propose, decide: decide,
    state: function () { return JSON.parse(JSON.stringify(st)); }, selftest: selftest, off: off };

  function start() {
    document.head.appendChild(css);
    document.addEventListener('click', onEvent);
    document.addEventListener('change', onEvent);
    document.addEventListener('input', onEvent);
    console.log('[SXSUBJ ' + V + '] CORE · субʼєкт: вкладка перед «Амплуа» · відкат: SXSUBJ.off()');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true }); else start();
})();
