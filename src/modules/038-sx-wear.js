
/* ═══════════════════════════════════════════════════════════════════════════
   SYNTHES ONE · СЛОЙ 1 «WEAR» — время как износ (v1.1.0)

   Возраст SYNTHES = накопительная сумма токенов, прошедших через модель
   (вход + выход) за всё время. Не часы. Только растёт.

   Счётчик здесь НЕ заводится. Токены уже копит и сохраняет SX_ID.addUsage
   (sx_identity_v1: tokIn / tokOut / estimated), и через неё идут все три
   обращения к модели: чат (sendMsg), DREAMLAYER и разбор исходов SXOUT.
   Второй счётчик стал бы шестым местом учёта токенов, поэтому слой только
   ЧИТАЕТ SX_ID и добавляет то, чего там нет:
     · одно определение «возраста» для слоёв 2 и 5: SXWEAR.query().age;
     · проверку целостности (числа конечные, целые, неотрицательные;
       оценка не больше всего);
     · контроль монотонности: если возраст уменьшился между двумя query()
       (импорт бэкапа, ручная правка) — это видно в regressions.

   Ничего не пишет, не вешает обёрток и слушателей. Код SX_ID не менялся.
   Единица — токен так, как его считает SX_ID: usage провайдера, а если его
   нет — оценка estTokens (4 симв./ток. для ASCII, 2 — для остальных). Оценки
   SX_ID помечает сам; здесь они видны как estimated и exactShare.

   Чего слой НЕ делает (и не притворяется):
     · телефон и ПК считают каждый своё; общий возраст — после журнала (слой 3);
     · вход провайдера включает пересылаемую историю чата, поэтому длинный
       диалог «стареет» быстрее короткого — это износ, а не «прожитый опыт»;
     · токены вне SX_ID.addUsage (если появятся) сюда не попадают;
     · поведение не меняет — это слой 5. ingest не нужен: вход уже один.

   Диагностика: SXWEAR.query() · SXWEAR.selftest() · SYNTHES()
   Откат:       SXWEAR.off() или удалить этот <script> — больше ничего не
                зависит от слоя.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.SXWEAR) return;

  var V = '1.1.0';
  var IDKEY = 'sx_identity_v1';

  /* чистая функция: состояние SX_ID → показания износа */
  function read(s) {
    var issues = [];
    function field(name, legacyZero) {
      var v = s ? s[name] : undefined;
      if (v === undefined && legacyZero) return 0;         /* старая запись без поля */
      if (typeof v === 'number' && isFinite(v) && v >= 0) {
        if (Math.floor(v) !== v) issues.push(name + ' не целое');
        return Math.floor(v);
      }
      issues.push(name);
      return 0;
    }
    if (!s || typeof s !== 'object') {
      return { age: 0, in: 0, out: 0, estimated: 0, exact: 0, exactShare: null,
               valid: false, issues: ['нет источника'] };
    }
    var i = field('tokIn'), o = field('tokOut'), e = field('estimated', true);
    var age = i + o;
    if (e > age) { issues.push('estimated больше всего'); e = age; }
    return {
      age: age,                                   /* «секунд жизни» */
      in: i, out: o,
      estimated: e, exact: age - e,
      exactShare: age ? (age - e) / age : null,
      valid: issues.length === 0, issues: issues
    };
  }

  /* экземпляр над любым источником состояния (реальным или тестовым) */
  function create(getState) {
    var last = null, regressions = 0;
    function query() {
      var st = null;
      try { st = getState(); } catch (e) { st = null; }
      var r = read(st);
      if (r.valid) {                              /* в монотонности участвуют только целые показания */
        if (last !== null && r.age < last) regressions++;
        last = r.age;
      }
      r.regressions = regressions;
      r.source = st ? 'SX_ID' : null;
      r.v = V;
      return r;
    }
    return { query: query };
  }

  var real = create(function () { return (window.SX_ID && window.SX_ID.get) ? window.SX_ID.get() : null; });

  /* самотест: логика на подставных данных + чтение реального SX_ID (без записи) */
  function selftest() {
    var rows = [], ok = true, r, q, st, w, a1, a2, a3;
    function t(n, c, note) { rows.push({ test: n, ok: !!c, note: note || '' }); if (!c) ok = false; }
    function has(x, name) { return x.issues.join('|').indexOf(name) >= 0; }

    r = read({ tokIn: 100, tokOut: 50, estimated: 30 });
    t('возраст = вход + выход', r.age === 150 && r.in === 100 && r.out === 50);
    t('точные = всего − оценка', r.exact === 120 && r.estimated === 30 && r.exactShare === 0.8);
    t('корректное состояние valid', r.valid === true && r.issues.length === 0);

    r = read({ tokIn: 0, tokOut: 0, estimated: 0 });
    t('пустое состояние: возраст 0, доля null', r.age === 0 && r.exactShare === null && r.valid);
    r = read({ tokIn: 10, tokOut: 5 });
    t('старая запись без estimated читается как 0', r.valid && r.estimated === 0 && r.age === 15);

    t('NaN обнаруживается', has(read({ tokIn: NaN, tokOut: 5, estimated: 0 }), 'tokIn'));
    t('отрицательное обнаруживается', has(read({ tokIn: 5, tokOut: -1, estimated: 0 }), 'tokOut'));
    t('строка вместо числа обнаруживается', has(read({ tokIn: '12', tokOut: 5, estimated: 0 }), 'tokIn'));
    t('нецелое обнаруживается', has(read({ tokIn: 1.5, tokOut: 0, estimated: 0 }), 'не целое'));
    r = read({ tokIn: 10, tokOut: 5, estimated: 99 });
    t('оценка больше всего: флаг и обрезка до возраста',
      !r.valid && has(r, 'estimated больше') && r.estimated === 15 && r.exact === 0);
    t('нет источника: valid=false, не исключение', read(null).valid === false && read(undefined).age === 0);

    st = { tokIn: 0, tokOut: 0, estimated: 0 };
    w = create(function () { return st; });
    a1 = w.query().age;
    st.tokIn = 100; a2 = w.query().age;
    st.tokOut = 50; a3 = w.query().age;
    t('возраст растёт вместе со счётчиками SX_ID', a1 === 0 && a2 === 100 && a3 === 150);
    t('без падений regressions = 0', w.query().regressions === 0);
    st.tokIn = 10;
    q = w.query();
    t('падение возраста фиксируется', q.age === 60 && q.regressions === 1);
    t('повторный query без изменений не дублирует падение', w.query().regressions === 1);
    st.tokIn = NaN;
    q = w.query();
    t('битое показание не портит счёт регрессий', !q.valid && q.regressions === 1);
    st.tokIn = 200;
    q = w.query();
    t('после починки: возраст 250, новых регрессий нет', q.age === 250 && q.regressions === 1);
    t('ошибка источника не роняет query', create(function () { throw new Error('x'); }).query().valid === false);

    q = real.query();
    t('источник найден: SX_ID', q.source === 'SX_ID');
    t('SX_ID.addUsage на месте (единственный вход токенов)',
      !!(window.SX_ID && typeof window.SX_ID.addUsage === 'function'));
    t('счётчики SX_ID целые и неотрицательные', q.valid, q.issues.join(', '));
    st = null;
    try { st = (window.LS && window.LS.get) ? window.LS.get(IDKEY) : null; } catch (e) { st = null; }
    t('возраст переживёт перезагрузку: запись ' + IDKEY + ' совпадает с памятью',
      !st || (st.tokIn + st.tokOut) === q.age,
      st ? '' : 'запись не найдена или LS недоступен — проверка пропущена');

    return { ok: ok, rows: rows, version: V };
  }

  window.SXWEAR = {
    V: V,
    query: real.query,
    selftest: selftest,
    off: function () { delete window.SXWEAR; console.log('[SXWEAR] снят · SX_ID и его счётчики не тронуты'); return true; }
  };
})();
