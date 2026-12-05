
/* ═══════════════════════════════════════════════════════════════════════════
   SYNTHES ONE · СЛОЙ 2.5.3 «LAB + CONTRACT» — PHASE I-5

   Первый слой, который пишет. Точка записи ровно одна:
     localStorage['sx_contracts_v3']  —  и только через
     SXCONTRACT.create / save / delete / import
   Прямых обращений к localStorage в слое нет. Ключи sx_canon_skills,
   sx_tasks_v1, sx_events_v1, sx_canon_* и реестр ролей не изменяются.

   ЧТО ПОЯВЛЯЕТСЯ
     LAB · lab       конструктор ContractV3: роль, инструкция, навыки
                     (default / optional / forbidden), инструменты
                     (allowed / forbidden), слоты моделей A·B·C, лимит
                     токенов, политика MCP по способностям.
     CONTRACT · list реальный список шаблонов: включение, правка, клон,
                     экспорт, импорт, удаление, диагностика движка.

   ОТКУДА БЕРУТСЯ СПИСКИ. Вторых реестров слой не заводит:
     роли        SXREG.roles()        (нормализованные, skills.default)
     навыки      SXREG.SKILLS         (канон 12 + 2 алиаса)
     инструменты SXREG.tools()        (= HUB.REGISTRY)
     провайдеры  SXREG.providers()    (= PROV_DEFS)
     MCP         SXMCP.listProviders()
   Если реестр недоступен — секция честно пишет об этом и не выдумывает
   содержимое.

   ЧЕГО СЛОЙ НЕ ДЕЛАЕТ. Он не исполняет контракты. Сохранённый шаблон
   пока ничем не подхватывается: чат-путь по-прежнему идёт через activeRole.
   Связывание контракта с прогоном — фаза E, и в интерфейсе это написано,
   а не замаскировано.

   Зависимость: слой 2.5.0 (I-1) отдаёт ему панель contract:list —
   в renderContract() добавлена передача управления сюда. Это правка
   собственного слоя, а не ещё одна обёртка поверх обёртки.

   Диагностика: SXLAB.selftest()
   Откат:       SXLAB.off(), либо удалить этот <script> целиком.
                Сохранённые контракты при откате остаются в хранилище —
                их удаляет только явное действие пользователя.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.SXLAB) return;

  var V = '2.5.3';
  var editing = null;   /* id правимого контракта, null = новый */
  var dirty = false;
  var draft = blank();
  var msg = null;       /* {kind:'ok'|'err', text:''} */

  /* ── утилиты ─────────────────────────────────────────────────────────── */
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  function lang() {
    try { return (window.SXCanon && SXCanon.lang) ? SXCanon.lang() : 'uk'; } catch (e) { return 'uk'; }
  }
  function bi(uk, en) { return lang() === 'en' ? en : uk; }
  function csv(s) {
    return String(s || '').split(',').map(function (x) { return x.trim(); })
      .filter(function (x) { return x.length; });
  }

  /* ── реестры: только чтение канонических источников ──────────────────── */
  function roles() {
    try { return (window.SXREG && SXREG.roles) ? SXREG.roles() : (window.ROLES || []); }
    catch (e) { return []; }
  }
  function skills() {
    try { return (window.SXREG && SXREG.SKILLS) ? SXREG.SKILLS : []; } catch (e) { return []; }
  }
  function tools() {
    try {
      if (window.SXREG && SXREG.tools) return SXREG.tools();
      return (window.HUB && HUB.REGISTRY) || [];
    } catch (e) { return []; }
  }
  function provs() {
    try {
      if (window.SXREG && SXREG.providers) return SXREG.providers();
      return window.PROV_DEFS || [];
    } catch (e) { return []; }
  }
  function mcps() {
    try { return (window.SXMCP && SXMCP.listProviders) ? SXMCP.listProviders() : []; }
    catch (e) { return []; }
  }
  function toolName(t) {
    return typeof t === 'string' ? t : (t && (t.name || t.id)) || '?';
  }
  /* SXMCP.getProvider().tools — карта id -> {id}, а не массив (normalizeTools) */
  function mcpToolIds(p) {
    var t = p && p.tools;
    if (Array.isArray(t)) return t.map(toolName);
    if (t && typeof t === 'object') return Object.keys(t);
    return [];
  }

  /* ── черновик ────────────────────────────────────────────────────────── */
  function blank() {
    return {
      name: '', domain: '', tags: '', enabled: true,
      roleId: '', instruction: '',
      skills: {},      /* id -> 'default'|'optional'|'forbidden' */
      tools: {},       /* id -> 'allowed'|'forbidden' */
      slots: { A: { provider: '', model: '' }, B: { provider: '', model: '' }, C: { provider: '', model: '' } },
      maxTokens: '',
      mcp: {}          /* provId -> {enabled, caps:{read,execute,write,autonomous}, tools:{id:1}} */
    };
  }

  function toDraft(c) {
    var d = blank();
    d.name = c.name || ''; d.domain = c.domain || '';
    d.tags = (c.tags || []).join(', ');
    d.enabled = c.enabled !== false;
    d.roleId = (c.role && c.role.id) || '';
    d.instruction = c.instruction || '';
    ['default', 'optional', 'forbidden'].forEach(function (g) {
      ((c.skills && c.skills[g]) || []).forEach(function (s) { d.skills[s] = g; });
    });
    ((c.tools && c.tools.allowed) || []).forEach(function (t) { d.tools[t] = 'allowed'; });
    ((c.tools && c.tools.forbidden) || []).forEach(function (t) { d.tools[t] = 'forbidden'; });
    ['A', 'B', 'C'].forEach(function (k) {
      var s = c.modelSlots && c.modelSlots[k];
      if (s) d.slots[k] = { provider: s.provider || '', model: s.model || '' };
    });
    var rp = c.resourcePolicy || {};
    d.maxTokens = rp.maxTokens == null ? '' : String(rp.maxTokens);
    var ps = (rp.mcp && rp.mcp.providers) || {};
    Object.keys(ps).forEach(function (pid) {
      var p = ps[pid] || {};
      var e = { enabled: p.enabled === true, caps: {}, tools: {} };
      ['read', 'execute', 'write', 'autonomous'].forEach(function (k) {
        e.caps[k] = (p.capabilities && p.capabilities[k]) || 'deny';
      });
      ((p.tools && p.tools.allow) || []).forEach(function (t) { e.tools[t] = 1; });
      d.mcp[pid] = e;
    });
    return d;
  }

  function toContract(d) {
    var sk = { default: [], optional: [], forbidden: [] };
    Object.keys(d.skills).forEach(function (id) {
      var g = d.skills[id];
      if (sk[g]) sk[g].push(id);
    });
    var tl = { allowed: [], forbidden: [] };
    Object.keys(d.tools).forEach(function (id) {
      if (d.tools[id] === 'allowed') tl.allowed.push(id);
      else if (d.tools[id] === 'forbidden') tl.forbidden.push(id);
    });
    var slots = {};
    ['A', 'B', 'C'].forEach(function (k) {
      var s = d.slots[k];
      if (s && (s.provider || s.model)) slots[k] = { provider: s.provider, model: s.model };
    });
    var rp = {};
    if (String(d.maxTokens).trim() !== '') {
      var n = parseInt(d.maxTokens, 10);
      if (!isNaN(n)) rp.maxTokens = n;
    }
    var ps = {}, any = false;
    Object.keys(d.mcp).forEach(function (pid) {
      var e = d.mcp[pid];
      if (!e || !e.enabled) return;
      any = true;
      var al = Object.keys(e.tools).filter(function (t) { return e.tools[t]; });
      ps[pid] = {
        enabled: true,
        capabilities: {
          read: e.caps.read, execute: e.caps.execute,
          write: e.caps.write, autonomous: e.caps.autonomous
        },
        tools: { allow: al }
      };
    });
    if (any) rp.mcp = { enabled: true, providers: ps };

    var c = {
      name: d.name, domain: d.domain, tags: csv(d.tags), enabled: !!d.enabled,
      role: { id: d.roleId }, instruction: d.instruction,
      skills: sk, tools: tl, modelSlots: slots, resourcePolicy: rp
    };
    if (editing) c.id = editing;
    return c;
  }

  /* ── стиль ───────────────────────────────────────────────────────────── */
  var CSS =
    '.lb{font-family:var(--body)}' +
    '.lb-sec{margin:18px 0 8px;font:600 11px var(--mono,monospace);letter-spacing:2px;color:var(--c,#00f5ff)}' +
    '.lb-hint{font-size:11px;color:#8b90a8;line-height:1.6;margin:0 0 8px}' +
    '.lb-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px}' +
    '.lb-row{display:flex;align-items:center;gap:9px;padding:6px 0;border-bottom:1px solid rgba(255,255,255,.05)}' +
    '.lb-row b{flex:1;font:500 12px var(--body);color:#c2c7da;overflow-wrap:anywhere}' +
    '.lb-row .tag{flex:none;font-size:9px;opacity:.5}' +
    '.lb-row select{flex:none;width:126px;min-height:38px;font-size:12px}' +
    '.lb-grp{border:1px solid #28223e;border-radius:12px;padding:8px 11px;margin-bottom:8px}' +
    '.lb-grp>summary{cursor:pointer;font:600 11px var(--mono,monospace);letter-spacing:1.5px;color:#9aa0b8;min-height:32px;display:flex;align-items:center}' +
    '.lb-msg{border-radius:10px;padding:9px 11px;font-size:11.5px;line-height:1.6;margin:10px 0}' +
    '.lb-msg.ok{border:1px solid #1e5c44;color:#7ce0b0;background:rgba(0,255,136,.05)}' +
    '.lb-msg.err{border:1px solid #6b2438;color:#ff9ab0;background:rgba(255,77,109,.05)}' +
    '.lb-card{border:1px solid #28223e;border-radius:14px;padding:13px;margin-bottom:10px}' +
    '.lb-card h4{font:600 14px var(--body);margin:0 0 4px}' +
    '.lb-card .meta{font:11px var(--mono,monospace);color:#8b90a8;line-height:1.7;overflow-wrap:anywhere}' +
    '.lb-off{opacity:.45}' +
    '.lb-kpi{display:flex;gap:14px;flex-wrap:wrap;font:11px var(--mono,monospace);color:#8b90a8;margin-bottom:12px}' +
    '.lb-kpi b{color:#dfe4f2;font-size:15px;display:block}';

  function style() {
    if ($('sxlab-css')) return;
    var s = document.createElement('style');
    s.id = 'sxlab-css'; s.textContent = CSS;
    document.head.appendChild(s);
  }

  /* ── конструктор ─────────────────────────────────────────────────────── */
  function sel(name, val, opts) {
    return '<select class="inp" data-lab="' + name + '">' + opts.map(function (o) {
      return '<option value="' + esc(o[0]) + '"' + (o[0] === val ? ' selected' : '') + '>' +
             esc(o[1]) + '</option>';
    }).join('') + '</select>';
  }

  function labHTML() {
    var h = '<div class="lb">';

    h += '<div class="sec-ttl">' + bi('КОНСТРУКТОР КОНТРАКТУ', 'CONTRACT BUILDER') + '</div>';
    h += '<p class="lb-hint">' + esc(bi(
      'Шаблон виконання: роль, інструкція, навички, інструменти, слоти моделей. Зберігається у SXCONTRACT за схемою ContractV3. Виконанням шаблон поки не підхоплюється — зв’язування з прогоном це фаза E.',
      'An execution template: role, instruction, skills, tools, model slots. Stored in SXCONTRACT under the ContractV3 schema. Nothing executes it yet — binding a template to a run is phase E.'
    )) + '</p>';

    h += '<p class="lb-hint">' + (editing
      ? bi('Правиться контракт ', 'Editing contract ') + '<b>' + esc(editing) + '</b>'
      : bi('Новий контракт', 'New contract')) + '</p>';

    if (msg) h += '<div class="lb-msg ' + msg.kind + '">' + msg.text + '</div>';

    /* — основное — */
    h += '<div class="lb-sec">' + bi('ОСНОВНЕ', 'BASICS') + '</div>';
    h += '<div class="lb-grid">' +
      '<input class="inp" data-lab="name" placeholder="' + bi('назва', 'name') + '" value="' + esc(draft.name) + '">' +
      '<input class="inp" data-lab="domain" placeholder="' + bi('домен', 'domain') + '" value="' + esc(draft.domain) + '">' +
      '<input class="inp" data-lab="tags" placeholder="' + bi('теги через кому', 'tags, comma separated') + '" value="' + esc(draft.tags) + '">' +
      sel('enabled', draft.enabled ? '1' : '0',
        [['1', bi('увімкнено', 'enabled')], ['0', bi('вимкнено', 'disabled')]]) +
      '</div>';

    /* — роль — */
    var rs = roles();
    h += '<div class="lb-sec">' + bi('РОЛЬ', 'ROLE') + '</div>';
    if (!rs.length) {
      h += '<p class="lb-hint">' + bi('реєстр ролей недоступний', 'role registry unavailable') + '</p>';
    } else {
      h += sel('roleId', draft.roleId,
        [['', bi('— не обрано —', '— not selected —')]].concat(rs.map(function (r) {
          return [r.id, (r.icon ? r.icon + ' ' : '') + r.name + ' · L' + r.autonomy];
        })));
      var cur = rs.filter(function (r) { return r.id === draft.roleId; })[0];
      if (cur) {
        h += '<p class="lb-hint">' + esc(cur.desc || '') +
          (cur.skills && cur.skills.default && cur.skills.default.length
            ? '<br>' + bi('навички ролі: ', 'role skills: ') + esc(cur.skills.default.join(' · '))
            : '') + '</p>';
        h += '<button type="button" class="btn sm" data-lab-act="useprompt">' +
          bi('Взяти інструкцію ролі', 'Use the role prompt') + '</button>';
      }
    }

    /* — инструкция — */
    h += '<div class="lb-sec">' + bi('ІНСТРУКЦІЯ', 'INSTRUCTION') + '</div>';
    h += '<textarea class="inp" rows="5" data-lab="instruction" placeholder="' +
      bi('що саме робить роль у цьому контракті', 'what the role does under this contract') +
      '">' + esc(draft.instruction) + '</textarea>';

    /* — навыки — */
    var sk = skills();
    h += '<div class="lb-sec">' + bi('НАВИЧКИ', 'SKILLS') + '</div>';
    if (!sk.length) {
      h += '<p class="lb-hint">' + bi('реєстр навичок недоступний', 'skill registry unavailable') + '</p>';
    } else {
      h += '<p class="lb-hint">' + esc(bi(
        'default вмикається завжди, optional — за наміром, forbidden не активується ніколи. runtime позначає навички, які реально впливають на промпт.',
        'default is always on, optional depends on intent, forbidden never activates. runtime marks skills that actually shape the prompt.'
      )) + '</p>';
      h += sk.map(function (s) {
        var nm = lang() === 'en' ? (s.en || s.id) : (s.uk || s.id);
        return '<div class="lb-row"><b>' + esc(nm) + ' <span class="tag">' + esc(s.id) + '</span></b>' +
          (s.runtime ? '<span class="tag">runtime</span>' : '') +
          sel('sk:' + s.id, draft.skills[s.id] || '',
            [['', '—'], ['default', 'default'], ['optional', 'optional'], ['forbidden', 'forbidden']]) +
          '</div>';
      }).join('');
    }

    /* — инструменты — */
    var tl = tools();
    h += '<div class="lb-sec">' + bi('ІНСТРУМЕНТИ', 'TOOLS') + '</div>';
    if (!tl.length) {
      h += '<p class="lb-hint">' + bi('реєстр інструментів недоступний', 'tool registry unavailable') + '</p>';
    } else {
      var groups = {};
      tl.forEach(function (t) { (groups[t.group || 'other'] = groups[t.group || 'other'] || []).push(t); });
      h += '<p class="lb-hint">' + esc(bi(
        'Каталог береться з HUB. Дозвіл тут — намір контракту, а не факт підключення: стан сервісу показує SYSTEM · підключення.',
        'The catalogue comes from HUB. Allowing a tool here is the contract intent, not a connection: service state lives in SYSTEM · connections.'
      )) + '</p>';
      h += Object.keys(groups).sort().map(function (g) {
        var picked = groups[g].filter(function (t) { return draft.tools[t.id]; }).length;
        return '<details class="lb-grp"><summary>' + esc(g.toUpperCase()) + ' · ' + groups[g].length +
          (picked ? ' · ' + bi('обрано ', 'picked ') + picked : '') + '</summary>' +
          groups[g].map(function (t) {
            return '<div class="lb-row"><b>' + esc(t.name || t.id) + ' <span class="tag">' + esc(t.id) + '</span></b>' +
              sel('tl:' + t.id, draft.tools[t.id] || '',
                [['', '—'], ['allowed', bi('дозволено', 'allowed')], ['forbidden', bi('заборонено', 'forbidden')]]) +
              '</div>';
          }).join('') + '</details>';
      }).join('');
    }

    /* — слоты моделей — */
    var pv = provs();
    h += '<div class="lb-sec">' + bi('СЛОТИ МОДЕЛЕЙ', 'MODEL SLOTS') + '</div>';
    h += '<p class="lb-hint">' + esc(bi(
      'A — основний, B — резерв, C — дешевий. Порожній слот не зберігається.',
      'A is primary, B is fallback, C is the cheap one. An empty slot is not saved.'
    )) + '</p>';
    h += ['A', 'B', 'C'].map(function (k) {
      var s = draft.slots[k];
      return '<div class="lb-grid" style="margin-bottom:8px">' +
        sel('slot:' + k + ':provider', s.provider,
          [['', bi('слот ', 'slot ') + k + ' — ' + bi('провайдер', 'provider')]].concat(
            pv.map(function (p) { return [p.id, k + ' · ' + (p.name || p.id)]; }))) +
        '<input class="inp" data-lab="slot:' + k + ':model" placeholder="' +
          bi('модель для слота ', 'model for slot ') + k + '" value="' + esc(s.model) + '">' +
        '</div>';
    }).join('');

    /* — ресурсы — */
    h += '<div class="lb-sec">' + bi('РЕСУРСИ', 'RESOURCES') + '</div>';
    h += '<input class="inp" data-lab="maxTokens" inputmode="numeric" placeholder="' +
      bi('ліміт токенів (необов’язково)', 'token limit (optional)') + '" value="' + esc(draft.maxTokens) + '">';

    /* — MCP — */
    var mp = mcps();
    h += '<div class="lb-sec">' + bi('ПОЛІТИКА MCP', 'MCP POLICY') + '</div>';
    if (!mp.length) {
      h += '<p class="lb-hint">' + bi('жодного MCP-провайдера не зареєстровано',
                                      'no MCP provider registered') + '</p>';
    } else {
      h += '<p class="lb-hint">' + esc(bi(
        'Саме це читає SXMCP.authorize перед кожним викликом. deny — заборона, approval — потрібне підтвердження, allow — дозвіл.',
        'This is exactly what SXMCP.authorize reads before every call. deny blocks, approval asks, allow permits.'
      )) + '</p>';
      h += mp.map(function (p) {
        var e = draft.mcp[p.id] || { enabled: false, caps: { read: 'deny', execute: 'deny', write: 'deny', autonomous: 'deny' }, tools: {} };
        var caps = ['read', 'execute', 'write', 'autonomous'].map(function (c) {
          return '<div class="lb-row"><b>' + c + '</b>' +
            sel('mcp:' + p.id + ':cap:' + c, e.caps[c],
              [['deny', 'deny'], ['approval', 'approval'], ['allow', 'allow']]) + '</div>';
        }).join('');
        var tls = mcpToolIds(p).map(function (id) {
          return '<div class="lb-row"><b>' + esc(id) + '</b>' +
            sel('mcp:' + p.id + ':tool:' + id, e.tools[id] ? '1' : '',
              [['', '—'], ['1', bi('дозволено', 'allowed')]]) + '</div>';
        }).join('');
        return '<details class="lb-grp"' + (e.enabled ? ' open' : '') + '><summary>' +
          esc(p.id) + (p.mock ? ' · MOCK' : '') + (e.enabled ? ' · ' + bi('увімкнено', 'on') : '') +
          '</summary>' +
          '<div class="lb-row"><b>' + bi('провайдер у контракті', 'provider in contract') + '</b>' +
          sel('mcp:' + p.id + ':enabled', e.enabled ? '1' : '',
            [['', bi('вимкнено', 'off')], ['1', bi('увімкнено', 'on')]]) + '</div>' +
          caps + tls + '</details>';
      }).join('');
    }

    /* — действия — */
    h += '<div class="toolbar" style="margin-top:18px">' +
      '<button type="button" class="btn" data-lab-act="save">' + bi('ЗБЕРЕГТИ', 'SAVE') + '</button>' +
      '<button type="button" class="btn" data-lab-act="saveas">' + bi('ЗБЕРЕГТИ ЯК НОВИЙ', 'SAVE AS NEW') + '</button>' +
      '<button type="button" class="btn" data-lab-act="check">' + bi('ПЕРЕВІРИТИ', 'VALIDATE') + '</button>' +
      '<button type="button" class="btn" data-lab-act="reset">' + bi('ОЧИСТИТИ', 'RESET') + '</button>' +
      '<button type="button" class="btn" data-go="contract:list">' + bi('ДО СПИСКУ', 'TO THE LIST') + '</button>' +
      '</div>';

    return h + '</div>';
  }

  function renderLab() {
    var p = $('view-lab');
    if (!p) return false;
    style();
    if (!p.__lab) {
      p.__lab = 1;
      Array.prototype.forEach.call(p.children, function (n) {
        n.setAttribute('data-lab-hidden', '1');
        n.style.display = 'none';
      });
      var host = document.createElement('div');
      host.id = 'sxlab-host';
      p.appendChild(host);
    }
    var host = $('sxlab-host');
    if (!host) return false;
    host.innerHTML = labHTML();
    return true;
  }

  /* ── ввод ────────────────────────────────────────────────────────────── */
  function setField(name, val) {
    dirty = true;
    var p = name.split(':');
    if (p[0] === 'sk') { if (val) draft.skills[p[1]] = val; else delete draft.skills[p[1]]; return; }
    if (p[0] === 'tl') { if (val) draft.tools[p[1]] = val; else delete draft.tools[p[1]]; return; }
    if (p[0] === 'slot') { draft.slots[p[1]][p[2]] = val; return; }
    if (p[0] === 'mcp') {
      var pid = p[1];
      var e = draft.mcp[pid] || (draft.mcp[pid] = {
        enabled: false, caps: { read: 'deny', execute: 'deny', write: 'deny', autonomous: 'deny' }, tools: {}
      });
      if (p[2] === 'enabled') e.enabled = val === '1';
      else if (p[2] === 'cap') e.caps[p[3]] = val;
      else if (p[2] === 'tool') { if (val) e.tools[p[3]] = 1; else delete e.tools[p[3]]; }
      return;
    }
    if (name === 'enabled') { draft.enabled = val === '1'; return; }
    draft[name] = val;
  }

  function onInput(e) {
    var t = e.target;
    if (!t || !t.getAttribute) return;
    var f = t.getAttribute('data-lab');
    if (!f) return;
    setField(f, t.value);
    /* перерисовываем только там, где меняется состав формы */
    if (f === 'roleId') renderLab();
  }

  /* ── сохранение ──────────────────────────────────────────────────────── */
  function preview() {
    var payload = toContract(draft);
    var norm = SXCONTRACT.normalize(payload);
    return { payload: payload, norm: norm, v: SXCONTRACT.validate(norm) };
  }

  function check() {
    if (!window.SXCONTRACT) { msg = { kind: 'err', text: 'SXCONTRACT ' + bi('недоступний', 'unavailable') }; renderLab(); return null; }
    var r = preview();
    if (r.v.valid && !r.v.warnings.length) {
      msg = { kind: 'ok', text: bi('Контракт валідний за схемою ContractV3.', 'Contract is valid under ContractV3.') };
    } else {
      msg = {
        kind: r.v.valid ? 'ok' : 'err',
        text: (r.v.errors.length ? '<b>' + bi('помилки', 'errors') + ':</b> ' + esc(r.v.errors.join(' · ')) + '<br>' : '') +
              (r.v.warnings.length ? '<b>' + bi('попередження', 'warnings') + ':</b> ' + esc(r.v.warnings.join(' · ')) : '')
      };
    }
    renderLab();
    return r.v;
  }

  function save(asNew) {
    if (!window.SXCONTRACT) { msg = { kind: 'err', text: 'SXCONTRACT ' + bi('недоступний', 'unavailable') }; renderLab(); return null; }
    var payload = toContract(draft);
    if (asNew) delete payload.id;
    var r = (asNew || !editing) ? SXCONTRACT.create(payload) : SXCONTRACT.save(payload);
    if (r.ok) {
      editing = r.id;
      dirty = false;
      msg = {
        kind: 'ok',
        text: bi('Збережено: ', 'Saved: ') + '<b>' + esc(r.id) + '</b>' +
          (r.warnings && r.warnings.length
            ? '<br>' + bi('попередження: ', 'warnings: ') + esc(r.warnings.join(' · ')) : '') +
          '<br>' + bi('Шаблон збережено, але виконанням ще не підхоплюється — фаза E.',
                      'The template is stored but nothing executes it yet — phase E.')
      };
    } else {
      msg = { kind: 'err', text: bi('Не збережено: ', 'Not saved: ') + esc((r.errors || []).join(' · ')) };
    }
    renderLab();
    return r;
  }

  function edit(id) {
    var c = SXCONTRACT && SXCONTRACT.load ? SXCONTRACT.load(id) : null;
    if (!c) return false;
    editing = id; draft = toDraft(c); dirty = false;
    msg = { kind: 'ok', text: bi('Завантажено у конструктор: ', 'Loaded into the builder: ') + '<b>' + esc(id) + '</b>' };
    renderLab();
    try { if (window.SXDOCK) SXDOCK.open('lab', 'lab'); } catch (e) {}
    return true;
  }

  function reset() {
    editing = null; draft = blank(); dirty = false; msg = null;
    renderLab();
  }

  /* ── список контрактов ───────────────────────────────────────────────── */
  function listHTML() {
    if (!window.SXCONTRACT) {
      return '<p class="hint">' + bi('Contract Engine не завантажений.', 'Contract Engine is not loaded.') + '</p>';
    }
    var d = SXCONTRACT.diagnostics();
    var rows = SXCONTRACT.list();
    var h = '<div class="lb">';
    h += '<div class="lb-kpi">' +
      '<div><b>' + d.count + '</b>' + bi('контрактів', 'contracts') + '</div>' +
      '<div><b>' + d.valid + '</b>' + bi('валідних', 'valid') + '</div>' +
      '<div><b>' + d.invalid + '</b>' + bi('битих', 'invalid') + '</div>' +
      '<div><b>' + rows.filter(function (c) { return c.enabled; }).length + '</b>' + bi('увімкнено', 'enabled') + '</div>' +
      '</div>';
    h += '<div class="toolbar">' +
      '<button type="button" class="btn" data-lab-act="new">' + bi('НОВИЙ КОНТРАКТ', 'NEW CONTRACT') + '</button>' +
      '<button type="button" class="btn" data-lab-act="exportall">' + bi('ЕКСПОРТ УСІХ', 'EXPORT ALL') + '</button>' +
      '<button type="button" class="btn" data-lab-act="importpick">' + bi('ІМПОРТ', 'IMPORT') + '</button>' +
      '<input type="file" hidden id="sxlab-file" accept=".json,application/json">' +
      '</div>';
    if (msg) h += '<div class="lb-msg ' + msg.kind + '">' + msg.text + '</div>';

    if (!rows.length) {
      h += '<p class="hint">' + esc(bi(
        'Контрактів ще немає. Створи перший у LAB — роль, інструкція, навички, інструменти, слоти моделей.',
        'No contracts yet. Build the first one in LAB — role, instruction, skills, tools, model slots.'
      )) + '</p></div>';
      return h;
    }

    h += rows.map(function (c) {
      var v = SXCONTRACT.validate(c);
      var sk = (c.skills && c.skills.default) || [];
      var al = (c.tools && c.tools.allowed) || [];
      var slots = Object.keys(c.modelSlots || {});
      var mcp = (c.resourcePolicy && c.resourcePolicy.mcp && c.resourcePolicy.mcp.providers)
        ? Object.keys(c.resourcePolicy.mcp.providers) : [];
      return '<div class="lb-card' + (c.enabled ? '' : ' lb-off') + '">' +
        '<h4>' + esc(c.name || bi('без назви', 'untitled')) + '</h4>' +
        '<div class="meta">' +
          'id ' + esc(c.id) + '<br>' +
          bi('роль', 'role') + ' ' + esc((c.role && c.role.id) || '—') +
          ' · ' + bi('навички', 'skills') + ' ' + (sk.length ? esc(sk.join(' ')) : '—') +
          ' · ' + bi('інструменти', 'tools') + ' ' + (al.length ? esc(al.join(' ')) : '—') +
          '<br>' + bi('слоти', 'slots') + ' ' + (slots.length ? esc(slots.join(' ')) : '—') +
          (mcp.length ? ' · MCP ' + esc(mcp.join(' ')) : '') +
          (v.valid ? '' : '<br><span style="color:var(--r,#ff4d6d)">' + esc(v.errors.join(' · ')) + '</span>') +
        '</div>' +
        '<div class="toolbar" style="margin-top:9px">' +
          '<button type="button" class="btn sm" data-lab-act="edit" data-id="' + esc(c.id) + '">' + bi('ПРАВИТИ', 'EDIT') + '</button>' +
          '<button type="button" class="btn sm" data-lab-act="toggle" data-id="' + esc(c.id) + '">' +
            (c.enabled ? bi('ВИМКНУТИ', 'DISABLE') : bi('УВІМКНУТИ', 'ENABLE')) + '</button>' +
          '<button type="button" class="btn sm" data-lab-act="clone" data-id="' + esc(c.id) + '">' + bi('КЛОН', 'CLONE') + '</button>' +
          '<button type="button" class="btn sm" data-lab-act="export" data-id="' + esc(c.id) + '">' + bi('ЕКСПОРТ', 'EXPORT') + '</button>' +
          '<button type="button" class="btn sm danger" data-lab-act="del" data-id="' + esc(c.id) + '">' + bi('ВИДАЛИТИ', 'DELETE') + '</button>' +
        '</div></div>';
    }).join('');

    return h + '</div>';
  }

  function renderList() {
    var body = $('sx-contract-body');
    if (!body) return false;
    style();
    var head = $('sx-contract-head');
    if (head && window.SXCONTRACT) {
      head.textContent = 'SXCONTRACT ' + SXCONTRACT.V + ' · ' + bi('сховище ', 'store ') + SXCONTRACT.KEY;
    }
    body.innerHTML = listHTML();
    var f = $('sxlab-file');
    if (f) f.onchange = function () { importFile(this); };
    return true;
  }

  /* ── файловые операции ───────────────────────────────────────────────── */
  function download(name, text) {
    try {
      var b = new Blob([text], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(b); a.download = name;
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 400);
      return true;
    } catch (e) { return false; }
  }

  function importFile(inp) {
    var f = inp && inp.files && inp.files[0];
    if (!f) return;
    var r = new FileReader();
    r.onload = function () {
      var res = SXCONTRACT.import(String(r.result), { overwrite: false, migrateOld: true });
      msg = res.imported
        ? { kind: 'ok', text: bi('Імпортовано: ', 'Imported: ') + res.imported +
            (res.errors.length ? '<br>' + esc(res.errors.join(' · ')) : '') }
        : { kind: 'err', text: bi('Нічого не імпортовано. ', 'Nothing imported. ') + esc(res.errors.join(' · ')) };
      renderList();
    };
    r.readAsText(f);
    inp.value = '';
  }

  /* ── действия ────────────────────────────────────────────────────────── */
  function onClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var b = t.closest('[data-lab-act]');
    if (!b) return;
    var act = b.getAttribute('data-lab-act');
    var id = b.getAttribute('data-id');
    e.preventDefault();

    if (act === 'save') return void save(false);
    if (act === 'saveas') return void save(true);
    if (act === 'check') return void check();
    if (act === 'reset') return void reset();
    if (act === 'new') { reset(); try { if (window.SXDOCK) SXDOCK.open('lab', 'lab'); } catch (x) {} return; }
    if (act === 'useprompt') {
      var r = roles().filter(function (x) { return x.id === draft.roleId; })[0];
      if (r && r.prompt) { draft.instruction = r.prompt; dirty = true; renderLab(); }
      return;
    }
    if (act === 'edit') return void edit(id);
    if (act === 'toggle') {
      var c = SXCONTRACT.load(id);
      if (!c) return;
      c.enabled = !c.enabled;
      var rr = SXCONTRACT.save(c);
      msg = rr.ok ? null : { kind: 'err', text: esc((rr.errors || []).join(' · ')) };
      return void renderList();
    }
    if (act === 'clone') {
      var cl = SXCONTRACT.clone(id, {});
      msg = cl.ok
        ? { kind: 'ok', text: bi('Клон створено: ', 'Clone created: ') + '<b>' + esc(cl.id) + '</b>' }
        : { kind: 'err', text: esc(cl.error || (cl.errors || []).join(' · ')) };
      return void renderList();
    }
    if (act === 'export') {
      var ex = SXCONTRACT.export(id);
      if (ex.ok) download('contract-' + id.slice(0, 8) + '.json', ex.json);
      return;
    }
    if (act === 'exportall') {
      var ea = SXCONTRACT.exportAll();
      if (ea.ok) download('sxcontracts.json', ea.json);
      return;
    }
    if (act === 'importpick') {
      var f = $('sxlab-file');
      if (f) f.click();
      return;
    }
    if (act === 'del') {
      var name = (SXCONTRACT.load(id) || {}).name || id;
      if (!window.confirm(bi('Видалити контракт «', 'Delete contract "') + name +
                          bi('»? Дію не скасувати.', '"? This cannot be undone.'))) return;
      SXCONTRACT.delete(id);
      if (editing === id) reset();
      msg = { kind: 'ok', text: bi('Видалено.', 'Deleted.') };
      return void renderList();
    }
  }

  /* ── диагностика ─────────────────────────────────────────────────────── */
  function selftest() {
    var rows = [], ok = true;
    function t(n, c, d) { rows.push({ test: n, ok: !!c, detail: d || '' }); if (!c) ok = false; }

    t('01 SXCONTRACT доступен', !!window.SXCONTRACT);
    t('02 конструктор отрисован', !!$('sxlab-host'));
    t('03 реестр ролей читается', roles().length > 0, roles().length + ' ролей');
    t('04 реестр навыков читается', skills().length > 0, skills().length + ' навыков');
    t('05 реестр инструментов читается', tools().length > 0, tools().length + ' сервисов');
    t('06 провайдеры читаются', provs().length > 0, provs().length + ' провайдеров');

    var before = window.SXCONTRACT ? SXCONTRACT.list().length : -1;

    /* круг: черновик -> контракт -> схема -> черновик */
    var keep = { e: editing, d: draft, m: msg };
    editing = null;
    draft = blank();
    draft.name = '__selftest__'; draft.roleId = (roles()[0] || {}).id || 'core';
    draft.instruction = 'x';
    var sid = (skills()[0] || {}).id;
    if (sid) draft.skills[sid] = 'forbidden';
    var tid = (tools()[0] || {}).id;
    if (tid) draft.tools[tid] = 'allowed';
    draft.slots.A = { provider: (provs()[0] || {}).id || 'p', model: 'm' };
    draft.maxTokens = '100';
    var mp = mcps()[0];
    if (mp) {
      draft.mcp[mp.id] = { enabled: true, caps: { read: 'allow', execute: 'approval', write: 'deny', autonomous: 'deny' }, tools: {} };
      var tn = mcpToolIds(mp)[0];
      if (tn) draft.mcp[mp.id].tools[tn] = 1;
    }
    var pr = preview();
    t('07 черновик проходит схему', pr.v.valid, pr.v.errors.join(' · '));
    t('08 запрещённый навык лёг в forbidden',
      !sid || (pr.norm.skills.forbidden || []).indexOf(sid) >= 0);
    t('09 слот A сохранён', !!pr.norm.modelSlots.A);
    t('10 лимит токенов в resourcePolicy', pr.norm.resourcePolicy.maxTokens === 100);
    t('11 политика MCP в форме, которую читает SXMCP',
      !mp || (pr.norm.resourcePolicy.mcp &&
              pr.norm.resourcePolicy.mcp.enabled === true &&
              pr.norm.resourcePolicy.mcp.providers[mp.id].capabilities.execute === 'approval'));
    if (mp && window.SXMCP && SXMCP.authorize) {
      var au = SXMCP.authorize(pr.norm, { provider: mp.id, tool: mcpToolIds(mp)[0], capability: 'read' });
      t('12 SXMCP принимает контракт', au && au.decision === 'allow', au ? au.decision + '/' + (au.reason || '') : '—');
    } else t('12 SXMCP принимает контракт', true, 'MCP не зарегистрирован — проверка пропущена');

    var rt = toDraft(pr.norm);
    t('13 обратное чтение не теряет роль', rt.roleId === draft.roleId);
    t('14 обратное чтение не теряет навык', !sid || rt.skills[sid] === 'forbidden');

    editing = keep.e; draft = keep.d; msg = keep.m;
    renderLab();

    var after = window.SXCONTRACT ? SXCONTRACT.list().length : -1;
    t('15 селф-тест ничего не записал', before === after, before + ' -> ' + after);

    console.table(rows);
    return { ok: ok, rows: rows, version: V };
  }

  function off() {
    document.removeEventListener('click', onClick);
    document.removeEventListener('change', onInput);
    document.removeEventListener('input', onInput);
    var host = $('sxlab-host');
    if (host && host.parentNode) host.parentNode.removeChild(host);
    var p = $('view-lab');
    if (p) {
      p.__lab = 0;
      Array.prototype.forEach.call(p.querySelectorAll('[data-lab-hidden]'), function (n) {
        n.style.display = ''; n.removeAttribute('data-lab-hidden');
      });
    }
    var s = $('sxlab-css');
    if (s && s.parentNode) s.parentNode.removeChild(s);
    delete window.SXLAB;
    try { if (window.SXDOCK && SXDOCK.render) SXDOCK.render(); } catch (e) {}
    console.log('[SXLAB] слой 2.5.3 снят · сохранённые контракты остались в хранилище');
  }

  function boot() {
    style();
    document.addEventListener('click', onClick);
    document.addEventListener('change', onInput);
    document.addEventListener('input', onInput);
    renderLab();
    console.log('[SXLAB ' + V + '] конструктор контрактов активен · запись: ' +
      (window.SXCONTRACT ? SXCONTRACT.KEY : '—') + ' · откат: SXLAB.off()');
  }

  window.SXLAB = {
    V: V,
    renderLab: renderLab, renderList: renderList,
    edit: edit, save: save, check: check, reset: reset,
    draft: function () { return JSON.parse(JSON.stringify(draft)); },
    editing: function () { return editing; },
    selftest: selftest, off: off
  };

  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 0); }, { once: true });
  else setTimeout(boot, 0);
})();
