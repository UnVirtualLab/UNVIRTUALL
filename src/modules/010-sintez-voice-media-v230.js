
/* ══════════════════════════════════════════════════════════════════════════════
   SYNTHES ONE · VOICE LINK + MEDIA INGEST
   • голосовые сообщения с агентом во вкладке АВАТАР: запись → STT → LLM → TTS
   • чтение медиа: изображения, видео (кадры), GIF/анимация, аудио, PDF,
     DOCX/XLSX/PPTX, текст/код — с реальной передачей картинок в vision-модель
   Зависимости: только браузер. Внешний CDN — только pdf.js и только по факту
   загрузки PDF (lazy, с деградацией при отсутствии сети).
══════════════════════════════════════════════════════════════════════════════ */
(function SINTEZ_VOICE_MEDIA(){
'use strict';

const V = '2.3.0';
if (window.__SXV__) return;
window.__SXV__ = V;

/* ── конфиг ─────────────────────────────────────────────────────────────── */
const CFGK = 'sx:voice:cfg:v1';
const DEF = {
  tts: true, rate: 1.02, pitch: 1.0, voiceURI: '', lang: 'ru-RU',
  handsfree: false, stt: 'auto', frames: 6, autoSend: true
};
let CFG = Object.assign({}, DEF);
try { Object.assign(CFG, JSON.parse(localStorage.getItem(CFGK) || '{}')); } catch (_) {}
CFG.handsfree=false; CFG.lang='uk-UA';
const saveCfg = () => { try { localStorage.setItem(CFGK, JSON.stringify(CFG)); } catch (_) {} };

/* ── утилиты ────────────────────────────────────────────────────────────── */
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const nl2br = s => esc(s).replace(/\n/g, '<br>');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const kb = n => n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(2) + ' MB';
const mmss = s => {
  if (!isFinite(s) || s < 0) s = 0;
  const m = Math.floor(s / 60), r = Math.floor(s % 60);
  return m + ':' + String(r).padStart(2, '0');
};
function once(el, ev, ms) {
  return new Promise((res, rej) => {
    let t = null;
    const ok = e => { clearTimeout(t); el.removeEventListener('error', bad); res(e); };
    const bad = e => { clearTimeout(t); el.removeEventListener(ev, ok); rej(new Error(ev + ': источник не читается')); };
    el.addEventListener(ev, ok, { once: true });
    el.addEventListener('error', bad, { once: true });
    if (ms) t = setTimeout(() => { el.removeEventListener(ev, ok); el.removeEventListener('error', bad); rej(new Error('таймаут ' + ev)); }, ms);
  });
}
/* доступ к let-глобалам основного скрипта: они в глобальной лексической
   области, но не на window — поэтому прямая ссылка + защита от ReferenceError */
function hist() { try { return Array.isArray(chatHistory) ? chatHistory : []; } catch (_) { return []; } }
function busy() { try { return !!isTyping; } catch (_) { return false; } }
function attachStore() { try { return Array.isArray(chatAttachments) ? chatAttachments : null; } catch (_) { return null; } }

/* ── IndexedDB: хранилище голосовых сообщений ───────────────────────────── */
const IDB = (() => {
  const NAME = 'sintez-voice', STORE = 'msgs', CAP = 40;
  let dbp = null;
  function open() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      let rq;
      try { rq = indexedDB.open(NAME, 1); } catch (e) { return rej(e); }
      rq.onupgradeneeded = () => {
        const db = rq.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
      };
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => rej(rq.error);
    }).catch(e => { dbp = null; throw e; });
    return dbp;
  }
  async function tx(mode, fn) {
    const db = await open();
    return new Promise((res, rej) => {
      const t = db.transaction(STORE, mode), s = t.objectStore(STORE);
      let rq = null;
      try { rq = fn(s); } catch (e) { return rej(e); }
      t.oncomplete = () => res(rq && 'result' in rq ? rq.result : undefined);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error || new Error('idb abort'));
    });
  }
  async function all() {
    try { return ((await tx('readonly', s => s.getAll())) || []).sort((a, b) => a.ts - b.ts); }
    catch (_) { return []; }
  }
  async function prune() {
    const rows = await all();
    if (rows.length <= CAP) return;
    const kill = rows.slice(0, rows.length - CAP).map(r => r.id);
    try { await tx('readwrite', s => { kill.forEach(k => s.delete(k)); return null; }); } catch (_) {}
  }
  return {
    all,
    async put(rec) { try { await tx('readwrite', s => s.put(rec)); await prune(); } catch (_) {} },
    async clear() { try { await tx('readwrite', s => s.clear()); } catch (_) {} }
  };
})();

/* ══════════════════════════════════════════════════════════════════════════
   ZIP (DecompressionStream) — DOCX / XLSX / PPTX без внешних библиотек
══════════════════════════════════════════════════════════════════════════ */
async function inflateRaw(u8) {
  if (typeof DecompressionStream !== 'function') throw new Error('DecompressionStream не поддерживается');
  const st = new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(st).arrayBuffer());
}
async function unzip(buf, want) {
  const u8 = new Uint8Array(buf), dv = new DataView(buf);
  let eocd = -1;
  const min = Math.max(0, u8.length - 66000);
  for (let i = u8.length - 22; i >= min; i--) { if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; } }
  if (eocd < 0) throw new Error('ZIP: конец каталога не найден');
  const count = dv.getUint16(eocd + 10, true);
  let off = dv.getUint32(eocd + 16, true);
  const dec = new TextDecoder('utf-8'), out = new Map();
  for (let i = 0; i < count && off + 46 <= u8.length; i++) {
    if (dv.getUint32(off, true) !== 0x02014b50) break;
    const method = dv.getUint16(off + 10, true);
    const csize = dv.getUint32(off + 20, true);
    const nlen = dv.getUint16(off + 28, true);
    const elen = dv.getUint16(off + 30, true);
    const clen = dv.getUint16(off + 32, true);
    const lho = dv.getUint32(off + 42, true);
    const name = dec.decode(u8.subarray(off + 46, off + 46 + nlen));
    off += 46 + nlen + elen + clen;
    if (want && !want(name)) continue;
    if (lho + 30 > u8.length) continue;
    const dstart = lho + 30 + dv.getUint16(lho + 26, true) + dv.getUint16(lho + 28, true);
    const raw = u8.subarray(dstart, dstart + csize);
    try {
      if (method === 0) out.set(name, raw);
      else if (method === 8) out.set(name, await inflateRaw(raw));
    } catch (_) { /* повреждённая запись — пропускаем, остальные читаем */ }
  }
  return out;
}
const XML = {
  txt(x) {
    return x.replace(/<[^>]+>/g, ' ')
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'").replace(/&amp;/g, '&')
      .replace(/[ \t]{2,}/g, ' ').trim();
  },
  all(x, tag) {
    const re = new RegExp('<' + tag + '[^>]*>([\\s\\S]*?)</' + tag + '>', 'g');
    const out = []; let m;
    while ((m = re.exec(x))) out.push(m[1]);
    return out;
  }
};
async function officeText(file) {
  const buf = await file.arrayBuffer();
  const n = file.name.toLowerCase();
  if (n.endsWith('.docx')) {
    const z = await unzip(buf, p => p === 'word/document.xml');
    const raw = z.get('word/document.xml');
    if (!raw) throw new Error('DOCX: word/document.xml отсутствует');
    const xml = new TextDecoder('utf-8').decode(raw)
      .replace(/<\/w:p>/g, '\n').replace(/<w:br[^>]*>/g, '\n').replace(/<\/w:tr>/g, '\n').replace(/<\/w:tc>/g, '\t');
    return { text: XML.txt(xml).replace(/\n{3,}/g, '\n\n'), note: 'DOCX распакован локально' };
  }
  if (n.endsWith('.xlsx') || n.endsWith('.xlsm')) {
    const z = await unzip(buf, p => p === 'xl/sharedStrings.xml' || /^xl\/worksheets\/sheet\d+\.xml$/.test(p));
    const td = new TextDecoder('utf-8');
    const shared = z.has('xl/sharedStrings.xml')
      ? XML.all(td.decode(z.get('xl/sharedStrings.xml')), 'si').map(si => XML.all(si, 'a:t').concat(XML.all(si, 't')).map(XML.txt).join(''))
      : [];
    const sheets = [...z.keys()].filter(k => k.startsWith('xl/worksheets/')).sort();
    let text = '';
    sheets.slice(0, 3).forEach(sk => {
      const rows = XML.all(td.decode(z.get(sk)), 'row').slice(0, 300);
      text += '\n# ' + sk.split('/').pop() + '\n';
      rows.forEach(r => {
        const cells = [];
        const re = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
        let m;
        while ((m = re.exec(r))) {
          const attrs = m[1] || '', body = m[2];
          if (body === undefined) { cells.push(''); continue; }
          const t = (/\bt="([^"]+)"/.exec(attrs) || [])[1] || 'n';
          const v = XML.all(body, 'v')[0];
          if (t === 's' && v !== undefined) cells.push(shared[+XML.txt(v)] || '');
          else if (t === 'inlineStr' || t === 'str') cells.push(XML.all(body, 't').map(XML.txt).join('') || (v !== undefined ? XML.txt(v) : ''));
          else if (t === 'b' && v !== undefined) cells.push(XML.txt(v) === '1' ? 'ИСТИНА' : 'ЛОЖЬ');
          else cells.push(v !== undefined ? XML.txt(v) : '');
        }
        if (cells.some(c => c !== '')) text += cells.join('\t') + '\n';
      });
    });
    return { text: text.trim(), note: 'XLSX: до 3 листов × 300 строк' };
  }
  if (n.endsWith('.pptx')) {
    const z = await unzip(buf, p => /^ppt\/slides\/slide\d+\.xml$/.test(p));
    const td = new TextDecoder('utf-8');
    const keys = [...z.keys()].sort((a, b) => (+a.replace(/\D/g, '')) - (+b.replace(/\D/g, '')));
    let text = '';
    keys.forEach((k, i) => {
      const body = XML.all(td.decode(z.get(k)), 'a:t').map(XML.txt).filter(Boolean);
      if (body.length) text += '\n— слайд ' + (i + 1) + ' —\n' + body.join('\n') + '\n';
    });
    return { text: text.trim(), note: 'PPTX: текст слайдов' };
  }
  throw new Error('формат не поддержан');
}

/* ══════════════════════════════════════════════════════════════════════════
   MEDIA INGEST — изображения / видео / GIF / аудио / PDF / офис / текст
══════════════════════════════════════════════════════════════════════════ */
const IMG_MAX = 1024, FRAME_MAX = 768, JPEG_Q = 0.72, TEXT_CAP = 14000;

function canvasOf(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function fit(w, h, max) { const k = Math.min(1, max / Math.max(w, h)); return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))]; }

async function shrinkImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await (img.decode ? img.decode() : once(img, 'load', 15000));
    const [w, h] = fit(img.naturalWidth, img.naturalHeight, IMG_MAX);
    const cv = canvasOf(w, h);
    cv.getContext('2d').drawImage(img, 0, 0, w, h);
    const png = /png$/i.test(file.type);
    return {
      data: cv.toDataURL(png ? 'image/png' : 'image/jpeg', JPEG_Q),
      mime: png ? 'image/png' : 'image/jpeg',
      w: img.naturalWidth, h: img.naturalHeight
    };
  } finally { URL.revokeObjectURL(url); }
}

/* точные кадры анимации через WebCodecs, если доступно */
async function animFramesDecoder(file, n) {
  if (typeof window.ImageDecoder !== 'function') return null;
  try {
    const dec = new window.ImageDecoder({ data: await file.arrayBuffer(), type: file.type || 'image/gif' });
    await dec.tracks.ready;
    const track = dec.tracks.selectedTrack;
    const total = track && track.frameCount ? track.frameCount : 1;
    const step = Math.max(1, Math.floor(total / n));
    const out = [];
    for (let i = 0; i < total && out.length < n; i += step) {
      const { image } = await dec.decode({ frameIndex: i });
      const [w, h] = fit(image.displayWidth, image.displayHeight, FRAME_MAX);
      const cv = canvasOf(w, h);
      cv.getContext('2d').drawImage(image, 0, 0, w, h);
      out.push({ data: cv.toDataURL('image/jpeg', JPEG_Q), mime: 'image/jpeg', label: 'кадр ' + (i + 1) + '/' + total });
      image.close && image.close();
    }
    dec.close && dec.close();
    return { frames: out, total };
  } catch (_) { return null; }
}

/* сэмплирование анимации через живой <img> (fallback) */
async function animFramesSampled(file, n) {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;
  img.style.cssText = 'position:fixed;left:-10000px;top:0;opacity:.01;pointer-events:none;z-index:-1';
  document.body.appendChild(img);
  try {
    await (img.decode ? img.decode() : once(img, 'load', 15000));
    const [w, h] = fit(img.naturalWidth, img.naturalHeight, FRAME_MAX);
    const cv = canvasOf(w, h), ctx = cv.getContext('2d');
    const out = [];
    for (let i = 0; i < n; i++) {
      ctx.drawImage(img, 0, 0, w, h);
      out.push({ data: cv.toDataURL('image/jpeg', JPEG_Q), mime: 'image/jpeg', label: 'сэмпл ' + (i + 1) });
      await sleep(230);
    }
    return { frames: out, total: null };
  } finally { img.remove(); URL.revokeObjectURL(url); }
}

async function videoFrames(file, n) {
  const url = URL.createObjectURL(file);
  const v = document.createElement('video');
  v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
  try {
    await once(v, 'loadedmetadata', 20000);
    let dur = v.duration;
    if (!isFinite(dur) || dur <= 0) {           // webm без длительности в заголовке
      v.currentTime = 1e6;
      await Promise.race([once(v, 'timeupdate', 4000).catch(() => {}), sleep(1200)]);
      dur = isFinite(v.duration) ? v.duration : (v.currentTime || 0);
      v.currentTime = 0;
    }
    const [w, h] = fit(v.videoWidth || 640, v.videoHeight || 360, FRAME_MAX);
    const cv = canvasOf(w, h), ctx = cv.getContext('2d');
    const frames = [];
    const times = [];
    for (let i = 0; i < n; i++) times.push(dur > 0.4 ? Math.min(dur - 0.05, (dur * (i + 0.5)) / n) : 0);
    for (const t of times) {
      try {
        v.currentTime = t;
        await once(v, 'seeked', 8000);
        ctx.drawImage(v, 0, 0, w, h);
        frames.push({ data: cv.toDataURL('image/jpeg', JPEG_Q), mime: 'image/jpeg', label: mmss(t) });
      } catch (_) { /* нечитаемая позиция — пропуск */ }
    }
    return { frames, dur, w: v.videoWidth, h: v.videoHeight };
  } finally { v.src = ''; URL.revokeObjectURL(url); }
}

let pdfjsP = null;
function ensurePdfJs() {
  if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
  if (pdfjsP) return pdfjsP;
  const CDN = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
  pdfjsP = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = CDN + 'pdf.min.js';
    s.onload = () => {
      try { window.pdfjsLib.GlobalWorkerOptions.workerSrc = CDN + 'pdf.worker.min.js'; } catch (_) {}
      res(window.pdfjsLib);
    };
    s.onerror = () => rej(new Error('pdf.js недоступен (нет сети)'));
    document.head.appendChild(s);
  }).catch(e => { pdfjsP = null; throw e; });
  return pdfjsP;
}
async function pdfRead(file) {
  const lib = await ensurePdfJs();
  const doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages = doc.numPages;
  let text = '';
  for (let p = 1; p <= Math.min(pages, 40) && text.length < TEXT_CAP; p++) {
    const c = await (await doc.getPage(p)).getTextContent();
    text += '\n— стр. ' + p + ' —\n' + c.items.map(i => i.str).join(' ').replace(/\s{2,}/g, ' ').trim();
  }
  const images = [];
  if (text.replace(/\s|—|стр\.|\d/g, '').length < 120) {   // скан без текстового слоя → рендерим страницы
    for (let p = 1; p <= Math.min(pages, 3); p++) {
      const page = await doc.getPage(p);
      const vp0 = page.getViewport({ scale: 1 });
      const scale = Math.min(2, FRAME_MAX / Math.max(vp0.width, vp0.height) * 1.6);
      const vp = page.getViewport({ scale });
      const cv = canvasOf(Math.round(vp.width), Math.round(vp.height));
      await page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
      images.push({ data: cv.toDataURL('image/jpeg', 0.78), mime: 'image/jpeg', label: 'стр. ' + p });
    }
  }
  return { text: text.trim(), pages, images };
}

/* 0.1.0 · SXBLK — файлы сессии и блоки по запросу (развитие 0.0.9-patch4).
   Большой файл → начало (заголовок ТЕКУЩЕГО патча, а не журнал) + оглавление. Полный текст остаётся ТОЛЬКО в памяти вкладки
   (не в localStorage/IndexedDB/облаке; после перезагрузки — приложить заново). Тело блока модель или человек получают тегом:
     [BLOCK #id] · [BLOCK L123] (блок, начинающийся на строке 123) · [BLOCK L100-300] (диапазон строк) · [OUTLINE] (оглавление заново).
   Имя файла можно указать первым словом: [BLOCK app.html #id]. До 3 тегов за сообщение, бюджет BLK_CAP символов.
   Тег в ответе модели → приложение само отправляет запрос (видно в чате как «↻ авто»), не больше 2 авто-раундов подряд;
   выключатель: SXBLK.auto(false). Ключи вида sk-/AIza/eyJ…/gsk_/ghp_ в теле заменяются на ‹ключ скрыт›.
   Оглавление строится по тегам и объявлениям; описания в «…» — комментарии автора = CLAIM, не доказательство работы кода. */
const HEAD = 1800, BLK_CAP = 24000, BLK_MAX = 3, BLK_FILES = 3, BLK_LINES = 400, AUTO_ROUNDS = 2;
const SECRET_RX = /\b(sk-ant-[A-Za-z0-9_\-]{6,}|sk-[A-Za-z0-9_\-]{16,}|xai-[A-Za-z0-9]{16,}|gsk_[A-Za-z0-9]{16,}|AIza[A-Za-z0-9_\-]{16,}|eyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-\.]{10,}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|sb_secret_[A-Za-z0-9_\-]+)\b/g;
const redact = s => String(s).replace(SECRET_RX, '‹ключ скрыт›');
const num = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const BLK_FILES_LIST = [];                          // { name, text, nl, rows, kind, outline }

function lineIndex(t) {
  const nl = [];
  for (let i = t.indexOf('\n'); i !== -1; i = t.indexOf('\n', i + 1)) nl.push(i);
  return nl;
}
function lineAtOf(nl, p) { let lo = 0, hi = nl.length; while (lo < hi) { const m = (lo + hi) >> 1; if (nl[m] < p) lo = m + 1; else hi = m; } return lo + 1; }
function lineStart(nl, n) { return n <= 1 ? 0 : (nl[n - 2] === undefined ? Infinity : nl[n - 2] + 1); }
function lineEnd(nl, n, len) { return nl[n - 1] === undefined ? len : nl[n - 1]; }
function fileKind(t, name) {
  if (/\.html?$/i.test(name) || /^\s*<!doctype html|^\s*<html/i.test(t.slice(0, 300))) return 'HTML';
  if (/\.(m?js|cjs|ts|tsx|jsx|py|rb|go|rs|java|kt|c|h|cpp|cs|php|sh|bash)$/i.test(name)) return 'код';
  return 'текст';
}

/* блоки: HTML — <script>/<style> (теги внутри комментариев не считаем); код — объявления до следующего объявления */
function scanBlocks(t, kind, nl) {
  const rows = [];
  if (kind === 'HTML') {
    let i = 0;
    while (i < t.length) {
      const c = t.indexOf('<!--', i), s = t.indexOf('<script', i), y = t.indexOf('<style', i);
      const cand = [c, s, y].filter(x => x >= 0);
      if (!cand.length) break;
      const p = Math.min.apply(null, cand);
      if (p === c) { const e = t.indexOf('-->', c + 4); i = e < 0 ? t.length : e + 3; continue; }
      const tag = p === s ? 'script' : 'style';
      const gt = t.indexOf('>', p); if (gt < 0) break;
      const open = t.slice(p, gt + 1);
      const end = t.indexOf('</' + tag, gt), stop = end < 0 ? t.length : end;
      const id = (open.match(/\sid\s*=\s*["']([^"']+)["']/) || [])[1] || '';
      const src = (open.match(/\ssrc\s*=\s*["']([^"']+)["']/) || [])[1] || '';
      let note = '';
      if (tag === 'script' && !src) {
        const b = t.slice(gt + 1, Math.min(stop, gt + 1200)).replace(/^\s+/, '');
        if (/^(\/\*|\/\/)/.test(b)) note = b.slice(0, 600).replace(/^(\/\*+|\/\/+)?[\s═=*\/\-─]*/, '').split('\n')[0].replace(/[\s═=*\/\-─]+$/, '').trim().slice(0, 70);
      }
      rows.push({ tag, id, src, note, line: lineAtOf(nl, p), start: gt + 1, end: stop, size: stop - gt - 1 });
      i = end < 0 ? t.length : end + 1;
    }
  } else if (kind === 'код') {
    const re = /^(?:export\s+(?:default\s+)?)?(?:async\s+)?(?:function\*?\s+([A-Za-z_$][\w$]*)|class\s+([A-Za-z_$][\w$]*)|def\s+([A-Za-z_]\w*)|(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:function\b|\([^)]*\)\s*=>|[A-Za-z_$][\w$]*\s*=>))/gm;
    let m;
    while ((m = re.exec(t)) && rows.length < 2000) rows.push({ tag: 'decl', id: m[1] || m[2] || m[3] || m[4], line: lineAtOf(nl, m.index), start: m.index });
    rows.forEach((r, k) => { r.end = k + 1 < rows.length ? rows[k + 1].start : t.length; r.size = r.end - r.start; });
  }
  return rows;
}

/* начало: для HTML — <title> + первый комментарий (заголовок текущего патча), а не 1800 символов журнала */
function headOf(t, kind) {
  if (kind === 'HTML') {
    const title = (t.match(/<title>([^<]{1,200})<\/title>/i) || [])[1] || '';
    /* журнал патчей — серия комментариев подряд в начале файла; первый из них — текущий патч */
    const c0 = t.indexOf('<!--');
    let first = '', count = 0, runEnd = -1;
    if (c0 >= 0 && c0 < 2000) {
      let p = c0;
      while (t.startsWith('<!--', p)) {
        const e = t.indexOf('-->', p + 4); if (e < 0) break;
        if (!count) first = t.slice(p, e + 3);
        count++; runEnd = e + 3;
        p = runEnd; while (p < t.length && /\s/.test(t[p])) p++;
      }
    }
    const h = (title ? '<title>' + title + '</title>\n' : '') + first.slice(0, HEAD) + (first.length > HEAD ? '…' : '');
    if (h.trim()) return h + (count > 1 ? '\n[журнал более старых патчей опущен: ' + (count - 1) + ' комментари(ев); нужен — [BLOCK L' + lineAtOf(lineIndex(t.slice(0, runEnd)), c0 + first.length + 1) + '-' + lineAtOf(lineIndex(t.slice(0, runEnd)), runEnd) + ']]' : '');
  }
  return t.slice(0, HEAD);
}

function register(name, t, kind, nl, rows, outline) {
  for (let k = BLK_FILES_LIST.length - 1; k >= 0; k--) if (BLK_FILES_LIST[k].name === name) BLK_FILES_LIST.splice(k, 1);
  BLK_FILES_LIST.push({ name, text: t, kind, nl, rows, outline });
  while (BLK_FILES_LIST.length > BLK_FILES) BLK_FILES_LIST.shift();
}

const TAG_HELP = 'Тело блока: строка [BLOCK #id] или [BLOCK L123] (блок со строки 123), диапазон [BLOCK L100-300], оглавление заново [OUTLINE]. До ' + BLK_MAX + ' тегов за сообщение; тег в твоём ответе приложение выполнит само.';

function outlineOf(t, name) {
  const kind = fileKind(t, name);
  if (kind === 'текст') return null;
  const nl = lineIndex(t);
  const rows = scanBlocks(t, kind, nl);
  if (!rows.length) return null;
  const lines = rows.map(r => kind === 'HTML'
    ? 'L' + r.line + ' ' + r.tag + (r.id ? ' #' + r.id : r.src ? ' src=' + r.src.slice(0, 60) : ' (без id)') + ' · ' + kb(r.size) + (r.note ? ' · «' + r.note + '»' : '')
    : 'L' + r.line + ' ' + r.id);
  const head = redact(headOf(t, kind));
  const pre = '\n…\n[ФАЙЛ ОБРЕЗАН: показано начало и ОГЛАВЛЕНИЕ (всего ' + num(t.length) + ' символов, ' + num(nl.length + 1) + ' строк). ' +
    'Оглавление построено по тегам и объявлениям; тела блоков не читались. Описания в «…» — комментарии автора = CLAIM, не доказательство работы кода. ' + TAG_HELP + ']\n' +
    '[ОГЛАВЛЕНИЕ · ' + kind + ' · ' + rows.length + ' ' + (kind === 'HTML' ? 'блоков' : 'объявлений') + ']\n';
  const BUDGET = TEXT_CAP - head.length - pre.length - 80;
  const shown = []; let used = 0;
  for (const r of lines) { if (used + r.length + 1 > BUDGET) break; shown.push(r); used += r.length + 1; }
  const more = lines.length - shown.length;
  const outline = pre.slice(3) + shown.join('\n') + (more > 0 ? '\n…ещё ' + more + ' (не влезло; [BLOCK L' + rows[shown.length].line + '-…] или спроси по номеру строки)' : '');
  register(name || 'файл', t, kind, nl, rows, outline);
  readText.lastLines = nl.length + 1;
  return head + pre + shown.join('\n') + (more > 0 ? outline.slice(outline.lastIndexOf('\n…ещё')) : '');
}

/* большой текст без структуры (md/json/log/офис): первые строки + продолжение по тегу */
function capText(t, name) {
  if (t.length <= TEXT_CAP) return t;
  const nl = lineIndex(t);
  const k = Math.max(1, lineAtOf(nl, TEXT_CAP - 400) - 1);
  const cut = Math.min(lineEnd(nl, k, t.length), TEXT_CAP - 400);
  const kind = 'текст';
  register(name || 'файл', t, kind, nl, [], '[' + (name || 'файл') + ' · текст · ' + num(nl.length + 1) + ' строк, структура не строится — читай диапазонами [BLOCK L…-…]]');
  readText.lastLines = nl.length + 1;
  return redact(t.slice(0, cut)) + '\n…[ОБРЕЗАНО: показаны строки 1–' + k + ' из ' + num(nl.length + 1) + ' (' + num(t.length) + ' символов). ' +
    'Продолжение: [BLOCK L' + (k + 1) + '-' + (k + BLK_LINES) + ']. ' + TAG_HELP + ']';
}

async function readText(file) {
  const t = await file.text();
  readText.lastLines = 0;
  if (t.length <= TEXT_CAP) return t;
  let o = null;
  try { o = outlineOf(t, file.name || ''); } catch (_) { o = null; }
  return o || capText(t, file.name || '');
}

/* ── теги ── */
function parseTags(s) {
  const out = [], re = /\[(BLOCK|OUTLINE)\b([^\]\n]{0,120})\]/gi;
  let m;
  while ((m = re.exec(String(s || ''))) && out.length < BLK_MAX) {
    const kind = m[1].toUpperCase(), arg = m[2].trim();
    const a = arg.match(/^(?:(\S+?\.[A-Za-z0-9]{1,6})\s+)?(.*)$/);
    const file = a && a[1] ? a[1] : '', rest = a ? a[2].trim() : arg;
    let q = null;
    if (kind === 'OUTLINE') q = { op: 'outline', file: file || rest };
    else if (/^#[\w\-:.]+$/.test(rest)) q = { op: 'id', id: rest.slice(1), file };
    else { const r = rest.match(/^L?\s*(\d+)\s*(?:[-–]\s*L?\s*(\d+))?$/i); if (r) q = { op: 'line', a: +r[1], b: r[2] ? +r[2] : 0, file }; }
    if (q) { q.raw = m[0]; out.push(q); }
  }
  return out;
}
function filesFor(name) {
  const L = BLK_FILES_LIST.slice().reverse();
  if (!name) return L;
  const n = name.toLowerCase();
  return L.filter(f => f.name.toLowerCase() === n || f.name.toLowerCase().indexOf(n) >= 0);
}
function fence(body) { return body.indexOf('```') >= 0 ? '~~~~' : '```'; }
function sliceLines(f, a, b, budget) {
  const total = f.nl.length + 1;
  a = Math.max(1, a); b = Math.min(total, Math.max(a, b));
  let s = lineStart(f.nl, a), e = lineEnd(f.nl, b, f.text.length), last = b;
  if (e - s > budget) { last = Math.max(a, lineAtOf(f.nl, s + budget) - 1); e = lineEnd(f.nl, last, f.text.length); if (e - s > budget) e = s + budget; }
  return { body: f.text.slice(s, e), a, last, b, total };
}
function resolveTag(q, budget) {
  const L = filesFor(q.file);
  if (!L.length) return '[' + q.raw + ' → нет такого файла в сессии. Файлы живут только в памяти вкладки: ' + (BLK_FILES_LIST.length ? BLK_FILES_LIST.map(f => f.name).join(', ') : 'пусто — приложи файл заново') + ']';
  if (q.op === 'outline') return '[ОГЛАВЛЕНИЕ · ' + L[0].name + ']\n' + L[0].outline;
  let f = null, a = 0, b = 0, label = '';
  if (q.op === 'id') {
    for (const x of L) { const r = x.rows.find(r => r.id === q.id); if (r) { f = x; a = lineAtOf(x.nl, r.start); b = lineAtOf(x.nl, r.end); label = (r.tag === 'decl' ? '' : r.tag + ' ') + '#' + q.id; break; } }
    if (!f) return '[' + q.raw + ' → блока с id «' + q.id + '» нет в ' + L.map(x => x.name).join(', ') + '. Проверь оглавление: [OUTLINE]]';
  } else {
    f = L[0];
    const r = !q.b && f.rows.find(r => r.line === q.a);
    if (r) { a = lineAtOf(f.nl, r.start); b = lineAtOf(f.nl, r.end); label = (r.tag === 'decl' ? '' : r.tag + ' ') + (r.id ? '#' + r.id : 'L' + r.line); }
    else { a = q.a; b = q.b || q.a + BLK_LINES - 1; if (b - a + 1 > BLK_LINES) b = a + BLK_LINES - 1; label = 'строки'; }
    if (a > f.nl.length + 1) return '[' + q.raw + ' → в ' + f.name + ' всего ' + num(f.nl.length + 1) + ' строк]';
  }
  const s = sliceLines(f, a, b, budget);
  const body = redact(s.body), fz = fence(body);
  const cut = s.last < s.b;
  return '[БЛОК ' + label + ' · ' + f.name + ' · L' + s.a + '–' + s.last + (cut ? ' из L' + s.a + '–' + s.b + ' · продолжение: [BLOCK L' + (s.last + 1) + '-' + Math.min(s.b, s.last + BLK_LINES) + ']' : '') +
    ' · ' + kb(s.body.length) + ' · прочитано из файла, приложенного в этой сессии; тело отправлено только в этом сообщении]\n' + fz + '\n' + body + '\n' + fz;
}

let autoRounds = 0, autoFlag = false, autoOn = true;
/* к сообщению человека: тела по тегам + короткое напоминание о файлах сессии (оглавление из истории уходит — оно было только в первом запросе) */
function expand(text, hasAttach) {
  if (autoFlag) autoFlag = false; else autoRounds = 0;
  if (!BLK_FILES_LIST.length) return '';
  const qs = parseTags(text);
  const parts = [];
  if (qs.length) {
    const per = Math.floor(BLK_CAP / qs.length);
    for (const q of qs) { try { parts.push(resolveTag(q, per)); } catch (e) { parts.push('[' + q.raw + ' → ошибка: ' + String(e && e.message || e).slice(0, 120) + ']'); } }
  }
  if (!hasAttach) parts.push('[ФАЙЛЫ СЕССИИ (только память вкладки): ' + BLK_FILES_LIST.map(f => f.name + ' — ' + (f.rows.length ? f.rows.length + ' блоков, ' : '') + num(f.nl.length + 1) + ' строк').join('; ') + '. ' + TAG_HELP + ']');
  return '\n\n' + parts.join('\n\n');
}
/* ответ модели содержит теги → отправить их автоматически (не больше AUTO_ROUNDS подряд) */
function onReply(reply) {
  if (!autoOn || !BLK_FILES_LIST.length) return false;
  const qs = parseTags(reply);
  if (!qs.length) return false;
  if (autoRounds >= AUTO_ROUNDS) { try { UI.note('Модель снова просит блоки (' + qs.map(q => q.raw).join(' ') + '). Авто-лимит ' + AUTO_ROUNDS + ' раунда исчерпан — отправь тег сам, если нужно.'); } catch (_) {} return false; }
  const msg = '↻ авто: ' + qs.map(q => q.raw).join(' ');
  let tries = 0;
  const go = () => {
    const inp = document.getElementById('chat-inp');
    const att = attachStore();
    if (!inp || typeof window.sendMsg !== 'function') return;
    if (window.isTyping === true) { if (++tries < 40) setTimeout(go, 150); return; }
    if (inp.value.trim() || (att && att.length)) return;           // человек уже пишет — не перебиваем
    autoRounds++; autoFlag = true;
    inp.value = msg;
    Promise.resolve(window.sendMsg()).catch(() => {}).then(() => { autoFlag = false; });
  };
  setTimeout(go, 50);
  return true;
}
window.addEventListener('sintez:exchange', e => { try { onReply(e.detail && e.detail.reply); } catch (_) {} });
window.SXBLK = {
  expand, onReply, parseTags,
  fetch: (tag, budget) => parseTags(tag).map(q => resolveTag(q, budget || BLK_CAP)).join('\n\n'),
  list: () => BLK_FILES_LIST.map(f => ({ name: f.name, kind: f.kind, lines: f.nl.length + 1, blocks: f.rows.length, chars: f.text.length })),
  clear: () => { BLK_FILES_LIST.length = 0; },
  auto: v => { if (typeof v === 'boolean') autoOn = v; return autoOn; },
  version: '0.1.0'
};

const RX_TEXT = /\.(txt|md|markdown|json|csv|tsv|log|xml|yml|yaml|ini|cfg|conf|env|sql|js|mjs|ts|tsx|jsx|py|rb|go|rs|java|kt|c|h|cpp|cs|php|sh|bash|ps1|html|htm|css|scss|vue|svelte|toml|srt|vtt|gitignore)$/i;

function kindOf(file) {
  const t = (file.type || '').toLowerCase(), n = file.name.toLowerCase();
  if (t === 'image/gif' || n.endsWith('.gif') || (t === 'image/webp' && file.size > 120000) || n.endsWith('.apng')) return 'anim';
  if (t.startsWith('image/')) return 'image';
  if (t.startsWith('video/') || /\.(mp4|webm|mov|m4v|avi|mkv)$/i.test(n)) return 'video';
  if (t.startsWith('audio/') || /\.(mp3|wav|ogg|oga|m4a|aac|flac|opus|webm)$/i.test(n)) return 'audio';
  if (t === 'application/pdf' || n.endsWith('.pdf')) return 'pdf';
  if (/\.(docx|xlsx|xlsm|pptx)$/i.test(n)) return 'office';
  if (t.startsWith('text/') || RX_TEXT.test(n) || t === 'application/json') return 'text';
  return 'binary';
}

/** Единая точка разбора файла. Никогда не бросает — ошибка едет в entry.warn. */
async function ingest(file, onStage) {
  const entry = { id: uid(), name: file.name, mime: file.type || 'application/octet-stream', size: file.size, kind: kindOf(file), meta: '', text: '', images: [], warn: '' };
  const stage = s => { entry.stage = s; onStage && onStage(entry); };
  try {
    if (entry.kind === 'image') {
      stage('масштабирование');
      const im = await shrinkImage(file);
      entry.images = [{ data: im.data, mime: im.mime, label: 'оригинал' }];
      entry.meta = im.w + '×' + im.h + ' · ' + kb(file.size);
    } else if (entry.kind === 'anim') {
      stage('разбор анимации');
      const r = (await animFramesDecoder(file, CFG.frames)) || (await animFramesSampled(file, Math.min(CFG.frames, 4)));
      entry.images = r.frames;
      entry.meta = 'анимация · ' + r.frames.length + ' кадр(ов)' + (r.total ? ' из ' + r.total : ' (сэмплы)') + ' · ' + kb(file.size);
    } else if (entry.kind === 'video') {
      stage('извлечение кадров');
      const r = await videoFrames(file, CFG.frames);
      entry.images = r.frames;
      entry.meta = mmss(r.dur) + ' · ' + (r.w || '?') + '×' + (r.h || '?') + ' · ' + r.frames.length + ' кадр(ов) · ' + kb(file.size);
      if (!r.frames.length) entry.warn = 'кодек не читается в браузере — кадры не сняты';
    } else if (entry.kind === 'audio') {
      stage('анализ аудио');
      const dur = await audioDuration(file).catch(() => 0);
      entry.meta = (dur ? mmss(dur) + ' · ' : '') + kb(file.size);
      stage('расшифровка');
      const tr = await STT.remote(file).catch(e => ({ error: e.message }));
      if (tr && tr.text) { entry.text = tr.text; entry.meta += ' · расшифровано (' + tr.by + ')'; }
      else entry.warn = 'расшифровка недоступна: ' + ((tr && tr.error) || 'нет ключа OpenAI/Groq') + '. Содержимое не прочитано.';
    } else if (entry.kind === 'pdf') {
      stage('чтение PDF');
      const r = await pdfRead(file);
      entry.text = r.text; entry.images = r.images;
      entry.meta = r.pages + ' стр. · ' + kb(file.size) + (r.images.length ? ' · скан → ' + r.images.length + ' стр. картинкой' : '');
    } else if (entry.kind === 'office') {
      stage('распаковка');
      const r = await officeText(file);
      entry.text = capText(r.text, file.name || '');   /* 0.1.0: офис — тот же реестр и продолжение [BLOCK L…] */
      entry.meta = r.note + ' · ' + kb(file.size);
    } else if (entry.kind === 'text') {
      stage('чтение');
      entry.text = await readText(file);
      entry.meta = kb(file.size) + ' · ' + (readText.lastLines || entry.text.split('\n').length) + ' стр.';
    } else {
      entry.meta = kb(file.size);
      entry.warn = 'бинарный формат — читается только метаинформация';
    }
  } catch (e) {
    entry.warn = String((e && e.message) || e).slice(0, 160);
  }
  entry.stage = '';
  return entry;
}

function audioDuration(file) {
  const url = URL.createObjectURL(file);
  const a = new Audio();
  a.preload = 'metadata'; a.src = url;
  return once(a, 'loadedmetadata', 10000).then(() => { const d = a.duration; URL.revokeObjectURL(url); return isFinite(d) ? d : 0; })
    .catch(e => { URL.revokeObjectURL(url); throw e; });
}

/** Текстовый отчёт по файлу для системного контекста модели. */
function report(e) {
  const head = '[ФАЙЛ: ' + e.name + ' · ' + e.mime + ' · ' + (e.meta || kb(e.size)) + ']';
  const L = [head];
  if (e.warn) L.push('⚠ ' + e.warn);
  if (e.images.length) L.push('Приложено изображений: ' + e.images.length + ' (' + e.images.map(i => i.label).join(', ') + '). Смотри их напрямую.');
  if (e.text) L.push('```\n' + e.text + '\n```');
  if (!e.text && !e.images.length && !e.warn) L.push('Содержимое не извлечено.');
  return L.join('\n');
}

/* ══════════════════════════════════════════════════════════════════════════
   STT — распознавание речи: Web Speech API + удалённый Whisper (OpenAI/Groq)
══════════════════════════════════════════════════════════════════════════ */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition || null;

const STT = {
  webOK: !!SR,
  _rec: null,
  /** Живое распознавание. onPartial(txt) — промежуточный, onFinal(txt) — итог. */
  startWeb(onPartial) {
    if (!SR) return null;
    let final = '', partial = '';
    const r = new SR();
    r.lang = CFG.lang; r.interimResults = true; r.continuous = true; r.maxAlternatives = 1;
    r.onresult = ev => {
      partial = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const t = ev.results[i][0].transcript;
        if (ev.results[i].isFinal) final += t + ' '; else partial += t;
      }
      onPartial && onPartial((final + partial).trim());
    };
    r.onerror = e => { r.__err = (e && e.error) || 'speech-error'; };
    r.onend = () => { if (!r.__stopped && REC.on) { try { r.start(); } catch (_) {} } };
    try { r.start(); } catch (_) { return null; }
    this._rec = r;
    return {
      stop() { r.__stopped = true; try { r.stop(); } catch (_) {} },
      abort() { try { r.abort(); } catch (_) {} },
      text() { return (final + ' ' + partial).trim(); },
      err() { return r.__err || ''; }
    };
  },
  /** Файл/блоб → текст через OpenAI-совместимый /audio/transcriptions. */
  async remote(blob, filename) {
    const hub = window.LLMHub;
    const st = (hub && hub.state) ? hub.state() : {};
    const cands = [
      { id: 'groq', model: 'whisper-large-v3-turbo' },
      { id: 'openai', model: 'whisper-1' }
    ].filter(c => st[c.id] && st[c.id].on && st[c.id].key);
    if (!cands.length) throw new Error('нет активного ключа Groq/OpenAI');
    let last = '';
    for (const c of cands) {
      try {
        const base = hub.normBase ? hub.normBase(st[c.id].url) : String(st[c.id].url || '').replace(/\/+$/, '');
        const fd = new FormData();
        const ext = (blob.type || '').includes('mp4') ? 'mp4' : (blob.type || '').includes('ogg') ? 'ogg' : (blob.type || '').includes('wav') ? 'wav' : 'webm';
        fd.append('file', blob, filename || ('voice.' + ext));
        fd.append('model', c.model);
        fd.append('language', String(CFG.lang || 'ru').slice(0, 2));
        fd.append('response_format', 'json');
        const ac = new AbortController();
        const tm = setTimeout(() => ac.abort(), 120000);
        const r = await fetch(base + '/audio/transcriptions', {
          method: 'POST', headers: { Authorization: 'Bearer ' + st[c.id].key }, body: fd, signal: ac.signal
        }).finally(() => clearTimeout(tm));
        if (!r.ok) { last = c.id + ': HTTP ' + r.status; continue; }
        const j = await r.json();
        if (j && j.text) return { text: String(j.text).trim(), by: c.id };
        last = c.id + ': пустой ответ';
      } catch (e) { last = c.id + ': ' + ((e && e.message) || 'сбой'); }
    }
    throw new Error(last || 'сервис недоступен');
  }
};

/* ══════════════════════════════════════════════════════════════════════════
   TTS — синтез речи с потоковой подачей по предложениям
══════════════════════════════════════════════════════════════════════════ */
const TTS = {
  voices: [], speaking: false, _keep: null, _spoken: 0, _q: 0,
  refresh() {
    try { this.voices = (speechSynthesis.getVoices() || []); } catch (_) { this.voices = []; }
    return this.voices;
  },
  pick() {
    const vs = this.voices.length ? this.voices : this.refresh();
    if (!vs.length) return null;
    if (CFG.voiceURI) { const v = vs.find(x => x.voiceURI === CFG.voiceURI); if (v) return v; }
    const lang = (CFG.lang || 'ru-RU').slice(0, 2);
    return vs.find(v => v.lang && v.lang.toLowerCase().startsWith(lang) && /google|yandex|milena|alena/i.test(v.name))
        || vs.find(v => v.lang && v.lang.toLowerCase().startsWith(lang))
        || vs[0];
  },
  clean(t) {
    return String(t || '')
      .replace(/```[\s\S]*?```/g, ' фрагмент кода. ')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/[*_#>|]/g, ' ')
      .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2190}-\u{21FF}\u{25A0}-\u{25FF}]/gu, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();
  },
  /* нарезка на реплики ≤230 символов по границам предложений (без lookbehind) */
  chunks(t) {
    const src = String(t).trim();
    if (!src) return [];
    const LIM = 230;
    const sents = [];
    let s = '';
    for (let i = 0; i < src.length; i++) {
      s += src[i];
      if ('.!?…\n'.includes(src[i]) && (i + 1 >= src.length || /[\s"»)]/.test(src[i + 1]))) { if (s.trim()) sents.push(s.trim()); s = ''; }
    }
    if (s.trim()) sents.push(s.trim());
    const flat = [];
    sents.forEach(x => {                                   // предложение длиннее лимита рубим по пробелу
      while (x.length > LIM) {
        let k = x.lastIndexOf(' ', LIM);
        if (k < LIM * 0.5) k = LIM;
        flat.push(x.slice(0, k).trim());
        x = x.slice(k).trim();
      }
      if (x) flat.push(x);
    });
    const out = [];
    let cur = '';
    flat.forEach(x => {
      if (!cur) cur = x;
      else if ((cur + ' ' + x).length <= LIM) cur += ' ' + x;
      else { out.push(cur); cur = x; }
    });
    if (cur) out.push(cur);
    return out;
  },
  say(text, onDone) {
    const t = this.clean(text);
    if (!CFG.tts || !t || !('speechSynthesis' in window)) { onDone && onDone(); return; }
    const parts = this.chunks(t);
    this._q += parts.length;
    parts.forEach((p, i) => {
      const u = new SpeechSynthesisUtterance(p);
      const v = this.pick();
      if (v) { u.voice = v; u.lang = v.lang; } else u.lang = CFG.lang;
      u.rate = CFG.rate; u.pitch = CFG.pitch; u.volume = 1;
      u.onstart = () => { this.speaking = true; UI.mouth(true); UI.state('АГЕНТ ГОВОРИТ', 'p'); Ring.mode('tts'); };
      u.onend = u.onerror = () => {
        this._q = Math.max(0, this._q - 1);
        if (this._q === 0) {
          this.speaking = false; UI.mouth(false); Ring.mode(REC.on ? 'rec' : 'idle');
          if (!REC.on) UI.state('ГОТОВ', '');
          onDone && onDone();
        }
      };
      try { speechSynthesis.speak(u); } catch (_) { this._q = Math.max(0, this._q - 1); }
      if (i === 0) this.keepAlive(true);
    });
  },
  /* поток: озвучиваем только завершённые предложения по мере генерации */
  feed(full) {
    if (!CFG.tts) return;
    const tail = String(full).slice(this._spoken);
    let cut = -1;
    for (let i = tail.length - 1; i >= 0; i--) { if ('.!?…\n'.includes(tail[i])) { cut = i + 1; break; } }
    if (cut < 40) return;                       // копим, пока не наберётся фраза
    this._spoken += cut;
    this.say(tail.slice(0, cut));
  },
  flush(full, onDone) {
    const rest = String(full).slice(this._spoken);
    this._spoken = 0;
    if (rest.trim() && CFG.tts) this.say(rest, onDone);
    else this.whenIdle(onDone);
  },
  whenIdle(cb) {
    if (!cb) return;
    let n = 0;
    const t = setInterval(() => {
      const live = this._q > 0 || (('speechSynthesis' in window) && speechSynthesis.speaking);
      if (!live || ++n > 200) { clearInterval(t); cb(); }
    }, 250);
  },
  reset() { this._spoken = 0; },
  stop() {
    try { speechSynthesis.cancel(); } catch (_) {}
    this._q = 0; this.speaking = false; this._spoken = 0;
    this.keepAlive(false); UI.mouth(false);
  },
  /* обход бага Chrome: синтез замолкает после ~15 c */
  keepAlive(on) {
    clearInterval(this._keep); this._keep = null;
    if (!on) return;
    this._keep = setInterval(() => {
      if (!speechSynthesis.speaking) { clearInterval(this._keep); this._keep = null; return; }
      try { speechSynthesis.pause(); speechSynthesis.resume(); } catch (_) {}
    }, 9000);
  }
};
if ('speechSynthesis' in window) {
  TTS.refresh();
  speechSynthesis.onvoiceschanged = () => { TTS.refresh(); try { UI.fillVoices(); } catch (_) {} };
}

/* ══════════════════════════════════════════════════════════════════════════
   REC — захват микрофона: MediaRecorder + анализатор уровня + VAD
══════════════════════════════════════════════════════════════════════════ */
const REC = {
  on: false, generation: 0, starting: false, stream: null, mr: null, chunks: [], ac: null, an: null, buf: null,
  peaks: [], t0: 0, raf: 0, lastLoud: 0, level: 0, web: null,
  mime() {
    const list = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
    for (const m of list) { if (window.MediaRecorder && MediaRecorder.isTypeSupported(m)) return m; }
    return '';
  },
  async start() {
    if (this.on || this.starting) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('микрофон требует HTTPS или localhost');
    if (!window.MediaRecorder) throw new Error('MediaRecorder не поддерживается браузером');
    TTS.stop();
    const generation=++this.generation; this.starting=true;
    let stream;
    try{stream = await navigator.mediaDevices.getUserMedia({audio: Object.assign({echoCancellation:true,noiseSuppression:true,autoGainControl:true},CFG.inputDevice?{deviceId:{exact:CFG.inputDevice}}:{})});}
    finally{this.starting=false;}
    if(generation!==this.generation){stream.getTracks().forEach(t=>t.stop());return;}
    this.stream=stream;
    stream.getTracks().forEach(t=>t.addEventListener('ended',()=>API.cancel()));
    const mime = this.mime();
    this.mr = new MediaRecorder(this.stream, mime ? { mimeType: mime, audioBitsPerSecond: 64000 } : undefined);
    this.chunks = []; this.peaks = []; this.t0 = performance.now(); this.lastLoud = this.t0;
    this.mr.ondataavailable = e => { if (e.data && e.data.size) this.chunks.push(e.data); };
    this.mr.start(250);

    try {
      this.ac = new (window.AudioContext || window.webkitAudioContext)();
      const src = this.ac.createMediaStreamSource(this.stream);
      this.an = this.ac.createAnalyser();
      this.an.fftSize = 512; this.an.smoothingTimeConstant = 0.75;
      src.connect(this.an);
      this.buf = new Uint8Array(this.an.frequencyBinCount);
    } catch (_) { this.an = null; }

    this.on = true;
    if (CFG.stt !== 'remote' && STT.webOK) this.web = STT.startWeb(t => UI.live(t));
    Ring.mode('rec');
    this.loop();
  },
  loop() {
    if (!this.on) return;
    let lv = 0;
    if (this.an) {
      this.an.getByteTimeDomainData(this.buf);
      let sum = 0;
      for (let i = 0; i < this.buf.length; i++) { const d = (this.buf[i] - 128) / 128; sum += d * d; }
      lv = Math.min(1, Math.sqrt(sum / this.buf.length) * 3.2);
    }
    this.level = this.level * 0.6 + lv * 0.4;
    const now = performance.now();
    if (now - (this._pk || 0) > 55) { this._pk = now; this.peaks.push(+this.level.toFixed(3)); }
    if (this.level > 0.09) this.lastLoud = now;
    /* VAD только в hands-free: 1.6 с тишины после ≥0.7 с речи → стоп */
    if (CFG.handsfree && now - this.t0 > 700 && now - this.lastLoud > 1600) { API.pttStop(); return; }
    if (now - this.t0 > 120000) { API.pttStop(); return; }          // жёсткий предел 2 мин
    UI.meter(this.level, (now - this.t0) / 1000);
    this.raf = requestAnimationFrame(() => this.loop());
  },
  async stop() {
    if (!this.on) return null;
    this.on = false;
    cancelAnimationFrame(this.raf);
    const dur = (performance.now() - this.t0) / 1000;
    const blob = await new Promise(res => {
      const done = () => res(new Blob(this.chunks, { type: this.mr.mimeType || 'audio/webm' }));
      this.mr.onstop = done;
      try { this.mr.state !== 'inactive' ? this.mr.stop() : done(); } catch (_) { done(); }
    });
    try { this.stream.getTracks().forEach(t => t.stop()); } catch (_) {}
    try { this.ac && this.ac.close(); } catch (_) {}
    let webText = '', webErr = '';
    if (this.web) { webText = this.web.text(); webErr = this.web.err(); this.web.stop(); this.web = null; }
    this.stream = null; this.ac = null; this.an = null; this.level = 0;
    return { blob, dur, peaks: this.norm(), webText, webErr };
  },
  norm() {
    const p = this.peaks.length ? this.peaks : [0];
    const max = Math.max(0.06, ...p);
    const N = 44, out = [];
    for (let i = 0; i < N; i++) {
      const a = Math.floor(i * p.length / N), b = Math.max(a + 1, Math.floor((i + 1) * p.length / N));
      let s = 0; for (let j = a; j < b; j++) s += p[j] || 0;
      out.push(Math.min(1, (s / (b - a)) / max));
    }
    return out;
  }
};

/* ══════════════════════════════════════════════════════════════════════════
   RING — «слушающее» кольцо вокруг аватара (сигнатурный элемент)
══════════════════════════════════════════════════════════════════════════ */
const Ring = {
  cv: null, ctx: null, raf: 0, t: 0, m: 'idle', ripples: [],
  reduced: (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches),
  init(cv) { this.cv = cv; this.ctx = cv.getContext('2d'); this.draw(); },
  mode(m) {
    this.m = m;
    if (m !== 'idle') { this.ripples.push({ r: 0.42, a: 1 }); this.run(); }
    else { this.draw(); }
  },
  run() {
    if (this.raf || !this.ctx || this.reduced) { this.draw(); return; }
    const step = () => {
      this.t += 0.016;
      this.draw();
      if (this.m === 'idle' && !this.ripples.length) { this.raf = 0; return; }
      this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  },
  draw() {
    const ctx = this.ctx; if (!ctx) return;
    const W = this.cv.width, H = this.cv.height, cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.40;
    ctx.clearRect(0, 0, W, H);
    const lvl = this.m === 'rec' ? REC.level : this.m === 'tts' ? 0.30 + Math.abs(Math.sin(this.t * 6)) * 0.35 : 0.06;
    const col = this.m === 'rec' ? '0,255,136' : this.m === 'tts' ? '168,85,247' : '0,245,255';

    ctx.strokeStyle = 'rgba(' + col + ',.16)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, 6.2832); ctx.stroke();

    const N = 72;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * 6.2832 - 1.5708;
      const wob = this.m === 'idle' ? 0.5 + Math.sin(i * 0.7 + this.t) * 0.5 : Math.abs(Math.sin(i * 1.9 + this.t * 7.5));
      const len = 3 + lvl * 26 * (0.35 + wob * 0.65);
      const x1 = cx + Math.cos(a) * R, y1 = cy + Math.sin(a) * R;
      const x2 = cx + Math.cos(a) * (R + len), y2 = cy + Math.sin(a) * (R + len);
      ctx.strokeStyle = 'rgba(' + col + ',' + (0.22 + lvl * 0.7).toFixed(2) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }
    this.ripples = this.ripples.filter(rp => {
      rp.r += 0.012; rp.a -= 0.02;
      if (rp.a <= 0) return false;
      ctx.strokeStyle = 'rgba(' + col + ',' + rp.a.toFixed(2) + ')';
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(cx, cy, Math.min(W, H) * rp.r, 0, 6.2832); ctx.stroke();
      return true;
    });
    if (this.m !== 'idle' && Math.random() < 0.03) this.ripples.push({ r: 0.42, a: 0.7 });
  }
};

/* ══════════════════════════════════════════════════════════════════════════
   VISION BRIDGE — реальная передача изображений в модель + потоковый TTS
══════════════════════════════════════════════════════════════════════════ */
const PEND = { imgs: [], ts: 0 };
const voice = { active: false };

function takePending() {
  if (!PEND.imgs.length) return null;
  if (Date.now() - PEND.ts > 60000) { PEND.imgs = []; return null; }
  const out = PEND.imgs; PEND.imgs = []; return out;
}
function dataUrlParts(d) {
  const m = /^data:([^;,]+);base64,(.+)$/.exec(d || '');
  return m ? { mime: m[1], b64: m[2] } : null;
}
function withImages(msgs, imgs, proto) {
  const out = msgs.map(m => ({ role: m.role, content: m.content }));
  let idx = -1;
  for (let i = out.length - 1; i >= 0; i--) { if (out[i].role === 'user') { idx = i; break; } }
  if (idx < 0) return out;
  const txt = String(out[idx].content || '');
  if (proto === 'anthropic') {
    out[idx].content = [{ type: 'text', text: txt }].concat(imgs.map(i => {
      const p = dataUrlParts(i.data);
      return p ? { type: 'image', source: { type: 'base64', media_type: p.mime, data: p.b64 } } : null;
    }).filter(Boolean));
  } else if (proto === 'openai') {
    out[idx].content = [{ type: 'text', text: txt }].concat(imgs.map(i => ({ type: 'image_url', image_url: { url: i.data, detail: 'auto' } })));
  }
  return out;
}
function bridgeInChain(fn) {
  /* обёртки помечают предшественника: SXOUT → __sxo, SXNEXT → __nx, мост → __sxvOrig */
  var f = fn, n = 0;
  while (typeof f === 'function' && n++ < 40) {
    if (f.__sxv) return true;
    f = f.__sxo || f.__nx || f.__sxvOrig || null;
  }
  return false;
}
function installBridge() {
  const hub = window.LLMHub;
  if (!hub || typeof hub.stream !== 'function') return;
  if (bridgeInChain(hub.stream)) return;
  const orig = hub.stream;
  const wrapped = function (sys, msgs, onDelta, onProvider, opts) {
    let m2 = msgs;
    const imgs = takePending();
    if (imgs && imgs.length) {
      let proto = 'openai';
      try { const ids = hub.chain(); if (ids && ids.length) proto = (hub.def(ids[0]) || {}).proto || 'openai'; } catch (_) {}
      if (proto === 'anthropic' || proto === 'openai' || proto === 'gemini') m2 = withImages(msgs, imgs, 'openai');
      else throw new Error('VISION_UNSUPPORTED_FOR_PROVIDER');
    }
    const voiceEpoch=API.epoch;
    let onD = onDelta;
    if (voice.active && CFG.tts) {
      TTS.reset();
      onD = (chunk, full) => { try { if(voice.active && voiceEpoch===API.epoch)TTS.feed(full); } catch (_) {} onDelta && onDelta(chunk, full); };
    }
    return orig.call(hub, sys, m2, onD, onProvider, opts);
  };
  wrapped.__sxv = true;
  wrapped.__sxvOrig = orig;
  hub.stream = wrapped;
}

/* ══════════════════════════════════════════════════════════════════════════
   ATTACHMENTS — перехват вложений чата: тот же ингест + отчёт для модели
══════════════════════════════════════════════════════════════════════════ */
const ACCEPT = 'image/*,video/*,audio/*,.pdf,.docx,.xlsx,.xlsm,.pptx,.txt,.md,.json,.csv,.tsv,.log,.xml,.yml,.yaml,.html,.css,.js,.ts,.tsx,.py,.rs,.go,.java,.sql,.srt,.vtt';

async function addFiles(files, hostEl) {
  const list = Array.from(files || []);
  if (!list.length) return;
  const store = attachStore();
  const host = $('sxv-files') || hostEl;
  for (const f of list) {
    if (f.size > 120 * 1024 * 1024) { UI.note('«' + f.name + '» больше 120 МБ — пропущен.'); continue; }
    const card = UI.fileCard({ id: 'tmp' + uid(), name: f.name, kind: kindOf(f), stage: 'чтение', meta: kb(f.size), images: [], warn: '' }, host);
    const e = await ingest(f, en => UI.fileCard(en, host, card));
    UI.fileCard(e, host, card);
    if (store) {
      store.push({
        name: e.name,
        type: e.images.length ? 'image/jpeg' : e.mime,   // превью в ленте чата
        size: e.size,
        data: e.images.length ? e.images[0].data : null,
        text: report(e),
        __sxv: e
      });
    }
    UI.attachCount();
  }
}

function installAttachHooks() {
  const origBuild = window.buildAttachBlock;
  window.buildAttachBlock = function () {
    const store = attachStore();
    if (!store || !store.length) return '';
    if (!store.some(a => a.__sxv) && typeof origBuild === 'function') return origBuild.apply(this, arguments);
    PEND.imgs = []; PEND.ts = Date.now();
    const parts = store.map(a => {
      if (a.__sxv) {
        a.__sxv.images.forEach(i => { if (PEND.imgs.length < 12) PEND.imgs.push(i); });
        return report(a.__sxv);
      }
      if (String(a.type || '').startsWith('image/') && a.data) { PEND.imgs.push({ data: a.data, mime: a.type, label: a.name }); return '[ИЗОБРАЖЕНИЕ: ' + a.name + ']'; }
      return '[ФАЙЛ: ' + a.name + ']\n```\n' + String(a.text || '').slice(0, 4000) + '\n```';
    });
    return '\n\n[ВХОДЯЩИЕ ДАННЫЕ — разобраны локально в браузере]\n' + parts.join('\n\n');
  };

  const origClear = window.clearChatAttach;
  window.clearChatAttach = function () {
    try { origClear && origClear.apply(this, arguments); } catch (_) {}
    const box = $('sxv-files'); if (box) box.innerHTML = '';
    UI.attachCount();
  };

  window.handleChatAttach = function (ev) {
    const files = ev && ev.target ? ev.target.files : null;
    const thumbs = $('sx-attach-thumbs'), prev = $('sx-attach-preview');
    if (thumbs) thumbs.style.display = 'flex';
    if (prev) { prev.style.display = 'flex'; prev.textContent = '📎 разбор файлов…'; }
    const loading=addFiles(files, thumbs).then(() => {
      const store = attachStore();
      if (prev) prev.textContent = '📎 ' + ((store && store.length) || 0) + ' объект(ов) разобрано';
    });
    if (ev && ev.target) ev.target.value = '';
    return loading;
  };

  const inp = $('chat-file-input');
  if (inp) inp.setAttribute('accept', ACCEPT);

  /* вставка изображения из буфера прямо в поле ввода */
  const ci = $('chat-inp');
  if (ci) ci.addEventListener('paste', e => {
    const items = (e.clipboardData && e.clipboardData.files) || [];
    if (items.length) { e.preventDefault(); addFiles(items, $('sx-attach-thumbs')); }
  });
}

/* ══════════════════════════════════════════════════════════════════════════
   UI — консоль голосового канала во вкладке АВАТАР
══════════════════════════════════════════════════════════════════════════ */
const CSS = `
.sxv{padding:16px 15px}
.sxv-stage{position:relative;display:grid;place-items:center;height:196px;margin:4px 0 0}
.sxv-ring{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:196px;height:196px;pointer-events:none}
.sxv-ptt{position:relative;width:88px;height:88px;display:grid;place-items:center;font-size:27px;line-height:1;
  border:1px solid var(--c);color:var(--c);cursor:pointer;background:radial-gradient(circle at 50% 32%,rgba(0,245,255,.18),rgba(2,4,10,.75));
  clip-path:polygon(50% 0,93% 25%,93% 75%,50% 100%,7% 75%,7% 25%);transition:border-color .18s,color .18s,box-shadow .18s,transform .12s}
.sxv-ptt:active{transform:scale(.96)}
.sxv-ptt.rec{border-color:var(--g);color:var(--g);box-shadow:0 0 30px rgba(0,255,136,.32)}
.sxv-ptt.busy{border-color:var(--p);color:var(--p);cursor:progress}
.sxv-ptt:focus-visible{outline:2px solid var(--c);outline-offset:5px}
.sxv-state{font-family:var(--mono);font-size:9px;letter-spacing:2.4px;text-align:center;color:rgba(255,255,255,.35);margin-top:2px;min-height:12px}
.sxv-state.g{color:var(--g)}.sxv-state.p{color:var(--p)}.sxv-state.c{color:var(--c)}.sxv-state.r{color:var(--r)}
.sxv-live{font-size:12px;line-height:1.55;color:rgba(255,255,255,.62);text-align:center;min-height:17px;margin:5px 2px 0;font-style:italic}
.sxv-row{display:flex;flex-wrap:wrap;gap:7px;align-items:center;justify-content:center;margin-top:11px}
.sxv-chip{display:inline-flex;align-items:center;gap:5px;font-family:var(--mono);font-size:8.5px;letter-spacing:1.4px;
  padding:6px 10px;border:1px solid rgba(0,245,255,.22);color:rgba(255,255,255,.5);background:rgba(0,245,255,.04);cursor:pointer;
  clip-path:polygon(5px 0,100% 0,calc(100% - 5px) 100%,0 100%);user-select:none}
.sxv-chip.on{border-color:var(--g);color:var(--g);background:rgba(0,255,136,.07)}
.sxv-sel{font-family:var(--mono);font-size:9px;background:rgba(0,0,0,.35);color:rgba(255,255,255,.6);
  border:1px solid rgba(0,245,255,.2);padding:5px 6px;max-width:150px}
.sxv-rng{width:88px;accent-color:var(--c);vertical-align:middle}
.sxv-log{margin-top:13px;display:flex;flex-direction:column;gap:8px;max-height:340px;overflow-y:auto;padding-right:3px}
.sxv-vm{border:1px solid rgba(0,245,255,.14);background:rgba(0,0,0,.24);padding:9px 10px;border-radius:3px}
.sxv-vm.u{border-color:rgba(0,255,136,.2);background:rgba(0,255,136,.04)}
.sxv-vm.a{border-color:rgba(168,85,247,.2);background:rgba(168,85,247,.04)}
.sxv-vm-hd{display:flex;align-items:center;gap:7px;font-family:var(--mono);font-size:8px;letter-spacing:1.6px;color:rgba(255,255,255,.3)}
.sxv-play{width:26px;height:26px;flex:0 0 26px;border:1px solid rgba(0,245,255,.35);background:transparent;color:var(--c);
  cursor:pointer;font-size:11px;border-radius:50%;display:grid;place-items:center}
.sxv-bars{display:flex;align-items:center;gap:1.5px;height:22px;flex:1;min-width:0}
.sxv-bars i{display:block;flex:1;min-width:1px;background:rgba(255,255,255,.16);border-radius:1px;transition:background .1s}
.sxv-bars i.on{background:linear-gradient(180deg,var(--c),var(--p))}
.sxv-vm-tx{font-size:12.5px;line-height:1.6;color:rgba(255,255,255,.78);margin-top:6px;white-space:pre-wrap;word-break:break-word}
.sxv-vm-tx.err{color:#ff8f8f}
.sxv-drop{margin-top:13px;border:1px dashed rgba(168,85,247,.35);background:rgba(168,85,247,.03);padding:13px 12px;text-align:center;cursor:pointer}
.sxv-drop.hot{border-color:var(--g);background:rgba(0,255,136,.06)}
.sxv-drop b{font-family:var(--orb);font-size:10px;letter-spacing:2px;color:var(--p);display:block;margin-bottom:4px}
.sxv-drop span{font-family:var(--mono);font-size:8.5px;letter-spacing:1px;color:rgba(255,255,255,.32);line-height:1.7}
.sxv-files{display:flex;flex-direction:column;gap:6px;margin-top:9px}
.sxv-f{border:1px solid rgba(0,245,255,.14);background:rgba(0,0,0,.22);padding:8px 9px}
.sxv-f-hd{display:flex;align-items:center;gap:6px;font-family:var(--mono);font-size:9px;color:rgba(255,255,255,.62)}
.sxv-f-meta{font-family:var(--mono);font-size:8px;color:rgba(0,245,255,.45);margin-top:3px;letter-spacing:.6px}
.sxv-f-warn{font-family:var(--mono);font-size:8px;color:var(--y);margin-top:3px;line-height:1.6}
.sxv-f-x{margin-left:auto;background:none;border:none;color:rgba(255,90,90,.65);cursor:pointer;font-size:13px;line-height:1}
.sxv-thumbs{display:flex;gap:4px;margin-top:6px;overflow-x:auto;padding-bottom:2px}
.sxv-thumbs figure{margin:0;flex:0 0 auto;text-align:center}
.sxv-thumbs img{width:52px;height:38px;object-fit:cover;border:1px solid rgba(0,245,255,.22);display:block}
.sxv-thumbs figcaption{font-family:var(--mono);font-size:7px;color:rgba(255,255,255,.3);margin-top:2px}
.sxv-note{font-family:var(--mono);font-size:8.5px;line-height:1.7;color:var(--y);margin-top:8px}
.sxv-hint{font-family:var(--mono);font-size:8px;line-height:1.75;color:rgba(255,255,255,.26);margin-top:9px;letter-spacing:.5px}
@media (prefers-reduced-motion:reduce){.sxv-ptt{transition:none}}
`;

const UI = {
  root: null, _noteT: 0,
  css() {
    if ($('sxv-css')) return;
    const s = document.createElement('style');
    s.id = 'sxv-css'; s.textContent = CSS;
    document.head.appendChild(s);
  },
  /* Две поверхности одного модуля:
     'live'     — в диалоге: микрофон, лог записей, приём файлов;
     'settings' — в SYSTEM → Голос и аватар: только сохраняемые настройки, без микрофона.
     Элементы не дублируются — каждый id существует ровно в одной панели. */
  html(mode) {
    const corners = '<div class="c tl"></div><div class="c tr"></div><div class="c bl"></div><div class="c br"></div>';
    if (mode === 'settings') {
      return '' + corners +
        '<div class="sec-ttl">ГОЛОСОВОЙ КАНАЛ · НАСТРОЙКИ</div>' +
        '<p class="sxv-cfg-lead">Переключатели сохраняются в этом браузере и действуют сразу — и в диалоге, и в окне голосового ввода. Микрофон здесь не нужен: запись живёт в диалоге и в кнопке 🎤 командной строки.</p>' +
        '<div class="sxv-row">' +
          '<button class="sxv-chip" id="sxv-tts">🔊 ОЗВУЧКА</button>' +
          '<button class="sxv-chip" id="sxv-hf">♾ HANDS-FREE</button>' +
          '<button class="sxv-chip" id="sxv-stop">■ ТИШИНА</button>' +
        '</div>' +
        '<div class="sxv-cfg-legend">' +
          '<div><b>🔊 ОЗВУЧКА</b> — переключатель. Горит: ответы SYNTHES читаются вслух. Погашен: только текст.</div>' +
          '<div><b>♾ HANDS-FREE</b> — переключатель. Горит: после ответа микрофон включается сам и останавливается по тишине (~1,6 с). Погашен: каждая запись начинается вручную.</div>' +
          '<div><b>■ ТИША</b> — не переключатель, а действие. Разовая кнопка: обрывает текущую речь и запись. Ничего не сохраняет и не гаснет.</div>' +
        '</div>' +
        '<div class="sxv-row">' +
          '<select class="sxv-sel" id="sxv-voice" aria-label="Голос синтеза"></select>' +
          '<label class="sxv-chip" style="cursor:default">ТЕМП <input type="range" class="sxv-rng" id="sxv-rate" min="0.6" max="1.6" step="0.02"></label>' +
          '<select class="sxv-sel" id="sxv-engine" aria-label="Движок распознавания">' +
            '<option value="auto">РАСПОЗНАВАНИЕ: АВТО</option>' +
            '<option value="web">ТОЛЬКО БРАУЗЕР</option>' +
            '<option value="remote">ТОЛЬКО WHISPER</option>' +
          '</select>' +
        '</div>' +
        '<div class="sxv-cfg-legend">' +
          '<div><b>Голос</b> — список голосов, установленных в системе. Пустой список означает, что в ОС нет голосов, а не ошибку приложения.</div>' +
          '<div><b>ТЕМП</b> — скорость речи, 0.6–1.6.</div>' +
          '<div><b>Распознавание</b>: АВТО — сперва браузер, при отказе Whisper по ключу. ТОЛЬКО БРАУЗЕР — офлайн-движок ОС, ключ не тратится. ТОЛЬКО WHISPER — всегда через провайдера, точнее и платно.</div>' +
        '</div>' +
        '<div class="sxv-hint" id="sxv-hint"></div>';
    }
    return '' + corners +
      '<div class="sec-ttl">ГОЛОСОВОЙ КАНАЛ · VOICE LINK</div>' +
      '<div class="sxv-stage">' +
        '<canvas class="sxv-ring" id="sxv-ring" width="196" height="196"></canvas>' +
        '<button class="sxv-ptt" id="sxv-ptt" aria-label="Записать голосовое сообщение">🎙</button>' +
      '</div>' +
      '<div class="sxv-state" id="sxv-state">ГОТОВ</div>' +
      '<div class="sxv-live" id="sxv-live"></div>' +
      '<div class="sxv-cfg-link">Настройки озвучки, голоса и распознавания — <a href="#" onclick="if(window.SXCanon){SXCanon.go(\'system\',\'voice\');}return false;">SYSTEM → Голос и аватар</a></div>' +
      '<div class="sxv-log" id="sxv-log"></div>' +
      '<div class="sxv-drop" id="sxv-drop" tabindex="0" role="button">' +
        '<b>МЕДИА-ВВОД</b>' +
        '<span>файл, фото, видео, GIF, аудио, PDF, DOCX/XLSX/PPTX, код<br>перетащите сюда или нажмите — разбор идёт локально</span>' +
        '<input type="file" id="sxv-file" multiple style="display:none">' +
      '</div>' +
      '<div class="sxv-files" id="sxv-files"></div>' +
      '<div class="sxv-row" id="sxv-sendrow" style="display:none">' +
        '<button class="btn sm" id="sxv-send-files">▶ ОТПРАВИТЬ АГЕНТУ</button>' +
        '<button class="btn sm danger" id="sxv-drop-files">СБРОС</button>' +
      '</div>' +
      '<div class="sxv-note" id="sxv-note"></div>';
  },
  state(t, cls) { const e = $('sxv-state'); if (e) { e.textContent = t; e.className = 'sxv-state ' + (cls || ''); } const a = $('av-status'); if (a) a.textContent = t; },
  live(t) { const e = $('sxv-live'); if (e) e.textContent = t ? '«' + t + '»' : ''; },
  meter(lv, sec) { const e = $('sxv-state'); if (e && REC.on) e.textContent = 'СЛУШАЮ · ' + mmss(sec); void lv; },
  mouth(on) {
    if (window.SXFace && !SXFace.cfg().mouth) on = false;
    const m = $('av-mouth'); if (m) m.classList.toggle('on', !!on);
    ['eye-l', 'eye-r'].forEach(id => { const e = $(id); if (e) e.classList.toggle('on', !!on); });
  },
  note(msg) {
    const e = $('sxv-note'); if (!e) return;
    e.textContent = msg ? '⚠ ' + msg : '';
    clearTimeout(this._noteT);
    if (msg) this._noteT = setTimeout(() => { e.textContent = ''; }, 12000);
  },
  fillVoices() {
    const s = $('sxv-voice'); if (!s) return;
    const vs = TTS.refresh();
    if (!vs.length) { s.innerHTML = '<option>ГОЛОСА СИСТЕМЫ НЕ НАЙДЕНЫ</option>'; return; }
    const cur = TTS.pick();
    s.innerHTML = vs.map(v => '<option value="' + esc(v.voiceURI) + '"' + (cur && v.voiceURI === cur.voiceURI ? ' selected' : '') + '>' + esc(v.name.slice(0, 26)) + ' · ' + esc(v.lang) + '</option>').join('');
  },
  sync() {
    const t = $('sxv-tts'), h = $('sxv-hf'), r = $('sxv-rate'), e = $('sxv-engine');
    if (t) t.classList.toggle('on', CFG.tts);
    if (h) h.classList.toggle('on', CFG.handsfree);
    if (r) r.value = CFG.rate;
    if (e) e.value = CFG.stt;
    const hint = $('sxv-hint');
    if (hint) {
      hint.innerHTML = 'ДВИЖОК: ' + (STT.webOK ? 'Web Speech (' + CFG.lang + ')' : 'Web Speech недоступен') +
        ' · РЕЗЕРВ: Whisper через ключ Groq/OpenAI<br>' +
        'Кадры видео и страницы PDF уходят в модель как изображения — нужен провайдер с vision (Anthropic / OpenAI-совместимый).';
    }
  },
  attachCount() {
    const store = attachStore();
    const row = $('sxv-sendrow');
    if (row) row.style.display = (store && store.length) ? 'flex' : 'none';
    const prev = $('sx-attach-preview');
    if (prev && store) {
      if (store.length) { prev.style.display = 'flex'; prev.textContent = '📎 ' + store.length + ' объект(ов) разобрано'; }
      else prev.style.display = 'none';
    }
  },
  /* карточка файла: создаёт или обновляет по месту */
  fileCard(e, host, el) {
    host = host || $('sxv-files');
    if (!host) return el || null;
    if (!el) { el = document.createElement('div'); el.className = 'sxv-f'; host.appendChild(el); }
    const ic = { image: '🖼', anim: '🎞', video: '🎬', audio: '🎧', pdf: '📕', office: '📘', text: '📄', binary: '⬛' }[e.kind] || '📄';
    el.innerHTML =
      '<div class="sxv-f-hd">' + ic + ' <b style="font-weight:600">' + esc(e.name) + '</b>' +
        (e.stage ? '<span style="color:var(--c);font-size:8px">· ' + esc(e.stage) + '…</span>' : '') +
        '<button class="sxv-f-x" data-x="' + esc(e.name) + '" title="Убрать">×</button></div>' +
      '<div class="sxv-f-meta">' + esc(e.meta || '') + (e.text ? ' · текст ' + e.text.length + ' симв.' : '') + '</div>' +
      (e.warn ? '<div class="sxv-f-warn">⚠ ' + esc(e.warn) + '</div>' : '') +
      (e.images && e.images.length
        ? '<div class="sxv-thumbs">' + e.images.slice(0, 8).map(i => '<figure><img src="' + i.data + '" alt=""><figcaption>' + esc(i.label || '') + '</figcaption></figure>').join('') + '</div>'
        : '');
    return el;
  }
};

/* ══════════════════════════════════════════════════════════════════════════
   ЛОГ ГОЛОСОВЫХ СООБЩЕНИЙ
══════════════════════════════════════════════════════════════════════════ */
const LOG = [];
let player = null, playingId = '';

function logAdd(rec) {
  rec.id = rec.id || uid();
  rec.ts = rec.ts || Date.now();
  LOG.push(rec);
  if (LOG.length > 60) LOG.splice(0, LOG.length - 60);
  renderLog();
  if (rec.blob) IDB.put({ id: rec.id, ts: rec.ts, role: rec.role, text: rec.text, dur: rec.dur, peaks: rec.peaks, blob: rec.blob, mime: rec.blob.type });
  return rec;
}
function bars(peaks, id) {
  const p = (peaks && peaks.length) ? peaks : new Array(28).fill(0.25);
  return '<span class="sxv-bars" data-b="' + escHtml(id) + '">' +
    p.map(v => '<i style="height:' + Math.max(2, Math.round(v * 22)) + 'px"></i>').join('') + '</span>';
}
function renderLog() {
  const box = $('sxv-log'); if (!box) return;
  if (!LOG.length) {
    box.innerHTML = '<div style="font-family:var(--mono);font-size:8.5px;color:rgba(255,255,255,.22);text-align:center;letter-spacing:1.4px;padding:10px 0">ДИАЛОГ ПУСТ · НАЖМИТЕ МИКРОФОН И ГОВОРИТЕ</div>';
    return;
  }
  box.innerHTML = LOG.slice(-24).map(r => {
    const who = r.role === 'u' ? 'ВЫ' : 'АГЕНТ';
    return '<div class="sxv-vm ' + escHtml(r.role) + '" data-id="' + escHtml(r.id) + '">' +
      '<div class="sxv-vm-hd">' +
        (r.blob || r.role === 'a' ? '<button class="sxv-play" data-play="' + escHtml(r.id) + '" aria-label="Воспроизвести">' + (r.role === 'a' ? '🔊' : '▶') + '</button>' : '') +
        (r.blob ? bars(r.peaks, r.id) : '<span style="flex:1"></span>') +
        '<span>' + who + (r.dur ? ' · ' + mmss(r.dur) : '') + '</span>' +
      '</div>' +
      (r.text ? '<div class="sxv-vm-tx' + (r.err ? ' err' : '') + '">' + nl2br(r.text) + '</div>' : '') +
      '</div>';
  }).join('');
  box.scrollTop = box.scrollHeight;
}
function stopPlayer() {
  if (player) { try { player.pause(); } catch (_) {} }
  const el = document.querySelector('.sxv-bars[data-b="' + playingId + '"]');
  if (el) el.querySelectorAll('i').forEach(i => i.classList.remove('on'));
  playingId = '';
}
function play(id) {
  const rec = LOG.find(r => r.id === id); if (!rec) return;
  if (rec.role === 'a') { TTS.stop(); TTS.say(rec.text); return; }
  if (!rec.blob) return;
  if (playingId === id) { stopPlayer(); return; }
  stopPlayer();
  playingId = id;
  if (!rec.url) rec.url = URL.createObjectURL(rec.blob);
  player = player || new Audio();
  player.src = rec.url;
  const wrap = document.querySelector('.sxv-bars[data-b="' + id + '"]');
  const items = wrap ? Array.from(wrap.querySelectorAll('i')) : [];
  player.ontimeupdate = () => {
    const k = player.duration ? player.currentTime / player.duration : 0;
    items.forEach((el, i) => el.classList.toggle('on', i / items.length <= k));
  };
  player.onended = stopPlayer;
  player.play().catch(() => { UI.note('Браузер заблокировал автовоспроизведение — нажмите ещё раз.'); stopPlayer(); });
}

/* ══════════════════════════════════════════════════════════════════════════
   ЛОГИКА ДИАЛОГА
══════════════════════════════════════════════════════════════════════════ */
async function askAgent(text) {
  const inp = $('chat-inp');
  if (!inp || typeof window.sendMsg !== 'function') throw new Error('модуль чата не загружен');
  if (busy()) throw new Error('агент ещё отвечает');
  inp.value = text;
  voice.active = true;
  UI.state('АГЕНТ ДУМАЕТ', 'c');
  Ring.mode('tts');
  /* FIX: страховочный таймаут — сброс voice.active через 3 мин если sendMsg завис */
  const guard = setTimeout(() => { voice.active = false; }, 180000);
  try { await window.sendMsg(); }
  finally { clearTimeout(guard); voice.active = false; }
  const h = hist();
  const last = h.length ? h[h.length - 1] : null;
  return (last && last.role === 'assistant') ? String(last.content || '') : '';
}

const API = {
  epoch: 0,
  async cancel() {
    this.epoch++; REC.generation++; CFG.handsfree=false; voice.active=false; TTS.stop(); stopPlayer();
    if(REC.on) await REC.stop();
    if(REC.stream){REC.stream.getTracks().forEach(t=>t.stop());REC.stream=null;}
    if(REC.web){REC.web.stop();REC.web=null;}
    REC.on=false; UI.state('ГОТОВ','');
    const b=$('sxv-ptt');if(b){b.classList.remove('rec','busy');b.textContent='🎙';}
    UI.sync();
  },
  async pttToggle() {
    if (REC.on) return this.pttStop();
    if (TTS.speaking) { TTS.stop(); }            // barge-in: перебиваем агента
    if (busy()) { UI.note('Агент ещё формирует ответ.'); return; }
    try {
      await REC.start();
      if(!REC.on)return;
      $('sxv-ptt').classList.add('rec');
      $('sxv-ptt').textContent = '■';
      UI.state('СЛУШАЮ', 'g');
      UI.live('');
    } catch (e) {
      if(REC.stream){REC.stream.getTracks().forEach(t=>t.stop());REC.stream=null;}
      UI.state('МИКРОФОН НЕДОСТУПЕН', 'r');
      UI.note(String((e && e.message) || e));
    }
  },
  async pttStop() {
    if (!REC.on) return;
    const epoch=this.epoch;
    const btn = $('sxv-ptt') || { classList: { add() {}, remove() {} } };
    let res;
    try { res = await REC.stop(); }
    catch (e) { REC.on = false; btn.classList.remove('rec'); UI.state('СБОЙ ЗАПИСИ', 'r'); UI.note(String(e && e.message || e)); return; }
    if (!res || epoch!==this.epoch) { btn.classList.remove('rec'); return; }
    btn.classList.remove('rec'); btn.classList.add('busy'); btn.textContent = '⋯';
    UI.state('РАСШИФРОВКА', 'c'); Ring.mode('idle');
    let text = (CFG.stt === 'remote' ? '' : (res.webText || '')).trim();
    let err = '';
    if (!text && CFG.stt !== 'web') {
      try { const r = await STT.remote(res.blob); text = r.text; }
      catch (e) { err = String((e && e.message) || e); }
    }
    if (!text && CFG.stt === 'web' && res.webErr) err = 'Web Speech: ' + res.webErr;
    btn.classList.remove('busy'); btn.textContent = '🎙';
    UI.live('');

    if(epoch!==this.epoch)return;
    logAdd({ role: 'u', text: text || '(речь не распознана)', dur: res.dur, peaks: res.peaks, blob: res.blob, err: !text });
    if (!text) {
      UI.state('НЕ РАСПОЗНАНО', 'r');
      UI.note(err || 'Речь не распознана. Аудио сохранено — можно прослушать.');
      return;
    }
    if (!CFG.autoSend) { UI.state('ГОТОВ', ''); return; }
    await this.dispatch(text);
  },
  async dispatch(text) {
    const epoch=this.epoch;
    try {
      const reply = await askAgent(text);
      if(epoch!==this.epoch)return;
      const bad = /^⚠/.test(reply);
      logAdd({ role: 'a', text: reply || '(пустой ответ)', err: bad });
      if (bad) { TTS.stop(); TTS.say('Ошибка связи с провайдером.'); UI.state('ОШИБКА ПРОВАЙДЕРА', 'r'); return; }
      TTS.flush(reply, () => {                    // единственная точка завершения реплики
        UI.state('ГОТОВ', '');
        if (epoch===API.epoch && CFG.handsfree && !REC.on && !busy()) setTimeout(() => { if(epoch===API.epoch && CFG.handsfree && !REC.on) API.pttToggle(); }, 400);
      });
    } catch (e) {
      UI.state('СБОЙ', 'r');
      UI.note(String((e && e.message) || e));
    }
  },
  async sendFiles() {
    const store = attachStore();
    if (!store || !store.length) return;
    const names = store.map(a => a.name).join(', ');
    UI.state('ОТПРАВКА ФАЙЛОВ', 'c');
    logAdd({ role: 'u', text: '📎 ' + names });
    await API.dispatch('Разбери приложенные данные: что это, что важного внутри, какие выводы.');
  }
};

/* ══════════════════════════════════════════════════════════════════════════
   МОНТАЖ
══════════════════════════════════════════════════════════════════════════ */
function bind() {
  const P = UI.root;
  $('sxv-ptt').addEventListener('click', () => API.pttToggle());
  $('sxv-tts').addEventListener('click', () => { CFG.tts = !CFG.tts; if (!CFG.tts) TTS.stop(); saveCfg(); UI.sync(); });
  $('sxv-hf').addEventListener('click', () => { CFG.handsfree = !CFG.handsfree; saveCfg(); UI.sync(); });
  $('sxv-stop').addEventListener('click', () => API.cancel());
  $('sxv-voice').addEventListener('change', e => { CFG.voiceURI = e.target.value; saveCfg(); });
  $('sxv-rate').addEventListener('input', e => { CFG.rate = +e.target.value; saveCfg(); });
  $('sxv-engine').addEventListener('change', e => { CFG.stt = e.target.value; saveCfg(); UI.sync(); });

  $('sxv-log').addEventListener('click', e => {
    const b = e.target.closest('[data-play]');
    if (b) play(b.getAttribute('data-play'));
  });

  const drop = $('sxv-drop'), file = $('sxv-file');
  file.setAttribute('accept', ACCEPT);
  drop.addEventListener('click', () => file.click());
  drop.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); file.click(); } });
  file.addEventListener('change', e => { addFiles(e.target.files); e.target.value = ''; });
  ['dragenter', 'dragover'].forEach(ev => P.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('hot'); }));
  ['dragleave', 'drop'].forEach(ev => P.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('hot'); }));
  P.addEventListener('drop', e => { if (e.dataTransfer && e.dataTransfer.files.length) addFiles(e.dataTransfer.files); });

  $('sxv-files').addEventListener('click', e => {
    const x = e.target.closest('[data-x]');
    if (!x) return;
    const name = x.getAttribute('data-x');
    const store = attachStore();
    if (store) { const i = store.findIndex(a => a.name === name); if (i >= 0) store.splice(i, 1); }
    const card = x.closest('.sxv-f'); if (card) card.remove();
    UI.attachCount();
  });
  $('sxv-send-files').addEventListener('click', () => API.sendFiles());
  $('sxv-drop-files').addEventListener('click', () => { if (typeof window.clearChatAttach === 'function') window.clearChatAttach(); });

  document.addEventListener('keydown', e => {
    if (e.code === 'Space' && e.ctrlKey && UI.root && UI.root.offsetParent) { e.preventDefault(); API.pttToggle(); }
  });
  window.addEventListener('beforeunload', () => { try { TTS.stop(); if (REC.on) REC.stop(); } catch (_) {} });
}

function mountSettings() {
  const host = $('sxv-settings-host');
  if (!host || $('sxv-settings-panel')) return;
  const sp = document.createElement('div');
  sp.className = 'panel sxv sxv-settings';
  sp.id = 'sxv-settings-panel';
  sp.innerHTML = UI.html('settings');
  host.appendChild(sp);
}
function mount() {
  const host = $('voice-host');
  if (!host) return false;
  if ($('sxv-panel')) { mountSettings(); return true; }
  UI.css();
  const p = document.createElement('div');
  p.className = 'panel sxv';
  p.id = 'sxv-panel';
  p.innerHTML = UI.html('live');
  const first = host.querySelector('.panel');
  if (first && first.nextSibling) host.insertBefore(p, first.nextSibling);
  else host.appendChild(p);
  UI.root = p;
  mountSettings();          // настройки должны существовать до bind(): там живут их id
  Ring.init($('sxv-ring'));
  bind();
  UI.fillVoices();
  UI.sync();
  renderLog();
  UI.attachCount();
  IDB.all().then(rows => {
    rows.forEach(r => LOG.push({ id: r.id, ts: r.ts, role: r.role, text: r.text, dur: r.dur, peaks: r.peaks, blob: r.blob }));
    renderLog();
  });
  return true;
}

function hijackLegacyCall() {
  const sx = window.SX;
  if (!sx || typeof sx.call !== 'function' || sx.call.__sxv) return;
  const orig = sx.call;
  const wrapped = function (kind) {
    if (kind === 'voice') {
      const p = $('sxv-panel');
      if (p) { p.scrollIntoView({ behavior: 'smooth', block: 'center' }); API.pttToggle(); return; }
    }
    return orig.apply(this, arguments);
  };
  wrapped.__sxv = true;
  sx.call = wrapped;
}

function boot() {
  installBridge();
  installAttachHooks();
  let n = 0;
  const t = setInterval(() => {
    if (mount() || ++n > 100) clearInterval(t);
    installBridge();                       // поздние патчи могли переопределить stream
    hijackLegacyCall();
  }, 200);
  console.log('[SINTEZ] VOICE LINK + MEDIA INGEST ' + V + ' активен');
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(boot, 600), { once: true });
else setTimeout(boot, 600);

window.SXVoice = { cfg: CFG, ingest, report, TTS, STT, REC, API, ask: askAgent, version: V, readText, outlineOf, capText };

})();

