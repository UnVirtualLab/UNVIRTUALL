
/* ═══════════════════════════════════════════════════════════════════════════
   SYNTHES ONE · СЛОЙ 2.5.4 «SPHERE / SYNTHES» — PHASE I-2

   SYNTHES перестаёт быть вкладкой и становится субъектом, к которому
   обращаются напрямую: касание сферы открывает карточку — кто он, сколько
   живёт, сколько потратил, как его оценили, что помнит.

   ЧТО УЖЕ ВИСИТ НА СФЕРЕ (карта столкновений, снята до правки)
     dblclick            SXVoice.TTS.stop()             строка 5587
     data-state          updateSensors() каждые 250 мс  строка 5564
     data-state          SXContour23.avatarState()      строка 10629
     data-state          SXFace.demo() и SXFace.apply() строка 12482
     class .on/.has-photo/.preview-active               previewDevice()
     дети                #av-photo, .av-face, .device-accessory
     tabindex=0          фокусируется с клавиатуры
   Свободен только одиночный клик — его слой и занимает. Ни одного из
   перечисленных обработчиков он не снимает и не оборачивает; data-state
   и классы не трогает вовсе, поэтому мимика, реакция на состояния и
   примерка устройств работают как раньше.

   ДВОЙНОЕ КАСАНИЕ ОСТАЁТСЯ ЗА ГОЛОСОМ. Одиночный клик отложен на 260 мс и
   отменяется, если следом пришёл dblclick. Поэтому двойным касанием
   по-прежнему останавливается речь, и лист при этом не открывается.
   С клавиатуры (Enter / Space) задержки нет — там двойного жеста не бывает.

   ОТКУДА ДАННЫЕ. Только чтение существующих источников:
     SX_ID          личность, возраст, токены, стоимость, рейтинг
     SX_QR          кодировщик QR (рисуется своим растеризатором:
                    SX_QRUI.draw() жёстко привязан к канвасу #sx-qr
                    во view-profile, и перехватывать его было бы хуже)
     Memory.state() факты и эпизоды
     SXTASK.stats() прогоны, латентность, покрытие цены
     SXEVT.list()   объём журнала
   Слой не пишет ничего и никуда.

   ГЕОГРАФИЯ. profile ушёл из subnav SPACE в лист (I-1 стал 2.5.0c:
   маршрут остался, пункт скрыт). Память и DREAMLAYER остаются вкладками —
   это рабочие поверхности, а не удостоверение личности; лист даёт на них
   ссылку и показывает счётчики.

   Диагностика: SXSELF.selftest()
   Откат:       SXSELF.off(), либо удалить этот <script> целиком.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.SXSELF) return;

  var V = '2.5.4';
  var openState = false;
  var tick = null;
  var clickT = null;
  var lastFocus = null;

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  function lang() {
    try { return (window.SXCanon && SXCanon.lang) ? SXCanon.lang() : 'uk'; } catch (e) { return 'uk'; }
  }
  function bi(uk, en) { return lang() === 'en' ? en : uk; }
  function num(n) {
    try { return Number(n || 0).toLocaleString('ru-RU'); } catch (e) { return String(n || 0); }
  }

  /* ── стиль ───────────────────────────────────────────────────────────── */
  var CSS =
    '#av-sphere{cursor:pointer}' +
    '.sf-back{position:fixed;inset:0;z-index:300;background:rgba(5,4,13,.72);backdrop-filter:blur(7px);' +
      'display:flex;align-items:flex-end;justify-content:center;animation:sf-in .18s ease}' +
    '@keyframes sf-in{from{opacity:0}to{opacity:1}}' +
    '@keyframes sf-up{from{transform:translateY(26px);opacity:.4}to{transform:none;opacity:1}}' +
    '.sf{width:100%;max-width:520px;max-height:86vh;overflow:auto;background:linear-gradient(160deg,#120f26,#0a0918);' +
      'border:1px solid #2e2749;border-radius:22px 22px 0 0;padding:16px 16px calc(20px + env(safe-area-inset-bottom));' +
      'animation:sf-up .2s ease;font-family:var(--body)}' +
    '@media(min-width:650px){.sf-back{align-items:center}.sf{border-radius:20px;padding-bottom:20px}}' +
    '.sf-grab{width:38px;height:4px;border-radius:2px;background:#3a3358;margin:0 auto 14px}' +
    '.sf-top{display:flex;align-items:center;gap:12px;margin-bottom:6px}' +
    '.sf-ava{width:46px;height:46px;border-radius:50%;flex:none;border:1px solid rgba(0,245,255,.3);' +
      'background:radial-gradient(circle at 36% 28%,#22213e,#08071a 72%);display:flex;align-items:center;' +
      'justify-content:center;font-size:19px;color:var(--c,#00f5ff)}' +
    '.sf-top h3{font:700 17px var(--orb,inherit);margin:0}' +
    '.sf-top p{margin:2px 0 0;font:10px var(--mono,monospace);letter-spacing:1.6px;color:#7f859c}' +
    '.sf-id{font:600 21px var(--mono,monospace);letter-spacing:3px;color:#dfe4f2;margin:10px 0 2px}' +
    '.sf-qr{display:flex;gap:14px;align-items:center;margin:12px 0 4px}' +
    '.sf-qr canvas{width:104px;height:104px;border-radius:10px;background:#fff;flex:none}' +
    '.sf-qr p{margin:0;font-size:11px;line-height:1.65;color:#8b90a8}' +
    '.sf-sec{margin:16px 0 7px;font:600 10px var(--mono,monospace);letter-spacing:2px;color:var(--c,#00f5ff)}' +
    '.sf-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(104px,1fr));gap:8px}' +
    '.sf-f{border:1px solid #28223e;border-radius:12px;padding:9px 10px}' +
    '.sf-f span{display:block;font:9px var(--mono,monospace);letter-spacing:1.4px;color:#787e97;margin-bottom:3px}' +
    '.sf-f b{font:600 16px var(--body);color:#dfe4f2;overflow-wrap:anywhere}' +
    '.sf-f b.sm{font-size:12px;font-weight:500}' +
    '.sf-na{color:#7a6f5c!important;font-size:11px!important;font-weight:500!important}' +
    '.sf-note{font-size:10.5px;line-height:1.6;color:#787e97;margin:9px 0 0}';

  function style() {
    if ($('sxself-css')) return;
    var s = document.createElement('style');
    s.id = 'sxself-css'; s.textContent = CSS;
    document.head.appendChild(s);
  }

  /* ── чтение источников ───────────────────────────────────────────────── */
  function idState() {
    try { return (window.SX_ID && SX_ID.get) ? SX_ID.get() : null; } catch (e) { return null; }
  }
  function memState() {
    try { return (window.Memory && Memory.state) ? Memory.state() : null; } catch (e) { return null; }
  }
  function taskStats() {
    try { return (window.SXTASK && SXTASK.stats) ? SXTASK.stats() : null; } catch (e) { return null; }
  }
  function evCount() {
    try { return (window.SXEVT && SXEVT.list) ? SXEVT.list(400).length : null; } catch (e) { return null; }
  }

  function field(label, value, small) {
    var v = (value === null || value === undefined || value === '')
      ? '<b class="sf-na">' + esc(bi('немає даних', 'no data')) + '</b>'
      : '<b' + (small ? ' class="sm"' : '') + '>' + value + '</b>';
    return '<div class="sf-f"><span>' + esc(label) + '</span>' + v + '</div>';
  }

  /* QR: кодировщик общий (SX_QR), свой только растеризатор — канвас
     SX_QRUI.draw() жёстко привязан к #sx-qr во view-profile. */
  function drawQR(cv) {
    if (!cv || typeof window.SX_QR === 'undefined' || !window.SX_ID) return false;
    var q;
    try { q = SX_QR.build(SX_ID.qrPayload()); } catch (e) { return false; }
    var quiet = 4, scale = 5, dim = (q.size + quiet * 2) * scale;
    cv.width = dim; cv.height = dim;
    var g = cv.getContext('2d');
    if (!g) return false;
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, dim, dim);
    g.fillStyle = '#05040d';
    for (var y = 0; y < q.size; y++)
      for (var x = 0; x < q.size; x++)
        if (q.matrix[y][x]) g.fillRect((x + quiet) * scale, (y + quiet) * scale, scale, scale);
    return true;
  }

  /* ── разметка листа ──────────────────────────────────────────────────── */
  function sheetHTML() {
    var s = idState();
    var h = '<div class="sf" role="dialog" aria-modal="true" aria-label="SYNTHES">';
    h += '<div class="sf-grab"></div>';

    if (!s) {
      h += '<p class="sf-note">' + esc(bi('Модуль особистості SX_ID недоступний.',
                                          'The SX_ID identity module is unavailable.')) + '</p>';
      h += '<div class="toolbar"><button type="button" class="btn" data-self="close">' +
           bi('ЗАКРИТИ', 'CLOSE') + '</button></div></div>';
      return h;
    }

    h += '<div class="sf-top"><div class="sf-ava">◉</div><div>' +
      '<h3>' + esc(s.nick || 'SYNTHES') + '</h3>' +
      '<p>' + esc(bi('ЄДИНИЙ СУБ’ЄКТ · РОЛІ ЗМІННІ', 'SINGLE SUBJECT · ROLES ARE CONFIGURATIONS')) + '</p>' +
      '</div></div>';

    /* личность */
    h += '<div class="sf-sec">' + bi('ОСОБИСТІСТЬ', 'IDENTITY') + '</div>';
    h += '<div class="sf-id">' + esc(SX_ID.fmtId(s.id)) + '</div>';
    h += '<div class="toolbar"><button type="button" class="btn sm" data-self="copy">' +
      bi('КОПІЮВАТИ ID', 'COPY ID') + '</button>' +
      '<button type="button" class="btn sm" data-self="card">' +
      bi('ПОВНА КАРТКА', 'FULL CARD') + '</button></div>';
    h += '<div class="sf-qr"><canvas id="sf-qr" aria-label="QR"></canvas>' +
      '<p>' + esc(bi(
        'QR містить ідентифікатор і логін для перенесення на інший пристрій. Ключі провайдерів у нього не входять.',
        'The QR carries the identifier and login for moving to another device. Provider keys are not included.'
      )) + '</p></div>';

    /* время */
    var login = s.login ? esc(s.login) : null;
    h += '<div class="sf-sec">' + bi('ЧАС', 'TIME') + '</div>';
    h += '<div class="sf-grid">' +
      field(bi('В РОБОТІ', 'UPTIME'), '<span id="sf-up">' + esc(SX_ID.timerText()) + '</span>', true) +
      field(bi('ВІК', 'AGE'), '<span id="sf-exp">' + esc(SX_ID.expText()) + '</span>', true) +
      field(bi('ЛОГІН', 'LOGIN'), login, true) +
      '</div>';

    /* обмен */
    var tot = (s.tokIn || 0) + (s.tokOut || 0);
    var cost = s.cost ? '$' + Number(s.cost).toFixed(4) + (s.estimated ? '≈' : '') : null;
    h += '<div class="sf-sec">' + bi('ОБМІН', 'EXCHANGE') + '</div>';
    h += '<div class="sf-grid">' +
      field(bi('ТОКЕНИ', 'TOKENS'), tot ? num(tot) : null) +
      field('IN / OUT', num(s.tokIn) + ' / ' + num(s.tokOut), true) +
      field(bi('ВАРТІСТЬ', 'COST'), cost, true) +
      field(bi('ОБМІНІВ', 'EXCHANGES'), s.exchanges ? num(s.exchanges) : null) +
      '</div>';
    if (s.estimated) h += '<p class="sf-note">' + esc(bi(
      'Знак ≈ означає, що провайдер не повернув usage і частина токенів порахована оцінкою.',
      'The ≈ sign means the provider returned no usage and some tokens are estimated.')) + '</p>';

    /* оценка */
    var r = SX_ID.rating();
    h += '<div class="sf-sec">' + bi('ОЦІНКА', 'RATING') + '</div>';
    h += '<div class="sf-grid">' +
      field(bi('СЕРЕДНЯ', 'AVERAGE'), r.n ? (r.pct > 0 ? '+' : '') + r.pct + '%' : null) +
      field(bi('ОЦІНОК', 'VOTES'), r.n || null) +
      field('+ / −', r.n ? r.plus + ' / ' + r.minus : null, true) +
      '</div>';
    h += '<p class="sf-note">' + esc(bi(
      'Це відгук користувача, а не міра якості: система не оцінює сама себе.',
      'This is user feedback, not a quality measure: the system does not score itself.')) + '</p>';

    /* исполнение */
    var st = taskStats(), ev = evCount();
    h += '<div class="sf-sec">' + bi('ВИКОНАННЯ', 'EXECUTION') + '</div>';
    if (!st) {
      h += '<p class="sf-note">' + esc(bi('Облік задач не завантажений.', 'Task accounting is not loaded.')) + '</p>';
    } else {
      h += '<div class="sf-grid">' +
        field(bi('ЗАДАЧ', 'TASKS'), st.total || null) +
        field(bi('УСПІШНО', 'COMPLETED'), st.completed || null) +
        field(bi('ПРОВАЛЕНО', 'FAILED'), st.failed || null) +
        field('p50', st.p50_ms === null ? null : st.p50_ms + ' ms', true) +
        field(bi('ВИТРАТИ', 'SPENT'), st.cost_usd === null ? null : '$' + st.cost_usd.toFixed(4), true) +
        field(bi('ПОДІЙ', 'EVENTS'), ev || null) +
        '</div>';
      h += '<p class="sf-note">' + esc(bi(
        'Ціна покрита для ' + st.cost_covered + ' прогонів, токени оцінкою у ' + st.token_estimated + '.',
        'Cost is covered for ' + st.cost_covered + ' runs, tokens estimated in ' + st.token_estimated + '.')) + '</p>';
    }

    /* память */
    var m = memState();
    h += '<div class="sf-sec">' + bi('ПАМ’ЯТЬ', 'MEMORY') + '</div>';
    if (!m) {
      h += '<p class="sf-note">' + esc(bi('Модуль пам’яті недоступний.', 'The memory module is unavailable.')) + '</p>';
    } else {
      h += '<div class="sf-grid">' +
        field(bi('ФАКТІВ', 'FACTS'), (m.facts || []).length || null) +
        field(bi('ЕПІЗОДІВ', 'EPISODES'), (m.episodes || []).length || null) +
        '</div>';
    }

    h += '<div class="toolbar" style="margin-top:16px">' +
      '<button type="button" class="btn" data-self="memory">' + bi('ПАМ’ЯТЬ', 'MEMORY') + '</button>' +
      '<button type="button" class="btn" data-self="dream">DREAMLAYER</button>' +
      '<button type="button" class="btn" data-self="close">' + bi('ЗАКРИТИ', 'CLOSE') + '</button>' +
      '</div>';

    return h + '</div>';
  }

  /* ── открытие и закрытие ─────────────────────────────────────────────── */
  function openSheet() {
    if (openState) return;
    style();
    lastFocus = document.activeElement;
    var back = document.createElement('div');
    back.className = 'sf-back';
    back.id = 'sf-back';
    back.innerHTML = sheetHTML();
    document.body.appendChild(back);
    openState = true;
    drawQR($('sf-qr'));
    var b = back.querySelector('[data-self="close"]');
    if (b) try { b.focus(); } catch (e) {}
    tick = setInterval(function () {
      if (!window.SX_ID) return;
      var u = $('sf-up'), x = $('sf-exp');
      if (u) u.textContent = SX_ID.timerText();
      if (x) x.textContent = SX_ID.expText();
    }, 1000);
  }

  function closeSheet() {
    var back = $('sf-back');
    if (back && back.parentNode) back.parentNode.removeChild(back);
    if (tick) { clearInterval(tick); tick = null; }
    openState = false;
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} }
    lastFocus = null;
  }

  function goto(page, view) {
    closeSheet();
    try {
      if (window.SXDOCK && SXDOCK.open) SXDOCK.open(page, view);
      else if (window.SXCanon && SXCanon.go) SXCanon.go(page === 'space' ? 'sintez' : page, view);
    } catch (e) {}
  }

  function copyId() {
    var s = idState();
    if (!s) return;
    var txt = String(s.id);
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt);
      else {
        var ta = document.createElement('textarea');
        ta.value = txt; document.body.appendChild(ta); ta.select();
        document.execCommand('copy'); ta.remove();
      }
      var b = document.querySelector('[data-self="copy"]');
      if (b) { var old = b.textContent; b.textContent = bi('СКОПІЙОВАНО', 'COPIED');
               setTimeout(function () { if (b) b.textContent = old; }, 1400); }
    } catch (e) {}
  }

  /* ── жесты ───────────────────────────────────────────────────────────── */
  function onClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;

    var act = t.closest('[data-self]');
    if (act) {
      e.preventDefault();
      var a = act.getAttribute('data-self');
      if (a === 'close') return closeSheet();
      if (a === 'copy') return copyId();
      if (a === 'card') return goto('space', 'profile');
      if (a === 'memory') return goto('space', 'memory');
      if (a === 'dream') return goto('space', 'development');
      return;
    }

    /* клик по подложке закрывает, по самому листу — нет */
    if (openState && t.id === 'sf-back') return closeSheet();

    if (t.closest('#av-sphere')) {
      /* отложено на 260 мс: двойное касание остаётся за остановкой речи */
      if (clickT) { clearTimeout(clickT); clickT = null; return; }
      clickT = setTimeout(function () { clickT = null; openSheet(); }, 260);
    }
  }

  function onDbl(e) {
    if (e.target && e.target.closest && e.target.closest('#av-sphere')) {
      if (clickT) { clearTimeout(clickT); clickT = null; }
    }
  }

  function onKey(e) {
    if (e.key === 'Escape' && openState) { e.preventDefault(); return closeSheet(); }
    if ((e.key === 'Enter' || e.key === ' ') && !openState) {
      var a = document.activeElement;
      if (a && a.id === 'av-sphere') { e.preventDefault(); openSheet(); }
    }
  }

  /* ── диагностика ─────────────────────────────────────────────────────── */
  function selftest() {
    var rows = [], ok = true;
    function t(n, c, d) { rows.push({ test: n, ok: !!c, detail: d || '' }); if (!c) ok = false; }

    var av = $('av-sphere');
    t('01 сфера на месте', !!av);
    t('02 SX_ID доступен', !!idState());
    t('03 стиль внедрён', !!$('sxself-css'));

    var stateBefore = av ? av.getAttribute('data-state') : null;
    var clsBefore = av ? av.className : null;

    var wasOpen = openState;
    if (!wasOpen) openSheet();
    t('04 лист открывается', !!$('sf-back'));
    var txt = $('sf-back') ? $('sf-back').textContent : '';
    var s = idState();
    t('05 ID из SX_ID', !s || txt.indexOf(SX_ID.fmtId(s.id)) >= 0);
    t('06 QR отрисован', !window.SX_QR || (function () {
      var c = $('sf-qr'); return !!(c && c.width > 20);
    })(), typeof window.SX_QR === 'undefined' ? 'SX_QR нет — пропущено' : '');
    t('07 uptime тикает', !!$('sf-up'));
    t('08 оценка помечена как отзыв, не как качество',
      /відгук користувача|user feedback/.test(txt));
    t('09 пустые поля честны',
      txt.indexOf('undefined') < 0 && txt.indexOf('NaN') < 0);
    t('10 счётчик задач из SXTASK',
      !window.SXTASK || txt.indexOf(String(SXTASK.stats().total)) >= 0);

    if (!wasOpen) closeSheet();
    t('11 лист закрывается', !$('sf-back'));
    t('12 таймер снят', tick === null);

    t('13 состояние сферы не изменено',
      !av || av.getAttribute('data-state') === stateBefore, stateBefore || '—');
    t('14 классы сферы не изменены', !av || av.className === clsBefore);
    t('15 голос и мимика не обёрнуты',
      !!(window.SXVoice && window.SXFace) &&
      typeof SXFace.demo === 'function' && typeof SXVoice.TTS.stop === 'function');
    t('16 profile маршрутизируется, но не в subnav',
      !window.SXDOCK || (SXDOCK.SLOT.profile === 'space' &&
                         SXDOCK.PAGES.space.indexOf('profile') < 0),
      window.SXDOCK ? SXDOCK.PAGES.space.join(' ') : '—');

    console.table(rows);
    return { ok: ok, rows: rows, version: V };
  }

  function off() {
    closeSheet();
    document.removeEventListener('click', onClick, true);
    document.removeEventListener('dblclick', onDbl, true);
    document.removeEventListener('keydown', onKey);
    if (clickT) { clearTimeout(clickT); clickT = null; }
    var av = $('av-sphere');
    if (av) { av.removeAttribute('role'); av.removeAttribute('aria-haspopup'); }
    var s = $('sxself-css');
    if (s && s.parentNode) s.parentNode.removeChild(s);
    delete window.SXSELF;
    console.log('[SXSELF] слой 2.5.4 снят · жесты сферы вернулись к исходным');
  }

  function boot() {
    style();
    var av = $('av-sphere');
    if (av) {
      av.setAttribute('role', 'button');
      av.setAttribute('aria-haspopup', 'dialog');
    }
    document.addEventListener('click', onClick, true);
    document.addEventListener('dblclick', onDbl, true);
    document.addEventListener('keydown', onKey);
    console.log('[SXSELF ' + V + '] сфера открывает профиль SYNTHES · двойное касание по-прежнему ' +
                'останавливает речь · откат: SXSELF.off()');
  }

  window.SXSELF = {
    V: V, open: openSheet, close: closeSheet,
    isOpen: function () { return openState; },
    selftest: selftest, off: off
  };

  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 0); }, { once: true });
  else setTimeout(boot, 0);
})();
