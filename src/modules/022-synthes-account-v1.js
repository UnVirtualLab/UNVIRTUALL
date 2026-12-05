
/* ═══════════════════════════════════════════════════════════════════════════
   SYNTHES · АКАУНТ 2.0.0 (Unvirtuall · Synthes Code 0.0.3) — Supabase Auth

   Було (1.x): логін+пароль → фіктивна адреса login@synthes.local. Таку адресу
   неможливо підтвердити, Google не привʼязати, а «Вийти» без scope виходило
   з акаунта на ВСІХ пристроях одразу (у supabase-js типовий scope — global).

   Стало:
     • вхід і реєстрація кодом з e-mail: signInWithOtp → verifyOtp(type:'email').
       Адресу підтверджує сам код — без підтвердження акаунт не створюється;
     • «Увійти через Google» (signInWithOAuth) і «Привʼязати Google» до наявного
       акаунта (linkIdentity) — один Google = один ID на всіх пристроях;
     • «Привʼязати e-mail» для старого акаунта: updateUser({email}) → код type:'email_change';
     • способи входу, ID із кнопкою копіювання (для ALLOWED_USER_IDS у keeper-gateway),
       список пристроїв акаунта (таблиця mem7_devices, яку вже веде SBSYNC);
     • «Вийти» = лише цей пристрій (scope:'local'); «Вийти на інших пристроях» = scope:'others';
     • клієнт у режимі PKCE: після Google в адресі лише одноразовий ?code=,
       токени в URL та історію браузера не потрапляють; адреса очищується;
     • після входу пристрій одразу реєструється і синхронізує памʼять
       (SBSYNC.register + SBSYNC.sync), а не через 90 с чи після перезавантаження.

   Старий вхід логіном і паролем лишився (згорнутий): щоб увійти в наявний акаунт
   і привʼязати до нього Google або e-mail, не втративши памʼять.
   Публічний API 1.x збережено: signUp, signIn, signOut, pushProfile, client,
   session, token, userId, url, publishable. Самоперевірка: SXAccount.selftest()
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  var V = '2.0.0';
  var SUPABASE_URL = 'https://vfhhijhvxlxjtxvfisvr.supabase.co';   /* 0.0.5: решение A — проект vfhh */
  var SUPABASE_ANON_KEY = 'sb_publishable_hzVQvAyryzR_U_c8aPsR1Q_V4qFpVkv';
  var LEGACY = '@synthes.local';
  var RESEND_MS = 60000;
  var sb = null, currentUserId = null, currentUser = null, lastProfile = null;
  var pending = { email: '', sentAt: 0, kind: '' };      /* kind: 'login' | 'attach' */
  var mode = 'login';          /* 0.0.6: 'login' | 'create' */
  var pendingName = '';        /* 0.0.6: імʼя з форми створення — запишеться в профіль після входу */
  var lastBoot = { uid: '', at: 0 };
  var resendTimer = null, armOthers = 0, devSeq = 0;

  function client() {
    if (!sb && window.supabase && window.supabase.createClient) {
      sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true }
      });
    }
    return sb;
  }

  /* ── дрібниці ────────────────────────────────────────────────────────── */
  function $(id) { return document.getElementById(id); }
  function en() { return (document.documentElement.getAttribute('lang') || '') === 'en'; }
  function bi(u, e) { return en() ? e : u; }
  function val(id) { var el = $(id); return el ? String(el.value || '') : ''; }
  function setVal(id, v) { var el = $(id); if (el) el.value = v; }
  function text(id, t) { var el = $(id); if (el) el.textContent = t; }
  function show(id, on) { var el = $(id); if (el) el.hidden = !on; }
  function isLegacy(email) { return /@synthes\.local$/i.test(String(email || '')); }
  function validEmail(e) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) && !isLegacy(e); }
  function digits(s) { return String(s || '').replace(/\D/g, '').slice(0, 10); }
  function httpOrigin() { return /^https?:$/.test(location.protocol); }
  function appUrl() { return location.origin + location.pathname; }
  function loginToEmail(login) {
    var l = String(login || '').trim().toLowerCase();
    if (l.indexOf('@') > 0) return l;   /* після привʼязки e-mail старий логін уже не працює — пускаємо повну адресу */
    return l.replace(/[^a-z0-9_.-]/g, '') + LEGACY;
  }
  function loggedIn() { var el = $('account-logged-in'); return !!(el && !el.hidden); }
  function setMsg(t, isErr) {
    var el = $(loggedIn() ? 'acc-msg2' : 'acc-msg');
    if (el) { el.textContent = t || ''; el.style.color = isErr ? 'var(--r)' : ''; }
  }

  /* ── помилки Supabase → зрозумілі підказки (коди звірено з довідником Supabase Auth) ── */
  var HINTS = {
    email_address_not_authorized: ['Supabase поки надсилає листи лише адресам команди проєкту. Підключи SMTP (Authentication → Emails → SMTP) або увійди через Google.',
                                   'Supabase only e-mails members of the project team for now. Set up SMTP (Authentication → Emails → SMTP) or continue with Google.'],
    over_email_send_rate_limit:   ['Ліміт листів вичерпано. Спробуй пізніше або увійди через Google.', 'E-mail limit reached. Try later or continue with Google.'],
    over_request_rate_limit:      ['Забагато спроб. Зачекай кілька хвилин.', 'Too many attempts. Wait a few minutes.'],
    otp_expired:                  ['Код прострочений або неправильний — перевір цифри або надішли новий.', 'The code is expired or wrong — check the digits or request a new one.'],
    manual_linking_disabled:      ['У Supabase вимкнено привʼязування: Authentication → Sign In / Providers → «Allow manual linking».', 'Linking is disabled in Supabase: Authentication → Sign In / Providers → "Allow manual linking".'],
    identity_already_exists:      ['Цей Google-акаунт уже привʼязаний до іншого акаунта SYNTHES.', 'This Google account is already linked to another SYNTHES account.'],
    email_exists:                 ['Ця адреса вже належить іншому акаунту SYNTHES.', 'This address already belongs to another SYNTHES account.'],
    provider_disabled:            ['Вхід через Google ще не ввімкнено в Supabase: Authentication → Sign In / Providers → Google.', 'Google sign-in is not enabled in Supabase yet: Authentication → Sign In / Providers → Google.'],
    signup_disabled:              ['Нові акаунти вимкнено. Увійди наявним акаунтом.', 'New accounts are disabled. Sign in with your existing account.'],
    otp_disabled:                 ['Вхід кодом з e-mail вимкнено в Supabase.', 'E-mail code sign-in is disabled in Supabase.'],
    email_provider_disabled:      ['Вхід через e-mail вимкнено в Supabase.', 'E-mail sign-in is disabled in Supabase.'],
    invalid_credentials:          ['Невірний логін або пароль.', 'Wrong login or password.'],
    oauth_unfinished:             ['Вхід не завершився в цьому браузері: Google і посилання з листа треба відкривати в тому ж браузері, де почав вхід. Натисни «Увійти через Google» ще раз тут або введи код із листа.',
                                   'Sign-in did not finish in this browser: Google and the e-mail link must open in the same browser where you started. Tap "Continue with Google" again here or enter the code from the e-mail.'],
    access_denied:                ['Вхід скасовано — нічого не змінено.', 'Sign-in was cancelled — nothing changed.']   /* 0.0.4: Google повертає англійське «User cancelled» */
  };
  function errText(e) {
    var code = (e && (e.code || e.error_code)) || '';
    var msg = String((e && (e.message || e.error_description || e.msg)) || e || '');
    if (!HINTS[code] && /provider is not enabled/i.test(msg)) code = 'provider_disabled';
    if (!HINTS[code] && /invalid login credentials/i.test(msg)) code = 'invalid_credentials';
    if (!HINTS[code] && /token has expired or is invalid/i.test(msg)) code = 'otp_expired';
    if (!HINTS[code] && /code verifier/i.test(msg)) code = 'oauth_unfinished';   /* PKCE: вхід почато в іншому браузері чи вкладці */
    if (!HINTS[code] && e && e.status === 429) code = 'over_request_rate_limit';
    var h = HINTS[code];
    return h ? bi(h[0], h[1]) : (msg || bi('Невідома помилка', 'Unknown error'));
  }

  /* ── адреса після повернення з Google: помилки показати, ?code= і токени прибрати ── */
  function readUrlError() {
    try {
      var q = new URLSearchParams(location.search), h = new URLSearchParams(String(location.hash || '').replace(/^#/, ''));
      var err = q.get('error') || h.get('error'), code = q.get('error_code') || h.get('error_code'),
          desc = q.get('error_description') || h.get('error_description');
      if (err || code || desc) return { code: code || '', message: desc || err || '' };
    } catch (e) {}
    return null;
  }
  function cleanUrl() {
    try {
      var u = new URL(location.href), ch = false;
      ['code', 'error', 'error_code', 'error_description'].forEach(function (k) {
        if (u.searchParams.has(k)) { u.searchParams.delete(k); ch = true; }
      });
      if (/(^#|&)(access_token|refresh_token|error|error_code|error_description)=/.test(u.hash)) { u.hash = ''; ch = true; }
      if (ch) history.replaceState(history.state, '', u.pathname + u.search + u.hash);
    } catch (e) {}
  }

  /* ── відображення ─────────────────────────────────────────────────────── */
  function toggle(inside) { show('account-logged-out', !inside); show('account-logged-in', inside); }
  function providers(user) {
    var ids = (user && user.identities) || [], p = { email: false, google: false, legacy: false, gmail: '' };
    ids.forEach(function (i) {
      var em = (i.identity_data && i.identity_data.email) || '';
      if (i.provider === 'google') { p.google = true; p.gmail = em; }
      if (i.provider === 'email') { if (isLegacy(em || (user && user.email))) p.legacy = true; else p.email = true; }
    });
    if (!ids.length && user && user.email) { if (isLegacy(user.email)) p.legacy = true; else p.email = true; }
    return p;
  }
  function renderMethods(user) {
    var p = providers(user), parts = [];
    if (p.google) parts.push('Google ✓' + (p.gmail ? ' (' + p.gmail + ')' : ''));
    if (p.email) parts.push('E-mail ✓' + (user && user.email && !isLegacy(user.email) ? ' (' + user.email + ')' : ''));   /* 0.0.6 */
    if (p.legacy) parts.push(bi('логін і пароль', 'login & password'));
    text('acc-methods', bi('Способи входу: ', 'Sign-in methods: ') + (parts.join(' · ') || '—'));
    show('acc-link-google', !p.google);
    var waiting = !!(user && user.new_email);
    show('acc-link-email', p.legacy && !p.email && !waiting);
    if (waiting && p.legacy) {      /* код на нову адресу вже надіслано — дати його ввести навіть після перезавантаження */
      show('acc-attach', true); show('acc-attach-code-row', true); show('acc-attach-verify', true);
      if (!val('acc-attach-email')) setVal('acc-attach-email', user.new_email);
    }
  }
  function showLoggedIn(user, profile) {
    currentUserId = user ? user.id : null; currentUser = user || null;
    if (profile !== undefined) lastProfile = profile;
    toggle(true);
    var email = (user && user.email) || '', login = lastProfile && lastProfile.login;
    /* 0.0.6: спершу імʼя з профілю (його вводять при створенні акаунта), адреса — у списку способів входу */
    text('acc-current-login', login || (isLegacy(email) ? email.replace(LEGACY, '') : email) || '—');
    text('acc-current-id', user ? user.id : '—');
    var ok = !!(user && user.email_confirmed_at) && !isLegacy(email);
    var vEl = $('acc-verified');
    if (vEl) {
      vEl.textContent = isLegacy(email) ? bi('· старий логін', '· legacy login') : ok ? bi('· e-mail підтверджено', '· e-mail verified') : bi('· e-mail не підтверджено', '· e-mail not verified');
      vEl.style.color = ok ? 'var(--g)' : 'var(--y)';
    }
    renderMethods(user);
    setTexts();
    if (window.SX_ID && SX_ID.applyRemoteProfile && profile !== undefined) SX_ID.applyRemoteProfile(profile);
    renderDevices();
  }
  function showLoggedOut() {
    currentUserId = null; currentUser = null; lastProfile = null;
    toggle(false); setTexts();
    var hb = $('acc-hold'); if (hb) hb.remove();   /* 0.0.4 */
  }
  function setTexts() {
    var s = $('acc-send');
    if (s && !resendTimer) s.textContent = (pending.kind === 'login' && pending.email) ? bi('Надіслати ще раз', 'Send again')
      : (mode === 'create' ? bi('Створити акаунт', 'Create account') : bi('Надіслати код', 'Send code'));   /* 0.0.6 */
    var ml = $('acc-mode-login'), mc = $('acc-mode-create'), nn = $('acc-name');
    if (ml) ml.textContent = bi('Увійти', 'Sign in');
    if (mc) mc.textContent = bi('Створити акаунт', 'Create account');
    if (nn) nn.placeholder = bi('імʼя або позивний', 'name or call sign');
    var na = $('acc-new-acc'); if (na) na.textContent = bi('Створити інший акаунт', 'Create another account');
    var o = $('acc-out-others');
    if (o && !armOthers) o.textContent = bi('Вийти на інших пристроях', 'Sign out other devices');
    var l = $('acc-login'); if (l) l.placeholder = bi('логін або e-mail', 'login or e-mail');
    var pw = $('acc-password'); if (pw) pw.placeholder = bi('пароль', 'password');
  }
  function ago(ts) {
    var t = Date.parse(ts || ''); if (!t) return '—';
    var m = Math.max(0, Math.round((Date.now() - t) / 60000));
    if (m < 2) return bi('щойно', 'just now');
    if (m < 60) return m + bi(' хв тому', ' min ago');
    var h = Math.round(m / 60); if (h < 48) return h + bi(' год тому', ' h ago');
    return Math.round(h / 24) + bi(' дн тому', ' d ago');
  }
  function renderDevices() {
    var box = $('acc-devices'), c = client();
    if (!box || !c || !currentUserId) return;
    var seq = ++devSeq;
    Promise.resolve(c.from('mem7_devices').select('device_id,label,platform,last_seen').order('last_seen', { ascending: false }).limit(20))
      .then(function (res) {
        if (seq !== devSeq) return;
        if (!res || res.error) { box.textContent = bi('Список пристроїв недоступний: ', 'Device list unavailable: ') + String((res && res.error && (res.error.message || res.error.code)) || ''); return; }
        var rows = res.data || [], me = (window.SBSYNC && SBSYNC.device) || '';
        if (!rows.length) { box.textContent = bi('Ще жодного — пристрій зʼявиться після першої синхронізації.', 'None yet — a device appears after its first sync.'); return; }
        box.textContent = '';
        rows.forEach(function (r) {
          var row = document.createElement('div'); row.className = 'acc-dev' + (r.device_id === me ? ' me' : '');
          var b = document.createElement('b'); b.textContent = r.label || r.platform || '—';
          var sp = document.createElement('span');
          sp.textContent = ' · ' + ago(r.last_seen) + (r.device_id === me ? bi(' · цей пристрій', ' · this device') : '');
          row.appendChild(b); row.appendChild(sp); box.appendChild(row);
        });
      }, function () { if (seq === devSeq) box.textContent = bi('Список пристроїв недоступний.', 'Device list unavailable.'); });
  }

  /* ── профіль (як в 1.x) ──────────────────────────────────────────────── */
  function fetchProfile(userId) {
    var c = client();
    if (!c) return Promise.resolve(null);
    return Promise.resolve(c.from('profiles').select('login,nickname').eq('id', userId).single())
      .then(function (res) { return res && res.data ? res.data : null; })
      .catch(function () { return null; });
  }
  var _pushTimer = null, _pushPatch = {};
  function pushProfile(fields) {
    var c = client();
    if (!c || !currentUserId || !fields) return Promise.resolve(false);
    /* 0.0.6: поля накопичуються. Раніше другий виклик у межах 700 мс скасовував перший разом з його полями —
       при створенні акаунта nickname губився, бо слідом ішов виклик лише з login. */
    if (fields.login) _pushPatch.login = fields.login;
    if (fields.nickname) _pushPatch.nickname = fields.nickname;
    var patch = _pushPatch;
    if (!Object.keys(patch).length) return Promise.resolve(false);
    if (patch.login && currentUser && isLegacy(currentUser.email)) text('acc-current-login', patch.login);
    clearTimeout(_pushTimer);
    return new Promise(function (resolve) {
      _pushTimer = setTimeout(function () {
        patch.updated_at = new Date().toISOString();
        _pushPatch = {};   /* 0.0.6 */
        Promise.resolve(c.from('profiles').update(patch).eq('id', currentUserId))
          .then(function (res) {
            if (res && res.error) { console.warn('SXAccount.pushProfile:', res.error.message); resolve(false); return; }
            resolve(true);
          })
          .catch(function () { resolve(false); });
      }, 700);
    });
  }

  /* ── після входу: пристрій у список акаунта + памʼять одразу ──────────── */
  function bootDevice(uid) {
    var now = Date.now();
    /* supabase-js повторює SIGNED_IN і при поверненні на вкладку — не частіше раза на 5 хв */
    if (lastBoot.uid === uid && now - lastBoot.at < 300000) return;
    lastBoot = { uid: uid, at: now };
    setTimeout(function () {
      var p = null;
      try { if (window.SBSYNC && SBSYNC.register) p = SBSYNC.register(); } catch (e) {}
      try { if (window.SBSYNC && SBSYNC.sync) SBSYNC.sync(); } catch (e) {}
      Promise.resolve(p).then(function () { setTimeout(renderDevices, 400); }, function () {});
    }, 300);
  }
  function onUser(user, event) {
    currentUserId = user.id; currentUser = user;
    /* 0.0.6: імʼя з форми створення — у профіль нового акаунта */
    if (pendingName) {
      var nm = pendingName; pendingName = '';
      try { pushProfile({ login: nm, nickname: nm }); } catch (e) {}
      try { if (window.SX_ID && SX_ID.setLogin) SX_ID.setLogin(nm); } catch (e) {}
    }
    fetchProfile(user.id).then(function (profile) { showLoggedIn(user, profile); });
    if (event === 'SIGNED_IN') { bootDevice(user.id); if (mode === 'create') setMode('login'); }
  }

  function init() {
    var c = client();
    mountCss(); wire(); setTexts(); observeLang();
    if (!c) { showLoggedOut(); setMsg(bi('Модуль акаунта не завантажився. Потрібен інтернет.', 'The account module did not load. Internet is required.'), true); return; }
    var urlErr = readUrlError(), hadCode = /[?&]code=/.test(location.search);
    Promise.resolve(c.auth.initialize ? c.auth.initialize() : null).catch(function (e) { return { error: e }; })
      .then(function (r) {
        return Promise.resolve(c.auth.getSession()).then(function (s) { return { init: r, session: s && s.data && s.data.session }; });
      })
      .then(function (x) {
        cleanUrl();
        if (x.session && x.session.user) onUser(x.session.user, 'INITIAL_SESSION'); else showLoggedOut();
        if (urlErr) setMsg(errText(urlErr), true);
        else if (hadCode && x.init && x.init.error) setMsg(errText(x.init.error), true);
        else if (hadCode && !x.session) setMsg(errText({ code: 'oauth_unfinished' }), true);
        if (urlErr || (hadCode && ((x.init && x.init.error) || !x.session))) revealCard();   /* 0.0.4 */
      })
      .catch(function () { cleanUrl(); showLoggedOut(); });
    c.auth.onAuthStateChange(function (event, session) {
      /* поза колбеком: виклики Supabase всередині onAuthStateChange можуть заблокувати клієнт */
      setTimeout(function () {
        if (session && session.user) onUser(session.user, event);
        else showLoggedOut();
      }, 0);
    });
  }

  /* ── 0.0.6: режим картки. Раніше кнопка була одна й «Надіслати код» мовчки створювала акаунт на будь-яку
     адресу — друкарська помилка в адресі давала новий порожній акаунт замість повідомлення. ── */
  function setMode(m) {
    mode = (m === 'create') ? 'create' : 'login';
    var l = $('acc-mode-login'), c = $('acc-mode-create');
    if (l) l.className = mode === 'login' ? 'on' : '';
    if (c) c.className = mode === 'create' ? 'on' : '';
    show('acc-name-row', mode === 'create');
    show('acc-code-row', false); show('acc-verify', false);
    pending = { email: '', sentAt: 0, kind: '' };
    clearInterval(resendTimer); resendTimer = null; var s = $('acc-send'); if (s) s.disabled = false;
    setMsg(''); setTexts();
    var f = $(mode === 'create' ? 'acc-name' : 'acc-email'); if (f) { try { f.focus(); } catch (e) {} }
  }
  function mode_() { return mode; }
  /* Supabase на невідому адресу з shouldCreateUser:false відповідає otp_disabled з текстом «Signups not allowed for otp».
     Той самий код буває, коли вхід кодом вимкнено в проєкті, — тому розрізняємо за текстом. */
  function isNoUser(e) {
    var msg = String((e && (e.message || e.msg || e.error_description)) || '');
    return /signups?\s+not\s+allowed/i.test(msg) || /user\s+not\s+found/i.test(msg);
  }
  function createAnother() {
    var c = client();
    Promise.resolve(c ? c.auth.signOut({ scope: 'local' }) : null).catch(function () {}).then(function () {
      setMode('create');
      setMsg(bi('Створюємо окремий акаунт. Памʼять цього пристрою лишається тут — після входу її можна перенести або залишити.',
                'Creating a separate account. This device keeps its memory — after signing in you can move it or leave it.'));
    });
  }
  /* ── 0.0.4: показати картку акаунта. Оболонка sx2 після завантаження відкриває чат, тож помилка повернення
     з Google чи з посилання в листі раніше писалась у сховану картку — людина не бачила нічого. ── */
  function revealCard() {
    var tries = 0;
    (function later() {
      /* оболонка стартує через 300 мс після DOMContentLoaded і сама відкриває чат — дочекатись її (#sx2-bar), інакше вона перебʼє */
      if (window.SXSHELL && !$('sx2-bar') && tries++ < 30) { setTimeout(later, 150); return; }
      setTimeout(function () {
        try { if (window.SXSHELL && SXSHELL.go) SXSHELL.go('home', 'lobby'); else if (window.SXDOCK && SXDOCK.open) SXDOCK.open('home', 'lobby'); } catch (e) {}
        setTimeout(function () { var cd = $('account-card'); if (cd && cd.scrollIntoView) { try { cd.scrollIntoView({ block: 'start' }); } catch (e) {} } }, 450);
      }, 150);
    })();
  }
  /* ── 0.0.7-p2: SBSYNC призупинив синхронізацію. Вибір — за людиною; згода привʼязана до того, що показано (від кого, кому, скільки записів). ── */
  var holdInfo = null;
  function sh8(u) { return u ? String(u).slice(0, 8) + '…' : '—'; }
  function xferErr(code) {
    var m = {
      OFFLINE: bi('немає мережі', 'no network'), LOCKED: bi('перенесення вже йде в іншому вікні', 'a transfer is already running in another window'),
      ACCOUNT_CHANGED: bi('змінився акаунт', 'the account changed'), BACKUP_FAILED: bi('не вдалося зберегти резервну копію (мало місця у сховищі)', 'could not save a backup copy (storage is full)'),
      CONSENT_STALE: bi('записів стало менше, ніж було показано', 'there are fewer records than were shown'), CONSENT_MISMATCH: bi('дані змінились — перевір і підтверди ще раз', 'the data changed — check and confirm again'),
      VERIFY_FAILED: bi('сервер не підтвердив усі записи', 'the server did not confirm all records')
    };
    return m[code] || String(code || '');
  }
  function holdNotice(on, info) {
    var box = $('acc-hold');
    if (!on) { if (box) box.remove(); return; }
    if (info) holdInfo = { reason: info.reason, from: info.from, to: info.to, count: info.count };   /* копия: согласие = то, что показано, а не живой объект */
    var host = $('acc-msg2'); if (!host || !host.parentNode) return;
    if (!box) {
      box = document.createElement('div'); box.id = 'acc-hold'; box.className = 'hint';
      box.style.cssText = 'border:1px solid var(--y);border-radius:10px;padding:10px 12px;margin:8px 0';
      var p = document.createElement('div'); p.className = 't'; p.style.marginBottom = '8px';
      var b = document.createElement('button'); b.type = 'button'; b.className = 'btn xs';
      b.addEventListener('click', function () {
        var sent = holdInfo; b.disabled = true;
        Promise.resolve(window.SBSYNC && SBSYNC.adopt ? SBSYNC.adopt(sent) : false).then(function (ok) {
          b.disabled = false;
          if (ok) { holdNotice(false); setMsg(bi('Памʼять перенесено й перевірено на сервері: ', 'Memory moved and verified on the server: ') + (sent && sent.count) + bi(' записів. Копія лишилась у резервному сховищі пристрою.', ' records. A copy stays in the device backup.')); }
          else { var st = (window.SBSYNC && SBSYNC.status && SBSYNC.status()) || {}; setMsg(bi('Перенесення не завершено: ', 'Transfer not completed: ') + xferErr(st.transferErr) + bi('. Власника не змінено, нічого не видалено.', '. Owner unchanged, nothing deleted.'), true); }
        }, function () { b.disabled = false; });
      });
      box.appendChild(p); box.appendChild(b); host.parentNode.insertBefore(box, host);
    }
    var h = holdInfo || {}, t = box.querySelector('.t'), btn = box.querySelector('button');
    if (h.reason === 'unknown') {
      t.textContent = bi('Не вдалося визначити акаунт за токеном входу. Синхронізацію призупинено. Увійди ще раз.', 'The account could not be determined from the sign-in token. Sync is paused. Sign in again.');
      btn.hidden = true; return;
    }
    btn.hidden = false;
    var cnt = (h.count || 0) + bi(' записів', ' records');
    t.textContent = (h.reason === 'unclaimed'
      ? bi('На пристрої є памʼять (' + cnt + '), яка ще не привʼязана до жодного акаунта. ', 'This device holds memory (' + cnt + ') not yet linked to any account. ')
      : bi('На пристрої є локальна памʼять акаунта ' + sh8(h.from) + ' (' + cnt + '). ', 'This device holds local memory of account ' + sh8(h.from) + ' (' + cnt + '). ')) +
      bi('Синхронізацію призупинено. Якщо це твоя памʼять — скопіюй її в акаунт ' + sh8(h.to) + ': спершу буде збережено резервну копію, потім запис і перевірка на сервері. Нічого не видаляється. Якщо ні — увійди назад в інший акаунт.',
         'Sync is paused. If this is your memory, copy it into account ' + sh8(h.to) + ': a backup is saved first, then written and verified on the server. Nothing is deleted. If not, sign back into the other account.');
    btn.textContent = bi('Скопіювати памʼять в цей акаунт', 'Copy memory into this account');
  }
  window.addEventListener('sbsync:hold', function (ev) { holdNotice(true, ev && ev.detail); });
  window.addEventListener('sbsync:ok', function () { holdNotice(false); });

  /* ── вхід кодом з e-mail ──────────────────────────────────────────────── */
  function cooling(kind, email) {
    if (pending.kind === kind && pending.email === email && Date.now() - pending.sentAt < RESEND_MS) {
      setMsg(bi('Новий код можна надіслати через ', 'A new code can be sent in ') + Math.ceil((RESEND_MS - (Date.now() - pending.sentAt)) / 1000) + bi(' с.', ' s.'), true);
      return true;
    }
    return false;
  }
  function tickResend() {
    var s = $('acc-send'); clearInterval(resendTimer);
    resendTimer = setInterval(function () {
      var left = Math.ceil((RESEND_MS - (Date.now() - pending.sentAt)) / 1000);
      if (left <= 0 || pending.kind !== 'login') { clearInterval(resendTimer); resendTimer = null; if (s) s.disabled = false; setTexts(); return; }
      if (s) { s.disabled = true; s.textContent = bi('Ще раз через ', 'Again in ') + left + bi(' с', ' s'); }
    }, 1000);
  }
  async function sendCode() {
    var c = client(); if (!c) return;
    var email = val('acc-email').trim().toLowerCase();
    if (!validEmail(email)) { setMsg(bi('Введи справжню адресу e-mail.', 'Enter a real e-mail address.'), true); return; }
    if (cooling('login', email)) return;
    setMsg(bi('Надсилаю код…', 'Sending the code…'));
    var creating = (mode === 'create');   /* 0.0.6 */
    var opts = { shouldCreateUser: creating };
    if (httpOrigin()) opts.emailRedirectTo = appUrl();
    if (creating) {
      var nm = val('acc-name').trim().slice(0, 64);
      if (nm) opts.data = { full_name: nm };
      pendingName = nm;
      /* чи вільна адреса: код для входу піде лише наявному користувачу */
      var pr; try { pr = await c.auth.signInWithOtp({ email: email, options: { shouldCreateUser: false } }); } catch (e) { pr = { error: e }; }
      if (!(pr && pr.error)) {
        pendingName = ''; mode = 'login'; setMode('login');
        pending = { email: email, sentAt: Date.now(), kind: 'login' };
        setVal('acc-email', email);
        show('acc-code-row', true); show('acc-verify', true);
        setMsg(bi('Ця адреса вже має акаунт — надіслали код для входу в нього.', 'This address already has an account — we sent a sign-in code for it.'));
        tickResend(); return;
      }
      if (!isNoUser(pr.error)) { setMsg(errText(pr.error), true); return; }
    }
    var r; try { r = await c.auth.signInWithOtp({ email: email, options: opts }); } catch (e) { r = { error: e }; }
    if (r && r.error) {
      if (!creating && isNoUser(r.error)) {
        setMsg(bi('Акаунта з такою адресою немає. Перевір адресу або натисни «Створити акаунт».',
                  'There is no account with this address. Check it or tap "Create account".'), true);
        var cb = $('acc-mode-create'); if (cb) { try { cb.focus(); } catch (e) {} }
        return;
      }
      setMsg(errText(r.error), true); return;
    }
    pending = { email: email, sentAt: Date.now(), kind: 'login' };
    show('acc-code-row', true); show('acc-verify', true);
    setMsg((creating ? bi('Створюємо акаунт. Код надіслано на ', 'Creating the account. Code sent to ') : bi('Код надіслано на ', 'Code sent to ')) + email +
           bi('. Введи цифри з листа (якщо в листі лише посилання — відкрий його в цьому ж браузері).',
              '. Enter the digits from the e-mail (if it only has a link, open it in this same browser).'));   /* 0.0.4 + 0.0.6 */
    var ci = $('acc-code'); if (ci) { try { ci.focus(); } catch (e) {} }
    tickResend();
  }
  async function verifyCode() {
    var c = client(); if (!c) return;
    var email = (pending.kind === 'login' && pending.email) ? pending.email : val('acc-email').trim().toLowerCase();
    var code = digits(val('acc-code'));
    if (!validEmail(email)) { setMsg(bi('Спершу введи e-mail і надішли код.', 'Enter your e-mail and send the code first.'), true); return; }
    if (code.length < 6) { setMsg(bi('Введи код із листа — щонайменше 6 цифр.', 'Enter the code from the e-mail — at least 6 digits.'), true); return; }
    setMsg(bi('Перевіряю…', 'Verifying…'));
    var r; try { r = await c.auth.verifyOtp({ email: email, token: code, type: 'email' }); } catch (e) { r = { error: e }; }
    if (r && r.error) { setMsg(errText(r.error), true); return; }
    setVal('acc-code', ''); pending = { email: '', sentAt: 0, kind: '' };
    clearInterval(resendTimer); resendTimer = null; var s = $('acc-send'); if (s) s.disabled = false;
    show('acc-code-row', false); show('acc-verify', false); setMsg('');
  }

  /* ── Google ───────────────────────────────────────────────────────────── */
  function googleReady() {
    if (!httpOrigin()) {
      setMsg(bi('Google працює, коли SYNTHES відкрито за https-адресою (напр. synthes-one.pages.dev). Тут увійди кодом з e-mail.',
                'Google works when SYNTHES is opened from its https address (e.g. synthes-one.pages.dev). Here, use the e-mail code.'), true);
      return Promise.resolve(false);
    }
    /* заздалегідь: якщо провайдер вимкнено, Supabase покаже голий JSON на своєму домені замість повернення в застосунок */
    return fetch(SUPABASE_URL + '/auth/v1/settings', { headers: { apikey: SUPABASE_ANON_KEY } })
      .then(function (r) { return r.ok ? r.json() : null; }, function () { return null; })
      .then(function (st) {
        if (st && st.external && st.external.google === false) { setMsg(errText({ code: 'provider_disabled' }), true); return false; }
        return true;
      });
  }
  async function google() {
    var c = client(); if (!c) return;
    if (!(await googleReady())) return;
    setMsg(bi('Відкриваю Google…', 'Opening Google…'));
    var r; try { r = await c.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: appUrl(), queryParams: { prompt: 'select_account' } } }); } catch (e) { r = { error: e }; }
    if (r && r.error) setMsg(errText(r.error), true);
  }
  async function linkGoogle() {
    var c = client(); if (!c || !currentUserId) return;
    if (!(await googleReady())) return;
    setMsg(bi('Відкриваю Google для привʼязки…', 'Opening Google to link…'));
    var r; try { r = await c.auth.linkIdentity({ provider: 'google', options: { redirectTo: appUrl(), queryParams: { prompt: 'select_account' } } }); } catch (e) { r = { error: e }; }
    if (r && r.error) setMsg(errText(r.error), true);
  }

  /* ── справжній e-mail для старого акаунта (той самий ID, уся памʼять лишається) ── */
  function attachEmail() { show('acc-attach', true); var i = $('acc-attach-email'); if (i) { try { i.focus(); } catch (e) {} } }
  async function attachSend() {
    var c = client(); if (!c || !currentUserId) return;
    var email = val('acc-attach-email').trim().toLowerCase();
    if (!validEmail(email)) { setMsg(bi('Введи справжню адресу e-mail.', 'Enter a real e-mail address.'), true); return; }
    if (cooling('attach', email)) return;
    setMsg(bi('Надсилаю код на ', 'Sending a code to ') + email + '…');
    var r; try { r = await c.auth.updateUser({ email: email }, httpOrigin() ? { emailRedirectTo: appUrl() } : undefined); } catch (e) { r = { error: e }; }
    if (r && r.error) { setMsg(errText(r.error), true); return; }
    pending = { email: email, sentAt: Date.now(), kind: 'attach' };
    show('acc-attach-code-row', true); show('acc-attach-verify', true);
    setMsg(bi('Код надіслано. Введи його нижче.', 'Code sent. Enter it below.'));
  }
  async function attachVerify() {
    var c = client(); if (!c || !currentUserId) return;
    var email = (pending.kind === 'attach' && pending.email) ? pending.email : val('acc-attach-email').trim().toLowerCase();
    var code = digits(val('acc-attach-code'));
    if (code.length < 6) { setMsg(bi('Введи код із листа — щонайменше 6 цифр.', 'Enter the code from the e-mail — at least 6 digits.'), true); return; }
    var r; try { r = await c.auth.verifyOtp({ email: email, token: code, type: 'email_change' }); } catch (e) { r = { error: e }; }
    if (r && r.error) { setMsg(errText(r.error), true); return; }
    /* 0.0.4: при «Secure email change» Supabase відповідає 200 і на ПЕРШЕ з двох підтверджень — друге пішло на стару
       адресу @synthes.local, куди лист не дійде. Раніше тут показувалось «E-mail привʼязано», хоча адреса не змінилась. */
    var nu = r && r.data && r.data.user;
    if (!nu) { try { var g0 = await c.auth.getUser(); nu = g0 && g0.data && g0.data.user; } catch (e) {} }
    if (!nu || String(nu.email || '').toLowerCase() !== email) {
      if (nu) showLoggedIn(nu);
      setMsg(bi('Код прийнято, але адресу ще не змінено: Supabase чекає підтвердження і зі старої адреси, а на @synthes.local лист не дійде. Вимкни Authentication → Sign In / Providers → Email → «Secure email change» і надішли код ще раз.',
                'Code accepted, but the address has not changed yet: Supabase also waits for the old address, and @synthes.local cannot receive mail. Turn off Authentication → Sign In / Providers → Email → "Secure email change" and send the code again.'), true);
      return;
    }
    pending = { email: '', sentAt: 0, kind: '' }; setVal('acc-attach-code', '');
    show('acc-attach', false);
    setMsg(bi('E-mail привʼязано. Тепер ним можна входити на будь-якому пристрої.', 'E-mail linked. You can now use it to sign in on any device.'));
    try { var u = await c.auth.getUser(); if (u && u.data && u.data.user) showLoggedIn(u.data.user); } catch (e) {}
  }

  /* ── старий вхід (логін і пароль) ─────────────────────────────────────── */
  async function signUp() {
    /* 2.0: нові акаунти — лише з підтвердженою адресою (код з e-mail або Google) */
    setMsg(bi('Нові акаунти — кодом з e-mail або через Google.', 'New accounts: e-mail code or Google.'), true);
  }
  async function signIn() {
    var c = client();
    if (!c) { setMsg(bi('Модуль акаунта не завантажився.', 'The account module did not load.'), true); return; }
    var login = val('acc-login').trim(), pass = val('acc-password');
    if (!login || !pass) { setMsg(bi('Введи логін і пароль.', 'Enter login and password.'), true); return; }
    setMsg(bi('Входжу…', 'Signing in…'));
    try {
      var r = await c.auth.signInWithPassword({ email: loginToEmail(login), password: pass });
      if (r.error) { setMsg(errText(r.error), true); return; }
      setVal('acc-password', ''); setMsg('');
    } catch (e) { setMsg(errText(e), true); }
  }

  /* ── вихід ────────────────────────────────────────────────────────────── */
  async function signOut() {
    var c = client();
    /* 2.0: лише цей пристрій. Типовий scope у supabase-js — 'global': раніше «Вийти» на телефоні виходило і на ПК */
    if (c) { try { await c.auth.signOut({ scope: 'local' }); } catch (e) {} }
  }
  async function signOutOthers() {
    var c = client(); if (!c || !currentUserId) return;
    var b = $('acc-out-others');
    if (!armOthers || Date.now() - armOthers > 5000) {     /* два натискання замість confirm(): не блокує сторінку на телефоні */
      armOthers = Date.now();
      if (b) b.textContent = bi('Точно? Натисни ще раз', 'Sure? Tap again');
      setTimeout(function () { if (armOthers && Date.now() - armOthers >= 5000) { armOthers = 0; setTexts(); } }, 5100);
      return;
    }
    armOthers = 0; setTexts();
    var r; try { r = await c.auth.signOut({ scope: 'others' }); } catch (e) { r = { error: e }; }
    if (r && r.error) { setMsg(errText(r.error), true); return; }
    setMsg(bi('Інші пристрої вийдуть з акаунта, щойно спливе їхній токен доступу (зазвичай до години).', 'Other devices will be signed out once their access token expires (usually within an hour).'));
  }

  function copyId() {
    var id = currentUserId || ''; if (!id) return;
    function done() { setMsg(bi('ID скопійовано — він потрібен для ALLOWED_USER_IDS у keeper-gateway.', 'ID copied — it goes into ALLOWED_USER_IDS of keeper-gateway.')); }
    function fallback() {
      try {
        var t = document.createElement('textarea'); t.value = id; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
        document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); done();
      } catch (e) { setMsg(id); }
    }
    try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(id).then(done, fallback); return; } } catch (e) {}
    fallback();
  }

  /* ── сесія для інших модулів (SBSYNC, sx-a3-bridge, SXSB, KEEPER-шлюз) ── */
  function sessionNow() {
    var c = client();
    if (!c) return Promise.resolve(null);
    return Promise.resolve(c.auth.getSession())
      .then(function (r) { return (r && r.data && r.data.session) || null; })
      .catch(function () { return null; });
  }
  function accessToken() { return sessionNow().then(function (s) { return s ? s.access_token : null; }); }

  /* ── оформлення, клавіші, мова ────────────────────────────────────────── */
  function mountCss() {
    if ($('sx-account-css')) return;
    var st = document.createElement('style'); st.id = 'sx-account-css';
    st.textContent =
      '#account-card .acc-google{width:100%;margin:6px 0 10px}' +
      '#acc-modes{display:flex;gap:6px;margin:4px 0 10px}' +   /* 0.0.6 */
      '#acc-modes button{flex:1;padding:8px 6px;border-radius:10px;border:1px solid var(--bdr);background:transparent;color:inherit;font:inherit;font-size:12px;cursor:pointer;opacity:.6}' +
      '#acc-modes button.on{border-color:var(--c);color:var(--c);opacity:1}' +
      '#account-card .acc-or{font-size:11px;letter-spacing:1px;text-transform:uppercase;opacity:.6;text-align:center;margin:2px 0 8px}' +
      '#account-card details{margin-top:10px}#account-card summary{cursor:pointer;font-size:12px;opacity:.75;padding:6px 0}' +
      '#account-card .acc-sub{font-size:11px;letter-spacing:1px;text-transform:uppercase;opacity:.6;margin:12px 0 4px}' +
      '#account-card .acc-dev{font-size:12px;padding:4px 0;border-bottom:1px solid rgba(255,255,255,.06)}' +
      '#account-card .acc-dev.me b{color:var(--c)}#account-card .acc-idline .btn{min-height:30px;padding:4px 10px;margin-left:6px}';
    document.head.appendChild(st);
  }
  function wire() {
    var map = { 'acc-email': sendCode, 'acc-code': verifyCode, 'acc-password': signIn, 'acc-attach-email': attachSend, 'acc-attach-code': attachVerify };
    Object.keys(map).forEach(function (id) {
      var el = $(id); if (!el || el.__sxWired) return; el.__sxWired = true;
      el.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); map[id](); }
      });
    });
  }
  function observeLang() {
    if (!window.MutationObserver) return;
    new MutationObserver(function () { if (currentUser) showLoggedIn(currentUser); else setTexts(); })
      .observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  }

  function selftest() {
    var rows = [], c = client();
    function t(n, ok, d) { rows.push({ test: n, ok: !!ok, detail: d || '' }); }
    t('01 клієнт Supabase створено', !!c);
    t('02 картка акаунта на місці', !!($('account-card') && $('acc-google') && $('acc-email') && $('acc-legacy')));
    t('03 стара адреса розпізнається', isLegacy('a@synthes.local') && !validEmail('a@synthes.local') && validEmail('me@gmail.com'));
    t('04 коди помилок перекладаються', errText({ code: 'email_address_not_authorized' }) !== 'email_address_not_authorized');
    t('05 повернення з Google: адреса застосунку', appUrl().indexOf('?') < 0 && appUrl().indexOf('#') < 0, appUrl());
    t('06 SBSYNC уміє реєструвати пристрій', !!(window.SBSYNC && SBSYNC.register));
    t('07 режим створення акаунта на місці', !!($('acc-mode-create') && $('acc-name') && $('acc-new-acc')));   /* 0.0.6 */
    t('08 невідома адреса розпізнається', isNoUser({ message: 'Signups not allowed for otp' }) && !isNoUser({ message: 'Email rate limit exceeded' }));
    return { ok: rows.every(function (r) { return r.ok; }), version: V, rows: rows };
  }

  window.SXAccount = {
    V: V,
    signUp: signUp, signIn: signIn, signOut: signOut, pushProfile: pushProfile,
    client: client, session: sessionNow, token: accessToken,
    userId: function () { return currentUserId; },
    user: function () { return currentUser; },
    url: SUPABASE_URL, publishable: SUPABASE_ANON_KEY,
    sendCode: sendCode, verifyCode: verifyCode, google: google, linkGoogle: linkGoogle,
    setMode: setMode, mode: mode_, createAnother: createAnother,   /* 0.0.6 */
    attachEmail: attachEmail, attachSend: attachSend, attachVerify: attachVerify,
    signOutOthers: signOutOthers, copyId: copyId, devices: renderDevices,
    errText: errText, selftest: selftest
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
