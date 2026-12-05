/* ═══ SXK3 · /к3 — СКРЫТАЯ КОМАНДА ПРИНУДИТЕЛЬНОЙ ТРИАДЫ (patch4) ══════════════════════
   «/к3 <вопрос>» (или «/k3 <вопрос>», регистр не важен) — один вопрос проходит через ТРИ модели
   активного амплуа: параллельные черновики → одно сведение основной моделью (слот 1).
   Политику и исполнение держит SXENGINE (planK3 / run, файл 46-amplua-engine/02b-k3-force.js).
   Здесь только разбор команды и ранний отказ:
     · команда не показывается в справке, подсказках и интерфейсе (selftest это проверяет);
     · перед отправкой — предпроверка: три разных доступных провайдера в слотах и лимит К3;
       нет — сообщение с причиной, вопрос не уходит, склад не подменяется;
     · обычное сообщение (без команды) этот модуль не меняет: take() возвращает null
       и снимает возможную «взведённую» команду, чтобы она не сработала на чужом запросе.
   Подключение: одна строка в sendMsg (перед цепочкой intercept). Откат: убрать её или SXK3.off().
   Состояние/лимит: SXENGINE.set('budgetK3', 0.30) · аудит: CORE.ARCHIVE «engine.k3». */
(function () {
  'use strict';
  if (window.SXK3) return;
  var V = '1.0.0', RX = /^\s*\/(?:к|k)3(?=\s|$)/i, on = true;
  function bi(u, e) { return window.SXCanon && SXCanon.bi ? SXCanon.bi(u, e) : u; }
  function say(t) { try { if (typeof appendMsg === 'function') appendMsg('assistant', t); } catch (e) {} }
  function parse(text) { var s = String(text == null ? '' : text); return RX.test(s) ? { text: s.replace(RX, '').trim() } : null; }
  /* null — не наша команда · false — обработано (отказ), sendMsg прекращает · {text} — отправлять этот вопрос */
  function take(text, hasAttach) {
    var E = window.SXENGINE, cmd = on ? parse(text) : null;
    if (!cmd) { try { if (E && E.disarmK3) E.disarmK3(); } catch (e) {} return null; }
    if (!E || !E.k3Preflight || !E.armK3) { say('⚠ К3: ' + bi('рушій амплуа недоступний.', 'the persona engine is unavailable.')); return false; }
    if (!cmd.text && !hasAttach) { say('⚠ К3: ' + bi('потрібне питання — «/к3 ваше питання».', 'a question is required — “/k3 your question”.')); return false; }
    var pre; try { pre = E.k3Preflight(cmd.text); } catch (e) { say('⚠ К3: ' + String((e && e.message) || e)); return false; }
    if (!pre.ok) { say('⚠ ' + pre.text); return false; }
    E.armK3(cmd.text);
    return cmd;
  }
  function selftest(quiet) {
    var rows = [], ok = true; function t(n, c, d) { rows.push({ test: n, ok: !!c, note: d || '' }); if (!c) ok = false; }
    t('/к3 питання', (parse('/к3 що таке MEM7?') || {}).text === 'що таке MEM7?');
    t('/К3 (верхній регістр)', (parse('/К3 x') || {}).text === 'x');
    t('/k3 (латиниця)', (parse('/k3 x') || {}).text === 'x');
    t('/K3 без питання', (parse('/K3') || {}).text === '');
    t('не команда: /к33, /к3x, к3, текст перед, //к3',
      !parse('/к33 x') && !parse('/к3x') && !parse('к3 x') && !parse('привіт /к3') && !parse('//к3 x'));
    t('звичайне повідомлення → null', (function () { var E = window.SXENGINE, ar = E && E.takeK3; return take('привіт, як справи?', false) === null; })());
    var clone = document.documentElement.cloneNode(true);
    [].slice.call(clone.querySelectorAll('script,style')).forEach(function (n) { n.remove(); });
    t('схована: у інтерфейсі й підказках немає «/к3», «/k3»', !/\/(?:к|k)3(?![\wЀ-ӿ])/i.test(clone.outerHTML));
    t('SXENGINE.k3Preflight / armK3 доступні', !!(window.SXENGINE && SXENGINE.k3Preflight && SXENGINE.armK3 && SXENGINE.planK3));
    if (!quiet && console.table) console.table(rows);
    return { ok: ok, version: V, rows: rows };
  }
  window.SXK3 = { V: V, parse: parse, take: take, selftest: selftest, off: function () { on = false; }, on: function () { on = true; } };
})();
