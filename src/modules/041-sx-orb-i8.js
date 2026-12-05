
/* ═════════════════════════════════════════════════════════════════════
   SYNTHES ONE · СЛОЙ 2.5.9 «ORB» — живая сфера SYNTHES · сборка 2.5.4

   ЧТО ДЕЛАЕТ СЛОЙ
   В Лобі вместо «лица» с глазами и ртом — объёмная плазменная сфера
   инь-ян (WebGL): свет сверху-слева, блик, светящийся ободок, внутри
   текучая плазма, шов-S между половинами. Ромба в центре нет.
   Сфера не изображает человека: она показывает, что реально происходит
   в системе. Каждое движение привязано к источнику:

     состояние сферы       ← #av-sphere[data-state] — его уже ставят
                             updateSensors(), контур 2.3, мост SXEVT, SXFace.demo
       ready      плазма течёт медленно, ободок дышит
       thinking   поток ×5, половины закручиваются в вихрь (синтез), шов ярче
       listening  верхняя точка светится по РЕАЛЬНОМУ уровню микрофона
                  (SXVoice.REC.level), от неё идут волны
       speaking   нижняя точка пульсирует, пока идёт озвучка (TTS)
       success    вспышка ободка; error — шов краснеет, цвет гаснет
     верхняя точка = ВХОД  ← рост tokIn в SX_ID (через SXWEAR.query),
                             событие MODEL_REQUEST, новое изображение
                             во вложениях — частицы влетают в точку
     нижняя точка = ВЫХОД  ← рост tokOut, MODEL_RESULT, рост текста
                             ответа в чате во время стрима — частицы вылетают
     шов                   ← MEMORY_WRITE: по шву пробегает свет
     ободок                ← TOOL_REQUEST / TOOL_RESULT: искра по кругу
     яркость               ← SXFace: «Яркость и насыщенность»

   Количество частиц растёт как логарифм числа токенов: видно и 10, и 10 000.
   Пока Лобі не на экране, сфера не рисуется и события не копит.

   КАК ВСТРОЕНО
     Холст ставится в тот же .av-wrap, #av-sphere остаётся сверху прозрачным
     и ловит касания: профиль SYNTHES (SXSELF), двойное касание — стоп речи,
     окно голосового ввода переносит сферу целиком. Фото-аватар (.has-photo)
     показывается как раньше — сфера в это время прячется.
     Это и есть window.SYNTHES_AVATAR, которого ждёт мост boot guard 2.5
     (setState / setRole).
     Настройки «Голос і аватар»: раздел «Мимика» становится «Сфера SYNTHES»,
     переключатели рта и моргания скрыты (у сферы их нет), добавлены
     проверки «вход», «выход», «память».

   ЧЕГО СЛОЙ НЕ ДЕЛАЕТ
     Не пишет в localStorage, SX_ID, SXEVT, Memory. Не меняет sendMsg,
     LLMHub, SXROUTE, провайдеров. Нет WebGL — остаётся прежнее лицо.

   Диагностика: SXORB.selftest()  (входит в SYNTHES())
   Проверка:    SXORB.demo('thinking' | 'in' | 'out' | 'mem' | 'img')
   Откат:       SXORB.off()  или удалить этот <script> целиком.
   ═════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.SXORB) return;

  var V = '2.6.0-eyes';
  var d = document, root = d.documentElement;
  var BODY = 0.70;                 /* радиус тела сферы от половины холста */
  var SIZE = 0.74;                 /* (устар.) — теперь см. canvasFrac()/sphFrac() */
  function sphFrac() { return root.classList.contains('sx2') ? 0.80 : 0.62; }   /* диаметр сферы от .av-wrap */
  function canvasFrac() { return sphFrac() / BODY; }
  function $(id) { return d.getElementById(id); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function approach(c, t, dt, tau) { return c + (t - c) * (1 - Math.exp(-dt / tau)); }

  var RM = null;
  try { RM = window.matchMedia('(prefers-reduced-motion: reduce)'); } catch (e) {}

  /* ── шейдер ───────────────────────────────────────────────────────── */
  var VS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.0,1.0);}';
  var FS = [
    'uniform vec2 uRes;uniform float uT,uT2,uTw,uSway,uSeam,uIn,uOut,uImg,uMem,uMemA,uErr,uBloom,uGlow,uBody,uAct;',
    'uniform vec2 uTilt,uRip,uGaze;uniform vec4 uE1,uE2,uGen,uGen2;uniform float uVol,uBlink;',
    'float h3(vec3 p){p=fract(p*0.3183099+vec3(0.71,0.113,0.419));p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}',
    'float n3(vec3 x){vec3 i=floor(x);vec3 f=fract(x);f=f*f*(3.0-2.0*f);',
    ' return mix(mix(mix(h3(i),h3(i+vec3(1.,0.,0.)),f.x),mix(h3(i+vec3(0.,1.,0.)),h3(i+vec3(1.,1.,0.)),f.x),f.y),',
    '  mix(mix(h3(i+vec3(0.,0.,1.)),h3(i+vec3(1.,0.,1.)),f.x),mix(h3(i+vec3(0.,1.,1.)),h3(i+vec3(1.,1.,1.)),f.x),f.y),f.z);}',
    'float fbm(vec3 p){float s=0.0,a=0.5;for(int i=0;i<4;i++){s+=a*n3(p);p=p*2.02+vec3(3.1,1.7,4.3);a*=0.5;}return s;}',
    'vec3 rY(vec3 v,float a){float c=cos(a),s=sin(a);return vec3(c*v.x+s*v.z,v.y,-s*v.x+c*v.z);}',
    'vec3 rX(vec3 v,float a){float c=cos(a),s=sin(a);return vec3(v.x,c*v.y-s*v.z,s*v.y+c*v.z);}',
    'vec2 r2(vec2 v,float a){float c=cos(a),s=sin(a);return vec2(c*v.x-s*v.y,s*v.x+c*v.y);}',
    'vec3 hue(vec3 c,float a){float Y=dot(c,vec3(0.299,0.587,0.114)),I=dot(c,vec3(0.596,-0.274,-0.322)),Q=dot(c,vec3(0.211,-0.523,0.312));float s=sin(a),k=cos(a);float I2=I*k-Q*s,Q2=I*s+Q*k;return clamp(vec3(Y+0.956*I2+0.621*Q2,Y-0.272*I2-0.647*Q2,Y-1.106*I2+1.703*Q2),0.0,1.0);}',
    'vec3 CD,CM,CL,VD,VW,VM,VL,RC,RV;',
    'void pal(){float a=uGen2.z,b=uGen2.w;CD=hue(vec3(0.020,0.080,0.330),a);CM=hue(vec3(0.0,0.831,1.0),a);CL=hue(vec3(0.561,0.980,1.0),a);VD=hue(vec3(0.150,0.030,0.250),b);VW=hue(vec3(0.612,0.129,0.376),b);VM=hue(vec3(0.659,0.333,0.969),b);VL=hue(vec3(0.898,0.545,1.0),b);RC=CM;RV=VM;}',
    'vec2 toQ(vec3 o){float th=acos(clamp(o.z,-1.0,1.0));vec2 dd=o.xy/max(length(o.xy),0.0001);vec2 q=dd*min(th/1.5707963,1.0);float rq=length(q);return r2(q,-1.5707963+uSway+uTw*(1.0-rq)*(1.0-rq));}',
    'void eyeF(vec2 q,vec2 E,float side,vec2 gp,vec3 gc,float sp,float boost,float wink,float px,inout vec3 col){',
    ' vec2 l=vec2(-(q.y-E.y),q.x-E.x); vec2 ec=vec2(-E.y,E.x);',
    ' vec2 g=gp-ec; float gl=length(g); g=g/max(gl,0.0001)*min(gl*0.6,0.05);',
    ' float wd=1.0+uE1.w*0.22; float rx=0.138*uGen.w*wd; float ry=0.118*uGen.w*wd*uBlink*(1.0-wink)+0.006;',
    ' float de=length(vec2(l.x/rx,l.y/ry)); float aa=1.2*px/ry;',
    ' float a=1.0-smoothstep(1.0-aa,1.0+aa,de);',
    ' float yt=ry*(1.0-2.0*uE1.x)+uE1.z*ry*side*(l.x/rx);',
    ' a*=1.0-smoothstep(yt-aa*ry,yt+aa*ry,l.y);',
    ' float yb=-ry+uE1.y*ry*1.9*(1.0-(l.x/rx)*(l.x/rx));',
    ' a*=smoothstep(yb-aa*ry,yb+aa*ry,l.y);',
    ' vec2 v=(l-g)/(0.097*uGen.w); float rr=length(v); float an=atan(v.y,v.x);',
    ' float arms=pow(0.5+0.5*cos(uGen.x*an-uGen.y*log(rr+0.05)+uE2.w*sp),2.5);',
    ' float gal=arms*exp(-rr*1.45)*(0.3+0.7*smoothstep(0.04,0.4,rr));',
    ' float core=exp(-rr*rr*9.0);',
    ' float st=step(uGen2.y,h3(vec3(floor(l*420.0),1.0)))*exp(-rr*0.9)*(0.55+0.45*sin(uT2*3.0+l.x*90.0));',
    ' vec3 ce=vec3(0.006,0.008,0.035)+gc*gal*(1.3+boost)+mix(gc,vec3(1.0),0.6)*core*(1.35+1.3*boost)+vec3(0.9,0.95,1.0)*st*0.75;',
    ' ce*=1.0-0.5*smoothstep(0.6,1.0,de);',
    ' ce+=gc*exp(-pow((de-0.96)/0.07,2.0))*(0.25+0.5*boost);',
    ' vec2 hl=l-vec2(-0.043,0.043)*uGen.w-g*0.35; ce+=vec3(1.0)*exp(-dot(hl,hl)/0.00020)*0.9*uBlink;',
    ' col+=gc*exp(-max(de-1.0,0.0)*7.0)*(0.45+0.5*boost+uE2.z*0.8)*(1.0-a)+gc*uE2.z*0.5*exp(-max(de-1.0,0.0)*2.2)*(1.0-a);',
    ' col=mix(col,ce,a);',
    '}',
    'void main(){',
    ' pal(); float m=min(uRes.x,uRes.y);',
    ' vec2 uv=(gl_FragCoord.xy-0.5*uRes)/(0.5*m);',
    ' vec2 p=uv/uBody; float r=length(p); float px=2.0/(m*uBody);',
    ' float g=clamp((p.x-p.y)*0.5,-1.0,1.0);',
    ' vec3 rimC=mix(RC,RV,smoothstep(-0.8,0.8,g));',
    /* корона: снаружи тела, гаснет к краю холста */
    ' float o=max(r-1.0,0.0); float edge=smoothstep(1.42,1.12,r);',
    ' float up=smoothstep(0.15,1.0,-p.x/max(r,0.001)),dn=smoothstep(0.15,1.0,p.x/max(r,0.001));',
    ' vec3 cc=rimC*exp(-o*4.6)*(0.20+0.40*uAct+0.75*uBloom)',
    '   +CL*uIn*exp(-o*5.5)*up*0.6+VL*uOut*exp(-o*5.5)*dn*0.6+vec3(1.0)*uImg*exp(-o*6.0)*up*0.55;',
    ' cc=mix(cc,vec3(1.0,0.28,0.22)*max(cc.r,max(cc.g,cc.b)),uErr*0.7); cc*=uGlow*edge;',
    ' vec4 body=vec4(0.0);',
    ' if(r<1.0+2.0*px){',
    '  vec3 n=vec3(p,sqrt(max(0.0,1.0-r*r)));',
    '  vec3 ob=rX(rY(n,uTilt.x),uTilt.y);',
    '  float th=acos(clamp(ob.z,-1.0,1.0));',
    '  vec2 dir=ob.xy/max(length(ob.xy),0.0001);',
    '  vec2 q=dir*min(th/1.5707963,1.0);',
    '  float rq=length(q);',
    '  q=r2(q,-1.5707963+uSway+uTw*(1.0-rq)*(1.0-rq));',
    '  float du=length(q-vec2(0.0,0.5)),dd=length(q-vec2(0.0,-0.5));',
    '  float s=min(du-0.5,max(-q.x,-(dd-0.5)));',              /* <0 — фиолетовая половина */
    '  float aa=1.6*px; float mv=smoothstep(-aa,aa,-s);',
    '  float f1=fbm(ob*uGen2.x+vec3(0.0,0.0,uT*0.35));',
    '  float f2=fbm(ob*(uGen2.x*1.714)+vec3(f1*1.7,-f1*1.2,f1*0.8)+vec3(uT*0.21,-uT*0.13,uT*0.17));',
    '  float fil=pow(clamp(f2,0.0,1.0),2.6)*2.0; float k=pow(smoothstep(0.18,0.86,f2),1.35);',
    '  vec3 cy=mix(CD,CM,k)+CL*fil*0.5; vec3 vi=mix(VD,mix(VW,VM,smoothstep(0.3,0.9,k)),k)+VL*fil*0.5;',
    '  float diag=clamp(0.5+0.35*(-p.x+p.y),0.0,1.0);',
    '  cy=mix(cy*0.72,cy*1.05+CL*0.05,diag); vi=mix(vi*0.70,vi*1.04+VL*0.04,diag);',
    '  vec3 col=mix(cy,vi,mv);',
    '  col+=CL*uRip.x*(0.5+0.5*sin(26.0*du-uT2*8.0))*exp(-du*3.5)*0.35;',
    '  col+=VL*uRip.y*(0.5+0.5*sin(26.0*dd-uT2*7.0))*exp(-dd*3.5)*0.35;',
    '  float sw=0.016+0.018*uAct; float seam=exp(-abs(s)/sw);',
    '  vec3 seamC=mix(vec3(0.96,0.97,1.0),vec3(1.0,0.22,0.20),uErr);',
    '  col+=seamC*seam*uSeam*0.85+mix(mix(CL,VL,mv),vec3(1.0,0.25,0.2),uErr)*exp(-abs(s)/(sw*4.0))*uSeam*0.32;',
    '  float yp=1.0-2.0*uMem;',
    '  col+=vec3(0.75,1.0,1.0)*uMemA*exp(-pow((q.y-yp)/0.18,2.0))*(exp(-abs(s)/0.05)*1.6+exp(-abs(s)/0.16)*0.5);',
    '  vec3 L=normalize(vec3(-0.45,0.55,0.70));',
    '  float d0=max(dot(n,L),0.0);float dif=mix(0.62+0.38*d0,0.14+1.0*pow(d0,1.15),uVol);',
    '  float spe=pow(max(dot(reflect(-L,n),vec3(0.0,0.0,1.0)),0.0),26.0);',
    '  float hl=smoothstep(0.75,0.0,length(p-vec2(-0.34,0.46)))*0.12;',
    '  float fr=pow(1.0-n.z,2.4);',
    '  float bnc=pow(max(dot(n,normalize(vec3(0.65,-0.55,0.35))),0.0),2.0);',
    '  float spe2=pow(max(dot(reflect(-L,n),vec3(0.0,0.0,1.0)),0.0),90.0);',
    '  col=col*dif+vec3(1.0)*(spe*(0.45+0.55*uVol)+hl*(1.0+uVol)+spe2*0.9*uVol)+rimC*fr*(0.6+0.5*uAct+0.8*uBloom)*(1.0+1.5*uVol)+rimC*bnc*0.40*uVol+col*0.35*uVol*pow(1.0-n.z,1.6);',
    '  vec3 gvv=normalize(vec3(uGaze*0.8,1.0)); vec2 gq=toQ(rX(rY(gvv,uTilt.x),uTilt.y)); vec2 gpp=vec2(-gq.y,gq.x);',
    '  float pq=px*0.64;',
    '  vec3 gL=mix(mix(CM,CL,0.35),vec3(1.0,0.28,0.22),uErr*0.8),gR=mix(mix(VM,VL,0.35),vec3(1.0,0.28,0.22),uErr*0.8);',
    '  eyeF(q,vec2(0.06,uGen.z),-1.0,gpp,gL,1.0,uIn,uE2.x,pq,col);',
    '  eyeF(q,vec2(0.06,-uGen.z),1.0,gpp,gR,-1.0,uOut,uE2.y,pq,col);',
    '  float lu=dot(col,vec3(0.30,0.59,0.11));',
    '  col=mix(col,vec3(lu)*0.8,0.55*uErr);',
    '  col*=(1.0+0.45*uBloom)*(0.75+0.25*uGlow);',
    '  float a=1.0-smoothstep(1.0-1.5*px,1.0+0.5*px,r);',
    '  body=vec4(clamp(col,0.0,1.0)*a,a);',
    ' }',
    ' float ca=clamp(max(cc.r,max(cc.g,cc.b)),0.0,1.0);',
    ' gl_FragColor=body+vec4(min(cc,vec3(ca)),ca)*(1.0-body.a);',
    '}'
  ].join('\n');

  /* ── поведение по состояниям ──────────────────────────────────────── */
  var PROFILE = {
    ready:     { flow: 0.22, tw: 0.00, seam: 0.42, act: 0.16 },
    thinking:  { flow: 1.10, tw: 1.15, seam: 1.15, act: 0.72 },
    streaming: { flow: 0.95, tw: 0.70, seam: 1.00, act: 0.65 },
    listening: { flow: 0.45, tw: 0.15, seam: 0.65, act: 0.42 },
    speaking:  { flow: 0.55, tw: 0.20, seam: 0.80, act: 0.50 },
    success:   { flow: 0.50, tw: 0.35, seam: 0.95, act: 0.55 },
    error:     { flow: 0.30, tw: 0.00, seam: 1.30, act: 0.40 }
  };

  var S = {
    on: false, gl: null, prog: null, u: {}, prec: '', cv: null, ov: null, oc: null, wrap: null, sph: null,
    raf: 0, last: 0, vis: false, frame: 0, lastDraw: 0, io: null, ro: null, mo: null, timers: [], ls: [],
    dpr: 1, w: 0, h: 0,
    st: 'ready', bridge: '', role: null,
    flow: 0, t2: 0, tw: 0, seamB: 0.5, act: 0.16, sway: 0, tx: 0, ty: 0,
    inP: 0, outP: 0, uIn: 0, uOut: 0, ripIn: 0, ripOut: 0, img: 0, memT: -1, err: 0, bloom: 0,
    parts: [], seq: -1, wear: null, att: -1, chatEl: null, chatLen: 0, outBudget: 0,
    demoState: '', demoUntil: 0, pending: [], settings: null,
    seen: { inTok: 0, outTok: 0, req: 0, res: 0, mem: 0, tool: 0, img: 0, stream: 0 },
    fail: '', lost: false, photo: false
  };
  function on(t, ty, fn, o) { if (!t) return; t.addEventListener(ty, fn, o); S.ls.push([t, ty, fn, o]); }

  function face() { try { return (window.SXFace && SXFace.cfg) ? SXFace.cfg() : null; } catch (e) { return null; } }
  function animOn() { var c = face(); return !c || c.mimic !== false; }
  function reactOn() { var c = face(); return !c || (c.mimic !== false && c.react !== false); }
  function glowCfg() { var c = face(); var g = c ? +c.glow : 1; return isFinite(g) ? clamp(g, 0.3, 1.6) : 1; }
  function reduced() { return !!(RM && RM.matches); }

  /* ── стиль ────────────────────────────────────────────────────────── */
  var CSS = [
    'html.sxorb .av-wrap>.sxorb-cv,html.sxorb .av-wrap>.sxorb-ov{position:absolute;left:50%;top:50%;width:calc(var(--sxorb-cf,.886)*100%);height:calc(var(--sxorb-cf,.886)*100%);' +
      'transform:translate(-50%,-50%);pointer-events:none;z-index:2}',
    'html.sxorb .av-wrap>.sxorb-ov{z-index:3}',
    'html.sxorb .av-sphere:not(.has-photo){width:calc(var(--sxorb-sf,.62)*100%)!important;height:calc(var(--sxorb-sf,.62)*100%)!important;' +
      'background:transparent!important;box-shadow:none!important;z-index:4}',
    'html.sxorb .av-sphere:not(.has-photo):not(.on){border-color:transparent!important}',
    'html.sxorb .av-sphere:not(.has-photo) .av-face{display:none!important}',
    'html.sxorb .av-sphere:focus-visible{outline:2px solid var(--c);outline-offset:4px}',
    'html.sxorb .sxorb-hide{display:none!important}'
  ].join('\n');
  function styleOn() {
    if ($('sxorb-css')) return;
    var s = d.createElement('style'); s.id = 'sxorb-css'; s.textContent = CSS; d.head.appendChild(s);
  }

  /* ── WebGL ────────────────────────────────────────────────────────── */
  function initGL() {
    var opt = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false,
                preserveDrawingBuffer: false, powerPreference: 'low-power' };
    var gl = null;
    try { gl = S.cv.getContext('webgl', opt) || S.cv.getContext('experimental-webgl', opt); } catch (e) {}
    if (!gl) throw new Error('WebGL недоступен');
    var hp = gl.getShaderPrecisionFormat ? gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT) : null;
    var prec = (hp && hp.precision > 0) ? 'highp' : 'mediump';
    function sh(type, src) {
      var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) {
        var m = gl.getShaderInfoLog(s); gl.deleteShader(s); throw new Error('шейдер: ' + m);
      }
      return s;
    }
    var p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, 'precision ' + prec + ' float;\n' + FS));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error('сборка шейдера: ' + gl.getProgramInfoLog(p));
    gl.useProgram(p);
    var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(p, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    var u = {};
    ['uRes', 'uT', 'uT2', 'uTw', 'uSway', 'uTilt', 'uSeam', 'uIn', 'uOut', 'uImg', 'uMem', 'uMemA', 'uErr',
     'uBloom', 'uGlow', 'uBody', 'uAct', 'uRip', 'uGaze', 'uE1', 'uE2', 'uGen', 'uGen2', 'uVol', 'uBlink'].forEach(function (n) { u[n] = gl.getUniformLocation(p, n); });
    S.gl = gl; S.prog = p; S.u = u; S.prec = prec;
  }

  function size() {
    if (!S.wrap || !S.cv) return;
    var cf = canvasFrac();
    try { root.style.setProperty('--sxorb-cf', cf.toFixed(4)); root.style.setProperty('--sxorb-sf', sphFrac().toFixed(4)); } catch (e0) {}
    var css = Math.max(60, Math.round((S.wrap.clientWidth || 0) * cf));
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var px = Math.round(css * dpr);
    if (px === S.w && dpr === S.dpr) return;
    S.dpr = dpr; S.w = S.h = px;
    S.cv.width = S.cv.height = px; S.ov.width = S.ov.height = px;
  }

  function seamValue() {
    var f = (S.st === 'thinking' || S.st === 'error') && animOn() && !reduced()
      ? 0.12 * Math.sin(S.t2 * 31) * Math.sin(S.t2 * 17.3) : 0;
    return S.seamB + f;
  }

  function render() {
    var gl = S.gl; if (!gl || gl.isContextLost() || !S.w) return false;
    var u = S.u;
    gl.viewport(0, 0, S.w, S.h);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(u.uRes, S.w, S.h);
    gl.uniform1f(u.uT, S.flow); gl.uniform1f(u.uT2, S.t2);
    gl.uniform1f(u.uTw, S.tw); gl.uniform1f(u.uSway, S.sway);
    gl.uniform2f(u.uTilt, S.tx, S.ty);
    gl.uniform1f(u.uSeam, seamValue());
    gl.uniform1f(u.uIn, S.uIn); gl.uniform1f(u.uOut, S.uOut); gl.uniform1f(u.uImg, S.img);
    gl.uniform1f(u.uMem, S.memT < 0 ? 0 : S.memT);
    gl.uniform1f(u.uMemA, S.memT < 0 ? 0 : Math.sin(Math.PI * S.memT));
    gl.uniform1f(u.uErr, S.err); gl.uniform1f(u.uBloom, S.bloom);
    gl.uniform1f(u.uGlow, glowCfg()); gl.uniform1f(u.uBody, BODY); gl.uniform1f(u.uAct, S.act);
    gl.uniform2f(u.uRip, S.ripIn, S.ripOut);
    gl.uniform1f(u.uBloom, Math.min(1.5, S.bloom + G.bright));
    gl.uniform1f(u.uVol, G.vol); gl.uniform1f(u.uBlink, E.open); gl.uniform2f(u.uGaze, E.gx, E.gy);
    gl.uniform4f(u.uE1, E.lid, E.smile, E.slant, E.widen); gl.uniform4f(u.uE2, E.wl, E.wr, E.flare, E.phase);
    gl.uniform4f(u.uGen, G.arms, G.twist, G.spread, G.size); gl.uniform4f(u.uGen2, G.plasma, G.star, G.hueA, G.hueB);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    drawParts();
    return true;
  }

  /* ── где на экране точки-каналы (та же геометрия, что в шейдере) ─────── */
  function rotY(v, a) { var c = Math.cos(a), s = Math.sin(a); return [c * v[0] + s * v[2], v[1], -s * v[0] + c * v[2]]; }
  function rotX(v, a) { var c = Math.cos(a), s = Math.sin(a); return [v[0], c * v[1] - s * v[2], s * v[1] + c * v[2]]; }
  function dotPos(which) { return eyePos(which); }   /* 2.6.0: каналы вход/выход — это глаза */

  /* ── частицы и искры (2D поверх сферы) ───────────────────────────────── */
  var MAXP = 90;
  function spawnIn(n, tone) {
    if (!S.vis || !reactOn() || reduced()) return;
    for (var i = 0; i < n && S.parts.length < MAXP; i++) {
      S.parts.push({ k: 'in', t0: S.t2 + i * 0.045, dur: 0.75 + Math.random() * 0.35,
                     a: Math.PI + (Math.random() - 0.5) * 2.3, r: 1.32 + Math.random() * 0.18,
                     c: (Math.random() - 0.5) * 0.9, tone: tone || 'c', z: 0.8 + Math.random() * 0.8 });
    }
  }
  function spawnOut(n, tone) {
    if (!S.vis || !reactOn() || reduced()) return;
    for (var i = 0; i < n && S.parts.length < MAXP; i++) {
      S.parts.push({ k: 'out', t0: S.t2 + i * 0.05, dur: 0.85 + Math.random() * 0.4,
                     a: 0 + (Math.random() - 0.5) * 2.2, r: 1.30 + Math.random() * 0.2,
                     c: (Math.random() - 0.5) * 0.9, tone: tone || 'v', z: 0.8 + Math.random() * 0.8 });
    }
  }
  function spark(tone) {
    if (!S.vis || !reactOn() || reduced() || S.parts.length >= MAXP) return;
    S.parts.push({ k: 'spark', t0: S.t2, dur: 0.75, a: Math.random() * Math.PI * 2, tone: tone || 'c', z: 1 });
  }
  var TONE = { c: [143, 250, 255], v: [229, 139, 255], w: [244, 247, 255], r: [255, 110, 100] };
  function rgba(t, a) { var c = TONE[t] || TONE.c; return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a.toFixed(3) + ')'; }
  function drawParts() {
    var x = S.oc; if (!x) return;
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, S.w, S.h);
    if (!S.parts.length) return;
    var cx = S.w / 2, cy = S.h / 2, R = S.w / 2 * BODY, k = S.dpr;
    var pin = dotPos('in'), pout = dotPos('out');
    x.globalCompositeOperation = 'lighter';
    var keep = [];
    for (var i = 0; i < S.parts.length; i++) {
      var p = S.parts[i], u = (S.t2 - p.t0) / p.dur;
      if (u >= 1) continue;
      keep.push(p);
      if (u < 0) continue;
      if (p.k === 'spark') {
        var a0 = p.a, a1 = p.a + 0.9 * u, al = Math.sin(Math.PI * u);
        x.beginPath(); x.arc(cx, cy, R * 1.07, a0 + 0.9 * u * 0.4, a1);
        x.strokeStyle = rgba(p.tone, 0.75 * al); x.lineWidth = 1.6 * k; x.lineCap = 'round'; x.stroke();
        continue;
      }
      var sx, sy, ex, ey, e, alpha;
      if (p.k === 'in') {
        sx = cx + Math.cos(p.a) * R * p.r; sy = cy + Math.sin(p.a) * R * p.r;
        ex = pin.x; ey = pin.y; e = u * u; alpha = Math.min(1, u * 5) * (u > 0.92 ? (1 - u) / 0.08 : 1);
      } else {
        sx = pout.x; sy = pout.y;
        ex = cx + Math.cos(p.a) * R * p.r; ey = cy + Math.sin(p.a) * R * p.r;
        e = 1 - (1 - u) * (1 - u); alpha = 1 - u;
      }
      var mx = (sx + ex) / 2 + (ey - sy) * p.c * 0.35, my = (sy + ey) / 2 - (ex - sx) * p.c * 0.35;
      var px = (1 - e) * (1 - e) * sx + 2 * (1 - e) * e * mx + e * e * ex;
      var py = (1 - e) * (1 - e) * sy + 2 * (1 - e) * e * my + e * e * ey;
      var rr = (1.2 + p.z) * k;
      var g = x.createRadialGradient(px, py, 0, px, py, rr * 3.2);
      g.addColorStop(0, rgba('w', 0.9 * alpha)); g.addColorStop(0.35, rgba(p.tone, 0.65 * alpha)); g.addColorStop(1, rgba(p.tone, 0));
      x.fillStyle = g; x.beginPath(); x.arc(px, py, rr * 3.2, 0, Math.PI * 2); x.fill();
    }
    S.parts = keep;
    x.globalCompositeOperation = 'source-over';
  }

  /* ── источники ───────────────────────────────────────────────────── */
  /* приоритет как в updateSensors(): думает > слушает > говорит > остальное.
     Запись и речь берём прямо у модуля голоса — это первоисточник; data-state
     даёт успех / ошибку / контур 2.3 / проверки SXFace.demo */
  function currentState() {
    if (!reactOn()) return 'ready';
    if (S.demoState && Date.now() < S.demoUntil) return S.demoState;
    var a = S.sph ? S.sph.getAttribute('data-state') : null;
    try {
      if (window.isTyping === true) return 'thinking';
      if (window.SXVoice && SXVoice.REC && SXVoice.REC.on) return 'listening';
      if (window.SXVoice && SXVoice.TTS && SXVoice.TTS.speaking && a !== 'thinking') return 'speaking';
    } catch (e) {}
    return (a && PROFILE[a]) ? a : 'ready';
  }
  function logN(n) { return Math.log(1 + Math.max(0, n)) / Math.LN2; }
  function tokensIn(n) { var c = clamp(Math.round(logN(n) * 1.4), 1, 22); spawnIn(c, 'c'); S.inP = Math.max(S.inP, Math.min(1.2, 0.45 + c / 22)); }
  function tokensOut(n) { var c = clamp(Math.round(logN(n) * 1.4), 1, 22); spawnOut(c, 'v'); S.outP = Math.max(S.outP, Math.min(1.2, 0.45 + c / 22)); }
  function imageIn() { emote('curious', 1.2); S.img = 1; S.inP = Math.max(S.inP, 0.9); spawnIn(8, 'w'); }
  function memPulse() { if (S.vis && reactOn()) S.memT = 0; }

  function onEvt(e) {
    if (!e || !reactOn()) return;
    try { eyeReact(e); } catch (eE) {}
    try { if (window.SXLEDGER && SXLEDGER.onEvent) SXLEDGER.onEvent(e); } catch (eL) {}
    switch (e.type) {
      case 'MODEL_REQUEST':  S.seen.req++; S.inP = Math.max(S.inP, 0.9); spawnIn(6, 'c'); break;
      case 'MODEL_RESULT':   S.seen.res++; S.outP = Math.max(S.outP, 1.0); spawnOut(8, 'v'); break;
      case 'MEMORY_WRITE':   S.seen.mem++; memPulse(); break;
      case 'TOOL_REQUEST':   S.seen.tool++; spark('c'); break;
      case 'TOOL_RESULT':    S.seen.tool++; spark(e.status === 'ok' ? 'v' : 'r'); break;
      case 'TASK_COMPLETED': if (S.vis) S.bloom = Math.max(S.bloom, 0.9); break;
      case 'TASK_FAILED':    if (S.vis) S.err = Math.max(S.err, 1); break;
    }
  }

  function poll() {
    if (!S.on) return;
    try {
      if (window.SXEVT && typeof SXEVT.list === 'function') {
        var L = SXEVT.list(12) || [];
        if (S.seq < 0) S.seq = L.length ? (+L[L.length - 1].seq || 0) : 0;
        else for (var i = 0; i < L.length; i++) { var e = L[i]; if (e && +e.seq > S.seq) { S.seq = +e.seq; onEvt(e); } }
      }
    } catch (e1) {}
    try {
      if (window.SXWEAR && typeof SXWEAR.query === 'function') {
        var q = SXWEAR.query();
        if (q && q.valid) {
          if (S.wear) {
            var di = q.in - S.wear.in, dout = q.out - S.wear.out;
            if (di > 0) { S.seen.inTok += di; if (reactOn()) tokensIn(di); }
            if (dout > 0) { S.seen.outTok += dout; if (reactOn()) tokensOut(dout); }
          }
          S.wear = { in: q.in, out: q.out };
        }
      }
    } catch (e2) {}
    try {
      var A = window.chatAttachments;
      if (Array.isArray(A)) {
        if (S.att >= 0 && A.length > S.att) {
          for (var j = S.att; j < A.length; j++) {
            var it = A[j], kind = String((it && (it.kind || it.type)) || '');
            if (/image|anim|video/.test(kind)) { S.seen.img++; if (reactOn()) imageIn(); }
          }
        }
        S.att = A.length;
      }
    } catch (e3) {}
    if (S.photo !== !!(S.sph && S.sph.classList.contains('has-photo'))) {
      S.photo = !S.photo;
      S.cv.style.display = S.ov.style.display = S.photo ? 'none' : '';
      kick();
    }
  }

  function watchChat() {
    var box = $('chat-msgs');
    if (!box || !window.MutationObserver) return;
    S.mo = new MutationObserver(function () {
      var last = box.lastElementChild;
      if (!last || !/\bmsg\b/.test(last.className) || !/\ba\b/.test(last.className)) { S.chatEl = last; S.chatLen = 0; return; }
      var len = (last.textContent || '').length;
      if (last !== S.chatEl) { S.chatEl = last; S.chatLen = len; return; }
      var dl = len - S.chatLen; S.chatLen = len;
      if (dl > 0 && S.vis && reactOn()) { S.seen.stream += dl; S.outBudget = Math.min(600, S.outBudget + dl); S.outP = Math.max(S.outP, 0.55); }
    });
    S.mo.observe(box, { childList: true, subtree: true, characterData: true });
  }

  /* ── ГЛАЗА 2.6.0 · «галактики» ─────────────────────────────────────────
     Две точки сферы стали органами чувств: левый (бирюзовый) — ВХОД, правый
     (фиолетовый) — ВЫХОД. Взгляд следит за указателем, за печатью, за
     событиями рантайма; эмоции — веки, прищур, наклон, скорость вращения
     галактики и «пересвет». Всё считается из реальных источников (SXEVT,
     SXVoice, SX_ID, указатель, клавиатура, сеть) — ничего не придумано. */
  var G = { arms: 2, twist: 5.5, spread: 0.29, size: 1.0, plasma: 2.1, star: 0.986, hueA: 0, hueB: 0, vol: 0.7, bright: 0.2 };
  var EMO = {
    neutral:   { lid: 0,    smile: 0,    slant: 0,     widen: 0,    spin: 1.0 },
    happy:     { lid: 0.04, smile: 0.55, slant: 0,     widen: 0.12, spin: 1.7 },
    curious:   { lid: 0,    smile: 0,    slant: -0.12, widen: 0.85, spin: 1.9 },
    thinking:  { lid: 0.26, smile: 0,    slant: 0.12,  widen: -0.15, spin: 3.4 },
    listening: { lid: 0,    smile: 0,    slant: -0.05, widen: 0.6,  spin: 1.5 },
    speaking:  { lid: 0.03, smile: 0.2,  slant: 0,     widen: 0.08, spin: 1.9 },
    sad:       { lid: 0.2,  smile: 0,    slant: -0.6,  widen: -0.2, spin: 0.45 },
    alert:     { lid: 0.12, smile: 0,    slant: 0.55,  widen: 0.2,  spin: 3.8 },
    startle:   { lid: 0,    smile: 0,    slant: -0.1,  widen: 1.3,  spin: 4.5 },
    sleepy:    { lid: 0.68, smile: 0,    slant: 0,     widen: -0.3, spin: 0.25 }
  };
  var E = { lid: 0, smile: 0, slant: 0, widen: 0, spin: 1, open: 1, gx: 0, gy: 0, wl: 0, wr: 0, flare: 0, phase: 0,
            emo: 'neutral', emoUntil: 0, name: 'neutral', nextBlink: 2.5, blinkT: -1, blinkDur: 0.17,
            nextSac: 1, sacX: 0, sacY: 0, lookX: 0, lookY: 0, lookUntil: 0, vx: 0, vy: 0, vUntil: 0,
            winkUntil: 0, winkSide: 0, ptr: { x: 0, y: 0, t: 0 }, act: Date.now(), key: 0, froze: false };

  function emote(name, secs) {
    if (!EMO[name]) return false;
    E.emo = name; E.emoUntil = S.t2 + (secs || 1.2); kick(); return true;
  }
  function lookAt(x, y, secs) { E.lookX = clamp(+x || 0, -1, 1); E.lookY = clamp(+y || 0, -1, 1); E.lookUntil = S.t2 + (secs || 0.8); kick(); }
  function travel(vx, vy, secs) { E.vx = clamp(+vx || 0, -1, 1); E.vy = clamp(+vy || 0, -1, 1); E.vUntil = S.t2 + (secs || 0.4); }
  function wake() {
    var was = (Date.now() - E.act) / 1000 > 45;
    E.act = Date.now();
    if (was) { emote('startle', 0.35); E.flare = Math.max(E.flare, 0.6); setTimeout(function () { emote('curious', 1.0); }, 380); }
  }
  function eyeReact(e) {
    switch (e.type) {
      case 'MODEL_REQUEST':  emote('curious', 0.8); break;
      case 'MODEL_RESULT':   emote('happy', 1.3); E.flare = Math.max(E.flare, 0.5); break;
      case 'MEMORY_WRITE':   E.winkUntil = S.t2 + 0.35; E.winkSide = Math.random() < 0.5 ? -1 : 1; E.flare = Math.max(E.flare, 0.8); break;
      case 'TOOL_REQUEST':   emote('curious', 0.7); lookAt(Math.random() < 0.5 ? -0.9 : 0.9, 0.3, 0.6); break;
      case 'TOOL_RESULT':    if (e.status && e.status !== 'ok') emote('sad', 1.5); break;
      case 'TASK_COMPLETED': emote('happy', 2.0); E.flare = 1; break;
      case 'TASK_FAILED':    emote('sad', 2.5); break;
    }
  }
  function eyeUpdate(dt, st, rec, lvl) {
    var live = reactOn(), calm = reduced() || !animOn();
    var nowMs = Date.now(), idle = (nowMs - E.act) / 1000;
    var base = 'neutral';
    if (live) {
      if (st === 'thinking') base = 'thinking';
      else if (st === 'listening') base = 'listening';
      else if (st === 'speaking' || st === 'streaming') base = 'speaking';
      else if (st === 'success') base = 'happy';
      else if (st === 'error') base = 'alert';
      else if (idle > 45 && !d.hidden) base = 'sleepy';
    }
    var name = (live && S.t2 < E.emoUntil) ? E.emo : base;
    E.name = name;
    var T = EMO[name] || EMO.neutral;
    var k = 1 - Math.exp(-dt / (name === 'sleepy' ? 0.6 : 0.14));
    E.lid += (T.lid - E.lid) * k; E.smile += (T.smile - E.smile) * k; E.slant += (T.slant - E.slant) * k;
    E.widen += (T.widen + (st === 'listening' && rec ? 0.5 * lvl : 0) - E.widen) * k;
    E.spin += (T.spin - E.spin) * k;
    E.phase += dt * 1.4 * E.spin * (calm ? 0.3 : 1);

    if (!calm && live) {
      if (E.blinkT < 0 && S.t2 > E.nextBlink) { E.blinkT = 0; E.blinkDur = name === 'sleepy' ? 0.5 : 0.17; }
      if (E.blinkT >= 0) {
        E.blinkT += dt; var u = E.blinkT / E.blinkDur;
        if (u >= 1) { E.blinkT = -1; E.open = 1; E.nextBlink = S.t2 + (name === 'sleepy' ? 1.2 + Math.random() * 1.8 : 2.4 + Math.random() * 3.6); }
        else E.open = 1 - Math.sin(Math.PI * u);
      }
    } else { E.open = 1; E.blinkT = -1; }

    var wt = S.t2 < E.winkUntil, kw = Math.min(1, dt * 18);
    E.wl += ((wt && E.winkSide < 0 ? 1 : 0) - E.wl) * kw;
    E.wr += ((wt && E.winkSide > 0 ? 1 : 0) - E.wr) * kw;
    E.flare = approach(E.flare, 0, dt, 0.55);

    var tgx = 0, tgy = 0, tau = 0.07;
    if (calm || !live) { tgx = tgy = 0; }
    else if (S.t2 < E.vUntil) { tgx = E.vx; tgy = E.vy; tau = 0.1; }
    else if (S.t2 < E.lookUntil) { tgx = E.lookX; tgy = E.lookY; }
    else if (nowMs - E.key < 2500) { tgx = 0.05; tgy = -0.9; }
    else if (nowMs - E.ptr.t < 7000 && S.cv) {
      var rc = S.cv.getBoundingClientRect(), cx = rc.left + rc.width / 2, cy = rc.top + rc.height / 2;
      var dx = E.ptr.x - cx, dy = cy - E.ptr.y, sc = Math.max(Math.sqrt(dx * dx + dy * dy), 160);
      tgx = dx / sc; tgy = dy / sc;
    }
    else if (name === 'thinking') { tgx = -0.5 + 0.15 * Math.sin(S.t2 * 0.9); tgy = 0.55 + 0.1 * Math.sin(S.t2 * 1.3); tau = 0.25; }
    else if (name === 'sleepy') { tgx = 0; tgy = -0.5; tau = 0.5; }
    else if (name === 'listening' || name === 'speaking') { tgx = 0.04 * Math.sin(S.t2 * 2.1); tgy = 0.03 * Math.sin(S.t2 * 1.7); }
    else {
      if (S.t2 > E.nextSac) {
        var r = Math.random();
        E.sacX = r < 0.4 ? 0 : (Math.random() - 0.5) * 0.7; E.sacY = r < 0.4 ? 0 : (Math.random() - 0.5) * 0.45;
        E.nextSac = S.t2 + 1.2 + Math.random() * 2.6;
      }
      tgx = E.sacX; tgy = E.sacY; tau = 0.09;
    }
    var kg = 1 - Math.exp(-dt / tau);
    E.gx += (tgx - E.gx) * kg; E.gy += (tgy - E.gy) * kg;
  }
  function eyePos(which) {
    var sgn = which === 'in' ? -1 : 1;
    var ex = 0.06, ey = sgn === -1 ? G.spread : -G.spread;      /* точка глаза в системе узора (после поворота) */
    var rq0 = Math.sqrt(ex * ex + ey * ey);
    var a = -Math.PI / 2 + S.sway + S.tw * (1 - rq0) * (1 - rq0);
    var c = Math.cos(-a), s = Math.sin(-a);
    var qx = c * ex - s * ey, qy = s * ex + c * ey;               /* обратный поворот → экранные q */
    var rq = Math.sqrt(qx * qx + qy * qy) || 1e-4, th = rq * Math.PI / 2;
    var o = [qx / rq * Math.sin(th), qy / rq * Math.sin(th), Math.cos(th)];
    var n = rotY(rotX(o, -S.ty), -S.tx);
    var R = S.w / 2 * BODY;
    return { x: S.w / 2 + n[0] * R, y: S.h / 2 - n[1] * R };
  }
  function setGenome(g) {
    if (!g) return false;
    function num(v, lo, hi, def) { v = +v; return isFinite(v) ? clamp(v, lo, hi) : def; }
    G.arms = Math.round(num(g.arms, 2, 6, G.arms)); G.twist = num(g.twist, 3, 9, G.twist);
    G.spread = num(g.spread, 0.24, 0.34, G.spread); G.size = num(g.size, 0.85, 1.15, G.size);
    G.plasma = num(g.plasma, 1.4, 3.0, G.plasma); G.star = num(g.star, 0.96, 0.998, G.star);
    G.hueA = num(g.hueA, -2.5, 2.5, G.hueA); G.hueB = num(g.hueB, -2.5, 2.5, G.hueB);
    if (g.vol != null) G.vol = num(g.vol, 0, 1, G.vol);
    if (g.bright != null) G.bright = num(g.bright, 0, 0.6, G.bright);
    kick(); return true;
  }
  function snapshot(px) {
    if (!S.on || !S.gl || S.lost) return null;
    px = clamp(Math.round(+px || 512), 128, 1024);
    var keep = { w: S.w, h: S.h, tx: S.tx, ty: S.ty, sway: S.sway, tw: S.tw, bloom: S.bloom, err: S.err, uIn: S.uIn, uOut: S.uOut,
                 e: { lid: E.lid, smile: E.smile, slant: E.slant, widen: E.widen, open: E.open, gx: E.gx, gy: E.gy, wl: E.wl, wr: E.wr, flare: E.flare }, parts: S.parts };
    var url = null;
    try {
      S.cv.width = S.cv.height = px; S.w = S.h = px;
      S.tx = 0; S.ty = 0; S.sway = 0; S.tw = 0; S.bloom = 0; S.err = 0; S.uIn = 0; S.uOut = 0; S.parts = [];
      E.lid = E.smile = E.slant = E.widen = E.gx = E.gy = E.wl = E.wr = E.flare = 0; E.open = 1;
      render(); url = S.cv.toDataURL('image/png');
    } catch (e) { url = null; }
    S.tx = keep.tx; S.ty = keep.ty; S.sway = keep.sway; S.tw = keep.tw; S.bloom = keep.bloom; S.err = keep.err;
    S.uIn = keep.uIn; S.uOut = keep.uOut; S.parts = keep.parts;
    for (var kk in keep.e) E[kk] = keep.e[kk];
    S.w = keep.w; S.h = keep.h; S.cv.width = S.cv.height = keep.w; S.ov.width = S.ov.height = keep.w;
    try { render(); } catch (e2) {}
    return url;
  }

  /* ── цикл ────────────────────────────────────────────────────────── */
  function update(dt) {
    var st = currentState();
    if (st !== S.st) {
      if (st === 'success' && S.vis) S.bloom = Math.max(S.bloom, 1);
      S.st = st;
    }
    var P = PROFILE[st] || PROFILE.ready;
    var calm = reduced() || !animOn();
    S.flow += dt * P.flow * (!animOn() ? 0 : calm ? 0.25 : 1);   /* выключатель «Сфера живая» — полная остановка */
    S.t2 += dt;
    S.tw = approach(S.tw, calm ? 0 : P.tw, dt, 0.7);
    S.act = approach(S.act, P.act + (st === 'ready' && !calm ? 0.06 * Math.sin(S.t2 * 2 * Math.PI / 5.5) : 0), dt, 0.45);
    S.seamB = approach(S.seamB, P.seam, dt, 0.35);
    S.sway = calm ? 0 : 0.09 * Math.sin(S.t2 * 0.23);
    S.tx = calm ? 0.10 : 0.22 * Math.sin(S.t2 * 0.13);
    S.ty = calm ? -0.06 : 0.12 * Math.cos(S.t2 * 0.17);

    var rec = false, lvl = 0, spk = false;
    try {
      rec = !!(window.SXVoice && SXVoice.REC && SXVoice.REC.on);
      lvl = rec ? clamp(+SXVoice.REC.level || 0, 0, 1) : 0;
      spk = !!(window.SXVoice && SXVoice.TTS && SXVoice.TTS.speaking);
    } catch (e) {}
    eyeUpdate(dt, st, rec, lvl);
    S.inP = approach(S.inP, 0, dt, 0.9);
    S.outP = approach(S.outP, 0, dt, 0.9);
    var listen = st === 'listening' ? (rec ? 0.30 + 1.5 * lvl : 0.35 + 0.35 * Math.abs(Math.sin(S.t2 * 3.1))) : 0;
    var speak = (st === 'speaking' || (spk && reactOn())) ? 0.45 + 0.45 * Math.abs(Math.sin(S.t2 * 6.1) * Math.sin(S.t2 * 2.3 + 0.7)) : 0;
    S.uIn = Math.max(listen, S.inP, st === 'thinking' ? 0.22 : 0);
    S.uOut = Math.max(speak, S.outP, st === 'streaming' ? 0.5 : 0);
    S.ripIn = approach(S.ripIn, st === 'listening' && !calm ? (rec ? 0.35 + 1.2 * lvl : 0.6) : 0, dt, 0.25);
    S.ripOut = approach(S.ripOut, speak > 0 && !calm ? 0.8 : 0, dt, 0.3);
    S.img = approach(S.img, 0, dt, 0.45);
    S.err = approach(S.err, st === 'error' ? 1 : 0, dt, 0.3);
    S.bloom = approach(S.bloom, 0, dt, 1.1);
    if (S.memT >= 0) { S.memT += dt / 1.2; if (S.memT > 1) S.memT = -1; }
    while (S.outBudget >= 70 && S.parts.length < MAXP) { spawnOut(1, 'v'); S.outBudget -= 70; }
    if (S.pending.length) { var p = S.pending.slice(); S.pending = []; p.forEach(runDemo); }
  }

  function quiet() {
    return S.st === 'ready' && !S.parts.length && S.inP < 0.02 && S.outP < 0.02 && S.memT < 0 &&
           S.bloom < 0.02 && S.img < 0.02 && S.err < 0.02 && S.ripIn < 0.02 && S.ripOut < 0.02;
  }

  function loop(ts) {
    S.raf = 0;
    if (!S.on || !S.gl || S.lost || S.photo || !S.vis || d.hidden) { S.last = 0; return; }
    var dt = S.last ? Math.min(0.05, (ts - S.last) / 1000) : 1 / 60;
    S.last = ts;
    update(dt);
    S.frame++;
    var step = !animOn() ? 15 : quiet() ? 2 : 1;            /* в покое — 30 к/с, без анимации — 4 к/с */
    if (S.frame % step === 0) { render(); S.lastDraw = ts; }
    S.raf = requestAnimationFrame(loop);
  }
  function kick() { if (!S.raf && S.on && S.vis && !d.hidden && !S.lost && !S.photo) S.raf = requestAnimationFrame(loop); }

  /* ── настройки «Голос і аватар» ──────────────────────────────────────── */
  function rowOf(id) { var el = $(id); return el ? el.closest('label') : null; }
  function patchSettings() {
    if (S.settings) return;
    var mimic = $('face-mimic'); if (!mimic) return;
    var panel = mimic.closest('.panel'); if (!panel) return;
    var ttl = panel.querySelector('.sec-ttl');
    var rm = rowOf('face-mimic'), rr = rowOf('face-react');
    var mb = rm && rm.querySelector('b'), ri = rr && rr.querySelector('i');
    S.settings = { ttl: ttl, ttlText: ttl ? ttl.textContent : null, mb: mb, mbText: mb ? mb.textContent : null,
                   ri: ri, riText: ri ? ri.textContent : null, hidden: [], btns: [] };
    if (ttl) ttl.textContent = 'СФЕРА SYNTHES';
    if (mb) mb.textContent = 'Сфера живая';
    if (ri) ri.textContent = 'Сфера меняется по событиям: думает, слушает, говорит, успех, ошибка. Верхняя точка — вход (токены, изображения), нижняя — выход (ответ).';
    ['face-mouth', 'face-blink'].forEach(function (id) {
      var r = rowOf(id); if (r) { r.classList.add('sxorb-hide'); S.settings.hidden.push(r); }
    });
    var row = panel.querySelector('.face-preview');
    if (row) {
      var before = row.querySelector('.danger');
      [['in', 'вход'], ['out', 'выход'], ['mem', 'память']].forEach(function (p) {
        var b = d.createElement('button');
        b.type = 'button'; b.className = 'btn sm sxorb-demo'; b.textContent = p[1];
        b.addEventListener('click', function () { api.demo(p[0]); });
        row.insertBefore(b, before || null); S.settings.btns.push(b);
      });
    }
  }
  function unpatchSettings() {
    var s = S.settings; if (!s) return;
    if (s.ttl && s.ttlText != null) s.ttl.textContent = s.ttlText;
    if (s.mb && s.mbText != null) s.mb.textContent = s.mbText;
    if (s.ri && s.riText != null) s.ri.textContent = s.riText;
    s.hidden.forEach(function (r) { r.classList.remove('sxorb-hide'); });
    s.btns.forEach(function (b) { if (b.parentNode) b.parentNode.removeChild(b); });
    S.settings = null;
  }
  function note(t) { var n = $('face-demo-note'); if (n) n.textContent = t || ''; }

  function runDemo(k) {
    if (k === 'in') tokensIn(1200);
    else if (k === 'out') tokensOut(900);
    else if (k === 'mem') memPulse();
    else if (k === 'img') imageIn();
    else if (k === 'tool') spark('c');
  }

  /* ── монтаж ───────────────────────────────────────────────────────── */
  function mount() {
    var wrap = d.querySelector('.home-avatar .av-wrap') || d.querySelector('.av-wrap');
    var sph = $('av-sphere');
    if (!wrap || !sph || !wrap.contains(sph)) throw new Error('сфера Лобі не найдена');
    S.wrap = wrap; S.sph = sph;
    S.cv = d.createElement('canvas'); S.cv.className = 'sxorb-cv'; S.cv.setAttribute('aria-hidden', 'true');
    S.ov = d.createElement('canvas'); S.ov.className = 'sxorb-ov'; S.ov.setAttribute('aria-hidden', 'true');
    wrap.insertBefore(S.cv, sph); wrap.insertBefore(S.ov, sph);
    S.oc = S.ov.getContext('2d');
    initGL();
    styleOn();
    size();
    root.classList.add('sxorb');
  }
  function unmount() {
    root.classList.remove('sxorb');
    [S.cv, S.ov].forEach(function (c) { if (c && c.parentNode) c.parentNode.removeChild(c); });
    try { var ext = S.gl && S.gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext(); } catch (e) {}
    S.gl = S.prog = S.oc = S.cv = S.ov = null;
    var css = $('sxorb-css'); if (css && css.parentNode) css.parentNode.removeChild(css);
  }

  function boot() {
    if (S.on) return;
    try { mount(); }
    catch (e) {
      S.fail = String(e && e.message || e); unmount();
      console.warn('[SXORB] сфера не включена, остаётся прежний аватар: ' + S.fail);
      return;
    }
    S.on = true;
    on(S.cv, 'webglcontextlost', function (e) { e.preventDefault(); S.lost = true; root.classList.remove('sxorb'); });
    on(S.cv, 'webglcontextrestored', function () {
      try { initGL(); S.lost = false; root.classList.add('sxorb'); kick(); } catch (e) { S.fail = String(e && e.message || e); }
    });
    if (window.IntersectionObserver) {
      S.io = new IntersectionObserver(function (en) {
        var v = false; en.forEach(function (x) { if (x.isIntersecting) v = true; });
        S.vis = v; if (v) { size(); kick(); } else S.parts = [];
      }, { threshold: 0.01 });
      S.io.observe(S.cv);
    } else { S.vis = true; }
    if (window.ResizeObserver) { S.ro = new ResizeObserver(function () { size(); if (!S.raf && S.gl) render(); }); S.ro.observe(S.wrap); }
    else on(window, 'resize', size);
    on(d, 'visibilitychange', function () { if (!d.hidden) { wake(); kick(); } });
    on(window, 'pointermove', function (ev) { E.ptr.x = ev.clientX; E.ptr.y = ev.clientY; E.ptr.t = Date.now(); wake(); }, { passive: true });
    on(window, 'pointerdown', function (ev) {
      E.ptr.x = ev.clientX; E.ptr.y = ev.clientY; E.ptr.t = Date.now(); wake();
      if (S.wrap && ev.target && S.wrap.contains(ev.target) && reactOn()) { emote('startle', 0.3); E.flare = 1; S.bloom = Math.max(S.bloom, 0.7); setTimeout(function () { emote('happy', 1.4); }, 320); }
    }, { passive: true });
    on(window, 'keydown', function () { E.key = Date.now(); wake(); }, true);
    on(window, 'scroll', function () { E.act = Date.now(); }, { passive: true, capture: true });
    on(window, 'offline', function () { emote('sad', 4); });
    on(window, 'online', function () { emote('happy', 1.6); E.flare = 0.8; });
    S.timers.push(setInterval(poll, 250));
    poll();
    watchChat();
    patchSettings();
    S.timers.push(setInterval(patchSettings, 1500));
    kick();
    console.log('[SXORB ' + V + '] сфера SYNTHES: WebGL (' + S.prec + ') · вход/выход по SX_ID и SXEVT · откат: SXORB.off()');
  }

  /* ── диагностика ──────────────────────────────────────────────────── */
  function selftest() {
    var rows = [], ok = true;
    function t(n, c, dt) { rows.push({ test: n, ok: !!c, detail: dt || '' }); if (!c) ok = false; }
    t('01 стиль слоя внедрён', !!$('sxorb-css') || !S.on, S.on ? '' : 'слой не включён: ' + S.fail);
    t('02 WebGL и шейдер', !!(S.gl && S.prog && !S.lost) || !S.on, S.gl ? 'точность: ' + S.prec : S.fail);
    t('03 холст в .av-wrap, лицо скрыто', !S.on || !!(S.wrap && S.wrap.contains(S.cv) && root.classList.contains('sxorb')),
      S.photo ? 'сейчас показано фото-аватар' : '');
    var px = null;
    if (S.on && S.gl && !S.lost && S.w) {
      try {
        render();
        var buf = new Uint8Array(4);
        S.gl.readPixels(Math.floor(S.w / 2), Math.floor(S.h / 2), 1, 1, S.gl.RGBA, S.gl.UNSIGNED_BYTE, buf);
        px = buf[3];
      } catch (e) { px = -1; }
    }
    t('04 кадр рисуется (центр сферы непрозрачен)', !S.on || px === 255, px == null ? '' : 'альфа в центре: ' + px);
    t('05 состояние берётся из #av-sphere[data-state]', !S.on || !!S.sph, 'сейчас: ' + S.st + (reactOn() ? '' : ' (реакция выключена в настройках)'));
    t('06 мост SYNTHES_AVATAR подключён', window.SYNTHES_AVATAR === api, 'последний вызов моста: ' + (S.bridge || 'ещё не было'));
    t('07 вход/выход: SX_ID через SXWEAR', !!(window.SXWEAR && SXWEAR.query), S.wear ? 'вход ' + S.wear.in + ' · выход ' + S.wear.out : 'нет данных');
    t('08 события рантайма: SXEVT', !!(window.SXEVT && SXEVT.list), 'последний seq: ' + S.seq);
    t('09 пауза вне экрана', !!S.io || !window.IntersectionObserver, S.vis ? 'сейчас на экране' : 'сейчас не рисуется');
    t('10 sendMsg и провайдеры не тронуты', typeof window.sendMsg === 'function' && String(window.sendMsg).indexOf('SXORB') < 0);
    if (console.table) console.table(rows);
    return { ok: ok, rows: rows, version: V, seen: S.seen };
  }

  function off() {
    S.on = false;
    if (S.raf) cancelAnimationFrame(S.raf); S.raf = 0;
    S.timers.forEach(function (x) { clearInterval(x); }); S.timers = [];
    [S.io, S.ro, S.mo].forEach(function (o) { try { if (o) o.disconnect(); } catch (e) {} });
    S.io = S.ro = S.mo = null;
    S.ls.forEach(function (l) { try { l[0].removeEventListener(l[1], l[2], l[3]); } catch (e) {} }); S.ls = [];
    unpatchSettings();
    unmount();
    if (window.SYNTHES_AVATAR === api) delete window.SYNTHES_AVATAR;
    delete window.SXORB;
    console.log('[SXORB] слой ' + V + ' снят · в Лобі вернулось прежнее лицо-аватар');
  }

  var api = {
    V: V, selftest: selftest, off: off,
    /* контракт моста boot guard 2.5: idle | thinking | streaming | success | error */
    setState: function (name) {
      S.bridge = String(name || '');
      if (name === 'streaming') S.outP = Math.max(S.outP, 0.6);
      if (name === 'success' && S.vis) S.bloom = Math.max(S.bloom, 1);
      kick();
    },
    setRole: function (id) { S.role = id || null; },
    demo: function (k) {
      if (PROFILE[k]) {
        S.demoState = k; S.demoUntil = Date.now() + 3000;
        note('Состояние «' + k + '» показано на сфере в Лобі. Вернётся через 3 с.');
      } else if (['in', 'out', 'mem', 'img', 'tool'].indexOf(k) >= 0) {
        if (S.vis) runDemo(k); else S.pending.push(k);
        var nm = { in: 'вход: частицы влетают в верхнюю точку', out: 'выход: частицы вылетают из нижней точки',
                   mem: 'память: свет пробегает по шву', img: 'изображение: вспышка верхней точки', tool: 'инструмент: искра по ободку' }[k];
        note('Проверка — ' + nm + (S.vis ? '.' : '. Откройте Лобі — покажу там.'));
      } else return false;
      kick(); return true;
    },
    status: function () { return { on: S.on, state: S.st, visible: S.vis, particles: S.parts.length, fail: S.fail, seen: S.seen, emotion: E.name, genome: JSON.parse(JSON.stringify(G)) }; },
    emote: emote, lookAt: lookAt, travel: travel, setGenome: setGenome, genome: function () { return JSON.parse(JSON.stringify(G)); },
    snapshot: snapshot, emotions: function () { return Object.keys(EMO); },
    flare: function (v) { E.flare = clamp(+v || 1, 0, 1.5); S.bloom = Math.max(S.bloom, 0.8); kick(); },
    canvas: function () { return S.cv; }, setVolume: function (v) { G.vol = clamp(+v, 0, 1); kick(); }
  };
  window.SXORB = api;
  if (!window.SYNTHES_AVATAR) window.SYNTHES_AVATAR = api;

  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 60); }, { once: true });
  else setTimeout(boot, 60);
})();
