
/* ═══════════════════════════════════════════════════════════════════════════
   SYNTHES ONE · СЛОЙ 2.5.7 «DIALOG SURFACE» — PHASE I-6 · сборка 2.5.3

   Термины (в коде и в интерфейсе не смешиваются):
     ОПЦИИ   — нижний док #nav. Его рисует SXDOCK: home · contract · lab ·
               space · system. Архитектура и назначение опций не меняются.
     ФУНКЦИИ — верхний #subnav внутри выбранной опции: SXDOCK.PAGES[page].

   ЧТО ДЕЛАЕТ СЛОЙ
   1. ДИАЛОГ. Панель голосового канала (#voice-host → #sxv-panel: журнал
      записей, медиа-ввод) переезжает в System → «Голос і аватар», к
      настройкам голоса. Модуль sintez-voice-media-v230 не изменён ни в
      одной строке: он сам находит #voice-host, где бы тот ни стоял.
      Кнопка 🎤 (#ci3-mic, слой SXBAR) ОСТАЁТСЯ в строке ввода Диалога:
      запись голоса стартует прямо оттуда (SXCanon.voice → pttToggle),
      расшифровка уходит в чат как обычное сообщение, а сама запись
      ложится в журнал в System. Пока идёт запись, кнопка красная и
      пульсирует; пока идёт расшифровка — с бегущим кольцом. Ошибки
      записи (нет доступа к микрофону и т. п.), которые модуль пишет в
      панель System, дублируются короткой строкой над полем ввода.
      Кнопка камеры (#chat-cam-inline) скрыта: камера есть в меню «+».
      На телефоне Диалог занимает всю высоту между верхней навигацией и
      доком: прокручивается история, страница — нет.
   2. СТРОКА ВВОДА: [ + ] [ поле ] [ 🎤 ] [ ➤ ]. «+» открывает меню вложений:
      файл · изображение · аудио/музыка · камера. Файлы читает существующий
      конвейер SXVoice.ingest через window.handleChatAttach — второго
      разборщика нет. Статус у каждого файла берётся из результата разбора:
      что реально уйдёт в модель, а что нет и почему. Загрузки на сервер нет
      и не изображается.
   3. СВАЙПЫ (только касание). Влево — следующая ФУНКЦИЯ, вправо —
      предыдущая, внутри текущей ОПЦИИ, без закольцовывания. Переключение
      идёт через SXDOCK.open(page, view) — тот же путь, что тап по #subnav,
      поэтому верхняя навигация подсвечивается сама. Порог: 18% ширины
      экрана (не меньше 64 px) или быстрый жест от 44 px; движение должно
      быть явно горизонтальным. Не считаются жесты: в полях ввода, в
      горизонтально прокручиваемых блоках (код, таблицы, #subnav), в 20 px
      у краёв экрана (системный жест «назад»), при выделении текста.
      Док свайпом не переключается.
   4. ДОК ОПЦИЙ — только CSS: размеры, активное состояние (плашка под
      иконкой), отступы, одинаковые иконки и подписи.
   5. #subnav на телефоне — одна прокручиваемая строка; активная ФУНКЦИЯ
      сама доезжает в зону видимости.

   ИСПРАВЛЕНИЕ
     SXCanon.frame() («Кадр у діалог») передаёт в handleChatAttach массив
     File, а модуль голоса ждёт событие input — кадр не прикреплялся, но
     интерфейс писал «Кадр додано». Адаптер принимает File[] / FileList и
     отдаёт их тому же конвейеру. Вызовы с событием проходят как раньше.

   ЧЕГО СЛОЙ НЕ ДЕЛАЕТ
     Не пишет в localStorage, IndexedDB, chatHistory, Memory, SXTASK, SXEVT.
     Не трогает sendMsg, LLMHub, SXROUTE и провайдеров (Ollama local — тот
     же, что был: PROV_DEFS → LLMHub.chain() → SXROUTE.decide()).

   Диагностика: SXDLG.selftest()  (входит в SYNTHES())
   Откат:       SXDLG.off()  или удалить этот <script> целиком.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.SXDLG) return;

  var V = '2.5.7';
  var d = document, root = d.documentElement;
  var LIMIT = 120 * 1024 * 1024;   /* тот же предел, что у модуля голоса */
  var EDGE = 20;                   /* зона системного жеста «назад» */

  function $(id) { return d.getElementById(id); }
  function lang() {
    try { return (window.SXCanon && SXCanon.lang) ? SXCanon.lang() : 'uk'; } catch (e) { return 'uk'; }
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function uid() { return 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function mq(q) { try { return window.matchMedia(q); } catch (e) { return { matches: false }; } }
  var MQ = mq('(max-width: 700px), (pointer: coarse) and (max-height: 540px)');
  var RM = mq('(prefers-reduced-motion: reduce)');
  var TOUCH = ('ontouchstart' in window) || (navigator.maxTouchPoints || 0) > 0;

  /* ── тексты интерфейса: [uk, en] ─────────────────────────────────────── */
  var TX = {
    plus:      ['Додати вкладення', 'Add attachment'],
    send:      ['Надіслати', 'Send'],
    file:      ['Файл', 'File'],
    fileSub:   ['PDF, Word, Excel, PowerPoint, текст і код — модель отримає текст',
                'PDF, Word, Excel, PowerPoint, text and code — the model gets the text'],
    image:     ['Зображення', 'Image'],
    imageSub:  ['Галерея або камера телефону — потрібна модель, яка бачить зображення',
                'Gallery or phone camera — needs a model that accepts images'],
    audio:     ['Аудіо або музика', 'Audio or music'],
    audioYes:  ['Модель отримає розшифровку тексту, а не сам звук',
                'The model gets a text transcript, not the sound'],
    audioNo:   ['Передача не підключена: для розшифровки потрібен ключ Groq або OpenAI',
                'Not connected: transcription needs a Groq or OpenAI key'],
    camera:    ['Камера', 'Camera'],
    cameraSub: ['Кадр з камери одразу у вкладення', 'A camera frame straight into the attachments'],
    remove:    ['Прибрати', 'Remove'],
    reading:   ['читаю файл…', 'reading the file…'],
    transcr:   ['розшифровую…', 'transcribing…'],
    okImage:   ['до моделі: зображення', 'to the model: image'],
    okFrames:  ['до моделі: кадри ({n})', 'to the model: frames ({n})'],
    okVideo:   ['до моделі: кадри ({n}), без звуку', 'to the model: frames ({n}), no sound'],
    okText:    ['до моделі: текст', 'to the model: text'],
    okPdfBoth: ['до моделі: текст і сторінки ({n})', 'to the model: text and pages ({n})'],
    okPages:   ['до моделі: сторінки як зображення ({n})', 'to the model: pages as images ({n})'],
    okAudio:   ['до моделі: розшифровка, не звук', 'to the model: transcript, not the sound'],
    noKey:     ['не передається: для розшифровки потрібен ключ Groq або OpenAI',
                'not sent: transcription needs a Groq or OpenAI key'],
    noStt:     ['не передається: розшифровка не вдалася', 'not sent: transcription failed'],
    noCodec:   ['не передається: браузер не читає цей відеокодек',
                'not sent: the browser cannot read this video codec'],
    noType:    ['не передається: цей тип не підключено, модель побачить лише назву',
                'not sent: this type is not connected, the model only sees the name'],
    noRead:    ['не передається: вміст не прочитано', 'not sent: the content could not be read'],
    noModule:  ['не передається: модуль читання файлів не завантажився',
                'not sent: the file reader module did not load'],
    noBig:     ['не прийнято: файл більший за 120 МБ', 'not accepted: the file is larger than 120 MB'],
    noSkip:    ['не прийнято: файл не вдалося прочитати', 'not accepted: the file could not be read'],
    noErr:     ['не передається: помилка читання', 'not sent: read error'],
    mic:       ['Мікрофон', 'Microphone'],
    micStop:   ['Зупинити запис і надіслати', 'Stop recording and send'],
    micRec:    ['● Іде запис…', '● Recording…'],
    micBusy:   ['Розшифровую…', 'Transcribing…'],
    micDenied: ['Немає доступу до мікрофона. Дозвольте його для цього сайту в налаштуваннях браузера.',
                'No microphone access. Allow it for this site in the browser settings.'],
    micNone:   ['Мікрофон на цьому пристрої не знайдено.', 'No microphone found on this device.']
  };
  function T(k, n) {
    var v = TX[k];
    var s = v ? v[lang() === 'en' ? 1 : 0] : k;
    return n == null ? s : s.replace('{n}', String(n));
  }

  var HINT_UK = 'Тут журнал голосових записів, медіа-ввід і налаштування голосу. Записати голос можна й у Діалозі — кнопка мікрофона в рядку вводу. Налаштування зберігаються в цьому браузері та діють одразу.';
  var HINT_EN = 'The voice-note journal, media input and voice settings live here. You can also record in Dialogue — use the microphone button in the input row. Settings are stored in this browser and apply instantly.';
  var LEAD_RU = 'Переключатели сохраняются в этом браузере и действуют сразу. Журнал голосовых записей и медиа-ввод — в панели выше. Записывать голос можно и в Диалоге: кнопка микрофона стоит в строке ввода; быстрый старт есть и в Лобі — «Говорити».';

  /* ── иконки: один набор, 24×24, линия ─────────────────────────────────── */
  function ic(p, w) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (w || 1.7) +
      '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + p + '</svg>';
  }
  var I = {
    plus:   ic('<path d="M12 5v14M5 12h14"></path>', 2),
    send:   ic('<path d="M5 12h13"></path><path d="M12.5 6l6 6-6 6"></path>', 2.1),
    x:      ic('<path d="M7 7l10 10M17 7L7 17"></path>', 1.9),
    file:   ic('<path d="M7 3h7l5 5v13H7z"></path><path d="M14 3v5h5"></path><path d="M10 13h6M10 17h4"></path>'),
    image:  ic('<rect x="3" y="4.5" width="18" height="15" rx="3"></rect><circle cx="9" cy="10" r="1.8"></circle><path d="M20.5 16l-5-5L7 19.5"></path>'),
    audio:  ic('<path d="M9 17.5V6l10-2v11.5"></path><circle cx="6.5" cy="17.5" r="2.5"></circle><circle cx="16.5" cy="15.5" r="2.5"></circle>'),
    video:  ic('<rect x="3" y="6" width="13" height="12" rx="2.5"></rect><path d="M16 10.5l5-3v9l-5-3"></path>'),
    camera: ic('<path d="M4 8.5h3.2L9 6h6l1.8 2.5H20V19H4z"></path><circle cx="12" cy="13.5" r="3.3"></circle>')
  };
  function kindIcon(k) {
    return (k === 'image' || k === 'anim') ? I.image : k === 'audio' ? I.audio : k === 'video' ? I.video : I.file;
  }

  /* ── CSS ─────────────────────────────────────────────────────────────── */
  var CSS = [
    /* 1. строка ввода: [+][поле][➤] — на всех ширинах */
    'html.sxd #tab-chat .chat-in{flex-direction:row;align-items:flex-end;gap:8px;position:relative;margin-top:8px}',
    'html.sxd #tab-chat .chat-in>#chat-inp{flex:1 1 auto;width:auto;min-width:0;height:44px;min-height:44px!important;' +
      'max-height:none;padding:9px 15px;border-radius:22px;line-height:1.5!important;font-size:16px!important;' +
      'overflow-y:hidden;overscroll-behavior:contain}',
    'html.sxd #tab-chat .chat-in-actions{flex:none;gap:0;margin:0;justify-content:flex-end}',
    'html.sxd #tab-chat #chat-cam-inline{display:none!important}',
    /* 🎤 остаётся в строке: тот же размер и вид, что у «+» */
    'html.sxd #tab-chat .chat-in-actions #ci3-mic{width:44px;height:44px;min-height:44px;flex:none;margin:0 6px 0 0;padding:0;' +
      'border-radius:22px;display:grid;place-items:center;cursor:pointer;position:relative;' +
      'border:1px solid color-mix(in srgb,var(--c) 30%,transparent);background:color-mix(in srgb,var(--c) 7%,transparent);' +
      'color:var(--c);transition:background-color .18s ease,color .18s ease,border-color .18s ease,transform .12s ease}',
    'html.sxd #tab-chat #ci3-mic svg{width:21px;height:21px}',
    'html.sxd #tab-chat #ci3-mic:hover{color:var(--c);border-color:color-mix(in srgb,var(--c) 30%,transparent)}',
    'html.sxd #tab-chat #ci3-mic:active{transform:scale(.93)}',
    'html.sxd #tab-chat #ci3-mic.sxd-rec{background:var(--r);border-color:var(--r);color:#fff;animation:sxd-rec 1.3s ease-out infinite}',
    'html.sxd #tab-chat #ci3-mic.sxd-rec svg{display:none}',
    'html.sxd #tab-chat #ci3-mic.sxd-rec::before{content:"";width:14px;height:14px;border-radius:3px;background:#fff}',
    'html.sxd #tab-chat #ci3-mic.sxd-busy{cursor:progress}',
    'html.sxd #tab-chat #ci3-mic.sxd-busy::after{content:"";position:absolute;inset:-1px;border-radius:50%;' +
      'border:2px solid color-mix(in srgb,var(--c) 22%,transparent);border-top-color:var(--c);animation:sxd-rot .8s linear infinite}',
    '@keyframes sxd-rec{0%{box-shadow:0 0 0 0 color-mix(in srgb,var(--r) 55%,transparent)}100%{box-shadow:0 0 0 12px transparent}}',
    '@media(prefers-reduced-motion:reduce){html.sxd #tab-chat #ci3-mic.sxd-rec{animation:none}}',
    /* короткая строка с ошибкой записи над полем ввода */
    '#sxd-note{flex:none;margin:8px 0 0;padding:8px 12px;border-radius:14px;font:12px/1.4 var(--body);cursor:pointer;' +
      'color:var(--y);background:color-mix(in srgb,var(--y) 9%,transparent);border:1px solid color-mix(in srgb,var(--y) 40%,transparent)}',
    '#sxd-note[hidden]{display:none}',
    'html.sxd #tab-chat .chat-in-actions #send-btn{width:44px;height:44px;min-height:44px!important;padding:0!important;' +
      'margin:0;border-radius:22px;clip-path:none;border:1px solid var(--c);background:var(--c);color:var(--bg);' +
      'display:grid;place-items:center;font-size:0;letter-spacing:0;box-shadow:none;' +
      'transition:background-color .18s ease,color .18s ease,border-color .18s ease,transform .12s ease}',
    'html.sxd #tab-chat #send-btn svg{width:20px;height:20px}',
    'html.sxd #tab-chat #send-btn:active{transform:scale(.93)}',
    'html.sxd #tab-chat .chat-in.sxd-empty #send-btn{background:transparent;color:var(--c);' +
      'border-color:color-mix(in srgb,var(--c) 32%,transparent)}',
    'html.sxd #tab-chat #send-btn:disabled{opacity:.45}',
    '#sxd-plus{width:44px;height:44px;flex:none;border-radius:22px;display:grid;place-items:center;cursor:pointer;' +
      'border:1px solid color-mix(in srgb,var(--c) 30%,transparent);background:color-mix(in srgb,var(--c) 7%,transparent);' +
      'color:var(--c);padding:0;transition:background-color .18s ease,transform .12s ease}',
    '#sxd-plus svg{width:21px;height:21px;transition:transform .2s ease}',
    '#sxd-plus[aria-expanded="true"]{background:color-mix(in srgb,var(--c) 16%,transparent)}',
    '#sxd-plus[aria-expanded="true"] svg{transform:rotate(45deg)}',
    '#sxd-plus:active{transform:scale(.93)}',

    /* меню «+» */
    '#sxd-menu{position:absolute;left:0;bottom:calc(100% + 8px);z-index:60;width:min(340px,calc(100vw - 20px));' +
      'padding:6px;display:grid;gap:2px;border-radius:18px;background:var(--bg1,#0d0b1e);' +
      'border:1px solid color-mix(in srgb,var(--c) 20%,transparent);box-shadow:0 14px 40px rgba(0,0,0,.55)}',
    '.sxd-mi{display:grid;grid-template-columns:38px minmax(0,1fr);gap:12px;align-items:center;width:100%;' +
      'min-height:56px;padding:8px 10px;border:0;border-radius:13px;background:none;color:var(--txt);' +
      'text-align:left;cursor:pointer;font:inherit}',
    '.sxd-mi:hover,.sxd-mi:focus-visible{background:color-mix(in srgb,var(--c) 9%,transparent)}',
    '.sxd-mi i{width:38px;height:38px;border-radius:11px;display:grid;place-items:center;font-style:normal;' +
      'background:color-mix(in srgb,var(--c) 11%,transparent);color:var(--c)}',
    '.sxd-mi i svg{width:20px;height:20px}',
    '.sxd-mi b{display:block;font:600 14.5px/1.3 var(--body);color:var(--txt)}',
    '.sxd-mi small{display:block;margin-top:2px;font:12px/1.4 var(--body);color:color-mix(in srgb,var(--txt) 62%,transparent)}',
    '.sxd-mi small.no{color:var(--y)}',

    /* лоток вложений над строкой ввода */
    '#sxd-tray{display:flex;gap:8px;flex:none;overflow-x:auto;padding:8px 0 0;scrollbar-width:none;overscroll-behavior-x:contain}',
    '#sxd-tray::-webkit-scrollbar{display:none}',
    '#sxd-tray.sxd-more{-webkit-mask-image:linear-gradient(90deg,#000 calc(100% - 28px),transparent);' +
      'mask-image:linear-gradient(90deg,#000 calc(100% - 28px),transparent)}',
    '.sxd-chip{flex:none;display:grid;grid-template-columns:34px minmax(0,1fr) 30px;gap:8px;align-items:center;' +
      'min-width:170px;max-width:min(272px,78vw);padding:6px 4px 6px 6px;border-radius:14px;' +
      'background:var(--bg1,#0d0b1e);border:1px solid color-mix(in srgb,var(--c) 18%,transparent)}',
    '.sxd-th{width:34px;height:34px;border-radius:9px;overflow:hidden;display:grid;place-items:center;' +
      'background:color-mix(in srgb,var(--c) 10%,transparent);color:var(--c)}',
    '.sxd-th svg{width:18px;height:18px}.sxd-th img{width:100%;height:100%;object-fit:cover;display:block}',
    '.sxd-tx{min-width:0}',
    '.sxd-tx b{display:block;font:600 12.5px/1.3 var(--body);color:var(--txt);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.sxd-tx small{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;' +
      'margin-top:1px;font:11px/1.35 var(--body);color:var(--c)}',
    '.sxd-chip.no{border-color:color-mix(in srgb,var(--y) 45%,transparent)}',
    '.sxd-chip.no small{color:var(--y)}',
    '.sxd-chip.wait small{color:color-mix(in srgb,var(--txt) 60%,transparent)}',
    '.sxd-x{width:30px;height:30px;padding:0;border:0;border-radius:9px;background:none;cursor:pointer;' +
      'display:grid;place-items:center;color:color-mix(in srgb,var(--txt) 55%,transparent)}',
    '.sxd-x svg{width:16px;height:16px}.sxd-x:hover{background:color-mix(in srgb,var(--r) 14%,transparent);color:var(--r)}',
    '.sxd-spin{width:16px;height:16px;justify-self:center;border-radius:50%;' +
      'border:2px solid color-mix(in srgb,var(--c) 22%,transparent);border-top-color:var(--c);animation:sxd-rot .8s linear infinite}',
    '@keyframes sxd-rot{to{transform:rotate(360deg)}}',
    'html.sxd #tab-chat.sxd-drop{outline:2px dashed color-mix(in srgb,var(--c) 60%,transparent);outline-offset:-6px}',

    /* 2. голосовой канал в System → «Голос і аватар»: ссылка сама на себя не нужна */
    'html.sxd #view-voice .sxv-cfg-link{display:none}',

    /* 3. док ОПЦИЙ — все ширины */
    'html.sxd .canon-dock{border-top-color:color-mix(in srgb,var(--c) 10%,#1d1930)}',
    'html.sxd .canon-dock button{border:0!important;background:none!important;border-radius:0;gap:3px;min-height:0;' +
      'padding:2px 0 0;color:#8f94ad;font:500 10.5px/1.2 var(--body);letter-spacing:.1px;-webkit-tap-highlight-color:transparent}',
    'html.sxd .canon-dock button svg{width:58px;height:30px;flex:none;padding:5px 18px;border-radius:15px;' +
      'stroke-width:1.7;transition:background-color .2s ease,transform .12s ease}',
    'html.sxd .canon-dock button>span{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    'html.sxd .canon-dock button:hover svg{background:color-mix(in srgb,var(--c) 7%,transparent)}',
    'html.sxd .canon-dock button:active svg{transform:scale(.93)}',
    'html.sxd .canon-dock button[aria-current=page]{color:var(--c)}',
    'html.sxd .canon-dock button[aria-current=page] svg{background:color-mix(in srgb,var(--c) 17%,transparent)}',
    'html.sxd .canon-dock button[aria-current=page]>span{font-weight:650}',
    'html.sxd[data-theme=paper] .canon-dock button{color:#5c5878}',
    'html.sxd[data-theme=paper] .canon-dock button[aria-current=page]{color:var(--c)}',

    /* 4. телефон: компактный док и ФУНКЦИИ одной строкой */
    'html.sxd.sxd-m{--dock:62px}',
    'html.sxd.sxd-m .canon-dock{padding-top:5px;padding-bottom:calc(5px + env(safe-area-inset-bottom))}',
    'html.sxd.sxd-m .subnav{flex-wrap:nowrap;overflow-x:auto;overflow-y:hidden;scrollbar-width:none;' +
      'overscroll-behavior-x:contain;gap:6px;padding:6px 0 8px;margin-bottom:2px;' +
      '-webkit-mask-image:linear-gradient(90deg,#000 calc(100% - 20px),transparent);' +
      'mask-image:linear-gradient(90deg,#000 calc(100% - 20px),transparent)}',
    'html.sxd.sxd-m .subnav::-webkit-scrollbar{display:none}',
    'html.sxd.sxd-m .subnav button{flex:none;min-height:40px;padding:8px 14px;white-space:nowrap}',
    'html.sxd.sxd-m .subnav button:last-child{margin-right:20px}',

    /* 5. телефон + Диалог: чат на всю высоту, страница не прокручивается */
    'html.sxd.sxd-m.sxd-chat .app{padding:6px 8px 0}',
    'html.sxd.sxd-m.sxd-chat .view-heading,html.sxd.sxd-m.sxd-chat footer{display:none}',
    'html.sxd.sxd-m.sxd-chat #tab-chat{display:flex;flex-direction:column;height:var(--sxd-h,auto);' +
      'padding:0!important;border:0;border-radius:0;background:none;overflow:visible}',
    'html.sxd.sxd-m.sxd-chat #tab-chat::before{display:none}',
    'html.sxd.sxd-m.sxd-chat #tab-chat .sxd-ttlrow{display:none!important}',
    'html.sxd.sxd-m.sxd-chat #tab-chat .trace{flex:none;flex-wrap:nowrap;white-space:nowrap;overflow-x:auto;' +
      'scrollbar-width:none;gap:12px;padding:0 4px 6px;font-size:10.5px;letter-spacing:.2px}',
    'html.sxd.sxd-m.sxd-chat #tab-chat .trace::-webkit-scrollbar{display:none}',
    '@media (max-height:540px){html.sxd.sxd-m.sxd-chat #tab-chat .trace{display:none}}',
    'html.sxd.sxd-m.sxd-chat #tab-chat .chat-wrap{flex:1 1 auto;height:auto!important;min-height:0!important}',
    'html.sxd.sxd-m.sxd-chat #tab-chat #chat-msgs{padding:2px 2px 6px}',
    'html.sxd.sxd-m.sxd-chat #tab-chat .chat-in{margin-top:6px;padding-bottom:8px}',
    /* индикатор «камера / мікрофон активні» не должен закрывать строку ввода */
    'html.sxd.sxd-m.sxd-chat .sensor-global{top:calc(var(--sxd-t,124px) + 4px);bottom:auto}',
    /* клавиатура открыта: док уходит, строка ввода садится прямо над клавиатурой */
    'html.sxd.sxd-kb.sxd-chat .canon-dock{display:none}',
    'html.sxd.sxd-kb.sxd-chat body{padding-bottom:0}',

    /* ПК: строка ввода в пределах экрана */
    'html.sxd.sxd-chat:not(.sxd-m) #tab-chat .chat-wrap{height:var(--sxd-wh,calc(100vh - var(--head) - var(--dock) - 150px))!important;min-height:360px}',

    /* 6. касание: вертикаль отдаём браузеру, горизонталь — свайпу */
    'html.sxd.sxd-touch .app,html.sxd.sxd-touch #chat-msgs{touch-action:pan-y pinch-zoom}',

    /* светлая тема */
    'html.sxd[data-theme=paper] #sxd-menu{background:#fff;box-shadow:0 14px 40px rgba(20,16,40,.18)}',
    'html.sxd[data-theme=paper] .sxd-chip{background:#fff}',
    'html.sxd[data-theme=paper] .sxd-mi small.no,html.sxd[data-theme=paper] .sxd-chip.no small{color:#9a5b00}',
    'html.sxd[data-theme=paper] #tab-chat .chat-in-actions #send-btn{color:#fff}',
    'html.sxd[data-theme=paper] #tab-chat .chat-in.sxd-empty #send-btn{color:var(--c)}',
    /* светлая тема: подписи строки состояния и подсказка поля были белыми на белом */
    'html.sxd[data-theme=paper] #tab-chat .trace{color:#5c5878!important}',
    'html.sxd[data-theme=paper] #tab-chat #chat-inp::placeholder{color:#8a86a3!important}'
  ].join('\n');

  /* ── состояние слоя ───────────────────────────────────────────────────── */
  var S = {
    on: false, timers: [], obs: [], ls: [],
    moved: null, hint: null, lead: null, ttlRow: null,
    send: null, wrapped: null,
    pending: [], failed: [], sig: '', lastVal: null,
    menu: false, base: 0, baseW: 0, kb: false,
    mic: '', micEl: null, micOrig: null, ph: null, noteSrc: '', noteT: 0
  };
  function on(t, ty, fn, o) { if (!t) return; t.addEventListener(ty, fn, o); S.ls.push([t, ty, fn, o]); }

  function styleOn() {
    if ($('sxdlg-css')) return;
    var s = d.createElement('style');
    s.id = 'sxdlg-css'; s.textContent = CSS;
    d.head.appendChild(s);
  }
  function styleOff() { var s = $('sxdlg-css'); if (s && s.parentNode) s.parentNode.removeChild(s); }

  /* ── хранилище вложений основного скрипта (var chatAttachments) ─────── */
  function store() {
    try { return Array.isArray(chatAttachments) ? chatAttachments : null; } catch (e) { return null; }
  }
  function voiceReady() {
    return !!($('sxv-panel') && window.SXVoice && typeof SXVoice.ingest === 'function');
  }
  function baseAttach() {
    var f = window.handleChatAttach;
    if (typeof f !== 'function') return null;
    if (f.__sxdlg) f = f.__sxdlgOrig;
    return (typeof f === 'function' && voiceReady()) ? f : null;
  }
  function hasSTT() {
    try {
      var st = (window.LLMHub && LLMHub.state) ? LLMHub.state() : {};
      return ['groq', 'openai'].some(function (id) { return st[id] && st[id].on && st[id].key; });
    } catch (e) { return false; }
  }
  function guessKind(f) {
    var t = String((f && f.type) || '').toLowerCase(), n = String((f && f.name) || '').toLowerCase();
    if (t === 'image/gif' || /\.(gif|apng)$/.test(n)) return 'anim';
    if (t.indexOf('image/') === 0) return 'image';
    if (t.indexOf('video/') === 0 || /\.(mp4|webm|mov|m4v|avi|mkv)$/.test(n)) return 'video';
    if (t.indexOf('audio/') === 0 || /\.(mp3|wav|ogg|oga|m4a|aac|flac|opus)$/.test(n)) return 'audio';
    if (t === 'application/pdf' || /\.pdf$/.test(n)) return 'pdf';
    if (/\.(docx|xlsx|xlsm|pptx)$/.test(n)) return 'office';
    return 'file';
  }

  /* ── статус вложения: только из результата разбора ───────────────────── */
  function statusOf(a) {
    var e = a && a.__sxv;
    if (!e) {
      if (a && a.data && /^image\//.test(a.type || '')) return ['ok', T('okImage')];
      if (a && a.text) return ['ok', T('okText')];
      return ['no', T('noRead')];
    }
    var n = (e.images || []).length, txt = !!e.text;
    switch (e.kind) {
      case 'image': return n ? ['ok', T('okImage')] : ['no', T('noRead')];
      case 'anim':  return n ? ['ok', T('okFrames', n)] : ['no', T('noRead')];
      case 'video': return n ? ['ok', T('okVideo', n)] : ['no', T('noCodec')];
      case 'audio': return txt ? ['ok', T('okAudio')] : ['no', hasSTT() ? T('noStt') : T('noKey')];
      case 'pdf':
        if (txt && n) return ['ok', T('okPdfBoth', n)];
        if (txt) return ['ok', T('okText')];
        if (n) return ['ok', T('okPages', n)];
        return ['no', T('noRead')];
      case 'office': case 'text':
        return txt ? ['ok', T('okText')] : ['no', T('noRead')];
      default: return ['no', T('noType')];
    }
  }

  /* ── приём файлов: один конвейер для «+», камеры и перетаскивания ─────── */
  function matched(g) {
    var st = store() || [];
    for (var i = 0; i < st.length; i++) {
      var a = st[i];
      if (g.snap && g.snap.indexOf(a) >= 0) continue;
      if (a && a.name === g.name && (a.size === g.size || a.size == null)) return true;
    }
    return false;
  }
  function attachFiles(list) {
    list = Array.prototype.slice.call(list || []).filter(function (f) { return f && typeof f.size === 'number'; });
    if (!list.length) return Promise.resolve(false);
    var big = list.filter(function (f) { return f.size > LIMIT; });
    var ok = list.filter(function (f) { return f.size <= LIMIT; });
    big.forEach(function (f) { S.failed.push({ id: uid(), name: f.name, size: f.size, kind: guessKind(f), why: 'noBig' }); });
    var fn = baseAttach();
    if (!fn) {
      ok.forEach(function (f) { S.failed.push({ id: uid(), name: f.name, size: f.size, kind: guessKind(f), why: 'noModule' }); });
      render(true);
      return Promise.resolve(false);
    }
    if (!ok.length) { render(true); return Promise.resolve(false); }
    var snap = (store() || []).slice(), stt = hasSTT();
    var group = ok.map(function (f) {
      return { id: uid(), name: f.name, size: f.size, kind: guessKind(f), stt: stt, snap: snap };
    });
    S.pending = S.pending.concat(group);
    render(true);
    var p;
    try { p = Promise.resolve(fn.call(window, { target: { files: ok, value: '' } })); }
    catch (e) { p = Promise.reject(e); }
    function finish(err) {
      S.pending = S.pending.filter(function (x) { return group.indexOf(x) < 0; });
      group.forEach(function (g) {
        if (!matched(g)) S.failed.push({ id: uid(), name: g.name, size: g.size, kind: g.kind, why: err ? 'noErr' : 'noSkip',
                                          detail: err ? String((err && err.message) || err).slice(0, 160) : '' });
      });
      render(true);
      return !err;
    }
    return p.then(function () { return finish(null); }, function (e) { return finish(e || 'error'); });
  }

  /* SXCanon.frame() и старый sxChatCameraCapture() зовут handleChatAttach
     массивом. Модуль голоса ждёт событие — адаптер переводит одно в другое. */
  function fromDataUrl(url, name) {
    var m = /^data:([^;,]+);base64,(.*)$/.exec(String(url || ''));
    if (!m) return null;
    try {
      var bin = atob(m[2]), u = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      return new File([u], name || ('image-' + Date.now() + '.jpg'), { type: m[1] });
    } catch (e) { return null; }
  }
  function toFiles(arg) {
    if (!arg || typeof arg !== 'object' || typeof arg.length !== 'number') return null;
    var out = [];
    for (var i = 0; i < arg.length; i++) {
      var x = arg[i];
      if (typeof Blob !== 'undefined' && x instanceof Blob) {
        out.push((typeof File !== 'undefined' && x instanceof File) ? x
          : new File([x], 'file-' + Date.now(), { type: x.type || 'application/octet-stream' }));
      } else if (x && typeof x.dataUrl === 'string') {
        var f = fromDataUrl(x.dataUrl, x.name);
        if (f) out.push(f);
      }
    }
    return out.length ? out : null;
  }
  function wrapAttach() {
    if (S.wrapped) return true;
    if (!voiceReady()) return false;
    var orig = window.handleChatAttach;
    if (typeof orig !== 'function' || orig.__sxdlg) return false;
    var w = function (arg) {
      if (arg && arg.target && typeof arg.target === 'object' && ('files' in arg.target)) return orig.apply(this, arguments);
      var files = toFiles(arg);
      if (files) return attachFiles(files);
      return orig.apply(this, arguments);
    };
    w.__sxdlg = true; w.__sxdlgOrig = orig;
    window.handleChatAttach = w;
    S.wrapped = w;
    return true;
  }

  /* ── лоток ────────────────────────────────────────────────────────────── */
  function keepBottom(fn) {
    var cm = $('chat-msgs');
    var at = !!(cm && cm.scrollHeight - cm.scrollTop - cm.clientHeight < 48);
    fn();
    if (at && cm) cm.scrollTop = cm.scrollHeight;
  }
  function chip(x) {
    var name, kind, cls, st, thumb = '', btn, title;
    if (x.t === 'store') {
      var a = x.a, e = a.__sxv || null, s = statusOf(a);
      name = a.name || 'file'; kind = e ? e.kind : (/^image\//.test(a.type || '') ? 'image' : 'file');
      cls = s[0]; st = s[1];
      var img = (e && e.images && e.images[0] && e.images[0].data) || (a.data && /^data:image\//.test(a.data) ? a.data : '');
      if (img) thumb = '<img src="' + esc(img) + '" alt="">';
      title = name + ' — ' + st + (e && e.warn ? ' (' + e.warn + ')' : '');
      btn = '<button type="button" class="sxd-x" data-sxd-rm="' + x.i + '" aria-label="' +
        esc(T('remove') + ': ' + name) + '">' + I.x + '</button>';
    } else if (x.t === 'wait') {
      name = x.g.name; kind = x.g.kind; cls = 'wait';
      st = (kind === 'audio' && x.g.stt) ? T('transcr') : T('reading');
      title = name + ' — ' + st;
      btn = '<span class="sxd-spin" aria-hidden="true"></span>';
    } else {
      name = x.g.name; kind = x.g.kind; cls = 'no'; st = T(x.g.why);
      title = name + ' — ' + st + (x.g.detail ? ' (' + x.g.detail + ')' : '');
      btn = '<button type="button" class="sxd-x" data-sxd-rmf="' + esc(x.g.id) + '" aria-label="' +
        esc(T('remove') + ': ' + name) + '">' + I.x + '</button>';
    }
    return '<div class="sxd-chip ' + cls + '" role="listitem" title="' + esc(title) + '">' +
      '<span class="sxd-th" aria-hidden="true">' + (thumb || kindIcon(kind)) + '</span>' +
      '<span class="sxd-tx"><b>' + esc(name) + '</b><small>' + esc(st) + '</small></span>' + btn + '</div>';
  }
  function render(force) {
    var tray = $('sxd-tray');
    if (!tray) return;
    var st = store() || [], items = [];
    st.forEach(function (a, i) { if (a) items.push({ t: 'store', a: a, i: i }); });
    S.pending.forEach(function (g) { if (!matched(g)) items.push({ t: 'wait', g: g }); });
    S.failed.forEach(function (g) { items.push({ t: 'fail', g: g }); });
    var sig = lang() + (hasSTT() ? '1' : '0') + '|' + items.map(function (x) {
      if (x.t !== 'store') return x.t + x.g.id;
      var e = x.a.__sxv;
      return 's' + x.i + x.a.name + ':' + x.a.size + ':' +
        (e ? (e.kind + (e.text ? 't' : '') + (e.images || []).length + (e.warn ? 'w' : '')) : (x.a.data ? 'd' : ''));
    }).join('|');
    if (!force && sig === S.sig) return;
    S.sig = sig;
    keepBottom(function () {
      tray.innerHTML = items.map(chip).join('');
      tray.hidden = !items.length;
    });
    more();
    emptyState();
  }
  function more() {
    var tray = $('sxd-tray');
    if (!tray || tray.hidden) return;
    tray.classList.toggle('sxd-more', tray.scrollWidth - tray.scrollLeft - tray.clientWidth > 6);
  }
  function removeAt(i) {
    var st = store();
    if (!st || !(i >= 0 && i < st.length)) return;
    var a = st[i];
    st.splice(i, 1);
    /* та же карточка в панели голоса (System) — модуль ищет её по имени */
    var box = $('sxv-files');
    if (box && a) {
      var xs = box.querySelectorAll('[data-x]');
      for (var k = 0; k < xs.length; k++) {
        if (xs[k].getAttribute('data-x') === a.name) {
          var card = xs[k].closest('.sxv-f');
          if (card && card.parentNode) card.parentNode.removeChild(card);
          break;
        }
      }
    }
    var row = $('sxv-sendrow');
    if (row) row.style.display = st.length ? 'flex' : 'none';
    render(true);
  }
  function emptyState() {
    var ci = d.querySelector('#tab-chat .chat-in'), ta = $('chat-inp');
    if (!ci || !ta) return;
    var st = store();
    ci.classList.toggle('sxd-empty', !ta.value.trim() && !(st && st.length));
  }

  /* ── меню «+» ─────────────────────────────────────────────────────────── */
  function menuHTML() {
    var key = hasSTT();
    return [
      ['any', I.file, 'file', 'fileSub', ''],
      ['img', I.image, 'image', 'imageSub', ''],
      ['aud', I.audio, 'audio', key ? 'audioYes' : 'audioNo', key ? '' : 'no'],
      ['cam', I.camera, 'camera', 'cameraSub', '']
    ].map(function (m) {
      return '<button type="button" class="sxd-mi" role="menuitem" data-sxd-pick="' + m[0] + '">' +
        '<i>' + m[1] + '</i><span><b>' + esc(T(m[2])) + '</b>' +
        '<small class="' + m[4] + '">' + esc(T(m[3])) + '</small></span></button>';
    }).join('');
  }
  function openMenu(v, focusFirst) {
    var m = $('sxd-menu'), b = $('sxd-plus');
    if (!m || !b) return;
    S.menu = !!v;
    if (v) m.innerHTML = menuHTML();
    m.hidden = !v;
    b.setAttribute('aria-expanded', String(!!v));
    if (v && focusFirst) { var f = m.querySelector('.sxd-mi'); if (f) f.focus(); }
  }
  function pick(kind) {
    openMenu(false);
    if (kind === 'cam') {
      if (window.SXBAR && typeof SXBAR.openCamera === 'function') {
        /* оверлей SXBAR включает камеру через SXCanon.camera(), а это
           переключатель: если камера уже работает (кадр из Лобі), он бы её
           выключил. Гасим поток заранее — оверлей поднимет его заново. */
        try {
          var cv = $('capture-video');
          if (cv && cv.srcObject && window.SXCanon && SXCanon.stopCamera) SXCanon.stopCamera();
        } catch (e) {}
        try { SXBAR.openCamera(); return; } catch (e) {}
      }
      kind = 'cam-native';
    }
    var inp = $(kind === 'cam-native' ? 'sxd-in-cam' : 'sxd-in-' + kind);
    if (inp) inp.click();
  }
  function onPicked(e) {
    var inp = e.target;
    var files = inp && inp.files ? Array.prototype.slice.call(inp.files) : [];
    try { inp.value = ''; } catch (x) {}
    if (files.length) attachFiles(files);
  }

  /* ── разметка строки ввода ────────────────────────────────────────────── */
  function injectRow() {
    var ci = d.querySelector('#tab-chat .chat-in'), ta = $('chat-inp');
    if (!ci || !ta || $('sxd-plus')) return;
    var plus = d.createElement('button');
    plus.type = 'button'; plus.id = 'sxd-plus';
    plus.setAttribute('aria-haspopup', 'menu');
    plus.setAttribute('aria-expanded', 'false');
    plus.setAttribute('aria-controls', 'sxd-menu');
    plus.innerHTML = I.plus;
    ci.insertBefore(plus, ta);

    var menu = d.createElement('div');
    menu.id = 'sxd-menu'; menu.setAttribute('role', 'menu'); menu.hidden = true;
    ci.appendChild(menu);

    [['sxd-in-any', ''], ['sxd-in-img', 'image/*'], ['sxd-in-aud', 'audio/*'], ['sxd-in-cam', 'image/*']]
      .forEach(function (p) {
        var i = d.createElement('input');
        i.type = 'file'; i.id = p[0]; i.hidden = true; i.tabIndex = -1;
        if (p[1]) i.accept = p[1];
        if (p[0] === 'sxd-in-cam') i.setAttribute('capture', 'environment'); else i.multiple = true;
        ci.appendChild(i);
      });

    var tray = d.createElement('div');
    tray.id = 'sxd-tray'; tray.hidden = true;
    tray.setAttribute('role', 'list');
    tray.setAttribute('aria-live', 'polite');
    ci.parentNode.insertBefore(tray, ci);

    var note = d.createElement('div');
    note.id = 'sxd-note'; note.hidden = true;
    note.setAttribute('role', 'status');
    ci.parentNode.insertBefore(note, ci);
    labels();
  }
  function labels() {
    var p = $('sxd-plus');
    if (p) { p.setAttribute('aria-label', T('plus')); p.title = T('plus'); }
    var b = $('send-btn');
    if (b && S.send) { b.setAttribute('aria-label', T('send')); b.title = T('send'); }
    var t = $('sxd-tray');
    if (t) t.setAttribute('aria-label', lang() === 'en' ? 'Attachments' : 'Вкладення');
  }
  function paintSend() {
    var b = $('send-btn');
    if (!b || S.send) return;
    S.send = { html: b.innerHTML, label: b.getAttribute('aria-label'), title: b.getAttribute('title') };
    b.innerHTML = I.send;
    labels();
  }
  function grow() {
    var ta = $('chat-inp');
    if (!ta) return;
    S.lastVal = ta.value;
    var max = MQ.matches ? 136 : 200;
    ta.style.height = '0px';            /* min-height 44px держит пустое поле в одну строку */
    var h = Math.max(44, Math.min(ta.scrollHeight + 2, max));
    ta.style.height = h + 'px';
    ta.style.overflowY = (ta.scrollHeight + 2 > max) ? 'auto' : 'hidden';
  }

  /* ── 🎤 в строке ввода ─────────────────────────────────────────────────
     Кнопку ставит слой SXBAR (#ci3-mic → SXCanon.voice → SXVoice.API.pttToggle).
     Слой SXDLG только показывает её состояние: запись / расшифровка / готово —
     читает его у самого модуля голоса (SXVoice.REC.on и класс .busy у #sxv-ptt). */
  function micBtn() { return d.querySelector('#tab-chat #ci3-mic'); }
  function micState() {
    var rec = false;
    try { rec = !!(window.SXVoice && SXVoice.REC && SXVoice.REC.on); } catch (e) {}
    var p = $('sxv-ptt');
    return rec ? 'rec' : (p && p.classList.contains('busy')) ? 'busy' : 'idle';
  }
  function hideNote() {
    var n = $('sxd-note');
    clearTimeout(S.noteT);
    if (n) { n.hidden = true; n.textContent = ''; }
  }
  function syncMic() {
    var b = micBtn(); if (!b) return;
    var st = micState();
    if (S.mic === st && S.micEl === b) return;
    if (!S.micOrig || S.micEl !== b) S.micOrig = { label: b.getAttribute('aria-label'), title: b.getAttribute('title') };
    S.mic = st; S.micEl = b;
    b.classList.toggle('sxd-rec', st === 'rec');
    b.classList.toggle('sxd-busy', st === 'busy');
    b.setAttribute('aria-pressed', st === 'rec' ? 'true' : 'false');
    var lb = st === 'rec' ? T('micStop') : (S.micOrig.label || T('mic'));
    b.setAttribute('aria-label', lb);
    b.setAttribute('title', st === 'rec' ? T('micStop') : (S.micOrig.title || T('mic')));
    var ta = $('chat-inp');
    if (ta) {
      if (st === 'idle') { if (S.ph != null) { ta.placeholder = S.ph; S.ph = null; } }
      else { if (S.ph == null) S.ph = ta.placeholder; ta.placeholder = st === 'rec' ? T('micRec') : T('micBusy'); }
    }
    if (st === 'rec') hideNote();
  }
  /* модуль голоса пишет ошибки в панель System (#sxv-note) — если запись
     начали из Диалога, человек их там не увидит; показываем строкой над полем */
  function syncNote() {
    var src = $('sxv-note'), n = $('sxd-note');
    if (!n) return;
    var txt = src ? String(src.textContent || '').replace(/^\s*⚠\s*/, '').trim() : '';
    if (!txt) { S.noteSrc = ''; return; }
    if (txt === S.noteSrc || !root.classList.contains('sxd-chat')) return;
    S.noteSrc = txt;
    var shown = /permission|notallowed|denied|заборон|отказ/i.test(txt) ? T('micDenied')
              : /notfound|not found|devicenotfound|no .*device|не найден|не знайд/i.test(txt) ? T('micNone') : txt;
    n.textContent = '⚠ ' + shown; n.hidden = false;
    clearTimeout(S.noteT); S.noteT = setTimeout(hideNote, 7000);
  }
  function micTick() { syncMic(); syncNote(); }

  /* ── голос: в System → «Голос і аватар» ───────────────────────────────── */
  function moveVoice() {
    var host = $('voice-host'), view = $('view-voice');
    if (!host || !view) return false;
    if (view.contains(host)) return true;
    S.moved = { parent: host.parentNode, next: host.nextSibling };
    var anchor = $('sxv-settings-host');
    if (anchor && anchor.parentNode === view) view.insertBefore(host, anchor);
    else view.appendChild(host);
    return true;
  }
  function patchHint() {
    var view = $('view-voice');
    var p = view && view.querySelector('p.hint');
    if (!p || S.hint) return;
    S.hint = { el: p, uk: p.getAttribute('data-bi-uk'), en: p.getAttribute('data-bi-en'), text: p.textContent };
    p.setAttribute('data-bi-uk', HINT_UK);
    p.setAttribute('data-bi-en', HINT_EN);
    p.textContent = lang() === 'en' ? HINT_EN : HINT_UK;
  }
  function patchLead() {
    if (S.lead) return true;
    var el = d.querySelector('#sxv-settings-panel .sxv-cfg-lead');
    if (!el) return false;
    S.lead = { el: el, text: el.textContent };
    el.textContent = LEAD_RU;
    return true;
  }
  function markTitle() {
    var tab = $('tab-chat'), t = tab && tab.querySelector('.sec-ttl');
    if (!t) return;
    var row = (t.parentNode && t.parentNode !== tab) ? t.parentNode : t;
    row.classList.add('sxd-ttlrow');
    S.ttlRow = row;
  }

  /* ── раскладка: Диалог на всю высоту (телефон) ────────────────────────── */
  function chatShown() { var t = $('tab-chat'); return !!(t && !t.hidden); }
  /* DEBUG 0.0.2: оболочка sx2 рисует свой фиксированный док #sx2-dock; старый #nav в ней скрыт и даёт 0 */
  function sx2DockH() { var d2 = $('sx2-dock'); if (!d2) return 0; var r2 = d2.getBoundingClientRect(); return r2.height || 0; }
  function vvh() {
    var vv = window.visualViewport;
    return vv ? Math.min(window.innerHeight, vv.height * (vv.scale || 1)) : window.innerHeight;
  }
  function layout() {
    var tab = $('tab-chat');
    if (tab && chatShown() && !MQ.matches) {
      /* ПК: навигация и карточка панели как были; только строка ввода
         больше не уезжает под док — высота чата считается от экрана */
      root.style.removeProperty('--sxd-h'); root.style.removeProperty('--sxd-t');
      var wrap = tab.querySelector('.chat-wrap'), nv = $('nav');
      if (!wrap) return;
      var wt = wrap.getBoundingClientRect().top + (window.pageYOffset || 0);
      var pb = parseFloat(window.getComputedStyle(tab).paddingBottom) || 0;
      var wh = Math.floor(vvh() - wt - Math.max(nv ? nv.getBoundingClientRect().height : 0, sx2DockH()) - pb - 14);   /* DEBUG 0.0.2 */
      root.style.setProperty('--sxd-wh', Math.max(360, wh) + 'px');
      return;
    }
    root.style.removeProperty('--sxd-wh');
    if (!tab || !MQ.matches || !chatShown()) {
      root.style.removeProperty('--sxd-h'); root.style.removeProperty('--sxd-t'); return;
    }
    var top = tab.getBoundingClientRect().top + (window.pageYOffset || 0);
    root.style.setProperty('--sxd-t', Math.round(top) + 'px');
    var nav = $('nav'), dock = 0;
    if (nav && !S.kb) dock = nav.getBoundingClientRect().height;
    dock = Math.max(dock, sx2DockH());   /* DEBUG 0.0.2: строка ввода не уходит под #sx2-dock */
    var appEl = tab.closest ? tab.closest('.app') : null;   /* …и страница не прокручивается: нижний отступ .app под док больше самого дока */
    if (appEl) { var apb = parseFloat(window.getComputedStyle(appEl).paddingBottom) || 0; if (apb > dock && apb - dock < 160) dock = apb; }
    var h = Math.max(140, Math.floor(vvh() - top - dock));   /* ландшафт: места мало, но всё помещается */
    root.style.setProperty('--sxd-h', h + 'px');
  }
  function kbCheck() {
    var h = vvh();
    var focused = !!(d.activeElement && d.activeElement.id === 'chat-inp');
    if (!focused || !S.base) S.base = h;
    var kb = !!(focused && TOUCH && MQ.matches && chatShown() && h < S.base - 140);
    if (kb !== S.kb) {
      S.kb = kb;
      root.classList.toggle('sxd-kb', kb);
      keepBottom(layout);
    }
  }
  function onResize() {
    var w = window.innerWidth;
    if (Math.abs(w - S.baseW) > 60) { S.baseW = w; S.base = 0; }
    root.classList.toggle('sxd-m', !!MQ.matches);
    kbCheck();
    keepBottom(function () { layout(); grow(); });
    center(false);
  }
  function onView() {
    var was = root.classList.contains('sxd-chat'), now = chatShown();
    root.classList.toggle('sxd-chat', now);
    if (!now && S.menu) openMenu(false);
    if (now && !was) {
      if (MQ.matches && (window.pageYOffset || 0) > 0) { try { window.scrollTo(0, 0); } catch (e) {} }
      render(true);
      grow();
    }
    layout();
  }

  /* ── ФУНКЦИИ: активная всегда видна в строке #subnav ─────────────────── */
  function center(smooth) {
    if (!MQ.matches) return;
    var sub = $('subnav'), b = sub && sub.querySelector('[aria-selected="true"]');
    if (!b) return;
    var left = b.offsetLeft - (sub.clientWidth - b.offsetWidth) / 2;
    left = Math.max(0, Math.min(left, sub.scrollWidth - sub.clientWidth));
    if (Math.abs(sub.scrollLeft - left) < 2) return;
    try { sub.scrollTo({ left: left, behavior: (smooth && !RM.matches) ? 'smooth' : 'auto' }); }
    catch (e) { sub.scrollLeft = left; }
  }

  /* ── свайпы между ФУНКЦИЯМИ текущей ОПЦИИ ─────────────────────────────── */
  var SW = null;
  function panel() { return d.querySelector('.app [data-view]:not([hidden])'); }
  function neighbours() {
    if (!window.SXDOCK || !SXDOCK.PAGES || !SXDOCK.SLOT || typeof SXDOCK.open !== 'function') return null;
    var p = panel();
    if (!p) return null;
    var view = p.getAttribute('data-view'), page = SXDOCK.SLOT[view], list = page && SXDOCK.PAGES[page];
    if (!list || list.length < 2) return null;
    var i = list.indexOf(view);
    if (i < 0) return null;
    return { page: page, view: view, prev: i > 0 ? list[i - 1] : null, next: i < list.length - 1 ? list[i + 1] : null };
  }
  function blocked(t, stop) {
    if (!t || !t.closest) return true;
    if (t.closest('input,textarea,select,[contenteditable="true"],[contenteditable=""],[data-no-swipe],#sxd-menu,video')) return true;
    for (var el = t; el && el !== stop && el !== d.body; el = el.parentElement) {
      if (el.scrollWidth > el.clientWidth + 2) {
        var ox = window.getComputedStyle(el).overflowX;
        if (ox === 'auto' || ox === 'scroll') return true;
      }
    }
    return false;
  }
  function selecting() {
    var s = window.getSelection && window.getSelection();
    return !!(s && !s.isCollapsed && String(s).length);
  }
  function clearAnim(p) { if (p) { p.style.transition = ''; p.style.transform = ''; p.style.opacity = ''; } }
  function tStart(e) {
    SW = null;
    if (!e.touches || e.touches.length !== 1 || S.menu || $('ci3-cam-ol')) return;
    var t = e.touches[0];
    if (t.clientX < EDGE || t.clientX > window.innerWidth - EDGE) return;
    if (blocked(e.target, e.currentTarget) || selecting()) return;
    var nb = neighbours();
    if (!nb) return;
    SW = { x: t.clientX, y: t.clientY, t: Date.now(), dx: 0, dy: 0, axis: '', nb: nb, p: panel(), raf: 0, dragged: false };
  }
  function paintDrag() {
    if (!SW) return;
    SW.raf = 0;
    if (RM.matches || !SW.p) return;
    var can = !!SW.nb[SW.dx < 0 ? 'next' : 'prev'];
    var k = can ? 0.35 : 0.12, cap = can ? 64 : 22;
    var tx = Math.max(-cap, Math.min(cap, SW.dx * k));
    SW.p.style.transition = 'none';
    SW.p.style.transform = 'translate3d(' + tx.toFixed(1) + 'px,0,0)';
    SW.p.style.opacity = String(1 - Math.min(Math.abs(tx) / 320, 0.2));
    SW.dragged = true;
  }
  function tMove(e) {
    if (!SW) return;
    if (!e.touches || e.touches.length !== 1) { settle(SW); SW = null; return; }
    var t = e.touches[0];
    SW.dx = t.clientX - SW.x; SW.dy = t.clientY - SW.y;
    if (!SW.axis) {
      var ax = Math.abs(SW.dx), ay = Math.abs(SW.dy);
      if (ax < 10 && ay < 10) return;
      SW.axis = ax > ay * 1.3 ? 'x' : 'y';
      if (SW.axis === 'y') { SW = null; return; }
    }
    if (!SW.raf) SW.raf = window.requestAnimationFrame(paintDrag);
  }
  function settle(s) {
    if (!s || !s.p || !s.dragged) return;
    if (s.raf) window.cancelAnimationFrame(s.raf);
    var p = s.p;
    if (RM.matches) { clearAnim(p); return; }
    p.style.transition = 'transform .2s ease,opacity .2s ease';
    p.style.transform = 'translate3d(0,0,0)'; p.style.opacity = '1';
    setTimeout(function () { clearAnim(p); }, 230);
  }
  function switchTo(s, view, dir) {
    if (s.raf) window.cancelAnimationFrame(s.raf);
    var p = s.p, sign = dir === 'next' ? -1 : 1;
    function fire() {
      clearAnim(p);
      try { SXDOCK.open(s.nb.page, view); } catch (e) { return; }
      var np = panel();
      if (!np || np === p || RM.matches) return;
      np.style.transition = 'none';
      np.style.transform = 'translate3d(' + (-sign * 28) + 'px,0,0)';
      np.style.opacity = '.4';
      window.requestAnimationFrame(function () {
        window.requestAnimationFrame(function () {
          np.style.transition = 'transform .2s cubic-bezier(.2,.7,.2,1),opacity .2s ease';
          np.style.transform = 'translate3d(0,0,0)'; np.style.opacity = '1';
          setTimeout(function () { clearAnim(np); }, 240);
        });
      });
    }
    if (!p || RM.matches) { fire(); return; }
    p.style.transition = 'transform .12s ease-in,opacity .12s ease-in';
    p.style.transform = 'translate3d(' + (sign * 56) + 'px,0,0)'; p.style.opacity = '0';
    setTimeout(fire, 115);
  }
  function tEnd(e) {
    var s = SW; SW = null;
    if (!s) return;
    var c = e.changedTouches && e.changedTouches[0];
    if (c) { s.dx = c.clientX - s.x; s.dy = c.clientY - s.y; }
    if (s.axis !== 'x') { settle(s); return; }
    var ax = Math.abs(s.dx), ay = Math.abs(s.dy), dt = Math.max(1, Date.now() - s.t);
    var thr = Math.max(64, window.innerWidth * 0.18);
    var fast = ax >= 44 && ax / dt > 0.55;
    var dir = s.dx < 0 ? 'next' : 'prev', target = s.nb[dir];
    if (target && !selecting() && (ax >= thr || fast) && ay <= ax * 0.6) { switchTo(s, target, dir); return; }
    settle(s);
  }
  function tCancel() { var s = SW; SW = null; settle(s); }

  /* ── события ──────────────────────────────────────────────────────────── */
  function bind() {
    var ta = $('chat-inp'), sb = $('send-btn');
    on($('sxd-note'), 'click', hideNote);
    on($('sxd-plus'), 'click', function (e) { e.preventDefault(); openMenu(!S.menu, e.detail === 0); });
    on($('sxd-menu'), 'click', function (e) {
      var b = e.target.closest && e.target.closest('[data-sxd-pick]');
      if (b) { e.preventDefault(); pick(b.getAttribute('data-sxd-pick')); }
    });
    ['sxd-in-any', 'sxd-in-img', 'sxd-in-aud', 'sxd-in-cam'].forEach(function (id) { on($(id), 'change', onPicked); });
    on(d, 'click', function (e) {
      if (!S.menu) return;
      var t = e.target;
      if (t && t.closest && (t.closest('#sxd-menu') || t.closest('#sxd-plus'))) return;
      openMenu(false);
    }, true);
    on(d, 'keydown', function (e) {
      if (e.key === 'Escape' && S.menu) { openMenu(false); var p = $('sxd-plus'); if (p) p.focus(); }
    });
    on($('sxd-tray'), 'scroll', more, { passive: true });
    on($('sxd-tray'), 'click', function (e) {
      var b = e.target.closest && e.target.closest('[data-sxd-rm],[data-sxd-rmf]');
      if (!b) return;
      e.preventDefault();
      if (b.hasAttribute('data-sxd-rm')) removeAt(parseInt(b.getAttribute('data-sxd-rm'), 10));
      else {
        var id = b.getAttribute('data-sxd-rmf');
        S.failed = S.failed.filter(function (g) { return g.id !== id; });
        render(true);
      }
    });
    on(ta, 'input', function () { keepBottom(grow); emptyState(); });
    on(ta, 'focus', function () { setTimeout(kbCheck, 60); });
    on(ta, 'blur', function () { setTimeout(kbCheck, 60); });
    /* тап по ➤ не забирает фокус у поля: клавиатура остаётся открытой */
    on(sb, 'mousedown', function (e) { if (d.activeElement === ta) e.preventDefault(); });

    /* перетаскивание файлов в Диалог (ПК) — раньше жило в панели голоса */
    var tab = $('tab-chat');
    function hasFiles(e) {
      var ty = e.dataTransfer && e.dataTransfer.types;
      return !!ty && Array.prototype.indexOf.call(ty, 'Files') >= 0;
    }
    on(tab, 'dragover', function (e) { if (!hasFiles(e)) return; e.preventDefault(); tab.classList.add('sxd-drop'); });
    on(tab, 'dragleave', function (e) { if (e.target === tab) tab.classList.remove('sxd-drop'); });
    on(tab, 'drop', function (e) {
      tab.classList.remove('sxd-drop');
      if (!hasFiles(e)) return;
      e.preventDefault();
      attachFiles(e.dataTransfer.files);
    });

    var app = d.querySelector('.app');
    on(app, 'touchstart', tStart, { passive: true });
    on(app, 'touchmove', tMove, { passive: true });
    on(app, 'touchend', tEnd, { passive: true });
    on(app, 'touchcancel', tCancel, { passive: true });

    on(window, 'resize', onResize);
    if (window.visualViewport) on(window.visualViewport, 'resize', onResize);
    on(window, 'orientationchange', function () { setTimeout(onResize, 250); });
    if (MQ.addEventListener) on(MQ, 'change', onResize);
    on($('language'), 'change', function () {
      setTimeout(function () { labels(); render(true); if (S.menu) openMenu(true); layout(); center(false); }, 0);
    });

    var tabObs = new MutationObserver(onView);
    tabObs.observe(tab, { attributes: true, attributeFilter: ['hidden'] });
    S.obs.push(tabObs);
    /* DEBUG 0.0.2: шапка меняет высоту (герой-режим sx2 ↔ компактная) — высоту чата нужно пересчитать,
       иначе на пустом диалоге строка ввода оказывалась ниже экрана, а после первого сообщения — с дырой над доком */
    if (window.ResizeObserver) {
      var hdrEl = d.querySelector('header');
      if (hdrEl) { var hdrObs = new ResizeObserver(function () { if (S.on) keepBottom(layout); }); hdrObs.observe(hdrEl); S.obs.push(hdrObs); }
    }
    var sub = $('subnav');
    if (sub) {
      var subObs = new MutationObserver(function () { center(true); });
      subObs.observe(sub, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-selected'] });
      S.obs.push(subObs);
    }
    if (d.fonts && d.fonts.ready) d.fonts.ready.then(function () { if (S.on) { layout(); center(false); } });
  }

  function tick() {
    if (!S.on) return;
    if (chatShown() !== root.classList.contains('sxd-chat')) onView();
    if (!S.wrapped) wrapAttach();
    if (!S.lead) patchLead();
    if (!chatShown()) return;
    var ta = $('chat-inp');
    if (ta && ta.value !== S.lastVal) keepBottom(grow);
    render(false);
    emptyState();
  }

  /* ── диагностика ──────────────────────────────────────────────────────── */
  function hiddenEl(id) { var e = $(id); return !e || window.getComputedStyle(e).display === 'none'; }
  function selftest() {
    var rows = [], ok = true;
    function t(n, c, dt) { rows.push({ test: n, ok: !!c, detail: dt || '' }); if (!c) ok = false; }
    var host = $('voice-host'), vv = $('view-voice'), tab = $('tab-chat');
    var ci = d.querySelector('#tab-chat .chat-in');
    t('01 стиль слоя внедрён', !!$('sxdlg-css'));
    t('02 #voice-host живёт в System → Голос і аватар', !!(host && vv && vv.contains(host)));
    t('03 в Диалоге нет панели голоса', !!tab && !tab.querySelector('#sxv-panel'));
    t('04 строка ввода: + · поле · отправить',
      !!(ci && ci.contains($('sxd-plus')) && ci.contains($('chat-inp')) && ci.contains($('send-btn'))));
    var __sx2 = document.documentElement.classList.contains('sx2') && !!$('sx2-ava');
    t('05 🎤 остаётся в строке ввода, камера — только в меню «+»' + (__sx2 ? ' (оболочка sx2: голос — касанием аватара)' : ''),
      __sx2 ? hiddenEl('chat-cam-inline') : !!(ci && micBtn() && ci.contains(micBtn()) && !hiddenEl('ci3-mic') && hiddenEl('chat-cam-inline')),
      micBtn() ? '' : 'кнопку ставит слой SXBAR — она ещё не смонтирована');
    t('06 меню «+»: файл · изображение · аудио · камера',
      !!($('sxd-in-any') && $('sxd-in-img') && $('sxd-in-img').accept === 'image/*' &&
         $('sxd-in-aud') && $('sxd-in-aud').accept === 'audio/*' && $('sxd-in-cam')));
    t('07 handleChatAttach принимает File[] (фикс кадра камеры)',
      !voiceReady() || !!(window.handleChatAttach && window.handleChatAttach.__sxdlg),
      voiceReady() ? '' : 'модуль голоса ещё монтируется');
    t('08 свайпы идут через SXDOCK.open', !!(window.SXDOCK && SXDOCK.open && SXDOCK.PAGES && SXDOCK.SLOT));
    var nav = $('nav');
    var __np = (window.SXDOCK && SXDOCK.PAGES) ? Object.keys(SXDOCK.PAGES).length : 5;
    t('09 док ОПЦИЙ: кнопка на каждую страницу SXDOCK, одна активная',
      !!(nav && nav.querySelectorAll('[data-page]').length === __np && nav.querySelector('[aria-current="page"]')), 'страниц: ' + __np);
    t('10 sendMsg не тронут', typeof window.sendMsg === 'function' && String(window.sendMsg).indexOf('SXDLG') < 0);
    var n = -1;
    try { n = PROV_DEFS.filter(function (p) { return p.id === 'ollama'; }).length; } catch (e) {}
    t('11 Ollama (local) один, не продублирован', n === 1, 'в PROV_DEFS: ' + n);
    t('12 запись голоса стартует из Диалога (SXCanon.voice → pttToggle)',
      !!(window.SXCanon && typeof SXCanon.voice === 'function' && window.SXVoice && SXVoice.API && typeof SXVoice.API.pttToggle === 'function'),
      'состояние кнопки: ' + (S.mic || 'ещё не читалось'));
    if (console.table) console.table(rows);
    return { ok: ok, rows: rows, version: V };
  }

  function off() {
    S.on = false;
    S.timers.forEach(function (x) { clearInterval(x); }); S.timers = [];
    S.obs.forEach(function (o) { try { o.disconnect(); } catch (e) {} }); S.obs = [];
    S.ls.forEach(function (l) { try { l[0].removeEventListener(l[1], l[2], l[3]); } catch (e) {} }); S.ls = [];
    if (S.wrapped && window.handleChatAttach === S.wrapped) window.handleChatAttach = S.wrapped.__sxdlgOrig;
    S.wrapped = null;
    var host = $('voice-host');
    if (host && S.moved && S.moved.parent) {
      var nx = (S.moved.next && S.moved.next.parentNode === S.moved.parent) ? S.moved.next : null;
      S.moved.parent.insertBefore(host, nx);
    }
    if (S.hint && S.hint.el) {
      if (S.hint.uk != null) S.hint.el.setAttribute('data-bi-uk', S.hint.uk);
      if (S.hint.en != null) S.hint.el.setAttribute('data-bi-en', S.hint.en);
      S.hint.el.textContent = lang() === 'en' ? (S.hint.en || S.hint.text) : (S.hint.uk || S.hint.text);
    }
    if (S.lead && S.lead.el) S.lead.el.textContent = S.lead.text;
    var b = $('send-btn');
    if (b && S.send) {
      b.innerHTML = S.send.html;
      if (S.send.label == null) b.removeAttribute('aria-label'); else b.setAttribute('aria-label', S.send.label);
      if (S.send.title == null) b.removeAttribute('title'); else b.setAttribute('title', S.send.title);
    }
    var mb = micBtn();
    if (mb) {
      mb.classList.remove('sxd-rec', 'sxd-busy'); mb.removeAttribute('aria-pressed');
      if (S.micOrig) {
        if (S.micOrig.label == null) mb.removeAttribute('aria-label'); else mb.setAttribute('aria-label', S.micOrig.label);
        if (S.micOrig.title == null) mb.removeAttribute('title'); else mb.setAttribute('title', S.micOrig.title);
      }
    }
    var ph = $('chat-inp');
    if (ph && S.ph != null) { ph.placeholder = S.ph; S.ph = null; }
    clearTimeout(S.noteT);
    ['sxd-plus', 'sxd-menu', 'sxd-tray', 'sxd-note', 'sxd-in-any', 'sxd-in-img', 'sxd-in-aud', 'sxd-in-cam'].forEach(function (id) {
      var e = $(id); if (e && e.parentNode) e.parentNode.removeChild(e);
    });
    var ta = $('chat-inp');
    if (ta) { ta.style.height = ''; ta.style.overflowY = ''; }
    if (S.ttlRow) S.ttlRow.classList.remove('sxd-ttlrow');
    var ci = d.querySelector('#tab-chat .chat-in');
    if (ci) ci.classList.remove('sxd-empty');
    var tab = $('tab-chat');
    if (tab) tab.classList.remove('sxd-drop');
    clearAnim(panel());
    ['sxd', 'sxd-m', 'sxd-chat', 'sxd-kb', 'sxd-touch'].forEach(function (c) { root.classList.remove(c); });
    root.style.removeProperty('--sxd-h');
    root.style.removeProperty('--sxd-t');
    root.style.removeProperty('--sxd-wh');
    styleOff();
    delete window.SXDLG;
    console.log('[SXDLG] слой ' + V + ' снят · Диалог, голос и док вернулись к виду 2.5.1');
  }

  function boot() {
    if (S.on) return;
    var tab = $('tab-chat'), ci = tab && tab.querySelector('.chat-in'), ta = $('chat-inp');
    if (!tab || !ci || !ta) { console.warn('[SXDLG] разметка Диалога не найдена — слой не включён'); return; }
    S.on = true;
    styleOn();
    root.classList.add('sxd');
    if (TOUCH) root.classList.add('sxd-touch');
    root.classList.toggle('sxd-m', !!MQ.matches);
    markTitle();
    injectRow();
    paintSend();
    moveVoice();
    patchHint();
    patchLead();
    wrapAttach();
    bind();
    S.baseW = window.innerWidth; S.base = vvh();
    onView();
    grow();
    render(true);
    center(false);
    S.timers.push(setInterval(tick, 600));
    S.timers.push(setInterval(micTick, 250));
    console.log('[SXDLG ' + V + '] Диалог: [+][поле][🎤][➤] · журнал голоса → System/Голос і аватар · ' +
      'свайпы по ФУНКЦИЯМ · откат: SXDLG.off()');
  }

  window.SXDLG = {
    V: V, selftest: selftest, off: off,
    attach: attachFiles, openMenu: function (v) { openMenu(v !== false); },
    layout: layout, status: statusOf
  };

  if (d.readyState === 'loading')
    d.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 30); }, { once: true });
  else setTimeout(boot, 30);
})();
