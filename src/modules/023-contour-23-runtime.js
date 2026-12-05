
(function(){
'use strict';
if(window.SXContour23)return;

var s={owner:'CORE',prev:'CORE',seq:0,pending:null,lock:false,ritual:'standby'};
var subs=[];
function emit(event,ex){
  ex=ex||{};
  var ev={event:event,from:ex.from||s.prev,to:ex.to||s.owner,seq:s.seq,owner:s.owner,
    pending:s.pending,lock:s.lock,ritual:s.ritual,reason:ex.reason||'',ts:Date.now()};
  subs.slice().forEach(function(fn){try{fn(ev);}catch(e){console.warn('[Contour23]',e);}});
  try{window.dispatchEvent(new CustomEvent('synthes:token-contract',{detail:ev}));}catch(e){}
  return ev;
}
var api={
  version:'2.3.0',
  state:function(){return JSON.parse(JSON.stringify(s));},
  on:function(fn){if(typeof fn==='function')subs.push(fn);return function(){subs=subs.filter(function(x){return x!==fn;});};},
  listen:function(){s.ritual='listen';return emit('role.listen',{from:s.owner,to:s.owner,reason:'await_offer'});},
  offer:function(to){to=to||'EXEC';if(s.lock)return emit('role.lock',{from:s.owner,to:to,reason:'token_contested'});
    if(s.pending)return emit('token.reject',{from:s.owner,to:to,reason:'offer_already_open'});
    s.pending=to;s.ritual='offer';return emit('token.offer',{from:s.owner,to:to,reason:'entry_route'});},
  accept:function(){if(!s.pending)return emit('token.reject',{from:s.owner,to:s.owner,reason:'no_offer'});
    s.prev=s.owner;var to=s.pending;s.owner=to;s.pending=null;s.seq++;s.ritual='grant';
    return emit('token.granted',{from:s.prev,to:to,reason:'accepted'});},
  reject:function(){if(!s.pending)return emit('token.reject',{from:s.owner,to:s.owner,reason:'no_offer'});
    var to=s.pending;s.pending=null;s.ritual='listen';return emit('token.reject',{from:to,to:s.owner,reason:'declined'});},
  force:function(){s.ritual='deny';return emit('token.denied',{from:s.owner,to:s.pending||'EXEC',reason:'marker_requires_accept'});},
  speak:function(){s.ritual='speak';return emit('role.speak',{from:s.owner,to:'HUMAN',reason:'voice'});},
  conflict:function(){s.lock=true;s.ritual='conflict';return emit('role.conflict',{from:'EXEC',to:'REV',reason:'two_owners'});},
  undo:function(){s.lock=false;s.pending=null;s.prev=s.owner;s.owner='CORE';s.seq++;s.ritual='compensate';
    return emit('token.undo',{from:s.prev,to:'CORE',reason:'fencing'});},
  done:function(){s.lock=false;s.pending=null;s.prev=s.owner;s.owner='CORE';s.ritual='done';
    return emit('token.return',{from:s.prev,to:'CORE',reason:'accepted_done'});}
};
window.SXContour23=api;

function $(id){return document.getElementById(id);}
function avatarState(ev){
  var av=$('av-sphere'); if(!av)return;
  if(window.SXFace && !SXFace.cfg().react){ av.removeAttribute('data-state'); return; }
  var state='ready';
  if(ev.event==='role.listen')state='listening';
  else if(ev.event==='role.speak')state='speaking';
  else if(ev.event==='token.granted'||ev.event==='token.return')state='success';
  else if(ev.event==='token.denied'||ev.event==='token.reject'||ev.event==='role.conflict'||ev.event==='role.lock')state='error';
  else if(ev.event==='token.offer'||ev.event==='token.undo')state='thinking';
  av.dataset.state=state;
}
api.on(function(ev){
  var root=$('contour23'),st=$('contour23-state'),ray=$('contour23-ray'),lab=$('contour23-label'),a=$('contour23-from'),b=$('contour23-to');
  if(!root||!st||!ray||!lab||!a||!b)return;
  root.className='contour23';
  var cls=ev.event==='token.offer'?'offer':ev.event==='token.granted'?'grant':
    (ev.event==='token.denied'?'deny':ev.event==='token.reject'?'reject':'');
  if(cls)root.classList.add(cls);
  st.textContent='owner '+ev.owner+' · seq '+ev.seq+' · '+ev.event+(ev.pending?' · OFFER '+ev.pending:'')+(ev.lock?' · LOCK':'');
  a.textContent=ev.from||'—';b.textContent=ev.to||'—';
  var show=/^(token\.offer|token\.granted|token\.denied|token\.reject|token\.undo|token\.return)$/.test(ev.event);
  ray.style.display=show?'block':'none';lab.style.display=show?'block':'none';
  var color=ev.event==='token.granted'||ev.event==='token.return'?'#00ff88':
    ev.event==='token.denied'||ev.event==='token.reject'?'#ff4444':
    ev.event==='token.undo'?'#a855f7':'#ffb300';
  ray.style.setProperty('--ray',color);lab.style.setProperty('--ray',color);
  lab.textContent=ev.event.replace('token.','')+' · seq '+ev.seq+(ev.reason?' · '+ev.reason:'');
  avatarState(ev);
});
document.addEventListener('click',function(e){
  var btn=e.target.closest&&e.target.closest('[data-c23]');if(!btn)return;
  var fn=btn.getAttribute('data-c23');if(api[fn])api[fn]();
});

/* Bridge existing SYNTHES activity into the Contour without replacing baseline runtime. */
window.addEventListener('synthes:contour',function(e){
  var d=e.detail||{};if(d.action&&api[d.action])api[d.action](d.to);
});
})();
