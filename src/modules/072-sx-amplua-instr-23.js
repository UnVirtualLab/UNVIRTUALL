
/* ═══ SYNTHES CORE 2.3 · АМПЛУА ≠ ИНСТРУКЦИИ ═══
   АМПЛУА     = вычисление: какие модели и провайдеры работают в специальности
                (слоты SX_ROLE_MODELS, совместимость, статистика). Без промпта и навыков.
   ИНСТРУКЦИЯ = что делать: промпт (версии SXNEXT.PROMPTS) + навыки + инструменты.
                Хранилище sx_instr_v1; переносится в ROLES[i].skills / .tools,
                поэтому SXREG, SX_RUNTIME.compose и триада работают без правок.
   ROLES остаётся совместимым видом для старого кода.
   Диагностика: SXAMP.selftest()   Откат: SXAMP.off() или удалить этот <script>. */
(function () {
  'use strict';
  if (window.SXAMP) return;
  var KEY = 'sx_instr_v1', V = '2.3.0';
  function $(id) { return document.getElementById(id); }
  function bi(u, e) { return window.SXCanon ? SXCanon.bi(u, e) : u; }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} }
  function roles() { return (window.ROLES && Array.isArray(window.ROLES)) ? window.ROLES : []; }
  function role(id) { return roles().filter(function (r) { return r.id === id; })[0] || null; }
  function arr(x) { return Array.isArray(x) ? x.slice() : (x && Array.isArray(x.default) ? x.default.slice() : []); }
  var st = load();

  /* первый запуск: навыки из старого role.skills переезжают в инструкцию */
  function ensure(r) {
    if (!st[r.id]) st[r.id] = { skills: arr(r.skills), tools: { allowed: [], forbidden: [] }, ts: Date.now() };
    if (!st[r.id].tools) st[r.id].tools = { allowed: [], forbidden: [] };
    return st[r.id];
  }
  function apply(r) {
    var e = ensure(r);
    r.skills = e.skills.slice();                                   /* массив: старые экраны делают .join */
    r.tools = { allowed: e.tools.allowed.slice(), forbidden: e.tools.forbidden.slice() };
  }
  function install() { roles().forEach(apply); save(); }

  function skillCatalog() {
    var list = (window.SXREG && Array.isArray(SXREG.SKILLS)) ? SXREG.SKILLS : [];
    return list.map(function (s) { return { id: s.id, name: bi(s.uk || s.id, s.en || s.id) }; });
  }
  function toolCatalog() {
    var list = (window.HUB && Array.isArray(HUB.REGISTRY)) ? HUB.REGISTRY : [];
    return list.map(function (t) { return { id: t.id, name: t.name || t.id }; });
  }

  /* публичные виды */
  function amp(id) {
    var r = role(id); if (!r) return null;
    var slots = []; try { slots = SX_ROLE_MODELS.getSlots(id).filter(Boolean); } catch (e) {}
    return { id: r.id, name: r.name, icon: r.icon, desc: r.desc, slots: slots };
  }
  function instr(id) {
    var r = role(id); if (!r) return null;
    var e = ensure(r), p = (window.SXNEXT && SXNEXT.PROMPTS) ? SXNEXT.PROMPTS.get(id) : { text: r.prompt, v: 0 };
    return { role: id, prompt: p.text, version: p.v, skills: e.skills.slice(), tools: JSON.parse(JSON.stringify(e.tools)) };
  }

  /* ── редактор навыков и инструментов под редактором промпта ── */
  function curId() {
    var s = document.querySelector('#view-instructions [data-nx="i-role"]');
    return (s && s.value) || (window.activeRole && activeRole.id) || 'core';
  }
  function renderEd() {
    var panel = $('view-instructions'); if (!panel || panel.hidden) return;
    var host = $('sxamp-ed');
    if (!host) { host = document.createElement('div'); host.id = 'sxamp-ed'; panel.appendChild(host); }
    var id = curId(), r = role(id); if (!r) { host.innerHTML = ''; return; }
    var e = ensure(r), a = amp(id);
    function ck(kind, it, on) {
      return '<label class="task-item"><input type="checkbox" data-amp="' + kind + '" data-id="' + esc(it.id) + '"' + (on ? ' checked' : '') + '><span>' + esc(it.name) + '</span></label>';
    }
    host.innerHTML = '<hr style="border:0;border-top:1px solid rgba(168,85,247,.15);margin:18px 0 12px">' +
      '<div class="sec-ttl">' + bi('НАВИЧКИ ІНСТРУКЦІЇ', 'INSTRUCTION SKILLS') + ' · ' + esc(r.name) + '</div>' +
      (skillCatalog().map(function (s) { return ck('skill', s, e.skills.indexOf(s.id) >= 0); }).join('') || '<p class="empty-state">—</p>') +
      '<div class="sec-ttl" style="margin-top:14px">' + bi('ІНСТРУМЕНТИ', 'TOOLS') + '</div>' +
      '<div style="font-size:11px;color:rgba(255,255,255,.42);margin-bottom:6px">' + bi('Дозвіл в інструкції — це опис, не право. Право перевіряє runtime.', 'Allowing a tool here describes it; the runtime still checks the right.') + '</div>' +
      (toolCatalog().map(function (t) { return ck('tool', t, e.tools.allowed.indexOf(t.id) >= 0); }).join('') || '<p class="empty-state">—</p>') +
      '<div style="font-size:11px;color:rgba(255,255,255,.42);margin-top:12px">' + bi('Моделі амплуа: ', 'Persona models: ') +
      esc(a.slots.length ? a.slots.map(function (x) { return x.prov + '/' + x.model; }).join(' · ') : bi('загальний ланцюжок', 'general chain')) + '</div>';
  }
  function onChange(ev) {
    var t = ev.target;
    if (t.dataset && t.dataset.nx === 'i-role') { setTimeout(renderEd, 30); return; }
    if (!t.dataset || !t.dataset.amp) return;
    var r = role(curId()); if (!r) return;
    var e = ensure(r), list = t.dataset.amp === 'skill' ? e.skills : e.tools.allowed, id = t.dataset.id;
    var i = list.indexOf(id);
    if (t.checked && i < 0) list.push(id); if (!t.checked && i >= 0) list.splice(i, 1);
    if (t.dataset.amp === 'tool') e.tools.forbidden = e.tools.forbidden.filter(function (x) { return x !== id; });
    e.ts = Date.now(); apply(r); save();
    try { if (typeof renderRoles === 'function') renderRoles(); } catch (_) {}
    try { window.dispatchEvent(new CustomEvent('sintez:role', { detail: { role: r.id } })); } catch (_) {}
  }

  /* вкладка открылась → отрисовать промпт (SXNEXT) и наш блок */
  var mo = null;
  function watch() {
    var p = $('view-instructions'); if (!p || mo) return;
    mo = new MutationObserver(function () {
      if (p.hidden) return;
      try { if (window.SXNEXT && SXNEXT.ui) SXNEXT.ui.render('instructions'); } catch (e) {}
      renderEd();
    });
    mo.observe(p, { attributes: true, attributeFilter: ['hidden'] });
  }

  /* амплуа больше не показывает навыки — только модели */
  var css = document.createElement('style'); css.id = 'sxamp-css';
  css.textContent = '#roles-list .role-m{display:none}';

  function start() {
    install(); watch(); document.head.appendChild(css);
    document.addEventListener('change', onChange);
    try { if (typeof renderRoles === 'function') renderRoles(); } catch (e) {}
  }
  function off() {
    document.removeEventListener('change', onChange);
    if (mo) mo.disconnect(); var c = $('sxamp-css'); if (c) c.remove(); var h = $('sxamp-ed'); if (h) h.remove();
    delete window.SXAMP; console.log('[SXAMP] выключен; sx_instr_v1 сохранён');
  }
  function selftest() {
    var rows = [], ok = true;
    function t(n, c, d) { rows.push({ test: n, ok: !!c, detail: d || '' }); if (!c) ok = false; }
    t('ROLES доступен', roles().length > 0, roles().length + '');
    t('у каждой роли есть инструкция', roles().every(function (r) { return !!st[r.id]; }));
    t('role.skills — массив (совместимость)', roles().every(function (r) { return Array.isArray(r.skills); }));
    t('панель инструкций в разметке', !!$('view-instructions'));
    t('SX_RUNTIME.compose на месте', !!(window.SX_RUNTIME && SX_RUNTIME.compose));
    t('рушій амплуа знає слоти моделей', !!(window.SXENGINE && window.CORE && CORE.KEEPER && String(CORE.KEEPER.team).indexOf('SX_ROLE_MODELS') >= 0));
    var noSlots = roles().filter(function (r) { var a = amp(r.id); return !a || a.slots.length < 2; }).map(function (r) { return r.id; });
    t('амплуа с ≥2 моделями', !noSlots.length, noSlots.length ? 'без слотов: ' + noSlots.join(', ') : '');
    console.table(rows); return { ok: ok, version: V, rows: rows };
  }
  window.SXAMP = { V: V, amp: amp, instr: instr, install: install, render: renderEd, selftest: selftest, off: off };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(start, 0); }, { once: true });
  else setTimeout(start, 0);
  setTimeout(install, 1500);   /* ROLEPACK из SXNEXT мог добавиться позже */
})();
