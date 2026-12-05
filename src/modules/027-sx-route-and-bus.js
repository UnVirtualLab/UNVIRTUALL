
/* ═══════════════════════════════════════════════════════════════════════════
   SYNTHES ONE · СЛОЙ 2.4.3 «MODEL ROUTER + TOOLBUS» — PHASE E
   Требует 2.4.0 (SXREG) и 2.4.2 (SXTASK). Использует 2.4.1, если он есть.

   ── SXROUTE ─────────────────────────────────────────────────────────────
   Один объяснимый путь выбора провайдера. НЕ второй реестр и НЕ подмена
   настроек: базой всегда остаётся LLMHub.chain() — то, что выбрал ты.
   Маршрутизатор только переупорядочивает цепочку по проверяемым фактам
   и обязан назвать причину каждого своего действия.

   Что считается фактом (и применяется сразу):
     · LLMHub.runtime()[id].status — провайдер уже помечен AUTH/OFFLINE.
       Ставить его первым бессмысленно: stream() всё равно провалится
       и уйдёт дальше по цепочке. Понижение здесь ничего не меняет
       семантически, только экономит один неудачный запрос.
     · def(id).deprecated — провайдер сам объявил модель снятой.
       Это предупреждение с его стороны, не наша догадка.
   Что фактом НЕ считается (и по умолчанию выключено):
     · статистика исходов из SXTASK. Section 13: мало выборки — нет
       доказательства. Порог MIN_SAMPLES, включается вручную.
   Чего здесь принципиально нет: догадок о размере контекста и о
   способностях моделей. В PROV_DEFS таких данных нет, а выдумывать
   их ради красивого роутера — ровно то, что доктрина запрещает.

   ── SXBUS ───────────────────────────────────────────────────────────────
   Граница авторизации перед HUB. Именно здесь AUTONOMY впервые становится
   проверкой, а не строкой в промпте (см. строку 498 этого же файла:
   «level mistaken for permission»).

   ЧЕСТНО О СОСТОЯНИИ: автоматического вызывателя инструментов пока нет.
   HUB.invoke не имеет ни одного внешнего потребителя, адаптеров пять.
   Слой делает границу настоящей и проверяемой; цикл tool-calling модели —
   отдельная работа, а не довесок к этой фазе. Поэтому у задач без вызовов
   tools остаётся null: «не пробовали», а не пустой список.

   Диагностика: SXROUTE.explain() · SXBUS.probe() · SXROUTE.selftest()
   Откат:       удалить этот <script>; правка в LLMHub.stream и вызов
                в sendMsg защищены проверками и станут no-op
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.SXROUTE) return;

  var V = '2.4.3';
  var MIN_SAMPLES = 10;
  var K_POLICY = 'sx_route_policy_v1';
  var K_TOOLPOL = 'sx_tool_policy_v1';

  function lsGet(k) { try { return (window.LS && LS.get) ? LS.get(k) : null; } catch (e) { return null; } }
  function lsSet(k, v) { try { if (window.LS && LS.set) LS.set(k, v); } catch (e) {} }

  function policy() {
    var p = lsGet(K_POLICY) || {};
    var ttl = +p.offline_ttl_ms;
    return { useEvidence: !!p.useEvidence, demoteUnhealthy: p.demoteUnhealthy !== false,
             offline_ttl_ms: (isFinite(ttl) && ttl >= 1000) ? ttl : 300000 };   /* ROUTING A: 5 мин по умолчанию */
  }
  function setPolicy(patch) {
    var p = policy();
    Object.keys(patch || {}).forEach(function (k) { p[k] = patch[k]; });
    lsSet(K_POLICY, p); return p;
  }

  /* ── доказательства из реальных задач, а не из воздуха ─────────────────── */
  function evidence() {
    var by = {};
    if (!window.SXTASK) return by;
    SXTASK.list(120).forEach(function (t) {
      if (!t.provider) return;
      var e = by[t.provider] || (by[t.provider] = { samples: 0, ok: 0, fail: 0, lat: [] });
      e.samples++;
      if (t.status === 'completed') { e.ok++; if (t.execution && t.execution.latency_ms != null) e.lat.push(t.execution.latency_ms); }
      else if (t.status === 'failed') e.fail++;
    });
    Object.keys(by).forEach(function (k) {
      var e = by[k];
      e.successRate = e.samples ? e.ok / e.samples : null;
      e.lat.sort(function (a, b) { return a - b; });
      e.p50_ms = e.lat.length ? e.lat[Math.floor(e.lat.length / 2)] : null;
      e.sufficient = e.samples >= MIN_SAMPLES;
      delete e.lat;
    });
    return by;
  }

  /* ── решение маршрутизатора ────────────────────────────────────────────── */
  /* ═══ ROUTING A · 2.5.5 — RouterDecision v1 («routing/v1») ═══════════════════
     Mode даёт ТОЛЬКО предпочтение; порядок попыток строит один Router.
     Чистая функция входов: без сети, без записи в LLMHub.state и в хранилище.
     AUTH исключается из candidates (до смены credentials или успешной проверки).
     OFFLINE/CORS/RATE_LIMIT — в хвост до TTL / retryAt, затем снова UNKNOWN.
     Старые поля (provider, model, chain, fallbackChain, reasons, warnings, applied, baseline)
     сохранены. Прежняя реализация доступна как SXROUTE.legacy(). */
  function gatherEnv(opts) {
    var e = opts && opts.env;
    if (e) return e;
    var env = { now: Date.now(), chain: [], state: {}, runtime: {}, prefs: [], defs: null };
    try { env.chain = LLMHub.chain() || []; } catch (x) {}
    try { env.state = LLMHub.state() || {}; } catch (x) {}
    try { env.runtime = LLMHub.runtime() || {}; } catch (x) {}
    return env;
  }

  function classify(id, env, pol) {
    var cfg = env.state[id], rt = env.runtime[id] || {}, d = null;
    try { d = (env.defs && env.defs[id]) || (LLMHub.def ? LLMHub.def(id) : null); } catch (x) {}
    if (!cfg || !cfg.on) return { state: 'DISABLED' };
    if (!cfg.key && !(d && d.noKey)) return { state: 'NO_KEY' };
    var s = rt.status, now = env.now;
    if (s === 'auth') return { state: 'AUTH', detail: rt.err || 'HTTP 401/403' };
    if (s === 'ratelimit') {
      if (rt.retryAt && now >= rt.retryAt) return { state: 'UNKNOWN', detail: 'окно retry истекло' };
      return { state: 'RATE_LIMIT', detail: rt.err || 'HTTP 429', until: rt.retryAt || null };
    }
    if (s === 'offline' || s === 'cors') {
      var since = rt.since || rt.ts || 0;
      if (now - since >= pol.offline_ttl_ms) return { state: 'UNKNOWN', detail: 'TTL ' + Math.round(pol.offline_ttl_ms / 1000) + ' с истёк' };
      return { state: 'OFFLINE', detail: (s === 'cors' ? 'cors/сеть' : (rt.err || 'offline')), until: since + pol.offline_ttl_ms };
    }
    if (s === 'online') return { state: 'READY' };
    /* PROBE 1.0: неверна конкретная модель, не провайдер — слоты с другими моделями остаются в маршруте */
    if (s === 'model') return { state: 'UNKNOWN', detail: rt.err || 'model_not_found (конфиг)' };
    return { state: 'UNKNOWN' };
  }

  function modelSource(id, model, origin, env) {
    var rt = env.runtime[id] || {}, d = null;
    try { d = (env.defs && env.defs[id]) || (LLMHub.def ? LLMHub.def(id) : null); } catch (x) {}
    var live = Array.isArray(rt.models) ? rt.models : [];
    if (live.length) return live.indexOf(model) >= 0 ? 'catalog_live' : 'unverified';
    if (d && Array.isArray(d.models) && d.models.indexOf(model) >= 0) return 'catalog_static';
    return origin === 'mode_pref' ? 'unverified' : 'user_entered';
  }

  var PREF_CODE = { AUTH: 'preferred_auth', OFFLINE: 'preferred_offline', RATE_LIMIT: 'preferred_rate_limit',
                    NO_KEY: 'preferred_nokey', DISABLED: 'preferred_disabled' };

  function decide(opts) {
    opts = opts || {};
    var pol = policy(), reasons = [], warnings = [], excluded = [];
    var env = gatherEnv(opts);
    var role = opts.role || window.activeRole || null;

    var prefs = [];
    if (opts.env) prefs = env.prefs || [];
    else { try { prefs = (role && window.SX_ROLE_MODELS && SX_ROLE_MODELS.peek) ? SX_ROLE_MODELS.peek(role.id) : []; } catch (x) { prefs = []; } }
    prefs = prefs.map(function (p, i) { return { provider: p.provider || p.prov, model: p.model, slot: p.slot != null ? p.slot : i }; });

    var base = (env.chain || []).slice();
    var info = {};
    function infoFor(id) { return info[id] || (info[id] = classify(id, env, pol)); }

    /* кандидаты по одному на провайдера: сначала предпочтения Mode (слоты 0→2), затем остаток SYSTEM-цепочки */
    var seen = {}, pool = [];
    function add(id, model, origin, slot) {
      if (seen[id]) {
        if (origin === 'mode_pref') reasons.push({ factor: 'preference', detail: 'слот ' + slot + ' (' + id + '/' + model + ') пропущен: провайдер уже в маршруте', value: id });
        return;
      }
      var a = infoFor(id);
      if (a.state === 'DISABLED' || a.state === 'NO_KEY' || a.state === 'AUTH') {
        seen[id] = true;
        excluded.push({ provider: id, state: a.state, origin: origin });
        reasons.push({ factor: 'availability',
          detail: a.state === 'AUTH' ? 'AUTH — исключён до смены ключа или успешной проверки'
                : a.state === 'NO_KEY' ? 'нет ключа — исключён' : 'выключен — исключён',
          value: id });
        return;
      }
      seen[id] = true;
      pool.push({ provider: id, model: model, origin: origin, slot: slot,
                  availability: a.state, detail: a.detail || null });
    }
    prefs.forEach(function (p) { if (p.provider && p.model) add(p.provider, p.model, 'mode_pref', p.slot); });
    base.forEach(function (id) {
      var cfg = env.state[id] || {};
      add(id, cfg.model || '', 'system', null);
    });

    reasons.push({ factor: 'baseline', detail: 'цепочка SYSTEM: основной первым', value: base.join(' → ') });
    if (prefs.length) reasons.push({ factor: 'preference', detail: 'предпочтения Mode (слоты по порядку)',
      value: prefs.map(function (p) { return p.slot + ':' + p.provider + '/' + p.model; }).join(', ') });

    /* здоровье: OFFLINE/RATE_LIMIT уходят в хвост как последняя попытка (статус может быть устаревшим) */
    var good = pool.filter(function (c) { return c.availability === 'READY' || c.availability === 'UNKNOWN'; });
    var bad = pool.filter(function (c) { return !(c.availability === 'READY' || c.availability === 'UNKNOWN'); });
    var ordered = pol.demoteUnhealthy ? good.concat(bad) : pool.slice();
    if (pol.demoteUnhealthy && bad.length)
      reasons.push({ factor: 'health', detail: 'OFFLINE/RATE_LIMIT — в хвост (последняя попытка)',
                     value: bad.map(function (c) { return c.provider + ':' + c.availability; }).join(', ') });

    /* доказательства — только вручную и только внутри SYSTEM-уровня */
    var ev = {};
    try { ev = evidence(); } catch (x) {}
    var reordered = false;
    if (pol.useEvidence) {
      var sysGood = ordered.filter(function (c) { return c.origin === 'system' && (c.availability === 'READY' || c.availability === 'UNKNOWN') && ev[c.provider] && ev[c.provider].sufficient; });
      if (sysGood.length >= 2) {
        var sorted = sysGood.slice().sort(function (a, b) { return ev[b.provider].successRate - ev[a.provider].successRate; });
        var k = 0;
        ordered = ordered.map(function (c) { return sysGood.indexOf(c) >= 0 ? sorted[k++] : c; });
        reordered = true;
        reasons.push({ factor: 'evidence', detail: 'SYSTEM-уровень переупорядочен по доле успеха',
                       value: sorted.map(function (c) { return c.provider + ' ' + Math.round(ev[c.provider].successRate * 100) + '% (n=' + ev[c.provider].samples + ')'; }).join(', ') });
      } else reasons.push({ factor: 'evidence', detail: 'выборки недостаточно — порядок не менялся', value: 'порог ' + MIN_SAMPLES });
    } else reasons.push({ factor: 'evidence', detail: 'выключено (SXROUTE.policy({useEvidence:true}))' });

    if (role && typeof role.autonomy === 'number') {
      var lvl = (window.AUTONOMY && AUTONOMY[role.autonomy]) ? AUTONOMY[role.autonomy].id : String(role.autonomy);
      reasons.push({ factor: 'risk', detail: 'роль ' + role.name + ' · L' + role.autonomy + ' ' + lvl,
                     value: role.autonomy >= 3 ? 'высокий риск: дешевизна не является основанием для смены модели' : 'низкий риск' });
    }

    var candidates = ordered.map(function (c) {
      var ms = modelSource(c.provider, c.model, c.origin, env);
      if (ms === 'unverified')
        warnings.push(c.provider + '/' + c.model + ' — модель не подтверждена каталогом провайдера (не доказательство, что её нет)');
      var d = null; try { d = LLMHub.def ? LLMHub.def(c.provider) : null; } catch (x) {}
      if (d && Array.isArray(d.deprecated) && d.deprecated.indexOf(c.model) >= 0)
        warnings.push(c.provider + '/' + c.model + ' — провайдер объявил модель снятой' + (d.migrate ? '; рекомендует ' + d.migrate : ''));
      var isBad = !(c.availability === 'READY' || c.availability === 'UNKNOWN');
      return { provider: c.provider, model: c.model, model_source: ms, availability: c.availability,
               origin: c.origin, demoted: isBad && pol.demoteUnhealthy, demote_reason: isBad ? (c.detail || c.availability) : null };
    });

    var pref0 = prefs[0] || null;
    var sel = candidates[0] || null;
    var fkind = 'none', freason = null;
    if (pref0 && sel && (sel.provider !== pref0.provider || sel.model !== pref0.model)) {
      fkind = 'router';
      var ex = excluded.filter(function (x) { return x.provider === pref0.provider; })[0];
      var pc = candidates.filter(function (c) { return c.provider === pref0.provider; })[0];
      var st0 = ex ? ex.state : (pc && pc.demoted ? pc.availability : null);
      freason = (st0 && PREF_CODE[st0]) || 'preferred_unavailable';
    } else if (pref0 && !sel) { fkind = 'router'; freason = 'preferred_unavailable'; }

    var authIds = excluded.filter(function (x) { return x.state === 'AUTH'; }).map(function (x) { return x.provider; });
    var chainIds = candidates.map(function (c) { return c.provider; });

    return {
      contract: 'routing/v1',
      request_id: opts.request_id || null,
      subject_id: opts.subject_id || (function () { try { return window.SX_ID && SX_ID.get ? SX_ID.get().id : null; } catch (x) { return null; } })(),
      mode: role ? { id: role.id, autonomy: role.autonomy } : null,
      capability: 'chat',
      preferred: prefs,
      requested_provider: pref0 ? pref0.provider : null,
      requested_model: pref0 ? pref0.model : null,
      candidates: candidates,
      selected_provider: sel ? sel.provider : null,
      selected_model: sel ? sel.model : null,
      fallback_kind: fkind,
      fallback_reason: freason,
      route_source: reordered ? 'router_policy' : (sel && sel.origin === 'mode_pref' ? 'mode_pref' : 'system_chain'),
      status: sel ? 'ok' : 'no_route',
      reasons: reasons, warnings: warnings, excluded: excluded,
      recheck_hint: (!sel && authIds.length) ? authIds : [],
      policy_snapshot: pol, decided_at: env.now,
      /* совместимость со старым SXROUTE.decide() */
      provider: sel ? sel.provider : null, model: sel ? sel.model : null,
      chain: chainIds, fallbackChain: chainIds.slice(1),
      evidence: ev, policy: pol, applied: chainIds.join() !== base.join(), baseline: base
    };
  }

  function decideLegacy(opts) {
    opts = opts || {};
    var pol = policy(), reasons = [], warnings = [];

    if (typeof LLMHub === 'undefined' || !LLMHub.chain) {
      return { provider: null, model: null, chain: [], reasons: [{ factor: 'llmhub', detail: 'LLMHub недоступен' }],
               warnings: warnings, evidence: {}, policy: pol, applied: false };
    }

    var base = LLMHub.chain().slice();
    if (!base.length) {
      return { provider: null, model: null, chain: [], applied: false, policy: pol, evidence: {},
               reasons: [{ factor: 'chain', detail: 'нет включённого провайдера с ключом' }], warnings: warnings };
    }
    reasons.push({ factor: 'baseline', detail: 'цепочка из настроек, основной первым', value: base.join(' → ') });

    var rt = {}, st = {};
    try { rt = LLMHub.runtime() || {}; } catch (e) {}
    try { st = LLMHub.state() || {}; } catch (e) {}
    var ST = LLMHub.ST || {};

    var chain = base.slice();

    /* 1. здоровье — единственное, что применяется по умолчанию */
    if (pol.demoteUnhealthy) {
      var sick = [];
      chain = chain.slice().sort(function (a, b) {
        function bad(id) {
          var s = rt[id] && rt[id].status;
          return (s === ST.AUTH || s === ST.OFFLINE) ? 1 : 0;
        }
        var d = bad(a) - bad(b);
        if (d !== 0) { if (bad(a)) sick.push(a); if (bad(b)) sick.push(b); }
        return d || (base.indexOf(a) - base.indexOf(b));
      });
      var demoted = base.filter(function (id) {
        var s = rt[id] && rt[id].status; return s === ST.AUTH || s === ST.OFFLINE;
      });
      if (demoted.length)
        reasons.push({ factor: 'health', detail: 'провайдер уже помечен AUTH/OFFLINE — понижен',
                       value: demoted.join(', ') });
    }

    /* 2. доказательства — только при достаточной выборке и явном включении */
    var ev = evidence();
    if (pol.useEvidence) {
      var usable = chain.filter(function (id) { return ev[id] && ev[id].sufficient; });
      if (usable.length >= 2) {
        chain = chain.slice().sort(function (a, b) {
          var ea = ev[a], eb = ev[b];
          if (!(ea && ea.sufficient) || !(eb && eb.sufficient)) return 0;
          return eb.successRate - ea.successRate;
        });
        reasons.push({ factor: 'evidence', detail: 'переупорядочено по доле успеха',
                       value: usable.map(function (id) {
                         return id + ' ' + Math.round(ev[id].successRate * 100) + '% (n=' + ev[id].samples + ')';
                       }).join(', ') });
      } else {
        reasons.push({ factor: 'evidence', detail: 'выборки недостаточно — маршрут не менялся',
                       value: 'порог ' + MIN_SAMPLES });
      }
    } else {
      reasons.push({ factor: 'evidence', detail: 'выключено (SXROUTE.policy({useEvidence:true}))' });
    }

    /* 3. риск роли — фиксируем, но НЕ подменяем модель молча */
    var role = opts.role || window.activeRole || null;
    if (role && typeof role.autonomy === 'number') {
      var lvl = (window.AUTONOMY && AUTONOMY[role.autonomy]) ? AUTONOMY[role.autonomy].id : String(role.autonomy);
      reasons.push({ factor: 'risk', detail: 'роль ' + role.name + ' · L' + role.autonomy + ' ' + lvl,
                     value: role.autonomy >= 3 ? 'высокий риск: дешевизна не является основанием для смены модели'
                                               : 'низкий риск' });
    }

    /* 4. снятые модели — предупреждение самого провайдера */
    chain.forEach(function (id) {
      var d = LLMHub.def ? LLMHub.def(id) : null, cfg = st[id];
      if (d && cfg && Array.isArray(d.deprecated) && d.deprecated.indexOf(cfg.model) >= 0)
        warnings.push(id + '/' + cfg.model + ' — провайдер объявил модель снятой' +
                      (d.migrate ? '; рекомендует ' + d.migrate : ''));
    });

    var head = chain[0] || null;
    return {
      provider: head,
      model: head && st[head] ? st[head].model : null,
      chain: chain,
      fallbackChain: chain.slice(1),
      reasons: reasons, warnings: warnings,
      evidence: ev, policy: pol,
      applied: chain.join() !== base.join(),
      baseline: base
    };
  }

  function explain(d) {
    d = d || decide();
    var L = ['MODEL ROUTER · решение'];
    L.push('  выбрано : ' + (d.provider ? d.provider + '/' + (d.model || '—') : 'нет провайдера'));
    L.push('  резерв  : ' + (d.fallbackChain.length ? d.fallbackChain.join(' → ') : '—'));
    L.push('  изменён относительно настроек: ' + (d.applied ? 'ДА' : 'нет'));
    d.reasons.forEach(function (r) {
      L.push('  · ' + r.factor + ': ' + r.detail + (r.value ? '  [' + r.value + ']' : ''));
    });
    d.warnings.forEach(function (w) { L.push('  ⚠ ' + w); });
    console.log('%c' + L.join('\n'), 'font-family:monospace');
    return d;
  }

  /* ═══ TOOLBUS ════════════════════════════════════════════════════════════ */

  /* Уровень требуемой автономии выводится из глагола операции.
     Эвристика, а не истина: таблица переопределяется SXBUS.require(). */
  var VERB = [
    [/^(get|list|read|select|search|fetch|ticker|me|status|probe)/i, 2],  /* READ     */
    [/^(send|post|write|update|create|put|patch|upload|exec)/i,      4],  /* EXTERNAL */
    [/^(delete|drop|purge|revoke|reset|wipe)/i,                      5]   /* DESTRUCT */
  ];

  function toolPolicy() { return lsGet(K_TOOLPOL) || { require: {}, forbid: {}, elevate: null }; }
  function saveToolPolicy(p) { lsSet(K_TOOLPOL, p); return p; }

  function requiredLevel(op) {
    var p = toolPolicy();
    if (p.require && p.require[op] !== undefined) return p.require[op];
    var verb = String(op).split('.').pop();
    for (var i = 0; i < VERB.length; i++) if (VERB[i][0].test(verb)) return VERB[i][1];
    return 4;   /* неизвестный глагол — закрываемся, а не открываемся */
  }

  function effectiveLevel(role) {
    var base = role && typeof role.autonomy === 'number' ? role.autonomy : 0;
    var p = toolPolicy();
    if (p.elevate && p.elevate.until > Date.now())
      return Math.max(base, p.elevate.level);
    return base;
  }

  function elevate(level, ms) {
    var p = toolPolicy();
    p.elevate = { level: level, until: Date.now() + (ms || 5 * 60 * 1000) };
    saveToolPolicy(p);
    console.warn('[SXBUS] автономия поднята до L' + level + ' на ' + Math.round((ms || 300000) / 1000) + ' с');
    return p.elevate;
  }
  function deescalate() { var p = toolPolicy(); p.elevate = null; saveToolPolicy(p); return true; }

  function forbidTool(roleId, op) {
    var p = toolPolicy(), a = (p.forbid && p.forbid[roleId]) || [];
    if (a.indexOf(op) < 0) a.push(op);
    p.forbid = p.forbid || {}; p.forbid[roleId] = a; saveToolPolicy(p); return a;
  }
  function allowTool(roleId, op) {
    var p = toolPolicy(), a = (p.forbid && p.forbid[roleId]) || [];
    p.forbid = p.forbid || {};
    p.forbid[roleId] = a.filter(function (x) { return x !== op; });
    saveToolPolicy(p); return p.forbid[roleId];
  }

  /* Решение об авторизации — чистая функция, её можно проверить без вызова */
  function authorize(op, ctx) {
    ctx = ctx || {};
    var role = ctx.role || window.activeRole || null;
    var p = toolPolicy();
    var need = requiredLevel(op);
    var have = effectiveLevel(role);
    var service = String(op).split('.')[0];

    var reg = null;
    try {
      if (window.HUB && Array.isArray(HUB.REGISTRY))
        reg = HUB.REGISTRY.filter(function (r) { return r.id === service; })[0] || null;
    } catch (e) {}

    var d = { op: op, service: service, role: role ? role.id : null,
              required: need, effective: have, allowed: false, reason: null };

    if (!window.HUB)                          { d.reason = 'no-hub';            return d; }
    if (reg && reg.access === 'concept')      { d.reason = 'no-integration-path'; return d; }
    if (role && ((p.forbid || {})[role.id] || []).indexOf(op) >= 0)
                                              { d.reason = 'role-forbidden';    return d; }
    if (have < need)                          { d.reason = 'autonomy-too-low';  return d; }

    d.allowed = true; d.reason = 'ok';
    if (p.elevate && p.elevate.until > Date.now() && role && role.autonomy < need)
      d.reason = 'ok-elevated';
    return d;
  }

  /* Единственный санкционированный вход к инструментам */
  function invoke(op, args, ctx) {
    ctx = ctx || {};
    var d = authorize(op, ctx);
    var taskId = ctx.taskId || (window.SXTASK && SXTASK.last() ? SXTASK.last().id : null);
    var t0 = Date.now();

    function record(status, err, ms) {
      var rec = { op: op, service: d.service, role: d.role, skill: ctx.skill || null,
                  required: d.required, effective: d.effective,
                  status: status, reason: d.reason,
                  ms: ms === undefined ? (Date.now() - t0) : ms,
                  error: err ? String(err).slice(0, 200) : null };
      if (taskId && window.SXTASK && SXTASK.addTool) SXTASK.addTool(taskId, rec);
      if (window.SXEVT) SXEVT.toolResult(taskId, op, rec);
    }
    if (window.SXEVT) SXEVT.toolRequest(taskId, op, { role: d.role, skill: ctx.skill || null, required: d.required });

    if (!d.allowed) {
      record('denied', d.reason, 0);
      return Promise.reject(Object.assign(new Error('TOOL_DENIED: ' + d.reason), { decision: d }));
    }
    return HUB.invoke(op, args).then(
      function (r) { record('ok', null); return r; },
      function (e) { record('error', e && e.message); throw e; }
    );
  }

  function probe() {
    var ops = [];
    try { if (window.HUB && HUB.ADAPTERS) ops = Object.keys(HUB.ADAPTERS); } catch (e) {}
    var role = window.activeRole || null;
    var rows = ops.map(function (op) {
      var d = authorize(op, { role: role });
      return { op: op, need: 'L' + d.required, have: 'L' + d.effective,
               verdict: d.allowed ? 'РАЗРЕШЕНО' : 'ЗАПРЕЩЕНО', reason: d.reason };
    });
    if (console.table) console.table(rows); else console.log(rows);
    console.log('роль: ' + (role ? role.name + ' (L' + role.autonomy + ')' : '—') +
                ' · адаптеров: ' + ops.length + ' · автоматического вызывателя нет');
    return rows;
  }

  /* ── селф-тест ─────────────────────────────────────────────────────────── */
  function selftest() {
    var rows = [], ok = true;
    function t(n, c, note) { rows.push({ test: n, ok: !!c, note: note || '' }); if (!c) ok = false; }

    var d = decide();
    t('router возвращает решение', !!d && Array.isArray(d.reasons));
    t('решение объяснимо', d.reasons.length >= 2, d.reasons.length + ' причин');
    t('база — цепочка пользователя',
      d.reasons.some(function (r) { return r.factor === 'baseline'; }));
    t('доказательства по умолчанию выключены', policy().useEvidence === false);
    t('порог выборки задан', MIN_SAMPLES >= 10, 'MIN_SAMPLES=' + MIN_SAMPLES);

    /* уровни выводятся из глагола, неизвестное закрывается */
    t('read → L2', requiredLevel('supabase.select') === 2);
    t('write → L4', requiredLevel('telegram.sendMessage') === 4);
    t('delete → L5', requiredLevel('x.deleteAll') === 5);
    t('неизвестный глагол закрыт', requiredLevel('x.frobnicate') === 4, 'fail-closed');

    /* AUTONOMY — настоящая проверка, а не текст */
    var low = { id: '__low__', name: 'LOW', autonomy: 1 };
    var mid = { id: '__mid__', name: 'MID', autonomy: 2 };
    t('L1 не может читать', authorize('supabase.select', { role: low }).allowed === false);
    t('L2 может читать',   authorize('supabase.select', { role: mid }).allowed === true);
    t('L2 не может писать наружу',
      authorize('telegram.sendMessage', { role: mid }).allowed === false &&
      authorize('telegram.sendMessage', { role: mid }).reason === 'autonomy-too-low');

    /* точечный запрет роли сильнее уровня */
    forbidTool('__mid__', 'supabase.select');
    t('запрет роли перекрывает уровень',
      authorize('supabase.select', { role: mid }).reason === 'role-forbidden');
    allowTool('__mid__', 'supabase.select');
    t('снятие запрета работает', authorize('supabase.select', { role: mid }).allowed === true);

    /* временная эскалация */
    elevate(4, 2000);
    t('эскалация открывает запись',
      authorize('telegram.sendMessage', { role: mid }).allowed === true &&
      authorize('telegram.sendMessage', { role: mid }).reason === 'ok-elevated');
    deescalate();
    t('деэскалация закрывает обратно',
      authorize('telegram.sendMessage', { role: mid }).allowed === false);

    t('сервис без пути интеграции не вызывается', (function () {
        if (!window.HUB || !Array.isArray(HUB.REGISTRY)) return true;
        var c = HUB.REGISTRY.filter(function (r) { return r.access === 'concept'; })[0];
        if (!c) return true;
        return authorize(c.id + '.get', { role: { id: 'x', autonomy: 5 } }).reason === 'no-integration-path';
      })(), 'access=concept');

    /* ── ROUTING A: контракт routing/v1 на синтетических входах (env), без сети и без записи ── */
    (function () {
      var NOW = 1000000000000, K = 'k';
      function mk(over) {
        var e = { now: NOW, chain: ['anthropic', 'groq', 'xai'], prefs: [],
          state: { anthropic: { on: true, key: K, model: 'claude-sonnet-5' }, groq: { on: true, key: K, model: 'openai/gpt-oss-120b' },
                   xai: { on: true, key: K, model: 'grok-4.7' } },
          runtime: { anthropic: { status: 'online' }, groq: { status: 'online' }, xai: { status: 'online' } } };
        Object.keys(over || {}).forEach(function (k) { e[k] = over[k]; });
        return e;
      }
      var P0 = [{ provider: 'anthropic', model: 'claude-opus-5', slot: 0 }];
      var d1 = decide({ env: mk({ prefs: P0, runtime: { anthropic: { status: 'auth', err: 'HTTP 401' }, groq: { status: 'online' }, xai: { status: 'online' } } }) });
      t('v1 AT-01: предпочтение с AUTH понижено, сетевой попытки нет',
        d1.selected_provider === 'groq' && d1.fallback_kind === 'router' && d1.fallback_reason === 'preferred_auth' &&
        !d1.candidates.some(function (c) { return c.provider === 'anthropic'; }) &&
        d1.excluded.some(function (x) { return x.provider === 'anthropic' && x.state === 'AUTH'; }),
        d1.selected_provider + ' / ' + d1.fallback_reason);
      var d2 = decide({ env: mk({ prefs: P0 }) });
      t('v1 AT-02: доступное предпочтение сохраняется',
        d2.selected_provider === 'anthropic' && d2.selected_model === 'claude-opus-5' && d2.fallback_kind === 'none' && d2.route_source === 'mode_pref');
      var d3 = decide({ env: mk({}) });
      t('v1 AT-03: без предпочтения — цепочка SYSTEM', d3.selected_provider === 'anthropic' && d3.route_source === 'system_chain' && d3.fallback_kind === 'none');
      var d4 = decide({ env: mk({ prefs: P0, state: { anthropic: { on: true, key: '', model: 'x' }, groq: { on: true, key: K, model: 'm' }, xai: { on: false, key: K, model: 'g' } } }) });
      t('v1 AT-04: предпочтение без ключа исключено', d4.fallback_reason === 'preferred_nokey' && d4.selected_provider === 'groq');
      var d5 = decide({ env: mk({ prefs: P0, runtime: { anthropic: { status: 'offline', since: NOW - 1000 }, groq: { status: 'online' }, xai: { status: 'online' } } }) });
      t('v1: OFFLINE уходит в хвост, не исключён',
        d5.selected_provider === 'groq' && d5.candidates[d5.candidates.length - 1].provider === 'anthropic' && d5.fallback_reason === 'preferred_offline');
      var d6 = decide({ env: mk({ prefs: P0, runtime: { anthropic: { status: 'offline', since: NOW - 301000 }, groq: { status: 'online' }, xai: { status: 'online' } } }) });
      t('v1 AT-11: OFFLINE старше TTL снова пробуется', d6.selected_provider === 'anthropic' && d6.fallback_kind === 'none');
      var d7 = decide({ env: mk({ runtime: { anthropic: { status: 'ratelimit', retryAt: NOW + 30000 }, groq: { status: 'online' }, xai: { status: 'online' } } }) });
      t('v1 AT-10: RATE_LIMIT до retryAt понижен', d7.selected_provider === 'groq' && d7.candidates[2].availability === 'RATE_LIMIT');
      var d8 = decide({ env: mk({ runtime: { anthropic: { status: 'auth' }, groq: { status: 'auth' }, xai: { status: 'auth' } } }) });
      t('v1 AT-09: все AUTH → no_route + recheck_hint', d8.status === 'no_route' && d8.candidates.length === 0 && d8.recheck_hint.length === 3);
      var d9 = decide({ env: mk({ prefs: [{ provider: 'anthropic', model: 'claude-x-unknown', slot: 0 }], runtime: { anthropic: { status: 'online', models: ['claude-sonnet-5'] }, groq: { status: 'online' }, xai: { status: 'online' } } }) });
      t('v1 AT-12: модель вне live-каталога = unverified (предупреждение, не исключение)',
        d9.candidates[0].model_source === 'unverified' && d9.warnings.some(function (w) { return w.indexOf('не подтверждена') >= 0; }) && d9.selected_provider === 'anthropic');
      t('v1 AT-17: решение детерминировано', JSON.stringify(decide({ env: mk({ prefs: P0 }) })) === JSON.stringify(decide({ env: mk({ prefs: P0 }) })));
      t('v1: старые поля совместимы', d2.provider === d2.selected_provider && Array.isArray(d2.chain) && Array.isArray(d2.fallbackChain) && 'baseline' in d2 && 'applied' in d2);
    })();

    t('подключён к LLMHub.stream',
      typeof LLMHub !== 'undefined' && String(LLMHub.stream).indexOf('opts') >= 0,
      'цепочка передаётся аргументом');

    return { ok: ok, rows: rows, version: V };
  }

  /* ── RouteRecord / Dialog Trace (ROUTING A) ────────────────────────────── */
  var K_FLAG = 'sx_route_flag_v1';
  function flag() {
    var f = null; try { f = (window.LS && LS.get) ? LS.get(K_FLAG) : null; } catch (e) {}
    return (f === 'off' || f === 'on' || f === 'shadow') ? f : 'shadow';
  }
  function setFlag(f) {
    if (f !== 'off' && f !== 'shadow' && f !== 'on') return flag();
    lsSet(K_FLAG, f); return f;
  }

  /* Итог исполнения → RouteRecord. res — результат stream(), err — исключение stream() (одно из двух). */
  function record(decision, res, err, extra) {
    extra = extra || {};
    var att = (res && res.attempts) || (err && err.attempts) || [];
    var okAtt = att.filter(function (a) { return a.result === 'ok'; })[0] || null;
    var failed = att.filter(function (a) { return a.result === 'error'; });
    var executedP = res ? res.provider : null;
    var executedM = res ? (res.model_echo || res.model || null) : null;
    var rtFb = !!(res && failed.length);
    var f0 = failed[0] || null;
    var rtReason = rtFb ? (f0.http_status ? 'runtime_http_' + f0.http_status : 'runtime_' + f0.error_class) : null;
    var rKind = decision && decision.fallback_kind === 'router';
    var status = res ? 'ok' : (err && err.partial ? 'partial_failed' : (decision && decision.status === 'no_route' ? 'no_route' : 'failed'));
    var rec = {
      contract: 'routing/v1',
      request_id: decision ? decision.request_id : null, subject_id: decision ? decision.subject_id : null,
      mode: decision ? decision.mode : null, capability: 'chat',
      requested_provider: decision ? decision.requested_provider : null, requested_model: decision ? decision.requested_model : null,
      selected_provider: decision ? decision.selected_provider : null, selected_model: decision ? decision.selected_model : null,
      executed_provider: executedP, executed_model: executedM,
      executed_model_source: res ? (res.executed_model_source || 'config') : null,
      fallback_kind: rKind && rtFb ? 'router+runtime' : (rtFb ? 'runtime' : (rKind ? 'router' : 'none')),
      fallback_reason: [decision && decision.fallback_reason, rtReason].filter(Boolean).join(' | ') || null,
      route_source: decision ? decision.route_source : null,
      attempts: att, latency_ms: extra.latency_ms != null ? extra.latency_ms : null,
      input_tokens: extra.input_tokens != null ? extra.input_tokens : null,
      output_tokens: extra.output_tokens != null ? extra.output_tokens : null,
      estimated_cost: extra.estimated_cost != null ? extra.estimated_cost : null,
      usage_estimated: extra.usage_estimated != null ? !!extra.usage_estimated : null,
      status: status
    };
    return rec;
  }

  function traceOf(decision, rec) {
    var pr = decision && decision.requested_provider ? decision.requested_provider + '/' + decision.requested_model : null;
    var sel = decision && decision.selected_provider ? decision.selected_provider + '/' + decision.selected_model : null;
    var ex = rec && rec.executed_provider ? rec.executed_provider + '/' + rec.executed_model : null;
    return {
      mode: decision && decision.mode ? decision.mode.id : null,
      preferred: pr, router_selected: sel, executed: ex,
      executed_verified: !!(rec && rec.executed_model_source === 'api_echo'),
      executed_model_source: rec ? rec.executed_model_source : null,
      reason: rec ? rec.fallback_reason : (decision ? decision.fallback_reason : null),
      fallback_kind: rec ? rec.fallback_kind : (decision ? decision.fallback_kind : 'none'),
      attempts_count: rec && rec.attempts ? rec.attempts.length : 0,
      route_source: decision ? decision.route_source : null,
      status: rec ? rec.status : 'decided'
    };
  }

  /* Компактная строка для Dialog. До ответа EXECUTED = «—» (D1). Источник модели помечается (D2). */
  function compact(tr) {
    if (!tr) return '';
    var parts = [];
    parts.push((tr.mode || '—') + ' · pref ' + (tr.preferred || '—'));
    parts.push('выбран ' + (tr.router_selected || '—'));
    if (tr.status === 'decided') parts.push('ответ: —');
    else if (tr.executed) parts.push('ответил ' + tr.executed + (tr.executed_verified ? ' ✓api' : ' (модель по конфигурации, API не подтвердил)'));
    else parts.push('ответа нет (' + tr.status + ')');
    if (tr.reason) parts.push('причина: ' + tr.reason);
    return parts.join(' → ');
  }

  window.SXROUTE = {
    V: V, decide: decide, legacy: decideLegacy, explain: explain, evidence: evidence,
    flag: flag, setFlag: setFlag, record: record, trace: traceOf, compact: compact,
    policy: function (p) { return p ? setPolicy(p) : policy(); },
    MIN_SAMPLES: MIN_SAMPLES, selftest: selftest,
    off: function () { delete window.SXROUTE; delete window.SXBUS; console.log('[SXROUTE] выключен'); }
  };

  window.SXBUS = {
    V: V, invoke: invoke, authorize: authorize, probe: probe,
    require: function (op, lvl) { var p = toolPolicy(); p.require = p.require || {}; p.require[op] = lvl; return saveToolPolicy(p); },
    forbid: forbidTool, allow: allowTool,
    elevate: elevate, deescalate: deescalate,
    level: effectiveLevel, needed: requiredLevel
  };
})();
