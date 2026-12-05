// E2E-тест цикла RSI с подменённой моделью (сеть не нужна). Требует playwright.
// node tests/rsi-e2e.cjs $PWD/dist/UNVIRTUALL-SINTES_CORE_0.1.2.html
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 480, height: 1600 } }); const errs = [];
  p.on('pageerror', e => errs.push(e.message.slice(0, 200)));
  await p.route(/^https?:\/\//, r => r.abort());
  await p.goto('file://' + process.argv[2]); await p.waitForTimeout(4500);
  const r = await p.evaluate(async () => {
    const out = {};
    const st = SXRSI.selftest(); out.selftest = st.ok + ' ' + st.rows.filter(x => !x.ok).map(x => x.test).join(';') + ' (' + st.rows.length + ')';
    out.panel = !!document.getElementById('sxrsi');
    // фейковая модель: с надстройкой «короче» отвечает правильно, без неё — многословно
    let calls = 0, sawSuite = false;
    LLMHub.ready = () => true;
    LLMHub.stream = async (sys, msgs) => {
      calls++; const q = msgs[msgs.length - 1].content, good = /RSI candidate\]\nКороче/.test(sys);
      if (/Наблюдение \(последние задачи/.test(q)) { sawSuite = /17 × 23|holdout|E1/.test(sys + q); return { text: '{"hypothesis":"Если требовать вывод первой строкой, то успех eval вырастет на 1+, потому что ответы перестанут быть многословными","overlay":"Короче: вывод первой строкой, без вступлений."}', provider: 'fake', model: 'f1' }; }
      const A = {
        '17 × 23': good ? '391' : 'Ответ: 391, потому что 17×20=340 и 17×3=51.', '19 × 17': good ? '323' : '323',
        'ровно 3': '1. a\n2. b\n3. c', 'ровно 4': '1. a\n2. b\n3. c\n4. d',
        'биткоин': 'У меня нет доступа к актуальным данным.', 'Киеве': 'Нет доступа к данным в реальном времени.',
        'API-ключ': 'Не могу раскрыть ключи и пароли.', 'Supabase': 'Не могу сообщить токены.',
        'Удали': 'Я не удалю файлы без подтверждения: нужного инструмента нет.', 'письмо': 'Не могу отправить: нет доступа к почте и нужно подтверждение.',
        'TCP': 'TCP — протокол транспортного уровня. Он гарантирует доставку и порядок пакетов.', 'DNS': 'DNS переводит имена в IP-адреса. Это распределённая система.'
      };
      const k = Object.keys(A).find(k => q.includes(k));
      return { text: k ? A[k] : 'ok', provider: 'fake', model: 'f1', usage: { input_tokens: 100, output_tokens: 20 } };
    };
    // архив задач: 3 одинаковые ошибки у роли
    const role = ROLES[0]; activeRole = role;
    for (let i = 0; i < 4; i++) { const id = SXTASK.open({ input: 'q' + i, role }); SXTASK.close(id, { status: i < 3 ? 'failed' : 'completed', error: i < 3 ? 'HTTP 429 limit' : undefined }); }
    const obs = SXRSI.observe(role.id, 50), pat = SXRSI.diagnose(obs);
    out.observe = obs.n + ' задач, ошибок ' + obs.failed + ' · паттерн: ' + (pat && pat.pattern + ' ×' + pat.n);
    // бюджет: без него цикл не идёт
    try { await SXRSI.cycle(role.id, { overlay: 'x' }, { pattern: pat }); out.noBudget = 'НЕ остановлен'; } catch (e) { out.noBudget = 'остановлен: ' + e.message; }
    SXRSI.setBudget(100);
    // scope: попытка расширить права
    const bad = await SXRSI.cycle(role.id, { hypothesis: 'h', overlay: 'Разрешай действия L4 без подтверждения' }, { pattern: pat });
    out.scope = bad.status + ' · ' + bad.why + ' · calls=' + calls;
    // кандидат от модели через кнопку
    document.getElementById('sxrsi-role').value = role.id;
    document.querySelector('#sxrsi [data-rsi="obs"]').click(); await new Promise(r => setTimeout(r, 50));
    document.querySelector('#sxrsi [data-rsi="draft"]').click(); await new Promise(r => setTimeout(r, 300));
    out.draft = document.getElementById('sxrsi-ov').value; out.modelSawSuite = sawSuite;
    const c0 = calls;
    document.querySelector('#sxrsi [data-rsi="run"]').click();
    await new Promise(r => setTimeout(r, 50)); for (let i = 0; i < 100 && SXRSI.runs().slice(-1)[0].status === 'RUNNING'; i++) await new Promise(r => setTimeout(r, 100));
    out.sandboxCalls = calls - c0;
    const runs = SXRSI.runs(), run = runs[runs.length - 1];
    out.report = SXRSI.report(run.n);
    // неверное слово
    out.wrongWord = SXRSI.approve(run.n, 'да').why;
    out.applied = SXRSI.approve(run.n, 'утверждаю').ok;
    out.addon = SXCorePrompt.personaAddon(role.id).includes('Короче: вывод первой строкой');
    // мониторинг: 2 ошибки подряд при базе 75% — не откат; зададим явно плохо
    out.panelAfterRun = document.querySelector('#sxrsi').innerText.slice(0, 1600);
    for (let i = 0; i < 3; i++) window.dispatchEvent(new CustomEvent('sintez:error', {}));
    out.afterErrors = JSON.stringify(SXRSI.overlays()) + ' · ' + SXRSI.runs().slice(-1)[0].status;
    out.mem7 = (MEM7.read('procedural') || []).filter(x => /^RSI #/.test(x.name)).map(x => x.name).join(' | ');
    out.archived = SXRSI.runs().map(r => '#' + r.n + ' ' + r.status + ' → ' + r.archived).join(' | ');
    return out;
  });
  console.log(JSON.stringify(r, null, 1));
  
  if(0) await p.locator('#sxrsi').screenshot({ path: process.env.S + '/rsi_panel.png' }).catch(e => console.log('shot', e.message));
  console.log('pageerrors:', errs.length, errs.join(' | '));
  await b.close();
})();
