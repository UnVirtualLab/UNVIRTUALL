
/* ═══════════════════════════════════════════════════════════════════════════
   SX OUTCOMES v1 — контур исходов поверх SYNTHES ONE 2.0
   Аддитивный слой. Точку входа чата (sendMsg) не трогает.
   Что делает:
     1. пишет исход каждого обращения к модели в sx_outcomes_v1
        {класс задачи, роль, провайдер/модель, мс, фолбэк, статус, токены, цена}
     2. привязывает оценку человека (событие sintez:rating) к последнему исходу
     3. считает предпочтения по паре «класс × маршрут» с затуханием по времени
     4. разворачивает DREAMLAYER: он читает исходы, а не ленту чата
   Откат: SXOUT.off()   ·   Проверка: SXOUT.selftest()
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var V = '1.0.0', KEY = 'sx_outcomes_v1', MAX = 1000;

  var cfg = {
    halfLifeDays: 14,      /* период полураспада веса исхода */
    timeUsdPerSec: 0.002,  /* цена ожидания: время переводится в деньги */
    minN: 10,              /* порог доверия — ниже маршрут считается непроверенным */
    commitMs: 2000,        /* сколько ждать токенов после ответа */
    dreamMinN: 5,          /* меньше исходов — DREAMLAYER работает по-старому */
    dreamEveryMin: 15
  };

  /* ── хранилище: LS ядра, иначе память ─────────────────────────────────── */
  var S = (window.LS && typeof LS.get === 'function') ? LS : (function () {
    var m = {};
    return {
      get: function (k) { try { return JSON.parse(m[k]); } catch (e) { return null; } },
      set: function (k, v) { try { m[k] = JSON.stringify(v); } catch (e) {} },
      persistent: function () { return false; }
    };
  })();

  function now() { return Date.now(); }
  function uid() { return now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function load() { var a = S.get(KEY); return Array.isArray(a) ? a : []; }
  function save(a) { if (a.length > MAX) a = a.slice(-MAX); S.set(KEY, a); return a; }
  function pushRec(r) { var a = load(); a.push(r); save(a); return r; }

  /* ── класс задачи: детерминированная эвристика ────────────────────────────
     Настоящий классификатор появится, когда локальная модель будет
     нормализовать запрос. Пока — правила по тексту последней реплики. */
  var RULES = [
    ['sql',      /(sql|supabase|postgres|pgvector|\brls\b|миграц|міграц|индекс|індекс|таблиц|схем[аыу]|select |insert |alter )/i],
    ['code',     /(код|code|функци|функці|javascript|\bjs\b|html|css|скрипт|патч|patch|debug|дебаг|ошибк|помилк|баг|\bbug\b|\bfix\b|console)/i],
    ['arch',     /(архитект|архітект|слой|шар|контракт|маршрут|routing|роутер|рефактор|платформ|модул)/i],
    ['finance',  /(бюджет|стоимост|вартіст|токен|цена|ціна|расход|витрат|тариф|\$\d)/i],
    ['research', /(найди|знайди|источник|джерел|стать|исследу|дослідж|сравни|порівня|research)/i],
    ['writing',  /(напиши текст|пост|письмо|лист|промпт|prompt|перепиши|сформулир)/i]
  ];
  function textOf(c) {
    if (typeof c === 'string') return c;
    if (Array.isArray(c)) return c.map(function (x) { return (x && (x.text || x.content)) || ''; }).join(' ');
    return '';
  }
  function classify(sys, msgs) {
    /* PATCH 2.5.1: раньше проверялось слово DREAMLAYER где угодно в промпте, а оно есть в персоне РОМБ —
       поэтому КАЖДЫЙ ход чата писался как dream: prefs() пуст, оценки пользователя не привязывались.
       Теперь — только промпт самого фонового слоя (начинается с «Ты — фоновый слой … DREAMLAYER»). */
    if (/^\s*Ты\s*[—–-]\s*фоновый слой[^\n]*DREAMLAYER/i.test(String(sys || ''))) return 'dream';
    var last = '';
    for (var i = (msgs || []).length - 1; i >= 0; i--) {
      if (msgs[i] && msgs[i].role === 'user') { last = textOf(msgs[i].content); break; }
    }
    for (var j = 0; j < RULES.length; j++) if (RULES[j][1].test(last)) return RULES[j][0];
    return 'chat';
  }
  function roleId() {
    try { return (typeof activeRole !== 'undefined' && activeRole) ? activeRole.id : ''; } catch (e) { return ''; }
  }

  /* ── очередь незакрытых исходов ───────────────────────────────────────── */
  var pend = [];
  function openRec(meta) {
    var r = {
      id: uid(), ts: now(), cls: meta.cls, role: meta.role,
      provider: meta.provider || '—', model: meta.model || '—',
      ms: meta.ms || 0, head: meta.head || null, tried: meta.tried || [],
      fallback: !!meta.fallback, status: meta.status, err: meta.err || '',
      tin: 0, tout: 0, cost: 0, est: null, verdict: 0, pct: 0
    };
    pend.push(r);
    r._t = setTimeout(function () { commit(r); }, cfg.commitMs);
    return r;
  }
  function commit(r) {
    if (r._done) return null;
    r._done = true;
    if (r._t) { clearTimeout(r._t); delete r._t; }
    var i = pend.indexOf(r); if (i >= 0) pend.splice(i, 1);
    var c = {}; for (var k in r) if (k.charAt(0) !== '_') c[k] = r[k];
    return pushRec(c);
  }
  function fill(prov, model, tin, tout, est) {
    var r = pend[0]; if (!r) return;
    r.tin = tin || 0; r.tout = tout || 0; r.est = !!est;
    if (prov) r.provider = prov;
    if (model && model !== '—') r.model = model;
    try {
      r.cost = (window.SX_TARIFF && SX_TARIFF.cost) ? SX_TARIFF.cost(r.provider, r.model, r.tin, r.tout) : 0;
    } catch (e) { r.cost = 0; }
    commit(r);
  }

  /* ── перехваты ────────────────────────────────────────────────────────── */
  function wrapStream() {
    if (!window.LLMHub || typeof LLMHub.stream !== 'function' || LLMHub.stream.__sxo) return false;
    var orig = LLMHub.stream;
    var w = function (sys, msgs, onDelta, onProvider, opts) {
      var t0 = now(), head = null, tried = [];
      try {
        head = (opts && Array.isArray(opts.chain) && opts.chain.length)
          ? opts.chain[0]
          : ((LLMHub.chain() || [])[0] || null);
      } catch (e) {}
      var cls = classify(sys, msgs), role = roleId();
      function onProv(id, p, c) { tried.push(id); if (onProvider) { try { onProvider(id, p, c); } catch (e) {} } }   /* ROUTING A: c = {provider, model} кандидата пробрасывается дальше */
      return orig(sys, msgs, onDelta, onProv, opts).then(function (res) {
        openRec({
          cls: cls, role: role, provider: res.provider, model: res.model,
          ms: now() - t0, head: head, tried: tried.slice(),
          fallback: !!(head && res.provider && res.provider !== head), status: 'ok'
        });
        return res;
      }, function (e) {
        var r = openRec({
          cls: cls, role: role, provider: tried[tried.length - 1] || head, model: '—',
          ms: now() - t0, head: head, tried: tried.slice(),
          fallback: tried.length > 1, status: 'err',
          err: String((e && e.message) || e).slice(0, 140)
        });
        commit(r);
        throw e;
      });
    };
    w.__sxo = orig;
    LLMHub.stream = w;
    return true;
  }

  function wrapUsage() {
    if (!window.SX_ID || typeof SX_ID.addUsage !== 'function' || SX_ID.addUsage.__sxo) return false;
    var orig = SX_ID.addUsage;
    var w = function (prov, model, tin, tout, est) {
      var r = orig.apply(this, arguments);
      try { fill(prov, model, tin || 0, tout || 0, !!est); } catch (e) {}
      return r;
    };
    w.__sxo = orig;
    if (orig.__nx) w.__nx = orig.__nx;   /* метка и откат SXNEXT сохраняются */
    SX_ID.addUsage = w;
    return true;
  }

  /* оценка человека привязывается к последнему неоценённому исходу */
  function onRating(e) {
    var d = (e && e.detail) || {}, a = load();
    for (var i = a.length - 1; i >= 0; i--) {
      if (a[i].cls !== 'dream' && !a[i].verdict) {
        a[i].verdict = (d.v > 0 ? 1 : -1);
        a[i].pct = (typeof d.pct === 'number' ? d.pct : 50);
        save(a); return;
      }
    }
  }

  /* ── предпочтения: класс × маршрут, с затуханием ──────────────────────── */
  function prefs(opt) {
    opt = opt || {};
    var a = load(), hl = (opt.halfLifeDays || cfg.halfLifeDays) * 864e5, t = now(), map = {};
    a.forEach(function (r) {
      if (r.cls === 'dream' && !opt.withDream) return;
      var k = r.cls + '|' + r.provider + '/' + r.model;
      var w = Math.pow(0.5, (t - r.ts) / hl);
      var m = map[k] || (map[k] = { cls: r.cls, route: r.provider + '/' + r.model, prov: r.provider, mod: r.model, n: 0, w: 0, ok: 0, fb: 0, v: 0, vw: 0, ms: 0, cost: 0, tok: 0 });
      m.n++; m.w += w;
      if (r.status === 'ok') m.ok += w;
      if (r.fallback) m.fb += w;
      m.ms += w * (r.ms || 0);
      m.cost += w * (r.cost || 0);
      m.tok += (r.tin || 0) + (r.tout || 0);
      if (r.verdict) { m.v += w * r.verdict * ((r.pct || 50) / 100); m.vw += w; }
    });
    var out = Object.keys(map).map(function (k) {
      var m = map[k];
      var okRate = m.w ? m.ok / m.w : 0;
      var fbRate = m.w ? m.fb / m.w : 0;
      var verdict = m.vw ? m.v / m.vw : 0;
      var avgMs = m.w ? m.ms / m.w : 0;
      var avgCost = m.w ? m.cost / m.w : 0;
      var quality = okRate * (1 + 0.5 * verdict) * (1 - 0.3 * fbRate);
      var price = avgCost + (avgMs / 1000) * cfg.timeUsdPerSec;
      /* неизвестная цена ≠ бесплатно: без тарифа score не считаем, иначе маршрут «за $0» обгоняет все остальные */
      var priceKnown = true;
      try { if (window.SX_TARIFF && SX_TARIFF.price(m.prov, m.mod).src === 'UNKNOWN') priceKnown = false; } catch (e) {}
      return {
        cls: m.cls, route: m.route, n: m.n,
        okRate: okRate, fbRate: fbRate, verdict: verdict,
        avgMs: Math.round(avgMs), avgCost: avgCost, tok: m.tok,
        quality: quality, priceKnown: priceKnown,
        score: priceKnown ? quality / Math.max(price, 1e-6) : null,
        trusted: m.n >= cfg.minN
      };
    });
    out.sort(function (x, y) {
      var sx = x.priceKnown ? x.score : -1, sy = y.priceKnown ? y.score : -1;
      return x.cls === y.cls ? sy - sx : (x.cls < y.cls ? -1 : 1);
    });
    return out;
  }

  function line(p) {
    return p.cls + ' · ' + p.route +
      ' · n=' + p.n + (p.trusted ? '' : '(мало)') +
      ' · ok ' + Math.round(p.okRate * 100) + '%' +
      ' · оценка ' + (p.verdict ? (p.verdict > 0 ? '+' : '') + Math.round(p.verdict * 100) + '%' : '—') +
      ' · ' + p.avgMs + 'мс · ' + (p.priceKnown ? '$' + p.avgCost.toFixed(5) : 'цена неизвестна');
  }
  function report() {
    var p = prefs();
    if (!p.length) return 'исходов ещё нет';
    if (window.console && console.table) { try { console.table(p); } catch (e) {} }
    return p.map(line).join('\n');
  }
  function toJournal() {
    var p = prefs(); if (!p.length) return false;
    if (!window.SX_JOURNAL || !SX_JOURNAL.addAuto) return false;
    SX_JOURNAL.addAuto('МАРШРУТЫ · ' + p.slice(0, 6).map(line).join(' | '));
    return true;
  }

  /* ── DREAMLAYER: разбор исходов вместо ленты чата ─────────────────────── */
  var dreamOrig = null, dreamTimer = null, dreamBusy = false;
  function dstate(t) { var e = document.getElementById('dream-state'); if (e) e.textContent = t; }

  function dreamRun() {
    var a = load();
    if (a.length < cfg.dreamMinN) {
      dstate('ИСХОДОВ ' + a.length + '/' + cfg.dreamMinN + ' — РАЗБОР ДИАЛОГА');
      return dreamOrig && dreamOrig.run ? dreamOrig.run() : null;
    }
    if (dreamBusy) return null;
    if (!window.LLMHub || !LLMHub.ready()) { dstate('НЕТ ПРОВАЙДЕРА'); return null; }
    dreamBusy = true; dstate('РАЗБОР ИСХОДОВ…');

    var p = prefs().slice(0, 12);
    var errs = a.filter(function (r) { return r.status === 'err'; }).length;
    var fbs = a.filter(function (r) { return r.fallback; }).length;
    var body = 'ИСХОДОВ: ' + a.length + ' · ОШИБОК: ' + errs + ' · ФОЛБЭКОВ: ' + fbs + '\n' +
               p.map(line).join('\n');
    var sys = 'Ты — фоновый слой разбора DREAMLAYER ассистента SYNTHES. Экономный режим. ' +
              'Ниже сводка исходов задач: класс задачи, маршрут провайдер/модель, число наблюдений, ' +
              'доля успеха, оценка человека, время, цена. Верни СТРОГО JSON без пояснений: ' +
              '{"summary":"1-2 предложения","patterns":["..."],"routing":["класс → маршрут, причина"],"next":["..."]}. ' +
              'Маршрут с пометкой (мало) не рекомендуй как выбор по умолчанию. Язык: русский.';

    return LLMHub.stream(sys, [{ role: 'user', content: body }], null, null).then(function (res) {
      var us = (typeof sxUsage === 'function') ? sxUsage(res, sys, body) : { tin: 0, tout: 0, est: true };
      var ti = us.tin, to = us.tout, est = us.est;
      try { SX_ID.addUsage(res.provider, res.model || '—', ti, to, est); } catch (e) {}

      var m = String(res.text || '').match(/\{[\s\S]*\}/);
      var d = null; try { d = m ? JSON.parse(m[0]) : null; } catch (e) { d = null; }
      if (!d || !d.summary) { dstate('МОДЕЛЬ ВЕРНУЛА НЕ JSON'); return null; }

      var arr = function (x) { return Array.isArray(x) ? x : []; };
      try { if (window.Memory && Memory.addEpisode) Memory.addEpisode(d.summary); } catch (e) {}
      try {
        if (window.SX_JOURNAL && SX_JOURNAL.addAuto) {
          SX_JOURNAL.addAuto(d.summary +
            (arr(d.routing).length ? ' | маршруты: ' + arr(d.routing).join('; ') : ''));
        }
      } catch (e) {}

      var out = document.getElementById('dream-out');
      if (out) {
        var esc = window.escHtml || function (s) { return String(s == null ? '' : s); };
        out.innerHTML = '<div class="jbody"><b style="color:var(--p)">ВЫВОД</b><br>' + esc(d.summary) +
          (arr(d.patterns).length ? '<br><br><b style="color:var(--c)">ЗАКОНОМЕРНОСТИ</b><br>· ' + arr(d.patterns).map(esc).join('<br>· ') : '') +
          (arr(d.routing).length ? '<br><br><b style="color:var(--g)">МАРШРУТЫ</b><br>· ' + arr(d.routing).map(esc).join('<br>· ') : '') +
          (arr(d.next).length ? '<br><br><b style="color:var(--y)">ДАЛЬШЕ</b><br>· ' + arr(d.next).map(esc).join('<br>· ') : '') +
          '</div>';
      }
      dstate('ГОТОВО · ' + new Date().toLocaleTimeString('ru-RU'));
      return d;
    }, function (e) {
      dstate('ОШИБКА: ' + String((e && e.message) || e).slice(0, 60));
      return null;
    }).then(function (r) { dreamBusy = false; return r; }, function (e) { dreamBusy = false; throw e; });
  }

  function dreamAuto(on) {
    if (dreamTimer) { clearInterval(dreamTimer); dreamTimer = null; }
    if (on) dreamTimer = setInterval(dreamRun, cfg.dreamEveryMin * 60 * 1000);
    S.set('sx_dream_auto', !!on);
  }

  function hookDream() {
    if (!window.SX_DREAM || SX_DREAM.__sxo) return false;
    dreamOrig = { run: SX_DREAM.run, toggleAuto: SX_DREAM.toggleAuto };
    var wasAuto = !!S.get('sx_dream_auto');
    try { dreamOrig.toggleAuto(false); } catch (e) {}   /* гасим старый таймер */
    SX_DREAM.run = dreamRun;
    SX_DREAM.toggleAuto = dreamAuto;
    SX_DREAM.__sxo = dreamOrig;
    if (wasAuto) dreamAuto(true);
    return true;
  }

  /* ── запуск / откат / самопроверка ────────────────────────────────────── */
  var started = false, tries = 0;
  function start() {
    if (started) return true;
    if (!window.LLMHub || !window.SX_ID) {
      if (tries++ < 40) { setTimeout(start, 300); return false; }
      console.warn('[SXOUT] ядро не найдено, слой не запущен');
      return false;
    }
    wrapStream(); wrapUsage(); hookDream();
    window.addEventListener('sintez:rating', onRating);
    started = true;
    console.log('[SXOUT] ' + V + ' активен · исходов в базе: ' + load().length);
    return true;
  }

  function off() {
    try { if (window.LLMHub && LLMHub.stream && LLMHub.stream.__sxo) LLMHub.stream = LLMHub.stream.__sxo; } catch (e) {}
    try { if (window.SX_ID && SX_ID.addUsage && SX_ID.addUsage.__sxo) SX_ID.addUsage = SX_ID.addUsage.__sxo; } catch (e) {}
    try {
      if (window.SX_DREAM && SX_DREAM.__sxo) {
        if (dreamTimer) { clearInterval(dreamTimer); dreamTimer = null; }
        SX_DREAM.run = SX_DREAM.__sxo.run;
        SX_DREAM.toggleAuto = SX_DREAM.__sxo.toggleAuto;
        delete SX_DREAM.__sxo;
      }
    } catch (e) {}
    window.removeEventListener('sintez:rating', onRating);
    started = false;
    console.log('[SXOUT] выключен, записанные исходы сохранены');
  }

  function selftest() {
    var r = [], ok = true;
    function t(name, cond, note) { r.push({ test: name, ok: !!cond, note: note || '' }); if (!cond) ok = false; }
    t('LLMHub.stream обёрнут', (function () {
      var f = window.LLMHub && LLMHub.stream, n = 0;
      while (typeof f === 'function' && n++ < 40) { if (f.__sxo) return true; f = f.__sxvOrig || f.__nx || null; }
      return false;
    })(), 'учитывается вложение голосового моста');
    t('SX_ID.addUsage обёрнут', !!(window.SX_ID && SX_ID.addUsage && SX_ID.addUsage.__sxo));
    t('метка SXNEXT сохранена', !(window.SXNEXT) || !!(SX_ID.addUsage && SX_ID.addUsage.__nx), 'иначе упадёт SXNEXT.selftest');
    t('DREAMLAYER развёрнут', !!(window.SX_DREAM && SX_DREAM.__sxo));
    t('хранилище доступно', S.persistent ? S.persistent() : false, S.persistent && S.persistent() ? '' : 'приватный режим: только в памяти');
    t('классификатор', classify('', [{ role: 'user', content: 'проверь индексы и RLS в supabase' }]) === 'sql' &&
                       classify('', [{ role: 'user', content: 'привет, как дела' }]) === 'chat');
    t('класс dream', classify('Ты — фоновый слой DREAMLAYER', [{ role: 'user', content: 'x' }]) === 'dream');
    t('агрегация не падает', Array.isArray(prefs()), 'маршрутов: ' + prefs().length);
    t('исходы читаются', Array.isArray(load()), 'записей: ' + load().length);
    if (window.console && console.table) { try { console.table(r); } catch (e) {} }
    return { ok: ok, rows: r, version: V };
  }

  window.SXOUT = {
    V: V, cfg: cfg, start: start, off: off, selftest: selftest,
    all: load, prefs: prefs, report: report, toJournal: toJournal,
    dream: dreamRun, classify: classify,
    clear: function () { S.set(KEY, []); return true; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
