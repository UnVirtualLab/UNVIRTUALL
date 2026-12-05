
/* ═══════════════════════════════════════════════════════════════════════════
   SYNTHES CORE 1 · SXEMB — ВЕКТОРНА ПАМʼЯТЬ  v1.0.0
   Ембеддинги для MEM7 замість/поверх TF-IDF.
   ПРИНЦИП (рішення 2026-11-17): розмірність НЕ фіксуємо, доки моделі не
   порівняні на рос./укр. запитах. Тому:
     · кожна модель має свій індекс; dim записується з першої відповіді;
     · вбудований стенд «RU/UK» міряє top-1 і MRR на крос-мовних парах;
     · активну модель призначає людина за результатами стенду.
   ПОТІК
     індекс:  MEM7 запис → hash(text) → embed(doc) → нормований Float32 → IndexedDB
     запит:   sendMsg → await SXEMB.prepare(q) (≤2.5 с) → MEM7.recall гібридний:
              score = 0.7·cos + 0.3·tfidf_norm; вектор знаходить і без спільних слів
              (синоніми, укр↔рос). Немає вектора/ключа/мережі → чистий TF-IDF як було.
     сон:     SXDREAM2 отримує пари майже-дублів (cos ≥ 0.92) для стиску/забування.
   ПРОВАЙДЕРИ  ключі беруться з LLMHub (не копіюються, не логуються):
     openai · gemini · mistral · cohere · openrouter · perplexity · together · ollama · lmstudio · custom
     експериментально (перевіряє стенд): xai · groq
     Режим шлюзу (ключі у воркері) для ембеддингів ще не підключено — так і пише.
   Дані: IndexedDB «sxemb» · localStorage sx_emb_cfg, sx_emb_bench
   Діагностика: SXEMB.selftest()     Відкат: SXEMB.off() (recall повертається до TF-IDF)
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.SXEMB) return;
  var V = '1.0.0', KCFG = 'sx_emb_cfg', KBENCH = 'sx_emb_bench';
  var cfg = { on: false, prov: '', model: '', alpha: 0.7, minCos: 0.35, autoIndex: true, dupCos: 0.92 };
  try { var o = JSON.parse(localStorage.getItem(KCFG) || '{}'); for (var k in o) if (k in cfg) cfg[k] = o[k]; } catch (e) {}
  var bench = {}; try { bench = JSON.parse(localStorage.getItem(KBENCH) || '{}') || {}; } catch (e) {}
  function saveCfg() { try { localStorage.setItem(KCFG, JSON.stringify(cfg)); } catch (e) {} }
  function $(id) { return document.getElementById(id); }
  function en() { try { return SXCanon.lang() === 'en'; } catch (e) { return false; } }
  function bi(u, e) { return en() ? e : u; }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  /* ── 1. Каталог ембеддинг-моделей (поле моделі редагується вручну) ──── */
  var CATALOG = {
    openai:     { api: 'oai', models: ['text-embedding-3-small', 'text-embedding-3-large'] },
    gemini:     { api: 'gem', models: ['gemini-embedding-001'] },
    mistral:    { api: 'oai', models: ['mistral-embed'] },
    cohere:     { api: 'oai', models: ['embed-multilingual-v3.0'] },
    openrouter: { api: 'oai', models: ['openai/text-embedding-3-small', 'google/gemini-embedding-001'] },
    together:   { api: 'oai', models: ['BAAI/bge-base-en-v1.5'] },
    ollama:     { api: 'oai', models: ['bge-m3', 'nomic-embed-text'] },
    lmstudio:   { api: 'oai', models: ['local-embedding'] },
    custom:     { api: 'oai', models: [] },
    /* перевірено за документацією: власний ендпоінт, відповідь у base64 int8 */
    perplexity: { api: 'pplx', path: '/v1/embeddings', models: ['pplx-embed-v1-0.6b', 'pplx-embed-v1-4b'] },
    /* експериментально: джерела розходяться, чи є ендпоінт; стенд покаже на живому ключі */
    xai:        { api: 'oai', exp: true, models: [] },
    groq:       { api: 'oai', exp: true, models: ['nomic-embed-text-v1_5'] }
  };
  /* base64 → Float32 (int8 зі знаком; масштаб не важливий, бо далі нормування) */
  function decode(x) {
    if (Array.isArray(x)) return x;
    if (typeof x !== 'string') throw new Error('невідомий формат вектора');
    var bin = atob(x), a = new Array(bin.length);
    for (var i = 0; i < bin.length; i++) { var b = bin.charCodeAt(i); a[i] = b > 127 ? b - 256 : b; }
    return a;
  }
  function provCfg(id) {
    try {
      var d = LLMHub.def(id), s = LLMHub.state()[id] || {};
      if (!d) return null;
      var url = String(s.url || s.base || d.url || '').replace(/\/+$/, '');
      return { id: id, name: d.name, url: url, key: s.key || '', noKey: !!d.noKey, on: !!s.on, local: !!d.local };
    } catch (e) { return null; }
  }
  function usable() {
    return Object.keys(CATALOG).map(provCfg).filter(function (p) { return p && p.url && (p.key || p.noKey); });
  }

  /* ── 2. Виклик провайдера ───────────────────────────────────────────── */
  function norm(a) {
    var v = new Float32Array(a.length), s = 0, i;
    for (i = 0; i < a.length; i++) s += a[i] * a[i];
    s = Math.sqrt(s) || 1;
    for (i = 0; i < a.length; i++) v[i] = a[i] / s;
    return v;
  }
  function dot(a, b) { var s = 0, n = Math.min(a.length, b.length); for (var i = 0; i < n; i++) s += a[i] * b[i]; return s; }
  function timeout(p, ms) { return Promise.race([p, new Promise(function (_, r) { setTimeout(function () { r(new Error('timeout ' + ms + 'ms')); }, ms); })]); }

  function embed(prov, model, texts, kind) {
    var p = provCfg(prov), c = CATALOG[prov];
    if (!p || !c) return Promise.reject(new Error(bi('невідомий провайдер ', 'unknown provider ') + prov));
    if (!p.key && !p.noKey) return Promise.reject(new Error(bi('немає ключа (режим шлюзу для ембеддингів ще не підключено)', 'no key (gateway mode for embeddings is not wired yet)')));
    if (!model) return Promise.reject(new Error(bi('не вказано модель', 'no model')));
    var req;
    if (c.api === 'gem') {
      req = fetch(p.url + '/models/' + encodeURIComponent(model) + ':batchEmbedContents', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': p.key },
        body: JSON.stringify({ requests: texts.map(function (t) {
          return { model: 'models/' + model, content: { parts: [{ text: t }] }, taskType: kind === 'query' ? 'RETRIEVAL_QUERY' : 'RETRIEVAL_DOCUMENT' }; }) })
      }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then(function (j) { return (j.embeddings || []).map(function (e) { return e.values; }); });
    } else {
      var h = { 'Content-Type': 'application/json' }; if (p.key) h.Authorization = 'Bearer ' + p.key;
      var pp = c.api === 'pplx', body = { model: model, input: texts };
      if (pp) body.encoding_format = 'base64_int8';
      req = fetch(p.url + (c.path || '/embeddings'), { method: 'POST', headers: h, body: JSON.stringify(body) })
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then(function (j) { return (j.data || []).slice().sort(function (a, b) { return (a.index || 0) - (b.index || 0); }).map(function (d) { return decode(d.embedding); }); });
    }
    return timeout(req, 30000).then(function (arr) {
      if (!arr.length || arr.length !== texts.length || !Array.isArray(arr[0]) && !(arr[0] && arr[0].length)) throw new Error(bi('порожня відповідь', 'empty response'));
      return arr.map(norm);
    });
  }

  /* ── 3. Сховище: IndexedDB, індекс на кожну модель ──────────────────── */
  var dbp = null, mem = {};   /* mem[mkey] = { dim, vecs: { recId: {h, v} } } */
  function db() {
    if (dbp) return dbp;
    dbp = new Promise(function (res, rej) {
      if (!window.indexedDB) return rej(new Error('IndexedDB недоступна'));
      var r = indexedDB.open('sxemb', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('idx'); };
      r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); };
    });
    return dbp;
  }
  function mkey(prov, model) { return (prov || cfg.prov) + '::' + (model || cfg.model); }
  function loadIdx(k) {
    if (mem[k]) return Promise.resolve(mem[k]);
    return db().then(function (d) { return new Promise(function (res) {
      var g = d.transaction('idx').objectStore('idx').get(k);
      g.onsuccess = function () { mem[k] = g.result || { dim: 0, vecs: {} }; res(mem[k]); };
      g.onerror = function () { mem[k] = { dim: 0, vecs: {} }; res(mem[k]); };
    }); }).catch(function () { mem[k] = mem[k] || { dim: 0, vecs: {} }; return mem[k]; });
  }
  function saveIdx(k) {
    return db().then(function (d) { return new Promise(function (res) {
      var t = d.transaction('idx', 'readwrite'); t.objectStore('idx').put(mem[k], k);
      t.oncomplete = function () { res(true); }; t.onerror = function () { res(false); };
    }); }).catch(function () { return false; });
  }
  function dropIdx(k) { delete mem[k]; return db().then(function (d) { d.transaction('idx', 'readwrite').objectStore('idx').delete(k); }).catch(function () {}); }

  /* ── 4. Текст записів MEM7 ──────────────────────────────────────────── */
  var LAYER_IDS = ['semantic', 'episodic', 'procedural', 'preference', 'project', 'entity', 'working'];
  function recText(layer, r) {
    var l = (window.MEM7 && MEM7.LAYERS || []).filter(function (x) { return x.id === layer; })[0];
    if (!l) return '';
    return l.fields.map(function (f) { return r[f.id] || ''; }).filter(Boolean).join(' · ');
  }
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
  function allRecs() {
    var out = [];
    if (!window.MEM7) return out;
    LAYER_IDS.forEach(function (l) { (MEM7.read(l) || []).forEach(function (r) {
      var t = recText(l, r); if (t) out.push({ layer: l, id: r.id, rec: r, text: t.slice(0, 2000), h: hash(t) });
    }); });
    return out;
  }

  /* ── 5. Індексація ──────────────────────────────────────────────────── */
  var indexing = false, lastErr = '', stat = { done: 0, todo: 0, ms: 0, tok: 0 };
  function index(force) {
    if (!cfg.prov || !cfg.model) return Promise.resolve(stat);
    if (indexing) return Promise.resolve(stat);
    indexing = true; lastErr = ''; var k = mkey(), t0 = Date.now();
    return loadIdx(k).then(function (ix) {
      var recs = allRecs(), alive = {};
      recs.forEach(function (r) { alive[r.id] = 1; });
      Object.keys(ix.vecs).forEach(function (id) { if (!alive[id]) delete ix.vecs[id]; });   /* прибираємо видалені */
      var todo = recs.filter(function (r) { return force || !ix.vecs[r.id] || ix.vecs[r.id].h !== r.h; });
      stat = { done: 0, todo: todo.length, ms: 0, tok: 0 }; paint();
      var i = 0;
      function next() {
        if (i >= todo.length) return Promise.resolve();
        var batch = todo.slice(i, i + 32); i += 32;
        return embed(cfg.prov, cfg.model, batch.map(function (r) { return r.text; }), 'doc').then(function (vs) {
          vs.forEach(function (v, j) { ix.vecs[batch[j].id] = { h: batch[j].h, v: v, l: batch[j].layer }; });
          ix.dim = vs[0].length; stat.done += batch.length;
          stat.tok += batch.reduce(function (s, r) { return s + Math.ceil(r.text.length / 4); }, 0);
          paint(); return next();
        });
      }
      return next().then(function () { return saveIdx(k); });
    }).catch(function (e) { lastErr = String(e && e.message || e).slice(0, 140); })
      .then(function () { stat.ms = Date.now() - t0; indexing = false; paint(); return stat; });
  }
  var idxTimer = null;
  window.addEventListener('mem7:change', function () {
    if (!cfg.on || !cfg.autoIndex) return;
    clearTimeout(idxTimer); idxTimer = setTimeout(function () { index(false); }, 5000);
  });

  /* ── 6. Запит: підготовка вектора і гібридний recall ────────────────── */
  var qcache = {}, qorder = [];
  function qk(q) { return String(q || '').slice(0, 400).trim().toLowerCase(); }
  function prepare(q) {
    if (!cfg.on || !cfg.prov || !cfg.model) return Promise.resolve(false);
    var key = qk(q); if (!key) return Promise.resolve(false);
    if (qcache[key]) return Promise.resolve(true);
    return Promise.all([loadIdx(mkey()), timeout(embed(cfg.prov, cfg.model, [key], 'query'), 2500)]).then(function (r) {
      qcache[key] = r[1][0]; qorder.push(key); if (qorder.length > 24) delete qcache[qorder.shift()];
      return true;
    }).catch(function (e) { lastErr = String(e && e.message || e).slice(0, 140); return false; });
  }
  var origRecall = null;
  function hybrid(q, k, layers) {
    var base = origRecall ? origRecall.call(MEM7, q, (k || 8) * 3, layers) : [];
    var qv = cfg.on ? qcache[qk(q)] : null, ix = mem[mkey()];
    if (!qv || !ix || !Object.keys(ix.vecs).length) return base.slice(0, k || 8);
    var maxT = base.reduce(function (m, x) { return Math.max(m, x.score); }, 0) || 1, by = {};
    base.forEach(function (x) { by[x.id] = { x: x, t: x.score / maxT, c: 0 }; });
    allRecs().forEach(function (r) {
      if (layers && layers.indexOf(r.layer) < 0) return;
      var e = ix.vecs[r.id]; if (!e || e.h !== r.h || e.v.length !== qv.length) return;
      var c = dot(qv, e.v);
      if (by[r.id]) by[r.id].c = c;
      else if (c >= cfg.minCos) by[r.id] = { x: { layer: r.layer, id: r.id, rec: r.rec, text: r.text, score: 0 }, t: 0, c: c };
    });
    return Object.keys(by).map(function (id) {
      var o = by[id], s = cfg.alpha * o.c + (1 - cfg.alpha) * o.t;
      return { layer: o.x.layer, id: o.x.id, rec: o.x.rec, text: o.x.text, score: s, cos: +o.c.toFixed(3), via: o.t ? (o.c ? 'both' : 'tfidf') : 'vector' };
    }).filter(function (x) { return x.score > 0; }).sort(function (a, b) { return b.score - a.score; }).slice(0, k || 8);
  }
  function hook() {
    if (!window.MEM7 || MEM7.__sxemb) return !!(window.MEM7);
    origRecall = MEM7.recall; MEM7.recall = hybrid; MEM7.__sxemb = origRecall; return true;
  }

  /* ── 7. Майже-дублі для DreamLayer ──────────────────────────────────── */
  function dupes(limit) {
    var ix = mem[mkey()]; if (!ix) return [];
    var recs = allRecs().filter(function (r) { var e = ix.vecs[r.id]; return e && e.h === r.h; }).slice(0, 300), out = [];
    for (var i = 0; i < recs.length; i++) for (var j = i + 1; j < recs.length; j++) {
      var c = dot(ix.vecs[recs[i].id].v, ix.vecs[recs[j].id].v);
      if (c >= cfg.dupCos) out.push({ a: recs[i].id, b: recs[j].id, cos: +c.toFixed(3), ta: recs[i].text.slice(0, 120), tb: recs[j].text.slice(0, 120) });
    }
    return out.sort(function (x, y) { return y.cos - x.cos; }).slice(0, limit || 12);
  }

  /* ── 8. Стенд RU/UK: перед вибором моделі й розмірності ─────────────── */
  var DOCS = [
    ['d1', 'Ключі API зберігаються в секретах Cloudflare Worker, а не на сторінці.'],
    ['d2', 'Пам’ять синхронізується з Supabase, коли є мережа.'],
    ['d3', 'Користувач погано чує, тому важливі відповіді краще давати текстом.'],
    ['d4', 'Бюджет на місяць — не більше 20 доларів на токени.'],
    ['d5', 'Локальна модель працює через Ollama на домашньому ПК.'],
    ['d6', 'Встреча с бухгалтером по налогам назначена на пятницу.'],
    ['d7', 'Проект Virtual Lab пишется как PWA для телефона.'],
    ['d8', 'Кошка ест только влажный корм без курицы.'],
    ['d9', 'Резервная копия базы делается каждую ночь в три часа.'],
    ['d10', 'В Telegram-канале публикуются проверенные новости об ИИ.'],
    ['d11', 'Улюблена кава — еспресо без цукру зранку.'],
    ['d12', 'Для зв’язку з домашнім комп’ютером обрано Cloudflare Tunnel.']
  ];
  var QUERIES = [   /* навмисно інша мова або синоніми, мінімум спільних слів */
    ['где хранятся секретные токены доступа?', 'd1'], ['как память попадает в облачную базу', 'd2'],
    ['какие у меня проблемы со слухом', 'd3'], ['скільки грошей можна витрачати щомісяця', 'd4'],
    ['де крутиться нейромережа без інтернету', 'd5'], ['коли зустріч з бухгалтером', 'd6'],
    ['на якій платформі робимо застосунок', 'd7'], ['чим годувати кота', 'd8'],
    ['коли робиться бекап', 'd9'], ['откуда брать новости про нейросети', 'd10'],
    ['что я пью утром', 'd11'], ['как подключиться к домашнему компьютеру удалённо', 'd12']
  ];
  function runBench(prov, model) {
    var t0 = Date.now(), key = mkey(prov, model);
    return embed(prov, model, DOCS.map(function (d) { return d[1]; }), 'doc').then(function (dv) {
      var t1 = Date.now();
      return embed(prov, model, QUERIES.map(function (q) { return q[0]; }), 'query').then(function (qv) {
        var top1 = 0, mrr = 0, fails = [];
        QUERIES.forEach(function (q, i) {
          var rank = DOCS.map(function (d, j) { return { id: d[0], s: dot(qv[i], dv[j]) }; }).sort(function (a, b) { return b.s - a.s; });
          var pos = rank.findIndex(function (r) { return r.id === q[1]; }) + 1;
          if (pos === 1) top1++; else fails.push(q[0]);
          mrr += 1 / pos;
        });
        var r = { prov: prov, model: model, dim: dv[0].length, top1: top1 / QUERIES.length, mrr: mrr / QUERIES.length,
          ms: Math.round((Date.now() - t0) / 2), docMs: t1 - t0, fails: fails.slice(0, 4), ts: Date.now() };
        bench[key] = r; try { localStorage.setItem(KBENCH, JSON.stringify(bench)); } catch (e) {}
        return r;
      });
    }).catch(function (e) { var r = { prov: prov, model: model, err: String(e && e.message || e).slice(0, 140), ts: Date.now() }; bench[key] = r; try { localStorage.setItem(KBENCH, JSON.stringify(bench)); } catch (x) {} return r; });
  }
  /* усі провайдери з ключем × усі моделі каталогу, послідовно */
  var benchNote = '';
  function runAll() {
    var jobs = [];
    usable().forEach(function (p) {
      var ms = (CATALOG[p.id] || { models: [] }).models.slice();
      if (p.id === cfg.prov && cfg.model && ms.indexOf(cfg.model) < 0) ms.push(cfg.model);
      ms.forEach(function (m) { jobs.push([p.id, m]); });
    });
    if (!jobs.length) { benchNote = bi('Немає провайдерів з ключем у Моделях.', 'No providers with a key in Models.'); return Promise.resolve([]); }
    benchBusy = true; var i = 0;
    function next() {
      if (i >= jobs.length) { benchBusy = false; benchNote = ''; paint(); return Promise.resolve(); }
      benchNote = (i + 1) + '/' + jobs.length + ' · ' + jobs[i][0] + ' · ' + jobs[i][1]; paint();
      var j = jobs[i++]; return runBench(j[0], j[1]).then(next);
    }
    return next();
  }
  function report() {
    var rows = Object.keys(bench).map(function (k) { return bench[k]; }).sort(function (a, b) { return (b.mrr || -1) - (a.mrr || -1); });
    return 'SXEMB bench RU/UK · ' + new Date().toISOString().slice(0, 16) + '\nTF-IDF baseline top-1: ' + Math.round(tfidfBaseline() * 100) + '%\n' +
      rows.map(function (r) {
        return r.err ? r.prov + ' · ' + r.model + ' · ERR ' + r.err
          : r.prov + ' · ' + r.model + ' · dim ' + r.dim + ' · top1 ' + Math.round(r.top1 * 100) + '% · MRR ' + r.mrr.toFixed(2) + ' · ' + r.ms + 'ms' + (r.fails && r.fails.length ? ' · missed: ' + r.fails.join(' | ') : '');
      }).join('\n');
  }
  function tfidfBaseline() {   /* те саме завдання для поточного пошуку без векторів */
    function tok(s) { return String(s).toLowerCase().replace(/[^a-zа-яіїєґё0-9’' ]+/gi, ' ').split(/\s+/).filter(function (w) { return w.length > 2; }); }
    var top1 = 0;
    QUERIES.forEach(function (q) {
      var qt = tok(q[0]), best = null, bs = 0;
      DOCS.forEach(function (d) { var dt = tok(d[1]), s = qt.filter(function (w) { return dt.some(function (x) { return x.slice(0, 5) === w.slice(0, 5); }); }).length; if (s > bs) { bs = s; best = d[0]; } });
      if (best === q[1]) top1++;
    });
    return top1 / QUERIES.length;
  }

  /* ── 9. UI: блок у вкладці «Памʼять» ────────────────────────────────── */
  var css = document.createElement('style');
  css.textContent = '#sxemb{border:1px solid rgba(34,211,238,.25);border-radius:12px;padding:14px 16px;margin:16px 0;background:rgba(34,211,238,.03)}' +
    '#sxemb h4{margin:0 0 8px;font:600 11px/1.4 var(--mono,monospace);letter-spacing:.14em;color:var(--c,#22d3ee)}' +
    '#sxemb .kv{display:flex;justify-content:space-between;gap:10px;font-size:12px;padding:2px 0;color:rgba(255,255,255,.7)}#sxemb .kv b{font:500 12px var(--mono,monospace);color:#fff;text-align:right;word-break:break-all}' +
    '#sxemb select,#sxemb input[type=text]{width:100%;box-sizing:border-box;background:rgba(0,0,0,.35);color:#fff;border:1px solid rgba(255,255,255,.12);border-radius:8px;padding:7px;margin-top:4px}' +
    '#sxemb label{display:block;font-size:11px;color:rgba(255,255,255,.5);margin-top:8px}' +
    '#sxemb button{background:none;border:1px solid rgba(255,255,255,.18);color:#fff;border-radius:8px;padding:6px 10px;font-size:11px;cursor:pointer;margin:8px 6px 0 0}' +
    '#sxemb .note{font-size:11px;line-height:1.6;color:rgba(255,255,255,.42);margin-top:6px}#sxemb .err{color:#ff8a8a}' +
    '#sxemb table{width:100%;border-collapse:collapse;font:11px var(--mono,monospace);margin-top:8px}#sxemb td,#sxemb th{padding:4px 3px;border-top:1px solid rgba(255,255,255,.07);text-align:left}#sxemb th{color:rgba(255,255,255,.45);font-weight:500}';
  var benchBusy = false;
  function paint() {
    var host = $('sxemb'); if (!host) return;
    var ix = mem[mkey()], n = ix ? Object.keys(ix.vecs).length : 0, total = allRecs().length;
    var provs = usable(), cat = CATALOG[cfg.prov] || { models: [] };
    var rows = Object.keys(bench).map(function (k) { return bench[k]; }).sort(function (a, b) { return (b.mrr || -1) - (a.mrr || -1); });
    var h = '<h4>⌖ ' + bi('ВЕКТОРНА ПАМʼЯТЬ', 'VECTOR MEMORY') + '</h4>' +
      '<div class="note" style="margin-top:0">' + bi('Пошук за змістом, а не за збігом слів: «токени доступу» знайде «ключі API», рос. запит знайде укр. запис. Розмірність не фіксується — спершу стенд RU/UK.', 'Search by meaning, not shared words. Dimension is not fixed — run the RU/UK bench first.') + '</div>' +
      '<div class="kv"><span>' + bi('Стан', 'State') + '</span><b>' + (cfg.on && cfg.model ? bi('увімкнено', 'on') : bi('вимкнено · TF-IDF', 'off · TF-IDF')) + '</b></div>' +
      '<div class="kv"><span>' + bi('Модель', 'Model') + '</span><b>' + esc(cfg.prov ? cfg.prov + ' · ' + cfg.model : '—') + '</b></div>' +
      '<div class="kv"><span>' + bi('Розмірність', 'Dimension') + '</span><b>' + (ix && ix.dim ? ix.dim : '—') + '</b></div>' +
      '<div class="kv"><span>' + bi('Проіндексовано', 'Indexed') + '</span><b>' + n + ' / ' + total + (indexing ? ' · ' + stat.done + '/' + stat.todo : '') + '</b></div>' +
      (lastErr ? '<div class="note err">⚠ ' + esc(lastErr) + '</div>' : '') +
      '<label>' + bi('Провайдер (з ключем у Моделях)', 'Provider (with key in Models)') + '</label><select data-e="prov"><option value="">—</option>' +
        provs.map(function (p) { return '<option value="' + p.id + '"' + (p.id === cfg.prov ? ' selected' : '') + '>' + esc(p.name) + ((CATALOG[p.id] || {}).exp ? ' · ' + bi('експериментально', 'experimental') : '') + '</option>'; }).join('') + '</select>' +
      (provs.length ? '' : '<div class="note">' + bi('Немає провайдера з ключем. Додай OpenAI / Gemini / Mistral або запусти Ollama з bge-m3.', 'No provider with a key. Add OpenAI / Gemini / Mistral or run Ollama with bge-m3.') + '</div>') +
      '<label>' + bi('Модель ембеддингів', 'Embedding model') + '</label><input type="text" list="sxemb-ml" data-e="model" value="' + esc(cfg.model) + '" placeholder="' + esc(cat.models[0] || 'model') + '">' +
      '<datalist id="sxemb-ml">' + cat.models.map(function (m) { return '<option value="' + esc(m) + '">'; }).join('') + '</datalist>' +
      '<div><button type="button" data-ea="benchall"' + (benchBusy ? ' disabled' : '') + '>⚖ ' + bi('Стенд: усі моделі', 'Bench: all models') + '</button>' +
      '<button type="button" data-ea="bench"' + (benchBusy ? ' disabled' : '') + '>⚖ ' + bi('Лише обрана', 'Selected only') + '</button>' +
      (rows.length ? '<button type="button" data-ea="copy">⎘ ' + bi('Копіювати звіт', 'Copy report') + '</button>' : '') + '</div>' +
      (benchNote ? '<div class="note">⏳ ' + esc(benchNote) + '</div>' : '') +
      '<div>' +
      '<button type="button" data-ea="index"' + (indexing || !cfg.model ? ' disabled' : '') + '>⟳ ' + bi('Індексувати', 'Index') + '</button>' +
      '<button type="button" data-ea="toggle"' + (!n && !cfg.on ? ' disabled' : '') + '>' + (cfg.on ? bi('Вимкнути', 'Disable') : bi('Увімкнути в пошуку', 'Use in recall')) + '</button></div>' +
      '<div class="note">' + bi('Індексація: ≈', 'Indexing: ≈') + Math.ceil(allRecs().reduce(function (s, r) { return s + r.text.length; }, 0) / 4) + bi(' токенів на всю памʼять (разово), далі — лише нові записи.', ' tokens for the whole memory (once), then only new records.') + '</div>';
    if (rows.length) {
      h += '<table><tr><th>' + bi('модель', 'model') + '</th><th>dim</th><th>top-1</th><th>MRR</th><th>ms</th><th></th></tr>' +
        '<tr><td>TF-IDF (' + bi('зараз', 'now') + ')</td><td>—</td><td>' + Math.round(tfidfBaseline() * 100) + '%</td><td>—</td><td>0</td><td></td></tr>' +
        rows.map(function (r) {
          return r.err ? '<tr><td>' + esc(r.prov + ' · ' + r.model) + '</td><td colspan="5" class="err">' + esc(r.err) + '</td></tr>'
            : '<tr><td>' + esc(r.prov + ' · ' + r.model) + '</td><td>' + r.dim + '</td><td>' + Math.round(r.top1 * 100) + '%</td><td>' + r.mrr.toFixed(2) + '</td><td>' + r.ms + '</td><td><button type="button" style="margin:0" data-epick="' + esc(r.prov + '::' + r.model) + '">' + (r.prov === cfg.prov && r.model === cfg.model ? '●' : bi('обрати', 'pick')) + '</button></td></tr>';
        }).join('') + '</table>' +
        '<div class="note">' + bi('12 крос-мовних запитів (рос↔укр, синоніми). top-1 — частка, де правильний запис перший; MRR — середня 1/позиція. Обирай модель і розмірність за цим, а не за таблицею Supabase.', '12 cross-language queries. Choose model and dimension from this, not from the Supabase table.') + '</div>';
    }
    host.innerHTML = h;
  }
  function mount() {
    var p = $('view-memory'); if (!p || $('sxemb')) return;
    var box = document.createElement('div'); box.id = 'sxemb';
    var m7 = $('m7-host'); if (m7) p.insertBefore(box, m7); else p.appendChild(box);
    loadIdx(mkey()).then(paint);
  }
  function onEv(e) {
    var t = e.target; if (!t || !t.closest || !t.closest('#sxemb')) return;
    if (e.type === 'change') {
      var f = t.getAttribute('data-e'); if (!f) return;
      if (f === 'prov') { cfg.prov = t.value; cfg.model = (CATALOG[cfg.prov] || { models: [] }).models[0] || ''; cfg.on = false; }
      if (f === 'model') { cfg.model = t.value.trim(); cfg.on = false; }
      saveCfg(); loadIdx(mkey()).then(paint); return;
    }
    if (e.type !== 'click') return;
    var b = t.closest('button'); if (!b) return;
    var a = b.getAttribute('data-ea'), pk = b.getAttribute('data-epick');
    if (pk) { var x = pk.split('::'); cfg.prov = x[0]; cfg.model = x.slice(1).join('::'); cfg.on = false; saveCfg(); loadIdx(mkey()).then(paint); return; }
    if (a === 'bench') {
      if (!cfg.prov || !cfg.model) { lastErr = bi('обери провайдера і модель', 'pick provider and model'); paint(); return; }
      benchBusy = true; paint(); runBench(cfg.prov, cfg.model).then(function () { benchBusy = false; paint(); });
    }
    if (a === 'benchall') { runAll(); }
    if (a === 'copy') { try { navigator.clipboard.writeText(report()).then(function () { benchNote = bi('Звіт скопійовано', 'Report copied'); paint(); }); } catch (e) { benchNote = report(); paint(); } }
    if (a === 'index') index(false);
    if (a === 'toggle') { cfg.on = !cfg.on; saveCfg(); paint(); }
  }

  function status() {
    var ix = mem[mkey()];
    return { on: cfg.on, prov: cfg.prov, model: cfg.model, dim: ix ? ix.dim : 0, indexed: ix ? Object.keys(ix.vecs).length : 0, total: allRecs().length, err: lastErr };
  }
  function selftest() {
    var rows = [], ok = true;
    function t(n, v, d) { rows.push((v ? '✓ ' : '✗ ') + n + (d ? ' — ' + d : '')); if (!v) ok = false; }
    t('MEM7.recall перехоплено', !!(window.MEM7 && MEM7.recall === hybrid));
    var a = norm([3, 4]); t('нормування', Math.abs(dot(a, a) - 1) < 1e-6);
    t('без вектора — чистий TF-IDF', (function () { var s = cfg.on; cfg.on = false; var r = hybrid('тест', 3); cfg.on = s; return Array.isArray(r); })());
    t('IndexedDB', !!window.indexedDB);
    t('Perplexity: base64 int8 декодується', (function () { var d = decode(btoa(String.fromCharCode(1, 255, 127))); return d.length === 3 && d[1] === -1 && d[2] === 127; })());
    t('стенд: пари валідні', QUERIES.every(function (q) { return DOCS.some(function (d) { return d[0] === q[1]; }); }));
    t('sendMsg готує запит', [].some.call(document.scripts, function (x) { return x.text.indexOf('await SXEMB.prepare(text)') >= 0; }));
    console.log('[SXEMB ' + V + ']\n' + rows.join('\n'));
    return { ok: ok, rows: rows, version: V };
  }
  function off() { if (window.MEM7 && MEM7.__sxemb) { MEM7.recall = MEM7.__sxemb; delete MEM7.__sxemb; } cfg.on = false; saveCfg(); var b = $('sxemb'); if (b) b.remove(); return 'SXEMB знято: recall = TF-IDF'; }

  window.SXEMB = { V: V, cfg: cfg, embed: embed, index: index, prepare: prepare, recall: hybrid, dupes: dupes,
    bench: runBench, benchAll: runAll, report: report, benchResults: function () { return bench; }, status: status, selftest: selftest, off: off, _set: function (k, ix) { mem[k] = ix; }, _q: qcache };

  function start() {
    document.head.appendChild(css);
    document.addEventListener('change', onEv); document.addEventListener('click', onEv);
    var tries = 0, iv = setInterval(function () { if (hook() || ++tries > 40) clearInterval(iv); }, 250);
    mount(); setInterval(function () { if (!$('sxemb')) mount(); }, 3000);
    if (cfg.prov && cfg.model) loadIdx(mkey());
    console.log('[SXEMB ' + V + '] векторна памʼять · ' + (cfg.on ? cfg.prov + '/' + cfg.model : 'вимкнено') + ' · відкат: SXEMB.off()');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true }); else start();
})();
