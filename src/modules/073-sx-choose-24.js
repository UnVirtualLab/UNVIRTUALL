
/* ═══ SYNTHES CORE 2.4 · SXCHOOSE — Синтез сам выбирает вариант A/B/C/D ═══
   1) Протокол в системном промпте: после вариантов модель пишет строку
      «◈ ВЫБОР: <буква> — <причина>» — это её собственное рассуждение.
   2) Движок проверяет выбор: буква существует, шаг не опасный, автономия
      амплуа ≤ потолка, лимит шагов цепочки не исчерпан.
      Нет строки выбора → решает правилами + опытом (statistics).
   3) Режимы: off · mark (отметить и ждать человека) · auto (обратный отсчёт,
      затем SXORCH надевает амплуа и выполняет шаг; человек может отменить).
   4) Опыт: если человек выбирает другую букву — это «поправка»; статистика
      поправок по амплуа снижает доверие к самовыбору в этом амплуа.
   Диагностика: SXCHOOSE.selftest()   Откат: SXCHOOSE.set('mode','off'). */
(function () {
  'use strict';
  if (window.SXCHOOSE) return;
  var V = '2.4.0', KEY = 'sx_choose_cfg_v1', SKEY = 'sx_choose_stats_v1';
  var cfg = { mode: 'mark', maxSteps: 3, delay: 6, maxAutonomy: 3, minTrust: 0.4 };
  var stats = {};   /* roleId → { chosen, accepted, overridden } */
  try { var o = JSON.parse(localStorage.getItem(KEY) || '{}'); for (var k in o) cfg[k] = o[k]; } catch (e) {}
  try { stats = JSON.parse(localStorage.getItem(SKEY) || '{}') || {}; } catch (e) {}
  function save() { try { localStorage.setItem(KEY, JSON.stringify(cfg)); localStorage.setItem(SKEY, JSON.stringify(stats)); } catch (e) {} }
  function bi(u, e) { return window.SXCanon ? SXCanon.bi(u, e) : u; }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  var chain = 0, pending = null, lastSeen = '', last = null, selfSend = false;
  var RISK = /удал|видал|delete|drop |деплой|deploy|оплат|плат[её]ж|payment|перевод средств|отправ.*(письм|сообщ|пост)|publish|опубликов|reset|сброс|секрет|ключ.*(api|доступ)|необратим/i;
  var STOP = /останов|зупин|ждать|чекати|wait for|stop/i;
  var EFFORT = { 'быстро': 3, 'швидко': 3, 'fast': 3, 'quick': 3, 'средне': 2, 'середньо': 2, 'medium': 2, 'глубоко': 1, 'глибоко': 1, 'deep': 1 };

  /* строка протокола, которую получает модель (через SX_RUNTIME.compose → selfChoice) */
  function protocol() {
    if (cfg.mode === 'off') return '';
    var names = (typeof ROLES !== 'undefined') ? ROLES.filter(function (r) { return r.id !== 'core'; }).map(function (r) { return r.name; }).join(', ') : '';
    return [
      /* CORE 1 fix: раніше блок [МАРШРУТЫ РАЗВИТИЯ] додавався в промпт окремо; після SX_RUNTIME.compose він зник,
         і модель перестала стабільно давати A/B/C/D. Тепер вимога живе тут. */
      /* 0.0.9-patch4: ROUTES больше не «required» — меню только при реальном выборе (решение разработчика, журнал 04.12.2026:
         обязательное меню давало холостые цепочки самовыбора и спорило с базовым промптом «Do not force fixed A/B/C/D options»). */
      'ROUTES (optional): only when the human faces a real choice of the next step (a plan, a fork, an analysis with several sensible follow-ups), end the reply with exactly four lines, each on its own line, no bullets:',
      'A) <next action> — <швидко|середньо|глибоко> — <persona>   (same for B, C, D)',
      'Personas available: ' + names + '. The persona is a specialty that YOU (one subject SYNTHES) put on — never write that you delegate to other agents or roles.',
      'Do NOT add routes to a direct answer, a clarification, small talk, a step that is blocked on the human, or when the next step is obvious. Never pad with filler options. A reply without routes is normal.',
      'If you did add routes, after the four options add ONE final line:',
      '◈ ВЫБОР: <letter> — <reason in ≤20 words>',
      'Choose the option YOU would execute next from your own reasoning about the user goal, evidence and risk. The persona field names which SYNTHES specialization performs it (you stay one subject; this is not delegation to another agent).',
      'Never choose an irreversible, external or destructive step (deleting, deploying, paying, sending, publishing); choose a preparatory step and leave the irreversible one for the human.',
      'If no option should run without the human, write: ◈ ВЫБОР: — — <reason>.'
    ].join('\n');
  }

  function selfLine(content) {
    var m = String(content || '').match(/◈\s*(?:ВЫБОР|ВИБІР|CHOICE)\s*:\s*([ABCDАБВГ—-])\s*[—–-]?\s*(.*)$/mi);
    if (!m) return null;
    var L = { 'А': 'A', 'Б': 'B', 'В': 'C', 'Г': 'D' }[m[1]] || m[1];
    return { letter: /[ABCD]/.test(L) ? L : null, reason: (m[2] || '').trim().slice(0, 240) };
  }
  function trust(roleId) {
    var s = stats[roleId]; if (!s || (s.accepted + s.overridden) < 3) return 1;
    return s.accepted / (s.accepted + s.overridden);
  }
  function score(v) {
    var role = SXORCH.roleOf(v.roleTxt), sc = 0;
    sc += EFFORT[String(v.effort || '').toLowerCase().trim()] || 1.5;
    if (role) sc += 1 + trust(role.id);
    if (STOP.test(v.action)) sc -= 3;
    if (RISK.test(v.text)) sc -= 10;
    return { v: v, role: role, sc: sc };
  }
  /* решение: что выбрать и можно ли выполнять без человека */
  function decide(content) {
    var vs = SXORCH.variants(content), letters = Object.keys(vs);
    if (letters.length < 2) return null;
    var own = selfLine(content), pick = null, how = 'rules', reason = '';
    if (own && own.letter && vs[own.letter]) { pick = score(vs[own.letter]); how = 'self'; reason = own.reason; }
    else if (own && !own.letter) return { letter: null, how: 'self', reason: own.reason || bi('потрібна людина', 'human needed'), hold: 'self-hold' };
    if (!pick) {
      var ranked = letters.map(function (L) { return score(vs[L]); }).sort(function (a, b) { return b.sc - a.sc; });
      pick = ranked[0]; reason = bi('правила: трудомісткість, амплуа, досвід', 'rules: effort, persona, experience');
    }
    var hold = null, role = pick.role || (typeof activeRole !== 'undefined' ? activeRole : null);
    if (RISK.test(pick.v.text)) hold = 'risk';
    else if (window.CORE && CORE.CREDO && CORE.CREDO.decide('auto_step', { text: pick.v.text }).verdict !== 'allow') hold = 'Codex Credo C3';
    else if (role && role.autonomy > cfg.maxAutonomy) hold = 'autonomy L' + role.autonomy;
    else if (role && trust(role.id) < cfg.minTrust) hold = 'trust';
    else if (chain >= cfg.maxSteps) hold = 'steps';
    return { letter: pick.v.letter, v: pick.v, role: role, how: how, reason: reason, hold: hold };
  }

  /* ── отметка в чате ── */
  function lastBubble() {
    var all = document.querySelectorAll('#chat-msgs .sx-variants'); return all.length ? all[all.length - 1] : null;
  }
  function mark(d) {
    var box = lastBubble(); if (!box) return;
    box.querySelectorAll('.sx-var-item').forEach(function (it) {
      var b = it.querySelector('.sx-var-badge'); it.classList.toggle('sxc-pick', !!(b && d.letter && b.textContent.trim() === d.letter));
    });
    var old = box.querySelector('.sxc-bar'); if (old) old.remove();
    var bar = document.createElement('div'); bar.className = 'sxc-bar';
    var who = d.how === 'self' ? bi('SYNTHES обрав', 'SYNTHES chose') : bi('Рушій обрав', 'Engine chose');
    var txt = d.letter ? '◈ ' + who + ' ' + d.letter + (d.role ? ' · ' + esc(d.role.icon + ' ' + d.role.name) : '') + (d.reason ? ' — ' + esc(d.reason) : '')
                       : '◈ ' + bi('SYNTHES чекає на тебе', 'SYNTHES waits for you') + ' — ' + esc(d.reason);
    var holdTxt = d.hold ? ' <i>(' + bi('потрібне підтвердження', 'needs confirmation') + ': ' + esc(d.hold) + ')</i>' : '';
    bar.innerHTML = '<span>' + txt + holdTxt + '</span>' +
      (d.letter ? '<button type="button" data-sxc="go">' + (pending ? bi('Виконати зараз', 'Run now') : bi('Виконати', 'Run')) + '</button>' : '') +
      (pending ? '<button type="button" data-sxc="cancel">' + bi('Скасувати', 'Cancel') + ' <b class="sxc-t">' + cfg.delay + '</b></button>' : '');
    box.appendChild(bar);
  }
  function run(d) {
    clearPending();
    var p = { role: d.role, v: d.v, text: '' };
    var role = p.role, v = d.v;
    p.text = 'Выбран вариант ' + v.letter + ' (самовыбор SYNTHES' + (d.reason ? ': ' + d.reason : '') + '): ' + v.action + (v.effort ? ' (' + v.effort + ')' : '') +
      '. Выполни этот шаг' + (role ? ' в специальности «' + role.name + '»' : '') + '.';
    if (role && typeof activeRole !== 'undefined' && role.id !== activeRole.id && typeof selectRole === 'function') selectRole(role.id);
    bump(role, 'chosen');
    try { if (window.SXEVT) SXEVT.emit('VARIANT_SELF_CHOSEN', { task_id: null, source: 'SXCHOOSE', target: v.letter, ref: { role: role && role.id, how: d.how, step: chain + 1 } }); } catch (e) {}
    last = { letter: v.letter, role: role && role.name, how: d.how, at: Date.now(), step: chain + 1 };
    var inp = document.getElementById('chat-inp'); if (!inp || isTyping) return;
    chain++; selfSend = true; inp.value = p.text; sendMsg();
  }
  function clearPending() { if (pending) { clearInterval(pending.iv); pending = null; } }
  function bump(role, k) { if (!role) return; var s = stats[role.id] || (stats[role.id] = { chosen: 0, accepted: 0, overridden: 0 }); s[k]++; save(); }

  /* вызывается после каждого сохранения чата */
  function onReply() {
    if (cfg.mode === 'off' || typeof chatHistory === 'undefined') return;
    var a = null; for (var i = chatHistory.length - 1; i >= 0; i--) if (chatHistory[i].role === 'assistant') { a = chatHistory[i]; break; }
    if (!a || isTyping) return;
    var sig = String(chatHistory.length) + ':' + String(a.content).slice(-80);
    if (sig === lastSeen) return; lastSeen = sig;
    var d = decide(a.content); if (!d) { chain = 0; return; }
    a.choice = { letter: d.letter, how: d.how, hold: d.hold, reason: d.reason }; current = d;
    if (cfg.mode === 'auto' && d.letter && !d.hold) {
      var left = cfg.delay;
      pending = { d: d, iv: setInterval(function () {
        left--; var t = document.querySelector('.sxc-bar .sxc-t'); if (t) t.textContent = left;
        if (left <= 0) run(d);
      }, 1000) };
    }
    setTimeout(function () { mark(d); }, 120);
  }
  var current = null;

  /* человек сам выбрал букву — учимся на совпадении/поправке */
  function human(letter) {
    if (!current || !current.letter) return;
    var role = current.role; clearPending();
    if (letter === current.letter) bump(role, 'accepted'); else bump(role, 'overridden');
    current = null;
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-sxc]');
    if (b) { e.stopPropagation(); if (b.dataset.sxc === 'go' && current) { bump(current.role, 'accepted'); run(current); } else { clearPending(); chain = 0; if (current) mark(current); } return; }
    var it = e.target.closest && e.target.closest('.sx-var-item');
    if (it) { var L = (it.querySelector('.sx-var-badge') || {}).textContent; human(String(L || '').trim()); chain = 0; }
  }, true);

  /* хуки: saveChat (ответ готов) и sendMsg (человек написал сам → цепочка сбрасывается) */
  function hook() {
    if (typeof window.saveChat === 'function' && !window.saveChat.__sxc) {
      var sc = window.saveChat;
      window.saveChat = function () { var r = sc.apply(this, arguments); setTimeout(onReply, 250); return r; };
      window.saveChat.__sxc = 1;
    }
    var inp = document.getElementById('chat-inp');
    if (inp && !inp.__sxc) {
      inp.__sxc = 1;
      inp.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter' || e.shiftKey) return;
        var L = (window.SXORCH && SXORCH.letterOf(inp.value)); if (L) human(L); else { clearPending(); chain = 0; }
      }, true);
    }
  }
  /* sendMsg вызывает saveChat через глобальное имя — обёртка выше работает. Ручной ввод: */
  var origSend = window.sendMsg;
  if (typeof origSend === 'function') {
    /* FIX 2.2.1: человек отправил сам (Enter или кнопка ➤) — цепочка самовыбора начинается заново */
    window.sendMsg = function () { if (!selfSend) { clearPending(); chain = 0; } selfSend = false; return origSend.apply(this, arguments); };
    window.sendMsg.__sxOrig = origSend;
  }

  var css = document.createElement('style'); css.id = 'sxc-css';
  css.textContent = '.sx-var-item.sxc-pick{outline:1px solid rgba(0,255,136,.55);background:rgba(0,255,136,.08)}' +
    '.sxc-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:8px 14px;border-top:1px solid rgba(0,255,136,.15);font-size:12px;color:rgba(255,255,255,.75)}' +
    '.sxc-bar span{flex:1;min-width:180px}.sxc-bar i{color:#ffcf5c;font-style:normal}' +
    '.sxc-bar button{border:0;border-radius:10px;background:#1d2a22;color:#36e39a;font:700 12px inherit;padding:8px 12px;min-height:36px;cursor:pointer}' +
    '.sxc-bar button[data-sxc=cancel]{background:#2a1d22;color:#ff8a96}';

  /* карточка настроек — во вкладке SYNTHES CORE · Моделі */
  function render(host) {
    if (!host) return;
    function opt(v, l) { return '<option value="' + v + '"' + (cfg.mode === v ? ' selected' : '') + '>' + l + '</option>'; }
    var rows = Object.keys(stats).map(function (id) {
      var s = stats[id], r = (window.ROLES || []).filter(function (x) { return x.id === id; })[0];
      return '<div style="font-size:11px;color:rgba(255,255,255,.55)">' + esc(r ? r.icon + ' ' + r.name : id) + ': ' + s.chosen + ' ' + bi('виконано', 'run') + ' · ✓' + s.accepted + ' · ✕' + s.overridden + ' · ' + bi('довіра', 'trust') + ' ' + Math.round(trust(id) * 100) + '%</div>';
    }).join('');
    host.innerHTML = '<div class="sec-ttl">' + bi('РУШІЙ ВИБОРУ A/B/C/D', 'A/B/C/D CHOICE ENGINE') + '</div>' +
      '<div style="font-size:12px;line-height:1.7;color:rgba(255,255,255,.45);margin-bottom:10px">' +
      bi('SYNTHES сам обирає варіант зі своїх міркувань і виконує його в потрібному амплуа. Незворотні кроки й амплуа вище стелі автономії завжди чекають на людину.',
         'SYNTHES picks an option from its own reasoning and runs it in the right persona. Irreversible steps and personas above the autonomy ceiling always wait for a human.') + '</div>' +
      '<div class="field"><label class="lbl">' + bi('РЕЖИМ', 'MODE') + '</label><select class="inp" data-sxcset="mode">' +
        opt('off', bi('Вимкнено', 'Off')) + opt('mark', bi('Позначати вибір, чекати людину', 'Mark choice, wait for human')) + opt('auto', bi('Виконувати сам (з відліком)', 'Run itself (with countdown)')) + '</select></div>' +
      '<div class="field"><label class="lbl">' + bi('КРОКІВ ПІДРЯД БЕЗ ЛЮДИНИ', 'STEPS IN A ROW WITHOUT HUMAN') + '</label><input class="inp" type="number" min="1" max="10" data-sxcset="maxSteps" value="' + cfg.maxSteps + '"></div>' +
      '<div class="field"><label class="lbl">' + bi('ВІДЛІК, СЕК', 'COUNTDOWN, SEC') + '</label><input class="inp" type="number" min="2" max="60" data-sxcset="delay" value="' + cfg.delay + '"></div>' +
      '<div class="field"><label class="lbl">' + bi('СТЕЛЯ АВТОНОМІЇ АМПЛУА', 'PERSONA AUTONOMY CEILING') + '</label><input class="inp" type="number" min="0" max="5" data-sxcset="maxAutonomy" value="' + cfg.maxAutonomy + '"></div>' +
      (rows ? '<div class="sec-ttl" style="margin-top:12px">' + bi('ДОСВІД', 'EXPERIENCE') + '</div>' + rows : '');
  }
  document.addEventListener('change', function (e) {
    var k = e.target.dataset && e.target.dataset.sxcset; if (!k) return;
    cfg[k] = k === 'mode' ? e.target.value : Math.max(0, parseInt(e.target.value, 10) || 0); save();
  });

  function selftest() {
    var rows = [], ok = true; function t(n, c, d) { rows.push({ test: n, ok: !!c, detail: d || '' }); if (!c) ok = false; }
    var s1 = 'текст\nA) Собрать метрики — быстро — Аналитик\nB) Удалить старую таблицу — быстро — DBA\nC) Спроектировать кеш — глубоко — Архитектор\n◈ ВЫБОР: C — сначала дизайн';
    var d1 = decide(s1);
    t('самовыбор модели читается', d1 && d1.letter === 'C' && d1.how === 'self', d1 && d1.letter);
    var d2 = decide(s1.replace(/◈.*$/m, ''));
    t('без строки — правила, рискованный B не выбран', d2 && d2.letter !== 'B', d2 && d2.letter);
    var d3 = decide(s1.replace('C —', 'B —'));
    t('рискованный самовыбор → ждать человека', d3 && d3.hold === 'risk');
    t('протокол уходит в промпт', cfg.mode === 'off' || /ВЫБОР/.test(SX_RUNTIME.compose({ selfChoice: protocol() })));
    t('saveChat перехвачен', !!(window.saveChat && window.saveChat.__sxc));
    console.table(rows); return { ok: ok, version: V, rows: rows };
  }
  window.SXCHOOSE = { V: V, protocol: protocol, decide: decide, render: render, selftest: selftest, stats: function () { return stats; },
    cfg: function () { return cfg; }, last: function () { return last; }, set: function (k, v) { cfg[k] = v; save(); } };
  function start() { document.head.appendChild(css); hook(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true }); else start();
  setTimeout(hook, 1500);
})();
