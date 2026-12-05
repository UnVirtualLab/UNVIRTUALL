
/* SYNTHES · ECHOLAB · СЛОЙ 1.0.0 — эхолокация: симулятор 3D, реальный эхолот, спектрограмма
   Аддитивный слой. Монтируется в #view-echo через Shadow DOM: свои стили и id, ядро и другие слои не затрагиваются.
   Что делает:
     • СИМУЛЯТОР   — 3D-сцена, лучи, эхо: r = c·Δt/2. Это МОДЕЛЬ, не измерение.
     • РЕАЛЬНЫЙ ЗВУК — динамик шлёт chirp 2–12 кГц, микрофон слушает, корреляция даёт дистанции (1D-эхолот).
     • СПЕКТРОГРАММА — частоты с микрофона.
   Честные границы:
     • микрофон включается ТОЛЬКО по нажатию кнопки; звук не записывается на диск и никуда не отправляется;
     • не калибровано: точность зависит от устройства (задержка динамик→микрофон, эхоподавление ОС);
     • измеряет расстояния до отражателей на оси динамика, не строит 3D-карту реальной комнаты;
     • аудио останавливается при уходе с вкладки.
   API: SXECHO.render(), SXECHO.stop(), SXECHO.analyze(rec, tpl, sr, rmax), SXECHO.selftest().
   Откат: удалить этот <script> — остальные слои работают без него. */
window.SXECHO = (function () {
  'use strict';
  var C = 343, VER = '1.0.0';
  function bi(u, e) { return window.SXCanon && SXCanon.bi ? SXCanon.bi(u, e) : u; }

  /* ───────── чистая обработка сигнала (без аудио-ввода/вывода, проверяется самотестом) ───────── */
  /* patch9 · діапазони сигналу. Фізична межа телефона — частота дискретизації (зазвичай 44,1–48 кГц → до ~22 кГц):
     справжні кажани (20–120 кГц) і дельфіни (40–130 кГц) тут імітуються формою сигналу, не частотою. */
  var BANDS = [
    { id: 'aud',  f0: 2000,  f1: 12000, T: .005,  kind: 'chirp', uk: 'Чутний 2–12 кГц', en: 'Audible 2–12 kHz' },
    { id: 'wide', f0: 2000,  f1: 20000, T: .006,  kind: 'chirp', uk: 'Широкий 2–20 кГц', en: 'Wide 2–20 kHz' },
    { id: 'hi',   f0: 10000, f1: 16000, T: .006,  kind: 'chirp', uk: 'Високий 10–16 кГц', en: 'High 10–16 kHz' },
    { id: 'us',   f0: 17500, f1: 20500, T: .010,  kind: 'chirp', us: true, uk: 'Ближній ультразвук 17,5–20,5 кГц', en: 'Near-ultrasound 17.5–20.5 kHz',
      note: ['більшість дорослих не чує; динамік і мікрофон телефона можуть послаблювати ці частоти', 'most adults cannot hear it; phone speaker and mic may attenuate these frequencies'] },
    { id: 'bat',  f0: 20000, f1: 12000, T: .003,  kind: 'hyper', uk: 'Кажан: FM униз 20→12 кГц', en: 'Bat: FM down 20→12 kHz',
      note: ['справжні кажани — 20–120 кГц; телефон відтворює лише форму сигналу', 'real bats use 20–120 kHz; a phone only reproduces the signal shape'] },
    { id: 'dol',  f0: 4000,  f1: 16000, T: .0004, kind: 'click', uk: 'Дельфін: клацання', en: 'Dolphin: click',
      note: ['дельфіни клацають на 40–130 кГц; тут — форма клацання в чутному діапазоні', 'dolphins click at 40–130 kHz; here — the click shape in the audible range'] }
  ];
  var band = BANDS[0], lastTrial = null;
  try { var __bs = localStorage.getItem('sx.echo.band'); BANDS.forEach(function (b) { if (b.id === __bs) band = b; }); } catch (e) {}
  function bandB(b) { return b.kind === 'click' ? 3 / b.T : Math.abs(b.f1 - b.f0); }
  function bandName(b) { return bi(b.uk, b.en); }
  function bandOk(b, sr) { return Math.max(b.f0, b.f1) < 0.46 * sr; }
  function emitEcho(type, extra) {
    try {
      var dt = { type: type, band: { id: band.id, f0: band.f0, f1: band.f1, us: !!band.us } };
      if (extra) for (var k in extra) dt[k] = extra[k];
      window.dispatchEvent(new CustomEvent('sx:echo', { detail: dt }));
    } catch (e) {}
  }
  /* сигнал зонда: chirp (лінійний), hyper (гіперболічний FM, як у кажана), click (гаусове клацання, як у дельфіна) */
  function chirp(sr, b) {
    b = b || BANDS[0];
    var T = b.T, n = Math.max(16, Math.round(T * sr)), a = new Float32Array(n), f0 = b.f0, f1 = b.f1;
    for (var i = 0; i < n; i++) {
      var t = i / sr, w = .5 - .5 * Math.cos(2 * Math.PI * i / (n - 1));
      if (b.kind === 'click') { var fc = (f0 + f1) / 2, sg = T / 6, tc = T / 2; a[i] = Math.sin(2 * Math.PI * fc * (t - tc)) * Math.exp(-((t - tc) * (t - tc)) / (2 * sg * sg)); }
      else if (b.kind === 'hyper') { var kk = (f0 - f1) / (f1 * T); a[i] = Math.sin(2 * Math.PI * (f0 / kk) * Math.log(1 + kk * t)) * w; }
      else a[i] = Math.sin(2 * Math.PI * (f0 * t + (f1 - f0) * t * t / (2 * T))) * w;
    }
    return a;
  }
  function xcorr(x, t) {
    var n = x.length - t.length; if (n <= 0) return new Float32Array(0);
    var o = new Float32Array(n);
    for (var i = 0; i < n; i++) { var s = 0; for (var j = 0; j < t.length; j++) s += x[i + j] * t[j]; o[i] = Math.abs(s); }
    return o;
  }
  /* Выравнивание по прямому звуку (самый сильный пик) и профиль эха от него. Возвращает {profile, ok}. */
  function align(rec, tpl, sr, rmax) {
    var win = Math.round(rmax * 2 / C * sr) + tpl.length, c = xcorr(rec, tpl), m = 0, mi = 0;
    for (var i = 0; i < c.length; i++) if (c[i] > m) { m = c[i]; mi = i; }
    if (!c.length || mi + win > c.length || m < 1e-4) return { ok: false, profile: null };
    var p = new Float32Array(win); for (var k = 0; k < win; k++) p[k] = c[mi + k] / m;
    return { ok: true, profile: p };
  }
  /* Пики профиля (профиль нормирован на прямой звук = 1): ближе 0.25 м не смотрим, порог — 30 % от максимума И не ниже 6 % прямого звука (иначе в тишине шум выдаётся за эхо), слияние пиков ближе 8 см. */
  function peaks(a, sr) {
    var blank = Math.round(.25 * 2 / C * sr), mx = 1e-9, pk = [], i;
    for (i = blank; i < a.length; i++) mx = Math.max(mx, a[i]);
    for (i = blank + 1; i < a.length - 1; i++) if (a[i] > .3 * mx && a[i] > .06 && a[i] >= a[i - 1] && a[i] > a[i + 1]) {
      var r = i / sr * C / 2, v = a[i] / mx;
      if (!pk.length || r - pk[pk.length - 1].r > .08) pk.push({ r: r, a: v });
      else if (v > pk[pk.length - 1].a) pk[pk.length - 1] = { r: r, a: v };
    }
    return pk.sort(function (p, q) { return q.a - p.a; });
  }
  /* Полный разбор одной записи: align → peaks. */
  function analyze(rec, tpl, sr, rmax) {
    var al = align(rec, tpl, sr, rmax); if (!al.ok) return { ok: false, peaks: [], profile: null };
    return { ok: true, profile: al.profile, peaks: peaks(al.profile, sr) };
  }

  /* ───────── стили (внутри Shadow DOM; цвета берутся из темы приложения через CSS-переменные) ───────── */
  var CSS = ':host{display:block;color:var(--txt,#dde6ff);font:14px/1.45 var(--body,system-ui,sans-serif)}' +
    '*{box-sizing:border-box}.ttl{font:9px var(--mono,monospace);letter-spacing:3px;color:var(--c,#00f5ff);opacity:.6;margin-bottom:10px}' +
    'h3{margin:0 0 4px;font-size:16px;letter-spacing:.5px}.sub{color:var(--mut,#8a93b0);font-size:12px;margin-bottom:12px}' +
    '.tabs{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px}button{background:rgba(255,255,255,.04);color:var(--txt,#dde6ff);border:1px solid var(--bdr,#24313f);border-radius:var(--rad,3px);padding:8px 12px;font:inherit;font-size:12px;cursor:pointer;min-height:34px}' +
    'button.on{border-color:var(--c,#00f5ff);color:var(--c,#00f5ff)}button.pri{background:var(--c,#00f5ff);color:#04201f;border:0;font-weight:700}button:disabled{opacity:.45;cursor:default}' +
    '.pane{display:none}.pane.on{display:block}canvas{width:100%;display:block;background:#05070c;border:1px solid var(--bdr,#24313f);border-radius:6px;touch-action:none}' +
    '.row{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin:10px 0}label{color:var(--mut,#8a93b0);font-size:12px;display:flex;gap:6px;align-items:center}input[type=range]{width:110px}' +
    '.stat{font:11px var(--mono,monospace);color:var(--mut,#8a93b0)}.peaks{font:12px var(--mono,monospace);color:var(--y,#ffb300)}.note{color:var(--mut,#8a93b0);font-size:12px;margin:8px 0}' +
    '.badge{display:inline-block;font:10px var(--mono,monospace);letter-spacing:1px;border:1px solid var(--bdr,#24313f);border-radius:20px;padding:2px 8px;margin-right:6px}.badge.sim{color:var(--p,#a855f7);border-color:var(--p,#a855f7)}.badge.real{color:var(--g,#00ff88);border-color:var(--g,#00ff88)}' +
    'select{background:#0b1220;color:var(--txt,#dde6ff);border:1px solid var(--bdr,#24313f);border-radius:var(--rad,3px);padding:6px 8px;font:inherit;font-size:12px;max-width:100%}#bandnote{margin:4px 0}#trialout{margin:6px 0;font-size:11.5px;line-height:1.5}.warn{border-left:3px solid var(--y,#ffb300);padding:8px 10px;background:rgba(255,179,0,.07);font-size:12px;margin:8px 0;border-radius:3px}.err{color:var(--r,#ff4444)}';

  var HTML = function () {
    return '<div class="ttl">' + bi('ЕХОЛОКАЦІЯ', 'ECHOLOCATION') + ' · ECHOLAB ' + VER + '</div>' +
      '<div class="tabs"><button data-t="sim" class="on">' + bi('Симулятор 3D', '3D simulator') + '</button><button data-t="real">' + bi('Реальний звук', 'Real sound') + '</button><button data-t="spec">' + bi('Спектрограма', 'Spectrogram') + '</button></div>' +
      /* симулятор */
      '<div class="pane on" id="p-sim"><span class="badge sim">' + bi('СИМУЛЯЦІЯ', 'SIMULATION') + '</span><span class="stat">' + bi('модель, не вимірювання', 'a model, not a measurement') + '</span>' +
      '<canvas id="cv" height="380"></canvas>' +
      '<div class="row"><button class="pri" id="run">⏸ ' + bi('Пауза', 'Pause') + '</button><button id="clr">' + bi('Очистити', 'Clear') + '</button><button id="shuf">' + bi('Нова сцена', 'New scene') + '</button>' +
      '<label>' + bi('Променів/кадр', 'Rays/frame') + ' <input type="range" id="rays" min="5" max="300" value="80"></label>' +
      '<label>' + bi('Шум, см', 'Noise, cm') + ' <input type="range" id="noise" min="0" max="20" value="2"></label>' +
      '<label>' + bi('Згасання', 'Attenuation') + ' <input type="range" id="att" min="0" max="100" value="30"></label></div>' +
      '<canvas id="eg" height="100"></canvas><div class="stat" id="st"></div>' +
      '<p class="note">' + bi('Випромінювач (бірюзовий) шле імпульси у випадкових напрямках. Кожне ехо: r = c·Δt/2 → точка в просторі, колір = дальність. Тягніть для обертання. Внизу — ехограма останнього залпу.',
        'The emitter (cyan) sends pulses in random directions. Each echo: r = c·Δt/2 → a point in space, colour = range. Drag to rotate. Below: echogram of the last volley.') + '</p></div>' +
      /* реальный звук */
      '<div class="pane" id="p-real"><span class="badge real">' + bi('РЕАЛЬНИЙ ЗВУК', 'REAL SOUND') + '</span><span class="stat">' + bi('мікрофон вмикається лише кнопкою', 'microphone starts only on button press') + '</span>' +
      '<p class="note">' + bi('Динамік шле chirp 2–12 кГц, мікрофон слухає відлуння, кореляція дає відстані до відбивачів (1D-ехолот). Спрямуйте динамік на стіну, тримайте 0.5–3 м. Тиша в кімнаті допомагає.',
        'The speaker sends a 2–12 kHz chirp, the microphone listens for echoes, correlation gives distances to reflectors (1D echo sounder). Point the speaker at a wall, hold 0.5–3 m. A quiet room helps.') + '</p>' +
      '<div class="warn">' + bi('Звук відтворюється через динамік: не тримайте пристрій біля вуха й знизьте гучність, якщо потрібно. Результат не калібровано.',
        'Sound plays through the speaker: keep the device away from your ear and lower the volume if needed. Results are not calibrated.') + '</div>' +
      '<div class="row"><button class="pri" id="ping">▶ ' + bi('Пінг ×8', 'Ping ×8') + '</button><label><input type="checkbox" id="loop"> ' + bi('безперервно', 'continuous') + '</label>' +
      '<label>' + bi('Макс. дальність, м', 'Max range, m') + ' <input type="range" id="rmax" min="1" max="10" value="4"></label><span class="stat" id="rv">4 m</span>' +
      '<label>' + bi('Гучність', 'Volume') + ' <input type="range" id="vol" min="5" max="100" value="50"></label></div>' +
      '<div class="row"><label>' + bi('Діапазон', 'Band') + ' <select id="band">' + BANDS.map(function (b) { return '<option value="' + b.id + '">' + bandName(b) + '</option>'; }).join('') + '</select></label>' +
      '<button id="trial">' + bi('Тренування: усі діапазони', 'Practice: all bands') + '</button></div><div class="stat" id="bandnote"></div><div class="peaks" id="trialout"></div>' +
      '<canvas id="ec" height="210"></canvas><div class="row"><span>' + bi('Піки:', 'Peaks:') + '</span><span class="peaks" id="pk">—</span></div><div class="stat" id="rs"></div></div>' +
      /* спектрограмма */
      '<div class="pane" id="p-spec"><span class="badge real">' + bi('РЕАЛЬНИЙ ЗВУК', 'REAL SOUND') + '</span><span class="stat">' + bi('мікрофон вмикається лише кнопкою', 'microphone starts only on button press') + '</span>' +
      '<p class="note">' + bi('Живі частоти з мікрофона: горизонталь — час, вертикаль — частота (0–16 кГц), яскравість — гучність. Голос — смужки-гармоніки, свист — одна лінія, клацання — вертикальний штрих.',
        'Live frequencies from the microphone: horizontal = time, vertical = frequency (0–16 kHz), brightness = loudness.') + '</p>' +
      '<div class="row"><button class="pri" id="sgo">▶ ' + bi('Старт', 'Start') + '</button><label>' + bi('Підсилення', 'Gain') + ' <input type="range" id="sg" min="0" max="60" value="25"></label><span class="stat" id="sf">—</span></div>' +
      '<canvas id="sc" height="300"></canvas></div>';
  };

  /* ───────── состояние ───────── */
  var host = null, root = null, $ = null, built = false, tab = 'sim', visible = false, raf = 0;
  var objs = [], pts = [], run = true, yaw = .6, pitch = .35, lastPing = [], ROOM = [[-4, -1.5, -3], [4, 2.5, 3]];
  var actx = null, stream = null, mic = null, an = null, proc = null, rec = null, busy = false, loopOn = false, sgOn = false, sgRaf = 0, gainNode = null;
  var lastResult = null; // для проверок: последний разбор реального звука

  function el(id) { return root.getElementById ? root.getElementById(id) : root.querySelector('#' + id); }

  /* ───────── симулятор ───────── */
  function scene() {
    objs = []; var R = function (a, b) { return a + Math.random() * (b - a); };
    for (var i = 0; i < 3; i++) objs.push({ t: 's', c: [R(-3, 3), R(-1, 1.5), R(-2.5, 2.5)], r: R(.3, .8) });
    for (i = 0; i < 3; i++) { var c = [R(-3, 3), -1.5, R(-2.5, 2.5)], s = [R(.3, .9), R(.4, 1.6), R(.3, .9)]; objs.push({ t: 'b', a: [c[0] - s[0], c[1], c[2] - s[2]], b: [c[0] + s[0], c[1] + s[1], c[2] + s[2]] }); }
    objs = objs.filter(function (o) { return o.t === 's' ? Math.hypot(o.c[0], o.c[1], o.c[2]) > o.r + .4 : !(o.a[0] < .3 && o.b[0] > -.3 && o.a[2] < .3 && o.b[2] > -.3); });
    pts = [];
  }
  function hitS(d, o) { var b = -(d[0] * o.c[0] + d[1] * o.c[1] + d[2] * o.c[2]), c = o.c[0] * o.c[0] + o.c[1] * o.c[1] + o.c[2] * o.c[2] - o.r * o.r, h = b * b - c; if (h < 0) return 1e9; var t = -b - Math.sqrt(h); return t > 0 ? t : 1e9; }
  function hitB(d, a, b, inside) {
    var tn = -1e9, tf = 1e9;
    for (var i = 0; i < 3; i++) {
      if (Math.abs(d[i]) < 1e-9) { if (0 < a[i] || 0 > b[i]) return 1e9; continue; }
      var t1 = a[i] / d[i], t2 = b[i] / d[i]; if (t1 > t2) { var x = t1; t1 = t2; t2 = x; }
      tn = Math.max(tn, t1); tf = Math.min(tf, t2);
    }
    if (tn > tf) return 1e9; return inside ? tf : (tn > 0 ? tn : 1e9);
  }
  function pingSim(n, noise, att) {
    lastPing = [];
    for (var k = 0; k < n; k++) {
      var u = Math.random() * 2 - 1, ph = Math.random() * 6.283, s = Math.sqrt(1 - u * u), d = [s * Math.cos(ph), u, s * Math.sin(ph)];
      var t = hitB(d, ROOM[0], ROOM[1], true);
      for (var j = 0; j < objs.length; j++) { var o = objs[j]; t = Math.min(t, o.t === 's' ? hitS(d, o) : hitB(d, o.a, o.b, false)); }
      if (t >= 1e9) continue;
      if (Math.random() > Math.exp(-att * t * t / 200)) continue;
      var dt = 2 * t / C, r = dt * C / 2 + (Math.random() - .5) * 2 * noise; lastPing.push(dt);
      pts.push([d[0] * r, d[1] * r, d[2] * r, r]);
    }
    if (pts.length > 40000) pts.splice(0, pts.length - 40000);
  }
  function proj(p, cv) {
    var cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    var x = p[0] * cy - p[2] * sy, z = p[0] * sy + p[2] * cy, y = p[1] * cp - z * sp; z = p[1] * sp + z * cp + 10;
    var f = cv.width * .9 / z; return [cv.width / 2 + x * f, cv.height / 2 - y * f, z];
  }
  function drawSim() {
    var cv = el('cv'), cx = cv.getContext('2d'), eg = el('eg'), ex = eg.getContext('2d'), W = cv.width, H = cv.height, dpr = window.devicePixelRatio || 1;
    cx.fillStyle = '#05070c'; cx.fillRect(0, 0, W, H);
    cx.strokeStyle = '#1d2834'; cx.lineWidth = 1;
    var A = ROOM[0], B = ROOM[1], V = [], i;
    for (i = 0; i < 8; i++) V.push(proj([i & 1 ? B[0] : A[0], i & 2 ? B[1] : A[1], i & 4 ? B[2] : A[2]], cv));
    [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]].forEach(function (e) { cx.beginPath(); cx.moveTo(V[e[0]][0], V[e[0]][1]); cx.lineTo(V[e[1]][0], V[e[1]][1]); cx.stroke(); });
    var s = Math.max(1.5, dpr * 1.3);
    for (i = 0; i < pts.length; i++) { var p = pts[i], q = proj(p, cv), h = 200 - Math.min(p[3] / 7, 1) * 200; cx.fillStyle = 'hsla(' + h + ',85%,60%,.75)'; cx.fillRect(q[0], q[1], s, s); }
    var o = proj([0, 0, 0], cv); cx.fillStyle = '#3fd0c9'; cx.beginPath(); cx.arc(o[0], o[1], 5 * dpr, 0, 7); cx.fill();
    var w = eg.width, hh = eg.height; ex.fillStyle = '#05070c'; ex.fillRect(0, 0, w, hh);
    var bins = new Array(120).fill(0), tm = .05; lastPing.forEach(function (t) { bins[Math.min(119, Math.floor(t / tm * 120))]++; });
    var mx = Math.max(1, Math.max.apply(null, bins)); ex.fillStyle = '#3fd0c9';
    bins.forEach(function (v, k) { var bh = v / mx * (hh - 18); ex.fillRect(k * w / 120, hh - 14 - bh, w / 120 - 1, bh); });
    ex.fillStyle = '#7d8b99'; ex.font = (10 * dpr) + 'px monospace'; for (var ms = 0; ms <= 50; ms += 10) ex.fillText(ms + 'ms', ms / 50 * w * .97, hh - 2);
    el('st').textContent = bi('точок', 'points') + ': ' + pts.length + ' · c=' + C + ' m/s · ' + bi('ехо у залпі', 'echoes in volley') + ': ' + lastPing.length;
  }
  function tick() {
    raf = 0; if (!visible || tab !== 'sim') return;
    if (run) pingSim(+el('rays').value, el('noise').value / 100, el('att').value / 100);
    drawSim(); raf = requestAnimationFrame(tick);
  }
  function startSim() { if (!raf && visible && tab === 'sim') raf = requestAnimationFrame(tick); }

  /* ───────── аудио ───────── */
  async function initAudio() {
    if (actx && stream) return;
    var AC = window.AudioContext || window.webkitAudioContext; if (!AC) throw new Error(bi('Web Audio недоступний', 'Web Audio unavailable'));
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error(bi('Мікрофон недоступний у цьому режимі (потрібен HTTPS або відкриття файлу прямо в браузері)', 'Microphone unavailable here (needs HTTPS or opening the file directly in a browser)'));
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    actx = new AC(); mic = actx.createMediaStreamSource(stream);
    an = actx.createAnalyser(); an.fftSize = 2048; an.smoothingTimeConstant = 0; mic.connect(an);
    proc = actx.createScriptProcessor(2048, 1, 1); /* застарілий, але підтримується всюди; AudioWorklet — окрема задача */
    proc.onaudioprocess = function (e) { if (rec) rec.push(new Float32Array(e.inputBuffer.getChannelData(0))); };
    var g = actx.createGain(); g.gain.value = 0; mic.connect(proc); proc.connect(g); g.connect(actx.destination);
    gainNode = actx.createGain(); gainNode.connect(actx.destination);
  }
  /* Полная остановка: микрофон освобождается, контекст закрывается. */
  function stopAudio() {
    if (actx || stream) emitEcho('stop');
    loopOn = false; sgOn = false; busy = false; rec = null; if (sgRaf) { cancelAnimationFrame(sgRaf); sgRaf = 0; }
    try { if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
    try { if (proc) { proc.onaudioprocess = null; proc.disconnect(); } } catch (e) {}
    try { if (actx && actx.state !== 'closed') actx.close(); } catch (e) {}
    stream = null; actx = null; mic = null; an = null; proc = null; gainNode = null;
    if (built) { var l = el('loop'); if (l) l.checked = false; var b = el('sgo'); if (b) b.textContent = '▶ ' + bi('Старт', 'Start'); }
  }
  function shot(tpl) {
    return new Promise(function (res) {
      rec = []; var b = actx.createBuffer(1, tpl.length, actx.sampleRate); b.copyToChannel(tpl, 0);
      var s = actx.createBufferSource(); s.buffer = b; gainNode.gain.value = (+el('vol').value) / 100; s.connect(gainNode); s.start(actx.currentTime + .08);
      setTimeout(function () {
        var r = rec || []; rec = null; var n = 0; r.forEach(function (x) { n += x.length; });
        var o = new Float32Array(n), k = 0; r.forEach(function (x) { o.set(x, k); k += x.length; }); res(o);
      }, 900);
    });
  }
  async function pingReal() {
    if (busy) return; busy = true; var rs = el('rs');
    try { await initAudio(); await actx.resume(); }
    catch (e) { rs.className = 'stat err'; rs.textContent = bi('Мікрофон недоступний: ', 'Microphone unavailable: ') + (e.message || e); busy = false; stopAudio(); return; }
    rs.className = 'stat';
    if (!bandOk(band, actx.sampleRate)) { rs.className = 'stat err'; rs.textContent = bi('Цей діапазон вищий за межу Найквіста пристрою (', 'This band exceeds the device Nyquist limit (') + actx.sampleRate + ' Hz)'; busy = false; return; }
    emitEcho('start');
    var sr = actx.sampleRate, tpl = chirp(sr, band), rmax = +el('rmax').value, win = Math.round(rmax * 2 / C * sr) + tpl.length, acc = new Float32Array(win), got = 0;
    for (var k = 0; k < 8; k++) {
      if (!actx) { busy = false; return; } /* остановлено пользователем */
      var x = await shot(tpl), al = align(x, tpl, sr, rmax);
      if (al.ok) { for (var i = 0; i < win; i++) acc[i] += al.profile[i]; got++; }
      await new Promise(function (r) { setTimeout(r, 60); });
    }
    if (got) { for (var j = 0; j < win; j++) acc[j] /= got; plotReal(acc, sr); lastResult = { sr: sr, got: got, peaks: peaks(acc, sr) }; }
    else { el('pk').textContent = '—'; lastResult = { sr: sr, got: 0, peaks: [] }; }
    lastResult.band = band.id; emitEcho('result', { got: got, peaks: lastResult.peaks.slice(0, 5) });
    rs.textContent = 'fs=' + sr + ' Hz · ' + bi('усереднено', 'averaged') + ' ' + got + '/8 · ' + bi('теоретична роздільність', 'theoretical resolution') + ' ≈ ' + (C / (2 * bandB(band)) * 100).toFixed(1) + ' cm · ' + bi('не калібровано', 'not calibrated') +
      (got === 0 ? ' · ' + bi('сигнал не виявлено: перевірте гучність і тишу в кімнаті', 'no signal detected: check volume and room noise') : '');
    busy = false; if (loopOn && visible) setTimeout(pingReal, 100);
  }
  function bandNote() {
    if (!built) return; var n = el('bandnote'); if (!n) return;
    var sr = actx ? actx.sampleRate : 48000;
    n.textContent = bandName(band) + ' · ' + bi('роздільність ≈ ', 'resolution ≈ ') + (C / (2 * bandB(band)) * 100).toFixed(1) + ' cm · ' +
      (band.us ? bi('майже нечутно: музика SYNTHES не замовкає, а йде нижче 9 кГц', 'nearly inaudible: SYNTHES music keeps playing below 9 kHz')
               : bi('чутно: на час пінгів музика замовкає', 'audible: music pauses during pings')) +
      (band.note ? ' · ' + bi(band.note[0], band.note[1]) : '') +
      (!bandOk(band, sr) ? ' · ⚠ ' + bi('пристрій ' + sr + ' Гц: діапазон вищий за межу Найквіста', 'device ' + sr + ' Hz: band exceeds the Nyquist limit') : '');
  }
  function setBand(id) {
    BANDS.forEach(function (b) { if (b.id === id) band = b; });
    try { localStorage.setItem('sx.echo.band', band.id); } catch (e) {}
    var s = built && el('band'); if (s && s.value !== band.id) s.value = band.id;
    bandNote(); emitEcho('band'); return band.id;
  }
  /* тренування: по 4 пінги в кожному доступному діапазоні — що бачить цей пристрій у цій кімнаті */
  async function trialBands() {
    if (busy) return; var out = el('trialout'), rs = el('rs');
    try { await initAudio(); await actx.resume(); }
    catch (e) { rs.className = 'stat err'; rs.textContent = bi('Мікрофон недоступний: ', 'Microphone unavailable: ') + (e.message || e); stopAudio(); return; }
    busy = true; emitEcho('start', { trial: true });
    var sr = actx.sampleRate, rmax = +el('rmax').value, keep = band, lines = [], res = [];
    for (var q = 0; q < BANDS.length; q++) {
      var b = BANDS[q]; if (!actx) break;
      if (!bandOk(b, sr)) { lines.push(bandName(b) + ': ' + bi('недоступно при ', 'unavailable at ') + sr + ' Hz'); continue; }
      band = b; bandNote(); out.textContent = bi('Тренування: ', 'Practice: ') + bandName(b) + '…';
      var tpl = chirp(sr, b), win = Math.round(rmax * 2 / C * sr) + tpl.length, acc = new Float32Array(win), got = 0;
      for (var k = 0; k < 4; k++) {
        if (!actx) break;
        var x = await shot(tpl), al = align(x, tpl, sr, rmax);
        if (al.ok) { for (var i = 0; i < win; i++) acc[i] += al.profile[i]; got++; }
        await new Promise(function (r) { setTimeout(r, 60); });
      }
      if (got) for (var j = 0; j < win; j++) acc[j] /= got;
      var pk = got ? peaks(acc, sr) : [];
      res.push({ id: b.id, got: got, peaks: pk.slice(0, 3) });
      lines.push(bandName(b) + ': ' + got + '/4 · ' + (pk.length ? pk.slice(0, 3).map(function (p) { return p.r.toFixed(2) + ' m'; }).join(', ') : bi('піків немає', 'no peaks')));
    }
    band = keep; bandNote(); busy = false; lastTrial = res;
    out.textContent = lines.join('  |  ');
    emitEcho('trial', { results: res });
    var best = res.filter(function (r) { return r.got > 0 && r.peaks.length; }).sort(function (a, b) { return b.got - a.got || b.peaks[0].a - a.peaks[0].a; })[0];
    if (best) emitEcho('result', { got: best.got, peaks: best.peaks, trialBand: best.id });
  }
  function plotReal(a, sr) {
    var ec = el('ec'), x = ec.getContext('2d'), W = ec.width, H = ec.height, rm = +el('rmax').value, dpr = window.devicePixelRatio || 1;
    x.fillStyle = '#05070c'; x.fillRect(0, 0, W, H);
    var blank = Math.round(.25 * 2 / C * sr), mx = 1e-9, i; for (i = blank; i < a.length; i++) mx = Math.max(mx, a[i]);
    x.strokeStyle = '#3fd0c9'; x.lineWidth = 1.5 * dpr; x.beginPath();
    for (i = 0; i < a.length; i++) { var r = i / sr * C / 2, px = r / rm * W, py = H - 16 * dpr - Math.min(1, a[i] / mx) * (H - 24 * dpr); i ? x.lineTo(px, py) : x.moveTo(px, py); }
    x.stroke(); x.fillStyle = '#7d8b99'; x.font = (10 * dpr) + 'px monospace';
    for (var m = 0; m <= rm; m += rm > 5 ? 1 : .5) x.fillText(m + 'm', m / rm * W * .97, H - 3 * dpr);
    var pk = peaks(a, sr); el('pk').textContent = pk.slice(0, 5).map(function (p) { return p.r.toFixed(2) + ' m'; }).join('  ·  ') || bi('немає', 'none');
  }
  function cmap(v) { v = Math.max(0, Math.min(1, v)); return 'hsl(' + (260 - v * 220) + ',90%,' + (v * 60) + '%)'; }
  async function spectro() {
    var b = el('sgo'), sf = el('sf');
    if (sgOn) { stopAudio(); sf.textContent = '—'; return; }
    try { await initAudio(); await actx.resume(); }
    catch (e) { sf.className = 'stat err'; sf.textContent = bi('Мікрофон недоступний: ', 'Microphone unavailable: ') + (e.message || e); stopAudio(); return; }
    sf.className = 'stat'; sgOn = true; b.textContent = '⏸ ' + bi('Стоп', 'Stop');
    var sc = el('sc'), x = sc.getContext('2d'), d = new Uint8Array(an.frequencyBinCount), sr = actx.sampleRate, fmax = Math.min(sr / 2, (band.us || Math.max(band.f0, band.f1) > 15000) ? 22000 : 16000), fK = Math.floor(fmax / 1000), nb = Math.floor(fmax / (sr / 2) * d.length);
    (function f() {
      if (!sgOn || !an) return; an.getByteFrequencyData(d);
      var W = sc.width, H = sc.height, cw = 2 * (window.devicePixelRatio || 1); x.drawImage(sc, -cw, 0);
      var pk = 0, pi = 0, y, i;
      for (y = 0; y < H; y++) { var bin = Math.floor((1 - y / H) * nb), v = d[bin] / 255; x.fillStyle = cmap(v + (+el('sg').value - 25) / 100); x.fillRect(W - cw, y, cw, 1); }
      for (i = 3; i < nb; i++) if (d[i] > pk) { pk = d[i]; pi = i; }
      x.fillStyle = '#7d8b99'; x.font = (10 * (window.devicePixelRatio || 1)) + 'px monospace'; for (var k = 0; k <= fK; k += 4) x.fillText(k + 'kHz', 2, H - k / fK * H + (k ? 10 * (window.devicePixelRatio || 1) : -2));
      sf.textContent = pk > 60 ? bi('пік', 'peak') + ' ≈ ' + Math.round(pi * sr / 2 / d.length) + ' Hz' : bi('тиша', 'silence');
      sgRaf = requestAnimationFrame(f);
    })();
  }

  /* ───────── монтирование ───────── */
  function fit() {
    if (!built) return; var cs = root.querySelectorAll('canvas');
    for (var i = 0; i < cs.length; i++) { var c = cs[i], r = c.getBoundingClientRect(), dpr = window.devicePixelRatio || 1; /* DEBUG 0.0.2: базовая CSS-высота запоминается один раз — раньше атрибут height читался уже умноженным на DPR и рос в 2× за вызов */
      if (!c.getAttribute('data-h')) c.setAttribute('data-h', c.getAttribute('height')); var bh = +c.getAttribute('data-h') || 150;
      if (r.width) { var cw = Math.round(r.width * dpr), chh = Math.round(bh * dpr); if (c.width !== cw) c.width = cw; if (c.height !== chh) c.height = chh; c.style.height = bh + 'px'; } }
  }
  function setTab(t) {
    if (tab !== t && (sgOn || loopOn || busy)) stopAudio();
    tab = t; ['sim', 'real', 'spec'].forEach(function (k) { el('p-' + k).classList.toggle('on', k === t); });
    root.querySelectorAll('.tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.t === t); });
    fit(); startSim();
  }
  function build() {
    host = document.getElementById('view-echo'); if (!host) return false; if (built) return true;
    root = host.attachShadow({ mode: 'open' });
    root.innerHTML = '<style>' + CSS + '</style><div>' + HTML() + '</div>';
    built = true;
    root.querySelectorAll('.tabs button').forEach(function (b) { b.onclick = function () { setTab(b.dataset.t); }; });
    var cv = el('cv'), drag = null;
    cv.onpointerdown = function (e) { drag = [e.clientX, e.clientY]; cv.setPointerCapture(e.pointerId); };
    cv.onpointermove = function (e) { if (!drag) return; yaw += (e.clientX - drag[0]) * .01; pitch = Math.max(-1.4, Math.min(1.4, pitch + (e.clientY - drag[1]) * .01)); drag = [e.clientX, e.clientY]; if (!run) drawSim(); };
    cv.onpointerup = function () { drag = null; };
    el('run').onclick = function (e) { run = !run; e.target.textContent = run ? '⏸ ' + bi('Пауза', 'Pause') : '▶ ' + bi('Сканувати', 'Scan'); };
    el('clr').onclick = function () { pts = []; drawSim(); }; el('shuf').onclick = function () { scene(); };
    el('rmax').oninput = function () { el('rv').textContent = el('rmax').value + ' m'; };
    el('ping').onclick = function () { loopOn = el('loop').checked; pingReal(); };
    el('loop').onchange = function () { loopOn = el('loop').checked; if (loopOn && !busy) pingReal(); };
    el('sgo').onclick = spectro;
    var __bsel = el('band'); if (__bsel) { __bsel.value = band.id; __bsel.onchange = function () { setBand(__bsel.value); }; }
    var __tr = el('trial'); if (__tr) __tr.onclick = trialBands;
    bandNote();
    scene(); fit();
    /* Скрытая вкладка → звук и анимация останавливаются */
    new MutationObserver(function () { var v = !host.hidden && host.offsetParent !== null; if (v !== visible) { visible = v; if (!v) { stopAudio(); if (raf) { cancelAnimationFrame(raf); raf = 0; } } else { fit(); startSim(); } } })
      .observe(host, { attributes: true, attributeFilter: ['hidden', 'style', 'class'] });
    window.addEventListener('resize', fit);
    document.addEventListener('visibilitychange', function () { if (document.hidden) { stopAudio(); } else { startSim(); } });
    return true;
  }
  function render() { if (!build()) return; visible = !host.hidden; fit(); startSim(); }

  /* ───────── самопроверка: обработка сигнала на синтетических данных, без микрофона ───────── */
  function selftest() {
    var lines = [], ok = 0, n = 0;
    function chk(name, cond, extra) { n++; if (cond) ok++; lines.push((cond ? 'PASS' : 'FAIL') + ' · ' + name + (extra ? ' · ' + extra : '')); }
    var sr = 48000, tpl = chirp(sr);
    chk('chirp: длина 5 мс и конечная энергия', tpl.length === 240 && tpl.every(isFinite), 'n=' + tpl.length);
    chk('формула r = c·Δt/2', Math.abs((2 * 1.5 / C) * C / 2 - 1.5) < 1e-9);
    // синтетическая запись: прямой звук + два эха + шум
    function synth(dists, amps, noise, direct) {
      var N = Math.round(.9 * sr), x = new Float32Array(N), seed = 12345;
      function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 - .5; }
      for (var i = 0; i < N; i++) x[i] = noise * rnd();
      function add(at, a) { for (var j = 0; j < tpl.length; j++) if (at + j < N) x[at + j] += a * tpl[j]; }
      add(direct, 1); dists.forEach(function (d, k) { add(direct + Math.round(2 * d / C * sr), amps[k]); }); return x;
    }
    var x = synth([1.5, 2.5], [.4, .2], .02, 3000), a = analyze(x, tpl, sr, 4);
    chk('выравнивание по прямому звуку', a.ok);
    var top = a.peaks.slice(0, 2).map(function (p) { return p.r; }).sort();
    chk('эхо 1.5 м найдено (±5 см)', top.some(function (r) { return Math.abs(r - 1.5) < .05; }), top.map(function (r) { return r.toFixed(3); }).join(' / '));
    chk('эхо 2.5 м найдено (±5 см)', a.peaks.some(function (p) { return Math.abs(p.r - 2.5) < .05; }));
    var s2 = analyze(synth([], [], .02, 3000), tpl, sr, 4);
    chk('без отражателей ложных пиков нет (порог 30 %)', s2.ok && s2.peaks.length === 0, 'peaks=' + s2.peaks.length);
    var s3 = analyze(new Float32Array(sr), tpl, sr, 4);
    chk('тишина → «сигнал не обнаружен», не выдумывает пики', !s3.ok && s3.peaks.length === 0);
    var near = analyze(synth([.1], [.5], .02, 3000), tpl, sr, 4);
    chk('эхо ближе 0.25 м игнорируется (слепая зона)', near.ok && !near.peaks.some(function (p) { return Math.abs(p.r - .1) < .05; }));
    /* patch9: ультразвук поверх «музыки» (сильные тона 220 Гц, 1,3 кГц, 4,1 кГц) — корреляция с ультразвуковым зондом их не видит */
    var tplU = chirp(sr, BANDS[3]), NU = Math.round(.9 * sr), xu = new Float32Array(NU), sd = 777;
    function rn() { sd = (sd * 1664525 + 1013904223) >>> 0; return sd / 4294967296 - .5; }
    for (var q = 0; q < NU; q++) xu[q] = .02 * rn() + .35 * Math.sin(2 * Math.PI * 220 * q / sr) + .25 * Math.sin(2 * Math.PI * 1300 * q / sr) + .15 * Math.sin(2 * Math.PI * 4100 * q / sr);
    function addU(at, a) { for (var j = 0; j < tplU.length; j++) if (at + j < NU) xu[at + j] += a * tplU[j]; }
    addU(3000, 1); addU(3000 + Math.round(2 * 1.2 / C * sr), .35);
    var au = analyze(xu, tplU, sr, 4);
    chk('ультразвук 17,5–20,5 кГц: эхо 1.2 м найдено поверх «музыки» (±5 см)', au.ok && au.peaks.some(function (p) { return Math.abs(p.r - 1.2) < .05; }), au.peaks.slice(0, 3).map(function (p) { return p.r.toFixed(2); }).join(' / '));
    var bt = chirp(sr, BANDS[4]), dl = chirp(sr, BANDS[5]);
    chk('кажан и дельфин: сигналы конечны, энергия есть', bt.every(isFinite) && dl.every(isFinite) && bt.some(function (v) { return Math.abs(v) > .1; }) && dl.some(function (v) { return Math.abs(v) > .1; }));
    return { ok: ok, n: n, lines: lines };
  }

  return { render: render, stop: stopAudio, analyze: analyze, chirp: chirp, selftest: selftest, version: VER,
    bands: BANDS, setBand: setBand, trial: trialBands, band: function () { return band.id; }, lastTrial: function () { return lastTrial; },
    state: function () { return { built: built, visible: visible, tab: tab, points: pts.length, audio: !!actx, mic: !!stream, busy: busy, sg: sgOn, loop: loopOn,
      band: { id: band.id, f0: band.f0, f1: band.f1, us: !!band.us }, lastResult: lastResult }; } };
})();

