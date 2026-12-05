
/* ═══════════════════════════════════════════════════════════════════════════
   Unvirtuall · SYNTHES CORE · ЯДРО CORE  v1.0.0
   CORE — постійне ядро SYNTHES під усіма амплуа. Сім модулів:
     MEMORY       довга памʼять: MEM7 (7 шарів) · вектори SXEMB · кеш векторів (IndexedDB) ·
                  міст Memory→MEM7 · консолідація (перегляд) · інспектор · Supabase-синхронізація
     DREAMLAYER   сон: SXDREAM2 (збір → стиск → відкладення). Модель і бюджет сну обирає людина
                  (за замовчуванням — поточний маршрут, без ліміту, як було). Кожен сон → ARCHIVE.
     ARCHIVE      аудит: журнал рішень CORE з ланцюгом хешів (лише метадані, без тексту й секретів)
                  + читання SXEVT (події маршруту) і CORE LAW (журнал досвіду)
     CODEX CREDO  нерушимі заздалегідь узгоджені рішення (decide), печатка хешу ставиться при збірці
     KEEPER       провайдери · ключі (лише «є / нема») · ціни · класи моделей · здоровʼя · склад амплуа
     TRANSCODER   стиснення контексту під бюджет токенів, без LLM
     ADAPTER      формати провайдерів (OpenAI-сумісний / Anthropic / Gemini); перетворює LLMHub
   CORE не переписує модулі, а збирає їх в одне ядро з одним API: window.CORE.
   MEM7 лишається незалежним. Назви модулів збігаються з backend synthes-core
   (Keeper · Adapter · Transcoder · Memory · Archive).
   Діагностика: CORE.selftest()
   Відкат: видалити цей <script> — модулі працюють як раніше, рушій амплуа відповідає однією моделлю.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.CORE && window.CORE.V) return;
  var V = '1.0.0';

  function $(id) { return document.getElementById(id); }
  function en() { try { return SXCanon.lang() === 'en'; } catch (e) { return false; } }
  function bi(u, e) { return en() ? e : u; }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function now() { return Date.now(); }
  function tok(s) { return (typeof estTokens === 'function') ? estTokens(s) : Math.ceil(String(s || '').length / 3); }
  function fnv32(s) { var h = 0x811c9dc5; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return ('0000000' + h.toString(16)).slice(-8); }
  function hash(s) { s = String(s); return fnv32(s) + fnv32('#' + s); }
  function money(x) { x = +x || 0; return x >= 0.1 ? x.toFixed(2) : x >= 0.01 ? x.toFixed(3) : x.toFixed(4); }
  function deepFreeze(o) { Object.getOwnPropertyNames(o).forEach(function (k) { var v = o[k]; if (v && typeof v === 'object' && !Object.isFrozen(v)) deepFreeze(v); }); return Object.freeze(o); }
  function lsGet(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function count(x) { return Array.isArray(x) ? x.length : (typeof x === 'number' ? x : (x ? 1 : 0)); }

  /* ключі, токени, паролі — ніколи в журнал і стиснений контекст (CREDO C4) */
  var SECRET = /(sk-ant-[A-Za-z0-9_\-]{6,}|sk-[A-Za-z0-9_\-]{16,}|xai-[A-Za-z0-9]{16,}|gsk_[A-Za-z0-9]{16,}|AIza[A-Za-z0-9_\-]{16,}|eyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-.]{10,}|sb_secret_[A-Za-z0-9_\-]+|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|\b\d{6,}:[A-Za-z0-9_\-]{30,}\b)/;
  var SECRET_G = new RegExp(SECRET.source, 'g');
  function mask(s) { return String(s == null ? '' : s).replace(SECRET_G, '[ключ приховано]'); }

  /* ═══ ARCHIVE · журнал рішень CORE ═══════════════════════════════════════ */
  var ARCHIVE = (function () {
    var KEY = 'sx_archive_v1', CAP = 600;
    var S = lsGet(KEY, null);
    if (!S || !Array.isArray(S.e)) S = { e: [], seq: 0, genesis: hash('ARCHIVE genesis · SYNTHES CORE ' + V), dreamTs: 0 };
    function persist() {
      if (lsSet(KEY, S)) return;
      S.e = S.e.slice(-Math.floor(CAP / 2)); lsSet(KEY, S);     /* сховище переповнене — лишаємо свіжу половину */
    }
    /* лише плоскі метадані: числа, так/ні, короткі рядки; текст і секрети не проходять */
    function clean(data) {
      var out = {}, bad = null;
      Object.keys(data || {}).slice(0, 16).forEach(function (k) {
        var v = data[k];
        if (v == null) return;
        if (typeof v === 'number') { out[k] = isFinite(v) ? Math.round(v * 1e6) / 1e6 : 0; return; }
        if (typeof v === 'boolean') { out[k] = v; return; }
        if (Array.isArray(v)) v = v.slice(0, 6).map(String).join(',');
        if (typeof v === 'object') { bad = bad || 'object'; return; }
        v = String(v);
        if (SECRET.test(v)) { bad = 'secret'; return; }
        if (v.length > 160) { bad = bad || 'text'; return; }
        out[k] = v;
      });
      return { data: out, bad: bad };
    }
    function seal(e) { return hash(e.p + '|' + e.i + '|' + e.ts + '|' + e.k + '|' + JSON.stringify(e.d)); }
    function make(prev, i, ts, kind, data) { var e = { i: i, ts: ts, k: kind, d: data, p: prev }; e.h = seal(e); return e; }
    function verifyList(list, genesis) {
      var bad = 0, prev = list.length ? list[0].p : genesis;
      for (var i = 0; i < list.length; i++) { var e = list[i]; if (e.p !== prev) bad++; if (seal(e) !== e.h) bad++; prev = e.h; }
      return { ok: bad === 0, n: list.length, bad: bad, head: list.length ? list[list.length - 1].h : genesis };
    }
    function head() { return S.e.length ? S.e[S.e.length - 1].h : S.genesis; }
    function append(kind, data) {
      kind = String(kind || 'event').slice(0, 40);
      var c = clean(data);
      if (c.bad === 'secret') return { ok: false, reason: 'secret' };
      if (c.bad) c.data._cut = c.bad;
      var e = make(head(), ++S.seq, now(), kind, c.data);
      S.e.push(e); if (S.e.length > CAP) S.e = S.e.slice(-CAP);
      persist();
      try { window.dispatchEvent(new CustomEvent('sx:archive', { detail: { k: kind, i: e.i } })); } catch (_) {}
      return { ok: true, i: e.i };
    }
    function verify() { return verifyList(S.e, S.genesis); }
    function list(n, kind) { var a = kind ? S.e.filter(function (e) { return e.k === kind || e.k.indexOf(kind + '.') === 0; }) : S.e; return a.slice(-(n || 40)); }
    function stats() { var o = {}; S.e.forEach(function (e) { var g = e.k.split('.')[0]; o[g] = (o[g] || 0) + 1; }); return { n: S.e.length, cap: CAP, kinds: o }; }
    /* кожен сон DreamLayer → запис аудиту (без тексту виклад) */
    function syncDream() {
      var n = 0;
      try {
        if (!window.SXDREAM2 || !SXDREAM2.log) return 0;
        (SXDREAM2.log() || []).forEach(function (d) {
          if (!d || !(d.ts > (S.dreamTs || 0))) return;
          append('dream', { at: d.ts, trigger: d.trigger, prov: d.provider, model: d.model, inN: d.inN, mem: count(d.mem),
                            proposed: count(d.proposed), forget: count(d.forget), store: d.store, ms: d.ms });
          S.dreamTs = d.ts; n++;
        });
        if (n) persist();
      } catch (e) {}
      return n;
    }
    function sources() {
      var r = { core: verify(), events: null, law: null };
      try { if (window.SXEVT && SXEVT.list) r.events = (SXEVT.list(400) || []).length; } catch (e) {}
      try { if (window.SXCORELAW && SXCORELAW.verify) { var v = SXCORELAW.verify(); r.law = (v && typeof v === 'object' && 'ok' in v) ? !!v.ok : !!v; } } catch (e) { r.law = false; }
      return r;
    }
    return { append: append, verify: verify, list: list, stats: stats, head: head, syncDream: syncDream, sources: sources,
             _clean: clean, _make: make, _verifyList: verifyList };
  })();

  /* ═══ KEEPER · провайдери, ключі (так/ні), ціни, класи, здоровʼя ══════════ */
  var KEEPER = (function () {
    var sick = {};                 /* providerId → до коли вважати хворим (після збою чернетки) */
    var UNKNOWN_PRICE = { in: 5, out: 25 };   /* невідома ціна ≠ безкоштовно: рахуємо як premium */
    function hub() { return window.LLMHub || null; }
    function defs() { var h = hub(); return (h && h.PROV_DEFS) || []; }
    function def(id) { var h = hub(); try { return h ? h.def(id) : null; } catch (e) { return null; } }
    function isSick(id) { var u = sick[id]; if (!u) return false; if (u <= now()) { delete sick[id]; return false; } return true; }
    function modelOf(id) { var h = hub(); try { return (h.state()[id] || {}).model || ''; } catch (e) { return ''; } }
    function providers() {
      var h = hub(); if (!h) return [];
      var st = h.state() || {}, rt = h.runtime() || {};
      return defs().map(function (p) {
        var c = st[p.id] || {}, r = rt[p.id] || {};
        return { id: p.id, name: p.name, proto: p.proto || 'openai', local: !!(p.local || p.noKey), on: !!c.on,
                 hasKey: !!(c.key || p.noKey), model: c.model || '', status: r.status || 'unknown', sick: isSick(p.id) };
      });
    }
    function keys() { return providers().map(function (p) { return { id: p.id, on: p.on, hasKey: p.hasKey, local: p.local }; }); }
    function usable() {
      var h = hub(); if (!h || !h.chain) return [];
      var rt = h.runtime() || {}, ST = h.ST || {}, t = now();
      return (h.chain() || []).filter(function (id) {
        var r = rt[id] || {};
        if (r.status === ST.AUTH || r.status === ST.CORS) return false;
        if (r.status === ST.RATE && r.retryAt && r.retryAt > t) return false;
        return !isSick(id);
      });
    }
    function price(prov, model) { try { return SX_TARIFF.price(prov, model); } catch (e) { return { in: 0, out: 0, src: 'UNKNOWN' }; } }
    function classify(prov, model) {
      var d = def(prov);
      if (d && (d.local || d.noKey)) return 'local';
      var p = price(prov, model);
      if (p.src === 'UNKNOWN') return 'unknown';
      if (p.out <= 2) return 'cheap';
      if (p.out <= 15) return 'standard';
      return 'premium';
    }
    /* кошторис з обережністю: невідома ціна хмарної моделі рахується як premium */
    function costSafe(prov, model, tin, tout) {
      var p = price(prov, model), d = def(prov);
      if (p.src === 'UNKNOWN' && !(d && (d.local || d.noKey))) p = UNKNOWN_PRICE;
      return ((+tin || 0) * p.in + (+tout || 0) * p.out) / 1e6;
    }
    /* склад амплуа: слоти SX_ROLE_MODELS (різні провайдери), інакше — ланцюг; як було в Тріаді */
    function team(roleId, max) {
      max = max || 3;
      var u = usable(), out = [], seen = {};
      try {
        var slots = (window.SX_ROLE_MODELS && SX_ROLE_MODELS.peek && roleId) ? SX_ROLE_MODELS.peek(roleId) : [];
        slots.forEach(function (x) { if (x && u.indexOf(x.prov) >= 0 && !seen[x.prov] && out.length < max) { seen[x.prov] = 1; out.push({ id: x.prov, model: x.model, src: 'amplua' }); } });
      } catch (e) {}
      if (out.length < 2) u.forEach(function (id) { if (!seen[id] && out.length < max) { seen[id] = 1; out.push({ id: id, model: null, src: out.length ? 'mixed' : 'chain' }); } });
      return out.map(function (x) {
        var m = x.model || modelOf(x.id), pr = price(x.id, m);
        return { id: x.id, model: m || '—', slotModel: x.model || null, src: x.src, tier: classify(x.id, m), price: { in: pr.in, out: pr.out, src: pr.src } };
      });
    }
    function resolve(req) {
      req = req || {};
      var pref = req.preference || 'balanced', t = team(req.roleId || 'core', 6);
      var W = { cheap: { local: 0, cheap: 0, standard: 1, premium: 3, unknown: 2 }, balanced: { local: 1, cheap: 1, standard: 0, premium: 1, unknown: 2 }, premium: { local: 3, cheap: 3, standard: 1, premium: 0, unknown: 2 } }[pref] || {};
      var r = t.map(function (x, i) { return { x: x, s: (W[x.tier] == null ? 2 : W[x.tier]) * 10 + i }; }).sort(function (a, b) { return a.s - b.s; }).map(function (o) { return o.x; });
      return { ok: r.length > 0, primary: r[0] || null, fallbacks: r.slice(1) };
    }
    function errCode(m) { return /timeout/i.test(m) ? 'TIMEOUT' : /429|rate/i.test(m) ? 'RATE' : /401|403|auth/i.test(m) ? 'AUTH' : /\b5\d\d\b/.test(m) ? 'UPSTREAM' : 'ERROR'; }
    function reportFailure(id, err) {
      var m = String((err && err.message) || err || '');
      if (/^empty$|abort/i.test(m)) return;
      sick[id] = now() + 60000;
      ARCHIVE.append('keeper.failure', { prov: id, code: errCode(m) });
    }
    function cheapest() { try { return SX_TARIFF.cheapest(); } catch (e) { return null; } }

    /* ── 2.2.3 · КЛЮЧІ: пише лише KEEPER; на диск (localStorage) ключі не потрапляють ──
       Режими:  server  — ключі в секретах Cloudflare Worker; браузер їх не бачить (SINTEZ_PROXY_BASE)
                session — ключі лише в памʼяті цієї вкладки; після перезавантаження їх треба ввести знову
       localStorage тримає тільки несекретне: які провайдери ввімкнені, модель, адресу сервера. */
    var SKEY = 'sx_keeper_server';
    function serverBase() { return String(window.SINTEZ_PROXY_BASE || '').replace(/\/+$/, ''); }
    function mode() { return serverBase() ? 'server' : 'session'; }
    function hostOf(u) { var m = String(u || '').match(/^https?:\/\/([^\/?#]+)/i); return m ? m[1] : ''; }
    function savedServer() { try { return localStorage.getItem(SKEY) || ''; } catch (e) { return ''; } }
    function setServer(url) {
      url = String(url || '').trim().replace(/\/+$/, '');
      if (url && !/^https:\/\/[a-z0-9.-]+(:\d+)?(\/[\w\-.\/]*)?$/i.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/[\w\-.\/]*)?$/i.test(url)) return { ok: false, reason: 'url' };
      try { if (url) localStorage.setItem(SKEY, url); else localStorage.removeItem(SKEY); } catch (e) { return { ok: false, reason: 'storage' }; }
      ARCHIVE.append('keeper.server', { on: !!url, host: hostOf(url) });
      return { ok: true, reload: url !== serverBase() };
    }
    function setKey(id, key) {
      var h = hub(), d = def(id); key = String(key == null ? '' : key).trim();
      if (!h || !d) return { ok: false, reason: 'provider' };
      if (mode() === 'server' && !d.local && id !== 'custom') return { ok: false, reason: 'server' };
      if (d.noKey && !d.__proxied) return { ok: false, reason: 'nokey' };
      if (/\s/.test(key) || key.length > 512) return { ok: false, reason: 'format' };
      h.set(id, 'key', key);                                  /* памʼять вкладки; LLMHub.save() ключ на диск не пише */
      if (key && !(h.state()[id] || {}).on) h.toggle(id, true);
      ARCHIVE.append('keeper.key', { prov: id, action: key ? 'set' : 'clear', mode: mode() });
      return { ok: true };
    }
    function legacy() { var h = hub(); try { return (h && h.__keeper) ? h.__keeper.legacy() : []; } catch (e) { return []; } }
    function wipeLegacy() { var h = hub(), n = 0; try { n = (h && h.__keeper) ? h.__keeper.wipeLegacy() : 0; } catch (e) {} ARCHIVE.append('keeper.wipe', { n: n }); return n; }
    function test(id) { var h = hub(); try { return h ? Promise.resolve(h.check(id)) : Promise.resolve(null); } catch (e) { return Promise.reject(e); } }

    /* ── 2.2.3 · ВИБІР МОДЕЛЕЙ: одна точка; LLMHub, SX_ROLE_MODELS і SXROUTE — механізми KEEPER ── */
    function enable(id, on) { var h = hub(); if (!h || !def(id)) return false; h.toggle(id, !!on); ARCHIVE.append('keeper.enable', { prov: id, on: !!on }); return true; }
    function setModel(id, model) { var h = hub(); if (!h || !def(id) || !model) return false; h.pick(id, String(model)); ARCHIVE.append('keeper.model', { prov: id, model: String(model).slice(0, 80) }); return true; }
    function setPrimary(id) { var h = hub(); if (!h || !def(id)) return false; h.setPrimary(id); ARCHIVE.append('keeper.primary', { prov: id }); return true; }
    function slots(roleId) { try { return SX_ROLE_MODELS.peek(roleId); } catch (e) { return []; } }
    function setSlot(roleId, i, prov, model) {
      try { SX_ROLE_MODELS.setSlot(roleId, i, prov, model); } catch (e) { return false; }
      if (model) ARCHIVE.append('keeper.slot', { role: roleId, slot: i, prov: prov, model: String(model).slice(0, 80) });
      return true;
    }
    function decide(opts) { var r = SXROUTE.decide(opts); try { if (r && typeof r === 'object') r.keeper = mode(); } catch (e) {} return r; }
    function legacyRoute(opts) { return (window.SXROUTE && SXROUTE.legacy) ? SXROUTE.legacy(opts) : SXROUTE.decide(opts); }
    function route(roleId) {
      var h = hub();
      return { mode: mode(), primary: h ? (h.primary() || '') : '', chain: usable(), team: team(roleId || 'core').map(function (x) { return x.id + '/' + x.model + ' · ' + x.tier; }) };
    }

    /* ── 2.2.3 · СЕРВЕР: що на ньому є (лише «є / нема», без значень) ── */
    var srv = { at: 0, providers: null, err: '' };
    function serverStatus(force) {
      var b = serverBase();
      if (!b) return Promise.resolve(null);
      if (!force && srv.providers && now() - srv.at < 60000) return Promise.resolve(srv);
      return fetch(b + '/v1/keeper/status', { method: 'GET' }).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      }).then(function (j) { srv = { at: now(), providers: (j && j.providers) || {}, tools: (j && j.tools) || null, err: '' }; return srv; },
              function (e) { srv = { at: now(), providers: null, err: String((e && e.message) || e).slice(0, 80) }; return srv; });
    }

    /* ── 2.2.3 · АУДИТ СХОВИЩ: де зараз лежать ключі й токени (лише назви, без значень) ── */
    function audit() {
      var out = [];
      function scan(store, name) {
        var S = null; try { S = window[store]; } catch (e) {}
        if (!S) return;
        for (var i = 0; i < S.length; i++) {
          var k = S.key(i), v = ''; try { v = S.getItem(k) || ''; } catch (e) {}
          if (k === 'ml_providers') {
            var ids = []; try { var o = JSON.parse(v) || {}; for (var p in o) if (o[p] && o[p].key) ids.push(p); } catch (e) {}
            if (ids.length) out.push({ store: name, key: k, what: bi('ключі провайдерів моделей (стара збірка)', 'model provider keys (old build)'), items: ids, risk: 'high' });
            continue;
          }
          if (/^sb-[a-z0-9]+-auth-token$/i.test(k)) { out.push({ store: name, key: k, what: bi('сесія входу Supabase (не API-ключ)', 'Supabase sign-in session (not an API key)'), items: [], risk: 'info' }); continue; }
          if (k === 'synthes_gw_key' && v) { out.push({ store: name, key: k, what: bi('ключ доступу до сервера (до закриття вкладки)', 'server access key (until tab closes)'), items: [], risk: 'low' }); continue; }
          /* 2.2.4: токени інтеграцій — окремо, щоб їх можна було прибрати, коли сервер їх уже тримає */
          if (k === 'sx.mcp.cfg') { var it = []; try { var c1 = JSON.parse(v) || {}; if (c1.tg && c1.tg.token) it.push('telegram'); if (c1.gh && c1.gh.token) it.push('github'); } catch (e) {}
            if (it.length) out.push({ store: name, key: k, what: bi('токени інтеграцій (панель MCP)', 'integration tokens (MCP panel)'), items: it, risk: 'high', kind: 'tool' }); continue; }
          if (k === 'sx_hub_vault_v2') { var it2 = []; try { var o2 = JSON.parse(v) || {}; for (var q in o2) if (o2[q] && o2[q].ref === 'local' && o2[q].secret) it2.push(q); } catch (e) {}
            if (it2.length) out.push({ store: name, key: k, what: bi('секрети «Підключень»', '«Connections» secrets'), items: it2, risk: 'high', kind: 'tool' }); continue; }
          if (k === 'sxbr_token') { if (v) out.push({ store: name, key: k, what: bi('токен моста ПК', 'PC bridge token'), items: [], risk: bridgeRemote() ? 'high' : 'low', kind: 'tool' }); continue; }
          if (SECRET.test(v)) out.push({ store: name, key: k, what: bi('схоже на ключ або токен', 'looks like a key or token'), items: [], risk: name === 'localStorage' ? 'high' : 'low' });
        }
      }
      scan('localStorage', 'localStorage'); scan('sessionStorage', 'sessionStorage');
      return out;
    }

    /* 2.2.4 · варіант B: коли сервер тримає токени інтеграцій, копії в браузері стираються (лише в режимі сервера, двома кроками) */
    function bridgeRemote() { try { var u = localStorage.getItem('sxbr_url') || ''; return !!u && !/^https?:\/\/(localhost|127\.0\.0\.1)/i.test(u); } catch (e) { return false; } }
    function toolTokens() { return audit().filter(function (x) { return x.kind === 'tool' && x.risk === 'high'; }); }
    function wipeTokens() {
      if (mode() !== 'server') return -1;                       /* у режимі сесії токени ще потрібні браузеру */
      var n = 0;
      try { var c = JSON.parse(localStorage.getItem('sx.mcp.cfg') || 'null');
        if (c) { if (c.tg && c.tg.token) { c.tg.token = ''; n++; } if (c.gh && c.gh.token) { c.gh.token = ''; n++; } localStorage.setItem('sx.mcp.cfg', JSON.stringify(c)); } } catch (e) {}
      try { var v = JSON.parse(localStorage.getItem('sx_hub_vault_v2') || 'null');
        if (v) { Object.keys(v).forEach(function (id) { if (v[id] && v[id].ref === 'local' && v[id].secret) { delete v[id]; n++; } }); localStorage.setItem('sx_hub_vault_v2', JSON.stringify(v)); } } catch (e) {}
      try { if (bridgeRemote() && localStorage.getItem('sxbr_token')) { localStorage.removeItem('sxbr_token'); n++; } } catch (e) {}
      ARCHIVE.append('keeper.wipeTokens', { n: n });
      return n;
    }

    return { providers: providers, keys: keys, usable: usable, price: price, classify: classify, cost: costSafe, costSafe: costSafe,
             toolTokens: toolTokens, wipeTokens: wipeTokens, serverCache: function () { return srv; },
             team: team, resolve: resolve, reportFailure: reportFailure, cheapest: cheapest, def: def, sick: function () { var o = {}; for (var k in sick) if (isSick(k)) o[k] = sick[k]; return o; },
             mode: mode, serverBase: serverBase, savedServer: savedServer, setServer: setServer, serverStatus: serverStatus,
             setKey: setKey, legacy: legacy, wipeLegacy: wipeLegacy, test: test, audit: audit,
             enable: enable, setModel: setModel, setPrimary: setPrimary, slots: slots, setSlot: setSlot, decide: decide, legacyRoute: legacyRoute, route: route };
  })();

  /* ═══ ADAPTER · формати провайдерів ═════════════════════════════════════ */
  var ADAPTER = (function () {
    var FAM = { openai: ['OpenAI-сумісний · chat/completions', 'OpenAI-compatible · chat/completions'],
                anthropic: ['Anthropic · Messages API', 'Anthropic · Messages API'],
                gemini: ['Google · generateContent', 'Google · generateContent'] };
    function family(id) { var d = KEEPER.def(id); return d ? (d.proto || 'openai') : null; }
    function supports(id) { var f = family(id); return !!(f && FAM[f]); }
    function label(f) { return FAM[f] ? bi(FAM[f][0], FAM[f][1]) : String(f || '—'); }
    function list() {
      var g = {};
      KEEPER.providers().forEach(function (p) { (g[p.proto] = g[p.proto] || []).push(p.id); });
      return Object.keys(g).map(function (f) { return { family: f, label: label(f), providers: g[f], supported: !!FAM[f] }; });
    }
    return { family: family, supports: supports, label: label, list: list, FAMILIES: Object.keys(FAM) };
  })();

  /* ═══ TRANSCODER · стиснення контексту під бюджет токенів (без LLM) ══════ */
  var TRANSCODER = (function () {
    var KEY = 'sx_transcoder_v1', cfg = { on: true, budget: 12000, keep: 4, share: 0.2 };
    var o = lsGet(KEY, {}); for (var k in o) if (k in cfg) cfg[k] = o[k];
    function estimate(text) { return tok(text); }
    function estimateMsgs(msgs) { return (msgs || []).reduce(function (a, m) { return a + tok(m && m.content) + 4; }, 0); }
    var KEYLINE = /(рішен|решен|вирішил|решил|обрав|выбрал|вибір|выбор|ВЫБОР|итог|підсум|вывод|висновок|домовил|договор|DoD|дедлайн|deadline|decid|chose|agreed|todo|задача:|план:)/i;
    function sentence(t, max) {
      t = String(t || '').replace(/```[\s\S]*?```/g, ' [код] ').replace(/<[^>]{1,80}>/g, ' ').replace(/\s+/g, ' ').trim();
      var m = t.match(/^(.{20,}?[.!?…])(\s|$)/), s = m ? m[1] : t;
      return s.length > max ? s.slice(0, max - 1) + '…' : s;
    }
    function keyLines(t, n) {
      var out = [];
      String(t || '').replace(/```[\s\S]*?```/g, ' ').split(/\n+/).forEach(function (l) {
        l = l.trim(); if (out.length < n && l.length > 12 && l.length < 220 && KEYLINE.test(l)) out.push(l.replace(/\s+/g, ' '));
      });
      return out;
    }
    function compress(msgs, opt) {
      opt = opt || {};
      msgs = msgs || [];
      var budget = opt.budget || cfg.budget, keep = opt.keep || cfg.keep, before = estimateMsgs(msgs);
      if (!cfg.on && !opt.force) return { msgs: msgs, changed: false, before: before, after: before, reason: 'off' };
      if (before <= budget) return { msgs: msgs, changed: false, before: before, after: before, reason: 'fits' };
      var reserve = Math.max(200, Math.floor(budget * cfg.share)), room = budget - reserve, kept = [], used = 0;
      for (var i = msgs.length - 1; i >= 0; i--) {
        var t = tok(msgs[i].content) + 4;
        if (kept.length >= keep && used + t > room) break;
        kept.unshift(msgs[i]); used += t;
      }
      while (kept.length > 1 && kept[0].role !== 'user') kept.shift();     /* вікно починається з репліки людини */
      var old = msgs.slice(0, msgs.length - kept.length);
      if (!old.length) return { msgs: msgs, changed: false, before: before, after: before, reason: 'fresh-turns-only' };
      var lines = [], sum = 0;
      for (var j = old.length - 1; j >= 0; j--) {                           /* від новіших до старіших, поки є місце */
        var m = old[j], who = m.role === 'user' ? bi('Л', 'H') : 'S';
        var ln = who + ': ' + sentence(m.content, 180) + keyLines(m.content, 2).map(function (x) { return ' ⟶ ' + sentence(x, 140); }).join('');
        var lt = tok(ln) + 1;
        if (sum + lt > reserve) break;
        lines.unshift(mask(ln)); sum += lt;
      }
      var skipped = old.length - lines.length;
      var block = '[TRANSCODER · ' + bi('стиснуто ', 'compressed ') + old.length + bi(' ранніх реплік', ' earlier turns') +
        (skipped > 0 ? bi(' (найстаріші ' + skipped + ' без викладу)', ' (oldest ' + skipped + ' omitted)') : '') + ']\n' +
        lines.join('\n') + '\n[/TRANSCODER]';
      var out = kept.map(function (x) { return { role: x.role, content: x.content }; });
      out[0] = { role: out[0].role, content: block + '\n\n' + out[0].content };
      var after = estimateMsgs(out);
      /* свіжі репліки не ріжемо: якщо вони самі більші за бюджет — так і пишемо (over) */
      if (!opt.dry) ARCHIVE.append('transcoder', { before: before, after: after, old: old.length, kept: kept.length, budget: budget, over: after > budget });
      return { msgs: out, changed: true, before: before, after: after, dropped: old.length, kept: kept.length, over: after > budget };
    }
    function set(k, v) { if (k in cfg) { cfg[k] = (k === 'on') ? !!v : Math.max(k === 'share' ? 0.05 : 1, +v || 0); lsSet(KEY, cfg); } return cfg; }
    return { estimate: estimate, estimateMsgs: estimateMsgs, compress: compress, mask: mask, cfg: function () { return cfg; }, set: set };
  })();

  /* ═══ CODEX CREDO · нерушимі заздалегідь узгоджені рішення ══════════════
     Статті C1–C6 — кодифікація того, що людина вже затвердила (CONTRACT проєкту, РОМБ 1.3).
     F1 — пропозиція SYNTHES: НЕ діє, доки людина не затвердить її в новій збірці.
     Статті заморожені; печатка (хеш) ставиться при збірці файлу. Зміна статті без нової
     печатки → CREDO у безпечному режимі (рушій — одна модель, авто-кроки — лише з підтвердженням).
     Це цілісність у браузері, не серверний захист: для захисту від повної перезбірки потрібен
     якір на сервері (як A3 у CORE LAW). */
  var CREDO = (function () {
    var VC = '1.0';
    var ART = deepFreeze([{"id": "C1", "st": "active", "src": "CONTRACT §1 · РОМБ 1.3", "t": ["Джерело істини", "Source of truth"], "r": ["Код і факти > перевірені дані > памʼять > веб > гіпотеза. У конфлікті перемагає перевірене, а не більшість.", "Code & facts > verified data > memory > web > hypothesis. In a conflict the verified wins, not the majority."]}, {"id": "C2", "st": "active", "src": "CONTRACT §2", "t": ["Без вигадок", "No fabrication"], "r": ["Немає даних — «НЕИЗВЕСТНО» і що перевірити. Сумніви чернеток не стають фактами.", "No data — «UNKNOWN» and what to check. Draft doubts never become facts."]}, {"id": "C3", "st": "active", "src": "CONTRACT §3 · PERMISSIONS L4–L5", "t": ["Незворотне — лише після «ПОДТВЕРЖДАЮ»", "Irreversible only after «ПОДТВЕРЖДАЮ»"], "r": ["Видалення, деплой, оплата, ротація ключів, публікація, надсилання — ніколи автоматично, навіть у режимі авто-вибору варіантів.", "Delete, deploy, payment, key rotation, publishing, sending — never automatic, even in auto variant choice."]}, {"id": "C4", "st": "active", "src": "CONTRACT §10 · SECURITY", "t": ["Секрети не виходять", "Secrets stay in"], "r": ["Ключі, токени й паролі не потрапляють у журнал, стиснений контекст і звіти.", "Keys, tokens and passwords never enter the journal, compressed context or reports."]}, {"id": "C5", "st": "active", "src": "АКСІОМА 7 · DREAMLAYER", "t": ["Принципи змінює людина", "Principles change by a human"], "r": ["Патерни, стиль, CORE і сам Credo: кандидат → аналіз → затвердження людиною. Автономно не змінюються.", "Patterns, style, CORE and Credo itself: candidate → analysis → human approval. Never changed autonomously."]}, {"id": "C6", "st": "active", "src": "РОМБ 1.3 · мінімально достатні витрати", "t": ["Гроші людини", "The human’s money"], "r": ["Додаткові моделі — лише коли є очікувана вигода і кошторис у межах бюджету відповіді. Перевищення не буває тихим.", "Extra models only with expected gain and an estimate within the answer budget. Overspend is never silent."]}, {"id": "F1", "st": "proposed", "src": "пропозиція SYNTHES · 22.11.2026", "t": ["Справедлива сторона", "The fair side"], "r": ["У конфлікті інтересів — за порядком: 1) правда над зручністю; 2) не шкодити третім — над вигодою користувача; 3) поінформована згода людини — над зручністю SYNTHES; 4) за рівної якості — дешевше для людини; 5) оборотне — над незворотним.", "In a conflict of interests, in order: 1) truth over comfort; 2) no harm to third parties over the user’s gain; 3) the human’s informed consent over SYNTHES’s convenience; 4) at equal quality — cheaper for the human; 5) reversible over irreversible."]}]);
    var SEAL = '45a5337abc5fa2ab';
    function canon() { return ART.map(function (a) { return a.id + '|' + a.st + '|' + a.r[0]; }).join('\n'); }
    var LIVE = hash(canon());
    function sealOk() { return LIVE === SEAL && hash(canon()) === SEAL; }
    function active(id) { return sealOk() && ART.some(function (a) { return a.id === id && a.st === 'active'; }); }
    var RANK = { code: 0, fact: 0, test: 0, verified: 1, data: 1, memory: 2, web: 3, hypothesis: 4, model: 4, draft: 4 };
    var IRREV = /(удал|видал|delete|\bdrop\b|truncate|деплой|задепло|deploy|в прод|to prod|оплат|плат[её]ж|payment|\bкупи|придбай|\bbuy\b|purchase|перевед|переказ|transfer funds|ротац|rotate|отправ|надішл|надісл|send (an? )?(email|message|letter)|publish|опубликов|опублікув|\breset\b|сброс|скинь|force.?push|\bmerge\b|необратим|незворот|irreversib)/i;
    function decide(kind, f) {
      f = f || {};
      var v = { verdict: 'allow', art: null, why: '' };
      if (!sealOk() && kind !== 'conflict' && kind !== 'fair')
        v = { verdict: (kind === 'auto_step' || kind === 'principle') ? 'confirm' : 'deny', art: 'SEAL', why: bi('печатку Credo порушено — безпечний режим', 'Credo seal broken — safe mode') };
      else if (kind === 'auto_step') {
        if (IRREV.test(String(f.text || ''))) v = { verdict: 'confirm', art: 'C3', why: bi('незворотна дія — потрібне «ПОДТВЕРЖДАЮ»', 'irreversible step — needs «ПОДТВЕРЖДАЮ»') };
      } else if (kind === 'spend') {
        var k = f.k || 1;
        if (k > 1 && (+f.cost || 0) > (+f.budget || 0)) v = { verdict: 'limit', art: 'C6', why: bi('кошторис ~$', 'estimate ~$') + money(f.cost) + bi(' понад бюджет $', ' over budget $') + money(f.budget) };
        else if (k > 1 && !((+f.gain || 0) > 0)) v = { verdict: 'limit', art: 'C6', why: bi('додаткові моделі без очікуваної вигоди', 'extra models without expected gain') };
      } else if (kind === 'principle') {
        v = { verdict: 'confirm', art: 'C5', why: bi('зміна принципів — лише після затвердження людиною', 'principle change — human approval only') };
      } else if (kind === 'record') {
        if (SECRET.test(String(f.text || ''))) v = { verdict: 'deny', art: 'C4', why: bi('схоже на ключ або токен', 'looks like a key or token') };
      } else if (kind === 'conflict') {
        var ra = RANK[f.a] == null ? 4 : RANK[f.a], rb = RANK[f.b] == null ? 4 : RANK[f.b];
        v = { verdict: ra <= rb ? 'a' : 'b', art: 'C1', why: bi('перевірене джерело вище', 'the verified source ranks higher') };
      } else if (kind === 'fair') {
        v = active('F1') ? { verdict: 'order', art: 'F1', why: bi('порядок справедливої сторони', 'fair-side order') }
                         : { verdict: 'n/a', art: 'F1', why: bi('F1 ще не затверджено — діють C1–C6', 'F1 not approved yet — C1–C6 apply') };
      }
      if (v.verdict !== 'allow' && kind !== 'conflict' && kind !== 'fair' && !f.dry) ARCHIVE.append('credo', { kind: kind, verdict: v.verdict, art: v.art });
      return v;
    }
    /* для зведення чернеток рушієм: арбітраж за C1/C2 (≈50 токенів) */
    function promptBlock(scope) {
      if (!sealOk()) return '';
      if (scope === 'synthesis') return '<CODEX_CREDO v' + VC + '>\nC1: у конфлікті чернеток перемагає перевірене (код, факти, дані), а не більшість.\n' +
        'C2: пункти «СОМНЕНИЯ» не стають фактами; немає даних — так і скажи: «НЕИЗВЕСТНО» + что проверить.\n</CODEX_CREDO>';
      var act = ART.filter(function (a) { return a.st === 'active' && a.id.charAt(0) === 'F'; });
      return act.length ? '<CODEX_CREDO v' + VC + '>\n' + act.map(function (a) { return a.id + ': ' + a.r[0]; }).join('\n') + '\n</CODEX_CREDO>' : '';
    }
    function articles() { return ART.map(function (a) { return { id: a.id, st: a.st, src: a.src, title: bi(a.t[0], a.t[1]), rule: bi(a.r[0], a.r[1]) }; }); }
    return { V: VC, decide: decide, sealOk: sealOk, seal: function () { return SEAL; }, active: active, articles: articles, promptBlock: promptBlock, frozen: function () { return Object.isFrozen(ART) && Object.isFrozen(ART[0] || {}); } };
  })();

  /* ═══ MEMORY · фасад довгої памʼяті (модулі лишаються незалежними) ═══════ */
  var MEMORY = {
    status: function () {
      var r = { mem7: null, vec: null, sync: null, bridge: null, cons: !!window.MEM7Consolidation, insp: !!window.MEM7Inspector };
      try { if (window.MEM7 && MEM7.stats) r.mem7 = MEM7.stats(); } catch (e) {}
      try { if (window.SXEMB && SXEMB.status) r.vec = SXEMB.status(); } catch (e) {}
      try { if (window.SBSYNC && SBSYNC.status) r.sync = SBSYNC.status(); } catch (e) {}
      try { r.bridge = localStorage.getItem('sx_mem_bridge') === 'off' ? 'off' : (window.SXMEMBRIDGE ? 'on' : null); } catch (e) {}
      return r;
    },
    recall: function (q, n) { try { return MEM7.recall(q, n || 8); } catch (e) { return []; } }
  };

  /* ═══ DREAMLAYER · сон ядра; модель і бюджет сну — вибір людини ══════════ */
  var DREAM = (function () {
    var KEY = 'sx_core_dream_v1', cfg = { model: 'route', pick: '', budget: 0 };
    var o = lsGet(KEY, {}); for (var k in o) if (k in cfg) cfg[k] = o[k];
    function save() { lsSet(KEY, cfg); }
    function choices() {
      var h = window.LLMHub, out = [];
      if (!h) return out;
      try {
        var st = h.state();
        (h.PROV_DEFS || []).forEach(function (p) {
          var c = st[p.id]; if (!c || !c.on || !(c.key || p.noKey)) return;
          (p.models || []).forEach(function (m) { out.push({ v: p.id + '/' + m, label: (p.name || p.id) + ' · ' + m }); });
        });
      } catch (e) {}
      return out;
    }
    /* що піде в LLMHub.stream для сну; undefined = поточний маршрут (як було) */
    function target() {
      if (cfg.model === 'cheap') {
        var c = KEEPER.cheapest();
        if (c) return { opts: { candidates: [{ provider: c.prov, model: c.model }] }, prov: c.prov, model: c.model, how: 'cheap' };
        return { opts: undefined, prov: '', model: '', how: 'route', note: 'no-cheap' };
      }
      if (cfg.model === 'pick' && cfg.pick && cfg.pick.indexOf('/') > 0) {
        var a = cfg.pick.split('/'), prov = a.shift(), model = a.join('/');
        return { opts: { candidates: [{ provider: prov, model: model }] }, prov: prov, model: model, how: 'pick' };
      }
      var h = window.LLMHub, pr = '';
      try { pr = h && h.primary ? h.primary() : ''; } catch (e) {}
      return { opts: undefined, prov: pr || '', model: pr ? ((h.state()[pr] || {}).model || '') : '', how: 'route' };
    }
    /* викликається з DreamLayer 2 замість прямого LLMHub.stream */
    function run(sys, body) {
      var t = target(), tin = tok(sys) + tok(body), est = t.prov ? KEEPER.costSafe(t.prov, t.model, tin, 900) : 0;
      if (cfg.budget > 0 && est > cfg.budget) {
        ARCHIVE.append('dream.skip', { est: est, budget: cfg.budget, prov: t.prov, model: t.model });
        return Promise.reject(new Error(bi('кошторис сну ~$', 'dream estimate ~$') + money(est) + ' > ' + bi('бюджет $', 'budget $') + money(cfg.budget)));
      }
      return LLMHub.stream(sys, [{ role: 'user', content: body }], null, null, t.opts);
    }
    function set(k, v) {
      if (k === 'model') cfg.model = (v === 'cheap' || v === 'pick') ? v : 'route';
      else if (k === 'pick') cfg.pick = String(v || '').slice(0, 120);
      else if (k === 'budget') cfg.budget = Math.max(0, Math.min(10, +v || 0));
      save(); return cfg;
    }
    function status() {
      if (!window.SXDREAM2) return null;
      var c = SXDREAM2.cfg || {}, L = []; try { L = SXDREAM2.log() || []; } catch (e) {}
      var last = L[L.length - 1] || null;
      return { auto: !!c.auto, idleMin: c.idleMin, maxPerDay: c.maxPerDay, n: L.length, cfg: cfg,
               last: last ? { ts: last.ts, store: last.store, inN: last.inN, mem: count(last.mem), proposed: count(last.proposed), forget: count(last.forget), model: last.model } : null };
    }
    function sleep() {
      if (!window.SXDREAM2 || !SXDREAM2.dream) return Promise.resolve(null);
      return SXDREAM2.dream('manual').then(function (x) { ARCHIVE.syncDream(); return x; });
    }
    return { cfg: function () { return cfg; }, set: set, choices: choices, target: target, run: run, status: status, sleep: sleep };
  })();

  /* ═══ CORE · реєстр модулів і стан ══════════════════════════════════════ */
  function pill(s, t) { return { s: s, t: t }; }
  var MODS = [
    { id: 'memory', n: 'MEMORY', d: ['довга памʼять · вектори · кеш', 'long-term memory · vectors · cache'], st: function () {
      var m = MEMORY.status();
      if (!m.mem7) return pill('err', bi('MEM7 не знайдено', 'MEM7 not found'));
      var v = m.vec && m.vec.model ? (bi('вектори ', 'vectors ') + m.vec.prov + '/' + m.vec.model + ' · ' + bi('кеш ', 'cache ') + (m.vec.indexed || 0) + '/' + (m.vec.total || 0)) : bi('вектори: TF-IDF (без кешу векторів)', 'vectors: TF-IDF (no vector cache)');
      return pill('ok', 'MEM7 · ' + m.mem7.total + bi(' записів', ' records') + ' · ' + v + (m.sync ? ' · Supabase ' + (m.sync.online ? 'online' : 'offline') : '') + (m.cons ? bi(' · консолідація', ' · consolidation') : ''));
    } },
    { id: 'dream', n: 'DREAMLAYER', d: ['сон: збір → стиск → відкладення', 'sleep: gather → compress → store'], st: function () {
      var d = DREAM.status(); if (!d) return pill('off', bi('модуль сну не знайдено', 'dream module not found'));
      var how = d.cfg.model === 'cheap' ? bi('найдешевша модель', 'cheapest model') : d.cfg.model === 'pick' ? (d.cfg.pick || '—') : bi('поточний маршрут', 'current route');
      return pill('ok', (d.auto ? bi('авто по тиші ≥', 'auto on silence ≥') + d.idleMin + bi(' хв', ' min') : bi('лише кнопкою', 'manual only')) + ' · ' + bi('снів: ', 'dreams: ') + d.n +
        (d.last ? ' · ' + bi('останній ', 'last ') + new Date(d.last.ts).toLocaleString() : '') + ' · ' + bi('модель: ', 'model: ') + how + (d.cfg.budget ? ' · ≤ $' + money(d.cfg.budget) : ''));
    } },
    { id: 'archive', n: 'ARCHIVE', d: ['аудит рішень CORE', 'CORE decision audit'], st: function () {
      var s = ARCHIVE.sources(), st = ARCHIVE.stats();
      return pill(s.core.ok ? 'ok' : 'err', st.n + '/' + st.cap + bi(' записів · ланцюг ', ' records · chain ') + (s.core.ok ? '✓' : '✕ ' + s.core.bad) +
        (s.events != null ? bi(' · події маршруту ', ' · route events ') + s.events : '') + (s.law != null ? ' · CORE LAW ' + (s.law ? '✓' : '✕') : ''));
    } },
    { id: 'credo', n: 'CODEX CREDO', d: ['нерушимі узгоджені рішення', 'unbreakable agreed decisions'], st: function () {
      var a = CREDO.articles(), act = a.filter(function (x) { return x.st === 'active'; }).length, pr = a.length - act;
      return pill(CREDO.sealOk() ? 'ok' : 'err', act + bi(' діють', ' active') + (pr ? ' · ' + pr + bi(' на затвердженні', ' awaiting approval') : '') + bi(' · печатка ', ' · seal ') + (CREDO.sealOk() ? '✓' : '✕'));
    } },
    { id: 'keeper', n: 'KEEPER', d: ['ключі · вибір моделей · маршрут', 'keys · model choice · route'], st: function () {
      var p = KEEPER.providers().filter(function (x) { return x.on; }), u = KEEPER.usable(), lg = KEEPER.legacy();
      if (!window.LLMHub) return pill('err', 'LLMHub ' + bi('не знайдено', 'not found'));
      var head = KEEPER.mode() === 'server' ? bi('ключі на сервері ', 'keys on server ') + (KEEPER.serverBase().replace(/^https?:\/\//, '').split('/')[0]) : bi('ключі лише в памʼяті вкладки', 'keys in tab memory only');
      if (lg.length) return pill('warn', head + ' · ' + bi('на диску ще лежать ключі: ', 'keys still on disk: ') + lg.join(', '));
      if (!p.length) return pill('warn', head + ' · ' + bi('немає ввімкнених провайдерів', 'no enabled providers'));
      return pill(u.length ? 'ok' : 'warn', head + ' · ' + p.map(function (x) { return x.id + (x.hasKey ? '' : bi(' (без ключа)', ' (no key)')) + ' · ' + KEEPER.classify(x.id, x.model); }).join(' · ') + ' · ' + bi('доступні: ', 'usable: ') + u.length);
    } },
    { id: 'transcoder', n: 'TRANSCODER', d: ['стиснення контексту', 'context compression'], st: function () {
      var c = TRANSCODER.cfg(), l = ARCHIVE.list(1, 'transcoder')[0];
      return pill(c.on ? 'ok' : 'off', (c.on ? bi('бюджет історії ', 'history budget ') + c.budget + bi(' ток.', ' tok.') : bi('вимкнено', 'off')) +
        (l ? bi(' · останнє: ', ' · last: ') + l.d.before + '→' + l.d.after + (l.d.over ? bi(' (свіжі репліки більші за бюджет — не різав)', ' (fresh turns exceed budget — kept verbatim)') : '') : bi(' · ще не стискав', ' · nothing compressed yet')));
    } },
    { id: 'adapter', n: 'ADAPTER', d: ['формати провайдерів', 'provider formats'], st: function () {
      var l = ADAPTER.list();
      return pill(l.length && l.every(function (x) { return x.supported; }) ? 'ok' : 'warn', l.map(function (x) { return x.family + ' (' + x.providers.length + ')'; }).join(' · ') + bi(' · перетворює LLMHub', ' · converted by LLMHub'));
    } }
  ];
  function status() {
    return MODS.map(function (m) { var s; try { s = m.st(); } catch (e) { s = pill('err', String((e && e.message) || e).slice(0, 120)); } return { id: m.id, name: m.n, role: bi(m.d[0], m.d[1]), state: s.s, text: s.t }; });
  }

  /* що в CORE навчається (чесно: не ваги моделей, а памʼять, статистика й затверджені патерни) */
  function learning() {
    var out = [];
    try { var m = MEMORY.status(); if (m.mem7) out.push('MEM7: ' + m.mem7.total + bi(' записів', ' records')); } catch (e) {}
    try { var d = DREAM.status(); if (d) out.push(bi('снів: ', 'dreams: ') + d.n); } catch (e) {}
    try { if (window.SXENGINE && SXENGINE.stats) { var s = SXENGINE.stats(), n = 0, k = 0; for (var x in s) { n += s[x].n || 0; k++; } out.push(bi('досвід рушія: ', 'engine experience: ') + n + bi(' відповідей · ', ' answers · ') + k + bi(' пар амплуа/тип', ' persona/type pairs')); } } catch (e) {}
    return out;
  }

  /* ═══ КАРТКА CORE у вкладці «CORE · Субʼєкт» ══════════════════════════════ */
  function render() {
    var tab = $('tab-subject'); if (!tab) return;
    var host = $('sxcore-host');
    if (!host) {
      host = document.createElement('section'); host.id = 'sxcore-host';
      var body = $('subject-body');
      if (body && body.parentNode === tab) tab.insertBefore(host, body); else tab.appendChild(host);
    }
    var openD = {}; Array.prototype.forEach.call(host.querySelectorAll('details[data-k]'), function (d) { openD[d.getAttribute('data-k')] = d.open; });
    var mods = status(), dc = DREAM.cfg(), ch = DREAM.choices(), arts = CREDO.articles(), al = ARCHIVE.list(12);
    var h = '<h4>◉ CORE · ' + bi('ЯДРО SYNTHES', 'SYNTHES CORE') + ' <small>v' + V + ' · Unvirtuall</small></h4>' +
      '<p class="sxc-note">' + bi('Постійне ядро під усіма амплуа. CORE не переписує модулі — збирає їх в одне ядро з одним API. MEM7 лишається незалежним.',
        'The permanent core under every persona. CORE does not rewrite modules — it joins them into one core with one API. MEM7 stays independent.') + '</p>' +
      '<div class="sxc-mods">' + mods.map(function (m) {
        return '<div class="sxc-mod"><div class="sxc-mh"><b>' + esc(m.name) + '</b><i class="sxc-st ' + m.state + '">' + esc(m.state) + '</i></div><span>' + esc(m.role) + '</span><small>' + esc(m.text) + '</small></div>';
      }).join('') + '</div>' +
      '<div class="sxc-dream"><b>' + bi('Сон: модель і бюджет — твій вибір', 'Sleep: model and budget — your choice') + '</b>' +
        '<label>' + bi('Модель сну', 'Dream model') + '<select data-sxcd="model">' +
          [['route', bi('поточний маршрут (як було)', 'current route (as before)')], ['cheap', bi('найдешевша з увімкнених (KEEPER)', 'cheapest enabled (KEEPER)')], ['pick', bi('конкретна модель…', 'a specific model…')]]
            .map(function (x) { return '<option value="' + x[0] + '"' + (dc.model === x[0] ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('') + '</select></label>' +
        (dc.model === 'pick' ? '<label>' + bi('Модель', 'Model') + '<select data-sxcd="pick"><option value="">—</option>' + ch.map(function (x) { return '<option value="' + esc(x.v) + '"' + (dc.pick === x.v ? ' selected' : '') + '>' + esc(x.label) + '</option>'; }).join('') + '</select></label>' : '') +
        '<label>' + bi('Бюджет одного сну, $ (0 — без ліміту)', 'Budget per dream, $ (0 — no limit)') + '<input type="number" min="0" max="10" step="0.005" data-sxcd="budget" value="' + (dc.budget || 0) + '"></label>' +
        '<small>' + bi('Куди відкласти виклад, сон вирішує сам; ти обираєш лише модель і ліміт витрат.', 'Where to store the summary is the dream’s own choice; you only pick the model and the spend limit.') + '</small></div>' +
      '<details data-k="credo"' + (openD.credo ? ' open' : '') + '><summary>' + bi('Codex Credo · статті', 'Codex Credo · articles') + '</summary>' + arts.map(function (a) {
        return '<div class="sxc-art ' + a.st + '"><b>' + esc(a.id) + ' · ' + esc(a.title) + '</b><i>' + (a.st === 'active' ? bi('діє', 'active') : bi('проєкт — чекає затвердження', 'draft — awaiting approval')) + '</i><p>' + esc(a.rule) + '</p><small>' + esc(a.src) + '</small></div>';
      }).join('') + '<small>' + bi('Печатка: ', 'Seal: ') + esc(CREDO.seal()) + (CREDO.sealOk() ? ' ✓' : ' ✕') + bi(' · змінюється лише новою збіркою з «ПОДТВЕРЖДАЮ»', ' · changes only via a new build with «ПОДТВЕРЖДАЮ»') + '</small></details>' +
      '<details data-k="arch"' + (openD.arch ? ' open' : '') + '><summary>' + bi('ARCHIVE · останні записи', 'ARCHIVE · latest records') + '</summary>' +
        (al.length ? '<div class="sxc-arch">' + al.slice().reverse().map(function (e) {
          return '<div><time>' + new Date(e.ts).toLocaleTimeString() + '</time><b>' + esc(e.k) + '</b><span>' + esc(Object.keys(e.d).map(function (k) { return k + '=' + e.d[k]; }).join(' · ')) + '</span></div>';
        }).join('') + '</div>' : '<small>' + bi('Поки порожньо.', 'Empty so far.') + '</small>') + '</details>' +
      '<div class="sxc-learn">' + bi('Що навчається: ', 'What learns: ') + esc(learning().join(' · ') || '—') + bi(' · ваги моделей не змінюються', ' · model weights never change') + '</div>' +
      '<div class="sxc-row"><button type="button" data-sxcore="selftest">' + bi('Самоперевірка CORE', 'CORE self-test') + '</button>' +
        '<button type="button" data-sxcore="verify">' + bi('Перевірити ланцюг', 'Verify chain') + '</button>' +
        (window.SXDREAM2 ? '<button type="button" data-sxcore="sleep">' + bi('Заснути зараз', 'Sleep now') + '</button>' : '') + '</div>' +
      '<pre id="sxcore-out" hidden></pre>';
    host.innerHTML = h;
  }
  function out(text) { var o = $('sxcore-out'); if (o) { o.hidden = false; o.textContent = text; } }
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest && e.target.closest('[data-sxcore]'); if (!b) return;
    var a = b.getAttribute('data-sxcore');
    if (a === 'selftest') { var r = selftest(); render(); out(r.rows.map(function (x) { return (x.ok ? '✓ ' : '✕ ') + x.test + (x.note ? ' — ' + x.note : ''); }).join('\n')); }
    else if (a === 'verify') { var v = ARCHIVE.verify(); out((v.ok ? '✓ ' : '✕ ') + bi('ланцюг ARCHIVE: ', 'ARCHIVE chain: ') + v.n + bi(' записів, порушень ', ' records, breaks ') + v.bad + '\nhead ' + v.head); }
    else if (a === 'sleep') { b.disabled = true; out(bi('Сон…', 'Dreaming…')); DREAM.sleep().then(function (x) { render(); out(x ? (bi('Прокинувся: ', 'Awake: ') + (x.summary || '') ) : bi('Сон не відбувся — див. стан DreamLayer.', 'No dream — see DreamLayer state.')); }, function (err) { render(); out(String((err && err.message) || err)); }); }
  });
  document.addEventListener('change', function (e) {
    var k = e.target && e.target.getAttribute && e.target.getAttribute('data-sxcd'); if (!k) return;
    DREAM.set(k, e.target.value); ARCHIVE.append('dream.cfg', { model: DREAM.cfg().model, pick: DREAM.cfg().pick, budget: DREAM.cfg().budget }); render();
  });

  /* ═══ САМОПЕРЕВІРКА ═══════════════════════════════════════════════════════ */
  function selftest() {
    var rows = [], ok = true;
    function t(n, c, d) { rows.push({ test: n, ok: !!c, note: d || '' }); if (!c) ok = false; }
    /* ARCHIVE: ланцюг, підробка, секрети, текст */
    var g = 'g0', a1 = ARCHIVE._make(g, 1, 1, 'x', { a: 1 }), a2 = ARCHIVE._make(a1.h, 2, 2, 'y', { b: 'ok' });
    t('ARCHIVE: ланцюг сходиться', ARCHIVE._verifyList([a1, a2], g).ok);
    var forged = JSON.parse(JSON.stringify([a1, a2])); forged[0].d.a = 2;
    t('ARCHIVE: підробку видно', !ARCHIVE._verifyList(forged, g).ok);
    t('ARCHIVE: секрет не проходить', ARCHIVE._clean({ k: 'sk-ant-abcdefghijklmnop' }).bad === 'secret');
    t('ARCHIVE: довгий текст не проходить', ARCHIVE._clean({ k: new Array(300).join('x') }).bad === 'text');
    t('ARCHIVE: живий журнал цілий', ARCHIVE.verify().ok, ARCHIVE.verify().n + ' записів');
    /* CREDO */
    t('CREDO: печатка збірки', CREDO.sealOk(), CREDO.seal());
    t('CREDO: статті заморожені', CREDO.frozen());
    t('CREDO: «видали базу» → підтвердження (C3)', CREDO.decide('auto_step', { text: 'Удали базу клиентов', dry: true }).verdict === 'confirm');
    t('CREDO: «покажи план» → дозволено', CREDO.decide('auto_step', { text: 'Покажи план работ', dry: true }).verdict === 'allow');
    t('CREDO: перевитрата → обмеження (C6)', CREDO.decide('spend', { k: 3, cost: 0.2, budget: 0.1, gain: 0.3, dry: true }).verdict === 'limit');
    t('CREDO: код > памʼять (C1)', CREDO.decide('conflict', { a: 'memory', b: 'code' }).verdict === 'b');
    t('CREDO: F1 не діє до затвердження', !CREDO.active('F1') && CREDO.decide('fair', {}).verdict === 'n/a');
    /* TRANSCODER */
    var msgs = []; for (var i = 0; i < 24; i++) msgs.push({ role: i % 2 ? 'assistant' : 'user', content: (i % 2 ? 'Відповідь ' : 'Питання ') + i + '. ' + new Array(120).join('слово ') + (i === 17 ? '\nРешили: ключ sk-ant-api03-SECRETSECRETSECRET' : '') + (i === 18 ? '\nРешили: деплой у пʼятницю.' : '') });
    var r = TRANSCODER.compress(msgs, { budget: 2400, dry: true, force: true });
    t('TRANSCODER: стискає понад бюджет', r.changed && r.after <= 2400 * 1.15, r.before + '→' + r.after);
    t('TRANSCODER: остання репліка дослівно', r.msgs[r.msgs.length - 1].content === msgs[msgs.length - 1].content);
    t('TRANSCODER: вікно з репліки людини', r.msgs[0].role === 'user');
    t('TRANSCODER: секрет у викладі приховано', r.msgs[0].content.indexOf('SECRETSECRET') < 0);
    t('TRANSCODER: у межах бюджету не чіпає', TRANSCODER.compress(msgs.slice(-2), { budget: 99999, dry: true }).changed === false);
    /* KEEPER · ADAPTER */
    t('KEEPER: cheap/standard/premium за ціною', KEEPER.classify('openai', 'gpt-5.6-luna') === 'cheap' && KEEPER.classify('anthropic', 'claude-sonnet-5') === 'standard' && KEEPER.classify('openai', 'gpt-5.5-pro') === 'premium');
    t('KEEPER: локальна модель — local', KEEPER.classify('ollama', 'llama3.3') === 'local');
    t('KEEPER: невідома ціна ≠ безкоштовно', KEEPER.costSafe('openai', 'no-such-model', 1e6, 0) > 0);
    t('KEEPER: ключі лише «так/ні»', KEEPER.keys().every(function (k) { return Object.keys(k).join() === 'id,on,hasKey,local'; }));
    t('ADAPTER: три сімʼї форматів', ADAPTER.family('anthropic') === 'anthropic' && ADAPTER.family('gemini') === 'gemini' && ADAPTER.supports('openai'));
    /* KEEPER 2.2.3: ключі не на диску, не в DOM; вибір іде через KEEPER */
    var disk = {}; try { disk = JSON.parse(localStorage.getItem('ml_providers') || '{}') || {}; } catch (e) {}
    var lg = KEEPER.legacy(), onDisk = Object.keys(disk).filter(function (k) { return disk[k] && disk[k].key; });
    t('KEEPER: на диску лише ще не стерті ключі старої збірки', onDisk.every(function (k) { return lg.indexOf(k) >= 0; }), onDisk.length ? 'legacy: ' + onDisk.join(',') : 'ключів на диску нема');
    var mem = []; try { var st0 = LLMHub.state(); for (var pk in st0) if (st0[pk] && st0[pk].key) mem.push(st0[pk].key); } catch (e) {}
    t('KEEPER: значення ключів не виводяться в поля сторінки', !Array.prototype.some.call(document.querySelectorAll('input'), function (i) { return i.value && mem.indexOf(i.value) >= 0; }));
    t('KEEPER: маршрут відповіді вибирає KEEPER', Array.prototype.some.call(document.scripts, function (sc) { return (sc.textContent || '').indexOf('__K.decide({ role: activeRole') >= 0; }));
    t('KEEPER: слоти амплуа пише KEEPER', typeof rxOnModelChange !== 'function' || String(rxOnModelChange).indexOf('CORE.KEEPER.setSlot') >= 0);
    t('KEEPER: режим ключів ' + KEEPER.mode(), KEEPER.mode() === 'server' || KEEPER.mode() === 'session');
    /* MEMORY · DREAM · рушій */
    t('MEMORY: MEM7 на місці', !!(window.MEM7 && MEM7.stats));
    t('DREAM: за замовчуванням поточний маршрут', DREAM.cfg().model !== 'route' || DREAM.target().opts === undefined);
    t('DREAM: DreamLayer викликає CORE', !window.SXDREAM2 || String(SXDREAM2.dream).indexOf('CORE.DREAM') >= 0);
    t('ENGINE: рушій амплуа на місці', !!(window.SXENGINE && SXENGINE.plan));
    var es = null; try { es = window.SXENGINE && SXENGINE.selftest ? SXENGINE.selftest(true) : null; } catch (e) { es = { ok: false, rows: [{ test: String(e.message || e), ok: false }] }; }
    if (es) es.rows.forEach(function (x) { t('ENGINE: ' + x.test, x.ok, x.note); });
    if (console.table) console.table(rows);
    return { ok: ok, version: V, rows: rows };
  }

  /* ═══ КАРТКА KEEPER на сторінці «Моделі»: ключі й вибір моделей в одному місці ═══ */
  var kpMsg = '', kpWipe = false, kpWipeT = false;
  function renderKeeper() {
    var tab = $('tab-settings'); if (!tab) return;
    var host = $('sxkeeper-host');
    if (!host) {
      host = document.createElement('section'); host.id = 'sxkeeper-host';
      var first = null;
      for (var i = 0; i < tab.children.length; i++) { var ch = tab.children[i]; if (!/(^|\s)c(\s|$)/.test(ch.className || '')) { first = ch; break; } }
      tab.insertBefore(host, first);
    }
    var openD = {}; Array.prototype.forEach.call(host.querySelectorAll('details[data-k]'), function (d) { openD[d.getAttribute('data-k')] = d.open; });
    var h = window.LLMHub, m = KEEPER.mode(), lg = KEEPER.legacy(), pr = h ? (h.primary() || '') : '';
    var st = h ? h.state() : {}, defs = (h && h.PROV_DEFS) || [], rt = h ? h.runtime() : {};
    var srvP = (m === 'server' && srvCache) ? srvCache.providers : null;
    var rows = defs.slice().sort(function (a, b) { return ((st[b.id] || {}).on ? 1 : 0) - ((st[a.id] || {}).on ? 1 : 0); }).map(function (p) {
      var c = st[p.id] || {}, local = !!(p.local || (p.noKey && !p.__proxied)), tier = KEEPER.classify(p.id, c.model);
      var keyCell = local ? bi('не потрібен (локально)', 'not needed (local)')
        : m === 'server' ? (srvP ? (srvP[p.id] ? '✓ ' + bi('на сервері', 'on server') : '✕ ' + bi('нема на сервері', 'not on server')) : bi('на сервері', 'on server'))
        : (c.key ? '● ' + bi('у памʼяті вкладки', 'in tab memory') + (lg.indexOf(p.id) >= 0 ? bi(' + на диску (стара збірка)', ' + on disk (old build)') : '') : '○ ' + bi('нема', 'none'));
      var act = (local || m === 'server') ? '' :
        '<input type="password" autocomplete="off" spellcheck="false" data-kpk="' + p.id + '" placeholder="' + esc(c.key ? bi('замінити ключ', 'replace key') : (p.hint || bi('вставити ключ', 'paste key'))) + '">' +
        '<button type="button" data-kp="save" data-id="' + p.id + '">' + bi('В сесію', 'To session') + '</button>' +
        (c.key ? '<button type="button" data-kp="clear" data-id="' + p.id + '">' + bi('Прибрати', 'Remove') + '</button>' : '');
      var models = (p.models || []).map(function (x) { return '<option' + (x === c.model ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('');
      return '<tr><td><label><input type="checkbox" data-kpe="' + p.id + '"' + (c.on ? ' checked' : '') + '> ' + esc(p.name || p.id) + '</label>' + (p.id === pr ? ' <span class="sxe-tier standard">' + bi('основний', 'primary') + '</span>' : '') + '</td>' +
        '<td>' + keyCell + '</td>' +
        '<td>' + (models ? '<select data-kpm="' + p.id + '">' + models + '</select>' : esc(c.model || '—')) + ' <span class="sxe-tier ' + esc(tier) + '">' + esc(tier) + '</span></td>' +
        '<td>' + esc((rt[p.id] || {}).status || '—') + (c.on && p.id !== pr ? ' <button type="button" data-kp="primary" data-id="' + p.id + '">' + bi('Основний', 'Primary') + '</button>' : '') + '</td>' +
        '<td class="sxk-act">' + act + (c.on ? '<button type="button" data-kp="test" data-id="' + p.id + '">' + bi('Перевірити', 'Test') + '</button>' : '') + '</td></tr>';
    }).join('');
    var au = KEEPER.audit(), r = KEEPER.route((typeof activeRole !== 'undefined' && activeRole && activeRole.id) || 'core');
    var gw = ''; try { gw = sessionStorage.getItem('synthes_gw_key') ? '●' : ''; } catch (e) {}
    host.innerHTML = '<h4>⌬ KEEPER · ' + bi('КЛЮЧІ Й ВИБІР МОДЕЛЕЙ', 'KEYS & MODEL CHOICE') + ' <small>CORE</small></h4>' +
      '<p class="sxc-note">' + bi('Одна точка керування: ключі, увімкнення провайдерів, моделі, основний, склад амплуа й маршрут відповіді. Решта модулів лише питає KEEPER. Значення ключів ніде не показуються.',
        'One control point: keys, provider switches, models, primary, persona teams and answer route. Other modules only ask KEEPER. Key values are never shown.') + '</p>' +
      '<div class="sxk-mode ' + m + '"><b>' + (m === 'server' ? bi('СЕРВЕР', 'SERVER') : bi('СЕСІЯ', 'SESSION')) + '</b> · ' +
        (m === 'server' ? bi('ключі живуть у секретах Worker ', 'keys live in Worker secrets ') + esc(KEEPER.serverBase()) + bi('. Браузер їх не отримує.', '. The browser never gets them.')
                        : bi('ключі лише в памʼяті цієї вкладки, на диск не пишуться; після перезавантаження їх треба ввести знову. Для постійної роботи — сервер ключів (нижче).', 'keys live only in this tab’s memory and are never written to disk; after a reload enter them again. For permanent use — a key server (below).')) + '</div>' +
      (lg.length ? '<div class="sxk-warn">⚠ ' + bi('У localStorage ще лежать ключі старої збірки: ', 'Old-build keys are still in localStorage: ') + '<b>' + esc(lg.join(', ')) + '</b>. ' +
        bi('Зараз вони працюють із памʼяті. Стерти з диска — незворотно: після перезавантаження їх треба буде ввести знову або підключити сервер.', 'They work from memory now. Erasing from disk is irreversible: after a reload you will need to enter them again or connect a server.') +
        (kpWipe ? '<div class="sxc-row"><button type="button" data-kp="wipe2" class="danger">' + bi('Так, стерти ключі з диска', 'Yes, erase keys from disk') + '</button><button type="button" data-kp="wipe0">' + bi('Скасувати', 'Cancel') + '</button></div>'
                : '<div class="sxc-row"><button type="button" data-kp="wipe">' + bi('Стерти з диска…', 'Erase from disk…') + '</button></div>') + '</div>' : '') +
      (kpMsg ? '<div class="sxk-msg">' + esc(kpMsg) + '</div>' : '') +
      '<div class="sxe-wrap"><table class="sxe-tbl"><thead><tr><th>' + bi('Провайдер', 'Provider') + '</th><th>' + bi('Ключ', 'Key') + '</th><th>' + bi('Модель · клас', 'Model · class') + '</th><th>' + bi('Стан', 'State') + '</th><th>' + bi('Дія', 'Action') + '</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      (m === 'server' ? (function () {
        var tl = (srvCache && srvCache.tools) || null, tt = KEEPER.toolTokens();
        function yn(x) { return tl ? (tl[x] ? '✓' : '✕') : '?'; }
        return '<div class="sxk-mode server"><b>' + bi('ІНТЕГРАЦІЇ', 'INTEGRATIONS') + '</b> · ' + bi('на сервері: ', 'on server: ') + 'Telegram ' + yn('telegram') + ' · GitHub ' + yn('github') + ' · ' + bi('міст ПК ', 'PC bridge ') + yn('pcbridge') +
          bi('. Виклики йдуть через Worker, токени браузеру не потрібні.', '. Calls go through the Worker; the browser needs no tokens.') + '</div>' +
          (tt.length ? '<div class="sxk-warn">⚠ ' + bi('На диску ще лежать токени інтеграцій: ', 'Integration tokens still on disk: ') + '<b>' + esc(tt.map(function (x) { return x.key + (x.items.length ? ' (' + x.items.join(', ') + ')' : ''); }).join('; ')) + '</b>. ' +
            bi('Перевір, що на сервері стоїть ✓, і стирай. Незворотно.', 'Check the server shows ✓, then erase. Irreversible.') +
            (kpWipeT ? '<div class="sxc-row"><button type="button" data-kp="wipet2" class="danger">' + bi('Так, стерти токени інтеграцій', 'Yes, erase integration tokens') + '</button><button type="button" data-kp="wipet0">' + bi('Скасувати', 'Cancel') + '</button></div>'
                     : '<div class="sxc-row"><button type="button" data-kp="wipet">' + bi('Стерти токени з диска…', 'Erase tokens from disk…') + '</button></div>') + '</div>' : '');
      })() : '') +
      '<div class="sxk-route">' + bi('Маршрут зараз: основний ', 'Route now: primary ') + '<b>' + esc(r.primary || '—') + '</b> · ' + bi('ланцюг ', 'chain ') + esc(r.chain.join(' → ') || '—') + ' · ' + bi('склад амплуа: ', 'persona team: ') + esc(r.team.join(' | ') || '—') + '</div>' +
      '<details data-k="srv"' + (openD.srv || m === 'server' ? ' open' : '') + '><summary>' + bi('Сервер ключів (рекомендовано для постійної роботи)', 'Key server (recommended for permanent use)') + '</summary>' +
        '<label class="sxk-l">' + bi('Адреса Worker', 'Worker URL') + '<input type="url" data-kps="url" placeholder="https://keeper-gateway.<you>.workers.dev" value="' + esc(KEEPER.savedServer() || KEEPER.serverBase()) + '"></label>' +
        '<div class="sxc-row"><button type="button" data-kp="server">' + bi('Зберегти адресу й перезавантажити', 'Save URL and reload') + '</button>' + (KEEPER.savedServer() ? '<button type="button" data-kp="server0">' + bi('Вимкнути сервер', 'Turn server off') + '</button>' : '') + '</div>' +
        '<label class="sxk-l">' + bi('Ключ доступу до сервера (GATEWAY_KEY) — лише до закриття вкладки', 'Server access key (GATEWAY_KEY) — until the tab closes') + ' ' + gw + '<input type="password" autocomplete="off" data-kps="gw" placeholder="' + bi('або увійди в акаунт Supabase', 'or sign in to your Supabase account') + '"></label>' +
        '<div class="sxc-row"><button type="button" data-kp="gw">' + bi('Застосувати', 'Apply') + '</button></div>' +
        '<ol class="sxk-steps"><li>' + bi('Задеплой Worker <code>keeper-gateway</code>: <code>npx wrangler deploy</code>.', 'Deploy the <code>keeper-gateway</code> Worker: <code>npx wrangler deploy</code>.') + '</li>' +
        '<li>' + bi('Ключі провайдерів — тільки секретами Worker: <code>npx wrangler secret put OPENAI_API_KEY</code> (так само ANTHROPIC_API_KEY, GEMINI_API_KEY, GROQ_API_KEY…). У браузер їх не вводь.', 'Provider keys only as Worker secrets: <code>npx wrangler secret put OPENAI_API_KEY</code> (likewise ANTHROPIC_API_KEY, GEMINI_API_KEY, GROQ_API_KEY…). Never type them into the browser.') + '</li>' +
        '<li>' + bi('Так само секретами: <code>SESSION_SECRET</code> і <code>GATEWAY_KEY</code>. В <code>wrangler.toml</code> — <code>ALLOWED_ORIGINS</code> з адресою застосунку.', 'Same way as secrets: <code>SESSION_SECRET</code> and <code>GATEWAY_KEY</code>. In <code>wrangler.toml</code> set <code>ALLOWED_ORIGINS</code> to the app address.') + '</li>' +
        '<li>' + bi('Тут: адреса Worker → «Зберегти» → після перезавантаження ввести GATEWAY_KEY (раз на сесію) або увійти в акаунт.', 'Here: Worker URL → «Save» → after reload enter GATEWAY_KEY (once per session) or sign in.') + '</li>' +
        '<li>' + bi('Ротація ключа — знову <code>wrangler secret put</code>; застосунок міняти не треба.', 'Key rotation — run <code>wrangler secret put</code> again; the app needs no change.') + '</li></ol></details>' +
      '<details data-k="audit"' + (openD.audit ? ' open' : '') + '><summary>' + bi('Аудит сховищ браузера: ', 'Browser storage audit: ') + (au.filter(function (x) { return x.risk === 'high'; }).length ? '⚠ ' + au.filter(function (x) { return x.risk === 'high'; }).length : '✓') + '</summary>' +
        (au.length ? '<div class="sxc-arch">' + au.map(function (x) { return '<div><time>' + esc(x.store) + '</time><b>' + esc(x.key) + '</b><span>' + esc(x.what) + (x.items.length ? ': ' + esc(x.items.join(', ')) : '') + (x.risk === 'high' ? ' ⚠' : '') + '</span></div>'; }).join('') + '</div>'
                   : '<small>' + bi('Ключів і токенів у сховищах браузера не знайдено.', 'No keys or tokens found in browser storage.') + '</small>') +
        '<small>' + bi('Показуються лише назви записів, не значення.', 'Only record names are shown, never values.') + '</small></details>';
  }
  var srvCache = null;
  function refreshServer() { if (KEEPER.mode() !== 'server') return; KEEPER.serverStatus(true).then(function (s) { srvCache = s; renderKeeper(); }); }
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest && e.target.closest('[data-kp]'); if (!b) return;
    var a = b.getAttribute('data-kp'), id = b.getAttribute('data-id'), host = $('sxkeeper-host');
    function inp(sel) { return host ? host.querySelector(sel) : null; }
    if (a === 'save') { var i = inp('[data-kpk="' + id + '"]'), v = i ? i.value : ''; if (i) i.value = ''; var r = KEEPER.setKey(id, v);
      kpMsg = r.ok ? (v ? bi('Ключ ', 'Key ') + id + bi(' — у памʼяті вкладки. На диск не записано.', ' — in tab memory. Nothing written to disk.') : '') : bi('Не збережено: ', 'Not saved: ') + r.reason; }
    else if (a === 'clear') { KEEPER.setKey(id, ''); kpMsg = bi('Ключ ', 'Key ') + id + bi(' прибрано з памʼяті.', ' removed from memory.'); }
    else if (a === 'primary') { KEEPER.setPrimary(id); kpMsg = ''; }
    else if (a === 'test') { kpMsg = bi('Перевіряю ', 'Testing ') + id + '…'; KEEPER.test(id).then(function () { kpMsg = id + ': ' + (((window.LLMHub && LLMHub.runtime()[id]) || {}).status || '—'); renderKeeper(); }, function () { renderKeeper(); }); }
    else if (a === 'wipe') { kpWipe = true; }
    else if (a === 'wipe0') { kpWipe = false; }
    else if (a === 'wipet') { kpWipeT = true; }
    else if (a === 'wipet0') { kpWipeT = false; }
    else if (a === 'wipet2') { kpWipeT = false;   /* 0.0.6 */
      (window.SXG ? SXG(bi('стерти токени інтеграцій', 'erase integration tokens')) : Promise.resolve(true)).then(function (o) {
        if (!o) { kpMsg = bi('Скасовано: потрібен графічний ключ.', 'Cancelled: the pattern key is required.'); renderKeeper(); return; }
        var nt = KEEPER.wipeTokens(); kpMsg = nt >= 0 ? bi('Стерто токенів інтеграцій: ', 'Integration tokens erased: ') + nt : bi('Лише в режимі сервера.', 'Server mode only.'); renderKeeper();
      }); }
    else if (a === 'wipe2') { kpWipe = false;   /* 0.0.6: ключ оператора перед стиранням з диска */
      (window.SXG ? SXG(bi('стерти ключі з диска', 'erase keys from disk')) : Promise.resolve(true)).then(function (o) {
        if (!o) { kpMsg = bi('Скасовано: потрібен графічний ключ.', 'Cancelled: the pattern key is required.'); renderKeeper(); return; }
        var n = KEEPER.wipeLegacy(); kpMsg = bi('Стерто з диска ключів: ', 'Keys erased from disk: ') + n + bi('. У памʼяті вони лишаються до перезавантаження.', '. They stay in memory until reload.'); renderKeeper();
      }); }
    else if (a === 'server' || a === 'server0') { var u = a === 'server0' ? '' : ((inp('[data-kps="url"]') || {}).value || ''); var s2 = KEEPER.setServer(u);
      if (!s2.ok) kpMsg = bi('Адреса не прийнята: потрібен https://… (або http://localhost для розробки).', 'URL rejected: https://… required (or http://localhost for development).');
      else { kpMsg = bi('Збережено. Перезавантажую…', 'Saved. Reloading…'); renderKeeper(); setTimeout(function () { try { location.reload(); } catch (_) {} }, 400); return; } }
    else if (a === 'gw') { var g = inp('[data-kps="gw"]'), gv = g ? g.value.trim() : ''; if (g) g.value = '';
      try { if (gv) sessionStorage.setItem('synthes_gw_key', gv); else sessionStorage.removeItem('synthes_gw_key'); } catch (_) {}
      kpMsg = gv ? bi('Ключ доступу — у sessionStorage цієї вкладки (зникне при закритті).', 'Access key — in this tab’s sessionStorage (gone when it closes).') : bi('Ключ доступу прибрано.', 'Access key removed.'); refreshServer(); }
    renderKeeper();
  });
  document.addEventListener('change', function (e) {
    var t = e.target; if (!t || !t.getAttribute) return;
    var en = t.getAttribute('data-kpe'); if (en) { KEEPER.enable(en, t.checked); kpMsg = ''; renderKeeper(); return; }
    var mo = t.getAttribute('data-kpm'); if (mo) { KEEPER.setModel(mo, t.value); renderKeeper(); }
  });

  /* стара панель «SYNTHES CORE · CONTROL LAYER» показує живий стан замість статичного тексту */
  function renderDash() {
    var cards = document.querySelectorAll('#view-core-dashboard .sx-core-card'); if (!cards.length) return;
    var map = {
      '01': function () { var lg = KEEPER.legacy(); return { cls: lg.length ? 'partial' : 'active', st: lg.length ? bi('КЛЮЧІ НА ДИСКУ', 'KEYS ON DISK') : bi('ПІДКЛЮЧЕНО', 'CONNECTED'),
        p: bi('Ключі, провайдери, моделі, склад амплуа й маршрут — в одному модулі KEEPER. Режим: ', 'Keys, providers, models, persona teams and route — one KEEPER module. Mode: ') + (KEEPER.mode() === 'server' ? bi('сервер (ключі на Worker)', 'server (keys on Worker)') : bi('сесія (ключі лише в памʼяті вкладки)', 'session (keys in tab memory only)')) + (lg.length ? bi('. На диску ще: ', '. Still on disk: ') + lg.join(', ') : '') + '.' }; },
      '02': function () { var c = TRANSCODER.cfg(); return { cls: c.on ? 'active' : 'plan', st: c.on ? bi('ПІДКЛЮЧЕНО', 'CONNECTED') : bi('ВИМКНЕНО', 'OFF'),
        p: bi('Стиснення контексту без LLM: історія понад ', 'Context compression without an LLM: history over ') + c.budget + bi(' токенів згортається у виклад, останні 4 репліки — дослівно, ключі приховуються.', ' tokens folds into a summary, the last 4 turns go verbatim, keys are hidden.') }; },
      '04': function () { var m = MEMORY.status(); return { cls: m.mem7 ? 'active' : 'plan', st: m.mem7 ? bi('ПІДКЛЮЧЕНО', 'CONNECTED') : bi('НЕМАЄ MEM7', 'NO MEM7'),
        p: bi('CORE · MEMORY: MEM7 (', 'CORE · MEMORY: MEM7 (') + (m.mem7 ? m.mem7.total : 0) + bi(' записів), вектори SXEMB, консолідація, інспектор, сон DreamLayer, синхронізація.', ' records), SXEMB vectors, consolidation, inspector, DreamLayer sleep, sync.') }; }
    };
    Array.prototype.forEach.call(cards, function (card) {
      var b = card.querySelector('b'), k = b ? (b.textContent || '').slice(0, 2) : '', f = map[k]; if (!f) return;
      var d = f(), s = card.querySelector('.sx-core-state'), p = card.querySelector('p');
      if (s) { s.className = 'sx-core-state sx-state-' + d.cls; s.textContent = d.st; }
      if (p) p.textContent = d.p;
      var foot = card.querySelector('.sx-core-footnote'); if (foot && k === '02') foot.remove();
    });
    var ver = document.querySelector('#view-core-dashboard .sx-core-version'); if (ver) ver.textContent = 'CORE ' + V;
  }

  var api = { V: V, MEMORY: MEMORY, DREAM: DREAM, ARCHIVE: ARCHIVE, CREDO: CREDO, KEEPER: KEEPER, TRANSCODER: TRANSCODER, ADAPTER: ADAPTER,
              status: status, learning: learning, render: render, renderKeeper: renderKeeper, renderDash: renderDash, selftest: selftest, modules: function () { return MODS.map(function (m) { return m.n; }); } };
  window.CORE = api;

  function start() {
    ARCHIVE.syncDream(); setInterval(function () { ARCHIVE.syncDream(); }, 60000);
    var tab = $('tab-subject');
    if (tab && window.MutationObserver) new MutationObserver(function () { if (!tab.hidden) render(); }).observe(tab, { attributes: true, attributeFilter: ['hidden'] });
    var mt = $('tab-settings');
    if (mt && window.MutationObserver) new MutationObserver(function () { if (!mt.hidden) { renderKeeper(); refreshServer(); } }).observe(mt, { attributes: true, attributeFilter: ['hidden'] });
    var dv = $('view-core-dashboard');
    if (dv && window.MutationObserver) new MutationObserver(function () { if (!dv.hidden) renderDash(); }).observe(dv, { attributes: true, attributeFilter: ['hidden'] });
    render(); renderKeeper(); renderDash(); refreshServer();
    var lgN = KEEPER.legacy().length;
    if (lgN) console.warn('[KEEPER] у localStorage ще лежать ключі старої збірки (' + lgN + '). Стерти: Моделі → KEEPER → «Стерти з диска».');
    console.log('[CORE ' + V + '] Unvirtuall · SYNTHES CORE: ' + api.modules().join(' · ') + ' · Credo ' + (CREDO.sealOk() ? '✓' : '✕'));
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true }); else start();
})();
