
/* Надписи из ядра набраны ЗАГЛАВНЫМИ («НАЗВА ПРОЄКТУ», «ЗБЕРЕГТИ ЗАПИС»). На страницах Памʼяти и Журнала
   приводим их к обычному виду: «Назва проєкту». Трогаем только текст подписей, кнопок и вкладок;
   поля ввода, списки выбора и данные не меняются. Аббревиатуры (KPI, JSON, SQL, MEM7, P0…) сохраняются. */
(function () {
  /* только панели этих разделов: даже если маршрут ещё не обновился, «Налаштування» и чат не затрагиваются */
  var VIEWS = ['memory', 'projects', 'tasks', 'development', 'save', 'dictionary', 'day', 'journal', 'finance'];
  var PANELS = VIEWS.map(function (v) { return '.panel[data-view="' + v + '"]'; }).join(',');
  var SEL = '.sec-ttl,label.lbl,.m7-form label,.m7-btn,.m7-tab,.m7-kpi span,.m7-hit b,.nx-tab,.nx-mini:not(select),.nx-card .k,.btn,.sx-tab-act,.nx-chip';
  var KEEP = { KPI: 1, SQL: 1, JSON: 1, CSV: 1, TXT: 1, PDF: 1, API: 1, LLM: 1, MCP: 1, SYNTHES: 1, SINTEZ: 1, ID: 1, URL: 1, AI: 1, RAM: 1, DISK: 1, EVO: 1, UI: 1, OK: 1, USD: 1, UAH: 1, QR: 1, PIN: 1, CORE: 1, LAW: 1, MD: 1 };
  var MAP = { DREAMLAYER: 'DreamLayer', SAVE: 'Save', MEGALAB: 'MegaLab' };
  var UP = /^(?:[А-ЯІЇЄҐ][А-ЯІЇЄҐʼ’']*|[A-Z][A-Zʼ’']+)$/, FIRST = /[A-Za-zА-Яа-яІіЇїЄєҐґ]/;
  /* слово ЗАГЛАВНЫМИ (от 2 букв, не аббревиатура) → строчными; первая буква строки остаётся заглавной */
  function fix(str) {
    if (!str || !/[A-ZА-ЯІЇЄҐ]{2}/.test(str)) return null;
    var m = str.match(FIRST), capFirst = !!m && m[0] === m[0].toUpperCase() && m[0] !== m[0].toLowerCase();
    var out = str.replace(/[A-Za-zА-Яа-яІіЇїЄєҐґ0-9ʼ’']+/g, function (w) {
      if (MAP[w]) return MAP[w];
      if (KEEP[w] || /\d/.test(w) || !UP.test(w)) return w;
      return w.toLowerCase();
    });
    if (capFirst) out = out.replace(FIRST, function (c) { return c.toUpperCase(); });
    return out === str ? null : out;
  }
  function run() {
    var R = document.documentElement;
    if (!R.classList.contains('sx2-mem') && !R.classList.contains('sx2-jour')) return;
    var panels = document.querySelectorAll(PANELS);
    for (var k = 0; k < panels.length; k++) {
      var pn = panels[k]; if (pn.hidden || !pn.getClientRects().length) continue;
      var els = pn.querySelectorAll(SEL);
      for (var i = 0; i < els.length; i++) {
        var w = document.createTreeWalker(els[i], NodeFilter.SHOW_TEXT, null, false), n;
        while ((n = w.nextNode())) {
          var p = n.parentNode; if (p && /^(SELECT|OPTION|TEXTAREA|SCRIPT|STYLE)$/.test(p.nodeName)) continue;
          var f = fix(n.nodeValue); if (f !== null) n.nodeValue = f;
        }
      }
    }
  }
  setInterval(function () { try { run(); } catch (e) {} }, 400);
  window.SX2CASE = { fix: fix, run: run };
})();
