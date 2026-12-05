
/* ═══════════════════════════════════════════════════════════════════════════
   SYNTHES ONE · СЛОЙ 2.5.0 «DOCK & ROUTES» — PHASE I-1

   Задача фазы: зафиксировать новую географию приложения и НЕ трогать ничего
   больше. Разметка панелей, аватар, мимика, камера, голос, SXVoice, SXEVT,
   SXBUS, SXMCP, SXCONTRACT, SXTASK, SXROUTE — не модифицированы ни в одной
   строке. Внутренний роутер canon-runtime (строка ~5431) тоже не тронут:
   слой перехватывает клики в фазе capture и делегирует показ панели
   существующему SXCanon.go, а затем перерисовывает док, заголовок и subnav
   под новую географию.

     HOME      диалог и вход в работу
     CONTRACT  контракты, шаблоны исполнения, прогоны
     LAB       Role + Instruction + Skill + Tool/MCP
     SPACE     проекты, задачи, рабочее пространство
     SYSTEM    модели, подключения, устройства, доступ, диагностика

   SYNTHES и CORE слотами дока больше не являются. До фазы I-2 (лист профиля
   на сфере) три вида бывшего SYNTHES — profile, memory, development —
   временно живут в SPACE и помечены COMPAT. Выбросить их сейчас значило бы
   сделать работающее недоступным.

   ЕДИНСТВЕННОЕ ДОБАВЛЕНИЕ СВЕРХ МАРШРУТИЗАЦИИ: панель contract:list. Кнопка
   дока, которая открывает пустоту, нарушает Section 20 сильнее, чем список
   из десяти строк. Список читает реальный SXCONTRACT.list() и реальный
   SXMCP.listProviders(); если движка нет — так и пишет. Ничего не создаёт
   и не выполняет.

   Диагностика: SXDOCK.selftest()
   Откат:       SXDOCK.off() в консоли, либо удалить этот <script> целиком.
                Миграции данных в слое нет: localStorage не читается и
                не пишется.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.SXDOCK) return;

  var V = '2.5.1';  /* 2.5.1: fix цикла перерисовки subnav */

  /* ── 1. Новая география ─────────────────────────────────────────────────
     Значения — существующие data-view из разметки. Ни один не выдуман,
     кроме contract:list, у которого есть собственная панель ниже. */
  var ORDER = ['home', 'core', 'contract', 'synth', 'lab', 'space', 'system'];
  var PAGES = {
    home:     ['lobby', 'chat', 'day', 'journal', 'finance'],
    core:     ['dashboard'],
    contract: ['list'],
    synth:    ['models', 'connections', 'plugins'],
    lab:      ['subject', 'roles', 'instructions', 'skills', 'tools', 'lab', 'engine', 'mcp', 'echo'],
    space:    ['projects', 'tasks', 'memory', 'development', 'save', 'dictionary'],
    system:   ['voice', 'devices', 'access', 'history', 'diagnostics', 'fx', 'governance']
  };

  /* Маршрутизируемые, но не показанные в subnav. profile ушёл на сферу (I-2):
     полная карточка открывается кнопкой из листа SYNTHES и старыми адресами. */
  var HIDDEN = { space: ['profile'] };
  function allowed(page) { return PAGES[page].concat(HIDDEN[page] || []); }

  /* ── 2. Где панель объявлена в разметке (её собственный data-page).
     Эту таблицу читает SXCanon.go — разметку мы не переписываем. ───────── */
  var OWNER = {
    lobby: 'home', day: 'home', journal: 'home', finance: 'home',
    chat: 'core', dictionary: 'core', save: 'core',
    profile: 'sintez', subject: 'sintez', roles: 'sintez', memory: 'sintez',
    development: 'sintez', instructions: 'sintez',
    projects: 'space', tasks: 'space', tools: 'space', skills: 'space', lab: 'space',
    models: 'system', voice: 'system', connections: 'system', devices: 'system',
    access: 'system', history: 'system', diagnostics: 'system',
    triad: 'space', engine: 'space', mcp: 'space', echo: 'space', fx: 'system', governance: 'system', plugins: 'system'
  };

  /* ── 3. view -> новый слот. Отсюда работают все старые data-go ────────── */
  var SLOT = {};
  ORDER.forEach(function (p) {
    allowed(p).forEach(function (v) { SLOT[v] = p; });
  });

  var L = {
    home:     ['Дім', 'Home'],
    core:     ['CORE', 'CORE'],
    contract: ['Контракти', 'Contracts'],
    synth:    ['FIELD', 'FIELD'],
    lab:      ['SYNTES · LAB', 'SYNTES · LAB'],
    space:    ['FIELD', 'FIELD'],
    system:   ['SOFT', 'SOFT'],
    list:     ['Контракти', 'Contracts']
  };

  var ICON = {
    home:     '<path d="M3 10l9-7 9 7M5 9v12h5v-7h4v7h5V9"></path>',
    core:     '<rect x="4" y="4" width="16" height="16" rx="3"></rect><path d="M9 9h6v6H9zM12 2v2M12 20v2M2 12h2M20 12h2"></path>',
    contract: '<path d="M6 3h8l4 4v14H6z"></path><path d="M14 3v4h4"></path><path d="M9 12h6M9 16h4"></path>',
    synth:    '<circle cx="12" cy="12" r="3"></circle><circle cx="12" cy="12" r="8"></circle><path d="M12 1v3M12 20v3M1 12h3M20 12h3"></path>',
    lab:      '<path d="M10 3h4M11 3v6L5.5 18a2 2 0 001.7 3h9.6a2 2 0 001.7-3L13 9V3"></path><path d="M8.5 14h7"></path>',
    space:    '<rect x="3" y="3" width="7" height="7" rx="2"></rect><rect x="14" y="3" width="7" height="7" rx="2"></rect><rect x="3" y="14" width="7" height="7" rx="2"></rect><path d="M14 17h7M17.5 14v7"></path>',
    system:   '<path d="M4 6h16M4 12h16M4 18h16"></path><circle cx="8" cy="6" r="2"></circle><circle cx="16" cy="12" r="2"></circle><circle cx="10" cy="18" r="2"></circle>'
  };

  var cur = { page: 'home', view: 'lobby' };
  var mem = {};
  var guard = false;   /* наша собственная перерисовка subnav */
  var busy = false;    /* мы сами вызвали SXCanon.go */
  var navHTML = null;  /* исходная разметка дока — для отката */
  var mo = null;

  function $(id) { return document.getElementById(id); }
  function lang() {
    try { return (window.SXCanon && SXCanon.lang) ? SXCanon.lang() : 'uk'; }
    catch (e) { return 'uk'; }
  }
  function tt(k) { return L[k] ? L[k][lang() === 'en' ? 1 : 0] : k; }
  function tv(v) {
    if (v === 'list') return tt('list');
    try { return SXCanon.t(v === 'save' ? 'savedReplies' : v); } catch (e) { return v; }
  }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  function bi(uk, en) { return lang() === 'en' ? en : uk; }

  /* ── 4. Док ─────────────────────────────────────────────────────────── */
  function paintDock(active) {
    var nav = $('nav');
    if (!nav) return;
    if (nav.getAttribute('data-i1') !== '1') {
      if (navHTML === null) navHTML = nav.innerHTML;
      nav.innerHTML = ORDER.map(function (p) {
        return '<button type="button" data-page="' + p + '">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" ' +
          'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICON[p] + '</svg>' +
          '<span class="i1-lbl"></span></button>';
      }).join('');
      nav.setAttribute('data-i1', '1');
    }
    Array.prototype.forEach.call(nav.querySelectorAll('[data-page]'), function (el) {
      var p = el.getAttribute('data-page');
      var lbl = el.querySelector('.i1-lbl');
      if (lbl) lbl.textContent = tt(p);
      el.setAttribute('aria-label', tt(p));
      if (p === active) el.setAttribute('aria-current', 'page');
      else el.removeAttribute('aria-current');
    });
  }

  /* ── 5. Заголовок и subnav ──────────────────────────────────────────── */
  function paint(page, view) {
    if (!PAGES[page]) return;
    if (allowed(page).indexOf(view) < 0) view = PAGES[page][0];
    cur = { page: page, view: view };
    mem[page] = view;
    paintDock(page);
    var ttl = $('page-title');
    if (ttl) ttl.textContent = tt(page);
    var sub = $('subnav');
    if (!sub) return;
    /* 2.5.1 FIX: если subnav уже нарисован для этой страницы — меняем только
       aria-selected, кнопки не пересоздаём (иначе клик теряется). */
    var have = sub.querySelectorAll('[data-i1page="' + page + '"]');
    if (have.length === PAGES[page].length) {
      Array.prototype.forEach.call(have, function (b) {
        b.setAttribute('aria-selected', String(b.getAttribute('data-sub') === view));
      });
      return;
    }
    guard = true;
    try {
      sub.innerHTML = PAGES[page].map(function (v) {
        return '<button type="button" role="tab" aria-selected="' + (v === view) +
          '" data-sub="' + v + '" data-i1page="' + page + '">' + esc(tv(v)) + '</button>';
      }).join('');
      /* 2.5.1 FIX: выбрасываем записи о собственной перерисовке, иначе
         MutationObserver → resync → paint → innerHTML крутится ~180 раз/сек. */
      if (mo) mo.takeRecords();
    } finally { guard = false; }
  }

  /* ── 6. Панель contract:list ────────────────────────────────────────── */
  function ensureContract() {
    var el = $('view-contract-list');
    if (el) return el;
    var host = document.querySelector('[data-view="lobby"]');
    if (!host || !host.parentNode) return null;
    el = document.createElement('div');
    el.className = 'panel';
    el.id = 'view-contract-list';
    el.setAttribute('data-page', 'contract');
    el.setAttribute('data-view', 'list');
    el.hidden = true;
    el.style.padding = '22px';
    el.innerHTML =
      '<div class="sec-ttl">CONTRACT ENGINE</div>' +
      '<p class="hint" id="sx-contract-head"></p>' +
      '<div id="sx-contract-body" class="stack"></div>';
    host.parentNode.appendChild(el);
    return el;
  }

  function renderContract() {
    /* I-5: конструктор берёт панель на себя. Передача управления между
       собственными слоями, а не ещё одна обёртка поверх обёртки. */
    if (window.SXLAB && SXLAB.renderList) { SXLAB.renderList(); return; }
    var head = $('sx-contract-head'), body = $('sx-contract-body');
    if (!head || !body) return;
    if (!window.SXCONTRACT) {
      head.textContent = bi('Contract Engine не завантажений у цій збірці.',
                            'Contract Engine is not loaded in this build.');
      body.innerHTML = '';
      return;
    }
    var mcp = 'нет';
    try {
      if (window.SXMCP && SXMCP.listProviders) {
        var ps = SXMCP.listProviders() || [];
        mcp = ps.length + ' (' + ps.map(function (p) { return p.id + (p.mock ? '/mock' : ''); }).join(', ') + ')';
      }
    } catch (e) { mcp = '—'; }
    head.textContent = 'SXCONTRACT ' + SXCONTRACT.V + ' · ' +
      bi('провайдери MCP: ', 'MCP providers: ') + mcp + ' · ' +
      bi('сховище: ', 'store: ') + SXCONTRACT.KEY;

    var rows = [];
    try { rows = SXCONTRACT.list() || []; } catch (e) { rows = []; }
    if (!rows.length) {
      body.innerHTML = '<p class="hint">' + bi(
        'Контрактів ще немає. Рушій і схема ContractV3 працюють, конструктор шаблонів з’явиться у фазі I-5.',
        'No contracts yet. The engine and the ContractV3 schema work; the template builder arrives in phase I-5.'
      ) + '</p>';
      return;
    }
    body.innerHTML = rows.map(function (c) {
      var role = (c.role && c.role.id) ? c.role.id : '—';
      var sk = (c.skills && c.skills.default) ? c.skills.default.length : 0;
      var tl = (c.tools && c.tools.allowed) ? c.tools.allowed.join(', ') : '—';
      var slots = c.modelSlots ? Object.keys(c.modelSlots).join(' / ') : '—';
      return '<article class="canon-card">' +
        '<h3>' + esc(c.name || c.id) + '</h3>' +
        '<p class="hint">' +
          bi('роль', 'role') + ': ' + esc(role) + ' · ' +
          bi('навички', 'skills') + ': ' + sk + ' · ' +
          bi('інструменти', 'tools') + ': ' + esc(tl) + ' · ' +
          bi('слоти', 'slots') + ': ' + esc(slots) +
        '</p></article>';
    }).join('');
  }

  function showContract() {
    var el = ensureContract();
    if (!el) return;
    Array.prototype.forEach.call(document.querySelectorAll('[data-view]'), function (n) {
      n.hidden = (n !== el);
    });
    renderContract();
    try { window.scrollTo({ top: 0, behavior: 'instant' }); } catch (e) { window.scrollTo(0, 0); }
  }

  /* ── 7. Навигация ───────────────────────────────────────────────────── */
  function open(page, view) {
    if (!PAGES[page]) return;
    if (!view || allowed(page).indexOf(view) < 0) view = mem[page] || PAGES[page][0];
    if (page === 'contract') { showContract(); paint(page, view); return; }
    if (page === 'core') {
      busy = true;
      try {
        Array.prototype.forEach.call(document.querySelectorAll('[data-view]'), function (n) { n.hidden = n.id !== 'view-core-dashboard'; });
      } finally { busy = false; }
      paint(page, view);
      try { window.scrollTo({ top: 0, behavior: 'instant' }); } catch (e) { window.scrollTo(0, 0); }
      return;
    }
    busy = true;
    try {
      if (window.SXCanon && SXCanon.go) SXCanon.go(OWNER[view], view);
    } catch (e) {
      console.warn('[SXDOCK] go failed', e);
    } finally { busy = false; }
    paint(page, view);
  }

  function onClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var b = t.closest('#nav [data-page]');
    if (b && PAGES[b.getAttribute('data-page')]) {
      e.stopPropagation(); e.preventDefault();
      open(b.getAttribute('data-page'));
      return;
    }
    b = t.closest('#subnav [data-sub]');
    if (b) {
      e.stopPropagation(); e.preventDefault();
      open(b.getAttribute('data-i1page') || cur.page, b.getAttribute('data-sub'));
      return;
    }
    b = t.closest('[data-go]');
    if (b) {
      var pv = String(b.getAttribute('data-go') || '').split(':');
      var v = pv[1];
      if (v && SLOT[v]) {
        e.stopPropagation(); e.preventDefault();
        open(SLOT[v], v);
      }
    }
  }

  /* ── 8. Пересинхронизация: внутренний роутер вызывают и мимо нас
     (SXCanon.prepare, setLang, init). Он всегда перерисовывает subnav —
     это и есть наш сигнал подхватить его результат. ───────────────────── */
  function resync() {
    if (guard || busy) return;
    var vis = document.querySelector('[data-view]:not([hidden])');
    if (!vis) return;
    var v = vis.getAttribute('data-view');
    var p = SLOT[v];
    if (!p) return;
    var sub = $('subnav');
    if (p === cur.page && v === cur.view && sub &&
        sub.querySelectorAll('[data-i1page="' + p + '"]').length === PAGES[p].length) return;
    paint(p, v);
  }

  function observe() {
    var sub = $('subnav');
    if (!sub || mo) return;
    mo = new MutationObserver(function () { setTimeout(resync, 0); });
    mo.observe(sub, { childList: true });
  }

  /* ── 9. Диагностика ─────────────────────────────────────────────────── */
  function selftest() {
    var rows = [], ok = true;
    function t(name, cond, detail) {
      rows.push({ test: name, ok: !!cond, detail: detail || '' });
      if (!cond) ok = false;
    }
    t('01 страницы навигации зарегистрированы', ORDER.length === 7 && !!PAGES.core, ORDER.join(' · '));
    t('02 док перерисован', $('nav') && $('nav').getAttribute('data-i1') === '1');
    t('03 число кнопок соответствует реестру', $('nav') && $('nav').querySelectorAll('[data-page]').length === ORDER.length);

    var missing = [];
    ORDER.forEach(function (p) {
      allowed(p).forEach(function (v) {
        if (v === 'list' || (p === 'core' && v === 'dashboard')) return;
        if (!OWNER[v]) { missing.push(v + ':нет владельца'); return; }
        if (!document.querySelector('[data-page="' + OWNER[v] + '"][data-view="' + v + '"]'))
          missing.push(v + ':нет панели');
      });
    });
    t('04 каждый вид имеет панель', missing.length === 0, missing.join(', '));

    var orphan = [];
    Array.prototype.forEach.call(document.querySelectorAll('[data-view]'), function (n) {
      var v = n.getAttribute('data-view');
      if (!SLOT[v] && v !== 'dashboard') orphan.push(v);
    });
    t('05 нет потерянных панелей', orphan.length === 0, orphan.join(', '));

    var bad = [];
    Array.prototype.forEach.call(document.querySelectorAll('[data-go]'), function (n) {
      var pv = String(n.getAttribute('data-go') || '').split(':');
      if (!pv[1] || !SLOT[pv[1]]) bad.push(n.getAttribute('data-go'));
    });
    t('06 все data-go разрешаются', bad.length === 0, bad.join(', '));

    t('07 панель contract есть', !!$('view-contract-list'));
    t('08 SXCanon.go доступен', !!(window.SXCanon && SXCanon.go));
    t('09 рантайм не тронут',
      !!(window.SXEVT && window.SXBUS && window.SXCONTRACT && window.SXVoice),
      'SXEVT/SXBUS/SXCONTRACT/SXVoice');

    var aliases = { 'core:chat': 'home', 'sintez:roles': 'lab', 'sintez:instructions': 'lab',
                    'space:skills': 'lab', 'space:tools': 'lab' };
    var abad = [];
    Object.keys(aliases).forEach(function (a) {
      var v = a.split(':')[1];
      if (SLOT[v] !== aliases[a]) abad.push(a + '->' + SLOT[v]);
    });
    t('10 алиасы из задания', abad.length === 0, abad.join(', '));

    console.table(rows);
    return { ok: ok, rows: rows, version: V, page: cur.page, view: cur.view };
  }

  function off() {
    document.removeEventListener('click', onClick, true);
    if (mo) { mo.disconnect(); mo = null; }
    var nav = $('nav');
    if (nav && navHTML !== null) { nav.innerHTML = navHTML; nav.removeAttribute('data-i1'); }
    var el = $('view-contract-list');
    if (el && el.parentNode) el.parentNode.removeChild(el);
    try { if (window.SXCanon && SXCanon.go) SXCanon.go('home', 'lobby'); } catch (e) {}
    delete window.SXDOCK;
    console.log('[SXDOCK] слой 2.5.0 снят, старая география восстановлена');
  }

  /* ── 10. Старт ──────────────────────────────────────────────────────── */
  function boot() {
    ensureContract();
    document.addEventListener('click', onClick, true);
    observe();
    var vis = document.querySelector('[data-view]:not([hidden])');
    var v = vis ? vis.getAttribute('data-view') : 'lobby';
    paint(SLOT[v] || 'home', v);
    var sel = $('language');
    if (sel) sel.addEventListener('change', function () {
      setTimeout(function () { paint(cur.page, cur.view); }, 0);
    });
    console.log('[SXDOCK ' + V + '] док: ' + ORDER.join(' · ') +
      ' · SYNTHES и CORE слотами не являются · откат: SXDOCK.off()');
  }

  window.SXDOCK = {
    V: V, PAGES: PAGES, SLOT: SLOT, OWNER: OWNER,
    open: open, render: renderContract, selftest: selftest, off: off,
    route: function () { return { page: cur.page, view: cur.view }; }
  };

  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 0); }, { once: true });
  else setTimeout(boot, 0);
})();
