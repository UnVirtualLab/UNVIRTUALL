
/* ═══════════════════════════════════════════════════════════════════════════
   SYNTHES MEM7 · СЛОЙ 2.0.0 «SEVEN LAYER MEMORY»
   Семислойная память + локальный поиск + экспорт/импорт JSON.

   Перенесено из ветки SINTEZ (3.7.11) и адаптировано под canon-навигацию:
     · те же ключи хранения sz:*  → данные старой сборки подхватываются как есть
     · добавлен вес записи и вытеснение по весу вместо обрезания хвоста
     · добавлен поиск по всем слоям (TF-IDF + косинус, без внешних библиотек)
     · экспорт JSON понимает три формата: synthes-memory-7L, sintez-memory-manager-v2,
       metoclab-memory (старые выгрузки импортируются без потерь)

   Монтируется в SINTEZ → ПАМ'ЯТЬ.
   Диагностика: MEM7.selftest()   Откат: MEM7.off()   API: MEM7.recall(q,k)
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.MEM7) return;

  var V = '2.0.0';
  var LSx = (window.LS && typeof LS.get === 'function') ? LS : (function () {
    var m = {};
    return {
      get: function (k) { try { return JSON.parse(m[k]); } catch (e) { return null; } },
      set: function (k, v) { try { m[k] = JSON.stringify(v); } catch (e) {} },
      persistent: function () { return false; }
    };
  })();

  var esc = window.escHtml || function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  function uid() {
    return (window.crypto && crypto.randomUUID) ? crypto.randomUUID()
      : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  }
  function uk() { return !(window.SXCanon && SXCanon.lang && SXCanon.lang() === 'en'); }
  function bi(u, e) { return uk() ? u : e; }

  /* ── 1. ОПИСАНИЕ СЛОЁВ ───────────────────────────────────────────────── */
  var LAYERS = [
    { id: 'working', label: 'Working', sub: ['Робочий контекст сесії', 'Session working context'],
      icon: '◎', col: '#22d3ee', max: 20, key: 'sz:w:v1', ttlDays: 3,
      fields: [{ id: 'text', lbl: ['Контекст / думка', 'Context / thought'], type: 'text' }] },

    { id: 'episodic', label: 'Episodic', sub: ['Події та досвід', 'Events and experience'],
      icon: '◷', col: '#a855f7', max: 200, key: 'sz:e:v1', ttlDays: 0,
      fields: [{ id: 'event', lbl: ['Подія', 'Event'], type: 'text' },
               { id: 'detail', lbl: ['Деталі', 'Detail'], type: 'textarea' },
               { id: 'tags', lbl: ['Теги', 'Tags'], type: 'text' }] },

    { id: 'semantic', label: 'Semantic', sub: ['Знання та факти', 'Knowledge and facts'],
      icon: '◈', col: '#00ff88', max: 400, key: 'sz:s:v1', ttlDays: 0,
      fields: [{ id: 'fact', lbl: ['Факт / знання', 'Fact / knowledge'], type: 'text' },
               { id: 'cat', lbl: ['Категорія', 'Category'], type: 'text' }] },

    { id: 'procedural', label: 'Procedural', sub: ['Навички та процедури', 'Skills and procedures'],
      icon: '⚙', col: '#ffb300', max: 100, key: 'sz:p:v1', ttlDays: 0,
      fields: [{ id: 'name', lbl: ['Назва навички', 'Skill name'], type: 'text' },
               { id: 'steps', lbl: ['Кроки / алгоритм', 'Steps / algorithm'], type: 'textarea' },
               { id: 'tags', lbl: ['Теги', 'Tags'], type: 'text' }] },

    { id: 'preference', label: 'Preference', sub: ['Уподобання та патерни', 'Preferences and patterns'],
      icon: '❤', col: '#ff9dca', max: 150, key: 'sz:pf:v1', ttlDays: 0,
      fields: [{ id: 'k', lbl: ['Уподобання', 'Preference'], type: 'text' },
               { id: 'v', lbl: ['Значення', 'Value'], type: 'text' },
               { id: 'cat', lbl: ['Категорія', 'Category'], type: 'text' }] },

    { id: 'project', label: 'Project', sub: ['Проєкти та цілі', 'Projects and goals'],
      icon: '◌', col: '#ff6b4a', max: 60, key: 'sz:pr:v1', ttlDays: 0,
      fields: [{ id: 'name', lbl: ['Проєкт', 'Project'], type: 'text' },
               { id: 'status', lbl: ['Статус', 'Status'], type: 'select', opts: ['active', 'hold', 'done', 'idea'] },
               { id: 'notes', lbl: ['Нотатки', 'Notes'], type: 'textarea' }] },

    { id: 'entity', label: 'Entity', sub: ['Сутності та зв\'язки', 'Entities and links'],
      icon: '◉', col: '#29e8d5', max: 120, key: 'sz:en:v1', ttlDays: 0,
      fields: [{ id: 'name', lbl: ['Ім\'я / назва', 'Name'], type: 'text' },
               { id: 'type', lbl: ['Тип', 'Type'], type: 'text' },
               { id: 'info', lbl: ['Інформація', 'Info'], type: 'textarea' }] }
  ];
  var BY_ID = {};
  LAYERS.forEach(function (l) { BY_ID[l.id] = l; });

  /* ── 2. ХРАНИЛИЩЕ ────────────────────────────────────────────────────── */
  function read(lid) {
    var l = BY_ID[lid]; if (!l) return [];
    var v = LSx.get(l.key);
    return Array.isArray(v) ? v : [];
  }
  function write(lid, arr) {
    var l = BY_ID[lid]; if (!l) return;
    LSx.set(l.key, arr);
    INDEX.dirty = true;
    fire('mem7:change', { layer: lid, n: arr.length });
  }
  function fire(name, detail) {
    try { window.dispatchEvent(new CustomEvent(name, { detail: detail })); } catch (e) {}
  }

  /* текст записи — для поиска и вывода */
  function text(lid, rec) {
    var l = BY_ID[lid]; if (!l) return '';
    return l.fields.map(function (f) { return rec[f.id] || ''; }).filter(Boolean).join(' · ');
  }

  /* вес записи: источник × свежесть × обращения × ручное закрепление.
     0.0.9-patch3: источник — часть веса. Раньше src не учитывался: свежее эхо диалога (вес ≈1) побеждало
     факт человека двухмесячной давности (≈0.3) и вытесняло его из слоя. Приор больше максимума свежести (1),
     поэтому класс источника решает, кто уходит первым; внутри класса — свежесть и обращения. */
  var SRC_PRIOR = { user: 2, manual: 2, ui: 2, explicit: 2,
                    dict: 1, import: 1, 'legacy-memory': 1, dream: 1, vlab: 1, corelaw: 1,
                    plan: 0.5, chat: 0.5, selftest: 0, echo: 0 };
  function srcPrior(rec) {
    var p = SRC_PRIOR[rec && rec.src];
    return typeof p === 'number' ? p : 1;            /* неизвестный источник — средний класс */
  }
  function weight(lid, rec) {
    var l = BY_ID[lid];
    var ageDays = (Date.now() - (rec.ts || 0)) / 86400000;
    var halfLife = l.ttlDays > 0 ? l.ttlDays : 45;
    var fresh = Math.pow(0.5, ageDays / halfLife);
    var hits = Math.log(1 + (rec.hits || 0)) / Math.log(10);
    return (rec.pin ? 1000 : 0) + srcPrior(rec) + fresh * 1.0 + hits * 0.6 + (rec.w || 0) * 0.4;
  }

  function add(lid, rec, opts) {
    var l = BY_ID[lid];
    if (!l) throw new Error('MEM7: нет слоя ' + lid);
    var body = {};
    l.fields.forEach(function (f) { body[f.id] = String(rec[f.id] == null ? '' : rec[f.id]).trim(); });
    if (!text(lid, body).trim()) return null;

    var arr = read(lid);
    /* дедупликация: та же нормализованная строка внутри слоя */
    var norm = text(lid, body).toLowerCase().replace(/\s+/g, ' ');
    var dup = arr.filter(function (x) {
      return text(lid, x).toLowerCase().replace(/\s+/g, ' ') === norm;
    })[0];
    if (dup) {
      dup.ts = Date.now(); dup.hits = (dup.hits || 0) + 1;
      write(lid, arr); return dup;
    }

    var item = Object.assign({}, body, {
      id: rec.id || uid(), ts: rec.ts || Date.now(), hits: 0, w: 0,
      pin: !!rec.pin, src: (opts && opts.src) || rec.src || 'manual'
    });
    arr.unshift(item);
    evict(lid, arr);
    write(lid, arr);
    return item;
  }

  /* вытеснение по весу: слабейшая запись уходит первой, закреплённые не трогаем */
  function evict(lid, arr) {
    var l = BY_ID[lid];
    if (arr.length <= l.max) return;
    arr.sort(function (a, b) { return weight(lid, b) - weight(lid, a); });
    arr.length = l.max;
    arr.sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
  }

  function del(lid, id) {
    var arr = read(lid).filter(function (x) { return x.id !== id; });
    write(lid, arr);
  }
  function pin(lid, id) {
    var arr = read(lid);
    arr.forEach(function (x) { if (x.id === id) x.pin = !x.pin; });
    write(lid, arr);
  }
  function clear(lid) { write(lid, []); }
  /* 0.0.9-patch3: правка записей на месте (read → fn(arr) → write); индекс и событие обновляются.
     fn мутирует массив и возвращает число изменённых записей; 0 — запись не делаем. */
  function update(lid, fn) {
    if (!BY_ID[lid] || typeof fn !== 'function') return 0;
    var arr = read(lid), n = fn(arr) || 0;
    if (n) write(lid, arr);
    return n;
  }

  function stats() {
    var out = { total: 0, layers: {}, bytes: 0 };
    LAYERS.forEach(function (l) {
      var a = read(l.id);
      out.layers[l.id] = { n: a.length, max: l.max, pct: Math.round(a.length / l.max * 100) };
      out.total += a.length;
      try { out.bytes += JSON.stringify(a).length; } catch (e) {}
    });
    return out;
  }

  /* ── 3. ПОИСК: TF-IDF + косинус, без внешних библиотек ────────────────── */
  var INDEX = { dirty: true, docs: [], df: Object.create(null), n: 0 };   /* patch3: без прототипа — слово «constructor» не ломает счёт */

  /* 0.0.9-patch3: стоп-слова (ru/uk/en): без них «как», «что», «для» дают ложное сходство */
  var STOP = Object.create(null);
  'about all also and any are been being both but can could did does done each explain few for from get got has have help here how into its just like make many more most much not only other our out over own please same should show some such tell than that the their them then there these they this those under very was were what when where which who why will with would write you your або був буде будет будь була були було бути был была были было быть вам вас ваш ваши ваші вже вона вони воно вот все всё где даже де детальніше для допоможи дуже его ему если есть еще ещё зараз зроби или його йому как какая какие какой когда коли кто куда куди ласка мене меня мені мне може может можеш можешь можна можно мои мой моя мої мій навіть надо нам напиши нас наш наши наші нее ней нет неё ним них ні объясни она они оно ось очень подробнее подскажи пожалуйста покажи помоги потом потім почему поясни при про підкажи расскажи розкажи свой свій сделай себе себя сейчас скажи так также також там тебе тебя тобі того тоже только тому треба тут тільки уже хочу хто це цей ця ці чем чим чому что чтобы ще що щоб эта эти это этот як яка який якщо які їй'.split(' ').forEach(function (w) { STOP[w] = 1; });
  /* усечение основы до 5 букв: «проект / проекта / проектом», «памяти / памятью», «project / projects».
     Токены с цифрами (id, версии, метки времени) не трогаем. Грубо, но без словарей и сети. */
  function stem(w) { return (w.length > 5 && !/\d/.test(w)) ? w.slice(0, 5) : w; }
  function tokens(s) {
    return String(s || '').toLowerCase().replace(/ё/g, 'е')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .split(' ')
      .filter(function (w) { return w.length > 2 && !STOP[w]; }).map(stem);
  }

  function build() {
    INDEX.docs = []; INDEX.df = Object.create(null); INDEX.n = 0;
    LAYERS.forEach(function (l) {
      read(l.id).forEach(function (rec) {
        var t = tokens(text(l.id, rec));
        if (!t.length) return;
        var tf = Object.create(null);
        t.forEach(function (w) { tf[w] = (tf[w] || 0) + 1; });
        Object.keys(tf).forEach(function (w) { INDEX.df[w] = (INDEX.df[w] || 0) + 1; });
        INDEX.docs.push({ layer: l.id, id: rec.id, tf: tf, len: t.length, rec: rec });
        INDEX.n++;
      });
    });
    INDEX.dirty = false;
    return INDEX.n;
  }

  function vec(tf, len) {
    var v = Object.create(null), norm = 0;
    Object.keys(tf).forEach(function (w) {
      var idf = Math.log(1 + INDEX.n / (1 + (INDEX.df[w] || 0)));
      var x = (tf[w] / len) * idf;
      v[w] = x; norm += x * x;
    });
    norm = Math.sqrt(norm) || 1;
    Object.keys(v).forEach(function (w) { v[w] /= norm; });
    return v;
  }

  function recall(query, k, layerFilter) {
    if (INDEX.dirty) build();
    var qt = tokens(query);
    if (!qt.length) return [];
    var qtf = Object.create(null);
    qt.forEach(function (w) { qtf[w] = (qtf[w] || 0) + 1; });
    var qv = vec(qtf, qt.length);

    var out = INDEX.docs.map(function (d) {
      if (layerFilter && layerFilter.indexOf(d.layer) < 0) return null;
      var dv = vec(d.tf, d.len), s = 0;
      Object.keys(qv).forEach(function (w) { if (dv[w]) s += qv[w] * dv[w]; });
      if (s <= 0) return null;
      /* свежесть и закреплённость подмешиваются к релевантности */
      return { layer: d.layer, id: d.id, score: s * (1 + 0.25 * weight(d.layer, d.rec) / 2), sim: s, rec: d.rec,
               text: text(d.layer, d.rec) };
    }).filter(Boolean).sort(function (a, b) { return b.score - a.score; }).slice(0, k || 8);

    /* обращение к записи повышает её вес */
    out.forEach(function (r) {
      var arr = read(r.layer);
      arr.forEach(function (x) { if (x.id === r.id) x.hits = (x.hits || 0) + 1; });
      LSx.set(BY_ID[r.layer].key, arr);
    });
    return out;
  }

  /* компактный контекст для подмешивания в prompt */
  function context(query, budget) {
    var hits = recall(query, 10);
    var lines = [], used = 0, cap = budget || 900;
    for (var i = 0; i < hits.length; i++) {
      var line = '[' + hits[i].layer + '] ' + hits[i].text;
      if (used + line.length > cap) break;
      lines.push(line); used += line.length;
    }
    return lines.join('\n');
  }

  /* ── 4. ЭКСПОРТ / ИМПОРТ JSON ────────────────────────────────────────── */
  var SCHEMA = 'synthes-memory-7L';

  function toJSON() {
    var layers = {};
    LAYERS.forEach(function (l) { layers[l.id] = read(l.id); });
    return {
      schema: SCHEMA,
      version: V,
      product: 'SYNTHES ONE',
      exportedAt: new Date().toISOString(),
      device: (function () { try { return navigator.userAgent.slice(0, 120); } catch (e) { return ''; } })(),
      stats: stats(),
      layers: layers
    };
  }

  function exportJSON(name) {
    var payload = toJSON();
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name || ('SYNTHES_MEMORY_' + new Date().toISOString().slice(0, 10) + '.json');
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    return payload.stats.total;
  }

  /* импорт понимает три формата выгрузок */
  function fromJSON(payload, mode) {
    if (!payload || typeof payload !== 'object') throw new Error('пустой JSON');
    var merged = { added: 0, skipped: 0, format: '' };
    var replace = mode === 'replace';

    /* формат 1 — родной семислойный */
    if (payload.layers && typeof payload.layers === 'object') {
      merged.format = payload.schema || SCHEMA;
      LAYERS.forEach(function (l) {
        var incoming = payload.layers[l.id];
        if (!Array.isArray(incoming)) return;
        if (replace) { write(l.id, []); }
        var have = {};
        read(l.id).forEach(function (x) { have[x.id] = 1; });
        incoming.forEach(function (rec) {
          if (!replace && have[rec.id]) { merged.skipped++; return; }
          var r = add(l.id, rec, { src: 'import' });
          if (r) merged.added++; else merged.skipped++;
        });
      });
      return merged;
    }

    /* формат 2 — sintez-memory-manager-v2 (facts / preferences / episodes) */
    if (payload.facts || payload.preferences || payload.episodes) {
      merged.format = payload.schema || 'sintez-memory-manager-v2';
      (payload.facts || []).forEach(function (f) {
        var r = add('semantic', { fact: f.text || f.fact || f.value || '', cat: f.category || f.cat || 'import' },
                    { src: 'import:v2' });
        if (r) merged.added++; else merged.skipped++;
      });
      var prefs = payload.preferences || {};
      Object.keys(prefs).forEach(function (k) {
        var v = prefs[k];
        var r = add('preference', { k: k, v: (typeof v === 'object' ? JSON.stringify(v) : String(v)), cat: 'import' },
                    { src: 'import:v2' });
        if (r) merged.added++; else merged.skipped++;
      });
      (payload.episodes || []).forEach(function (e) {
        var r = add('episodic', { event: e.title || e.summary || e.event || 'episode',
                                  detail: e.text || e.detail || e.summary || '',
                                  tags: (e.tags || []).join ? (e.tags || []).join(' ') : String(e.tags || '') },
                    { src: 'import:v2' });
        if (r) merged.added++; else merged.skipped++;
      });
      return merged;
    }

    /* формат 3 — metoclab-memory (state: facts[] + prefs{}) */
    if (payload.state || payload.items) {
      merged.format = 'metoclab-memory';
      var list = payload.items || (payload.state && payload.state.facts) || [];
      list.forEach(function (f) {
        var r = add('semantic', { fact: (typeof f === 'string' ? f : (f.text || f.fact || '')), cat: 'import' },
                    { src: 'import:legacy' });
        if (r) merged.added++; else merged.skipped++;
      });
      return merged;
    }

    throw new Error('формат не распознан');
  }

  function importFile(file, mode) {
    return new Promise(function (resolve, reject) {
      if (!file) return reject(new Error('файл не выбран'));
      var fr = new FileReader();
      fr.onerror = function () { reject(new Error('файл не прочитан')); };
      fr.onload = function () {
        try {
          var res = fromJSON(JSON.parse(String(fr.result)), mode);
          INDEX.dirty = true;
          resolve(res);
        } catch (e) { reject(e); }
      };
      fr.readAsText(file);
    });
  }

  /* SQL-схема для Supabase: слои + место под pgvector */
  /* FIX 2.2.1: схема совпадает с тем, что пишет SBSYNC 1.1 (SB1): колонки device_id/ls_id/fields,
     уникальный ключ (user_id, device_id, layer, ls_id) для on_conflict и RLS по auth.uid().
     Прежняя схема (tenant_id/body/text_repr) с SBSYNC не работала: каждый запрос давал ошибку. */
  function sqlSchema() {
    var layers = "'" + LAYERS.map(function (l) { return l.id; }).join("','") + "'";
    return [
      '-- SYNTHES · MEM7 ' + V + ' · схема синхронизации SBSYNC 1.1 (SB1)',
      '-- Применять в проекте Supabase, куда смотрит SBSYNC. Записи видит и пишет только владелец (RLS).',
      'create table if not exists public.mem7_records (',
      '  id          uuid primary key default gen_random_uuid(),',
      '  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,',
      '  device_id   text not null,',
      '  layer       text not null check (layer in (' + layers + ')),',
      '  ls_id       text not null,',
      "  fields      jsonb not null default '{}'::jsonb,",
      '  weight      double precision not null default 1,',
      '  pinned      boolean not null default false,',
      '  ls_updated  timestamptz not null default now(),',
      '  synced_at   timestamptz not null default now(),',
      '  deleted_at  timestamptz,',
      '  constraint mem7_records_owner_key unique (user_id, device_id, layer, ls_id)',
      ');',
      'create index if not exists mem7_records_user_synced_idx on public.mem7_records (user_id, synced_at);',
      'create index if not exists mem7_records_user_device_idx on public.mem7_records (user_id, device_id, ls_updated);',
      'alter table public.mem7_records enable row level security;',
      'drop policy if exists mem7_records_own on public.mem7_records;',
      'create policy mem7_records_own on public.mem7_records for all to authenticated',
      '  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));',
      '',
      'create table if not exists public.mem7_devices (',
      '  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,',
      '  device_id   text not null,',
      '  label       text,',
      '  platform    text,',
      '  user_agent  text,',
      '  last_seen   timestamptz not null default now(),',
      '  primary key (user_id, device_id)',
      ');',
      'alter table public.mem7_devices enable row level security;',
      'drop policy if exists mem7_devices_own on public.mem7_devices;',
      'create policy mem7_devices_own on public.mem7_devices for all to authenticated',
      '  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));'
    ].join('\n');
  }

  function exportSQL() {
    var blob = new Blob([sqlSchema()], { type: 'text/plain;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'SYNTHES_MEM7_' + V.replace(/\./g, '_') + '.sql';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }

  /* ── 5. UI ───────────────────────────────────────────────────────────── */
  var CSS = [
    '.m7{margin-top:18px;font-family:var(--body,sans-serif)}',
    '.m7-tabs{display:flex;gap:6px;overflow-x:auto;padding-bottom:8px;-webkit-overflow-scrolling:touch}',
    '.m7-tab{flex:0 0 auto;font-family:var(--mono,monospace);font-size:10px;letter-spacing:1.1px;',
    '  padding:8px 11px;min-height:38px;border-radius:9px;border:1px solid rgba(255,255,255,.12);',
    '  background:transparent;color:rgba(255,255,255,.62);cursor:pointer}',
    '.m7-tab[aria-selected="true"]{color:#04070d;font-weight:700}',
    '.m7-kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:7px;margin:12px 0}',
    '.m7-kpi{border:1px solid rgba(255,255,255,.1);border-radius:10px;padding:9px 8px;text-align:center}',
    '.m7-kpi b{display:block;font-family:var(--orb,sans-serif);font-size:16px;line-height:1.1}',
    '.m7-kpi span{font-family:var(--mono,monospace);font-size:8px;letter-spacing:1.1px;color:rgba(255,255,255,.4)}',
    '.m7-form{display:grid;gap:8px;margin:12px 0}',
    '.m7-form label{font-family:var(--mono,monospace);font-size:9px;letter-spacing:1.2px;color:rgba(255,255,255,.42)}',
    '.m7-row{display:flex;gap:7px;flex-wrap:wrap;align-items:center}',
    '.m7-btn{font-family:var(--mono,monospace);font-size:10px;letter-spacing:1px;padding:9px 12px;',
    '  min-height:40px;border-radius:9px;border:1px solid rgba(34,211,238,.28);background:transparent;',
    '  color:rgba(255,255,255,.78);cursor:pointer}',
    '.m7-btn:hover{border-color:rgba(34,211,238,.6)}',
    '.m7-btn.warn{border-color:rgba(255,68,68,.35)}',
    '.m7-item{border-left:2px solid;padding:9px 11px;margin-bottom:7px;border-radius:0 9px 9px 0;',
    '  background:rgba(255,255,255,.024);font-size:12px;line-height:1.55}',
    '.m7-item .m7-meta{font-family:var(--mono,monospace);font-size:9px;color:rgba(255,255,255,.32);',
    '  margin-top:5px;display:flex;gap:9px;flex-wrap:wrap;align-items:center}',
    '.m7-x{background:none;border:0;color:rgba(255,255,255,.3);font-size:14px;padding:3px 6px;cursor:pointer}',
    '.m7-x:hover{color:#ff7a7a}',
    '.m7-bar{height:3px;border-radius:2px;background:rgba(255,255,255,.07);overflow:hidden;margin-top:6px}',
    '.m7-bar i{display:block;height:100%}',
    '.m7-note{font-size:11px;line-height:1.6;color:rgba(255,255,255,.4);margin:8px 0}',
    '.m7-empty{font-size:12px;color:rgba(255,255,255,.35);padding:16px 0;text-align:center}',
    '.m7-hit{font-size:12px;padding:7px 0;border-bottom:1px solid rgba(255,255,255,.05)}',
    '.m7-hit b{font-family:var(--mono,monospace);font-size:9px;letter-spacing:1px}',
    '@media(max-width:520px){.m7-kpis{grid-template-columns:repeat(2,1fr)}}'
  ].join('');

  var cur = 'working', host = null, q = '';

  function css() {
    if (document.getElementById('m7-css')) return;
    var s = document.createElement('style');
    s.id = 'm7-css'; s.textContent = CSS;
    document.head.appendChild(s);
  }

  function mount() {
    var panel = document.getElementById('view-memory') ||
                document.querySelector('[data-view="memory"]');
    if (!panel) return null;
    if (host && panel.contains(host)) return host;
    host = document.createElement('div');
    host.className = 'm7'; host.id = 'm7-host';
    panel.appendChild(host);
    return host;
  }

  function render() {
    css();
    var h = mount(); if (!h) return;
    var st = stats(), l = BY_ID[cur];

    h.innerHTML =
      '<div class="m7-tabs" role="tablist">' + LAYERS.map(function (x) {
        var on = x.id === cur;
        return '<button class="m7-tab" role="tab" aria-selected="' + on + '" data-m7="tab" data-v="' + x.id + '"' +
               (on ? ' style="background:' + x.col + ';border-color:' + x.col + '"' : '') + '>' +
               x.icon + ' ' + x.label.toUpperCase() + ' ' + st.layers[x.id].n + '</button>';
      }).join('') + '</div>' +

      '<div class="m7-kpis">' +
        kpi(String(st.total), bi('ЗАПИСІВ', 'RECORDS'), '#22d3ee') +
        kpi(String(LAYERS.length), bi('ШАРІВ', 'LAYERS'), '#a855f7') +
        kpi(Math.round(st.bytes / 1024) + 'K', bi('ОБСЯГ', 'SIZE'), '#00ff88') +
        kpi(LSx.persistent() ? 'DISK' : 'RAM', bi('СХОВИЩЕ', 'STORAGE'), LSx.persistent() ? '#00ff88' : '#ffb300') +
      '</div>' +

      '<div class="m7-row">' +
        '<input class="inp" id="m7-q" placeholder="' + bi('Пошук по всіх шарах', 'Search all layers') + '" value="' + esc(q) + '" style="flex:1;min-width:150px">' +
        '<button class="m7-btn" data-m7="search">' + bi('ЗНАЙТИ', 'SEARCH') + '</button>' +
      '</div>' +
      '<div id="m7-hits"></div>' +

      '<div class="m7-note">' + esc(uk() ? l.sub[0] : l.sub[1]) + ' · ' +
        bi('ліміт', 'limit') + ' ' + l.max + ' · ' +
        bi('витіснення за вагою: свіжість, звернення, закріплення', 'eviction by weight: freshness, hits, pin') +
      '</div>' +
      '<div class="m7-bar"><i style="width:' + Math.min(100, st.layers[cur].pct) + '%;background:' + l.col + '"></i></div>' +

      '<div class="m7-form">' + l.fields.map(function (f) {
        var id = 'm7-f-' + f.id;
        var lbl = '<label for="' + id + '">' + esc(uk() ? f.lbl[0] : f.lbl[1]) + '</label>';
        if (f.type === 'textarea') return lbl + '<textarea class="inp" id="' + id + '" rows="3"></textarea>';
        if (f.type === 'select') return lbl + '<select class="inp" id="' + id + '">' +
          f.opts.map(function (o) { return '<option value="' + o + '">' + o + '</option>'; }).join('') + '</select>';
        return lbl + '<input class="inp" id="' + id + '">';
      }).join('') + '</div>' +

      '<div class="m7-row">' +
        '<button class="m7-btn" data-m7="add" style="border-color:' + l.col + '">' + bi('ЗАПАМʼЯТАТИ', 'REMEMBER') + '</button>' +
        '<button class="m7-btn" data-m7="export">⭳ ' + bi('ЕКСПОРТ JSON', 'EXPORT JSON') + '</button>' +
        '<label class="m7-btn" style="cursor:pointer">⭱ ' + bi('ІМПОРТ', 'IMPORT') +
          '<input type="file" id="m7-file" accept=".json,application/json" hidden></label>' +
        '<button class="m7-btn" data-m7="sql">▣ SQL</button>' +
        '<button class="m7-btn warn" data-m7="clear">' + bi('ОЧИСТИТИ ШАР', 'CLEAR LAYER') + '</button>' +
      '</div>' +
      '<div class="m7-note" id="m7-status"></div>' +

      '<div id="m7-list" style="margin-top:12px">' + list() + '</div>';
  }

  function kpi(v, l, c) {
    return '<div class="m7-kpi"><b style="color:' + c + '">' + esc(v) + '</b><span>' + esc(l) + '</span></div>';
  }

  function list() {
    var l = BY_ID[cur], arr = read(cur);
    if (!arr.length) return '<div class="m7-empty">' + bi('Шар порожній. Перший запис створюється формою вище.',
                                                          'Layer is empty. Use the form above to add the first record.') + '</div>';
    return arr.slice().sort(function (a, b) { return weight(cur, b) - weight(cur, a); }).map(function (r) {
      return '<div class="m7-item" style="border-color:' + l.col + '">' +
        esc(text(cur, r)) +
        '<div class="m7-meta">' +
          '<span>' + new Date(r.ts).toLocaleString(uk() ? 'uk-UA' : 'en-US') + '</span>' +
          '<span>' + bi('звернень', 'hits') + ': ' + (r.hits || 0) + '</span>' +
          '<span>' + esc(r.src || 'manual') + '</span>' +
          '<button class="m7-x" data-m7="pin" data-id="' + esc(r.id) + '" title="pin">' + (r.pin ? '★' : '☆') + '</button>' +
          '<button class="m7-x" data-m7="del" data-id="' + esc(r.id) + '" title="delete">×</button>' +
        '</div></div>';
    }).join('');
  }

  function status(msg, bad) {
    var el = document.getElementById('m7-status');
    if (!el) return;
    el.textContent = (bad ? '⚠ ' : '✓ ') + msg;
    el.style.color = bad ? '#ff7a7a' : '#00ff88';
    clearTimeout(status._t);
    status._t = setTimeout(function () { el.textContent = ''; }, 5000);
  }

  function renderHits() {
    var box = document.getElementById('m7-hits');
    if (!box) return;
    if (!q.trim()) { box.innerHTML = ''; return; }
    var hits = recall(q, 8);
    if (!hits.length) {
      box.innerHTML = '<div class="m7-empty">' + bi('Нічого не знайдено.', 'Nothing found.') + '</div>';
      return;
    }
    box.innerHTML = hits.map(function (x) {
      return '<div class="m7-hit"><b style="color:' + BY_ID[x.layer].col + '">' +
        BY_ID[x.layer].label.toUpperCase() + '</b> · ' + esc(x.text) +
        ' <span style="color:rgba(255,255,255,.25);font-size:10px">' + x.score.toFixed(3) + '</span></div>';
    }).join('');
  }

  /* ── обработчики ─────────────────────────────────────────────────────── */
  function onClick(e) {
    var b = e.target && e.target.closest ? e.target.closest('[data-m7]') : null;
    if (!b) return;
    var k = b.dataset.m7;

    if (k === 'tab') { cur = b.dataset.v; render(); return; }
    if (k === 'del') { del(cur, b.dataset.id); render(); return; }
    if (k === 'pin') { pin(cur, b.dataset.id); render(); return; }
    if (k === 'search') {
      var f = document.getElementById('m7-q');
      q = f ? f.value : ''; renderHits(); return;
    }
    if (k === 'add') {
      var l = BY_ID[cur], rec = {};
      l.fields.forEach(function (f) {
        var el = document.getElementById('m7-f-' + f.id);
        rec[f.id] = el ? el.value : '';
      });
      var r = add(cur, rec, { src: 'ui' });
      if (!r) { status(bi('Порожній запис не зберігається.', 'Empty record is not stored.'), true); return; }
      render(); status(bi('Записано у шар ', 'Stored in layer ') + l.label + '.');
      return;
    }
    if (k === 'export') {
      var n = exportJSON();
      status(bi('Вивантажено записів: ', 'Exported records: ') + n);
      return;
    }
    if (k === 'sql') { exportSQL(); status(bi('SQL-схема вивантажена.', 'SQL schema downloaded.')); return; }
    if (k === 'clear') {
      var name = BY_ID[cur].label;
      if (!window.confirm(bi('Очистити шар ' + name + '? Дію не можна скасувати.',
                             'Clear layer ' + name + '? This cannot be undone.'))) return;
      var __lay = cur;   /* 0.0.6: незворотне — спершу графічний ключ оператора */
      (window.SXG ? SXG(bi('очистити шар памʼяті ' + name, 'clear memory layer ' + name)) : Promise.resolve(true)).then(function (ok) {
        if (!ok) { status(bi('Скасовано: потрібен графічний ключ.', 'Cancelled: the pattern key is required.')); return; }
        clear(__lay); render(); status(bi('Шар очищено: ', 'Layer cleared: ') + name);
      });
      return;
    }
  }

  function onChange(e) {
    var t = e.target;
    if (!t || t.id !== 'm7-file') return;
    var f = t.files && t.files[0];
    if (!f) return;
    importFile(f, 'merge').then(function (res) {
      render();
      status(bi('Імпортовано: ', 'Imported: ') + res.added + ' · ' +
             bi('пропущено: ', 'skipped: ') + res.skipped + ' · ' + res.format);
    }).catch(function (err) {
      status(bi('Помилка імпорту: ', 'Import failed: ') + (err && err.message), true);
    });
  }

  function onInput(e) {
    if (!e.target || e.target.id !== 'm7-q') return;
    q = e.target.value;
    clearTimeout(onInput._t);
    onInput._t = setTimeout(renderHits, 280);
  }

  /* перерисовка при открытии вкладки */
  var obs = null;
  function start() {
    css();
    document.addEventListener('click', onClick, true);
    document.addEventListener('change', onChange, true);
    document.addEventListener('input', onInput, true);
    var panel = document.getElementById('view-memory') || document.querySelector('[data-view="memory"]');
    if (panel && window.MutationObserver) {
      obs = new MutationObserver(function (recs) {
        for (var i = 0; i < recs.length; i++) {
          if (recs[i].attributeName === 'hidden' && !panel.hidden) { render(); return; }
        }
      });
      obs.observe(panel, { attributes: true, attributeFilter: ['hidden'] });
    }
    if (panel && !panel.hidden) render();
    build();
    console.log('%c[MEM7 ' + V + '] ok · записей: ' + stats().total, 'color:#00ff88');
  }

  function off() {
    document.removeEventListener('click', onClick, true);
    document.removeEventListener('change', onChange, true);
    document.removeEventListener('input', onInput, true);
    if (obs) obs.disconnect();
    if (host && host.parentNode) host.parentNode.removeChild(host);
    var s = document.getElementById('m7-css'); if (s) s.remove();
    delete window.MEM7;
    console.log('[MEM7] выключен');
  }

  function selftest() {
    var rows = [], ok = true;
    function t(n, c, note) { rows.push({ test: n, ok: !!c, note: note || '' }); if (!c) ok = false; }

    t('семь слоёв', LAYERS.length === 7, LAYERS.map(function (l) { return l.id; }).join(','));
    t('ключи старой сборки', LAYERS.every(function (l) { return /^sz:/.test(l.key); }), 'sz:*');

    /* круговой тест: запись → поиск → экспорт → импорт → удаление */
    var probe = '__mem7_probe_' + Date.now();
    var rec = add('semantic', { fact: probe + ' токен проверки индекса', cat: 'selftest' }, { src: 'selftest' });
    t('запись создана', !!rec, rec ? rec.id : '');
    INDEX.dirty = true;
    var found = recall(probe, 5);
    t('поиск находит запись', found.some(function (x) { return x.id === (rec || {}).id; }), 'найдено: ' + found.length);

    var snap = toJSON();
    t('экспорт формирует схему', snap.schema === SCHEMA && !!snap.layers.semantic, snap.schema);
    var round = JSON.parse(JSON.stringify(snap));
    var imp = fromJSON(round, 'merge');
    t('импорт своего формата', imp.skipped >= 1, 'добавлено ' + imp.added + ', пропущено ' + imp.skipped);

    var legacy = fromJSON({ schema: 'sintez-memory-manager-v2', facts: [{ text: probe + ' legacy факт' }],
                            preferences: { 'формат': 'кратко' }, episodes: [] }, 'merge');
    t('импорт формата 3.7.11', legacy.added >= 1, 'добавлено ' + legacy.added);

    if (rec) del('semantic', rec.id);
    read('semantic').filter(function (x) { return String(x.fact || '').indexOf(probe) >= 0; })
      .forEach(function (x) { del('semantic', x.id); });
    read('preference').filter(function (x) { return x.cat === 'import'; })
      .forEach(function (x) { if (x.k === 'формат') del('preference', x.id); });
    t('уборка после теста', !read('semantic').some(function (x) { return String(x.fact || '').indexOf(probe) >= 0; }));

    t('SQL-схема', sqlSchema().indexOf('mem7_records') > 0);
    try { render(); } catch (e) {}
    t('панель смонтирована', !!document.getElementById('m7-host') ||
      !document.querySelector('[data-view="memory"]'), 'вкладка памяти');

    if (console.table) console.table(rows);
    return { ok: ok, rows: rows, version: V, stats: stats() };
  }

  window.MEM7 = {
    V: V, LAYERS: LAYERS, add: add, del: del, pin: pin, clear: clear, read: read, update: update, weight: weight, SRC_PRIOR: SRC_PRIOR,
    recall: recall, context: context, stats: stats, build: build,
    toJSON: toJSON, fromJSON: fromJSON, exportJSON: exportJSON, importFile: importFile,
    sqlSchema: sqlSchema, exportSQL: exportSQL,
    render: render, start: start, off: off, selftest: selftest
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();

