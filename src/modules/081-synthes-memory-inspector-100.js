
/* SYNTHES MEMORY MANAGER · INSPECTOR 1.0.0
   Read-only diagnostics over MEM7. Does not mutate records or storage. */
(function () {
  'use strict';
  if (window.MEM7Inspector) return;
  var V = '1.0.0', HOST = 'mem7-inspector-host', CSS = 'mem7-inspector-css';
  var lastReport = null;
  function bi(ru, en) {
    var lang = window.SXCanon && SXCanon.lang ? SXCanon.lang() : 'uk';
    return lang === 'en' ? en : ru;
  }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
    });
  }
  function textOf(layer, rec) {
    return layer.fields.map(function (f) { return rec[f.id] == null ? '' : String(rec[f.id]); })
      .filter(Boolean).join(' · ');
  }
  function scan() {
    var M = window.MEM7;
    if (!M || !Array.isArray(M.LAYERS) || typeof M.read !== 'function') {
      return { ok:false, error:'MEM7_UNAVAILABLE', scannedAt:Date.now(), total:0, layers:[], issues:[] };
    }
    var report = { ok:true, version:V, mem7Version:M.V || 'unknown', scannedAt:Date.now(), total:0,
      bytes:null, layers:[], issues:[], summary:{errors:0,warnings:0,info:0,pinned:0,expired:0} };
    var seenGlobal = Object.create(null);
    M.LAYERS.forEach(function (layer) {
      var rows = M.read(layer.id);
      if (!Array.isArray(rows)) rows = [];
      var ids = Object.create(null), bodies = Object.create(null), layerIssues = 0, pinned = 0, expired = 0;
      rows.forEach(function (rec, index) {
        var where = layer.id + ' #' + (index + 1);
        function issue(level, code, message) {
          report.issues.push({level:level,layer:layer.id,code:code,message:message,where:where});
          report.summary[level === 'error' ? 'errors' : level === 'warning' ? 'warnings' : 'info']++;
          layerIssues++;
        }
        if (!rec || typeof rec !== 'object' || Array.isArray(rec)) {
          issue('error','INVALID_RECORD',bi('Запис не є обʼєктом.','Record is not an object.'));
          return;
        }
        if (typeof rec.id !== 'string' || !rec.id.trim()) issue('error','MISSING_ID',bi('Відсутній ідентифікатор.','Missing record ID.'));
        else {
          if (ids[rec.id]) issue('error','DUPLICATE_ID_LAYER',bi('Повторний ID у шарі.','Duplicate ID in layer.'));
          ids[rec.id] = 1;
          if (seenGlobal[rec.id]) issue('warning','DUPLICATE_ID_GLOBAL',bi('ID уже трапився в іншому шарі.','ID already appears in another layer.'));
          seenGlobal[rec.id] = layer.id;
        }
        var body = textOf(layer,rec);
        if (!body.trim()) issue('warning','EMPTY_BODY',bi('Поля шару порожні.','No content in layer fields.'));
        var norm = body.toLowerCase().replace(/\s+/g,' ').trim();
        if (norm && bodies[norm]) issue('info','DUPLICATE_CONTENT',bi('Схоже на точний повтор іншого запису цього шару.','Exact content duplicate may exist in this layer.'));
        if (norm) bodies[norm] = 1;
        var ts = Number(rec.ts);
        if (!Number.isFinite(ts) || ts <= 0) issue('warning','INVALID_TIMESTAMP',bi('Некоректна мітка часу.','Invalid timestamp.'));
        else {
          if (ts > Date.now() + 300000) issue('warning','FUTURE_TIMESTAMP',bi('Час запису — у майбутньому.','Record timestamp is in the future.'));
          if (layer.ttlDays > 0 && Date.now() - ts > layer.ttlDays * 86400000) {
            expired++; report.summary.expired++;
            issue('warning','TTL_EXPIRED',bi('Термін зберігання за налаштуванням шару минув; запис не видалено.','Layer TTL has elapsed; record has not been deleted.'));
          }
        }
        if (rec.pin) { pinned++; report.summary.pinned++; }
        if (rec.src == null || String(rec.src).trim() === '') issue('info','MISSING_SOURCE',bi('Не вказано джерело запису.','Record source is missing.'));
        if (typeof rec.hits !== 'number' || rec.hits < 0) issue('warning','INVALID_HITS',bi('Лічильник звернень некоректний.','Access counter is invalid.'));
      });
      if (rows.length > layer.max) {
        report.issues.push({level:'error',layer:layer.id,code:'CAPACITY_OVERFLOW',message:bi('Кількість записів перевищує ліміт шару.','Record count exceeds layer capacity.'),where:layer.id});
        report.summary.errors++; layerIssues++;
      }
      report.total += rows.length;
      report.layers.push({id:layer.id,label:layer.label,count:rows.length,max:layer.max,pct:Math.round(rows.length / layer.max * 100),pinned:pinned,expired:expired,issues:layerIssues});
    });
    try { report.bytes = M.stats().bytes; } catch (_) { report.bytes = null; }
    report.ok = report.summary.errors === 0;
    lastReport = report;
    return report;
  }
  function css() {
    if (document.getElementById(CSS)) return;
    var st = document.createElement('style'); st.id = CSS;
    st.textContent = '#'+HOST+'{margin:18px 0;padding:15px;border:1px solid rgba(34,211,238,.2);border-radius:13px;background:rgba(5,12,25,.42);color:rgba(255,255,255,.86)}'
      +'#'+HOST+' .mi-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}'
      +'#'+HOST+' .mi-title{font:700 12px var(--mono,monospace);letter-spacing:1px;color:#22d3ee}'
      +'#'+HOST+' .mi-btn{border:1px solid rgba(34,211,238,.35);border-radius:8px;background:transparent;color:inherit;padding:8px 11px;min-height:36px;cursor:pointer;font:10px var(--mono,monospace)}'
      +'#'+HOST+' .mi-note{font-size:11px;line-height:1.55;color:rgba(255,255,255,.48);margin:9px 0}'
      +'#'+HOST+' .mi-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;margin:12px 0}'
      +'#'+HOST+' .mi-kpi{padding:9px;border:1px solid rgba(255,255,255,.1);border-radius:9px;text-align:center;min-width:0}'
      +'#'+HOST+' .mi-kpi b{display:block;font-size:17px}#'+HOST+' .mi-kpi span{font:8px var(--mono,monospace);color:rgba(255,255,255,.42)}'
      +'#'+HOST+' .mi-layer{display:grid;grid-template-columns:90px 1fr 55px;gap:8px;align-items:center;padding:7px 0;border-bottom:1px solid rgba(255,255,255,.06);font-size:11px}'
      +'#'+HOST+' .mi-bar{height:5px;background:rgba(255,255,255,.08);border-radius:5px;overflow:hidden}#'+HOST+' .mi-bar i{display:block;height:100%;background:#22d3ee}'
      +'#'+HOST+' .mi-issue{padding:8px 10px;margin:6px 0;border-left:2px solid rgba(255,255,255,.2);background:rgba(255,255,255,.025);font-size:11px;line-height:1.5}'
      +'#'+HOST+' .mi-error{border-color:#ff7272}#'+HOST+' .mi-warning{border-color:#ffbd59}#'+HOST+' .mi-info{border-color:#22d3ee}'
      +'#'+HOST+' .mi-code{font:9px var(--mono,monospace);color:rgba(255,255,255,.38)}'
      +'@media(max-width:520px){#'+HOST+' .mi-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}#'+HOST+' .mi-layer{grid-template-columns:75px 1fr 45px}}';
    document.head.appendChild(st);
  }
  function kpi(v,label){return '<div class="mi-kpi"><b>'+esc(v)+'</b><span>'+esc(label)+'</span></div>';}
  function render(report) {
    var host = document.getElementById(HOST); if (!host) return;
    if (!report) { host.innerHTML = '<div class="mi-head"><div class="mi-title">'+esc(bi('Інспектор памʼяті','Memory inspector'))+' '+V+'</div><button class="mi-btn" data-mi="scan">'+esc(bi('Запустити перевірку','Run inspection'))+'</button></div><p class="mi-note">'+esc(bi('Діагностика лише читає MEM7. Дані не змінюються.','Read-only diagnostics over MEM7. No data is changed.'))+'</p>'; return; }
    if (report.error) { host.innerHTML = '<div class="mi-title">MEMORY INSPECTOR</div><p class="mi-note">MEM7_UNAVAILABLE — '+esc(bi('ядро памʼяті не знайдено.','memory core not found.'))+'</p>'; return; }
    var html = '<div class="mi-head"><div class="mi-title">'+esc(bi('Інспектор памʼяті','Memory inspector'))+' '+V+'</div><button class="mi-btn" data-mi="scan">'+esc(bi('Повторити перевірку','Rescan'))+'</button></div>';
    html += '<div class="mi-kpis">'+kpi(report.total,bi('Записів','Records'))+kpi(report.summary.errors,bi('Помилок','Errors'))+kpi(report.summary.warnings,bi('Попереджень','Warnings'))+kpi(report.summary.pinned,bi('Закріплено','Pinned'))+'</div>';
    html += '<p class="mi-note">'+esc(bi('MEM7','MEM7'))+' '+esc(report.mem7Version)+' · '+esc(bi('перевірено','scanned'))+' '+esc(new Date(report.scannedAt).toLocaleString())+' · '+esc(bi('орієнтовний розмір','approx. size'))+' '+esc(report.bytes == null ? '—' : Math.round(report.bytes/1024)+' KB')+'</p>';
    report.layers.forEach(function(l){html += '<div class="mi-layer"><b>'+esc(l.label)+'</b><div><div class="mi-bar"><i style="width:'+Math.min(100,l.pct)+'%"></i></div><span class="mi-code">'+l.count+' / '+l.max+' · '+l.issues+' '+esc(bi('зауваж.','issues'))+'</span></div><span>'+l.pct+'%</span></div>';});
    html += '<p class="mi-note">'+esc(bi('TTL минув у записів','TTL elapsed for records'))+': '+report.summary.expired+'. '+esc(bi('Це попередження: Inspector нічого не видаляє.','This is a warning: Inspector does not delete anything.'))+'</p>';
    if (report.issues.length) {
      html += '<div style="margin-top:12px;font:10px var(--mono,monospace);color:rgba(255,255,255,.55)">'+esc(bi('Знайдені зауваження','Findings'))+' ('+report.issues.length+')</div>';
      report.issues.slice(0,80).forEach(function(i){html += '<div class="mi-issue mi-'+i.level+'"><b>'+esc(i.code)+'</b> · '+esc(i.layer)+'<div>'+esc(i.message)+'</div><span class="mi-code">'+esc(i.where)+'</span></div>';});
      if(report.issues.length>80) html += '<p class="mi-note">'+esc(bi('Показано перші 80 зауважень.','Showing first 80 findings.'))+'</p>';
    } else html += '<p class="mi-note">'+esc(bi('За чинними правилами зауважень немає.','No findings under the checks currently implemented.'))+'</p>';
    html += '<p class="mi-note">'+esc(bi('Важливо: це статична перевірка структури й метаданих, а не оцінка істинності фактів чи смислових суперечностей.','This is a structural and metadata scan, not a truthfulness or semantic-conflict assessment.'))+'</p>';
    host.innerHTML = html;
  }
  function mount() {
    var panel = document.getElementById('view-memory');
    if (!panel) return null;
    css();
    var host = document.getElementById(HOST);
    if (!host) { host = document.createElement('section'); host.id = HOST; host.setAttribute('aria-live','polite'); panel.appendChild(host); }
    return host;
  }
  function start() {
    var host = mount(); if (!host) return false;
    render(lastReport);
    return true;
  }
  function onClick(e) {
    var b = e.target && e.target.closest ? e.target.closest('[data-mi="scan"]') : null;
    if (!b) return;
    var report = scan(); render(report);
  }
  document.addEventListener('click',onClick,true);
  var panel = document.getElementById('view-memory');
  if (panel && window.MutationObserver) {
    var obs = new MutationObserver(function(){ if (!panel.hidden) start(); });
    obs.observe(panel,{attributes:true,attributeFilter:['hidden']});
  }
  window.MEM7Inspector = { V:V, scan:scan, report:function(){return lastReport;}, render:render, mount:mount, start:start };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',start,{once:true}); else start();
})();
