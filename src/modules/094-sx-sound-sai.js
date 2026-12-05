
/* ═══════════════════════════════════════════════════════════════════════════
   SYNTHES COR · ЗВУК 1.2 «SAI» — адаптивное звуковое сопровождение субъекта
   Unvirtuall · 0.0.7-patch10. Аддитивный слой поверх SXORB 2.6.0 «глаза» и SXAVATAR 1.0.

   ЧТО ДЕЛАЕТ
     Музыка синтезируется прямо в браузере (Web Audio): без аудиофайлов, без сети.
       104 BPM по умолчанию (84–120, ползунок) · 4/4 · цикл 16 тактов · Dm9 → Bbmaj9 → Fadd9 → C6/9
       ПЭД       тёплый, 4 голоса × 3 генератора, медленное «дыхание» фильтра, длинный ревербер 5 с
       МЕРЦАНИЕ  тихие обертоны аккорда в ревербе
       МОТИВ     стеклянный FM-плак на октаву выше (A5–D7), пинг-понг эхо
       АРПЕДЖИО  космические восьмые в регистре D5–A6 (режимы «Потік» и «Повний мікс»)
       ГРУВ      бочка со «стуком» (слышна и в телефоне), снэйр с длинным хвостом, хэты, шейкер, райзеры
       БАС       медленный: 2 длинные ноты на такт, глубже и тише прежнего (только «Повний мікс»)
     Микс меняется только по реальным состояниям рантайма:
       готов / думает (window.isTyping) / слушает (SXVoice.REC) / говорит (speechSynthesis — −12 дБ, 6–24)
       успех / ошибка (sintez:exchange|error, SXEVT) / эхолот (SXECHO) / движение аватара (SXAVATAR, указатель)
     ГОЛОС ПОЛЁТА: пока сферу тащат пальцем или она летит сама — непрерывный тон «терменвокс в ладу»:
       высота по вертикали (D-минорная пентатоника), панорама по горизонтали, громкость и яркость по скорости.
     ЭХОЛОКАЦИЯ ЭКРАНА (симуляция): в полёте сфера шлёт пинг, отражения от краёв экрана возвращаются
       с задержкой по расстоянию и с нужной стороны. Подбор/приземление — звук и вибровідгук (Android).
     ECHOLAB (реальный сонар): результат измерения озвучивается — ближе препятствие → выше и раньше тон.
       В ближнем ультразвуке музыка НЕ глушится, а уходит ниже 9 кГц; в слышимом диапазоне — тишина на время пингов.
     ЧУТТЯ (слой SXSENSE): компас, магнитное поле, тряска, наклон, цвет и свет камеры, ИК-вспышки, пульс BLE,
       сеть → SXSOUND.sense(вид, значение): окраска пэда, короткие сигналы, сердцебиение.
     patch10 · чувства Android-оболочки (SXNATIVE; в обычном браузере их нет):
       wifi    «звёздное небо»: сильнейшие точки доступа — созвездие колокольчиков (сильнее → выше, ярче, дольше;
               2,4 / 5 / 6 ГГц → тёплый / стеклянный / искристый тембр; панорама по хэшу сети)
       rssi    локатор: тик своей сети, как металлоискатель — ближе к роутеру → чаще, выше, громче
       ble     радар Bluetooth: луч проходит слева направо, каждое устройство звякает (ближе → выше и громче)
       baro    барометр: подъём/спуск на 0,8 м за 4 с → восходящий/нисходящий глиссандо (лестница, лифт)
       prox    датчик приближения: ладонь над экраном — мягкий низкий «тук-тук», убрал — обратный
   НАСТРОЙКИ  System → «Голос і аватар» → «ЗВУК SYNTHES COR»; кнопка-динамик слева в шапке
              (касание — вкл/выкл, удержание — настройки). localStorage 'sx.sound.v1' (pv 2).
   ЧЕГО НЕ ДЕЛАЕТ
     Не трогает sendMsg, LLMHub, MEM7, SX_ID, микрофон и TTS — только читает их состояние.
     Не загружает файлов, не ходит в сеть, не играет пинг эхолота как фон.
   Диагностика: SXSOUND.selftest() · SXSOUND.status() · SXSOUND.renderTest() · SXSOUND.demo('flight'|'echo'|…)
   Офлайн-рендер: SXSOUND.render({ seconds, bpm, mode, timeline, sfx, flightPath, echoes }) → AudioBuffer
   Откат: SXSOUND.off() или удалить этот <script>.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.SXSOUND) return;

  var V = '1.2.0';
  var d = document, root = d.documentElement;
  var AC = window.AudioContext || window.webkitAudioContext || null;
  var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext || null;
  var KEY = 'sx.sound.v1';

  function $(id) { return d.getElementById(id); }
  function bi(u, e) { try { return window.SXCanon ? SXCanon.bi(u, e) : u; } catch (x) { return u; } }
  function clamp(v, a, b) { v = +v; if (v !== v) v = a; return v < a ? a : v > b ? b : v; }
  function dbg(db) { return Math.pow(10, db / 20); }
  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0; var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ═══ МУЗЫКА ═════════════════════════════════════════════════════════════ */
  var BPM0 = 104, BLOCK = 64, LOOP = 256;
  /* MIDI: D2 38 · Bb1 34 · F2 41 · C2 36 | E3 52 F3 53 A3 57 C4 60 D4 62 E4 64 G4 67 | A5 81 … D7 98 */
  var CH = [
    { n: 'Dm9',    b: 38, pad: [53, 57, 60, 64], sh: [69, 76, 72], mo: [81, 84, 86, 88, 89, 93], ar: [74, 77, 81, 84, 88, 93] },
    { n: 'Bbmaj9', b: 34, pad: [53, 57, 60, 62], sh: [74, 81, 77], mo: [81, 84, 86, 89, 93, 96], ar: [70, 74, 77, 81, 84, 86] },
    { n: 'Fadd9',  b: 41, pad: [53, 57, 60, 67], sh: [72, 79, 81], mo: [81, 84, 89, 91, 93, 96], ar: [77, 79, 81, 84, 89, 91] },
    { n: 'C6/9',   b: 36, pad: [52, 57, 62, 67], sh: [74, 81, 76], mo: [81, 86, 88, 91, 93, 98], ar: [72, 74, 76, 79, 81, 86] }
  ];
  var SCALE = [62, 65, 67, 69, 72, 74, 77, 79, 81, 84, 86];   /* D-минорная пентатоника D4…D6 — голос полёта */
  /* калибровка шин (линейно, при уровне сцены 1) — подобрана по измерению офлайн-рендера */
  var K = { pad: 0.165, shim: 0.06, plk: 0.5, arp: 0.42, grv: 0.376, bass: 0.09, verb: 0.9, sfx: 0.9 };
  var LOOK = 0.9;                                    /* сек: насколько вперёд планируем ноты */

  function makeWave(ctx) {                           /* мягче пилы: гармоники 1/n^1.25, чётные тише */
    var N = 40, re = new Float32Array(N), im = new Float32Array(N);
    for (var n = 1; n < N; n++) im[n] = Math.pow(n, -1.25) * (n % 2 ? 1 : 0.72) * Math.exp(-n / 26);
    return ctx.createPeriodicWave(re, im);
  }
  function makeNoise(ctx, r) {
    var n = Math.floor(ctx.sampleRate * 2), b = ctx.createBuffer(1, n, ctx.sampleRate), x = b.getChannelData(0);
    for (var i = 0; i < n; i++) x[i] = r() * 2 - 1;
    return b;
  }
  function makeIR(ctx, sec, r) {                     /* ревербератор: затухающий шум, хвост темнеет */
    var sr = ctx.sampleRate, n = Math.floor(sr * sec), b = ctx.createBuffer(2, n, sr), pre = Math.floor(sr * 0.022);
    for (var ch = 0; ch < 2; ch++) {
      var x = b.getChannelData(ch), y = 0, e2 = 0, i;
      for (i = pre; i < n; i++) {
        var p = (i - pre) / (n - pre);
        y += (0.6 - 0.48 * p) * ((r() * 2 - 1) - y);
        x[i] = y * Math.exp(-6.9 * p);
      }
      var er = [0.011, 0.019, 0.029, 0.037, 0.053, 0.071];
      for (var j = 0; j < er.length; j++) {
        var k = pre + Math.floor(sr * (er[j] + ch * 0.0037));
        if (k < n) x[k] += (0.45 - j * 0.06) * (j % 2 ? -1 : 1);
      }
      for (i = 0; i < n; i++) e2 += x[i] * x[i];
      var s = 1 / Math.sqrt(e2 || 1);
      for (i = 0; i < n; i++) x[i] *= s;
    }
    return b;
  }
  /* позиция на экране → параметры голоса полёта (общая формула для живого звука и офлайн-рендера) */
  function flightParams(xn, yn, speed, dragging) {
    var i = Math.round((1 - clamp(yn, 0, 1)) * (SCALE.length - 1)), v = clamp(speed / 1.2, 0, 1);
    return { f: mtof(SCALE[i]), note: SCALE[i], pan: clamp((xn - 0.5) * 1.5, -0.75, 0.75),
             level: (dragging ? 0.07 : 0.05) + 0.11 * v, bright: 900 + 2800 * v };
  }

  /* ═══ ДВИЖОК (один и тот же для живого звука и офлайн-рендера) ═══════════ */
  /* ── чуття телефона (patch10): Wi‑Fi «зоряне небо», радар Bluetooth, локатор сигналу ── */
  function rssiQ(r) { return clamp((+r + 95) / 60, 0, 1); }                      /* −95 дБм → 0, −35 дБм → 1 */
  function hashPan(id) {                                                            /* FNV-1a + перемешивание: близкие id не слипаются у одного края */
    var h = 2166136261, q = String(id == null ? '' : id);
    for (var i = 0; i < q.length; i++) { h ^= q.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; h ^= h >>> 13; h = Math.imul(h, 3266489917) >>> 0; h ^= h >>> 16;
    return (((h >>> 0) % 1000) / 1000 - 0.5) * 1.6;
  }
  function rssiParams(r) { var q = rssiQ(r); return { q: q, iv: 2.6 - 2.15 * q, note: SCALE[Math.round(q * (SCALE.length - 1))], g: 0.03 + 0.05 * q }; }

  function Engine(ctx, seed, bpm) {
    var E = this;
    E.ctx = ctx; E.seed = seed >>> 0; E.r = rng(E.seed); E.reseed();
    E.k = 0; E.t0 = 0; E.started = false; E.padEnd = 0; E.shEnd = 0; E.notes = 0; E.lastIdx = 2; E.phrase = null;
    E.arpI = 0; E.cur = null; E.loopSeed = false; E.tg = {}; E.fl = null; E.hueIdx = null;
    E.bpm = clamp(bpm || BPM0, 70, 140); E.beat = 60 / E.bpm; E.s16 = E.beat / 4;
    E.live = { pad: false, shim: false, plk: false, arp: false, grv: false, bass: false, kick: 0, snare: 0,
               clap: false, riser: false, pump: false, dens: 0.35 };

    function G(v) { var n = ctx.createGain(); n.gain.value = v == null ? 1 : v; return n; }
    function F(type, f, q) { var n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q == null ? 0.707 : q; return n; }
    function Pn(p) { if (ctx.createStereoPanner) { var n = ctx.createStereoPanner(); n.pan.value = clamp(p, -1, 1); return n; } return G(1); }
    E.G = G; E.F = F; E.Pn = Pn;

    /* мастер: громкость → моно (по желанию) → защитный лимитер */
    E.master = G(0); E.mono = G(1);
    E.mono.channelCount = 2; E.mono.channelCountMode = 'explicit'; E.mono.channelInterpretation = 'speakers';
    E.lim = ctx.createDynamicsCompressor();
    E.lim.threshold.value = -3; E.lim.knee.value = 1; E.lim.ratio.value = 20; E.lim.attack.value = 0.002; E.lim.release.value = 0.18;
    E.master.connect(E.mono); E.mono.connect(E.lim); E.lim.connect(ctx.destination);

    /* музыка: слои → pump (сайдчейн) → tone (спектральное приглушение) → musicOut */
    E.musicOut = G(0); E.tone = F('lowpass', 18000, 0.5); E.pump = G(1);
    E.pump.connect(E.tone); E.tone.connect(E.musicOut); E.musicOut.connect(E.master);

    E.verbIn = G(1); E.verbHP = F('highpass', 180, 0.5); E.verb = ctx.createConvolver(); E.verb.normalize = false;
    E.verb.buffer = makeIR(ctx, 5.0, E.r); E.verbRet = G(K.verb);
    E.verbIn.connect(E.verbHP); E.verbHP.connect(E.verb); E.verb.connect(E.verbRet); E.verbRet.connect(E.tone);

    E.padIn = G(1); E.trem = G(1); E.padF = F('lowpass', 1500, 0.6); E.padF2 = F('lowpass', 1700, 0.5);
    E.padBus = G(0); E.padSend = G(0.5);
    E.padIn.connect(E.trem); E.trem.connect(E.padF); E.padF.connect(E.padF2); E.padF2.connect(E.padBus);
    E.padBus.connect(E.pump); E.padBus.connect(E.padSend); E.padSend.connect(E.verbIn);
    var LS = E.loopSec();                                     /* LFO делают целое число циклов за петлю */
    E.lfoA = ctx.createOscillator(); E.lfoA.frequency.value = 2 / LS; E.lfoAg = G(0.07);
    E.lfoB = ctx.createOscillator(); E.lfoB.frequency.value = 1 / LS; E.lfoBg = G(380);
    E.lfoA.connect(E.lfoAg); E.lfoAg.connect(E.trem.gain);
    E.lfoB.connect(E.lfoBg); E.lfoBg.connect(E.padF.frequency); E.lfoBg.connect(E.padF2.frequency);
    E.lfoA.start(0); E.lfoB.start(0);

    E.shimBus = G(0); E.shimSend = G(1);
    E.shimBus.connect(E.pump); E.shimBus.connect(E.shimSend); E.shimSend.connect(E.verbIn);

    E.plkBus = G(0); E.plkSend = G(0.45); E.plkDel = G(0.5);
    E.plkBus.connect(E.tone); E.plkBus.connect(E.plkSend); E.plkSend.connect(E.verbIn); E.plkBus.connect(E.plkDel);
    var dt = E.beat * 0.75;                                   /* пунктирная восьмая, пинг-понг */
    E.dL = ctx.createDelay(2.5); E.dL.delayTime.value = dt; E.dR = ctx.createDelay(2.5); E.dR.delayTime.value = dt;
    E.dHP = F('highpass', 320, 0.5); E.dLP = F('lowpass', 3600, 0.5); E.dFb1 = G(0.46); E.dFb2 = G(0.46);
    E.dPL = Pn(-0.65); E.dPR = Pn(0.65); E.dRet = G(0.8);
    E.plkDel.connect(E.dL); E.dL.connect(E.dPL); E.dL.connect(E.dHP); E.dHP.connect(E.dLP); E.dLP.connect(E.dFb1); E.dFb1.connect(E.dR);
    E.dR.connect(E.dPR); E.dR.connect(E.dFb2); E.dFb2.connect(E.dL);
    E.dPL.connect(E.dRet); E.dPR.connect(E.dRet); E.dRet.connect(E.tone);

    E.arpBus = G(0); E.arpSend = G(0.55); E.arpDel = G(0.5);
    E.arpBus.connect(E.tone); E.arpBus.connect(E.arpSend); E.arpSend.connect(E.verbIn); E.arpBus.connect(E.arpDel); E.arpDel.connect(E.dL);

    E.grvBus = G(0); E.grvBus.connect(E.tone);
    E.bassBus = G(0); E.bassBus.connect(E.pump);

    /* эффекты: своя шина и маленькая «комната» на двух задержках */
    E.sfxOut = G(0); E.sfxOut.connect(E.master);
    E.sfxBus = G(1); E.sfxBus.connect(E.sfxOut);
    E.ambIn = G(0.5); E.sfxBus.connect(E.ambIn);
    E.a1 = ctx.createDelay(0.5); E.a1.delayTime.value = 0.031; E.a2 = ctx.createDelay(0.5); E.a2.delayTime.value = 0.047;
    E.aF1 = F('lowpass', 3200, 0.5); E.aF2 = F('lowpass', 2600, 0.5); E.aFb1 = G(0.7); E.aFb2 = G(0.7);
    E.aP1 = Pn(-0.5); E.aP2 = Pn(0.5); E.aRet = G(0.5);
    E.ambIn.connect(E.a1); E.ambIn.connect(E.a2);
    E.a1.connect(E.aF1); E.aF1.connect(E.aFb1); E.aFb1.connect(E.a2);
    E.a2.connect(E.aF2); E.aF2.connect(E.aFb2); E.aFb2.connect(E.a1);
    E.a1.connect(E.aP1); E.a2.connect(E.aP2); E.aP1.connect(E.aRet); E.aP2.connect(E.aRet); E.aRet.connect(E.sfxOut);

    E.wave = makeWave(ctx); E.noise = makeNoise(ctx, E.r);
  }

  /* отдельный поток случайностей на каждый слой: соло-рендер слоя не сдвигает остальные, петли повторяются точно */
  Engine.prototype.reseed = function () {
    var s = this.seed;
    this.rPad = rng(s ^ 0x1a2b3c); this.rSh = rng(s ^ 0x9e3779b9); this.rMo = rng(s ^ 0x51ed27);
    this.rGr = rng(s ^ 0x7f4a7c15); this.rFx = rng(s ^ 0x2545f491);
  };
  Engine.prototype.loopSec = function () { return Math.round(LOOP * this.s16 * this.ctx.sampleRate) / this.ctx.sampleRate; };
  Engine.prototype.setMono = function (on) { try { this.mono.channelCount = on ? 1 : 2; } catch (e) {} };
  Engine.prototype.setTempo = function (bpm, t) {           /* смена темпа на ходу: следующий шаг остаётся на своём месте */
    var E = this; bpm = clamp(bpm, 70, 140); if (Math.abs(bpm - E.bpm) < 0.01) return;
    var s16n = 60 / bpm / 4;
    if (E.started && !E.loopSeed) E.t0 = E.t0 + E.k * (E.s16 - s16n);
    E.bpm = bpm; E.beat = 60 / bpm; E.s16 = s16n;
    var LS = E.loopSec(), at = Math.max(t || 0, E.ctx.currentTime);
    try {
      E.dL.delayTime.setTargetAtTime(E.beat * 0.75, at, 0.2); E.dR.delayTime.setTargetAtTime(E.beat * 0.75, at, 0.2);
      E.lfoA.frequency.setTargetAtTime(2 / LS, at, 0.5); E.lfoB.frequency.setTargetAtTime(1 / LS, at, 0.5);
    } catch (e) {}
  };
  Engine.prototype.start = function (t) { this.t0 = t; this.k = 0; this.started = true; this.padEnd = 0; this.shEnd = 0; };
  Engine.prototype.timeOf = function (k) {                 /* в режиме петли — точно на сэмпл, каждая петля = N сэмплов */
    if (!this.loopSeed) return this.t0 + k * this.s16;
    var sr = this.ctx.sampleRate, N = Math.round(LOOP * this.s16 * sr), li = Math.floor(k / LOOP), sk = k % LOOP;
    /* +0,25 сэмпла: время события не лежит ровно на границе сэмпла, иначе ошибка округления
       то сдвигает, то не сдвигает старт на 1 сэмпл — и петли перестают совпадать */
    return (Math.round(this.t0 * sr) + li * N + Math.round(sk * this.s16 * sr) + 0.25) / sr;
  };
  Engine.prototype.gridNext = function (t, div) {           /* ближайшая доля сетки после t */
    var q = this.s16 * (div || 2), n = Math.ceil((t - this.t0) / q - 1e-6);
    return this.t0 + Math.max(0, n) * q;
  };

  /* плавная цель параметра; повторно одинаковую цель не ставим */
  Engine.prototype.set = function (name, param, v, tau, t) {
    var last = this.tg[name];
    if (last !== undefined && Math.abs(last - v) < 1e-4) return;
    this.tg[name] = v;
    try { param.setTargetAtTime(v, t, Math.max(0.005, tau)); } catch (e) { try { param.value = v; } catch (x) {} }
  };
  Engine.prototype.mix = function (o, t, p) {
    var E = this, mus = o.music * p.music;
    var M = [
      ['pad', E.padBus.gain, o.pad * K.pad], ['shim', E.shimBus.gain, o.shim * K.shim],
      ['plk', E.plkBus.gain, o.plk * K.plk], ['arp', E.arpBus.gain, o.arp * K.arp],
      ['grv', E.grvBus.gain, o.grv * K.grv], ['bass', E.bassBus.gain, o.bass * K.bass],
      ['music', E.musicOut.gain, mus], ['sfx', E.sfxOut.gain, o.sfx * p.sfx * K.sfx], ['master', E.master.gain, o.master * p.master]
    ];
    for (var i = 0; i < M.length; i++) {
      var prev = E.tg[M[i][0]] === undefined ? 0 : E.tg[M[i][0]];
      E.set(M[i][0], M[i][1], M[i][2], M[i][2] >= prev ? o.fadeIn : o.fadeOut, t);
    }
    var hz = clamp(o.padHz, 500, 6000);
    E.set('padHz', E.padF.frequency, hz, 0.9, t); E.set('padHz2', E.padF2.frequency, hz * 1.15, 0.9, t);
    var tprev = E.tg.tone === undefined ? 18000 : E.tg.tone;
    E.set('tone', E.tone.frequency, o.tone, o.tone < tprev ? Math.min(0.08, o.fadeOut) : 0.35, t);
    var audible = o.master > 0 && mus > 0.0005;
    E.live = { pad: audible && o.pad > 0.001, shim: audible && o.shim > 0.001, plk: audible && o.plk > 0.001,
               arp: audible && o.arp > 0.001, grv: audible && o.grv > 0.001, bass: audible && o.bass > 0.001,
               kick: o.kick, snare: o.snare, clap: !!o.clap, riser: !!o.riser, pump: !!o.pump, dens: o.dens };
  };

  /* планировщик: все ноты с временем < until; пропущенные из-за подвисания шаги не догоняем */
  Engine.prototype.run = function (until) {
    if (!this.started) return;
    var guard = 0;
    while (guard++ < 512) {
      var t = this.timeOf(this.k);
      if (t >= until) break;
      if (t >= this.ctx.currentTime - 0.03) this.step(this.k, t);
      this.k++;
    }
  };
  Engine.prototype.step = function (k, t) {
    var E = this, L = E.live, S = E.s16, il = k % LOOP, ci = Math.floor(il / BLOCK), sc = il % BLOCK, ib = k % 16, bar = k >> 4;
    if (il === 0 && E.loopSeed) { E.reseed(); E.lastIdx = 2; E.phrase = null; E.arpI = 0; }
    if (L.pad && (sc === 0 || t >= E.padEnd - 1e-3)) {
      var rem = (BLOCK - sc) * S, pre = sc === 0 ? 0.35 : 0;
      E.chord(ci, t - pre, rem + pre); E.padEnd = t + rem;
    }
    if (L.shim && (sc === 0 || t >= E.shEnd - 1e-3)) { E.shimmer(ci, t, sc); E.shEnd = t + (BLOCK - sc) * S; }
    if (L.plk) E.motif(ci, sc, t);
    if (L.arp && ib % 2 === 0) E.arp(ci, k, t);
    if (L.grv) {
      var sw = (ib % 2 === 1) ? S * 0.1 : 0;
      if (ib % 4 === 0 && L.kick > 0 && (L.kick >= 1 || ib % 8 === 0)) E.kick(t, L.kick >= 1 ? 1 : 0.8, L.pump);
      if (ib % 4 === 2) E.hat(t, 0.9);
      if (ib === 14 && bar % 2 === 1) E.ohat(t, 0.8);
      E.shaker(t + sw, ib % 4 === 2 ? 0.85 : (ib % 2 ? 0.32 : 0.5));
      if (L.snare && (ib === 12 || (L.snare > 1 && ib === 4))) E.snare(t, ib === 12 ? 0.95 : 0.85, ib === 12 && bar % 4 === 3);
      if (L.clap && (ib === 4 || ib === 12)) E.clap(t, 0.5);
      if (L.riser && sc === 48) E.riser(t, 16 * S);
    }
    if (L.bass) {                                            /* медленный бас: «раз» (6/16) и «и» третьей доли (5/16) */
      if (ib === 0) E.bass(CH[ci].b, t, S * 6, 0.85);
      else if (ib === 10) E.bass(CH[ci].b + (bar % 2 ? 7 : 0), t, S * 5, 0.7);
    }
  };

  Engine.prototype.chord = function (ci, t, dur) {
    /* три генератора на голос (−d, 0, +d): центр держит тон, края дают объём; биения медленные и неглубокие */
    var E = this, ctx = E.ctx, c = CH[ci], t0 = Math.max(t, ctx.currentTime);
    if (E.cur && E.cur.rel > t0 + 0.05) { try { E.cur.env.gain.setTargetAtTime(0, t0, 0.9); } catch (e) {} E.cur.rel = t0; }
    var env = E.G(0), pl = E.Pn(-0.45), pc = E.Pn(0), pr = E.Pn(0.45), W = [0.78, 0.86, 0.9, 0.8], last = null, side = [pl, pc, pr];
    env.gain.setValueAtTime(0, t0); env.gain.setTargetAtTime(1, t0, 0.75); env.gain.setTargetAtTime(0, t0 + dur, 0.9);
    pl.connect(env); pc.connect(env); pr.connect(env); env.connect(E.padIn);
    var end = t0 + dur + 4.2;
    for (var i = 0; i < c.pad.length; i++) {
      for (var s = -1; s <= 1; s++) {
        var o = ctx.createOscillator(); o.setPeriodicWave(E.wave);
        o.frequency.value = mtof(c.pad[i]); o.detune.value = s * (3.2 + i * 0.5) + (E.rPad() - 0.5) * 1.2;
        var vg = E.G(W[i] * (s === 0 ? 0.42 : 0.3)); o.connect(vg); vg.connect(side[s + 1]);
        o.start(t0); o.stop(end); last = o; E.notes++;
      }
    }
    E.cur = { env: env, rel: t0 + dur };
    if (last) last.onended = function () { try { env.disconnect(); pl.disconnect(); pc.disconnect(); pr.disconnect(); } catch (e) {} };
  };
  Engine.prototype.shimNote = function (m, t, len, pan) {
    var E = this, ctx = E.ctx, f = mtof(m);
    var o1 = ctx.createOscillator(); o1.type = 'sine'; o1.frequency.value = f;
    var o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = f * 2; o2.detune.value = 3;
    var g2 = E.G(0.1), env = E.G(0), p = E.Pn(pan);
    env.gain.setValueAtTime(0, t); env.gain.setTargetAtTime(1, t, 0.9); env.gain.setTargetAtTime(0, t + len, 1.1);
    o1.connect(env); o2.connect(g2); g2.connect(env); env.connect(p); p.connect(E.shimBus);
    var end = t + len + 5.5; o1.start(t); o2.start(t); o1.stop(end); o2.stop(end);
    o1.onended = function () { try { env.disconnect(); p.disconnect(); g2.disconnect(); } catch (e) {} };
    E.notes++;
  };
  Engine.prototype.shimmer = function (ci, t, sc) {
    var E = this, c = CH[ci], r = E.rSh, two = 32 * E.s16, ra = r(), rb = r();
    var ia = E.hueIdx != null ? E.hueIdx % c.sh.length : Math.floor(ra * c.sh.length);   /* цвет камеры может выбирать обертон */
    var a = c.sh[ia], b = c.sh[Math.floor(rb * c.sh.length)];
    if (b === a) b = c.sh[(c.sh.indexOf(a) + 1) % c.sh.length];
    if (sc < 32) { E.shimNote(a, t, two * 0.7, -0.55); E.shimNote(b, t + (32 - sc) * E.s16, two * 0.7, 0.55); }
    else E.shimNote(b, t, two * 0.6, 0.55);
  };
  Engine.prototype.pluck = function (m, t, vel, pan) {
    var E = this, ctx = E.ctx, f = mtof(m);
    var car = ctx.createOscillator(); car.type = 'sine'; car.frequency.value = f;
    var mod = ctx.createOscillator(); mod.type = 'sine'; mod.frequency.value = f * 3.5;
    var mg = E.G(0); mg.gain.setValueAtTime(f * 2.4 * vel, t); mg.gain.setTargetAtTime(0, t + 0.002, 0.06);
    mod.connect(mg); mg.connect(car.frequency);
    var body = ctx.createOscillator(); body.type = 'triangle'; body.frequency.value = f;
    var bg = E.G(0.3), env = E.G(0), p = E.Pn(pan);
    env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(vel, t + 0.004); env.gain.setTargetAtTime(0, t + 0.004, 0.3);
    car.connect(env); body.connect(bg); bg.connect(env); env.connect(p); p.connect(E.plkBus);
    var end = t + 2.4; car.start(t); mod.start(t); body.start(t); car.stop(end); mod.stop(end); body.stop(end);
    car.onended = function () { try { env.disconnect(); p.disconnect(); mg.disconnect(); bg.disconnect(); } catch (e) {} };
    E.notes++;
  };
  Engine.prototype.phraseFor = function (ci) {             /* фраза на 2 такта: ритм-ячейка + блуждание по тонам аккорда */
    var E = this, r = E.rMo, dens = E.live.dens;
    var pats = [[0, 6, 10, 22], [0, 3, 10, 16, 26], [2, 6, 12, 22, 28], [0, 10, 14, 20]];
    var pat = pats[Math.floor(r() * pats.length)].slice();
    if (dens > 0.7 && r() < 0.6) pat.push(30);
    if (dens < 0.4) pat = pat.filter(function (s, i) { return i % 2 === 0; });
    var idx = E.lastIdx, out = {}, moves = [-2, -1, 1, 2, 1, -1];
    for (var j = 0; j < pat.length; j++) {
      idx = clamp(idx + moves[Math.floor(r() * moves.length)], 0, 5);
      out[pat[j]] = { i: idx, v: 0.55 + r() * 0.35, p: j % 2 ? 0.3 : -0.3 };
    }
    E.lastIdx = idx;
    return out;
  };
  Engine.prototype.motif = function (ci, sc, t) {
    var E = this, ph = sc % 32;
    if (ph === 0 || !E.phrase) E.phrase = E.phraseFor(ci);
    var ev = E.phrase[ph]; if (!ev) return;
    E.pluck(CH[ci].mo[ev.i], t + (E.rMo() - 0.5) * 0.008, ev.v * 0.3, ev.p);
  };
  Engine.prototype.arpNote = function (m, t, vel, pan) {
    var E = this, ctx = E.ctx, f = mtof(m);
    var car = ctx.createOscillator(); car.type = 'sine'; car.frequency.value = f;
    var mod = ctx.createOscillator(); mod.type = 'sine'; mod.frequency.value = f * 2;
    var mg = E.G(0); mg.gain.setValueAtTime(f * 1.2 * vel, t); mg.gain.setTargetAtTime(0, t + 0.002, 0.05);
    mod.connect(mg); mg.connect(car.frequency);
    var env = E.G(0), p = E.Pn(pan);
    env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(vel, t + 0.005); env.gain.setTargetAtTime(0, t + 0.005, 0.16);
    car.connect(env); env.connect(p); p.connect(E.arpBus);
    var end = t + 1.2; car.start(t); mod.start(t); car.stop(end); mod.stop(end);
    car.onended = function () { try { env.disconnect(); p.disconnect(); mg.disconnect(); } catch (e) {} };
    E.notes++;
  };
  Engine.prototype.arp = function (ci, k, t) {             /* космическое арпеджио: вверх-вниз по тонам аккорда, восьмыми */
    var E = this, P = [0, 2, 4, 5, 3, 1, 2, 4], i = E.arpI++ % P.length, ib = k % 16;
    var vel = (ib % 4 === 0 ? 0.32 : 0.2) * (0.85 + E.rMo() * 0.3);
    E.arpNote(CH[ci].ar[P[i]], t, vel, i % 2 ? 0.45 : -0.45);
  };
  Engine.prototype.noiseHit = function (t, hp, bp, q, a, tau, vel, pan, bus, send, rr, thr) {
    var E = this, ctx = E.ctx, s = ctx.createBufferSource(); s.buffer = E.noise;
    var f1 = E.F('highpass', hp, 0.7), f2 = E.F('bandpass', bp, q), env = E.G(0), p = E.Pn(pan || 0), sg = null, tg = null;
    env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(vel, t + a); env.gain.setTargetAtTime(0, t + a, tau);
    s.connect(f1); f1.connect(f2); f2.connect(env); env.connect(p); p.connect(bus || E.grvBus);
    if (send) { sg = E.G(send); env.connect(sg); sg.connect(E.verbIn); }
    if (thr) { tg = E.G(thr); env.connect(tg); tg.connect(E.dL); }      /* «бросок» в пинг-понг эхо */
    s.start(t, (rr || E.rGr)() * 1.2, a + tau * 8 + 0.02);
    s.onended = function () { try { env.disconnect(); p.disconnect(); f1.disconnect(); f2.disconnect(); if (sg) sg.disconnect(); if (tg) tg.disconnect(); } catch (e) {} };
    E.notes++;
  };
  Engine.prototype.kick = function (t, vel, pump) {
    var E = this, ctx = E.ctx, o = ctx.createOscillator(), env = E.G(0);
    o.type = 'sine'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(52, t + 0.07);
    env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(vel, t + 0.003); env.gain.setTargetAtTime(0, t + 0.012, 0.13);
    o.connect(env); env.connect(E.grvBus); o.start(t); o.stop(t + 0.8);
    /* «стук» 190→95 Гц — чтобы бочку было слышно и в динамике телефона */
    var kn = ctx.createOscillator(), kg = E.G(0); kn.type = 'triangle';
    kn.frequency.setValueAtTime(190, t); kn.frequency.exponentialRampToValueAtTime(95, t + 0.04);
    kg.gain.setValueAtTime(0, t); kg.gain.linearRampToValueAtTime(vel * 0.35, t + 0.002); kg.gain.setTargetAtTime(0, t + 0.004, 0.03);
    kn.connect(kg); kg.connect(E.grvBus); kn.start(t); kn.stop(t + 0.3);
    o.onended = function () { try { env.disconnect(); } catch (e) {} };
    kn.onended = function () { try { kg.disconnect(); } catch (e) {} };
    E.noiseHit(t, 900, 1800, 0.9, 0.001, 0.005, 0.12 * vel, 0);
    if (pump) { var g = E.pump.gain; g.setTargetAtTime(0.74, t, 0.006); g.setTargetAtTime(1, t + 0.04, 0.085); }
    E.notes++;
  };
  Engine.prototype.hat = function (t, vel) { this.noiseHit(t, 7000, 10000, 0.6, 0.0015, 0.024, 0.34 * vel, 0.18); };
  Engine.prototype.ohat = function (t, vel) { this.noiseHit(t, 6000, 9500, 0.5, 0.002, 0.16, 0.22 * vel, 0.25, null, 0.3, null, 0.35); };
  Engine.prototype.shaker = function (t, vel) { this.noiseHit(t, 2500, 5200, 1.1, 0.004, 0.03, 0.2 * vel, -0.22); };
  Engine.prototype.clap = function (t, vel) {
    this.noiseHit(t, 700, 1400, 0.8, 0.001, 0.012, 0.45 * vel, 0.05);
    this.noiseHit(t + 0.011, 700, 1400, 0.8, 0.001, 0.012, 0.4 * vel, 0.05);
    this.noiseHit(t + 0.022, 700, 1400, 0.8, 0.001, 0.085, 0.5 * vel, 0.05, null, 0.6);
  };
  Engine.prototype.snare = function (t, vel, thr) {         /* снэйр: тело + шум + длинный космический хвост; на 4-м такте — бросок в эхо */
    var E = this, ctx = E.ctx;
    E.noiseHit(t, 400, 1800, 0.7, 0.001, 0.11, 0.55 * vel, 0.04, null, 0.9, null, thr ? 0.6 : 0);
    E.noiseHit(t, 4500, 7000, 0.6, 0.001, 0.06, 0.25 * vel, -0.04);
    var o = ctx.createOscillator(), g = E.G(0), sg = E.G(0.5); o.type = 'triangle';
    o.frequency.setValueAtTime(205, t); o.frequency.exponentialRampToValueAtTime(165, t + 0.06);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.4 * vel, t + 0.002); g.gain.setTargetAtTime(0, t + 0.004, 0.055);
    o.connect(g); g.connect(E.grvBus); g.connect(sg); sg.connect(E.verbIn);
    o.start(t); o.stop(t + 0.5); o.onended = function () { try { g.disconnect(); sg.disconnect(); } catch (e) {} };
    E.notes++;
  };
  Engine.prototype.riser = function (t, dur) {              /* космический райзер в такт перед сменой аккорда */
    var E = this, ctx = E.ctx, s = ctx.createBufferSource(); s.buffer = E.noise; s.loop = true;
    var bp = E.F('bandpass', 300, 1.2), env = E.G(0), sg = E.G(0.7);
    bp.frequency.setValueAtTime(300, t); bp.frequency.exponentialRampToValueAtTime(6000, t + dur);
    env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(0.07, t + dur * 0.95); env.gain.linearRampToValueAtTime(0, t + dur + 0.04);
    s.connect(bp); bp.connect(env); env.connect(E.grvBus); env.connect(sg); sg.connect(E.verbIn);
    s.start(t, E.rGr()); s.stop(t + dur + 0.1);
    s.onended = function () { try { env.disconnect(); bp.disconnect(); sg.disconnect(); } catch (e) {} };
    E.notes++;
  };
  Engine.prototype.bass = function (m, t, len, vel) {       /* глубже и мягче: синус + немного треугольника, срез 260 Гц */
    var E = this, ctx = E.ctx, f = mtof(m);
    var o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    var o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = f;
    var g2 = E.G(0.2), lp = E.F('lowpass', 260, 0.7), env = E.G(0);
    env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(vel, t + 0.012);
    env.gain.setTargetAtTime(vel * 0.7, t + 0.015, 0.15); env.gain.setTargetAtTime(0, t + len, 0.06);
    o.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(env); env.connect(E.bassBus);
    var end = t + len + 0.5; o.start(t); o2.start(t); o.stop(end); o2.stop(end);
    o.onended = function () { try { env.disconnect(); lp.disconnect(); g2.disconnect(); } catch (e) {} };
    E.notes++;
  };

  /* ── короткие звуки (все в тональности ре минор, чтобы ложились на музыку) ── */
  Engine.prototype.blip = function (t, f, o) {
    var E = this, ctx = E.ctx, osc = ctx.createOscillator(), mod = null, mg = null, lp = null, sg = null;
    osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(f, t);
    if (o.glide) osc.frequency.exponentialRampToValueAtTime(o.glide, t + (o.gt || 0.1));
    if (o.fm) {
      mod = ctx.createOscillator(); mod.frequency.value = f * o.fm; mg = E.G(0);
      mg.gain.setValueAtTime(f * (o.idx || 1), t); mg.gain.setTargetAtTime(0, t, o.ftau || 0.05);
      mod.connect(mg); mg.connect(osc.frequency);
    }
    var a = o.a || 0.004, tau = o.tau || 0.1, g = o.g || 0.1, len = o.len || (a + tau * 7 + 0.05);
    var env = E.G(0), p = E.Pn(o.pan || 0);
    env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(g, t + a); env.gain.setTargetAtTime(0, t + a, tau);
    if (o.lp) { lp = E.F('lowpass', o.lp, 0.7); osc.connect(lp); lp.connect(env); } else osc.connect(env);
    env.connect(p); p.connect(E.sfxBus);
    if (o.send) { sg = E.G(o.send); env.connect(sg); sg.connect(E.verbIn); }
    osc.start(t); osc.stop(t + len); if (mod) { mod.start(t); mod.stop(t + len); }
    osc.onended = function () { try { env.disconnect(); p.disconnect(); if (mg) mg.disconnect(); if (lp) lp.disconnect(); if (sg) sg.disconnect(); } catch (e) {} };
    E.notes++;
    return p;
  };
  Engine.prototype.whoosh = function (t, dur, pan) {
    var E = this, ctx = E.ctx, s = ctx.createBufferSource(); s.buffer = E.noise; s.loop = true;
    var bp = E.F('bandpass', 500, 1.4), env = E.G(0), p = E.Pn(pan || 0);
    bp.frequency.setValueAtTime(500, t); bp.frequency.exponentialRampToValueAtTime(2200, t + dur * 0.45);
    bp.frequency.exponentialRampToValueAtTime(800, t + dur);
    env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(0.05, t + dur * 0.4); env.gain.linearRampToValueAtTime(0, t + dur);
    s.connect(bp); bp.connect(env); env.connect(p); p.connect(E.sfxBus);
    s.start(t, E.rFx()); s.stop(t + dur + 0.05);
    s.onended = function () { try { env.disconnect(); p.disconnect(); bp.disconnect(); } catch (e) {} };
    E.notes++;
    return p;
  };
  Engine.prototype.sfx = function (name, t, pan) {
    var E = this, P0 = pan || 0, ret = null;
    function T(dt, m, o) { o.pan = clamp((o.pan || 0) + P0, -0.9, 0.9); return E.blip(t + dt, mtof(m), o); }
    switch (name) {
      case 'in':       /* вход: два восходящих стеклянных тона, левее — бирюзовый глаз */
        T(0, 81, { fm: 3.5, idx: 1.1, ftau: 0.04, g: 0.11, tau: 0.07, pan: -0.25 });
        T(0.07, 86, { fm: 3.5, idx: 0.9, ftau: 0.04, g: 0.1, tau: 0.09, pan: -0.25 }); break;
      case 'out':      /* выход: три нисходящих, правее — фиолетовый глаз */
        T(0, 88, { fm: 3.5, idx: 0.9, g: 0.09, tau: 0.07, pan: 0.25 });
        T(0.06, 81, { fm: 3.5, idx: 0.9, g: 0.09, tau: 0.08, pan: 0.25 });
        T(0.12, 76, { fm: 3.5, idx: 0.8, g: 0.08, tau: 0.12, pan: 0.25 }); break;
      case 'tool':     /* «тик-так» реле */
        E.noiseHit(t, 1500, 3000, 1.4, 0.001, 0.012, 0.14, P0, E.sfxBus, 0, E.rFx);
        T(0, 79, { type: 'triangle', glide: mtof(72), gt: 0.03, g: 0.07, tau: 0.03 });
        E.noiseHit(t + 0.09, 1500, 2400, 1.4, 0.001, 0.012, 0.1, P0, E.sfxBus, 0, E.rFx); break;
      case 'toolOk':   T(0, 79, { g: 0.095, tau: 0.12 }); break;
      case 'toolErr':  T(0, 62, { type: 'triangle', glide: mtof(60), gt: 0.2, g: 0.08, tau: 0.2, lp: 900 }); break;
      case 'mem':      /* свет пробегает по шву: быстрое восходящее арпеджио слева направо */
        [74, 77, 81, 84, 88].forEach(function (m, i) { T(i * 0.038, m, { fm: 2, idx: 0.5, g: 0.05, tau: 0.22, pan: -0.4 + i * 0.2 }); });
        E.noiseHit(t, 1200, 4200, 0.7, 0.06, 0.08, 0.025, P0, E.sfxBus, 0, E.rFx); break;
      case 'boot':
      case 'success':  /* фирменный знак SYNTHES COR: D5–A5–E6 (квинты Dm9) + тёплое D4 */
        var k = name === 'boot' ? 0.7 : 1;
        T(0, 74, { fm: 3.5, idx: 1.6, ftau: 0.18, g: 0.12 * k, tau: 0.75, send: 0.35 });
        T(0.055, 81, { fm: 3.5, idx: 1.4, ftau: 0.16, g: 0.1 * k, tau: 0.85, send: 0.35 });
        T(0.11, 88, { fm: 3.5, idx: 1.2, ftau: 0.14, g: 0.085 * k, tau: 0.95, send: 0.4 });
        T(0, 62, { g: 0.05 * k, tau: 0.6 }); break;
      case 'error':    /* мягкое «хм»: малая терция вниз, без тревоги */
        T(0, 69, { type: 'triangle', g: 0.09, tau: 0.2, lp: 1300 });
        T(0.15, 65, { type: 'triangle', g: 0.09, tau: 0.3, lp: 1100 }); break;
      case 'micOn':    T(0, 74, { g: 0.1, tau: 0.06 }); T(0.07, 81, { g: 0.1, tau: 0.09 }); break;
      case 'micOff':   T(0, 81, { g: 0.085, tau: 0.06 }); T(0.07, 74, { g: 0.085, tau: 0.1 }); break;
      case 'wake':     T(0, 88, { fm: 3.5, idx: 0.6, g: 0.063, tau: 0.06 }); break;
      case 'move':     /* мягкий взмах + три тихих удара в сетку */
        ret = E.whoosh(t, 1.3, P0);
        var q = E.started ? E.gridNext(t + 0.05, 2) : t + 0.1;
        E.noiseHit(q, 2500, 5200, 1.1, 0.004, 0.03, 0.12, P0, E.sfxBus, 0, E.rFx);
        E.noiseHit(q + E.s16 * 2, 2500, 5200, 1.1, 0.004, 0.03, 0.08, P0, E.sfxBus, 0, E.rFx);
        E.noiseHit(q + E.s16 * 4, 2500, 5200, 1.1, 0.004, 0.03, 0.1, P0, E.sfxBus, 0, E.rFx); break;
      case 'arrive':   T(0, 57, { g: 0.08, tau: 0.12 }); T(0, 69, { type: 'triangle', g: 0.04, tau: 0.1 }); break;
      case 'pick':     T(0, 67, { glide: mtof(74), gt: 0.06, g: 0.11, tau: 0.08 }); T(0.05, 86, { fm: 3.5, idx: 0.5, g: 0.05, tau: 0.08 }); break;
      case 'land':     /* приземление: глухой «тук» + колокольчик */
        T(0, 50, { g: 0.16, tau: 0.09, lp: 420 }); T(0.01, 74, { fm: 2, idx: 0.5, g: 0.07, tau: 0.3, send: 0.3 }); break;
      case 'nav':      T(0, 91, { g: 0.06, tau: 0.025 }); break;
      case 'north':    /* компас смотрит на север */
        T(0, 86, { fm: 3.5, idx: 0.8, g: 0.08, tau: 0.5, send: 0.4 }); T(0.09, 93, { fm: 3.5, idx: 0.6, g: 0.06, tau: 0.6, send: 0.4 }); break;
      case 'magnet':   /* «потрескивание» детектора поля */
        E.noiseHit(t, 2000, 4000, 1.5, 0.001, 0.01, 0.14, P0, E.sfxBus, 0, E.rFx); T(0, 98, { type: 'square', g: 0.025, tau: 0.02, lp: 5000 }); break;
      case 'shake':    [74, 81, 86, 93].forEach(function (m, i) { T(i * 0.045, m, { fm: 3.5, idx: 0.7, g: 0.08, tau: 0.18, pan: -0.5 + i * 0.33, send: 0.3 }); }); break;
      case 'flash':    T(0, 100, { fm: 1.5, idx: 1.2, g: 0.08, tau: 0.3, send: 0.5 }); T(0.02, 88, { g: 0.05, tau: 0.4 }); break;
      case 'beat':     T(0, 45, { g: 0.2, tau: 0.07, lp: 320 }); T(0.16, 45, { g: 0.13, tau: 0.08, lp: 320 }); break;   /* «тук-тук» пульса */
      case 'online':   T(0, 74, { g: 0.09, tau: 0.12 }); T(0.1, 81, { g: 0.09, tau: 0.2 }); break;
      case 'near':     T(0, 50, { type: 'triangle', g: 0.12, tau: 0.06, lp: 600 }); T(0.07, 57, { type: 'triangle', g: 0.1, tau: 0.09, lp: 700 }); break;
      case 'far':      T(0, 57, { type: 'triangle', g: 0.09, tau: 0.06, lp: 700 }); T(0.07, 50, { type: 'triangle', g: 0.08, tau: 0.1, lp: 600 }); break;
      case 'lift':     T(0, 62, { type: 'triangle', glide: mtof(81), gt: 0.4, g: 0.07, tau: 0.3, lp: 1800, send: 0.4 }); break;
      case 'drop':     T(0, 81, { type: 'triangle', glide: mtof(62), gt: 0.4, g: 0.07, tau: 0.3, lp: 1800, send: 0.4 }); break;
      case 'stars':    E.starfield(t, [{ rssi: -42, band: '5', id: 'a1' }, { rssi: -58, band: '2.4', id: 'b2' }, { rssi: -71, band: '5', id: 'c3' }, { rssi: -84, band: '6', id: 'd4' }]); break;
      case 'sweep':    E.sweep(t, [{ rssi: -45, id: 'a1' }, { rssi: -60, id: 'b2' }, { rssi: -78, id: 'c3' }]); break;
      case 'locator':  E.rssiPing(t, -50); break;
      case 'offline':  T(0, 69, { type: 'triangle', g: 0.09, tau: 0.14, lp: 1500 }); T(0.12, 62, { type: 'triangle', g: 0.09, tau: 0.25, lp: 1200 }); break;
      default: return null;
    }
    return ret;
  };
  /* сетевой «сонар»: пинг и эхо через измеренное время ответа (rtt), не больше 0,6 с */
  Engine.prototype.netping = function (t, rtt) {
    this.blip(t, mtof(86), { fm: 3.5, idx: 0.6, g: 0.06, tau: 0.04 });
    this.blip(t + clamp(rtt / 1000, 0.03, 0.6), mtof(86), { fm: 3.5, idx: 0.4, g: 0.035, tau: 0.04, lp: 2500, send: 0.3 });
  };
  /* Wi‑Fi «звёздное небо»: сильнейшие точки доступа — созвездие колокольчиков.
     Сильнее сигнал → выше, ярче и дольше звон; 2,4 / 5 / 6 ГГц → тембр; панорама стабильна для одной сети (хэш id) */
  Engine.prototype.starfield = function (t, aps) {
    var E = this;
    (aps || []).slice(0, 6).forEach(function (a, i) {
      var q = rssiQ(a.rssi), m = SCALE[Math.round(q * (SCALE.length - 1))], b = String(a.band || '2.4');
      var o = { pan: hashPan(a.id), g: 0.028 + 0.06 * q, tau: 0.14 + 0.28 * q, send: 0.55 };
      if (b === '5') { o.fm = 3.5; o.idx = 0.5; m += 12; }
      else if (b === '6') { o.fm = 5; o.idx = 0.4; m += 12; o.g *= 0.85; }
      else { o.type = 'triangle'; o.lp = 3200; }
      E.blip(t + i * 0.11 + E.rFx() * 0.02, mtof(Math.min(m, 100)), o);
    });
  };
  /* радар Bluetooth: «луч» идёт слева направо; каждое устройство звякает, когда луч до него дошёл.
     Ближе (сильнее RSSI) → выше и громче; сторона — по хэшу устройства */
  Engine.prototype.sweep = function (t, devs) {
    var E = this, ctx = E.ctx, D = 1.5, s = ctx.createBufferSource(); s.buffer = E.noise; s.loop = true;
    var bp = E.F('bandpass', 700, 2.2), env = E.G(0), p = E.Pn(-0.8);
    bp.frequency.setValueAtTime(700, t); bp.frequency.exponentialRampToValueAtTime(2600, t + D);
    if (p.pan) { p.pan.setValueAtTime(-0.8, t); p.pan.linearRampToValueAtTime(0.8, t + D); }
    env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(0.022, t + 0.15); env.gain.linearRampToValueAtTime(0, t + D);
    s.connect(bp); bp.connect(env); env.connect(p); p.connect(E.sfxBus);
    s.start(t, E.rFx()); s.stop(t + D + 0.05);
    s.onended = function () { try { env.disconnect(); p.disconnect(); bp.disconnect(); } catch (e) {} };
    E.notes++;
    (devs || []).slice(0, 8).forEach(function (v) {
      var q = rssiQ(v.rssi), pan = hashPan(v.id);
      E.blip(t + (pan + 0.8) / 1.6 * D, mtof(SCALE[Math.round(q * (SCALE.length - 1))] + 12), { fm: 3.5, idx: 0.5, g: 0.035 + 0.07 * q, tau: 0.1 + 0.1 * q, pan: pan, send: 0.4 });
    });
  };
  /* локатор сигнала: тик, высота и громкость растут с силой сигнала */
  Engine.prototype.rssiPing = function (t, rssi) {
    var r = rssiParams(rssi);
    this.blip(t, mtof(r.note + 12), { g: 0.035 + 0.05 * r.q, tau: 0.04, lp: 3600, send: 0.25 });
  };
  /* озвучка результата реального эхолота: пинг, потом тон на каждое препятствие — ближе = раньше и выше */
  Engine.prototype.echoMap = function (t, peaks) {
    var E = this;
    E.blip(t, mtof(93), { fm: 3.5, idx: 0.7, g: 0.14, tau: 0.05 });
    (peaks || []).slice(0, 5).forEach(function (p) {
      var r = clamp(+p.r || 0, 0, 10), a = clamp(+p.a || 0.5, 0.1, 1);
      var i = Math.round(clamp(SCALE.length - 1 - r * 2, 0, SCALE.length - 1));
      E.blip(t + 0.08 + r * 0.09, mtof(SCALE[i] + 12), { fm: 3.5, idx: 0.6, g: 0.08 + 0.12 * a, tau: 0.16, send: 0.3 });
    });
  };
  /* эхолокация экрана (симуляция): пинг из точки сферы + отражения от четырёх краёв экрана */
  Engine.prototype.screenPing = function (t, x, y, w, h, f) {
    var E = this, base = f || mtof(86), diag = Math.hypot(w, h) || 1;
    E.blip(t, base * 2, { fm: 3.5, idx: 0.6, g: 0.08, tau: 0.035, pan: clamp((x / w - 0.5) * 1.4, -0.8, 0.8) });
    [[x, -0.85], [w - x, 0.85], [y, 0], [h - y, 0]].forEach(function (e, i) {
      var dn = clamp(e[0] / diag, 0, 1), dly = 0.025 + dn * 0.25, g = 0.06 * Math.pow(1 - Math.min(0.95, dn), 1.6);
      E.blip(t + dly, base * 2 * (i > 1 ? 0.94 : 1), { fm: 3.5, idx: 0.4, g: g, tau: 0.03, pan: e[1] * 0.9, lp: 3200 });
    });
  };
  /* голос полёта: включить/выключить и обновить параметры */
  Engine.prototype.flight = function (on, t) {
    var E = this, ctx = E.ctx;
    if (on && !E.fl) {
      var o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), vib = ctx.createOscillator();
      var vg = E.G(3.5), lp = E.F('lowpass', 1800, 0.8), g2 = E.G(0.22), env = E.G(0), p = E.Pn(0), sg = E.G(0.45);
      o1.type = 'sine'; o2.type = 'triangle'; vib.frequency.value = 5.2;
      o1.frequency.value = 440; o2.frequency.value = 880; o2.detune.value = 4;
      vib.connect(vg); vg.connect(o1.detune); vg.connect(o2.detune);
      o1.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(env); env.connect(p); p.connect(E.sfxBus); env.connect(sg); sg.connect(E.verbIn);
      o1.start(t); o2.start(t); vib.start(t);
      E.fl = { o1: o1, o2: o2, vib: vib, lp: lp, env: env, p: p, sg: sg, g2: g2, vg: vg };
      E.notes++;
    } else if (!on && E.fl) {
      var F = E.fl; E.fl = null;
      F.env.gain.setTargetAtTime(0, t, 0.12);
      var end = t + 1.0; F.o1.stop(end); F.o2.stop(end); F.vib.stop(end);
      F.o1.onended = function () { try { F.env.disconnect(); F.p.disconnect(); F.sg.disconnect(); F.lp.disconnect(); F.g2.disconnect(); F.vg.disconnect(); } catch (e) {} };
    }
  };
  Engine.prototype.flightSet = function (t, f, pan, level, bright) {
    var F = this.fl; if (!F) return;
    F.o1.frequency.setTargetAtTime(f, t, 0.05); F.o2.frequency.setTargetAtTime(f * 2, t, 0.05);
    if (F.p.pan) F.p.pan.setTargetAtTime(pan, t, 0.05);
    F.env.gain.setTargetAtTime(level, t, 0.06);
    F.lp.frequency.setTargetAtTime(bright, t, 0.08);
  };

  /* ═══ СЦЕНА: состояние рантайма → уровни слоёв ═══════════════════════════ */
  function scene(s, p) {
    var full = p.mode === 'full', flow = full || p.mode === 'flow';
    var o = { name: 'ready', master: 1, music: 1, sfx: 1, pad: 0.8, shim: 0.75, plk: 0, arp: 0, grv: 0, bass: 0, kick: 0, snare: 0,
              clap: false, riser: false, pump: false, dens: 0.35, padHz: 2000, tone: 18000, fadeIn: 0.28, fadeOut: 0.16 };
    if (full) { o.plk = 0.55; o.arp = 0.45; o.grv = 0.9; o.bass = 0.8; o.kick = 1; o.snare = 2; o.clap = true; o.riser = true; o.pump = true; o.dens = 0.45; o.padHz = 2200; }
    if (s.thinking) {
      o.name = 'thinking'; o.pad = 0.92; o.shim = 1; o.padHz = 2900; o.plk = full ? 0.8 : 0.65; o.dens = 0.78;
      o.arp = full ? 0.6 : flow ? 0.5 : 0.25;
      if (flow) { o.grv = full ? 1 : 0.8; o.kick = full ? 1 : 0.6; o.snare = full ? 2 : 1; o.riser = full; }
    } else if (s.error) {
      o.name = 'error'; o.pad = 0.8; o.shim = 0.45; o.padHz = 1200; o.plk = 0; o.arp = 0; o.grv = 0; o.bass = 0; o.kick = 0; o.snare = 0;
      o.clap = false; o.riser = false; o.pump = false; o.fadeOut = 0.2;
    } else if (s.success) {
      o.name = 'success'; o.padHz = full ? 3000 : 2700; o.shim = 1.1; o.arp = Math.max(o.arp, flow ? 0.45 : 0.3); o.fadeIn = 0.45;
    } else if (s.rest === 2) {
      o.name = 'silent'; o.music = 0; o.pad = 0; o.shim = 0; o.plk = 0; o.arp = 0; o.grv = 0; o.bass = 0; o.kick = 0; o.snare = 0; o.pump = false; o.fadeOut = 1.2;
    } else if (s.rest === 1) {
      o.name = 'rest'; o.music = dbg(-8); o.padHz = 1300; o.plk = 0; o.arp = 0; o.grv = 0; o.bass = 0; o.kick = 0; o.snare = 0; o.pump = false; o.riser = false; o.fadeOut = 1.0;
    }
    if (s.emotion === 'happy') { o.padHz *= 1.2; o.shim *= 1.15; }
    else if (s.emotion === 'sad') { o.padHz *= 0.78; o.shim *= 0.7; }
    else if (s.emotion === 'sleepy') { o.pad *= 0.8; o.padHz *= 0.85; }
    else if (s.emotion === 'curious' && o.plk > 0) o.dens = Math.min(1, o.dens + 0.15);
    var sn = s.sense || {};
    if (typeof sn.light === 'number') o.padHz *= 0.75 + 0.55 * clamp(sn.light, 0, 1);    /* свет камеры: темно → темнее пэд */
    if (typeof sn.tilt === 'number') o.padHz *= 1 + 0.2 * clamp(sn.tilt, -1, 1);          /* наклон телефона «открывает» фильтр */
    if (s.listening) {
      o.name = 'listening'; o.music = dbg(-8); o.tone = 800; o.plk = 0; o.arp = 0; o.grv = 0; o.bass = 0; o.kick = 0; o.snare = 0;
      o.clap = false; o.riser = false; o.pump = false; o.shim = Math.min(o.shim, 0.4); o.sfx = 0.6; o.fadeOut = 0.1;
    }
    if (s.speaking) {
      o.name = 'speaking'; o.music = dbg(-clamp(p.duck, 6, 24)); o.tone = 1600; o.plk = 0; o.arp = 0; o.shim = Math.min(o.shim, 0.5);
      o.sfx = dbg(-6); o.grv = full ? 0.5 : 0; o.bass = full ? 0.6 : 0; if (!full) { o.kick = 0; o.snare = 0; } o.clap = false; o.riser = false;
      o.fadeOut = 0.07; o.fadeIn = 0.35;
    }
    if (s.sonar) {
      o.name = 'sonar'; o.master = 0; o.music = 0; o.sfx = 0; o.pad = 0; o.shim = 0; o.plk = 0; o.arp = 0; o.grv = 0; o.bass = 0;
      o.kick = 0; o.snare = 0; o.pump = false; o.fadeOut = 0.05;
    } else if (s.sonarUS) {                                    /* ультразвуковой сонар: музыка уходит ниже 9 кГц и чуть тише */
      o.name += '+us'; o.tone = Math.min(o.tone, 9000); o.music *= dbg(-4);
    }
    return o;
  }

  /* ═══ ОФЛАЙН-РЕНДЕР (проверка, демо, петли) ═══════════════════════════════ */
  var BASE = { sonar: false, sonarUS: false, speaking: false, listening: false, thinking: false, error: false, success: false, rest: 0, emotion: 'neutral' };
  function stateAt(tl, t) {
    var s = {}, k;
    for (k in BASE) s[k] = BASE[k];
    for (var i = 0; i < tl.length; i++) if (tl[i][0] <= t + 1e-6) { s = {}; for (k in BASE) s[k] = BASE[k]; for (k in tl[i][1]) s[k] = tl[i][1][k]; }
    return s;
  }
  function render(opts) {
    opts = opts || {};
    if (!OAC) return Promise.reject(new Error('OfflineAudioContext недоступний'));
    var sr = opts.sr || 44100, sec = opts.seconds || 20, ctx = new OAC(2, Math.ceil(sr * sec), sr);
    var en = new Engine(ctx, opts.seed || 1234, opts.bpm || BPM0);
    en.loopSeed = !!opts.loopSeed; en.setMono(!!opts.mono);
    if (typeof opts.onEngine === 'function') opts.onEngine(en);   /* для диагностики */
    var pr = { master: 1, music: 1, sfx: 1, duck: opts.duck || 12, mode: opts.mode || 'flow' };
    var tl = (opts.timeline || []).slice().sort(function (a, b) { return a[0] - b[0]; });
    var sf = (opts.sfx || []).slice(), ec = (opts.echoes || []).slice(), fp = opts.flightPath || null, STEP = opts.step || 0.25, nextPing = 0;
    function flightAt(t) {
      if (!fp || fp.length < 2) return;
      if (t < fp[0][0] || t > fp[fp.length - 1][0]) { if (en.fl) en.flight(false, t); return; }
      var i = 0; while (i < fp.length - 2 && fp[i + 1][0] < t) i++;
      var a = fp[i], b = fp[i + 1], u = b[0] > a[0] ? clamp((t - a[0]) / (b[0] - a[0]), 0, 1) : 0;
      var x = a[1] + (b[1] - a[1]) * u, y = a[2] + (b[2] - a[2]) * u;
      var sp = Math.hypot(b[1] - a[1], b[2] - a[2]) / Math.max(0.05, b[0] - a[0]);
      if (!en.fl) en.flight(true, t);
      var q = flightParams(x, y, sp, true);
      en.flightSet(t, q.f, q.pan, q.level, q.bright);
      if (t >= nextPing) { en.screenPing(t + 0.01, x * 390, y * 844, 390, 844, q.f); nextPing = t + 0.55; }
    }
    function at(t) {
      var o = scene(stateAt(tl, t), pr);
      if (opts.solo) ['pad', 'shim', 'plk', 'arp', 'grv', 'bass'].forEach(function (k) { o[k] = opts.solo[k] ? (typeof opts.solo[k] === 'number' ? opts.solo[k] : o[k] || 1) : 0; });
      if (opts.solo && opts.solo.grv && !o.kick) { o.kick = pr.mode === 'full' ? 1 : 0.6; }
      if (opts.noSfx) o.sfx = 0;
      en.mix(o, t, pr);
      en.run(t + LOOK);
      for (var i = 0; i < sf.length; i++) if (sf[i][0] >= t && sf[i][0] < t + STEP) en.sfx(sf[i][1], sf[i][0], sf[i][2] || 0);
      for (var j = 0; j < ec.length; j++) if (ec[j][0] >= t && ec[j][0] < t + STEP) en.echoMap(ec[j][0], ec[j][1]);
      flightAt(t);
    }
    var fail = null;
    function safe(tt) { try { at(tt); } catch (e) { if (!fail) fail = e; } }
    en.start(0.05);
    safe(0);
    for (var t = STEP; t < sec - 0.01; t += STEP) (function (tt) { ctx.suspend(tt).then(function () { safe(tt); ctx.resume(); }, function () {}); })(+t.toFixed(4));
    return ctx.startRendering().then(function (b) { if (fail) throw fail; return b; });
  }
  function measure(buf) {
    var pk = 0, ss = 0, n = 0, bad = 0;
    for (var c = 0; c < buf.numberOfChannels; c++) {
      var x = buf.getChannelData(c);
      for (var i = 0; i < x.length; i++) { var v = x[i]; if (v !== v) { bad++; continue; } var a = v < 0 ? -v : v; if (a > pk) pk = a; ss += v * v; n++; }
    }
    return { peak_dbfs: +(20 * Math.log10(pk || 1e-9)).toFixed(2), rms_dbfs: +(10 * Math.log10((ss / (n || 1)) || 1e-12)).toFixed(2), nan: bad, seconds: +buf.duration.toFixed(2) };
  }

  /* ═══ ЖИВОЙ РЕЖИМ ════════════════════════════════════════════════════════ */
  var DEF = { on: true, master: 0.6, music: 0.7, sfx: 0.8, mode: 'flow', mono: false, duck: 12, nav: false, rest: true,
              bpm: BPM0, flight: true, sonar: true, haptic: true, pv: 2 };
  function load() {
    var o = {}, p = {}, k;
    try { o = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { o = {}; }
    for (k in DEF) p[k] = (k in o && typeof o[k] === typeof DEF[k]) ? o[k] : DEF[k];
    if (!o.pv) {                                             /* 1.0 → 1.1: новый режим и громкость эффектов по умолчанию */
      if (!o.mode || o.mode === 'ambient') p.mode = 'flow';
      if (!('sfx' in o) || o.sfx === 0.7) p.sfx = 0.8;
    }
    p.pv = 2;
    if (['ambient', 'flow', 'full'].indexOf(p.mode) < 0) p.mode = 'flow';
    p.master = clamp(p.master, 0, 1); p.music = clamp(p.music, 0, 1); p.sfx = clamp(p.sfx, 0, 1);
    p.duck = clamp(Math.round(p.duck), 6, 24); p.bpm = clamp(Math.round(p.bpm), 84, 120);
    return p;
  }
  var P = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(P)); return true; } catch (e) { return false; } }

  var CTX = null, EN = null, TM = 0, demo = null, primed = false, seen = {}, seenList = [];
  var S = {}, prev = null, lastAct = Date.now(), lastOk = 0, lastErr = 0, moveVoice = null, lastFire = {};
  var stat = { scene: '—', sfx: '', sfxN: 0, err: '', gesture: false, unlockAt: 0, echo: null };
  var SENSE = { light: null, tilt: null, heart: 0, nextBeat: 0, used: {}, rssi: null, nextRssi: 0, ble: [], nextSweep: 0, alt: null, altT: 0 };
  var AV = { drag: null, roam: false, lastX: 0, lastY: 0, lastT: 0, speed: 0, nextPing: 0, offT: 0 };
  var Lsn = [];
  function on(t, ty, fn, o) { if (!t) return; t.addEventListener(ty, fn, o); Lsn.push([t, ty, fn, o]); }

  function readState() {
    var s = { sonar: false, sonarUS: false, speaking: false, listening: false, thinking: false, error: false, success: false, rest: 0,
              emotion: 'neutral', phase: '', ax: 0, hidden: !!d.hidden, src: {}, sense: SENSE };
    try {
      if (window.SXECHO && SXECHO.state) {
        var es = SXECHO.state(), us = !!(es.band && es.band.us); s.src.echo = 1;
        /* слышимый диапазон и спектрограмма → тишина; ультразвук → музыка остаётся, но уходит ниже 9 кГц */
        s.sonar = !!es.mic && (!!es.sg || (!!es.busy && !us) || (es.busy === undefined && !us));
        s.sonarUS = !!es.mic && !!es.busy && us;
      }
    } catch (e) {}
    try { if ('speechSynthesis' in window) { s.speaking = !!speechSynthesis.speaking; s.src.tts = 1; } } catch (e) {}
    try { if (window.SXVoice && SXVoice.TTS && SXVoice.TTS.speaking) s.speaking = true; } catch (e) {}
    try { if (window.SXVoice && SXVoice.REC) { s.listening = !!(SXVoice.REC.on || SXVoice.REC.starting); s.src.rec = 1; } } catch (e) {}
    try { if (window.SXVOICE && SXVOICE.isActive && SXVOICE.isActive()) s.listening = true; } catch (e) {}
    try { s.thinking = window.isTyping === true; } catch (e) {}
    try { if (window.SXORB && SXORB.status) { var st = SXORB.status(); if (st.visible) s.emotion = st.emotion || 'neutral'; s.src.orb = 1; } } catch (e) {}
    try { if (window.SXAVATAR && SXAVATAR.state) { var a = SXAVATAR.state(); s.phase = a.phase || ''; s.ax = +a.x || 0; s.src.avatar = 1; } } catch (e) {}
    try { if (window.SXEVT && SXEVT.list) s.src.evt = 1; } catch (e) {}
    try { if (window.SXSENSE && SXSENSE.active && SXSENSE.active().length) s.src.sense = 1; } catch (e) {}
    var t = Date.now();
    s.error = t < lastErr + 5000;
    s.success = t < lastOk + 4000;
    var idle = t - lastAct;
    s.rest = !P.rest ? 0 : idle > 600000 ? 2 : idle > 180000 ? 1 : 0;
    if (s.thinking || s.speaking || s.listening || AV.drag || AV.roam) s.rest = 0;
    return s;
  }
  function scrW() { return root.clientWidth || window.innerWidth || 390; }
  function scrH() { return window.innerHeight || 844; }
  function panX(x) { return clamp(x / (scrW() / 2), -1, 1) * 0.6; }
  function panScr(cx) { return clamp((cx / scrW() - 0.5) * 1.4, -0.8, 0.8); }
  function panAv(bias) { var x = 0; try { if (window.SXAVATAR && SXAVATAR.state) x = +SXAVATAR.state().x || 0; } catch (e) {} return clamp(panX(x) + (bias || 0), -0.8, 0.8); }
  function haptic(ms) { if (!P.haptic) return; try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} }

  var MIN = { in: 300, out: 300, tool: 250, toolOk: 250, toolErr: 400, mem: 600, success: 1800, boot: 4000, error: 1800,
              micOn: 350, micOff: 350, wake: 2500, move: 900, arrive: 700, pick: 400, land: 400, nav: 90,
              north: 3000, magnet: 180, shake: 900, flash: 1000, beat: 250, online: 1500, offline: 1500,
              near: 400, far: 400, lift: 1500, drop: 1500, stars: 6000 };
  var QUIET_SPEECH = /^(in|out|tool|toolOk|mem|move|arrive|pick|land|nav|success|boot|wake|north|magnet|shake|flash|beat|near|far|lift|drop)$/;
  function ready() { return !!(EN && P.on && CTX && CTX.state === 'running'); }
  function fire(name, pan, force) {
    if (!ready()) return null;
    if (!force) {
      if (S.sonar || S.hidden) return null;
      if (S.listening && name !== 'micOn' && name !== 'micOff') return null;
      if (S.speaking && QUIET_SPEECH.test(name)) return null;
      if (name === 'nav' && !P.nav) return null;
      var tn = Date.now();
      if (lastFire[name] && tn - lastFire[name] < (MIN[name] || 200)) return null;
      lastFire[name] = tn;
    }
    var r = null;
    try { r = EN.sfx(name, CTX.currentTime + 0.012, pan || 0); } catch (e) { stat.err = String(e && e.message || e); }
    stat.sfx = name; stat.sfxN++; flash();
    return r;
  }

  function pollEvents() {
    var L = [];
    try { if (window.SXEVT && SXEVT.list) L = SXEVT.list(24) || []; } catch (e) { return; }
    var fresh = [];
    for (var i = 0; i < L.length; i++) {
      var e = L[i]; if (!e || e.task_id === '__st__') continue;            /* события самопроверки SXEVT не озвучиваем */
      var id = e.id || (e.ts + ':' + e.seq + ':' + e.type);
      if (seen[id]) continue;
      seen[id] = 1; seenList.push(id); if (primed) fresh.push(e);
    }
    while (seenList.length > 300) delete seen[seenList.shift()];
    primed = true;
    for (var j = 0; j < fresh.length; j++) onEvt(fresh[j]);
  }
  function onEvt(e) {
    lastAct = Date.now();
    switch (e.type) {
      case 'MODEL_REQUEST':  fire('in', panAv(-0.15)); break;
      case 'MODEL_RESULT':   fire('out', panAv(0.15)); break;
      case 'TOOL_REQUEST':   fire('tool', panAv(0)); break;
      case 'TOOL_RESULT':    fire(e.status === 'ok' ? 'toolOk' : 'toolErr', panAv(0)); break;
      case 'MEMORY_WRITE':   fire('mem', panAv(0)); break;
      case 'TASK_COMPLETED': lastOk = Date.now(); fire('success', panAv(0)); break;
      case 'TASK_FAILED':    lastErr = Date.now(); fire('error', panAv(0)); break;
    }
  }

  /* ── голос полёта и эхолокация экрана ─────────────────────────────────── */
  function avCenter() {
    var a = $('sx2-ava') || d.querySelector('.home-avatar .av-wrap'); if (!a) return null;
    var r = a.getBoundingClientRect(); if (!r.width) return null;
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  function flightOff(delay) {
    clearTimeout(AV.offT);
    AV.offT = setTimeout(function () { if (!AV.drag && !AV.roam && EN && EN.fl) EN.flight(false, CTX.currentTime); }, delay || 0);
  }
  function avUpdate(x, y, dragging) {
    if (!ready() || !P.flight || S.sonar || S.listening || S.hidden) { if (EN && EN.fl) EN.flight(false, CTX ? CTX.currentTime : 0); return; }
    var now = performance.now() / 1000, dt = Math.max(0.016, now - (AV.lastT || now - 0.1));
    var sp = Math.hypot(x - AV.lastX, y - AV.lastY) / dt;
    if (!AV.lastT || now - AV.lastT > 0.5) sp = 0;
    AV.lastX = x; AV.lastY = y; AV.lastT = now; AV.speed = AV.speed * 0.6 + sp * 0.4;
    var w = scrW(), h = scrH(), q = flightParams(x / w, y / h, AV.speed / h, dragging), t = CTX.currentTime;
    clearTimeout(AV.offT);
    if (!EN.fl) EN.flight(true, t);
    EN.flightSet(t, q.f, q.pan, q.level * (S.speaking ? 0.4 : 1), q.bright);
    if (P.sonar && now >= AV.nextPing && (!dragging || AV.speed > 8)) { EN.screenPing(t + 0.01, x, y, w, h, q.f); AV.nextPing = now + 0.55; }
    stat.flight = { note: q.note, pan: +q.pan.toFixed(2) };
  }
  function onDown(e) {
    var a = $('sx2-ava'); if (!a || !e.target || !a.contains(e.target)) return;
    AV.drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, moved: false, last: 0 };
  }
  function onMove(e) {
    var D = AV.drag; if (!D || e.pointerId !== D.id) return;
    if (!D.moved && Math.hypot(e.clientX - D.x0, e.clientY - D.y0) > 9) { D.moved = true; lastAct = Date.now(); fire('pick', panScr(e.clientX)); haptic(12); AV.lastT = 0; }
    if (D.moved) { var n = performance.now(); if (n - D.last > 30) { D.last = n; avUpdate(e.clientX, e.clientY, true); } }
  }
  function onUp(e) {
    var D = AV.drag; if (!D || e.pointerId !== D.id) return;
    AV.drag = null;
    if (!D.moved) return;
    lastAct = Date.now(); fire('land', panScr(e.clientX)); haptic(18);
    if (P.sonar && ready()) EN.screenPing(CTX.currentTime + 0.14, e.clientX, e.clientY, scrW(), scrH(), null);
    flightOff(220);
  }

  /* ── озвучка реального эхолота ECHOLAB ───────────────────────────────── */
  function onEcho(ev) {
    var dt = (ev && ev.detail) || {};
    stat.echo = dt.type + (dt.band ? ' · ' + dt.band.id : '');
    if (dt.type === 'result' && ready() && dt.peaks && dt.peaks.length) {
      EN.echoMap(CTX.currentTime + 0.05, dt.peaks.slice(0, 5)); flash();
      try { if (window.SXORB) { SXORB.emote('curious', 1.2); SXORB.flare(0.6); } } catch (x) {}
    }
  }

  /* ── чуття (сенсоры): SXSOUND.sense(вид, значение) ──────────────────── */
  function sense(kind, v, v2) {
    SENSE.used[kind] = Date.now();
    switch (kind) {
      case 'light': SENSE.light = v == null ? null : clamp(v, 0, 1); return true;
      case 'tilt':  SENSE.tilt = v == null ? null : clamp(v, -1, 1); return true;
      case 'hue':   if (EN) EN.hueIdx = v == null ? null : Math.floor(((+v % 360) + 360) % 360 / 120); return true;
      case 'heart': SENSE.heart = clamp(+v || 0, 0, 220); return true;
      case 'north': return !!fire('north', 0);
      case 'magnet': return !!fire('magnet', clamp((+v || 0) - 0.5, -0.6, 0.6));
      case 'shake': return !!fire('shake', 0);
      case 'flash': return !!fire('flash', 0);
      case 'online': return !!fire(v ? 'online' : 'offline', 0);
      case 'wifi':  return wifiScene(v);
      case 'rssi':  SENSE.rssi = v == null ? null : clamp(+v, -100, -20); if (v == null) SENSE.nextRssi = 0; return true;
      case 'ble':   SENSE.ble = Array.isArray(v) ? v.slice(0, 12) : []; if (!SENSE.ble.length) SENSE.nextSweep = 0; return true;
      case 'baro':  return baroCue(v);
      case 'prox':  if (v == null) return true; return !!fire(v ? 'near' : 'far', 0);
      case 'net':   if (ready() && !S.sonar && !S.listening && !S.speaking && !S.hidden) { EN.netping(CTX.currentTime + 0.02, +v || 200); flash(); return true; } return false;
      case 'reset': SENSE.light = null; SENSE.tilt = null; SENSE.heart = 0; SENSE.rssi = null; SENSE.ble = []; SENSE.alt = null; if (EN) EN.hueIdx = null; return true;
    }
    return false;
  }
  function quiet() { return ready() && !S.sonar && !S.listening && !S.speaking && !S.hidden; }
  /* Wi‑Fi: список точек из нативного скана → «звёздное небо» (не чаще раза в 6 с) */
  function wifiScene(list) {
    if (!Array.isArray(list) || !list.length || !quiet()) return false;
    var tn = Date.now(); if (lastFire.stars && tn - lastFire.stars < MIN.stars) return false;
    lastFire.stars = tn;
    var L = list.slice().sort(function (a, b) { return (+b.rssi || -100) - (+a.rssi || -100); });
    try { EN.starfield(CTX.currentTime + 0.02, L); } catch (e) { stat.err = String(e && e.message || e); return false; }
    stat.sfx = 'stars'; stat.sfxN++; flash();
    try { if (window.SXORB) SXORB.flare(0.35); } catch (x) {}
    return true;
  }
  /* барометр: высота (м) → подъём/спуск ≥0,8 м в окне 4 с даёт глиссандо вверх/вниз */
  function baroCue(alt) {
    if (alt == null) { SENSE.alt = null; return true; }
    var a = +alt, now = Date.now(); if (a !== a) return false;
    if (SENSE.alt == null || now - SENSE.altT > 4000) { SENSE.alt = a; SENSE.altT = now; return true; }
    var dz = a - SENSE.alt;
    if (Math.abs(dz) >= 0.8) { SENSE.alt = a; SENSE.altT = now; return !!fire(dz > 0 ? 'lift' : 'drop', 0); }
    return true;
  }
  /* локатор сигнала и радар Bluetooth ставятся на планировщик вместе с сердцебиением */
  function senseTick() {
    if (!quiet()) return;
    var t = CTX.currentTime;
    if (SENSE.rssi != null && t >= SENSE.nextRssi) { EN.rssiPing(t + 0.02, SENSE.rssi); SENSE.nextRssi = t + rssiParams(SENSE.rssi).iv; }
    if (SENSE.ble.length && t >= SENSE.nextSweep) {
      EN.sweep(t + 0.02, SENSE.ble); SENSE.nextSweep = t + 4.5; flash();
      try { if (window.SXORB) SXORB.emote('curious', 0.8); } catch (x) {}
    }
  }
  function heartTick() {
    if (!SENSE.heart || !ready()) return;
    var t = CTX.currentTime, per = 60 / SENSE.heart;
    if (SENSE.nextBeat < t) SENSE.nextBeat = t + 0.05;
    while (SENSE.nextBeat < t + 0.5) {
      if (!S.sonar && !S.listening && !S.speaking) EN.sfx('beat', SENSE.nextBeat, 0);
      SENSE.nextBeat += per;
    }
  }

  function transitions(s) {
    if (prev) {
      if (s.listening && !prev.listening) fire('micOn', 0);
      if (!s.listening && prev.listening) fire('micOff', 0);
      if (s.phase !== prev.phase && !AV.drag) {
        if (s.phase === 'go' || s.phase === 'return') moveVoice = fire('move', panX(s.ax));
        else if ((s.phase === 'linger' || s.phase === 'home') && (prev.phase === 'go' || prev.phase === 'return')) fire('arrive', panX(s.ax));
      }
      if (s.emotion === 'startle' && prev.emotion !== 'startle') fire('wake', panX(s.ax));
    }
    if (moveVoice && (s.phase === 'go' || s.phase === 'return')) { try { moveVoice.pan.setTargetAtTime(panX(s.ax), CTX.currentTime, 0.05); } catch (e) {} }
    else moveVoice = null;
    /* полёт сам по себе (SXAVATAR «гуляет»): голос следует за реальной позицией сферы на экране */
    var roaming = (s.phase === 'go' || s.phase === 'return') && !AV.drag;
    if (roaming) { var c = avCenter(); if (c) { AV.roam = true; avUpdate(c.x, c.y, false); } }
    else if (AV.roam) { AV.roam = false; flightOff(0); }
    prev = s;
  }
  function applyDemo(s, k) {
    if (k === 'thinking') s.thinking = true;
    else if (k === 'listening') s.listening = true;
    else if (k === 'speaking') s.speaking = true;
  }

  function tick() {
    if (!EN) return;
    S = readState();
    if (demo && Date.now() > demo.until) demo = null;
    if (demo) applyDemo(S, demo.k);
    pollEvents();
    transitions(S);
    var o = scene(S, P);
    if (!P.on || S.hidden) o.master = 0;
    if (Math.abs(EN.bpm - P.bpm) > 0.01) EN.setTempo(P.bpm, CTX.currentTime);
    EN.mix(o, CTX.currentTime, P);
    if (CTX.state === 'running') { EN.run(CTX.currentTime + LOOK); heartTick(); senseTick(); }
    stat.scene = o.name;
    if (uiVisible()) renderStatus();
  }

  function start() {
    if (EN) return true;
    if (!AC) { stat.err = bi('Web Audio недоступний', 'Web Audio unavailable'); return false; }
    try { CTX = new AC({ latencyHint: 'balanced' }); } catch (e) { try { CTX = new AC(); } catch (e2) { stat.err = String(e2 && e2.message || e2); return false; } }
    try { EN = new Engine(CTX, (Date.now() ^ 0x5a17) >>> 0, P.bpm); }
    catch (e3) { stat.err = String(e3 && e3.message || e3); try { CTX.close(); } catch (x) {} CTX = null; EN = null; return false; }
    EN.setMono(P.mono);
    try { if (CTX.state !== 'running') CTX.resume().catch(function () {}); } catch (e4) {}
    try { var b = CTX.createBuffer(1, 1, CTX.sampleRate), src = CTX.createBufferSource(); src.buffer = b; src.connect(CTX.destination); src.start(0); } catch (e5) {}
    EN.start(CTX.currentTime + 0.12);
    pollEvents();
    S = readState(); prev = S;
    TM = setInterval(tick, 110);
    tick();
    setTimeout(function () { fire('boot', 0); }, 300);
    renderBtn();
    return true;
  }
  function gesture() {
    lastAct = Date.now(); stat.gesture = true;
    if (!P.on || !AC || d.hidden) return;
    if (!EN) { stat.unlockAt = Date.now(); start(); return; }
    try { if (CTX.state !== 'running') CTX.resume().then(renderBtn, function () {}); } catch (e) {}
  }
  function setOn(v) {
    P.on = !!v; save();
    if (P.on) { if (!EN) start(); else { try { CTX.resume().then(renderBtn, function () {}); } catch (e) {} } }
    else if (CTX) { if (EN && EN.fl) EN.flight(false, CTX.currentTime); tick(); setTimeout(function () { if (!P.on && CTX && CTX.state === 'running') CTX.suspend().then(renderBtn, function () {}); }, 450); }
    tick(); renderBtn(); renderUI();
  }
  function setPref(k, v) {
    if (!(k in DEF) || k === 'pv') return false;
    if (k === 'on') { setOn(v); return true; }
    if (k === 'mode') v = ['ambient', 'flow', 'full'].indexOf(v) >= 0 ? v : 'flow';
    else if (k === 'duck') v = clamp(Math.round(+v), 6, 24);
    else if (k === 'bpm') v = clamp(Math.round(+v), 84, 120);
    else if (typeof DEF[k] === 'number') v = clamp(+v, 0, 1);
    else v = !!v;
    P[k] = v; save();
    if (k === 'mono' && EN) EN.setMono(P.mono);
    if (k === 'flight' && !v && EN && EN.fl) EN.flight(false, CTX.currentTime);
    tick(); renderUI();
    return true;
  }
  function onVis() {
    if (!CTX) return;
    if (d.hidden) { if (EN && EN.fl) EN.flight(false, CTX.currentTime); tick(); setTimeout(function () { if (d.hidden && CTX && CTX.state === 'running') CTX.suspend().catch(function () {}); }, 450); }
    else { lastAct = Date.now(); if (P.on) { try { CTX.resume().then(function () { tick(); renderBtn(); }, function () {}); } catch (e) {} } }
  }

  /* ═══ ИНТЕРФЕЙС ══════════════════════════════════════════════════════════ */
  var IC_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z"/><path class="w1" d="M15.4 9.3a4 4 0 0 1 0 5.4"/><path class="w2" d="M18 6.8a7.5 7.5 0 0 1 0 10.4"/></svg>';
  var IC_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>';
  var CSS = [
    '#sxs-btn{flex:none;width:44px;height:44px;border-radius:14px;border:1px solid var(--sx2-line,#2a3560);background:var(--sx2-card,#0e1222);color:var(--sx2-txt,#dde6ff);display:grid;place-items:center;cursor:pointer;padding:0;position:relative;-webkit-tap-highlight-color:transparent;z-index:3}',
    '#sxs-btn svg{width:22px;height:22px}',
    '#sxs-btn.on{color:#7ef0ff;border-color:rgba(0,245,255,.32)}',
    '#sxs-btn.wait .w1,#sxs-btn.wait .w2{opacity:.3}',
    '#sxs-btn.off{color:var(--sx2-mut,#8b94af)}',
    '#sxs-btn i{position:absolute;inset:-1px;border-radius:14px;border:1px solid transparent;pointer-events:none}',
    '#sxs-btn.ping i{animation:sxsPing .6s ease-out}',
    '@keyframes sxsPing{0%{border-color:rgba(168,85,247,.85);transform:scale(1)}100%{border-color:rgba(168,85,247,0);transform:scale(1.18)}}',
    'html.sx2 #sxs-btn{position:absolute;left:12px;top:10px}',
    'html.sx2.sx2-hero #sxs-btn{left:14px;top:8px}',
    'header .hdr-right #sxs-btn{width:36px;height:36px;border-radius:12px;margin-right:6px}',
    '#sxs-card .sxs-seg .btn.on{border-color:#00d4ff!important;color:#7ef0ff!important;background:#0f2f3a!important;box-shadow:0 0 0 1px rgba(0,245,255,.25) inset!important}',
    '#sxs-card .sxs-note{min-height:16px}',
    '@media (prefers-reduced-motion:reduce){#sxs-btn.ping i{animation:none}}'
  ].join('\n');
  function injectCSS() { if ($('sxs-css')) return; var st = d.createElement('style'); st.id = 'sxs-css'; st.textContent = CSS; d.head.appendChild(st); }

  var flashT = 0;
  function flash() {
    var b = $('sxs-btn'); if (!b || Date.now() - flashT < 250) return; flashT = Date.now();
    b.classList.remove('ping'); void b.offsetWidth; b.classList.add('ping');
  }
  function renderBtn() {
    var b = $('sxs-btn'); if (!b) return;
    var running = !!(CTX && CTX.state === 'running'), wait = P.on && !running;
    b.classList.toggle('on', P.on && running); b.classList.toggle('off', !P.on); b.classList.toggle('wait', wait);
    var want = P.on ? 'on' : 'off';
    if (b.dataset.ic !== want) { b.innerHTML = (P.on ? IC_ON : IC_OFF) + '<i></i>'; b.dataset.ic = want; }
    var lab = P.on ? (running ? bi('Звук SYNTHES COR увімкнено. Торкнись, щоб вимкнути; утримуй — налаштування', 'SYNTHES COR sound is on. Tap to mute; hold for settings')
                              : bi('Звук SYNTHES COR чекає першого дотику', 'SYNTHES COR sound waits for the first tap'))
                   : bi('Звук SYNTHES COR вимкнено. Торкнись, щоб увімкнути', 'SYNTHES COR sound is off. Tap to turn on');
    b.setAttribute('aria-label', lab); b.title = lab; b.setAttribute('aria-pressed', String(P.on));
  }
  function openSettings() {
    try { if (window.SXDOCK && SXDOCK.open) SXDOCK.open('system', 'voice'); else if (window.SXCanon) SXCanon.go('system', 'voice'); } catch (e) {}
    setTimeout(function () { mountCard(); var c = $('sxs-card'); if (c && c.scrollIntoView) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 260);
  }
  function shown(el) { return !!(el && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden'); }
  function btnHost() {                                     /* новый интерфейс — #sx2-bar, классический — .hdr-right */
    var bar = $('sx2-bar'), hr = d.querySelector('header .hdr-right');
    if (shown(bar)) return bar;
    if (shown(hr)) return hr;
    return null;
  }
  function placeBtn(b, host) {
    if (!host || b.parentNode === host) return;
    if (host.id === 'sx2-bar') host.appendChild(b); else host.insertBefore(b, host.firstChild);
  }
  function mountBtn() {
    var host = btnHost(), ex = $('sxs-btn');
    if (ex) { placeBtn(ex, host); return !!host; }
    if (!host) return false;
    var b = d.createElement('button'); b.type = 'button'; b.id = 'sxs-btn';
    var hold = 0, held = false;
    b.addEventListener('pointerdown', function () { held = false; clearTimeout(hold); hold = setTimeout(function () { held = true; openSettings(); }, 650); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (t) { b.addEventListener(t, function () { clearTimeout(hold); }); });
    b.addEventListener('click', function (e) {
      e.stopPropagation(); if (held) { held = false; return; }
      if (P.on && Date.now() - (stat.unlockAt || 0) < 600) { renderBtn(); return; }   /* первое касание кнопки только включает звук */
      setOn(!P.on);
    });
    b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    placeBtn(b, host);
    renderBtn();
    return true;
  }

  function row(id, uk, en, iuk, ien) {
    return '<label class="face-row"><input type="checkbox" id="' + id + '"><span><b data-bi-uk="' + uk + '" data-bi-en="' + en + '">' + bi(uk, en) +
           '</b><i data-bi-uk="' + iuk + '" data-bi-en="' + ien + '">' + bi(iuk, ien) + '</i></span></label>';
  }
  function rng_(id, uk, en, min, max, step) {
    return '<label class="face-range"><span data-bi-uk="' + uk + '" data-bi-en="' + en + '">' + bi(uk, en) + '</span>' +
           '<input type="range" class="sxv-rng" id="' + id + '" min="' + min + '" max="' + max + '" step="' + step + '"><b id="' + id + '-v"></b></label>';
  }
  function lb(uk, en) { return '<span class="face-preview-lb" data-bi-uk="' + uk + '" data-bi-en="' + en + '">' + bi(uk, en) + '</span>'; }
  function btn(attr, uk, en) { return '<button type="button" class="btn sm" ' + attr + ' data-bi-uk="' + uk + '" data-bi-en="' + en + '">' + bi(uk, en) + '</button>'; }
  var LEAD_UK = 'Музика синтезується прямо в застосунку (без файлів і мережі) та реагує на реальні стани: думає, слухає, говорить, успіх, помилка. Тягни сферу пальцем — почуєш її голос польоту і відлуння від країв екрана. Звучить після першого дотику.';
  var LEAD_EN = 'Music is synthesized right in the app (no files, no network) and follows real states: thinking, listening, speaking, success, error. Drag the sphere — you will hear its flight voice and echoes from the screen edges. Starts after the first tap.';
  function mountCard() {
    if ($('sxs-card')) return true;
    var host = $('view-voice'); if (!host) return false;
    var c = d.createElement('div'); c.className = 'panel sxv'; c.id = 'sxs-card'; c.style.marginTop = '16px';
    c.innerHTML =
      '<div class="c tl"></div><div class="c tr"></div><div class="c bl"></div><div class="c br"></div>' +
      '<div class="sec-ttl" data-bi-uk="ЗВУК SYNTHES COR" data-bi-en="SYNTHES COR SOUND">' + bi('ЗВУК SYNTHES COR', 'SYNTHES COR SOUND') + '</div>' +
      '<p class="sxv-cfg-lead" data-bi-uk="' + LEAD_UK + '" data-bi-en="' + LEAD_EN + '">' + bi(LEAD_UK, LEAD_EN) + '</p>' +
      '<div class="face-grid">' +
        row('sxs-on', 'Звук увімкнено', 'Sound on', 'Головний вимикач. Те саме робить кнопка-динамік у шапці.', 'Master switch. The speaker button in the header does the same.') +
        row('sxs-flight', 'Голос польоту аватара', 'Avatar flight voice', 'Поки сферу тягнуть або вона летить сама: висота тону — по вертикалі, панорама — по горизонталі.', 'While the sphere is dragged or flies: pitch follows height, panning follows position.') +
        row('sxs-sonar', 'Ехолокація екрана', 'Screen echolocation', 'У польоті сфера шле пінг, відлуння від країв екрана повертається із затримкою за відстанню (симуляція).', 'In flight the sphere pings; echoes from the screen edges return delayed by distance (simulation).') +
        row('sxs-haptic', 'Вібровідгук', 'Haptics', 'Короткий відгук, коли береш і відпускаєш сферу (Android; iPhone не підтримує).', 'A short pulse when you pick up and drop the sphere (Android; iPhone does not support it).') +
        row('sxs-mono', 'Моно', 'Mono', 'Однаковий звук в обох каналах — для одного навушника чи динаміка телефону.', 'Same sound in both channels — for one earbud or a phone speaker.') +
        row('sxs-rest', 'Відпочинок', 'Rest', '3 хв без дотиків — музика тихішає, 10 хв — замовкає до наступного дотику.', '3 min without touches — music softens, 10 min — it stops until the next tap.') +
        row('sxs-nav', 'Звуки навігації', 'Navigation sounds', 'Тихий клік при переході між розділами.', 'A soft click when switching sections.') +
      '</div>' +
      rng_('sxs-master', 'Загальна гучність', 'Master volume', 0, 1, 0.01) +
      rng_('sxs-music', 'Музика', 'Music', 0, 1, 0.01) +
      rng_('sxs-sfx', 'Ефекти й аватар', 'Effects & avatar', 0, 1, 0.01) +
      rng_('sxs-bpm', 'Темп', 'Tempo', 84, 120, 1) +
      rng_('sxs-duck', 'Приглушення під час мовлення', 'Ducking while speaking', 6, 24, 1) +
      '<div class="face-preview sxs-seg">' + lb('РЕЖИМ:', 'MODE:') +
        btn('data-mode="ambient"', 'Ембієнт', 'Ambient') + btn('data-mode="flow"', 'Потік', 'Flow') + btn('data-mode="full"', 'Повний мікс', 'Full mix') + '</div>' +
      '<p class="sxv-cfg-lead sxs-note" id="sxs-mode-note"></p>' +
      '<div class="face-preview">' + lb('ПЕРЕВІРКА:', 'TEST:') +
        btn('data-demo="thinking"', 'думає', 'thinking') + btn('data-demo="listening"', 'слухає', 'listening') + btn('data-demo="speaking"', 'говорить', 'speaking') +
        btn('data-demo="success"', 'успіх', 'success') + btn('data-demo="error"', 'помилка', 'error') + btn('data-demo="flight"', 'політ', 'flight') +
        btn('data-demo="echo"', 'ехо', 'echo') + btn('data-demo="in"', 'вхід', 'input') + btn('data-demo="out"', 'вихід', 'output') +
        btn('data-demo="mem"', 'памʼять', 'memory') + btn('data-demo="tool"', 'інструмент', 'tool') +
        '<button type="button" class="btn sm danger" id="sxs-reset" data-bi-uk="СКИНУТИ" data-bi-en="RESET">' + bi('СКИНУТИ', 'RESET') + '</button>' +
      '</div>' +
      '<p class="sxv-cfg-lead sxs-note" id="sxs-stat"></p>';
    host.appendChild(c);
    $('sxs-on').addEventListener('change', function () { setOn(this.checked); });
    ['mono', 'rest', 'nav', 'flight', 'sonar', 'haptic'].forEach(function (k) {
      $('sxs-' + k).addEventListener('change', function () { setPref(k, this.checked); });
    });
    ['master', 'music', 'sfx', 'duck', 'bpm'].forEach(function (k) {
      $('sxs-' + k).addEventListener('input', function () { setPref(k, +this.value); });
    });
    c.querySelector('.sxs-seg').addEventListener('click', function (e) { var b = e.target.closest('[data-mode]'); if (b) setPref('mode', b.dataset.mode); });
    c.addEventListener('click', function (e) { var b = e.target.closest('[data-demo]'); if (b) api.demo(b.dataset.demo); });
    $('sxs-reset').addEventListener('click', function () { var was = P.on; for (var k in DEF) P[k] = DEF[k]; P.on = was; save(); if (EN) EN.setMono(P.mono); tick(); renderUI(); });
    renderUI();
    return true;
  }
  function uiVisible() { var c = $('sxs-card'); return !!(c && c.offsetParent !== null); }
  var MODE_NOTE = {
    ambient: ['Ембієнт: пед і мерехтіння; поки думає — тихий мотив і арпеджіо. Ритму немає.', 'Ambient: pad and shimmer; a quiet motif and arpeggio while thinking. No beat.'],
    flow: ['Потік: у спокої — пед; поки думає — ритм (бочка, снер на 4, хети), мотив і космічне арпеджіо.', 'Flow: pad at rest; while thinking — beat (kick, snare on 4, hats), motif and cosmic arpeggio.'],
    full: ['Повний мікс: future-house — бочка, снер, хети, повільний бас, арпеджіо, райзери; під мовлення приглушується.', 'Full mix: future-house — kick, snare, hats, slow bass, arpeggio, risers; ducks under speech.']
  };
  var SCENE_UK = { ready: 'готовий', thinking: 'думає', listening: 'слухає', speaking: 'говорить', success: 'успіх', error: 'помилка', sonar: 'ехолот — тиша', rest: 'відпочинок', silent: 'тиша (відпочинок)' };
  function renderUI() {
    renderBtn();
    if (!$('sxs-card')) return;
    $('sxs-on').checked = P.on;
    ['mono', 'rest', 'nav', 'flight', 'sonar', 'haptic'].forEach(function (k) { $('sxs-' + k).checked = !!P[k]; });
    ['master', 'music', 'sfx'].forEach(function (k) { $('sxs-' + k).value = P[k]; $('sxs-' + k + '-v').textContent = Math.round(P[k] * 100) + '%'; });
    $('sxs-duck').value = P.duck; $('sxs-duck-v').textContent = '−' + P.duck + bi(' дБ', ' dB');
    $('sxs-bpm').value = P.bpm; $('sxs-bpm-v').textContent = P.bpm + ' BPM';
    [].forEach.call(d.querySelectorAll('#sxs-card [data-mode]'), function (b) { b.classList.toggle('on', b.dataset.mode === P.mode); b.setAttribute('aria-pressed', String(b.dataset.mode === P.mode)); });
    var mn = MODE_NOTE[P.mode]; $('sxs-mode-note').textContent = bi(mn[0], mn[1]);
    renderStatus();
  }
  function renderStatus() {
    var el = $('sxs-stat'); if (!el) return;
    if (!AC) { el.textContent = bi('Web Audio недоступний у цьому браузері.', 'Web Audio is not available in this browser.'); return; }
    if (!EN) { el.textContent = P.on ? bi('Чекаю на перший дотик — так вимагає браузер.', 'Waiting for the first tap — the browser requires it.') : bi('Звук вимкнено.', 'Sound is off.'); return; }
    var L = EN.live, layers = [];
    if (L.pad) layers.push(bi('пед', 'pad')); if (L.shim) layers.push(bi('мерехтіння', 'shimmer')); if (L.plk) layers.push(bi('мотив', 'motif'));
    if (L.arp) layers.push(bi('арпеджіо', 'arpeggio')); if (L.grv) layers.push(bi('ритм', 'beat')); if (L.bass) layers.push(bi('бас', 'bass'));
    if (EN.fl) layers.push(bi('голос польоту', 'flight voice'));
    var src = []; var s = S.src || {};
    ['orb', 'evt', 'tts', 'rec', 'echo', 'avatar', 'sense'].forEach(function (k) { if (s[k]) src.push({ orb: 'SXORB', evt: 'SXEVT', tts: 'TTS', rec: 'REC', echo: 'ECHO', avatar: 'AVATAR', sense: 'SENSE' }[k]); });
    var nm = stat.scene.replace('+us', '');
    el.textContent = bi('Зараз: ', 'Now: ') + bi(SCENE_UK[nm] || nm, nm) + (stat.scene.indexOf('+us') > 0 ? bi(' · ультразвук: музика нижче 9 кГц', ' · ultrasound: music below 9 kHz') : '') +
      ' · ' + bi('шари: ', 'layers: ') + (layers.join(', ') || '—') + ' · ' + EN.bpm + ' BPM' +
      ' · ' + bi('джерела: ', 'sources: ') + (src.join(', ') || '—') +
      ' · ' + CTX.state + ' ' + Math.round(CTX.sampleRate / 100) / 10 + bi(' кГц', ' kHz') +
      (stat.sfx ? ' · ' + bi('ост. ефект: ', 'last fx: ') + stat.sfx : '') + (stat.err ? ' · ⚠ ' + stat.err : '');
  }

  /* ═══ ДИАГНОСТИКА ════════════════════════════════════════════════════════ */
  function selftest() {
    var rows = [], ok = true;
    function t(n, c, note) { rows.push({ test: n, ok: !!c, note: note || '' }); if (!c) ok = false; }
    var p = { duck: 12, mode: 'ambient' }, pf = { duck: 12, mode: 'flow' }, pu = { duck: 12, mode: 'full' };
    t('01 Web Audio доступний', !!AC);
    t('02 OfflineAudioContext для перевірки', !!OAC);
    t('03 автозапуск: контекст лише після жесту', !EN || stat.gesture || demoStarted, EN ? 'контекст: ' + CTX.state : 'чекаю на перший дотик');
    var sp = scene({ speaking: true }, p);
    t('04 говорить: музика −12 дБ і зріз мовної смуги', Math.abs(20 * Math.log10(sp.music) + 12) < 0.01 && sp.tone <= 2000 && sp.plk === 0 && sp.arp === 0);
    var li = scene({ listening: true, thinking: true }, pf);
    t('05 слухає: лише пед, −8 дБ, зріз 0,8 кГц', li.plk === 0 && li.grv === 0 && li.bass === 0 && li.arp === 0 && li.pad > 0 && li.tone <= 1000);
    var so = scene({ sonar: true, speaking: true }, p);
    t('06 ехолот (чутний діапазон): повна тиша', so.master === 0 && so.sfx === 0 && so.music === 0);
    var su = scene({ sonarUS: true }, pf);
    t('07 ультразвуковий сонар: музика лишається, нижче 9 кГц', su.master > 0 && su.tone <= 9000 && su.pad > 0);
    var th = scene({ thinking: true }, p), tf = scene({ thinking: true }, pf);
    t('08 думає: ембієнт без ритму, потік — ритм і снер на 4', th.plk > 0 && th.grv === 0 && tf.grv > 0 && tf.snare === 1);
    var fu = scene({}, pu);
    t('09 повний мікс: снер 2 і 4, бас, райзери, арпеджіо', fu.snare === 2 && fu.bass > 0 && fu.riser && fu.arp > 0);
    var er = scene({ error: true }, pu);
    t('10 помилка: акцентні шари стихають', er.plk === 0 && er.grv === 0 && er.bass === 0 && er.arp === 0);
    t('11 темп за замовчуванням ' + BPM0 + ' BPM, діапазон 84–120', P.bpm >= 84 && P.bpm <= 120 && (!EN || Math.abs(EN.bpm - P.bpm) < 0.01), 'зараз ' + P.bpm);
    t('12 налаштування зберігаються', (function () { try { localStorage.setItem('__sxs_t', '1'); var r = localStorage.getItem('__sxs_t') === '1'; localStorage.removeItem('__sxs_t'); return r; } catch (e) { return false; } })());
    var src = readState().src;
    t('13 джерела стану підключені', !!(src.tts || src.rec) && !!(src.orb || src.evt), Object.keys(src).join(', '));
    t('14 кнопка-динамік у шапці', !!$('sxs-btn'));
    t('15 картка в «Голос і аватар»', !!$('sxs-card'));
    t('16 планувальник ставить ноти', !EN || EN.notes > 0 || CTX.state !== 'running', EN ? 'нот: ' + EN.notes : '');
    var fq = flightParams(0.5, 0, 2, true), fl = flightParams(0.5, 1, 0, false);
    t('17 голос польоту: вгорі вище, швидше — гучніше', fq.f > fl.f && fq.level > fl.level && fq.note === SCALE[SCALE.length - 1] && fl.note === SCALE[0]);
    t('18 sendMsg не змінено', typeof window.sendMsg === 'function' && String(window.sendMsg).indexOf('SXSOUND') < 0);
    var rA = rssiParams(-35), rB = rssiParams(-90);
    t('19 локатор: сильніший сигнал — частіше, вище, гучніше', rA.iv < rB.iv && rA.note > rB.note && rA.g > rB.g, rA.iv.toFixed(2) + ' с / ' + rB.iv.toFixed(2) + ' с');
    t('20 sense() знає wifi, rssi, ble, baro, prox', ['wifi', 'rssi', 'ble', 'baro', 'prox'].every(function (k) { return String(sense).indexOf("case '" + k + "'") > 0; }));
    var hp = [], hmn = 9, hmx = -9; for (var hi = 0; hi < 200; hi++) { var hv = hashPan(hi.toString(16) + 'f'); hp.push(hv); if (hv < hmn) hmn = hv; if (hv > hmx) hmx = hv; }
    t('21 панорама за хешем: стабільна, в межах ±0,8, розкид на обидва боки', hashPan('a1b2') === hashPan('a1b2') && hmn >= -0.8 - 1e-9 && hmx <= 0.8 + 1e-9 && hmn < -0.55 && hmx > 0.55, hmn.toFixed(2) + '…' + hmx.toFixed(2));
    if (console.table) console.table(rows);
    return { ok: ok, rows: rows, version: V };
  }
  function renderTest() {
    return render({ seconds: 14, timeline: [[0, { thinking: true }], [4, { speaking: true }]], sfx: [[1, 'success'], [2.2, 'in'], [3, 'mem'], [8, 'stars'], [9.4, 'sweep'], [11.2, 'locator'], [11.8, 'near'], [12.2, 'far'], [12.6, 'lift'], [13.2, 'drop']],
                    flightPath: [[5, 0.2, 0.8], [6, 0.8, 0.2], [7, 0.5, 0.5]], echoes: [[6.5, [{ r: 1.2, a: 1 }, { r: 2.4, a: 0.5 }]]] })
      .then(function (b) { var m = measure(b); m.ok = m.nan === 0 && m.peak_dbfs < 0 && m.rms_dbfs > -60; return m; });
  }

  var demoStarted = false;
  var api = {
    V: V, selftest: selftest, renderTest: renderTest, render: render, measure: measure, scene: scene, chords: CH, scale: SCALE, bpm: BPM0,
    _Engine: Engine, _rng: rng, flightParams: flightParams, rssiParams: rssiParams, hashPan: hashPan,
    prefs: function () { return JSON.parse(JSON.stringify(P)); },
    set: setPref, on: function () { setOn(true); }, mute: function () { setOn(false); }, toggle: function () { setOn(!P.on); },
    settings: openSettings, sense: sense,
    cue: function (name, pan) { return !!fire(name, pan || 0); },
    status: function () {
      return { v: V, on: P.on, ctx: CTX ? CTX.state : 'none', sampleRate: CTX ? CTX.sampleRate : null, scene: stat.scene, bpm: EN ? EN.bpm : P.bpm,
               live: EN ? JSON.parse(JSON.stringify(EN.live)) : null, notes: EN ? EN.notes : 0, lastSfx: stat.sfx, sfxCount: stat.sfxN,
               mode: P.mode, sources: S.src || {}, flight: !!(EN && EN.fl), flightInfo: stat.flight || null, echo: stat.echo,
               sense: { light: SENSE.light, tilt: SENSE.tilt, heart: SENSE.heart, hue: EN ? EN.hueIdx : null, rssi: SENSE.rssi, ble: SENSE.ble.length, alt: SENSE.alt }, err: stat.err };
    },
    demo: function (k) {
      if (!EN) { demoStarted = true; if (!start()) return false; }
      if (CTX.state !== 'running') { try { CTX.resume(); } catch (e) {} }
      lastAct = Date.now();
      if (k === 'thinking' || k === 'listening' || k === 'speaking') { demo = { k: k, until: Date.now() + 4000 }; tick(); return true; }
      if (k === 'success') { lastOk = Date.now(); fire('success', panAv(0), true); return true; }
      if (k === 'error') { lastErr = Date.now(); fire('error', panAv(0), true); return true; }
      if (k === 'move' || k === 'flight') {
        var w = false; try { w = !!(window.SXAVATAR && SXAVATAR.wander && SXAVATAR.wander()); } catch (e) {}
        if (!w) {                                              /* без аватара: короткий облёт экрана голосом полёта */
          var pts = [[0.2, 0.75], [0.35, 0.35], [0.7, 0.2], [0.8, 0.6], [0.5, 0.5]], i = 0;
          var iv = setInterval(function () { if (i >= pts.length) { clearInterval(iv); flightOff(150); return; } avUpdate(pts[i][0] * scrW(), pts[i][1] * scrH(), true); i++; }, 280);
        }
        return true;
      }
      if (k === 'echo') { if (ready()) { EN.echoMap(CTX.currentTime + 0.05, [{ r: 0.8, a: 1 }, { r: 1.9, a: 0.6 }, { r: 3.1, a: 0.35 }]); flash(); } return true; }
      if (['in', 'out', 'mem', 'tool', 'toolOk', 'toolErr', 'micOn', 'micOff', 'wake', 'arrive', 'pick', 'land', 'nav', 'boot',
           'north', 'magnet', 'shake', 'flash', 'beat', 'online', 'offline'].indexOf(k) >= 0) { fire(k, panAv(0), true); return true; }
      return false;
    },
    off: function () {
      clearInterval(TM); TM = 0;
      Lsn.forEach(function (l) { try { l[0].removeEventListener(l[1], l[2], l[3]); } catch (e) {} }); Lsn = [];
      try { if (CTX) CTX.close(); } catch (e) {}
      CTX = null; EN = null;
      ['sxs-btn', 'sxs-card', 'sxs-css'].forEach(function (id) { var n = $(id); if (n && n.parentNode) n.parentNode.removeChild(n); });
      delete window.SXSOUND; console.log('[SXSOUND] звуковой слой ' + V + ' снят');
    }
  };
  window.SXSOUND = api;

  function boot() {
    injectCSS();
    mountBtn(); mountCard();
    /* шапка строится позже и меняется при переключении «новий / класичний інтерфейс» — следим, куда ставить кнопку */
    var mt = setInterval(function () { mountBtn(); mountCard(); }, 1500);
    Lsn.push([{ removeEventListener: function () { clearInterval(mt); } }, '', null]);
    ['pointerdown', 'touchend', 'click', 'keydown'].forEach(function (t) { on(d, t, gesture, { capture: true, passive: true }); });
    on(d, 'pointerdown', onDown, { capture: true, passive: true });
    on(d, 'pointermove', onMove, { capture: true, passive: true });
    on(d, 'pointerup', onUp, { capture: true, passive: true });
    on(d, 'pointercancel', onUp, { capture: true, passive: true });
    on(d, 'visibilitychange', onVis);
    on(window, 'pagehide', function () { try { if (CTX && CTX.state === 'running') CTX.suspend(); } catch (e) {} });
    on(window, 'sintez:exchange', function () { lastOk = Date.now(); lastAct = Date.now(); fire('success', panAv(0)); });
    on(window, 'sintez:error', function () { lastErr = Date.now(); fire('error', panAv(0)); });
    on(window, 'sx:echo', onEcho);
    on(d, 'click', function (e) {
      var t = e.target && e.target.closest && e.target.closest('#sx2-dock button, #nav [data-page], #sx2-drawer button, #sx2-drawer a');
      if (t) fire('nav', 0);
    }, true);
    try { new MutationObserver(function () { renderUI(); }).observe(root, { attributes: true, attributeFilter: ['lang'] }); } catch (e) {}
    console.log('[SXSOUND ' + V + '] звук SYNTHES COR готовий · старт після першого дотику · SXSOUND.selftest()');
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 200); }, { once: true });
  else setTimeout(boot, 200);
})();
