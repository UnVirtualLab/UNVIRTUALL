/* страховка: сплэш уходит даже если основной скрипт не стартовал.
   Уступает слою SYNTHES_INTRO: пока идёт интро-сцена, таймер не трогает экран. */
setTimeout(function(){if(window.__SYNTHES_INTRO_ACTIVE)return;var s=document.getElementById('splash');if(s){s.classList.add('out');setTimeout(function(){if(s&&s.parentNode)s.remove();},950);}},4000);