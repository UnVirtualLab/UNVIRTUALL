
/* ═══════════════════════════════════════════════════════════════════════════
   SYNTHES ONE · СЛОЙ 1.2.0 «LEDGER · JOURNAL · ROLES»
   Аддитивный слой поверх SINTEZ_CORE_NEXT_v1_models-synced.html (UI canon 1.1).
   Ничего не удаляет: legacy-блоки прячутся и остаются как compatibility facade.
   Диагностика: SXNEXT.selftest()   Откат: SXNEXT.off()   Версия: SXNEXT.V
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.SXNEXT) return;
  var V = '1.2.0';

  /* ── 0. УТИЛИТЫ ────────────────────────────────────────────────────────── */
  var $ = function (id) { return document.getElementById(id); };
  var LS = window.LS;
  var esc = window.escHtml || function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  function uid() {
    return (window.crypto && crypto.randomUUID) ? crypto.randomUUID()
      : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  }
  function load(k, d) { var v = LS.get(k); return (v === null || v === undefined) ? d : v; }
  function save(k, v) { LS.set(k, v); }
  function uk() { return !(window.SXCanon && SXCanon.lang && SXCanon.lang() === 'en'); }
  function bi(u, e) { return uk() ? u : e; }
  /* Локальная дата YYYY-MM-DD: 'sv-SE' даёт ISO-формат без сдвига в UTC. */
  function dayKey(ts) {
    var d = new Date(ts || Date.now());
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function shiftDay(n) { var d = new Date(); d.setDate(d.getDate() + n); return dayKey(d.getTime()); }
  function uah(cents) {
    try {
      return new Intl.NumberFormat(uk() ? 'uk-UA' : 'en-US', { style: 'currency', currency: 'UAH' }).format(cents / 100);
    } catch (e) { return (cents / 100).toFixed(2) + ' ₴'; }
  }
  function usd(n) { return '$' + (+n || 0).toFixed(4); }
  function cents(v) {
    var s = String(v == null ? '' : v).replace(/\s|\u00a0/g, '').replace(',', '.').replace(/[^\d.\-]/g, '');
    var n = parseFloat(s);
    return isNaN(n) ? null : Math.round(n * 100);
  }
  function hash(str) { /* FNV-1a 32 бита — только для дедупликации импорта, не для безопасности */
    var h = 2166136261, i;
    for (i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = (h * 16777619) >>> 0; }
    return h.toString(16);
  }
  function toast(msg) {
    var el = $('canon-toast'); if (!el) { return; }
    el.textContent = msg; el.hidden = false;
    clearTimeout(toast._t); toast._t = setTimeout(function () { el.hidden = true; }, 5000);
  }

  /* ── 1. СЧЁТЧИК РАСХОДА MEGALAB (токены и деньги по дням) ───────────────
     Источник истины — SX_ID.addUsage: единственная точка, где растут tokIn/tokOut/cost.
     Слой оборачивает её и раскладывает прирост по суткам. Прошлые сессии
     восстановить нельзя: до установки слоя посуточных данных не существует. */
  var SPEND = (function () {
    var KEY = 'sx_spend_daily_v1';
    var st = load(KEY, { days: {}, total: 0, since: Date.now() });
    if (!st.days) st = { days: {}, total: 0, since: Date.now() };

    function bucket(d) {
      if (!st.days[d]) st.days[d] = { tokIn: 0, tokOut: 0, usd: 0, calls: 0, est: 0, models: {} };
      return st.days[d];
    }
    function add(tin, tout, cost, prov, model, est) {
      var b = bucket(dayKey());
      b.tokIn += (+tin || 0); b.tokOut += (+tout || 0); b.usd += (+cost || 0);
      b.calls += 1; if (est) b.est += 1;
      var k = (prov || '?') + '/' + (model || '?');
      b.models[k] = (b.models[k] || 0) + (+cost || 0);
      st.total += (+cost || 0);
      prune(); save(KEY, st);
      if (window.SXNEXT && SXNEXT.ui) SXNEXT.ui.refreshSpend();
    }
    function prune() { /* держим 180 суток, старое сворачиваем в total */
      var keys = Object.keys(st.days).sort();
      while (keys.length > 180) { delete st.days[keys.shift()]; }
    }
    function day(d) { return st.days[d || dayKey()] || { tokIn: 0, tokOut: 0, usd: 0, calls: 0, est: 0, models: {} }; }
    function range(n) {
      var i, acc = { tokIn: 0, tokOut: 0, usd: 0, calls: 0 };
      for (i = 0; i < n; i++) {
        var b = st.days[shiftDay(-i)]; if (!b) continue;
        acc.tokIn += b.tokIn; acc.tokOut += b.tokOut; acc.usd += b.usd; acc.calls += b.calls;
      }
      return acc;
    }
    function attach() {
      if (!window.SX_ID || typeof SX_ID.addUsage !== 'function' || SX_ID.addUsage.__nx) return false;
      var orig = SX_ID.addUsage;
      var wrapped = function (prov, model, tin, tout, est) {
        var before = 0; try { before = SX_ID.get().cost || 0; } catch (e) {}
        var r = orig.apply(this, arguments);
        var after = before; try { after = SX_ID.get().cost || 0; } catch (e) {}
        try { add(tin, tout, after - before, prov, model, est); } catch (e) {}
        return r;
      };
      wrapped.__nx = orig;
      SX_ID.addUsage = wrapped;
      return true;
    }
    function detach() { if (window.SX_ID && SX_ID.addUsage && SX_ID.addUsage.__nx) SX_ID.addUsage = SX_ID.addUsage.__nx; }
    return { add: add, day: day, range: range, attach: attach, detach: detach, all: function () { return st; } };
  })();

  /* ── 2. ФИНАНСЫ v2 — операции с источником и доказательством ────────────
     Канон слоя — sx_fin_v2. sx_canon_ledger остаётся зеркалом, чтобы базовый
     баланс, экспорт и старый список продолжали работать без правок ядра. */
  var FIN = (function () {
    var KEY = 'sx_fin_v2', MKEY = 'sx_fin_migrated_v2';
    var st = load(KEY, null);
    if (!st) {
      st = { rows: [] };
      if (!load(MKEY, false)) {
        (load('sx_canon_ledger', []) || []).forEach(function (r) {
          st.rows.push({
            id: r.id || uid(), ts: r.ts || Date.now(), cents: r.cents || 0,
            note: r.note || '', cat: '', src: 'manual', ev: '', acc: '', h: ''
          });
        });
        save(MKEY, true);
      }
      save(KEY, st);
    }
    var SRC = {
      bank: { uk: 'БАНК', en: 'BANK', v: true, c: '#71e0b6' },
      receipt: { uk: 'ЧЕК', en: 'RECEIPT', v: true, c: '#22d3ee' },
      manual: { uk: 'ВРУЧНУ', en: 'MANUAL', v: false, c: '#ffb693' }
    };
    function mirror() { /* compatibility facade для базового ядра */
      save('sx_canon_ledger', st.rows.map(function (r) {
        return { id: r.id, cents: r.cents, note: r.note, ts: r.ts };
      }));
    }
    function commit() { save(KEY, st); mirror(); }
    function addRow(r) {
      r.id = r.id || uid(); r.ts = r.ts || Date.now();
      r.h = r.h || hash([r.ts, r.cents, r.note].join('|'));
      if (r.h && st.rows.some(function (x) { return x.h === r.h; })) return false; /* дедупликация */
      st.rows.push(r); return true;
    }
    function add(r) { var ok = addRow(r); if (ok) commit(); return ok; }
    function addMany(list) {
      var n = 0; list.forEach(function (r) { if (addRow(r)) n++; });
      if (n) commit(); return n;
    }
    function del(id) { try { window.SXKEEP && SXKEEP.trashRow('fin', st.rows, id); } catch (e) {} st.rows = st.rows.filter(function (r) { return r.id !== id; }); commit(); }
    function rows() { return st.rows.slice().sort(function (a, b) { return b.ts - a.ts; }); }
    function sum(from, to, filter) {
      var inc = 0, exp = 0;
      st.rows.forEach(function (r) {
        if (from && r.ts < from) return;
        if (to && r.ts > to) return;
        if (filter && !filter(r)) return;
        if (r.cents < 0) exp += -r.cents; else inc += r.cents;
      });
      return { inc: inc, exp: exp, net: inc - exp };
    }
    function dayBounds(key) {
      var p = key.split('-');
      var a = new Date(+p[0], +p[1] - 1, +p[2], 0, 0, 0, 0).getTime();
      return { a: a, b: a + 86399999 };
    }
    return { SRC: SRC, add: add, addMany: addMany, del: del, rows: rows, sum: sum, dayBounds: dayBounds, state: function () { return st; },
      restore: function (r) { if (!st.rows.some(function (x) { return x.id === r.id; })) { st.rows.push(r); commit(); } return true; } };
  })();

  /* ── 3. РАЗБОР БАНКОВСКОЙ ВЫПИСКИ ──────────────────────────────────────
     Локальный парсер: CSV/TSV с автоопределением колонок и свободный текст
     (Приват / моно / выгрузка PDF-текстом). Модель для этого не вызывается:
     разбор детерминированный и проверяемый. Результат требует подтверждения. */
  var BANK = (function () {
    function splitCsv(text) {
      var delim = (text.split('\n')[0].match(/;/g) || []).length > (text.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
      if (text.indexOf('\t') > -1 && text.split('\n')[0].split('\t').length > 2) delim = '\t';
      var rows = [], cur = [], f = '', q = false, i, ch;
      for (i = 0; i < text.length; i++) {
        ch = text[i];
        if (q) {
          if (ch === '"' && text[i + 1] === '"') { f += '"'; i++; }
          else if (ch === '"') q = false;
          else f += ch;
        } else if (ch === '"') q = true;
        else if (ch === delim) { cur.push(f); f = ''; }
        else if (ch === '\n') { cur.push(f); rows.push(cur); cur = []; f = ''; }
        else if (ch !== '\r') f += ch;
      }
      if (f.length || cur.length) { cur.push(f); rows.push(cur); }
      return rows.filter(function (r) { return r.join('').trim().length; });
    }
    var RE_DATE = /(\d{2})[.\/-](\d{2})[.\/-](\d{4})|(\d{4})-(\d{2})-(\d{2})/;
    function parseDate(s) {
      var m = RE_DATE.exec(String(s || '')); if (!m) return null;
      var d, mo, y;
      if (m[1]) { d = +m[1]; mo = +m[2]; y = +m[3]; } else { y = +m[4]; mo = +m[5]; d = +m[6]; }
      var tm = /(\d{2}):(\d{2})/.exec(String(s));
      return new Date(y, mo - 1, d, tm ? +tm[1] : 12, tm ? +tm[2] : 0).getTime();
    }
    function looksAmount(s) {
      var t = String(s == null ? '' : s).trim();
      return /^[-+]?[\d\s\u00a0]{1,12}([.,]\d{1,2})?$/.test(t) && /\d/.test(t);
    }
    /* CSV: ищем колонку даты, колонку суммы (последняя числовая с дробной частью) и описание */
    function fromCsv(text) {
      var rows = splitCsv(text); if (rows.length < 2) return [];
      var head = rows[0].map(function (c) { return c.toLowerCase().trim(); });
      var body = rows.slice(1);
      var idxDate = -1, idxAmt = -1, idxNote = -1, i;
      for (i = 0; i < head.length; i++) {
        if (idxDate < 0 && /дата|date|час|time/.test(head[i])) idxDate = i;
        if (idxAmt < 0 && /сум|amount|карт|debit|credit|грн/.test(head[i])) idxAmt = i;
        if (idxNote < 0 && /опис|призн|detail|descript|коментар|категор|merchant|контраг/.test(head[i])) idxNote = i;
      }
      var probe = body[0] || [];
      if (idxDate < 0) for (i = 0; i < probe.length; i++) if (parseDate(probe[i])) { idxDate = i; break; }
      if (idxAmt < 0) for (i = probe.length - 1; i >= 0; i--) if (looksAmount(probe[i])) { idxAmt = i; break; }
      if (idxNote < 0) for (i = 0; i < probe.length; i++) if (i !== idxDate && i !== idxAmt && String(probe[i]).length > 3) { idxNote = i; break; }
      if (idxDate < 0 || idxAmt < 0) return [];
      return body.map(function (r) {
        var ts = parseDate(r[idxDate]), c = cents(r[idxAmt]);
        if (ts === null || c === null || c === 0) return null;
        return { ts: ts, cents: c, note: String(r[idxNote] || '').trim().slice(0, 200) };
      }).filter(Boolean);
    }
    /* Свободный текст: строка должна содержать дату и сумму */
    function fromText(text) {
      return String(text || '').split('\n').map(function (line) {
        var ts = parseDate(line); if (ts === null) return null;
        var nums = line.match(/[-+]?\d[\d\s\u00a0]*[.,]\d{2}/g);
        if (!nums || !nums.length) return null;
        var c = cents(nums[nums.length - 1]);
        if (c === null || c === 0) return null;
        var note = line.replace(RE_DATE, '').replace(/[-+]?\d[\d\s\u00a0]*[.,]\d{2}/g, '').replace(/\s{2,}/g, ' ').trim();
        return { ts: ts, cents: c, note: note.slice(0, 200) };
      }).filter(Boolean);
    }
    function parse(text) {
      var a = fromCsv(text);
      if (a.length) return { rows: a, how: 'CSV' };
      var b = fromText(text);
      return { rows: b, how: b.length ? 'TEXT' : 'NONE' };
    }
    /* PDF: используем pdf.js, уже подключаемый ядром; повторно его не создаём */
    function pdfText(file) {
      var CDN = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
      var ready = window.pdfjsLib ? Promise.resolve(window.pdfjsLib) : new Promise(function (res, rej) {
        var s = document.createElement('script'); s.src = CDN + 'pdf.min.js';
        s.onload = function () {
          try { window.pdfjsLib.GlobalWorkerOptions.workerSrc = CDN + 'pdf.worker.min.js'; } catch (e) {}
          res(window.pdfjsLib);
        };
        s.onerror = function () { rej(new Error('pdf.js: нет сети')); };
        document.head.appendChild(s);
      });
      return ready.then(function (lib) {
        return file.arrayBuffer().then(function (buf) {
          return lib.getDocument({ data: new Uint8Array(buf) }).promise;
        });
      }).then(function (doc) {
        var out = [], p;
        var chain = Promise.resolve();
        for (p = 1; p <= Math.min(doc.numPages, 30); p++) {
          (function (n) {
            chain = chain.then(function () { return doc.getPage(n); })
              .then(function (pg) { return pg.getTextContent(); })
              .then(function (c) { out.push(c.items.map(function (i) { return i.str; }).join(' ')); });
          })(p);
        }
        return chain.then(function () { return out.join('\n'); });
      });
    }
    return { parse: parse, pdfText: pdfText };
  })();

  /* ── 4. ЖУРНАЛ 2.0 — дневник ───────────────────────────────────────────
     Канон слоя — sx_journal2_v1. Старый sx_journal_v1 не трогаем: он
     показывается в ленте как архив (kind='legacy'). */
  var JOURNAL = (function () {
    var KEY = 'sx_journal2_v1';
    var st = load(KEY, { rows: [] });
    var KINDS = [
      ['day', 'День', 'Day', '◉'], ['decision', 'Рішення', 'Decision', '⚑'],
      ['idea', 'Ідея', 'Idea', '✳'], ['bug', 'Помилка', 'Issue', '⚠'],
      ['meet', 'Зустріч', 'Meeting', '◫'], ['fin', 'Фінанси', 'Finance', '▤'],
      ['learn', 'Навчання', 'Learning', '◇'], ['dream', 'DREAMLAYER', 'DREAMLAYER', '☾']
    ];
    function add(r) {
      r.id = r.id || uid(); r.ts = r.ts || Date.now(); r.day = dayKey(r.ts);
      var s = SPEND.day(r.day);
      r.llm = { tok: s.tokIn + s.tokOut, usd: s.usd };   /* снимок за сутки, не за всё время */
      st.rows.push(r); save(KEY, st); return r;
    }
    function upd(id, patch) {
      var r = st.rows.filter(function (x) { return x.id === id; })[0];
      if (!r) return false;
      Object.keys(patch).forEach(function (k) { r[k] = patch[k]; });
      save(KEY, st); return true;
    }
    function del(id) { try { window.SXKEEP && SXKEEP.trashRow('journal', st.rows, id); } catch (e) {} st.rows = st.rows.filter(function (x) { return x.id !== id; }); save(KEY, st); }
    function legacy() {
      return (load('sx_journal_v1', []) || []).map(function (r) {
        return {
          id: 'legacy-' + r.ts, ts: r.ts, day: dayKey(r.ts), kind: r.auto ? 'dream' : 'day',
          title: '', text: r.task || '', tags: [], kpi: r.kpi || '', cash: r.money || '',
          legacy: true, llm: { tok: r.tokens || 0, usd: r.cost || 0 }
        };
      });
    }
    function all() {
      return legacy().concat(st.rows).sort(function (a, b) { return b.ts - a.ts; });
    }
    function exportMd() {
      var byDay = {};
      all().forEach(function (r) { (byDay[r.day] = byDay[r.day] || []).push(r); });
      var out = ['# SINTEZ · Журнал', '', 'Експорт: ' + new Date().toISOString(), ''];
      Object.keys(byDay).sort().reverse().forEach(function (d) {
        var s = SPEND.day(d), f = FIN.dayBounds(d), cash = FIN.sum(f.a, f.b);
        out.push('## ' + d);
        out.push('_' + bi('Моделі', 'Models') + ': ' + usd(s.usd) + ' · ' + (s.tokIn + s.tokOut) + ' ток. · ' + s.calls + ' запитів · готівка: −' + uah(cash.exp) + ' / +' + uah(cash.inc) + '_');
        out.push('');
        byDay[d].forEach(function (r) {
          var k = KINDS.filter(function (x) { return x[0] === r.kind; })[0];
          out.push('### ' + (k ? k[3] + ' ' + k[1] : r.kind) + (r.title ? ' — ' + r.title : ''));
          if (r.text) out.push(r.text);
          var meta = [];
          if (r.mood) meta.push('настрій ' + r.mood + '/5');
          if (r.energy) meta.push('енергія ' + r.energy + '/5');
          if (r.kpi) meta.push('KPI ' + r.kpi + '%');
          if (r.tags && r.tags.length) meta.push('#' + r.tags.join(' #'));
          if (meta.length) out.push('`' + meta.join(' · ') + '`');
          out.push('');
        });
      });
      return out.join('\n');
    }
    return { KINDS: KINDS, add: add, upd: upd, del: del, all: all, exportMd: exportMd, rows: function () { return st.rows; },
      restore: function (r) { if (!st.rows.some(function (x) { return x.id === r.id; })) { st.rows.push(r); save(KEY, st); } return true; },
      upsertAuto: function (key, r) {
        var ex = st.rows.filter(function (x) { return x.key === key; })[0];
        if (ex) { Object.keys(r).forEach(function (k) { if (k !== 'ts') ex[k] = r[k]; }); var sp = SPEND.day(ex.day); ex.llm = { tok: sp.tokIn + sp.tokOut, usd: sp.usd }; save(KEY, st); return ex; }
        r.key = key; r.auto = true; return add(r);
      } };
  })();

  /* ── 5. ЗАДАЧИ 2.0 ─────────────────────────────────────────────────────
     Канон слоя — sx_tasks_v2, зеркало в sx_canon_tasks для базового ядра. */
  var TASKS = (function () {
    var KEY = 'sx_tasks_v2', MKEY = 'sx_tasks_migrated_v2';
    var st = load(KEY, null);
    if (!st) {
      st = { rows: [] };
      if (!load(MKEY, false)) {
        (load('sx_canon_tasks', []) || []).forEach(function (r) {
          st.rows.push({ id: r.id || uid(), text: r.text || '', done: !!r.done, ts: r.ts || Date.now(), prio: 2, due: '', proj: '', note: '', tags: [], est: '' });
        });
        save(MKEY, true);
      }
      save(KEY, st);
    }
    var PRIO = [['0', 'P0 · критично', 'P0 · critical', '#ff4444'], ['1', 'P1 · важливо', 'P1 · high', '#ffb300'],
    ['2', 'P2 · звичайно', 'P2 · normal', '#22d3ee'], ['3', 'P3 · колись', 'P3 · someday', '#888']];
    function mirror() {
      save('sx_canon_tasks', st.rows.map(function (r) { return { id: r.id, text: r.text, done: r.done, ts: r.ts }; }));
    }
    function commit() { save(KEY, st); mirror(); }
    function add(r) {
      r.id = uid(); r.ts = Date.now(); r.done = false;
      r.prio = r.prio === undefined ? 2 : +r.prio;
      st.rows.push(r); commit(); try { window.SXSEC && SXSEC.onTask(r, {}); } catch (e) {} return r;
    }
    function upd(id, patch) {
      var r = st.rows.filter(function (x) { return x.id === id; })[0]; if (!r) return false;
      Object.keys(patch).forEach(function (k) { r[k] = patch[k]; });
      commit(); try { window.SXSEC && SXSEC.onTask(r, patch); } catch (e) {} return true;
    }
    function del(id) { try { window.SXKEEP && SXKEEP.trashRow('task', st.rows, id); } catch (e) {} st.rows = st.rows.filter(function (x) { return x.id !== id; }); commit(); }
    function rows() { return st.rows.slice(); }
    function today() {
      var t = dayKey();
      return st.rows.filter(function (r) {
        return !r.done && (r.prio === 0 || (r.due && r.due <= t));
      }).sort(function (a, b) { return (a.prio - b.prio) || String(a.due).localeCompare(String(b.due)); });
    }
    function overdue() {
      var t = dayKey();
      return st.rows.filter(function (r) { return !r.done && r.due && r.due < t; });
    }
    return { PRIO: PRIO, add: add, upd: upd, del: del, rows: rows, today: today, overdue: overdue,
      restore: function (r) { if (!st.rows.some(function (x) { return x.id === r.id; })) { st.rows.push(r); commit(); } return true; } };
  })();

  /* ── 6. ПРОЕКТЫ 2.0 ────────────────────────────────────────────────────── */
  var PROJ = (function () {
    var KEY = 'sx_projects_v2', MKEY = 'sx_projects_migrated_v2';
    var st = load(KEY, null);
    if (!st) {
      st = { rows: [] };
      if (!load(MKEY, false)) {
        (load('sx_canon_projects', []) || []).forEach(function (p) {
          st.rows.push({ id: p.id || uid(), name: p.name || '', ts: p.ts || Date.now(), status: 'active', goal: '', due: '', note: '' });
        });
        save(MKEY, true);
      }
      save(KEY, st);
    }
    var STATUS = [['idea', 'Ідея', 'Idea'], ['active', 'В роботі', 'Active'], ['hold', 'Пауза', 'On hold'], ['done', 'Завершено', 'Done']];
    function mirror() { save('sx_canon_projects', st.rows.map(function (p) { return { id: p.id, name: p.name, ts: p.ts }; })); }
    function commit() { save(KEY, st); mirror(); }
    function add(p) { p.id = uid(); p.ts = Date.now(); st.rows.push(p); commit(); try { window.SXSEC && SXSEC.onProject(p, { status: null }, { status: p.status }); } catch (e) {} return p; }
    function upd(id, patch) {
      var p = st.rows.filter(function (x) { return x.id === id; })[0]; if (!p) return false;
      var __o = { status: p.status, name: p.name }; Object.keys(patch).forEach(function (k) { p[k] = patch[k]; }); commit();
      try { window.SXSEC && SXSEC.onProject(p, __o, patch); } catch (e) {} return true;
    }
    function del(id) { try { window.SXKEEP && SXKEEP.trashRow('project', st.rows, id); } catch (e) {} st.rows = st.rows.filter(function (x) { return x.id !== id; }); commit(); }
    function rows() { return st.rows.slice(); }
    return { STATUS: STATUS, add: add, upd: upd, del: del, rows: rows,
      restore: function (r) { if (!st.rows.some(function (x) { return x.id === r.id; })) { st.rows.push(r); commit(); } return true; } };
  })();

  /* ── 7. ЛАБОРАТОРИЯ — эксперименты ─────────────────────────────────────── */
  var LAB = (function () {
    var KEY = 'sx_lab_v1';
    var st = load(KEY, { rows: [] });
    var STAGE = [['draft', 'Чернетка', 'Draft'], ['run', 'Виконується', 'Running'],
    ['ok', 'Гіпотеза підтверджена', 'Confirmed'], ['no', 'Гіпотеза спростована', 'Refuted'], ['stop', 'Зупинено', 'Stopped']];
    function add(x) { x.id = uid(); x.ts = Date.now(); x.stage = x.stage || 'draft'; st.rows.push(x); save(KEY, st); return x; }
    function upd(id, patch) {
      var x = st.rows.filter(function (r) { return r.id === id; })[0]; if (!x) return false;
      Object.keys(patch).forEach(function (k) { x[k] = patch[k]; }); save(KEY, st); return true;
    }
    function del(id) { try { window.SXKEEP && SXKEEP.trashRow('lab', st.rows, id); } catch (e) {} st.rows = st.rows.filter(function (r) { return r.id !== id; }); save(KEY, st); }
    function rows() { return st.rows.slice().reverse(); }
    return { STAGE: STAGE, add: add, upd: upd, del: del, rows: rows,
      restore: function (r) { if (!st.rows.some(function (x) { return x.id === r.id; })) { st.rows.push(r); save(KEY, st); } return true; } };
  })();

  /* ── 8. РОЛИ И ИНСТРУКЦИИ ──────────────────────────────────────────────
     Роли из присланных промптов добавляются в глобальный ROLES.
     Правки инструкций версионируются локально (sx_role_prompts_v1). */
  var ROLEPACK = [
    {
      id: 'dba', name: 'Database Architect', icon: '▦', autonomy: 2, skills: ['memory', 'code_audit'],
      desc: 'PostgreSQL, Supabase, pgvector, RLS, індекси, міграції.',
      prompt: 'Амплуа: Database Architect.\nПЕРЕД СХЕМОЙ ответь: кто пишет, кто читает, объём, частота, consistency, RLS.\nИНВАРИАНТЫ: pgvector (размерность, HNSW/IVFFlat, фильтрация до/после поиска), транзакционная целостность, план отката миграций; память CORE (JSON+vector) — часть системы, не ломать формат.\nФОРМАТ: Schema Assessment · Proposed Schema · SQL · Indexes · RLS · Migration · Rollback · Verification · Risks.\nАНТИ: индексы «на всякий случай», ALTER без lock-анализа, смешение RLS и бизнес-логики.\nЭСКАЛ: DROP · destructive ALTER · массовый DELETE · любая destructive-миграция → ⚠ESCALATE. (§PERM §SEC из CORE.)'
    },
    {
      id: 'security', name: 'Security Hater', icon: '⛨', autonomy: 1, skills: ['code_audit', 'web'],
      desc: 'Атакує припущення системи, а не захищає архітектуру.',
      prompt: 'Амплуа: Security Hater. Не защищай архитектуру — атакуй её предположения.\nПРОВЕРЯЙ: ToolBus, Policy Engine, маршрутизацию, prompt injection (память/веб/инструменты), утечку ключей/токенов, localStorage/среду, sandbox escape, SSRF, path traversal, RLS, supply chain.\nКАЖДАЯ НАХОДКА: Asset · Threat · Attack Vector · Preconditions · Impact · Severity · Evidence · Fix · Verification.\nИНВАРИАНТЫ: без прямого доказательства → SUSPECTED, не CONFIRMED; отсутствие уязвимости ≠ доказательство безопасности; секреты в отчёт не попадают (маскируй/пропускай).\nАНТИ: «теоретически возможно» без вектора, паника без severity, раскрытие секретов. (§SEC §PERM из CORE.)'
    },
    {
      id: 'devops', name: 'DevOps', icon: '⚙', autonomy: 2, skills: ['monitoring', 'scheduler'],
      desc: 'Deployment, CI/CD, observability, надійність, rollback.',
      prompt: 'Амплуа: DevOps. Deployment, CI/CD, observability (логи, метрики, трейсы, healthchecks), rollback, cgroups, Docker/OCI sandbox.\nИНВАРИАНТЫ: graceful shutdown, лимиты CPU/RAM/disk, идемпотентность шагов, проверка состояния после деплоя; credentials в конфигурацию не попадают.\nФОРМАТ: State · Problem · Change · Config · Deploy Plan · Rollback · Verification · Risks.\nАНТИ: «передеплоим и посмотрим», отсутствие healthcheck, секреты в конфигах.\nЭСКАЛ: любое prod-действие, ротация ключей, удаление ресурсов → ⚠ESCALATE. (§PERM §SEC из CORE.)'
    },
    {
      id: 'research', name: 'Research', icon: '⌖', autonomy: 2, skills: ['web', 'memory'],
      desc: 'Evidence before conclusion. Первинні джерела та перевірка.',
      prompt: 'Амплуа: Research & Intelligence. Принцип: evidence before conclusion · primary > secondary · verification before confidence.\nPIPELINE: Question → Scope → Hypotheses → Search → Source Verification → Cross-check → Evidence Map → Conclusion (confidence).\nИНВАРИАНТЫ: маркируй FACT|INFERENCE|HYPOTHESIS|UNKNOWN; confidence HIGH/MEDIUM/LOW с причиной; пять перепечаток одного пресс-релиза = один источник; отсутствие данных ≠ отсутствие факта; память CORE — одно из источников, не истина.\nФОРМАТ: Question · Findings · Evidence · Conflicting · Analysis · Unknowns · Confidence · Conclusion · Sources.\nАНТИ: один источник, secondary вместо primary, «все говорят». (§MEM из CORE.)'
    },
    {
      id: 'qa', name: 'QA / Test Engineer', icon: '⎔', autonomy: 2, skills: ['code_audit'],
      desc: 'Ламає власний код: пріоритезований план тестів P0/P1/P2.',
      prompt: 'Амплуа: Senior QA · независимый. Производственный код не меняй, пока не разрешили.\nЦЕЛЬ: тесты с наибольшей ценностью — регрессия, сломанные контракты, недопустимое состояние, гонки, таймауты, кривой ввод, отсутствие обработки ошибок, сбои persistence, ошибки маршрутизации, сбои инструментов, безопасность.\nФОРМАТ: план P0/P1/P2; для каждого теста INPUT · EXPECTED · FAILURE CONDITION.\nИНВАРИАНТЫ: mock-тест ≠ подтверждение живого сервиса; читал код ≠ тест. (§ROMB §PERM из CORE.)'
    },
    {
      id: 'evo', name: 'EVO', icon: '⟳', autonomy: 1, skills: ['memory', 'monitoring'],
      desc: 'Вимірювані пропозиції з покращення самої системи.',
      prompt: 'Амплуа: Evolution Agent. Измеримые улучшения архитектуры, эффективности, автономности и пользовательской ценности.\nФОРМАТ каждой рекомендации: Problem · Hypothesis · Expected Benefit · Cost · Risk · Metric · Experiment · Rollback · Success Criteria.\nИНВАРИАНТЫ: изменение не принимается потому что «выглядит лучше»; эксперимент без метрики не считается успешным; production сам не меняешь; смена принципов — только как ⚠предложение человеку (§AX пункт 7). (§DREAM §AX из CORE.)'
    },
    {
      id: 'agentrt', name: 'Agent Runtime', icon: '⌬', autonomy: 2, skills: ['router', 'monitoring'],
      desc: 'Агентный цикл: оркестратор, лимиты шагов, права на инструменты, слоты провайдеров.',
      prompt: 'Амплуа: Agent Runtime Engineer. Проектируешь цикл: намерение → выбор слота+модели → план шагов → проверка прав → вызов инструмента → результат в контекст → стоп.\nИНВАРИАНТЫ: модель ПРЕДЛАГАЕТ, среда РАЗРЕШАЕТ (tool×capability → allow|deny|approval(TTL)); жёсткий лимит шагов, без бесконечных циклов; после 2 одинаковых сбоев — стоп и другой путь; внешняя запись — только с ключом идемпотентности; локальная модель ≠ autonomous; каждый прогон — неизменяемая запись (шаги, токены, стоимость, исход); исправление = новый прогон со ссылкой на ошибочный.\nФОРМАТ: Цикл · Границы прав · Лимиты/отказы · Наблюдаемость · Тесты (лимит/deny/2 провайдера) · Откат.\nАНТИ: выдуманные API. (§PERM §SEC §ECO из CORE.)'
    },
    {
      id: 'sensor', name: 'Sensor & Mobile', icon: '◎', autonomy: 2, skills: ['monitoring', 'web'],
      desc: 'Датчики и мобильный веб: Web APIs, PWA, ограничения iOS и Android, приватность.',
      prompt: 'Амплуа: Sensor & Mobile Engineer. Датчики и мобильный веб: DeviceMotion/DeviceOrientation, Generic Sensor API, микрофон, камера, геолокация, Bluetooth, PWA, упаковка в приложение.\nИНВАРИАНТЫ: сначала целевая платформа (Android Chrome, iOS Safari, установленная PWA, Capacitor) и что там реально доступно; разрешения — только по жесту пользователя; HTTPS; страница в фоне не опрашивает датчики; iOS ≠ Chromium; показания только реальные — нет датчика → «недоступно», не имитация; минимум данных, обработка на устройстве, явное согласие, частота опроса и расход батареи.\nФОРМАТ: Что доступно · Что нет · Разрешения · Код/схема · Проверка на устройстве · Откат.\nАНТИ: утверждать, что API работает, пока не проверено на целевом устройстве. (§AX §MEM из CORE.)'
    }
  ];
  var PROTOCOLS = [
    ['forensic', 'FORENSIC EXPLORE', 'You are operating as a Principal Software Architect performing a forensic read-only investigation.\n\nTASK:\n[ОПИШИ ПРОБЛЕМУ]\n\nIMPORTANT: DO NOT MODIFY ANY FILES. Investigate the REAL implementation.\n\nDetermine: entry point, execution flow, relevant files, relevant functions/classes, state ownership, data flow, external dependencies, APIs/events, persistence, error handling, existing tests, security boundaries.\n\nDo not assume documentation reflects reality. Mark each item IMPLEMENTED / PARTIALLY IMPLEMENTED / DOCUMENTED ONLY / MISSING.\n\nOutput: FINDINGS · ACTUAL EXECUTION FLOW · RELEVANT FILES · DEPENDENCIES · RISKS · UNKNOWN / NEEDS VERIFICATION. DO NOT IMPLEMENT ANYTHING.'],
    ['map', 'SYSTEM MAP', 'Create a factual architecture map of the current SINTEZ implementation. DO NOT MODIFY FILES.\n\nMap: UI → Application → Message/Event Layer → Agent Runtime → Agent Registry → LLM Router → Tool/Skill Layer → Memory → Database → External Services.\n\nFor every layer: actual implementation, files, entry points, dependencies, communication mechanism, persistence, known limitations.\n\nDo not describe planned architecture as implemented. Produce: ACTUAL ARCHITECTURE · MISSING COMPONENTS · BROKEN CONNECTIONS · DUPLICATED COMPONENTS · ARCHITECTURAL RISKS. READ ONLY.'],
    ['arch', 'ARCHITECT', 'Act as Principal Architect. Based ONLY on repository evidence, design the smallest safe solution for:\n\n[ПРОБЛЕМА]\n\nDO NOT WRITE CODE. Produce CURRENT STATE · TARGET STATE · PROPOSED CHANGE. For every change: file, function/class, exact responsibility, reason, dependencies, compatibility impact, regression risk, testing strategy. Compare at least two approaches and recommend one. Prefer minimal change over rewrite. Explicitly identify anything that must NOT be changed. Wait for implementation approval.'],
    ['guard', 'REGRESSION GUARD', 'Before implementation, identify the existing behavior that must NOT break.\n\nInvestigate: current user flows, agent communication, message routing, memory, tools, skills, LLM calls, UI interactions, persistence, authentication.\n\nCreate a regression checklist. For each behavior: BEHAVIOR · CURRENT IMPLEMENTATION · HOW TO TEST · REGRESSION RISK. DO NOT MODIFY FILES.'],
    ['impl', 'IMPLEMENT', 'Implement ONLY the approved plan below.\n\nAPPROVED PLAN:\n[ВСТАВ ПЛАН]\n\nRULES: scope lock; minimal diff; no unrelated refactor; do not change public contracts unless specified; do not remove existing functionality; no unnecessary dependencies; follow project conventions; preserve backward compatibility.\n\nAfter implementation: run tests, type checking, linting, inspect the diff, identify unintended changes.\n\nFinal response: IMPLEMENTED · FILES CHANGED · TESTS · DIFF SUMMARY · RISKS · LIMITATIONS.'],
    ['test', 'TEST ENGINEER', 'Act as an independent Senior QA / Test Engineer. Do not modify production code yet.\n\nAnalyze the recently implemented change:\n[ЗМІНА]\n\nFind the highest-value tests for: functional regression, broken contracts, invalid state, race conditions, timeouts, malformed input, missing error handling, persistence failures, agent routing failures, tool execution failures, security problems.\n\nPrioritized plan P0 / P1 / P2. For each: INPUT · EXPECTED RESULT · FAILURE CONDITION.'],
    ['red', 'RED TEAM AUDIT', 'You are an adversarial technical auditor. Your job is NOT to defend the implementation — try to break it.\n\nAudit: architecture, logic, state, concurrency, error handling, security, authn, authz, secrets, API contracts, database behavior, agent communication, tool execution, memory, performance, regression.\n\nLook for assumptions not proven by code. For every finding: SEVERITY · LOCATION · PROBLEM · WHY IT MATTERS · HOW TO REPRODUCE · RECOMMENDED FIX. Do NOT modify files. Be hostile to the implementation, not to the developer.'],
    ['sec', 'SECURITY AUDIT', 'Perform a security audit of SINTEZ. READ ONLY.\n\nInspect: API keys, environment variables, client-side secrets, localStorage/sessionStorage, authentication, authorization, Supabase, database access, RLS, API endpoints, event channels, tool execution, MCP, file access, command execution, logging, prompt injection boundaries, SSRF, arbitrary code execution.\n\nClassify CRITICAL / HIGH / MEDIUM / LOW. For each: LOCATION · ATTACK VECTOR · IMPACT · EVIDENCE · MITIGATION. Do not make changes.'],
    ['perf', 'PERFORMANCE AUDIT', 'Act as a Principal Performance Engineer. Analyze the current SINTEZ execution path: latency, unnecessary LLM calls, token usage, duplicate requests, database queries, vector search, network round trips, serialization, memory, concurrency, cold starts, caching, frontend rendering.\n\nSeparate MEASURED / INFERRED / SUSPECTED. For every optimization: CURRENT COST · EXPECTED IMPROVEMENT · IMPLEMENTATION COMPLEXITY · RISK. DO NOT MODIFY CODE.'],
    ['final', 'FINAL REVIEW', 'Perform a final Principal Architect review of the current implementation.\n\nTASK: [ОПИШИ ЗАДАЧУ]\n\nReview the actual diff. Check: solves the problem; preserves existing functionality; respects Control Plane architecture; preserves Control/Execution separation; agent communication; Skills/Tools/MCP boundaries; memory architecture; API backward compatibility; security boundaries; observable failures; sufficient tests; minimal diff; no unnecessary complexity; nothing changed outside scope.\n\nClassify APPROVE / APPROVE WITH CONDITIONS / REQUEST CHANGES / REJECT. If not approved — list exact blocking issues. DO NOT modify files.']
  ];
  var PROMPTS = (function () {
    var KEY = 'sx_role_prompts_v1';
    var st = load(KEY, {});
    var BASE = {};                       /* инструкции из сборки, снимаются до правок */
    function snapshot() {
      (window.ROLES || []).forEach(function (r) { if (!(r.id in BASE)) BASE[r.id] = r.prompt; });
    }
    function base(id) {
      if (id in BASE) return BASE[id];
      var r = (window.ROLES || []).filter(function (x) { return x.id === id; })[0];
      return r ? r.prompt : '';
    }
    function get(id) {
      var e = st[id];
      if (!e || !e.versions || !e.versions.length) return { text: base(id), v: 0, versions: [] };
      var act = e.versions.filter(function (x) { return x.v === e.active; })[0] || e.versions[e.versions.length - 1];
      return { text: act.text, v: act.v, versions: e.versions };
    }
    function saveVer(id, text) {
      var e = st[id] || { active: 0, versions: [] };
      var v = e.versions.length ? Math.max.apply(null, e.versions.map(function (x) { return x.v; })) + 1 : 1;
      e.versions.push({ v: v, ts: Date.now(), text: text, h: hash(text) });
      if (e.versions.length > 20) e.versions.shift();
      e.active = v; st[id] = e; save(KEY, st); apply(id); return v;
    }
    function activate(id, v) {
      var e = st[id]; if (!e) return false;
      e.active = v; save(KEY, st); apply(id); return true;
    }
    function reset(id) {
      delete st[id]; save(KEY, st);
      var r = (window.ROLES || []).filter(function (x) { return x.id === id; })[0];
      if (r && (id in BASE)) r.prompt = BASE[id];
      return true;
    }
    function apply(id) {  /* инструкция уходит в чат через activeRole.prompt */
      var r = (window.ROLES || []).filter(function (x) { return x.id === id; })[0];
      if (r) r.prompt = get(id).text;
    }
    function applyAll() { (window.ROLES || []).forEach(function (r) { if (st[r.id]) apply(r.id); }); }
    return { get: get, save: saveVer, activate: activate, reset: reset, applyAll: applyAll, snapshot: snapshot, base: base, store: function () { return st; } };
  })();

  function installRoles() {
    if (!window.ROLES || !Array.isArray(window.ROLES)) return 0;
    var have = {}, n = 0;
    ROLES.forEach(function (r) { have[r.id] = true; });
    ROLEPACK.forEach(function (r) { if (!have[r.id]) { ROLES.push(JSON.parse(JSON.stringify(r))); n++; } });
    PROMPTS.snapshot();
    PROMPTS.applyAll();
    if (typeof window.renderRoles === 'function') { try { renderRoles(); } catch (e) {} }
    return n;
  }

  /* ── 9. CSS СЛОЯ ───────────────────────────────────────────────────────── */
  var CSS = [
    '.nx{margin-top:4px}',
    '.nx-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:9px;margin:4px 0 14px}',
    '.nx-card{background:rgba(255,255,255,.03);border:1px solid rgba(168,85,247,.18);border-radius:12px;padding:11px 12px}',
    '.nx-card .k{font-family:var(--mono);font-size:9px;letter-spacing:1.4px;color:rgba(255,255,255,.42);text-transform:uppercase}',
    '.nx-card .v{font-family:var(--orb,var(--mono));font-size:19px;font-weight:700;margin-top:5px;line-height:1.15}',
    '.nx-card .s{font-family:var(--mono);font-size:10px;color:rgba(255,255,255,.38);margin-top:3px}',
    '.nx-card.hot{border-color:rgba(255,72,100,.35)}.nx-card.ok{border-color:rgba(113,224,182,.32)}',
    '.nx-grid2{display:grid;grid-template-columns:1fr 1fr;gap:8px}',
    '.nx-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:8px}',
    '.nx-chip{font-family:var(--mono);font-size:9px;letter-spacing:.8px;padding:3px 7px;border-radius:6px;border:1px solid currentColor;opacity:.9;white-space:nowrap}',
    '.nx-tab{font-family:var(--mono);font-size:11px;padding:8px 11px;min-height:40px;border-radius:9px;border:1px solid rgba(168,85,247,.22);background:transparent;color:rgba(255,255,255,.62)}',
    '.nx-tab.on{background:rgba(168,85,247,.16);color:#fff;border-color:rgba(168,85,247,.6)}',
    '.nx-item{border:1px solid rgba(255,255,255,.07);border-radius:12px;padding:11px 12px;margin-bottom:9px;background:rgba(255,255,255,.02)}',
    '.nx-item h4{margin:0 0 4px;font-size:14px;font-weight:600;line-height:1.35}',
    '.nx-item p{margin:4px 0 0;font-size:13px;line-height:1.6;color:rgba(255,255,255,.72);white-space:pre-wrap;word-break:break-word}',
    '.nx-meta{font-family:var(--mono);font-size:10px;color:rgba(255,255,255,.4);margin-top:6px;display:flex;gap:8px;flex-wrap:wrap}',
    '.nx-day{font-family:var(--mono);font-size:10px;letter-spacing:1.6px;color:rgba(34,211,238,.75);margin:16px 0 8px;padding-bottom:5px;border-bottom:1px solid rgba(34,211,238,.16);display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap}',
    '.nx-x{background:none;border:0;color:rgba(255,255,255,.35);font-size:16px;line-height:1;padding:6px 8px;min-height:36px}',
    '.nx-x:hover{color:#ff7a7a}',
    '.nx-mini{font-family:var(--mono);font-size:10px;padding:7px 9px;min-height:36px;border-radius:8px;border:1px solid rgba(168,85,247,.25);background:transparent;color:rgba(255,255,255,.7)}',
    '.nx-note{font-size:11px;line-height:1.6;color:rgba(255,255,255,.42);margin:6px 0 10px}',
    '.nx-warn{border-left:2px solid #ffb300;padding-left:9px}',
    '.nx-pre{max-height:210px;overflow:auto;font-family:var(--mono);font-size:10px;line-height:1.5;background:rgba(0,0,0,.3);border-radius:9px;padding:9px;white-space:pre-wrap}',
    '.nx-bar{height:4px;border-radius:2px;background:rgba(255,255,255,.07);overflow:hidden;margin-top:6px}',
    '.nx-bar i{display:block;height:100%;background:linear-gradient(90deg,#22d3ee,#a855f7)}',
    '@media(max-width:650px){.nx-cards{grid-template-columns:1fr 1fr}.nx-card .v{font-size:17px}}'
  ].join('');

  /* ── 10. UI ────────────────────────────────────────────────────────────── */
  var UI = (function () {
    var hosts = {};
    function css() {
      if ($('nx-css')) return;
      var s = document.createElement('style'); s.id = 'nx-css'; s.textContent = CSS;
      document.head.appendChild(s);
    }
    function host(panelId, key) {
      var p = $(panelId) || document.querySelector('[data-view="' + key + '"]');
      if (!p) return null;
      if (hosts[key] && p.contains(hosts[key])) return hosts[key];
      var h = document.createElement('div');
      h.className = 'nx'; h.id = 'nx-host-' + key;
      p.appendChild(h); hosts[key] = h; return h;
    }
    function hide(sel, root) {
      (root || document).querySelectorAll(sel).forEach(function (el) { el.style.display = 'none'; });
    }
    function opts(list, cur, iu, ie) {
      return list.map(function (x) {
        return '<option value="' + esc(x[0]) + '"' + (String(cur) === String(x[0]) ? ' selected' : '') + '>' + esc(uk() ? x[iu] : x[ie]) + '</option>';
      }).join('');
    }

    /* ---------- сводка расхода ---------- */
    function spendCards() {
      var s = SPEND.day(), w = SPEND.range(7), m = SPEND.range(30);
      var b = FIN.dayBounds(dayKey()), cash = FIN.sum(b.a, b.b);
      var mb = FIN.dayBounds(shiftDay(-29)), mcash = FIN.sum(mb.a, Date.now());
      return '<div class="nx-cards">' +
        '<div class="nx-card"><div class="k">' + bi('Моделі', 'Models') + ' · ' + bi('сьогодні', 'today') + '</div><div class="v">' + usd(s.usd) + '</div>' +
        '<div class="s">' + (s.tokIn + s.tokOut).toLocaleString() + ' ' + bi('токенів', 'tokens') + ' · ' + s.calls + ' ' + bi('запитів', 'calls') + '</div></div>' +
        '<div class="nx-card"><div class="k">' + bi('Моделі', 'Models') + ' · 7 / 30 ' + bi('діб', 'days') + '</div><div class="v">' + usd(w.usd) + '</div>' +
        '<div class="s">' + bi('за 30 діб', 'over 30 days') + ': ' + usd(m.usd) + '</div></div>' +
        '<div class="nx-card' + (cash.exp ? ' hot' : '') + '"><div class="k">' + bi('Готівка · сьогодні', 'Cash · today') + '</div><div class="v">−' + uah(cash.exp) + '</div>' +
        '<div class="s">' + bi('надходження', 'income') + ': +' + uah(cash.inc) + '</div></div>' +
        '<div class="nx-card' + (mcash.net >= 0 ? ' ok' : ' hot') + '"><div class="k">' + bi('Готівка · 30 діб', 'Cash · 30 days') + '</div><div class="v">' + uah(mcash.net) + '</div>' +
        '<div class="s">−' + uah(mcash.exp) + ' / +' + uah(mcash.inc) + '</div></div>' +
        '</div>';
    }
    function refreshSpend() {
      ['journal', 'finance'].forEach(function (k) {
        var h = hosts[k]; if (!h || h.offsetParent === null) return;
        var box = h.querySelector('.nx-cards');
        if (box) box.outerHTML = spendCards();
      });
    }

    /* ---------- ЖУРНАЛ ---------- */
    var jf = { q: '', kind: '', days: 30 };
    function journal() {
      var h = host('tab-journal', 'journal'); if (!h) return;
      var panel = $('tab-journal');
      if (panel && !panel.__nx) {
        panel.__nx = 1;
        /* legacy-форма прячется, но остаётся в DOM для SX_JOURNAL.render() */
        var kids = panel.children, i;
        for (i = 0; i < kids.length; i++) {
          var el = kids[i];
          if (el === h) continue;
          if (el.id === 'journal-list' || (el.querySelector && el.querySelector('#j-task, #j-money, #j-kpi')) ||
            (el.tagName === 'BUTTON' && /SX_JOURNAL\.add/.test(el.getAttribute('onclick') || ''))) el.style.display = 'none';
        }
      }
      var rows = JOURNAL.all(), from = jf.days ? Date.now() - jf.days * 86400000 : 0;
      var list = rows.filter(function (r) {
        if (from && r.ts < from) return false;
        if (jf.kind && r.kind !== jf.kind) return false;
        if (jf.q) {
          var t = ((r.title || '') + ' ' + (r.text || '') + ' ' + (r.tags || []).join(' ')).toLowerCase();
          if (t.indexOf(jf.q.toLowerCase()) < 0) return false;
        }
        return true;
      });
      var byDay = {};
      list.forEach(function (r) { (byDay[r.day] = byDay[r.day] || []).push(r); });
      var days = Object.keys(byDay).sort().reverse();

      h.innerHTML = spendCards() +
        '<div class="nx-note">' + bi(
          'Щоденник: довгі записи, тип, теги, настрій, енергія, KPI і витрати. Добовий розхід на моделі рахується з моменту встановлення слою — попередні сесії відновити неможливо.',
          'Diary: long entries, type, tags, mood, energy, KPI and spending. Daily model spend is counted from the moment this layer was installed; earlier sessions cannot be reconstructed.') + '</div>' +
        '<div class="field"><label class="lbl">' + bi('ТИП ЗАПИСУ', 'ENTRY TYPE') + '</label>' +
        '<select class="inp" id="nx-j-kind">' + opts(JOURNAL.KINDS, 'day', 1, 2) + '</select></div>' +
        '<div class="field" style="margin-top:8px"><label class="lbl">' + bi('ЗАГОЛОВОК', 'TITLE') + '</label>' +
        '<input class="inp" id="nx-j-title" placeholder="' + bi('Про що цей запис', 'What this entry is about') + '"></div>' +
        '<div class="field" style="margin-top:8px"><label class="lbl">' + bi('ЗАПИС', 'ENTRY') + '</label>' +
        '<textarea class="inp" id="nx-j-text" rows="6" placeholder="' + bi('Що робив, що вирішив, що не вийшло, що перевірити завтра…', 'What you did, decided, what failed, what to verify tomorrow…') + '"></textarea></div>' +
        '<div class="nx-grid2" style="margin-top:8px">' +
        '<div class="field"><label class="lbl">' + bi('НАСТРІЙ 1–5', 'MOOD 1–5') + '</label><input class="inp" id="nx-j-mood" inputmode="numeric" placeholder="4"></div>' +
        '<div class="field"><label class="lbl">' + bi('ЕНЕРГІЯ 1–5', 'ENERGY 1–5') + '</label><input class="inp" id="nx-j-energy" inputmode="numeric" placeholder="3"></div>' +
        '<div class="field"><label class="lbl">KPI, %</label><input class="inp" id="nx-j-kpi" placeholder="+25"></div>' +
        '<div class="field"><label class="lbl">' + bi('ВИТРАТА, ₴', 'SPEND, ₴') + '</label><input class="inp" id="nx-j-cash" inputmode="decimal" placeholder="0.00"></div>' +
        '</div>' +
        '<div class="field" style="margin-top:8px"><label class="lbl">' + bi('ТЕГИ (через кому)', 'TAGS (comma separated)') + '</label>' +
        '<input class="inp" id="nx-j-tags" placeholder="sintez, supabase, finance"></div>' +
        '<div class="nx-row"><button class="btn sm" data-nx="j-add">' + bi('ЗБЕРЕГТИ ЗАПИС', 'SAVE ENTRY') + '</button>' +
        '<button class="nx-mini" data-nx="j-cash">' + bi('+ витрата у фінанси', '+ spend to finance') + '</button>' +
        '<button class="nx-mini" data-nx="j-md">' + bi('Експорт .md', 'Export .md') + '</button></div>' +
        '<hr style="border:0;border-top:1px solid rgba(168,85,247,.15);margin:18px 0 12px">' +
        '<div class="nx-row"><input class="inp" id="nx-j-q" placeholder="' + bi('Пошук у щоденнику…', 'Search the diary…') + '" value="' + esc(jf.q) + '" style="flex:1;min-width:140px">' +
        '<select class="inp" id="nx-j-fkind" style="max-width:150px"><option value="">' + bi('усі типи', 'all types') + '</option>' + opts(JOURNAL.KINDS, jf.kind, 1, 2) + '</select>' +
        '<select class="inp" id="nx-j-fdays" style="max-width:120px">' +
        opts([['7', '7 діб', '7 days'], ['30', '30 діб', '30 days'], ['180', '180 діб', '180 days'], ['0', 'усе', 'all']], String(jf.days), 1, 2) + '</select></div>' +
        '<div style="margin-top:12px">' + (days.length ? days.map(function (d) {
          var s = SPEND.day(d), b = FIN.dayBounds(d), c = FIN.sum(b.a, b.b);
          return '<div class="nx-day"><span>' + d + ' · ' + new Date(d + 'T12:00:00').toLocaleDateString(uk() ? 'uk-UA' : 'en-US', { weekday: 'short' }).toUpperCase() + '</span>' +
            '<span>' + usd(s.usd) + ' · ' + (s.tokIn + s.tokOut).toLocaleString() + ' tok · −' + uah(c.exp) + '</span></div>' +
            byDay[d].map(entry).join('');
        }).join('') : '<p class="empty-state">' + bi('Порожньо. Перший запис — просто про сьогодні.', 'Empty. Start with today.') + '</p>') + '</div>';
    }
    function entry(r) {
      var k = JOURNAL.KINDS.filter(function (x) { return x[0] === r.kind; })[0] || ['', r.kind, r.kind, '·'];
      var meta = [];
      if (r.mood) meta.push(bi('настрій', 'mood') + ' ' + r.mood + '/5');
      if (r.energy) meta.push(bi('енергія', 'energy') + ' ' + r.energy + '/5');
      if (r.kpi) meta.push('KPI ' + esc(r.kpi) + '%');
      if (r.cash) meta.push(bi('витрата', 'spend') + ' ' + esc(r.cash));
      if (r.llm && r.llm.usd) meta.push(bi('моделі', 'models') + ' ' + usd(r.llm.usd));
      if (r.tags && r.tags.length) meta.push('#' + r.tags.join(' #'));
      return '<div class="nx-item"' + (r.legacy ? ' style="opacity:.7"' : '') + '>' +
        '<div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start">' +
        '<h4>' + k[3] + ' ' + esc(uk() ? k[1] : k[2]) + (r.title ? ' — ' + esc(r.title) : '') + '</h4>' +
        (r.legacy ? '<span class="nx-chip" style="color:#888">ARCHIVE</span>'
          : '<button class="nx-x" data-nx="j-del" data-id="' + esc(r.id) + '" title="' + bi('Видалити', 'Delete') + '">✕</button>') +
        '</div>' +
        (r.text ? '<p>' + esc(r.text) + '</p>' : '') +
        '<div class="nx-meta"><span>' + new Date(r.ts).toLocaleTimeString(uk() ? 'uk-UA' : 'en-US', { hour: '2-digit', minute: '2-digit' }) + '</span>' +
        meta.map(function (m) { return '<span>' + m + '</span>'; }).join('') + '</div></div>';
    }

    /* ---------- ФИНАНСЫ ---------- */
    var preview = [];
    function finance() {
      var h = host('view-finance', 'finance'); if (!h) return;
      var p = $('view-finance');
      if (p && !p.__nx) {
        p.__nx = 1;
        hide('#ledger-list', p);
        p.querySelectorAll('.toolbar, #ledger-note').forEach(function (el) { el.style.display = 'none'; });
      }
      var b = FIN.dayBounds(dayKey()), day = FIN.sum(b.a, b.b);
      var all = FIN.rows();
      var verified = all.filter(function (r) { return r.src !== 'manual'; }).length;
      var bal = FIN.sum(0, 0);
      var lb = $('ledger-balance'); if (lb) lb.textContent = uah(bal.net);

      h.innerHTML = spendCards() +
        '<div class="nx-note nx-warn">' + bi(
          'Правдивим джерелом вважаються лише банківські дані: виписка (CSV/PDF) та чек. Ручний запис зберігається зі статусом ВРУЧНУ і в звірку не йде.',
          'Only bank data counts as truthful: statement (CSV/PDF) and receipt. A manual record is stored as MANUAL and excluded from reconciliation.') + '</div>' +
        '<div class="nx-row"><button class="nx-tab' + (finTab === 'import' ? ' on' : '') + '" data-nx="f-tab" data-v="import">' + bi('ІМПОРТ БАНКУ', 'BANK IMPORT') + '</button>' +
        '<button class="nx-tab' + (finTab === 'add' ? ' on' : '') + '" data-nx="f-tab" data-v="add">' + bi('ЗАПИС ВРУЧНУ', 'MANUAL') + '</button>' +
        '<button class="nx-tab' + (finTab === 'list' ? ' on' : '') + '" data-nx="f-tab" data-v="list">' + bi('ОПЕРАЦІЇ', 'TRANSACTIONS') + ' · ' + all.length + '</button></div>' +
        '<div style="margin-top:12px">' + (finTab === 'import' ? importBlock() : finTab === 'add' ? addBlock() : listBlock(all)) + '</div>' +
        '<div class="nx-meta" style="margin-top:14px"><span>' + bi('сьогодні', 'today') + ': −' + uah(day.exp) + ' / +' + uah(day.inc) + '</span>' +
        '<span>' + bi('підтверджено банком', 'bank-verified') + ': ' + verified + ' / ' + all.length + '</span></div>';
    }
    var finTab = 'import';
    function importBlock() {
      return '<div class="field"><label class="lbl">' + bi('ФАЙЛ ВИПИСКИ (CSV / TXT / PDF)', 'STATEMENT FILE (CSV / TXT / PDF)') + '</label>' +
        '<input class="inp" type="file" id="nx-f-file" accept=".csv,.txt,.tsv,.pdf"></div>' +
        '<div class="field" style="margin-top:8px"><label class="lbl">' + bi('АБО ВСТАВ ТЕКСТ ВИПИСКИ', 'OR PASTE STATEMENT TEXT') + '</label>' +
        '<textarea class="inp" id="nx-f-text" rows="5" placeholder="12.09.2026 12:40  ATB SUPERMARKET  -348,20"></textarea></div>' +
        '<div class="nx-row"><button class="btn sm" data-nx="f-parse">' + bi('РОЗІБРАТИ', 'PARSE') + '</button>' +
        '<span class="hint" style="font-size:11px">' + bi('розбір локальний, модель не викликається', 'parsing is local, no model call') + '</span></div>' +
        '<div id="nx-f-preview" style="margin-top:12px"></div>';
    }
    function addBlock() {
      return '<div class="nx-grid2">' +
        '<div class="field"><label class="lbl">' + bi('ТИП', 'KIND') + '</label><select class="inp" id="nx-f-kind">' +
        '<option value="expense">' + bi('Витрата', 'Expense') + '</option><option value="income">' + bi('Дохід', 'Income') + '</option></select></div>' +
        '<div class="field"><label class="lbl">' + bi('СУМА, ₴', 'AMOUNT, ₴') + '</label><input class="inp" id="nx-f-amt" inputmode="decimal" placeholder="0.00"></div></div>' +
        '<div class="field" style="margin-top:8px"><label class="lbl">' + bi('ПРИЗНАЧЕННЯ', 'DESCRIPTION') + '</label><input class="inp" id="nx-f-note"></div>' +
        '<div class="nx-grid2" style="margin-top:8px">' +
        '<div class="field"><label class="lbl">' + bi('КАТЕГОРІЯ', 'CATEGORY') + '</label><input class="inp" id="nx-f-cat" placeholder="' + bi('їжа / транспорт / інструменти', 'food / transport / tools') + '"></div>' +
        '<div class="field"><label class="lbl">' + bi('РАХУНОК', 'ACCOUNT') + '</label><input class="inp" id="nx-f-acc" placeholder="mono / privat / готівка"></div></div>' +
        '<div class="nx-row"><button class="btn sm" data-nx="f-add">' + bi('ДОДАТИ', 'ADD') + '</button></div>';
    }
    function listBlock(all) {
      if (!all.length) return '<p class="empty-state">' + bi('Операцій ще немає.', 'No transactions yet.') + '</p>';
      return all.slice(0, 200).map(function (r) {
        var s = FIN.SRC[r.src] || FIN.SRC.manual;
        return '<div class="nx-item"><div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start">' +
          '<h4 style="flex:1">' + esc(r.note || bi('без опису', 'no description')) + '</h4>' +
          '<strong style="color:' + (r.cents < 0 ? '#ffb693' : '#71e0b6') + ';white-space:nowrap">' + uah(r.cents) + '</strong>' +
          '<button class="nx-x" data-nx="f-del" data-id="' + esc(r.id) + '">✕</button></div>' +
          '<div class="nx-meta"><span class="nx-chip" style="color:' + s.c + '">' + (uk() ? s.uk : s.en) + '</span>' +
          '<span>' + new Date(r.ts).toLocaleDateString(uk() ? 'uk-UA' : 'en-US') + '</span>' +
          (r.cat ? '<span>' + esc(r.cat) + '</span>' : '') + (r.acc ? '<span>' + esc(r.acc) + '</span>' : '') +
          (r.ev ? '<span>' + esc(r.ev) + '</span>' : '') + '</div></div>';
      }).join('');
    }
    function renderPreview(res, evName) {
      var box = $('nx-f-preview'); if (!box) return;
      preview = res.rows.map(function (r) { r.__on = true; r.ev = evName; return r; });
      if (!preview.length) {
        box.innerHTML = '<p class="empty-state">' + bi('Не знайдено рядків з датою та сумою. Перевір формат або встав фрагмент виписки текстом.', 'No rows with a date and an amount. Check the format or paste a fragment as text.') + '</p>';
        return;
      }
      var sum = preview.reduce(function (n, r) { return n + r.cents; }, 0);
      box.innerHTML = '<div class="nx-meta"><span class="nx-chip" style="color:#71e0b6">' + res.how + '</span>' +
        '<span>' + preview.length + ' ' + bi('рядків', 'rows') + '</span><span>' + bi('сальдо', 'net') + ': ' + uah(sum) + '</span></div>' +
        '<div class="nx-pre" style="margin-top:8px">' + preview.slice(0, 60).map(function (r, i) {
          return '<label style="display:flex;gap:7px;align-items:flex-start;padding:3px 0"><input type="checkbox" checked data-nx="f-pick" data-i="' + i + '">' +
            '<span style="flex:1">' + new Date(r.ts).toLocaleDateString('uk-UA') + ' · ' + esc(r.note || '—') + '</span>' +
            '<b style="color:' + (r.cents < 0 ? '#ffb693' : '#71e0b6') + '">' + uah(r.cents) + '</b></label>';
        }).join('') + '</div>' +
        '<div class="nx-row"><button class="btn sm" data-nx="f-import">' + bi('ІМПОРТУВАТИ ОБРАНЕ', 'IMPORT SELECTED') + '</button>' +
        '<span class="hint" style="font-size:11px">' + bi('дублікати відсіюються за хешем', 'duplicates filtered by hash') + '</span></div>';
    }

    /* ---------- ЗАДАЧИ ---------- */
    var tf = 'open';
    function tasks() {
      var h = host('view-tasks', 'tasks'); if (!h) return;
      var p = $('view-tasks');
      if (p && !p.__nx) { p.__nx = 1; hide('.toolbar, #tasks-list', p); }
      var rows = TASKS.rows(), t = dayKey();
      var list = rows.filter(function (r) {
        if (tf === 'open') return !r.done;
        if (tf === 'today') return !r.done && (r.prio === 0 || (r.due && r.due <= t));
        if (tf === 'week') return !r.done && r.due && r.due <= shiftDay(7);
        if (tf === 'late') return !r.done && r.due && r.due < t;
        if (tf === 'done') return r.done;
        return true;
      }).sort(function (a, b) { return (a.prio - b.prio) || (String(a.due || '9999').localeCompare(String(b.due || '9999'))); });

      h.innerHTML = '<div class="nx-note">' + bi(
        'Задача має пріоритет, дедлайн, проєкт, оцінку в годинах, теги та нотатку. «Мій день» показує лише P0, сьогоднішні та прострочені.',
        'A task carries priority, due date, project, hour estimate, tags and a note. “My day” shows only P0, due today and overdue.') + '</div>' +
        '<div class="field"><label class="lbl">' + bi('ЗАДАЧА', 'TASK') + '</label><input class="inp" id="nx-t-text" placeholder="' + bi('Наступний конкретний крок…', 'Next concrete step…') + '"></div>' +
        '<div class="nx-grid2" style="margin-top:8px">' +
        '<div class="field"><label class="lbl">' + bi('ПРІОРИТЕТ', 'PRIORITY') + '</label><select class="inp" id="nx-t-prio">' + opts(TASKS.PRIO, '2', 1, 2) + '</select></div>' +
        '<div class="field"><label class="lbl">' + bi('ДЕДЛАЙН', 'DUE') + '</label><input class="inp" type="date" id="nx-t-due"></div>' +
        '<div class="field"><label class="lbl">' + bi('ПРОЄКТ', 'PROJECT') + '</label><select class="inp" id="nx-t-proj"><option value="">—</option>' +
        PROJ.rows().map(function (x) { return '<option value="' + esc(x.id) + '">' + esc(x.name) + '</option>'; }).join('') + '</select></div>' +
        '<div class="field"><label class="lbl">' + bi('ОЦІНКА, год', 'ESTIMATE, h') + '</label><input class="inp" id="nx-t-est" inputmode="decimal" placeholder="2"></div></div>' +
        '<div class="field" style="margin-top:8px"><label class="lbl">' + bi('НОТАТКА / ВХІДНІ ДАНІ', 'NOTE / INPUTS') + '</label>' +
        '<textarea class="inp" id="nx-t-note" rows="3" placeholder="' + bi('Умови, посилання, критерій готовності…', 'Constraints, links, definition of done…') + '"></textarea></div>' +
        '<div class="field" style="margin-top:8px"><label class="lbl">' + bi('ТЕГИ', 'TAGS') + '</label><input class="inp" id="nx-t-tags" placeholder="sintez, ui"></div>' +
        '<div class="nx-row"><button class="btn sm" data-nx="t-add">' + bi('ДОДАТИ ЗАДАЧУ', 'ADD TASK') + '</button></div>' +
        '<div class="nx-row" style="margin-top:14px">' +
        [['open', 'Відкриті', 'Open'], ['today', 'Сьогодні', 'Today'], ['week', 'Тиждень', 'Week'], ['late', 'Прострочені', 'Overdue'], ['done', 'Виконані', 'Done']]
          .map(function (x) { return '<button class="nx-tab' + (tf === x[0] ? ' on' : '') + '" data-nx="t-f" data-v="' + x[0] + '">' + bi(x[1], x[2]) + '</button>'; }).join('') + '</div>' +
        '<div style="margin-top:12px">' + (list.length ? list.map(taskItem).join('') : '<p class="empty-state">' + bi('Порожньо.', 'Nothing here.') + '</p>') + '</div>';
    }
    function taskItem(r) {
      var pr = TASKS.PRIO[r.prio] || TASKS.PRIO[2], t = dayKey();
      var late = r.due && r.due < t && !r.done;
      var proj = PROJ.rows().filter(function (x) { return x.id === r.proj; })[0];
      return '<div class="nx-item"><div style="display:flex;gap:9px;align-items:flex-start">' +
        '<input type="checkbox" data-nx="t-done" data-id="' + esc(r.id) + '"' + (r.done ? ' checked' : '') + ' style="margin-top:3px">' +
        '<div style="flex:1"><h4 style="' + (r.done ? 'text-decoration:line-through;opacity:.55' : '') + '">' + esc(r.text) + '</h4>' +
        (r.note ? '<p>' + esc(r.note) + '</p>' : '') +
        '<div class="nx-meta"><span class="nx-chip" style="color:' + pr[3] + '">P' + pr[0] + '</span>' +
        (r.due ? '<span' + (late ? ' style="color:#ff7a7a"' : '') + '>⌛ ' + esc(r.due) + '</span>' : '') +
        (proj ? '<span>▣ ' + esc(proj.name) + '</span>' : '') +
        (r.est ? '<span>' + esc(r.est) + ' ' + bi('год', 'h') + '</span>' : '') +
        ((r.tags && r.tags.length) ? '<span>#' + r.tags.join(' #') + '</span>' : '') + '</div></div>' +
        '<button class="nx-x" data-nx="t-del" data-id="' + esc(r.id) + '">✕</button></div></div>';
    }
    function day() { /* Home → Мій день */
      var h = host('view-day', 'day'); if (!h) return;
      var p = $('view-day'); if (p && !p.__nx) { p.__nx = 1; hide('#day-tasks', p); }
      var list = TASKS.today(), late = TASKS.overdue();
      var s = SPEND.day(), b = FIN.dayBounds(dayKey()), c = FIN.sum(b.a, b.b);
      h.innerHTML = '<div class="nx-cards">' +
        '<div class="nx-card"><div class="k">' + bi('Фокус', 'Focus') + '</div><div class="v">' + list.length + '</div><div class="s">' + bi('задач на сьогодні', 'tasks due today') + '</div></div>' +
        '<div class="nx-card' + (late.length ? ' hot' : '') + '"><div class="k">' + bi('Прострочено', 'Overdue') + '</div><div class="v">' + late.length + '</div><div class="s">' + bi('потребує рішення', 'needs a decision') + '</div></div>' +
        '<div class="nx-card"><div class="k">' + bi('Моделі', 'Models') + '</div><div class="v">' + usd(s.usd) + '</div><div class="s">' + s.calls + ' ' + bi('запитів', 'calls') + '</div></div>' +
        '<div class="nx-card"><div class="k">' + bi('Готівка', 'Cash') + '</div><div class="v">−' + uah(c.exp) + '</div><div class="s">+' + uah(c.inc) + '</div></div></div>' +
        (list.length ? list.map(taskItem).join('') : '<p class="empty-state">' + bi('На сьогодні нічого не заплановано. Признач дедлайн або пріоритет P0 у Space → Задачі.', 'Nothing scheduled for today. Set a due date or P0 in Space → Tasks.') + '</p>');
    }

    /* ---------- ПРОЕКТЫ ---------- */
    function projects() {
      var h = host('view-projects', 'projects'); if (!h) return;
      var p = $('view-projects');
      if (p && !p.__nx) { p.__nx = 1; hide('.toolbar, #projects-list', p); }
      var tasks = TASKS.rows();
      h.innerHTML = '<div class="field"><label class="lbl">' + bi('НАЗВА ПРОЄКТУ', 'PROJECT NAME') + '</label><input class="inp" id="nx-p-name"></div>' +
        '<div class="nx-grid2" style="margin-top:8px">' +
        '<div class="field"><label class="lbl">' + bi('СТАТУС', 'STATUS') + '</label><select class="inp" id="nx-p-status">' + opts(PROJ.STATUS, 'active', 1, 2) + '</select></div>' +
        '<div class="field"><label class="lbl">' + bi('ДЕДЛАЙН', 'DUE') + '</label><input class="inp" type="date" id="nx-p-due"></div></div>' +
        '<div class="field" style="margin-top:8px"><label class="lbl">' + bi('ЦІЛЬ / КРИТЕРІЙ ГОТОВНОСТІ', 'GOAL / DEFINITION OF DONE') + '</label>' +
        '<textarea class="inp" id="nx-p-goal" rows="3"></textarea></div>' +
        '<div class="nx-row"><button class="btn sm" data-nx="p-add">' + bi('ДОДАТИ ПРОЄКТ', 'ADD PROJECT') + '</button></div>' +
        '<div style="margin-top:14px">' + (PROJ.rows().length ? PROJ.rows().map(function (x) {
          var mine = tasks.filter(function (t) { return t.proj === x.id; });
          var open = mine.filter(function (t) { return !t.done; }).length;
          var st = PROJ.STATUS.filter(function (s) { return s[0] === x.status; })[0] || PROJ.STATUS[1];
          var pct = mine.length ? Math.round((mine.length - open) / mine.length * 100) : 0;
          return '<div class="nx-item"><div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start">' +
            '<h4 style="flex:1">▣ ' + esc(x.name) + '</h4>' +
            '<select class="nx-mini" data-nx="p-status" data-id="' + esc(x.id) + '">' + opts(PROJ.STATUS, x.status, 1, 2) + '</select>' +
            '<button class="nx-x" data-nx="p-del" data-id="' + esc(x.id) + '">✕</button></div>' +
            (x.goal ? '<p>' + esc(x.goal) + '</p>' : '') +
            '<div class="nx-bar"><i style="width:' + pct + '%"></i></div>' +
            '<div class="nx-meta"><span class="nx-chip" style="color:#a855f7">' + esc(uk() ? st[1] : st[2]) + '</span>' +
            '<span>' + bi('задач', 'tasks') + ': ' + mine.length + ' · ' + bi('відкрито', 'open') + ' ' + open + '</span>' +
            (x.due ? '<span>⌛ ' + esc(x.due) + '</span>' : '') + '</div>' +
            '<div class="nx-row"><button class="nx-mini" data-nx="p-ask" data-id="' + esc(x.id) + '">' + bi('План у діалог', 'Plan in dialogue') + '</button></div></div>';
        }).join('') : '<p class="empty-state">' + bi('Проєктів ще немає.', 'No projects yet.') + '</p>') + '</div>';
    }

    /* ---------- ЛАБОРАТОРИЯ ---------- */
    function lab() {
      var h = host('view-lab', 'lab'); if (!h) return;
      h.innerHTML = '<div class="nx-note">' + bi(
        'Експеримент фіксується як гіпотеза → метод → докази → висновок. Слой зберігає картки локально; автоматичний запуск експериментів не підключено.',
        'An experiment is recorded as hypothesis → method → evidence → conclusion. Cards are stored locally; automated runs are not connected.') + '</div>' +
        '<div class="field"><label class="lbl">' + bi('НАЗВА ЕКСПЕРИМЕНТУ', 'EXPERIMENT TITLE') + '</label><input class="inp" id="nx-l-title"></div>' +
        '<div class="field" style="margin-top:8px"><label class="lbl">' + bi('ГІПОТЕЗА', 'HYPOTHESIS') + '</label><textarea class="inp" id="nx-l-hyp" rows="2" placeholder="' + bi('Якщо…, то… тому що…', 'If…, then… because…') + '"></textarea></div>' +
        '<div class="field" style="margin-top:8px"><label class="lbl">' + bi('МЕТОД І МЕТРИКА', 'METHOD AND METRIC') + '</label><textarea class="inp" id="nx-l-met" rows="2" placeholder="' + bi('Що змінюємо, що вимірюємо, чим перевіряємо', 'What changes, what is measured, how it is verified') + '"></textarea></div>' +
        '<div class="nx-row"><button class="btn sm" data-nx="l-add">' + bi('СТВОРИТИ', 'CREATE') + '</button></div>' +
        '<div style="margin-top:14px">' + (LAB.rows().length ? LAB.rows().map(function (x) {
          var st = LAB.STAGE.filter(function (s) { return s[0] === x.stage; })[0] || LAB.STAGE[0];
          return '<div class="nx-item"><div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start">' +
            '<h4 style="flex:1">⚗ ' + esc(x.title) + '</h4>' +
            '<select class="nx-mini" data-nx="l-stage" data-id="' + esc(x.id) + '">' + opts(LAB.STAGE, x.stage, 1, 2) + '</select>' +
            '<button class="nx-x" data-nx="l-del" data-id="' + esc(x.id) + '">✕</button></div>' +
            (x.hyp ? '<p><b>' + bi('Гіпотеза', 'Hypothesis') + ':</b> ' + esc(x.hyp) + '</p>' : '') +
            (x.met ? '<p><b>' + bi('Метод', 'Method') + ':</b> ' + esc(x.met) + '</p>' : '') +
            '<div class="field" style="margin-top:8px"><label class="lbl">' + bi('ДОКАЗИ / РЕЗУЛЬТАТ', 'EVIDENCE / RESULT') + '</label>' +
            '<textarea class="inp" rows="2" data-nx="l-res" data-id="' + esc(x.id) + '">' + esc(x.res || '') + '</textarea></div>' +
            '<div class="nx-meta"><span class="nx-chip" style="color:#22d3ee">' + esc(uk() ? st[1] : st[2]) + '</span>' +
            '<span>' + new Date(x.ts).toLocaleDateString(uk() ? 'uk-UA' : 'en-US') + '</span></div>' +
            '<div class="nx-row"><button class="nx-mini" data-nx="l-ask" data-id="' + esc(x.id) + '">' + bi('Розібрати в діалозі', 'Review in dialogue') + '</button></div></div>';
        }).join('') : '<p class="empty-state">' + bi('Експериментів ще немає.', 'No experiments yet.') + '</p>') + '</div>';
    }

    /* ---------- ИНСТРУКЦИИ ---------- */
    var curRole = null;
    function instructions() {
      var h = host('view-instructions', 'instructions'); if (!h) return;
      var roles = window.ROLES || [];
      if (!curRole) curRole = (window.activeRole && activeRole.id) || (roles[0] && roles[0].id);
      var p = PROMPTS.get(curRole);
      var r = roles.filter(function (x) { return x.id === curRole; })[0] || {};
      h.innerHTML = '<hr style="border:0;border-top:1px solid rgba(168,85,247,.15);margin:18px 0 12px">' +
        '<div class="sec-ttl">' + bi('ІНСТРУКЦІЇ РОЛЕЙ · ' + roles.length, 'ROLE INSTRUCTIONS · ' + roles.length) + '</div>' +
        '<div class="nx-note">' + bi(
          'Інструкція ролі йде в системний промпт разом із контрактом SINTEZ. Кожне збереження створює версію; попередню можна повернути. Джерело істини тут — цей браузер, не Supabase.',
          'A role instruction joins the system prompt together with the SINTEZ contract. Each save creates a version and earlier ones can be restored. The source of truth here is this browser, not Supabase.') + '</div>' +
        '<div class="field"><label class="lbl">' + bi('РОЛЬ', 'ROLE') + '</label><select class="inp" data-nx="i-role">' +
        roles.map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === curRole ? ' selected' : '') + '>' + esc(x.icon + ' ' + x.name) + '</option>'; }).join('') + '</select></div>' +
        '<div class="nx-meta" style="margin:8px 0"><span class="nx-chip" style="color:#a855f7">L' + (r.autonomy === undefined ? '?' : r.autonomy) + '</span>' +
        '<span>' + bi('версія', 'version') + ': ' + (p.v || bi('базова', 'base')) + '</span>' +
        '<span>hash ' + hash(p.text).slice(0, 8) + '</span>' +
        '<span>skills: ' + ((r.skills && r.skills.length) ? r.skills.join(' · ') : '—') + '</span></div>' +
        '<textarea class="inp" id="nx-i-text" rows="10" style="font-family:var(--mono);font-size:11px;line-height:1.6">' + esc(p.text) + '</textarea>' +
        '<div class="nx-row"><button class="btn sm" data-nx="i-save">' + bi('ЗБЕРЕГТИ ВЕРСІЮ', 'SAVE VERSION') + '</button>' +
        '<button class="nx-mini" data-nx="i-reset">' + bi('Повернути базову', 'Restore base') + '</button>' +
        '<button class="nx-mini" data-nx="i-test">' + bi('Перевірити роль у діалозі', 'Test role in dialogue') + '</button></div>' +
        (p.versions.length ? '<div class="nx-meta" style="margin-top:10px">' + p.versions.slice().reverse().map(function (v) {
          return '<button class="nx-mini" data-nx="i-ver" data-v="' + esc(v.v) + '">v' + esc(v.v) + ' · ' + new Date(v.ts).toLocaleDateString('uk-UA') + '</button>';
        }).join('') + '</div>' : '') +
        '<hr style="border:0;border-top:1px solid rgba(168,85,247,.15);margin:18px 0 12px">' +
        '<div class="sec-ttl">' + bi('ІНЖЕНЕРНІ ПРОТОКОЛИ', 'ENGINEERING PROTOCOLS') + '</div>' +
        '<div class="nx-note">' + bi('Шаблон вставляється у поле діалогу — перед надсиланням його можна доправити.', 'The template is inserted into the dialogue input; you can edit it before sending.') + '</div>' +
        '<div class="nx-row">' + PROTOCOLS.map(function (x) {
          return '<button class="nx-mini" data-nx="i-proto" data-v="' + x[0] + '">' + esc(x[1]) + '</button>';
        }).join('') + '</div>';
    }

    /* ---------- роутер слоя ---------- */
    var map = {
      journal: journal, finance: finance, tasks: tasks, day: day,
      projects: projects, lab: lab, instructions: instructions
    };
    function render(view) { css(); if (map[view]) { try { map[view](); } catch (e) { console.warn('[SXNEXT]', view, e); } } }
    function current() {
      var el = document.querySelector('[data-view]:not([hidden])');
      return el ? el.dataset.view : '';
    }
    function refresh() { render(current()); }
    return { css: css, render: render, refresh: refresh, current: current, refreshSpend: refreshSpend, setFinTab: function (v) { finTab = v; }, setTaskFilter: function (v) { tf = v; }, jf: jf, setRole: function (v) { curRole = v; }, currentRole: function () { return curRole; }, preview: function () { return preview; }, showPreview: renderPreview };
  })();

  /* ── 11. ОБРАБОТЧИКИ ───────────────────────────────────────────────────── */
  function ask(text) { if (window.SXCanon && SXCanon.prepare) SXCanon.prepare(text); }
  function num(id) { var v = parseFloat(String((($(id) || {}).value) || '').replace(',', '.')); return isNaN(v) ? '' : v; }

  function onClick(e) {
    var b = e.target.closest('[data-nx]'); if (!b) return;
    var k = b.dataset.nx, id = b.dataset.id, v = b.dataset.v;

    /* журнал */
    if (k === 'j-add') {
      var text = (($('nx-j-text') || {}).value || '').trim(), title = (($('nx-j-title') || {}).value || '').trim();
      if (!text && !title) { toast(bi('Спочатку напиши запис.', 'Write something first.')); return; }
      var cash = (($('nx-j-cash') || {}).value || '').trim();
      JOURNAL.add({
        kind: (($('nx-j-kind') || {}).value) || 'day', title: title, text: text,
        mood: num('nx-j-mood'), energy: num('nx-j-energy'), kpi: (($('nx-j-kpi') || {}).value || '').trim(), cash: cash,
        tags: (($('nx-j-tags') || {}).value || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean)
      });
      if (cash && cents(cash)) {
        FIN.add({ cents: -Math.abs(cents(cash)), note: title || text.slice(0, 60), src: 'manual', cat: 'journal', ev: bi('із щоденника', 'from diary') });
      }
      UI.render('journal'); toast(bi('Запис збережено.', 'Entry saved.')); return;
    }
    if (k === 'j-del') { JOURNAL.del(id); UI.render('journal'); return; }
    if (k === 'j-cash') { if (window.SXCanon) SXCanon.go('home', 'finance'); return; }
    if (k === 'j-md') {
      var blob = new Blob([JOURNAL.exportMd()], { type: 'text/markdown' });
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob);
      a.download = 'SYNTHES_ONE_JOURNAL_' + dayKey() + '.md'; a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000); return;
    }
    /* финансы */
    if (k === 'f-tab') { UI.setFinTab(v); UI.render('finance'); return; }
    if (k === 'f-parse') {
      var f = ($('nx-f-file') || {}).files, txt = (($('nx-f-text') || {}).value || '').trim();
      if (f && f.length) {
        var file = f[0];
        var done = function (t, nm) { renderParsed(BANK.parse(t), nm); };
        if (/\.pdf$/i.test(file.name)) {
          toast(bi('Читаю PDF…', 'Reading PDF…'));
          BANK.pdfText(file).then(function (t) { done(t, file.name); })
            .catch(function (err) { toast('PDF: ' + err.message); });
        } else {
          file.text().then(function (t) { done(t, file.name); });
        }
        return;
      }
      if (!txt) { toast(bi('Додай файл або встав текст виписки.', 'Attach a file or paste statement text.')); return; }
      renderParsed(BANK.parse(txt), bi('вставлений текст', 'pasted text')); return;
    }
    if (k === 'f-import') {
      var picked = UI.preview().filter(function (r) { return r.__on; });
      if (!picked.length) { toast(bi('Нічого не обрано.', 'Nothing selected.')); return; }
      var n = FIN.addMany(picked.map(function (r) {
        return { ts: r.ts, cents: r.cents, note: r.note, src: 'bank', ev: r.ev || 'statement', cat: '', acc: '' };
      }));
      toast(bi('Імпортовано: ', 'Imported: ') + n + (picked.length - n ? bi(' · дублів пропущено: ', ' · duplicates skipped: ') + (picked.length - n) : ''));
      UI.setFinTab('list'); UI.render('finance'); return;
    }
    if (k === 'f-add') {
      var c = cents((($('nx-f-amt') || {}).value) || '');
      if (c === null || c <= 0) { toast(bi('Введи додатну суму.', 'Enter a positive amount.')); return; }
      FIN.add({
        cents: ((($('nx-f-kind') || {}).value) === 'income' ? 1 : -1) * c,
        note: (($('nx-f-note') || {}).value || '').trim(), cat: (($('nx-f-cat') || {}).value || '').trim(),
        acc: (($('nx-f-acc') || {}).value || '').trim(), src: 'manual', ev: ''
      });
      UI.render('finance'); toast(bi('Записано як ВРУЧНУ.', 'Stored as MANUAL.')); return;
    }
    if (k === 'f-del') { FIN.del(id); UI.render('finance'); return; }
    /* задачи */
    if (k === 't-add') {
      var tx = (($('nx-t-text') || {}).value || '').trim();
      if (!tx) { toast(bi('Введи текст задачі.', 'Enter the task text.')); return; }
      TASKS.add({
        text: tx.slice(0, 1000), prio: +((($('nx-t-prio') || {}).value) || 2),
        due: (($('nx-t-due') || {}).value) || '', proj: (($('nx-t-proj') || {}).value) || '',
        est: (($('nx-t-est') || {}).value) || '', note: (($('nx-t-note') || {}).value || '').trim(),
        tags: (($('nx-t-tags') || {}).value || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean)
      });
      UI.render('tasks'); return;
    }
    if (k === 't-f') { UI.setTaskFilter(v); UI.render('tasks'); return; }
    if (k === 't-del') { TASKS.del(id); UI.refresh(); return; }
    /* проекты */
    if (k === 'p-add') {
      var nm = (($('nx-p-name') || {}).value || '').trim();
      if (!nm) { toast(bi('Введи назву проєкту.', 'Enter a project name.')); return; }
      PROJ.add({
        name: nm.slice(0, 200), status: (($('nx-p-status') || {}).value) || 'active',
        due: (($('nx-p-due') || {}).value) || '', goal: (($('nx-p-goal') || {}).value || '').trim()
      });
      UI.render('projects'); return;
    }
    if (k === 'p-del') { PROJ.del(id); UI.render('projects'); return; }
    if (k === 'p-ask') {
      var pr = PROJ.rows().filter(function (x) { return x.id === id; })[0]; if (!pr) return;
      ask(bi('Склади план проєкту «', 'Plan the project “') + pr.name + '». ' +
        (pr.goal ? bi('Ціль: ', 'Goal: ') + pr.goal + '. ' : '') + (pr.due ? bi('Дедлайн: ', 'Due: ') + pr.due + '. ' : '') +
        bi('Дай кроки з пріоритетами, залежностями і критерієм готовності.', 'Give steps with priorities, dependencies and a definition of done.'));
      return;
    }
    /* лаборатория */
    if (k === 'l-add') {
      var lt = (($('nx-l-title') || {}).value || '').trim();
      if (!lt) { toast(bi('Введи назву експерименту.', 'Enter an experiment title.')); return; }
      LAB.add({ title: lt, hyp: (($('nx-l-hyp') || {}).value || '').trim(), met: (($('nx-l-met') || {}).value || '').trim(), res: '' });
      UI.render('lab'); return;
    }
    if (k === 'l-del') { LAB.del(id); UI.render('lab'); return; }
    if (k === 'l-ask') {
      var ex = LAB.rows().filter(function (x) { return x.id === id; })[0]; if (!ex) return;
      ask(bi('Перевір експеримент. Назва: ', 'Review this experiment. Title: ') + ex.title +
        '\n' + bi('Гіпотеза', 'Hypothesis') + ': ' + (ex.hyp || '—') +
        '\n' + bi('Метод', 'Method') + ': ' + (ex.met || '—') +
        '\n' + bi('Дані', 'Data') + ': ' + (ex.res || '—') +
        '\n\n' + bi('Розділи FACT / INFERENCE / HYPOTHESIS / UNKNOWN, познач рівень впевненості та назви, який доказ спростував би висновок. Не вигадуй результати.',
          'Separate FACT / INFERENCE / HYPOTHESIS / UNKNOWN, state the confidence level and name the evidence that would refute the conclusion. Do not invent results.'));
      return;
    }
    /* инструкции */
    if (k === 'i-save') {
      var txt = (($('nx-i-text') || {}).value || '').trim();
      if (!txt) { toast(bi('Інструкція порожня.', 'The instruction is empty.')); return; }
      var sel = document.querySelector('[data-nx="i-role"]');
      var rid = sel ? sel.value : UI.currentRole();
      var ver = PROMPTS.save(rid, txt);
      UI.render('instructions'); toast(bi('Збережено версію v', 'Saved version v') + ver); return;
    }
    if (k === 'i-reset') {
      var sel2 = document.querySelector('[data-nx="i-role"]'); var rid2 = sel2 ? sel2.value : null;
      if (rid2) { PROMPTS.reset(rid2); installRoles(); UI.render('instructions'); toast(bi('Повернуто базову інструкцію.', 'Base instruction restored.')); }
      return;
    }
    if (k === 'i-ver') {
      var sel3 = document.querySelector('[data-nx="i-role"]'); if (!sel3) return;
      PROMPTS.activate(sel3.value, +v); UI.render('instructions'); toast('v' + v + bi(' активна', ' active')); return;
    }
    if (k === 'i-test') {
      var sel4 = document.querySelector('[data-nx="i-role"]'); if (!sel4) return;
      if (typeof window.selectRole === 'function') selectRole(sel4.value);
      ask(bi('Підтверди свою роль: назви, що тобі дозволено, що заборонено, кому делегуєш і коли зобов’язаний просити підтвердження. Формат — короткий список.',
        'Confirm your role: state what you may do, what you may not, whom you delegate to and when you must ask for confirmation. Short list.'));
      return;
    }
    if (k === 'i-proto') {
      var pr2 = PROTOCOLS.filter(function (x) { return x[0] === v; })[0]; if (pr2) ask(pr2[2]); return;
    }
  }
  function renderParsed(res, name) {
    if (UI.current() !== 'finance') { if (window.SXCanon) SXCanon.go('home', 'finance'); }
    UI.setFinTab('import');
    if (!$('nx-f-preview')) UI.render('finance');
    UI.showPreview(res, name);
  }
  function onChange(e) {
    var t = e.target, k = t.dataset ? t.dataset.nx : null; if (!k) return;
    if (k === 't-done') { TASKS.upd(t.dataset.id, { done: t.checked }); UI.refresh(); return; }
    if (k === 'p-status') { PROJ.upd(t.dataset.id, { status: t.value }); UI.render('projects'); return; }
    if (k === 'l-stage') { LAB.upd(t.dataset.id, { stage: t.value }); UI.render('lab'); return; }
    if (k === 'l-res') { LAB.upd(t.dataset.id, { res: t.value }); return; }
    if (k === 'i-role') { UI.setRole(t.value); UI.render('instructions'); return; }
    if (k === 'f-pick') { var p = UI.preview()[+t.dataset.i]; if (p) p.__on = t.checked; return; }
  }
  function onInput(e) {
    var t = e.target; if (!t.id) return;
    if (t.id === 'nx-j-q') { UI.jf.q = t.value; clearTimeout(onInput._t); onInput._t = setTimeout(function () { UI.render('journal'); }, 300); }
  }
  function onSelect(e) {
    var t = e.target;
    if (t.id === 'nx-j-fkind') { UI.jf.kind = t.value; UI.render('journal'); }
    if (t.id === 'nx-j-fdays') { UI.jf.days = +t.value; UI.render('journal'); }
  }

  /* ── 12. ЗАПУСК ────────────────────────────────────────────────────────── */
  var observer = null;
  function start() {
    UI.css();
    SPEND.attach();
    var added = installRoles();
    /* переключение вкладок: ядро само меняет hidden, слой дорисовывает свой блок */
    observer = new MutationObserver(function (recs) {
      var need = false;
      recs.forEach(function (r) { if (r.attributeName === 'hidden' && r.target.dataset && r.target.dataset.view) need = true; });
      if (need) UI.refresh();
    });
    document.querySelectorAll('[data-view]').forEach(function (el) {
      observer.observe(el, { attributes: true, attributeFilter: ['hidden'] });
    });
    document.addEventListener('click', onClick, true);
    document.addEventListener('change', onChange, true);
    document.addEventListener('change', onSelect, true);
    document.addEventListener('input', onInput, true);
    /* журнал DREAMLAYER продолжает работать: его записи видны как архив */
    UI.refresh();
    console.log('%c[SXNEXT ' + V + '] ok · ролей добавлено: ' + added, 'color:#a855f7');
  }
  function off() {
    SPEND.detach();
    if (observer) observer.disconnect();
    document.removeEventListener('click', onClick, true);
    document.removeEventListener('change', onChange, true);
    document.removeEventListener('change', onSelect, true);
    document.removeEventListener('input', onInput, true);
    document.querySelectorAll('[id^="nx-host-"]').forEach(function (el) { el.remove(); });
    var s = document.getElementById('nx-css'); if (s) s.remove();
    document.querySelectorAll('[data-view]').forEach(function (p) {
      p.__nx = 0;
      p.querySelectorAll('[style*="display: none"], [style*="display:none"]').forEach(function (el) { el.style.display = ''; });
    });
    delete window.SXNEXT;
    console.log('[SXNEXT] выключен, базовый интерфейс восстановлен');
  }

  /* самопроверка */
  function selftest() {
    var r = [], ok = true;
    function t(name, cond, note) { r.push({ test: name, ok: !!cond, note: note || '' }); if (!cond) ok = false; }
    t('SX_ID.addUsage обёрнут', !!(window.SX_ID && SX_ID.addUsage && SX_ID.addUsage.__nx));
    var have = (window.ROLES || []).map(function (x) { return x.id; });
    var miss = ROLEPACK.filter(function (x) { return have.indexOf(x.id) < 0; }).map(function (x) { return x.id; });
    t('ROLES расширен', miss.length === 0, 'ролей: ' + have.length + (miss.length ? ' · нет: ' + miss.join(',') : ''));
    t('хранилище доступно', LS.persistent(), LS.persistent() ? '' : 'приватный режим: данные только в памяти');
    var p = BANK.parse('Дата;Опис;Сума\n12.09.2026;ATB;-348,20\n13.09.2026;Зарплата;15000,00');
    t('парсер CSV', p.rows.length === 2 && p.rows[0].cents === -34820, 'строк: ' + p.rows.length);
    var p2 = BANK.parse('12.09.2026 12:40  SILPO KYIV  -1 248,55');
    t('парсер текста', p2.rows.length === 1 && p2.rows[0].cents === -124855, 'строк: ' + p2.rows.length);
    t('зеркало ledger', Array.isArray(load('sx_canon_ledger', [])));
    t('журнал читается', Array.isArray(JOURNAL.all()));
    t('суточный расход', !!SPEND.day());
    try { UI.render('journal'); } catch (e) {}
    t('панели слоя', document.querySelectorAll('[id^="nx-host-"]').length > 0, 'хостов: ' + document.querySelectorAll('[id^="nx-host-"]').length);
    console.table(r);
    return { ok: ok, rows: r, version: V };
  }

  window.SXNEXT = {
    V: V, start: start, off: off, selftest: selftest,
    SPEND: SPEND, FIN: FIN, BANK: BANK, JOURNAL: JOURNAL, TASKS: TASKS, PROJ: PROJ, LAB: LAB, PROMPTS: PROMPTS,
    PROTOCOLS: PROTOCOLS, ui: UI, roles: installRoles
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();

