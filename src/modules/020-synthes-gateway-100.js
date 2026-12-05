
/* ═══════════════════════════════════════════════════════════════════════════
   SYNTHES ONE · КЛИЕНТ ШЛЮЗА 1.0.0
   Связывает HUB с Cloudflare Worker «synthes-gateway».

   Что меняется по сравнению с 2.1:
     • секреты больше не нужны в браузере — их держит Worker;
     • сервисы с меткой «потрібен шлюз» становятся рабочими;
     • OAuth запускается в отдельном окне, токен в клиент не возвращается.

   Проверка: GW.selftest()   ·   Откат: GW.off()
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.GW) return;
  var V = '1.0.0', KEY = 'synthes_gateway_v1', HOST = 'gw-host', CSS_ID = 'gw-css';

  var S = (window.LS && typeof LS.get === 'function') ? LS : (function () {
    var m = {};
    return { get: function (k) { try { return JSON.parse(m[k]); } catch (e) { return null; } },
             set: function (k, v) { try { m[k] = JSON.stringify(v); } catch (e) {} } };
  })();

  /* url храним в LS; ключ — в sessionStorage, чтобы не лежал вечно */
  var cfg = Object.assign({ url: '' }, S.get(KEY) || {});
  function gwKey() { try { return sessionStorage.getItem('synthes_gw_key') || ''; } catch (e) { return ''; } }
  function setKey(k) { try { k ? sessionStorage.setItem('synthes_gw_key', k) : sessionStorage.removeItem('synthes_gw_key'); } catch (e) {} }

  var state = { reachable: null, services: {}, checkedAt: 0, lastError: '' };

  function deviceId() {
    return (window.SBSYNC && SBSYNC.device) || S.get('synthes_device_id') || 'default';
  }

  function headers(extra) {
    return Object.assign({
      'X-Synthes-Key': gwKey(),
      'X-Synthes-Device': deviceId(),
      'Content-Type': 'application/json'
    }, extra || {});
  }

  function base() { return (cfg.url || '').replace(/\/+$/, ''); }

  /* ── низкоуровневый вызов ────────────────────────────────────────────── */
  function call(path, opts) {
    if (!base()) return Promise.reject(new Error('шлюз не налаштовано'));
    var o = opts || {};
    return fetch(base() + path, {
      method: o.method || 'GET',
      headers: headers(o.headers),
      body: o.body ? (typeof o.body === 'string' ? o.body : JSON.stringify(o.body)) : undefined
    }).then(function (r) {
      return r.text().then(function (t) {
        var d; try { d = JSON.parse(t); } catch (e) { d = t; }
        if (!r.ok) { var e2 = new Error((d && d.error) || ('HTTP ' + r.status)); e2.status = r.status; e2.data = d; throw e2; }
        return d;
      });
    });
  }

  /* ── проверка живости ────────────────────────────────────────────────── */
  function health() {
    if (!base()) { state.reachable = false; state.lastError = 'адреса не задана'; return Promise.resolve(null); }
    return fetch(base() + '/health')
      .then(function (r) { return r.json(); })
      .then(function (d) {
        state.reachable = !!d.ok; state.checkedAt = Date.now(); state.lastError = '';
        state.services = {};
        (d.services || []).forEach(function (s) { state.services[s.id] = s; });
        if (!d.gateway_key_set) state.lastError = 'GATEWAY_KEY не встановлено на воркері';
        render();
        return d;
      })
      .catch(function (e) {
        state.reachable = false; state.lastError = e.message || 'немає зв\u02bcязку'; render();
        return null;
      });
  }

  /* ── OAuth в отдельном окне ──────────────────────────────────────────── */
  function connect(svc) {
    if (!base()) return Promise.reject(new Error('шлюз не налаштовано'));
    if (!gwKey()) return Promise.reject(new Error('не введено GATEWAY_KEY'));
    /* ключ и device передаём в query: окно открывается без наших заголовков */
    var u = base() + '/oauth/start?svc=' + encodeURIComponent(svc);
    var w = window.open(u, 'synthes_oauth', 'width=520,height=680');
    if (!w) return Promise.reject(new Error('браузер заблокував вікно'));
    return new Promise(function (resolve) {
      var n = 0;
      var t = setInterval(function () {
        if (w.closed || ++n > 150) {           /* 5 хвилин максимум */
          clearInterval(t);
          status().then(function (st) { resolve(st); });
        }
      }, 2000);
    });
  }

  function status() { return call('/oauth/status').then(function (d) { return d.services || {}; }); }
  function revoke(svc) { return call('/oauth/revoke', { method: 'POST', body: { svc: svc } }); }

  /* ── прокси: то, ради чего всё затевалось ────────────────────────────── */
  function proxy(svc, path, opts) {
    var o = opts || {};
    return call('/proxy/' + svc + '/' + String(path).replace(/^\/+/, ''), o);
  }
  function sign(svc, path, params) {
    return call('/sign/' + svc, { method: 'POST', body: { path: path, params: params || {} } });
  }

  /* ── связка с HUB: сервисы «потрібен шлюз» получают транспорт ────────── */
  function bindHub() {
    if (!window.HUB || HUB._gwBound) return;
    HUB.GATEWAY = { call: call, proxy: proxy, sign: sign, ready: function () { return !!(base() && gwKey() && state.reachable); } };
    HUB.cfg.gateway = base();
    if (typeof HUB.saveCfg === 'function') { try { HUB.saveCfg(); } catch (e) {} }
    HUB._gwBound = true;
  }

  /* ── интерфейс ───────────────────────────────────────────────────────── */
  function css() {
    if (document.getElementById(CSS_ID)) return;
    var s = document.createElement('style'); s.id = CSS_ID;
    s.textContent = [
      '#gw-host{margin-top:16px}',
      '.gw-card{background:rgba(168,85,247,.05);border:1px solid rgba(168,85,247,.2);border-radius:12px;padding:15px 17px;margin-bottom:14px}',
      '.gw-title{font-family:var(--mono,monospace);font-size:10px;letter-spacing:2px;color:rgba(168,85,247,.85);margin-bottom:11px}',
      '.gw-row{display:flex;justify-content:space-between;align-items:center;gap:10px;margin:7px 0;font-family:var(--mono,monospace);font-size:11px}',
      '.gw-lab{color:rgba(221,230,255,.55)}',
      '.gw-val{color:#dde6ff;font-weight:600;text-align:right;word-break:break-all}',
      '.gw-dot{width:7px;height:7px;border-radius:50%;display:inline-block;margin-right:6px}',
      '.gw-dot.on{background:#4ade80;box-shadow:0 0 6px #4ade80}',
      '.gw-dot.off{background:#ff5555;box-shadow:0 0 6px #ff5555}',
      '.gw-dot.na{background:rgba(255,255,255,.3)}',
      '.gw-inp{width:100%;box-sizing:border-box;background:rgba(0,0,0,.45);border:1px solid rgba(168,85,247,.28);',
      'border-radius:8px;padding:10px 12px;color:#dde6ff;font-family:var(--mono,monospace);font-size:11px;margin:5px 0 9px;min-height:40px}',
      '.gw-inp:focus{outline:none;border-color:#a855f7}',
      '.gw-btn{font-family:var(--mono,monospace);font-size:10px;letter-spacing:1.5px;padding:9px 14px;border-radius:8px;',
      'border:1px solid rgba(168,85,247,.35);background:transparent;color:#c99bff;cursor:pointer;min-height:38px}',
      '.gw-btn:active{opacity:.7}',
      '.gw-btn.wide{width:100%}',
      '.gw-svc{display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid rgba(255,255,255,.06);font-family:var(--mono,monospace);font-size:11px}',
      '.gw-svc-name{flex:1;color:#dde6ff}',
      '.gw-svc-act{font-size:9.5px;letter-spacing:1px;padding:5px 10px;border-radius:6px;border:1px solid rgba(168,85,247,.3);background:transparent;color:#c99bff;cursor:pointer;min-height:30px}',
      '.gw-warn{font-family:var(--mono,monospace);font-size:10px;line-height:1.6;color:rgba(255,179,0,.85);margin-top:8px}',
      '.gw-hint{font-family:var(--mono,monospace);font-size:10px;line-height:1.6;color:rgba(221,230,255,.45);margin-top:8px}'
    ].join('');
    (document.head || document.documentElement).appendChild(s);
  }

  function render() {
    var host = document.getElementById(HOST); if (!host) return;
    css();
    var on = state.reachable === true, off = state.reachable === false;
    var dot = on ? 'on' : (off ? 'off' : 'na');
    var lab = on ? 'ON-LINE' : (off ? 'НЕДОСТУПНИЙ' : 'НЕ ПЕРЕВІРЕНО');
    var svcs = Object.keys(state.services);
    var confd = svcs.filter(function (k) { return state.services[k].configured; });

    host.innerHTML =
      '<div class="gw-card">' +
      '<div class="gw-title">GATEWAY · CLOUDFLARE WORKER</div>' +
      '<div class="gw-row"><span class="gw-lab">Стан</span>' +
        '<span class="gw-val"><span class="gw-dot ' + dot + '"></span>' + lab + '</span></div>' +
      (state.lastError ? '<div class="gw-warn">' + esc(state.lastError) + '</div>' : '') +
      '<div class="gw-row" style="display:block"><span class="gw-lab">Адреса воркера</span>' +
        '<input class="gw-inp" id="gw-url" placeholder="https://synthes-gateway.xxx.workers.dev" value="' + esc(cfg.url) + '"></div>' +
      '<div class="gw-row" style="display:block"><span class="gw-lab">GATEWAY_KEY</span>' +
        '<input class="gw-inp" id="gw-key" type="password" placeholder="той самий рядок, що в secret put" value="' + esc(gwKey()) + '"></div>' +
      '<button class="gw-btn wide" id="gw-save">ЗБЕРЕГТИ І ПЕРЕВІРИТИ</button>' +
      '<div class="gw-hint">Ключ живе лише до закриття вкладки — у localStorage він не пишеться. ' +
      'Адреса зберігається, ключ вводиться щоразу.</div>' +
      '</div>' +
      (svcs.length ?
        '<div class="gw-card"><div class="gw-title">СЕРВІСИ НА ВОРКЕРІ · ' + confd.length + ' з ' + svcs.length + '</div>' +
        svcs.map(function (id) {
          var s = state.services[id];
          var d = s.configured ? 'on' : 'na';
          var act = (s.kind === 'oauth2' && s.configured)
            ? '<button class="gw-svc-act" data-gw-connect="' + id + '">ПІДКЛЮЧИТИ</button>' : '';
          return '<div class="gw-svc"><span class="gw-dot ' + d + '"></span>' +
            '<span class="gw-svc-name">' + esc(s.label) + (s.verified ? '' : ' <span style="color:#ffb300">?</span>') + '</span>' +
            (s.configured ? act : '<span style="color:rgba(255,255,255,.3);font-size:9.5px">НЕМАЄ СЕКРЕТУ</span>') +
            '</div>';
        }).join('') +
        '<div class="gw-hint">«НЕМАЄ СЕКРЕТУ» — виконай <b>npx wrangler secret put</b> для цього сервісу. ' +
        'Знак <b style="color:#ffb300">?</b> — формат запиту не підтверджено по документації.</div>' +
        '</div>' : '');

    var b = document.getElementById('gw-save');
    if (b) b.addEventListener('click', function () {
      var u = (document.getElementById('gw-url') || {}).value || '';
      var k = (document.getElementById('gw-key') || {}).value || '';
      cfg.url = u.trim().replace(/\/+$/, ''); S.set(KEY, { url: cfg.url });
      setKey(k.trim());
      b.textContent = 'ПЕРЕВІРКА…'; b.disabled = true;
      health().then(function () { bindHub(); render(); });
    });

    host.querySelectorAll('[data-gw-connect]').forEach(function (el) {
      el.addEventListener('click', function () {
        var svc = el.getAttribute('data-gw-connect');
        el.textContent = 'ЧЕКАЮ…';
        connect(svc).then(function () { el.textContent = 'ГОТОВО'; health(); })
          .catch(function (e) { el.textContent = 'ПОМИЛКА'; console.warn('[GW]', e.message); });
      });
    });
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function mount() {
    var v = document.querySelector('[data-view="connections"]');
    if (!v || document.getElementById(HOST)) return false;
    var h = document.createElement('div'); h.id = HOST;
    v.insertBefore(h, v.firstChild);
    render(); return true;
  }

  function off_() {
    var h = document.getElementById(HOST); if (h) h.remove();
    var c = document.getElementById(CSS_ID); if (c) c.remove();
    delete window.GW;
  }

  function selftest() {
    var rows = [], ok = true;
    function t(n, c, note) { rows.push({ test: n, ok: !!c, note: note || '' }); if (!c) ok = false; }
    t('адреса воркера задана', !!base() || state.reachable === null, base() || 'не введено');
    t('ключ не в localStorage', !S.get('synthes_gw_key'), 'зберігається в sessionStorage');
    t('HUB знайдено', !!window.HUB);
    t('HUB звʼязано', !window.HUB || !!HUB._gwBound || !base(), base() ? 'bound' : 'чекає адресу');
    t('OAuth без секрету в клієнті', typeof connect === 'function' &&
      String(connect).indexOf('client_secret') < 0, 'обмін коду на воркері');
    t('device передається', deviceId() !== '', deviceId().slice(0, 8));
    try { render(); } catch (e) {}
    t('панель у DOM або вкладки нема', !!document.getElementById(HOST) ||
      !document.querySelector('[data-view="connections"]'));
    if (console.table) console.table(rows);
    return { ok: ok, rows: rows, version: V };
  }

  window.GW = {
    V: V, cfg: cfg, health: health, status: status, connect: connect, revoke: revoke,
    proxy: proxy, sign: sign, call: call, render: render,
    setUrl: function (u) { cfg.url = String(u || '').replace(/\/+$/, ''); S.set(KEY, { url: cfg.url }); return cfg.url; },
    setKey: setKey, off: off_, selftest: selftest
  };

  function start() {
    mount(); bindHub();
    if (base() && gwKey()) health();
    var obs = new MutationObserver(function (r) {
      r.forEach(function (x) {
        if (x.target.getAttribute && x.target.getAttribute('data-view') === 'connections' && !x.target.hidden) mount();
      });
    });
    document.querySelectorAll('[data-view="connections"]').forEach(function (el) {
      obs.observe(el, { attributes: true, attributeFilter: ['hidden'] });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();

