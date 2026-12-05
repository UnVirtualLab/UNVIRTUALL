
/* SYNTHES ONE 2.6.1 — transitional KEYKEEPER UI.
   Keys live under SYSTEM/ADMINISTRATOR instead of MODEL REGISTRY.
   With SINTEZ_PROXY_BASE: browser key entry is disabled because secrets belong to Worker.
   Without proxy: writes to legacy LLMHub state only as a migration bridge. */
(function(){
'use strict';
if(window.SXKEYKEEPER261)return;
function IDS(){var h=hub();return h?(h.PROV_DEFS||[]).filter(function(p){return !p.noKey}).map(function(p){return p.id}):[]}
function hub(){return window.LLMHub||null}
function proxied(){return !!String(window.SINTEZ_PROXY_BASE||'').trim()}
function esc(s){return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}
function status(id){var h=hub(),r=h&&h.runtime&&h.runtime()[id];return r?(r.status||'unknown'):'unknown'}
function statusClass(st){return st==='online'?'ok':(st==='checking'||st==='ratelimit'?'wait':(st==='unknown'||st==='disabled'?'':'bad'))}
function setKey(id,v){if(window.CORE&&CORE.KEEPER){CORE.KEEPER.setKey(id,v);renderStatus(id);return;}var h=hub();if(!h||proxied())return;h.set(id,'key',v);if(v&&!h.state()[id].on)h.toggle(id,true);renderStatus(id)}
async function test(id){var h=hub();if(!h)return;var el=document.getElementById('sx261-st-'+id);if(el){el.textContent='CHECK…';el.className='sx261-status wait'};try{if(!h.state()[id].on)h.toggle(id,true);await h.check(id)}catch(e){}renderStatus(id)}
function renderStatus(id){var h=hub(),el=document.getElementById('sx261-st-'+id);if(!el||!h)return;var st=status(id);el.textContent=h.label?h.label(st):st;el.className='sx261-status '+statusClass(st)}
function vis(id,b){var i=document.getElementById('sx261-key-'+id);if(!i)return;i.type=i.type==='password'?'text':'password';b.textContent=i.type==='password'?'👁':'🙈'}
var UKEY='sx_keykeeper_usage_v262',ledger={providers:{},since:Date.now()};
try{ledger=JSON.parse(localStorage.getItem(UKEY)||'null')||ledger}catch(e){};if(!ledger.providers)ledger.providers={};
function addUsage(prov,model,tin,tout,estimated){var x=ledger.providers[prov]||(ledger.providers[prov]={tin:0,tout:0,cost:0,calls:0,estimated:0});tin=+tin||0;tout=+tout||0;x.tin+=tin;x.tout+=tout;x.calls++;if(estimated)x.estimated+=tin+tout;try{x.cost+=SX_TARIFF.cost(prov,model,tin,tout)||0}catch(e){}try{localStorage.setItem(UKEY,JSON.stringify(ledger))}catch(e){}renderUsage()}
function fmt(n){return (+n||0).toLocaleString('ru-RU')}
function renderUsage(){var box=document.getElementById('sx262-usage');if(!box)return;var life={tokIn:0,tokOut:0,cost:0};try{life=SX_ID.get()}catch(e){}var rows=Object.keys(ledger.providers).sort().map(function(id){var x=ledger.providers[id];return '<div class="sx262-urow"><b>'+esc(id)+'</b><span>IN '+fmt(x.tin)+'</span><span>OUT '+fmt(x.tout)+'</span><span>$'+(+x.cost||0).toFixed(4)+'</span></div>'}).join('');box.innerHTML='<div class="sx261-ttl">API ACCOUNTING · TOKENS</div><div class="sx261-sub">Общий счётчик использует существующий sxUsage → SX_ID: реальные usage провайдера, а если usage нет — помеченную оценку. Разбивка по провайдерам ведётся KEYKEEPER с 2.6.2.</div><div class="sx262-totals"><div class="sx262-stat"><b>'+fmt(life.tokIn)+'</b><span>INPUT</span></div><div class="sx262-stat"><b>'+fmt(life.tokOut)+'</b><span>OUTPUT</span></div><div class="sx262-stat"><b>'+fmt((life.tokIn||0)+(life.tokOut||0))+'</b><span>TOTAL</span></div><div class="sx262-stat"><b>$'+(+life.cost||0).toFixed(4)+'</b><span>COST</span></div></div>'+(rows||'<div class="sx261-sub">По провайдерам — после первого запроса.</div>')}
function hookUsage(){try{if(!window.SX_ID||SX_ID.__kk262)return;var old=SX_ID.addUsage;var w=function(prov,model,tin,tout,estimated){var r=old.apply(this,arguments);addUsage(prov,model,tin,tout,estimated);return r};if(old&&old.__nx)w.__nx=old.__nx;if(old&&old.__sxo)w.__sxo=old.__sxo;SX_ID.addUsage=w;SX_ID.__kk262=true}catch(e){}}
function render(){
 var card=document.getElementById('sx26-admin-card'),h=hub();if(!card||!h)return;
 var old=document.getElementById('sx261-keykeeper');if(old)old.remove();
 var box=document.createElement('div');box.id='sx261-keykeeper';box.className='sx261-keykeeper';
 var server=proxied();
 var html='<div class="sx261-ttl">KEYKEEPER · PROVIDER CREDENTIALS</div>'+
  '<div class="sx261-sub">'+(server?'SERVER MODE — секреты управляются Worker. Браузер их не получает.':'SESSION MODE — ключі лише в памʼяті вкладки й на диск не пишуться. Для постійної роботи — сервер ключів (KEEPER → Сервер ключів).')+'</div>';
 if(window.CORE&&CORE.KEEPER){html+='<div class="sx261-sub">Ключі провайдерів і вибір моделей тепер в одному місці — картка <b>KEEPER</b> угорі цієї сторінки. Тут лишився облік витрат.</div>';}
 else IDS().forEach(function(id){var p=h.def(id),c=h.state()[id]||{},st=status(id);if(!p)return;
   html+='<div class="sx261-row"><div class="sx261-name">'+esc(p.name)+'</div>'+
   (p.noKey?'<span class="sx261-sub">API-ключ не требуется · локальный провайдер</span>':'<input class="inp xs sx261-key" type="password" id="sx261-key-'+id+'" autocomplete="off" spellcheck="false" placeholder="'+esc(server?'ключ хранится на сервере':p.hint)+'" value="'+esc(server?'':c.key)+'" '+(server?'disabled':'')+' oninput="SXKEYKEEPER261.setKey(\''+id+'\',this.value)">'+
   '<button class="btn xs" '+(server?'disabled ':'')+'onclick="SXKEYKEEPER261.vis(\''+id+'\',this)">👁</button>')+
   '<button class="btn xs sx261-test" onclick="SXKEYKEEPER261.test(\''+id+'\')">ПРОВЕРИТЬ</button>'+
   '<div class="sx261-status '+statusClass(st)+'" id="sx261-st-'+id+'">'+esc(h.label?h.label(st):st)+'</div></div>';
 });
 html+='<div id="sx262-usage" class="sx262-usage"></div>';
 box.innerHTML=html;card.appendChild(box);renderUsage();
}
var api={version:'2.6.2',setKey:setKey,test:test,vis:vis,render:render,renderUsage:renderUsage,addUsage:addUsage,serverMode:proxied};window.SXKEYKEEPER262=api;window.SXKEYKEEPER261=api;
function boot(){hookUsage();render();try{document.title=document.title.replace(/2\.6\.0|2\.6\.1/g,'2.6.2')}catch(e){};setInterval(function(){IDS().forEach(renderStatus)},1500)}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){setTimeout(boot,50)});else setTimeout(boot,50);
})();
