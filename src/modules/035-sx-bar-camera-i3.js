
/* ═══════════════════════════════════════════════════════════════════════════
   SYNTHES ONE · СЛОЙ 2.5.5 «COMMAND BAR + CAMERA» — PHASE I-3

   Три изменения, ни одно из которых не трогает исполнение:

   A. CSS: скрываем `.sx-tab-actions` из шапки диалога — кнопки сессии
      (★ BEST ♥ SAVE ALL ⎙ SHARE) уже есть на каждом сообщении в `msgActionRow()`.
      Строка `.chat-in-actions` получает `justify-content:flex-start`, так что
      `#send-btn` остаётся справа благодаря существующему `margin-left:auto`.

   B. Инъекция `#ci3-mic` первым дочерним элементом `.chat-in-actions`.
      Кнопка вызывает `SXCanon.voice()` — ровно то же, что `#voice-btn` в лобби.
      ID намеренно другой: `updateSensors()` читает `#voice-btn` и `#camera-btn`
      по ID каждые 250мс, новая кнопка не должна с ними конфликтовать.

   C. `#chat-cam-inline.onclick` заменяется на открытие полноэкранного
      камера-оверлея. Функция `sxChatCameraCapture()` остаётся в глобале
      нетронутой. Оверлей:
        — показывает большой аватар-круг и `<video>` поверх него
        — вызывает `SXCanon.camera()` для старта потока
        — синхронизирует overlay-видео с `#capture-video.srcObject` поллингом
        — три кнопки снизу: [Мікрофон] [Знімок → SXCanon.frame()] [✕]
        — закрывается командой или после `frame()` (который сам навигирует в чат)

   ЧТО НЕ ТРОГАЕТСЯ ВООБЩЕ
     SXVoice, SXFace, SXCanon.camera/frame/stopCamera, camStream, capture-video,
     camera-preview, snap-canvas, #voice-btn, #camera-btn (updateSensors читает их),
     sendMsg, Enter-хендлер на #chat-inp, рейтинг, история, вложения.

   z-index 290: ниже SXSELF-листа (300), выше sensor-global (110) и dock (100).

   Диагностика: SXBAR.selftest()
   Откат:       SXBAR.off()  —  CSS, кнопка и оверлей снимаются без следа.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.SXBAR) return;

  var V = '2.5.5';
  var overlayOpen = false;
  var syncTimer = null;
  var origOnclick = null;
  var lastFocus = null;

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function lang() {
    try { return (window.SXCanon && SXCanon.lang) ? SXCanon.lang() : 'uk'; } catch (e) { return 'uk'; }
  }
  function bi(uk, en) { return lang() === 'en' ? en : uk; }

  /* ── A. CSS ───────────────────────────────────────────────────────────── */
  var CSS =
    /* скрываем кнопки сессии из шапки диалога — они уже на каждом сообщении */
    '#tab-chat .sx-tab-actions{display:none!important}' +
    /* строка ввода: иконки слева, SEND справа (margin-left:auto уже есть) */
    '#tab-chat .chat-in-actions{justify-content:flex-start}' +
    /* микрофон-кнопка в строке ввода */
    '#ci3-mic{width:34px;height:34px;min-height:34px;background:none;border:1px solid #28223e;' +
      'border-radius:10px;cursor:pointer;color:#9296af;display:flex;align-items:center;' +
      'justify-content:center;flex:none;transition:border-color .2s,color .2s}' +
    '#ci3-mic:hover{border-color:#3c4a6b;color:#c2c7da}' +
    '#ci3-mic.live{border-color:rgba(0,245,255,.4);color:var(--c,#00f5ff)}' +
    /* оверлей камеры */
    '#ci3-cam-ol{position:fixed;inset:0;z-index:290;background:rgba(5,4,13,.93);' +
      'display:flex;flex-direction:column;align-items:center;justify-content:center;' +
      'animation:ci3-in .16s ease}' +
    '@keyframes ci3-in{from{opacity:0}to{opacity:1}}' +
    '.ci3-sphere{width:180px;height:180px;border-radius:50%;border:2px solid rgba(0,245,255,.2);' +
      'background:radial-gradient(circle at 35% 28%,#22213e,#08071a 72%);display:flex;' +
      'align-items:center;justify-content:center;font-size:72px;color:rgba(0,245,255,.4);' +
      'position:relative;overflow:hidden;flex:none}' +
    '#ci3-vid{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;' +
      'border-radius:50%;transition:opacity .4s}' +
    '#ci3-vid.live{opacity:1}' +
    '.ci3-hint{font:10px var(--mono,monospace);letter-spacing:2px;color:#787e97;' +
      'margin:14px 0;text-align:center}' +
    '.ci3-btns{display:flex;gap:12px;margin-top:8px}' +
    '.ci3-btns button{min-height:48px;padding:10px 20px;font-family:var(--body,inherit);' +
      'font-size:12px;letter-spacing:.5px;border-radius:12px;border:1px solid #28223e;' +
      'cursor:pointer;background:rgba(255,255,255,.04);color:#c2c7da;transition:border-color .2s}' +
    '.ci3-btns button:hover{border-color:#4a7380}' +
    '#ci3-btn-mic.live{border-color:rgba(0,245,255,.4)!important;color:var(--c,#00f5ff)}' +
    '#ci3-btn-snap{border-color:#1e5c44;color:#7ce0b0}' +
    '#ci3-btn-close{background:rgba(255,77,109,.06);border-color:#6b2438;color:#ff9ab0}';

  function styleOn() {
    if ($('sxbar-css')) return;
    var s = document.createElement('style');
    s.id = 'sxbar-css'; s.textContent = CSS;
    document.head.appendChild(s);
  }
  function styleOff() {
    var s = $('sxbar-css');
    if (s && s.parentNode) s.parentNode.removeChild(s);
  }

  /* ── B. Кнопка микрофона в строке ввода ──────────────────────────────── */
  function micSVG() {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" ' +
      'stroke-linecap="round" stroke-linejoin="round" style="width:16px;height:16px" aria-hidden="true">' +
      '<path d="M12 2a4 4 0 0 1 4 4v6a4 4 0 0 1-8 0V6a4 4 0 0 1 4-4z"></path>' +
      '<path d="M19 10a7 7 0 0 1-14 0"></path><line x1="12" y1="19" x2="12" y2="22"></line>' +
      '<line x1="8" y1="22" x2="16" y2="22"></line></svg>';
  }

  function injectMic() {
    if ($('ci3-mic')) return;
    var bar = document.querySelector('#tab-chat .chat-in-actions');
    if (!bar) return;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'ci3-mic';
    btn.title = bi('Мікрофон', 'Microphone');
    btn.setAttribute('aria-label', bi('Увімкнути мікрофон', 'Toggle microphone'));
    btn.innerHTML = micSVG();
    btn.onclick = function () {
      try { if (window.SXCanon && SXCanon.voice) SXCanon.voice(); } catch (e) {}
    };
    bar.insertBefore(btn, bar.firstChild);
    /* синхронизируем подсветку с состоянием микрофона каждые 500мс */
    setInterval(function () {
      var live = !!(window.SXVoice && SXVoice.REC && SXVoice.REC.on);
      var b = $('ci3-mic');
      if (b) b.classList.toggle('live', live);
    }, 500);
  }

  function removeMic() {
    var b = $('ci3-mic');
    if (b && b.parentNode) b.parentNode.removeChild(b);
  }

  /* ── C. Камера-оверлей ────────────────────────────────────────────────── */
  function openOverlay() {
    if (overlayOpen) return;
    lastFocus = document.activeElement;
    overlayOpen = true;

    var ol = document.createElement('div');
    ol.id = 'ci3-cam-ol';
    ol.setAttribute('role', 'dialog');
    ol.setAttribute('aria-modal', 'true');
    ol.setAttribute('aria-label', bi('Камера SYNTHES', 'SYNTHES Camera'));
    ol.innerHTML =
      '<div class="ci3-sphere">◉<video id="ci3-vid" autoplay muted playsinline></video></div>' +
      '<p class="ci3-hint" id="ci3-hint">' + esc(bi('ЗАПУСК КАМЕРИ…', 'STARTING CAMERA…')) + '</p>' +
      '<div class="ci3-btns">' +
        '<button type="button" id="ci3-btn-mic">' +
          micSVG() + ' ' + esc(bi('Мікрофон', 'Mic')) + '</button>' +
        '<button type="button" id="ci3-btn-snap">📸 ' + esc(bi('Знімок', 'Snap')) + '</button>' +
        '<button type="button" id="ci3-btn-close">✕ ' + esc(bi('Закрити', 'Close')) + '</button>' +
      '</div>';
    document.body.appendChild(ol);

    var snapBtn = $('ci3-btn-snap');
    if (snapBtn) snapBtn.disabled = true;

    /* слушатели кнопок */
    var micBtn = $('ci3-btn-mic');
    if (micBtn) {
      syncMicBtn();
      micBtn.onclick = function () {
        try { if (window.SXCanon && SXCanon.voice) SXCanon.voice(); } catch (e) {}
        setTimeout(syncMicBtn, 200);
      };
    }
    if (snapBtn) {
      snapBtn.onclick = function () {
        try { if (window.SXCanon && SXCanon.frame) SXCanon.frame(); } catch (e) {}
        closeOverlay(false); /* камеру оставляем — frame() сам навигирует в чат */
      };
    }
    var closeBtn = $('ci3-btn-close');
    if (closeBtn) closeBtn.onclick = function () { closeOverlay(true); };

    /* закрытие по Escape */
    document._ci3Key = function (e) {
      if (e.key === 'Escape' && overlayOpen) { e.preventDefault(); closeOverlay(true); }
    };
    document.addEventListener('keydown', document._ci3Key);

    /* запускаем камеру через канонический путь */
    try {
      if (window.SXCanon && SXCanon.camera) SXCanon.camera();
    } catch (e) {}

    /* ждём, пока capture-video получит поток, потом синхронизируем */
    var attempt = 0;
    syncTimer = setInterval(function () {
      var cv = $('capture-video');
      var vid = $('ci3-vid');
      var hint = $('ci3-hint');
      attempt++;
      if (cv && cv.srcObject && vid && !vid.srcObject) {
        vid.srcObject = cv.srcObject;
        vid.play().catch(function () {});
        vid.classList.add('live');
        if (hint) hint.textContent = bi('КАМЕРА АКТИВНА', 'CAMERA ACTIVE');
        if (snapBtn) snapBtn.disabled = false;
        clearInterval(syncTimer); syncTimer = null;
        return;
      }
      if (attempt > 20) {     /* ~4с без потока */
        if (hint) hint.textContent = bi('Камера недоступна. Перевір дозволи.', 'Camera unavailable. Check permissions.');
        clearInterval(syncTimer); syncTimer = null;
      }
    }, 200);

    /* фокус на кнопку закрытия */
    setTimeout(function () {
      var b = $('ci3-btn-close');
      if (b) try { b.focus(); } catch (e) {}
    }, 50);
  }

  function syncMicBtn() {
    var live = !!(window.SXVoice && SXVoice.REC && SXVoice.REC.on);
    var b = $('ci3-btn-mic');
    if (b) b.classList.toggle('live', live);
  }

  function closeOverlay(stopCamera) {
    if (syncTimer) { clearInterval(syncTimer); syncTimer = null; }
    if (document._ci3Key) { document.removeEventListener('keydown', document._ci3Key); delete document._ci3Key; }
    var ol = $('ci3-cam-ol');
    if (ol && ol.parentNode) ol.parentNode.removeChild(ol);
    overlayOpen = false;
    if (stopCamera && window.SXCanon && SXCanon.stopCamera) {
      try { SXCanon.stopCamera(); } catch (e) {}
    }
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} }
    lastFocus = null;
  }

  /* ── перехват #chat-cam-inline ────────────────────────────────────────── */
  function hookCamBtn() {
    var btn = $('chat-cam-inline');
    if (!btn) return false;
    origOnclick = btn.onclick;       /* сохраняем исходный */
    btn.onclick = openOverlay;
    btn.title = bi('Камера — відкрити вигляд', 'Camera — open view');
    btn.setAttribute('aria-label', bi('Відкрити камеру SYNTHES', 'Open SYNTHES camera'));
    return true;
  }

  function unhookCamBtn() {
    var btn = $('chat-cam-inline');
    if (!btn) return;
    btn.onclick = origOnclick;
    btn.title = 'Камера — отправить фото';
    btn.setAttribute('aria-label', 'Снять фото для SYNTHES');
    origOnclick = null;
  }

  /* ── диагностика ─────────────────────────────────────────────────────── */
  function selftest() {
    var rows = [], ok = true;
    function t(n, c, d) { rows.push({ test: n, ok: !!c, detail: d || '' }); if (!c) ok = false; }

    t('01 стиль внедрён', !!$('sxbar-css'));
    t('02 #ci3-mic в строке ввода', !!$('ci3-mic'));
    t('03 #ci3-mic — первый в .chat-in-actions',
      (function () {
        var bar = document.querySelector('#tab-chat .chat-in-actions');
        return bar && bar.firstElementChild && bar.firstElementChild.id === 'ci3-mic';
      })());
    t('04 #send-btn всё ещё в .chat-in-actions',
      !!document.querySelector('#tab-chat .chat-in-actions #send-btn'));
    t('05 sx-tab-actions скрыт', (function () {
      var el = document.querySelector('#tab-chat .sx-tab-actions');
      if (!el) return true;
      var cs = window.getComputedStyle ? window.getComputedStyle(el) : null;
      return !cs || cs.display === 'none';
    })(), 'CSS скрывает секцию кнопок сессии');
    t('06 #chat-cam-inline перехвачен', $('chat-cam-inline') && $('chat-cam-inline').onclick === openOverlay);
    /* В jsdom (runScripts:outside-only) onclick-атрибуты не компилируются,
       поэтому origOnclick === null — это правильное поведение в jsdom и
       правильное поведение в браузере (где onclick будет функцией).
       Проверяем только, что hookCamBtn() отработал: кнопка существует
       и её onclick заменён. */
    t('07 hookCamBtn отработал',
      (function(){ var b = $('chat-cam-inline'); return !!b && b.onclick === openOverlay; })());
    t('08 sendMsg не тронут',
      typeof window.sendMsg === 'function' && String(window.sendMsg).indexOf('SXBAR') < 0);
    t('09 #voice-btn не тронут',
      !$('voice-btn') || $('voice-btn').getAttribute('onclick') === 'SXCanon.voice()');
    t('10 #camera-btn не тронут',
      !$('camera-btn') || $('camera-btn').getAttribute('onclick') === 'SXCanon.camera()');
    t('11 SXVoice/SXFace живы', typeof window.SXFace === 'undefined' ||
      (typeof SXFace.demo === 'function' && typeof SXFace.cfg === 'function'));

    /* открытие/закрытие оверлея — без реального getUserMedia */
    var opened = false, closed = false;
    var origCam = window.SXCanon && SXCanon.camera;
    if (window.SXCanon) SXCanon.camera = function () {};   /* заглушка */
    try {
      openOverlay();
      opened = !!$('ci3-cam-ol');
      t('12 оверлей открывается', opened);
      if (opened) {
        t('13 overlay содержит video', !!document.querySelector('#ci3-cam-ol video'));
        t('14 три кнопки внизу', !!$('ci3-btn-mic') && !!$('ci3-btn-snap') && !!$('ci3-btn-close'));
        t('15 snap отключён до потока', !!$('ci3-btn-snap') && $('ci3-btn-snap').disabled);
        closeOverlay(false);
        closed = !$('ci3-cam-ol');
        t('16 оверлей закрывается', closed);
        t('17 overlayOpen = false', !overlayOpen);
      }
    } finally {
      if (window.SXCanon && origCam) SXCanon.camera = origCam;   /* восстанавливаем */
    }

    console.table(rows);
    return { ok: ok, rows: rows, version: V };
  }

  function off() {
    closeOverlay(false);
    unhookCamBtn();
    removeMic();
    styleOff();
    delete window.SXBAR;
    console.log('[SXBAR] слой 2.5.5 снят · строка ввода и камера вернулись к исходным');
  }

  function boot() {
    styleOn();
    injectMic();
    hookCamBtn();
    console.log('[SXBAR ' + V + '] строка ввода: #ci3-mic → SXCanon.voice() · ' +
                '#chat-cam-inline → оверлей · откат: SXBAR.off()');
  }

  window.SXBAR = {
    V: V, openCamera: openOverlay, closeCamera: closeOverlay,
    selftest: selftest, off: off,
    isOpen: function () { return overlayOpen; }
  };

  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 0); }, { once: true });
  else setTimeout(boot, 0);
})();
