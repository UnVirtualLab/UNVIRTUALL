
/* ═══════════════════════════════════════════════════════════════════════════
   SYNTHES ONE · СЛОЙ 2.5.1 «CORE TRACE» — PHASE I-4

   CORE перестаёт быть местом и становится наблюдаемым процессом: под каждым
   ответом SYNTHES появляется свёрнутая строка маршрута, которая разворачивается
   в полную трассу прогона.

   ЧИСТАЯ ПРОЕКЦИЯ. Слой только читает:
     SXTASK.list()      контракт задачи (роль, навыки, провайдер, токены, цена)
     SXEVT.byTask(id)   журнал реальных переходов управления
     SXEVT.DORMANT      типы, объявленные архитектурой, но без производителя
   Ни одной записи. sendMsg, renderChat, appendMsg, chatHistory, SXEVT, SXTASK,
   SXROUTE, SXBUS, SXMCP, SXCONTRACT не модифицированы и не обёрнуты. Декорация
   навешивается наблюдателем за #chat-msgs и снимается целиком через off().

   ПРАВИЛО СЛОЯ (Section 20 + Section 27): показывается только то, что
   действительно произошло.
     · стадии нет в рантайме   → «нет производителя» с причиной из SXEVT.DORMANT
     · поле задачи равно null  → причина из task.pending, а не прочерк
     · записи о прогоне нет    → так и написано, трасса не рисуется
   Придуманных thinking / planning / reasoning в слое не существует.

   ПРИВЯЗКА ОТВЕТА К ЗАДАЧЕ. У сообщения в chatHistory нет task_id, а дописать
   его значило бы изменить данные. Поэтому пары строятся с конца: последний
   ответ к последней задаче, и каждая пара проверяется по тексту — предыдущая
   реплика пользователя должна начинаться с task.input.text. Не сошлось —
   сообщение помечается «записи нет», а не получает чужую трассу.

   Диагностика: SXTRACE.selftest()
   Откат:       SXTRACE.off(), либо удалить этот <script> целиком.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.SXTRACE) return;

  var V = '2.5.1';
  var open = {};        /* task_id -> развёрнуто */
  var mo = null;
  var onClickRef = null;

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  function lang() {
    try { return (window.SXCanon && SXCanon.lang) ? SXCanon.lang() : 'uk'; } catch (e) { return 'uk'; }
  }
  function bi(uk, en) { return lang() === 'en' ? en : uk; }
  function hhmmss(ts) {
    try {
      var d = new Date(ts);
      function p(n) { return (n < 10 ? '0' : '') + n; }
      return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
    } catch (e) { return '--:--:--'; }
  }

  /* ── 1. Стиль ────────────────────────────────────────────────────────── */
  var CSS =
    '.sxtr{margin:8px 0 2px;font-family:var(--mono,monospace);font-size:10.5px;line-height:1.7}' +
    '.sxtr-bar{display:flex;align-items:center;gap:8px;width:100%;text-align:left;cursor:pointer;' +
      'background:none;border:1px solid #28223e;border-radius:10px;padding:7px 10px;color:#8d93ad;' +
      'min-height:34px;letter-spacing:.3px}' +
    '.sxtr-bar:hover{border-color:#3c4a6b;color:#b6bcd2}' +
    '.sxtr-bar[aria-expanded=true]{border-color:#3c5a6b;color:#cfe9f2}' +
    '.sxtr-d{color:var(--c,#00f5ff);flex:none}' +
    '.sxtr-path{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.sxtr-chev{flex:none;opacity:.55;transition:transform .15s}' +
    '.sxtr-bar[aria-expanded=true] .sxtr-chev{transform:rotate(180deg)}' +
    '.sxtr-bar.none{cursor:default;opacity:.5}' +
    '.sxtr-body{border:1px solid #28223e;border-top:0;border-radius:0 0 10px 10px;padding:12px 11px 13px;' +
      'color:#9aa0b8;background:rgba(255,255,255,.015)}' +
    '.sxtr-row{display:flex;gap:10px;margin-bottom:3px}' +
    '.sxtr-k{flex:none;width:86px;color:#6d7390}' +
    '.sxtr-v{flex:1;overflow-wrap:anywhere;color:#c2c7da}' +
    '.sxtr-na{color:#7a6f5c}' +
    '.sxtr-h{color:var(--c,#00f5ff);letter-spacing:2px;margin:11px 0 4px}' +
    '.sxtr-ev{display:flex;gap:9px}' +
    '.sxtr-ts{flex:none;color:#5f6580}' +
    '.sxtr-ty{flex:none;width:132px;color:#c2c7da}' +
    '.sxtr-rf{flex:1;color:#7c8299}' +
    '.sxtr-ok{color:var(--g,#00ff88)}.sxtr-er{color:var(--r,#ff4d6d)}';

  function style() {
    if (document.getElementById('sxtr-css')) return;
    var s = document.createElement('style');
    s.id = 'sxtr-css';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  /* ── 2. Привязка ответов к задачам ───────────────────────────────────── */
  function verify(msgs, mi, task) {
    var tin = (task.input && typeof task.input.text === 'string') ? task.input.text : null;
    if (tin === null) return false;
    for (var i = mi - 1; i >= 0; i--) {
      if (msgs[i].role !== 'user') continue;
      var uc = String(msgs[i].content || '');
      /* вложение без текста: сверять нечем, принимаем позиционно */
      if (!tin) return true;
      var probe = tin.slice(0, Math.min(tin.length, 200));
      return uc.indexOf(probe) === 0;
    }
    return false;
  }

  function pairs() {
    var map = {};
    var msgs = window.chatHistory;
    if (!Array.isArray(msgs) || !window.SXTASK) return map;
    var tasks;
    try { tasks = SXTASK.list(400) || []; } catch (e) { return map; }

    var ai = [];
    for (var i = 0; i < msgs.length; i++) if (msgs[i] && msgs[i].role === 'assistant') ai.push(i);

    var a = ai.length - 1, t = tasks.length - 1;
    while (a >= 0 && t >= 0) {
      if (verify(msgs, ai[a], tasks[t])) { map[ai[a]] = tasks[t]; a--; t--; }
      else { a--; }
    }
    return map;
  }

  /* ── 3. Чтение полей задачи ──────────────────────────────────────────── */
  function why(task, field) {
    if (task && Array.isArray(task.pending) && task.pending.indexOf(field) >= 0) {
      if (field === 'tools') return bi('чат-шлях інструменти не викликає — фаза E',
                                       'the chat path calls no tools — phase E');
      if (field === 'validation') return bi('немає стадії перевірки — фаза G',
                                            'no validation stage — phase G');
      return bi('немає виробника', 'no producer');
    }
    return bi('немає даних', 'no data');
  }
  function na(text) { return '<span class="sxtr-na">' + esc(text) + '</span>'; }

  function skillsOf(task) {
    var r = task.resolvedSkills || [];
    return r.map(function (s) { return typeof s === 'string' ? s : s.skill; });
  }
  function toolsOf(task) {
    if (!Array.isArray(task.tools)) return null;
    return task.tools.map(function (x) { return (x && (x.tool || x.id || x.name)) || '?'; });
  }
  function modelOf(task) {
    if (!task.provider) return null;
    return task.provider + (task.model ? '/' + task.model : '');
  }

  /* ── 4. Свёрнутая строка ─────────────────────────────────────────────── */
  function pathLine(task) {
    var parts = [];
    parts.push(task.role ? task.role.name : bi('без ролі', 'no role'));
    var sk = skillsOf(task);
    if (sk.length) parts.push(sk.slice(0, 3).join(' · ') + (sk.length > 3 ? ' +' + (sk.length - 3) : ''));
    var tl = toolsOf(task);
    if (tl && tl.length) parts.push(tl.join(' · '));
    var md = modelOf(task);
    if (md) parts.push(md);
    var tail = task.status === 'completed' ? ' \u2713'
             : task.status === 'failed' ? ' \u26a0' : ' \u2026';
    return parts.join(' \u2192 ') + tail;
  }

  /* ── 5. Развёрнутая трасса ───────────────────────────────────────────── */
  function row(k, v) {
    return '<div class="sxtr-row"><span class="sxtr-k">' + esc(k) + '</span>' +
           '<span class="sxtr-v">' + v + '</span></div>';
  }

  function bodyHTML(task) {
    var h = '';
    var lat = (task.execution && task.execution.latency_ms != null)
      ? ' · ' + task.execution.latency_ms + ' ms' : '';
    var stCls = task.status === 'completed' ? 'sxtr-ok' : (task.status === 'failed' ? 'sxtr-er' : '');
    h += row('TASK', '#' + esc(task.id) + ' · <span class="' + stCls + '">' +
                     esc(task.status) + '</span>' + esc(lat));

    h += row('ROLE', task.role
      ? esc(task.role.name) + ' <span class="sxtr-na">(' + esc(task.role.id) +
        ', autonomy L' + esc(task.role.autonomy) + ')</span>'
      : na(bi('роль не зафіксована', 'role not recorded')));

    var sk = task.resolvedSkills || [];
    h += row('SKILLS', sk.length
      ? sk.map(function (s) {
          return typeof s === 'string' ? esc(s)
            : esc(s.skill) + '<span class="sxtr-na">:' + esc(s.source) + '</span>';
        }).join(' · ')
      : na(bi('жоден навик не активовано', 'no skills activated')));

    var rej = task.rejectedSkills || [];
    if (rej.length) h += row('', na(bi('відхилено: ', 'rejected: ') +
      rej.map(function (s) { return s.skill + ':' + s.reason; }).join(' · ')));

    var tl = toolsOf(task);
    h += row('TOOLS', tl ? (tl.length ? esc(tl.join(' · ')) : na(bi('пробували, нічого не викликано', 'attempted, none called')))
                         : na(why(task, 'tools')));

    var md = modelOf(task);
    var mv = md ? esc(md) : na(bi('модель не відповідала', 'model did not answer'));
    if (task.token_usage) {
      mv += '<span class="sxtr-na"> · ' + esc(task.token_usage.in) + ' in / ' +
            esc(task.token_usage.out) + ' out' +
            (task.token_usage.estimated ? ' ' + bi('(оцінка)', '(estimated)') : '') + '</span>';
    }
    if (task.estimated_cost && task.estimated_cost.usd != null) {
      mv += '<span class="sxtr-na"> · $' + esc(task.estimated_cost.usd) +
            (task.estimated_cost.src ? ' (' + esc(task.estimated_cost.src) + ')' : '') + '</span>';
    }
    h += row('MODEL', mv);

    if (task.route) {
      h += row('ROUTE', esc([task.route.provider, task.route.reason].filter(Boolean).join(' · ')));
    }

    h += row('VALIDATION', task.validation
      ? esc(task.validation.status || JSON.stringify(task.validation))
      : na(why(task, 'validation')));

    if (task.error) h += row('ERROR', '<span class="sxtr-er">' + esc(task.error) + '</span>');

    /* ── события ── */
    var evs = [];
    try { evs = (window.SXEVT && SXEVT.byTask) ? SXEVT.byTask(task.id) : []; } catch (e) { evs = []; }
    h += '<div class="sxtr-h">EVENTS</div>';
    if (!evs.length) {
      h += '<div class="sxtr-na">' + esc(bi(
        'журнал подій для цієї задачі порожній',
        'the event log for this task is empty')) + '</div>';
    } else {
      h += evs.map(function (e) {
        var ref = '';
        if (e.ref) {
          try {
            ref = Object.keys(e.ref).map(function (k) {
              var v = e.ref[k];
              return k + '=' + (Array.isArray(v) ? v.join(',') : v);
            }).join(' · ');
          } catch (x) { ref = ''; }
        }
        if (e.latency_ms != null) ref += (ref ? ' · ' : '') + e.latency_ms + 'ms';
        if (e.error) ref += (ref ? ' · ' : '') + e.error;
        var cls = e.status === 'error' ? 'sxtr-er' : '';
        return '<div class="sxtr-ev"><span class="sxtr-ts">' + esc(hhmmss(e.ts)) + '</span>' +
               '<span class="sxtr-ty ' + cls + '">' + esc(e.type) + '</span>' +
               '<span class="sxtr-rf">' + esc(ref) + '</span></div>';
      }).join('');
    }

    /* ── спящие типы: объявлены архитектурой, никем не производятся ── */
    var dor = (window.SXEVT && SXEVT.DORMANT) ? SXEVT.DORMANT : null;
    if (dor) {
      var keys = Object.keys(dor);
      if (keys.length) {
        h += '<div class="sxtr-h">' + esc(bi('НЕ ВИРОБЛЯЄТЬСЯ', 'NO PRODUCER')) + '</div>';
        h += keys.map(function (k) {
          return '<div class="sxtr-ev"><span class="sxtr-ts">—</span>' +
                 '<span class="sxtr-ty sxtr-na">' + esc(k) + '</span>' +
                 '<span class="sxtr-rf sxtr-na">' + esc(dor[k]) + '</span></div>';
        }).join('');
      }
    }
    return h;
  }

  /* ── 6. Декорация ────────────────────────────────────────────────────── */
  function decorate() {
    var box = document.getElementById('chat-msgs');
    if (!box) return 0;
    style();
    var map = pairs();
    var n = 0;
    Array.prototype.forEach.call(box.querySelectorAll('.msg.a[data-i]'), function (el) {
      if (el.id === 'typing-ind' || el.querySelector('.sxtr')) return;
      var idx = parseInt(el.getAttribute('data-i'), 10);
      var task = map[idx];
      var w = document.createElement('div');
      w.className = 'sxtr';
      if (!task) {
        w.innerHTML = '<div class="sxtr-bar none">\u25c7 CORE <span class="sxtr-path">' +
          esc(bi('запису про прогін немає', 'no run record')) + '</span></div>';
      } else {
        var exp = !!open[task.id];
        w.innerHTML =
          '<button type="button" class="sxtr-bar" data-sxtr="' + esc(task.id) + '" ' +
          'aria-expanded="' + exp + '"><span class="sxtr-d">\u25c7</span>' +
          '<span class="sxtr-path">CORE  ' + esc(pathLine(task)) + '</span>' +
          '<span class="sxtr-chev">\u25be</span></button>' +
          (exp ? '<div class="sxtr-body">' + bodyHTML(task) + '</div>' : '');
      }
      el.appendChild(w);
      n++;
    });
    return n;
  }

  function toggle(id) {
    open[id] = !open[id];
    var box = document.getElementById('chat-msgs');
    if (!box) return;
    Array.prototype.forEach.call(box.querySelectorAll('.sxtr'), function (n) {
      if (n.parentNode) n.parentNode.removeChild(n);
    });
    decorate();
  }

  function onClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var b = t.closest('[data-sxtr]');
    if (!b) return;
    e.preventDefault();
    toggle(b.getAttribute('data-sxtr'));
  }

  function observe() {
    var box = document.getElementById('chat-msgs');
    if (!box || mo) return;
    /* subtree:false — наши узлы ложатся внутрь .msg и наблюдателя не будят */
    mo = new MutationObserver(function () { setTimeout(decorate, 0); });
    mo.observe(box, { childList: true });
  }

  /* ── 7. Диагностика ──────────────────────────────────────────────────── */
  function selftest() {
    var rows = [], ok = true;
    function t(name, cond, detail) {
      rows.push({ test: name, ok: !!cond, detail: detail || '' });
      if (!cond) ok = false;
    }
    t('01 SXTASK доступен', !!window.SXTASK);
    t('02 SXEVT доступен', !!window.SXEVT);
    t('03 стиль внедрён', !!document.getElementById('sxtr-css'));
    t('04 наблюдатель включён', !!mo);

    var before = null;
    try { before = JSON.stringify(window.chatHistory || []); } catch (e) {}
    var n = decorate();
    var after = null;
    try { after = JSON.stringify(window.chatHistory || []); } catch (e) {}
    t('05 проекция не пишет в chatHistory', before === after);

    var map = pairs();
    var linked = Object.keys(map).length;
    var msgs = Array.isArray(window.chatHistory) ? window.chatHistory : [];
    var assistants = msgs.filter(function (m) { return m && m.role === 'assistant'; }).length;
    t('06 привязка не превышает число ответов', linked <= assistants,
      linked + ' из ' + assistants);

    var seen = {}, dup = [];
    Object.keys(map).forEach(function (i) {
      var id = map[i].id;
      if (seen[id]) dup.push(id); else seen[id] = 1;
    });
    t('07 одна задача — один ответ', dup.length === 0, dup.join(','));

    var dor = (window.SXEVT && SXEVT.DORMANT) ? Object.keys(SXEVT.DORMANT) : [];
    var fake = [];
    try {
      (SXEVT.list(400) || []).forEach(function (e) {
        if (dor.indexOf(e.type) >= 0) fake.push(e.type);
      });
    } catch (e) {}
    t('08 спящих типов нет в журнале', fake.length === 0, fake.join(','));

    var last = null;
    try { last = SXTASK.last(); } catch (e) {}
    t('09 у последней задачи есть события',
      !last || (SXEVT.byTask(last.id) || []).length > 0,
      last ? (SXEVT.byTask(last.id) || []).length + ' шт.' : 'задач нет');

    t('10 генерация не тронута',
      typeof window.sendMsg === 'function' &&
      String(window.sendMsg).indexOf('SXTRACE') < 0, 'sendMsg не знает о слое');

    console.table(rows);
    return { ok: ok, rows: rows, version: V, decorated: n, linked: linked };
  }

  function off() {
    if (mo) { mo.disconnect(); mo = null; }
    if (onClickRef) { document.removeEventListener('click', onClickRef); onClickRef = null; }
    var box = document.getElementById('chat-msgs');
    if (box) Array.prototype.forEach.call(box.querySelectorAll('.sxtr'), function (n) {
      if (n.parentNode) n.parentNode.removeChild(n);
    });
    var s = document.getElementById('sxtr-css');
    if (s && s.parentNode) s.parentNode.removeChild(s);
    open = {};
    delete window.SXTRACE;
    console.log('[SXTRACE] слой 2.5.1 снят, разметка диалога вернулась к исходной');
  }

  function boot() {
    style();
    onClickRef = onClick;
    document.addEventListener('click', onClickRef);
    observe();
    decorate();
    console.log('[SXTRACE ' + V + '] CORE TRACE активен · источник: SXEVT + SXTASK · ' +
                'запись отсутствует · откат: SXTRACE.off()');
  }

  window.SXTRACE = {
    V: V, decorate: decorate, pairs: pairs, toggle: toggle,
    selftest: selftest, off: off,
    expanded: function () { return Object.keys(open).filter(function (k) { return open[k]; }); }
  };

  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 0); }, { once: true });
  else setTimeout(boot, 0);
})();
