
/* Каталоги моделей сверены с документацией провайдеров 15.08.2026.
   Живой список подтягивается из GET {base}/models при «ПРОВЕРИТЬ» и имеет
   приоритет над этим списком. deprecated[] — модели, о снятии которых
   провайдер объявил: UI предупредит, если такая выбрана.
   Синхронизировано с mainline (MegaLab_SintezCore_3_9_2/392) 2026-09-12. */
/* ══ КАТАЛОГ ХАРАКТЕРИСТИК МОДЕЛЕЙ ═══════════════════════════════════════════
   Ориентир по классу модели внутри семейства провайдера, а не выгрузка
   спецификации от вендора. Точные лимиты, цены и доступность смотри в консоли
   провайдера — здесь только назначение и когда модель уместна.            */
const MODEL_INFO = {
  /* ── OpenAI ── */
  'gpt-5.6-sol':          {tier:'FLAGSHIP', t:'Старший профиль линейки 5.6. Самые длинные цепочки рассуждений, лучше всех держит многошаговые задачи и большой контекст.', use:'Архитектура, сложный анализ, задачи где цена ошибки выше цены токенов.', cost:'высокая'},
  'gpt-5.6':              {tier:'FLAGSHIP', t:'Базовый флагман 5.6. Сбалансирован между качеством рассуждения и скоростью.', use:'Основная рабочая модель для диалога, кода и разбора документов.', cost:'высокая'},
  'gpt-5.6-terra':        {tier:'FLAGSHIP', t:'Профиль 5.6, настроенный на приземлённые, фактологичные ответы с меньшей склонностью к домыслам.', use:'Отчёты, факты, когда нужна сухая точность.', cost:'высокая'},
  'gpt-5.6-luna':         {tier:'FLAGSHIP', t:'Профиль 5.6 с более свободным, креативным стилем генерации.', use:'Тексты, идеи, нестандартные формулировки.', cost:'высокая'},
  'gpt-5.6-cyber':        {tier:'CODE',     t:'Профиль 5.6 с уклоном в инженерию и безопасность кода.', use:'Ревью, рефакторинг, разбор уязвимостей.', cost:'высокая'},
  'gpt-5.5':              {tier:'FLAGSHIP', t:'Предыдущее поколение флагмана. Стабильнее по поведению, дешевле 5.6.', use:'Когда важна предсказуемость ответа, а не последние улучшения.', cost:'средняя'},
  'gpt-5.4':              {tier:'BALANCED', t:'Зрелая универсальная модель. Хорошее соотношение качество/цена.', use:'Повседневный диалог и типовые задачи.', cost:'средняя'},
  'gpt-5.4-mini':         {tier:'FAST',     t:'Облегчённая 5.4: заметно быстрее и дешевле, слабее на длинных рассуждениях.', use:'Фоновые задачи, классификация, черновики, DreamLayer.', cost:'низкая'},
  'gpt-5.4-nano':         {tier:'NANO',     t:'Минимальный класс. Максимальная скорость, минимальная глубина.', use:'Теги, короткие ответы, разбор на лету.', cost:'минимальная'},
  'gpt-5.3-codex':        {tier:'CODE',     t:'Специализация на коде: генерация, правка, длинные патчи, следование структуре репозитория.', use:'Программирование, рефакторинг, миграции.', cost:'средняя'},
  'gpt-5.2-chat-latest':  {tier:'CHAT',     t:'Диалоговый профиль 5.2, регулярно обновляется вендором. Поведение может меняться без предупреждения.', use:'Разговорный интерфейс, не для воспроизводимых пайплайнов.', cost:'средняя'},
  'gpt-5.2-mini':         {tier:'FAST',     t:'Дешёвая рабочая лошадка прошлого поколения.', use:'Массовые операции, суммаризация.', cost:'низкая'},
  'gpt-5.2-nano':         {tier:'NANO',     t:'Самый дешёвый класс 5.2.', use:'Маршрутизация запросов, простые ответы.', cost:'минимальная'},
  'gpt-4.1':              {tier:'LEGACY',   t:'Проверенное поколение 4.x. Хорошо документировано, много готовых промптов.', use:'Совместимость со старыми сценариями.', cost:'средняя'},
  'gpt-4.1-mini':         {tier:'LEGACY',   t:'Лёгкая 4.1. Дёшево и предсказуемо.', use:'Простые задачи, бюджетный фон.', cost:'низкая'},

  /* ── Anthropic ── */
  'claude-opus-5':        {tier:'FLAGSHIP', t:'Старшая модель Claude. Сильнейшая в длинных документах, аккуратных рассуждениях и следовании инструкциям.', use:'Сложный анализ, аудит архитектуры, большие тексты.', cost:'высокая'},
  'claude-sonnet-5':      {tier:'BALANCED', t:'Рабочий баланс Anthropic: почти уровень Opus при заметно меньшей цене и задержке.', use:'Основная модель для кода и диалога.', cost:'средняя'},
  'claude-fable-5':       {tier:'SPECIAL',  t:'Профиль Mythos-класса с дополнительными предохранителями. Часть запросов маршрутизируется на Opus 5.', use:'Экспериментальные и творческие задачи.', cost:'высокая'},
  'claude-haiku-4-5-20251001':{tier:'FAST', t:'Быстрая и дешёвая модель Anthropic с фиксированной датой сборки — поведение стабильно во времени.', use:'Фон, классификация, воспроизводимые пайплайны.', cost:'низкая'},

  /* ── Groq ── */
  'openai/gpt-oss-120b':  {tier:'OPEN',     t:'Открытая модель 120B на инференсе Groq. Очень высокая скорость выдачи токенов.', use:'Когда нужна скорость и открытые веса.', cost:'низкая'},
  'openai/gpt-oss-20b':   {tier:'OPEN',     t:'Младшая открытая модель 20B. Слабее по рассуждению, ещё быстрее.', use:'Простые задачи в реальном времени.', cost:'минимальная'},
  'qwen/qwen3.6-27b':     {tier:'OPEN',     t:'Qwen 27B: сильна в многоязычности и коде для своего размера.', use:'Мультиязычные задачи, бюджетный код.', cost:'низкая'},
  'groq/compound':        {tier:'AGENT',    t:'Составная система Groq: модель + встроенные инструменты (поиск, исполнение) на стороне провайдера.', use:'Задачи, где нужен внешний поиск без своего тулбаса.', cost:'средняя'},
  'groq/compound-mini':   {tier:'AGENT',    t:'Облегчённая составная система с меньшей задержкой.', use:'Быстрые агентные запросы.', cost:'низкая'},
  'whisper-large-v3':     {tier:'AUDIO',    t:'Распознавание речи. Не генерирует текст-ответы — только транскрипция.', use:'STT для голосового ввода.', cost:'низкая'},
  'whisper-large-v3-turbo':{tier:'AUDIO',   t:'Ускоренный вариант Whisper, чуть ниже точность на шумном аудио.', use:'Быстрый STT в реальном времени.', cost:'минимальная'},

  /* ── Google ── */
  'gemini-3.7-flash':     {tier:'FAST',     t:'Актуальная быстрая модель Google. Очень большой контекст и нативная мультимодальность.', use:'Длинные документы, изображения, видео-кадры.', cost:'низкая'},
  'gemini-3.6-flash':     {tier:'FAST',     t:'Предыдущая Flash, проверенная в бою. Отличное соотношение цена/контекст.', use:'Повседневная работа, бесплатный тариф AI Studio.', cost:'низкая'},
  'gemini-3.5-flash':     {tier:'FAST',     t:'Стабильная Flash прошлого поколения.', use:'Совместимость, фоновые задачи.', cost:'низкая'},
  'gemini-3.5-flash-lite':{tier:'NANO',     t:'Урезанная Flash: минимальная задержка и цена.', use:'Маршрутизация, теги, короткие ответы.', cost:'минимальная'},
  'gemini-3.1-flash-lite':{tier:'NANO',     t:'Бюджетный класс 3.1.', use:'Массовые простые операции.', cost:'минимальная'},
  'gemini-3.1-pro-preview':{tier:'FLAGSHIP',t:'Pro-класс Google в статусе preview. Глубже рассуждает, но API может меняться.', use:'Сложный анализ; не для продакшена.', cost:'высокая'},
  'gemini-3-flash-preview':{tier:'PREVIEW', t:'Превью-сборка Flash. Может быть отключена вендором без уведомления.', use:'Тесты новых возможностей.', cost:'низкая'},
  'gemini-2.5-flash':     {tier:'LEGACY',   t:'Поколение 2.5, широко задокументировано.', use:'Старые сценарии и промпты.', cost:'низкая'},
  'gemini-2.5-pro':       {tier:'LEGACY',   t:'Pro прошлого поколения. Сильное рассуждение, выше цена и задержка.', use:'Когда нужен проверенный Pro-профиль.', cost:'высокая'},

  /* ── xAI ── */
  'grok-4.20-multi-agent-0309':{tier:'AGENT',t:'Мульти-агентный режим Grok: несколько параллельных проходов со сведением результата. Дольше и дороже одиночного вызова.', use:'Трудные задачи, где нужен перекрёстный разбор.', cost:'высокая'},
  'grok-4.20-0309-reasoning':{tier:'REASON', t:'Режим с явной цепочкой рассуждений. Медленнее, но точнее на логике и математике.', use:'Доказательства, отладка логики, планирование.', cost:'высокая'},
  'grok-4.20-0309-non-reasoning':{tier:'FAST',t:'Тот же снимок без расширенного рассуждения — быстрый ответ.', use:'Диалог, где глубина не нужна.', cost:'средняя'},
  'grok-4.7':             {tier:'FLAGSHIP', t:'Актуальный флагман xAI (21.09.2026): код, агентные задачи, контекст 500k, 4 уровня рассуждения.', use:'Код, долгие агентные цепочки, работа с документами.', cost:'средняя'},
  'grok-4.6':             {tier:'BALANCED', t:'Предыдущий флагман xAI. Свежие данные, свободный стиль ответа.', use:'Общие задачи, работа с текущими событиями.', cost:'средняя'},
  'grok-4.5':             {tier:'BALANCED', t:'Стабильное предыдущее поколение, рекомендованный путь миграции с grok-4.', use:'Рабочая модель по умолчанию у xAI.', cost:'средняя'},
  'grok-4.3':             {tier:'LEGACY',   t:'Более старая сборка линейки 4.', use:'Совместимость.', cost:'средняя'},
  'grok-4.20':            {tier:'FLAGSHIP', t:'Базовый профиль ветки 4.20 без явного выбора режима рассуждения.', use:'Универсальные задачи.', cost:'средняя'},
  'grok-build-0.1':       {tier:'CODE',     t:'Профиль под сборку приложений и генерацию проектов целиком. Ранняя версия.', use:'Прототипирование, скелеты проектов.', cost:'средняя'},
  'grok-imagine-image':   {tier:'IMAGE',    t:'Генерация изображений. Текстовый чат через неё не работает.', use:'Картинки по описанию.', cost:'за изображение'},
  'grok-imagine-image-2.0':{tier:'IMAGE',   t:'Второе поколение генератора изображений: точнее следует промпту.', use:'Иллюстрации, концепты.', cost:'за изображение'},
  'grok-imagine-image-quality':{tier:'IMAGE',t:'Режим повышенного качества: дольше и дороже за кадр.', use:'Финальные рендеры.', cost:'за изображение'},
  'grok-imagine-video':   {tier:'VIDEO',    t:'Генерация короткого видео. Не для текстовых ответов.', use:'Видео-вставки.', cost:'за ролик'},
  'grok-imagine-video-1.5':{tier:'VIDEO',   t:'Обновлённый видео-генератор: лучше движение и связность кадров.', use:'Видео-вставки повышенного качества.', cost:'за ролик'},

  /* ── DeepSeek ── */
  'deepseek-chat':        {tier:'BALANCED', t:'Универсальная модель DeepSeek с очень низкой ценой за токен.', use:'Бюджетный основной канал, большие объёмы текста.', cost:'минимальная'},
  'deepseek-reasoner':    {tier:'REASON',   t:'Режим с длинной цепочкой рассуждений. Ответ приходит дольше, в выдаче могут быть шаги размышления.', use:'Математика, логика, разбор сложных ошибок.', cost:'низкая'},

  /* ── Mistral ── */
  'mistral-large-latest': {tier:'FLAGSHIP', t:'Старшая модель Mistral. Плавающий тег latest — версия меняется со временем.', use:'Европейский хостинг, сложные задачи.', cost:'средняя'},
  'mistral-medium-latest':{tier:'BALANCED', t:'Средний класс: разумный компромисс цены и качества.', use:'Повседневные задачи.', cost:'низкая'},
  'mistral-small-latest': {tier:'FAST',     t:'Лёгкая модель с низкой задержкой.', use:'Фон, классификация.', cost:'минимальная'},
  'codestral-latest':     {tier:'CODE',     t:'Кодовая специализация Mistral: автодополнение и генерация по многим языкам.', use:'Программирование, FIM-подсказки.', cost:'низкая'},
  'open-mistral-nemo':    {tier:'OPEN',     t:'Открытая компактная модель. Можно поднять локально.', use:'Бюджет и офлайн-сценарии.', cost:'минимальная'},

  /* ── Perplexity ── */
  'sonar':                {tier:'SEARCH',   t:'Модель с обязательным веб-поиском: отвечает по свежим источникам и даёт ссылки.', use:'Актуальные факты, проверка новостей.', cost:'низкая'},
  'sonar-pro':            {tier:'SEARCH',   t:'Расширенный поиск: больше источников и глубже разбор.', use:'Обзоры рынка, сравнение источников.', cost:'средняя'},
  'sonar-reasoning':      {tier:'SEARCH',   t:'Поиск плюс цепочка рассуждений над найденным.', use:'Аналитика по свежим данным.', cost:'средняя'},
  'sonar-reasoning-pro':  {tier:'SEARCH',   t:'Максимальный режим поиск+рассуждение.', use:'Сложные исследовательские запросы.', cost:'высокая'},
  'sonar-deep-research':  {tier:'SEARCH',   t:'Долгий автономный обход множества источников. Ответ может идти минутами.', use:'Полноценный research-отчёт.', cost:'высокая'},

  /* ── Cohere ── */
  'command-a-03-2025':    {tier:'BALANCED', t:'Актуальная Command с фиксированной датой сборки. Сильна в RAG и работе с документами.', use:'Поиск по базе знаний, цитирование.', cost:'средняя'},
  'command-r-plus':       {tier:'BALANCED', t:'RAG-ориентированная модель с поддержкой инструментов.', use:'Документы, структурированные ответы.', cost:'средняя'},
  'command-r':            {tier:'FAST',     t:'Младшая Command: дешевле и быстрее.', use:'Лёгкий RAG, суммаризация.', cost:'низкая'},

  /* ── OpenRouter / Together ── */
  'meta-llama/llama-3.3-70b-instruct:free':{tier:'OPEN',t:'Бесплатный маршрут Llama 3.3 70B через OpenRouter. Есть лимиты и очереди, доступность не гарантирована.', use:'Тесты без затрат.', cost:'бесплатно'},
  'Qwen/Qwen3-235B-A22B-Instruct':{tier:'OPEN',t:'Крупная MoE-модель Qwen: активна лишь часть параметров, поэтому дешевле плотной модели такого масштаба.', use:'Сложные задачи на открытых весах.', cost:'средняя'},
  'meta-llama/Llama-3.3-70B-Instruct-Turbo':{tier:'OPEN',t:'Llama 70B в ускоренном инференсе Together.', use:'Открытая альтернатива коммерческим моделям.', cost:'низкая'},

  /* ── Локальные ── */
  'llama3.3':             {tier:'LOCAL',    t:'Llama 3.3 локально через Ollama. Данные не покидают машину; скорость зависит от GPU/RAM.', use:'Приватные задачи, офлайн.', cost:'бесплатно'},
  'qwen3':                {tier:'LOCAL',    t:'Qwen 3 локально. Хорошая многоязычность для локального класса.', use:'Офлайн-работа с текстом.', cost:'бесплатно'},
  'gpt-oss:20b':          {tier:'LOCAL',    t:'Открытая 20B локально. Требует заметной видеопамяти.', use:'Локальный основной канал.', cost:'бесплатно'},
  'mistral':              {tier:'LOCAL',    t:'Компактная Mistral локально. Запускается почти везде.', use:'Слабое железо.', cost:'бесплатно'},
  'phi4':                 {tier:'LOCAL',    t:'Малая модель с упором на рассуждение при небольшом размере.', use:'Ноутбук без дискретной GPU.', cost:'бесплатно'},
  'local-model':          {tier:'LOCAL',    t:'Плейсхолдер LM Studio: реальная модель — та, что загружена в сервере LM Studio.', use:'Локальный сервер.', cost:'бесплатно'}
};
const MODEL_TIER_META = {
  FLAGSHIP:{c:'#00f5ff',n:'ФЛАГМАН'}, BALANCED:{c:'#7fffd4',n:'БАЛАНС'},
  FAST:{c:'#00ff88',n:'БЫСТРАЯ'},     NANO:{c:'#9dffb5',n:'МИНИ'},
  CODE:{c:'#a855f7',n:'КОД'},         REASON:{c:'#c084fc',n:'РАССУЖДЕНИЕ'},
  SEARCH:{c:'#ffb300',n:'ПОИСК'},     AGENT:{c:'#ff9de0',n:'АГЕНТ'},
  OPEN:{c:'#8bd3ff',n:'ОТКРЫТАЯ'},    LOCAL:{c:'#9fe8c0',n:'ЛОКАЛЬНАЯ'},
  AUDIO:{c:'#ffd27f',n:'АУДИО'},      IMAGE:{c:'#ff8fb1',n:'ИЗОБРАЖЕНИЕ'},
  VIDEO:{c:'#ff7f7f',n:'ВИДЕО'},      CHAT:{c:'#b5ffb5',n:'ДИАЛОГ'},
  LEGACY:{c:'#8b94af',n:'ПРЕДЫДУЩЕЕ'},PREVIEW:{c:'#ffa8f0',n:'PREVIEW'},
  SPECIAL:{c:'#d7b3ff',n:'ОСОБАЯ'},   UNKNOWN:{c:'#8b94af',n:'НЕТ ОПИСАНИЯ'}
};
/* Характеристика модели: точное совпадение → эвристика по имени → честное «нет данных» */
function modelInfo(model){
  if(!model) return null;
  var m=String(model).trim();
  if(MODEL_INFO[m]) return MODEL_INFO[m];
  var bare=m.indexOf('/')>=0?m.split('/').pop():m;
  if(MODEL_INFO[bare]) return MODEL_INFO[bare];
  var lc=m.toLowerCase(), guess=null;
  /* токен считается только как отдельное слово: "gemini" не должен читаться как "mini" */
  var tok=function(re){ return new RegExp('(^|[^a-z0-9])(' + re + ')([^a-z0-9]|$)').test(lc); };
  if(tok('nano|lite'))            guess={tier:'NANO',    t:'Минимальный класс линейки: максимальная скорость, наименьшая глубина рассуждения.'};
  else if(tok('mini|small|turbo|flash|fast|haiku')) guess={tier:'FAST', t:'Облегчённый профиль: быстрее и дешевле старшей модели, слабее на длинных рассуждениях.'};
  else if(tok('code|codex|codestral|coder')) guess={tier:'CODE',    t:'Профиль со специализацией на коде.'};
  else if(tok('reason|reasoning|think|thinking|r1')) guess={tier:'REASON',  t:'Режим с расширенной цепочкой рассуждений: медленнее, точнее на логике.'};
  else if(tok('sonar|search')||/perplex/.test(lc)) guess={tier:'SEARCH',t:'Модель с обязательным веб-поиском и ссылками на источники.'};
  else if(/whisper/.test(lc)||tok('audio|tts|stt|speech')) guess={tier:'AUDIO',t:'Аудио-модель: распознавание или синтез речи, не текстовый чат.'};
  else if(tok('image|imagine|dall|dall-e|flux')) guess={tier:'IMAGE',t:'Генерация изображений, не текстовые ответы.'};
  else if(tok('video|sora|veo')) guess={tier:'VIDEO',   t:'Генерация видео, не текстовые ответы.'};
  else if(tok('opus|pro|large|ultra|max|sonnet')) guess={tier:'FLAGSHIP',t:'Старший профиль линейки: максимум качества, выше цена и задержка.'};
  if(guess){ guess.use='Оценка по имени модели, а не описание вендора. Точные лимиты и цену смотри в консоли провайдера.'; guess.cost='—'; guess.guessed=true; return guess; }
  return {tier:'UNKNOWN', t:'Описания для этой модели в каталоге нет.', use:'Проверь документацию провайдера: лимиты контекста, цену и поддержку инструментов.', cost:'—', guessed:true};
}
function modelDescHtml(model){
  var i=modelInfo(model);
  if(!i) return '<div class="prov-mdesc empty">Модель не выбрана — характеристика появится после выбора.</div>';
  var meta=MODEL_TIER_META[i.tier]||MODEL_TIER_META.UNKNOWN;
  var esc=function(x){return String(x==null?'':x).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');};
  return '<div class="prov-mdesc'+(i.guessed?' guessed':'')+'" style="--mt:'+meta.c+'">'+
    '<div class="pm-head"><span class="pm-tier">'+meta.n+'</span><span class="pm-name">'+esc(model)+'</span>'+
    (i.cost&&i.cost!=='—'?'<span class="pm-cost">цена: '+esc(i.cost)+'</span>':'')+'</div>'+
    '<div class="pm-t">'+esc(i.t)+'</div>'+
    (i.use?'<div class="pm-use"><b>Когда брать:</b> '+esc(i.use)+'</div>':'')+
    (i.guessed?'<div class="pm-guess">⚠ Предположение по имени модели, не данные вендора.</div>':'')+
  '</div>';
}

const PROV_DEFS=[
  {id:'openai',    name:'OpenAI',        icon:'⬢', proto:'openai',    url:'https://api.openai.com/v1',
    models:['gpt-5.6-sol','gpt-5.6','gpt-5.6-terra','gpt-5.6-luna','gpt-5.6-cyber','gpt-5.5','gpt-5.4','gpt-5.4-mini','gpt-5.4-nano','gpt-5.3-codex','gpt-5.2-chat-latest','gpt-5.2-mini','gpt-5.2-nano','gpt-4.1','gpt-4.1-mini'],
    deprecated:['gpt-4o-mini','gpt-4o','o3','o4-mini'], hint:'sk-...', doc:'platform.openai.com/api-keys'},
  {id:'anthropic', name:'Anthropic',     icon:'✦', proto:'anthropic', url:'https://api.anthropic.com/v1',
    models:['claude-opus-5','claude-sonnet-5','claude-fable-5','claude-haiku-4-5-20251001'],
    deprecated:['claude-sonnet-4-5','claude-haiku-4-5','claude-opus-4-1'], hint:'sk-ant-...', doc:'console.anthropic.com'},
  {id:'groq',      name:'Groq',          icon:'⚡', proto:'openai',    url:'https://api.groq.com/openai/v1',
    models:['openai/gpt-oss-120b','openai/gpt-oss-20b','qwen/qwen3.6-27b','groq/compound','groq/compound-mini','whisper-large-v3','whisper-large-v3-turbo'],
    deprecated:['llama-3.3-70b-versatile','llama-3.1-8b-instant','qwen/qwen3-32b','meta-llama/llama-4-scout-17b-16e-instruct','meta-llama/llama-4-maverick-17b-128e-instruct','moonshotai/kimi-k2-instruct-0905'],
    migrate:'openai/gpt-oss-120b', hint:'gsk_...', doc:'console.groq.com'},
  {id:'gemini',    name:'Google Gemini', icon:'◈', proto:'gemini',    url:'https://generativelanguage.googleapis.com/v1beta',
    models:['gemini-3.7-flash','gemini-3.6-flash','gemini-3.5-flash','gemini-3.5-flash-lite','gemini-3.1-flash-lite','gemini-3.1-pro-preview','gemini-3-flash-preview','gemini-2.5-flash','gemini-2.5-pro'],
    deprecated:['gemini-2.0-flash','gemini-2.0-flash-lite','gemini-3-pro-preview','gemini-3.1-flash-lite-preview'],
    migrate:'gemini-3.6-flash', hint:'AIza...', doc:'aistudio.google.com (free)'},
  {id:'xai',       name:'xAI Grok',      icon:'✕', proto:'openai',    url:'https://api.x.ai/v1',
    models:['grok-4.7','grok-4.20-multi-agent-0309','grok-4.20-0309-reasoning','grok-4.20-0309-non-reasoning','grok-4.6','grok-4.5','grok-4.3','grok-4.20','grok-build-0.1','grok-imagine-image','grok-imagine-image-2.0','grok-imagine-image-quality','grok-imagine-video','grok-imagine-video-1.5'],
    deprecated:['grok-4','grok-3','grok-3-mini','grok-2-latest','grok-4-fast','grok-code-fast-1'],
    migrate:'grok-4.7', hint:'xai-...', doc:'console.x.ai'},
  {id:'deepseek',  name:'DeepSeek',      icon:'▣', proto:'openai',    url:'https://api.deepseek.com/v1',                  models:['deepseek-chat','deepseek-reasoner'],                       hint:'sk-...',      doc:'platform.deepseek.com'},
  {id:'mistral',   name:'Mistral',       icon:'◆', proto:'openai',    url:'https://api.mistral.ai/v1',                    models:['mistral-large-latest','mistral-medium-latest','mistral-small-latest','codestral-latest','open-mistral-nemo'], hint:'...', doc:'console.mistral.ai'},
  {id:'openrouter',name:'OpenRouter',    icon:'⇄', proto:'openai',    url:'https://openrouter.ai/api/v1',                 models:['openai/gpt-5.6-luna','anthropic/claude-sonnet-5','google/gemini-3.6-flash','deepseek/deepseek-chat','meta-llama/llama-3.3-70b-instruct:free'], hint:'sk-or-...', doc:'openrouter.ai/models · список живой'},
  {id:'together',  name:'Together AI',   icon:'⊞', proto:'openai',    url:'https://api.together.xyz/v1',                  models:['openai/gpt-oss-120b','Qwen/Qwen3-235B-A22B-Instruct','meta-llama/Llama-3.3-70B-Instruct-Turbo'], hint:'...', doc:'api.together.xyz'},
  {id:'perplexity',name:'Perplexity',    icon:'⌕', proto:'openai',    url:'https://api.perplexity.ai',                    models:['sonar','sonar-pro','sonar-reasoning','sonar-reasoning-pro','sonar-deep-research'], hint:'pplx-...',    doc:'perplexity.ai/settings/api'},
  {id:'cohere',    name:'Cohere',        icon:'◐', proto:'openai',    url:'https://api.cohere.ai/compatibility/v1',       models:['command-a-03-2025','command-r-plus','command-r'],          hint:'...',         doc:'dashboard.cohere.com'},
  {id:'ollama',    name:'Ollama (local)',icon:'⌂', proto:'openai',    url:'http://localhost:11434/v1',                    models:['llama3.3','qwen3','gpt-oss:20b','mistral','phi4'],         hint:'не нужен',    doc:'ollama serve', noKey:true, local:true},
  {id:'lmstudio',  name:'LM Studio',     icon:'⌂', proto:'openai',    url:'http://localhost:1234/v1',                     models:['local-model'],                                             hint:'не нужен',    doc:'LM Studio → Server', noKey:true, local:true},
  {id:'custom',    name:'Custom / Proxy',icon:'⚙', proto:'openai',    url:'',                                             models:[],                                                          hint:'любой ключ',  doc:'OpenAI-совместимый endpoint'}
];

// ════════════════════════════════════════════════════════════════════════════
// SINTEZ PROXY PATCH v1.1 — ключи провайдеров переезжают на сервер.
// Пустой SINTEZ_PROXY_BASE => legacy-режим, поведение файла не меняется.
// ════════════════════════════════════════════════════════════════════════════
(function(){
'use strict';
/* KEEPER 2.2.3: адресу сервера ключів задають у KEEPER (localStorage sx_keeper_server — лише URL, не секрет) */
const PROXY_BASE = (window.SINTEZ_PROXY_BASE || (function(){try{return localStorage.getItem('sx_keeper_server')||'';}catch(e){return '';}})() || '').replace(/\/+$/,'');
if (PROXY_BASE) window.SINTEZ_PROXY_BASE = PROXY_BASE;
if(!PROXY_BASE) return;

const ProxySession=(()=>{
  let token=null, inflight=null;
  function refresh(){
    if(inflight) return inflight;
    inflight=(async()=>{
      /* KEEPER 2.2.3: сесію сервер видає лише своїм — ключ доступу (GATEWAY_KEY у sessionStorage вкладки) або вхід Supabase */
      const hd={'Content-Type':'application/json'};
      try{const gk=sessionStorage.getItem('synthes_gw_key');if(gk)hd['X-Synthes-Key']=gk;}catch(e){}
      try{if(window.SXAccount&&SXAccount.token){const t=await SXAccount.token();if(t)hd['Authorization']='Bearer '+t;}}catch(e){}
      const r=await fetch(PROXY_BASE+'/v1/session',{method:'POST',headers:hd,body:'{}'});
      if(!r.ok) throw new Error('session HTTP '+r.status);
      token=(await r.json()).token;
      return token;
    })().finally(()=>{inflight=null;});
    return inflight;
  }
  return {get:()=>token||refresh(), invalidate:()=>{token=null;}};
})();

(function installFetchInterceptor(){
  const orig=window.fetch.bind(window);
  window.fetch=async function(input,init){
    init=init||{};
    const url=(typeof input==='string')?input:((input&&input.url)||'');
    if(!url.startsWith(PROXY_BASE)||url.endsWith('/v1/session')) return orig(input,init);
    const send=async function(tok){
      const h=new Headers(init.headers||{});
      h.set('Authorization','Bearer '+tok);
      return orig(input,Object.assign({},init,{headers:h}));
    };
    let resp=await send(await ProxySession.get());
    if(resp.status===401){ ProxySession.invalidate(); resp=await send(await ProxySession.get()); }
    return resp;
  };
})();

PROV_DEFS.forEach(function(p){
  if(p.noKey||p.local||p.id==='custom') return;   /* KEEPER 2.2.3: локальні моделі й власний URL ідуть напряму — Worker їх не бачить */
  p.__proxied=true;
  p.url=PROXY_BASE+'/v1/providers/'+p.id;
  p.proto='openai';
  p.noKey=true;
  p.hint='ключ на сервере';
});

(function purgeLegacyKeys(){
  ['ml_key','ml_url'].forEach(function(k){ try{ localStorage.removeItem(k); }catch(e){} });
  try{
    const st=JSON.parse(localStorage.getItem('ml_providers')||'{}');
    Object.keys(st).forEach(function(id){
      if(st[id]){ st[id].key=''; const d=PROV_DEFS.find(x=>x.id===id); if(d&&d.__proxied) st[id].url=PROXY_BASE+'/v1/providers/'+id; }
    });
    localStorage.setItem('ml_providers',JSON.stringify(st));
  }catch(e){}
  try{
    const origSet=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(k==='ml_key') return;
      return origSet.call(this,k,v);
    };
  }catch(e){}
})();

})();

const LLMHub=(()=>{
  const KEY_STATE='ml_providers', KEY_PRIMARY='ml_primary';
  /* ROUTING A (2.5.5): +RATE (429). Остальные значения не менялись. */
  const ST={UNKNOWN:'unknown',CHECK:'checking',ONLINE:'online',OFFLINE:'offline',NOKEY:'nokey',AUTH:'auth',CORS:'cors',OFF:'disabled',RATE:'ratelimit',MODEL:'model'};
  const LABEL={unknown:'—',checking:'CHECK…',online:'ONLINE',offline:'OFFLINE',nokey:'NO KEY',auth:'AUTH ERR',cors:'BLOCKED',disabled:'OFF',ratelimit:'RATE LIMIT',model:'MODEL ✗'};
  /* PROBE 1.0: класс ошибки по HTTP-статусу и телу ответа провайдера */
  function errClass(hs,body){const b=String(body||'').toLowerCase();
    if(/model_not_found|not_found_error|does not exist|unknown model|invalid model|model.{0,40}(not found|not exist|not available|decommission|deprecat)|no such model/.test(b))return 'model_not_found';
    if(hs===401)return 'auth_401'; if(hs===403)return 'forbidden_403'; if(hs===429)return 'rate_limit_429';
    if(hs===404)return 'not_found_404'; if(hs===400)return 'bad_request_400'; if(hs>=500)return 'server_'+hs; return hs?'http_'+hs:'network';}
  function nearest(list,m){if(!m||!list||!list.length)return '';const pre=String(m).split(/[-.\/]/).slice(0,2).join('-');
    const c=list.filter(x=>x.replace(/[.\/]/g,'-').startsWith(pre));return (c.sort((a,b)=>b.localeCompare(a))[0])||'';}
  /* Единая установка статуса: пишет rt.since (нужен Router для TTL). Поведение статусов не меняет. */
  function setStatus(rt,st,err){ if(rt.status!==st)rt.since=Date.now(); rt.status=st; if(err!==undefined)rt.err=err; }
  function retryAfterMs(resp){
    try{const h=resp&&resp.headers&&resp.headers.get&&resp.headers.get('retry-after');
      const n=h?parseFloat(h):NaN; if(isFinite(n)&&n>0)return Math.min(n*1000,3600000);}catch(_){}
    return 60000;
  }
  let state={};
  let runtime={};
  /* KEEPER 2.2.3: ключі старих збірок, знайдені в localStorage. На диску лишаються, доки людина не натисне
     «Стерти» в KEEPER або не замінить ключ. Нові ключі живуть лише в памʼяті вкладки. */
  let legacyKeys={};
  let lastSweep=0, sweeping=false, _dbc={};

  const def=id=>PROV_DEFS.find(p=>p.id===id);
  const unquote=s=>(s||'').replace(/^"(.*)"$/,'$1').trim();

  function load(){
    state=LS.get(KEY_STATE)||{};
    const legacyKey=unquote(LS.str('ml_key'));
    if(legacyKey && !Object.keys(state).length){
      const u=LS.str('ml_url')||'', m=LS.str('ml_model')||'gpt-4o-mini';
      const guess = u.includes('groq')?'groq' : u.includes('anthropic')?'anthropic' : u.includes('x.ai')?'xai'
                  : u.includes('deepseek')?'deepseek' : u.includes('generativelanguage')?'gemini'
                  : u.includes('openrouter')?'openrouter' : u.includes('openai.com')?'openai' : 'custom';
      state[guess]={key:legacyKey,url:normBase(u)||def(guess).url,model:m,on:true};
      LS.set(KEY_PRIMARY,guess);
    }
    Object.keys(state).forEach(id=>{if(state[id]&&state[id].key)legacyKeys[id]=state[id].key;});
    PROV_DEFS.forEach(p=>{
      state[p.id]=Object.assign({key:'',url:p.url,model:p.models[0]||'',on:false},state[p.id]||{});
      if(!window.SINTEZ_PROXY_BASE&&/\/v1\/providers\/[a-z0-9_-]+$/.test(state[p.id].url||''))state[p.id].url=p.url;   /* сервер вимкнено — адреса знову пряма */
      runtime[p.id]=runtime[p.id]||{status:ST.UNKNOWN,latency:0,err:'',ts:0,models:[]};
    });
    /* ROUTING A · шаг 1: остаток временной подмены модели (_savedModel) после обрыва/перезагрузки.
       Снимок БЕЗ ключей создаётся один раз; затем модель возвращается, поле удаляется. Идемпотентно. */
    try{
      const dirty=PROV_DEFS.filter(p=>state[p.id]&&state[p.id]._savedModel!==undefined);
      if(dirty.length){
        if(!localStorage.getItem('sx_backup_route_v1')){
          const snap={ts:Date.now(),ml_primary:primary(),providers:{}};
          PROV_DEFS.forEach(p=>{const c=state[p.id]||{};snap.providers[p.id]={on:!!c.on,url:c.url,model:c.model,_savedModel:c._savedModel};});
          try{snap.sx_role_models_v2=localStorage.getItem('sx_role_models_v2');snap.sx_route_policy_v1=localStorage.getItem('sx_route_policy_v1');}catch(_){}
          localStorage.setItem('sx_backup_route_v1',JSON.stringify(snap));
        }
        dirty.forEach(p=>{const c=state[p.id]; if(c._savedModel)c.model=c._savedModel; delete c._savedModel;});
        save();
      }
    }catch(_e){}
    if(!primary() || !state[primary()]?.on){
      const first=PROV_DEFS.find(p=>state[p.id].on);
      if(first)LS.set(KEY_PRIMARY,first.id);
    }
    syncLegacy();
  }
  /* KEEPER 2.2.3: у localStorage — лише on/url/model; ключ пишеться тільки якщо це ще не стертий ключ старої збірки */
  const save=()=>{const out={};Object.keys(state).forEach(id=>{const c=Object.assign({},state[id]);c.key=legacyKeys[id]||'';out[id]=c;});LS.set(KEY_STATE,out);};
  const primary=()=>LS.get(KEY_PRIMARY)||'';
  function syncLegacy(){
    const p=active();
    /* PATCH 2.5: ml_key больше не зеркалируется — ключ хранится только в ml_providers */
    LS.rawSet('ml_model',p?p.cfg.model:'');
    LS.rawSet('ml_url',p?p.cfg.url:'');
    try { localStorage.removeItem('ml_key'); } catch(e) {}
  }
  function normBase(u){return (u||'').trim().replace(/\/+$/,'').replace(/\/chat\/completions$/,'');}

  function chain(){
    const ids=PROV_DEFS.filter(p=>state[p.id].on&&(state[p.id].key||p.noKey)).map(p=>p.id);
    const pr=primary();
    return pr&&ids.includes(pr)?[pr,...ids.filter(i=>i!==pr)]:ids;
  }
  function active(){const id=chain()[0];return id?{id,def:def(id),cfg:state[id]}:null;}
  const ready=()=>!!active();

  async function check(id,{timeout=8000}={}){
    const p=def(id),c=state[id],rt=runtime[id];
    if(!c.on){setStatus(rt,ST.OFF,'');return rt;}
    if(!c.key&&!p.noKey){setStatus(rt,ST.NOKEY,'ключ не задан');return rt;}
    if(!navigator.onLine&&!p.local){setStatus(rt,ST.OFFLINE,'устройство offline');return rt;}
    if(!normBase(c.url)){setStatus(rt,ST.OFFLINE,'base url пуст');return rt;}
    setStatus(rt,ST.CHECK,'');renderProviders();
    const ac=new AbortController(),t0=performance.now();
    const tm=setTimeout(()=>ac.abort('timeout'),timeout);
    try{
      const base=normBase(c.url);
      let url=base+'/models',h={};
      if(p.proto==='anthropic')h={'x-api-key':c.key,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'};
      else if(p.proto==='gemini')url=base+'/models?key='+encodeURIComponent(c.key);
      else if(c.key)h={'Authorization':'Bearer '+c.key};
      const r=await fetch(url,{method:'GET',headers:h,signal:ac.signal,cache:'no-store'});
      rt.latency=Math.round(performance.now()-t0);rt.ts=Date.now();
      if(r.status===401||r.status===403){setStatus(rt,ST.AUTH,'HTTP '+r.status+' — ключ отклонён');}
      else if(r.status===429){setStatus(rt,ST.RATE,'HTTP 429 — лимит запросов');rt.retryAt=Date.now()+retryAfterMs(r);}
      else if(!r.ok){setStatus(rt,ST.OFFLINE,'HTTP '+r.status);}
      else{
        setStatus(rt,ST.ONLINE,'');delete rt.retryAt;
        try{const j=await r.json();
          const list=p.proto==='gemini'?(j.models||[]).map(m=>String(m.name).replace('models/','')):(j.data||[]).map(m=>m.id);
          if(list.length){rt.models=list.slice(0,1000);
            /* PROBE 1.0: настроенная модель должна быть в реальном списке провайдера */
            if(c.model&&!list.includes(c.model)){rt.suggest=nearest(list,c.model);setStatus(rt,ST.MODEL,'модель '+c.model+' отсутствует в /models провайдера'+(rt.suggest?' · ближайшая: '+rt.suggest:''));}
            else delete rt.suggest;}
        }catch(_){}
      }
    }catch(e){
      rt.latency=Math.round(performance.now()-t0);rt.ts=Date.now();
      if(e&&e.name==='AbortError'){setStatus(rt,ST.OFFLINE,'таймаут '+timeout+'ms');}
      else{setStatus(rt,p.local?ST.OFFLINE:ST.CORS,p.local?'сервер не запущен':'CORS / сеть недоступна');}
    }finally{clearTimeout(tm);renderProviders();}
    return rt;
  }
  async function checkAll(force){
    if(sweeping)return; if(!force&&Date.now()-lastSweep<20000)return;
    sweeping=true;lastSweep=Date.now();
    try{ await Promise.allSettled(PROV_DEFS.filter(p=>state[p.id].on).map(p=>check(p.id))); }
    finally{ sweeping=false; renderProviders(); if(typeof renderHud==='function')renderHud(); }
  }

  // Convert canonical content independently for every provider/fallback attempt.
  function providerContent(content,proto){
    if(!Array.isArray(content))return proto==='gemini'?[{text:String(content||'')}]:content;
    return content.map(block=>{
      if(block.type==='text')return proto==='gemini'?{text:block.text}:{type:'text',text:block.text};
      let mime,data;
      if(block.type==='image_url'){
        const m=/^data:(image\/[\w.+-]+);base64,(.+)$/.exec(block.image_url&&block.image_url.url||'');
        if(!m)throw new Error('VISION_REQUIRES_INLINE_IMAGE');
        mime=m[1];data=m[2];
      }else if(block.type==='image'&&block.source&&block.source.type==='base64'){
        mime=block.source.media_type;data=block.source.data;
      }else throw new Error('UNSUPPORTED_MEDIA_BLOCK');
      if(proto==='anthropic')return {type:'image',source:{type:'base64',media_type:mime,data}};
      if(proto==='gemini')return {inlineData:{mimeType:mime,data}};
      return {type:'image_url',image_url:{url:'data:'+mime+';base64,'+data,detail:'auto'}};
    });
  }

  function buildReq(p,c,sys,msgs){
    const base=normBase(c.url);
    if(p.proto==='anthropic')return{
      url:base+'/messages',
      headers:{'Content-Type':'application/json','x-api-key':c.key,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'},
      body:{model:c.model,max_tokens:1500,...(/^claude-/i.test(c.model||'')?{}:{temperature:.75}),stream:true,system:sys,messages:msgs.map(m=>({role:m.role==='assistant'?'assistant':'user',content:providerContent(m.content,'anthropic')}))}
    };
    if(p.proto==='gemini')return{
      url:base+'/models/'+encodeURIComponent(c.model)+':streamGenerateContent?alt=sse&key='+encodeURIComponent(c.key),
      headers:{'Content-Type':'application/json'},
      body:{system_instruction:{parts:[{text:sys}]},contents:msgs.map(m=>({role:m.role==='assistant'?'model':'user',parts:providerContent(m.content,'gemini')})),generationConfig:{temperature:.75,maxOutputTokens:1500}}
    };
    return{
      url:base+'/chat/completions',
      headers:Object.assign({'Content-Type':'application/json'},c.key?{'Authorization':'Bearer '+c.key}:{}),
      body:{model:c.model,stream:true,stream_options:{include_usage:true},temperature:.75,max_tokens:1500,messages:[{role:'system',content:sys},...msgs.map(m=>({role:m.role,content:providerContent(m.content,'openai')}))]}
    };
  }
  function extractDelta(proto,payload){
    try{const j=JSON.parse(payload);
      if(proto==='anthropic')return j.type==='content_block_delta'?(j.delta?.text||''):'';
      if(proto==='gemini')return (j.candidates?.[0]?.content?.parts||[]).map(x=>x.text||'').join('');
      return j.choices?.[0]?.delta?.content||'';
    }catch(_){return''}
  }

  async function stream(sys,msgs,onDelta,onProvider,opts){
    /* PHASE E: маршрутизатор может передать свой порядок цепочки.
       Без opts поведение прежнее — chain() из настроек. */
    /* ROUTING A (2.5.5): opts.candidates=[{provider,model}] — пара «провайдер+модель» для КАЖДОЙ попытки.
       Модель подставляется в копию конфига попытки; LLMHub.state() НЕ мутируется.
       Без candidates поведение прежнее: opts.chain (массив id) или chain() из настроек. */
    const cands=(opts&&Array.isArray(opts.candidates)&&opts.candidates.length)
      ?opts.candidates.filter(x=>x&&x.provider&&state[x.provider]):null;
    const ids=cands?cands.map(x=>x.provider):((opts&&Array.isArray(opts.chain)&&opts.chain.length)?opts.chain:chain());
    if(!ids.length)throw new Error('NO_PROVIDER');
    let lastErr=null;
    const attempts=[];
    for(let ci=0;ci<ids.length;ci++){
      const id=ids[ci],cand=cands?cands[ci]:null;
      const p=def(id),rt=runtime[id];
      const c=(cand&&cand.model)?Object.assign({},state[id],{model:cand.model}):state[id];
      let emitted=false,stage='build',echo=null;
      const at0=Date.now();
      try{
        onProvider&&onProvider(id,p,cand||{provider:id,model:c.model});
        const req=buildReq(p,c,sys,msgs);
        stage='fetch';
        const ac=new AbortController(),tm=setTimeout(()=>ac.abort('timeout'),90000);
        const resp=await fetch(req.url,{method:'POST',headers:req.headers,body:JSON.stringify(req.body),signal:ac.signal});
        if(!resp.ok){clearTimeout(tm);const t=await resp.text().catch(()=>'');
          if(resp.status===401||resp.status===403)setStatus(rt,ST.AUTH,'HTTP '+resp.status);
          else if(resp.status===429){setStatus(rt,ST.RATE,'HTTP 429');rt.retryAt=Date.now()+retryAfterMs(resp);}
          else if(errClass(resp.status,t)==='model_not_found')setStatus(rt,ST.MODEL,'model_not_found: '+c.model);
          else setStatus(rt,ST.OFFLINE,'HTTP '+resp.status);
          const he=new Error(resp.status+': '+t.slice(0,300));he.httpStatus=resp.status;he.errClass=errClass(resp.status,t);throw he;}
        stage='stream';
        if(!resp.body)throw new Error('no-stream: пустой поток (прокси/CORS)');
        const rd=resp.body.getReader(),dec=new TextDecoder('utf-8');
        let buf='',full='',usage=null;
        let fin=false;
        while(!fin){
          const{done,value}=await rd.read();
          if(done){fin=true;buf+=dec.decode()+'\n';}   /* DEBUG 0.0.2: хвост потока без завершающего \n больше не теряется */
          else buf+=dec.decode(value,{stream:true});
          const lines=buf.split('\n'); buf=lines.pop();
          for(const raw of lines){
            const ln=raw.trim();
            if(!ln.startsWith('data:'))continue;
            const pl=ln.slice(5).trim();
            if(pl==='[DONE]')continue;
            try{const j=JSON.parse(pl);if(j){
              if(j.usage)usage=Object.assign(usage||{},j.usage);
              if(j.message&&j.message.usage)usage=Object.assign(usage||{},j.message.usage);
              if(j.usageMetadata)usage=Object.assign(usage||{},j.usageMetadata);
              /* эхо модели из ответа провайдера: openai-протокол j.model, anthropic message_start, gemini modelVersion */
              if(!echo){const em=(typeof j.model==='string'&&j.model)||(j.message&&typeof j.message.model==='string'&&j.message.model)||(typeof j.modelVersion==='string'&&j.modelVersion)||null;if(em)echo=em;}
              }}catch(_e){}
            const d=extractDelta(p.proto,pl);
            if(d){full+=d;emitted=true;onDelta&&onDelta(d,full);}
          }
        }
        clearTimeout(tm);
        setStatus(rt,ST.ONLINE,'');delete rt.retryAt;rt.ts=Date.now();
        attempts.push({provider:id,model:c.model,result:'ok',error_class:null,http_status:null,ms:Date.now()-at0});
        if(typeof renderHud==='function')renderHud();
        return{text:full,provider:id,usage:usage,model:c.model,
               model_echo:echo,executed_model_source:echo?'api_echo':'config',attempts:attempts.slice()};
      }catch(e){
        lastErr=e;
        const hs=e&&e.httpStatus||null;
        const ec=hs?(e.errClass==='model_not_found'?'model_not_found':hs===401||hs===403?'auth':hs===429?'rate_limit':'http'):
                 (e&&e.name==='AbortError'?'timeout':(stage==='build'?'build':(stage==='stream'?'stream':'network')));
        attempts.push({provider:id,model:c.model,result:'error',error_class:ec,http_status:hs,detail:e&&e.errClass||null,reason:(e&&e.message||'').slice(0,160),ms:Date.now()-at0});
        try{console.warn('[LLMHub] fallback ← '+id+'/'+c.model+' · '+ec+(hs?' · HTTP '+hs:''));}catch(_){}
        if(!rt.err)rt.err=(e&&e.message||'').slice(0,120);
        /* ROUTING A · F4: сбой сети/потока должен понижать провайдера. Ошибки сборки запроса
           (картинка не inline и т.п.) — не здоровье провайдера, статус не трогаем. HTTP-статусы уже выставлены выше. */
        if(!hs&&stage!=='build'&&rt.status!==ST.AUTH){
          if(e&&e.name==='AbortError')setStatus(rt,ST.OFFLINE);
          else setStatus(rt,p.local?ST.OFFLINE:ST.CORS);
        }
        renderProviders();
        if(emitted){try{e.attempts=attempts.slice();e.partial=true;}catch(_){}throw e;}
      }
    }
    const fin=lastErr||new Error('ALL_PROVIDERS_FAILED');
    try{fin.attempts=attempts.slice();}catch(_){}
    throw fin;
  }

  /* PROBE 1.0: реальная генерация (≈8 токенов) — проверяет ключ + модель + CORS одновременно.
     Ключ не логируется; в rt.probe хранится только класс ошибки и первые 160 символов ответа. */
  async function probe(id,{timeout=15000}={}){
    const p=def(id),c=state[id],rt=runtime[id];
    if(!c.key&&!p.noKey){rt.probe={ok:false,code:'no_key',ts:Date.now()};renderProviders();return rt.probe;}
    const base=normBase(c.url),t0=performance.now();let req;
    if(p.proto==='anthropic')req={url:base+'/messages',headers:{'Content-Type':'application/json','x-api-key':c.key,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'},body:{model:c.model,max_tokens:8,messages:[{role:'user',content:'ping'}]}};
    else if(p.proto==='gemini')req={url:base+'/models/'+encodeURIComponent(c.model)+':generateContent?key='+encodeURIComponent(c.key),headers:{'Content-Type':'application/json'},body:{contents:[{role:'user',parts:[{text:'ping'}]}],generationConfig:{maxOutputTokens:8}}};
    else req={url:base+'/chat/completions',headers:Object.assign({'Content-Type':'application/json'},c.key?{'Authorization':'Bearer '+c.key}:{}),body:{model:c.model,max_tokens:8,messages:[{role:'user',content:'ping'}]}};
    const ac=new AbortController(),tm=setTimeout(()=>ac.abort('timeout'),timeout);
    rt.probe={ok:null,code:'running',ts:Date.now()};renderProviders();
    try{
      const r=await fetch(req.url,{method:'POST',headers:req.headers,body:JSON.stringify(req.body),signal:ac.signal});
      const txt=await r.text().catch(()=>'');const ms=Math.round(performance.now()-t0);
      if(r.ok){let echo='';try{const j=JSON.parse(txt);echo=j.model||j.modelVersion||'';}catch(_){}
        rt.probe={ok:true,code:'ok',http:r.status,ms,echo,model:c.model,ts:Date.now()};
        if(rt.status===ST.MODEL||rt.status!==ST.ONLINE)setStatus(rt,ST.ONLINE,'');}
      else{const code=errClass(r.status,txt);
        rt.probe={ok:false,code,http:r.status,ms,model:c.model,msg:txt.replace(/\b(sk-[\w-]{6,}|gsk_\w+|xai-\w+|AIza[\w-]+)\b/g,'[KEY]').slice(0,160),ts:Date.now()};
        if(code==='model_not_found')setStatus(rt,ST.MODEL,'model_not_found: '+c.model);
        else if(r.status===401||r.status===403)setStatus(rt,ST.AUTH,'HTTP '+r.status);
        else if(r.status===429){setStatus(rt,ST.RATE,'HTTP 429');rt.retryAt=Date.now()+retryAfterMs(r);}}
    }catch(e){rt.probe={ok:false,code:e&&e.name==='AbortError'?'timeout':(p.local?'offline':'cors_or_network'),model:c.model,ts:Date.now()};}
    finally{clearTimeout(tm);renderProviders();if(typeof renderHud==='function')renderHud();}
    return rt.probe;
  }
  async function probeAll(){const out={};for(const p of PROV_DEFS){if(state[p.id].on){await check(p.id);out[p.id]=await probe(p.id);}}console.table(out);return out;}
  function probeHtml(rt){const q=rt.probe;if(!q)return '';
    if(q.code==='running')return '<div class="prov-err" style="opacity:.7">◌ тест генерации…</div>';
    if(q.ok)return '<div class="prov-err" style="color:#00ff88;border-color:rgba(0,255,136,.3)">✓ генерация OK · '+q.ms+'ms'+(q.echo&&q.echo!==q.model?' · API вернул '+escHtml(q.echo):'')+'</div>';
    return '<div class="prov-err">✗ генерация: '+escHtml(q.code)+(q.http?' · HTTP '+q.http:'')+(q.msg?'<br><span style="opacity:.6">'+escHtml(q.msg)+'</span>':'')+'</div>';}
  function statusCls(s){return s==='online'?'ok':(s==='checking'||s==='ratelimit'?'wait':(s==='nokey'||s==='disabled'?'idle':'bad'));}
  function renderProviders(){
    const box=document.getElementById('prov-list'); if(!box)return;
    const net=document.getElementById('prov-net');
    if(net){net.textContent=navigator.onLine?'СЕТЬ: ONLINE':'СЕТЬ: OFFLINE';net.className='netbar '+(navigator.onLine?'ok':'bad');}
    const pr=primary();
    box.innerHTML=PROV_DEFS.map(p=>{
      const c=state[p.id],rt=runtime[p.id]||{},st=c.on?(rt.status||'unknown'):'disabled';
      const models=(rt.models&&rt.models.length?rt.models:p.models);
      return `<div class="prov ${c.on?'on':''} ${p.id===pr?'pri':''}" id="prov-${p.id}">
        <div class="prov-hd" onclick="LLMHub.expand('${p.id}')">
          <span class="prov-ic">${p.icon}</span>
          <span class="prov-nm">${p.name}${p.id===pr?' <b>· PRIMARY</b>':''}</span>
          <span class="dot ${statusCls(st)}"></span>
          <span class="prov-st ${statusCls(st)}">${LABEL[st]||st}${rt.latency&&st==='online'?' '+rt.latency+'ms':''}</span>
          <label class="sw" onclick="event.stopPropagation()">
            <input type="checkbox" ${c.on?'checked':''} onchange="LLMHub.toggle('${p.id}',this.checked)"><span></span>
          </label>
        </div>
        <div class="prov-bd" ${c.on?'':'hidden'}>
          ${p.noKey?`<div class="prov-row"><span class="prov-lb">AUTH</span><span class="hint">Не требуется · локальный сервер ${p.name}</span></div>`:`<div class="prov-row"><span class="prov-lb">API KEY</span>
            <input type="password" class="inp xs" id="pk-${p.id}" autocomplete="off" placeholder="${c.key?'•••• ключ у памʼяті вкладки':p.hint}" value="" onchange="(window.CORE&&CORE.KEEPER)?CORE.KEEPER.setKey('${p.id}',this.value):LLMHub.set('${p.id}','key',this.value);this.value='';this.placeholder='•••• ключ у памʼяті вкладки'">
            <button class="btn xs" onclick="LLMHub.vis('${p.id}',this)">👁</button></div>`}
          <div class="prov-row"><span class="prov-lb">URL</span>
            <input type="text" class="inp xs" id="pu-${p.id}" value="${(c.url||'').replace(/"/g,'&quot;')}" placeholder="${p.url||'https://…/v1'}" oninput="LLMHub.set('${p.id}','url',this.value)"></div>
          <div class="prov-row"><span class="prov-lb">MODEL</span>
            <input type="text" class="inp xs" list="ml-${p.id}" value="${(c.model||'').replace(/"/g,'&quot;')}" oninput="LLMHub.set('${p.id}','model',this.value)">
            <datalist id="ml-${p.id}">${models.map(m=>`<option value="${escHtml(m)}"></option>`).join('')}</datalist></div>
          <div class="prov-mdesc-slot" id="mdesc-${p.id}">${modelDescHtml(c.model)}</div>
          ${models.length?`<div class="prov-row"><span class="prov-lb">${rt.models&&rt.models.length?'LIVE '+models.length:'КАТАЛОГ'}</span>
            <select class="inp xs" onchange="LLMHub.pick('${p.id}',this.value)">
              <option value="">— выбрать модель —</option>
              ${models.map(m=>{const _i=modelInfo(m),_t=_i&&!_i.guessed?(MODEL_TIER_META[_i.tier]||{}).n:'';return `<option value="${escHtml(m)}" ${m===c.model?'selected':''}>${escHtml(m)}${_t?' · '+_t:''}</option>`;}).join('')}
              ${(p.deprecated||[]).length?`<optgroup label="устаревшие">${p.deprecated.map(m=>`<option value="${escHtml(m)}" ${m===c.model?'selected':''}>${escHtml(m)}</option>`).join('')}</optgroup>`:''}
            </select></div>`:''}
          ${(p.deprecated||[]).includes(c.model)?`<div class="prov-err">⚠ ${escHtml(c.model)} — провайдер объявил о снятии${p.migrate?'. Рекомендуется '+escHtml(p.migrate):''}</div>`:''}
          <div class="prov-act">
            <button class="btn xs" onclick="LLMHub.check('${p.id}')">ПРОВЕРИТЬ</button>
            <button class="btn xs" onclick="LLMHub.probe('${p.id}')">ТЕСТ ГЕНЕРАЦИИ</button>
            ${rt.suggest?`<button class="btn xs" onclick="LLMHub.pick('${p.id}',${escHtml(JSON.stringify(String(rt.suggest)))});LLMHub.probe('${p.id}')">→ ${escHtml(rt.suggest)}</button>`:''}
            <button class="btn xs ${p.id===pr?'on':''}" onclick="LLMHub.setPrimary('${p.id}')">СДЕЛАТЬ ОСНОВНЫМ</button>
            <span class="prov-doc">${p.doc}</span>
          </div>
          ${rt.err?`<div class="prov-err">⚠ ${String(rt.err).replace(/</g,'&lt;')}</div>`:''}
          ${probeHtml(rt)}
        </div></div>`;
    }).join('');
  }

  return {
    __keeper:{legacy:()=>Object.keys(legacyKeys).filter(k=>legacyKeys[k]),wipeLegacy:()=>{const n=Object.keys(legacyKeys).filter(k=>legacyKeys[k]).length;legacyKeys={};save();return n;}},
    ST,PROV_DEFS,state:()=>state,runtime:()=>runtime,def,chain,active,ready,primary,check,checkAll,stream,probe,probeAll,errClass,
    renderProviders,normBase,
    init(){load();renderProviders();
      window.addEventListener('online',()=>{renderProviders();checkAll(true)});
      window.addEventListener('offline',()=>{PROV_DEFS.forEach(p=>{if(!p.local&&state[p.id].on){setStatus(runtime[p.id],ST.OFFLINE,'устройство offline')}});renderProviders();if(typeof renderHud==='function')renderHud();});
      setInterval(()=>{const t=document.getElementById('tab-settings');
        if(t&&!t.hidden&&document.visibilityState==='visible')checkAll(false);},60000);
      setTimeout(()=>checkAll(true),1200);
    },
    toggle(id,on){state[id].on=!!on;if(!on&&primary()===id){const n=PROV_DEFS.find(p=>p.id!==id&&state[p.id].on);LS.set(KEY_PRIMARY,n?n.id:'');}
      if(on&&!primary())LS.set(KEY_PRIMARY,id);
      setStatus(runtime[id],on?ST.UNKNOWN:ST.OFF,'');delete runtime[id].retryAt;
      save();syncLegacy();renderProviders();if(typeof renderHud==='function')renderHud();if(on)check(id);},
    /* FIX (синхронизировано с GATE4A/392): не перерисовываем #prov-list на
       каждый символ. renderProviders() внутри set() уничтожала текущий
       input вместе с фокусом и курсором — ключ было невозможно нормально
       напечатать. Статус обновится сам через debounced check() ниже. */
    set(id,f,v){state[id][f]=String(v==null?'':v).trim();if(f==='key')delete legacyKeys[id];if(f!=='model'){setStatus(runtime[id],ST.UNKNOWN);delete runtime[id].retryAt;}save();syncLegacy();
      if(f==='model'){const _d=document.getElementById('mdesc-'+id);if(_d)_d.innerHTML=modelDescHtml(state[id].model);}
      if(typeof renderHud==='function')renderHud();
      clearTimeout(_dbc[id]);
      if(f!=='model'&&state[id].on)_dbc[id]=setTimeout(()=>check(id),1500);},
    pick(id,model){if(!model)return;this.set(id,'model',model);},
    setPrimary(id){if(!state[id].on)this.toggle(id,true);LS.set(KEY_PRIMARY,id);syncLegacy();renderProviders();if(typeof renderHud==='function')renderHud();},
    vis(id,b){const i=document.getElementById('pk-'+id);if(!i)return;i.type=i.type==='password'?'text':'password';b.textContent=i.type==='password'?'👁':'🙈';},
    expand(id){const el=document.querySelector('#prov-'+id+' .prov-bd');if(el)el.hidden=!el.hidden;},
    label(s){return LABEL[s]||s}
  };
})();
window.LLMHub=LLMHub;
window.PROV_DEFS=PROV_DEFS; /* patch3: const не попадает в window → SXLAB видел пустой список */
try{ if(LLMHub.init) LLMHub.init(); }catch(e){}
try{ renderTariff(); SX_DREAM.fillModels(); renderHud(); }catch(e){}
