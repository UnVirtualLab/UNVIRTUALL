
/* ═══════════════════════════════════════════════════════════════════════════
   SYNTHES ONE · СЛОЙ 2.4.1 «SKILL RESOLUTION» — PHASE D
   Требует слой 2.4.0 «CANONICAL REGISTRIES» (SXREG).

   РЕШЕНИЕ РАЗВИЛКИ: канонический словарь — role.skills.
   Семь идентификаторов из ролей получают реальные инструкции и впервые
   доходят до модели. Чекбоксы становятся optional поверх дефолтов роли,
   а не независимым вторым словарём.

   Ничего из работающего не удалено:
     code   → алиас на code_audit       (инструкция сохранена дословно)
     budget → алиас на finance_ledger   (инструкция сохранена дословно)
     reason · evidence · writing — остаются каноническими навыками:
     в семёрке ролей им нет эквивалента, а выбросить рабочую функцию нельзя.
   Итого канонический словарь — 10 навыков, 2 legacy-алиаса.

   Порядок разрешения (Section 6):
     role.skills.default → intent → pinned (чекбоксы) → mandatory
     → дедупликация → отсев неизвестных → вето forbidden → провенанс

   Диагностика: SXREG.resolve()  ·  SXREG.lastResolution()  ·  SXREG.selftest()
   Политика:    SXREG.forbid(roleId, skillId)  ·  SXREG.allow(roleId, skillId)
   Откат:       удалить этот <script> — строка 1936 сама вернётся на SXCanon
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (!window.SXREG) { console.warn('[SXRES] нет слоя SXREG 2.4.0 — пропуск'); return; }
  if (window.SXREG._resolution) return;

  var V = '2.4.1';
  var K_FORBID = 'sx_role_forbidden_v1';
  var K_QUAR   = 'sx_skill_quarantine_v1';

  function lsGet(k) { try { return (window.LS && LS.get) ? LS.get(k) : null; } catch (e) { return null; } }
  function lsSet(k, v) { try { if (window.LS && LS.set) LS.set(k, v); } catch (e) {} }

  /* ── 1. КАНОНИЧЕСКИЙ СЛОВАРЬ ─────────────────────────────────────────────
     runtime:true у всех — в этом и смысл фазы: объявленное исполняется.
     Инструкции reason/evidence/writing/code/budget взяты дословно из
     skillDefs, чтобы поведение существующих чекбоксов не изменилось. */
  var CANON = [
    { id: 'memory',         uk: 'Пам\u2019ять',       en: 'Memory',
      prompt: 'Use stored context explicitly. State what is remembered and what is assumed.' },
    { id: 'router',         uk: 'Маршрутизація',     en: 'Routing',
      prompt: 'Name the chosen route and why it fits the task before acting on it.' },
    { id: 'code_audit',     uk: 'Аудит коду',        en: 'Code audit',
      prompt: 'Review code for correctness, regressions and a minimal fix.' },
    { id: 'web',            uk: 'Веб-пошук',         en: 'Web search',
      prompt: 'Prefer primary sources. Mark anything unverified as unverified.' },
    { id: 'finance_ledger', uk: 'Фінансовий облік',  en: 'Finance ledger',
      prompt: 'Show units, assumptions and reproducible calculations.' },
    { id: 'scheduler',      uk: 'Планувальник',      en: 'Scheduler',
      prompt: 'Give ordered steps with priorities and explicit done-criteria.' },
    { id: 'monitoring',     uk: 'Моніторинг',        en: 'Monitoring',
      prompt: 'Report observed state and its source. Do not present expected state as observed.' },
    { id: 'reason',         uk: 'Декомпозиція',      en: 'Decomposition',
      prompt: 'Break the task into verifiable steps.' },
    { id: 'evidence',       uk: 'Перевірка доказів', en: 'Evidence review',
      prompt: 'Separate supported facts, assumptions and unresolved questions. Never invent sources.' },
    { id: 'writing',        uk: 'Редагування тексту',en: 'Writing',
      prompt: 'Use clear natural language and preserve the user intent.' }
  ];
  var ALIAS = { code: 'code_audit', budget: 'finance_ledger' };

  var BY_ID = {};
  CANON.forEach(function (s) { s.runtime = true; s.source = 'canonical'; BY_ID[s.id] = s; });

  function canonId(id) { return BY_ID[id] ? id : (ALIAS[id] || null); }

  /* ── 2. МИГРАЦИЯ LEGACY-СОСТОЯНИЯ (fail-soft, Acceptance Test 31) ─────────
     Правится только пользовательский слепок sx_canon_skills.
     Канонический реестр не трогается никогда. */
  function migrate() {
    var map = lsGet('sx_canon_skills');
    if (!map || typeof map !== 'object') return { changed: 0, quarantined: [] };
    var roleIds = {}, quar = [], changed = 0;
    SXREG.raw().forEach(function (r) { if (r && r.id) roleIds[r.id] = true; });

    Object.keys(map).forEach(function (rid) {
      if (!roleIds[rid]) { quar.push({ role: rid, reason: 'unknown-role', skills: map[rid] }); delete map[rid]; changed++; return; }
      var out = [];
      (map[rid] || []).forEach(function (s) {
        var c = canonId(s);
        if (!c) { quar.push({ role: rid, reason: 'unknown-skill', skill: s }); changed++; return; }
        if (c !== s) changed++;
        if (out.indexOf(c) < 0) out.push(c);
      });
      map[rid] = out;
    });

    if (changed) {
      lsSet('sx_canon_skills', map);
      if (quar.length) lsSet(K_QUAR, (lsGet(K_QUAR) || []).concat(quar).slice(-200));
    }
    return { changed: changed, quarantined: quar };
  }

  /* ── 3. ПОЛИТИКА FORBIDDEN — объявляется пользователем, не выдумывается ── */
  function forbidden(roleId) {
    var t = lsGet(K_FORBID) || {};
    return Array.isArray(t[roleId]) ? t[roleId] : [];
  }
  function forbid(roleId, skillId) {
    var t = lsGet(K_FORBID) || {}, a = t[roleId] || [];
    if (a.indexOf(skillId) < 0) a.push(skillId);
    t[roleId] = a; lsSet(K_FORBID, t); return a;
  }
  function allow(roleId, skillId) {
    var t = lsGet(K_FORBID) || {}, a = t[roleId] || [];
    t[roleId] = a.filter(function (x) { return x !== skillId; });
    lsSet(K_FORBID, t); return t[roleId];
  }

  /* ── 4. resolveSkills — чистая функция, провенанс сохраняется ───────────── */
  var last = null;

  function resolveSkills(opts) {
    opts = opts || {};
    var r = opts.role || null;
    if (typeof r === 'string') r = SXREG.role(r);
    if (!r && window.activeRole) r = SXREG.role(window.activeRole.id);
    if (!r) r = { id: '?', skills: { default: [], forbidden: [] } };

    var deny = {}, seen = {}, resolved = [], rejected = [];
    forbidden(r.id).concat((r.skills && r.skills.forbidden) || [])
      .forEach(function (s) { var c = canonId(s); if (c) deny[c] = true; });

    function take(list, source) {
      (list || []).forEach(function (raw) {
        var c = canonId(raw);
        if (!c)        { rejected.push({ skill: raw, source: source, reason: 'unknown' });   return; }
        if (deny[c])   { rejected.push({ skill: c,   source: source, reason: 'forbidden' }); return; }
        if (seen[c])   return;
        seen[c] = true;
        resolved.push({ skill: c, source: source });
      });
    }

    take((r.skills && r.skills.default) || [], 'role-default');
    take(opts.intentSkills,    'intent');
    if (opts.pinnedSkills) take(opts.pinnedSkills, 'pinned');
    else {
      var map = lsGet('sx_canon_skills') || {};
      take(map[r.id] || [], 'pinned');
    }
    take(opts.mandatorySkills, 'mandatory');

    last = {
      role: r.id, ts: Date.now(),
      resolved: resolved, rejected: rejected,
      ids: resolved.map(function (x) { return x.skill; })
    };
    return last;
  }

  /* ── 5. Сборка промпта — единственная точка, где результат уходит в модель */
  function skillPrompt(opts) {
    var res = resolveSkills(opts);
    return res.resolved.map(function (x) {
      var s = BY_ID[x.skill];
      return s ? s.prompt : '';
    }).filter(Boolean).join('\n');
  }

  /* ── 6. Замена словаря в SXREG + расширение селф-теста ──────────────────── */
  var prevSelftest = SXREG.selftest;

  function selftest() {
    var rows = [], ok = true;
    function t(n, c, note) { rows.push({ test: n, ok: !!c, note: note || '' }); if (!c) ok = false; }

    var base = null;
    try { base = prevSelftest(); } catch (e) {}
    if (base && base.rows) base.rows.forEach(function (r) { rows.push(r); if (!r.ok) ok = false; });

    var a = SXREG.assert();
    t('нет навыков без runtime-привязки',
      a.warnings.filter(function (w) { return w.indexOf('на исполнение не влияет') >= 0; }).length === 0,
      'фаза D замкнула словарь');

    /* Acceptance Test 32 — forbidden не проходит резолвер */
    var synth = { id: '__t__', skills: { default: ['memory'], forbidden: ['code_audit'] } };
    var r32 = resolveSkills({ role: synth, intentSkills: ['code_audit'], pinnedSkills: [] });
    t('forbidden отклоняется резолвером',
      r32.ids.indexOf('code_audit') < 0 &&
      r32.rejected.some(function (x) { return x.skill === 'code_audit' && x.reason === 'forbidden'; }),
      'intent пытался включить code_audit');

    /* неизвестный навык не проходит */
    var r33 = resolveSkills({ role: synth, intentSkills: ['nonexistent-skill'], pinnedSkills: [] });
    t('неизвестный навык отклоняется',
      r33.ids.indexOf('nonexistent-skill') < 0 &&
      r33.rejected.some(function (x) { return x.reason === 'unknown'; }));

    /* legacy-алиасы работают */
    t('алиас code → code_audit',   canonId('code') === 'code_audit');
    t('алиас budget → finance_ledger', canonId('budget') === 'finance_ledger');

    /* дедупликация + провенанс */
    var r34 = resolveSkills({ role: { id: '__d__', skills: { default: ['memory'], forbidden: [] } },
                              intentSkills: ['memory'], pinnedSkills: ['memory'] });
    t('дедупликация', r34.ids.length === 1 && r34.ids[0] === 'memory');
    t('провенанс сохранён', r34.resolved[0].source === 'role-default');

    /* роль core реально получает инструкции */
    var core = SXREG.role('core');
    t('core даёт непустой skillPrompt', core ? skillPrompt({ role: core, pinnedSkills: [] }).length > 0 : false);

    t('исполнение подключено',
      typeof SXREG.skillPrompt === 'function', 'строка 1936 читает SXREG');

    return { ok: ok, rows: rows, version: V };
  }

  /* публикуем канонический словарь как единственный источник правды */
  SXREG.SKILLS = CANON;
  SXREG.ALIAS  = ALIAS;
  SXREG.skill  = function (id) { var c = canonId(id); return c ? BY_ID[c] : null; };
  SXREG.resolveSkills   = resolveSkills;
  SXREG.resolve         = resolveSkills;
  SXREG.lastResolution  = function () { return last; };
  SXREG.skillPrompt     = skillPrompt;
  SXREG.forbid          = forbid;
  SXREG.allow           = allow;
  SXREG.forbidden       = forbidden;
  SXREG.quarantine      = function () { return lsGet(K_QUAR) || []; };
  SXREG.selftest        = selftest;
  SXREG._resolution     = V;

  var m = migrate();
  if (m.changed)
    console.log('[SXRES ' + V + '] мигрировано записей выбора навыков: ' + m.changed +
                (m.quarantined.length ? ', в карантин: ' + m.quarantined.length : ''));
})();
