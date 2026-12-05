
window.SXSHELL = (function () {
  var KEY = 'sx.shell', on = true;
  try { on = localStorage.getItem(KEY) !== 'classic'; } catch (e) {}
  function $(id) { return document.getElementById(id); }
  function bi(u, e) { return window.SXCanon ? SXCanon.bi(u, e) : u; }
  var IC = {
    chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8.5 8.5 0 0 1-12.4 7.5L3 21l1.6-5.2A8.5 8.5 0 1 1 21 12z"/></svg>',
    lab: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3h6M10 3v6L4.5 19a1.5 1.5 0 0 0 1.3 2h12.4a1.5 1.5 0 0 0 1.3-2L14 9V3"/><path d="M7 15h10"/></svg>',
    mem: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 3 3h0V4zM15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-3 3h0V4z"/><path d="M9 9H7M9 14H6.5M15 9h2M15 14h2.5"/></svg>',
    jour: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 5.5C4.5 4 8 4 12 6c4-2 7.5-2 10-.5V19c-2.5-1.5-6-1.5-10 .5-4-2-7.5-2-10-.5z"/><path d="M12 6v13.5"/></svg>',
    set: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
    menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M8 12h12M4 17h16"/></svg>'
  };
  var DOCK = [
    { k: 'chat', ic: IC.chat, l: ['Діалог', 'Dialogue'], go: ['home', 'chat'], is: function (rt) { return rt.view === 'chat'; } },
    { k: 'lab', ic: IC.lab, l: ['LAB', 'LAB'], go: ['lab', 'engine'], is: function (rt) { return rt.page === 'lab'; } },
    { k: 'mem', ic: IC.mem, l: ['Памʼять', 'Memory'], go: ['space', 'memory'], is: function (rt) { return rt.page === 'space'; } },
    { k: 'jour', ic: IC.jour, l: ['Журнал', 'Journal'], go: ['home', 'journal'], is: function (rt) { return rt.page === 'home' && /^(journal|day|finance)$/.test(rt.view); } },
    { k: 'set', ic: IC.set, l: ['Налаштування', 'Settings'], go: ['system', 'voice'], is: function (rt) { return rt.page === 'system'; } }
  ];
  var MENU = [
    [['Діалог', 'Dialogue'], [['home', 'chat', 'Діалог', 'Dialogue'], ['home', 'day', 'Мій день', 'My day'], ['home', 'journal', 'Журнал', 'Journal'], ['home', 'finance', 'Фінанси', 'Finance'], ['contract', 'list', 'Контракти', 'Contracts']]],
    [['SYNTES', 'SYNTES'], [['lab', 'roles', 'Амплуа', 'Personas'], ['lab', 'instructions', 'Інструкції', 'Instructions']]],
    [['CORE', 'CORE'], [['lab', 'subject', 'Субʼєкт · закон і характер', 'Subject · law and character'], ['system', 'governance', 'Governance', 'Governance']]],
    [['LAB', 'LAB'], [['lab', 'engine', 'LAB · рушій без LLM', 'LAB · engine without LLM'], ['lab', 'lab', 'Лабораторія', 'Laboratory']]],
    [['C.O.R', 'C.O.R'], [['lab', 'skills', 'Skills', 'Skills'], ['lab', 'tools', 'Tools', 'Tools']]],
    [['FIELD', 'FIELD'], [['synth', 'models', 'Моделі й провайдери', 'Models & providers'], ['synth', 'connections', 'Підключення', 'Connections'], ['space', 'memory', 'Памʼять', 'Memory'], ['space', 'projects', 'Проєкти', 'Projects'], ['space', 'tasks', 'Задачі', 'Tasks'], ['space', 'development', 'Розвиток', 'Development'], ['space', 'save', 'Save', 'Save'], ['space', 'dictionary', 'Словник', 'Dictionary']]],
    [['SOFT', 'SOFT'], [['home', 'lobby', 'Акаунт', 'Account'], ['system', 'voice', 'Голос і аватар', 'Voice & avatar'], ['system', 'devices', 'Пристрої', 'Devices'], ['system', 'access', 'Доступ', 'Access'], ['system', 'history', 'Історія', 'History'], ['system', 'diagnostics', 'Діагностика', 'Diagnostics'], ['system', 'fx', 'Ефекти', 'Effects']]]
  ];
  function vis(id) { var e = $(id); return !!(e && !e.hidden && e.getClientRects().length); }
  function anyVis(a) { for (var i = 0; i < a.length; i++) if (vis(a[i])) return true; return false; }
  function route() { try { if (window.SXDOCK && SXDOCK.route) return SXDOCK.route(); } catch (e) {} return { page: '', view: vis('tab-chat') ? 'chat' : '' }; }
  function go(p, v) { if (p === 'home' && v === 'lobby') sx2LobbyIntent = true; try { if (window.SXDOCK && SXDOCK.open) SXDOCK.open(p, v); else SXCanon.go(p, v); } catch (e) {} closeMenu(); setTimeout(tick, 60); }

  function build() {
    var hdr = document.querySelector('header .hdr-in'); if (!hdr || $('sx2-bar')) return;
    var bar = document.createElement('div'); bar.id = 'sx2-bar';
    bar.innerHTML = '<div id="sx2-ava" role="button" tabindex="0" aria-label="' + bi('Аватар SYNTHES: натисни, щоб говорити', 'SYNTHES avatar: tap to talk') + '">' +
      '<i class="sx2-sat"></i><i class="sx2-sat"></i><i class="sx2-sat"></i></div>' +
      '<div id="sx2-id"><div class="n">SYNTHES</div><div class="s" id="sx2-st">—</div><div class="h" id="sx2-hint"></div></div>' +
      '<span id="sx2-pill">ONLINE</span><button type="button" id="sx2-menu" aria-label="Menu">' + IC.menu + '</button>';
    hdr.appendChild(bar);
    var wrap = document.querySelector('.home-avatar .av-wrap') || document.querySelector('.av-wrap');
    if (wrap && on) $('sx2-ava').appendChild(wrap);   /* DEBUG 0.0.2: у класичному режимі аватар лишається в лобі */
    /* DEBUG 0.0.2: з класичного інтерфейсу раніше не було шляху назад (у меню лише «Класичний інтерфейс») */
    var hr = document.querySelector('header .hdr-right');
    if (hr && !$('sx2-back')) {
      var bk = document.createElement('button'); bk.type = 'button'; bk.id = 'sx2-back';
      bk.innerHTML = '<span aria-hidden="true">↩</span><span class="t"></span>';
      bk.querySelector('.t').textContent = bi('Новий інтерфейс', 'New interface');
      bk.title = bi('Повернутися до нового інтерфейсу', 'Back to the new interface'); bk.setAttribute('aria-label', bk.title);
      bk.addEventListener('click', function () { set(true); go('home', 'chat'); });
      hr.insertBefore(bk, hr.firstChild);
    }
    $('sx2-ava').addEventListener('click', talk);
    $('sx2-ava').addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); talk(); } });
    $('sx2-menu').addEventListener('click', openMenu);

    var dock = document.createElement('nav'); dock.id = 'sx2-dock'; dock.setAttribute('aria-label', 'SYNTHES');
    dock.innerHTML = DOCK.map(function (d, i) { return '<button type="button" data-k="' + d.k + '" data-i="' + i + '">' + d.ic + '<span>' + bi(d.l[0], d.l[1]) + '</span></button>'; }).join('');
    dock.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; var d = DOCK[+b.dataset.i]; go(d.go[0], d.go[1]); });
    document.body.appendChild(dock);

    var scrim = document.createElement('div'); scrim.id = 'sx2-scrim'; scrim.addEventListener('click', closeMenu); document.body.appendChild(scrim);
    var dr = document.createElement('aside'); dr.id = 'sx2-drawer'; dr.setAttribute('aria-label', 'Menu'); document.body.appendChild(dr);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeMenu(); });

    var ci = document.querySelector('#tab-chat .chat-in');
    if (ci && !$('sx2-caret')) { var c = document.createElement('i'); c.id = 'sx2-caret'; c.setAttribute('aria-hidden', 'true'); ci.appendChild(c); }
    var ta = $('chat-inp');
    if (ta) { ta.addEventListener('focus', function () { ci.classList.add('sx2-focus'); }); ta.addEventListener('blur', function () { ci.classList.remove('sx2-focus'); });
      ta.placeholder = bi('Повідомлення SYNTHES…', 'Message SYNTHES…'); }

    window.addEventListener('sx:triad', function (e) { sats(e.detail); });
    window.addEventListener('sx:vl', function () { var a = $('sx2-ava'); if (!a) return; a.classList.remove('vl'); void a.offsetWidth; a.classList.add('vl'); });
  }
  function talk() {
    var w = $('sx2-ava') && $('sx2-ava').querySelector('.av-wrap'), home = document.querySelector('.home-avatar');
    if (w && home) home.appendChild(w);           /* openVoiceModal берёт аватар из .home-avatar и потом возвращает туда; tick() заберёт его обратно */
    if (typeof openVoiceModal === 'function') openVoiceModal();
  }
  function sats(d) {
    var a = $('sx2-ava'); if (!a) return; var s = a.querySelectorAll('.sx2-sat');
    if (!d || d.done) { a.classList.remove('triad'); return; }
    a.classList.add('triad');
    for (var i = 0; i < 3; i++) { var x = d.st && d.st[i]; s[i].className = 'sx2-sat ' + (x ? x.state : ''); s[i].style.display = x ? '' : 'none'; }
  }
  function renderMenu() {
    var dr = $('sx2-drawer'); if (!dr) return;
    var langSel = $('language');
    dr.innerHTML = '<h3>SYNTES <button type="button" id="sx2-x" aria-label="Close">×</button></h3>' +
      MENU.map(function (g) {
        return '<div class="g"><div class="gt">' + bi(g[0][0], g[0][1]) + '</div>' + g[1].map(function (it) {
          return '<button type="button" class="it" data-p="' + it[0] + '" data-v="' + it[1] + '">' + bi(it[2], it[3]) + '</button>'; }).join('') + '</div>';
      }).join('') +
      '<div class="g"><div class="gt">' + bi('Інтерфейс', 'Interface') + '</div><div class="row"><span>' + bi('Мова', 'Language') + '</span><span id="sx2-lang"></span></div>' +
      '<button type="button" class="it" id="sx2-classic">' + bi('Класичний інтерфейс', 'Classic interface') + '<small>2.6.4</small></button></div>';
    if (langSel) $('sx2-lang').appendChild(langSel);
    $('sx2-x').onclick = closeMenu;
    $('sx2-classic').onclick = function () { set(false); closeMenu(); };
    [].forEach.call(dr.querySelectorAll('.it[data-p]'), function (b) { b.onclick = function () { go(b.dataset.p, b.dataset.v); }; });
  }
  function openMenu() { renderMenu(); document.documentElement.classList.add('sx2-open'); var x = $('sx2-x'); if (x) x.focus(); }
  function closeMenu() {
    document.documentElement.classList.remove('sx2-open');
    var l = $('language'), home = document.querySelector('header .hdr-right');
    if (l && home && !home.contains(l)) home.insertBefore(l, home.firstChild);
  }
  function status() {
    var r = (typeof activeRole !== 'undefined' && activeRole) ? activeRole : null, m = '—';
    try { var st = LLMHub.state(), ch = LLMHub.chain(); if (ch[0]) m = (st[ch[0]] && st[ch[0]].model) || ch[0]; } catch (e) {}
    if (m === '—') { try { if (!LLMHub.ready()) m = bi('без моделей', 'no models'); } catch (e) {} }
    var cost = typeof sessionCost === 'number' ? ' · $' + sessionCost.toFixed(4) : '';
    return (r && r.id !== 'core' ? r.icon + ' ' + r.name + ' · ' : '') + m + cost;
  }
  var lastKey = '';
  var sx2LobbyIntent = false;
  /* DEBUG 0.0.2: подписи дока, placeholder и aria-label ставились один раз при сборке и не менялись с языком */
  var lastLang = '';
  function relabel() {
    var lg = 'uk'; try { lg = (window.SXCanon && SXCanon.lang) ? SXCanon.lang() : 'uk'; } catch (e) {}
    if (lg === lastLang) return; lastLang = lg;
    var dk = $('sx2-dock'); if (dk) [].forEach.call(dk.querySelectorAll('button[data-i]'), function (b) { var x = DOCK[+b.dataset.i], s = b.querySelector('span'); if (x && s) s.textContent = bi(x.l[0], x.l[1]); });
    var a = $('sx2-ava'); if (a) a.setAttribute('aria-label', bi('Аватар SYNTHES: натисни, щоб говорити', 'SYNTHES avatar: tap to talk'));
    var ta = $('chat-inp'); if (ta) ta.placeholder = bi('Повідомлення SYNTHES…', 'Message SYNTHES…');
    var bk = $('sx2-back'); if (bk) { var bt = bk.querySelector('.t'); if (bt) bt.textContent = bi('Новий інтерфейс', 'New interface');
      bk.title = bi('Повернутися до нового інтерфейсу', 'Back to the new interface'); bk.setAttribute('aria-label', bk.title); }
  }
  function tick() {
    relabel();
    if (!on) return;
    var R = document.documentElement, rt = route();
    if (rt.view === 'lobby' && !sx2LobbyIntent) { go('home', 'chat'); rt = route(); }
    if (rt.view !== 'lobby') sx2LobbyIntent = false;
    var chat = rt.view === 'chat' || vis('tab-chat');
    var w = document.querySelector('.home-avatar .av-wrap'); if (w && $('sx2-ava') && (!$('voice-modal') || $('voice-modal').hidden)) $('sx2-ava').appendChild(w);
    var users = 0; try { users = chatHistory.filter(function (m) { return m.role === 'user'; }).length; } catch (e) {}
    R.classList.toggle('sx2-chat', chat); R.classList.toggle('sx2-sys', rt.page === 'system' || rt.page === 'synth');
    var memP = rt.page === 'space', jourP = rt.page === 'home' && /^(journal|day|finance)$/.test(rt.view);
    R.classList.toggle('sx2-mem', memP); R.classList.toggle('sx2-jour', jourP); R.classList.toggle('sx2-soft', rt.page === 'system' || rt.page === 'synth' || memP || jourP); R.classList.toggle('sx2-hero', chat && users === 0);
    var ready = false; try { ready = LLMHub.ready(); } catch (e) {}
    var p = $('sx2-pill'); if (p) { p.textContent = ready ? 'ONLINE' : 'LOCAL'; p.classList.toggle('local', !ready);
      p.title = ready ? bi('Моделі підключені', 'Models connected') : bi('Без моделей: відповідає лише LAB', 'No models: only LAB answers'); }
    var s = $('sx2-st'); if (s) { var t = status(); if (s.textContent !== t) s.textContent = t; }
    var h = $('sx2-hint'); if (h) h.textContent = bi('Натисни на аватар, щоб говорити', 'Tap the avatar to talk');
    var d = $('sx2-dock'); if (d) { var act = ''; DOCK.forEach(function (x) { if (!act && x.is(rt)) act = x.k; });
      if (act !== lastKey) { lastKey = act; [].forEach.call(d.children, function (b) { if (b.dataset.k === act) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }); } }
    decorateMsgs();
  }

  /* абзацы: рендерер даёт текст с <br>, поэтому оборачиваем каждый абзац в .sxp и красим по кругу */
  var BLK = /^(UL|OL|H[1-6]|BLOCKQUOTE|PRE|P|HR|TABLE|DIV)$/;
  function paintBody(box) {
    var key = box.innerHTML.length + ':' + box.childNodes.length;
    if (box.getAttribute('data-sxp') === key) return;
    var host = box.querySelector('.md-block') || box; if (host.querySelector('.sxp') && !host.getAttribute('data-sxp-open')) { /* уже размечено, но тело обновилось */ }
    var kids = [].slice.call(host.childNodes), cur = null, n = 0, brs = 0;
    function flush() { cur = null; }
    function open(before) { cur = document.createElement('div'); cur.className = 'sxp sxp-' + (n++ % 4); host.insertBefore(cur, before); return cur; }
    kids.forEach(function (k) {
      if (k.nodeType === 1 && k.classList && k.classList.contains('sxp')) { var inner = [].slice.call(k.childNodes); inner.forEach(function (x) { host.insertBefore(x, k); }); host.removeChild(k); }
    });
    kids = [].slice.call(host.childNodes);
    kids.forEach(function (k) {
      var isBr = k.nodeType === 1 && k.tagName === 'BR', isBlk = k.nodeType === 1 && BLK.test(k.tagName);
      if (isBlk) { flush(); brs = 0; if (k.tagName === 'P' && !k.textContent.trim()) host.removeChild(k); return; }
      if (isBr) { brs++; if (brs >= 2) { flush(); host.removeChild(k); return; } if (!cur) { host.removeChild(k); return; } cur.appendChild(k); return; }
      if (k.nodeType === 3 && !k.textContent.trim() && !cur) return;
      brs = 0; if (!cur) open(k); cur.appendChild(k);
    });
    [].forEach.call(host.querySelectorAll(':scope > p'), function (p) { p.classList.add('sxp', 'sxp-' + (n++ % 4)); });
    box.setAttribute('data-sxp', box.innerHTML.length + ':' + box.childNodes.length);
  }
  function paintAll() {
    var box = $('chat-msgs'); if (!box) return;
    [].forEach.call(box.querySelectorAll('.msg.a .msg-body'), function (b) { try { paintBody(b); } catch (e) {} });
  }
  function decorateMsgs() {
    var box = $('chat-msgs'); if (!box) return;
    [].forEach.call(box.querySelectorAll('.msg:not([data-sx2])'), function (el) {
      el.setAttribute('data-sx2', '1');
      var i = +el.getAttribute('data-i'), m = (typeof chatHistory !== 'undefined') ? chatHistory[i] : null, who = el.querySelector('.msg-who');
      var acts = el.querySelector('.msg-actions'); if (acts) acts.setAttribute('data-sx2l', bi('Дії', 'Actions'));
      if (!who || !m) return;
      if (m.role === 'assistant') {
        var tag = document.createElement('span'); tag.className = 'sx2-tag' + (m.vl ? ' vl' : '');
        tag.textContent = m.vl ? 'LAB' : m.triad ? (m.triad.v === 'engine' ? bi('Рушій · ', 'Engine · ') + Math.max(1, (m.triad.drafts || []).filter(function (x) { return x.state === 'ok'; }).length) + bi(' мод.', ' mod.') : bi('Ансамбль', 'Ensemble')) : bi('Відповідь', 'Answer');
        who.textContent = 'SYNTHES · ' + (m.roleName && m.roleName !== 'SYNTHES' ? m.roleName : 'ASSISTANT'); who.appendChild(tag);
      } else if (m.role === 'user') who.textContent = bi('ВИ', 'YOU');
    });
  }
  function set(v) {
    on = !!v; try { localStorage.setItem(KEY, on ? 'v2' : 'classic'); } catch (e) {}
    var R = document.documentElement; R.classList.toggle('sx2', on);
    if (!on) { R.classList.remove('sx2-hero', 'sx2-chat'); var w = $('sx2-ava') && $('sx2-ava').querySelector('.av-wrap'), home = document.querySelector('.home-avatar');
      if (w && home) home.insertBefore(w, home.querySelector('.sec-ttl') ? home.querySelector('.sec-ttl').nextSibling : home.firstChild); }
    else { var w2 = document.querySelector('.home-avatar .av-wrap'); if (w2 && $('sx2-ava')) $('sx2-ava').appendChild(w2); tick(); }
  }
  function init() {
    build(); document.documentElement.classList.toggle('sx2', on);
    if (on) go('home', 'chat');
    tick(); setInterval(function () { tick(); if (on) { try { paintAll(); } catch (e) {} } }, 500);
    if (typeof window.renderChat === 'function' && !window.renderChat.__sx2) {
      var rc = window.renderChat; window.renderChat = function () { var r = rc.apply(this, arguments); try { decorateMsgs(); } catch (e) {} return r; }; window.renderChat.__sx2 = true;
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(init, 300); }); else setTimeout(init, 300);
  return { set: set, go: go, open: openMenu, close: closeMenu, tick: tick, on: function () { return on; } };
})();
