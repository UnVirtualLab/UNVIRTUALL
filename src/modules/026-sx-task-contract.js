
/* ═══════════════════════════════════════════════════════════════════════════
   SYNTHES ONE · СЛОЙ 2.4.2 «TASK CONTRACT» — PHASE C
   Требует 2.4.0 (SXREG). Использует 2.4.1 (resolveSkills), если он есть.

   Нормализует контекст исполнения: у каждого прохода через sendMsg появляется
   структурированная запись Task вместо россыпи локальных переменных.

   ГЛАВНОЕ ПРАВИЛО СЛОЯ — Section 20 / Section 11:
   поле, у которого ещё нет производителя, равно null и перечислено в pending.
   Никаких заглушек, имитирующих работу несуществующей стадии.

     ЗАПОЛНЕНО СЕЙЧАС (реальные данные рантайма)
       input · role · risk · resolvedSkills · provider · model
       context · token_usage · estimated_cost · execution.latency_ms · status
     ПУСТО ДО СВОЕЙ ФАЗЫ
       intent · complexity · plan   → классификатор намерения ещё не написан
       tools                        → чат-путь инструменты не вызывает (фаза E)
       validation                   → фаза G
       user_rating · outcome_score  → фазы G/H

   Три точки подключения в sendMsg: open после сборки промпта,
   close в успехе, close в catch. Обёрток над sendMsg нет.

   Диагностика: SXTASK.last() · SXTASK.trace() · SXTASK.list() · SXTASK.stats()
   Откат:       удалить этот <script> — три вызова в sendMsg защищены
                проверкой window.SXTASK и станут no-op
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.SXTASK) return;

  var V = '2.4.2';
  var KEY = 'sx_tasks_v1';
  var CAP = 120;                 /* кольцевой буфер: localStorage не резиновый */
  var EXCERPT = 400;

  function lsGet(k) { try { return (window.LS && LS.get) ? LS.get(k) : null; } catch (e) { return null; } }
  function lsSet(k, v) { try { if (window.LS && LS.set) LS.set(k, v); } catch (e) {} }

  var store = lsGet(KEY) || [];
  if (!Array.isArray(store)) store = [];

  function uid() {
    try { if (window.crypto && crypto.randomUUID) return crypto.randomUUID(); } catch (e) {}
    return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  }

  /* сессия — один идентификатор на загрузку страницы */
  var SESSION = (function () {
    try {
      var s = sessionStorage.getItem('sx_session_id');
      if (!s) { s = uid(); sessionStorage.setItem('sx_session_id', s); }
      return s;
    } catch (e) { return uid(); }
  })();

  function userId() {
    try { return (window.SX_ID && SX_ID.get) ? String(SX_ID.get().id || '') : ''; } catch (e) { return ''; }
  }

  /* ── КОНТРАКТ ──────────────────────────────────────────────────────────── */
  var PENDING = {
    intent:        'классификатор намерения не реализован',
    complexity:    'оценка сложности не реализована',
    plan:          'планировщик не реализован',
    tools:         'чат-путь инструменты не вызывает — фаза E',
    validation:    'фаза G',
    user_rating:   'фаза G',
    outcome_score: 'фаза H'
  };

  function open(o) {
    o = o || {};
    var role = o.role || window.activeRole || null;
    var res = null;
    try {
      if (window.SXREG && SXREG.lastResolution) res = SXREG.lastResolution();
    } catch (e) {}

    var t = {
      id: uid(),
      created_at: Date.now(),
      completed_at: null,
      user_id: userId(),
      session_id: SESSION,

      input: {
        text: String(o.input || '').slice(0, EXCERPT),
        chars: String(o.input || '').length,
        truncated: String(o.input || '').length > EXCERPT,
        attachments: o.attachments || 0
      },

      intent: null,
      complexity: null,

      role: role ? { id: role.id, name: role.name, autonomy: role.autonomy } : null,
      risk: role ? {
        autonomy: role.autonomy,
        level: (window.AUTONOMY && AUTONOMY[role.autonomy]) ? AUTONOMY[role.autonomy].id : null
      } : null,

      /* провенанс сохраняется: видно, почему каждый навык включился */
      resolvedSkills: (res && res.role === (role && role.id) && res.resolved) ? res.resolved.slice() : [],
      rejectedSkills: (res && res.role === (role && role.id) && res.rejected) ? res.rejected.slice() : [],

      tools: null,

      provider: null,
      model: null,

      context: {
        messages: Array.isArray(o.context) ? o.context.length : 0,
        system_chars: String(o.sys || '').length,
        memory_attached: !!o.memory
      },

      plan: null,
      route: null,          /* решение маршрутизатора — фаза E */
      execution: { latency_ms: null, streamed: null },
      validation: null,

      token_usage: null,
      estimated_cost: null,

      user_rating: null,
      outcome_score: null,

      status: 'running',
      error: null,
      pending: Object.keys(PENDING)
    };

    store.push(t);
    if (store.length > CAP) store = store.slice(-CAP);
    lsSet(KEY, store);
    try { window.dispatchEvent(new CustomEvent('sintez:task', { detail: { type: 'TASK_CREATED', id: t.id } })); } catch (e) {}
    return t.id;
  }

  function find(id) {
    for (var i = store.length - 1; i >= 0; i--) if (store[i].id === id) return store[i];
    return null;
  }

  function close(id, o) {
    var t = find(id);
    if (!t) return null;
    o = o || {};

    t.completed_at = Date.now();
    t.execution.latency_ms = t.completed_at - t.created_at;
    t.status = o.status || 'completed';

    if (o.provider) t.provider = o.provider;
    if (o.model) t.model = o.model;
    if (o.streamed !== undefined) t.execution.streamed = !!o.streamed;

    if (o.tin !== undefined || o.tout !== undefined) {
      var tin = o.tin || 0, tout = o.tout || 0;
      t.token_usage = { in: tin, out: tout, total: tin + tout, estimated: !!o.estimated };

      /* стоимость считается там же, где тарифы — второй таблицы цен не заводим */
      if (window.SX_TARIFF && SX_TARIFF.price && t.provider && t.model) {
        var p = SX_TARIFF.price(t.provider, t.model);
        t.estimated_cost = {
          usd: SX_TARIFF.cost(t.provider, t.model, tin, tout),
          src: p.src,                      /* DEFAULT · USER · UNKNOWN */
          tokens_estimated: !!o.estimated
        };
        if (p.src === 'UNKNOWN') t.estimated_cost.usd = null;   /* без выдуманной точности */
      }
    }

    if (o.output !== undefined) {
      t.output = { chars: String(o.output || '').length,
                   excerpt: String(o.output || '').slice(0, EXCERPT) };
    }
    if (o.error) t.error = String(o.error).slice(0, 300);

    lsSet(KEY, store);
    try {
      window.dispatchEvent(new CustomEvent('sintez:task', {
        detail: { type: t.status === 'failed' ? 'TASK_FAILED' : 'TASK_COMPLETED', id: t.id } }));
    } catch (e) {}
    return t;
  }

  /* ── ОБСЕРВАБИЛЬНОСТЬ (Section 27) — печатаются только реальные стадии ─── */
  function trace(id) {
    var t = id ? find(id) : store[store.length - 1];
    if (!t) { console.log('[SXTASK] задач нет'); return null; }
    var L = [];
    L.push('TASK CREATED   ' + t.id.slice(0, 8) + '  · сессия ' + String(t.session_id).slice(0, 8));
    L.push('→ INPUT        ' + t.input.chars + ' симв' + (t.input.attachments ? ', вложений ' + t.input.attachments : ''));
    if (t.role) L.push('→ ROLE         ' + t.role.name + ' (L' + t.role.autonomy + ' ' + (t.risk && t.risk.level) + ')');
    if (t.resolvedSkills.length)
      L.push('→ SKILLS       ' + t.resolvedSkills.map(function (s) { return s.skill + '[' + s.source + ']'; }).join(', '));
    if (t.rejectedSkills && t.rejectedSkills.length)
      L.push('→ ОТКЛОНЕНО    ' + t.rejectedSkills.map(function (s) { return s.skill + '(' + s.reason + ')'; }).join(', '));
    L.push('→ CONTEXT      ' + t.context.messages + ' реплик, промпт ' + t.context.system_chars +
           ' симв' + (t.context.memory_attached ? ', память подключена' : ''));
    if (t.provider) L.push('→ MODEL        ' + t.provider + '/' + t.model);
    if (t.token_usage)
      L.push('→ TOKENS       ' + t.token_usage.in + ' in / ' + t.token_usage.out + ' out' +
             (t.token_usage.estimated ? '  (ОЦЕНКА, провайдер usage не вернул)' : '  (данные провайдера)'));
    if (t.estimated_cost)
      L.push('→ COST         ' + (t.estimated_cost.usd === null ? 'цена неизвестна'
             : '$' + t.estimated_cost.usd.toFixed(6)) + '  [' + t.estimated_cost.src + ']');
    if (t.execution.latency_ms !== null) L.push('→ LATENCY      ' + t.execution.latency_ms + ' мс');
    if (t.error) L.push('→ ERROR        ' + t.error);
    L.push(t.status === 'completed' ? 'COMPLETE' : t.status === 'failed' ? 'FAILED' : 'RUNNING');
    if (t.pending && t.pending.length)
      L.push('не исполнялось: ' + t.pending.filter(function (k) { return t[k] === null || t[k] === undefined; }).join(', '));
    console.log('%c' + L.join('\n'), 'font-family:monospace');
    return t;
  }

  function stats() {
    var done = store.filter(function (t) { return t.status === 'completed'; });
    var fail = store.filter(function (t) { return t.status === 'failed'; });
    var lat = done.filter(function (t) { return t.execution.latency_ms !== null; })
                  .map(function (t) { return t.execution.latency_ms; }).sort(function (a, b) { return a - b; });
    var cost = 0, costKnown = 0, estTok = 0;
    done.forEach(function (t) {
      if (t.estimated_cost && t.estimated_cost.usd !== null) { cost += t.estimated_cost.usd; costKnown++; }
      if (t.token_usage && t.token_usage.estimated) estTok++;
    });
    return {
      total: store.length, completed: done.length, failed: fail.length,
      p50_ms: lat.length ? lat[Math.floor(lat.length / 2)] : null,
      cost_usd: costKnown ? cost : null,
      cost_covered: costKnown + '/' + done.length,
      token_estimated: estTok + '/' + done.length
    };
  }

  function selftest() {
    var rows = [], ok = true;
    function t(n, c, note) { rows.push({ test: n, ok: !!c, note: note || '' }); if (!c) ok = false; }

    var id = open({ input: 'selftest', role: { id: '__st__', name: 'ST', autonomy: 2 }, context: [1, 2], sys: 'x' });
    var rec = find(id);
    t('open создаёт запись', !!rec);
    t('status=running при открытии', rec && rec.status === 'running');
    t('стадии без производителя пусты',
      rec && rec.intent === null && rec.plan === null && rec.validation === null &&
      rec.outcome_score === null && rec.tools === null, 'нет заглушек');
    t('pending перечисляет незакрытые стадии', rec && rec.pending.length === Object.keys(PENDING).length);
    t('session_id есть', !!(rec && rec.session_id));

    close(id, { status: 'completed', provider: 'xai', model: 'grok-4.6', tin: 1000, tout: 500, estimated: false });
    rec = find(id);
    t('close фиксирует статус', rec && rec.status === 'completed');
    t('latency измерен', rec && typeof rec.execution.latency_ms === 'number');
    t('токены записаны', rec && rec.token_usage && rec.token_usage.total === 1500);
    t('стоимость из SX_TARIFF', rec && rec.estimated_cost && rec.estimated_cost.usd > 0,
      rec && rec.estimated_cost ? rec.estimated_cost.src : '');

    var id2 = open({ input: 'unknown model', role: { id: '__st__', name: 'ST', autonomy: 2 } });
    close(id2, { status: 'completed', provider: 'nosuch', model: 'nosuch', tin: 10, tout: 10 });
    var r2 = find(id2);
    t('неизвестная цена не выдумывается',
      r2 && r2.estimated_cost && r2.estimated_cost.usd === null && r2.estimated_cost.src === 'UNKNOWN');

    var id3 = open({ input: 'boom', role: { id: '__st__', name: 'ST', autonomy: 2 } });
    close(id3, { status: 'failed', error: 'TEST' });
    t('провал фиксируется', find(id3).status === 'failed');

    /* чистим следы селф-теста */
    store = store.filter(function (x) { return !(x.role && x.role.id === '__st__'); });
    lsSet(KEY, store);

    t('кольцевой буфер ограничен', CAP > 0 && store.length <= CAP, 'CAP=' + CAP);
    t('подключён к sendMsg',
      typeof window.sendMsg === 'function' && String(window.sendMsg.__sxOrig || window.sendMsg).indexOf('SXTASK') >= 0,
      'три точки: open / close / close');

    return { ok: ok, rows: rows, version: V };
  }

  /* точечное дополнение записи по ходу исполнения (маршрут, вызовы инструментов) */
  function attach(id, patch) {
    var t = find(id);
    if (!t || !patch) return null;
    Object.keys(patch).forEach(function (k) { t[k] = patch[k]; });
    lsSet(KEY, store);
    return t;
  }
  function addTool(id, rec) {
    var t = find(id);
    if (!t) return null;
    if (!Array.isArray(t.tools)) t.tools = [];   /* null = не пробовали, [] = пробовали */
    t.tools.push(rec);
    lsSet(KEY, store);
    return t;
  }

  window.SXTASK = {
    V: V, SESSION: SESSION,
    open: open, close: close, get: find, attach: attach, addTool: addTool,
    list: function (n) { return store.slice(-(n || 20)); },
    last: function () { return store[store.length - 1] || null; },
    trace: trace, stats: stats, selftest: selftest,
    clear: function () { store = []; lsSet(KEY, store); return true; },
    off: function () { delete window.SXTASK; console.log('[SXTASK] выключен'); }
  };
})();
