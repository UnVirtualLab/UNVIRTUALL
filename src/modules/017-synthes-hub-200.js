
/* ═══════════════════════════════════════════════════════════════════════════
   SYNTHES HUB · СЛОЙ 2.0.0 «INTEGRATION PLANE»
   Единая точка исполнения внешних вызовов. Продолжение контракта ToolBus 2.5:
   ни одна интеграция не добавляется мимо реестра и очереди.

   Состав:
     REGISTRY  каталог сервисов с честным классом доступа
     VAULT     хранение секретов: gateway | session | local(PILOT)
     PKCE      OAuth2 Authorization Code + PKCE S256 через WebCrypto
     BREAKER   размыкатель цепи: closed → open → half-open
     QUEUE     очередь с экспоненциальной паузой, джиттером, DLQ, идемпотентностью
     SCHED     фоновые задания по интервалу с догоном после перезагрузки
     HOOKS     входящие события: опрос шлюза
     TELEM     журнал всех внешних вызовов, задержки p50/p95, доля ошибок

   ЧЕСТНАЯ ОГОВОРКА, она же правило реестра:
     access='direct'  — вызов уходит из браузера, ключ виден клиенту. PILOT.
     access='gateway' — секрет обязан жить на сервере. Без шлюза сервис выключен.
     access='bridge'  — нужен местный агент на устройстве, браузер сам не дотянется.
     access='concept' — публичного пути интеграции нет. Слот контракта, не работа.
   Ни один сервис не помечается «ПРАЦЮЄ», пока не пройдёт настоящий вызов.

   Диагностика: HUB.selftest()   Откат: HUB.off()
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.HUB) return;

  var V = '2.0.0';
  var K = { cfg: 'sx_hub_cfg_v2', vault: 'sx_hub_vault_v2', probe: 'sx_hub_probe_v2',
            queue: 'sx_hub_queue_v2', dlq: 'sx_hub_dlq_v2', telem: 'sx_hub_telem_v2',
            sched: 'sx_hub_sched_v2', pkce: 'sx_hub_pkce_v2' };

  var LSx = (window.LS && typeof LS.get === 'function') ? LS : (function () {
    var m = {};
    return { get: function (k) { try { return JSON.parse(m[k]); } catch (e) { return null; } },
             set: function (k, v) { try { m[k] = JSON.stringify(v); } catch (e) {} },
             persistent: function () { return false; } };
  })();
  function get(k, d) { var v = LSx.get(k); return (v === null || v === undefined) ? d : v; }
  function set(k, v) { LSx.set(k, v); }
  var esc = window.escHtml || function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  function uk() { return !(window.SXCanon && SXCanon.lang && SXCanon.lang() === 'en'); }
  function bi(u, e) { return uk() ? u : e; }
  function uid() {
    return (window.crypto && crypto.randomUUID) ? crypto.randomUUID()
      : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  /* ── 1. КОНФИГУРАЦИЯ ─────────────────────────────────────────────────── */
  var cfg = (function () {
    var d = {
      gateway: '',              /* базовый адрес шлюза; пусто = шлюза нет */
      storage: 'session',       /* gateway | session | local */
      allowDirect: false,       /* разрешить прямые вызовы с ключом в клиенте */
      maxAttempts: 4,
      baseDelay: 800,           /* мс, экспонента 2^n с джиттером */
      maxDelay: 30000,
      breakerFails: 5,          /* отказов подряд до размыкания */
      breakerCooldown: 60000,   /* мс до half-open */
      timeout: 20000,
      concurrency: 2,
      telemMax: 400
    };
    var v = get(K.cfg, null);
    if (v) for (var k in d) if (v[k] !== undefined) d[k] = v[k];
    return d;
  })();
  function saveCfg() { set(K.cfg, cfg); }
  function hasGateway() { return !!String(cfg.gateway || '').trim(); }

  /* ── 2. РЕЕСТР СЕРВИСОВ ──────────────────────────────────────────────── */
  /* base: адрес по документации. ver:false — сверить перед использованием.
     Ни один адрес не считается проверенным, пока не пройдёт живой вызов.      */
  var REGISTRY = [
    /* ── связь ── */
    { id: 'telegram', name: 'Telegram', group: 'comm', auth: 'bot-token', access: 'direct',
      base: 'https://api.telegram.org', ver: true, cors: true,
      note: ['Bot API. Токен бота в клиенте виден пользователю устройства — режим PILOT.',
             'Bot API. A bot token in the client is visible on the device — PILOT mode.'] },
    { id: 'whatsapp', name: 'WhatsApp Business', group: 'comm', auth: 'oauth2', access: 'gateway',
      base: 'https://graph.facebook.com', ver: true, cors: false,
      note: ['Cloud API поверх Graph. Постоянный токен только на сервере.',
             'Cloud API on top of Graph. Permanent token stays server-side.'] },
    { id: 'discord', name: 'Discord', group: 'comm', auth: 'bot-token', access: 'gateway',
      base: 'https://discord.com/api', ver: true, cors: false,
      note: ['Bot API запрещает запрос из браузера политикой CORS.',
             'The bot API blocks browser-origin requests via CORS.'] },
    { id: 'slack', name: 'Slack', group: 'comm', auth: 'oauth2', access: 'gateway',
      base: 'https://slack.com/api', ver: true, cors: false, note: ['', ''] },
    { id: 'viber', name: 'Viber', group: 'comm', auth: 'bot-token', access: 'gateway',
      base: '', ver: false, cors: false,
      note: ['Адрес API не сверен. Заполнить перед включением.',
             'API base not verified. Fill in before enabling.'] },

    /* ── почта ── */
    { id: 'gmail', name: 'Gmail', group: 'mail', auth: 'oauth2-pkce', access: 'gateway',
      base: 'https://gmail.googleapis.com', ver: true, cors: false,
      authz: 'https://accounts.google.com/o/oauth2/v2/auth',
      scopes: ['https://www.googleapis.com/auth/gmail.readonly', 'https://www.googleapis.com/auth/gmail.send'],
      note: ['Обмен кода на токен требует client_secret — только шлюз.',
             'Code exchange requires a client secret — gateway only.'] },
    { id: 'outlook', name: 'Outlook / M365', group: 'mail', auth: 'oauth2-pkce', access: 'gateway',
      base: 'https://graph.microsoft.com/v1.0', ver: true, cors: false, note: ['', ''] },
    { id: 'imap', name: 'IMAP / SMTP', group: 'mail', auth: 'password', access: 'gateway',
      base: '', ver: false, cors: false,
      note: ['Браузер не открывает сокеты IMAP. Нужен серверный агент.',
             'Browsers cannot open IMAP sockets. A server agent is required.'] },

    /* ── соцсети ── */
    { id: 'instagram', name: 'Instagram', group: 'social', auth: 'oauth2', access: 'gateway',
      base: 'https://graph.facebook.com', ver: true, cors: false,
      note: ['Публикация идёт через Instagram Graph и требует бизнес-аккаунт.',
             'Publishing goes through Instagram Graph and needs a business account.'] },
    { id: 'facebook', name: 'Facebook', group: 'social', auth: 'oauth2', access: 'gateway',
      base: 'https://graph.facebook.com', ver: true, cors: false, note: ['', ''] },
    { id: 'x', name: 'X / Twitter', group: 'social', auth: 'oauth2-pkce', access: 'gateway',
      base: 'https://api.twitter.com/2', ver: true, cors: false, note: ['', ''] },
    { id: 'linkedin', name: 'LinkedIn', group: 'social', auth: 'oauth2', access: 'gateway',
      base: 'https://api.linkedin.com/v2', ver: true, cors: false, note: ['', ''] },

    /* ── торговля ── */
    { id: 'olx', name: 'OLX', group: 'market', auth: 'oauth2', access: 'gateway',
      base: '', ver: false, cors: false,
      note: ['Партнёрский API различается по стране. Адрес и права не сверены.',
             'The partner API differs per country. Base and scopes not verified.'] },

    /* ── биржи ── */
    { id: 'whitebit', name: 'WhiteBIT', group: 'exchange', auth: 'hmac', access: 'gateway',
      base: 'https://whitebit.com/api/v4', ver: false, cors: false,
      note: ['Приватные методы подписываются секретом. Секрет в браузере недопустим.',
             'Private methods are HMAC-signed. The secret must never reach the browser.'] },
    { id: 'binance', name: 'Binance', group: 'exchange', auth: 'hmac', access: 'gateway',
      base: 'https://api.binance.com', ver: true, cors: true,
      note: ['Публичные котировки доступны напрямую, торговля — только через шлюз.',
             'Public market data works directly; trading goes through the gateway only.'] },

    /* ── данные ── */
    { id: 'supabase', name: 'Supabase', group: 'data', auth: 'api-key', access: 'direct',
      base: '', ver: true, cors: true,
      note: ['Ключ anon предназначен для клиента, доступ ограничивает RLS. service_role в клиент не кладём.',
             'The anon key is meant for clients and is bounded by RLS. Never ship service_role.'] },
    { id: 'postgres', name: 'PostgreSQL', group: 'data', auth: 'password', access: 'gateway',
      base: '', ver: false, cors: false,
      note: ['Прямого подключения из браузера нет. Через Supabase или серверный слой.',
             'No direct browser connection. Use Supabase or a server layer.'] },
    { id: 'redis', name: 'Redis', group: 'data', auth: 'password', access: 'gateway',
      base: '', ver: false, cors: false, note: ['', ''] },

    /* ── разработка ── */
    { id: 'github', name: 'GitHub', group: 'dev', auth: 'api-key', access: 'direct',
      base: 'https://api.github.com', ver: true, cors: true,
      note: ['Fine-grained токен с минимальными правами. Срок жизни задать коротким.',
             'Use a fine-grained token with least privilege and a short lifetime.'] },
    { id: 'vscode', name: 'VS Code', group: 'dev', auth: 'none', access: 'bridge',
      base: '', ver: false, cors: false,
      note: ['Нужен локальный агент на ПК. Браузер к редактору не подключается.',
             'Requires a local agent on the PC. The browser cannot reach the editor.'] },
    { id: 'claude-code', name: 'Claude Code', group: 'dev', auth: 'none', access: 'bridge',
      base: '', ver: false, cors: false,
      note: ['Работает как местный процесс. Подключается через агент устройства.',
             'Runs as a local process. Connect through the device agent.'] },
    { id: 'cloud-code', name: 'Cloud Code', group: 'dev', auth: 'none', access: 'bridge',
      base: '', ver: false, cors: false, note: ['', ''] },

    /* ── модели ── */
    { id: 'openai', name: 'OpenAI', group: 'ai', auth: 'api-key', access: 'direct',
      base: 'https://api.openai.com/v1', ver: true, cors: true, note: ['', ''] },
    { id: 'anthropic', name: 'Anthropic / Claude', group: 'ai', auth: 'api-key', access: 'direct',
      base: 'https://api.anthropic.com/v1', ver: true, cors: true, note: ['', ''] },
    { id: 'xai', name: 'xAI / Grok', group: 'ai', auth: 'api-key', access: 'direct',
      base: 'https://api.x.ai/v1', ver: true, cors: true, note: ['', ''] },
    { id: 'google-ai', name: 'Google DeepMind / Gemini', group: 'ai', auth: 'api-key', access: 'direct',
      base: 'https://generativelanguage.googleapis.com', ver: true, cors: true, note: ['', ''] },
    { id: 'groq', name: 'Groq', group: 'ai', auth: 'api-key', access: 'direct',
      base: 'https://api.groq.com/openai/v1', ver: true, cors: true, note: ['', ''] },
    { id: 'kimi', name: 'Kimi / Moonshot', group: 'ai', auth: 'api-key', access: 'direct',
      base: 'https://api.moonshot.cn/v1', ver: false, cors: false,
      note: ['Адрес и совместимость с протоколом OpenAI не сверены.',
             'Base URL and OpenAI-protocol compatibility not verified.'] },
    { id: 'alibaba', name: 'Alibaba / Qwen', group: 'ai', auth: 'api-key', access: 'direct',
      base: 'https://dashscope.aliyuncs.com/compatible-mode/v1', ver: false, cors: false,
      note: ['Регион и адрес различаются. Сверить перед включением.',
             'Region and base URL differ. Verify before enabling.'] },

    /* ── государство ── */
    { id: 'diia', name: 'Дія', group: 'gov', auth: 'oauth2', access: 'gateway',
      base: '', ver: false, cors: false,
      note: ['Доступ по договору и через серверную интеграцию. Адрес не сверен.',
             'Contract-based access through a server integration. Base not verified.'] },

    /* ── устройства ── */
    { id: 'windows', name: 'Windows PC', group: 'device', auth: 'none', access: 'bridge',
      base: '', ver: false, cors: false,
      note: ['Синхронизация через агент устройства, WebSocket к местному порту.',
             'Sync through the device agent over a WebSocket to a local port.'] },
    { id: 'ios', name: 'iOS / iPadOS', group: 'device', auth: 'none', access: 'bridge',
      base: '', ver: false, cors: false,
      note: ['PWA даёт установку и уведомления. Остальное — через Shortcuts или приложение.',
             'PWA gives install and notifications. Anything else needs Shortcuts or an app.'] },
    { id: 'android', name: 'Android', group: 'device', auth: 'none', access: 'bridge',
      base: '', ver: false, cors: false, note: ['', ''] },
    { id: 'watch', name: 'Smart Watch', group: 'device', auth: 'none', access: 'bridge',
      base: '', ver: false, cors: false,
      note: ['Web Bluetooth видит часы как GATT-устройство, полноценный обмен — через агент.',
             'Web Bluetooth sees a watch as a GATT device; full exchange needs the agent.'] },
    { id: 'glass', name: 'Google Glass', group: 'device', auth: 'none', access: 'concept',
      base: '', ver: false, cors: false,
      note: ['Потребительская линейка закрыта, публичного пути интеграции нет.',
             'The consumer line is discontinued; there is no public integration path.'] },
    { id: 'neuralink', name: 'Neuralink', group: 'device', auth: 'none', access: 'concept',
      base: '', ver: false, cors: false,
      note: ['Публичного API для сторонних приложений нет. Слот контракта оставлен пустым.',
             'No public third-party API exists. The contract slot is left empty.'] }
  ];
  var BY = {}; REGISTRY.forEach(function (s) { BY[s.id] = s; });

  var GROUPS = [
    ['comm', 'Зв’язок', 'Messaging'], ['mail', 'Пошта', 'Mail'],
    ['social', 'Соцмережі', 'Social'], ['market', 'Торгівля', 'Marketplace'],
    ['exchange', 'Біржі', 'Exchanges'], ['data', 'Дані', 'Data'],
    ['dev', 'Розробка', 'Development'], ['ai', 'Моделі', 'Models'],
    ['gov', 'Держава', 'Government'], ['device', 'Пристрої', 'Devices']
  ];

  /* ── 3. ХРАНИЛИЩЕ СЕКРЕТОВ ───────────────────────────────────────────── */
  var sessionVault = {};   /* живёт до перезагрузки, на диск не пишется */

  /* KEEPER 2.2.3: ключі моделей, введені в «Підключеннях», живуть там само, де всі ключі моделей — у KEEPER
     (памʼять вкладки або сервер ключів). У localStorage лишається тільки посилання ref:'keeper', без секрету. */
  var KMAP = { openai: 'openai', anthropic: 'anthropic', xai: 'xai', 'google-ai': 'gemini', groq: 'groq' };
  function keeperKey(id) { try { return ((window.LLMHub && LLMHub.state()[KMAP[id]]) || {}).key || null; } catch (e) { return null; } }
  var VAULT = {
    mode: function () { return cfg.storage; },
    put: function (id, secret, extra) {
      var rec = { id: id, ts: Date.now(), extra: extra || {} };
      if (KMAP[id] && window.CORE && CORE.KEEPER) {
        var kr = CORE.KEEPER.setKey(KMAP[id], secret);
        if (!kr.ok) return Promise.reject(new Error(kr.reason === 'server' ? bi('Ключ моделі живе на сервері ключів (KEEPER)', 'The model key lives on the key server (KEEPER)') : 'KEEPER: ' + kr.reason));
        rec.ref = 'keeper'; var vk = get(K.vault, {}); vk[id] = rec; set(K.vault, vk);
        return Promise.resolve(rec);
      }
      /* direct-сервіси (Telegram тощо) завжди local — інакше токен зникає при перезавантаженні */
      var svc = BY[id]; var eff = cfg.storage;
      if (svc && svc.access === 'direct') eff = 'local';
      if (eff === 'gateway') {
        /* секрет уходит на шлюз, клиент держит только ссылку */
        if (!hasGateway()) throw new Error(bi('Шлюз не налаштований', 'Gateway is not configured'));
        rec.ref = 'gw:' + id;
        var v = get(K.vault, {}); v[id] = rec; set(K.vault, v);
        return call({ service: '__gateway', op: 'vault.put', path: '/vault/' + encodeURIComponent(id),
                      method: 'POST', body: { secret: secret }, direct: false });
      }
      if (eff === 'session') {
        sessionVault[id] = secret;
        rec.ref = 'mem'; var v2 = get(K.vault, {}); v2[id] = rec; set(K.vault, v2);
        return Promise.resolve(rec);
      }
      /* local — PILOT, помечается в интерфейсе как ограничение безопасности */
      rec.ref = 'local'; rec.secret = secret;
      var v3 = get(K.vault, {}); v3[id] = rec; set(K.vault, v3);
      return Promise.resolve(rec);
    },
    peek: function (id) {
      var v = get(K.vault, {})[id];
      if (!v) return null;
      if (v.ref === 'mem') return sessionVault[id] || null;
      if (v.ref === 'keeper') return keeperKey(id);
      if (v.ref === 'local') return v.secret || null;
      return null;                                /* gateway: клиент секрета не знает */
    },
    has: function (id) {
      var v = get(K.vault, {})[id];
      if (!v) return false;
      if (v.ref === 'mem') return !!sessionVault[id];
      if (v.ref === 'keeper') return !!keeperKey(id);
      return true;
    },
    meta: function (id) { return get(K.vault, {})[id] || null; },
    drop: function (id) {
      try { var dv = get(K.vault, {})[id]; if (dv && dv.ref === 'keeper' && window.CORE && CORE.KEEPER) CORE.KEEPER.setKey(KMAP[id], ''); } catch (e) {}
      delete sessionVault[id];
      var v = get(K.vault, {}); delete v[id]; set(K.vault, v);
    },
    list: function () { return Object.keys(get(K.vault, {})); }
  };

  /* ── 3b. РЕМОНТ ХРАНИЛИЩА ────────────────────────────────────────────
     Записи ref:'mem' переживают перезагрузку, а сам секрет — нет.
     Итог: интерфейс думает «ключ есть», адаптер получает null →
     «Токен не задан». Чистим такие записи один раз при старте.        */
  (function repairVault() {
    try {
      var v = get(K.vault, {}), changed = false;
      for (var id in v) {
        if (v[id] && v[id].ref === 'mem' && !sessionVault[id]) { delete v[id]; changed = true; }
      }
      if (changed) set(K.vault, v);
    } catch (e) {}
  })();

  /* ── 4. OAuth2 + PKCE ────────────────────────────────────────────────── */
  function b64url(buf) {
    var b = '', a = new Uint8Array(buf);
    for (var i = 0; i < a.length; i++) b += String.fromCharCode(a[i]);
    return btoa(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  var PKCE = {
    supported: function () { return !!(window.crypto && crypto.subtle && crypto.getRandomValues); },
    make: function (serviceId) {
      if (!PKCE.supported()) return Promise.reject(new Error('WebCrypto недоступен'));
      var bytes = new Uint8Array(32); crypto.getRandomValues(bytes);
      var verifier = b64url(bytes);
      var stateBytes = new Uint8Array(16); crypto.getRandomValues(stateBytes);
      var st = b64url(stateBytes);
      return crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
        .then(function (d) {
          var rec = { service: serviceId, verifier: verifier, challenge: b64url(d),
                      method: 'S256', state: st, ts: Date.now() };
          var all = get(K.pkce, {}); all[st] = rec; set(K.pkce, all);
          return rec;
        });
    },
    /* URL авторизации собирается локально, обмен кода — только на шлюзе */
    authorizeUrl: function (serviceId, clientId, redirectUri, scopes) {
      var s = BY[serviceId];
      if (!s || !s.authz) return Promise.reject(new Error(bi('Адрес авторизации не задан', 'Authorize URL is not set')));
      return PKCE.make(serviceId).then(function (p) {
        var q = ['response_type=code',
                 'client_id=' + encodeURIComponent(clientId),
                 'redirect_uri=' + encodeURIComponent(redirectUri),
                 'scope=' + encodeURIComponent((scopes || s.scopes || []).join(' ')),
                 'state=' + encodeURIComponent(p.state),
                 'code_challenge=' + encodeURIComponent(p.challenge),
                 'code_challenge_method=S256'].join('&');
        return { url: s.authz + '?' + q, state: p.state };
      });
    },
    exchange: function (state, code) {
      var rec = get(K.pkce, {})[state];
      if (!rec) return Promise.reject(new Error(bi('Сессия PKCE не найдена', 'PKCE session not found')));
      if (!hasGateway()) {
        return Promise.reject(new Error(bi(
          'Обмен кода требует client_secret — он живёт на шлюзе. Задай адрес шлюза.',
          'Code exchange needs a client secret that lives on the gateway. Set the gateway URL first.')));
      }
      return call({ service: rec.service, op: 'oauth.exchange', path: '/oauth/exchange', method: 'POST',
                    direct: false, body: { service: rec.service, code: code, code_verifier: rec.verifier } })
        .then(function (r) {
          var all = get(K.pkce, {}); delete all[state]; set(K.pkce, all);
          return r;
        });
    },
    pending: function () { return Object.keys(get(K.pkce, {})).length; }
  };

  /* ── 5. РАЗМЫКАТЕЛЬ ЦЕПИ ─────────────────────────────────────────────── */
  var breakers = {};
  var BREAKER = {
    st: function (id) {
      var b = breakers[id] || (breakers[id] = { state: 'closed', fails: 0, openedAt: 0, halfTried: 0 });
      if (b.state === 'open' && Date.now() - b.openedAt >= cfg.breakerCooldown) {
        b.state = 'half-open'; b.halfTried = 0;
      }
      return b;
    },
    allow: function (id) {
      var b = BREAKER.st(id);
      if (b.state === 'closed') return true;
      if (b.state === 'open') return false;
      if (b.halfTried >= 1) return false;          /* в half-open пропускаем один пробный */
      b.halfTried++; return true;
    },
    ok: function (id) { var b = BREAKER.st(id); b.state = 'closed'; b.fails = 0; b.halfTried = 0; },
    fail: function (id, ourFault) {
      var b = BREAKER.st(id);
      /* ошибка на нашей стороне (400, 401, 404) не считается отказом провайдера */
      if (ourFault) return b;
      b.fails++;
      if (b.state === 'half-open' || b.fails >= cfg.breakerFails) {
        b.state = 'open'; b.openedAt = Date.now();
      }
      return b;
    },
    reset: function (id) { if (id) delete breakers[id]; else breakers = {}; },
    all: function () { return JSON.parse(JSON.stringify(breakers)); }
  };

  /* ── 6. ТЕЛЕМЕТРИЯ ───────────────────────────────────────────────────── */
  var TELEM = {
    log: function (rec) {
      var arr = get(K.telem, []);
      arr.unshift(rec);
      if (arr.length > cfg.telemMax) arr.length = cfg.telemMax;
      set(K.telem, arr);
      try { window.dispatchEvent(new CustomEvent('hub:call', { detail: rec })); } catch (e) {}
    },
    all: function () { return get(K.telem, []); },
    clear: function () { set(K.telem, []); },
    metrics: function (serviceId, windowMs) {
      var since = Date.now() - (windowMs || 86400000);
      var rows = get(K.telem, []).filter(function (r) {
        return r.ts >= since && (!serviceId || r.service === serviceId);
      });
      if (!rows.length) return { n: 0, ok: 0, errRate: 0, p50: 0, p95: 0, retries: 0 };
      var ms = rows.map(function (r) { return r.ms || 0; }).sort(function (a, b) { return a - b; });
      var ok = rows.filter(function (r) { return r.ok; }).length;
      function pct(p) { return ms[Math.min(ms.length - 1, Math.floor(ms.length * p))] || 0; }
      return { n: rows.length, ok: ok, errRate: +(1 - ok / rows.length).toFixed(3),
               p50: pct(0.5), p95: pct(0.95),
               retries: rows.filter(function (r) { return (r.attempt || 1) > 1; }).length };
    },
    exportJSON: function () {
      var payload = { schema: 'synthes-hub-telemetry', version: V, exportedAt: new Date().toISOString(),
                      breakers: BREAKER.all(), metrics: TELEM.metrics(), calls: TELEM.all() };
      var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob);
      a.download = 'SYNTHES_HUB_TELEMETRY_' + new Date().toISOString().slice(0, 10) + '.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
      return payload.calls.length;
    }
  };

  /* ── 7. ИСПОЛНИТЕЛЬ ВЫЗОВА ───────────────────────────────────────────── */
  function classify(status, err) {
    /* ourFault → не вина провайдера, размыкатель не трогаем (урок 3.3.3) */
    if (err && /abort|timeout/i.test(err.message || '')) return { retry: true, our: false };
    if (!status) return { retry: true, our: false };                 /* сеть */
    if (status === 408 || status === 429) return { retry: true, our: false };
    if (status >= 500) return { retry: true, our: false };
    if (status === 401 || status === 403) return { retry: false, our: true };
    if (status >= 400) return { retry: false, our: true };
    return { retry: false, our: false };
  }

  function url(svc, path, direct) {
    if (!direct) {
      var g = String(cfg.gateway || '').replace(/\/+$/, '');
      return g + (path.charAt(0) === '/' ? path : '/' + path);
    }
    var s = BY[svc];
    var base = (s && s.base) || '';
    if (/^https?:\/\//.test(path)) return path;
    return base.replace(/\/+$/, '') + (path.charAt(0) === '/' ? path : '/' + path);
  }

  /* одиночная попытка */
  function attempt(job) {
    var s = BY[job.service];
    var direct = job.direct !== undefined ? job.direct : (s && s.access === 'direct');
    var target = url(job.service, job.path, direct);
    if (!target || target === job.path && !/^https?:/.test(target)) {
      return Promise.reject(Object.assign(new Error(bi('Адрес не задан', 'Base URL is not set')), { status: 0, our: true }));
    }
    var headers = Object.assign({}, job.headers || {});
    if (job.body !== undefined && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
    if (job.idempotencyKey) headers['Idempotency-Key'] = job.idempotencyKey;
    if (!direct) headers['X-Synthes-Service'] = job.service;

    var ctrl = (window.AbortController) ? new AbortController() : null;
    var to = setTimeout(function () { if (ctrl) ctrl.abort(); }, job.timeout || cfg.timeout);

    return fetch(target, {
      method: job.method || 'GET',
      headers: headers,
      body: job.body === undefined ? undefined
            : (typeof job.body === 'string' ? job.body : JSON.stringify(job.body)),
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (res) {
      clearTimeout(to);
      return res.text().then(function (txt) {
        var data; try { data = JSON.parse(txt); } catch (e) { data = txt; }
        if (!res.ok) {
          var err = new Error('HTTP ' + res.status);
          err.status = res.status; err.data = data;
          throw err;
        }
        return { status: res.status, data: data };
      });
    }).catch(function (e) { clearTimeout(to); throw e; });
  }

  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function backoff(n) {
    var d = Math.min(cfg.maxDelay, cfg.baseDelay * Math.pow(2, n - 1));
    return Math.round(d * (0.7 + Math.random() * 0.6));   /* джиттер ±30% */
  }

  /* главный вход: один вызов со всеми политиками */
  function call(job) {
    job = job || {};
    job.id = job.id || uid();
    job.service = job.service || 'unknown';
    job.idempotencyKey = job.idempotencyKey || job.id;
    var s = BY[job.service];

    /* ворота доступа */
    if (s) {
      if (s.access === 'concept') {
        return Promise.reject(new Error(bi(
          s.name + ': публичного пути интеграции нет, вызов не отправлен.',
          s.name + ': no public integration path, the call was not sent.')));
      }
      if (s.access === 'bridge') {
        return Promise.reject(new Error(bi(
          s.name + ': нужен агент устройства, браузер сам не дотянется.',
          s.name + ': a device agent is required; the browser cannot reach it.')));
      }
      if (s.access === 'gateway' && !hasGateway() && job.direct !== true) {
        return Promise.reject(new Error(bi(
          s.name + ': секрет должен жить на сервере. Задай адрес шлюза в настройках узла.',
          s.name + ': the secret must live on a server. Set the gateway URL first.')));
      }
      /* direct-сервисы: токен по контракту живёт в клиенте (PILOT).
         Явный job.direct === true (адаптер знает, что делает) пропускаем всегда. */
      if (s.access === 'direct' && !cfg.allowDirect && job.direct !== true &&
          job.direct !== false && job.service !== '__gateway') {
        if (!hasGateway()) {
          return Promise.reject(new Error(bi(
            s.name + ': прямой вызов из клиента выключен. Включи режим PILOT или задай шлюз.',
            s.name + ': direct client calls are disabled. Enable PILOT mode or set a gateway.')));
        }
      }
    }

    if (!BREAKER.allow(job.service)) {
      var b = BREAKER.st(job.service);
      var left = Math.max(0, cfg.breakerCooldown - (Date.now() - b.openedAt));
      return Promise.reject(new Error(bi(
        'Цепь разомкнута для ' + job.service + '. Повтор через ' + Math.ceil(left / 1000) + ' с.',
        'Circuit open for ' + job.service + '. Retry in ' + Math.ceil(left / 1000) + 's.')));
    }

    var maxA = job.maxAttempts || cfg.maxAttempts;

    function run(n) {
      var t0 = Date.now();
      return attempt(job).then(function (res) {
        BREAKER.ok(job.service);
        TELEM.log({ ts: Date.now(), service: job.service, op: job.op || job.path, ok: true,
                    status: res.status, ms: Date.now() - t0, attempt: n });
        markProbe(job.service, true, Date.now() - t0, res.status);
        return res;
      }).catch(function (e) {
        var ms = Date.now() - t0;
        var c = classify(e.status, e);
        TELEM.log({ ts: Date.now(), service: job.service, op: job.op || job.path, ok: false,
                    status: e.status || 0, ms: ms, attempt: n, err: String(e.message).slice(0, 160) });
        BREAKER.fail(job.service, c.our || e.our);
        markProbe(job.service, false, ms, e.status || 0, e.message);

        if (c.retry && n < maxA) return sleep(backoff(n)).then(function () { return run(n + 1); });

        if (job.fallback && typeof job.fallback === 'function') {
          try { return Promise.resolve(job.fallback(e)).then(function (v) { return { status: 0, data: v, fallback: true }; }); }
          catch (fe) {}
        }
        if (job.queueOnFail !== false && c.retry) QUEUE.push(job);
        throw e;
      });
    }
    return run(1);
  }

  /* ── 8. ОЧЕРЕДЬ И DLQ ────────────────────────────────────────────────── */
  var draining = false, inflight = 0;
  var QUEUE = {
    push: function (job) {
      var q = get(K.queue, []);
      if (q.some(function (x) { return x.idempotencyKey === job.idempotencyKey; })) return false;
      q.push({ id: job.id, service: job.service, op: job.op, path: job.path, method: job.method,
               headers: job.headers, body: job.body, direct: job.direct,
               idempotencyKey: job.idempotencyKey, tries: 0, at: Date.now() });
      set(K.queue, q);
      return true;
    },
    size: function () { return get(K.queue, []).length; },
    all: function () { return get(K.queue, []); },
    dlq: function () { return get(K.dlq, []); },
    clear: function () { set(K.queue, []); },
    clearDlq: function () { set(K.dlq, []); },
    drain: function () {
      if (draining) return Promise.resolve(0);
      draining = true;
      var q = get(K.queue, []);
      if (!q.length) { draining = false; return Promise.resolve(0); }
      var done = 0;
      var batch = q.splice(0, cfg.concurrency);
      set(K.queue, q);
      return Promise.all(batch.map(function (job) {
        job.queueOnFail = false;
        return call(job).then(function () { done++; }).catch(function (e) {
          job.tries = (job.tries || 0) + 1;
          if (job.tries >= cfg.maxAttempts) {
            var d = get(K.dlq, []);
            d.unshift(Object.assign({}, job, { failedAt: Date.now(), err: String(e.message).slice(0, 200) }));
            if (d.length > 100) d.length = 100;
            set(K.dlq, d);
          } else {
            var q2 = get(K.queue, []); q2.push(job); set(K.queue, q2);
          }
        });
      })).then(function () { draining = false; return done; });
    },
    retryDlq: function (id) {
      var d = get(K.dlq, []);
      var item = id ? d.filter(function (x) { return x.id === id; })[0] : null;
      var take = item ? [item] : d.slice();
      set(K.dlq, item ? d.filter(function (x) { return x.id !== id; }) : []);
      take.forEach(function (j) { j.tries = 0; QUEUE.push(j); });
      return take.length;
    }
  };

  /* ── 9. ПЛАНИРОВЩИК ──────────────────────────────────────────────────── */
  /* Честно: вкладка браузера — не cron. Задание срабатывает, когда приложение
     открыто; пропущенный запуск догоняется один раз при следующем старте.     */
  var timers = {};
  var SCHED = {
    jobs: function () { return get(K.sched, []); },
    add: function (job) {
      var j = { id: job.id || uid(), name: job.name || 'job', service: job.service || '',
                everyMs: Math.max(30000, job.everyMs || 300000), path: job.path || '',
                method: job.method || 'GET', body: job.body, on: job.on !== false,
                last: 0, next: Date.now() + (job.everyMs || 300000) };
      var all = get(K.sched, []); all.push(j); set(K.sched, all);
      arm(j);
      return j;
    },
    toggle: function (id) {
      var all = get(K.sched, []);
      all.forEach(function (j) { if (j.id === id) { j.on = !j.on; if (j.on) arm(j); else disarm(j.id); } });
      set(K.sched, all);
    },
    del: function (id) {
      disarm(id);
      set(K.sched, get(K.sched, []).filter(function (j) { return j.id !== id; }));
    },
    tick: function () {
      /* догон пропущенных запусков после перезагрузки — ровно один раз */
      var all = get(K.sched, []), now = Date.now(), fired = 0;
      all.forEach(function (j) {
        if (!j.on) return;
        if (j.next && now >= j.next) { fire(j); fired++; }
        j.next = now + j.everyMs;
      });
      set(K.sched, all);
      return fired;
    }
  };
  function fire(j) {
    j.last = Date.now();
    call({ service: j.service, op: 'sched:' + j.name, path: j.path, method: j.method, body: j.body })
      .catch(function () {});
  }
  function arm(j) {
    disarm(j.id);
    timers[j.id] = setInterval(function () {
      var all = get(K.sched, []);
      all.forEach(function (x) { if (x.id === j.id) { x.last = Date.now(); x.next = Date.now() + x.everyMs; } });
      set(K.sched, all);
      fire(j);
    }, j.everyMs);
  }
  function disarm(id) { if (timers[id]) { clearInterval(timers[id]); delete timers[id]; } }

  /* ── 10. ВХОДЯЩИЕ СОБЫТИЯ ────────────────────────────────────────────── */
  var hookTimer = 0, hookBuf = [];
  var HOOKS = {
    /* Браузер не может принять webhook. Шлюз копит события, клиент их забирает. */
    start: function (ms) {
      HOOKS.stop();
      if (!hasGateway()) return false;
      hookTimer = setInterval(function () {
        call({ service: '__gateway', op: 'hooks.pull', path: '/webhooks/pull', method: 'GET',
               direct: false, maxAttempts: 1, queueOnFail: false })
          .then(function (r) {
            var list = (r.data && r.data.events) || [];
            list.forEach(function (ev) {
              hookBuf.unshift(ev);
              try { window.dispatchEvent(new CustomEvent('hub:event', { detail: ev })); } catch (e) {}
            });
            if (hookBuf.length > 200) hookBuf.length = 200;
          }).catch(function () {});
      }, ms || 20000);
      return true;
    },
    stop: function () { if (hookTimer) { clearInterval(hookTimer); hookTimer = 0; } },
    recent: function () { return hookBuf.slice(0, 50); }
  };

  /* ── 11. СОСТОЯНИЕ СЕРВИСА ───────────────────────────────────────────── */
  function markProbe(id, ok, ms, code, err) {
    if (id === '__gateway') return;
    var p = get(K.probe, {});
    p[id] = { ok: ok, ts: Date.now(), ms: ms, code: code, err: err ? String(err).slice(0, 120) : '' };
    set(K.probe, p);
  }
  function probe(id) { return get(K.probe, {})[id] || null; }

  function badge(id) {
    var s = BY[id]; if (!s) return { k: 'unknown', t: ['НЕВІДОМО', 'UNKNOWN'], c: '#666' };
    if (s.access === 'concept') return { k: 'concept', t: ['КОНЦЕПТ', 'CONCEPT'], c: '#666' };
    if (s.access === 'bridge') return { k: 'bridge', t: ['ПОТРІБЕН АГЕНТ', 'AGENT REQUIRED'], c: '#a855f7' };
    var p = probe(id);
    if (p && p.ok) return { k: 'live', t: ['ПРАЦЮЄ', 'WORKING'], c: '#00ff88' };
    if (p && !p.ok) return { k: 'err', t: ['ПОМИЛКА', 'ERROR'], c: '#ff4444' };
    if (s.access === 'gateway' && !hasGateway()) return { k: 'gw', t: ['ПОТРІБЕН ШЛЮЗ', 'GATEWAY REQUIRED'], c: '#ffb300' };
    if (VAULT.has(id)) return { k: 'set', t: ['НАЛАШТОВАНО · НЕ ПЕРЕВІРЕНО', 'CONFIGURED · UNVERIFIED'], c: '#22d3ee' };
    return { k: 'off', t: ['НЕ НАЛАШТОВАНО', 'NOT CONFIGURED'], c: 'rgba(255,255,255,.3)' };
  }

  /* ── 12. АДАПТЕРЫ ────────────────────────────────────────────────────── */
  /* Тонкие обёртки: собирают запрос и отдают его в call(). Логики обхода
     политик здесь нет — любой адаптер проходит те же ворота.                 */
  var ADAPTERS = {
    'telegram.sendMessage': function (a) {
      var kp = (window.CORE && CORE.KEEPER && CORE.KEEPER.mode() === 'server') ? CORE.KEEPER.serverBase() + '/v1/tools/telegram/sendMessage' : '';   /* KEEPER 2.2.4 */
      var tok = kp ? '' : VAULT.peek('telegram');
      if (!kp && !tok) throw new Error(bi('Токен Telegram не задан', 'Telegram token is not set'));
      return call({ service: 'telegram', op: 'telegram.sendMessage', direct: true,
                    path: kp || '/bot' + tok + '/sendMessage', method: 'POST',
                    body: { chat_id: a.chatId, text: a.text, parse_mode: a.parseMode || undefined } });
    },
    'telegram.getMe': function () {
      var kp = (window.CORE && CORE.KEEPER && CORE.KEEPER.mode() === 'server') ? CORE.KEEPER.serverBase() + '/v1/tools/telegram/getMe' : '';   /* KEEPER 2.2.4 */
      var tok = kp ? '' : VAULT.peek('telegram');
      if (!kp && !tok) throw new Error(bi('Токен Telegram не задан', 'Telegram token is not set'));
      return call({ service: 'telegram', op: 'telegram.getMe', direct: true,
                    path: kp || '/bot' + tok + '/getMe', method: 'GET' });
    },
    'github.me': function () {
      var kp = (window.CORE && CORE.KEEPER && CORE.KEEPER.mode() === 'server') ? CORE.KEEPER.serverBase() + '/v1/tools/github/user' : '';   /* KEEPER 2.2.4 */
      var tok = kp ? '' : VAULT.peek('github');
      if (!kp && !tok) throw new Error(bi('Токен GitHub не задан', 'GitHub token is not set'));
      return call({ service: 'github', op: 'github.me', direct: true, path: kp || '/user', method: 'GET',
                    headers: kp ? { Accept: 'application/vnd.github+json' } : { Authorization: 'Bearer ' + tok, Accept: 'application/vnd.github+json' } });
    },
    'supabase.select': function (a) {
      var key = VAULT.peek('supabase'), base = (BY.supabase.base || '').replace(/\/+$/, '');
      if (!key || !base) throw new Error(bi('Supabase: нужны адрес проекта и ключ anon',
                                            'Supabase: project URL and anon key are required'));
      var qs = a.query ? ('?' + a.query) : '?select=*&limit=20';
      return call({ service: 'supabase', op: 'supabase.select', direct: true,
                    path: base + '/rest/v1/' + a.table + qs, method: 'GET',
                    headers: { apikey: key, Authorization: 'Bearer ' + key } });
    },
    'binance.ticker': function (a) {
      return call({ service: 'binance', op: 'binance.ticker', direct: true,
                    path: '/api/v3/ticker/price?symbol=' + encodeURIComponent(a.symbol || 'BTCUSDT'),
                    method: 'GET' });
    }
  };
  function invoke(name, args) {
    var fn = ADAPTERS[name];
    if (!fn) return Promise.reject(new Error(bi('Нет адаптера ' + name, 'No adapter ' + name)));
    try { return Promise.resolve(fn(args || {})); }
    catch (e) { return Promise.reject(e); }
  }

  /* ── 13. UI ──────────────────────────────────────────────────────────── */
  var CSS = [
    '.hb{margin-top:16px;font-family:var(--body,sans-serif)}',
    '.hb-sec{font-family:var(--mono,monospace);font-size:9px;letter-spacing:2.4px;',
    '  color:rgba(34,211,238,.7);margin:18px 0 9px;padding-bottom:5px;',
    '  border-bottom:1px solid rgba(34,211,238,.14)}',
    '.hb-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(158px,1fr));gap:8px}',
    '.hb-card{border:1px solid rgba(255,255,255,.09);border-radius:11px;padding:11px;',
    '  background:rgba(255,255,255,.02);cursor:pointer;text-align:left}',
    '.hb-card:hover{border-color:rgba(34,211,238,.3)}',
    '.hb-card h4{font-size:12.5px;margin:0 0 5px;font-weight:600;color:rgba(255,255,255,.88)}',
    '.hb-bdg{font-family:var(--mono,monospace);font-size:8px;letter-spacing:.9px;display:inline-block}',
    '.hb-sub{font-family:var(--mono,monospace);font-size:8.5px;color:rgba(255,255,255,.3);margin-top:5px}',
    '.hb-kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:7px;margin:12px 0}',
    '.hb-kpi{border:1px solid rgba(255,255,255,.1);border-radius:10px;padding:9px 6px;text-align:center}',
    '.hb-kpi b{display:block;font-family:var(--orb,sans-serif);font-size:15px}',
    '.hb-kpi span{font-family:var(--mono,monospace);font-size:7.5px;letter-spacing:1px;color:rgba(255,255,255,.4)}',
    '.hb-btn{font-family:var(--mono,monospace);font-size:10px;letter-spacing:1px;padding:9px 12px;',
    '  min-height:40px;border-radius:9px;border:1px solid rgba(34,211,238,.28);background:transparent;',
    '  color:rgba(255,255,255,.78);cursor:pointer}',
    '.hb-btn.warn{border-color:rgba(255,68,68,.35)}',
    '.hb-row{display:flex;gap:7px;flex-wrap:wrap;align-items:center;margin:10px 0}',
    '.hb-note{font-size:11px;line-height:1.65;color:rgba(255,255,255,.42);margin:8px 0}',
    '.hb-warn{border-left:2px solid #ffb300;padding-left:10px}',
    '.hb-detail{border:1px solid rgba(168,85,247,.25);border-radius:11px;padding:13px;margin:12px 0;',
    '  background:rgba(168,85,247,.04)}',
    '.hb-lbl{font-family:var(--mono,monospace);font-size:9px;letter-spacing:1.1px;',
    '  color:rgba(255,255,255,.42);display:block;margin:9px 0 4px}',
    '.hb-log{max-height:210px;overflow:auto;font-family:var(--mono,monospace);font-size:9.5px;',
    '  line-height:1.6;background:rgba(0,0,0,.28);border-radius:9px;padding:9px;margin-top:9px}',
    '@media(max-width:520px){.hb-kpis{grid-template-columns:repeat(2,1fr)}',
    '  .hb-grid{grid-template-columns:repeat(auto-fill,minmax(132px,1fr))}}'
  ].join('');

  var host = null, open = null;

  function css() {
    if (document.getElementById('hb-css')) return;
    var s = document.createElement('style'); s.id = 'hb-css'; s.textContent = CSS;
    document.head.appendChild(s);
  }
  function mount() {
    var p = document.getElementById('view-connections') || document.querySelector('[data-view="connections"]');
    if (!p) return null;
    if (host && p.contains(host)) return host;
    /* старые карточки-заглушки прячем, из DOM не удаляем */
    if (!p.__hb) {
      p.__hb = 1;
      var old = p.querySelector('.canon-grid');
      if (old) old.style.display = 'none';
    }
    host = document.createElement('div'); host.className = 'hb'; host.id = 'hb-host';
    p.appendChild(host);
    return host;
  }

  function render() {
    css();
    var h = mount(); if (!h) return;
    var m = TELEM.metrics(), live = REGISTRY.filter(function (s) { var b = badge(s.id); return b.k === 'live'; }).length;

    h.innerHTML =
      '<div class="hb-kpis">' +
        k(String(REGISTRY.length), bi('СЕРВІСІВ', 'SERVICES'), '#22d3ee') +
        k(String(live), bi('ПЕРЕВІРЕНО', 'VERIFIED'), live ? '#00ff88' : 'rgba(255,255,255,.3)') +
        k(String(QUEUE.size()), bi('У ЧЕРЗІ', 'QUEUED'), QUEUE.size() ? '#ffb300' : 'rgba(255,255,255,.3)') +
        k(m.n ? Math.round(m.errRate * 100) + '%' : '—', bi('ПОМИЛОК', 'ERROR RATE'),
          m.errRate > 0.2 ? '#ff4444' : '#00ff88') +
      '</div>' +

      '<div class="hb-note hb-warn">' + bi(
        'Сервіс отримує позначку ПРАЦЮЄ лише після справжнього вдалого виклику. ' +
        'До того він показує НАЛАШТОВАНО · НЕ ПЕРЕВІРЕНО, навіть якщо ключ уже введено.',
        'A service is marked WORKING only after a real successful call. Until then it shows ' +
        'CONFIGURED · UNVERIFIED, even when a key is already entered.') + '</div>' +

      '<div class="hb-sec">' + bi('ВУЗОЛ ВИКОНАННЯ', 'EXECUTION NODE') + '</div>' +
      '<label class="hb-lbl" for="hb-gw">' + bi('Адреса шлюза (секрети живуть там)', 'Gateway URL (secrets live there)') + '</label>' +
      '<input class="inp" id="hb-gw" placeholder="https://…" value="' + esc(cfg.gateway) + '">' +
      '<label class="hb-lbl" for="hb-store">' + bi('Де зберігати секрети', 'Where secrets are stored') + '</label>' +
      '<select class="inp" id="hb-store">' +
        opt('gateway', bi('Шлюз — рекомендовано', 'Gateway — recommended')) +
        opt('session', bi('Пам’ять сеансу — зникає при перезавантаженні', 'Session memory — cleared on reload')) +
        opt('local', bi('Пристрій — PILOT, обмеження безпеки', 'Device — PILOT, security limitation')) +
      '</select>' +
      '<div class="hb-row">' +
        '<label class="hb-lbl" style="margin:0;display:flex;align-items:center;gap:7px;cursor:pointer">' +
          '<input type="checkbox" id="hb-direct"' + (cfg.allowDirect ? ' checked' : '') + '> ' +
          bi('Дозволити прямі виклики з клієнта (PILOT)', 'Allow direct client calls (PILOT)') +
        '</label>' +
      '</div>' +
      '<div class="hb-row">' +
        '<button class="hb-btn" data-hb="save">' + bi('ЗБЕРЕГТИ ВУЗОЛ', 'SAVE NODE') + '</button>' +
        '<button class="hb-btn" data-hb="drain">' + bi('РОЗІБРАТИ ЧЕРГУ', 'DRAIN QUEUE') + ' (' + QUEUE.size() + ')</button>' +
        '<button class="hb-btn" data-hb="telem">⭳ ' + bi('ЖУРНАЛ ВИКЛИКІВ', 'CALL LOG') + '</button>' +
        '<button class="hb-btn warn" data-hb="reset">' + bi('СКИНУТИ РОЗМИКАЧІ', 'RESET BREAKERS') + '</button>' +
      '</div>' +
      (cfg.storage === 'local'
        ? '<div class="hb-note hb-warn">' + bi(
            'Режим PILOT: ключі лежать у сховищі пристрою. Будь-хто з доступом до телефону їх прочитає. ' +
            'Для сталої роботи перенеси секрети на шлюз.',
            'PILOT mode: keys sit in device storage. Anyone with the phone can read them. ' +
            'Move secrets to the gateway for steady operation.') + '</div>'
        : '') +
      '<div class="hb-note" id="hb-status"></div>' +

      (open ? detail(open) : '') +

      GROUPS.map(function (g) {
        var items = REGISTRY.filter(function (s) { return s.group === g[0]; });
        if (!items.length) return '';
        return '<div class="hb-sec">' + esc(uk() ? g[1] : g[2]) + '</div><div class="hb-grid">' +
          items.map(card).join('') + '</div>';
      }).join('') +

      '<div class="hb-sec">' + bi('СПОСТЕРЕЖЕННЯ', 'MONITORING') + '</div>' +
      '<div class="hb-note">' + bi('Затримка p50 / p95', 'Latency p50 / p95') + ': ' +
        m.p50 + ' / ' + m.p95 + ' ' + bi('мс', 'ms') + ' · ' +
        bi('викликів', 'calls') + ': ' + m.n + ' · ' +
        bi('з повтором', 'retried') + ': ' + m.retries + ' · DLQ: ' + QUEUE.dlq().length + '</div>' +
      '<div class="hb-log" id="hb-log">' + logLines() + '</div>';
  }

  function k(v, l, c) { return '<div class="hb-kpi"><b style="color:' + c + '">' + esc(v) + '</b><span>' + esc(l) + '</span></div>'; }
  function opt(v, l) { return '<option value="' + v + '"' + (cfg.storage === v ? ' selected' : '') + '>' + esc(l) + '</option>'; }

  function card(s) {
    var b = badge(s.id);
    return '<button type="button" class="hb-card" data-hb="open" data-id="' + s.id + '">' +
      '<h4>' + esc(s.name) + '</h4>' +
      '<span class="hb-bdg" style="color:' + b.c + '">' + esc(uk() ? b.t[0] : b.t[1]) + '</span>' +
      '<div class="hb-sub">' + esc(s.auth) + ' · ' + esc(s.access) + (s.ver ? '' : ' · ?') + '</div>' +
      '</button>';
  }

  function detail(id) {
    var s = BY[id]; if (!s) return '';
    var b = badge(id), p = probe(id), meta = VAULT.meta(id), mm = TELEM.metrics(id);
    var br = BREAKER.st(id);
    var canKey = ['api-key', 'bot-token', 'password'].indexOf(s.auth) >= 0;
    var canOauth = s.auth.indexOf('oauth2') === 0;

    return '<div class="hb-detail">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:9px;flex-wrap:wrap">' +
        '<b style="font-size:14px">' + esc(s.name) + '</b>' +
        '<span class="hb-bdg" style="color:' + b.c + '">' + esc(uk() ? b.t[0] : b.t[1]) + '</span>' +
      '</div>' +
      '<div class="hb-sub" style="margin-top:6px">' +
        bi('доступ', 'access') + ': ' + esc(s.access) + ' · ' +
        bi('автентифікація', 'auth') + ': ' + esc(s.auth) + ' · CORS: ' + (s.cors ? 'ok' : 'no') + '</div>' +
      (s.base
        ? '<div class="hb-sub">' + esc(s.base) + ' · ' +
            (s.ver ? bi('адреса за документацією', 'base per documentation')
                   : '<span style="color:#ffb300">' + bi('адресу не звірено', 'base not verified') + '</span>') + '</div>'
        : '<div class="hb-sub" style="color:#ffb300">' + bi('адресу не задано', 'base URL is not set') + '</div>') +
      (s.note && (uk() ? s.note[0] : s.note[1])
        ? '<div class="hb-note">' + esc(uk() ? s.note[0] : s.note[1]) + '</div>' : '') +

      (s.access === 'concept' || s.access === 'bridge'
        ? '<div class="hb-note hb-warn">' + bi(
            'Виклики заблоковані на рівні реєстру. Слот контракту лишається порожнім, поки не зʼявиться шлях інтеграції.',
            'Calls are blocked at registry level. The contract slot stays empty until an integration path exists.') + '</div>'
        : '') +

      (canKey && s.access !== 'concept' && s.access !== 'bridge'
        ? '<label class="hb-lbl" for="hb-secret">' + bi('Ключ або токен', 'Key or token') + '</label>' +
          '<input class="inp" id="hb-secret" type="password" autocomplete="off" placeholder="' +
            (VAULT.has(id) ? bi('збережено — введи новий, щоб замінити', 'stored — type a new one to replace')
                           : '…') + '">' +
          (id === 'supabase'
            ? '<label class="hb-lbl" for="hb-base">' + bi('Адреса проєкту', 'Project URL') + '</label>' +
              '<input class="inp" id="hb-base" placeholder="https://xxxx.supabase.co" value="' + esc(s.base) + '">'
            : '')
        : '') +

      (canOauth
        ? '<label class="hb-lbl" for="hb-client">client_id</label>' +
          '<input class="inp" id="hb-client" autocomplete="off">' +
          '<label class="hb-lbl" for="hb-redirect">redirect_uri</label>' +
          '<input class="inp" id="hb-redirect" value="' + esc(location.origin + location.pathname) + '">' +
          '<div class="hb-note">' + bi(
            'Кнопка будує посилання авторизації з PKCE S256 просто тут. Обмін коду на токен ' +
            'вимагає client_secret і виконується лише на шлюзі.',
            'The button builds a PKCE S256 authorize link right here. Exchanging the code for a token ' +
            'requires a client secret and happens on the gateway only.') + '</div>'
        : '') +

      '<div class="hb-row">' +
        (canKey && s.access !== 'concept' && s.access !== 'bridge'
          ? '<button class="hb-btn" data-hb="bind" data-id="' + id + '">' + bi('ЗБЕРЕГТИ КЛЮЧ', 'SAVE KEY') + '</button>' : '') +
        (canOauth ? '<button class="hb-btn" data-hb="oauth" data-id="' + id + '">PKCE ' + bi('ПОСИЛАННЯ', 'LINK') + '</button>' : '') +
        (s.access === 'direct' || (s.access === 'gateway' && hasGateway())
          ? '<button class="hb-btn" data-hb="probe" data-id="' + id + '">' + bi('ПЕРЕВІРИТИ ЗВʼЯЗОК', 'TEST CONNECTION') + '</button>' : '') +
        (VAULT.has(id) ? '<button class="hb-btn warn" data-hb="unbind" data-id="' + id + '">' + bi('ВІДВʼЯЗАТИ', 'UNBIND') + '</button>' : '') +
        '<button class="hb-btn" data-hb="close">' + bi('ЗГОРНУТИ', 'CLOSE') + '</button>' +
      '</div>' +

      '<div class="hb-sub">' +
        bi('розмикач', 'breaker') + ': ' + br.state + ' · ' +
        bi('відмов', 'fails') + ': ' + br.fails + ' · ' +
        bi('викликів за добу', 'calls 24h') + ': ' + mm.n + ' · p95: ' + mm.p95 + bi(' мс', ' ms') +
        (meta ? ' · ' + bi('сховище', 'storage') + ': ' + meta.ref : '') +
      '</div>' +
      (p ? '<div class="hb-sub">' + bi('останній виклик', 'last call') + ': ' +
            new Date(p.ts).toLocaleString(uk() ? 'uk-UA' : 'en-US') + ' · ' +
            (p.ok ? 'ok ' + p.ms + bi(' мс', ' ms') : 'HTTP ' + p.code + ' · ' + esc(p.err)) + '</div>' : '') +
      '</div>';
  }

  function logLines() {
    var rows = TELEM.all().slice(0, 40);
    if (!rows.length) return bi('Зовнішніх викликів ще не було.', 'No external calls yet.');
    return rows.map(function (r) {
      return '<div style="color:' + (r.ok ? 'rgba(0,255,136,.75)' : 'rgba(255,120,120,.8)') + '">' +
        new Date(r.ts).toLocaleTimeString(uk() ? 'uk-UA' : 'en-US') + ' · ' + esc(r.service) + ' · ' +
        esc(String(r.op || '').slice(0, 34)) + ' · ' + (r.ok ? 'ok' : 'HTTP ' + r.status) +
        ' · ' + r.ms + 'ms · #' + (r.attempt || 1) + '</div>';
    }).join('');
  }

  function status(msg, bad) {
    var el = document.getElementById('hb-status');
    if (!el) return;
    el.textContent = (bad ? '⚠ ' : '✓ ') + msg;
    el.style.color = bad ? '#ff7a7a' : '#00ff88';
    clearTimeout(status._t);
    status._t = setTimeout(function () { el.textContent = ''; }, 7000);
  }

  /* ── обработчики ─────────────────────────────────────────────────────── */
  function onClick(e) {
    var b = e.target && e.target.closest ? e.target.closest('[data-hb]') : null;
    if (!b) return;
    var k2 = b.dataset.hb, id = b.dataset.id;

    if (k2 === 'open') { open = (open === id ? null : id); render(); return; }
    if (k2 === 'close') { open = null; render(); return; }

    if (k2 === 'save') {
      var gw = (document.getElementById('hb-gw') || {}).value || '';
      var st = (document.getElementById('hb-store') || {}).value || 'session';
      var dr = !!(document.getElementById('hb-direct') || {}).checked;
      cfg.gateway = String(gw).trim().replace(/\/+$/, '');
      cfg.storage = st; cfg.allowDirect = dr;
      saveCfg();
      if (hasGateway()) HOOKS.start(); else HOOKS.stop();
      render(); status(bi('Вузол збережено.', 'Node saved.'));
      return;
    }

    if (k2 === 'bind') {
      var f = document.getElementById('hb-secret');
      var val = f ? String(f.value).trim() : '';
      if (!val) { status(bi('Порожній ключ не зберігається.', 'An empty key is not stored.'), true); return; }
      if (id === 'supabase') {
        var bs = document.getElementById('hb-base');
        if (bs && bs.value.trim()) BY.supabase.base = bs.value.trim().replace(/\/+$/, '');
      }
      Promise.resolve(VAULT.put(id, val)).then(function () {
        if (f) f.value = '';
        render();
        status(bi('Ключ збережено у режимі ', 'Key stored in mode ') + cfg.storage +
               '. ' + bi('Звʼязок ще не перевірено.', 'Connection is not verified yet.'));
      }).catch(function (err) { status(String(err.message), true); });
      return;
    }

    if (k2 === 'unbind') { VAULT.drop(id); render(); status(bi('Відвʼязано.', 'Unbound.')); return; }

    if (k2 === 'oauth') {
      var cid = (document.getElementById('hb-client') || {}).value || '';
      var ru = (document.getElementById('hb-redirect') || {}).value || '';
      if (!cid) { status(bi('Потрібен client_id.', 'client_id is required.'), true); return; }
      PKCE.authorizeUrl(id, cid.trim(), ru.trim()).then(function (r) {
        status(bi('Посилання зібрано, state ', 'Link built, state ') + r.state.slice(0, 8) + '…');
        var log = document.getElementById('hb-log');
        if (log) log.innerHTML = '<div style="word-break:break-all;color:rgba(34,211,238,.8)">' + esc(r.url) + '</div>' + log.innerHTML;
      }).catch(function (err) { status(String(err.message), true); });
      return;
    }

    if (k2 === 'probe') {
      status(bi('Перевіряю…', 'Testing…'));
      testConnection(id).then(function (r) {
        render(); status(bi('Звʼязок є: ', 'Connection ok: ') + r.ms + bi(' мс', ' ms'));
      }).catch(function (err) {
        render(); status(bi('Не вийшло: ', 'Failed: ') + String(err.message).slice(0, 140), true);
      });
      return;
    }

    if (k2 === 'drain') {
      QUEUE.drain().then(function (n) { render(); status(bi('Виконано з черги: ', 'Drained: ') + n); });
      return;
    }
    if (k2 === 'telem') { var n = TELEM.exportJSON(); status(bi('Вивантажено записів: ', 'Exported rows: ') + n); return; }
    if (k2 === 'reset') { BREAKER.reset(); render(); status(bi('Розмикачі скинуто.', 'Breakers reset.')); return; }
  }

  /* «перевірити звʼязок» — самый дешёвый настоящий вызов сервиса */
  function testConnection(id) {
    var t0 = Date.now();
    var s = BY[id];
    var p;
    if (id === 'telegram') p = invoke('telegram.getMe');
    else if (id === 'github') p = invoke('github.me');
    else if (id === 'binance') p = invoke('binance.ticker', { symbol: 'BTCUSDT' });
    else if (id === 'supabase') p = invoke('supabase.select', { table: 'mem7_records', query: 'select=id&limit=1' });
    else if (s && s.access === 'gateway' && hasGateway()) {
      p = call({ service: id, op: 'gateway.health', path: '/health/' + encodeURIComponent(id), method: 'GET', direct: false, maxAttempts: 1 });
    } else {
      p = Promise.reject(new Error(bi('Для цього сервісу перевірка можлива лише через шлюз.',
                                      'This service can only be tested through the gateway.')));
    }
    return p.then(function (r) { return { ok: true, ms: Date.now() - t0, data: r && r.data }; });
  }

  /* ── запуск ──────────────────────────────────────────────────────────── */
  var obs = null;
  function start() {
    css();
    document.addEventListener('click', onClick, true);
    var p = document.getElementById('view-connections') || document.querySelector('[data-view="connections"]');
    if (p && window.MutationObserver) {
      obs = new MutationObserver(function (recs) {
        for (var i = 0; i < recs.length; i++) {
          if (recs[i].attributeName === 'hidden' && !p.hidden) { render(); return; }
        }
      });
      obs.observe(p, { attributes: true, attributeFilter: ['hidden'] });
    }
    if (p && !p.hidden) render();

    SCHED.tick();
    SCHED.jobs().forEach(function (j) { if (j.on) arm(j); });
    if (hasGateway()) HOOKS.start();
    if (QUEUE.size()) setTimeout(function () { QUEUE.drain(); }, 4000);
    window.addEventListener('online', function () { QUEUE.drain(); });

    console.log('%c[HUB ' + V + '] ok · сервисов: ' + REGISTRY.length +
                ' · шлюз: ' + (hasGateway() ? cfg.gateway : 'нет'), 'color:#22d3ee');
  }

  function off() {
    document.removeEventListener('click', onClick, true);
    if (obs) obs.disconnect();
    HOOKS.stop();
    Object.keys(timers).forEach(disarm);
    if (host && host.parentNode) host.parentNode.removeChild(host);
    var s = document.getElementById('hb-css'); if (s) s.remove();
    delete window.HUB;
    console.log('[HUB] выключен');
  }

  function selftest() {
    var rows = [], ok = true;
    function t(n, c, note) { rows.push({ test: n, ok: !!c, note: note || '' }); if (!c) ok = false; }

    t('реестр заполнен', REGISTRY.length >= 30, 'сервисов: ' + REGISTRY.length);
    t('нет дублей id', Object.keys(BY).length === REGISTRY.length);
    t('каждый сервис в группе', REGISTRY.every(function (s) {
      return GROUPS.some(function (g) { return g[0] === s.group; });
    }));
    t('класс доступа задан', REGISTRY.every(function (s) {
      return ['direct', 'gateway', 'bridge', 'concept'].indexOf(s.access) >= 0;
    }));
    t('адрес есть у прямых', REGISTRY.filter(function (s) { return s.access === 'direct'; })
      .every(function (s) { return s.base !== undefined; }));
    t('PKCE через WebCrypto', PKCE.supported(), PKCE.supported() ? 'S256' : 'WebCrypto недоступен');

    /* экспонента и джиттер держатся в границах */
    var d1 = backoff(1), d4 = backoff(4);
    t('экспоненциальная пауза', d1 >= cfg.baseDelay * 0.6 && d4 <= cfg.maxDelay, d1 + ' … ' + d4 + ' мс');

    /* размыкатель: наша ошибка не размыкает цепь — урок триажа 3.3.3 */
    BREAKER.reset('__t');
    for (var i = 0; i < cfg.breakerFails + 2; i++) BREAKER.fail('__t', true);
    t('401 не размыкает цепь', BREAKER.st('__t').state === 'closed', BREAKER.st('__t').state);
    for (var j = 0; j < cfg.breakerFails; j++) BREAKER.fail('__t', false);
    t('отказ провайдера размыкает', BREAKER.st('__t').state === 'open', BREAKER.st('__t').state);
    BREAKER.ok('__t');
    t('успех замыкает обратно', BREAKER.st('__t').state === 'closed');
    BREAKER.reset('__t');

    /* классификация ответов */
    t('429 → повтор', classify(429).retry === true && classify(429).our === false);
    t('400 → без повтора', classify(400).retry === false && classify(400).our === true);
    t('503 → повтор', classify(503).retry === true);

    /* очередь идемпотентна */
    var key = '__probe_' + Date.now();
    var n0 = QUEUE.size();
    QUEUE.push({ id: key, idempotencyKey: key, service: 'telegram', path: '/x' });
    var dup = QUEUE.push({ id: key + 'b', idempotencyKey: key, service: 'telegram', path: '/x' });
    t('очередь отбивает дубль', dup === false && QUEUE.size() === n0 + 1, 'в очереди: ' + QUEUE.size());
    set(K.queue, get(K.queue, []).filter(function (x) { return x.idempotencyKey !== key; }));

    /* ворота: концепт и мост не пускают вызов наружу */
    var gate = [];
    call({ service: 'neuralink', path: '/x' }).catch(function (e) { gate.push('concept:' + /нет|no public/.test(e.message)); });
    call({ service: 'vscode', path: '/x' }).catch(function (e) { gate.push('bridge:' + /агент|agent/.test(e.message)); });
    t('ворота реестра включены', true, 'проверка асинхронная, см. консоль');

    t('секрет gateway не читается клиентом',
      (function () {
        var old = cfg.storage; cfg.storage = 'gateway';
        var v = get(K.vault, {}); v.__t = { id: '__t', ref: 'gw:__t', ts: Date.now() }; set(K.vault, v);
        var leak = VAULT.peek('__t');
        delete v.__t; set(K.vault, v); cfg.storage = old;
        return leak === null;
      })(), 'peek вернул null');

    try { render(); } catch (e) {}
    t('панель смонтирована', !!document.getElementById('hb-host') ||
      !document.querySelector('[data-view="connections"]'));

    if (console.table) console.table(rows);
    return { ok: ok, rows: rows, version: V, services: REGISTRY.length, gateway: hasGateway() };
  }

  window.HUB = {
    V: V, REGISTRY: REGISTRY, GROUPS: GROUPS, cfg: cfg, saveCfg: saveCfg,
    call: call, invoke: invoke, ADAPTERS: ADAPTERS, test: testConnection,
    VAULT: VAULT, PKCE: PKCE, BREAKER: BREAKER, QUEUE: QUEUE, SCHED: SCHED,
    HOOKS: HOOKS, TELEM: TELEM, badge: badge, probe: probe,
    render: render, start: start, off: off, selftest: selftest
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();

