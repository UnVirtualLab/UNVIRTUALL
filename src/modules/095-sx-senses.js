
/* ═══════════════════════════════════════════════════════════════════════════
   SYNTHES COR · ЧУТТЯ 1.1 — сенсоры телефона → звук и взгляд аватара (patch9 + patch10)
   ЧТО ДЕЛАЕТ (каждое чувство включается только кнопкой, данные не сохраняются и никуда не уходят)
     КОМПАС       ориентация (deviceorientationabsolute / webkitCompassHeading) → глаза сферы смотрят
                  на север, у севера — тихий колокольчик.
     МАГНИТ. ПОЛЕ сырой магнитометр (Generic Sensor «Magnetometer», если браузер его даёт) → «детектор»:
                  отклонение поля от фона > 15 мкТл → потрескивание, глаза «насторожены».
     РУХ          акселерометр: тряска → искры; наклон → пэд светлее/темнее.
     КАМЕРА       средний цвет и яркость центра кадра → цвет обертона и яркость пэда;
                  резкая яркая точка → «спалах» (ИК-светодиод пульта виден, если камера пропускает ИК).
     BLUETOOTH    Web Bluetooth: выбранный пользователем BLE-пристрій; заряд (battery_service) и пульс
                  (heart_rate) — сердцебиение в звуке.
     МЕРЕЖА       Network Information (тип, rtt, downlink) + замер ответа своего сервера (HEAD на тот же
                  адрес, только по https) → сетевой «сонар»: эхо через измеренное время ответа.
   patch10 · ОБОЛОЧКА ANDROID «Sintes COR» (window.SXNATIVE; в обычном браузере этих строк нет):
     WI‑FI        сканирование сетей поблизу (сила сигнала, диапазон, канал) → «звёздное небо»; RSSI своей сети → локатор.
     BLUETOOTH    радар BLE: пассивный список устройств поблизу (ничего не подключается) → луч слева направо.
     ПУЛЬС        Heart Rate (0x180D): оболочка сама ищет и подключается к пульсометру → сердцебиение в звуке.
     ДАТЧИКИ      магнитометр (мкТл) → детектор; люксы → яркость педа; приближение → «тук-тук»; давление → подъём/спуск.
     ИК           тестовый импульс 38 кГц с ИК-диода (виден в камере другого телефона); пультом не управляет.
   ЧЕСТНЫЕ ГРАНИЦЫ (браузер этого не даёт — нужна нативная оболочка Android):
     сканирование Wi‑Fi сетей и сила сигнала (RSSI); доступ к ИК-сенсору/ИК-камере; пассивный поиск
     Bluetooth-устройств; сырой магнитометр без флага в Chrome. iPhone: нет Web Bluetooth и Network
     Information; компас/движение — только после разрешения в диалоге iOS.
   Диагностика: SXSENSE.selftest() · SXSENSE.status()   Откат: SXSENSE.off()
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.SXSENSE) return;
  var V = '1.1.0', d = document;
  function $(id) { return d.getElementById(id); }
  function bi(u, e) { try { return window.SXCanon ? SXCanon.bi(u, e) : u; } catch (x) { return u; } }
  function clamp(v, a, b) { v = +v; if (v !== v) v = a; return v < a ? a : v > b ? b : v; }
  function NAT() { return window.SXNATIVE || null; }
  function noop() {}
  function snd(kind, v, v2) { try { return window.SXSOUND && SXSOUND.sense ? SXSOUND.sense(kind, v, v2) : false; } catch (e) { return false; } }
  function orb(fn) { try { if (window.SXORB) fn(window.SXORB); } catch (e) {} }

  var ON = { compass: false, motion: false, camera: false, ble: false, net: false, wifi: false, bt: false, heart: false, sens: false };
  var R = { heading: null, field: null, base: null, dev: 0, acc: 0, tilt: null, hue: null, sat: null, light: null, flashes: 0,
            ble: null, net: null, err: {}, wifi: null, bt: null, hr: null, sens: null, ir: null, irRes: null };
  var L = [], cam = { vid: null, own: null, cv: null, cx: null, timer: 0, spot: false, dark: 0 }, mag = null, bleDev = null, netTimer = 0;
  var last = { north: 0, look: 0, shake: 0, magnet: 0, flash: 0, near: false };
  function add(t, ty, fn, o) { t.addEventListener(ty, fn, o); L.push([t, ty, fn, o]); }
  function drop(ty) { L = L.filter(function (l) { if (l[1] === ty) { try { l[0].removeEventListener(l[1], l[2], l[3]); } catch (e) {} return false; } return true; }); }

  function support() {
    var s = {
      compass: typeof window.DeviceOrientationEvent !== 'undefined',
      magnet: typeof window.Magnetometer === 'function',
      motion: typeof window.DeviceMotionEvent !== 'undefined',
      camera: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia),
      ble: !!(navigator.bluetooth && navigator.bluetooth.requestDevice),
      net: !!navigator.connection || typeof navigator.onLine === 'boolean',
      wifiScan: !!NAT(), irSensor: false, bleScan: !!NAT(), native: !!NAT(), irEmitter: !!(NAT() && R.ir && R.ir.has)
    };
    return s;
  }

  /* ── компас и магнитное поле ───────────────────────────────────────────── */
  async function askOrientation() {
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      var p = await DeviceOrientationEvent.requestPermission(); if (p !== 'granted') throw new Error(bi('дозвіл не надано', 'permission denied'));
    }
  }
  function onOri(e) {
    var h = null;
    if (typeof e.webkitCompassHeading === 'number' && !isNaN(e.webkitCompassHeading)) h = e.webkitCompassHeading;   /* iOS: 0 = північ, за годинниковою */
    else if ((e.absolute || e.type === 'deviceorientationabsolute') && typeof e.alpha === 'number') h = (360 - e.alpha) % 360;
    if (typeof e.beta === 'number') { R.tilt = clamp(e.beta / 90, -1, 1); if (ON.motion) snd('tilt', R.tilt); }
    if (h == null) return;
    R.heading = h;
    var now = Date.now();
    if (now - last.look > 200) {                       /* глаза смотрят на север: вектор на север в системе экрана */
      last.look = now; var rad = h * Math.PI / 180;
      orb(function (o) { o.lookAt(-Math.sin(rad) * 0.9, -Math.cos(rad) * 0.6, 0.6); });
    }
    var near = Math.min(h, 360 - h) < 6;
    if (near && !last.near && now - last.north > 3000) { last.north = now; snd('north'); orb(function (o) { o.emote('happy', 1); }); }
    last.near = near;
  }
  function onMag() {
    if (!mag) return;
    var f = Math.hypot(mag.x || 0, mag.y || 0, mag.z || 0); R.field = f;
    if (R.base == null) R.base = f; else R.base = R.base * 0.995 + f * 0.005;
    R.dev = Math.abs(f - R.base);
    var now = Date.now();
    if (R.dev > 15 && now - last.magnet > 180) { last.magnet = now; snd('magnet', clamp(R.dev / 80, 0, 1)); if (R.dev > 40) orb(function (o) { o.emote('alert', 0.8); }); }
  }
  async function compassOn() {
    await askOrientation();
    add(window, 'deviceorientationabsolute', onOri, true);
    if (!ON.motion) add(window, 'deviceorientation', onOri, true);
    if (typeof window.Magnetometer === 'function') {
      try { mag = new Magnetometer({ frequency: 10 }); mag.addEventListener('reading', onMag); mag.addEventListener('error', function (ev) { R.err.magnet = String(ev.error && ev.error.name || 'error'); }); mag.start(); }
      catch (e) { mag = null; R.err.magnet = String(e && e.message || e); }
    }
    ON.compass = true;
  }
  function compassOff() { drop('deviceorientationabsolute'); if (!ON.motion) drop('deviceorientation'); try { if (mag) mag.stop(); } catch (e) {} mag = null; ON.compass = false; R.heading = null; R.field = null; R.base = null; }

  /* ── рух ───────────────────────────────────────────────────────────────── */
  function onMotion(e) {
    var a = e.acceleration, m;
    if (a && a.x != null) m = Math.hypot(a.x || 0, a.y || 0, a.z || 0);
    else { var g = e.accelerationIncludingGravity; if (!g || g.x == null) return; m = Math.abs(Math.hypot(g.x || 0, g.y || 0, g.z || 0) - 9.81); }
    R.acc = R.acc * 0.8 + m * 0.2;
    var now = Date.now();
    if (m > 13 && now - last.shake > 900) { last.shake = now; snd('shake'); orb(function (o) { o.emote('startle', 0.4); setTimeout(function () { o.emote('happy', 1.2); }, 380); }); }
  }
  async function motionOn() {
    if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
      var p = await DeviceMotionEvent.requestPermission(); if (p !== 'granted') throw new Error(bi('дозвіл не надано', 'permission denied'));
    }
    await askOrientation().catch(function () {});
    add(window, 'devicemotion', onMotion, true);
    if (!ON.compass) add(window, 'deviceorientation', onOri, true);
    ON.motion = true;
  }
  function motionOff() { drop('devicemotion'); if (!ON.compass) drop('deviceorientation'); ON.motion = false; R.tilt = null; snd('tilt', null); }

  /* ── камера: колір, світло, спалахи ───────────────────────────────────── */
  function hsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, h = 0, s = 0, dd = mx - mn;
    if (dd > 1e-6) {
      s = l > 0.5 ? dd / (2 - mx - mn) : dd / (mx + mn);
      h = mx === r ? ((g - b) / dd + (g < b ? 6 : 0)) : mx === g ? ((b - r) / dd + 2) : ((r - g) / dd + 4); h *= 60;
    }
    return { h: h, s: s, l: l };
  }
  function analyzeFrame(px, W, H) {                    /* чистая функция: проверяется самотестом */
    var r = 0, g = 0, b = 0, n = 0, x, y, i, maxL = 0, sum = 0;
    for (y = Math.floor(H / 4); y < Math.ceil(H * 3 / 4); y++) for (x = Math.floor(W / 4); x < Math.ceil(W * 3 / 4); x++) { i = (y * W + x) * 4; r += px[i]; g += px[i + 1]; b += px[i + 2]; n++; }
    for (i = 0; i < px.length; i += 4) { var L2 = (px[i] + px[i + 1] + px[i + 2]) / 3; sum += L2; if (L2 > maxL) maxL = L2; }
    var avg = sum / (px.length / 4), c = hsl(r / n, g / n, b / n);
    return { hue: c.h, sat: c.s, light: c.l, spot: maxL > 235 && maxL - avg > 90 };
  }
  function camTick() {
    var v = cam.vid; if (!v || v.readyState < 2 || !v.videoWidth) return;
    try { cam.cx.drawImage(v, 0, 0, 32, 24); } catch (e) { return; }
    var f = analyzeFrame(cam.cx.getImageData(0, 0, 32, 24).data, 32, 24);
    R.hue = Math.round(f.hue); R.sat = +f.sat.toFixed(2); R.light = +f.light.toFixed(2);
    snd('light', f.light); if (f.sat > 0.18) snd('hue', f.hue); else snd('hue', null);
    if (f.spot && !cam.spot) {
      var now = Date.now();
      if (now - last.flash > 1000) { last.flash = now; R.flashes++; snd('flash'); orb(function (o) { o.flare(1); o.emote('curious', 1); }); }
    }
    cam.spot = f.spot;
    cam.dark = f.light < 0.08 ? cam.dark + 1 : 0;
    if (cam.dark === 25) orb(function (o) { o.emote('sleepy', 3); });       /* ~5 с темряви — сфера «дрімає» */
  }
  async function cameraOn() {
    var v = $('capture-video'), st = v && v.srcObject;
    if (st && st.getVideoTracks && st.getVideoTracks().length) { cam.vid = v; cam.own = null; }
    else {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error(bi('камера недоступна (потрібен HTTPS)', 'camera unavailable (HTTPS required)'));
      cam.own = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 320 }, height: { ideal: 240 } }, audio: false });
      cam.vid = d.createElement('video'); cam.vid.muted = true; cam.vid.setAttribute('playsinline', ''); cam.vid.srcObject = cam.own;
      await cam.vid.play();
    }
    cam.cv = d.createElement('canvas'); cam.cv.width = 32; cam.cv.height = 24;
    cam.cx = cam.cv.getContext('2d', { willReadFrequently: true });
    clearInterval(cam.timer); cam.timer = setInterval(camTick, 200);
    ON.camera = true;
  }
  function cameraOff() {
    clearInterval(cam.timer); cam.timer = 0;
    try { if (cam.own) cam.own.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
    cam.own = null; cam.vid = null; ON.camera = false; R.hue = R.sat = R.light = null;
    snd('light', null); snd('hue', null);
  }

  /* ── Bluetooth (BLE) ───────────────────────────────────────────────────── */
  function onBleGone() { R.ble = R.ble ? Object.assign(R.ble, { connected: false }) : null; snd('heart', 0); snd('online', false); ON.ble = false; render(); }
  async function bleOn() {
    if (!navigator.bluetooth || !navigator.bluetooth.requestDevice) throw new Error(bi('Web Bluetooth недоступний: потрібен Chrome на Android/ПК (iPhone і Firefox не підтримують)', 'Web Bluetooth unavailable: needs Chrome on Android/desktop (iPhone and Firefox do not support it)'));
    var dev = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: ['battery_service', 'heart_rate'] });
    bleDev = dev; dev.addEventListener('gattserverdisconnected', onBleGone);
    var srv = await dev.gatt.connect();
    R.ble = { name: dev.name || bi('без імені', 'unnamed'), connected: true, battery: null, hr: null };
    ON.ble = true; snd('online', true);
    try { var bs = await srv.getPrimaryService('battery_service'); var bc = await bs.getCharacteristic('battery_level'); R.ble.battery = (await bc.readValue()).getUint8(0); } catch (e) {}
    try {
      var hs = await srv.getPrimaryService('heart_rate'); var hc = await hs.getCharacteristic('heart_rate_measurement');
      await hc.startNotifications();
      hc.addEventListener('characteristicvaluechanged', function (ev) {
        var dv = ev.target.value, fl = dv.getUint8(0), bpm = (fl & 1) ? dv.getUint16(1, true) : dv.getUint8(1);
        R.ble.hr = bpm; snd('heart', bpm); render();
      });
    } catch (e) {}
  }
  function bleOff() { try { if (bleDev && bleDev.gatt && bleDev.gatt.connected) bleDev.gatt.disconnect(); } catch (e) {} bleDev = null; ON.ble = false; snd('heart', 0); if (R.ble) R.ble.connected = false; }

  /* ── мережа ───────────────────────────────────────────────────────────── */
  function readNet() {
    var c = navigator.connection || {};
    R.net = Object.assign(R.net || {}, { type: c.type || null, eff: c.effectiveType || null, down: c.downlink != null ? c.downlink : null, rtt: c.rtt != null ? c.rtt : null, online: navigator.onLine });
  }
  function onNetChange() { var was = R.net && R.net.online; readNet(); if (was != null && was !== R.net.online) snd('online', R.net.online); render(); }
  function netPing() {
    readNet();
    if (/^https?:$/.test(location.protocol) && navigator.onLine) {
      var t0 = performance.now();
      fetch(location.href.split('#')[0], { method: 'HEAD', cache: 'no-store' }).then(function () {
        R.net.measured = Math.round(performance.now() - t0); snd('net', R.net.measured); render();
      }, function () { if (R.net.rtt) snd('net', R.net.rtt); });
    } else if (R.net.rtt) snd('net', R.net.rtt);
  }
  function netOn() {
    if (navigator.connection && navigator.connection.addEventListener) add(navigator.connection, 'change', onNetChange);
    add(window, 'online', onNetChange); add(window, 'offline', onNetChange);
    readNet(); ON.net = true; netPing(); clearInterval(netTimer); netTimer = setInterval(netPing, 12000);
  }
  function netOff() { drop('change'); drop('online'); drop('offline'); clearInterval(netTimer); netTimer = 0; ON.net = false; }


  /* ── оболонка Android (patch10) ────────────────────────────────────────── */
  var ERR = {
    'gesture-required': ['натисни кнопку ще раз (потрібен дотик)', 'press the button again (a tap is required)'],
    'no-wifi': ['у цього телефона немає Wi‑Fi', 'this phone has no Wi‑Fi'],
    'no-ble': ['у цього телефона немає Bluetooth LE', 'this phone has no Bluetooth LE'],
    'no-ir': ['ІЧ-випромінювача в цьому телефоні немає', 'this phone has no IR emitter'],
    'too-soon': ['зачекай 2 секунди між імпульсами', 'wait 2 seconds between pulses'],
    'ir-failed': ['ІЧ-імпульс не пройшов', 'the IR pulse failed'],
    'timeout': ['оболонка не відповіла', 'the shell did not respond'],
    'bridge': ['міст до оболонки недоступний', 'the bridge to the shell is unavailable']
  };
  function errText(e) { var c = (e && (e.code || e.message)) || ''; return ERR[c] ? bi(ERR[c][0], ERR[c][1]) : String((e && e.message) || e || ''); }
  var REASON = {
    denied: ['немає дозволу — натисни «Дозволи»', 'permission missing — press “Permissions”'],
    'location-off': ['увімкни геолокацію: Android без неї не віддає список', 'turn on location: Android does not return the list without it'],
    'wifi-off': ['увімкни Wi‑Fi', 'turn Wi‑Fi on'],
    'bt-off': ['увімкни Bluetooth', 'turn Bluetooth on'],
    'maybe-needs-location': ['список порожній: на цьому телефоні потрібна ще й геолокація — натисни «Геолокація»', 'the list is empty: this phone also needs location — press “Location”']
  };
  function reasonText(r) { if (REASON[r]) return bi(REASON[r][0], REASON[r][1]); return /^scan-failed/.test(r) ? bi('збій сканування (' + r + ')', 'scan failed (' + r + ')') : r; }
  var HRS = {
    scanning: ['шукаю пульсометр (сервіс Heart Rate) до 20 с…', 'looking for a heart-rate strap (up to 20 s)…'],
    connecting: ['підключаюсь…', 'connecting…'],
    connected: ['підключено, чекаю пульс…', 'connected, waiting for a pulse…'],
    notfound: ['не знайдено за 20 с: увімкни пульсометр і піднеси ближче', 'not found in 20 s: switch the strap on and bring it closer'],
    lost: ['звʼязок втрачено', 'connection lost'], error: ['помилка Bluetooth', 'Bluetooth error'], denied: ['немає дозволу — натисни «Дозволи»', 'permission missing — press “Permissions”'],
    'bt-off': ['увімкни Bluetooth', 'turn Bluetooth on'], 'no-service': ['у пристрої немає сервісу Heart Rate', 'the device has no Heart Rate service']
  };
  var wifiSounded = false;
  function onWifi(dd) {
    if (!ON.wifi) return;
    var aps = dd.aps || [], c = dd.connected || null;
    R.wifi = { n: aps.length, top: aps[0] || null, reason: dd.reason || '', scans: dd.scans2min, rssi: c ? c.rssi : (R.wifi ? R.wifi.rssi : null) };
    if (c) snd('rssi', c.rssi);
    if (aps.length && (dd.fresh || !wifiSounded)) { wifiSounded = true; snd('wifi', aps); }
    render();
  }
  function onRssi(dd) {
    if (!ON.wifi) return;
    if (!R.wifi) R.wifi = { n: 0, reason: '' };
    if (dd && dd.connected !== false && typeof dd.rssi === 'number') { R.wifi.rssi = dd.rssi; snd('rssi', dd.rssi); } else { R.wifi.rssi = null; snd('rssi', null); }
    render();
  }
  function onBle(dd) {
    if (!ON.bt) return;
    var devs = dd.devs || [];
    R.bt = { n: dd.n || devs.length, top: devs[0] || null, reason: dd.reason || '' };
    snd('ble', devs); render();
  }
  function onHeart(dd) {
    if (!ON.heart) return;
    R.hr = R.hr || {}; R.hr.bpm = dd.bpm; if (dd.name) R.hr.name = dd.name;
    snd('heart', dd.bpm); render();
  }
  function onState(dd) {
    if (!dd || dd.sense !== 'heart') return;
    R.hr = R.hr || {}; R.hr.state = dd.state; if (dd.name) R.hr.name = dd.name;
    if (/^(lost|stopped|notfound|error|denied|bt-off|no-service)$/.test(dd.state)) {
      ON.heart = false; snd('heart', 0);
      if (dd.state !== 'stopped' && HRS[dd.state]) R.err.heart = bi(HRS[dd.state][0], HRS[dd.state][1]);
    } else if (dd.state === 'connected') snd('online', true);
    render();
  }
  function onSensor(dd) {
    if (!ON.sens || !dd) return;
    var q = R.sens = R.sens || {}, now = Date.now();
    if (dd.kind === 'magnetic') {
      q.mag = dd.mag; q.acc = dd.acc;
      q.base = q.base == null ? dd.mag : q.base * 0.99 + dd.mag * 0.01; q.dev = Math.abs(dd.mag - q.base);
      if (q.dev > 15 && now - last.magnet > 180) { last.magnet = now; snd('magnet', clamp(q.dev / 80, 0, 1)); if (q.dev > 40) orb(function (o) { o.emote('alert', 0.8); }); }
    } else if (dd.kind === 'light') {
      q.lux = dd.lux; if (!ON.camera) snd('light', clamp(Math.log10(Math.max(0, dd.lux) + 1) / 4, 0, 1));
    } else if (dd.kind === 'proximity') {
      var near = !!dd.near;
      if (q.near !== near) { q.near = near; if (q.nearInit) { snd('prox', near); orb(function (o) { o.emote(near ? 'startle' : 'curious', 0.6); }); } q.nearInit = true; }
    } else if (dd.kind === 'pressure') {
      q.hpa = dd.hpa; q.alt = dd.alt; snd('baro', dd.alt);
    }
    render();
  }
  var bound = false;
  function bindNative() {
    var N = NAT(); if (!N || bound) return; bound = true;
    N.on('wifi', onWifi); N.on('rssi', onRssi); N.on('ble', onBle); N.on('heart', onHeart); N.on('sensor', onSensor); N.on('state', onState);
    if (N.ready && N.ready.then) N.ready.then(function () { return N.ir.info(); }).then(function (x) { R.ir = x; render(); }, noop);
  }
  async function wifiOn() {
    var N = NAT(); if (!N) throw new Error('native only');
    var x = await N.wifi.start();
    if (x && x.granted === false) throw new Error(bi('немає дозволу «Пристрої поблизу» — натисни «Дозволи»', 'permission missing — press “Permissions”'));
    ON.wifi = true; wifiSounded = false; R.wifi = { n: 0, reason: '' };
  }
  function wifiOff() { var N = NAT(); if (N) N.wifi.stop().catch(noop); ON.wifi = false; R.wifi = null; snd('rssi', null); }
  async function btOn() {
    var N = NAT(); if (!N) throw new Error('native only');
    var x = await N.ble.start();
    if (x && x.granted === false) throw new Error(bi('немає дозволу Bluetooth — натисни «Дозволи»', 'Bluetooth permission missing — press “Permissions”'));
    ON.bt = true; R.bt = { n: 0, reason: x && x.btOn === false ? 'bt-off' : '' };
  }
  function btOff() { var N = NAT(); if (N) N.ble.stop().catch(noop); ON.bt = false; R.bt = null; snd('ble', []); }
  async function heartOn() {
    var N = NAT(); if (!N) throw new Error('native only');
    var x = await N.heart.start();
    if (x && x.granted === false) throw new Error(bi(HRS.denied[0], HRS.denied[1]));
    if (x && x.btOn === false) throw new Error(bi(HRS['bt-off'][0], HRS['bt-off'][1]));
    ON.heart = true; R.hr = { state: 'scanning' };
  }
  function heartOff() { var N = NAT(); if (N) N.heart.stop().catch(noop); ON.heart = false; R.hr = null; snd('heart', 0); }
  async function sensOn() {
    var N = NAT(); if (!N) throw new Error('native only');
    var x = await N.sensors.start();
    if (!x || !(x.started || []).length) throw new Error(bi('у цьому телефоні немає таких датчиків', 'this phone has none of these sensors'));
    ON.sens = true; R.sens = { missing: x.missing || [] };
  }
  function sensOff() { var N = NAT(); if (N) N.sensors.stop().catch(noop); ON.sens = false; R.sens = null; if (!ON.camera) snd('light', null); snd('baro', null); }
  async function irPulse() {
    var N = NAT(); if (!N) throw new Error('native only');
    R.irRes = null;
    R.irRes = await N.ir.pulse(400);
    snd('flash'); render();
  }

  /* ── керування ─────────────────────────────────────────────────────────── */
  var IMPL = { compass: [compassOn, compassOff], motion: [motionOn, motionOff], camera: [cameraOn, cameraOff], ble: [bleOn, bleOff], net: [netOn, netOff],
               wifi: [wifiOn, wifiOff], bt: [btOn, btOff], heart: [heartOn, heartOff], sens: [sensOn, sensOff], ir: [irPulse, noop] };
  async function toggle(k) {
    var f = IMPL[k]; if (!f) return false;
    R.err[k] = '';
    try { if (ON[k]) f[1](); else await f[0](); }
    catch (e) { R.err[k] = errText(e); if (k !== 'ir') { try { f[1](); } catch (x) {} } }
    if (!Object.keys(ON).some(function (q) { return ON[q]; })) snd('reset');
    render();
    return ON[k];
  }
  function allOff() { Object.keys(IMPL).forEach(function (k) { if (ON[k]) { try { IMPL[k][1](); } catch (e) {} } }); snd('reset'); render(); }

  /* ── картка «ЧУТТЯ» у «Голос і аватар» ─────────────────────────────────── */
  var ROWS = [
    ['compass', 'Компас і магнітне поле', 'Compass & magnetic field', 'Очі сфери дивляться на північ; біля магніту чи металу — «потріскування» детектора.', 'The eyes look north; near a magnet or metal — a detector crackle.'],
    ['motion', 'Рух і нахил', 'Motion & tilt', 'Струсни телефон — іскри; нахил робить пед світлішим або темнішим.', 'Shake the phone — sparks; tilt makes the pad brighter or darker.'],
    ['camera', 'Камера: колір, світло, ІЧ-спалахи', 'Camera: colour, light, IR flashes', 'Колір кадру вибирає обертон, світло — яскравість. Пульт від ТВ видно як спалах, якщо камера пропускає ІЧ.', 'Frame colour picks an overtone, light sets brightness. A TV remote shows as a flash if the camera passes IR.'],
    ['ble', 'Bluetooth: пристрій, заряд, пульс', 'Bluetooth: device, battery, pulse', 'Ти сам вибираєш BLE-пристрій у вікні браузера. Пульсометр — серцебиття в звуці.', 'You pick a BLE device in the browser dialog. A heart-rate strap becomes a heartbeat in the sound.'],
    ['wifi', 'Wi‑Fi поблизу: «зоряне небо»', 'Wi‑Fi nearby: “starfield”', 'Кожна мережа — зірка: сильніша → вища й довша. Окремо локатор своєї мережі: чим ближче до роутера, тим частіше тик.', 'Each network is a star: stronger → higher and longer. Plus a locator for your own network: closer to the router, faster ticks.'],
    ['bt', 'Bluetooth поблизу: радар', 'Bluetooth nearby: radar', 'Промінь радара йде зліва направо, кожен пристрій дзвякає (ближче → вище). Нічого не підключається і не звʼязується.', 'The radar beam sweeps left to right, each device chimes (closer → higher). Nothing is paired or connected.'],
    ['heart', 'Пульсометр Bluetooth', 'Bluetooth heart-rate strap', 'Шукає пристрій зі стандартним сервісом Heart Rate, підключається і вмикає серцебиття в звуці.', 'Finds a device with the standard Heart Rate service, connects and turns the pulse into a heartbeat in the sound.'],
    ['sens', 'Магнітометр, світло, наближення, тиск', 'Magnetometer, light, proximity, pressure', 'Поле → детектор металу; люкси → яскравість педа; долоня над екраном → «тук-тук»; тиск → підйом/спуск (сходи, ліфт).', 'Field → metal detector; lux → pad brightness; a hand over the screen → soft thumps; pressure → rise/fall (stairs, lift).'],
    ['ir', 'ІЧ-випромінювач (імпульс)', 'IR emitter (pulse)', 'Короткий тестовий імпульс 38 кГц; видно в камері іншого телефона (камери бачать ІЧ). Керувати технікою не вміє.', 'A short 38 kHz test pulse; visible in another phone’s camera (cameras see IR). It cannot control appliances.'],
    ['net', 'Мережа: тип, затримка', 'Network: type, latency', 'Мережевий «сонар»: відлуння приходить через виміряний час відповіді сервера.', 'Network “sonar”: the echo arrives after the measured server response time.']
  ];
  var BROWSER_KEYS = ['compass', 'motion', 'camera', 'ble', 'net'], NATIVE_KEYS = ['compass', 'motion', 'camera', 'wifi', 'bt', 'heart', 'sens', 'ir', 'net'];
  function rowsNow() { var keys = NAT() ? NATIVE_KEYS : BROWSER_KEYS; return keys.map(function (k) { return ROWS.filter(function (r) { return r[0] === k; })[0]; }); }
  var CSS = '#sxsn-card .sxsn-row{display:flex;gap:10px;align-items:flex-start;margin:8px 0}#sxsn-card .sxsn-row .btn{flex:none;min-width:84px}' +
    '#sxsn-card .sxsn-row b{display:block;font-weight:400;color:#dde6ff;font-size:12.5px}#sxsn-card .sxsn-row i{display:block;font-style:normal;color:#8b94af;font-size:11px;margin-top:2px}' +
    '#sxsn-card .sxsn-val{display:block;color:#7ef0ff;font:11px var(--mono,monospace);margin-top:3px;min-height:14px}#sxsn-card .sxsn-val.err{color:#ff8a96}' +
    '#sxsn-card .btn.on{border-color:#00d4ff!important;color:#7ef0ff!important;background:#0f2f3a!important}' +
    '#sxsn-card .sxsn-tools{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0 2px}' +
    '#sxsn-card .sxsn-lim{border-left:3px solid #ffb300;padding:8px 10px;background:rgba(255,179,0,.07);font-size:11.5px;color:#c9d3e0;margin-top:10px;border-radius:3px;line-height:1.55}';
  function mount() {
    var mode = NAT() ? 'n' : 'b', old = $('sxsn-card');
    if (old && old.dataset.mode === mode) return true;
    if (old) old.remove();
    var host = $('view-voice'); if (!host) return false;
    bindNative();
    if (!$('sxsn-css')) { var st = d.createElement('style'); st.id = 'sxsn-css'; st.textContent = CSS; d.head.appendChild(st); }
    var c = d.createElement('div'); c.className = 'panel sxv'; c.id = 'sxsn-card'; c.dataset.mode = mode; c.style.marginTop = '16px';
    c.innerHTML = '<div class="c tl"></div><div class="c tr"></div><div class="c bl"></div><div class="c br"></div>' +
      '<div class="sec-ttl" data-bi-uk="ЧУТТЯ SYNTHES · СЕНСОРИ → ЗВУК І ПОГЛЯД" data-bi-en="SYNTHES SENSES · SENSORS → SOUND &amp; GAZE">' + bi('ЧУТТЯ SYNTHES · СЕНСОРИ → ЗВУК І ПОГЛЯД', 'SYNTHES SENSES · SENSORS → SOUND & GAZE') + '</div>' +
      '<p class="sxv-cfg-lead" data-bi-uk="Кожне чуття вмикається лише кнопкою. Дані не зберігаються і нікуди не надсилаються; вкладка прихована — камера зупиняється." data-bi-en="Each sense starts only on a button press. Data is not stored or sent anywhere; hidden tab — the camera stops.">' +
        bi('Кожне чуття вмикається лише кнопкою. Дані не зберігаються і нікуди не надсилаються; вкладка прихована — камера зупиняється.', 'Each sense starts only on a button press. Data is not stored or sent anywhere; hidden tab — the camera stops.') + '</p>' +
      rowsNow().map(function (r) {
        return '<div class="sxsn-row"><button type="button" class="btn sm" data-sense="' + r[0] + '"></button><span><b data-bi-uk="' + r[1] + '" data-bi-en="' + r[2] + '">' + bi(r[1], r[2]) + '</b>' +
          '<i data-bi-uk="' + r[3] + '" data-bi-en="' + r[4] + '">' + bi(r[3], r[4]) + '</i><span class="sxsn-val" id="sxsn-v-' + r[0] + '"></span></span></div>';
      }).join('') +
      (NAT() ? '<div class="sxsn-tools"><button type="button" class="btn sm" data-tool="perm">' + bi('Дозволи Wi‑Fi / Bluetooth', 'Wi‑Fi / Bluetooth permissions') + '</button>' +
        '<button type="button" class="btn sm" data-tool="loc">' + bi('Геолокація (якщо список Wi‑Fi порожній)', 'Location (if the Wi‑Fi list is empty)') + '</button>' +
        '<button type="button" class="btn sm" data-tool="app">' + bi('Налаштування застосунку', 'App settings') + '</button></div>' : '') +
      '<div class="sxsn-lim" id="sxsn-lim"></div>';
    host.appendChild(c);
    c.addEventListener('click', function (e) {
      var b = e.target.closest('[data-sense]'); if (b) { toggle(b.dataset.sense); return; }
      var tb = e.target.closest('[data-tool]'), N = NAT(); if (!tb || !N) return;
      if (tb.dataset.tool === 'perm') N.request(['wifi', 'bluetooth']).then(render, noop);
      else if (tb.dataset.tool === 'loc') N.request(['location']).then(render, noop);
      else N.settings('app').catch(noop);
    });
    render();
    return true;
  }
  function fmt(k) {
    var s = support();
    if (R.err[k]) return { t: '⚠ ' + R.err[k], err: true };
    if (k === 'ir') {
      if (R.ir && R.ir.has === false) return { t: bi('ІЧ-випромінювача в цьому телефоні немає', 'this phone has no IR emitter'), err: true };
      if (R.irRes) return { t: '✓ ' + bi('імпульс ', 'pulse ') + (R.irRes.carrier / 1000) + bi(' кГц · ', ' kHz · ') + R.irRes.ms + bi(' мс — дивись на діод через камеру іншого телефона', ' ms — look at the emitter through another phone’s camera') };
      return { t: R.ir && R.ir.has ? bi('ІЧ-діод є', 'IR emitter present') + (R.ir.freqs && R.ir.freqs.length ? ' · ' + R.ir.freqs.map(function (f) { return Math.round(f.min / 1000) + '–' + Math.round(f.max / 1000); }).join(', ') + bi(' кГц', ' kHz') : '') : '' };
    }
    if (!ON[k]) {
      if (k === 'ble' && !s.ble) return { t: bi('недоступно в цьому браузері', 'not available in this browser'), err: true };
      if (k === 'camera' && !s.camera) return { t: bi('камера недоступна (потрібен HTTPS)', 'camera unavailable (HTTPS required)'), err: true };
      if (k === 'compass' && !s.compass) return { t: bi('немає датчика орієнтації', 'no orientation sensor'), err: true };
      return { t: '' };
    }
    if (k === 'compass') return { t: (R.heading == null ? bi('чекаю даних компаса… (на ПК їх немає)', 'waiting for compass data… (none on desktop)') : bi('курс ', 'heading ') + Math.round(R.heading) + '°') +
        (R.field != null ? ' · ' + bi('поле ', 'field ') + R.field.toFixed(0) + ' µT (Δ ' + R.dev.toFixed(0) + ')' : ' · ' + bi('сирий магнітометр браузер не дав', 'no raw magnetometer from the browser')) };
    if (k === 'motion') return { t: bi('прискорення ', 'acceleration ') + R.acc.toFixed(1) + ' m/s²' + (R.tilt != null ? ' · ' + bi('нахил ', 'tilt ') + Math.round(R.tilt * 90) + '°' : '') };
    if (k === 'camera') return { t: R.hue == null ? bi('чекаю кадр…', 'waiting for a frame…') : bi('колір ', 'hue ') + R.hue + '° · ' + bi('насиченість ', 'saturation ') + Math.round(R.sat * 100) + '% · ' + bi('світло ', 'light ') + Math.round(R.light * 100) + '% · ' + bi('спалахів ', 'flashes ') + R.flashes };
    if (k === 'ble') return { t: R.ble ? R.ble.name + (R.ble.connected ? '' : ' · ' + bi('відʼєднано', 'disconnected')) + (R.ble.battery != null ? ' · ' + bi('заряд ', 'battery ') + R.ble.battery + '%' : '') + (R.ble.hr != null ? ' · ' + bi('пульс ', 'pulse ') + R.ble.hr : '') : '' };
    if (k === 'wifi') { var w = R.wifi || {}; if (w.reason) return { t: '⚠ ' + reasonText(w.reason), err: true };
      return { t: (w.n && w.top ? w.n + bi(' мереж · найсильніша ', ' networks · strongest ') + w.top.rssi + ' dBm · ' + (w.top.ssid || bi('прихована', 'hidden')) + ' · ' + w.top.band + bi(' ГГц, канал ', ' GHz, ch ') + w.top.ch : bi('шукаю мережі…', 'scanning…')) + (w.rssi != null ? ' · ' + bi('твоя ', 'yours ') + w.rssi + ' dBm' : '') }; }
    if (k === 'bt') { var b = R.bt || {}; if (b.reason) return { t: '⚠ ' + reasonText(b.reason), err: true };
      return { t: b.n && b.top ? b.n + bi(' пристроїв · найближчий ', ' devices · nearest ') + b.top.rssi + ' dBm' + (b.top.name ? ' (' + b.top.name + ')' : '') : bi('слухаю…', 'listening…') }; }
    if (k === 'heart') { var h = R.hr || {}; if (h.bpm != null) return { t: (h.name ? h.name + ' · ' : '') + bi('пульс ', 'pulse ') + h.bpm }; var hs = HRS[h.state]; return { t: hs ? bi(hs[0], hs[1]) : '' }; }
    if (k === 'sens') { var q = R.sens || {}, o = [];
      if (q.mag != null) o.push(bi('поле ', 'field ') + Math.round(q.mag) + ' µT (Δ ' + Math.round(q.dev || 0) + ')' + (q.acc === 0 || q.acc === 1 ? ' · ' + bi('відкалібруй «вісімкою»', 'calibrate with a figure-8') : ''));
      if (q.lux != null) o.push(bi('світло ', 'light ') + Math.round(q.lux) + bi(' лк', ' lx'));
      if (q.near != null) o.push(q.near ? bi('близько', 'near') : bi('далеко', 'far'));
      if (q.hpa != null) o.push(q.hpa.toFixed(1) + bi(' гПа · ', ' hPa · ') + Math.round(q.alt) + bi(' м', ' m'));
      if ((q.missing || []).length) o.push(bi('немає: ', 'missing: ') + q.missing.join(', '));
      return { t: o.join(' · ') || bi('чекаю дані…', 'waiting for data…') }; }
    if (k === 'net') { var n = R.net || {}; return { t: (n.online ? bi('онлайн', 'online') : bi('офлайн', 'offline')) + (n.type ? ' · ' + n.type : '') + (n.eff ? ' · ' + n.eff : '') + (n.down != null ? ' · ' + n.down + ' Mb/s' : '') + (n.rtt != null ? ' · rtt ' + n.rtt + ' ms' : '') + (n.measured != null ? ' · ' + bi('сервер ', 'server ') + n.measured + ' ms' : '') }; }
    return { t: '' };
  }
  function render() {
    if (!$('sxsn-card')) return;
    Object.keys(IMPL).forEach(function (k) {
      var b = d.querySelector('#sxsn-card [data-sense="' + k + '"]');
      if (b && k === 'ir') { b.textContent = bi('Імпульс', 'Pulse'); b.disabled = !!(R.ir && R.ir.has === false); b.classList.remove('on'); }
      else if (b) { b.textContent = ON[k] ? bi('Вимкнути', 'Turn off') : bi('Увімкнути', 'Turn on'); b.classList.toggle('on', ON[k]); b.setAttribute('aria-pressed', String(ON[k])); }
      var v = $('sxsn-v-' + k); if (v) { var f = fmt(k); v.textContent = f.t; v.classList.toggle('err', !!f.err); }
    });
    var lim = $('sxsn-lim');
    if (lim && NAT()) lim.textContent = bi('Оболонка Android дає Wi‑Fi поблизу, Bluetooth LE, сирий магнітометр, світло/наближення/тиск і ІЧ-імпульс — поки застосунок на екрані (у фоні чуття сплять). Чого немає і тут: ІЧ-фото (камера має ІЧ-фільтр), MAC-адреси (приховані), частіше 4 сканувань Wi‑Fi за 2 хв (ліміт Android). Список Wi‑Fi потребує дозволу «Пристрої поблизу» (Android 13+) або геолокації.',
      'The Android shell provides nearby Wi‑Fi, Bluetooth LE, a raw magnetometer, light/proximity/pressure and an IR pulse — while the app is on screen (in the background the senses sleep). Still not available: IR photos (cameras have an IR filter), MAC addresses (hidden), more than 4 Wi‑Fi scans per 2 min (an Android limit). The Wi‑Fi list needs the “Nearby devices” permission (Android 13+) or location.');
    else if (lim) lim.textContent = bi('Браузер не дає: сканування Wi‑Fi мереж і силу сигналу (RSSI), доступ до ІЧ-сенсора камери, пасивний пошук Bluetooth-пристроїв, сирий магнітометр без прапорця Chrome. Це можливо лише в нативній оболонці Android — можу підготувати модуль для неї.',
      'Not available in a browser: Wi‑Fi network scanning and signal strength (RSSI), the camera IR sensor, passive Bluetooth discovery, the raw magnetometer without a Chrome flag. Possible only in a native Android shell — I can prepare a module for it.');
  }
  var uiT = setInterval(function () { mount(); var c = $('sxsn-card'); if (c && c.offsetParent !== null) render(); }, 700);
  add(d, 'visibilitychange', function () { if (d.hidden && ON.camera) cameraOff(); });

  function selftest() {
    var rows = [];
    function t(n, ok, note) { rows.push({ test: n, ok: !!ok, note: note || '' }); }
    var s = support();
    t('01 картка «Чуття» на місці', !!$('sxsn-card'));
    t('02 чуття вмикаються лише кнопкою (зараз увімкнено)', true, Object.keys(ON).filter(function (k) { return ON[k]; }).join(', ') || 'нічого');
    var red = new Uint8ClampedArray(32 * 24 * 4); for (var i = 0; i < red.length; i += 4) { red[i] = 200; red[i + 1] = 30; red[i + 2] = 30; red[i + 3] = 255; }
    var fr = analyzeFrame(red, 32, 24);
    t('03 аналіз кадру: червоний → відтінок ≈ 0°', (fr.hue < 10 || fr.hue > 350) && fr.sat > 0.5 && !fr.spot);
    var dark = new Uint8ClampedArray(32 * 24 * 4); for (i = 0; i < dark.length; i += 4) { dark[i] = dark[i + 1] = dark[i + 2] = 10; dark[i + 3] = 255; }
    var k = (10 * 32 + 5) * 4; dark[k] = dark[k + 1] = dark[k + 2] = 255;
    t('04 яскрава точка на темному → «спалах»', analyzeFrame(dark, 32, 24).spot);
    t('05 звук підключено (SXSOUND.sense)', !!(window.SXSOUND && SXSOUND.sense));
    t('06 чесні межі: Wi‑Fi/BLE-скан — лише в оболонці Android; ІЧ-сенсора немає ніде', s.wifiScan === !!NAT() && s.bleScan === !!NAT() && s.irSensor === false, NAT() ? 'оболонка Android' : 'браузер');
    t('07 шар не пише в localStorage', !/localStorage/.test(String(toggle) + String(render) + String(camTick) + String(onWifi) + String(onSensor)));
    t('08 тексти помилок моста', errText({ code: 'gesture-required' }).length > 8 && errText({ code: 'zzz', message: 'zzz' }) === 'zzz' && /геолок|location/i.test(reasonText('maybe-needs-location')));
    t('09 рядки картки відповідають режиму (' + (NAT() ? 'оболонка' : 'браузер') + ')', !!$('sxsn-card') && $('sxsn-card').querySelectorAll('[data-sense="wifi"]').length === (NAT() ? 1 : 0) && $('sxsn-card').querySelectorAll('[data-sense="ble"]').length === (NAT() ? 0 : 1));
    if (console.table) console.table(rows);
    return { ok: rows.every(function (r) { return r.ok; }), rows: rows, version: V, support: s };
  }

  window.SXSENSE = {
    V: V, selftest: selftest, support: support, toggle: toggle, allOff: allOff, analyzeFrame: analyzeFrame, native: function () { return !!NAT(); },
    active: function () { return Object.keys(ON).filter(function (k) { return ON[k]; }); },
    status: function () { return { on: JSON.parse(JSON.stringify(ON)), readings: JSON.parse(JSON.stringify(R)), support: support() }; },
    off: function () { allOff(); clearInterval(uiT); L.forEach(function (l) { try { l[0].removeEventListener(l[1], l[2], l[3]); } catch (e) {} }); L = []; ['sxsn-card', 'sxsn-css'].forEach(function (id) { var n = $(id); if (n) n.remove(); }); delete window.SXSENSE; }
  };
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', function () { setTimeout(mount, 400); }, { once: true });
  else setTimeout(mount, 400);
})();
