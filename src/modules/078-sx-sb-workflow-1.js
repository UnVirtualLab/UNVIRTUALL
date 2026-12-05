
/* ═══════════════════════════════════════════════════════════════════════════
   SYNTHES CORE · SXSB — SUPABASE WORKFLOW  v1.0.0 (SB1)
   Единственная точка доступа приложения к боевому проекту Supabase (0.0.5: адрес берётся из SXAccount.url).
   Всё только под сессией владельца; анонимного режима нет.

   Что внутри:
     SXSB.truth()      — настоящая идентичность из схемы synthes (subjects / principals /
                         self_states / events). Это источник правды, а не localStorage.
     SXSB.identity()   — канонический identity artifact + SHA-256 отпечаток,
                         посчитанный ТОЛЬКО по серверным полям (браузер не участвует).
     SXSB.devices()    — зарегистрированные устройства субъекта (public.devices).
     SXSB.enqueue(c,a) — поставить команду агенту на ПК (public.device_commands).
                         Разрешены только ping / list_dir / read_file — это проверяет БД.
     SXSB.watch(id)    — дождаться результата команды (pending→running→done|error|denied).
     SXSB.panel()      — панель в «Система → Діагностика».
     SXSB.selftest()   — самопроверка.

   ЧЕГО ЗДЕСЬ НЕТ СОЗНАТЕЛЬНО:
     · записи в synthes.* — пишет только Worker synthes-a3-runtime через synthes.command();
     · ключей провайдеров — они в Worker;
     · решений модели — LLM может ПРЕДЛОЖИТЬ команду, но enqueue вызывает человек.
   Откат: удалить этот <script>. Остальные слои работают без него.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.SXSB) return;

  var V = '1.0.0';
  var SUBJECT = '59cedf67-7595-4879-a851-5f57ca365e88';
  var HOST = 'sxsb-host';
  var ALLOWED = ['ping', 'list_dir', 'read_file'];   /* совпадает с CHECK в БД */

  var st = { truth: null, devices: null, err: '', busy: false, last: null };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(i) { return document.getElementById(i); }
  function client() { try { return (window.SXAccount && SXAccount.client) ? SXAccount.client() : null; } catch (e) { return null; } }
  function uid() { try { return (window.SXAccount && SXAccount.userId) ? SXAccount.userId() : null; } catch (e) { return null; } }
  function projRef() { try { return String(SXAccount.url).replace(/^https:\/\//, '').split('.')[0]; } catch (e) { return '?'; } }   /* 0.0.5 */

  function need() {
    var c = client();
    if (!c) return Promise.reject(new Error('Модуль аккаунта не загружен (открой по https).'));
    return SXAccount.session().then(function (s) {
      if (!s) throw new Error('Войди в аккаунт SYNTHES — без сессии доступ закрыт.');
      return c;
    });
  }

  /* ── ПРАВДА О СУБЪЕКТЕ ──────────────────────────────────────────────────
     Схема synthes НЕ опубликована в PostgREST (и правильно). Читаем через
     public-обёртки sx_a3_*, которые не SECURITY DEFINER: RLS и synthes.member()
     остаются в силе. Пустой ответ = ты не participant этого субъекта. */
  function truth() {
    return need().then(function (c) {
      return Promise.all([
        c.rpc('sx_a3_subject',     { p_subject: SUBJECT }),
        c.rpc('sx_a3_principals',  { p_subject: SUBJECT }),
        c.rpc('sx_a3_state_head',  { p_subject: SUBJECT }),
        c.rpc('sx_a3_event_anchor',{ p_subject: SUBJECT })
      ]);
    }).then(function (r) {
      var e = r.map(function (x) { return x && x.error; }).filter(Boolean)[0];
      if (e) throw new Error(e.message || 'отказ RLS');
      var sub = (r[0].data && r[0].data[0]) || null;
      var prin = r[1].data || [];
      var h = (r[2].data && r[2].data[0]) || null;
      var a = (r[3].data && r[3].data[0]) || null;
      if (!sub) {
        throw new Error('Субъект не виден под этим аккаунтом. Этот auth-аккаунт не внесён в ' +
          'synthes.principals, поэтому synthes.member() = false и RLS закрывает журнал. ' +
          'Войди аккаунтом-участником субъекта или внеси текущий аккаунт как participant.');
      }
      st.truth = {
        subject_id: sub.subject_id, owner_user_id: sub.owner_user_id, created_at: sub.created_at,
        creation_record: sub.creation_record, identity_lineage: sub.identity_lineage,
        authority_root: sub.authority_root, principals: prin,
        state_version: h ? h.version : null, state_head: h || null,
        log: a || null,
        viewer_user_id: uid(),
        viewer_is_owner: !!(uid() && sub.owner_user_id === uid()),
        read_at: new Date().toISOString()
      };
      st.err = '';
      return st.truth;
    }).catch(function (e) { st.err = String(e && e.message || e); st.truth = null; throw e; });
  }

  /* ── IDENTITY ARTIFACT ─────────────────────────────────────────────────
     Отпечаток считается по каноническому JSON серверных полей. Локальное
     состояние (sx_gov_v1, MEM7, настройки) в него НЕ входит — иначе отпечаток
     был бы подделываем из консоли. */
  function canon(v) {
    if (v === null || typeof v !== 'object') return JSON.stringify(v === undefined ? null : v);
    if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
    return '{' + Object.keys(v).sort().map(function (k) {
      return JSON.stringify(k) + ':' + canon(v[k]); }).join(',') + '}';
  }
  function sha256(text) {
    if (!(window.crypto && crypto.subtle)) return Promise.resolve(null);
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)).then(function (b) {
      return Array.prototype.map.call(new Uint8Array(b), function (x) {
        return ('0' + x.toString(16)).slice(-2); }).join('');
    });
  }
  /* Артефакт и отпечаток считает БД (public.sx_a3_identity), а не браузер:
     значение, посчитанное в JS, подделывается из консоли и ничего не доказывает. */
  function identity() {
    return need().then(function (c) { return c.rpc('sx_a3_identity', { p_subject: SUBJECT }); })
      .then(function (r) {
        if (r.error) throw new Error(r.error.message);
        if (!r.data) throw new Error('Артефакт пуст: текущий аккаунт не participant субъекта.');
        var art = r.data;
        art.read_by = { user_id: uid(), read_at: new Date().toISOString(),
                        source: 'public.sx_a3_identity @ ' + projRef() };   /* 0.0.5 */
        return art;
      });
  }

  /* ── УСТРОЙСТВА ───────────────────────────────────────────────────────── */
  function devices() {
    return need().then(function (c) {
      return c.from('devices').select('device_user_id,owner_id,name,created_at').order('created_at', { ascending: true });
    }).then(function (r) {
      if (r.error) throw new Error(r.error.message);
      st.devices = r.data || [];
      return st.devices;
    });
  }

  /* ── ОЧЕРЕДЬ КОМАНД АГЕНТУ НА ПК ─────────────────────────────────────── */
  function enqueue(deviceUserId, command, args) {
    if (ALLOWED.indexOf(command) < 0) return Promise.reject(new Error('команда вне белого списка: ' + command));
    var a = args || {};
    if (JSON.stringify(a).length > 3500) return Promise.reject(new Error('args слишком большие (лимит БД 4 КБ)'));
    return need().then(function (c) {
      var owner = uid();
      if (!owner) throw new Error('нет user_id владельца');
      /* owner_id / device_user_id проверяет RLS; status/created_at/result ставит триггер stamp */
      return c.from('device_commands').insert({
        owner_id: owner, device_user_id: deviceUserId, command: command, args: a
      }).select('id,command,status,created_at').single();
    }).then(function (r) {
      if (r.error) throw new Error(r.error.message);
      st.last = r.data;
      return r.data;
    });
  }

  function read(id) {
    return need().then(function (c) {
      return c.from('device_commands').select('id,command,args,status,result,created_at,finished_at').eq('id', id).single();
    }).then(function (r) {
      if (r.error) throw new Error(r.error.message);
      return r.data;
    });
  }

  /* ждать завершения: pending → running → done|error|denied */
  function watch(id, timeoutMs) {
    var deadline = Date.now() + (timeoutMs || 60000);
    function tick() {
      return read(id).then(function (row) {
        if (['done', 'error', 'denied'].indexOf(row.status) >= 0) return row;
        if (Date.now() > deadline) { row.timeout = true; return row; }
        return new Promise(function (res) { setTimeout(res, 2000); }).then(tick);
      });
    }
    return tick();
  }

  function history(limit) {
    return need().then(function (c) {
      return c.from('device_commands').select('id,command,status,created_at,finished_at')
        .order('created_at', { ascending: false }).limit(limit || 20);
    }).then(function (r) { if (r.error) throw new Error(r.error.message); return r.data || []; });
  }

  /* ── ПАНЕЛЬ ──────────────────────────────────────────────────────────── */
  function mount() {
    if ($(HOST)) return $(HOST);
    var box = document.createElement('div');
    box.id = HOST;
    box.className = 'canon-card';
    box.style.cssText = 'margin-top:14px';
    var home = $('diagnostics-list') || $('view-diagnostics') || document.body;
    (home.parentNode === document.body && home === document.body)
      ? document.body.appendChild(box)
      : home.appendChild(box);
    return box;
  }

  function row(k, v) {
    return '<div style="display:flex;gap:8px;justify-content:space-between;font:11px/1.5 monospace;padding:2px 0;border-bottom:1px solid rgba(255,255,255,.06)">' +
      '<span style="opacity:.55">' + esc(k) + '</span><b style="word-break:break-all;text-align:right">' + esc(v) + '</b></div>';
  }

  function render() {
    var b = $(HOST); if (!b) return;
    var t = st.truth;
    var h = '<div class="sec-ttl">SUPABASE WORKFLOW · SXSB ' + V + '</div>';
    if (st.err) h += '<p class="hint" style="color:var(--r)">' + esc(st.err) + '</p>';
    if (!t) {
      h += '<p class="hint">Правда о субъекте ещё не прочитана.</p>';
    } else {
      h += '<p class="hint" style="font-size:10px;opacity:.6">Источник: проект ' + projRef() + ', схема synthes. Только чтение; запись идёт через Worker.</p>';
      h += row('subject_id', t.subject_id || '—');
      h += row('owner', t.owner_user_id || '—');
      h += row('ты владелец', t.viewer_is_owner ? 'да' : 'нет');
      h += row('создан', t.created_at || '—');
      h += row('версия состояния', t.state_version == null ? '—' : t.state_version);
      h += row('participants', (t.principals || []).map(function (p) { return p.kind; }).join(', ') || '—');
      h += row('authority ceiling', t.authority_root && t.authority_root.runtime_ceiling
        ? JSON.stringify(t.authority_root.runtime_ceiling) : '—');
      h += row('lineage', (t.identity_lineage && t.identity_lineage.length)
        ? JSON.stringify(t.identity_lineage) : 'пусто — родословная не записана');
      if (t.log) {
        h += row('событий в журнале', t.log.event_count);
        h += row('anchor sha256', String(t.log.anchor_sha256 || '').slice(0, 24) + '…');
      }
      if (!t.viewer_is_owner) {
        h += '<p class="hint" style="color:#ffd9a8;font-size:10px">Ты вошёл не аккаунтом-владельцем субъекта. ' +
          'Чтение возможно как participant; owner-операции (approve / resume) этим аккаунтом БД отклонит ' +
          '(«owner binding mismatch»).</p>';
      }
    }
    if (st.devices) {
      h += '<div class="sec-ttl" style="margin-top:10px;font-size:11px">УСТРОЙСТВА</div>';
      h += st.devices.length
        ? st.devices.map(function (d) { return row(d.name || '—', d.device_user_id); }).join('')
        : '<p class="hint">Нет зарегистрированных устройств.</p>';
    }
    h += '<div class="toolbar" style="margin-top:10px">' +
      '<button type="button" class="btn sm" onclick="SXSB.refresh()">ОБНОВИТЬ</button>' +
      '<button type="button" class="btn sm" onclick="SXSB.showIdentity()">IDENTITY ARTIFACT</button>' +
      '<button type="button" class="btn sm" onclick="SXSB.ping()">PING ПК</button>' +
      '</div><pre id="sxsb-out" style="font:10px/1.4 monospace;white-space:pre-wrap;max-height:220px;overflow:auto;opacity:.8;margin-top:8px"></pre>';
    b.innerHTML = h;
  }

  function out(x) {
    var p = $('sxsb-out'); if (!p) return;
    p.textContent = typeof x === 'string' ? x : JSON.stringify(x, null, 2);
  }

  function refresh() {
    st.busy = true; out('читаю…');
    return truth()
      .then(devices)
      .then(function () { render(); out('ok'); })
      .catch(function (e) { render(); out('ошибка: ' + (e && e.message || e)); })
      .then(function () { st.busy = false; });
  }

  function showIdentity() {
    out('считаю отпечаток…');
    return identity().then(out).catch(function (e) { out('ошибка: ' + (e && e.message || e)); });
  }

  function ping() {
    out('ищу устройство…');
    return devices().then(function (ds) {
      if (!ds.length) throw new Error('нет устройств в public.devices');
      return enqueue(ds[0].device_user_id, 'ping', {});
    }).then(function (cmd) {
      out('команда ' + cmd.id + ' поставлена, жду агента…');
      return watch(cmd.id, 45000);
    }).then(function (r) {
      out(r.timeout ? 'агент не ответил за 45 с (status=' + r.status + ') — проверь, запущен ли агент на ПК'
                    : { status: r.status, result: r.result, finished_at: r.finished_at });
    }).catch(function (e) { out('ошибка: ' + (e && e.message || e)); });
  }

  /* ── ПОМЕТИТЬ ЛОКАЛЬНУЮ GOVERNANCE КАК СИМУЛЯЦИЮ ──────────────────────
     GOV хранит идентичность, уровни и «подтверждённый опыт» в localStorage.
     Оттуда это правится из консоли за секунду, а сид содержит демо-записи.
     Не удаляем данные — но больше не даём читать их как факт. */
  function markGov() {
    try {
      if (!window.GOV) return false;
      var cards = document.querySelectorAll('#view-governance .gv-card, .gv-card');
      if (!cards.length) return false;
      if (document.getElementById('sxsb-gov-warn')) return true;
      var w = document.createElement('div');
      w.id = 'sxsb-gov-warn';
      w.style.cssText = 'margin:8px 0;padding:8px 10px;border:1px solid #c84;border-radius:8px;background:rgba(200,136,68,.12);font:11px/1.45 monospace;color:#ffd9a8';
      w.innerHTML = 'ЛОКАЛЬНАЯ МОДЕЛЬ, НЕ ИСТОЧНИК ПРАВДЫ. Идентичность, уровни, полномочия и журнал на этой вкладке ' +
        'лежат в localStorage[\'sx_gov_v1\'] и правятся из консоли; стартовый набор содержит демо-записи. ' +
        'Проверяемая идентичность — в Діагностика → SUPABASE WORKFLOW (схема synthes).';
      cards[0].parentNode.insertBefore(w, cards[0]);
      return true;
    } catch (e) { return false; }
  }

  function selftest() {
    var r = [];
    r.push(['SXAccount.client есть', !!client()]);
    r.push(['SXAccount.session есть', !!(window.SXAccount && SXAccount.session)]);
    r.push(['в странице нет вшитого anon-JWT', !/\beyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9\./.test(
      document.documentElement.outerHTML)]);
    r.push(['SBSYNC v1.1+ (с авторизацией)', !!(window.SBSYNC && /^1\.[1-9]/.test(String(SBSYNC.V || '')))]);
    r.push(['белый список команд = БД', ALLOWED.join(',') === 'ping,list_dir,read_file']);
    r.push(['canon детерминирован', canon({ b: 1, a: [2, { d: 4, c: 3 }] }) === '{"a":[2,{"c":3,"d":4}],"b":1}']);
    r.forEach(function (x) { console.log((x[1] ? '✓ ' : '✗ ') + x[0]); });
    return r.every(function (x) { return x[1]; });
  }

  window.SXSB = {
    version: V, subject: SUBJECT,
    truth: truth, identity: identity, devices: devices,
    enqueue: enqueue, read: read, watch: watch, history: history,
    panel: function () { mount(); render(); return refresh(); },
    refresh: refresh, showIdentity: showIdentity, ping: ping,
    state: function () { return JSON.parse(JSON.stringify(st)); },
    selftest: selftest
  };

  function boot() {
    mount(); render(); markGov();
    setTimeout(markGov, 1500);
    document.addEventListener('click', function () { setTimeout(markGov, 300); }, { passive: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 120); });
  else setTimeout(boot, 120);
})();
