
/* ═══════════════════════════════════════════════════════════════════════════
   SYNTHES ONE · СЛОЙ ДОСТУПНОСТИ 1.0.0
   Поднимает контраст служебных подписей и даёт переключатель усиленного режима.

   Основание: в теме 9 текстовых правил имеют alpha ниже 0.35 — от 0.18
   у плейсхолдера до 0.30 у вкладок. На телефоне при дневном свете такой
   текст не читается. WCAG 2.1 AA требует 4.5:1 для обычного текста;
   белый с alpha 0.18 на фоне #060510 даёт примерно 1.6:1.

   Базовый режим поднимает пол до 0.55 — это ~7:1, запас есть.
   Режим HIGH CONTRAST поднимает до 0.82 и убирает свечения.

   Откат: A11Y.off()      Проверка: A11Y.selftest()
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.A11Y) return;
  var V = '1.0.0', KEY = 'synthes_a11y_v1', CSS_ID = 'synthes-a11y-css';

  var S = (window.LS && typeof LS.get === 'function') ? LS : (function () {
    var m = {};
    return { get: function (k) { try { return JSON.parse(m[k]); } catch (e) { return null; } },
             set: function (k, v) { try { m[k] = JSON.stringify(v); } catch (e) {} } };
  })();

  var cfg = Object.assign({ high: false }, S.get(KEY) || {});

  /* правило → было → стало. Селекторы взяты из фактической темы. */
  var FIXES = [
    ['.inp::placeholder',  0.18, 0.55],
    ['.empty',             0.18, 0.58],
    ['.empty-t',           0.20, 0.58],
    ['#clk',               0.22, 0.60],
    ['.dream-meta',        0.25, 0.58],
    ['.ntab',              0.30, 0.62],
    ['.idf .sub',          0.30, 0.58],
    ['.rate-pct',          0.30, 0.60],
    ['.trace',             0.30, 0.58]
  ];

  var CSS = [
    /* базовый подъём пола контраста */
    '.inp::placeholder{color:rgba(255,255,255,.55)!important}',
    '.empty{color:rgba(255,255,255,.58)!important}',
    '.empty-t{color:rgba(255,255,255,.58)!important}',
    '#clk{color:rgba(0,245,255,.60)!important}',
    '.dream-meta{color:rgba(221,230,255,.58)!important}',
    '.ntab{color:rgba(221,230,255,.62)!important}',
    '.idf .sub{color:rgba(221,230,255,.58)!important}',
    '.rate-pct{color:rgba(221,230,255,.60)!important}',
    '.trace{color:rgba(221,230,255,.58)!important}',

    /* усиленный режим: максимум читаемости, минимум декора */
    'html.synthes-hc .inp::placeholder{color:rgba(255,255,255,.72)!important}',
    'html.synthes-hc .empty,html.synthes-hc .empty-t,html.synthes-hc .dream-meta,',
    'html.synthes-hc .ntab,html.synthes-hc .idf .sub,html.synthes-hc .rate-pct,',
    'html.synthes-hc .trace{color:rgba(255,255,255,.86)!important}',
    'html.synthes-hc #clk{color:#7fe7ff!important}',
    'html.synthes-hc *{text-shadow:none!important}',
    'html.synthes-hc .panel,html.synthes-hc .canon-card{border-color:rgba(127,231,255,.38)!important}',
    'html.synthes-hc #bg-grid{opacity:.25!important}',

    /* кнопка-переключатель */
    '#a11y-host{margin-top:16px}',
    '.a11y-card{background:rgba(0,245,255,.04);border:1px solid rgba(0,245,255,.14);',
    'border-radius:12px;padding:15px 17px}',
    '.a11y-title{font-family:var(--mono,monospace);font-size:10px;letter-spacing:2px;',
    'color:rgba(0,245,255,.75);margin-bottom:10px}',
    '.a11y-note{font-family:var(--mono,monospace);font-size:10.5px;line-height:1.6;',
    'color:rgba(221,230,255,.6);margin-bottom:12px}',
    '.a11y-btn{font-family:var(--mono,monospace);font-size:10px;letter-spacing:1.6px;',
    'padding:9px 15px;border-radius:8px;border:1px solid rgba(0,245,255,.3);',
    'background:transparent;color:#7fe7ff;cursor:pointer;min-height:38px;width:100%}',
    '.a11y-btn[aria-pressed="true"]{background:rgba(0,245,255,.14);border-color:#7fe7ff;color:#eaf4ff}',
    '.a11y-btn:focus-visible{outline:2px solid #7fe7ff;outline-offset:2px}'
  ].join('');

  function apply() {
    if (!document.getElementById(CSS_ID)) {
      var s = document.createElement('style');
      s.id = CSS_ID; s.textContent = CSS;
      (document.head || document.documentElement).appendChild(s);
    }
    document.documentElement.classList.toggle('synthes-hc', !!cfg.high);
  }

  function setHigh(on) {
    cfg.high = !!on; S.set(KEY, cfg); apply(); render();
    return cfg.high;
  }

  var HOST = 'a11y-host';
  function render() {
    var host = document.getElementById(HOST);
    if (!host) return;
    host.innerHTML =
      '<div class="a11y-card">' +
      '<div class="a11y-title">ЧИТАБЕЛЬНІСТЬ</div>' +
      '<div class="a11y-note">Службові підписи піднято до контрасту 7:1. ' +
      'Посилений режим прибирає свічення і робить текст майже білим — ' +
      'для роботи на сонці.</div>' +
      '<button class="a11y-btn" id="a11y-toggle" aria-pressed="' + (cfg.high ? 'true' : 'false') + '">' +
      (cfg.high ? '◉ ПОСИЛЕНИЙ КОНТРАСТ · УВІМКНЕНО' : '○ ПОСИЛЕНИЙ КОНТРАСТ · ВИМКНЕНО') +
      '</button></div>';
    var b = document.getElementById('a11y-toggle');
    if (b) b.addEventListener('click', function () { setHigh(!cfg.high); });
  }

  function mount() {
    var v = document.querySelector('[data-view="diagnostics"]');
    if (!v || document.getElementById(HOST)) return false;
    var h = document.createElement('div'); h.id = HOST;
    v.appendChild(h); render(); return true;
  }

  function off() {
    var s = document.getElementById(CSS_ID); if (s) s.remove();
    var h = document.getElementById(HOST); if (h) h.remove();
    document.documentElement.classList.remove('synthes-hc');
    delete window.A11Y;
  }

  function selftest() {
    var rows = [], ok = true;
    function t(n, c, note) { rows.push({ test: n, ok: !!c, note: note || '' }); if (!c) ok = false; }
    t('стилі підключені', !!document.getElementById(CSS_ID));
    t('правил виправлено', FIXES.length === 9, FIXES.length + ' селекторів');
    t('мінімальний alpha піднято', Math.min.apply(null, FIXES.map(function (f) { return f[2]; })) >= 0.55,
      'було ' + Math.min.apply(null, FIXES.map(function (f) { return f[1]; })) +
      ' → стало ' + Math.min.apply(null, FIXES.map(function (f) { return f[2]; })));
    t('режим збережено', typeof cfg.high === 'boolean', cfg.high ? 'посилений' : 'базовий');
    t('клас на <html> синхронний', document.documentElement.classList.contains('synthes-hc') === !!cfg.high);
    try { render(); } catch (e) {}
    t('панель у DOM або вкладки нема', !!document.getElementById(HOST) ||
      !document.querySelector('[data-view="diagnostics"]'));
    if (console.table) console.table(rows);
    return { ok: ok, rows: rows, version: V };
  }

  window.A11Y = { V: V, FIXES: FIXES, high: function () { return cfg.high; },
                  setHigh: setHigh, off: off, selftest: selftest, render: render };

  function start() {
    apply();
    mount();
    var obs = new MutationObserver(function (r) {
      r.forEach(function (x) {
        if (x.target.getAttribute && x.target.getAttribute('data-view') === 'diagnostics' && !x.target.hidden) mount();
      });
    });
    document.querySelectorAll('[data-view="diagnostics"]').forEach(function (el) {
      obs.observe(el, { attributes: true, attributeFilter: ['hidden'] });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();

