
(function(){'use strict';
 var level=.18,target=.18,lastEvent=0,events=0,phase='ready';
 function pulse(state,weight){
   lastEvent=Date.now();events++;
   phase=state||phase;target=Math.min(1,Math.max(target,weight||.6));
   var sphere=document.getElementById('av-sphere');
   if(sphere && state)sphere.dataset.state=state;
 }
 // These are real application lifecycle signals, not a simulated model-usage counter.
 window.addEventListener('sintez:exchange',function(){pulse('success',.95)});
 window.addEventListener('sintez:error',function(){pulse('error',1)});
 ['sx:task-created','sx:task-start','sx:thinking'].forEach(function(n){window.addEventListener(n,function(){pulse('thinking',.75)})});
 ['sx:model-request','sx:stream-start','sx:stream-chunk'].forEach(function(n){window.addEventListener(n,function(){pulse('streaming',.9)})});
 ['sx:task-completed','sx:stream-end'].forEach(function(n){window.addEventListener(n,function(){pulse('success',.9)})});
 ['sx:task-failed'].forEach(function(n){window.addEventListener(n,function(){pulse('error',1)})});
 function tick(){
   var img=document.querySelector('.sx-cosmic-avatar');if(!img)return;
   var state=img.dataset.state||'ready',now=Date.now();
   // Existing runtime bridge owns state; intensity follows observed state transitions.
   if(state==='thinking')target=Math.max(target,.7);
   else if(state==='streaming'||state==='speaking')target=Math.max(target,.9);
   else if(state==='listening')target=Math.max(target,.65);
   else if(state==='error'||state==='success')target=Math.max(target,.85);
   else if(now-lastEvent>1600)target=.18;
   level+=(target-level)*.19;
   img.style.setProperty('--sx-activity',level.toFixed(3));
   target=Math.max(.18,target*.91);
 }
 var interval=setInterval(tick,100);
 window.SXCOSMIC_ACTIVITY={get:function(){return {intensity:level,state:(document.querySelector('.sx-cosmic-avatar')||{}).dataset?.state||'unmounted',observedEvents:events}},off:function(){clearInterval(interval)}};
})();
