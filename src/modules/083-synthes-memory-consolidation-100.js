
/* MEMORY CONSOLIDATION ENGINE 1.0 — PREVIEW ONLY
   Reads MEM7. Never writes, moves, pins, or deletes records.
   Produces review candidates for Working records at/near TTL. */
(function(){
  'use strict';
  if(window.MEM7Consolidation) return;
  var V='1.0.0', HOST='sx-memory-consolidation';
  var DAY=86400000, NEAR_HOURS=24, last=null;
  function bi(ru,en){try{return SXCanon.lang()==='en'?en:ru;}catch(e){return ru;}}
  function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');}
  function body(rec){return Object.keys(rec||{}).filter(function(k){return !/^(id|_id|ts|hits|w|pin|src|m7|deleted_at)$/.test(k)&&rec[k]!=null&&String(rec[k]).trim();}).map(function(k){return String(rec[k]).trim();}).join(' · ');}
  function analyze(now){
    var M=window.MEM7; if(!M||!M.read||!M.LAYERS) return {error:'MEM7_UNAVAILABLE',items:[],scannedAt:now||Date.now()};
    now=now||Date.now();
    var layer=(M.LAYERS||[]).filter(function(x){return x.id==='working';})[0];
    if(!layer) return {error:'WORKING_LAYER_UNAVAILABLE',items:[],scannedAt:now};
    var rows=M.read('working')||[], ttl=Number(layer.ttlDays||0)*DAY, items=[];
    rows.forEach(function(r){
      var ts=Number(r.ts), age=Number.isFinite(ts)&&ts>0?now-ts:null;
      var valid=age!==null, expired=valid&&ttl>0&&age>ttl, near=valid&&ttl>0&&!expired&&age>=Math.max(0,ttl-NEAR_HOURS*3600000);
      if(!expired&&!near) return;
      items.push({id:String(r.id||''),sourceLayer:'working',sourceTs:valid?ts:null,ageMs:age,ttlMs:ttl,
        status:expired?'TTL_EXPIRED':'TTL_NEAR',pinned:!!r.pin,source:String(r.src||'unknown'),content:body(r),
        proposedDestination:'episodic_review',action: r.pin?'REVIEW_PINNED_NO_MOVE':'REVIEW_BEFORE_ANY_MOVE'});
    });
    return {version:V,scannedAt:now,source:'MEM7.read(working)',sourceCount:rows.length,ttlDays:layer.ttlDays,
      candidates:items.length,expired:items.filter(function(x){return x.status==='TTL_EXPIRED';}).length,
      nearExpiry:items.filter(function(x){return x.status==='TTL_NEAR';}).length,
      pinned:items.filter(function(x){return x.pinned;}).length,items:items,
      mode:'READ_ONLY_PREVIEW',writes:0,deletes:0,moves:0};
  }
  function download(){
    if(!last||last.error) return false;
    var blob=new Blob([JSON.stringify(last,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');
    a.href=url;a.download='SYNTHES_MEMORY_CONSOLIDATION_PREVIEW.json';document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(url);},1000);return true;
  }
  function render(r){
    var host=document.getElementById(HOST);if(!host)return;
    if(!r){host.innerHTML='<div class="mc-head"><b>'+esc(bi('Консолідація памʼяті · перегляд','Memory consolidation · preview'))+' '+V+'</b><button type="button" data-mc="scan">'+esc(bi('Аналізувати Working','Analyze Working'))+'</button></div><p>'+esc(bi('Лише читання. Жоден запис не переноситься, не змінюється й не видаляється.','Read-only. No records are moved, changed, or deleted.'))+'</p>';return;}
    if(r.error){host.innerHTML='<b>'+esc(bi('Консолідація памʼяті','Memory consolidation'))+'</b><p>'+esc(r.error)+'</p>';return;}
    var h='<div class="mc-head"><b>'+esc(bi('Консолідація памʼяті · перегляд','Memory consolidation · preview'))+' '+V+'</b><button type="button" data-mc="scan">'+esc(bi('Повторити аналіз','Rescan'))+'</button></div>';
    h+='<p>'+esc(bi('Перевірено','Scanned'))+': '+esc(new Date(r.scannedAt).toLocaleString())+' · Working: '+r.sourceCount+' · TTL: '+r.ttlDays+' '+esc(bi('дн.','days'))+'</p>';
    if(r.stale)h+='<p class="mc-stale">'+esc(bi('Памʼять змінилася після аналізу — натисніть «Повторити аналіз».','Memory changed after this scan — press Rescan.'))+'</p>';
    h+='<div class="mc-stats"><span><b>'+r.candidates+'</b>'+esc(bi('кандидатів','candidates'))+'</span><span><b>'+r.expired+'</b>'+esc(bi('термін минув','expired'))+'</span><span><b>'+r.nearExpiry+'</b>'+esc(bi('скоро мине','near expiry'))+'</span><span><b>'+r.pinned+'</b>'+esc(bi('закріплено','pinned'))+'</span></div>';
    if(!r.items.length) h+='<p>'+esc(bi('Кандидатів для перевірки немає.','No review candidates found.'))+'</p>';
    r.items.forEach(function(x){h+='<article class="mc-item"><b>'+esc(x.status)+' · '+esc(x.id||bi('ID відсутній','no ID'))+'</b><p>'+esc(x.content||bi('[порожній вміст]','[empty content]'))+'</p><small>'+esc(bi('Вік','Age'))+': '+(x.ageMs==null?'—':(x.ageMs/DAY).toFixed(2)+' '+esc(bi('дн.','days')))+' · '+esc(bi('Джерело','Source'))+': '+esc(x.source)+' · '+(x.pinned?esc(bi('Закріплено — не переносити автоматично','Pinned — never auto-move')):esc(bi('Не закріплено','Not pinned')))+'</small><p class="mc-action">'+esc(bi('Пропонований напрям: Episodic — лише після перевірки людиною. Це не команда на перенесення.','Proposed destination: Episodic — only after human review. This is not a move command.'))+'</p></article>';});
    h+='<div class="mc-foot">'+esc(bi('Режим: лише попередній перегляд · Змінено записів: 0 · Перенесено: 0 · Видалено: 0. Semantic-класифікація на цьому етапі не виконується.','Preview only · Records changed: 0 · Moved: 0 · Deleted: 0. No semantic classification is performed at this stage.'))+'</div>';
    if(r.items.length)h+='<button type="button" data-mc="export">'+esc(bi('Експортувати звіт JSON','Export JSON report'))+'</button>';
    host.innerHTML=h;
  }
  function mount(){var p=document.getElementById('view-memory');if(!p)return null;var h=document.getElementById(HOST);if(!h){h=document.createElement('section');h.id=HOST;p.appendChild(h);}return h;}
  function start(){if(!mount())return false;render(last);return true;}
  document.addEventListener('click',function(e){var b=e.target&&e.target.closest&&e.target.closest('#'+HOST+' [data-mc]');if(!b)return;var a=b.getAttribute('data-mc');if(a==='scan'){last=analyze();render(last);}else if(a==='export')download();});
  var panel=document.getElementById('view-memory');if(panel&&window.MutationObserver){new MutationObserver(function(){if(!panel.hidden)start();}).observe(panel,{attributes:true,attributeFilter:['hidden']});}
  window.addEventListener('mem7:change',function(){if(last&&!last.error&&!last.stale){last.stale=true;render(last);}});
  window.MEM7Consolidation={V:V,analyze:analyze,report:function(){return last;},render:render,mount:mount,start:start,exportJSON:download};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
