
/* ══ МИМИКА АВАТАРА ═══════════════════════════════════════════════════════════
   Отдельный слой поверх уже существующей сферы: ничего не рисует заново,
   только разрешает или запрещает существующие анимации через классы на <html>.
   Состояния по-прежнему ставит avatarState() из контура — здесь лишь фильтр. */
window.SXFace = (function () {
  var K = 'sx:face:cfg:v1';
  var DEF = { mimic: true, mouth: true, blink: true, react: true, glow: 1 };
  var C = Object.assign({}, DEF);
  try { Object.assign(C, JSON.parse(localStorage.getItem(K) || '{}')); } catch (_) {}
  var _demoT = 0;
  function save() { try { localStorage.setItem(K, JSON.stringify(C)); } catch (_) {} }
  function apply() {
    var r = document.documentElement;
    r.classList.toggle('face-off', !C.mimic);
    r.classList.toggle('face-nomouth', !C.mimic || !C.mouth);
    r.classList.toggle('face-noblink', !C.mimic || !C.blink);
    r.style.setProperty('--face-glow', String(C.glow));
    if (!C.mimic || !C.react) {
      var av = document.getElementById('av-sphere');
      if (av) av.removeAttribute('data-state');
    }
    syncUI();
  }
  function syncUI() {
    [['face-mimic','mimic'],['face-mouth','mouth'],['face-blink','blink'],['face-react','react']]
      .forEach(function (pair) { var el = document.getElementById(pair[0]); if (el) el.checked = !!C[pair[1]]; });
    var g = document.getElementById('face-glow'), gv = document.getElementById('face-glow-v');
    if (g) g.value = C.glow;
    if (gv) gv.textContent = Number(C.glow).toFixed(2);
    ['face-mouth','face-blink','face-react'].forEach(function (id) {
      var el = document.getElementById(id); if (el) el.disabled = !C.mimic;
    });
  }
  function note(t) { var n = document.getElementById('face-demo-note'); if (n) n.textContent = t || ''; }
  return {
    cfg: function () { return C; },
    set: function (k, v) { if (!(k in DEF)) return; C[k] = v; save(); apply(); },
    reset: function () { C = Object.assign({}, DEF); save(); apply(); note('Настройки мимики возвращены к значениям по умолчанию.'); },
    apply: apply,
    demo: function (state) {
      var av = document.getElementById('av-sphere');
      if (!av) { note('Сфера аватара сейчас не в DOM — открой HOME, чтобы увидеть проверку.'); return; }
      if (!C.mimic || !C.react) { note('Проверка не запущена: мимика или реакция на состояния выключены.'); return; }
      clearTimeout(_demoT);
      av.dataset.state = state;
      note('Состояние «' + state + '» показано на сфере в HOME. Вернётся через 3 с.');
      _demoT = setTimeout(function () { av.dataset.state = 'ready'; note(''); }, 3000);
    }
  };
})();
document.addEventListener('DOMContentLoaded', function () { SXFace.apply(); }, { once: true });
if (document.readyState !== 'loading') SXFace.apply();
