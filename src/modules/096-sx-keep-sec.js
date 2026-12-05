
/* ═══════════════════════════════════════════════════════════════════════════
   Syntes COR · SXKEEP + SXSEC  v1.0.0  (0.0.9)
   Журнал і проєкти «надовго» + Секретар без LLM.

   SXKEEP — СОХРАННОСТЬ (чинить причини, які видно в коді)
     1. Кошик: кнопки ✕ раніше видаляли запис миттєво. Тепер запис іде в кошик (IndexedDB, 180 діб)
        і лишається панель «Повернути» на 10 с. Повернення зберігає id (звʼязок задача → проєкт цілий).
     2. Переповнення localStorage: LS.rawSet мовчки тримав дані лише у памʼяті вкладки. Тепер відхилений
        запис одразу потрапляє в IndexedDB; на наступному запуску він зливається з диском (за id).
     3. Дзеркало й знімки: ключі журналу, проєктів, задач, лабораторії, фінансів, протоколу Секретаря
        дзеркаляться в IndexedDB; знімок на кожну добу (30 діб) + перший знімок кожного місяця — без обмеження.
     4. Якщо ключ зник з localStorage, а копія є — банер питає, чи відновити (мовчки не воскрешає).
     5. navigator.storage.persist() — просить у браузера не чистити сховище.
     6. «Завантажити копію» / «Відновити з файлу» — повний експорт, у тому числі v2-ключі, яких не було
        в старому експорті SINTEZ_DATA.
     МЕЖА (чесно): копія лежить у тому ж браузері. Стирання даних сайту або видалення застосунку прибере
     і її; від цього захищає лише завантажений файл або (окремим рішенням) хмарне дзеркало.

   SXSEC — СЕКРЕТАР (правила, без LLM; пише лише з фактів подій)
     · протокол дня одним рядком (upsert, без дублів): обміни, провайдери, задачі, рішення, сни, проєкти;
     · рішення людини з діалогу («вирішили…», «дедлайн…», «ПОДТВЕРЖДАЮ…») — з маскуванням секретів;
     · збої задач → запис типу «Помилка»; зміни статусу проєкту → «Рішення»;
     · гігієна проєктів: 14 діб без активності → пауза; усі задачі закриті → «Завершено»; дедлайн минув;
     · кандидати нових проєктів: фраза «проєкт «X»/Project X», згаданий ≥ 2 разів.
     Режим: off · suggest (за замовчуванням: пише протокол і пропонує) · auto (застосовує оборотні
     пропозиції сам і пише це в журнал). Незворотного не робить: видалення — лише людина, через кошик.

   Дані: IndexedDB «sx-keep-v1» (cur · hist · trash); localStorage sx_sec_v1.
   Діагностика: SXKEEP.selftest(), SXSEC.selftest().  Відкат: SXKEEP.off() / SXSEC.off() або видалити <script>.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.SXKEEP) return;
  var V = '1.0.0';
  var KEYS = ['sx_journal2_v1', 'sx_journal_v1', 'sx_projects_v2', 'sx_tasks_v2', 'sx_lab_v1', 'sx_fin_v2', 'sx_sec_v1', 'sx_spend_daily_v1'];
  var MERGE = { sx_journal2_v1: 'rows', sx_projects_v2: 'rows', sx_tasks_v2: 'rows', sx_lab_v1: 'rows', sx_fin_v2: 'rows', sx_journal_v1: 'array' };
  var KIND_KEY = { journal: 'sx_journal2_v1', project: 'sx_projects_v2', task: 'sx_tasks_v2', lab: 'sx_lab_v1', fin: 'sx_fin_v2' };
  var KIND_MOD = { journal: 'JOURNAL', project: 'PROJ', task: 'TASKS', lab: 'LAB', fin: 'FIN' };
  var TRASH_DAYS = 180, TRASH_MAX = 1000, HIST_DAYS = 30, SYNC_MS = 15000;
  var DB = 'sx-keep-v1';

  function $(id) { return document.getElementById(id); }
  function bi(u, e) {
    try { if (window.SXCanon && SXCanon.bi) return SXCanon.bi(u, e); } catch (x) {}
    return u;
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pad(n) { return String(n).padStart(2, '0'); }
  function dayKey(ts) { var d = new Date(ts || Date.now()); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function hash(str) { var h = 2166136261, i; str = String(str); for (i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = (h * 16777619) >>> 0; } return h.toString(36); }
  function nx() { return window.SXNEXT || null; }
  function mod(name) { var n = nx(); return n && n[name] ? n[name] : null; }
  function lsRaw(k) { try { if (window.LS && LS.raw) return LS.raw(k); } catch (e) {} try { return localStorage.getItem(k); } catch (e2) { return null; } }
  function diskRaw(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function toast(m) { try { var el = $('canon-toast'); if (!el) return; el.textContent = m; el.hidden = false; clearTimeout(toast._t); toast._t = setTimeout(function () { el.hidden = true; }, 6000); } catch (e) {} }
  function parse(raw) { try { return JSON.parse(raw); } catch (e) { return null; } }
  function fmtTime(ts) { if (!ts) return '—'; var d = new Date(ts); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function fmtKb(n) { return n >= 1048576 ? (n / 1048576).toFixed(1) + ' МБ' : Math.max(1, Math.round(n / 1024)) + ' КБ'; }

  /* ───────── IndexedDB (с запасным вариантом в памяти) ───────── */
  var idb = null, memDb = { cur: {}, hist: {}, trash: {} }, idbOk = false;
  var ready = new Promise(function (resolve) {
    try {
      if (!window.indexedDB) { resolve(false); return; }
      var rq = indexedDB.open(DB, 1);
      rq.onupgradeneeded = function () {
        var d = rq.result;
        if (!d.objectStoreNames.contains('cur')) d.createObjectStore('cur', { keyPath: 'k' });
        if (!d.objectStoreNames.contains('hist')) d.createObjectStore('hist', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('trash')) d.createObjectStore('trash', { keyPath: 'id' });
      };
      rq.onsuccess = function () { idb = rq.result; idbOk = true; resolve(true); };
      rq.onerror = function () { resolve(false); };
      rq.onblocked = function () { resolve(false); };
    } catch (e) { resolve(false); }
  });
  function keyOf(store, o) { return store === 'cur' ? o.k : o.id; }
  function dbPut(store, o) {
    return ready.then(function (ok) {
      if (!ok) { memDb[store][keyOf(store, o)] = o; return true; }
      return new Promise(function (res) {
        try { var t = idb.transaction(store, 'readwrite'); t.objectStore(store).put(o); t.oncomplete = function () { res(true); }; t.onerror = t.onabort = function () { memDb[store][keyOf(store, o)] = o; res(false); }; }
        catch (e) { memDb[store][keyOf(store, o)] = o; res(false); }
      });
    });
  }
  function dbDel(store, key) {
    return ready.then(function (ok) {
      if (!ok) { delete memDb[store][key]; return true; }
      return new Promise(function (res) {
        try { var t = idb.transaction(store, 'readwrite'); t.objectStore(store).delete(key); t.oncomplete = function () { res(true); }; t.onerror = t.onabort = function () { res(false); }; }
        catch (e) { res(false); }
      });
    });
  }
  function dbAll(store) {
    return ready.then(function (ok) {
      if (!ok) return Object.keys(memDb[store]).map(function (k) { return memDb[store][k]; });
      return new Promise(function (res) {
        try { var rq = idb.transaction(store, 'readonly').objectStore(store).getAll(); rq.onsuccess = function () { res(rq.result || []); }; rq.onerror = function () { res([]); }; }
        catch (e) { res([]); }
      });
    });
  }

  /* ───────── слияние (по id) ───────── */
  var tomb = {};   /* kind:id → true: удалено человеком, не воскрешать при слиянии */
  function rowKey(key, r) { return key === 'sx_journal_v1' ? (r.ts + '|' + String(r.task || '').slice(0, 40)) : r.id; }
  function mergeRaw(key, aRaw, bRaw, preferB) {
    var kind = MERGE[key]; if (!kind) return aRaw;
    var a = parse(aRaw), b = parse(bRaw);
    if (!b) return aRaw; if (!a) return bRaw;
    var kk = null; Object.keys(KIND_KEY).forEach(function (k) { if (KIND_KEY[k] === key) kk = k; });
    function dead(r) { return kk && r && r.id && tomb[kk + ':' + r.id]; }
    var A = kind === 'array' ? a : a.rows, B = kind === 'array' ? b : b.rows;
    if (!Array.isArray(A) || !Array.isArray(B)) return aRaw;
    var seen = {}, out = [];
    A.forEach(function (r) { if (!r || dead(r)) return; seen[rowKey(key, r)] = out.length; out.push(r); });
    B.forEach(function (r) {
      if (!r || dead(r)) return; var id = rowKey(key, r);
      if (id in seen) { if (preferB) out[seen[id]] = r; return; }
      seen[id] = out.length; out.push(r);
    });
    if (kind === 'array') return JSON.stringify(out);
    a.rows = out; return JSON.stringify(a);
  }
  function countRows(raw) { var o = parse(raw); if (!o) return 0; return Array.isArray(o) ? o.length : (o.rows ? o.rows.length : 0); }

  /* ───────── синхронизация: зеркало + суточные снимки ───────── */
  var last = {}, st = { lastSync: 0, persisted: null, persistAsked: false, overflow: false, restoredNote: '', errors: 0 };
  function sync(force) {
    return ready.then(function (ok) {
      var jobs = [];
      KEYS.forEach(function (k) {
        var raw = lsRaw(k); if (raw == null || raw === '') return;
        if (pending.some(function (p) { return p.k === k; })) return;   /* копия ждёт решения человека — не трогаем */
        var h = hash(raw); if (!force && last[k] === h) return;
        last[k] = h;
        var ov = diskRaw(k) !== raw, ts = Date.now(), day = dayKey(ts), n = countRows(raw);
        if (ov) st.overflow = true;
        jobs.push(dbPut('cur', { k: k, v: raw, ts: ts, h: h, ov: ov, n: n }));
        /* снимок суток не заменяем «более пустым»: утренняя полная версия важнее вечерней пустой */
        jobs.push(dbAll('hist').then(function (all) {
          var prev = all.filter(function (x) { return x.id === k + '@' + day; })[0];
          if (prev && n === 0 && countRows(prev.v) > 0) return true;
          return dbPut('hist', { id: k + '@' + day, key: k, day: day, ts: ts, v: raw });
        }));
      });
      st.lastSync = Date.now();
      return Promise.all(jobs);
    }).catch(function () { st.errors++; });
  }
  function reject(k, v) {   /* вызывается из LS.rawSet, когда localStorage отклонил запись */
    if (KEYS.indexOf(k) < 0) return;
    st.overflow = true; last[k] = hash(v);
    dbPut('cur', { k: k, v: String(v), ts: Date.now(), h: last[k], ov: true });
    toast(bi('Сховище браузера переповнене: запис «' + k + '» збережено в резервній копії.', 'Browser storage is full: “' + k + '” was saved to the backup copy.'));
  }
  function pruneHist() {
    return dbAll('hist').then(function (all) {
      var cut = dayKey(Date.now() - HIST_DAYS * 86400000), firstOfMonth = {};
      all.sort(function (a, b) { return a.day < b.day ? -1 : 1; });
      all.forEach(function (r) { var m = r.key + '|' + r.day.slice(0, 7); if (!firstOfMonth[m]) firstOfMonth[m] = r.id; });
      var jobs = [];
      all.forEach(function (r) { if (r.day < cut && firstOfMonth[r.key + '|' + r.day.slice(0, 7)] !== r.id) jobs.push(dbDel('hist', r.id)); });
      return Promise.all(jobs);
    });
  }

  /* ───────── корзина ───────── */
  function titleOf(r) { return String(r.title || r.text || r.name || r.note || r.id || '').replace(/\s+/g, ' ').slice(0, 70); }
  var trashCache = [];
  function refreshTrash() {
    return dbAll('trash').then(function (all) {
      var cut = Date.now() - TRASH_DAYS * 86400000, jobs = [];
      all.sort(function (a, b) { return b.ts - a.ts; });
      var keep = [];
      all.forEach(function (t, i) { if (t.ts < cut || i >= TRASH_MAX) jobs.push(dbDel('trash', t.id)); else keep.push(t); });
      trashCache = keep; tomb = {}; keep.forEach(function (t) { if (t.row && t.row.id) tomb[t.kind + ':' + t.row.id] = true; });
      return Promise.all(jobs).then(function () { return keep; });
    });
  }
  var undoTimer = 0;
  function showUndo(item) {
    try {
      var el = $('sx-keep-undo');
      if (!el) { el = document.createElement('div'); el.id = 'sx-keep-undo'; el.style.cssText = 'position:fixed;left:12px;right:12px;bottom:76px;z-index:2600;background:#12182a;border:1px solid rgba(127,231,255,.4);border-radius:14px;padding:10px 14px;display:flex;gap:10px;align-items:center;font:500 14px "Exo 2",sans-serif;color:#e8f0ff;box-shadow:0 8px 30px rgba(0,0,0,.5)'; document.body.appendChild(el); }
      el.innerHTML = '<span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(bi('Видалено: ', 'Deleted: ')) + esc(titleOf(item.row)) + '</span><button type="button" data-sxk="undo" data-id="' + esc(item.id) + '" style="background:#7fe7ff;color:#04121a;border:0;border-radius:10px;padding:8px 14px;font-weight:700">' + esc(bi('ПОВЕРНУТИ', 'UNDO')) + '</button>';
      el.hidden = false; clearTimeout(undoTimer); undoTimer = setTimeout(function () { el.hidden = true; }, 10000);
    } catch (e) {}
  }
  function trashRow(kind, rows, id) {   /* вызывается внутри del() каждого хранилища, до удаления */
    try {
      var r = (rows || []).filter(function (x) { return x && x.id === id; })[0]; if (!r) return;
      var item = { id: kind + ':' + id, kind: kind, row: JSON.parse(JSON.stringify(r)), ts: Date.now() };
      tomb[kind + ':' + id] = true; trashCache = [item].concat(trashCache.filter(function (t) { return t.id !== item.id; }));
      dbPut('trash', item); showUndo(item);
      if (window.SXSEC && SXSEC.onDelete) SXSEC.onDelete(kind, r);
    } catch (e) { st.errors++; }
  }
  function trashRestore(id) {
    var it = trashCache.filter(function (t) { return t.id === id; })[0];
    if (!it) return Promise.resolve(false);
    var m = mod(KIND_MOD[it.kind]);
    if (!m || !m.restore) { toast(bi('Модуль ще не готовий.', 'Module not ready.')); return Promise.resolve(false); }
    m.restore(it.row); delete tomb[it.kind + ':' + it.row.id];
    trashCache = trashCache.filter(function (t) { return t.id !== id; });
    return dbDel('trash', id).then(function () { try { nx().ui.refresh(); } catch (e) {} sync(true); try { var u = $('sx-keep-undo'); if (u) u.hidden = true; } catch (e2) {} toast(bi('Повернуто: ', 'Restored: ') + titleOf(it.row)); return true; });
  }
  function trashPurge(id) { trashCache = trashCache.filter(function (t) { return t.id !== id; }); return dbDel('trash', id); }

  /* ───────── persist / usage ───────── */
  function askPersist() {
    if (st.persistAsked) return; st.persistAsked = true;
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().then(function (g) { st.persisted = !!g; }).catch(function () {}); } catch (e) {}
  }
  function usage() {
    var out = { ls: 0, top: [], idb: null, quota: null, persisted: st.persisted, idbOk: idbOk }, i, k, v;
    try { for (i = 0; i < localStorage.length; i++) { k = localStorage.key(i); v = localStorage.getItem(k) || ''; var sz = (k.length + v.length) * 2; out.ls += sz; out.top.push([k, sz]); } out.top.sort(function (a, b) { return b[1] - a[1]; }); out.top = out.top.slice(0, 4); } catch (e) {}
    return (navigator.storage && navigator.storage.estimate ? navigator.storage.estimate().then(function (e) { out.idb = e.usage; out.quota = e.quota; return out; }).catch(function () { return out; }) : Promise.resolve(out))
      .then(function (o) { try { return (navigator.storage && navigator.storage.persisted ? navigator.storage.persisted().then(function (p) { o.persisted = p; st.persisted = p; return o; }) : o); } catch (e) { return o; } });
  }

  /* ───────── экспорт / импорт ───────── */
  function snapshotObj() {
    var o = { format: 'syntes-keep-v1', createdAt: new Date().toISOString(), version: V, keys: {}, trash: trashCache.slice() };
    KEYS.forEach(function (k) { var r = lsRaw(k); if (r != null) o.keys[k] = r; });
    return o;
  }
  function exportAll() {
    var blob = new Blob([JSON.stringify(snapshotObj(), null, 1)], { type: 'application/json' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'SYNTES_KEEP_' + dayKey() + '.json';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 1500);
  }
  function importText(text) {
    var o = parse(text); if (!o || o.format !== 'syntes-keep-v1' || !o.keys) throw new Error(bi('Це не файл копії Syntes.', 'Not a Syntes backup file.'));
    var n = 0;
    (o.trash || []).forEach(function (t) { if (t && t.id && t.row && t.row.id) { tomb[t.kind + ':' + t.row.id] = true; } });
    Object.keys(o.keys).forEach(function (k) {
      if (KEYS.indexOf(k) < 0) return;
      var cur = diskRaw(k), inc = o.keys[k], next = inc;
      if (cur && MERGE[k]) next = mergeRaw(k, cur, inc, false); else if (cur && !MERGE[k]) return;
      try { localStorage.setItem(k, next); n++; } catch (e) { reject(k, next); }
    });
    return n;
  }

  /* ───────── снимки ───────── */
  function snapList() { return dbAll('hist').then(function (a) { return a.sort(function (x, y) { return y.day < x.day ? -1 : y.day > x.day ? 1 : 0; }); }); }
  function snapMerge(id) {
    return dbAll('hist').then(function (a) {
      var s = a.filter(function (x) { return x.id === id; })[0]; if (!s || !MERGE[s.key]) return false;
      var cur = diskRaw(s.key) || lsRaw(s.key) || ''; var next = cur ? mergeRaw(s.key, cur, s.v, false) : s.v;
      try { localStorage.setItem(s.key, next); } catch (e) { reject(s.key, next); }
      return true;
    });
  }

  /* ───────── восстановление при старте ───────── */
  var pending = [];   /* ключи, которых нет на диске, но есть копия — спросим человека */
  function recover() {
    return ready.then(function () { return Promise.all([dbAll('cur'), refreshTrash()]); }).then(function (r) {
      var cur = r[0], merged = [], miss = [];
      cur.forEach(function (c) {
        if (KEYS.indexOf(c.k) < 0 || !c.v) return;
        var d = diskRaw(c.k);
        var lost = d == null || d === '' || (MERGE[c.k] && countRows(d) === 0);
        if (lost && countRows(c.v) > 0) { miss.push({ k: c.k, n: countRows(c.v), ts: c.ts }); return; }
        if (c.ov && d != null && c.v !== d && MERGE[c.k]) {
          var m = mergeRaw(c.k, d, c.v, true);
          if (m !== d) { try { localStorage.setItem(c.k, m); merged.push(c.k); } catch (e) { st.overflow = true; } }
        }
      });
      pending = miss;
      if (merged.length) {
        st.restoredNote = bi('Дописано з резервної копії (запис не встиг на диск): ', 'Recovered from the backup (write never reached disk): ') + merged.join(', ');
        var again = false; try { again = sessionStorage.getItem('sx_keep_reloaded') === '1'; sessionStorage.setItem('sx_keep_reloaded', '1'); } catch (e) {}
        if (!again) { try { location.reload(); } catch (e2) {} return; }
      }
      if (miss.length) showBanner();
      return pruneHist();
    });
  }
  function showBanner() {
    try {
      var el = $('sx-keep-banner');
      if (!el) { el = document.createElement('div'); el.id = 'sx-keep-banner'; el.style.cssText = 'position:fixed;left:10px;right:10px;top:10px;z-index:2700;background:#161b30;border:1px solid #ffb300;border-radius:14px;padding:12px 14px;font:500 14px "Exo 2",sans-serif;color:#e8f0ff;box-shadow:0 8px 30px rgba(0,0,0,.6)'; document.body.appendChild(el); }
      el.innerHTML = '<div style="margin-bottom:8px"><b>' + esc(bi('Знайшов резервну копію, а в браузері цих даних немає:', 'Found a backup, but these data are missing in the browser:')) + '</b><br>' + pending.map(function (p) { return esc(p.k) + ' · ' + p.n + ' ' + esc(bi('зап.', 'rows')) + ' · ' + new Date(p.ts).toLocaleDateString(); }).join('<br>') + '</div>' +
        '<button type="button" data-sxk="restore-all" style="background:#7fe7ff;color:#04121a;border:0;border-radius:10px;padding:9px 14px;font-weight:700;margin-right:8px">' + esc(bi('ВІДНОВИТИ', 'RESTORE')) + '</button>' +
        '<button type="button" data-sxk="drop-all" style="background:transparent;color:#e8f0ff;border:1px solid rgba(255,255,255,.3);border-radius:10px;padding:9px 14px">' + esc(bi('НІ, ЗАБУТИ КОПІЮ', 'NO, FORGET THE COPY')) + '</button>';
      el.hidden = false;
    } catch (e) {}
  }
  function restoreAll() {
    var jobs = pending.map(function (p) { return dbAll('cur').then(function (cur) { var c = cur.filter(function (x) { return x.k === p.k; })[0]; if (c) { try { localStorage.setItem(p.k, c.v); } catch (e) { reject(p.k, c.v); } } }); });
    return Promise.all(jobs).then(function () { try { sessionStorage.setItem('sx_keep_reloaded', '1'); } catch (e) {} location.reload(); });
  }
  function dropAll() { var jobs = pending.map(function (p) { return dbDel('cur', p.k); }); pending = []; var el = $('sx-keep-banner'); if (el) el.hidden = true; return Promise.all(jobs); }

  var timer = 0;
  function start() {
    recover().then(function () { return sync(true); });
    timer = setInterval(function () { sync(false); }, SYNC_MS);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') sync(false); });
    window.addEventListener('pagehide', function () { sync(false); });
    var once = function () { askPersist(); document.removeEventListener('pointerdown', once, true); document.removeEventListener('keydown', once, true); };
    document.addEventListener('pointerdown', once, true); document.addEventListener('keydown', once, true);
    try { if (navigator.storage && navigator.storage.persisted) navigator.storage.persisted().then(function (p) { st.persisted = p; }); } catch (e) {}
  }

  /* ═══════════════════════════ SXSEC · СЕКРЕТАР ═══════════════════════════ */
  var SKEY = 'sx_sec_v1';
  var S = null;
  function sdef() { return { v: 1, mode: 'suggest', journal: true, days: {}, act: {}, mentions: {}, props: [], dismissed: {}, dreamSeen: 0, hygieneDay: '' }; }
  function sload() {
    var o = parse(lsRaw(SKEY)); S = sdef();
    if (o && typeof o === 'object') Object.keys(o).forEach(function (k) { S[k] = o[k]; });
    if (['off', 'suggest', 'auto'].indexOf(S.mode) < 0) S.mode = 'suggest';
    return S;
  }
  var saveT = 0;
  function ssave() { clearTimeout(saveT); saveT = setTimeout(function () { try { var s = JSON.stringify(S); if (window.LS && LS.rawSet) LS.rawSet(SKEY, s); else localStorage.setItem(SKEY, s); } catch (e) {} }, 400); }
  function sday(d) { d = d || dayKey(); if (!S.days[d]) S.days[d] = { ex: 0, prov: {}, tOk: 0, tFail: 0, dec: [], touched: {}, dr: 0, props: 0 }; return S.days[d]; }
  function spruneDays() { var keys = Object.keys(S.days).sort(); while (keys.length > 60) delete S.days[keys.shift()]; }

  var SECRET = /(sk-ant-[A-Za-z0-9_\-]{6,}|sk-[A-Za-z0-9_\-]{16,}|xai-[A-Za-z0-9]{16,}|gsk_[A-Za-z0-9]{16,}|AIza[A-Za-z0-9_\-]{16,}|eyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-.]{10,}|sb_secret_[A-Za-z0-9_\-]+|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|\b\d{6,}:[A-Za-z0-9_\-]{30,}\b)/g;
  function mask(s) { return String(s == null ? '' : s).replace(SECRET, '[ключ приховано]'); }
  var KEYLINE = /(решил|решение|договорил|итог|вывод|дедлайн|deadline|\bdecided\b|\bchose\b|\bagreed\b|рішення|вирішив|вирішили|домовил|висновок|підсумок|утверждаю|затверджую|подтверждаю)/i;
  function decisions(text) {
    var out = [];
    String(text || '').replace(/```[\s\S]*?```/g, ' ').split(/\n+/).forEach(function (l) {
      l = l.replace(/\s+/g, ' ').trim();
      if (l.length > 12 && l.length < 220 && KEYLINE.test(l)) out.push(mask(l));
    });
    return out.slice(0, 4);
  }
  var RE_Q = /(?:[Пп]роект|[Пп]роєкт|[Pp]roject)\s+[«"“„']([^»"”“'\n]{3,60})[»"”']/g;
  var RE_C = /(?:[Пп]роект|[Пп]роєкт|[Pp]roject)\s+([A-ZА-ЯІЇЄҐ][\p{L}\p{N}_\-]{2,30})/gu;
  var GENERIC = { 'синтез': 1, 'synthes': 1, 'syntes': 1, 'core': 1, 'cor': 1, 'виртуал': 1, 'virtual': 1, 'field': 1, 'lab': 1 };
  function projectNames(text) {
    var out = {}, m, t = String(text || '');
    RE_Q.lastIndex = 0; RE_C.lastIndex = 0;
    while ((m = RE_Q.exec(t))) { var n = m[1].replace(/\s+/g, ' ').trim(); if (n) out[n.toLowerCase()] = n; }
    while ((m = RE_C.exec(t))) { var n2 = m[1].trim(); if (n2 && !GENERIC[n2.toLowerCase()]) out[n2.toLowerCase()] = n2; }
    return Object.keys(out).map(function (k) { return out[k]; });
  }
  function projRows() { var P = mod('PROJ'); try { return P ? P.rows() : []; } catch (e) { return []; } }
  function taskRows() { var T = mod('TASKS'); try { return T ? T.rows() : []; } catch (e) { return []; } }
  function findProject(name) { var l = String(name).toLowerCase(); return projRows().filter(function (p) { return String(p.name || '').toLowerCase() === l; })[0] || null; }
  function touch(pid) { if (!pid) return; S.act[pid] = Date.now(); sday().touched[pid] = 1; ssave(); }

  /* запись в журнал: upsert по ключу, повторный вызов не плодит дубли */
  function jr(key, row) {
    if (S.mode === 'off' || !S.journal) return null;
    var J = mod('JOURNAL'); if (!J || !J.upsertAuto) return null;
    row.tags = (row.tags || []).concat(['секретар']); row.src = 'secretary'; row.auto = true;
    try { return J.upsertAuto(key, row); } catch (e) { return null; }
  }
  function today() { return dayKey(); }

  function buildDigest(d) {
    var c = sday(d), T = taskRows(), P = projRows(), now = dayKey();
    var open = T.filter(function (t) { return !t.done; }).length, over = T.filter(function (t) { return !t.done && t.due && t.due < now; }).length;
    var prov = Object.keys(c.prov).map(function (k) { return k + '×' + c.prov[k]; }).join(', ');
    var tp = Object.keys(c.touched).map(function (id) { var p = P.filter(function (x) { return x.id === id; })[0]; return p ? p.name : null; }).filter(Boolean);
    var lines = [];
    lines.push(bi('Обмінів із моделями: ', 'Model exchanges: ') + c.ex + (prov ? ' · ' + prov : ''));
    lines.push(bi('Задачі: виконано ', 'Tasks: completed ') + c.tOk + bi(' · збоїв ', ' · failed ') + c.tFail + bi(' · відкрито ', ' · open ') + open + (over ? bi(' · прострочено ', ' · overdue ') + over : ''));
    if (c.dr) lines.push(bi('Снів DreamLayer: ', 'DreamLayer sleeps: ') + c.dr);
    if (tp.length) lines.push(bi('Проєкти в роботі: ', 'Projects touched: ') + tp.join(', '));
    if (c.dec.length) lines.push(bi('Рішень записано: ', 'Decisions logged: ') + c.dec.length);
    lines.push(bi('Джерело: події застосунку; нічого не домислено.', 'Source: app events; nothing inferred.'));
    return lines.join('\n');
  }
  var digestT = 0, digestDirty = false;
  function digest(d, final) {
    d = d || today(); var c = sday(d);
    if (!c.ex && !c.tOk && !c.tFail && !c.dr && !c.dec.length && !Object.keys(c.touched).length) return null;
    var ts = d === today() ? Date.now() : new Date(d + 'T23:59:00').getTime();
    return jr('sec:day:' + d, { kind: 'day', ts: ts, title: bi('◈ Протокол дня', '◈ Day protocol'), text: buildDigest(d) });
  }
  function scheduleDigest() { digestDirty = true; if (digestT) return; digestT = setTimeout(function () { digestT = 0; if (digestDirty) { digestDirty = false; digest(); } }, 20000); }

  function newProp(type, o) {
    var dup = S.props.filter(function (p) { return p.state === 'pending' && p.type === type && (o.pid ? p.pid === o.pid : p.name === o.name); })[0];
    if (dup) return null;
    var k = type + ':' + (o.pid || String(o.name).toLowerCase()), dis = S.dismissed[k];
    if (dis && Date.now() - dis < 30 * 86400000) return null;
    var p = { id: 'pp' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), type: type, pid: o.pid || '', name: o.name || '', text: o.text, ts: Date.now(), state: 'pending' };
    S.props.push(p); if (S.props.length > 60) S.props = S.props.slice(-60);
    sday().props++; ssave();
    if (S.mode === 'auto' && type !== 'overdue') applyProp(p.id, true);
    return p;
  }
  function applyProp(id, byAuto) {
    var p = S.props.filter(function (x) { return x.id === id; })[0]; if (!p || p.state !== 'pending') return false;
    var P = mod('PROJ'), tag = byAuto ? bi(' (авто)', ' (auto)') : '', ok = false;
    try {
      if (p.type === 'hold' && P) { ok = P.upd(p.pid, { status: 'hold' }); }
      else if (p.type === 'done' && P) { ok = P.upd(p.pid, { status: 'done' }); }
      else if (p.type === 'new' && P && !findProject(p.name)) {
        var np = P.add({ name: p.name, status: 'idea', goal: bi('Запропоновано Секретарем із діалогу.', 'Proposed by the Secretary from the dialogue.'), due: '', auto: true });
        touch(np.id); ok = true;
      } else if (p.type === 'overdue') ok = true;
    } catch (e) { ok = false; }
    p.state = ok ? 'applied' : 'failed'; p.by = byAuto ? 'auto' : 'human'; ssave();
    if (ok) jr('sec:prop:' + p.id, { kind: p.type === 'new' ? 'idea' : 'decision', title: '◈ ' + bi('Секретар', 'Secretary') + tag, text: p.text });
    try { nx().ui.refresh(); } catch (e2) {}
    return ok;
  }
  function dismissProp(id) {
    var p = S.props.filter(function (x) { return x.id === id; })[0]; if (!p) return;
    p.state = 'dismissed'; S.dismissed[p.type + ':' + (p.pid || String(p.name).toLowerCase())] = Date.now(); ssave();
  }
  function hygiene() {
    if (S.mode === 'off') return;
    var now = Date.now(), t = today(), T = taskRows();
    projRows().forEach(function (p) {
      var mine = T.filter(function (x) { return x.proj === p.id; });
      var lastAct = Math.max(S.act[p.id] || 0, p.ts || 0);
      if (p.status === 'active' && now - lastAct > 14 * 86400000)
        newProp('hold', { pid: p.id, name: p.name, text: bi('Проєкт «' + p.name + '»: ' + Math.floor((now - lastAct) / 86400000) + ' діб без активності — ставлю на паузу.', 'Project “' + p.name + '”: ' + Math.floor((now - lastAct) / 86400000) + ' days without activity — putting it on hold.') });
      if (p.status === 'active' && mine.length > 0 && mine.every(function (x) { return x.done; }))
        newProp('done', { pid: p.id, name: p.name, text: bi('Проєкт «' + p.name + '»: усі ' + mine.length + ' задач закриті — позначаю «Завершено».', 'Project “' + p.name + '”: all ' + mine.length + ' tasks are done — marking it Done.') });
      if ((p.status === 'active' || p.status === 'idea') && p.due && p.due < t)
        newProp('overdue', { pid: p.id, name: p.name, text: bi('Проєкт «' + p.name + '»: дедлайн ' + p.due + ' минув. Потрібне рішення: перенести термін або завершити.', 'Project “' + p.name + '”: the due date ' + p.due + ' has passed. A decision is needed: move the date or finish.') });
    });
    Object.keys(S.mentions).forEach(function (k) {
      var m = S.mentions[k]; if (m.n >= 2 && !findProject(m.name))
        newProp('new', { name: m.name, text: bi('Проєкт «' + m.name + '» згадано ' + m.n + ' разів у діалозі, але його немає у списку — створюю як «Ідея».', 'Project “' + m.name + '” was mentioned ' + m.n + ' times but is not in the list — creating it as “Idea”.') });
    });
    S.hygieneDay = t; ssave();
  }

  /* ── события ── */
  function onExchange(e) {
    if (!S || S.mode === 'off') return;
    var d = (e && e.detail) || {}, c = sday();
    c.ex++; var pv = String(d.provider || '?'); c.prov[pv] = (c.prov[pv] || 0) + 1;
    var text = String(d.user || '');
    decisions(text).forEach(function (line) {
      var h = hash(line.toLowerCase()); if (c.dec.indexOf(h) >= 0 || c.dec.length >= 6) return;
      c.dec.push(h);
      jr('sec:dec:' + today() + ':' + h, { kind: 'decision', title: '◈ ' + bi('Рішення з діалогу', 'Decision from dialogue'), text: line });
    });
    projRows().forEach(function (p) { var n = String(p.name || '').toLowerCase(); if (n.length >= 4 && text.toLowerCase().indexOf(n) >= 0) { S.act[p.id] = Date.now(); c.touched[p.id] = 1; } });
    projectNames(text).forEach(function (name) {
      var ex = findProject(name); if (ex) { S.act[ex.id] = Date.now(); c.touched[ex.id] = 1; return; }
      var k = name.toLowerCase(), m = S.mentions[k] || (S.mentions[k] = { name: name, n: 0, ts: 0 });
      m.n++; m.ts = Date.now();
    });
    var keys = Object.keys(S.mentions); if (keys.length > 80) { keys.sort(function (a, b) { return S.mentions[a].ts - S.mentions[b].ts; }); delete S.mentions[keys[0]]; }
    spruneDays(); ssave(); scheduleDigest();
    if (Object.keys(S.mentions).some(function (k) { return S.mentions[k].n >= 2; })) hygiene();
  }
  function onTaskEvent(e) {
    if (!S || S.mode === 'off') return;
    var d = (e && e.detail) || {}, c = sday();
    if (d.type === 'TASK_COMPLETED') c.tOk++;
    else if (d.type === 'TASK_FAILED') {
      c.tFail++;
      var t = null; try { t = window.SXTASK && SXTASK.get ? SXTASK.get(d.id) : null; } catch (x) {}
      if (c.tFail <= 5) jr('sec:fail:' + d.id, { kind: 'bug', title: '◈ ' + bi('Збій задачі', 'Task failed'), text: mask([t && t.role ? ('роль: ' + (t.role.id || t.role)) : '', t && t.provider ? ('провайдер: ' + t.provider) : '', t && t.error ? ('помилка: ' + String(t.error).slice(0, 200)) : ''].filter(Boolean).join(' · ') || d.id) });
    } else return;
    ssave(); scheduleDigest();
  }
  function tick() {
    if (!S || S.mode === 'off') return;
    try { var L = window.SXDREAM2 && SXDREAM2.log ? SXDREAM2.log() : []; if (L.length !== S.dreamSeen) { if (L.length > S.dreamSeen) sday().dr += (L.length - S.dreamSeen); S.dreamSeen = L.length; ssave(); scheduleDigest(); } } catch (e) {}
    var prev = Object.keys(S.days).sort().filter(function (d) { return d < today(); }).pop();
    if (prev && !S.days[prev]._fin) { digest(prev, true); S.days[prev]._fin = 1; ssave(); }
    if (S.hygieneDay !== today()) hygiene();
  }
  function onProject(p, old, patch) {   /* вызывается из PROJ.upd */
    if (!S || S.mode === 'off') return;
    touch(p.id);
    var lbl = { idea: 'Ідея', active: 'В роботі', hold: 'Пауза', done: 'Завершено' };
    if (old && old.status === null) {   /* створення проєкту */
      jr('sec:proj:' + p.id + ':new', { kind: 'decision', title: '◈ ' + bi('Створено проєкт', 'Project created'), text: p.name + ' · ' + (lbl[p.status] || p.status) + (p.due ? ' · ' + bi('дедлайн ', 'due ') + p.due : '') });
      scheduleDigest();
    } else if (patch && patch.status && old && patch.status !== old.status) {
      jr('sec:proj:' + p.id + ':' + Date.now(), { kind: 'decision', title: '◈ ' + bi('Статус проєкту', 'Project status'), text: p.name + ': ' + (lbl[old.status] || old.status) + ' → ' + (lbl[patch.status] || patch.status) });
      scheduleDigest();
    }
  }
  function onTask(r, patch) { if (!S || S.mode === 'off') return; if (r && r.proj) touch(r.proj); }
  function onDelete(kind, row) {
    if (!S || S.mode === 'off') return;
    if (kind === 'project') jr('sec:del:' + row.id, { kind: 'decision', title: '◈ ' + bi('Проєкт видалено (є в кошику)', 'Project deleted (in trash)'), text: titleOf(row) });
  }

  /* ───────── интерфейс: карточка в «Журнал» и «Проєкти» ───────── */
  var cardInfo = { usage: null, snaps: [], at: 0 };
  function refreshInfo() {
    return Promise.all([usage(), snapList(), refreshTrash()]).then(function (r) { cardInfo.usage = r[0]; cardInfo.snaps = r[1]; cardInfo.at = Date.now(); });
  }
  function cardHtml() {
    var u = cardInfo.usage || {}, pend = (S.props || []).filter(function (p) { return p.state === 'pending'; });
    var modeOpts = [['off', bi('Вимкнено', 'Off')], ['suggest', bi('Пропонує', 'Suggests')], ['auto', bi('Діє сам (оборотне)', 'Acts alone (reversible)')]].map(function (o) { return '<option value="' + o[0] + '"' + (S.mode === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('');
    var h = '<div class="nx-note" style="border-color:rgba(127,231,255,.35)"><b>◈ ' + esc(bi('СЕКРЕТАР І ЗБЕРЕЖЕНІСТЬ', 'SECRETARY & SAFEKEEPING')) + '</b><br>' +
      esc(bi('Копія: ', 'Backup: ')) + (u.idbOk === false ? esc(bi('немає IndexedDB', 'no IndexedDB')) : esc(fmtTime(st.lastSync))) + ' · ' + esc(bi('Постійне сховище: ', 'Persistent storage: ')) + (st.persisted ? esc(bi('так', 'yes')) : esc(bi('ні/невідомо', 'no/unknown'))) +
      ' · ' + esc(bi('localStorage ≈ ', 'localStorage ≈ ')) + esc(fmtKb(u.ls || 0)) + (st.overflow ? ' · <span style="color:#ffb300">' + esc(bi('було переповнення', 'overflow happened')) + '</span>' : '') +
      '<div class="nx-row" style="margin-top:8px;align-items:center;gap:8px;flex-wrap:wrap"><label style="font-size:12px">' + esc(bi('Секретар', 'Secretary')) + ' <select class="nx-mini" data-sxs="mode">' + modeOpts + '</select></label>' +
      '<label style="font-size:12px"><input type="checkbox" data-sxs="journal"' + (S.journal ? ' checked' : '') + '> ' + esc(bi('писати протокол у журнал', 'write the protocol to the journal')) + '</label></div></div>';
    if (pend.length) {
      h += '<div class="nx-item"><h4>' + esc(bi('Пропозиції Секретаря', 'Secretary proposals')) + ' · ' + pend.length + '</h4>' + pend.map(function (p) {
        return '<p>' + esc(p.text) + '</p><div class="nx-row"><button class="nx-mini" data-sxs="apply" data-id="' + esc(p.id) + '">' + esc(p.type === 'overdue' ? bi('Ок, бачу', 'OK, noted') : bi('Прийняти', 'Accept')) + '</button><button class="nx-mini" data-sxs="dismiss" data-id="' + esc(p.id) + '">' + esc(bi('Відхилити', 'Dismiss')) + '</button></div>';
      }).join('') + '</div>';
    }
    h += '<div class="nx-row" style="flex-wrap:wrap;gap:6px"><button class="nx-mini" data-sxk="export">' + esc(bi('Завантажити копію', 'Download backup')) + '</button>' +
      '<button class="nx-mini" data-sxk="import">' + esc(bi('Відновити з файлу', 'Restore from file')) + '</button>' +
      '<button class="nx-mini" data-sxk="toggle-trash">' + esc(bi('Кошик', 'Trash')) + ' (' + trashCache.length + ')</button>' +
      '<button class="nx-mini" data-sxk="toggle-snaps">' + esc(bi('Знімки', 'Snapshots')) + ' (' + cardInfo.snaps.length + ')</button></div>';
    if (cardInfo.showTrash) h += '<div class="nx-item">' + (trashCache.length ? trashCache.slice(0, 40).map(function (t) { return '<div class="nx-row" style="gap:6px;align-items:center"><span style="flex:1;font-size:13px">' + esc(t.kind) + ' · ' + esc(titleOf(t.row)) + ' · ' + esc(new Date(t.ts).toLocaleDateString()) + '</span><button class="nx-mini" data-sxk="undo" data-id="' + esc(t.id) + '">' + esc(bi('Повернути', 'Restore')) + '</button><button class="nx-mini" data-sxk="purge" data-id="' + esc(t.id) + '">✕</button></div>'; }).join('') : '<p>' + esc(bi('Кошик порожній.', 'Trash is empty.')) + '</p>') + '</div>';
    if (cardInfo.showSnaps) h += '<div class="nx-item">' + (cardInfo.snaps.length ? cardInfo.snaps.filter(function (s) { return MERGE[s.key]; }).slice(0, 40).map(function (s) { return '<div class="nx-row" style="gap:6px;align-items:center"><span style="flex:1;font-size:13px">' + esc(s.day) + ' · ' + esc(s.key) + ' · ' + countRows(s.v) + '</span><button class="nx-mini" data-sxk="snapmerge" data-id="' + esc(s.id) + '">' + esc(bi('Влити', 'Merge in')) + '</button></div>'; }).join('') : '<p>' + esc(bi('Знімків ще немає.', 'No snapshots yet.')) + '</p>') + '<p style="font-size:12px;opacity:.75">' + esc(bi('«Влити» лише додає відсутнє за id і нічого не затирає.', '“Merge in” only adds what is missing by id and overwrites nothing.')) + '</p></div>';
    h += '<p style="font-size:12px;opacity:.7">' + esc(bi('Копія лежить у цьому ж браузері. Якщо стерти дані сайту або видалити застосунок, зникне й вона — від цього захищає лише завантажений файл.', 'The backup lives in this same browser. Clearing site data or uninstalling removes it too — only a downloaded file protects against that.')) + '</p>';
    return h;
  }
  function mountCards() {
    if (!S) return;
    [['tab-journal', 'sx-keep-card-j'], ['view-projects', 'sx-keep-card-p']].forEach(function (pair) {
      var p = $(pair[0]); if (!p || p.hidden || !p.getClientRects().length) return;
      var c = $(pair[1]);
      if (!c) { c = document.createElement('div'); c.id = pair[1]; c.className = 'nx'; c.style.marginBottom = '12px'; var first = p.querySelector('.nx') || p.firstChild; p.insertBefore(c, first); c.__sig = ''; }
      var sig = hash(cardHtml());
      if (c.__sig !== sig && !c.contains(document.activeElement)) { c.innerHTML = cardHtml(); c.__sig = sig; }
    });
  }
  function onClick(e) {
    var b = e.target.closest && e.target.closest('[data-sxk],[data-sxs]'); if (!b) return;
    var k = b.getAttribute('data-sxk'), s = b.getAttribute('data-sxs'), id = b.getAttribute('data-id');
    if (k === 'undo') { trashRestore(id).then(mountSoon); }
    else if (k === 'purge') { if (window.confirm(bi('Видалити назавжди?', 'Delete permanently?'))) trashPurge(id).then(function () { refreshInfo().then(mountSoon); }); }
    else if (k === 'export') exportAll();
    else if (k === 'import') { var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'application/json,.json'; inp.onchange = function () { var f = inp.files && inp.files[0]; if (!f) return; f.text().then(function (t) { var n = importText(t); toast(bi('Відновлено ключів: ', 'Keys restored: ') + n); try { sessionStorage.setItem('sx_keep_reloaded', '1'); } catch (x) {} setTimeout(function () { location.reload(); }, 600); }).catch(function (er) { toast(String(er.message || er)); }); }; inp.click(); }
    else if (k === 'toggle-trash') { cardInfo.showTrash = !cardInfo.showTrash; refreshInfo().then(mountSoon); }
    else if (k === 'toggle-snaps') { cardInfo.showSnaps = !cardInfo.showSnaps; refreshInfo().then(mountSoon); }
    else if (k === 'snapmerge') { snapMerge(id).then(function () { toast(bi('Влито. Перезавантажую…', 'Merged. Reloading…')); try { sessionStorage.setItem('sx_keep_reloaded', '1'); } catch (x) {} setTimeout(function () { location.reload(); }, 600); }); }
    else if (k === 'restore-all') restoreAll();
    else if (k === 'drop-all') dropAll();
    else if (s === 'apply') { applyProp(id, false); mountSoon(); }
    else if (s === 'dismiss') { dismissProp(id); mountSoon(); }
  }
  function onChange(e) {
    var t = e.target; if (!t || !t.getAttribute) return; var s = t.getAttribute('data-sxs');
    if (s === 'mode') { S.mode = t.value; ssave(); if (S.mode !== 'off') { hygiene(); scheduleDigest(); } mountSoon(); }
    else if (s === 'journal') { S.journal = !!t.checked; ssave(); }
  }
  var mt = 0; function mountSoon() { clearTimeout(mt); mt = setTimeout(function () { var cs = ['sx-keep-card-j', 'sx-keep-card-p']; cs.forEach(function (i) { var c = $(i); if (c) c.__sig = ''; }); mountCards(); }, 30); }

  /* ───────── диагностика ───────── */
  function selftest() {
    var rows = [], ok = true;
    function t(n, c, d) { rows.push({ n: n, ok: !!c, d: d || '' }); if (!c) ok = false; }
    var a = JSON.stringify({ rows: [{ id: 'a', x: 1 }, { id: 'b', x: 2 }] }), b = JSON.stringify({ rows: [{ id: 'b', x: 99 }, { id: 'c', x: 3 }] });
    var m1 = parse(mergeRaw('sx_journal2_v1', a, b, false)).rows, m2 = parse(mergeRaw('sx_journal2_v1', a, b, true)).rows;
    t('merge: объединение по id', m1.length === 3 && m1[1].x === 2);
    t('merge: preferB берёт новую версию', m2.filter(function (r) { return r.id === 'b'; })[0].x === 99);
    tomb['journal:c'] = true; var m3 = parse(mergeRaw('sx_journal2_v1', a, b, false)).rows; delete tomb['journal:c'];
    t('merge: удалённое человеком не воскресает', m3.length === 2 && !m3.some(function (r) { return r.id === 'c'; }));
    t('merge: legacy-журнал по ts', JSON.parse(mergeRaw('sx_journal_v1', '[{"ts":1,"task":"x"}]', '[{"ts":1,"task":"x"},{"ts":2,"task":"y"}]', false)).length === 2);
    t('секреты маскируются', mask('ключ sk-ant-api03-SECRETSECRETSECRET ok').indexOf('SECRET') < 0);
    t('решения: находит «Решили:»', decisions('привет\nРешили: деплой в пятницу.\nкак дела').length === 1);
    t('решения: код не считается', decisions('```\nРешили: x = 1\n```').length === 0);
    t('проекты: «кавычки»', projectNames('начнём проект «Альфа Центавра» завтра').indexOf('Альфа Центавра') >= 0);
    t('проекты: слово с заглавной', projectNames('Это проект Омега, важный').indexOf('Омега') >= 0);
    t('проекты: служебные слова не считаются', projectNames('проект Synthes').length === 0);
    t('хранилища имеют restore/upsertAuto', !nx() || (mod('JOURNAL') && !!mod('JOURNAL').restore && !!mod('JOURNAL').upsertAuto && !!mod('PROJ').restore && !!mod('TASKS').restore));
    return ready.then(function (okdb) { t('IndexedDB доступна', okdb, okdb ? '' : 'работает копия в памяти'); return { ok: ok, rows: rows }; });
  }

  window.SXKEEP = {
    V: V, sync: sync, reject: reject, trashRow: trashRow, trashList: function () { return trashCache.slice(); }, trashRestore: trashRestore, trashPurge: trashPurge,
    exportAll: exportAll, importText: importText, snapList: snapList, snapMerge: snapMerge, usage: usage, persist: askPersist, mergeRaw: mergeRaw,
    status: function () { return { V: V, idbOk: idbOk, lastSync: st.lastSync, persisted: st.persisted, overflow: st.overflow, errors: st.errors, pending: pending.slice(), trash: trashCache.length, restoredNote: st.restoredNote }; },
    selftest: selftest, ready: ready,
    off: function () { clearInterval(timer); delete window.SXKEEP; console.log('[SXKEEP] выключен'); }
  };
  window.SXSEC = {
    V: V, state: function () { return S; }, setMode: function (m) { S.mode = m; ssave(); }, tick: tick, hygiene: hygiene, digest: digest,
    onProject: onProject, onTask: onTask, onDelete: onDelete, apply: applyProp, dismiss: dismissProp,
    _x: { decisions: decisions, projectNames: projectNames, mask: mask, onExchange: onExchange },
    selftest: selftest,
    off: function () { if (S) { S.mode = 'off'; ssave(); } delete window.SXSEC; console.log('[SXSEC] выключен'); }
  };

  function boot() {
    sload(); start();
    window.addEventListener('sintez:exchange', onExchange);
    window.addEventListener('sintez:task', onTaskEvent);
    document.addEventListener('click', onClick, false);
    document.addEventListener('change', onChange, false);
    setInterval(function () { try { tick(); } catch (e) {} }, 60000);
    setTimeout(function () { try { tick(); } catch (e) {} }, 8000);
    setInterval(function () { try { if (Date.now() - cardInfo.at > 5000) refreshInfo().then(mountCards); else mountCards(); } catch (e) {} }, 1500);
    console.log('[SXKEEP ' + V + '] сохранность + Секретарь · откат: SXKEEP.off() / SXSEC.off()');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true }); else boot();
})();

