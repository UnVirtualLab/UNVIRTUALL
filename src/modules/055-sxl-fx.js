
/* ═══ SXFX · цветовые эффекты (как фильтры в фоторедакторе) ═══
   Состояние: localStorage['sx.fx']. Фильтр вешается на <html> — на корневом элементе
   он не ломает position:fixed. Откат: SXFX.reset(). */
window.SXFX = (function () {
  var KEY = 'sx.fx';
  var D = { skin: 'edge', font: 'c392', preset: 'neon', hue: 0, sat: 100, con: 100, bri: 100, glow: 40,
            grain: 0, scan: 0, vig: 0, aurora: 0, flow: 'off', speed: 60, c: '', p: '' };
  var PRESETS = [
    { id: 'neon',   n: ['Неон', 'Neon'],        sw: 'linear-gradient(135deg,#00f5ff,#a855f7)', v: {} },
    { id: 'aurora', n: ['Аврора', 'Aurora'],    sw: 'linear-gradient(135deg,#00ffa3,#00b3ff,#b14dff)', v: { aurora: 60, sat: 115, flow: 'breath', speed: 40 } },
    { id: 'sunset', n: ['Захід', 'Sunset'],     sw: 'linear-gradient(135deg,#ff4d6d,#ffc93d)', v: { hue: 165, sat: 110, vig: 25 } },
    { id: 'uv',     n: ['Ультрафіолет', 'UV'],  sw: 'linear-gradient(135deg,#8b5cff,#ff4d8d)', v: { hue: 80, sat: 125, glow: 80 } },
    { id: 'matrix', n: ['Матриця', 'Matrix'],   sw: 'linear-gradient(135deg,#0b3d1c,#39ff7a)', v: { hue: 295, scan: 35, con: 108 } },
    { id: 'ice',    n: ['Лід', 'Ice'],          sw: 'linear-gradient(135deg,#e2f6ff,#6f8cff)', v: { hue: 20, sat: 80, bri: 108 } },
    { id: 'infra',  n: ['Інфрачервоний', 'Infrared'], sw: 'linear-gradient(135deg,#ff2d2d,#7a0010)', v: { hue: 172, con: 116, sat: 145, vig: 45, bri: 95 } },
    { id: 'vapor',  n: ['Вейпор', 'Vapor'],     sw: 'linear-gradient(135deg,#ff71ce,#ffb347)', v: { hue: 130, grain: 18, sat: 118, aurora: 30 } },
    { id: 'gold',   n: ['Золото', 'Gold'],      sw: 'linear-gradient(135deg,#ffd166,#9bd15a)', v: { hue: 220, sat: 85, glow: 60 } },
    { id: 'noir',   n: ['Нуар', 'Noir'],        sw: 'linear-gradient(135deg,#f2f2f2,#222)', v: { sat: 0, con: 118, grain: 32, vig: 55 } },
    { id: 'holo',   n: ['Голограма', 'Hologram'], sw: 'conic-gradient(from 0deg,#00f5ff,#a855f7,#ff4dd8,#ffd166,#39ff7a,#00f5ff)', v: { sat: 130, scan: 18, flow: 'cycle', speed: 45, glow: 70 } },
    { id: 'deep',   n: ['Глибина', 'Deep sea'], sw: 'linear-gradient(135deg,#00d1b2,#1b2bd6)', v: { hue: 340, vig: 45, bri: 96 } }
  ];
  var S = load();
  function bi(u, e) { return window.SXCanon ? SXCanon.bi(u, e) : u; }
  function load() { var o = {}; try { o = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) {} var r = {}; for (var k in D) r[k] = (k in o) ? o[k] : D[k]; return r; }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  function F(h) { return 'hue-rotate(' + h + 'deg) saturate(' + S.sat + '%) contrast(' + S.con + '%) brightness(' + S.bri + '%)'; }
  function reduced() { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function apply() {
    var R = document.documentElement, st = R.style;
    R.setAttribute('data-skin', S.skin); R.setAttribute('data-font', S.font);
    if (S.c) st.setProperty('--c', S.c); else st.removeProperty('--c');
    if (S.p) st.setProperty('--p', S.p); else st.removeProperty('--p');
    st.setProperty('--fxinv', (S.flow === 'off' || reduced()) ? 'hue-rotate(' + (-S.hue) + 'deg)' : 'none');
    st.setProperty('--fxglow', S.glow); if (S.glow > 0) R.setAttribute('data-fxglow', '1'); else R.removeAttribute('data-fxglow');
    var plain = !S.hue && S.sat === 100 && S.con === 100 && S.bri === 100;
    var kf = document.getElementById('sxfx-kf');
    if (!kf) { kf = document.createElement('style'); kf.id = 'sxfx-kf'; document.head.appendChild(kf); }
    var flow = reduced() ? 'off' : S.flow;
    if (flow === 'cycle') {
      kf.textContent = '@keyframes sxfxflow{from{filter:' + F(S.hue) + '}to{filter:' + F(S.hue + 360) + '}}html{animation:sxfxflow ' + S.speed + 's linear infinite}';
      st.removeProperty('filter');
    } else if (flow === 'breath') {
      kf.textContent = '@keyframes sxfxflow{from{filter:' + F(S.hue - 40) + '}to{filter:' + F(S.hue + 40) + '}}html{animation:sxfxflow ' + Math.max(6, S.speed / 3) + 's ease-in-out infinite alternate}';
      st.removeProperty('filter');
    } else {
      kf.textContent = '';
      if (plain) st.removeProperty('filter'); else st.setProperty('filter', F(S.hue));
    }
    var ov = document.getElementById('sxfx-ov');
    if (ov) {
      ov.querySelector('.g').style.opacity = S.grain / 100 * .9;
      ov.querySelector('.s').style.opacity = S.scan / 100 * .5;
      ov.querySelector('.v').style.opacity = S.vig / 100;
      var a = ov.querySelector('.a'); a.style.opacity = S.aurora / 100 * .38; a.style.display = S.aurora ? 'block' : 'none';
    }
  }
  function set(k, v, keepPreset) { S[k] = v; if (!keepPreset && k !== 'skin' && k !== 'font') S.preset = 'custom'; save(); apply(); }
  function preset(id) {
    var p = PRESETS.filter(function (x) { return x.id === id; })[0]; if (!p) return;
    var keep = { skin: S.skin, font: S.font };
    for (var k in D) S[k] = D[k];
    for (var j in p.v) S[j] = p.v[j];
    S.skin = keep.skin; S.font = keep.font; S.preset = id; save(); apply(); render();
  }
  function random() {
    function r(a, b) { return Math.round(a + Math.random() * (b - a)); }
    S.hue = r(0, 359); S.sat = r(85, 140); S.con = r(95, 115); S.bri = r(94, 108); S.glow = r(0, 100);
    S.grain = Math.random() < .4 ? r(8, 30) : 0; S.scan = Math.random() < .3 ? r(10, 35) : 0; S.vig = Math.random() < .5 ? r(15, 50) : 0;
    S.aurora = Math.random() < .5 ? r(20, 60) : 0; S.c = ''; S.p = ''; S.preset = 'custom'; save(); apply(); render();
  }
  function reset() { var k = { skin: S.skin, font: S.font }; for (var x in D) S[x] = D[x]; S.skin = k.skin; S.font = k.font; save(); apply(); render(); }

  /* ── 0.0.6: мої скіни. Підібрав вигляд — зберіг під назвою; скін тримає ВСІ поля D
     (пресет, повзунки, рух кольору, акценти, форму і шрифт). Локально, localStorage['sx.fx.skins']. ── */
  var SKEY = 'sx.fx.skins', SMAX = 24;
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
  function col(c, d) { return /^#[0-9a-f]{3,8}$/i.test(String(c || '')) ? c : d; }
  function skins() { try { var a = JSON.parse(localStorage.getItem(SKEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function skinsSet(a) { try { localStorage.setItem(SKEY, JSON.stringify(a.slice(0, SMAX))); } catch (e) {} }
  function saveSkin(name) {
    name = String(name == null ? '' : name).trim().slice(0, 32) || (bi('Скін ', 'Skin ') + (skins().length + 1));
    var v = {}; for (var k in D) v[k] = S[k];
    var a = skins(), i = -1;
    a.forEach(function (x, n) { if (String(x.name).toLowerCase() === name.toLowerCase()) i = n; });
    var rec = { id: 's' + Date.now().toString(36) + Math.floor(Math.random() * 1e4), name: name, v: v, at: Date.now() };
    if (i >= 0) { rec.id = a[i].id; a[i] = rec; } else a.unshift(rec);
    skinsSet(a); render();
    try { if (window.SXCanon && SXCanon.toast) SXCanon.toast(bi('Скін збережено: ', 'Skin saved: ') + name); } catch (e) {}
    return rec.id;
  }
  function applySkin(id) {
    var x = skins().filter(function (s2) { return s2.id === id; })[0]; if (!x) return false;
    for (var k in D) S[k] = (x.v && k in x.v) ? x.v[k] : D[k];
    save(); apply(); render(); return true;
  }
  function delSkin(id) { skinsSet(skins().filter(function (x) { return x.id !== id; })); render(); }
  function renameSkin(id, name) {
    var a = skins(); a.forEach(function (x) { if (x.id === id) x.name = String(name || '').trim().slice(0, 32) || x.name; });
    skinsSet(a); render();
  }
  function skinsHtml() {
    var a = skins();
    return '<div class="sxl-card" style="margin-bottom:12px"><h4>' + bi('Мої скіни', 'My skins') + '</h4>' +
      '<div class="sxl-row"><input class="inp" id="sxfx-skin-name" maxlength="32" placeholder="' + bi('назва скіна', 'skin name') + '" style="flex:1;min-width:130px">' +
      '<button class="sxl-b" type="button" id="sxfx-skin-save" onclick="SXFX.saveSkin((document.getElementById(\'sxfx-skin-name\')||{}).value)">' +
      bi('Зберегти скін', 'Save skin') + '</button></div>' +
      (a.length
        ? '<div class="sxl-presets sxfx-skins">' + a.map(function (x) {
            return '<span class="sxfx-skin"><button type="button" data-skin="' + x.id + '" style="background:linear-gradient(135deg,' +
              col(x.v && x.v.c, '#00f5ff') + ',' + col(x.v && x.v.p, '#a855f7') + ')" onclick="SXFX.applySkin(\'' + x.id + '\')">' + esc(x.name) + '</button>' +
              '<button type="button" class="x" aria-label="' + bi('видалити ', 'delete ') + esc(x.name) + '" onclick="SXFX.delSkin(\'' + x.id + '\')">×</button></span>';
          }).join('') + '</div>'
        : '<p class="sxl-note">' + bi('Поки порожньо. Підбери вигляд нижче і збережи його під назвою — потім повернешся до нього одним дотиком.',
                                       'Empty for now. Tune the look below and save it under a name — one tap brings it back later.') + '</p>') +
      '<p class="sxl-note">' + bi('Скін памʼятає все: пресет, повзунки, рух кольору, акценти, форму і шрифт. Зберігається на цьому пристрої.',
                                   'A skin keeps everything: preset, sliders, color flow, accents, shape and font. Stored on this device.') + '</p></div>';
  }

  var SL = [
    ['hue', 0, 359, '°', ['Відтінок', 'Hue']], ['sat', 0, 200, '%', ['Насиченість', 'Saturation']],
    ['con', 60, 150, '%', ['Контраст', 'Contrast']], ['bri', 60, 140, '%', ['Яскравість', 'Brightness']],
    ['glow', 0, 100, '', ['Світіння', 'Glow']], ['aurora', 0, 100, '', ['Аврора', 'Aurora']],
    ['grain', 0, 100, '', ['Зерно', 'Grain']], ['scan', 0, 100, '', ['Скан-лінії', 'Scanlines']],
    ['vig', 0, 100, '', ['Віньєтка', 'Vignette']]
  ];
  function seg(key, opts) {
    return '<span class="sxl-seg">' + opts.map(function (o) {
      return '<button type="button" aria-pressed="' + (S[key] === o[0]) + '" onclick="SXFX.set(\'' + key + '\',\'' + o[0] + '\',true);SXFX.render()">' + o[1] + '</button>';
    }).join('') + '</span>';
  }
  function render() {
    var el = document.getElementById('view-fx'); if (!el) return;
    var h = '<div class="sec-ttl">' + bi('ЕФЕКТИ · КОЛІР · ШРИФТ · ФОРМА', 'EFFECTS · COLOR · FONT · SHAPE') + '</div>' +
      '<div class="sxl-card" style="margin-bottom:12px"><h4>' + bi('Пресети', 'Presets') + '</h4><div class="sxl-presets">' +
      PRESETS.map(function (p) { return '<button type="button" style="background:' + p.sw + '" aria-pressed="' + (S.preset === p.id) + '" onclick="SXFX.preset(\'' + p.id + '\')">' + bi(p.n[0], p.n[1]) + '</button>'; }).join('') +
      '</div><div class="sxl-row"><button class="sxl-b" type="button" onclick="SXFX.random()">🎲 ' + bi('Випадковий', 'Random') + '</button>' +
      '<button class="sxl-b alt" type="button" onclick="SXFX.reset()">' + bi('Скинути', 'Reset') + '</button></div></div>' +
      skinsHtml() +   /* 0.0.6 */
      '<div class="sxl-grid"><div class="sxl-card"><h4>' + bi('Корекція', 'Adjust') + '</h4>' +
      SL.map(function (s) {
        return '<label class="sxl-sl"><span>' + bi(s[4][0], s[4][1]) + '</span><input type="range" min="' + s[1] + '" max="' + s[2] + '" value="' + S[s[0]] +
          '" oninput="SXFX.set(\'' + s[0] + '\',+this.value);this.nextElementSibling.textContent=this.value+\'' + s[3] + '\'"><output>' + S[s[0]] + s[3] + '</output></label>';
      }).join('') + '</div>' +
      '<div class="sxl-card"><h4>' + bi('Рух кольору', 'Color flow') + '</h4><div class="sxl-row">' +
      seg('flow', [['off', bi('Вимк', 'Off')], ['breath', bi('Дихання', 'Breath')], ['cycle', bi('Цикл', 'Cycle')]]) + '</div>' +
      '<label class="sxl-sl"><span>' + bi('Період, с', 'Period, s') + '</span><input type="range" min="15" max="180" value="' + S.speed +
      '" oninput="SXFX.set(\'speed\',+this.value,true);this.nextElementSibling.textContent=this.value"><output>' + S.speed + '</output></label>' +
      (reduced() ? '<p class="sxl-note sxl-warn">' + bi('У системі ввімкнено «менше руху» — анімацію кольору вимкнено.', 'Reduced motion is on in the system — color flow is disabled.') + '</p>' : '') +
      '<p class="sxl-note">' + bi('Рух кольору перемальовує весь екран і помітно витрачає батарею на телефоні.', 'Color flow repaints the whole screen and noticeably drains a phone battery.') + '</p>' +
      '<h4 style="margin-top:14px">' + bi('Акценти', 'Accents') + '</h4><div class="sxl-row">' +
      '<input class="sxl-col" type="color" aria-label="accent 1" value="' + (S.c || '#00f5ff') + '" oninput="SXFX.set(\'c\',this.value)">' +
      '<input class="sxl-col" type="color" aria-label="accent 2" value="' + (S.p || '#a855f7') + '" oninput="SXFX.set(\'p\',this.value)">' +
      '<button class="sxl-b alt" type="button" onclick="SXFX.set(\'c\',\'\');SXFX.set(\'p\',\'\');SXFX.render()">' + bi('Як у темі', 'Theme default') + '</button></div></div>' +
      '<div class="sxl-card"><h4>' + bi('Форма і шрифт', 'Shape & font') + '</h4><div class="sxl-row">' +
      seg('skin', [['edge', bi('Гострий 3.9', 'Edge 3.9')], ['soft', bi('Мʼякий 2.6', 'Soft 2.6')]]) + '</div><div class="sxl-row">' +
      '<select class="sxl-sel" aria-label="font" onchange="SXFX.set(\'font\',this.value,true)">' +
      [['c392', 'Chakra Petch + IBM Plex Mono (3.9.2)'], ['exo', 'Exo 2 + Share Tech Mono (2.6.4)'], ['plex', 'IBM Plex Mono'], ['orb', 'Orbitron'], ['fond', 'Fondamento']]
        .map(function (f) { return '<option value="' + f[0] + '"' + (S.font === f[0] ? ' selected' : '') + '>' + f[1] + '</option>'; }).join('') +
      '</select></div><p class="sxl-note">' + bi('Шрифти завантажуються з Google Fonts; без мережі працюють запасні.', 'Fonts load from Google Fonts; fallbacks are used offline.') + '</p></div></div>';
    el.innerHTML = h;
  }
  apply();
  function selftest() {   /* 0.0.6 */
    var rows = [], before = skins().length;
    function t(n, ok, d) { rows.push({ test: n, ok: !!ok, detail: d || '' }); }
    var id = saveSkin('__selftest__');
    t('01 скін зберігається', skins().some(function (x) { return x.id === id; }));
    t('02 скін тримає всі поля', Object.keys((skins().filter(function (x) { return x.id === id; })[0] || {}).v || {}).length === Object.keys(D).length);
    t('03 скін застосовується', applySkin(id) === true);
    delSkin(id);
    t('04 скін видаляється', !skins().some(function (x) { return x.id === id; }) && skins().length === before);
    return { ok: rows.every(function (r) { return r.ok; }), rows: rows };
  }
  return { set: set, preset: preset, random: random, reset: reset, render: render, apply: apply, state: function () { return S; }, PRESETS: PRESETS,
           skins: skins, saveSkin: saveSkin, applySkin: applySkin, delSkin: delSkin, renameSkin: renameSkin, selftest: selftest };   /* 0.0.6 */
})();
