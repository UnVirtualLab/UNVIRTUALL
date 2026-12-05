/* SINTEZ CANON UI v1.1 — navigation and local workspace, no provider wrapper. */
var SXCanon = (function () {
  'use strict';
  const $ = id => document.getElementById(id);
  let lang = LS.get('sx_canon_lang') === 'en' ? 'en' : 'uk';
  let route = {page:'home',view:'lobby'};
  const remembered = {};
  const labels = {
    core:['CORE','CORE'],sintez:['SYNTHES','SYNTHES'],space:['Space','Space'],system:['System','System'],home:['Home','Home'],
    chat:['Діалог','Dialogue'],dictionary:['Словник','Dictionary'],savedReplies:['Save','Save'],history:['Історія','History'],profile:['Профіль','Profile'],subject:['CORE','CORE'],roles:['Амплуа','Personas'],memory:['Пам’ять','Memory'],development:['Розвиток','Development'],instructions:['Інструкції','Instructions'],
    projects:['Проєкти','Projects'],tasks:['Задачі','Tasks'],tools:['Tools','Tools'],skills:['Skills','Skills'],lab:['Лабораторія','Laboratory'],models:['Моделі','Models'],connections:['Підключення','Connections'],devices:['Пристрої','Devices'],access:['Доступ','Access'],diagnostics:['Діагностика','Diagnostics'],voice:['Голос і аватар','Voice & avatar'],
    lobby:['Лобі','Lobby'],day:['Мій день','My day'],journal:['Журнал','Journal'],finance:['Фінанси','Finance'],ready:['Готовий до розмови','Ready to talk'],thinking:['Аналізую задачу','Working on your task'],listening:['Слухаю','Listening'],speaking:['Відповідаю','Speaking'],success:['Відповідь готова','Reply ready'],error:['Потрібна увага','Needs attention'],
    tagline:['Твій простір. Один SINTEZ.','Your space. One SINTEZ.'],write:['Написати','Write'],speak:['Говорити','Speak'],look:['Дивитися','Look'],stop:['Стоп усе','Stop all'],camoff:['Камера вимкнена','Camera off'],camon:['Камера активна','Camera active'],micoff:['Мікрофон вимкнений','Microphone off'],micon:['Мікрофон активний','Microphone active'],
    localCamera:['Кадри залишаються тут, доки ти не натиснеш «Кадр у діалог».','Frames stay here until you choose “Frame to dialogue”.'],frame:['Кадр у діалог','Frame to dialogue'],preview:['Показати відео','Show video'],hidepreview:['Сховати відео','Hide video'],snapshotReady:['Кадр додано. Перевір вкладення та надішли його в діалозі.','Frame attached. Review it and send it in Dialogue.'],
    quickTask:['Що створимо сьогодні?','What will we create today?'],taskHint:['Додай задачу в Space, щоб продовжити її з головного екрана.','Add a task in Space to continue it from Home.'],openTasks:['Відкрити задачі','Open tasks'],openDevices:['Мої пристрої','My devices'],local:['Локально','Local'],planned:['Потрібне підключення','Integration needed'],
    add:['Додати','Add'],save:['Зберегти','Save'],empty:['Поки що тут порожньо.','Nothing here yet.'],search:['Пошук…','Search…'],searchTerms:['Термін: deploy, API, token…','Term: deploy, API, token…'],explain:['Підготувати запит у діалозі','Prepare a dialogue request'],codeHint:['Пояснення коду та переклад між мовами виконує обрана модель. Запит можна перевірити перед відправленням.','The selected model explains code and translates between languages. Review the request before sending.'],codePlaceholder:['Встав код, помилку або незрозумілу назву опції…','Paste code, an error, or an unfamiliar option…'],targetLanguage:['Мова результату / мова коду','Output language / coding language'],
    historyHint:['Історія поточного браузера. Продовження розмови — у Діалозі. Синхронізація між пристроями ще не підключена.','History in this browser. Continue in Dialogue. Cross-device sync is not connected yet.'],continueChat:['Продовжити діалог','Continue dialogue'],memoryHint:['Факти та підсумки з наявної пам’яті SINTEZ. Зберігаються в цьому браузері.','Facts and summaries from the existing SINTEZ memory. Stored in this browser.'],factPlaceholder:['Факт або вподобання, яке варто запам’ятати…','A fact or preference to remember…'],
    taskPlaceholder:['Наступний конкретний крок…','Your next concrete step…'],projectPlaceholder:['Назва проєкту…','Project name…'],projectHint:['Локальний список проєктів. Репозиторії та хмарні файли підключаються окремо.','Local project list. Repositories and cloud files require separate integration.'],tasksHint:['Задачі зберігаються тут; відмітку виконання можна скасувати. Фоновий планувальник ще не підключений.','Tasks are stored here; completion can be undone. A background scheduler is not connected yet.'],
    toolsHint:['Доступні дії та чесний статус зовнішніх інструментів.','Available actions and the actual status of external tools.'],skillsHint:['Навички — інструкції для обраної ролі. Вони додаються до запиту та не надають доступ до зовнішніх сервісів.','Skills are instructions for the selected role. They join the prompt and do not grant access to external services.'],roleLabel:['Поточне амплуа','Current persona'],
    labHint:['Scientific Loop: гіпотеза → експеримент → докази → висновок. У цій версії є шаблон дослідження; автоматичний запуск експериментів ще не підключений.','Scientific Loop: hypothesis → experiment → evidence → conclusion. This version offers a research request template; automated experiments are not connected yet.'],research:['Підготувати дослідження','Prepare research'],
    connectionsHint:['Підключення з попередньої концепції. У завантаженій базі немає готових клієнтів цих сервісів.','Connections from the earlier concept. The uploaded baseline does not contain working clients for these services.'],deviceHint:['Дозволи запитуються лише після натискання. Список залежить від браузера та підключеного обладнання.','Permissions are requested only after a tap. Available devices depend on the browser and hardware.'],refreshDevices:['Оновити список','Refresh devices'],front:['Фронтальна камера','Front camera'],back:['Задня камера','Rear camera'],cameraSource:['Джерело камери','Camera source'],micSource:['Джерело мікрофона','Microphone source'],defaultMic:['Системний мікрофон','System microphone'],
    sensorsHint:['Камера: локальний перегляд і кадр у діалог. Слух: наявний голосовий модуль. Безперервний аналіз довкілля ще не підключений.','Camera: local capture and frame to dialogue. Hearing: the existing voice module. Continuous scene analysis is not connected yet.'],modelNeeded:['Для цього пристрою потрібні модель, SDK або застосунок-посередник.','This device needs a model-specific SDK or companion app.'],glasses:['Розумні окуляри','Smart glasses'],headphones:['Навушники','Headphones'],watch:['Розумний годинник','Smartwatch'],eeg:['EEG / нейроінтерфейс','EEG / neural interface'],computer:['Телефон / комп’ютер','Phone / computer'],devicePreview:['Приміряти на аватарі','Preview on avatar'],previewNote:['ПРИМІРКА • пристрій не підключено','PREVIEW • device not connected'],endPreview:['Завершити примірку','End preview'],
    pairingHint:['Bluetooth-аудіо підключай у налаштуваннях пристрою. Доступ до камери окулярів, годинника чи EEG потребує окремого адаптера.','Pair Bluetooth audio in your device settings. Glasses cameras, watches and EEG need a dedicated adapter.'],sessionHint:['Це поточний браузер. Спільна сесія між телефоном, ПК та окулярами запланована; зараз дані не синхронізуються.','This is the current browser. A shared session across phone, PC and glasses is planned; data is not syncing yet.'],
    gestures:['Швидкі жести','Quick gestures'],gestureHint:['Подвійне натискання на аватар — зупинити звук. «Говорити» — почати / завершити запис. «Дивитися» — увімкнути / вимкнути камеру. Відбитки різних пальців браузеру недоступні.','Double-tap the avatar to stop speech. “Speak” starts / ends recording. “Look” turns the camera on / off. Individual fingerprints are not exposed to the browser.'],
    export:['Експорт даних без API-ключів','Export data without API keys'],storageHint:['Копія містить профіль, пам’ять, діалог, задачі та журнал. Бережи її як особисті дані.','The copy includes profile, memory, dialogue, tasks and journal. Treat it as personal data.'],storageWarn:['Збереження недоступне: зміни можуть зникнути після закриття.','Storage unavailable: changes may be lost on closing.'],noProvider:['Немає активної моделі. Відкрий System → Моделі.','No active model. Open System → Models.'],
    financeHint:['Ручний облік у гривнях. Банківські рахунки, ринкові ціни та автоматичні прогнози ще не підключені.','Manual records in UAH. Bank accounts, market prices and automatic forecasts are not connected yet.'],amount:['Сума, ₴','Amount, ₴'],note:['Призначення','Description'],income:['Дохід','Income'],expense:['Витрата','Expense'],balance:['Різниця доходів і витрат','Income less expenses'],badAmount:['Введи додатну суму, не більше 2 знаків після коми.','Enter a positive amount with up to 2 decimal places.'],
    noMedia:['Камера або мікрофон недоступні. Спробуй відкрити застосунок через HTTPS або localhost.','Camera or microphone unavailable. Try opening the app over HTTPS or localhost.'],cameraDenied:['Камеру не ввімкнено. Перевір дозвіл і доступність пристрою.','Camera not started. Check permission and device availability.'],pending:['Очікую дозволу…','Waiting for permission…'],voiceLoading:['Голосовий модуль ще завантажується.','Voice module is still loading.'],deviceUnknown:['Пристрій (назва після дозволу)','Device (name after permission)'],noDevices:['Пристрої не знайдено або браузер не надав їх список.','No devices found, or the browser did not expose them.'],cameraNoFrame:['Кадр ще не готовий.','No frame is available yet.'],needText:['Спочатку введи текст.','Enter some text first.'],
    diagnosis:['Стан поточного браузера','Current browser status'],activeDevices:['Активні пристрої','Active devices'],modelsHint:['Моделі та тарифи з вихідної версії. Ціни орієнтовні; перевір їх перед розрахунками.','Models and tariffs from the baseline. Prices are estimates; verify before budgeting.'],dayHint:['Фокус дня','Today’s focus'],tokens:['Токени','Tokens'],rating:['Рейтинг','Rating'],newTask:['Нова задача','New task'],voiceSection:['Голос і вкладення','Voice and attachments'],
    current:['Поточний','Current'],finished:['Виконано','Done'],saved:['Збережено','Saved'],uiVersion:['Unvirtuall · Sintes Core 0.1.1','Unvirtuall · Sintes Core 0.1.1'],triad:['Тріада','Triad'],engine:['LAB','LAB'],mcp:['MCP','MCP'],echo:['Ехолокація','Echolocation'],fx:['Ефекти','Effects'],governance:['Governance','Governance'],plugins:['Плагіни','Plugins']
  };
  // Translate controlled legacy UI text only; never translate user messages or code.
  const legacyWords={
    'Архитектор':['Архітектор','Architect'],'Разработчик':['Розробник','Developer'],'Аналитик':['Аналітик','Analyst'],'Финансист':['Фінансист','Finance'],'Юрист':['Юрист','Legal'],'Менеджер':['Менеджер','Manager'],'Креатив':['Креатив','Creative'],
    'Основной режим. Оркестрация, декомпозиция, выбор маршрута решения.':['Основний режим: координація, декомпозиція та вибір способу розв’язання.','Core mode: coordination, decomposition and solution routing.'],
    'Системный дизайн, границы компонентов, минимальное изменение.':['Системний дизайн, межі компонентів, мінімальні зміни.','System design, component boundaries, minimal changes.'],
    'Код, отладка, ревью. Production-grade и обратная совместимость.':['Код, налагодження, рев’ю та сумісність.','Code, debugging, review and compatibility.'],
    'Данные, исследование, выводы с разделением факта и гипотезы.':['Дані, дослідження, розрізнення фактів і гіпотез.','Data, research, distinguishing facts from hypotheses.'],
    'Бюджет, стоимость токенов, оценка расходов.':['Бюджет, вартість токенів, оцінка витрат.','Budget, token costs and expense estimates.'],
    'Договоры, риски, нормативы. Без выдуманных ссылок на нормы.':['Договори, ризики, нормативи. Без вигаданих посилань.','Contracts, risks and regulations. No invented citations.'],
    'Планы, приоритеты, сроки, распределение работ.':['Плани, пріоритети, строки, розподіл роботи.','Plans, priorities, deadlines and work allocation.'],
    'Тексты, идеи, формулировки, нейминг.':['Тексти, ідеї, формулювання та назви.','Texts, ideas, wording and naming.'],
    'ПРОВЕРИТЬ':['ПЕРЕВІРИТИ','CHECK'],'СДЕЛАТЬ ОСНОВНЫМ':['ЗРОБИТИ ОСНОВНИМ','MAKE PRIMARY'],
    'МОДЕЛЬ':['МОДЕЛЬ','MODEL'],'ВХОД · ВЫХОД · ИСТОЧНИК':['ВХІД · ВИХІД · ДЖЕРЕЛО','INPUT · OUTPUT · SOURCE'],
    'оценок нет':['оцінок немає','no ratings'],'НЕ ПОДТВЕРЖДЕНА':['НЕ ПІДТВЕРДЖЕНО','NOT VERIFIED'],'ПОДТВЕРЖДЁН':['ПІДТВЕРДЖЕНО','VERIFIED'],
    'ИДЕНТИФИКАЦИЯ РАЗРАБОТЧИКА ·':['ІДЕНТИФІКАЦІЯ РОЗРОБНИКА ·','DEVELOPER IDENTIFICATION ·'],
    'PILOT · SECURITY LIMITATION: проверка выполняется в браузере (SHA-256 в localStorage). Это не серверная аутентификация. Ответы никогда не попадают в системный промпт и не уходят провайдеру. Путь миграции: перенос проверки в Supabase RLS + серверная сессия.':['Локальна перевірка профілю. Вона не захищає серверний доступ. Відповіді не передаються моделі.','Local profile check. It does not protect server access. Answers are not sent to the model.'],
    'ASSUMPTION: таблица заполнена ориентировочными значениями и не сверена с прайсами провайдеров. Перед опорой на расчёт стоимости сверьте цифры и поправьте их здесь.':['Орієнтовні тарифи. Перед розрахунками перевір ціни провайдерів і онови таблицю.','Estimated tariffs. Check provider prices and update the table before relying on calculations.'],
    'нет включённых провайдеров':['немає ввімкнених провайдерів','no enabled providers'],'ОЖИДАНИЕ':['ОЧІКУВАННЯ','WAITING'],'НЕТ ПРОВАЙДЕРА':['НЕМАЄ ПРОВАЙДЕРА','NO PROVIDER'],'МАЛО ДАННЫХ ДЛЯ РАЗБОРА':['ЗАМАЛО ДАНИХ ДЛЯ АНАЛІЗУ','NOT ENOUGH DATA'],'РАЗБОР…':['АНАЛІЗ…','REVIEWING…'],'МОДЕЛЬ ВЕРНУЛА НЕ JSON':['МОДЕЛЬ ПОВЕРНУЛА НЕ JSON','MODEL DID NOT RETURN JSON'],
    'ГОТОВ':['ГОТОВИЙ','READY'],'СЛУШАЮ':['СЛУХАЮ','LISTENING'],'АГЕНТ ДУМАЕТ':['АНАЛІЗУЮ','THINKING'],'АГЕНТ ГОВОРИТ':['ВІДПОВІДАЮ','SPEAKING'],'МИКРОФОН НЕДОСТУПЕН':['МІКРОФОН НЕДОСТУПНИЙ','MICROPHONE UNAVAILABLE'],'РАСШИФРОВКА':['РОЗПІЗНАВАННЯ','TRANSCRIBING'],'НЕ РАСПОЗНАНО':['НЕ РОЗПІЗНАНО','NOT RECOGNIZED'],'ОТПРАВКА ФАЙЛОВ':['НАДСИЛАННЯ ФАЙЛІВ','SENDING FILES'],'СБОЙ':['ПОМИЛКА','ERROR'],'СБОЙ ЗАПИСИ':['ПОМИЛКА ЗАПИСУ','RECORDING ERROR'],
    '🔊 ОЗВУЧКА':['🔊 ОЗВУЧЕННЯ','🔊 SPEECH'],'■ ТИШИНА':['■ ТИША','■ SILENCE'],'МЕДИА-ВВОД':['МЕДІА ТА ФАЙЛИ','MEDIA & FILES'],'▶ ОТПРАВИТЬ АГЕНТУ':['▶ НАДІСЛАТИ SINTEZ','▶ SEND TO SINTEZ'],'СБРОС':['СКИНУТИ','RESET'],
    'ГОЛОСА СИСТЕМЫ НЕ НАЙДЕНЫ':['СИСТЕМНІ ГОЛОСИ НЕ ЗНАЙДЕНО','NO SYSTEM VOICES FOUND'],'ГОЛОС':['ГОЛОС','VOICE'],'СКОРОСТЬ':['ШВИДКІСТЬ','SPEED'],'РАСПОЗНАВАНИЕ':['РОЗПІЗНАВАННЯ','RECOGNITION'],
    'файл, фото, видео, GIF, аудио, PDF, DOCX/XLSX/PPTX, код':['файл, фото, відео, GIF, аудіо, PDF, DOCX/XLSX/PPTX, код','files, photos, videos, GIFs, audio, PDF, DOCX/XLSX/PPTX, code'],
    'перетащите сюда или нажмите — разбор идёт локально':['перетягни сюди або натисни — первинне читання локальне','drop here or tap — initial file parsing is local'],
    'Записей пока нет':['Записів поки немає','No entries yet']
  };
  const legacyNodes=new WeakMap();
  function translatedLegacy(text){
    const clean=text.trim().replace(/\s+/g,' ');
    if(legacyWords[clean])return legacyWords[clean][lang==='en'?1:0];
    const role=clean.match(/^([△⌘◇▤§◫✳])\s+(Архитектор|Разработчик|Аналитик|Финансист|Юрист|Менеджер|Креатив)$/);
    if(role)return role[1]+' '+legacyWords[role[2]][lang==='en'?1:0];
    const count=clean.match(/^диалогов: (\d+)$/);if(count)return bi('діалогів: ','dialogues: ')+count[1];
    return null;
  }
  function translateLegacy(){
    const ids=['tab-sintez','tab-roles','tab-settings','tab-dream','dev-gate','sxv-panel','avatar-age','chat-role-name','tr-role','f-agent'];
    ids.forEach(id=>{const root=$(id);if(!root)return;const walk=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);const nodes=[];while(walk.nextNode())nodes.push(walk.currentNode);nodes.forEach(node=>{
      const el=node.parentElement;if(!el||el.closest('textarea,script,style,[data-i18n],[data-bi-uk],#dream-out,#sxv-log,#sxv-files,#sxv-live,#f-login,#f-nick,#in-login'))return;
      const previous=legacyNodes.get(node),source=previous&&previous.rendered===node.nodeValue?previous.source:node.nodeValue;
      const value=translatedLegacy(source);if(value===null)return;
      const rendered=(source.match(/^\s*/)[0])+value+(source.match(/\s*$/)[0]);legacyNodes.set(node,{source,rendered});if(node.nodeValue!==rendered)node.nodeValue=rendered;
    });});
  }
  let translationQueued=false;
  function queueLegacy(){if(translationQueued)return;translationQueued=true;queueMicrotask(()=>{translationQueued=false;translateLegacy();});}

  const pages = {core:['chat','dictionary','save'],sintez:['profile','subject','roles','instructions','memory','development'],space:['projects','tasks','tools','skills','lab','engine','mcp','echo'],system:['models','voice','connections','plugins','devices','access','history','diagnostics','fx','governance'],home:['lobby','day','journal','finance']};
  function t(k) { return labels[k] ? labels[k][lang==='en'?1:0] : k; }
  function bi(uk,en){return lang==='en'?en:uk;}
  function applyLang(){
    document.documentElement.lang=lang;
    document.querySelectorAll('[data-i18n]').forEach(el=>el.textContent=t(el.dataset.i18n));
    document.querySelectorAll('[data-ph]').forEach(el=>el.placeholder=t(el.dataset.ph));
    document.querySelectorAll('[data-bi-uk]').forEach(el=>el.textContent=lang==='en'?el.dataset.biEn:el.dataset.biUk);
    $('language').value=lang;
    queueLegacy();
    if(window.SXVoice) SXVoice.cfg.lang=lang==='en'?'en-US':'uk-UA';
    document.querySelectorAll('#nav [data-page]').forEach(el=>el.setAttribute('aria-label',t(el.dataset.page)));
  }
  function setLang(v){lang=v==='en'?'en':'uk';LS.set('sx_canon_lang',lang);applyLang();go(route.page,route.view,false);renderChat();renderRoles();updateSensors();}
  function go(page,view,scroll=true){
    if(!pages[page])return;
    view=pages[page].includes(view)?view:(remembered[page]||pages[page][0]);
    route={page,view};remembered[page]=view;
    document.querySelectorAll('[data-view]').forEach(el=>el.hidden=!(el.dataset.page===page&&el.dataset.view===view));
    document.querySelectorAll('#nav [data-page]').forEach(el=>{if(el.dataset.page===page)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current');});
    $('page-title').textContent=t(page);$('page-subtitle').textContent=t('uiVersion');
    $('subnav').innerHTML=pages[page].map(v=>'<button type="button" role="tab" aria-selected="'+(v===view)+'" data-sub="'+v+'">'+t(v==='save'?'savedReplies':v)+'</button>').join('');
    if(view==='profile'){SX_ID.render();SX_QRUI.draw();}
    if(view==='roles')renderRoles();
    if(view==='subject'&&window.SXSUBJ)SXSUBJ.render();
    if(view==='development')SX_DREAM.fillModels();
    if(view==='journal')SX_JOURNAL.render();
    if(view==='models')renderTariff();
    if(view==='fx'&&window.SXFX)SXFX.render();if(view==='triad'&&window.SXTRIAD)SXTRIAD.render();if(view==='governance'&&window.GOV)GOV.render();if(view==='plugins'&&window.SXPLUG)SXPLUG.render();if(view==='engine'&&window.SXVL)SXVL.render();if(view==='mcp'&&window.SXMCPX)SXMCPX.render();if(view==='echo'&&window.SXECHO)SXECHO.render();
    if(view==='memory')renderMemory();
    if(view==='dictionary')renderDictionary();
    if(view==='history')renderHistory();
    if(view==='save')SX_SAVE.render();
    if(view==='tasks'||view==='day'||view==='lobby')renderTasks();
    if(view==='projects')renderProjects();
    if(view==='tools')renderTools();
    if(view==='skills')renderSkills();
    if(view==='finance')renderFinance();
    if(view==='devices')renderDeviceCards();
    if(view==='diagnostics')renderDiagnostics();
    if(scroll)window.scrollTo({top:0,behavior:'instant'});
    animateWake();
  }
  let toastTimer;
  function note(key){const el=$('canon-toast');el.textContent=t(key);el.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.hidden=true,6000);}
  function prepare(text){go('core','chat');$('chat-inp').value=($('chat-inp').value.trim()?$('chat-inp').value+'\n\n':'')+text;$('chat-inp').focus();}
  const glossary=[
    ['API','Спосіб, яким програми запитують дані або дії одна в одної.','A defined way for programs to request data or actions from each other.'],
    ['Deploy','Розмістити застосунок у середовищі, де ним можна користуватися.','Place an application in an environment where it can be used.'],
    ['Gateway','Проміжний сервіс, який приймає запити й передає їх потрібній системі.','A service that receives requests and forwards them to the appropriate system.'],
    ['Fallback','Резервний варіант, коли основний спосіб не спрацював.','A backup option when the primary approach fails.'],
    ['Token','Фрагмент тексту, яким модель обробляє запит і відповідь. Це не завжди ціле слово.','A piece of text processed by a model. It is not always a whole word.'],
    ['Commit','Збережений набір змін у Git з описом.','A recorded set of changes in Git with a description.'],
    ['Branch','Окрема лінія змін у репозиторії.','A separate line of work in a repository.'],
    ['Merge','Об’єднання змін між гілками.','Combining changes between branches.'],
    ['Repository','Сховище коду та історії його змін.','A store of code and its change history.'],
    ['Pull request','Запит на перегляд та об’єднання змін.','A request to review and merge changes.'],
    ['Frontend','Частина застосунку, з якою взаємодіє користувач.','The part of an app that a user interacts with.'],
    ['Backend','Сервісна частина: обробка запитів, доступ і дані.','The service side: request processing, access control and data.'],
    ['Runtime','Середовище, в якому виконується програма.','The environment in which a program runs.'],
    ['Prompt','Інструкція або запит, який отримує модель.','An instruction or request supplied to a model.'],
    ['Context','Дані, доступні моделі для поточної відповіді.','Data available to the model for its current response.'],
    ['Inference','Обчислення відповіді вже навченою моделлю.','Computing a response using a trained model.'],
    ['Latency','Затримка між запитом і відповіддю.','The delay between a request and its response.'],
    ['Streaming','Отримання відповіді частинами під час її формування.','Receiving a response in chunks as it is generated.'],
    ['SDK','Набір бібліотек та інструментів для роботи з платформою чи пристроєм.','Libraries and tools for working with a platform or device.'],
    ['Bluetooth','Бездротове з’єднання. Доступні функції залежать від профілів і підтримки пристрою.','A wireless connection. Available features depend on device profiles and support.'],
    ['EEG','Запис електричної активності мозку з датчиків. Не читання довільних думок.','Recording brain electrical activity through sensors. Not arbitrary mind reading.'],
    ['RLS','Правила доступу до окремих рядків бази даних.','Rules controlling access to individual database rows.'],
    ['Schema','Структура даних: таблиці, поля та зв’язки.','Data structure: tables, fields and relationships.'],
    ['Migration','Версійна зміна структури бази даних.','A versioned change to a database structure.'],
    ['Vector / embedding','Числове представлення даних для пошуку схожості.','A numeric representation of data for similarity search.'],
    ['MCP','Протокол обміну інструментами й контекстом між застосунком та серверами.','A protocol for sharing tools and context between an application and servers.'],
    ['Skill','Повторно використовуваний спосіб виконання задачі.','A reusable method for performing a task.'],
    ['Tool','Конкретна дія, яку застосунок може виконати.','A specific action an application can execute.'],
    ['Control Plane','Частина системи, що обирає й координує дії.','The part of a system that selects and coordinates actions.'],
    ['Execution Plane','Частина системи, що виконує дозволені дії.','The part of a system that executes authorized actions.'],
    ['Async / await','Спосіб працювати з операціями, результат яких з’явиться пізніше.','A way to work with operations whose result arrives later.'],
    ['Callback','Функція, яку інший код викликає після події або завершення дії.','A function other code calls after an event or operation.'],
    ['CORS','Браузерні правила доступу сторінки до відповідей іншого сервера.','Browser rules controlling access to responses from another origin.'],
    ['Rollback','Повернення до попереднього стану після невдалої зміни.','Returning to an earlier state after an unsuccessful change.'],
    ['Cache','Тимчасово збережені дані для швидшого повторного використання.','Temporarily stored data for faster reuse.']
  ];
  function renderDictionary(){
    const q=$('dictionary-search').value.toLowerCase().trim();
    const mine=(typeof myGlossary!=='undefined'?myGlossary:[]).filter(r=>(r.term+' '+r.translation).toLowerCase().includes(q));
    const rows=glossary.filter(r=>r.join(' ').toLowerCase().includes(q));
    if(!mine.length && !rows.length){$('dictionary-results').innerHTML='<p class="empty-state">'+t('empty')+'</p>';return;}
    let html='';
    if(mine.length){
      html+='<div class="dict-sub">'+bi('Мої слова','My words')+'<button type="button" onclick="clearMyGlossary()">'+bi('очистити','clear')+'</button></div>';
      html+=mine.slice().reverse().map(r=>'<div class="definition mine"><button type="button" class="def-del" data-term="'+escHtml(r.term)+'" data-dir="'+escHtml(r.dir)+'" onclick="removeMyWord(this)" aria-label="'+bi('Видалити','Remove')+'">×</button><strong>'+escHtml(r.term)+'</strong><p>'+escHtml(r.translation)+'</p></div>').join('');
    }
    if(rows.length){
      if(mine.length)html+='<hr style="border:0;border-top:1px solid #30233f;margin:18px 0">';
      html+=rows.map(r=>'<div class="definition"><strong>'+escHtml(r[0])+'</strong><p>'+escHtml(r[lang==='en'?2:1])+'</p></div>').join('');
    }
    $('dictionary-results').innerHTML=html;
  }
  function explain(){const val=$('code-input').value.trim();if(!val){note('needText');return;}const mode=$('code-mode').value,target=$('code-target').value.trim();prepare(bi('Поясни простою українською мовою.','Explain in plain English.')+' '+({explain:'Explain the code or term, then give a small example.',error:'Explain this error, likely causes and steps to verify a fix.',translate:'Translate the code to '+(target||'the requested language')+'; explain semantic differences and how to verify it.'}[mode])+'\n\n'+val);}
  function renderHistory(){const q=$('history-search').value.toLowerCase();$('history-results').innerHTML=chatHistory.filter(m=>String(m.content).toLowerCase().includes(q)).slice(-80).map(m=>'<div class="history-item"><b>'+escHtml(m.role==='user'?bi('Ти','You'):'SINTEZ')+'</b>\n'+escHtml(m.content)+'</div>').join('')||'<p class="empty-state">'+t('empty')+'</p>';}
  function renderMemory(){const m=Memory.state();$('memory-results').innerHTML=[...m.facts.map(f=>f.t),...m.episodes.map(e=>e.s)].reverse().slice(0,100).map(v=>'<div class="history-item">'+escHtml(v)+'</div>').join('')||'<p class="empty-state">'+t('empty')+'</p>';}
  function addFact(){const el=$('memory-input');if(!el.value.trim())return;Memory.addFact(el.value.trim(),['user']);el.value='';renderMemory();}
  let tasks=LS.get('sx_canon_tasks')||[], projects=LS.get('sx_canon_projects')||[], ledger=LS.get('sx_canon_ledger')||[];
  const uid=()=>window.crypto&&crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
  function taskList(){return tasks.map(r=>'<label class="task-item '+(r.done?'done':'')+'"><input type="checkbox" data-task="'+escHtml(r.id)+'" '+(r.done?'checked':'')+'><span>'+escHtml(r.text)+'</span></label>').join('')||'<p class="empty-state">'+t('empty')+'</p>';}
  function renderTasks(){['tasks-list','day-tasks'].forEach(id=>$(id).innerHTML=taskList());const task=tasks.find(x=>!x.done);$('home-task').textContent=task?task.text:t('quickTask');$('home-task-hint').textContent=task?bi('Продовжуй у своєму темпі.','Continue at your own pace.'):t('taskHint');}
  function addTask(){const el=$('task-input');if(!el.value.trim())return;tasks.push({id:uid(),text:el.value.trim().slice(0,1000),done:false,ts:Date.now()});LS.set('sx_canon_tasks',tasks);el.value='';renderTasks();}
  function toggleTask(id,on){const r=tasks.find(x=>x.id===id);if(r){r.done=on;LS.set('sx_canon_tasks',tasks);renderTasks();}}
  function addProject(){const el=$('project-input');if(!el.value.trim())return;projects.push({id:uid(),name:el.value.trim().slice(0,200),ts:Date.now()});LS.set('sx_canon_projects',projects);el.value='';renderProjects();}
  function renderProjects(){$('projects-list').innerHTML=projects.map(p=>'<article class="canon-card"><span class="tag">'+t('local')+'</span><h3>'+escHtml(p.name)+'</h3><button class="btn" data-project="'+escHtml(p.id)+'">'+t('explain')+'</button></article>').join('')||'<p class="empty-state">'+t('empty')+'</p>';}
  function renderTools(){const a=[['Dialogue + Media','chat','core',bi('Текст, голос і вкладення через наявну модель.','Text, voice and attachments through the existing model.')],['Memory','memory','sintez',t('memoryHint')],['Camera','devices','system',t('sensorsHint')],['DreamLayer','development','sintez',bi('Розбір діалогу через підключену модель.','Dialogue review through a connected model.')]];$('tools-list').innerHTML=a.map(r=>'<article class="canon-card"><h3>'+r[0]+'</h3><p>'+r[3]+'</p><button class="btn" data-go="'+r[2]+':'+r[1]+'">'+bi('Відкрити','Open')+'</button></article>').join('')+'<article class="canon-card"><h3>Web / MCP / Scheduler</h3><span class="tag">'+t('planned')+'</span><p>'+bi('У цій базі немає виконуваного ToolBus для цих дій.','This baseline has no executable ToolBus for these actions.')+'</p></article>';}
  const skillDefs=[['reason','Декомпозиція','Decomposition','Break the task into verifiable steps.'],['code','Рев’ю коду','Code review','Review code for correctness, regressions and a minimal fix.'],['evidence','Перевірка доказів','Evidence review','Separate supported facts, assumptions and unresolved questions. Never invent sources.'],['budget','Розрахунок бюджету','Budget calculation','Show units, assumptions and reproducible calculations.'],['writing','Редагування тексту','Writing','Use clear natural language and preserve the user intent.']];
  const skillMap=LS.get('sx_canon_skills')||{};
  function renderSkills(){$('skill-role').textContent=activeRole.name;$('skills-list').innerHTML=skillDefs.map(s=>'<label class="task-item"><input type="checkbox" data-skill="'+s[0]+'" '+((skillMap[activeRole.id]||[]).includes(s[0])?'checked':'')+'><span>'+s[lang==='en'?2:1]+'</span></label>').join('');}
  function skillPrompt(){return skillDefs.filter(s=>(skillMap[activeRole.id]||[]).includes(s[0])).map(s=>s[3]).join('\n');}
  function addLedger(){const a=$('ledger-amount').value.trim().replace(',','.');if(!/^\d+(\.\d{1,2})?$/.test(a)||+a<=0||+a>1e10){note('badAmount');return;}ledger.push({id:uid(),cents:Math.round(+a*100)*($('ledger-kind').value==='expense'?-1:1),note:$('ledger-note').value.trim().slice(0,500),ts:Date.now()});LS.set('sx_canon_ledger',ledger);$('ledger-amount').value='';$('ledger-note').value='';renderFinance();}
  function money(n){return new Intl.NumberFormat(lang==='en'?'en-US':'uk-UA',{style:'currency',currency:'UAH'}).format(n/100);}
  function renderFinance(){$('ledger-balance').textContent=money(ledger.reduce((n,r)=>n+r.cents,0));$('ledger-list').innerHTML=ledger.slice().reverse().map(r=>'<div class="device-row"><span>'+escHtml(r.note||t(r.cents<0?'expense':'income'))+'</span><strong style="color:'+(r.cents<0?'#ffb693':'#71e0b6')+'">'+money(r.cents)+'</strong></div>').join('')||'<p class="empty-state">'+t('empty')+'</p>';}
  const deviceTypes=['glasses','headphones','watch','eeg'];
  function renderDeviceCards(){$('device-cards').innerHTML=deviceTypes.map(k=>'<article class="canon-card"><h3>'+t(k)+'</h3><span class="tag">'+t('planned')+'</span><p>'+t('modelNeeded')+'</p><button class="btn purple" data-preview="'+k+'">'+t('devicePreview')+'</button></article>').join('');}
  function previewDevice(kind){document.querySelectorAll('[data-accessory]').forEach(el=>el.hidden=el.dataset.accessory!==kind);$('av-sphere').classList.toggle('preview-active',!!kind);$('preview-note').hidden=!kind;go('home','lobby');}
  function renderDiagnostics(){const rows=[['Local storage',LS.persistent()?bi('Доступне','Available'):t('storageWarn')],['Camera / microphone',navigator.mediaDevices?bi('API доступний; дозвіл окремо','API available; permission is separate'):t('noMedia')],['Bluetooth',navigator.bluetooth?bi('API доступний; адаптер не підключено','API available; adapter not connected'):bi('API недоступний у цьому браузері','API unavailable in this browser')],['Session sync',t('planned')],['LLM',LLMHub.ready()?bi('Налаштовано, відповідь не перевірена','Configured; response not verified'):t('noProvider')]];$('diagnostics-list').innerHTML=rows.map(r=>'<div class="history-item"><b>'+r[0]+'</b>\n'+r[1]+'</div>').join('');}
  function exportData(){const keys=['sx_identity_v1','sx_memory_v1','sx_saved_replies_v1','sx_chat_v1','sx_journal_v1','sx_canon_tasks','sx_canon_projects','sx_canon_ledger','sx_canon_skills','sx_journal2_v1','sx_projects_v2','sx_tasks_v2','sx_lab_v1','sx_fin_v2','sx_sec_v1'];const data={format:'sintez-canon-export-v1',createdAt:new Date().toISOString(),identity:SX_ID.get(),data:{}};keys.forEach(k=>{const v=LS.get(k);if(v!==null)data.data[k]=v;});const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='SINTEZ_DATA_'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  // Media access is session-only. Late permission results are invalidated by stop.
  let camEpoch=0,camPending=false,previewOn=false,mediaDevices=[],successUntil=0,errorUntil=0,lastState='';
  async function camera(){
    if(camStream||camPending){stopCameraSafe();return;}
    if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){note('noMedia');return;}
    const ticket=++camEpoch;camPending=true;updateSensors();
    try{
      const source=$('camera-source').value;
      const video=source==='user'||source==='environment'?{facingMode:{ideal:source},width:{ideal:960},height:{ideal:720}}:{deviceId:{exact:source},width:{ideal:960}};
      const stream=await navigator.mediaDevices.getUserMedia({video,audio:false});
      if(ticket!==camEpoch){stream.getTracks().forEach(t=>t.stop());return;}
      camStream=stream;
      stream.getTracks().forEach(track=>track.addEventListener('ended',()=>{if(camStream===stream)stopCameraSafe();}));
      $('capture-video').srcObject=stream;await $('capture-video').play();
      if(ticket!==camEpoch)return;
      $('camera-preview').srcObject=stream;camPending=false;updateSensors();enumerate();
    }catch(e){if(ticket===camEpoch){stopCameraSafe();errorUntil=Date.now()+4000;note('cameraDenied');}}
  }
  function stopCameraSafe(){++camEpoch;camPending=false;if(camStream)camStream.getTracks().forEach(t=>t.stop());camStream=null;['capture-video','camera-preview'].forEach(id=>{$(id).srcObject=null;});previewOn=false;$('camera-preview').hidden=true;updateSensors();}
  function togglePreview(){if(!camStream)return;previewOn=!previewOn;$('camera-preview').hidden=!previewOn;if(previewOn)$('camera-preview').play().catch(()=>{});$('preview-btn').textContent=t(previewOn?'hidepreview':'preview');}
  async function frame(){const v=$('capture-video');if(!camStream||v.readyState<2||!v.videoWidth){note('cameraNoFrame');return;}const epoch=camEpoch,cv=$('snap-canvas'),scale=Math.min(1,960/v.videoWidth);cv.width=Math.round(v.videoWidth*scale);cv.height=Math.round(v.videoHeight*scale);cv.getContext('2d').drawImage(v,0,0,cv.width,cv.height);const blob=await new Promise(resolve=>cv.toBlob(resolve,'image/jpeg',.82));if(!blob||epoch!==camEpoch)return;if(typeof window.handleChatAttach==='function')await window.handleChatAttach([new File([blob],'camera-'+Date.now()+'.jpg',{type:'image/jpeg'})]);go('core','chat');if(!$('chat-inp').value)$('chat-inp').value=bi('Опиши, що видно на цьому кадрі. Якщо щось неясно, скажи про це.','Describe what is visible in this frame. State any uncertainty.');note('snapshotReady');}
  async function voice(){if(!window.SXVoice){note('voiceLoading');return;}await SXVoice.API.pttToggle();updateSensors();}
  async function stopAll(){stopCameraSafe();if(window.SXVoice){await SXVoice.API.cancel();}updateSensors();}
  async function enumerate(){if(!navigator.mediaDevices||!navigator.mediaDevices.enumerateDevices){$('detected-devices').textContent=t('noMedia');return;}try{mediaDevices=await navigator.mediaDevices.enumerateDevices();['camera-source','mic-source'].forEach(id=>{const sel=$(id),old=sel.value;sel.querySelectorAll('[data-detected]').forEach(el=>el.remove());mediaDevices.filter(d=>d.kind===(id==='camera-source'?'videoinput':'audioinput')&&d.deviceId).forEach((d,i)=>{const o=document.createElement('option');o.value=d.deviceId;o.dataset.detected='1';o.textContent=d.label||t('deviceUnknown')+' '+(i+1);sel.appendChild(o);});if([...sel.options].some(o=>o.value===old))sel.value=old;});$('detected-devices').textContent=mediaDevices.length?mediaDevices.map(d=>(d.label||t('deviceUnknown'))+' · '+d.kind).join('\n'):t('noDevices');}catch(e){$('detected-devices').textContent=t('noDevices');}}
  function updateSensors(){const mic=!!(window.SXVoice&&SXVoice.REC.on);const speech=!!(window.SXVoice&&SXVoice.TTS.speaking);const state=isTyping?'thinking':mic?'listening':speech?'speaking':Date.now()<errorUntil?'error':Date.now()<successUntil?'success':'ready';
    if(state!==lastState){lastState=state;$('av-sphere').dataset.state=state;}
    $('av-status').textContent=t(state);$('camera-pill').textContent=t(camPending?'pending':camStream?'camon':'camoff');$('camera-pill').classList.toggle('live',!!camStream);$('mic-pill').textContent=t(mic?'micon':'micoff');$('mic-pill').classList.toggle('live',mic);
    $('camera-btn').setAttribute('aria-pressed',String(!!camStream||camPending));$('voice-btn').setAttribute('aria-pressed',String(mic));$('preview-btn').disabled=!camStream;$('frame-btn').disabled=!camStream;
    $('preview-btn').textContent=t(previewOn?'hidepreview':'preview');$('sensor-global').hidden=!(mic||camStream||camPending||speech);$('sensor-global-text').textContent=[camPending?t('pending'):camStream?t('camon'):'',mic?t('micon'):'',speech?t('speaking'):''].filter(Boolean).join(' · ');
    $('home-tokens').textContent=(SX_ID.get().tokIn+SX_ID.get().tokOut).toLocaleString();$('home-rating').textContent=SX_ID.rating().pct+'%';
  }
  // Bounded canvas loop; pauses away from Home and for background documents.
  let raf=0,lastFrame=0;const reduced=(window.matchMedia?window.matchMedia('(prefers-reduced-motion: reduce)'):{matches:false,addEventListener:function(){},addListener:function(){}});
  function paint(time){const cv=$('solar-canvas'),ctx=cv.getContext('2d');if(!ctx)return;const level=window.SXVoice&&SXVoice.REC.on?SXVoice.REC.level||0:0;const n=32,c=280,r=225+Math.min(1,level)*20,tm=reduced.matches?0:time*.00012;ctx.clearRect(0,0,560,560);const pts=[];const palette=['#6cecf2','#af79f9','#ec7fbf','#80eed1','#f0c77e'];
    for(let i=0;i<n;i++){const angle=i/n*Math.PI*2+tm*(i%2?1:-.4);const radius=r*(.70+.25*Math.sin(i*2.3+tm*.7));pts.push({x:c+Math.cos(angle)*radius,y:c+Math.sin(angle)*radius,col:palette[i%palette.length]});}
    ctx.lineWidth=.9;for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){const d=Math.hypot(pts[i].x-pts[j].x,pts[i].y-pts[j].y);if(d<110){ctx.globalAlpha=(1-d/110)*.35;ctx.strokeStyle=pts[i].col;ctx.beginPath();ctx.moveTo(pts[i].x,pts[i].y);ctx.lineTo(pts[j].x,pts[j].y);ctx.stroke();}}
    ctx.globalAlpha=1;pts.forEach((p,i)=>{ctx.shadowColor=p.col;ctx.shadowBlur=14;ctx.fillStyle=p.col;ctx.beginPath();ctx.arc(p.x,p.y,i%5===0?5:3,0,Math.PI*2);ctx.fill();});ctx.shadowBlur=0;
  }
  function animate(time){raf=0;if(document.hidden||route.page!=='home'||route.view!=='lobby')return;if(time-lastFrame>40){paint(time);lastFrame=time;}if(!reduced.matches)raf=requestAnimationFrame(animate);}
  function animateWake(){if(raf)cancelAnimationFrame(raf);raf=0;if(!document.hidden&&route.page==='home'&&route.view==='lobby'){paint(performance.now());if(!reduced.matches)raf=requestAnimationFrame(animate);}}
  function init(){
    new MutationObserver(queueLegacy).observe(document.querySelector('.app'),{childList:true,subtree:true,characterData:true});
    applyLang();$('language').addEventListener('change',e=>setLang(e.target.value));
    $('nav').addEventListener('click',e=>{const b=e.target.closest('[data-page]');if(b)go(b.dataset.page);});
    $('subnav').addEventListener('click',e=>{const b=e.target.closest('[data-sub]');if(b)go(route.page,b.dataset.sub);});
    document.addEventListener('click',e=>{const g=e.target.closest('[data-go]');if(g){const [p,v]=g.dataset.go.split(':');go(p,v);}const d=e.target.closest('[data-preview]');if(d)previewDevice(d.dataset.preview);const p=e.target.closest('[data-project]');if(p){const project=projects.find(x=>x.id===p.dataset.project);prepare(bi('Допоможи спланувати проєкт: ','Help plan this project: ')+project.name);}});
    document.addEventListener('change',e=>{if(e.target.dataset.task)toggleTask(e.target.dataset.task,e.target.checked);if(e.target.dataset.skill){let s=skillMap[activeRole.id]||[];s=e.target.checked?[...new Set([...s,e.target.dataset.skill])]:s.filter(k=>k!==e.target.dataset.skill);skillMap[activeRole.id]=s;LS.set('sx_canon_skills',skillMap);}});
    $('dictionary-search').addEventListener('input',renderDictionary);$('history-search').addEventListener('input',renderHistory);
    $('av-sphere').addEventListener('dblclick',()=>window.SXVoice&&SXVoice.TTS.stop());
    $('camera-source').addEventListener('change',()=>stopCameraSafe());$('mic-source').addEventListener('change',()=>{if(window.SXVoice)SXVoice.cfg.inputDevice=$('mic-source').value;});
    window.addEventListener('sintez:exchange',()=>{successUntil=Date.now()+4000;updateSensors();});
    window.addEventListener('sintez:error',()=>{errorUntil=Date.now()+5000;updateSensors();});
    document.addEventListener('visibilitychange',()=>{if(document.hidden)stopAll();animateWake();});window.addEventListener('pagehide',stopAll);
    window.addEventListener('sintez:role',()=>{if(route.view==='skills')renderSkills();});
    if(navigator.mediaDevices&&typeof navigator.mediaDevices.addEventListener==='function'){try{navigator.mediaDevices.addEventListener('devicechange',enumerate);}catch(e){}}
    go('home','lobby');renderDeviceCards();setInterval(updateSensors,250);updateSensors();
    if(!LS.persistent())note('storageWarn');
    const splash=$('splash');if(splash){splash.classList.add('out');setTimeout(()=>splash.remove(),950);}
  }
  document.addEventListener('DOMContentLoaded',init,{once:true});
  return {t,bi,go,setLang,prepare,note,explain,addFact,addTask,addProject,addLedger,exportData,camera,stopCamera:stopCameraSafe,frame,togglePreview,voice,stopAll,enumerate,previewDevice,skillPrompt,lang:()=>lang,renderDictionary};
})();
