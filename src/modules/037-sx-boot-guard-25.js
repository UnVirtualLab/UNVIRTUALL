
/* ═══════════════════════════════════════════════════════════════════════════
   SYNTHES ONE 2.5 · BOOT GUARD + PATCHES
   ═══════════════════════════════════════════════════════════════════════════ */
(function(){
  'use strict';

  /* ── 1. Registry integrity — strict in DEV (Section 26/30) ──────────── */
  var isDev = location.protocol === 'file:' ||
              /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  if (isDev && window.SXREG) {
    try {
      var r = SXREG.assert();
      if (r.errors.length) {
        console.error('[BOOT-GUARD 2.5] REGISTRY CORRUPTION — ' + r.errors.length + ' errors:\n  · ' + r.errors.join('\n  · '));
        /* In DEV we now show a visible banner instead of silently continuing */
        var banner = document.createElement('div');
        banner.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:99999;background:#ff4444;color:#fff;font:12px monospace;padding:8px 12px;text-align:center';
        banner.textContent = '⚠ REGISTRY ERROR: ' + r.errors[0] + (r.errors.length > 1 ? ' (+' + (r.errors.length-1) + ' more)' : '');
        document.body.appendChild(banner);
      }
    } catch(e) { console.error('[BOOT-GUARD] assert threw:', e.message); }
  }

  /* ── 2. Purge ml_key mirror — secrets should not be in two places ──── */
  try { localStorage.removeItem('ml_key'); } catch(e) {}

  /* ── 3. Avatar state bridge — SXEVT → av-sphere[data-state] ─────────
     Listens to real runtime events and maps them to avatar CSS states.
     Works with both the existing CSS avatar and any future 3D integration. */
  if (window.SXEVT) {
    var avStates = {
      TASK_CREATED:    'thinking',
      SKILLS_RESOLVED: 'thinking',
      MODEL_REQUEST:   'streaming',
      MODEL_RESULT:    'streaming',
      TASK_COMPLETED:  'success',
      TASK_FAILED:     'error',
      MEMORY_WRITE:    'ready'
    };
    var avTimer = null;
    var origEmit = SXEVT.emit || null;
    /* patch emit if it exists; otherwise listen on bus */
    function setAvState(name) {
      var av = document.getElementById('av-sphere');
      if (av) av.dataset.state = name;
      /* bridge to 3D avatar if loaded */
      if (window.SYNTHES_AVATAR && SYNTHES_AVATAR.setState) {
        try { SYNTHES_AVATAR.setState(name === 'ready' ? 'idle' : name); } catch(e){}
      }
      clearTimeout(avTimer);
      if (name === 'success' || name === 'error') {
        avTimer = setTimeout(function(){ setAvState('ready'); }, 3000);
      }
    }
    window.addEventListener('sintez:exchange', function(){ setAvState('success'); });
    window.addEventListener('sintez:error', function(){ setAvState('error'); });
    /* hook into SXTASK lifecycle */
    if (window.SXTASK) {
      var _origOpen = SXTASK.open;
      if (_origOpen) {
        SXTASK.open = function() {
          setAvState('thinking');
          return _origOpen.apply(this, arguments);
        };
      }
    }
  }

  /* ── 4. Role switch → avatar role color bridge ─────────────────────── */
  var _origSelectRole = window.selectRole;
  if (typeof _origSelectRole === 'function') {
    window.selectRole = function(id) {
      var r = _origSelectRole.apply(this, arguments);
      if (window.SYNTHES_AVATAR && SYNTHES_AVATAR.setRole) {
        try { SYNTHES_AVATAR.setRole(id); } catch(e){}
      }
      return r;
    };
  }

  console.log('%c[SYNTHES 2.5] boot guard + patches active', 'color:#4ade80;font-weight:700');
})();
