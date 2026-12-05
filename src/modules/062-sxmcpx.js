
(function () {
  'use strict';
  if (window.SXMCPX) return;
  var PK = 'sx.mcp.policy', CK = 'sx.mcp.cfg';
  function ld(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function sv(k, v) { try {
    /* KEEPER 2.2.4: у режимі сервера токени Telegram/GitHub на диск не пишуться */
    if (k === CK && window.CORE && CORE.KEEPER && CORE.KEEPER.mode() === 'server') { v = JSON.parse(JSON.stringify(v)); if (v.tg) v.tg.token = ''; if (v.gh) v.gh.token = ''; }
    localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function T(ru, uk, en) { var l = 'uk'; try { l = (window.SXCanon && SXCanon.lang) ? SXCanon.lang() : 'uk'; } catch (e) {} return l === 'en' ? en : (l === 'uk' && uk ? uk : ru); }   /* DEBUG 0.0.2: глобальной lang нет — EN не включался */
  var CAPS = ['read', 'execute', 'write', 'autonomous'];
  var CAPN = { read: ['читать', 'read'], execute: ['выполнять', 'execute'], write: ['писать / отправлять', 'write / send'], autonomous: ['автономно', 'autonomous'] };
  var TOOLS_INFO = { 'get-me': ['Проверить бота (getMe)', 'read'], 'send-message': ['Отправить сообщение', 'write'], 'geocode': ['Найти город', 'read'], 'forecast': ['Погода сейчас и сегодня', 'read'], 'status': ['Состояние синхронизации', 'read'], 'sync': ['Синхронизировать память MEM7', 'write'], 'select': ['Прочитать таблицу', 'read'], 'me': ['Кто я (профиль)', 'read'], 'repos': ['Мои репозитории', 'read'], 'issues': ['Открытые issues', 'read'], 'read-file': ['Прочитать файл', 'read'], 'create-issue': ['Создать issue', 'write'] };
  var DEFAULT_POLICY = {
    apify: { enabled: false, caps: { read: 'allow', execute: 'approval', write: 'deny', autonomous: 'deny' }, tools: ['search-actors', 'fetch-actor-details', 'apify/rag-web-browser', 'call-actor'] },
    'open-meteo': { enabled: true, caps: { read: 'allow', execute: 'deny', write: 'deny', autonomous: 'deny' }, tools: ['geocode', 'forecast'] },
    supabase: { enabled: false, caps: { read: 'allow', execute: 'deny', write: 'approval', autonomous: 'deny' }, tools: ['status', 'sync', 'select'] },
    github: { enabled: false, caps: { read: 'allow', execute: 'deny', write: 'approval', autonomous: 'deny' }, tools: ['me', 'repos', 'issues', 'read-file', 'create-issue'] },
    telegram: { enabled: false, caps: { read: 'allow', execute: 'deny', write: 'approval', autonomous: 'deny' }, tools: ['get-me', 'send-message'] }
  };
  var policy = ld(PK, null) || JSON.parse(JSON.stringify(DEFAULT_POLICY));
  Object.keys(DEFAULT_POLICY).forEach(function (k) { if (!policy[k]) policy[k] = JSON.parse(JSON.stringify(DEFAULT_POLICY[k])); });
  var cfg = ld(CK, { tg: { token: '', chat: '' } }); if (!cfg.gh) cfg.gh = { token: '' };
  var pending = null, status = {}, busy = false;

  /* ── Telegram executor: единственное место, где есть сеть ─────────────── */
  function tgCall(method, params) {
    var __ks = (window.CORE && CORE.KEEPER && CORE.KEEPER.mode() === 'server') ? CORE.KEEPER.serverBase() : '';   /* KEEPER 2.2.4: у режимі сервера токен бота живе на Worker */
    var tk = __ks ? '' : (cfg.tg && cfg.tg.token || '').trim(); if (!__ks && !tk) { try { tk = (window.HUB && HUB.VAULT.peek('telegram')) || ''; } catch (e) {} }
    if (!__ks && !/^\d{5,}:[\w-]{20,}$/.test(tk)) return Promise.resolve({ ok: false, error: 'bad-token-format' });
    var body = new URLSearchParams(); Object.keys(params || {}).forEach(function (k) { body.append(k, params[k]); });
    return fetch(__ks ? __ks + '/v1/tools/telegram/' + method : 'https://api.telegram.org/bot' + tk + '/' + method, { method: 'POST', body: body })
      .then(function (r) { return r.json().catch(function () { return { ok: false, description: 'HTTP ' + r.status }; }); })
      .then(function (j) { return j && j.ok ? { ok: true, result: j.result } : { ok: false, error: (j && j.description) || 'telegram-error', code: j && j.error_code }; })
      .catch(function (e) { return { ok: false, error: 'network: ' + (e && e.message || e) }; });
  }
  function tgExecutor(req) {
    var inp = req.input || {};
    if (req.tool === 'get-me') return tgCall('getMe', {}).then(function (r) { return r.ok ? { ok: true, result: { bot: r.result.username, id: r.result.id } } : r; });
    if (req.tool === 'send-message') {
      var chat = String(inp.chat_id || cfg.tg.chat || '').trim(), text = String(inp.text || '').slice(0, 4000);
      if (!chat) return Promise.resolve({ ok: false, error: 'no-chat-id' });
      if (!text) return Promise.resolve({ ok: false, error: 'empty-text' });
      return tgCall('sendMessage', { chat_id: chat, text: text }).then(function (r) { return r.ok ? { ok: true, result: { message_id: r.result.message_id } } : r; });
    }
    return Promise.resolve({ ok: false, error: 'unknown-tool' });
  }
  /* ── Open-Meteo: погода без ключа, только чтение ─────────────────────── */
  var WMO = { 0: 'ясно', 1: 'почти ясно', 2: 'переменная облачность', 3: 'пасмурно', 45: 'туман', 48: 'изморозь', 51: 'слабая морось', 53: 'морось', 55: 'сильная морось', 61: 'слабый дождь', 63: 'дождь', 65: 'сильный дождь', 71: 'слабый снег', 73: 'снег', 75: 'сильный снег', 80: 'ливень', 81: 'сильный ливень', 95: 'гроза', 96: 'гроза с градом', 99: 'сильная гроза с градом' };
  function getJ(url) {
    return fetch(url).then(function (r) { return r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status)); });
  }
  function omExecutor(req) {
    var inp = req.input || {};
    function geo(q) {
      return getJ('https://geocoding-api.open-meteo.com/v1/search?count=1&language=ru&format=json&name=' + encodeURIComponent(q)).then(function (j) {
        var r = j && j.results && j.results[0]; if (!r) return { ok: false, error: 'city-not-found' };
        return { ok: true, result: { name: r.name, country: r.country, lat: r.latitude, lon: r.longitude } };
      });
    }
    var P;
    if (req.tool === 'geocode') P = geo(String(inp.city || '').slice(0, 80));
    else if (req.tool === 'forecast') {
      P = (inp.lat != null ? Promise.resolve({ ok: true, result: { name: inp.name || '', lat: inp.lat, lon: inp.lon } }) : geo(String(inp.city || '').slice(0, 80))).then(function (g) {
        if (!g.ok) return g;
        return getJ('https://api.open-meteo.com/v1/forecast?latitude=' + g.result.lat + '&longitude=' + g.result.lon + '&current=temperature_2m,apparent_temperature,wind_speed_10m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=1').then(function (w) {
          var c = w.current || {}, d = w.daily || {};
          return { ok: true, result: { place: g.result.name, country: g.result.country, temp: c.temperature_2m, feels: c.apparent_temperature, wind: c.wind_speed_10m, code: c.weather_code, min: d.temperature_2m_min && d.temperature_2m_min[0], max: d.temperature_2m_max && d.temperature_2m_max[0], rain: d.precipitation_probability_max && d.precipitation_probability_max[0] } };
        });
      });
    } else P = Promise.resolve({ ok: false, error: 'unknown-tool' });
    return P.catch(function (e) { return { ok: false, error: 'network: ' + (e && e.message || e) }; });
  }
  /* ── Supabase: мост к существующим SBSYNC (синхронизация MEM7) и HUB (ключ в хранилище) ── */
  function sbStatus() { var st = SBSYNC.status(); return { online: st.online, noSession: !!st.noSession, last: st.lastSync, pushed: st.pushed, pulled: st.pulled, errors: st.errors, device: SBSYNC.device, platform: SBSYNC.platform }; }
  function sbExecutor(req) {
    if (!window.SBSYNC) return Promise.resolve({ ok: false, error: 'SBSYNC-not-loaded' });
    if (req.tool === 'status') return Promise.resolve({ ok: true, result: { sb: sbStatus() } });
    if (req.tool === 'sync') {
      var b = sbStatus(); if (!b.online) return Promise.resolve({ ok: false, error: 'offline' });
      return Promise.resolve(SBSYNC.sync()).then(function () { var a = sbStatus(); if (a.noSession) return { ok: false, error: T('нет входа в аккаунт SYNTHES — облачная синхронизация не выполняется', '', 'not signed in — cloud sync is not running') }; return a.errors > b.errors ? { ok: false, error: 'sync-errors+' + (a.errors - b.errors) } : { ok: true, result: { sb: a, dPushed: a.pushed - b.pushed, dPulled: a.pulled - b.pulled } }; });
    }
    if (req.tool === 'select') {
      var i = req.input || {}; if (!window.HUB) return Promise.resolve({ ok: false, error: 'HUB-not-loaded' });
      if (!/^[a-z0-9_]{1,63}$/i.test(String(i.table || ''))) return Promise.resolve({ ok: false, error: 'bad-table-name' });
      return HUB.invoke('supabase.select', { table: i.table, query: i.query || 'select=*&limit=5' }).then(function (r) { var rows = r && (r.data || r.body || r); return { ok: true, result: { table: i.table, rows: Array.isArray(rows) ? rows.length : null, sample: Array.isArray(rows) ? rows.slice(0, 3) : rows } }; }).catch(function (e) { return { ok: false, error: String(e && e.message || e) }; });
    }
    return Promise.resolve({ ok: false, error: 'unknown-tool' });
  }
  if (window.SXMCP) SXMCP.registerProvider({ id: 'supabase', type: 'mcp', enabled: true, mock: false, tools: ['status', 'sync', 'select'], executor: sbExecutor, meta: { phase: '2B', network: true, host: 'supabase.co (через SBSYNC/HUB)' } });
  /* ── GitHub REST: чтение репозиториев, issues, файлов; создание issue только с подтверждением ── */
  var REPO_RE = /^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/;
  function ghToken() { var t = (cfg.gh && cfg.gh.token || '').trim(); if (!t) { try { t = (window.HUB && HUB.VAULT.peek('github')) || ''; } catch (e) {} } return t; }
  function ghCall(path, method, body) {
    var __ks = (window.CORE && CORE.KEEPER && CORE.KEEPER.mode() === 'server') ? CORE.KEEPER.serverBase() : '';   /* KEEPER 2.2.4: у режимі сервера GitHub-токен живе на Worker */
    var tk = __ks ? '' : ghToken(); if (!__ks && !tk) return Promise.resolve({ ok: false, error: 'no-token' });
    return fetch(__ks ? __ks + '/v1/tools/github' + path : 'https://api.github.com' + path, { method: method || 'GET', headers: __ks ? { Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' } : { Authorization: 'Bearer ' + tk, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return r.ok ? { ok: true, data: j } : { ok: false, error: (j && j.message) || ('HTTP ' + r.status), code: r.status }; }); })
      .catch(function (e) { return { ok: false, error: 'network: ' + (e && e.message || e) }; });
  }
  function ghExecutor(req) {
    var i = req.input || {}, t = req.tool;
    if (t === 'me') return ghCall('/user').then(function (r) { return r.ok ? { ok: true, result: { gh: { kind: 'me', login: r.data.login, repos: r.data.public_repos, priv: r.data.total_private_repos } } } : r; });
    if (t === 'repos') return ghCall('/user/repos?per_page=10&sort=updated').then(function (r) { return r.ok ? { ok: true, result: { gh: { kind: 'repos', items: r.data.map(function (x) { return { n: x.full_name, s: x.stargazers_count, p: x.private }; }) } } } : r; });
    if (!REPO_RE.test(String(i.repo || ''))) return Promise.resolve({ ok: false, error: 'bad-repo (owner/name)' });
    if (t === 'issues') return ghCall('/repos/' + i.repo + '/issues?state=open&per_page=10').then(function (r) { return r.ok ? { ok: true, result: { gh: { kind: 'issues', repo: i.repo, items: r.data.filter(function (x) { return !x.pull_request; }).map(function (x) { return { n: x.number, t: x.title }; }) } } } : r; });
    if (t === 'read-file') {
      var pth = String(i.path || '').replace(/^\/+/, ''); if (!/^[A-Za-z0-9_.\/-]{1,200}$/.test(pth) || pth.indexOf('..') >= 0) return Promise.resolve({ ok: false, error: 'bad-path' });
      return ghCall('/repos/' + i.repo + '/contents/' + pth.split('/').map(encodeURIComponent).join('/')).then(function (r) {
        if (!r.ok) return r; if (Array.isArray(r.data)) return { ok: true, result: { gh: { kind: 'dir', repo: i.repo, path: pth, items: r.data.slice(0, 30).map(function (x) { return x.name + (x.type === 'dir' ? '/' : ''); }) } } };
        var txt = ''; try { txt = decodeURIComponent(escape(atob(String(r.data.content || '').replace(/\n/g, '')))); } catch (e) { return { ok: false, error: 'not-text-or-too-large' }; }
        return { ok: true, result: { gh: { kind: 'file', repo: i.repo, path: pth, size: r.data.size, head: txt.slice(0, 600) } } };
      });
    }
    if (t === 'create-issue') {
      var ti = String(i.title || '').trim().slice(0, 200); if (!ti) return Promise.resolve({ ok: false, error: 'empty-title' });
      return ghCall('/repos/' + i.repo + '/issues', 'POST', { title: ti, body: String(i.body || '').slice(0, 4000) }).then(function (r) { return r.ok ? { ok: true, result: { gh: { kind: 'created', repo: i.repo, n: r.data.number, url: r.data.html_url } } } : r; });
    }
    return Promise.resolve({ ok: false, error: 'unknown-tool' });
  }
  if (window.SXMCP) SXMCP.registerProvider({ id: 'github', type: 'mcp', enabled: true, mock: false, tools: ['me', 'repos', 'issues', 'read-file', 'create-issue'], executor: ghExecutor, meta: { phase: '2B', network: true, host: 'api.github.com' } });
  if (window.SXMCP) SXMCP.registerProvider({ id: 'open-meteo', type: 'mcp', enabled: true, mock: false, tools: ['geocode', 'forecast'], executor: omExecutor, meta: { phase: '2B', network: true, host: 'open-meteo.com' } });
  if (window.SXMCP) SXMCP.registerProvider({ id: 'telegram', type: 'mcp', enabled: true, mock: false, tools: ['get-me', 'send-message'], executor: tgExecutor, meta: { phase: '2B', network: true, host: 'api.telegram.org' } });

  function contract() {
    var ps = {};
    Object.keys(policy).forEach(function (id) {
      var p = policy[id]; if (!p.enabled) return;
      ps[id] = { enabled: true, capabilities: p.caps, tools: { allow: p.tools.slice(), deny: [] } };
    });
    return { id: '__sx_local_policy__', resourcePolicy: { mcp: { enabled: true, providers: ps } } };
  }
  var CAPOF = { 'me': 'read', 'repos': 'read', 'issues': 'read', 'read-file': 'read', 'create-issue': 'write', 'status': 'read', 'sync': 'write', 'select': 'read', 'get-me': 'read', 'send-message': 'write', 'geocode': 'read', 'forecast': 'read' };
  function run(provider, tool, input, capability) {
    capability = capability || CAPOF[tool] || 'execute';
    return SXMCP.execute(contract(), { provider: provider, tool: tool, capability: capability, input: input || {} });
  }
  var REASON = {
    'missing-contract-policy': ['провайдер выключен в политике', 'provider is off in the policy'],
    'tool-not-allowed': ['инструмент не разрешён', 'tool is not allowed'],
    'capability-denied': ['право запрещено политикой', 'capability is denied by policy'],
    'unknown-provider': ['провайдер не найден', 'unknown provider']
  };
  function reasonText(r) { var x = REASON[r]; return x ? T(x[0], '', x[1]) : r; }
  function outText(res) {
    if (!res) return '—';
    if (res.status === 'denied') return T('Отказ: ', '', 'Denied: ') + reasonText(res.reason) + T('. Включить: C.O.R → MCP.', '', '. Enable: C.O.R → MCP.');
    if (res.ok === false) return T('Ошибка: ', '', 'Error: ') + esc(res.error || (res.result && res.result.error) || '');
    var r = res.result || {};
    if (r.ok === false) return T('Ошибка: ', '', 'Error: ') + (r.error || '');
    if (r.result && r.result.place) { var w = r.result; return w.place + (w.country ? ', ' + w.country : '') + ': ' + Math.round(w.temp) + '°C (' + T('ощущается ', '', 'feels ') + Math.round(w.feels) + '°), ' + (WMO[w.code] || '—') + ', ' + T('ветер ', '', 'wind ') + Math.round(w.wind) + ' ' + T('км/ч', '', 'km/h') + '. ' + T('Сегодня ', '', 'Today ') + Math.round(w.min) + '…' + Math.round(w.max) + '°C' + (w.rain != null ? ', ' + T('осадки ', '', 'rain ') + w.rain + '%' : '') + '.'; }
    if (r.result && r.result.gh) { var g = r.result.gh;
      if (g.kind === 'me') return 'GitHub: @' + g.login + ' · ' + T('публичных репозиториев ', '', 'public repos ') + g.repos + (g.priv != null ? ' · ' + T('приватных ', '', 'private ') + g.priv : '');
      if (g.kind === 'repos') return g.items.map(function (x) { return (x.p ? '🔒 ' : '') + x.n + ' ★' + x.s; }).join('\n') || T('Репозиториев нет', '', 'No repos');
      if (g.kind === 'issues') return g.repo + ': ' + (g.items.length ? g.items.map(function (x) { return '#' + x.n + ' ' + x.t; }).join('\n') : T('открытых issues нет', '', 'no open issues'));
      if (g.kind === 'dir') return g.repo + '/' + g.path + ':\n' + g.items.join('  ');
      if (g.kind === 'file') return g.repo + '/' + g.path + ' (' + g.size + ' B):\n' + g.head;
      if (g.kind === 'created') return T('Создан issue #', '', 'Issue created #') + g.n + ' ' + g.url; }
    if (r.result && r.result.sb) { var q = r.result.sb; return T('Облако: ', '', 'Cloud: ') + (q.online ? T('онлайн', '', 'online') : T('офлайн', '', 'offline')) + (q.noSession ? ' · ' + T('нет входа в аккаунт — синхронизация не выполняется', '', 'not signed in — sync is not running') : '') + ' · ' + T('синхр. ', '', 'sync ') + (q.last ? new Date(q.last).toLocaleString() : '—') + ' · ↑' + q.pushed + ' ↓' + q.pulled + ' · ' + T('ошибок ', '', 'errors ') + q.errors + (r.result.dPushed != null ? ' · ' + T('за этот запуск ', '', 'this run ') + '↑' + r.result.dPushed + ' ↓' + r.result.dPulled : '') + ' · ' + T('устройство ', '', 'device ') + String(q.device).slice(0, 8); }
    if (r.result && r.result.table) return T('Таблица ', '', 'Table ') + r.result.table + ': ' + T('строк ', '', 'rows ') + r.result.rows + (r.result.sample ? '\n' + JSON.stringify(r.result.sample).slice(0, 400) : '');
    if (r.result && r.result.bot) return T('Бот найден: @', '', 'Bot found: @') + r.result.bot;
    if (r.result && r.result.message_id) return T('Отправлено, message_id ', '', 'Sent, message_id ') + r.result.message_id;
    return T('Готово', '', 'Done');
  }

  /* ── прямые вызовы из чата без LLM ───────────────────────────────────── */
  function say(user, reply, meta) {
    chatHistory.push({ role: 'user', content: user });
    chatHistory.push({ role: 'assistant', content: reply, roleName: 'VirtuallField', provider: 'virtual-lab', model: 'mcp/' + meta, vl: { intent: 'mcp:' + meta, conf: 1, ms: 0, why: 'tool bus' } });
    try { saveChat(); renderChat(); } catch (e) {}
    try { window.dispatchEvent(new CustomEvent('sx:mcp')); } catch (e) {}
  }
  function handle(user, p, tool, input) {
    return run(p, tool, input).then(function (res) {
      if (res.status === 'approval_required') {
        pending = { id: res.requestId, provider: p, tool: tool, input: input };
        say(user, '+> ' + T('Нужно подтверждение: ', '', 'Approval needed: ') + p + ' · ' + tool + (input && (input.text || input.title) ? ' — «' + String(input.text || input.title).slice(0, 200) + '»' : '') + '\n' + T('Напишите «да» чтобы выполнить или «отмена».', '', 'Reply "yes" to run or "cancel".'), 'approval');
      } else say(user, '+> ' + p + ' · ' + tool + ': ' + outText(res), 'result');
      render();
    });
  }
  /* «в Киеве» → «Киев»: геокодер понимает основу слова, поэтому убираем падежное окончание */
  function normCity(c) { var m = { 'киеве': 'Киев', 'москве': 'Москва', 'львове': 'Львов', 'харькове': 'Харьков', 'одессе': 'Одесса', 'днепре': 'Днепр' }; var k = c.toLowerCase(); return m[k] || c; }
  function intercept(text) {
    if (!window.SXMCP || !text) return false;
    var t = String(text).trim();
    if (pending) {
      if (/^(да|ок|окей|подтверждаю|отправляй|давай|yes|ok|y)(?![а-яёa-z])/i.test(t)) {
        /* D-8 (временная мера, 27.11): из чата одобряется только чтение. Всё, что пишет, отправляет или неизвестно, — только кнопкой в панели (fail-closed). */
        if (CAPOF[pending.tool] !== 'read') { say(t, '+> ' + T('Это действие нельзя подтвердить из чата. Откройте C.O.R → MCP и нажмите кнопку подтверждения; «отмена» отклонит вызов.', '', 'This action cannot be approved from chat. Open C.O.R → MCP and press the approve button; "cancel" rejects the call.'), 'approval-blocked'); render(); return true; }
        var pp = pending; pending = null; SXMCP.approve(pp.id).then(function (r) { say(t, '+> ' + pp.provider + ' · ' + pp.tool + ': ' + outText(r), 'result'); render(); }); return true; }
      if (/^(нет|отмена|не надо|cancel|no|n)(?![а-яёa-z])/i.test(t)) { var pr = pending; pending = null; SXMCP.reject(pr.id); say(t, '+> ' + T('Отменено.', '', 'Cancelled.'), 'cancel'); render(); return true; }
    }
    var m = t.match(/^(?:отправь|отправить|надішли|send)\s+(?:в|у|to)?\s*(?:telegram|телеграм|телеграмм|тг|tg)\s*[:\-—,]?\s*(.+)$/i);
    if (m) { handle(t, 'telegram', 'send-message', { text: m[1].trim() }); return true; }
    if (/^(?:статус|состояние|стан)\s+(?:облака|облако|синхронизации|синхронізації|supabase|супабейс|супабаза)/i.test(t)) { handle(t, 'supabase', 'status', {}); return true; }
    if (/^(?:синхронизируй|синхронизировать|синхронізуй|sync)(?:\s+(?:память|память\s+мем7|мем7|облако|облако|supabase|memory))?\s*[.!]?$/i.test(t)) { handle(t, 'supabase', 'sync', {}); return true; }
    var gi = t.match(/^(?:создай|создать|створи|create)\s+issue\s+([\w.-]+\/[\w.-]+)\s*[:\-—]\s*(.+)$/i);
    if (gi) { handle(t, 'github', 'create-issue', { repo: gi[1], title: gi[2].trim() }); return true; }
    var gr = t.match(/^(?:прочитай|покажи|прочитати|read|show)\s+(?:файл\s+)?([\w.-]+\/[\w.-]+)\s+([\w.\/-]+)$/i);
    if (gr) { handle(t, 'github', 'read-file', { repo: gr[1], path: gr[2] }); return true; }
    var gs = t.match(/^(?:issues|задачи|issue)\s+([\w.-]+\/[\w.-]+)\s*$/i);
    if (gs) { handle(t, 'github', 'issues', { repo: gs[1] }); return true; }
    if (/^(?:мои|мої|my)\s+(?:репозитории|репозиторії|repos|репо)/i.test(t)) { handle(t, 'github', 'repos', {}); return true; }
    if (/^(?:проверь|перевір|check)\s+(?:github|гитхаб|гітхаб)/i.test(t)) { handle(t, 'github', 'me', {}); return true; }
    var wm = t.match(/^(?:какая\s+)?(?:погода|weather|погоду|прогноз(?:\s+погоды)?)\s*(?:сейчас\s+)?(?:в|во|у|in|для)?\s*([A-Za-zА-Яа-яЁёІіЇїЄє][A-Za-zА-Яа-яЁёІіЇїЄє\s\-]{1,40}?)\s*[?!.]*$/i);
    if (wm) { var city = wm[1].trim().replace(/(?:е|у|ом|ю)$/i, function (x) { return ''; }); handle(t, 'open-meteo', 'forecast', { city: normCity(wm[1].trim()) }); return true; }
    if (/^(?:проверь|перевір|check)\s+(?:telegram|телеграм|телеграмм|тг|tg)/i.test(t)) { handle(t, 'telegram', 'get-me', {}); return true; }
    return false;
  }

  /* ── панель ─────────────────────────────────────────────────────────── */
  function sw(id, on, k) { return '<input type="checkbox" class="mx-sw" data-mx="' + k + '" aria-label="' + esc(id) + '"' + (on ? ' checked' : '') + '>'; }
  function seg(prov, cap, v) {
    return '<div class="mx-seg">' + ['deny', 'approval', 'allow'].map(function (x) {
      return '<button type="button" data-v="' + x + '" data-mx-cap="' + prov + ':' + cap + ':' + x + '" aria-pressed="' + (v === x) + '">' + ({ deny: T('нет', '', 'deny'), approval: T('спросить', '', 'ask'), allow: T('да', '', 'allow') })[x] + '</button>';
    }).join('') + '</div>';
  }
  function render() {
    var el = document.getElementById('view-mcp'); if (!el || !window.SXMCP) return;
    var provs = SXMCP.listProviders(), h = '<div class="mx-h">' + T('Инструменты MCP', '', 'MCP tools') + '</div>' +
      '<p class="mx-p">' + T('Каждый вызов проходит проверку прав: «нет» — запрещено, «спросить» — нужно ваше подтверждение, «да» — разрешено. Всё записывается в журнал.', '', 'Every call is permission-checked: deny, ask, allow. Everything is logged.') + '</p>';
    provs.forEach(function (p) {
      var pol = policy[p.id] || { enabled: false, caps: { read: 'deny', execute: 'deny', write: 'deny', autonomous: 'deny' }, tools: [] };
      var real = p.mock === false;
      h += '<div class="mx-card"><div class="mx-top"><div class="mx-ico">' + esc(p.id.charAt(0).toUpperCase()) + '</div><div class="mx-nm"><b>' + esc(p.id) +
        '<span class="mx-bd ' + (real ? 'real' : 'mock') + '">' + (real ? 'REAL' : 'MOCK') + '</span></b><small>' +
        (real ? T('Настоящие вызовы: ', '', 'Real calls: ') + esc((p.meta && p.meta.host) || '') : T('Заглушка: сети нет, ответы имитируются', '', 'Stub: no network, replies simulated')) + '</small></div>' + sw(p.id, pol.enabled, p.id + ':enabled') + '</div>';
      if (pol.enabled) {
        h += '<div class="mx-sec">' + T('Права', '', 'Permissions') + '</div>';
        CAPS.forEach(function (c) { h += '<div class="mx-row"><span>' + CAPN[c][T('0', '', '1') == '0' ? 0 : 1] + '</span>' + seg(p.id, c, pol.caps[c]) + '</div>'; });
        h += '<div class="mx-sec">' + T('Инструменты', '', 'Tools') + '</div>';
        Object.keys(p.tools).forEach(function (tn) {
          var inf = TOOLS_INFO[tn];
          h += '<div class="mx-row"><span>' + esc(inf ? inf[0] : tn) + '<em>' + esc(tn) + (inf ? ' · ' + inf[1] : '') + '</em></span>' + sw(tn, pol.tools.indexOf(tn) >= 0, p.id + ':tool:' + tn) + '</div>';
        });
      }
      if (p.id === 'github') h += '<div class="mx-sec">' + T('Подключение', '', 'Connection') + '</div><input class="mx-in" id="mx-gh-token" type="password" autocomplete="off" placeholder="GitHub token (fine-grained, read-only)" value="' + esc(cfg.gh.token) + '"><div><button type="button" class="mx-b" data-mx-act="gh-save">' + T('Сохранить', '', 'Save') + '</button><button type="button" class="mx-b alt" data-mx-act="gh-test">' + T('Проверить', '', 'Check') + '</button><button type="button" class="mx-b alt" data-mx-act="gh-repos">' + T('Мои репозитории', '', 'My repos') + '</button></div><p class="mx-note ' + (status.gh && status.gh.ok === false ? 'mx-bad' : status.gh ? 'mx-ok' : '') + '" style="white-space:pre-wrap">' + esc(status.gh ? status.gh.text : '') + '</p><p class="mx-note mx-warn">' + T('Совет: создайте токен только на чтение (fine-grained, Contents и Issues: Read). Тогда создание issue вообще не сработает, пока вы сами не расширите права. Токен хранится только в этом браузере, без шифрования; если он есть в «Підключення», берётся оттуда.', '', 'Tip: use a read-only fine-grained token. Stored only in this browser, unencrypted; falls back to the Connections vault.') + '</p><p class="mx-note">' + T('В чате без модели: «мои репозитории», «issues owner/repo», «прочитай owner/repo путь/файл», «создай issue owner/repo: заголовок».', '', 'In chat: "my repos", "issues owner/repo", "read owner/repo path", "create issue owner/repo: title".') + '</p>';
      if (p.id === 'telegram') {
        h += '<div class="mx-sec">' + T('Подключение', '', 'Connection') + '</div>' +
          '<input class="mx-in" id="mx-tg-token" type="password" autocomplete="off" placeholder="Bot token (от @BotFather)" value="' + esc(cfg.tg.token) + '">' +
          '<input class="mx-in" id="mx-tg-chat" inputmode="numeric" placeholder="chat_id" value="' + esc(cfg.tg.chat) + '">' +
          '<div><button type="button" class="mx-b" data-mx-act="tg-save">' + T('Сохранить', '', 'Save') + '</button><button type="button" class="mx-b alt" data-mx-act="tg-test">' + T('Проверить бота', '', 'Check bot') + '</button><button type="button" class="mx-b alt" data-mx-act="tg-send">' + T('Тестовое сообщение', '', 'Test message') + '</button></div>' +
          '<p class="mx-note ' + (status.tg && status.tg.ok === false ? 'mx-bad' : status.tg ? 'mx-ok' : '') + '">' + esc(status.tg ? status.tg.text : '') + '</p>' +
          '<p class="mx-note mx-warn">' + T('Токен хранится только в этом браузере (localStorage), без шифрования. Не вставляйте токен на чужом устройстве. В журнал он не попадает.', '', 'The token is kept in this browser only (localStorage), unencrypted. It never enters the log.') + '</p>' +
          '<p class="mx-note">' + T('В чате без модели: «отправь в телеграм: текст» и «проверь телеграм».', '', 'In chat, no model: "send to telegram: text", "check telegram".') + '</p>';
      }
      if (p.id === 'supabase') h += '<p class="mx-note">' + T('Работает поверх уже встроенной синхронизации памяти (SBSYNC). В чате: «статус облака», «синхронизируй». Чтение таблиц использует ключ из FIELD → Підключення.', '', 'Built on the existing memory sync (SBSYNC). In chat: "cloud status", "sync".') + '</p>' + (window.SBSYNC && SBSYNC.scope ? '<div class="mx-row"><span>' + T('Читать память всех устройств', '', 'Read memory from all devices') + '<em>' + T('Выключено: каждое устройство видит только свои записи', '', 'Off: each device sees only its own records') + '</em></span><input type="checkbox" class="mx-sw" data-mx-sbscope="1"' + (SBSYNC.scope() === 'all' ? ' checked' : '') + '></div>' : '') + '<div><button type="button" class="mx-b alt" data-mx-act="sb-status">' + T('Состояние', '', 'Status') + '</button><button type="button" class="mx-b alt" data-mx-act="sb-sync">' + T('Синхронизировать', '', 'Sync now') + '</button></div><p class="mx-note ' + (status.sb && status.sb.ok === false ? 'mx-bad' : status.sb ? 'mx-ok' : '') + '">' + esc(status.sb ? status.sb.text : '') + '</p>';
      if (p.id === 'open-meteo') h += '<p class="mx-note">' + T('Ключ не нужен. В чате без модели: «погода в Киеве».', '', 'No key needed. In chat: "weather in Kyiv".') + '</p>';
      h += '</div>';
    });
    if (pending) h += '<div class="mx-card"><div class="mx-sec" style="margin-top:0">' + T('Ждёт подтверждения', '', 'Awaiting approval') + '</div><div class="mx-log">' + esc(pending.provider + ' · ' + pending.tool + (pending.input && pending.input.text ? ' — ' + pending.input.text : '')) + '</div><button type="button" class="mx-b" data-mx-act="approve">' + T('Выполнить', '', 'Run') + '</button><button type="button" class="mx-b bad" data-mx-act="reject">' + T('Отклонить', '', 'Reject') + '</button></div>';
    var au = SXMCP.audit(10).reverse();
    h += '<div class="mx-card"><div class="mx-sec" style="margin-top:0">' + T('Журнал вызовов', '', 'Call log') + '</div>' + (au.length ? au.map(function (a) {
      return '<div class="mx-log">' + new Date(a.timestamp).toLocaleTimeString() + ' · ' + esc(a.provider) + ' · ' + esc(a.tool) + ' · ' + esc(a.status) + (a.reason ? ' (' + esc(a.reason) + ')' : '') + '</div>';
    }).join('') : '<p class="mx-note">' + T('Пока пусто', '', 'Empty') + '</p>') + '</div>';
    el.innerHTML = h;
  }
  function setStatus(ok, text) { status.tg = { ok: ok, text: text }; render(); }
  document.addEventListener('change', function (e) {
    if (e.target && e.target.getAttribute && e.target.getAttribute('data-mx-sbscope')) { try { SBSYNC.scope(e.target.checked ? 'all' : 'device'); } catch (x) {} return render(); }
    var k = e.target && e.target.getAttribute && e.target.getAttribute('data-mx'); if (!k) return;
    var a = k.split(':'), p = policy[a[0]]; if (!p) return;
    if (a[1] === 'enabled') p.enabled = e.target.checked;
    else if (a[1] === 'tool') { var i = p.tools.indexOf(a[2]); if (e.target.checked && i < 0) p.tools.push(a[2]); if (!e.target.checked && i >= 0) p.tools.splice(i, 1); }
    sv(PK, policy); render();
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-mx-cap],[data-mx-act]'); if (!b || !document.getElementById('view-mcp').contains(b)) return;
    var c = b.getAttribute('data-mx-cap');
    if (c) { var a = c.split(':'); policy[a[0]].caps[a[1]] = a[2]; sv(PK, policy); render(); return; }
    var act = b.getAttribute('data-mx-act');
    if (act === 'tg-save' || act === 'tg-test' || act === 'tg-send') {
      cfg.tg.token = (document.getElementById('mx-tg-token').value || '').trim(); cfg.tg.chat = (document.getElementById('mx-tg-chat').value || '').trim(); sv(CK, cfg);
      if (act === 'tg-save') return setStatus(true, T('Сохранено', '', 'Saved'));
      if (!policy.telegram.enabled) return setStatus(false, T('Сначала включите Telegram тумблером', '', 'Turn Telegram on first'));
      var isSend = act === 'tg-send';
      run('telegram', isSend ? 'send-message' : 'get-me', isSend ? { text: 'SYNTHES · test ' + new Date().toLocaleTimeString() } : {}).then(function (res) {
        if (res.status === 'approval_required') { pending = { id: res.requestId, provider: 'telegram', tool: 'send-message', input: { text: 'SYNTHES · test' } }; setStatus(true, T('Ждёт подтверждения ниже', '', 'Awaiting approval below')); }
        else setStatus(!(res.status === 'denied' || res.ok === false || (res.result && res.result.ok === false)), outText(res));
      });
    } else if (act === 'gh-save' || act === 'gh-test' || act === 'gh-repos') {
      cfg.gh.token = (document.getElementById('mx-gh-token').value || '').trim(); sv(CK, cfg);
      if (act === 'gh-save') { status.gh = { ok: true, text: T('Сохранено', '', 'Saved') }; return render(); }
      if (!policy.github.enabled) { status.gh = { ok: false, text: T('Сначала включите GitHub тумблером', '', 'Turn GitHub on first') }; return render(); }
      run('github', act === 'gh-test' ? 'me' : 'repos', {}).then(function (res) { status.gh = { ok: !(res.status === 'denied' || res.ok === false || (res.result && res.result.ok === false)), text: outText(res) }; render(); });
    } else if (act === 'sb-status' || act === 'sb-sync') {
      if (!policy.supabase.enabled) { status.sb = { ok: false, text: T('Сначала включите Supabase тумблером', '', 'Turn Supabase on first') }; return render(); }
      var sy = act === 'sb-sync';
      run('supabase', sy ? 'sync' : 'status', {}).then(function (res) {
        if (res.status === 'approval_required') { pending = { id: res.requestId, provider: 'supabase', tool: 'sync', input: {} }; status.sb = { ok: true, text: T('Ждёт подтверждения ниже', '', 'Awaiting approval below') }; }
        else status.sb = { ok: !(res.status === 'denied' || res.ok === false || (res.result && res.result.ok === false)), text: outText(res) };
        render();
      });
    } else if (act === 'approve' && pending) { var pp = pending; pending = null; SXMCP.approve(pp.id).then(function (r) { var okk = !(r.result && r.result.ok === false); if (pp.provider === 'supabase') { status.sb = { ok: okk, text: outText(r) }; render(); } else if (pp.provider === 'github') { status.gh = { ok: okk, text: outText(r) }; render(); } else setStatus(okk, outText(r)); }); }
    else if (act === 'reject' && pending) { SXMCP.reject(pending.id); pending = null; setStatus(true, T('Отклонено', '', 'Rejected')); }
  });
  window.SXMCPX = { render: render, intercept: intercept, run: run, policy: function () { return policy; }, config: function () { return cfg; }, pending: function () { return pending; } };
})();
