
(function(){'use strict';
var stream=null,ctx=null,analyser=null,raf=0,enabled=false,halos=[];
function init(){
 var wrap=document.querySelector('.home-avatar .av-wrap');if(!wrap)return;
 for(var i=0;i<2;i++){var h=document.createElement('div');h.className='sx-energy-halo';wrap.appendChild(h);halos.push(h)}
 var controls=document.createElement('div');controls.className='sx-voice-controls';
 controls.innerHTML='<button type="button" id="sx-voice-toggle">🎤 Включить реакцию на голос</button><span class="sx-voice-meter"><span class="sx-voice-fill" style="display:block"></span></span><span id="sx-voice-status">Микрофон выключен</span>';
 wrap.insertAdjacentElement('afterend',controls);
 var btn=controls.querySelector('button'),fill=controls.querySelector('.sx-voice-fill'),status=controls.querySelector('#sx-voice-status');
 function stop(){enabled=false;cancelAnimationFrame(raf);if(stream){stream.getTracks().forEach(function(t){t.stop()});stream=null}if(ctx){ctx.close();ctx=null}analyser=null;fill.style.width='0%';btn.textContent='🎤 Включить реакцию на голос';status.textContent='Микрофон выключен';halos.forEach(function(h){h.style.opacity=''})}
 function frame(){if(!enabled||!analyser)return;var a=new Uint8Array(analyser.fftSize);analyser.getByteTimeDomainData(a);var sum=0;for(var i=0;i<a.length;i++){var v=(a[i]-128)/128;sum+=v*v}var volume=Math.min(1,Math.sqrt(sum/a.length)*5);fill.style.width=Math.round(volume*100)+'%';halos.forEach(function(h){h.style.opacity=String(.35+volume*.65);h.style.filter='blur('+Math.max(0,3-volume*2)+'px)'});var img=document.querySelector('.sx-cosmic-avatar');if(img)img.style.setProperty('--sx-activity',String(Math.max(.18,volume)));raf=requestAnimationFrame(frame)}
 btn.addEventListener('click',async function(){if(enabled){stop();return}if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){status.textContent='Нужен localhost или HTTPS';return}try{stream=await navigator.mediaDevices.getUserMedia({audio:true});ctx=new (window.AudioContext||window.webkitAudioContext)();analyser=ctx.createAnalyser();analyser.fftSize=512;ctx.createMediaStreamSource(stream).connect(analyser);enabled=true;btn.textContent='⏹ Выключить микрофон';status.textContent='Реакция на громкость';frame()}catch(e){stop();status.textContent='Нет доступа к микрофону'}});
 window.SXVOICE={stop:stop,isActive:function(){return enabled}};
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
