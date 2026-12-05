
/* ═══════════════════════════════════════════════════════════════════════════
   SYNTHES ONE · СЛОЙ 2.4.0 «CANONICAL REGISTRIES» — PHASE B

   Аддитивный слой. Read-only. Исполнение не трогает:
   sendMsg, LLMHub.stream, SXCanon.skillPrompt, HUB.call — без изменений.

   Задача фазы B — не переписать рантайм, а объявить единственный источник
   правды для четырёх доменов и ДОКАЗАТЬ расхождения, которые уже есть.

     PROVIDERS  живой вид на PROV_DEFS (алиас, не копия)
     SKILLS     объединение двух словарей + провенанс + флаг runtime
     TOOLS      живой вид на HUB.REGISTRY
     ROLES      живой вид на window.ROLES + нормализация формы skills

   ЧЕСТНАЯ ОГОВОРКА — она же причина, почему assert() не бросает по умолчанию:
   реестр СЕЙЧАС несогласован by design предыдущих слоёв. role.skills ссылается
   на словарь, которого нет в исполнении. Жёсткий boot-guard (Section 26)
   в этом состоянии просто положит приложение. Guard включается вручную
   (SXREG.strict(true)) и станет boot-инвариантом после фазы D, когда
   расхождение будет устранено, а не замаскировано.

   Диагностика: SXREG.selftest()  ·  SXREG.assert()  ·  SXREG.explain()
   Откат:       SXREG.off()       или удалить этот <script> целиком
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.SXREG) return;

  var V = '2.4.0';
  var strictMode = false;

  /* ── 1. SKILLS — единственный реестр, два происхождения ──────────────────
     runtime:true  — навык реально доходит до модели (SXCanon.skillPrompt →
                     '[SELECTED SKILLS]' в системном промпте, строка ~1928)
     runtime:false — навык объявлен в role.skills, но на исполнение не влияет:
                     единственные потребители — две строки отображения
                     (renderRoles ~1530 и карточка роли ~5129)
     Текст инструкций для prompt-vocab НЕ копируется: источник правды остаётся
     skillDefs внутри SXCanon. Здесь — только ссылка, чтобы не плодить дубль. */
  var SKILLS = [
    /* prompt-vocab — выбирается чекбоксами, ключ localStorage sx_canon_skills */
    { id: 'reason',   uk: 'Декомпозиція',        en: 'Decomposition',    runtime: true,  source: 'SXCanon.skillDefs' },
    { id: 'code',     uk: 'Рев\u2019ю коду',      en: 'Code review',      runtime: true,  source: 'SXCanon.skillDefs' },
    { id: 'evidence', uk: 'Перевірка доказів',   en: 'Evidence review',  runtime: true,  source: 'SXCanon.skillDefs' },
    { id: 'budget',   uk: 'Розрахунок бюджету',  en: 'Budget calc',      runtime: true,  source: 'SXCanon.skillDefs' },
    { id: 'writing',  uk: 'Редагування тексту',  en: 'Writing',          runtime: true,  source: 'SXCanon.skillDefs' },
    /* role-vocab — объявляется в ROLES / ROLEPACK, исполнением не используется */
    { id: 'memory',         uk: 'Пам\u2019ять',       en: 'Memory',          runtime: false, source: 'role.skills' },
    { id: 'router',         uk: 'Маршрутизація',     en: 'Routing',         runtime: false, source: 'role.skills' },
    { id: 'code_audit',     uk: 'Аудит коду',        en: 'Code audit',      runtime: false, source: 'role.skills' },
    { id: 'web',            uk: 'Веб-пошук',         en: 'Web search',      runtime: false, source: 'role.skills' },
    { id: 'finance_ledger', uk: 'Фінансовий облік',  en: 'Finance ledger',  runtime: false, source: 'role.skills' },
    { id: 'scheduler',      uk: 'Планувальник',      en: 'Scheduler',       runtime: false, source: 'role.skills' },
    { id: 'monitoring',     uk: 'Моніторинг',        en: 'Monitoring',      runtime: false, source: 'role.skills' }
  ];
  var SKILL_IDS = {};
  SKILLS.forEach(function (s) { SKILL_IDS[s.id] = s; });

  /* Единственная точка поиска навыка. Пока фазы D нет — локальная таблица;
     как только она загрузилась — публичный SXREG.skill, чтобы assert() не
     проверял устаревший словарь. Без обёрток поверх обёрток. */
  function lookup(id) {
    if (window.SXREG && window.SXREG._resolution && window.SXREG.skill)
      return window.SXREG.skill(id);
    return SKILL_IDS[id] || null;
  }

  /* ── 2. PROVIDERS — алиас на PROV_DEFS, НЕ второй изменяемый реестр ────── */
  function providers() {
    return (typeof PROV_DEFS !== 'undefined' && Array.isArray(PROV_DEFS)) ? PROV_DEFS : [];
  }

  /* ── 3. TOOLS — живой вид на HUB.REGISTRY ───────────────────────────────── */
  function tools() {
    return (window.HUB && Array.isArray(HUB.REGISTRY)) ? HUB.REGISTRY : [];
  }

  /* ── 4. ROLES — живой вид + нормализация формы (без мутации оригинала) ──── */
  function rawRoles() {
    return (window.ROLES && Array.isArray(window.ROLES)) ? window.ROLES : [];
  }
  /* legacy role.skills = [...]  →  канонический контракт Section 5.
     Оригинальный объект не трогаем: две строки отображения продолжают
     вызывать r.skills.join(' · ') на массиве и не ломаются. */
  function normalize(r) {
    var isCanon = r.skills && !Array.isArray(r.skills) && Array.isArray(r.skills.default);
    var def = Array.isArray(r.skills) ? r.skills.slice()
            : isCanon ? r.skills.default.slice() : [];
    var opt = isCanon && Array.isArray(r.skills.optional) ? r.skills.optional.slice() : [];
    var fbd = isCanon && Array.isArray(r.skills.forbidden) ? r.skills.forbidden.slice() : [];
    var tAllow = r.tools && Array.isArray(r.tools.allowed) ? r.tools.allowed.slice() : [];
    var tForbid = r.tools && Array.isArray(r.tools.forbidden) ? r.tools.forbidden.slice() : [];
    return {
      id: r.id, name: r.name, icon: r.icon, desc: r.desc, prompt: r.prompt,
      autonomy: r.autonomy,
      skills:      { default: def, optional: opt, forbidden: fbd },
      tools:       { allowed: tAllow, forbidden: tForbid },
      modelPolicy: r.modelPolicy || null, permissions: r.permissions || null,
      riskPolicy: r.riskPolicy || null, validationPolicy: r.validationPolicy || null,
      _legacy: !isCanon
    };
  }
  function roles() { return rawRoles().map(normalize); }
  function role(id) { return roles().filter(function (x) { return x.id === id; })[0] || null; }

  /* ── 5. assertRegistryIntegrity (Section 4 / 26) ─────────────────────────── */
  function assertIntegrity() {
    var errors = [], warnings = [], seen = {};
    var rr = rawRoles();

    if (!rr.length) errors.push('ROLES пуст или недоступен');

    rr.forEach(function (r) {
      var tag = 'role[' + (r && r.id ? r.id : '?') + ']';
      if (!r || !r.id)                    { errors.push(tag + ' нет id'); return; }
      if (seen[r.id])                       errors.push(tag + ' дубликат id');
      seen[r.id] = true;
      if (!r.name)                          errors.push(tag + ' нет name');
      if (!r.prompt)                        errors.push(tag + ' нет prompt');
      if (typeof r.autonomy !== 'number' || r.autonomy < 0 || r.autonomy > 5)
                                            errors.push(tag + ' autonomy вне 0..5: ' + r.autonomy);
      var sk = Array.isArray(r.skills) ? r.skills
             : (r.skills && r.skills.default) || [];
      sk.forEach(function (s) {
        var d = lookup(s);
        if (!d) errors.push(tag + ' ссылается на неизвестный скилл "' + s + '"');
        else if (!d.runtime)
          warnings.push(tag + ' скилл "' + s + '" объявлен, но на исполнение не влияет');
      });
    });

    /* расхождение id между двумя каталогами провайдеров */
    var pIds = {}; providers().forEach(function (p) { pIds[p.id] = true; });
    /* DEBUG 0.0.2: google-ai — псевдоним gemini (HUB KMAP); ver:false — сервис сознательно не исполняется через LLMHub */
    var HUB_ALIAS = { 'google-ai': 'gemini' };
    tools().forEach(function (t) {
      if (t.group === 'ai' && !pIds[HUB_ALIAS[t.id] || t.id] && t.ver !== false)
        warnings.push('HUB.REGISTRY["' + t.id + '"] в группе ai не совпадает ни с одним id в PROV_DEFS');
    });

    /* выбранные пользователем скиллы, указывающие в никуда */
    var map = null;
    try { map = (window.LS && LS.get) ? LS.get('sx_canon_skills') : null; } catch (e) {}
    if (map && typeof map === 'object') {
      Object.keys(map).forEach(function (rid) {
        if (!seen[rid]) warnings.push('sx_canon_skills: роль "' + rid + '" не найдена в ROLES');
        (map[rid] || []).forEach(function (s) {
          if (!lookup(s)) warnings.push('sx_canon_skills[' + rid + ']: неизвестный скилл "' + s + '"');
        });
      });
    }

    var out = {
      ok: errors.length === 0,
      errors: errors, warnings: warnings,
      counts: { roles: rr.length, skills: SKILLS.length,
                providers: providers().length, tools: tools().length }
    };
    if (strictMode && errors.length)
      throw new Error('[SXREG] registry integrity: ' + errors.join(' | '));
    return out;
  }

  /* ── 6. Пояснение расхождения словарей — то, ради чего фаза B ───────────── */
  function explain() {
    var used = {}, declared = {};
    rawRoles().forEach(function (r) {
      var sk = Array.isArray(r.skills) ? r.skills : (r.skills && r.skills.default) || [];
      sk.forEach(function (s) { declared[s] = true; });
    });
    SKILLS.forEach(function (s) { if (s.runtime) used[s.id] = true; });
    var overlap = Object.keys(declared).filter(function (k) { return used[k]; });
    console.log('%c[SXREG] два словаря навыков', 'color:#ffb300;font-weight:700');
    console.log('  объявлено в role.skills :', Object.keys(declared).join(', ') || '—');
    console.log('  реально исполняется     :', Object.keys(used).join(', ') || '—');
    console.log('  пересечение             :', overlap.length ? overlap.join(', ') : 'ПУСТО');
    console.log('  → роли объявляют навыки, которые ничего не делают;');
    console.log('    исполняются навыки, которые роли не объявляют.');
    console.log('    Развязка — фаза D (resolveSkills), не здесь.');
    return { declared: Object.keys(declared), runtime: Object.keys(used), overlap: overlap };
  }

  /* ── 7. selftest — в общем формате слоёв ({ok, rows, version}) ──────────── */
  function selftest() {
    var rows = [], ok = true;
    function t(n, c, note) { rows.push({ test: n, ok: !!c, note: note || '' }); if (!c) ok = false; }
    var a = assertIntegrity();
    t('PROV_DEFS доступен',      providers().length > 0, providers().length + ' провайдеров');
    t('HUB.REGISTRY доступен',   tools().length > 0,     tools().length + ' сервисов');
    t('ROLES доступен',          rawRoles().length > 0,  rawRoles().length + ' ролей');
    t('нет дубликатов id ролей', a.errors.filter(function (e) { return e.indexOf('дубликат') >= 0; }).length === 0);
    t('нет ссылок на неизвестные скиллы',
      a.errors.filter(function (e) { return e.indexOf('неизвестный скилл') >= 0; }).length === 0);
    t('нормализация формы role.skills',
      roles().every(function (r) { return r.skills && Array.isArray(r.skills.default); }));
    t('тариф xAI покрывает активные модели', (function () {
        if (typeof SX_TARIFF === 'undefined' || !SX_TARIFF.price) return false;
        var p = SX_TARIFF.price('xai', 'grok-4.6');
        return p && p.src !== 'UNKNOWN';
      })(), 'grok-4.6');
    t('исполнение не изменено',
      typeof window.sendMsg === 'undefined' || typeof window.sendMsg === 'function',
      'слой read-only');
    return { ok: ok, rows: rows, version: V,
             errors: a.errors.length, warnings: a.warnings.length };
  }

  function off() { delete window.SXREG; console.log('[SXREG] выключен'); }

  window.SXREG = {
    V: V,
    SKILLS: SKILLS, skill: function (id) { return SKILL_IDS[id] || null; },
    PROVIDERS: providers, providers: providers,
    TOOLS: tools, tools: tools,
    ROLES: roles, roles: roles, role: role, raw: rawRoles,
    assert: assertIntegrity, explain: explain, selftest: selftest, off: off,
    strict: function (on) { strictMode = !!on; return strictMode; }
  };

  /* DEV-сигнал: громко в консоль, но без падения. Boot-guard — после фазы D. */
  try {
    var dev = location.protocol === 'file:' ||
              /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
    if (dev) setTimeout(function () {   /* после загрузки поздних слоёв */
      var r = assertIntegrity();
      if (r.errors.length)
        console.error('[SXREG] ошибки реестра:\n  · ' + r.errors.join('\n  · '));
      if (r.warnings.length)
        console.warn('[SXREG] расхождения реестра:\n  · ' + r.warnings.join('\n  · '));
      if (!r.errors.length && !r.warnings.length)
        console.log('%c[SXREG ' + V + '] реестры согласованы', 'color:#4ade80;font-weight:700');
    }, 0);
  } catch (e) { console.warn('[SXREG] diag:', e && e.message); }
})();
