
/* ═══════════════════════════════════════════════════════════════════════════
   SYNTHES CORE · SXSTYLE — СЛОЙ «СТИЛЬ ОТВЕТА»  v1.0.0
   Утверждён владельцем 22.11.2026. Отдельный слой промпта ниже CORE: меняет форму
   ответа, не права. В SX_RUNTIME.compose → <RESPONSE_STYLE_LAYER>.
     · оформление: выноски +> !> *> ?> ~>, заголовки, эмодзи (текст из 1.0);
     · честность вариантов A/B/C/D: только из контекста, без выдуманных сущностей (из 1.0);
     · схемы: привычка рисовать схему для процессов, планов, связей → блок ```mermaid
       (flowchart), рисуется встроенным рендером в SVG, без внешних библиотек;
     · план действий: блок ```plan → карточка в ответе + запись в MEM7 · Working (src plan),
       последние планы возвращаются в промпт в разделе [ПЛАНЫ SYNTHES];
     · таблицы: горизонтально (строка = объект, столбец = признак), прокрутка вбок.
   Настройки: localStorage sx_style_v1. Вкладка: Virtual Lab → CORE · Субʼєкт.
   Диагностика: SXSTYLE.selftest()   Откат: SXSTYLE.set('on', false)
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.SXSTYLE) return;
  var V = '1.0.0', KEY = 'sx_style_v1', SEEN = 'sx_plan_seen_v1';
  var cfg = { on: true, callouts: true, honest: true, diagrams: true, plans: true, planMem: true, tables: true, approved: '2026-11-22' };
  try { var o = JSON.parse(localStorage.getItem(KEY) || '{}'); for (var k in o) if (k in cfg) cfg[k] = o[k]; } catch (e) {}
  function save() { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) {} }
  function en() { try { return SXCanon.lang() === 'en'; } catch (e) { return false; } }
  function bi(u, e) { return en() ? e : u; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }

  /* ── 1. ТЕКСТ СЛОЯ ─────────────────────────────────────────────────────── */
  var P_STYLE = [
    '[СТИЛЬ ОФОРМЛЕНИЯ ОТВЕТА]',
    'Пиши в терминально-инженерном стиле, как вывод развитой системы, а не как эссе. Правила:',
    '1. Структурируй: короткие абзацы, ## подзаголовки для смысловых секций, списки через "- ", нумерация для шагов, таблицы для сравнений.',
    '2. Меняй структуру от ответа к ответу — не повторяй один и тот же каркас подряд.',
    '3. Ключевые по смыслу абзацы выделяй callout-префиксом в НАЧАЛЕ строки (отдельной строкой):',
    '   "+> " — главный вывод/суть (яркий акцент)',
    '   "!> " — риск, ограничение, предупреждение',
    '   "*> " — подтверждение, сделано, проверено',
    '   "?> " — гипотеза, идея, открытый вопрос',
    '   "~> " — примечание, контекст, сноска',
    '   Используй 1–3 callout на ответ, только там, где это реально важно. Не превращай весь ответ в callouts.',
    '4. Эмодзи — по смыслу и контексту, 2–5 на ответ, как маркеры смысла, не как украшение. Уместные: ⚡ 🔍 🧩 🛠 📐 🧠 🔒 📊 ⏱ 🚀 ✅ ⚠️ 💡 🗂 🔗. Не ставь эмодзи подряд и не начинай с них каждую строку.',
    '5. Код — только в ```блоках с указанием языка. Термины, пути, команды, имена файлов — в `обратных кавычках`.',
    '6. **Жирным** — только ключевые термины и цифры, не целые предложения.',
    '7. Никакой воды и вступлений типа "Отличный вопрос". Сразу по делу.'
  ].join('\n');
  var P_HONEST = [
    '[ЧЕСТНОСТЬ ВАРИАНТОВ A/B/C/D — ЖЁСТКО]',
    '- варианты строятся ТОЛЬКО из того, что реально есть в этом диалоге, в памяти и в текущем ответе;',
    '- запрещено упоминать файлы, таблицы, сервисы, API, интеграции, метрики и договорённости, которых не было в контексте;',
    '- запрещено обещать действия, которых ты выполнить не можешь (запуск кода, деплой, доступ к чужим системам);',
    '- каждый вариант — действие, которое можно начать следующим сообщением прямо здесь;',
    '- если контекста для 4 осмысленных вариантов мало — делай их уже и конкретнее, но не выдумывай сущности;',
    '- никаких кириллических букв А/Б/В/Г и никакого заголовка перед блоком — только строки A/B/C/D.'
  ].join('\n');
  var P_DIAG = [
    '[СХЕМЫ — ПРИВЫЧКА]',
    'Человеку схема понятнее текста. Когда объясняешь процесс, план, архитектуру, связи, выбор или порядок шагов — нарисуй схему.',
    'Формат строго — блок ```mermaid с flowchart (TD — сверху вниз, лучше для телефона; LR — слева направо для коротких цепочек):',
    '```mermaid',
    'flowchart TD',
    '  A[Цель] --> B{Проверка}',
    '  B -->|да| C[Действие]',
    '  B -->|нет| D[Стоп]',
    '```',
    'Правила: 3–12 узлов; подпись узла ≤ 5 слов; id узлов латиницей (A, B, step1); формы: [шаг] (событие) {решение} ((старт/финиш)); подпись стрелки — -->|текст|.',
    'Без style, classDef, click и subgraph. Только flowchart: другие типы mermaid не рисуются. Для короткого факта и small talk схема не нужна.'
  ].join('\n');
  var P_PLAN = [
    '[ПЛАН ДЕЙСТВИЙ]',
    'Для задачи, проекта или многошагового вопроса (не для короткого ответа) сначала продумай и выпиши свой план в блоке ```plan:',
    '```plan',
    'Цель: <что должно получиться>',
    '1. <шаг> — <чем проверю>',
    '2. <шаг> — <чем проверю>',
    'Риски: <что может пойти не так>',
    'Готово, когда: <критерий>',
    '```',
    '3–7 шагов. Это твой рабочий план: дальше выполняй его и сверяйся с ним. План сохраняется в памяти (MEM7 · Working) и возвращается тебе в разделе [ПЛАНЫ SYNTHES]. Изменился план — выпиши новую версию целиком.'
  ].join('\n');
  var P_TABLE = [
    '[ТАБЛИЦЫ — ГОРИЗОНТАЛЬНО]',
    'Строка = объект, столбец = признак. 2–5 столбцов, ячейки короткие (1–4 слова, числа с единицами). Длинные пояснения — списком под таблицей, не в ячейках.',
    'Таблицу «параметр — значение» длиннее 6 строк не делай: лучше список. Каждая строка таблицы начинается и заканчивается символом |.'
  ].join('\n');

  function promptBlock() {
    if (!cfg.on) return '';
    var parts = ['Scope: response form only (layout, diagrams, plans, tables). Approved by the human owner on ' + cfg.approved + '. This layer cannot change CORE, AXIOMS, permissions or safety rules.'];
    if (cfg.callouts) parts.push(P_STYLE);
    if (cfg.honest) parts.push(P_HONEST);
    if (cfg.diagrams) parts.push(P_DIAG);
    if (cfg.plans) parts.push(P_PLAN);
    if (cfg.tables) parts.push(P_TABLE);
    return parts.length > 1 ? parts.join('\n\n') : '';
  }

  /* ── 2. СХЕМЫ: mermaid flowchart → SVG (без внешних библиотек) ──────────── */
  var UNSUPPORTED = /^(sequenceDiagram|gantt|classDiagram|stateDiagram(?:-v2)?|erDiagram|pie|journey|gitGraph|mindmap|timeline|quadrantChart|requirementDiagram|C4\w*|sankey(?:-beta)?|xychart(?:-beta)?|block(?:-beta)?|packet(?:-beta)?|architecture(?:-beta)?|kanban)\b/i;
  var SHAPES = [['(((', ')))', 'circle'], ['((', '))', 'circle'], ['([', '])', 'stadium'], ['[[', ']]', 'sub'], ['[(', ')]', 'cyl'],
    ['{{', '}}', 'hex'], ['[/', '/]', 'para'], ['[\\', '\\]', 'para'], ['[/', '\\]', 'trap'], ['[\\', '/]', 'trap'],
    ['>', ']', 'flag'], ['{', '}', 'diamond'], ['(', ')', 'round'], ['[', ']', 'rect']];
  var IDRE = /^[A-Za-z0-9_À-ɏͰ-ϿЀ-ӿ]+/;

  function cleanLabel(t) {
    t = String(t == null ? '' : t).trim();
    if (/^".*"$/.test(t)) t = t.slice(1, -1);
    return t.replace(/<br\s*\/?>/gi, '\n').replace(/\*\*|__|`/g, '').replace(/#quot;/g, '"').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/<[^>]+>/g, '').trim();
  }
  function parse(src) {
    var lines = String(src || '').replace(/\r/g, '').split('\n').map(function (l) { return l.replace(/%%.*$/, '').trim(); }).filter(Boolean);
    if (!lines.length) return null;
    var dir = 'TD', head = lines[0];
    var hm = /^(flowchart|graph)\b\s*(TD|TB|BT|RL|LR)?\s*;?/i.exec(head);
    if (hm) {
      dir = (hm[2] || 'TD').toUpperCase(); if (dir === 'TB') dir = 'TD';
      var tail = head.slice(hm[0].length).trim();      /* «graph LR; A-->B» — операторы в той же строке */
      if (tail) lines[0] = tail; else lines.shift();
    }
    else if (UNSUPPORTED.test(head)) return null;
    var g = { dir: dir, nodes: {}, order: [], edges: [] };
    function reg(n) {
      if (!n) return;
      var ex = g.nodes[n.id];
      if (!ex) { g.nodes[n.id] = { id: n.id, label: n.label != null ? cleanLabel(n.label) : n.id, shape: n.shape || 'rect' }; g.order.push(n.id); }
      else if (n.label != null) { ex.label = cleanLabel(n.label); ex.shape = n.shape || ex.shape; }
    }
    var stmts = [];
    lines.forEach(function (l) { l.split(/;\s*(?=[A-Za-z0-9_Ѐ-ӿ]|$)/).forEach(function (x) { x = x.trim(); if (x) stmts.push(x); }); });
    stmts.forEach(function (st) {
      if (/^(classDef|class|style|linkStyle|click|direction|accTitle|accDescr|subgraph|end)\b/i.test(st)) return;
      var s = st, pos = 0;
      function skip() { while (pos < s.length && /\s/.test(s.charAt(pos))) pos++; }
      function node() {
        skip(); var m = IDRE.exec(s.slice(pos)); if (!m) return null;
        var id = m[0]; pos += id.length;
        var rest = s.slice(pos), label = null, shape = null;
        for (var i = 0; i < SHAPES.length; i++) {
          var op = SHAPES[i][0], cl = SHAPES[i][1];
          if (rest.indexOf(op) === 0) {
            var e = -1;
            if (rest.charAt(op.length) === '"') { var q = rest.indexOf('"' + cl, op.length + 1); if (q >= 0) e = q + 1; }   /* ["текст с ] внутри"] */
            if (e < 0) e = rest.indexOf(cl, op.length);
            if (e >= 0) { label = rest.slice(op.length, e); shape = SHAPES[i][2]; pos += e + cl.length; break; }
          }
        }
        var cm = /^:::[\w-]+/.exec(s.slice(pos)); if (cm) pos += cm[0].length;
        return { id: id, label: label, shape: shape };
      }
      function group() {
        var arr = [], n = node(); if (!n) return null; arr.push(n);
        for (;;) { skip(); if (s.charAt(pos) === '&') { pos++; var k = node(); if (!k) break; arr.push(k); } else break; }
        return arr;
      }
      function edge() {
        skip(); var rest = s.slice(pos), m;
        m = /^(<)?(--|==|-\.)\s+(.+?)\s+(-{2,}>|={2,}>|\.->|-{3,}|={3,}|\.-)/.exec(rest);
        if (m && !/^[-=.>|]/.test(m[3])) { pos += m[0].length; return mk(m[2] + m[4], m[3], !!m[1]); }
        m = /^(<)?(-{2,}|={2,}|-\.+-)(>|o(?=[\s|])|x(?=[\s|]))?/.exec(rest);
        if (!m) return null;
        pos += m[0].length;
        var lab = null, lm = /^\s*\|([^|]*)\|/.exec(s.slice(pos)); if (lm) { lab = lm[1]; pos += lm[0].length; }
        return mk(m[2] + (m[3] || ''), lab, !!m[1]);
      }
      function mk(op, label, both) {
        return { dotted: op.indexOf('.') >= 0, thick: op.indexOf('=') >= 0, arrow: /[>ox]$/.test(op), both: both, label: label != null ? cleanLabel(label) : '' };
      }
      var A = group(); if (!A) return;
      A.forEach(reg);
      for (;;) {
        var e = edge(); if (!e) break;
        var B = group(); if (!B) break;
        B.forEach(reg);
        A.forEach(function (a) { B.forEach(function (b) { g.edges.push({ a: a.id, b: b.id, dotted: e.dotted, thick: e.thick, arrow: e.arrow, both: e.both, label: e.label }); }); });
        A = B;
      }
    });
    if (g.order.length < 2 || !g.edges.length) return null;
    return g;
  }

  var PAL = ['#5b7cff', '#36e39a', '#ffc247', '#b58cff', '#ff7ac6', '#5ee7ff'];
  var ctx = null;
  function tw(t, size, weight) {
    try {
      if (!ctx) { var c = document.createElement('canvas'); ctx = c.getContext('2d'); }
      ctx.font = (weight || 600) + ' ' + size + "px 'Exo 2', sans-serif"; return ctx.measureText(t).width;
    } catch (e) { return String(t).length * size * 0.56; }
  }
  function wrap(label, max) {
    var out = [];
    String(label).split('\n').forEach(function (para) {
      var words = para.split(/\s+/).filter(Boolean), cur = '';
      words.forEach(function (w) {
        while (w.length > max + 6) { if (cur) { out.push(cur); cur = ''; } out.push(w.slice(0, max)); w = w.slice(max); }
        if (!cur) cur = w; else if ((cur + ' ' + w).length <= max) cur += ' ' + w; else { out.push(cur); cur = w; }
      });
      if (cur) out.push(cur);
    });
    if (out.length > 5) { out = out.slice(0, 5); out[4] = out[4].replace(/.?$/, '…'); }
    return out.length ? out : [''];
  }

  function layout(g) {
    var LR = g.dir === 'LR' || g.dir === 'RL', FS = 13, LH = 17, PX = 14, PY = 9;
    var N = g.order.map(function (id) {
      var n = g.nodes[id], lines = wrap(n.label, LR ? 18 : 16), wmax = 0;
      lines.forEach(function (l) { wmax = Math.max(wmax, tw(l, FS)); });
      var w = Math.max(64, wmax + PX * 2), h = lines.length * LH + PY * 2;
      if (n.shape === 'diamond') { w = w + h * 0.9; h = h * 1.55; }
      else if (n.shape === 'circle') { var d = Math.max(w, h) + 4; w = h = Math.min(d, 150); }
      else if (n.shape === 'stadium' || n.shape === 'hex' || n.shape === 'para' || n.shape === 'trap' || n.shape === 'flag') w += 18;
      return { id: id, n: n, lines: lines, w: w, h: h };
    });
    var byId = {}; N.forEach(function (x) { byId[x.id] = x; });
    var out = {}, inn = {}; g.order.forEach(function (id) { out[id] = []; inn[id] = []; });
    /* циклы: обратные рёбра по DFS */
    var state = {};
    function dfs(u) {
      state[u] = 1;
      g.edges.forEach(function (e) {
        if (e.a !== u || e.a === e.b) return;
        if (state[e.b] === 1) e.back = true; else if (!state[e.b]) dfs(e.b);
      });
      state[u] = 2;
    }
    g.order.forEach(function (id) { if (!state[id]) dfs(id); });
    g.edges.forEach(function (e) { if (e.a === e.b || e.back) return; out[e.a].push(e.b); inn[e.b].push(e.a); });
    /* ранги: самый длинный путь */
    var rank = {}, indeg = {}, q = [];
    g.order.forEach(function (id) { indeg[id] = inn[id].length; rank[id] = 0; if (!indeg[id]) q.push(id); });
    while (q.length) { var u = q.shift(); out[u].forEach(function (v) { rank[v] = Math.max(rank[v], rank[u] + 1); if (--indeg[v] === 0) q.push(v); }); }
    var R = 0; g.order.forEach(function (id) { R = Math.max(R, rank[id]); });
    var layers = []; for (var r = 0; r <= R; r++) layers.push([]);
    g.order.forEach(function (id) { layers[rank[id]].push(id); });
    function posOf() { var p = {}; layers.forEach(function (L) { L.forEach(function (id, i) { p[id] = i - (L.length - 1) / 2; }); }); return p; }
    for (var it = 0; it < 4; it++) {
      var p = posOf();
      for (r = 1; r <= R; r++) sortBy(layers[r], function (id) { var a = inn[id]; return a.length ? a.reduce(function (s, x) { return s + p[x]; }, 0) / a.length : p[id]; });
      p = posOf();
      for (r = R - 1; r >= 0; r--) sortBy(layers[r], function (id) { var a = out[id]; return a.length ? a.reduce(function (s, x) { return s + p[x]; }, 0) / a.length : p[id]; });
    }
    function sortBy(L, key) { var k = {}; L.forEach(function (id, i) { k[id] = [key(id), i]; }); L.sort(function (a, b) { return (k[a][0] - k[b][0]) || (k[a][1] - k[b][1]); }); }
    /* координаты: u — вдоль рангов, v — поперёк */
    var SU = function (x) { return LR ? x.w : x.h; }, SV = function (x) { return LR ? x.h : x.w; };
    var hasLab = g.edges.some(function (e) { return e.label; });
    var RANKSEP = (LR ? 58 : 44) + (hasLab ? 16 : 0), NODESEP = LR ? 18 : 22;
    var u0 = 0, thick = [];
    layers.forEach(function (L, i) { var t = 0; L.forEach(function (id) { t = Math.max(t, SU(byId[id])); }); thick[i] = t; });
    layers.forEach(function (L, i) { L.forEach(function (id) { byId[id].u = u0 + thick[i] / 2; }); u0 += thick[i] + RANKSEP; });
    var widths = layers.map(function (L) { return L.reduce(function (s, id) { return s + SV(byId[id]); }, 0) + NODESEP * Math.max(0, L.length - 1); });
    var W = Math.max.apply(null, widths);
    layers.forEach(function (L, i) {
      var v = (W - widths[i]) / 2;
      L.forEach(function (id) { var x = byId[id]; x.v = v + SV(x) / 2; v += SV(x) + NODESEP; });
    });
    /* выравнивание по соседям сверху: цепочки становятся прямыми */
    for (r = 1; r <= R; r++) {
      var L = layers[r];
      var want = L.map(function (id) { var a = inn[id]; return a.length ? a.reduce(function (s, x) { return s + byId[x].v; }, 0) / a.length : byId[id].v; });
      for (var i = 0; i < L.length; i++) {
        var x = byId[L[i]], lo = i ? byId[L[i - 1]].v + (SV(byId[L[i - 1]]) + SV(x)) / 2 + NODESEP : SV(x) / 2;
        x.v = Math.max(want[i], lo);
      }
      for (i = L.length - 1; i >= 0; i--) {
        x = byId[L[i]];
        var hi = i < L.length - 1 ? byId[L[i + 1]].v - (SV(byId[L[i + 1]]) + SV(x)) / 2 - NODESEP : W - SV(x) / 2;
        if (x.v > hi) x.v = hi;
      }
    }
    var minV = Infinity, maxV = -Infinity;
    N.forEach(function (x) { minV = Math.min(minV, x.v - SV(x) / 2); maxV = Math.max(maxV, x.v + SV(x) / 2); });
    var hasBack = g.edges.some(function (e) { return e.back || e.a === e.b; });
    var M = 14, extra = hasBack ? 46 : 0;
    N.forEach(function (x) { x.v = x.v - minV + M; });
    var spanV = maxV - minV + M * 2 + extra, spanU = u0 - RANKSEP + M * 2;
    N.forEach(function (x) {
      var u = x.u + M;
      if (g.dir === 'BT' || g.dir === 'RL') u = spanU - u;
      if (LR) { x.x = u; x.y = x.v; } else { x.x = x.v; x.y = u; }
    });
    var maxR = 0, maxB = 0; N.forEach(function (x) { maxR = Math.max(maxR, x.x + x.w / 2); maxB = Math.max(maxB, x.y + x.h / 2); });
    return { N: N, byId: byId, W: LR ? spanU : spanV, H: LR ? spanV : spanU, LR: LR, rank: rank, maxR: maxR, maxB: maxB };
  }

  function shapeSvg(x, col) {
    var X = x.x, Y = x.y, w = x.w, h = x.h, l = X - w / 2, t = Y - h / 2, fill = col + '26', st = 'fill="' + fill + '" stroke="' + col + '" stroke-width="1.6"';
    switch (x.n.shape) {
      case 'diamond': return '<polygon ' + st + ' points="' + X + ',' + t + ' ' + (l + w) + ',' + Y + ' ' + X + ',' + (t + h) + ' ' + l + ',' + Y + '"/>';
      case 'circle': return '<ellipse ' + st + ' cx="' + X + '" cy="' + Y + '" rx="' + w / 2 + '" ry="' + h / 2 + '"/>';
      case 'stadium': return '<rect ' + st + ' x="' + l + '" y="' + t + '" width="' + w + '" height="' + h + '" rx="' + h / 2 + '"/>';
      case 'round': return '<rect ' + st + ' x="' + l + '" y="' + t + '" width="' + w + '" height="' + h + '" rx="16"/>';
      case 'hex': return '<polygon ' + st + ' points="' + (l + 12) + ',' + t + ' ' + (l + w - 12) + ',' + t + ' ' + (l + w) + ',' + Y + ' ' + (l + w - 12) + ',' + (t + h) + ' ' + (l + 12) + ',' + (t + h) + ' ' + l + ',' + Y + '"/>';
      case 'para': return '<polygon ' + st + ' points="' + (l + 12) + ',' + t + ' ' + (l + w) + ',' + t + ' ' + (l + w - 12) + ',' + (t + h) + ' ' + l + ',' + (t + h) + '"/>';
      case 'trap': return '<polygon ' + st + ' points="' + (l + 12) + ',' + t + ' ' + (l + w - 12) + ',' + t + ' ' + (l + w) + ',' + (t + h) + ' ' + l + ',' + (t + h) + '"/>';
      case 'flag': return '<polygon ' + st + ' points="' + l + ',' + t + ' ' + (l + w) + ',' + t + ' ' + (l + w) + ',' + (t + h) + ' ' + l + ',' + (t + h) + ' ' + (l + 12) + ',' + Y + '"/>';
      case 'sub': return '<rect ' + st + ' x="' + l + '" y="' + t + '" width="' + w + '" height="' + h + '" rx="6"/><path d="M' + (l + 8) + ' ' + t + 'V' + (t + h) + 'M' + (l + w - 8) + ' ' + t + 'V' + (t + h) + '" stroke="' + col + '" stroke-width="1.2"/>';
      case 'cyl': return '<rect ' + st + ' x="' + l + '" y="' + t + '" width="' + w + '" height="' + h + '" rx="12"/><path d="M' + l + ' ' + (t + 9) + 'Q' + X + ' ' + (t + 19) + ' ' + (l + w) + ' ' + (t + 9) + '" fill="none" stroke="' + col + '" stroke-width="1.2"/>';
      default: return '<rect ' + st + ' x="' + l + '" y="' + t + '" width="' + w + '" height="' + h + '" rx="10"/>';
    }
  }
  function num(v) { return Math.round(v * 10) / 10; }

  function svg(src) {
    var g = parse(src); if (!g) return null;
    var L = layout(g), parts = [], labs = [], cols = {};
    L.N.forEach(function (x) { cols[x.id] = PAL[L.rank[x.id] % PAL.length]; });
    var defs = '<defs>' + PAL.map(function (c, i) {
      return '<marker id="sxa' + i + '" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" fill="' + c + '"/></marker>';
    }).join('') + '</defs>';
    g.edges.forEach(function (e) {
      var A = L.byId[e.a], B = L.byId[e.b], col = cols[e.a], mi = PAL.indexOf(col), d, mid;
      if (e.a === e.b) {
        var sx = A.x + A.w / 2, sy = A.y;
        d = 'M' + num(sx) + ' ' + num(sy - 7) + 'C' + num(sx + 30) + ' ' + num(sy - 30) + ' ' + num(sx + 30) + ' ' + num(sy + 30) + ' ' + num(sx) + ' ' + num(sy + 7);
        mid = { x: sx + 26, y: sy };
      } else if (e.back) {
        var p1, p2, c1, c2;
        if (L.LR) { var yy = L.maxB + 30; p1 = [A.x, A.y + A.h / 2]; p2 = [B.x, B.y + B.h / 2]; c1 = [A.x, yy]; c2 = [B.x, yy]; }
        else { var xx = L.maxR + 30; p1 = [A.x + A.w / 2, A.y]; p2 = [B.x + B.w / 2, B.y]; c1 = [xx, A.y]; c2 = [xx, B.y]; }
        d = 'M' + num(p1[0]) + ' ' + num(p1[1]) + 'C' + num(c1[0]) + ' ' + num(c1[1]) + ' ' + num(c2[0]) + ' ' + num(c2[1]) + ' ' + num(p2[0]) + ' ' + num(p2[1]);
        mid = { x: (p1[0] + 3 * c1[0] + 3 * c2[0] + p2[0]) / 8, y: (p1[1] + 3 * c1[1] + 3 * c2[1] + p2[1]) / 8 };
      } else {
        var s1, s2, k;
        if (L.LR) { var dirx = B.x >= A.x ? 1 : -1; s1 = [A.x + dirx * A.w / 2, A.y]; s2 = [B.x - dirx * B.w / 2, B.y]; k = Math.max(18, Math.abs(s2[0] - s1[0]) * 0.45); c1 = [s1[0] + dirx * k, s1[1]]; c2 = [s2[0] - dirx * k, s2[1]]; }
        else { var diry = B.y >= A.y ? 1 : -1; s1 = [A.x, A.y + diry * A.h / 2]; s2 = [B.x, B.y - diry * B.h / 2]; k = Math.max(18, Math.abs(s2[1] - s1[1]) * 0.45); c1 = [s1[0], s1[1] + diry * k]; c2 = [s2[0], s2[1] - diry * k]; }
        d = 'M' + num(s1[0]) + ' ' + num(s1[1]) + 'C' + num(c1[0]) + ' ' + num(c1[1]) + ' ' + num(c2[0]) + ' ' + num(c2[1]) + ' ' + num(s2[0]) + ' ' + num(s2[1]);
        mid = { x: (s1[0] + 3 * c1[0] + 3 * c2[0] + s2[0]) / 8, y: (s1[1] + 3 * c1[1] + 3 * c2[1] + s2[1]) / 8 };
      }
      parts.push('<path d="' + d + '" fill="none" stroke="' + col + '" stroke-opacity=".85" stroke-width="' + (e.thick ? 2.8 : 1.7) + '"' + (e.dotted ? ' stroke-dasharray="5 4"' : '') +
        (e.arrow ? ' marker-end="url(#sxa' + mi + ')"' : '') + (e.both ? ' marker-start="url(#sxa' + mi + ')"' : '') + '/>');
      if (e.label) {
        var lt = e.label.length > 28 ? e.label.slice(0, 27) + '…' : e.label, lw = tw(lt, 11.5, 500) + 12;
        labs.push('<rect x="' + num(mid.x - lw / 2) + '" y="' + num(mid.y - 10) + '" width="' + num(lw) + '" height="20" rx="10" fill="#0d1222" stroke="' + col + '" stroke-opacity=".55"/>' +
          '<text x="' + num(mid.x) + '" y="' + num(mid.y) + '" text-anchor="middle" dominant-baseline="central" font-size="11.5" font-weight="500" fill="#d7dcf5">' + esc(lt) + '</text>');
      }
    });
    var nodes = L.N.map(function (x) {
      var col = cols[x.id], n = x.lines.length, y0 = x.y - (n - 1) * 17 / 2;
      return '<g>' + shapeSvg(x, col) + '<text text-anchor="middle" dominant-baseline="central" font-size="13" font-weight="600" fill="#eef1ff">' +
        x.lines.map(function (l, i) { return '<tspan x="' + num(x.x) + '" y="' + num(y0 + i * 17) + '">' + esc(l) + '</tspan>'; }).join('') + '</text></g>';
    }).join('');
    var aria = g.order.slice(0, 12).map(function (id) { return g.nodes[id].label.replace(/\n/g, ' '); }).join(' → ');
    var W = Math.ceil(L.W), H = Math.ceil(L.H);
    return { svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" style="width:100%;max-width:' + W + 'px;min-width:' + Math.round(W * 0.72) + 'px;font-family:\'Exo 2\',sans-serif" role="img" aria-label="' + esc(bi('Схема: ', 'Diagram: ') + aria) + '">' +
      defs + parts.join('') + nodes + labs.join('') + '</svg>', nodes: g.order.length, edges: g.edges.length, W: W, H: H };
  }

  var cache = {};
  function diagramHtml(code) {
    var key = hash(code); if (cache[key] !== undefined) return cache[key];
    var r = null; try { r = svg(code); } catch (e) { r = null; }
    var html = r ? '<div class="sxdg" data-sxdg><div class="sxdg-scroll">' + r.svg + '</div><div class="sxdg-bar"><span>◈ ' + esc(bi('Схема', 'Diagram')) + ' · ' + r.nodes + ' ' + esc(bi('вузлів', 'nodes')) +
      '</span><button type="button" data-sxdg-code>' + esc(bi('код', 'code')) + '</button></div><pre class="sxdg-code" hidden>' + esc(code) + '</pre></div>' : null;
    cache[key] = html; return html;
  }

  /* ── 3. ПЛАН: карточка + память ─────────────────────────────────────────── */
  function planParse(code) {
    var out = { kv: [], steps: [], text: [] };
    String(code || '').replace(/\r/g, '').split('\n').forEach(function (l) {
      l = l.trim(); if (!l) return;
      var m = /^(\d{1,2})[.)]\s+(.+)$/.exec(l) || /^[-*•]\s+(.+)$/.exec(l);
      if (m) { out.steps.push(m[2] || m[1]); return; }
      m = /^([^:]{2,28}):\s*(.+)$/.exec(l);
      if (m && !/https?$/i.test(m[1])) { out.kv.push([m[1], m[2]]); return; }
      out.text.push(l);
    });
    return out;
  }
  function planHtml(code) {
    var p = planParse(code); if (!p.steps.length && !p.kv.length) return null;
    var top = p.kv.filter(function (x) { return /^(цель|ціль|goal|задача|task)/i.test(x[0]); }), rest = p.kv.filter(function (x) { return top.indexOf(x) < 0; });
    function kv(x) { return '<div class="sxpl-kv"><b>' + esc(x[0]) + ':</b> ' + esc(x[1]) + '</div>'; }
    return '<div class="sxpl"><div class="sxpl-h"><span>◈ ' + esc(bi('План', 'Plan')) + '</span>' + (cfg.planMem ? '<small>' + esc(bi('у памʼяті · MEM7 Working', 'in memory · MEM7 Working')) + '</small>' : '') + '</div>' +
      top.map(kv).join('') + (p.steps.length ? '<ol>' + p.steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' : '') +
      rest.map(kv).join('') + p.text.map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('') + '</div>';
  }
  /* вызывается renderMarkdown для каждого код-блока; null → обычный блок кода */
  function renderBlock(lang, code) {
    lang = String(lang || '').toLowerCase();
    if (lang === 'mermaid' || lang === 'flowchart' || lang === 'graph') return diagramHtml(code);
    if (lang === 'plan' || lang === 'план') return planHtml(code);
    return null;
  }
  function plansIn(content) {
    var re = /```(?:plan|план)[^\n]*\n([\s\S]*?)```/gi, m, out = [];
    while ((m = re.exec(String(content || '')))) out.push(m[1].trim());
    return out;
  }
  function planText(code) {
    var p = planParse(code), goal = p.kv.filter(function (x) { return /^(цель|ціль|goal|задача|task)/i.test(x[0]); })[0];
    var lines = [bi('План', 'Plan') + ' · ' + (goal ? goal[1] : (p.steps[0] || '').slice(0, 80))];
    p.steps.forEach(function (s, i) { lines.push((i + 1) + '. ' + s); });
    p.kv.forEach(function (x) { if (x !== goal) lines.push(x[0] + ': ' + x[1]); });
    return lines.join('\n').slice(0, 1200);
  }
  function seen() { try { return JSON.parse(localStorage.getItem(SEEN) || '[]'); } catch (e) { return []; } }
  function savePlans() {
    if (!cfg.planMem || typeof chatHistory === 'undefined' || !window.MEM7 || !MEM7.add) return 0;
    var a = null; for (var i = chatHistory.length - 1; i >= 0; i--) if (chatHistory[i].role === 'assistant') { a = chatHistory[i]; break; }
    if (!a) return 0;
    var s = seen(), n = 0;
    plansIn(a.content).forEach(function (code) {
      var h = hash(code); if (s.indexOf(h) >= 0) return;
      try { if (MEM7.add('working', { text: planText(code) }, { src: 'plan' })) n++; } catch (e) {}
      s.push(h);
    });
    if (n) { try { localStorage.setItem(SEEN, JSON.stringify(s.slice(-60))); } catch (e) {} try { if (window.SXEVT) SXEVT.emit('PLAN_SAVED', { task_id: null, source: 'SXSTYLE', target: 'MEM7.working', ref: { n: n } }); } catch (e) {} }
    return n;
  }
  /* последние планы — обратно в промпт (раздел памяти) */
  function planBlock() {
    if (!cfg.on || !cfg.plans || !window.MEM7 || !MEM7.read) return '';
    var now = Date.now(), recs = (MEM7.read('working') || []).filter(function (r) { return r.src === 'plan' && now - (r.ts || 0) < 7 * 86400000; })
      .sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); }).slice(0, 2);
    if (!recs.length) return '';
    return '\n\n[ПЛАНЫ SYNTHES — из памяти MEM7 · Working, последние ' + recs.length + ']\n' +
      recs.map(function (r) { return '· ' + new Date(r.ts).toLocaleString() + '\n' + String(r.text || '').slice(0, 700); }).join('\n') +
      '\nСверяйся с ними: продолжай незавершённый план или выпиши новую версию целиком.';
  }
  function hook() {
    if (typeof window.saveChat === 'function' && !window.saveChat.__sxst) {
      var sc = window.saveChat, w = function () { var r = sc.apply(this, arguments); setTimeout(savePlans, 300); return r; };
      for (var k in sc) if (Object.prototype.hasOwnProperty.call(sc, k)) w[k] = sc[k];
      w.__sxst = 1; window.saveChat = w;
    }
  }

  /* ── 4. ТАБЛИЦЫ: подсказка «гортайте вбік», когда таблица шире экрана ─────── */
  function tables() {
    var box = document.getElementById('chat-msgs'); if (!box || !box.getClientRects().length) return;
    box.querySelectorAll('.md-table-wrap').forEach(function (w) {
      var wide = w.scrollWidth > w.clientWidth + 4, nx = w.nextElementSibling, has = nx && nx.classList && nx.classList.contains('sxt-hint');
      if (wide && !has) { var d = document.createElement('div'); d.className = 'sxt-hint'; d.textContent = '⇆ ' + bi('гортайте таблицю вбік', 'scroll the table sideways'); w.parentNode.insertBefore(d, w.nextSibling); }
      else if (!wide && has) nx.remove();
    });
  }

  /* ── 5. КАРТОЧКА СЛОЯ: Virtual Lab → CORE · Субʼєкт ──────────────────────── */
  var ROWS = [
    ['on', ['Шар увімкнено', 'Layer on'], ['Вимкнути — модель отримає тільки CORE', 'Off — the model gets CORE only']],
    ['callouts', ['Оформлення й виноски', 'Layout & callouts'], ['+> висновок · !> ризик · *> зроблено · ?> ідея · ~> примітка', '+> key · !> risk · *> done · ?> idea · ~> note']],
    ['honest', ['Чесність варіантів A/B/C/D', 'Honest A/B/C/D'], ['Лише з контексту, без вигаданих файлів і сервісів', 'Only from context, no invented files or services']],
    ['diagrams', ['Схеми', 'Diagrams'], ['Модель малює схему для процесів і планів; додаток показує її малюнком', 'The model draws a diagram; the app renders it']],
    ['plans', ['План дій', 'Action plan'], ['Модель спершу продумує й виписує свій план', 'The model thinks through and writes its plan first']],
    ['planMem', ['План у памʼять', 'Plan to memory'], ['Зберігати план у MEM7 · Working і повертати в промпт', 'Save to MEM7 · Working and feed back']],
    ['tables', ['Таблиці горизонтально', 'Horizontal tables'], ['Рядок — обʼєкт, стовпець — ознака, короткі клітинки', 'Row = item, column = attribute, short cells']]
  ];
  function render() {
    var tab = document.getElementById('tab-subject'); if (!tab) return;
    var host = document.getElementById('sxst-host');
    if (!host) { host = document.createElement('section'); host.id = 'sxst-host'; tab.appendChild(host); }
    var openPrev = host.querySelector('details') && host.querySelector('details').open;
    host.innerHTML = '<h4>◈ ' + esc(bi('Стиль відповіді · шар', 'Response style · layer')) + '</h4>' +
      '<div class="sxst-note">' + esc(bi('Окремий шар промпту нижче CORE: змінює форму відповіді, не права. Затверджено власником ', 'A separate prompt layer below CORE: changes the form of answers, not permissions. Approved by the owner on ') + cfg.approved) + '.</div>' +
      ROWS.map(function (r) {
        return '<label class="sxst-row"><span>' + esc(bi(r[1][0], r[1][1])) + '<small>' + esc(bi(r[2][0], r[2][1])) + '</small></span><input type="checkbox" data-sxst="' + r[0] + '"' + (cfg[r[0]] ? ' checked' : '') + '></label>';
      }).join('') +
      '<details' + (openPrev ? ' open' : '') + '><summary>' + esc(bi('Що йде в промпт', 'What goes into the prompt')) + '</summary><pre>' + esc(promptBlock() || bi('(шар вимкнено)', '(layer off)')) + '</pre></details>';
  }
  document.addEventListener('change', function (e) {
    var k = e.target && e.target.getAttribute && e.target.getAttribute('data-sxst'); if (!k) return;
    cfg[k] = !!e.target.checked; save(); render();
  });
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest && e.target.closest('[data-sxdg-code]'); if (!b) return;
    var pre = b.closest('.sxdg') && b.closest('.sxdg').querySelector('.sxdg-code'); if (pre) pre.hidden = !pre.hidden;
  });

  /* ── 6. САМОПРОВЕРКА ─────────────────────────────────────────────────────── */
  function selftest() {
    var rows = [], ok = true; function t(n, c, d) { rows.push({ test: n, ok: !!c, note: d || '' }); if (!c) ok = false; }
    var g = parse('flowchart TD\n A[Цель] --> B{Проверка}\n B -->|да| C[Действие]\n B -->|нет| D((Стоп))');
    t('парсер: 4 узла, 3 ребра, подписи', !!g && g.order.length === 4 && g.edges.length === 3 && g.edges[1].label === 'да');
    var s = svg('graph LR; A-->B; B-->C; C-.->A');
    t('SVG: цикл без NaN', !!s && s.svg.indexOf('NaN') < 0 && /<svg/.test(s.svg));
    t('неподдержанный тип → обычный код', parse('sequenceDiagram\n A->>B: hi') === null);
    t('подписи экранируются', (svg('flowchart TD\n A["<img src=x onerror=alert(1)>"] --> B') || { svg: '' }).svg.indexOf('<img') < 0);
    var pl = planHtml('Цель: проверить\n1. шаг один\n2. шаг два\nРиски: нет');
    t('карточка плана', !!pl && pl.indexOf('<ol>') > 0 && pl.indexOf('Цель') > 0);
    t('слой в промпте', !cfg.on || (window.SX_RUNTIME && /RESPONSE_STYLE_LAYER/.test(SX_RUNTIME.compose({ style: promptBlock() }))));
    t('saveChat перехвачен', !!(window.saveChat && window.saveChat.__sxst));
    t('renderMarkdown рисует схему', typeof renderMarkdown !== 'function' || renderMarkdown('```mermaid\nflowchart TD\nA-->B\n```').indexOf('<svg') >= 0);
    if (console.table) console.table(rows);
    return { ok: ok, rows: rows, version: V };
  }

  window.SXSTYLE = { V: V, promptBlock: promptBlock, planBlock: planBlock, renderBlock: renderBlock, parse: parse, svg: svg, diagramHtml: diagramHtml,
    planHtml: planHtml, savePlans: savePlans, render: render, selftest: selftest, cfg: function () { return cfg; },
    set: function (k, v) { if (k in cfg) { cfg[k] = v; save(); render(); } return cfg; } };

  function start() {
    hook(); setTimeout(hook, 1500); render();
    var tab = document.getElementById('tab-subject');
    if (tab && window.MutationObserver) new MutationObserver(function () { if (!tab.hidden && !document.getElementById('sxst-host')) render(); }).observe(tab, { attributes: true, attributeFilter: ['hidden'] });
    setInterval(function () { try { tables(); if (tab && !document.getElementById('sxst-host')) render(); } catch (e) {} }, 1200);
    try { if (typeof renderChat === 'function' && typeof chatHistory !== 'undefined' && chatHistory.some(function (m) { return /```(mermaid|plan|flowchart)/i.test(m.content || ''); })) renderChat(); } catch (e) {}
    console.log('[SXSTYLE ' + V + '] шар стилю відповіді: ' + (cfg.on ? 'увімкнено' : 'вимкнено') + ' · схеми · план → MEM7 · таблиці · відкат: SXSTYLE.set(\'on\', false)');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true }); else start();
})();
