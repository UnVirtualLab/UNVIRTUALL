
/* ═══ SYNTHES 2.4 · тема интерфейса (4 цветовые схемы) ═══ */
(function () {
  var THEMES = [
    { id: 'neon',  uk: 'Неон',    en: 'Neon',   dot: '#00f5ff', bar: '#060510' },
    { id: 'amber', uk: 'Бурштин', en: 'Amber',  dot: '#ffb36b', bar: '#0f0c08' },
    { id: 'mint',  uk: 'М’ята',   en: 'Mint',   dot: '#5fe3b4', bar: '#070f0d' },
    { id: 'paper', uk: 'Папір',   en: 'Paper',  dot: '#0b7f9b', bar: '#eceaf2' }
  ];
  var KEY = 'sx.theme';
  function current() {
    try { var v = localStorage.getItem(KEY); } catch (e) { v = null; }
    return THEMES.some(function (t) { return t.id === v; }) ? v : 'neon';
  }
  function apply(id) {
    var t = THEMES.filter(function (x) { return x.id === id; })[0] || THEMES[0];
    document.documentElement.setAttribute('data-theme', t.id);
    var m = document.querySelector('meta[name=theme-color]');
    if (m) m.setAttribute('content', t.bar);
    document.documentElement.setAttribute('data-color-mode', t.id === 'paper' ? 'light' : 'dark');
    try { localStorage.setItem(KEY, t.id); } catch (e) {}
    render();
    try { window.dispatchEvent(new CustomEvent('sx:theme', { detail: t.id })); } catch (e) {}
  }
  function render() {
    var host = document.getElementById('sx-theme-row');
    if (!host) return;
    var cur = document.documentElement.getAttribute('data-theme') || 'neon';
    var uk = (document.documentElement.lang || 'uk') !== 'en';
    host.innerHTML = THEMES.map(function (t) {
      return '<button type="button" class="sx-theme-btn" data-theme-set="' + t.id + '"' +
             ' aria-pressed="' + (t.id === cur) + '" title="' + (uk ? t.uk : t.en) + '"' +
             ' style="background:' + t.bar + '"><i style="background:' + t.dot + '"></i></button>';
    }).join('');
  }
  function next() {
    var cur = document.documentElement.getAttribute('data-theme') || 'neon';
    var i = 0;
    THEMES.forEach(function (t, n) { if (t.id === cur) i = n; });
    apply(THEMES[(i + 1) % THEMES.length].id);
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-theme-set]');
    if (b) { apply(b.getAttribute('data-theme-set')); return; }
    if (e.target.closest && e.target.closest('#hdr-emblem')) next();
  });
  apply(current());
  document.addEventListener('DOMContentLoaded', function () { apply(current()); });
  window.SX_THEME = { list: THEMES, get: current, set: apply, next: next };
})();
