
/* ═══════════════════════════════════════════════════════════════════════════
   SYNTHES CORE · SXPLUG v1.0.0 «ВСТРОЕННЫЕ ПЛАГИНЫ»
   Реестр плагинов SYNTHES + два встроенных: ADMINISTRATOR и KEYKEEPER.
   · встроенные нельзя удалить, можно выключить
   · плагин может добавлять слой к промпту амплуа (promptAddon) — ниже CORE/AXIOMS
   · ключи API никогда не читаются в текст промпта и не выводятся в UI
   Экран: SYNTHES CORE → Плагіни.  Диагностика: SXPLUG.selftest()  Откат: SXPLUG.off()
   Новый плагин: SXPLUG.register({id,name,icon,version,desc,perms,render(el),promptAddon()})
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.SXPLUG) return;
  var V = '1.0.0', K = 'sx_plugins_v1', K_KK = 'sx_keykeeper_v1';
  function lg(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function ls(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function E() { try { return SXCanon.lang() === 'en'; } catch (e) { return false; } }
  function bi(uk, en) { return E() ? en : uk; }

  var KN = null, REG = {}, ORDER = [], st = lg(K, {}), open = lg(K + '_open', 'keykeeper'), last = {};
  /* состояние Keykeeper исторически хранится в sx_keykeeper_v1 (SXCorePrompt) — используем тот же ключ */
  if (st.keykeeper == null) st.keykeeper = lg(K_KK, true);

  function register(p) {
    if (!p || !p.id) throw new Error('SXPLUG.register: нужен id');
    REG[p.id] = p; if (ORDER.indexOf(p.id) < 0) ORDER.push(p.id);
    if (st[p.id] == null) st[p.id] = p.defaultOn !== false;
    return p;
  }
  function on(id) { return !!(REG[id] && st[id]); }
  function setOn(id, v) {
    var p = REG[id]; if (!p) return;
    st[id] = !!v; ls(K, st); if (id === 'keykeeper') ls(K_KK, !!v);
    try { (v ? p.onEnable : p.onDisable) && (v ? p.onEnable() : p.onDisable()); } catch (e) {}
    try { if (typeof bus === 'function') bus('sintez:plugin', { id: id, on: !!v }); } catch (e) {}
    render(); try { if (window.SXCorePrompt && SXCorePrompt.render) SXCorePrompt.render(); } catch (e) {}
  }
  function toggle(id) { setOn(id, !on(id)); }
  /* слой плагинов к промпту амплуа (Keykeeper подаётся через SXCorePrompt, здесь — остальные) */
  function promptAddon() {
    return ORDER.filter(function (id) { return id !== 'keykeeper' && on(id) && REG[id].promptAddon; })
      .map(function (id) { try { return REG[id].promptAddon() || ''; } catch (e) { return ''; } })
      .filter(Boolean).map(function (t) { return '\n\n' + t; }).join('');
  }

  /* ─────────────────────────── KEYKEEPER ─────────────────────────── */
  function hub() { return (typeof LLMHub !== 'undefined') ? LLMHub : null; }
  register({
    id: 'keykeeper', icon: '⛓', name: 'KEYKEEPER', version: '1.0.0', builtin: true,
    desc: bi('Оркестратор: провайдери, моделі, стан ключів, тест генерації, вибір амплуа.',
             'Orchestrator: providers, models, key status, generation test, persona choice.'),
    perms: [bi('стан ключів (є/нема, без значень)', 'key presence (never values)'), bi('перевірка й тест провайдерів', 'provider check & probe'),
            bi('слот оркестрації в промпті амплуа', 'orchestration layer in persona prompt')],
    render: function (el) {
      var H = hub();
      if (!H) { el.innerHTML = '<p class="sxpl-n">LLMHub ' + bi('не знайдено', 'not found') + '</p>'; return; }
      var S = H.state(), R = H.runtime(), prim = H.primary ? H.primary() : '';
      var rows = H.PROV_DEFS.map(function (p) {
        var c = S[p.id] || {}, r = R[p.id] || {}, q = r.probe;
        var key = p.noKey ? '—' : (c.key ? '● ' + bi('є', 'set') : '○ ' + bi('нема', 'none'));
        var pr = !q ? '' : q.code === 'running' ? '◌' : q.ok ? '✓ ' + q.ms + 'ms' : '✗ ' + esc(q.code) + (q.http ? ' ' + q.http : '');
        return '<tr class="' + (c.on ? '' : 'off') + '"><td>' + esc(p.icon || '') + ' ' + esc(p.name) + (p.id === prim ? ' <b>★</b>' : '') + '</td><td>' + key +
          '</td><td class="m">' + esc(c.model || '—') + '</td><td>' + esc(c.on ? H.label(r.status || 'unknown') : 'OFF') + '</td><td>' + pr + '</td></tr>';
      }).join('');
      el.innerHTML = '<table class="sxpl-t"><tr><th>' + bi('Провайдер', 'Provider') + '</th><th>' + bi('Ключ', 'Key') + '</th><th>' + bi('Модель', 'Model') +
        '</th><th>' + bi('Статус', 'Status') + '</th><th>' + bi('Тест', 'Probe') + '</th></tr>' + rows + '</table>' +
        '<div class="sxpl-r"><button type="button" class="btn sm" data-sxpl="kk-check">' + bi('ПЕРЕВІРИТИ ВСІ', 'CHECK ALL') + '</button>' +
        '<button type="button" class="btn sm purple" data-sxpl="kk-probe">' + bi('ТЕСТ ГЕНЕРАЦІЇ ВСІХ', 'PROBE ALL') + '</button>' +
        '<button type="button" class="btn sm" data-sxpl="kk-models">' + bi('ВВЕСТИ КЛЮЧІ ↓', 'ENTER KEYS ↓') + '</button></div>' +
        '<p class="sxpl-n">' + bi('Ключі ніколи не потрапляють у промпт. ★ — основний провайдер.', 'Keys never go into a prompt. ★ — primary provider.') + '</p>' +
        '<div id="sxpl-kkslot"></div>';
      /* існуючий KEYKEEPER 2.6.2 (введення ключів + облік токенів) переїжджає сюди, а не дублюється */
      var n = KN || document.getElementById('sx261-keykeeper');
      if (!n && window.SXKEYKEEPER262) { try { SXKEYKEEPER262.render(); } catch (e) {} n = document.getElementById('sx261-keykeeper'); }
      var slot = document.getElementById('sxpl-kkslot'); if (n && slot) { slot.appendChild(n); KN = n; try { SXKEYKEEPER262.renderUsage(); } catch (e) {} }
    },
    actions: {
      'kk-check': function () { var H = hub(); if (H) Promise.resolve(H.checkAll(true)).then(render); setTimeout(render, 1500); },
      'kk-probe': function () { var H = hub(); if (!H || !H.probeAll) return; var t = setInterval(render, 700); H.probeAll().then(function () { clearInterval(t); render(); }); },
      'kk-models': function () { var i = document.querySelector('#view-plugins .sx261-key'); if (i) { i.scrollIntoView({ block: 'center' }); i.focus(); } }
    },
    selftest: function () { var H = hub(); return !!(H && H.PROV_DEFS && H.state); }
  });

  /* ─────────────────────────── ADMINISTRATOR ─────────────────────────── */
  function modules() {
    return Object.keys(window).filter(function (k) { return /^(SX[A-Z0-9_]*|MEM7|GOV|LLMHub|SX_[A-Z]+)$/.test(k) && window[k] && typeof window[k] === 'object'; })
      .sort().map(function (k) { var m = window[k]; return { id: k, v: m.V || m.version || '', test: typeof m.selftest === 'function', off: !!m.disabled }; });
  }
  function storage() {
    var tot = 0, n = 0, big = [];
    try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i), v = localStorage.getItem(k) || ''; var b = (k.length + v.length) * 2; tot += b; n++; big.push([k, b]); } } catch (e) {}
    big.sort(function (a, b) { return b[1] - a[1]; });
    return { kb: Math.round(tot / 1024), n: n, top: big.slice(0, 6) };
  }
  var SECRET = /key|token|secret|pass|auth/i;
  function exportCfg() {
    var out = {}, masked = 0;
    try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i), v = localStorage.getItem(k);
      var s = v.replace(/("(?:key|apiKey|token|secret)"\s*:\s*")[^"]+"/gi, function (_, a) { masked++; return a + '[REDACTED]"'; });
      if (SECRET.test(k) && s === v && v && v.length > 12 && !/^[\[{]/.test(v)) { s = '[REDACTED]'; masked++; }
      out[k] = s; } } catch (e) {}
    var blob = new Blob([JSON.stringify({ synthes: 'config', ts: new Date().toISOString(), masked: masked, data: out }, null, 2)], { type: 'application/json' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'SYNTHES_CONFIG_' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a); a.click(); a.remove(); return masked;
  }
  register({
    id: 'admin', icon: '⚙', name: 'ADMINISTRATOR', version: '1.0.0', builtin: true,
    desc: bi('Адміністрування системи: модулі й версії, самоперевірки, сховище, резервні копії.',
             'System administration: modules & versions, selftests, storage, backups.'),
    perms: [bi('читання стану модулів', 'read module state'), bi('запуск selftest за кнопкою', 'run selftests on demand'),
            bi('експорт налаштувань (ключі приховані)', 'export settings (keys redacted)')],
    promptAddon: function () {
      return 'СЛОЙ АДМИНИСТРИРОВАНИЯ (ADMINISTRATOR).\n• Деструктивные действия (сброс, удаление, импорт, очистка памяти) — только после явного подтверждения человека.\n• Изменения конфигурации описывай как предложение: что меняется, почему, как откатить.';
    },
    render: function (el) {
      var M = modules(), S = storage(), T = last.tests;
      var mrows = M.map(function (m) {
        var r = T && T[m.id];
        return '<tr><td>' + esc(m.id) + '</td><td class="m">' + esc(m.v) + '</td><td>' + (m.off ? 'OFF' : m.test ? (r ? (r.ok ? '<span class="ok">✓ ' + r.pass + '</span>' : '<span class="bad">✗ ' + esc(r.err || (r.pass + '/' + r.total)) + '</span>') : '·') : '—') + '</td></tr>';
      }).join('');
      var srows = S.top.map(function (x) { return '<tr><td class="m">' + esc(x[0]) + '</td><td>' + Math.round(x[1] / 1024) + ' KB</td></tr>'; }).join('');
      var A = window.SXADMIN26 ? SXADMIN26.authority() : null, KM = window.SXADMIN26 ? SXADMIN26.keykeeper() : null;
      el.innerHTML = (A ? '<div class="sxpl-eb">AUTHORITY · ADMINISTRATOR ' + esc(SXADMIN26.version) + '</div><table class="sxpl-t">' +
          '<tr><td>' + bi('Рівень / стеля', 'Level / ceiling') + '</td><td class="m">' + esc(A.current) + ' / ' + esc(A.ceiling) + ' · ' + esc(A.mode) + '</td></tr>' +
          '<tr><td>' + bi('Підтверджені результати', 'Verified outcomes') + '</td><td class="m">' + A.verified_outcomes + ' · trust ' + A.trust + '</td></tr>' +
          '<tr><td>Keykeeper</td><td class="m">' + esc(KM.mode) + ' · ' + bi('доступ адміна до секретів', 'admin secret access') + ': DENY</td></tr></table>' +
          '<p class="sxpl-n">' + bi('Підвищення рівня лише пропонується, не застосовується автоматично.', 'Escalation is only proposed, never self-granted.') + '</p>' : '') +
        '<div class="sxpl-eb">' + bi('МОДУЛІ', 'MODULES') + ' · ' + M.length + (T ? ' · ' + bi('перевірено', 'tested') + ' ' + new Date(last.ts).toLocaleTimeString() : '') + '</div>' +
        '<table class="sxpl-t">' + mrows + '</table>' +
        '<div class="sxpl-r"><button type="button" class="btn sm" data-sxpl="ad-test">' + bi('ЗАПУСТИТИ SELFTEST УСІХ', 'RUN ALL SELFTESTS') + '</button></div>' +
        '<div class="sxpl-eb">' + bi('СХОВИЩЕ', 'STORAGE') + ' · localStorage ' + S.kb + ' KB · ' + S.n + ' ' + bi('ключів', 'keys') + '</div>' +
        '<table class="sxpl-t">' + srows + '</table>' +
        '<div class="sxpl-r"><button type="button" class="btn sm" data-sxpl="ad-export">' + bi('ЕКСПОРТ НАЛАШТУВАНЬ', 'EXPORT SETTINGS') + '</button>' +
        (window.SXMEMBRIDGE && SXMEMBRIDGE.backup ? '<button type="button" class="btn sm purple" data-sxpl="ad-mem">' + bi('БЕКАП ПАМ’ЯТІ MEM7', 'MEM7 BACKUP') + '</button>' : '') +
        (window.GOV ? '<button type="button" class="btn sm" data-sxpl="ad-gov">GOVERNANCE →</button>' : '') + '</div>' +
        '<p class="sxpl-n">' + bi('Експорт налаштувань приховує API-ключі ([REDACTED]). Видалення й скидання тут немає навмисно — лише через підтвердження в профільних розділах.',
          'Settings export redacts API keys. No delete/reset here on purpose — only via confirmation in the owning sections.') + '</p>';
    },
    actions: {
      'ad-test': function () {
        var res = {};
        modules().forEach(function (m) {
          if (!m.test || m.off) return;
          var out; try { var c = console.log; console.log = function () {}; try { out = window[m.id].selftest(); } finally { console.log = c; } } catch (e) { res[m.id] = { ok: false, err: String(e && e.message || e).slice(0, 60) }; return; }
          var arr = Array.isArray(out) ? out : (out && Array.isArray(out.results)) ? out.results : null;
          if (out && typeof out.then === 'function') { res[m.id] = { ok: true, pass: 'async' }; return; }
          if (arr) { var f = arr.filter(function (x) { return (typeof x === 'string' && /^✗|FAIL/.test(x)) || (x && x.ok === false); }).length; res[m.id] = { ok: f === 0, pass: (arr.length - f) + '/' + arr.length, total: arr.length }; }
          else if (out && typeof out === 'object' && 'ok' in out) res[m.id] = { ok: !!out.ok, pass: out.ok ? 'ok' : '', err: out.ok ? '' : 'fail' };
          else res[m.id] = { ok: out !== false, pass: out === false ? '' : 'ok', err: out === false ? 'false' : '' };
        });
        last.tests = res; last.ts = Date.now(); render();
      },
      'ad-export': function () { var n = exportCfg(); setTimeout(function () { alert(bi('Експортовано. Приховано секретів: ', 'Exported. Secrets redacted: ') + n); }, 50); },
      'ad-mem': function () { try { SXMEMBRIDGE.backup(); } catch (e) {} },
      'ad-gov': function () { try { SXCanon.go('system', 'governance'); } catch (e) {} }
    },
    selftest: function () { return modules().length > 0 && typeof exportCfg === 'function'; }
  });

  /* ─────────────────────────── UI ─────────────────────────── */
  function css() {
    if (document.getElementById('sxpl-css')) return;
    var s = document.createElement('style'); s.id = 'sxpl-css';
    s.textContent = [
      '.sxpl-card{border:1px solid rgba(168,85,247,.22);border-radius:var(--rad,10px);margin:0 0 12px;background:rgba(168,85,247,.03)}',
      '.sxpl-card.on{border-color:rgba(0,245,255,.35)}',
      '.sxpl-h{display:flex;align-items:center;gap:10px;padding:12px 14px;cursor:pointer}',
      '.sxpl-h .ic{font-size:18px;color:var(--p,#a855f7)}.sxpl-h .nm{font-family:var(--mono);letter-spacing:2px;font-size:12px}',
      '.sxpl-h .bd{font-family:var(--mono);font-size:8px;letter-spacing:1px;padding:2px 6px;border:1px solid rgba(255,255,255,.2);border-radius:4px;opacity:.7}',
      '.sxpl-sw{margin-left:auto;font-family:var(--mono);font-size:10px;padding:4px 10px;border-radius:999px;border:1px solid rgba(255,255,255,.25);background:none;color:inherit;cursor:pointer}',
      '.sxpl-card.on .sxpl-sw{color:#00ff88;border-color:rgba(0,255,136,.5)}',
      '.sxpl-d{padding:0 14px 6px;font-size:12px;opacity:.65;line-height:1.5}',
      '.sxpl-p{padding:0 14px 10px;font-family:var(--mono);font-size:10px;opacity:.5}',
      '.sxpl-b{padding:4px 14px 14px;border-top:1px dashed rgba(255,255,255,.08)}',
      '.sxpl-t{width:100%;border-collapse:collapse;font-size:11px;margin:8px 0}.sxpl-t th{text-align:left;opacity:.5;font-weight:400;font-family:var(--mono);font-size:9px;letter-spacing:1px}',
      '.sxpl-t td,.sxpl-t th{padding:5px 6px;border-bottom:1px solid rgba(255,255,255,.06);vertical-align:top}.sxpl-t tr.off{opacity:.4}',
      '.sxpl-t .m{font-family:var(--mono);font-size:10px;word-break:break-all}.sxpl-t .ok{color:#00ff88}.sxpl-t .bad{color:#ff6b8a}',
      '.sxpl-r{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0}.sxpl-n{font-size:11px;opacity:.5;line-height:1.5;margin:6px 0 0}',
      '.sxpl-eb{font-family:var(--mono);font-size:9px;letter-spacing:2px;color:rgba(168,85,247,.85);margin:12px 0 0}',
      '@media(max-width:520px){.sxpl-t{display:block;overflow-x:auto}}'
    ].join('');
    document.head.appendChild(s);
  }
  function host() {
    var h = document.getElementById('view-plugins'); if (h) return h;
    var anchor = document.getElementById('tab-settings'); if (!anchor || !anchor.parentNode) return null;
    h = document.createElement('div'); h.className = 'panel'; h.id = 'view-plugins';
    h.setAttribute('data-page', 'system'); h.setAttribute('data-view', 'plugins'); h.hidden = true; h.style.padding = '22px';
    anchor.parentNode.insertBefore(h, anchor.nextSibling); return h;
  }
  function render() {
    var h = host(); if (!h) return; css();
    var kn = document.getElementById('sx261-keykeeper'); if (kn && h.contains(kn)) { kn.remove(); KN = kn; }
    h.innerHTML = '<div class="sec-ttl">' + bi('ПЛАГІНИ SYNTHES', 'SYNTHES PLUGINS') + '</div>' +
      '<p class="sxpl-n" style="margin:0 0 14px">' + bi('Вбудовані плагіни не видаляються, їх можна вимкнути. Шар плагіна в промпті працює нижче CORE та AXIOMS.',
        'Built-in plugins cannot be removed, only switched off. A plugin\'s prompt layer sits below CORE and AXIOMS.') + '</p>' +
      ORDER.map(function (id) {
        var p = REG[id], o = on(id), ex = open === id;
        return '<div class="sxpl-card' + (o ? ' on' : '') + '"><div class="sxpl-h" data-sxpl-open="' + id + '"><span class="ic">' + esc(p.icon) + '</span><span class="nm">' + esc(p.name) +
          '</span>' + (p.builtin ? '<span class="bd">BUILT-IN</span>' : '') + '<span class="bd">v' + esc(p.version) + '</span>' +
          '<button type="button" class="sxpl-sw" data-sxpl-sw="' + id + '">' + (o ? 'ON' : 'OFF') + '</button></div>' +
          '<div class="sxpl-d">' + esc(p.desc) + '</div><div class="sxpl-p">' + bi('Права', 'Permissions') + ': ' + p.perms.map(esc).join(' · ') + '</div>' +
          (ex ? '<div class="sxpl-b" id="sxpl-b-' + id + '"></div>' : '') + '</div>';
      }).join('');
    if (open && REG[open]) { var b = document.getElementById('sxpl-b-' + open); if (b) { if (on(open)) REG[open].render(b); else b.innerHTML = '<p class="sxpl-n">' + bi('Плагін вимкнено.', 'Plugin is off.') + '</p>'; } }
  }
  function onClick(e) {
    var t = e.target.closest && e.target.closest('#view-plugins [data-sxpl-sw],#view-plugins [data-sxpl-open],#view-plugins [data-sxpl]'); if (!t) return;
    if (t.hasAttribute('data-sxpl-sw')) { e.stopPropagation(); return toggle(t.getAttribute('data-sxpl-sw')); }
    if (t.hasAttribute('data-sxpl-open')) { var id = t.getAttribute('data-sxpl-open'); open = open === id ? '' : id; ls(K + '_open', open); return render(); }
    var a = t.getAttribute('data-sxpl');
    for (var i = 0; i < ORDER.length; i++) { var p = REG[ORDER[i]]; if (p.actions && p.actions[a] && on(p.id)) return p.actions[a](); }
  }
  document.addEventListener('click', onClick);
  host();

  function selftest() {
    var r = []; function t(n, ok) { r.push((ok ? '✓ ' : '✗ ') + n); }
    t('01 builtins', !!(REG.admin && REG.keykeeper && REG.admin.builtin && REG.keykeeper.builtin));
    t('02 host view', !!document.getElementById('view-plugins'));
    t('03 маршрут system:plugins', (function () { try { return SXCanon.t('plugins') !== 'plugins'; } catch (e) { return false; } })());
    t('04 keykeeper ↔ SXCorePrompt', !window.SXCorePrompt || (SXCorePrompt.personaAddon('dev').indexOf('KEYKEEPER') >= 0) === on('keykeeper'));
    t('05 admin addon в промпті', !window.SXCorePrompt || (SXCorePrompt.personaAddon('dev').indexOf('ADMINISTRATOR') >= 0) === on('admin'));
    t('06 ключі не в промпті', (function () { var H = hub(); if (!H || !window.SXCorePrompt) return true; var a = SXCorePrompt.personaAddon('dev');
      return H.PROV_DEFS.every(function (p) { var k = (H.state()[p.id] || {}).key; return !k || a.indexOf(k) < 0; }); })());
    t('07 plugin selftests', ORDER.every(function (id) { try { return REG[id].selftest ? REG[id].selftest() : true; } catch (e) { return false; } }));
    console.log('[SXPLUG ' + V + ']\n' + r.join('\n')); return r;
  }
  function off() { document.removeEventListener('click', onClick); var h = document.getElementById('view-plugins'); if (h) h.innerHTML = ''; window.SXPLUG = { V: V, disabled: true, on: function () { return false; }, promptAddon: function () { return ''; } }; }

  window.SXPLUG = { V: V, register: register, on: on, setOn: setOn, toggle: toggle, list: function () { return ORDER.slice(); }, get: function (id) { return REG[id]; },
    promptAddon: promptAddon, render: render, selftest: selftest, off: off };
})();
