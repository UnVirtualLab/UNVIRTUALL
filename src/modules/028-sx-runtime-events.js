
/* ═══════════════════════════════════════════════════════════════════════════
   SYNTHES ONE · СЛОЙ 2.4.4 «RUNTIME EVENTS · TOKEN CONTRACT» — PHASE F
   Требует 2.4.2 (SXTASK). Использует 2.4.0/2.4.1/2.4.3, если они есть.

   Token Contract перестаёт быть картинкой и становится журналом реальных
   переходов управления:

     SYNTHES → ROLE → SKILLS → [TOOL] → MODEL → SYNTHES

   ПРАВИЛО СЛОЯ (Section 8 + Section 20):
   событие выпускается ТОЛЬКО там, где код действительно что-то сделал.
   Типы без производителя объявлены, но спят и видны в SXEVT.coverage()
   с указанием причины. Ни один из них не выпускается «для красоты».

     ЖИВЫЕ    TASK_CREATED · ROLE_SELECTED · SKILLS_RESOLVED
              MODEL_REQUEST · MODEL_RESULT · MEMORY_WRITE
              TOOL_REQUEST · TOOL_RESULT · TASK_COMPLETED · TASK_FAILED
     СПЯЩИЕ   INTENT_RESOLVED · PLAN_CREATED  — нет классификатора и планировщика
              ROLE_ACCEPTED                   — в этом рантайме роль не
                                                «принимает» задачу, она
                                                выбирается и сразу работает;
                                                рукопожатия нет, рисовать его
                                                значило бы врать
              VALIDATION_STARTED/RESULT       — фаза G
              EXPERIENCE_RECORDED             — фаза H

   Подключение без обёрток: слой слушает CustomEvent 'sintez:task', который
   SXTASK уже рассылает, и достаёт подробности через SXTASK.get(). Плюс три
   точечных вызова в sendMsg и один в SXBUS.

   Диагностика: SXEVT.trace() · SXEVT.coverage() · SXEVT.list() · SXEVT.tokens()
   Откат:       удалить этот <script>; все вызовы защищены window.SXEVT
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.SXEVT) return;

  var V = '2.4.4';
  var KEY = 'sx_events_v1';
  var CAP = 400;
  var seq = 0;

  function lsGet(k) { try { return (window.LS && LS.get) ? LS.get(k) : null; } catch (e) { return null; } }
  function lsSet(k, v) { try { if (window.LS && LS.set) LS.set(k, v); } catch (e) {} }

  var log = lsGet(KEY) || [];
  if (!Array.isArray(log)) log = [];
  /* patch8: seq продолжается после перезагрузки. Раньше seq начинался с 0, а журнал оставался —
     новые события получали меньший seq, чем старые, и SXORB (глаза, частицы) их не видел. */
  for (var __i = 0; __i < log.length; __i++) { var __s = +(log[__i] && log[__i].seq) || 0; if (__s > seq) seq = __s; }

  var LIVE = ['TASK_CREATED', 'ROLE_SELECTED', 'SKILLS_RESOLVED', 'MODEL_REQUEST', 'MODEL_RESULT',
              'TOOL_REQUEST', 'TOOL_RESULT', 'MEMORY_WRITE', 'TASK_COMPLETED', 'TASK_FAILED'];
  var DORMANT = {
    INTENT_RESOLVED:    'классификатора намерения нет',
    PLAN_CREATED:       'планировщика нет',
    ROLE_ACCEPTED:      'роль не принимает задачу — в рантайме нет шага согласия',
    VALIDATION_STARTED: 'фаза G',
    VALIDATION_RESULT:  'фаза G',
    EXPERIENCE_RECORDED:'фаза H'
  };

  function uid() {
    try { if (window.crypto && crypto.randomUUID) return crypto.randomUUID().slice(0, 8); } catch (e) {}
    return (seq).toString(36) + Math.random().toString(36).slice(2, 6);
  }

  /* ── конверт события ───────────────────────────────────────────────────── */
  function emit(type, o) {
    if (DORMANT[type]) {                     /* защита от самообмана */
      console.warn('[SXEVT] тип ' + type + ' спящий: ' + DORMANT[type] + ' — событие не записано');
      return null;
    }
    o = o || {};
    var e = {
      id: uid(), seq: ++seq, ts: Date.now(),
      task_id: o.task_id || null,
      type: type,
      source: o.source || 'SYNTHES',
      target: o.target || null,
      status: o.status || 'ok',
      tokens: o.tokens || null,
      cost: o.cost || null,
      latency_ms: o.latency_ms === undefined ? null : o.latency_ms,
      ref: o.ref || null,
      error: o.error ? String(o.error).slice(0, 200) : null
    };
    log.push(e);
    if (log.length > CAP) log = log.slice(-CAP);
    lsSet(KEY, log);
    return e;
  }

  /* ── производные события из уже существующей рассылки SXTASK ───────────── */
  function onTask(ev) {
    var d = (ev && ev.detail) || {};
    if (!d.id || !window.SXTASK) return;
    var t = SXTASK.get(d.id);
    if (!t) return;

    if (d.type === 'TASK_CREATED') {
      emit('TASK_CREATED', { task_id: t.id, target: 'runtime',
                             ref: { chars: t.input.chars, session: t.session_id } });
      if (t.role)
        emit('ROLE_SELECTED', { task_id: t.id, source: 'SYNTHES', target: t.role.id,
                                ref: { name: t.role.name, autonomy: t.role.autonomy,
                                       level: t.risk && t.risk.level } });
      if (t.resolvedSkills && t.resolvedSkills.length)
        emit('SKILLS_RESOLVED', { task_id: t.id, source: t.role ? t.role.id : 'SYNTHES', target: 'skills',
                                  ref: { resolved: t.resolvedSkills.map(function (s) { return s.skill + ':' + s.source; }),
                                         rejected: (t.rejectedSkills || []).map(function (s) { return s.skill + ':' + s.reason; }) } });
      return;
    }

    if (d.type === 'TASK_COMPLETED' || d.type === 'TASK_FAILED') {
      /* MODEL_RESULT выпускается только если модель действительно отвечала */
      if (t.provider) {
        emit('MODEL_RESULT', {
          task_id: t.id, source: t.provider + '/' + (t.model || '—'), target: 'SYNTHES',
          status: t.status === 'completed' ? 'ok' : 'error',
          tokens: t.token_usage ? { in: t.token_usage.in, out: t.token_usage.out,
                                    estimated: t.token_usage.estimated } : null,
          cost: t.estimated_cost ? { usd: t.estimated_cost.usd, src: t.estimated_cost.src } : null,
          latency_ms: t.execution ? t.execution.latency_ms : null,
          error: t.error
        });
      }
      emit(d.type, { task_id: t.id, source: 'runtime', target: 'SYNTHES',
                     status: t.status === 'completed' ? 'ok' : 'error',
                     latency_ms: t.execution ? t.execution.latency_ms : null,
                     error: t.error });
    }
  }

  /* смена роли вручную — настоящее действие пользователя, вне задачи */
  function onRole(ev) {
    var d = (ev && ev.detail) || {};
    if (!d.role) return;
    emit('ROLE_SELECTED', { task_id: null, source: 'user', target: d.role, ref: { manual: true } });
  }

  try {
    window.addEventListener('sintez:task', onTask);
    window.addEventListener('sintez:role', onRole);
  } catch (e) {}

  /* ── публичные эмиттеры для точек, которые ничего не рассылают ─────────── */
  function modelRequest(taskId, route, attempt) {
    return emit('MODEL_REQUEST', {
      task_id: taskId, source: 'SYNTHES',
      target: attempt ? attempt : (route && route.provider ? route.provider + '/' + (route.model || '—') : null),
      ref: route ? { chain: route.chain, applied: route.applied,
                     reasons: (route.reasons || []).map(function (r) { return r.factor; }) } : null
    });
  }
  function memoryWrite(taskId, what) {
    return emit('MEMORY_WRITE', { task_id: taskId, source: 'SYNTHES', target: 'memory',
                                  ref: { kind: what || 'fact' } });
  }
  function toolRequest(taskId, op, ctx) {
    return emit('TOOL_REQUEST', { task_id: taskId, source: (ctx && ctx.role) || 'SYNTHES', target: op,
                                  ref: ctx || null });
  }
  function toolResult(taskId, op, rec) {
    return emit('TOOL_RESULT', { task_id: taskId, source: op, target: (rec && rec.role) || 'SYNTHES',
                                 status: rec && rec.status === 'ok' ? 'ok' : (rec && rec.status) || 'error',
                                 latency_ms: rec ? rec.ms : null,
                                 error: rec && rec.error, ref: rec ? { reason: rec.reason } : null });
  }

  /* ── обсервабильность: трасса строится ТОЛЬКО из записанных событий ────── */
  function trace(taskId) {
    if (!taskId && window.SXTASK && SXTASK.last()) taskId = SXTASK.last().id;
    var ev = log.filter(function (e) { return e.task_id === taskId; })
                .sort(function (a, b) { return a.seq - b.seq; });
    if (!ev.length) { console.log('[SXEVT] событий по задаче нет'); return []; }
    var t0 = ev[0].ts;
    var L = [];
    ev.forEach(function (e) {
      var line = '+' + String(e.ts - t0).padStart(6) + 'мс  ' + e.type.padEnd(16) +
                 (e.source || '') + (e.target ? ' → ' + e.target : '');
      if (e.tokens) line += '   [' + e.tokens.in + '/' + e.tokens.out + ' ток' +
                            (e.tokens.estimated ? ', оценка' : '') + ']';
      if (e.cost) line += ' [' + (e.cost.usd === null ? 'цена неизв.' : '$' + e.cost.usd.toFixed(6)) + ' ' + e.cost.src + ']';
      if (e.status !== 'ok') line += '   ' + e.status.toUpperCase();
      if (e.error) line += '  ' + e.error;
      L.push(line);
      if (e.ref && e.ref.resolved) L.push('                    навыки: ' + e.ref.resolved.join(', '));
      if (e.ref && e.ref.rejected && e.ref.rejected.length) L.push('                    отклонено: ' + e.ref.rejected.join(', '));
      if (e.ref && e.ref.chain) L.push('                    цепочка: ' + e.ref.chain.join(' → ') +
                                       (e.ref.applied ? ' (переупорядочена)' : ''));
    });
    console.log('%c' + L.join('\n'), 'font-family:monospace');
    return ev;
  }

  function coverage() {
    var used = {};
    log.forEach(function (e) { used[e.type] = (used[e.type] || 0) + 1; });
    var rows = LIVE.map(function (k) {
      return { тип: k, состояние: 'живой', записано: used[k] || 0, причина: '' };
    }).concat(Object.keys(DORMANT).map(function (k) {
      return { тип: k, состояние: 'спящий', записано: 0, причина: DORMANT[k] };
    }));
    if (console.table) console.table(rows); else console.log(rows);
    return rows;
  }

  /* Token Contract — свод по реальному расходу, без выдуманной точности */
  function tokens(taskId) {
    var ev = log.filter(function (e) {
      return e.type === 'MODEL_RESULT' && (!taskId || e.task_id === taskId) && e.tokens;
    });
    var tin = 0, tout = 0, est = 0, usd = 0, known = 0;
    ev.forEach(function (e) {
      tin += e.tokens.in || 0; tout += e.tokens.out || 0;
      if (e.tokens.estimated) est++;
      if (e.cost && e.cost.usd !== null) { usd += e.cost.usd; known++; }
    });
    return { exchanges: ev.length, in: tin, out: tout, total: tin + tout,
             estimated_exchanges: est,
             cost_usd: known ? usd : null,
             cost_covered: known + '/' + ev.length };
  }

  function selftest() {
    var rows = [], ok = true;
    function t(n, c, note) { rows.push({ test: n, ok: !!c, note: note || '' }); if (!c) ok = false; }

    var before = log.length;
    var e = emit('TASK_CREATED', { task_id: '__st__', target: 'runtime' });
    t('emit пишет конверт', !!e && log.length === before + 1);
    t('конверт полон', e && e.id && e.seq && e.ts && e.type && 'status' in e && 'tokens' in e);

    var d = emit('PLAN_CREATED', { task_id: '__st__' });
    t('спящий тип не выпускается', d === null, 'PLAN_CREATED заблокирован');
    var d2 = emit('ROLE_ACCEPTED', { task_id: '__st__' });
    t('ROLE_ACCEPTED заблокирован', d2 === null, 'шага согласия в рантайме нет');

    emit('MODEL_RESULT', { task_id: '__st__', source: 'xai/grok-4.6', target: 'SYNTHES',
                           tokens: { in: 100, out: 50, estimated: false },
                           cost: { usd: 0.0005, src: 'DEFAULT' }, latency_ms: 900 });
    var tk = tokens('__st__');
    t('token contract считает по событиям', tk.total === 150 && tk.exchanges === 1);
    t('покрытие цены честное', tk.cost_covered === '1/1');

    emit('MODEL_RESULT', { task_id: '__st__', source: 'x/y', target: 'SYNTHES',
                           tokens: { in: 10, out: 10, estimated: true },
                           cost: { usd: null, src: 'UNKNOWN' } });
    tk = tokens('__st__');
    t('неизвестная цена не прибавляется', tk.cost_covered === '1/2' && tk.estimated_exchanges === 1);

    t('трасса строится из событий', trace('__st__').length >= 3);
    t('покрытие перечисляет спящие',
      coverage().filter(function (r) { return r.состояние === 'спящий'; }).length === Object.keys(DORMANT).length);

    log = log.filter(function (x) { return x.task_id !== '__st__'; });
    lsSet(KEY, log);

    t('кольцевой буфер ограничен', log.length <= CAP, 'CAP=' + CAP);
    t('слушает рассылку SXTASK', typeof window.SXTASK !== 'undefined');
    t('подключён к sendMsg',
      typeof window.sendMsg === 'function' && String(window.sendMsg.__sxOrig || window.sendMsg).indexOf('SXEVT') >= 0);

    return { ok: ok, rows: rows, version: V };
  }

  window.SXEVT = {
    V: V, LIVE: LIVE, DORMANT: DORMANT,
    emit: emit, modelRequest: modelRequest, memoryWrite: memoryWrite,
    toolRequest: toolRequest, toolResult: toolResult,
    list: function (n) { return log.slice(-(n || 40)); },
    byTask: function (id) { return log.filter(function (e) { return e.task_id === id; }); },
    trace: trace, coverage: coverage, tokens: tokens, selftest: selftest,
    clear: function () { log = []; lsSet(KEY, log); return true; },
    off: function () {
      try { window.removeEventListener('sintez:task', onTask); window.removeEventListener('sintez:role', onRole); } catch (e) {}
      delete window.SXEVT; console.log('[SXEVT] выключен');
    }
  };
})();
