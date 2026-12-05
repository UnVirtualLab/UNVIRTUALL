
/* ═══ SXORCH · согласие с вариантом → смена специальности → следующий шаг ═══
   Модель заканчивает ответ строками «A) действие — трудоёмкость — роль».
   Когда человек выбирает вариант (клик или ответ «B», «давай C», «вариант 2»), код:
   1) находит этот вариант в последнем ответе; 2) по полю «роль» надевает специальность;
   3) сам отправляет шаг дальше. Без LLM: разбор и выбор роли — правилами.
   Откат: SXORCH.set('on', false) — клик снова только вставляет текст в поле. */
window.SXORCH = (function () {
  var KEY = 'sx.orch', cfg = { on: true, auto: true }, last = null;
  try { var o = JSON.parse(localStorage.getItem(KEY) || '{}'); for (var k in o) cfg[k] = o[k]; } catch (e) {}
  function save() { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) {} }
  var LAT = { 'а': 'A', 'б': 'B', 'в': 'C', 'г': 'D', 'a': 'A', 'b': 'B', 'c': 'C', 'd': 'D', '1': 'A', '2': 'B', '3': 'C', '4': 'D' };
  var ALIAS = { core: ['synthes', 'синтез', 'оркестр', 'основн'], architect: ['архитект', 'архітект', 'architect', 'систем'], dev: ['разработ', 'розроб', 'developer', 'dev', 'програм', 'инженер', 'інженер', 'код'],
    analyst: ['аналит', 'аналіт', 'analyst', 'исследов', 'дослід', 'research'], finance: ['финанс', 'фінанс', 'financ', 'бюджет'], lawyer: ['юрист', 'lawyer', 'legal', 'правов'],
    manager: ['менеджер', 'manager', 'планир', 'плануван', 'управлен'], creative: ['креатив', 'creative', 'дизайн', 'копирайт', 'текст'] };
  function variants(content) {
    var out = {}; String(content || '').split('\n').forEach(function (ln) {
      var m = ln.match(/^\s*\**\s*([ABCD])\)\s*\**\s*(.+)$/); if (!m) return;
      var body = m[2].replace(/^\[|\]$/g, '').trim(), parts = body.split(/\s+[—–-]\s+/);
      out[m[1]] = { letter: m[1], text: body, action: parts[0], effort: parts.length > 2 ? parts[1] : '', roleTxt: parts.length > 1 ? parts[parts.length - 1] : '' };
    }); return out;
  }
  function roleOf(txt) {
    var t = String(txt || '').toLowerCase(); if (!t || typeof ROLES === 'undefined') return null;
    var hit = ROLES.filter(function (r) { return t.indexOf(r.name.toLowerCase()) >= 0 || t === r.id; })[0];
    if (hit) return hit;
    for (var id in ALIAS) if (ALIAS[id].some(function (a) { return t.indexOf(a) >= 0; })) { hit = ROLES.filter(function (r) { return r.id === id; })[0]; if (hit) return hit; }
    return null;
  }
  function lastAssistant() { for (var i = chatHistory.length - 1; i >= 0; i--) if (chatHistory[i].role === 'assistant') return chatHistory[i]; return null; }
  /* «B», «давай C», «вариант 2», «берём Б», «go with D» → буква */
  function letterOf(text) {
    var m = String(text || '').trim().toLowerCase().match(/^(?:(?:вариант|варіант|давай|давайте|берём|берем|беру|выбираю|обираю|го|ok|ок|go with|option|let'?s do)\s*)?([a-dа-г1-4])\s*[).!]?\s*$/i);
    return m ? LAT[m[1]] : null;
  }
  function plan(v) {
    var role = roleOf(v.roleTxt) || (typeof activeRole !== 'undefined' ? activeRole : null);
    var msg = 'Выбран вариант ' + v.letter + ': ' + v.action + (v.effort ? ' (' + v.effort + ')' : '') + '. Выполни этот шаг' + (role ? ' в специальности «' + role.name + '»' : '') + '.';
    return { role: role, text: msg, v: v };
  }
  function apply(p) {
    if (p.role && typeof activeRole !== 'undefined' && p.role.id !== activeRole.id) {
      selectRole(p.role.id);
      if (window.SXCanon && SXCanon.toast) SXCanon.toast(p.role.icon + ' ' + p.role.name);
    }
    try { if (window.SXEVT) SXEVT.emit('VARIANT_ACCEPTED', { task_id: null, source: 'SXORCH', target: p.v.letter, ref: { role: p.role && p.role.id, action: p.v.action.slice(0, 120) } }); } catch (e) {}
    last = { letter: p.v.letter, role: p.role && p.role.name, at: Date.now() };
  }
  /* точка входа ядра: sendMsg вызывает до Virtual Lab. Возвращает новый текст или null */
  function resolve(text) {
    if (!cfg.on) return null; var L = letterOf(text); if (!L) return null;
    var a = lastAssistant(), v = a && variants(a.content)[L]; if (!v) return null;
    var p = plan(v); apply(p); return p.text;
  }
  /* клик по карточке варианта */
  function pick(el) {
    var letterEl = el.querySelector('.sx-var-badge'), L = letterEl && letterEl.textContent.trim();
    var txt = (el.querySelector('.sx-var-text') || {}).textContent || '';
    var v = { letter: L || '?', text: txt, action: txt.split(/\s+[—–-]\s+/)[0], effort: '', roleTxt: '' };
    var parts = txt.split(/\s+[—–-]\s+/); if (parts.length > 1) v.roleTxt = parts[parts.length - 1]; if (parts.length > 2) v.effort = parts[1];
    var p = plan(v), inp = document.getElementById('chat-inp');
    if (!cfg.on || !inp) return false;
    apply(p); inp.value = p.text;
    if (cfg.auto && !isTyping) sendMsg(); else inp.focus();
    return true;
  }
  return { resolve: resolve, pick: pick, variants: variants, roleOf: roleOf, letterOf: letterOf, last: function () { return last; },
    set: function (k, v) { cfg[k] = v; save(); }, cfg: function () { return cfg; } };
})();
