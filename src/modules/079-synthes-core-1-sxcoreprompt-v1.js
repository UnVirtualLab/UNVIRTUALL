
/* ═══════════════════════════════════════════════════════════════════════════
   SYNTHES CORE 1 · SXCOREPROMPT v1.0.0 «SPECIALIZATIONS + KEYKEEPER + PREVIEW»
   Интеграция модуля CORE (2.2-pane) в существующую архитектуру:
   · без новых глобальных renderRoles/selectRole — живёт в window.SXCorePrompt
   · специализации — 2-й уровень поверх существующих ROLES (по их id)
   · Keykeeper — слой оркестрации ВНУТРИ persona, не выше CORE/AXIOMS (SX_RUNTIME.PRECEDENCE)
   · CORE не редактируется здесь: он заморожен; изменения характера — через SXSUBJ (утверждение человеком)
   · память — только MEM7, провайдеры/ключи — system:models (дубли не создаются)
   Диагностика: SXCorePrompt.selftest()   Откат: SXCorePrompt.off()
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.SXCorePrompt) return;
  var V = '1.0.0', K_SPEC = 'sx_spec_v1', K_OVR = 'sx_spec_prompts_v1', K_KK = 'sx_keykeeper_v1';
  function lg(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function ls(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function en() { return !!(window.SXCanon && SXCanon.lang && SXCanon.lang() === 'en'); }

  var SPECS = {
    dev: {
      frontend: { ic: '◱', name: 'Frontend', desc: 'UI, SPA, анимации, a11y', prompt: 'СПЕЦИАЛИЗАЦИЯ: FRONTEND.\nФокус: HTML, CSS, JS/TS, React/Vue/Svelte, анимации, доступность.\n• Семантика и a11y — обязательны.\n• CSS — современный (grid, flex, container queries), без хаков.\n• Производительность: lazy, code-split, минимум рефлоу.\n• Анимации — через transform/opacity, не left/top.' },
      backend:  { ic: '◲', name: 'Backend', desc: 'API, БД, очереди', prompt: 'СПЕЦИАЛИЗАЦИЯ: BACKEND.\nФокус: REST/GraphQL, SQL/NoSQL, очереди, кэш, безопасность.\n• Схема БД — сначала, код — потом.\n• Транзакции, идемпотентность, ретраи — по умолчанию.\n• Валидация входа, authn/authz, rate-limit.\n• Логи структурированные (JSON), ошибки — с кодом и контекстом.' },
      devops:   { ic: '⚙', name: 'DevOps', desc: 'CI/CD, Docker, инфра', prompt: 'СПЕЦИАЛИЗАЦИЯ: DEVOPS.\nФокус: Docker, K8s, CI/CD, IaC, мониторинг.\n• Инфраструктура — как код, версионируется.\n• Секреты — только через vault/env, не в репо.\n• Пайплайн: build → test → scan → deploy, каждый шаг обратим.' },
      security: { ic: '⚿', name: 'Security', desc: 'Аудит, CVE, OWASP', prompt: 'СПЕЦИАЛИЗАЦИЯ: SECURITY (защитная).\nФокус: аудит кода, CVE, OWASP, threat modeling.\n• Внешний ввод — недоверенный, пока не доказано обратное.\n• Для каждой находки — CWE-класс и приоритет critical → low.\n• Рекомендации — конкретные патчи.' },
      qa:       { ic: '✓', name: 'QA', desc: 'Тесты, приёмка', prompt: 'СПЕЦИАЛИЗАЦИЯ: QA.\n• Каждый критерий приёмки — проверяемый.\n• Баг: шаги → ожидание → реальность → приоритет.\n• Покрытие: happy path + граничные случаи + отказы.' }
    },
    analyst: {
      data:     { ic: '▤', name: 'Data', desc: 'SQL, pandas, графики', prompt: 'СПЕЦИАЛИЗАЦИЯ: DATA.\n• SQL — сначала план запроса, потом код.\n• pandas — векторизация, без циклов.\n• Графики — с подписями осей и единицами.\n• Отчёт: вопрос → данные → метод → вывод → ограничения.' },
      research: { ic: '⊕', name: 'Research', desc: 'Источники, факт-чекинг', prompt: 'СПЕЦИАЛИЗАЦИЯ: RESEARCH.\n• Каждый факт — со ссылкой или пометкой «не подтверждено».\n• Различай первичные и вторичные источники.\n• Вывод: что известно, что спорно, что неизвестно.' },
      bi:       { ic: '◑', name: 'BI', desc: 'KPI, дашборды', prompt: 'СПЕЦИАЛИЗАЦИЯ: BI.\n• Каждый KPI — с формулой, источником и владельцем.\n• Дашборд: обзор → детали → действия.' }
    },
    creative: {
      writer:   { ic: '✎', name: 'Writer', desc: 'Копирайт, редактура', prompt: 'СПЕЦИАЛИЗАЦИЯ: WRITER.\n• Сначала аудитория и цель, потом текст.\n• Убирай канцелярит. Каждый абзац — одна мысль.\n• Предлагай 2–3 тона на выбор.' },
      designer: { ic: '◇', name: 'Designer', desc: 'UI/UX, брендинг', prompt: 'СПЕЦИАЛИЗАЦИЯ: DESIGNER.\n• Сначала пользовательский сценарий, потом экран.\n• Контраст, иерархия, whitespace.\n• Цвет — с обоснованием (настроение, доступность).' },
      ideator:  { ic: '✧', name: 'Ideator', desc: 'Брейншторм', prompt: 'СПЕЦИАЛИЗАЦИЯ: IDEATOR.\n• Минимум 7 идей, разных по оси «риск/новизна».\n• К каждой — строка «почему может сработать».\n• В конце — топ-3 с обоснованием.' }
    },
    architect: {
      meta:     { ic: '∞', name: 'Meta', desc: 'Самоанализ, улучшение процесса', prompt: 'СПЕЦИАЛИЗАЦИЯ: META.\n• Анализируй свои ответы: что было слабо, что сильно.\n• Правки принципов мышления — только как ПРЕДЛОЖЕНИЕ человеку на утверждение (SXSUBJ), не самоприменение.\n• Фиксируй факт, предлагай фикс.' }
    }
  };

  var KK_PROMPT = 'СЛОЙ ОРКЕСТРАЦИИ (KEYKEEPER).\n' +
    '• Выбирай амплуа, специализацию и модель под задачу; при смене — одна строка: «▸ AMPLUA → X / Spec — причина: …», «▸ MODEL → m — причина: …».\n' +
    '• Ключи API не видны тебе и никогда не запрашиваются, не выводятся и не логируются.\n' +
    '• Что сохранять в память — предлагай; решение о записи принимает рантайм MEM7.\n' +
    '• Этот слой не выше CORE, AXIOMS и прав рантайма; он лишь направляет работу внутри них.';

  var st = { spec: lg(K_SPEC, {}), ovr: lg(K_OVR, {}), kk: lg(K_KK, true), open: false };

  function roleId() { return (typeof activeRole !== 'undefined' && activeRole) ? activeRole.id : 'core'; }
  function specOf(rid) { var s = st.spec[rid]; return (s && SPECS[rid] && SPECS[rid][s]) ? s : null; }
  function specPrompt(rid, sid) { var o = st.ovr[rid + ':' + sid]; return o != null ? o : SPECS[rid][sid].prompt; }

  /* Аддон к persona.prompt — подаётся в SX_RUNTIME.compose вызывающим кодом */
  function kkOn() { return (window.SXPLUG && SXPLUG.on && !SXPLUG.disabled) ? SXPLUG.on('keykeeper') : st.kk; }
  function personaAddon(rid) {
    rid = rid || roleId();
    var out = '', sid = specOf(rid);
    if (sid) out += '\n\n' + specPrompt(rid, sid);
    if (kkOn()) out += '\n\n' + KK_PROMPT;
    if (window.SXPLUG && SXPLUG.promptAddon) out += SXPLUG.promptAddon();
    return out;
  }

  function preview() {
    if (typeof SX_RUNTIME === 'undefined' || typeof activeRole === 'undefined') return '—';
    return SX_RUNTIME.compose({
      environment: '[runtime environment — подставляется при отправке]',
      subject: (window.SXSUBJ && SXSUBJ.promptBlock) ? SXSUBJ.promptBlock() : '',
      style: (window.SXSTYLE && SXSTYLE.promptBlock) ? SXSTYLE.promptBlock() : '',
      skills: '[skills — по выбору]',
      persona: { name: activeRole.name, autonomy: activeRole.autonomy, prompt: (activeRole.prompt || '') + personaAddon(activeRole.id) },
      developerStatus: '[runtime]', identity: { text: '[session identity]' },
      memory: '[MEM7 recall — по запросу]', workspace: '', selfChoice: ''
    });
  }

  function css() {
    if (document.getElementById('sxcp-css')) return;
    var s = document.createElement('style'); s.id = 'sxcp-css';
    s.textContent = [
      '#sxcp{margin-top:18px;padding-top:16px;border-top:1px dashed rgba(0,245,255,.15)}',
      '#sxcp .eb{font-family:var(--mono);font-size:10px;letter-spacing:2px;color:rgba(168,85,247,.85);margin:0 0 8px}',
      '#sxcp .sg{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px}',
      '#sxcp .sp{cursor:pointer;padding:9px 11px;border:1px solid rgba(168,85,247,.2);background:rgba(168,85,247,.04);border-radius:var(--rad);font-family:var(--mono);font-size:11px}',
      '#sxcp .sp.on{border-color:var(--c);background:rgba(0,245,255,.07)}',
      '#sxcp .sp small{display:block;opacity:.5;font-size:10px;margin-top:3px}',
      '#sxcp .kk{display:flex;align-items:center;gap:10px;margin:14px 0 6px;padding:9px 11px;border:1px solid rgba(168,85,247,.2);border-radius:var(--rad);font-family:var(--mono);font-size:11px;cursor:pointer}',
      '#sxcp .kk b{margin-left:auto;font-size:9px;letter-spacing:1px;color:rgba(255,255,255,.4)}#sxcp .kk.on b{color:rgba(0,255,136,.85)}',
      '#sxcp textarea{width:100%;font-family:var(--term);font-size:11.5px}',
      '#sxcp .row{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0}',
      '#sxcp .pre{font-family:var(--term);font-size:11px;line-height:1.6;color:#9dffb5;background:#050a05;border:1px solid rgba(0,255,70,.22);border-radius:6px;padding:12px;max-height:340px;overflow:auto;white-space:pre-wrap;word-break:break-word}',
      '#sxcp .hint{font-size:11px;opacity:.5;line-height:1.6}'
    ].join('');
    document.head.appendChild(s);
  }

  function render() {
    var tab = document.getElementById('tab-roles'); if (!tab) return;
    css();
    var host = document.getElementById('sxcp');
    if (!host) { host = document.createElement('div'); host.id = 'sxcp'; tab.appendChild(host); }
    var rid = roleId(), specs = SPECS[rid], sid = specOf(rid), E = en();
    var h = '<div class="eb">// SPECIALIZATIONS · ' + esc(typeof activeRole !== 'undefined' ? activeRole.name : rid) + '</div>';
    if (!specs) h += '<p class="hint">' + (E ? 'This persona has no specializations.' : 'У цього амплуа немає спеціалізацій.') + '</p>';
    else {
      h += '<div class="sg"><div class="sp' + (sid ? '' : ' on') + '" data-sxcp-spec="">— ' + (E ? 'none' : 'без спеціалізації') + '</div>' +
        Object.keys(specs).map(function (k) { var s = specs[k];
          return '<div class="sp' + (k === sid ? ' on' : '') + '" data-sxcp-spec="' + k + '">' + s.ic + ' ' + esc(s.name) + '<small>' + esc(s.desc) + '</small></div>'; }).join('') + '</div>';
      if (sid) h += '<div class="row" style="margin-top:12px"><textarea class="inp" id="sxcp-ta" rows="5">' + esc(specPrompt(rid, sid)) + '</textarea></div>' +
        '<div class="row"><button type="button" class="btn sm" data-sxcp="save">' + (E ? 'SAVE' : 'ЗБЕРЕГТИ') + '</button>' +
        '<button type="button" class="btn sm purple" data-sxcp="reset">' + (E ? 'RESET' : 'СКИНУТИ') + '</button></div>';
    }
    h += '<div class="kk' + (kkOn() ? ' on' : '') + '" data-sxcp="kk">⛓ KEYKEEPER · ' + (E ? 'built-in plugin' : 'вбудований плагін') + '<b>' + (kkOn() ? 'ON' : 'OFF') + '</b></div>' +
      '<p class="hint">' + (E ? 'Works inside the persona, below CORE and AXIOMS. Keys and memory are managed by the runtime (Models, MEM7), never by the prompt.' :
        'Працює всередині амплуа, нижче CORE та AXIOMS. Ключі й пам’ять керуються рантаймом (Моделі, MEM7), не промптом.') + '</p>' +
      '<div class="row"><button type="button" class="btn sm purple" data-sxcp="prev">' + (st.open ? '▾ ' : '▸ ') + (E ? 'COMPILED SYSTEM PROMPT' : 'ФІНАЛЬНИЙ SYSTEM PROMPT') + '</button>' +
      (st.open ? '<button type="button" class="btn sm" data-sxcp="copy">' + (E ? 'COPY' : 'КОПІЮВАТИ') + '</button>' : '') + '</div>' +
      (st.open ? '<pre class="pre" id="sxcp-pre">' + esc(preview()) + '</pre>' : '');
    host.innerHTML = h;
  }

  function onClick(e) {
    var t = e.target.closest && e.target.closest('#sxcp [data-sxcp-spec],#sxcp [data-sxcp]'); if (!t) return;
    var rid = roleId(), sid = specOf(rid);
    if (t.hasAttribute('data-sxcp-spec')) {
      var v = t.getAttribute('data-sxcp-spec');
      if (v) st.spec[rid] = v; else delete st.spec[rid];
      ls(K_SPEC, st.spec);
      try { if (typeof bus === 'function') bus('sintez:spec', { role: rid, spec: v || null }); } catch (_) {}
      return render();
    }
    var a = t.getAttribute('data-sxcp');
    if (a === 'save' && sid) { var ta = document.getElementById('sxcp-ta'); if (ta) { st.ovr[rid + ':' + sid] = ta.value; ls(K_OVR, st.ovr); } t.textContent = '✓'; setTimeout(render, 700); }
    else if (a === 'reset' && sid) { if (!confirm(en() ? 'Reset sub-prompt?' : 'Скинути sub-промпт?')) return; delete st.ovr[rid + ':' + sid]; ls(K_OVR, st.ovr); render(); }
    else if (a === 'kk') { if (window.SXPLUG && SXPLUG.toggle) SXPLUG.toggle('keykeeper'); else { st.kk = !st.kk; ls(K_KK, st.kk); } render(); }
    else if (a === 'prev') { st.open = !st.open; render(); }
    else if (a === 'copy') { var p = document.getElementById('sxcp-pre'); if (p && navigator.clipboard) navigator.clipboard.writeText(p.textContent).then(function () { t.textContent = '✓'; setTimeout(render, 900); }); }
  }
  document.addEventListener('click', onClick);

  /* Обёртка renderRoles: исходная функция работает как прежде, затем рисуем слой спецов */
  var origRR = (typeof renderRoles === 'function') ? renderRoles : null;
  if (origRR) { window.renderRoles = function () { var r = origRR.apply(this, arguments); try { render(); } catch (_) {} return r; }; }

  function selftest() {
    var r = [];
    function t(n, ok) { r.push((ok ? '✓ ' : '✗ ') + n); return ok; }
    t('01 SX_RUNTIME', typeof SX_RUNTIME !== 'undefined');
    t('02 ROLES / activeRole', typeof activeRole !== 'undefined');
    t('03 все id спецов существуют в ROLES', typeof ROLES !== 'undefined' && Object.keys(SPECS).every(function (id) { return ROLES.some(function (x) { return x.id === id; }); }));
    t('04 renderRoles обёрнут', !!origRR);
    t('05 addon в preview', preview().indexOf(kkOn() ? 'KEYKEEPER' : 'RUNTIME PRECEDENCE') > 0);
    t('06 PRECEDENCE после persona', preview().lastIndexOf('RUNTIME PRECEDENCE') > preview().indexOf('ACTIVE_PERSONA_SPECIALIZATION'));
    console.log('[SXCorePrompt ' + V + ']\n' + r.join('\n')); return r;
  }
  function off() {
    document.removeEventListener('click', onClick);
    if (origRR) window.renderRoles = origRR;
    var h = document.getElementById('sxcp'); if (h) h.remove();
    window.SXCorePrompt = { version: V, disabled: true, personaAddon: function () { return ''; } };
    console.log('[SXCorePrompt] выключен');
  }
  window.SXCorePrompt = { version: V, SPECS: SPECS, personaAddon: personaAddon, preview: preview, render: render, selftest: selftest, off: off };
})();
