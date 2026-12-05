
/* ═══════════════════════════════════════════════════════════════════════════
   SYNTHES ONE · SUPABASE SYNC v1.0.0
   Синхронизация семислойной памяти (MEM7) между устройствами через Supabase.

   Принципы:
     • localStorage → источник правды на устройстве (оффлайн работает всегда)
     • Supabase → облачное зеркало, синхронизация при наличии сети
     • Конфликты: побеждает запись с бо́льшим ls_updated (last-write-wins)
     • Tombstone: deleted_at вместо удаления — 30 дней, потом чистка

   API:
     SBSYNC.status()          текущее состояние
     SBSYNC.pull()            немедленно забрать с сервера
     SBSYNC.push()            немедленно залить на сервер
     SBSYNC.sync()            pull → merge → push
     SBSYNC.selftest()        самопроверка
     SBSYNC.off()             отключить слой

   Автоматика: sync() каждые 90 с + при возврате из фона.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.SBSYNC) return;

  var V   = '1.3.1-SB2';   /* 0.0.7-patch5: отложенные удаления; 0.0.7-patch2: протокол передачі памʼяті (IDENTIFY·LOCK·CONSENT·TRANSFER·VERIFY·COMMIT) */
  /* SB1 F2: was https://fssiwkertkdfrhomcfyp.supabase.co with a hardcoded long-lived anon JWT.
     That project is not in the MegaLab org; the key shipped inside the public page, so every
     MEM7 record was readable and writable by anyone holding the page. Memory now goes to the
     owner's own project and only under an authenticated session (RLS user_id = auth.uid()). */
  var URL = 'https://vfhhijhvxlxjtxvfisvr.supabase.co';   /* 0.0.5: решение A — проект vfhh (было iwtcbujnauckwkbvfrcz) */
  var PUB = 'sb_publishable_hzVQvAyryzR_U_c8aPsR1Q_V4qFpVkv';
  var ONCONFLICT = 'user_id,device_id,layer,ls_id';

  /* ── localStorage wrapper (берёт из ядра, иначе память) ─────────────── */
  var S = (window.LS && typeof LS.get === 'function') ? LS : (function () {
    var m = {};
    return { get: function (k) { try { return JSON.parse(m[k]); } catch (e) { return null; } },
             set: function (k, v) { try { m[k] = JSON.stringify(v); } catch (e) {} } };
  })();

  /* ── device id — постоянный UUID устройства ─────────────────────────── */
  var DKEY = 'synthes_device_id';
  var deviceId = (function () {
    var d = S.get(DKEY);
    if (!d) {
      d = (window.crypto && crypto.randomUUID)
        ? crypto.randomUUID()
        : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
      S.set(DKEY, d);
    }
    return d;
  })();

  var platform = (function () {
    var ua = navigator.userAgent || '';
    if (/Mobile|Android|iPhone/i.test(ua)) return 'mobile';
    if (/Tablet|iPad/i.test(ua)) return 'tablet';
    return 'pc';
  })();

  /* ── состояние ──────────────────────────────────────────────────────── */
  var state = {
    online: navigator.onLine,
    lastSync: S.get('sbsync_last') || 0,
    pushed: 0, pulled: 0, errors: 0,
    running: false
  };

  /* ── HTTP-хелперы · SB1: каждый запрос подписан токеном владельца ───── */
  function token() {
    try {
      if (window.SXAccount && SXAccount.token) return SXAccount.token();
    } catch (e) {}
    return Promise.resolve(null);
  }

  function rest(method, path, body, extra) {
    return token().then(function (tok) {
      /* SB1: НЕТ анонимного режима. Без сессии память не уходит никуда. */
      if (!tok) throw new Error('NO_SESSION');
      var h = Object.assign({
        'apikey': PUB,
        'Authorization': 'Bearer ' + tok,
        'Content-Type': 'application/json',
        'Prefer': 'return=minimal'
      }, extra || {});
      return fetch(URL + '/rest/v1/' + path, {
        method: method,
        headers: h,
        body: body ? JSON.stringify(body) : undefined
      }).then(function (r) {
        if (!r.ok) return r.text().then(function (t) { throw new Error(r.status + ' ' + t.slice(0, 180)); });
        var ct = r.headers.get('content-type') || '';
        return ct.indexOf('json') >= 0 ? r.json() : r.text().then(function () { return null; });
      });
    });
  }

  /* ── получить все записи с сервера для этого устройства ────────────── */
  function scopeAll() { try { return localStorage.getItem('sbsync_scope') !== 'device'; } catch (e) { return true; } }
  function fetchRemote(sinceTs) {
    var all = scopeAll();
    /* all: фильтр по synced_at с запасом 5 мин (запись другого устройства могла прийти позже её ls_updated); device: как в 1.0.0 */
    var since = sinceTs ? new Date(all ? Math.max(0, sinceTs - 300000) : sinceTs).toISOString() : '1970-01-01T00:00:00Z';
    /* FIX 2.2.1: постранично. Раньше limit=2000 при order=asc отбрасывал самые свежие строки,
       а в режиме «все устройства» строк за цикл бывает больше 2000. */
    var base = 'mem7_records?' + (all ? '' : 'device_id=eq.' + encodeURIComponent(deviceId) + '&') +
      (all ? 'synced_at' : 'ls_updated') + '=gte.' + encodeURIComponent(since) + '&order=ls_updated.asc,ls_id.asc';
    var PAGE = 1000, MAXPAGES = 10, acc = [];
    function page(i) {
      return rest('GET', base + '&limit=' + PAGE + '&offset=' + (i * PAGE), null, { 'Prefer': 'return=representation' })
        .then(function (rows) {
          rows = Array.isArray(rows) ? rows : [];
          acc = acc.concat(rows);
          return (rows.length === PAGE && i + 1 < MAXPAGES) ? page(i + 1) : acc;
        });
    }
    return page(0);
  }

  /* ── UPSERT одной записи ─────────────────────────────────────────────── */
  function upsertRecord(rec) {
    /* SB1 F4: PostgREST merge-duplicates целится в PRIMARY KEY (id). id мы не посылаем,
       поэтому каждый sync вставлял НОВУЮ строку. Уникальный ключ таблицы —
       (user_id, device_id, layer, ls_id); его и указываем явно. */
    return rest('POST', 'mem7_records?on_conflict=' + ONCONFLICT, rec,
      { 'Prefer': 'resolution=merge-duplicates,return=minimal' });
  }

  /* ── Tombstone: пометить запись удалённой ───────────────────────────── */
  function tombstone(lsId) {
    return rest('PATCH',
      'mem7_records?' + (scopeAll() ? '' : 'device_id=eq.' + encodeURIComponent(deviceId) + '&') +
      'ls_id=eq.' + encodeURIComponent(lsId),
      { deleted_at: new Date().toISOString(), ls_updated: new Date().toISOString() }
    );
  }

  /* ── Регистрация устройства ─────────────────────────────────────────── */
  function deviceLabel() {
    var ua = navigator.userAgent || '', os, br;
    os = /Android/.test(ua) ? 'Android' : /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad'
       : /Windows/.test(ua) ? 'Windows' : /CrOS/.test(ua) ? 'ChromeOS' : /Mac OS X|Macintosh/.test(ua) ? 'Mac'
       : /Linux/.test(ua) ? 'Linux' : 'Пристрій';
    br = /Edg\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung'
       : /Firefox\/|FxiOS/.test(ua) ? 'Firefox' : /Chrome\/|CriOS/.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : '';
    return br ? os + ' · ' + br : os;
  }
  function registerDevice() {
    var label = deviceLabel();   /* 0.0.3: «ОС · браузер» — щоб у списку акаунта пристрої розрізнялись */
    return rest('POST', 'mem7_devices?on_conflict=user_id,device_id',
      { device_id: deviceId, label: label, platform: platform,
        user_agent: (navigator.userAgent || '').slice(0, 250),
        last_seen: new Date().toISOString() },
      { 'Prefer': 'resolution=merge-duplicates,return=minimal' }
    ).catch(function () {});
  }

  /* ── Конвертация: MEM7 запись → Supabase строка ─────────────────────── */
  function toRow(layer, entry) {
    return {
      device_id:  deviceId,
      layer:      layer,
      ls_id:      entry.id || entry._id || String(entry.ts || Date.now()),
      fields:     JSON.parse(JSON.stringify(entry)),   /* глубокая копия */
      weight:     typeof entry.weight === 'number' ? entry.weight : 1.0,
      pinned:     !!(entry.pin || entry.pinned),
      ls_updated: new Date(entry.ts || Date.now()).toISOString(),
      synced_at:  new Date().toISOString()
    };
  }

  /* ── PUSH: отправить локальные записи на сервер ─────────────────────── */
  function push() {
    if (!state.online || !window.MEM7 || state.transferring) return Promise.resolve(0);
    return token().then(function (tok) {   /* 0.0.4: прямой SBSYNC.push() тоже не обходит паузу смены владельца */
      if (tok && !ownerCheck(tok)) { renderStatus(); emit('sbsync:hold', state.hold); return 0; }
      return pushAll();
    });
  }
  function rowsFromSnap(snap) {
    var rows = [];
    Object.keys(snap.layers || {}).forEach(function (layer) {
      (snap.layers[layer] || []).forEach(function (entry) { rows.push(toRow(layer, entry)); });
    });
    return rows;
  }
  function pushRows(rows) {
    if (!rows.length) return Promise.resolve(0);
    /* батч по 50 */
    var batches = [];
    for (var i = 0; i < rows.length; i += 50) batches.push(rows.slice(i, i + 50));
    return batches.reduce(function (p, batch) {
      return p.then(function () {
        return rest('POST', 'mem7_records?on_conflict=' + ONCONFLICT, batch,
          { 'Prefer': 'resolution=merge-duplicates,return=minimal' });
      });
    }, Promise.resolve()).then(function () {
      state.pushed += rows.length;
      return rows.length;
    });
  }
  function pushAll() { return pushRows(rowsFromSnap(MEM7.toJSON())); }

  /* FIX 2.2.1: нормализованный текст записи — как в MEM7.add (поля слоя через « · »). */
  function normText(layer, rec) {
    var L = (MEM7.LAYERS || []).filter(function (l) { return l.id === layer; })[0]; if (!L || !rec) return '';
    return L.fields.map(function (fd) { return rec[fd.id] == null ? '' : String(rec[fd.id]).trim(); })
      .filter(Boolean).join(' · ').toLowerCase().replace(/\s+/g, ' ');
  }
  function sameText(layer, rec, exceptId) {
    var t = normText(layer, rec); if (!t) return false;
    return MEM7.read(layer).some(function (x) { return x && x.id !== exceptId && normText(layer, x) === t; });
  }

  /* ── PULL: забрать с сервера изменения, которых нет локально ────────── */
  function pull() {   /* 0.0.7-p2 (F4): публичный pull() тоже проходит проверку владельца, как push() */
    if (!state.online || !window.MEM7 || state.transferring) return Promise.resolve(0);
    return token().then(function (tok) {
      if (tok && !ownerCheck(tok)) { renderStatus(); emit('sbsync:hold', state.hold); return 0; }
      return pullAll();
    });
  }
  function pullAll() {
    /* берём всё новее последней синхронизации */
    return fetchRemote(state.lastSync).then(function (rows) {
      if (!rows || !rows.length) return 0;
      var n = 0;
      rows.forEach(function (row) {
        if (row.deleted_at) {
          /* tombstone — удаляем локально */
          try { MEM7.del(row.layer, row.ls_id, true /* silent */); } catch (e) {}
          return;
        }
        var existing = MEM7.read(row.layer).find(function (e) {
          return (e.id || e._id) === row.ls_id;
        });
        var remoteTs = new Date(row.ls_updated).getTime();
        var localTs  = existing ? (existing.ts || 0) : 0;
        if (!existing || remoteTs > localTs) {
          /* FIX 2.2.1: запись с сервера новее — заменяем по id, а не «добавляем поверх».
             add() дедуплицирует по тексту: при правке на другом устройстве появлялся второй
             элемент с тем же id, а при совпадении текста у записи с другим id — ts и hits
             росли на каждом цикле (обмен между устройствами по кругу). */
          var f = row.fields || {};
          var entry = Object.assign({}, f, { id: row.ls_id, pin: !!(f.pin || row.pinned) });
          delete entry._id; delete entry.pinned; delete entry.weight;
          if (existing) { try { MEM7.del(row.layer, row.ls_id, true /* silent */); } catch (e) {} }
          if (sameText(row.layer, entry, row.ls_id)) return;   /* знание уже есть под другим id */
          try { MEM7.add(row.layer, entry, true /* silent, no push-back */); } catch (e) {}
          n++;
        }
      });
      state.pulled += n;
      return n;
    });
  }

  /* ── 0.0.3: курсор синхронизации принадлежит аккаунту ──────────────────
     lastSync общий на устройство. Если на устройстве вошёл другой пользователь, pull брал бы записи
     только новее чужого курсора — всё, что новый аккаунт накопил раньше, сюда бы не приехало.
     Пользователь меняется → полная выборка заново (merge по ls_updated, повтор безопасен). */
  function tokSub(tok) {
    try {
      var p = String(tok).split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      while (p.length % 4) p += '=';
      var m = /"sub"\s*:\s*"([^"]+)"/.exec(atob(p));
      return m ? m[1] : '';
    } catch (e) { return ''; }
  }
  /* 0.0.4: локальная память устройства общая для всех, кто на нём входил. Раньше при входе другого человека
     первый же push заливал в ЕГО облако всю локальную память предыдущего. Теперь: владелец сменился и на
     устройстве есть записи → пауза (state.hold) до явного SBSYNC.adopt(). Ничего не удаляется; вернулся прежний
     владелец — синхронизация идёт как раньше. Первый вход на устройстве (владелец ещё не записан) — как в 0.0.3. */
  function localCount() {
    try { var s = MEM7.toJSON(), n = 0; Object.keys(s.layers || {}).forEach(function (k) { n += (s.layers[k] || []).length; }); return n; }
    catch (e) { return 0; }
  }
  /* 0.0.7-p2 · протокол передачи памяти устройства другому аккаунту.
     IDENTIFY  метка владельца sbsync_uid; пустая метка при непустой памяти — НЕ разрешение (hold 'unclaimed');
               токен без читаемого sub — hold 'unknown' (fail-closed).
     LOCK      navigator.locks (или аренда в localStorage с TTL 60 с); на время передачи sync/pull/push и хуки молчат.
     CONSENT   adopt(info) принимает только согласие, совпадающее с текущим hold (кому, от кого, сколько записей);
               согласие не хранится и не «залёживается».
     TRANSFER  снимок памяти → резервный ключ sbsync_backup (с обратным чтением) → push ТОЛЬКО локального снимка; pull — после COMMIT.
     VERIFY    с сервера читаются ключи слой|ls_id этого устройства; каждый локальный ключ обязан быть там.
     COMMIT    sbsync_uid меняется только после VERIFY; запись в журнал sbsync_journal; adopt() === true только после COMMIT.
     Ничего не удаляется ни локально, ни на сервере: это копирование, исходные строки прежнего аккаунта остаются. */
  function ownerCheck(tok) {
    var uid = tokSub(tok);
    if (!uid) { state.hold = { reason: 'unknown', from: '', to: '', count: localCount() }; return false; }
    var prev = S.get('sbsync_uid') || '';
    if (prev === uid) { state.hold = null; return true; }
    var n = localCount();
    if (n > 0) { state.hold = { reason: prev ? 'other' : 'unclaimed', from: prev, to: uid, count: n }; return false; }
    state.hold = null;
    state.lastSync = 0; S.set('sbsync_last', 0); S.set('sbsync_uid', uid);
    return true;
  }

  var JKEY = 'sbsync_journal', BKEY = 'sbsync_backup', LKEY = 'sbsync_lock';
  /* 0.0.7-p5 · отложенные удаления. Во время паузы/передачи/офлайна tombstone не уходит сразу:
     при паузе он ушёл бы ЧУЖОМУ аккаунту (PATCH по ls_id без фильтра устройства), при передаче —
     терялся, и запись воскресала после COMMIT (pull с lastSync=0). Каждое удаление помечается
     владельцем, к чьим серверным строкам оно относится, и отправляется только под этим владельцем. */
  var PKEY = 'sbsync_pending_del', PMAX = 500;
  function queueDel(id) {
    var o = state.transferring && state.hold ? state.hold.to : (S.get('sbsync_uid') || '');
    if (!o || !id) return;   /* метки нет (unclaimed) — серверной копии нет ни у кого, слать некуда */
    try { var q = S.get(PKEY) || []; q.push({ o: o, id: String(id), t: Date.now() }); S.set(PKEY, q.slice(-PMAX)); } catch (e) {}
  }
  function flushDel() {
    var me = S.get('sbsync_uid') || '', q = S.get(PKEY) || [];
    var mine = q.filter(function (x) { return x.o === me; });
    if (!me || !mine.length) return Promise.resolve(0);
    return mine.reduce(function (p, x) { return p.then(function () { return tombstone(x.id); }); }, Promise.resolve())
      .then(function () {
        var done = {}; mine.forEach(function (x) { done[x.o + '|' + x.id + '|' + x.t] = 1; });
        S.set(PKEY, (S.get(PKEY) || []).filter(function (x) { return !done[x.o + '|' + x.id + '|' + x.t]; }));
        return mine.length;
      });
  }
  function fnv(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h * 16777619) >>> 0; } return ('00000000' + h.toString(16)).slice(-8); }
  function journal(rec) { try { var j = S.get(JKEY) || []; j.push(rec); S.set(JKEY, j.slice(-20)); } catch (e) {} }
  function lockRun(fn) {
    if (navigator.locks && navigator.locks.request) {
      return navigator.locks.request('sbsync-transfer', { ifAvailable: true }, function (lock) {
        return lock ? fn() : { ok: false, err: 'LOCKED' };
      });
    }
    var L = S.get(LKEY), now = Date.now();
    if (L && L.t && now - L.t < 60000) return Promise.resolve({ ok: false, err: 'LOCKED' });
    S.set(LKEY, { t: now });
    return Promise.resolve().then(fn).then(function (r) { S.set(LKEY, null); return r; }, function (e) { S.set(LKEY, null); throw e; });
  }
  function fetchKeys() {   /* ключи слой|ls_id этого устройства у текущего пользователя (RLS) */
    var acc = {}, PAGE = 1000, MAXPAGES = 100;
    function page(i) {
      return rest('GET', 'mem7_records?device_id=eq.' + encodeURIComponent(deviceId) + '&select=layer,ls_id&order=layer.asc,ls_id.asc&limit=' + PAGE + '&offset=' + (i * PAGE),
        null, { 'Prefer': 'return=representation' }).then(function (rows) {
        rows = Array.isArray(rows) ? rows : [];
        rows.forEach(function (r) { acc[r.layer + '|' + r.ls_id] = 1; });
        if (rows.length === PAGE) { if (i + 1 >= MAXPAGES) throw new Error('VERIFY_TOO_LARGE'); return page(i + 1); }
        return acc;
      });
    }
    return page(0);
  }
  function doTransfer(h) {
    state.transferring = true;
    var rows, keys;
    return token().then(function (tok) {
      if (!tok || tokSub(tok) !== h.to) return { ok: false, err: 'ACCOUNT_CHANGED' };
      var snap = MEM7.toJSON();
      rows = rowsFromSnap(snap);
      if (rows.length < h.count) return { ok: false, err: 'CONSENT_STALE' };   /* записей стало меньше, чем показано → стоп; больше (добавлены уже под этим аккаунтом) → ок, реальное число идёт в журнал */
      try { S.set(BKEY, { t: Date.now(), from: h.from, to: h.to, count: rows.length, snap: snap }); } catch (e) {}
      var b = S.get(BKEY);
      if (!b || !b.snap || b.count !== rows.length) return { ok: false, err: 'BACKUP_FAILED' };
      keys = rows.map(function (r) { return r.layer + '|' + r.ls_id; });
      return pushRows(rows).then(fetchKeys).then(function (remote) {
        var miss = keys.filter(function (k) { return !remote[k]; });
        if (miss.length) return { ok: false, err: 'VERIFY_FAILED', missing: miss.length };
        S.set('sbsync_uid', h.to);                          /* COMMIT — только после VERIFY */
        state.hold = null; state.transferErr = '';
        state.lastSync = 0; S.set('sbsync_last', 0);
        return { ok: true, count: rows.length, hash: fnv(keys.slice().sort().join('\n')) };
      });
    }).catch(function (e) {
      return { ok: false, err: String((e && e.message) || e).slice(0, 120) };
    }).then(function (r) { state.transferring = false; return r; });
  }
  function adopt(info) {
    var h = state.hold;
    if (!h || h.reason === 'unknown' || !h.to) return Promise.resolve(false);
    if (!info || info.to !== h.to || info.from !== h.from || info.count !== h.count) {   /* CONSENT: только то, что человек видел */
      h.count = localCount(); state.transferErr = 'CONSENT_MISMATCH'; emit('sbsync:hold', state.hold);
      return Promise.resolve(false);
    }
    if (!state.online || !window.MEM7) { state.transferErr = 'OFFLINE'; return Promise.resolve(false); }
    return Promise.resolve(lockRun(function () { return doTransfer(h); })).then(function (r) {
      r = r || { ok: false, err: 'LOCKED' };
      journal({ t: Date.now(), from: h.from, to: h.to, count: r.count || h.count, shown: h.count, hash: r.hash || '', ok: !!r.ok, err: r.err || '' });
      if (!r.ok) { state.transferErr = r.err; emit('sbsync:transfer-error', { err: r.err, missing: r.missing || 0 }); renderStatus(); return false; }
      emit('sbsync:transferred', { from: h.from, to: h.to, count: r.count, hash: r.hash });
      return Promise.resolve(sync()).then(function () { return true; });
    });
  }

  /* ── Главный цикл синхронизации ─────────────────────────────────────── */
  function sync() {
    if (state.running || state.transferring || !state.online) return Promise.resolve();
    state.running = true;
    /* SB1: без сессии владельца тихо не делаем ничего — это не ошибка сети,
       это отсутствие права писать память на сервер. Счётчик ошибок не растим. */
    return token().then(function (tok) {
      if (!tok) { state.running = false; state.noSession = true; renderStatus(); return null; }
      state.noSession = false;
      if (!ownerCheck(tok)) { state.running = false; renderStatus(); emit('sbsync:hold', state.hold); return null; }   /* 0.0.4 */
      return runSync();
    });
  }

  function runSync() {
    return flushDel()   /* 0.0.7-p5: отложенные удаления текущего владельца — ДО pull, иначе pull вернёт их обратно */
      .then(pull)
      .then(function (n) { if (n > 0) emit('sbsync:pulled', n); })
      .then(push)
      .then(function (n) { if (n > 0) emit('sbsync:pushed', n); })
      .then(function () {
        state.lastSync = Date.now();
        S.set('sbsync_last', state.lastSync);
        emit('sbsync:ok', { device: deviceId, platform: platform, ts: state.lastSync });
        renderStatus();
      })
      .catch(function (e) {
        state.errors++;
        console.warn('[SBSYNC]', e.message || e);
        emit('sbsync:error', e.message || String(e));
      })
      .then(function () { state.running = false; });
  }

  function emit(name, detail) {
    try { window.dispatchEvent(new CustomEvent(name, { detail: detail })); } catch (e) {}
  }

  /* ── Хук в MEM7: перехватываем add/del ─────────────────────────────── */
  function hookMem7() {
    if (!window.MEM7 || MEM7._sbHooked) return;
    var origAdd = MEM7.add.bind(MEM7);
    var origDel = MEM7.del.bind(MEM7);

    /* FIX 2.2.1: третий аргумент MEM7.add — это opts ({src}) или true (тихий режим pull).
       Раньше он не передавался дальше: у всех записей src становился 'manual', служебные
       записи (vlab, dream, corelaw) попадали в промпт, а немедленный пуш пропускался.
       И отправлялся последний элемент массива (самая старая запись), а не новая. */
    MEM7.add = function (layer, fields, opts) {
      var result = origAdd(layer, fields, opts);
      var silent = opts === true || !!(opts && opts.silent);
      if (!silent && state.online && result && !state.hold && !state.transferring) {   /* 0.0.7-p2: во время паузы/передачи записи не уходят по одной; они в локальном пуле и уйдут пакетом после решения */
        upsertRecord(toRow(layer, result)).catch(function (e) {
          if (String(e && e.message) !== 'NO_SESSION') console.warn('[SBSYNC] upsert err', e.message);
        });
      }
      return result;
    };
    MEM7.add._sbHooked = true;

    MEM7.del = function (layer, id, silent) {
      var result = origDel(layer, id);
      if (!silent) {
        if (state.online && !state.hold && !state.transferring) {
          tombstone(id).catch(function (e) {
            if (String(e && e.message) !== 'NO_SESSION') console.warn('[SBSYNC] tombstone err', e.message);
          });
        } else queueDel(id);   /* 0.0.7-p5: пауза/передача/офлайн — в очередь владельца, не в текущий аккаунт */
      }
      return result;
    };
    MEM7.del._sbHooked = true;
    MEM7._sbHooked = true;
  }

  /* ── UI: статус синхронизации в вкладке Системні інтеграції ─────────── */
  var CSS_ID = 'sbsync-css';
  var HOST_ID = 'sbsync-host';

  function injectCss() {
    if (document.getElementById(CSS_ID)) return;
    var s = document.createElement('style'); s.id = CSS_ID;
    s.textContent = [
      '#sbsync-host{padding:0}',
      '.sb-card{background:rgba(0,245,255,.04);border:1px solid rgba(0,245,255,.14);border-radius:12px;padding:16px 18px;margin-bottom:14px}',
      '.sb-row{display:flex;justify-content:space-between;align-items:center;gap:10px;margin:6px 0;font-family:var(--mono,monospace);font-size:11px}',
      '.sb-label{color:rgba(221,230,255,.5)}',
      '.sb-val{color:#dde6ff;font-weight:600}',
      '.sb-dot{width:7px;height:7px;border-radius:50%;flex-shrink:0}',
      '.sb-dot.ok{background:#4ade80;box-shadow:0 0 6px #4ade80}',
      '.sb-dot.warn{background:#ffb300;box-shadow:0 0 6px #ffb300}',
      '.sb-dot.err{background:#ff4444;box-shadow:0 0 6px #ff4444}',
      '.sb-title{font-family:var(--mono,monospace);font-size:10px;letter-spacing:2px;color:rgba(0,245,255,.7);margin-bottom:12px}',
      '.sb-btn{font-family:var(--mono,monospace);font-size:10px;letter-spacing:1.6px;padding:7px 14px;border-radius:8px;border:1px solid rgba(0,245,255,.28);background:transparent;color:#7fe7ff;cursor:pointer;min-height:34px}',
      '.sb-btn:active{opacity:.7}',
      '.sb-devices{margin-top:10px}',
      '.sb-dev-item{display:flex;align-items:center;gap:8px;padding:7px 0;border-bottom:1px solid rgba(255,255,255,.06);font-size:11px;font-family:var(--mono,monospace)}',
      '.sb-dev-icon{font-size:16px}',
      '.sb-dev-label{flex:1;color:#dde6ff}',
      '.sb-dev-platform{color:rgba(221,230,255,.4);font-size:10px}'
    ].join('');
    (document.head || document.body).appendChild(s);
  }

  function renderStatus() {
    var host = document.getElementById(HOST_ID);
    if (!host) return;
    injectCss();

    var ts    = state.lastSync ? new Date(state.lastSync).toLocaleTimeString() : '—';
    var dot   = state.online ? (state.errors > 0 ? 'warn' : 'ok') : 'err';
    var label = state.online ? (state.running ? 'SYNCING…' : 'CONNECTED') : 'OFFLINE';
    var mem7s = window.MEM7 ? MEM7.stats() : null;

    host.innerHTML =
      '<div class="sb-card">' +
      '<div class="sb-title">SUPABASE MEMORY SYNC</div>' +
      '<div class="sb-row"><span class="sb-label">Статус</span>' +
        '<span class="sb-val" style="display:flex;align-items:center;gap:6px">' +
          '<span class="sb-dot ' + dot + '"></span>' + label + '</span></div>' +
      '<div class="sb-row"><span class="sb-label">Пристрій</span>' +
        '<span class="sb-val">' + platform.toUpperCase() + ' · ' + deviceId.slice(0, 8) + '…</span></div>' +
      '<div class="sb-row"><span class="sb-label">Остання синх.</span>' +
        '<span class="sb-val">' + ts + '</span></div>' +
      '<div class="sb-row"><span class="sb-label">Залито / Отримано</span>' +
        '<span class="sb-val">' + state.pushed + ' / ' + state.pulled + '</span></div>' +
      (mem7s ? '<div class="sb-row"><span class="sb-label">Записів у памʼяті</span>' +
        '<span class="sb-val">' + mem7s.total + ' у ' + mem7s.layers + ' шарах</span></div>' : '') +
      (state.hold ? '<div class="sb-row" style="color:#ffb300">⏸ Локальна памʼять іншого акаунта — синхронізацію призупинено. Акаунт → «Перенести її в цей акаунт».</div>' : '') +   /* 0.0.4 */
      '<div class="sb-row" style="margin-top:12px;gap:8px;flex-wrap:wrap">' +
        '<button class="sb-btn" id="sbsync-btn-sync">⟳ SYNC ЗАРАЗ</button>' +
        '<button class="sb-btn" id="sbsync-btn-devices">📱 ПРИСТРОЇ</button>' +
      '</div>' +
      '</div>' +
      '<div id="sbsync-devices-box"></div>';

    var btnSync = document.getElementById('sbsync-btn-sync');
    if (btnSync) btnSync.addEventListener('click', function () {
      btnSync.textContent = '⟳ …'; btnSync.disabled = true;
      sync().then(function () { renderStatus(); });
    });
    var btnDev = document.getElementById('sbsync-btn-devices');
    if (btnDev) btnDev.addEventListener('click', loadDevices);
  }

  function loadDevices() {
    if (!state.online) return;
    rest('GET', 'mem7_devices?order=last_seen.desc&limit=20', null,
      { 'Prefer': 'return=representation' })
    .then(function (devs) {
      var box = document.getElementById('sbsync-devices-box');
      if (!box || !devs || !devs.length) return;
      var icons = { pc: '🖥', mobile: '📱', tablet: '📟' };
      box.innerHTML = '<div class="sb-card"><div class="sb-title">ПІДКЛЮЧЕНІ ПРИСТРОЇ (' + devs.length + ')</div>' +
        '<div class="sb-devices">' +
        devs.map(function (d) {
          var ago = d.last_seen ? timeSince(new Date(d.last_seen)) : '?';
          var mine = d.device_id === deviceId;
          return '<div class="sb-dev-item">' +
            '<span class="sb-dev-icon">' + (icons[d.platform] || '💻') + '</span>' +
            '<span class="sb-dev-label">' + (d.label || '?') + (mine ? ' <b style="color:#7fe7ff">(ЦЕЙ)</b>' : '') + '</span>' +
            '<span class="sb-dev-platform">' + ago + '</span>' +
          '</div>';
        }).join('') +
        '</div></div>';
    }).catch(function () {});
  }

  function timeSince(date) {
    var sec = Math.round((Date.now() - date) / 1000);
    if (sec < 60)  return sec + ' с тому';
    if (sec < 3600) return Math.round(sec / 60) + ' хв тому';
    if (sec < 86400) return Math.round(sec / 3600) + ' год тому';
    return Math.round(sec / 86400) + ' дн тому';
  }

  /* ── монтирование в System → Connections ───────────────────────────── */
  function mount() {
    var connections = document.querySelector('[data-view="connections"]');
    if (!connections || document.getElementById(HOST_ID)) return false;
    var host = document.createElement('div');
    host.id = HOST_ID;
    host.style.cssText = 'margin-top:18px';
    connections.appendChild(host);
    renderStatus();
    return true;
  }

  /* ── автоматический таймер 90 с ────────────────────────────────────── */
  var timer = 0;
  function startTimer() {
    if (timer) clearInterval(timer);
    timer = setInterval(sync, 90000);
  }
  function stopTimer() { clearInterval(timer); timer = 0; }

  /* ── события браузера ───────────────────────────────────────────────── */
  function onOnline()  { state.online = true;  sync(); }
  function onOffline() { state.online = false; renderStatus(); }
  function onVisible() { if (!document.hidden && state.online) sync(); }

  /* ── самопроверка ───────────────────────────────────────────────────── */
  function selftest() {
    var rows = [], ok = true;
    function t(name, cond, note) { rows.push({ test: name, ok: !!cond, note: note || '' }); if (!cond) ok = false; }
    t('device_id збережено', deviceId && deviceId.length > 8, deviceId ? deviceId.slice(0, 8) : 'MISSING');
    t('MEM7 підключено', !!(window.MEM7), window.MEM7 ? 'ok' : 'MEM7 не знайдено');
    t('MEM7 хук встановлено', !!(window.MEM7 && MEM7._sbHooked));
    t('мережа', state.online, state.online ? 'online' : 'offline');
    t('Supabase URL', URL.indexOf('supabase.co') >= 0, URL);
    t('publishable-ключ (SB1)', /^sb_publishable_/.test(PUB), PUB.slice(0, 16) + '…');
    t('остання синх.', state.lastSync > 0 || !state.online || state.noSession,
      state.lastSync ? new Date(state.lastSync).toLocaleString() : (state.noSession ? 'немає входу в акаунт' : 'ще не було'));
    t('хост у DOM або вкладка відсутня', !!document.getElementById(HOST_ID) ||
      !document.querySelector('[data-view="connections"]'), HOST_ID);
    if (console.table) console.table(rows);
    return { ok: ok, rows: rows, version: V, device: deviceId, platform: platform };
  }

  function off() {
    stopTimer();
    window.removeEventListener('online', onOnline);
    window.removeEventListener('offline', onOffline);
    document.removeEventListener('visibilitychange', onVisible);
    var el = document.getElementById(HOST_ID); if (el) el.remove();
    var cs = document.getElementById(CSS_ID);  if (cs) cs.remove();
    delete window.SBSYNC;
  }

  /* ── запуск ─────────────────────────────────────────────────────────── */
  function start() {
    window.addEventListener('online',  onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onVisible);

    /* MutationObserver: монтируемся когда вкладка Connections становится видимой */
    var obs = new MutationObserver(function (recs) {
      recs.forEach(function (r) {
        if (r.target.getAttribute && r.target.getAttribute('data-view') === 'connections' &&
            !r.target.hidden) { mount(); }
      });
    });
    document.querySelectorAll('[data-view="connections"]').forEach(function (el) {
      obs.observe(el, { attributes: true, attributeFilter: ['hidden'] });
    });

    /* начальная синхронизация через 2 с (даём ядру прогрузиться) */
    setTimeout(function () {
      hookMem7();
      registerDevice();
      sync();
      startTimer();
      mount();
      console.log('%c[SBSYNC ' + V + '] device=' + deviceId.slice(0, 8) + ' platform=' + platform, 'color:#4ade80');
    }, 2000);
  }

  window.SBSYNC = {
    V: V, device: deviceId, platform: platform,
    sync: sync, pull: pull, push: push,
    register: registerDevice, label: deviceLabel,   /* 0.0.3: акаунт викликає одразу після входу */
    scope: function (v) { if (v === 'all' || v === 'device') { try { localStorage.setItem('sbsync_scope', v); } catch (e) {} } return scopeAll() ? 'all' : 'device'; },
    status: function () { return { online: state.online, lastSync: state.lastSync, pushed: state.pushed, pulled: state.pulled, errors: state.errors, noSession: !!state.noSession, hold: !!state.hold, holdInfo: state.hold ? { reason: state.hold.reason, from: state.hold.from, to: state.hold.to, count: state.hold.count } : null, transferring: !!state.transferring, transferErr: state.transferErr || '' }; },
    adopt: adopt,   /* 0.0.4; 0.0.7-p2: adopt(info) — согласие обязательно, true только после VERIFY+COMMIT */
    journal: function () { return S.get(JKEY) || []; },
    backupInfo: function () { var b = S.get(BKEY); return b ? { t: b.t, from: b.from, to: b.to, count: b.count } : null; },
    off: off, selftest: selftest
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();

