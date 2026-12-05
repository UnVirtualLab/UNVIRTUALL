
/* ═══ SYNTHES CORE 2.4 · вкладка «Моделі й підключення» ═══
   Провайдеры, модели амплуа (слоты переехали из карточек амплуа) и подключения
   — отдельная страница SYNTHES CORE в доке. Панели не перестраиваются:
   SXDOCK.PAGES.synth = ['models','connections'], а слоты рисуются сверху models. */
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  function bi(u, e) { return window.SXCanon ? SXCanon.bi(u, e) : u; }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
  function slots() {
    var host = $('cmp-slots'); if (!host || typeof rxSlotHTML !== 'function') return;
    host.innerHTML = '<div class="sec-ttl">' + bi('МОДЕЛІ АМПЛУА', 'PERSONA MODELS') + '</div>' +
      '<div style="font-size:12px;line-height:1.7;color:rgba(255,255,255,.45);margin-bottom:10px">' +
      bi('До трьох моделей різних провайдерів на кожне амплуа. Тріада бере саме їх.', 'Up to three models from different providers per persona. The triad uses exactly these.') + '</div>' +
      (window.ROLES || []).map(function (r) {
        var s = SX_ROLE_MODELS.getSlots(r.id);
        return '<details class="cmp-r"><summary>' + esc(r.icon + ' ' + r.name) + ' <small>' +
          esc(s.filter(Boolean).map(function (x) { return x.model; }).join(' · ') || bi('загальний ланцюжок', 'general chain')) + '</small></summary>' +
          s.map(function (x, i) { return rxSlotHTML(r.id, i, x); }).join('') + '</details>';
      }).join('');
  }
  function paint() { try { if (window.SXCHOOSE) SXCHOOSE.render($('cmp-choice')); } catch (e) {} slots(); }
  function start() {
    var tab = $('tab-settings'); if (!tab || $('cmp-slots')) return;
    var title = tab.querySelector('.sec-ttl');
    var c = document.createElement('div'); c.id = 'cmp-choice'; c.style.marginBottom = '22px';
    var s = document.createElement('div'); s.id = 'cmp-slots'; s.style.marginBottom = '22px';
    tab.insertBefore(c, title); tab.insertBefore(s, title);
    new MutationObserver(function () { if (!tab.hidden) paint(); }).observe(tab, { attributes: true, attributeFilter: ['hidden'] });
    var st = document.createElement('style');
    st.textContent = '#roles-list .rx-slot,#roles-list .rx-slot-wrap{display:none}' +
      '#cmp-slots details.cmp-r{border:1px solid rgba(255,255,255,.08);border-radius:10px;padding:8px 12px;margin:6px 0}' +
      '#cmp-slots summary{cursor:pointer;font-size:13px;min-height:32px;line-height:32px}#cmp-slots summary small{opacity:.45;margin-left:6px}';
    document.head.appendChild(st);
    if (!tab.hidden) paint();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true }); else start();
  window.SXCOMPUTE = { paint: paint };
})();
