
/* ═══════════════════════════════════════════════════════════════════════════
   SYNTHES ONE · СЛОЙ 2.6.0 «A3 BRIDGE»
   Связывает приложение с журналом A3 (схема synthes в Supabase).

   ЧТЕНИЕ  — под владельцем, напрямую: RPC sx_a3_events / sx_a3_state_head.
             RLS пускает только участников субъекта.
   ЗАПИСЬ  — только через Worker synthes-a3-runtime. Пароль runtime живёт в
             секретах Worker, в браузере его нет. Приложение отдаёт Worker'у
             свой access token владельца, Worker проверяет его и пишет как runtime.
             По умолчанию запись ВЫКЛЮЧЕНА; включается после проверки Worker'а.

   Что пишется: при TASK_COMPLETED / TASK_FAILED — state.delta с active_context
   {task_id, status, role, skills, provider, model, completed_at}.
   Текст запроса и ответа, ключи и память НЕ отправляются.

   Подключение без обёрток: слушает CustomEvent 'sintez:task' (его шлёт SXTASK).
   Диагностика: SXA3.selftest()   Откат: удалить этот <script>.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.SXA3) return;

  var V = '2.6.0';
  var SUBJECT = '59cedf67-7595-4879-a851-5f57ca365e88';
  var KEY = 'sx_a3_bridge_v1';
  var HOST = 'sx-a3-host';

  var cfg = { url: '', write: false, verified: false };
  try { var raw = JSON.parse(localStorage.getItem(KEY) || 'null'); if (raw && typeof raw === 'object') {
    cfg.url = typeof raw.url === 'string' ? raw.url : '';
    cfg.write = raw.write === true; cfg.verified = raw.verified === true;
  } } catch (e) {}
  function save() { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) {} }

  var st = { events: null, head: null, err: '', loading: false, health: '', last: null, sent: 0, failed: 0 };

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function client() { try { return window.SXAccount && SXAccount.client ? SXAccount.client() : null; } catch (e) { return null; } }
  function cleanUrl(u) { return String(u || '').trim().replace(/\/+$/, ''); }

  async function session() {
    var c = client(); if (!c) return null;
    try { var r = await c.auth.getSession(); return r && r.data && r.data.session ? r.data.session : null; }
    catch (e) { return null; }
  }

  /* ── чтение ──────────────────────────────────────────────────────────── */
  async function load() {
    var c = client();
    if (!c) { st.err = 'Модуль аккаунта не загружен. Откройте приложение по https.'; render(); return; }
    var s = await session();
    if (!s) { st.err = 'Войдите в аккаунт владельца, чтобы видеть журнал.'; st.events = null; render(); return; }
    st.loading = true; st.err = ''; render();
    try {
      var all = [], after = 0;
      for (var i = 0; i < 4; i++) {                      /* до 2000 событий, дальше хвост */
        var r = await c.rpc('sx_a3_events', { p_subject: SUBJECT, p_after_seq: after, p_limit: 500 });
        if (r.error) throw new Error(r.error.message);
        var rows = r.data || [];
        all = all.concat(rows);
        if (rows.length < 500) break;
        after = rows[rows.length - 1].event_seq;
      }
      var h = await c.rpc('sx_a3_state_head', { p_subject: SUBJECT });
      if (h.error) throw new Error(h.error.message);
      st.events = all;
      st.head = (h.data && h.data[0]) ? h.data[0] : null;
    } catch (e) { st.err = 'Журнал не прочитан: ' + String(e && e.message || e); }
    st.loading = false; render();
  }

  /* ── Worker ──────────────────────────────────────────────────────────── */
  async function call(path, method, body) {
    var s = await session();
    if (!s) throw new Error('нет сессии владельца');
    if (!cfg.url) throw new Error('адрес Worker не задан');
    var r = await fetch(cleanUrl(cfg.url) + path, {
      method: method,
      headers: { 'Authorization': 'Bearer ' + s.access_token, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined
    });
    var j = null; try { j = await r.json(); } catch (e) {}
    if (!r.ok) throw new Error((j && (typeof j.error === 'string' ? j.error : JSON.stringify(j.error))) || ('HTTP ' + r.status));
    return j;
  }

  async function check() {
    st.health = 'Проверяю…'; render();
    try {
      var j = await call('/a3/health', 'GET');
      cfg.verified = true; save();
      st.health = 'Worker отвечает, runtime вошёл. Версия состояния: ' + j.state_version + '.';
    } catch (e) {
      cfg.verified = false; cfg.write = false; save();
      st.health = 'Не получилось: ' + e.message;
    }
    render();
  }

  function taskPatch(t) {
    return { active_context: {
      task_id: String(t.id),
      status: t.status,
      role: t.role ? t.role.id : null,
      skills: (t.resolvedSkills || []).map(function (x) { return x.skill; }).slice(0, 20),
      provider: t.provider || null,
      model: t.model || null,
      completed_at: t.completed_at ? new Date(t.completed_at).toISOString() : null
    } };
  }

  async function onTask(e) {
    var d = e && e.detail;
    if (!d || (d.type !== 'TASK_COMPLETED' && d.type !== 'TASK_FAILED')) return;
    if (!cfg.write || !cfg.verified || !cfg.url) return;
    var t = window.SXTASK && SXTASK.get ? SXTASK.get(d.id) : null;
    if (!t) return;
    try {
      var j = await call('/a3/delta', 'POST', { key: String(t.id), reason: 'task ' + t.status, patch: taskPatch(t) });
      st.sent++; st.last = { ok: true, at: Date.now(), dup: !!j.duplicate, task: String(t.id).slice(0, 8) };
    } catch (err) {
      st.failed++; st.last = { ok: false, at: Date.now(), msg: err.message, task: String(t.id).slice(0, 8) };
    }
    render();
  }

  /* ── интерфейс (Система → Діагностика) ──────────────────────────────── */
  function fmtTime(s) { try { return new Date(s).toLocaleString(); } catch (e) { return s || ''; } }

  function render() {
    var h = $(HOST); if (!h) return;
    var rows = '';
    if (st.loading) rows = '<p class="hint">Загружаю журнал…</p>';
    else if (st.err) rows = '<p class="hint" style="color:var(--r)">' + esc(st.err) + '</p>';
    else if (!st.events) rows = '<p class="hint">Журнал ещё не загружен.</p>';
    else if (!st.events.length) rows = '<p class="hint">Событий пока нет. Первое появится, когда runtime запишет завершённую задачу.</p>';
    else {
      rows = st.events.slice(-20).reverse().map(function (ev) {
        return '<div class="task-item" style="display:block">' +
          '<b>#' + esc(ev.event_seq) + ' ' + esc(ev.operation) + '</b> ' +
          '<span class="hint">' + esc(ev.source_kind) + ', ' + esc(ev.epistemic_class) + ', ' + esc(fmtTime(ev.received_at)) + '</span>' +
          '</div>';
      }).join('');
    }
    var last = st.last ? (st.last.ok
      ? 'Последняя запись: задача ' + esc(st.last.task) + (st.last.dup ? ' (уже была в журнале)' : ' записана') + '.'
      : 'Последняя запись не прошла: ' + esc(st.last.msg)) : '';
    h.innerHTML =
      '<div class="canon-card" style="margin-top:16px">' +
        '<div class="sec-ttl">Журнал A3</div>' +
        '<p class="hint">Субъект ' + esc(SUBJECT.slice(0, 8)) + '… · ' +
          (st.events ? 'событий: ' + st.events.length + ' · ' : '') +
          'версия состояния: ' + (st.head ? esc(st.head.version) : '0') + '</p>' +
        '<div class="stack" style="gap:8px;margin:10px 0">' + rows + '</div>' +
        '<button type="button" class="btn sm" id="sx-a3-reload">Обновить журнал</button>' +
        '<div style="margin-top:18px">' +
          '<label class="hint" for="sx-a3-url">Адрес Worker synthes-a3-runtime</label>' +
          '<input class="inp" id="sx-a3-url" style="width:100%;margin:6px 0" placeholder="https://synthes-a3-runtime.….workers.dev" value="' + esc(cfg.url) + '">' +
          '<button type="button" class="btn sm" id="sx-a3-check">Проверить Worker</button>' +
          (st.health ? '<p class="hint" style="margin-top:8px">' + esc(st.health) + '</p>' : '') +
          '<label style="display:flex;gap:10px;align-items:center;margin-top:12px">' +
            '<input type="checkbox" id="sx-a3-write"' + (cfg.write ? ' checked' : '') + (cfg.verified ? '' : ' disabled') + '>' +
            '<span>Записывать завершённые задачи в журнал</span></label>' +
          (cfg.verified ? '' : '<p class="hint">Включится после успешной проверки Worker.</p>') +
          (last ? '<p class="hint" style="margin-top:8px">' + last + '</p>' : '') +
        '</div>' +
      '</div>';
    $('sx-a3-reload').onclick = load;
    $('sx-a3-check').onclick = function () {
      var u = cleanUrl($('sx-a3-url').value);
      if (!/^https:\/\//.test(u)) { st.health = 'Нужен адрес, начинающийся с https://'; render(); return; }
      if (u !== cfg.url) { cfg.url = u; cfg.verified = false; cfg.write = false; save(); }
      check();
    };
    $('sx-a3-write').onchange = function (ev) { cfg.write = !!ev.target.checked && cfg.verified; save(); render(); };
  }

  function mount() {
    var v = document.querySelector('[data-view="diagnostics"]');
    if (!v || $(HOST)) return false;
    var h = document.createElement('div'); h.id = HOST; v.appendChild(h);
    render(); return true;
  }

  function start() {
    mount();
    window.addEventListener('sintez:task', onTask);
    var v = document.querySelector('[data-view="diagnostics"]');
    if (v) new MutationObserver(function () {
      if (!v.hidden) { mount(); if (!st.loading) load(); }
    }).observe(v, { attributes: true, attributeFilter: ['hidden'] });
  }

  function selftest() {
    var rows = [], ok = true;
    function t(n, c, note) { rows.push({ test: n, ok: !!c, note: note || '' }); if (!c) ok = false; }
    t('панель смонтирована', !!$(HOST));
    t('клиент Supabase доступен', !!client());
    t('SXTASK доступен', !!(window.SXTASK && SXTASK.get));
    t('запись выключена без проверки', !cfg.write || cfg.verified);
    t('пароль runtime не в браузере', !/RUNTIME_PASSWORD|runtime@synthes\.local/.test(JSON.stringify(cfg)));
    if (console.table) console.table(rows);
    return { ok: ok, rows: rows, version: V };
  }

  window.SXA3 = { V: V, SUBJECT: SUBJECT, load: load, check: check, selftest: selftest,
                  cfg: function () { return { url: cfg.url, write: cfg.write, verified: cfg.verified }; },
                  _patch: taskPatch };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
