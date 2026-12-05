
/* ═══════════════════════════════════════════════════════════════════════════
   SYNTHES ONE 2.6.0 · SYSTEM / ADMINISTRATOR v1 — MIGRATION SHADOW
   - SYSTEM + ADMINISTRATOR: единый управляющий контур.
   - MODELS: пассивный реестр в UI; ручное KEY/PRIMARY/MODEL управление скрыто.
   - KEYKEEPER: server when SINTEZ_PROXY_BASE exists; otherwise legacy-client bridge.
   - AUTHORITY: earned-authority ledger is shadow-only in 2.6.0.
   - ROUTER A / LLMHub execution are preserved for rollback and acceptance.
   This layer deliberately does NOT invent provider catalog/capability facts.
   ═══════════════════════════════════════════════════════════════════════════ */
(function(){
'use strict';
if(window.SXADMIN26)return;
var V='2.6.0', K='sx_admin_v1';
var DEF={authority:'A1',ceiling:'A3',mode:'shadow',verified_outcomes:0,trust:0,last_decision:null};
function load(){try{return Object.assign({},DEF,JSON.parse(localStorage.getItem(K)||'{}'));}catch(e){return Object.assign({},DEF);}}
var st=load();
function save(){try{localStorage.setItem(K,JSON.stringify(st));}catch(e){}}
function proxy(){return !!String(window.SINTEZ_PROXY_BASE||'').trim();}
function keykeeper(){return {mode:proxy()?'server':'legacy-client-bridge',secrets_exposed_to_admin:false,credential_handle:proxy()?'worker-managed':'legacy-compat'};}
function authority(){return {current:st.authority,ceiling:st.ceiling,mode:st.mode,verified_outcomes:st.verified_outcomes,trust:st.trust};}
function observe(outcome){
  if(!outcome||outcome.verified!==true)return authority();
  st.verified_outcomes++;
  st.trust=Math.min(1,Math.round((st.trust+0.02)*1000)/1000);
  /* 2.6.0 only proposes escalation; never self-grants above current authority. */
  var candidate=st.authority;
  if(st.authority==='A1'&&st.verified_outcomes>=25)candidate='A2';
  if(st.authority==='A2'&&st.verified_outcomes>=100)candidate='A3';
  st.last_decision={ts:Date.now(),type:'authority_candidate',from:st.authority,to:candidate,ceiling:st.ceiling,applied:false};
  save();render();return authority();
}
function snapshot(){
  var hub=window.LLMHub, route=window.SXROUTE;
  return {version:V,contract:'system-admin/v1',authority:authority(),keykeeper:keykeeper(),
    router:{available:!!route,flag:route&&route.flag?route.flag():null},
    registry:{providers:hub&&hub.PROV_DEFS?hub.PROV_DEFS.map(function(p){var rt=hub.runtime()[p.id]||{};return {id:p.id,name:p.name,status:rt.status||'unknown',catalog_source:(rt.models&&rt.models.length)?'live':'static',models:(rt.models&&rt.models.length?rt.models:p.models||[]).slice()};}):[]},
    invariants:{models_passive_ui:true,admin_reads_secrets:false,authority_self_grant:false,router_single_decision_target:true}};
}
function render(){
  var tab=document.getElementById('tab-settings'); if(!tab)return;
  tab.classList.add('sx26-admin');
  var ttl=tab.querySelector('.sec-ttl'); if(ttl){ttl.textContent='SYSTEM / ADMINISTRATOR · RESOURCE REGISTRY';ttl.setAttribute('data-bi-uk','SYSTEM / ADMINISTRATOR · РЕЄСТР РЕСУРСІВ');ttl.setAttribute('data-bi-en','SYSTEM / ADMINISTRATOR · RESOURCE REGISTRY');}
  var hint=ttl&&ttl.nextElementSibling;
  if(hint){hint.textContent='Модели здесь — пассивный реестр ресурсов. Ключи, PRIMARY и ручной выбор боевого маршрута из интерфейса 2.6.0 убраны. Управление передаётся Administrator → Router → Keykeeper → Executor.';}
  var card=document.getElementById('sx26-admin-card');
  if(!card){card=document.createElement('div');card.id='sx26-admin-card';card.className='sx26-admin-card';var list=document.getElementById('prov-list');if(list)list.parentNode.insertBefore(card,list);}
  var a=authority(),k=keykeeper(),rf=(window.SXROUTE&&SXROUTE.flag)?SXROUTE.flag():'—';
  card.innerHTML='<div class="sec-ttl">ADMINISTRATOR v1 <span class="sx26-badge">'+(st.mode==='shadow'?'SHADOW':'ACTIVE')+'</span></div>'+
    '<div class="sx26-grid">'+
    '<div class="sx26-cell"><b>AUTHORITY</b>'+a.current+' / ceiling '+a.ceiling+'<br>verified '+a.verified_outcomes+' · trust '+a.trust+'</div>'+
    '<div class="sx26-cell"><b>KEYKEEPER</b>'+k.mode+'<br>secret visibility: DENY</div>'+
    '<div class="sx26-cell"><b>ROUTER</b>routing/v1<br>flag '+rf+'</div>'+
    '<div class="sx26-cell"><b>MODEL REGISTRY</b>PASSIVE<br>selection controls disabled</div>'+
    '</div><div class="sx26-note">2.6.0 — миграционный слой. Старый LLMHub сохранён как совместимый Executor/rollback path; его конфигурация больше не представлена пользователю как центр власти. Реальный server KEYKEEPER активируется только при заданном SINTEZ_PROXY_BASE.</div>';
}
function lockModelUi(){
  var tab=document.getElementById('tab-settings');if(!tab)return;
  tab.classList.add('sx26-admin');
  tab.querySelectorAll('.prov-hd').forEach(function(h){h.onclick=null;});
}
var api={version:V,state:function(){return JSON.parse(JSON.stringify(st));},authority:authority,keykeeper:keykeeper,snapshot:snapshot,observe:observe,render:render};
window.SXADMIN26=api;
function boot(){render();lockModelUi();
  var box=document.getElementById('prov-list');if(box&&window.MutationObserver){new MutationObserver(function(){lockModelUi();}).observe(box,{childList:true,subtree:false});}
  try{document.title=document.title.replace(/2\.5\.4|2\.5\.5/g,'2.6.0');}catch(e){}
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();
