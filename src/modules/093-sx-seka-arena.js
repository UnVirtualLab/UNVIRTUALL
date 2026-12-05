
/* ═══════════════════════════════════════════════════════════════════════════
   UNVIRTUAL · SYNTHES CORE — SEKA ARENA 1.0.0 (LAB → SEKA)
   Тренажёр карточной игры SEKA без языковых моделей и API-ключей.
   Добавлен одним блоком; существующие строки сборки не изменены.
   Слои: SEKA_CORE (правила/движок/тренер/боты) · SEKA_ART (SVG) · SXSEKA (вид).
   Диагностика: SXSEKA.selftest()   Откат: SXSEKA.off()
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
/* ═══════════════════════════════════════════════════════════════════════════
   SEKA CORE · правила SEKA-21, движок раздачи, тренер, боты.
   Чистые функции и состояние партии. Нет DOM, нет сети, нет LLM, нет ключей.
   Статус правил: UNAPPROVED (черновик владельца, заменяется целиком через RULES).
   Тренировочные фишки ≠ TOKEN ENGINE: баланс приложения не читается и не пишется.
   ═══════════════════════════════════════════════════════════════════════════ */
var SEKA_CORE = (function () {
  'use strict';

  var RULES = {
    id: 'seka-21-classic',
    version: '1.1.0',
    status: 'unapproved',
    ranks: ['10', 'J', 'Q', 'K', 'A'],
    suits: ['S', 'H', 'D', 'C'],
    value: { '10': 10, J: 10, Q: 10, K: 10, A: 11 },
    twoAces: 22,
    threeAces: 33,
    joker: true,                 /* джокер SYNTHES заменяет любую отсутствующую в руке карту */
    /* patch9 · правило владельца (29.11.2026): NPC за стол не садятся — играют только человек и Синтез
       в ролях Асистент, Оператор, Диспетчер (один субъект, три квалификации) */
    participants: { npc: false, humans: 1, synthesRoles: ['assistant', 'operator', 'dispatcher'] },
    ante: 2,
    minStake: 2,
    step: 2,
    maxStake: 10,
    darkFactor: 0.5,             /* тёмная (не смотрел карты) платит половину ставки */
    svaraJoinShare: 0.5,         /* вход в свару — половина банка */
    /* упрощения тренажёра — не правила SEKA, а защита учебного стола */
    trainer: {
      startChips: 200,
      refillBelow: 60,           /* при нехватке фишки обновляются; счётчик обновлений виден */
      showdownWhenAllMatched: true,
      maxSvara: 3,               /* после 3 свар подряд банк делится между равными */
      reserve: 32                /* запас фишек, который должен остаться у входящего в свару */
    }
  };

  var STYLES = {
    cautious:   { id: 'cautious',   raiseMul: 2.0,  loose: -0.04, bluff: 0.02, darkKeep: 0.10, lookAt: 4, svaraJoin: 0.10 },
    balanced:   { id: 'balanced',   raiseMul: 1.6,  loose: 0.00,  bluff: 0.06, darkKeep: 0.25, lookAt: 6, svaraJoin: 0.25 },
    aggressive: { id: 'aggressive', raiseMul: 1.25, loose: 0.06,  bluff: 0.12, darkKeep: 0.40, lookAt: 8, svaraJoin: 0.45 }
  };

  var COACH = { follow: 0.5, okLoss: 0.5 };

  /* ── RNG (воспроизводимые раздачи по seed) ─────────────────────────────── */
  function rngFrom(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(arr, rng) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1)), t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  /* ── Колода ─────────────────────────────────────────────────────────────── */
  var DECK = [];
  RULES.suits.forEach(function (s) {
    RULES.ranks.forEach(function (r) { DECK.push({ id: r + s, r: r, s: s, j: false }); });
  });
  DECK.push({ id: 'JK', r: 'JK', s: null, j: true });
  var IDX = {}; DECK.forEach(function (c, i) { IDX[c.id] = i; });
  var NORMAL = DECK.filter(function (c) { return !c.j; });
  var NORMAL_DESC = NORMAL.slice().reverse();   /* при равенстве джокер показывается старшей картой */
  function card(id) { return DECK[IDX[id]] || null; }
  function cid(c) { return c.id; }

  /* ── Оценка руки ────────────────────────────────────────────────────────── */
  function evalPlain(cs) {
    var aces = cs.filter(function (c) { return c.r === 'A'; });
    if (aces.length === 3) return { points: RULES.threeAces, kind: 'three_aces', suit: null, used: cs.map(cid) };
    var best = { points: 0, kind: 'suit', suit: null, used: [] };
    RULES.suits.forEach(function (s) {
      var inS = cs.filter(function (c) { return c.s === s; });
      if (!inS.length) return;
      var p = inS.reduce(function (a, c) { return a + RULES.value[c.r]; }, 0);
      if (p > best.points) best = { points: p, kind: 'suit', suit: s, used: inS.map(cid) };
    });
    if (aces.length === 2 && RULES.twoAces > best.points)
      best = { points: RULES.twoAces, kind: 'two_aces', suit: null, used: aces.map(cid) };
    return best;
  }
  function evaluateRaw(cards) {
    var hasJ = cards.some(function (c) { return c.j; });
    if (!hasJ || !RULES.joker) { var r = evalPlain(cards.filter(function (c) { return !c.j; })); r.jokerAs = null; return r; }
    var rest = cards.filter(function (c) { return !c.j; });
    var taken = {}; rest.forEach(function (c) { taken[c.id] = 1; });
    var best = null;
    NORMAL_DESC.forEach(function (sub) {
      if (taken[sub.id]) return;
      var e = evalPlain(rest.concat([{ id: 'JK', r: sub.r, s: sub.s, j: false, virt: true }]));
      if (!best || e.points > best.points) { best = e; best.jokerAs = { r: sub.r, s: sub.s }; }
    });
    return best;
  }
  /* Таблица всех 1330 трёхкарточных рук — симуляции работают по ней. */
  var TABLE = new Int8Array(21 * 21 * 21);
  (function () {
    for (var i = 0; i < 21; i++) for (var j = i + 1; j < 21; j++) for (var k = j + 1; k < 21; k++) {
      var p = evaluateRaw([DECK[i], DECK[j], DECK[k]]).points;
      TABLE[i * 441 + j * 21 + k] = p;
    }
  })();
  function points3(a, b, c) {
    var x = IDX[a.id], y = IDX[b.id], z = IDX[c.id], t;
    if (x > y) { t = x; x = y; y = t; }
    if (y > z) { t = y; y = z; z = t; }
    if (x > y) { t = x; x = y; y = t; }
    return TABLE[x * 441 + y * 21 + z];
  }
  function evaluate(cards) { return evaluateRaw(cards); }

  /* ── Партия ─────────────────────────────────────────────────────────────── */
  function createGame(opts) {
    opts = opts || {};
    var seed = (opts.seed >>> 0) || ((Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0);
    var G = {
      rules: RULES, seed: seed, rng: rngFrom(seed), handNo: 0, handSeed: 0,
      phase: 'idle', players: [], dealer: -1, turn: null, toAct: [],
      bank: 0, stake: RULES.minStake, deck: [], svara: 0, pending: null, result: null,
      events: [], evN: 0
    };
    var __roles = RULES.participants.synthesRoles, __h = 0, __seen = {};
    G.rejected = [];
    var __ok = (opts.players || []).filter(function (p) {            /* patch9: NPC за стол не садятся */
      var ok = (p.kind === 'human' && ++__h <= RULES.participants.humans) ||
               (p.kind === 'synthes' && __roles.indexOf(p.role) >= 0 && !__seen[p.role] && (__seen[p.role] = true));
      if (!ok) G.rejected.push(p.id || p.name || '?');
      return ok;
    });
    G.players = __ok.map(function (p, i) {
      return { id: p.id, name: p.name, kind: p.kind, role: p.role || null, style: p.style || null, seat: i,
               chips: RULES.trainer.startChips, hand: [], inHand: false, folded: false,
               dark: true, contributed: 0, last: null, eval: null, refills: 0 };
    });
    return G;
  }
  function emit(G, ev) {
    ev.n = G.evN++; ev.hand = G.handNo;
    G.events.push(ev);
    if (G.events.length > 300) G.events.splice(0, G.events.length - 300);
    return ev;
  }
  function byId(G, id) {
    for (var i = 0; i < G.players.length; i++) if (G.players[i].id === id) return G.players[i];
    return null;
  }
  function active(G) { return G.players.filter(function (p) { return p.inHand && !p.folded; }); }
  function orderAfter(G, seat, pool) {
    var n = G.players.length, out = [];
    for (var k = 1; k <= n; k++) { var p = G.players[(seat + k) % n]; if (pool.indexOf(p) >= 0) out.push(p.id); }
    return out;
  }
  function cost(G, p, stake) { return Math.ceil((stake == null ? G.stake : stake) * (p.dark ? RULES.darkFactor : 1)); }
  function pay(G, p, amt) { amt = Math.max(0, Math.min(amt, p.chips)); p.chips -= amt; p.contributed += amt; G.bank += amt; return amt; }

  function newHand(G) {
    G.handNo++; G.result = null; G.svara = 0; G.pending = null; G.bank = 0;
    G.handSeed = Math.floor(G.rng() * 0xffffffff) >>> 0;
    G.players.forEach(function (p) {
      if (p.chips < RULES.trainer.refillBelow) { p.chips = RULES.trainer.startChips; p.refills++; emit(G, { t: 'refill', p: p.id }); }
      p.hand = []; p.inHand = true; p.folded = false; p.dark = true; p.contributed = 0; p.last = null; p.eval = null;
    });
    G.dealer = (G.dealer + 1) % G.players.length;
    G.players.forEach(function (p) { pay(G, p, RULES.ante); });
    emit(G, { t: 'ante', amount: RULES.ante, bank: G.bank });
    deal(G, G.players.slice());
  }
  function deal(G, parts) {
    var rng = rngFrom((G.handSeed + G.svara * 7919) >>> 0);
    G.deck = shuffle(DECK.slice(), rng);
    parts.forEach(function (p) { p.hand = []; p.dark = true; p.last = null; p.eval = null; });
    G.toAct = orderAfter(G, G.dealer, parts);
    for (var k = 0; k < 3; k++) G.toAct.forEach(function (id) { byId(G, id).hand.push(G.deck.pop()); });
    G.stake = RULES.minStake;
    G.phase = 'betting';
    G.turn = G.toAct[0];
    emit(G, { t: 'deal', players: G.toAct.slice(), svara: G.svara });
  }
  function legal(G, pid) {
    var p = byId(G, pid);
    if (!p || G.phase !== 'betting' || G.turn !== pid) return [];
    var a = ['fold'];
    if (p.chips >= cost(G, p)) a.push('call');
    if (G.stake < RULES.maxStake && p.chips >= cost(G, p, G.stake + RULES.step)) a.push('raise');
    return a;
  }
  function look(G, pid) {
    var p = byId(G, pid);
    if (!p || !p.inHand || p.folded || !p.dark || G.phase !== 'betting') return false;
    p.dark = false; emit(G, { t: 'look', p: pid }); return true;
  }
  function act(G, pid, action) {
    if (legal(G, pid).indexOf(action) < 0) return { ok: false, error: 'illegal' };
    var p = byId(G, pid), amt;
    if (action === 'fold') {
      p.folded = true; p.last = 'fold';
      G.toAct = G.toAct.filter(function (x) { return x !== pid; });
      emit(G, { t: 'fold', p: pid });
    } else if (action === 'call') {
      amt = pay(G, p, cost(G, p)); p.last = 'call';
      G.toAct = G.toAct.filter(function (x) { return x !== pid; });
      emit(G, { t: 'call', p: pid, amount: amt, dark: p.dark });
    } else {
      G.stake += RULES.step; amt = pay(G, p, cost(G, p)); p.last = 'raise';
      G.toAct = orderAfter(G, p.seat, active(G).filter(function (x) { return x !== p; }));
      emit(G, { t: 'raise', p: pid, amount: amt, stake: G.stake, dark: p.dark });
    }
    advance(G);
    return { ok: true };
  }
  function advance(G) {
    var a = active(G);
    if (a.length === 1) { award(G, [a[0]], 'fold'); return; }
    if (!G.toAct.length) { showdown(G); return; }
    G.turn = G.toAct[0];
  }
  function showdown(G) {
    G.phase = 'showdown'; G.turn = null;
    var a = active(G);
    a.forEach(function (p) { p.eval = evaluate(p.hand); });
    var max = Math.max.apply(null, a.map(function (p) { return p.eval.points; }));
    var top = a.filter(function (p) { return p.eval.points === max; });
    emit(G, { t: 'showdown', svara: G.svara, players: a.map(function (p) {
      return { p: p.id, cards: p.hand.map(cid), points: p.eval.points, kind: p.eval.kind, suit: p.eval.suit,
               used: p.eval.used.slice(), jokerAs: p.eval.jokerAs };
    }), top: top.map(function (p) { return p.id; }) });
    if (top.length === 1) award(G, top, 'showdown');
    else startSvara(G, top);
  }
  function award(G, winners, reason) {
    var share = Math.floor(G.bank / winners.length), rem = G.bank - share * winners.length;
    winners.forEach(function (w, i) { w.chips += share + (i === 0 ? rem : 0); });
    G.result = { winners: winners.map(cid), bank: G.bank, reason: reason, svara: G.svara };
    emit(G, { t: 'win', winners: G.result.winners, bank: G.bank, reason: reason });
    G.bank = 0; G.phase = 'done'; G.turn = null; G.toAct = [];
  }
  function startSvara(G, top) {
    G.svara++;
    if (G.svara > RULES.trainer.maxSvara) { award(G, top, 'split'); return; }
    var joinCost = Math.ceil(G.bank * RULES.svaraJoinShare);
    G.phase = 'svara'; G.turn = null; G.toAct = [];
    G.pending = { tied: top.map(cid), joinCost: joinCost, offers: {}, decided: {} };
    G.players.forEach(function (p) {
      if (top.indexOf(p) < 0 && p.chips >= joinCost + RULES.trainer.reserve) G.pending.offers[p.id] = true;
    });
    emit(G, { t: 'svara', tied: G.pending.tied.slice(), joinCost: joinCost, round: G.svara });
  }
  function svaraOpen(G) {
    if (G.phase !== 'svara' || !G.pending) return [];
    return Object.keys(G.pending.offers).filter(function (id) { return !(id in G.pending.decided); });
  }
  function svaraDecide(G, pid, join) {
    if (svaraOpen(G).indexOf(pid) < 0) return false;
    G.pending.decided[pid] = !!join;
    if (join) emit(G, { t: 'svara_join', p: pid, amount: G.pending.joinCost });
    return true;
  }
  function svaraReady(G) { return G.phase === 'svara' && svaraOpen(G).length === 0; }
  function svaraDeal(G) {
    if (!svaraReady(G)) return false;
    var P = G.pending;
    var parts = G.players.filter(function (p) { return P.tied.indexOf(p.id) >= 0 || P.decided[p.id]; });
    parts.forEach(function (p) { if (P.decided[p.id]) pay(G, p, P.joinCost); });
    G.players.forEach(function (p) {
      p.inHand = parts.indexOf(p) >= 0; p.folded = false; p.eval = null; p.last = null;
      if (!p.inHand) p.hand = [];
    });
    G.pending = null;
    deal(G, parts);
    return true;
  }

  /* ── Тренер: шанс, EV, оценка решения ───────────────────────────────────── */
  function simulate(known, nOpp, sims, rng) {
    var kn = {}; known.forEach(function (c) { kn[c.id] = 1; });
    var pool = DECK.filter(function (c) { return !kn[c.id]; });
    var fixed = known.length === 3 ? points3(known[0], known[1], known[2]) : null;
    var need = (fixed === null ? 3 : 0) + nOpp * 3;
    if (need > pool.length) need = pool.length;
    var win = 0, tie = 0, share = 0;
    for (var s = 0; s < sims; s++) {
      for (var i = 0; i < need; i++) {
        var j = i + Math.floor(rng() * (pool.length - i)), t = pool[i]; pool[i] = pool[j]; pool[j] = t;
      }
      var k = 0, mine = fixed;
      if (mine === null) { mine = points3(pool[0], pool[1], pool[2]); k = 3; }
      var best = 0, cnt = 0;
      for (var o = 0; o < nOpp; o++) {
        var v = points3(pool[k], pool[k + 1], pool[k + 2]); k += 3;
        if (v > best) { best = v; cnt = 1; } else if (v === best) cnt++;
      }
      if (mine > best) { win++; share += 1; }
      else if (mine === best) { tie++; share += 1 / (cnt + 1); }
    }
    return { win: win / sims, tie: tie / sims, share: share / sims, sims: sims, nOpp: nOpp };
  }
  function equity(G, pid, sims, rng) {
    var me = byId(G, pid);
    var nOpp = active(G).filter(function (p) { return p !== me; }).length;
    return simulate(me.dark ? [] : me.hand, nOpp, sims, rng);
  }
  /* Модель: шанс × ожидаемый банк − твой взнос. Каждый, кому ещё ходить,
     продолжает с вероятностью COACH.follow. Это учебная оценка, не теория игр. */
  function advise(G, pid, sims, rng) {
    var p = byId(G, pid), leg = legal(G, pid);
    var eq = equity(G, pid, sims || 1500, rng || Math.random);
    var e = eq.share, B = G.bank, n = active(G).length, nOpp = n - 1;
    var after = Math.max(0, G.toAct.length - 1);
    var c = cost(G, p), ns = Math.min(RULES.maxStake, G.stake + RULES.step), cr = cost(G, p, ns);
    var ev = { fold: 0 };
    if (leg.indexOf('call') >= 0) ev.call = e * (B + c + COACH.follow * after * G.stake) - c;
    if (leg.indexOf('raise') >= 0) ev.raise = e * (B + cr + COACH.follow * nOpp * ns) - cr;
    var rec = 'fold', best = 0;
    ['call', 'raise'].forEach(function (a) { if (a in ev && ev[a] > best + 1e-9) { best = ev[a]; rec = a; } });
    return { equity: eq, bank: B, cost: { call: c, raise: cr }, potOdds: c / (B + c), fair: 1 / n,
             ev: ev, rec: rec, legal: leg, dark: p.dark, stake: G.stake, nOpp: nOpp };
  }
  function grade(adv, action) {
    var bestV = adv.ev[adv.rec], chosen = adv.ev[action];
    if (chosen == null) chosen = 0;
    var loss = Math.max(0, bestV - chosen);
    var verdict = action === adv.rec ? 'match' : (loss < COACH.okLoss ? 'ok' : 'miss');
    return { action: action, rec: adv.rec, loss: loss, verdict: verdict };
  }

  /* ── Боты ───────────────────────────────────────────────────────────────── */
  function botDecide(G, pid, rng) {
    var p = byId(G, pid), st = STYLES[p.style] || STYLES.balanced;
    if (p.dark) {
      if (!p.last ? rng() > st.darkKeep : G.stake >= st.lookAt) look(G, pid);
    }
    var adv = advise(G, pid, 300, rng);
    var e = adv.equity.share, leg = adv.legal;
    var raiseTh = Math.min(0.9, adv.fair * st.raiseMul);
    if (leg.indexOf('raise') >= 0 && (e >= raiseTh || rng() < st.bluff)) return 'raise';
    if (leg.indexOf('call') >= 0 && e + st.loose >= adv.potOdds) return 'call';
    return 'fold';
  }
  function botSvara(G, pid, rng) {
    var p = byId(G, pid), st = STYLES[p.style] || STYLES.balanced;
    return svaraDecide(G, pid, rng() < st.svaraJoin);
  }

  /* ── Тренажёр счёта ─────────────────────────────────────────────────────── */
  function randomHand(rng, jokerBias) {
    var d = shuffle(DECK.slice(), rng), h = d.slice(0, 3);
    if (jokerBias && rng() < jokerBias && !h.some(function (c) { return c.j; })) h[2] = card('JK');
    return h;
  }

  function newStats() {
    return { v: 1, since: Date.now(), hands: 0, wins: 0, splits: 0, svaras: 0, refills: 0,
             decisions: 0, match: 0, ok: 0, miss: 0, evLoss: 0, hints: 0,
             intu: { n: 0, sumAbs: 0, recent: [] }, drill: { n: 0, correct: 0, sumMs: 0, recent: [] } };
  }

  return {
    RULES: RULES, STYLES: STYLES, COACH: COACH, DECK: DECK, card: card,
    rngFrom: rngFrom, shuffle: shuffle, evaluate: evaluate, points3: points3,
    createGame: createGame, newHand: newHand, legal: legal, look: look, act: act,
    svaraOpen: svaraOpen, svaraDecide: svaraDecide, svaraReady: svaraReady, svaraDeal: svaraDeal,
    active: active, byId: byId, cost: cost,
    simulate: simulate, equity: equity, advise: advise, grade: grade,
    botDecide: botDecide, botSvara: botSvara, randomHand: randomHand, newStats: newStats
  };
})();

/* ═══ SEKA ART · оригинальные SVG-образы колоды UNVIRTUAL · SYNTHES CORE ═══
   Все изображения нарисованы с нуля. Логотипы компаний, защищённые персонажи
   и портреты реальных людей не используются: короли и валеты — оригинальные
   образы-плейсхолдеры до юридического согласования. */
var SEKA_ART = (function () {
  'use strict';
  var BRAND = 'UNVIRTUAL · SYNTHES CORE';
  var C = '#69d9ee', P = '#a78bfa', S = '#c9d3e0', D = '#3a4a62', B = '#1a2433', BG = '#101826';
  var SIDX = { S: 0, H: 1, D: 2, C: 3 };

  var SUIT = {
    S: function (f) { return '<path fill="' + f + '" d="M10 1C10 1 1 8 1 12.5 1 15 3 16.8 5.4 16.8 7 16.8 8.3 16 9 15 8.8 16.6 8.2 17.8 7 19H13C11.8 17.8 11.2 16.6 11 15 11.7 16 13 16.8 14.6 16.8 17 16.8 19 15 19 12.5 19 8 10 1 10 1Z"/>'; },
    H: function (f) { return '<path fill="' + f + '" d="M10 18.5C10 18.5 1 12.4 1 6.6 1 3.6 3.3 1.5 6 1.5 7.8 1.5 9.2 2.6 10 4 10.8 2.6 12.2 1.5 14 1.5 16.7 1.5 19 3.6 19 6.6 19 12.4 10 18.5 10 18.5Z"/>'; },
    D: function (f) { return '<path fill="' + f + '" d="M10 1L18 10 10 19 2 10Z"/>'; },
    C: function (f) { return '<g fill="' + f + '"><circle cx="10" cy="5.6" r="4.2"/><circle cx="5" cy="11" r="4.2"/><circle cx="15" cy="11" r="4.2"/><path d="M9 11.5C9 15 8 17.4 6.4 19H13.6C12 17.4 11 15 11 11.5Z"/></g>'; }
  };
  function suitAt(s, x, y, size, fill) { return '<g transform="translate(' + x + ',' + y + ') scale(' + (size / 20) + ')">' + SUIT[s](fill || '#e8edf5') + '</g>'; }
  function suitIcon(s) { return s && SUIT[s] ? '<svg class="skx-si" viewBox="0 0 20 20" aria-hidden="true">' + SUIT[s]('currentColor') + '</svg>' : ''; }

  function defs() {
    return '<svg class="skx-defs" width="0" height="0" aria-hidden="true" focusable="false"><defs>' +
      '<linearGradient id="skx-g-frame" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + C + '"/><stop offset="1" stop-color="' + P + '"/></linearGradient>' +
      '<linearGradient id="skx-g-joker" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + C + '"/><stop offset=".5" stop-color="' + P + '"/><stop offset="1" stop-color="' + C + '"/></linearGradient>' +
      '<linearGradient id="skx-g-face" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#151d2b"/><stop offset="1" stop-color="#0a0e16"/></linearGradient>' +
      '<linearGradient id="skx-g-metal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e6ecf5"/><stop offset=".55" stop-color="#8d9bb0"/><stop offset="1" stop-color="#3f4b60"/></linearGradient>' +
      '<radialGradient id="skx-g-glow"><stop offset="0" stop-color="' + C + '" stop-opacity=".55"/><stop offset="1" stop-color="' + C + '" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="skx-g-glowp"><stop offset="0" stop-color="' + P + '" stop-opacity=".5"/><stop offset="1" stop-color="' + P + '" stop-opacity="0"/></radialGradient>' +
      '<pattern id="skx-p-grid" width="12" height="12" patternUnits="userSpaceOnUse"><path d="M12 0H0V12" fill="none" stroke="' + C + '" stroke-opacity=".08" stroke-width="1"/></pattern>' +
      '</defs></svg>';
  }

  /* ── Иллюстрации: поле 200×196, начало координат в (25,58) лица карты ── */
  function ticks(cx, cy, r1, r2, n, col) {
    var o = '';
    for (var i = 0; i < n; i++) {
      var a = i * 2 * Math.PI / n, x1 = cx + r1 * Math.cos(a), y1 = cy + r1 * Math.sin(a), x2 = cx + r2 * Math.cos(a), y2 = cy + r2 * Math.sin(a);
      o += '<line x1="' + x1.toFixed(1) + '" y1="' + y1.toFixed(1) + '" x2="' + x2.toFixed(1) + '" y2="' + y2.toFixed(1) + '" stroke="' + col + '" stroke-opacity=".5" stroke-width="1.4"/>';
    }
    return o;
  }
  function star(x, y, r, col) { return '<circle cx="' + x + '" cy="' + y + '" r="' + (r * 2.6) + '" fill="url(#skx-g-glow)"/><circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + (col || S) + '"/>'; }

  var ACE = [
    function () { /* GPT · цифровой помощник */
      return '<circle cx="100" cy="92" r="84" fill="url(#skx-g-glow)" opacity=".35"/>' +
        '<rect x="30" y="36" width="140" height="96" rx="18" fill="' + BG + '" stroke="' + C + '" stroke-width="3"/>' +
        '<path d="M66 131 L56 158 L92 131" fill="' + BG + '" stroke="' + C + '" stroke-width="3" stroke-linejoin="round"/>' +
        '<path d="M64 74 L96 58 L134 78 L116 106 L80 104 Z M96 58 L116 106 M64 74 L116 106" fill="none" stroke="' + P + '" stroke-width="1.6" opacity=".85"/>' +
        [[64, 74], [96, 58], [134, 78], [116, 106], [80, 104]].map(function (q) { return '<circle cx="' + q[0] + '" cy="' + q[1] + '" r="5" fill="' + P + '"/>'; }).join('') +
        '<rect class="skx-blink" x="142" y="114" width="14" height="4" rx="2" fill="' + C + '"/>' +
        '<path d="M44 172 H156" stroke="' + D + '" stroke-width="2" stroke-dasharray="6 6"/>';
    },
    function () { /* CLAUDE · спокойный аналитичный ИИ */
      return '<circle cx="100" cy="94" r="88" fill="url(#skx-g-glowp)" opacity=".35"/>' +
        '<circle cx="100" cy="94" r="72" fill="none" stroke="' + S + '" stroke-opacity=".3"/>' + ticks(100, 94, 74, 81, 36, S) +
        '<circle cx="100" cy="94" r="54" fill="none" stroke="' + C + '" stroke-width="2"/>' +
        '<circle cx="100" cy="94" r="34" fill="none" stroke="' + P + '" stroke-width="1.5" stroke-dasharray="3 5"/>' +
        '<line x1="12" y1="94" x2="188" y2="94" stroke="' + S + '" stroke-opacity=".45"/>' +
        '<circle cx="100" cy="94" r="16" fill="url(#skx-g-glow)"/><circle cx="100" cy="94" r="6.5" fill="' + C + '"/>' +
        '<path d="M58 176 Q100 190 142 176" fill="none" stroke="' + C + '" stroke-opacity=".55" stroke-width="2"/>';
    },
    function () { /* GEMINI · двойственность, созвездие-близнецы */
      var L = [[46, 34], [58, 74], [50, 116], [40, 160], [74, 160]];
      var R = L.map(function (q) { return [200 - q[0], q[1]]; });
      function lines(A) { return '<path d="M' + A[0] + ' L' + A[1] + ' L' + A[2] + ' L' + A[3] + ' M' + A[2] + ' L' + A[4] + '" fill="none" stroke="' + S + '" stroke-opacity=".6" stroke-width="1.4"/>'; }
      return lines(L) + lines(R) +
        '<path d="M58 74 H142 M50 116 H150" stroke="' + P + '" stroke-opacity=".7" stroke-dasharray="4 5" stroke-width="1.4"/>' +
        L.concat(R).map(function (q, i) { return star(q[0], q[1], i % 5 === 0 ? 5.5 : 3.6, i % 5 === 0 ? (i < 5 ? C : P) : S); }).join('');
    },
    function () { /* PLAYER · человек-стратег */
      return '<circle cx="100" cy="92" r="84" fill="url(#skx-g-glow)" opacity=".22"/>' +
        '<circle cx="100" cy="56" r="24" fill="' + B + '" stroke="' + S + '" stroke-width="2"/>' +
        '<path d="M44 150 C44 112 72 92 100 92 C128 92 156 112 156 150 Z" fill="' + B + '" stroke="' + S + '" stroke-width="2"/>' +
        '<g transform="rotate(-18 100 190)"><rect x="87" y="132" width="26" height="38" rx="3" fill="#0d1320" stroke="' + C + '" stroke-width="2"/></g>' +
        '<g><rect x="87" y="128" width="26" height="38" rx="3" fill="#0d1320" stroke="' + P + '" stroke-width="2"/></g>' +
        '<g transform="rotate(18 100 190)"><rect x="87" y="132" width="26" height="38" rx="3" fill="#0d1320" stroke="' + C + '" stroke-width="2"/></g>' +
        '<path d="M30 182 H170" stroke="' + D + '" stroke-width="2"/>';
    }
  ];

  function crown(motif) {
    var m = [
      '<path d="M70 112 L100 92 L130 112 L100 118 Z M100 92 V118" fill="none" stroke="' + C + '" stroke-width="1.4"/>' + [[70, 112], [100, 92], [130, 112], [100, 118]].map(function (q) { return '<circle cx="' + q[0] + '" cy="' + q[1] + '" r="3.5" fill="' + C + '"/>'; }).join(''),
      '<ellipse cx="100" cy="100" rx="76" ry="16" fill="none" stroke="' + P + '" stroke-width="2" transform="rotate(-12 100 100)"/><circle cx="168" cy="88" r="4" fill="' + P + '"/>',
      [0, 1, 2, 3, 4, 5].map(function (i) { return '<rect x="' + (50 + i * 17.5) + '" y="131" width="11" height="10" rx="2" fill="none" stroke="' + C + '" stroke-width="1.3"/>'; }).join(''),
      '<path d="M56 112 Q70 100 84 112 T112 112 T140 112" fill="none" stroke="' + C + '" stroke-width="2"/>'
    ][motif];
    return '<circle cx="100" cy="96" r="84" fill="url(#skx-g-glowp)" opacity=".28"/>' +
      '<path d="M42 128 L52 62 L78 98 L100 48 L122 98 L148 62 L158 128 Z" fill="#141d2c" stroke="url(#skx-g-frame)" stroke-width="3" stroke-linejoin="round"/>' +
      '<rect x="42" y="128" width="116" height="16" rx="3" fill="#141d2c" stroke="' + S + '" stroke-width="1.5"/>' +
      '<circle cx="52" cy="60" r="5" fill="' + C + '"/><circle cx="100" cy="46" r="6" fill="' + P + '"/><circle cx="148" cy="60" r="5" fill="' + C + '"/>' +
      m + '<text x="100" y="176" text-anchor="middle" class="skx-ill-t">PORTRAIT · LICENSE PENDING</text>';
  }

  var QUEEN = [
    function () { /* наблюдательный: компактный, оптический сенсор на подвесе */
      return '<path d="M100 132 L64 192 H136 Z" fill="url(#skx-g-glow)" opacity=".4"/>' +
        '<line x1="40" y1="74" x2="160" y2="74" stroke="' + S + '" stroke-width="4" stroke-linecap="round"/>' +
        '<rect x="40" y="62" width="6" height="14" fill="' + S + '"/><rect x="154" y="62" width="6" height="14" fill="' + S + '"/>' +
        '<ellipse cx="43" cy="60" rx="30" ry="4" fill="' + C + '" fill-opacity=".22" stroke="' + C + '"/><ellipse cx="157" cy="60" rx="30" ry="4" fill="' + C + '" fill-opacity=".22" stroke="' + C + '"/>' +
        '<rect x="72" y="64" width="56" height="28" rx="10" fill="' + B + '" stroke="' + S + '" stroke-width="2"/>' +
        '<path d="M78 92 L66 128 M122 92 L134 128 M56 128 H82 M118 128 H144" stroke="' + D + '" stroke-width="3" stroke-linecap="round"/>' +
        '<path d="M92 92 V100 M108 92 V100" stroke="' + S + '" stroke-width="2"/>' +
        '<circle cx="100" cy="114" r="16" fill="' + BG + '" stroke="' + S + '" stroke-width="2"/><circle cx="100" cy="116" r="7" fill="' + C + '"/><circle cx="97" cy="113" r="2" fill="#fff"/>';
    },
    function () { /* ударный: силуэт аппарата самолётной схемы, вид сверху */
      return '<path d="M100 20 L106 70 L178 134 L178 146 L110 128 L106 164 L122 176 L122 182 L100 178 L78 182 L78 176 L94 164 L90 128 L22 146 L22 134 L94 70 Z" fill="' + B + '" stroke="' + S + '" stroke-width="2" stroke-linejoin="round"/>' +
        '<path d="M100 30 V170" stroke="' + C + '" stroke-opacity=".5"/><path d="M60 118 L100 84 L140 118" fill="none" stroke="' + P + '" stroke-opacity=".6"/>' +
        '<ellipse cx="100" cy="188" rx="18" ry="3" fill="' + C + '" fill-opacity=".3" stroke="' + C + '"/><circle cx="100" cy="44" r="4" fill="' + C + '"/>';
    },
    function () { /* тяжёлый грузовой: многороторный, платформа-скид под корпусом */
      var xs = [26, 62, 138, 174], back = [48, 152];
      return back.map(function (x) { return '<line x1="100" y1="60" x2="' + x + '" y2="40" stroke="' + D + '" stroke-width="3"/><ellipse cx="' + x + '" cy="34" rx="18" ry="3" fill="' + C + '" fill-opacity=".12" stroke="' + C + '" stroke-opacity=".5"/>'; }).join('') +
        xs.map(function (x) { return '<line x1="100" y1="62" x2="' + x + '" y2="48" stroke="' + S + '" stroke-width="3"/><rect x="' + (x - 3) + '" y="40" width="6" height="9" fill="' + S + '"/><ellipse cx="' + x + '" cy="40" rx="22" ry="4" fill="' + C + '" fill-opacity=".2" stroke="' + C + '"/>'; }).join('') +
        '<rect x="64" y="52" width="72" height="26" rx="8" fill="' + B + '" stroke="' + S + '" stroke-width="2"/>' +
        '<path d="M72 78 L62 96 M128 78 L138 96" stroke="' + D + '" stroke-width="3"/>' +
        '<path d="M80 78 L64 132 M120 78 L136 132 M100 78 V132" stroke="' + C + '" stroke-opacity=".7" stroke-dasharray="4 3"/>' +
        '<rect x="56" y="132" width="88" height="34" rx="3" fill="#141d2c" stroke="' + S + '" stroke-width="2"/><path d="M56 132 L144 166 M144 132 L56 166" stroke="' + D + '"/>' +
        '<rect x="50" y="166" width="100" height="8" rx="2" fill="' + D + '"/><rect x="58" y="174" width="12" height="6" fill="' + D + '"/><rect x="94" y="174" width="12" height="6" fill="' + D + '"/><rect x="130" y="174" width="12" height="6" fill="' + D + '"/>';
    },
    function () { /* FPV: маленький манёвренный X-квадрокоптер, вид сверху */
      var c = [[46, 46], [154, 46], [46, 152], [154, 152]];
      return c.map(function (q) { return '<line x1="100" y1="99" x2="' + q[0] + '" y2="' + q[1] + '" stroke="#2a3850" stroke-width="9" stroke-linecap="round"/><line x1="100" y1="99" x2="' + q[0] + '" y2="' + q[1] + '" stroke="' + S + '" stroke-width="2"/>'; }).join('') +
        c.map(function (q, i) { return '<circle cx="' + q[0] + '" cy="' + q[1] + '" r="32" fill="' + C + '" fill-opacity=".07" stroke="' + C + '" stroke-opacity=".55"/><line x1="' + (q[0] - 26) + '" y1="' + q[1] + '" x2="' + (q[0] + 26) + '" y2="' + q[1] + '" stroke="' + S + '" stroke-width="3" transform="rotate(' + (25 + i * 40) + ' ' + q[0] + ' ' + q[1] + ')"/><circle cx="' + q[0] + '" cy="' + q[1] + '" r="7" fill="' + S + '"/>'; }).join('') +
        '<rect x="84" y="76" width="32" height="46" rx="6" fill="' + B + '" stroke="' + S + '" stroke-width="2"/><rect x="92" y="68" width="16" height="12" rx="3" fill="' + C + '"/>' +
        '<path d="M100 122 V150" stroke="' + P + '" stroke-width="2"/><circle cx="100" cy="152" r="3" fill="' + P + '"/>';
    }
  ];

  var JACK = [
    function () { /* UNIT·KARGO — сервисный мех на гусеницах */
      return '<rect x="40" y="150" width="120" height="30" rx="15" fill="#141d2c" stroke="' + S + '" stroke-width="2"/>' +
        [56, 78, 100, 122, 144].map(function (x) { return '<circle cx="' + x + '" cy="165" r="8" fill="none" stroke="' + D + '" stroke-width="2"/>'; }).join('') +
        '<rect x="88" y="132" width="24" height="18" fill="' + D + '"/>' +
        '<rect x="62" y="80" width="76" height="54" rx="8" fill="' + B + '" stroke="' + S + '" stroke-width="2"/><path d="M62 102 H138" stroke="' + D + '"/>' +
        '<circle cx="74" cy="92" r="3.5" fill="' + C + '"/><circle cx="86" cy="92" r="3.5" fill="' + P + '"/><rect x="104" y="110" width="26" height="14" rx="2" fill="none" stroke="' + D + '"/>' +
        '<rect x="80" y="54" width="40" height="24" rx="5" fill="' + B + '" stroke="' + S + '" stroke-width="2"/><rect x="86" y="62" width="28" height="6" rx="3" fill="' + C + '"/>' +
        '<path d="M62 92 L36 112 L36 136" fill="none" stroke="' + S + '" stroke-width="5" stroke-linejoin="round"/><path d="M29 136 L36 147 L43 136" fill="none" stroke="' + C + '" stroke-width="3"/>' +
        '<path d="M138 92 L164 104 L168 128" fill="none" stroke="' + S + '" stroke-width="5" stroke-linejoin="round"/><path d="M161 128 L168 139 L175 128" fill="none" stroke="' + C + '" stroke-width="3"/>';
    },
    function () { /* UNIT·HEX — сегментный андроид с шестигранной головой */
      var hex = [[118, 38], [109, 22.4], [91, 22.4], [82, 38], [91, 53.6], [109, 53.6]].map(function (q) { return q.join(','); }).join(' ');
      function limb(pts) { return '<polyline points="' + pts.map(function (q) { return q.join(','); }).join(' ') + '" fill="none" stroke="' + S + '" stroke-width="4" stroke-linejoin="round"/>' + pts.slice(1).map(function (q) { return '<circle cx="' + q[0] + '" cy="' + q[1] + '" r="4" fill="' + C + '"/>'; }).join(''); }
      return '<polygon points="' + hex + '" fill="' + B + '" stroke="' + S + '" stroke-width="2"/><line x1="89" y1="38" x2="111" y2="38" stroke="' + C + '" stroke-width="4" stroke-linecap="round"/>' +
        '<rect x="96" y="54" width="8" height="10" fill="' + D + '"/>' +
        '<path d="M72 64 H128 L118 116 H82 Z" fill="' + B + '" stroke="' + S + '" stroke-width="2"/><path d="M76 80 H124 M79 94 H121 M81 106 H119" stroke="' + D + '"/><circle cx="100" cy="74" r="5" fill="' + P + '"/>' +
        limb([[74, 68], [58, 98], [54, 128]]) + limb([[126, 68], [142, 98], [146, 128]]) +
        '<rect x="84" y="116" width="32" height="10" rx="3" fill="' + D + '"/>' +
        limb([[92, 126], [88, 156], [86, 184]]) + limb([[108, 126], [112, 156], [114, 184]]) +
        '<path d="M78 186 H92 M108 186 H122" stroke="' + S + '" stroke-width="4" stroke-linecap="round"/>';
    },
    function () { /* UNIT·ORB — левитирующая сфера с кольцом и тройным сенсором */
      return '<ellipse cx="100" cy="176" rx="42" ry="6" fill="none" stroke="' + C + '" stroke-opacity=".5" stroke-dasharray="4 4"/><ellipse cx="100" cy="164" rx="26" ry="4" fill="none" stroke="' + C + '" stroke-opacity=".6"/>' +
        '<path d="M56 90 L36 84 L36 102 Z M144 90 L164 84 L164 102 Z" fill="' + D + '"/>' +
        '<circle cx="100" cy="92" r="46" fill="url(#skx-g-metal)" stroke="' + S + '" stroke-width="1.5"/>' +
        '<path d="M66 70 L86 58 L114 58 L134 70 M58 96 H142 M66 120 L86 132 L114 132 L134 120 M86 58 V96 M114 58 V96" fill="none" stroke="#4b5870" stroke-width="1.3"/>' +
        '<ellipse cx="100" cy="96" rx="70" ry="15" fill="none" stroke="' + P + '" stroke-width="3" transform="rotate(-10 100 96)"/>' +
        '<circle cx="100" cy="78" r="5" fill="' + C + '"/><circle cx="90" cy="88" r="3.6" fill="' + C + '"/><circle cx="110" cy="88" r="3.6" fill="' + C + '"/>';
    },
    function () { /* UNIT·QUAD — шагающая четвероногая платформа с мачтой */
      return '<path d="M62 104 L48 134 L62 162 M134 104 L150 134 L138 162" fill="none" stroke="' + D + '" stroke-width="5" stroke-linejoin="round"/>' +
        '<rect x="44" y="76" width="104" height="30" rx="12" fill="' + B + '" stroke="' + S + '" stroke-width="2"/><rect x="64" y="69" width="64" height="7" rx="2" fill="' + D + '"/>' +
        '<rect x="148" y="70" width="28" height="22" rx="6" fill="' + B + '" stroke="' + S + '" stroke-width="2"/><circle cx="168" cy="81" r="4.5" fill="' + C + '"/>' +
        '<path d="M60 76 V48" stroke="' + S + '" stroke-width="2"/><circle cx="60" cy="46" r="3.5" fill="' + P + '"/>' +
        '<path d="M70 104 L58 136 L72 168 M128 104 L140 136 L128 168" fill="none" stroke="' + S + '" stroke-width="5" stroke-linejoin="round"/>' +
        [[58, 136], [140, 136]].map(function (q) { return '<circle cx="' + q[0] + '" cy="' + q[1] + '" r="4" fill="' + S + '"/>'; }).join('') +
        [[72, 170], [128, 170], [62, 164], [138, 164]].map(function (q) { return '<circle cx="' + q[0] + '" cy="' + q[1] + '" r="4" fill="' + C + '"/>'; }).join('') +
        '<path d="M24 184 H176" stroke="' + D + '" stroke-width="2" stroke-dasharray="3 5"/>';
    }
  ];

  function ten() {
    return '<rect x="22" y="20" width="156" height="156" rx="10" fill="none" stroke="' + D + '" stroke-dasharray="6 6"/>' +
      '<text x="100" y="122" text-anchor="middle" class="skx-ten">10</text>' +
      '<text x="100" y="152" text-anchor="middle" class="skx-ill-t">DESIGN PENDING</text>';
  }

  function joker() {
    var o = '<circle cx="100" cy="98" r="96" fill="url(#skx-g-glow)" opacity=".5"/>';
    for (var k = 0; k < 7; k++) o += '<ellipse cx="100" cy="98" rx="80" ry="22" transform="rotate(' + (k * 180 / 7).toFixed(1) + ' 100 98)" fill="none" stroke="' + (k % 2 ? P : C) + '" stroke-opacity=".42" stroke-width="1.2"/>';
    var J = { neck: [100, 62], chest: [100, 82], hip: [100, 124], le: [78, 92], re: [122, 92], lh: [62, 112], rh: [138, 112], lk: [86, 152], rk: [114, 152], lf: [80, 182], rf: [120, 182] };
    function seg(a, b) { return 'M' + J[a][0] + ' ' + J[a][1] + ' L' + J[b][0] + ' ' + J[b][1]; }
    o += '<path d="' + [seg('neck', 'chest'), seg('chest', 'hip'), seg('chest', 'le'), seg('le', 'lh'), seg('chest', 're'), seg('re', 'rh'), seg('hip', 'lk'), seg('lk', 'lf'), seg('hip', 'rk'), seg('rk', 'rf')].join(' ') + '" fill="none" stroke="url(#skx-g-joker)" stroke-width="3" stroke-linecap="round"/>';
    o += '<circle cx="100" cy="46" r="11" fill="none" stroke="#fff" stroke-width="2"/>';
    Object.keys(J).forEach(function (k) { o += '<circle cx="' + J[k][0] + '" cy="' + J[k][1] + '" r="3" fill="#fff"/>'; });
    o += '<circle cx="100" cy="82" r="18" fill="url(#skx-g-glow)"/><circle cx="100" cy="82" r="7" fill="' + C + '"/>';
    return o;
  }

  /* ── Подписи (UA / EN) ──────────────────────────────────────────────────── */
  var INFO = {
    A: [['GPT', 'Цифровий помічник', 'Digital assistant'], ['CLAUDE', 'Спокійний аналітичний ШІ', 'Calm analytical AI'], ['GEMINI', 'Двоїстість · сузір’я', 'Duality · constellation'], ['PLAYER', 'Людина-стратег', 'Human strategist']],
    K: [['LEADER I', 'Технологічний лідер', 'Tech leader'], ['LEADER II', 'Технологічний лідер', 'Tech leader'], ['LEADER III', 'Технологічний лідер', 'Tech leader'], ['LEADER IV', 'Технологічний лідер', 'Tech leader']],
    Q: [['SCOUT', 'Спостережний БПЛА', 'Observation UAV'], ['STRIKE', 'Ударний БПЛА · силует', 'Strike UAV · silhouette'], ['HEAVY', 'Вантажний БПЛА', 'Heavy cargo UAV'], ['FPV', 'FPV-квадрокоптер', 'FPV quadcopter']],
    J: [['UNIT·KARGO', 'Сервісний мех', 'Service mech'], ['UNIT·HEX', 'Сегментний андроїд', 'Segmented android'], ['UNIT·ORB', 'Сфера-левітатор', 'Levitating sphere'], ['UNIT·QUAD', 'Крокуюча платформа', 'Walking platform']],
    '10': [['TENS', 'Design pending', 'Design pending'], ['TENS', 'Design pending', 'Design pending'], ['TENS', 'Design pending', 'Design pending'], ['TENS', 'Design pending', 'Design pending']]
  };
  function info(c, en) {
    if (c.j) return { name: 'SYNTHES', sub: en ? 'Joker · system symbol' : 'Джокер · символ системи' };
    var x = INFO[c.r][SIDX[c.s]];
    return { name: x[0], sub: en ? x[2] : x[1] };
  }

  function illustration(c) {
    if (c.j) return joker();
    var i = SIDX[c.s];
    if (c.r === 'A') return ACE[i]();
    if (c.r === 'K') return crown(i);
    if (c.r === 'Q') return QUEEN[i]();
    if (c.r === 'J') return JACK[i]();
    return ten();
  }

  function index(c, virt) {
    var r = c.j ? 'S' : c.r;
    var o = '<text x="36" y="45" text-anchor="middle" class="skx-idx' + (c.j ? ' jk' : '') + '">' + r + '</text>';
    o += c.j ? '<circle cx="72" cy="34" r="9" fill="none" stroke="url(#skx-g-joker)" stroke-width="2.5"/><circle cx="72" cy="34" r="3" fill="' + C + '"/>' : suitAt(c.s, 60, 22, 24);
    return o;
  }

  /* Лицо карты. opts.virt = {r,s} — виртуальное назначение джокера (не физическая масть). */
  function face(c, opts) {
    opts = opts || {};
    var en = !!opts.en, inf = info(c, en);
    var stroke = c.j ? 'url(#skx-g-joker)' : 'url(#skx-g-frame)';
    var o = '<svg viewBox="0 0 250 350" role="img" aria-label="' + esc(ariaName(c, opts)) + '">' +
      '<rect x="3" y="3" width="244" height="344" rx="18" fill="url(#skx-g-face)" stroke="' + stroke + '" stroke-width="' + (c.j ? 4 : 2.5) + '"/>' +
      '<rect x="13" y="13" width="224" height="324" rx="12" fill="none" stroke="#2a3850"/>';
    if (!opts.virt) o += '<path d="M232 70 V38 Q232 18 212 18 H168" fill="none" stroke="' + C + '" stroke-opacity=".3" stroke-width="1.2"/><circle cx="168" cy="18" r="2.2" fill="' + C + '" fill-opacity=".6"/>';
    o += '<path d="M18 280 V312 Q18 332 38 332 H82" fill="none" stroke="' + C + '" stroke-opacity=".3" stroke-width="1.2"/><circle cx="82" cy="332" r="2.2" fill="' + C + '" fill-opacity=".6"/>';
    o += '<rect x="25" y="58" width="200" height="196" rx="10" fill="url(#skx-p-grid)" stroke="#223049"/>';
    o += '<svg x="25" y="58" width="200" height="196" viewBox="0 0 200 196" overflow="hidden">' + illustration(c) + '</svg>';
    o += '<text x="125" y="277" text-anchor="middle" class="skx-cap1">' + esc(inf.name) + '</text>';
    o += '<text x="125" y="294" text-anchor="middle" class="skx-cap2">' + esc(inf.sub) + '</text>';
    o += index(c) + '<g transform="rotate(180 125 175)">' + index(c) + '</g>';
    if (c.j && opts.virt) {
      o += '<rect x="134" y="14" width="102" height="34" rx="9" fill="#0b1018" stroke="' + C + '" stroke-dasharray="4 3" stroke-width="1.6"/>' +
        '<text x="146" y="37" class="skx-virt">' + opts.virt.r + '</text>' + suitAt(opts.virt.s, opts.virt.r === '10' ? 178 : 166, 20, 20, C) +
        '<text x="226" y="36" text-anchor="end" class="skx-virt-l">VIRT</text>';
    }
    return o + '</svg>';
  }

  /* Рубашка: симметрична при повороте на 180° вокруг (125,175). */
  function back() {
    var half = '<path d="M24 92 V44 Q24 24 44 24 H104" fill="none" stroke="' + C + '" stroke-opacity=".38" stroke-width="1.3"/><circle cx="104" cy="24" r="2.4" fill="' + C + '"/>' +
      '<path d="M40 120 V70 H70 V52 H96" fill="none" stroke="' + P + '" stroke-opacity=".32" stroke-width="1.2"/><circle cx="96" cy="52" r="2" fill="' + P + '"/>' +
      '<path d="M226 120 V96 H200 V72" fill="none" stroke="' + C + '" stroke-opacity=".25" stroke-width="1.2"/><circle cx="200" cy="72" r="2" fill="' + C + '" fill-opacity=".7"/>' +
      '<text x="125" y="44" text-anchor="middle" class="skx-brand">' + BRAND + '</text>';
    var em = '<circle cx="125" cy="175" r="70" fill="url(#skx-g-glow)" opacity=".45"/>' +
      '<circle cx="125" cy="175" r="64" fill="none" stroke="' + S + '" stroke-opacity=".28"/>' +
      '<circle cx="125" cy="175" r="52" fill="none" stroke="' + P + '" stroke-opacity=".55" stroke-dasharray="3 6"/>' +
      '<circle cx="101" cy="175" r="26" fill="none" stroke="' + C + '" stroke-width="3"/><circle cx="149" cy="175" r="26" fill="none" stroke="' + C + '" stroke-width="3"/>' +
      '<circle cx="101" cy="175" r="12" fill="none" stroke="' + P + '" stroke-width="1.6"/><circle cx="149" cy="175" r="12" fill="none" stroke="' + P + '" stroke-width="1.6"/>' +
      '<circle cx="125" cy="175" r="7" fill="' + C + '"/>' +
      '<path d="M125 103 L130 109 L125 115 L120 109 Z M125 235 L130 241 L125 247 L120 241 Z M53 175 L59 170 L65 175 L59 180 Z M185 175 L191 170 L197 175 L191 180 Z" fill="' + S + '" fill-opacity=".7"/>';
    return '<svg viewBox="0 0 250 350" role="img" aria-label="SYNTHES CORE">' +
      '<rect x="3" y="3" width="244" height="344" rx="18" fill="#0b1019" stroke="url(#skx-g-frame)" stroke-width="2.5"/>' +
      '<rect x="13" y="13" width="224" height="324" rx="12" fill="url(#skx-p-grid)" stroke="#2a3850"/>' +
      half + '<g transform="rotate(180 125 175)">' + half + '</g>' + em + '</svg>';
  }

  var RNAME = { '10': ['Десятка', 'Ten'], J: ['Валет', 'Jack'], Q: ['Дама', 'Queen'], K: ['Король', 'King'], A: ['Туз', 'Ace'] };
  var SNAME = { S: ['піки', 'spades'], H: ['черви', 'hearts'], D: ['бубни', 'diamonds'], C: ['трефи', 'clubs'] };
  function cardName(c, en) {
    if (c.j) return en ? 'Joker SYNTHES' : 'Джокер SYNTHES';
    var k = en ? 1 : 0; return RNAME[c.r][k] + ' ' + (en ? 'of ' : '') + SNAME[c.s][k];
  }
  function virtName(v, en) { return v ? v.r + ' ' + SNAME[v.s][en ? 1 : 0] : ''; }
  function ariaName(c, opts) {
    var s = cardName(c, opts.en) + ' — ' + info(c, opts.en).name;
    if (opts.virt) s += (opts.en ? ', virtual: ' : ', віртуально: ') + virtName(opts.virt, opts.en);
    return s;
  }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  return { BRAND: BRAND, defs: defs, face: face, back: back, info: info, suitIcon: suitIcon, cardName: cardName, virtName: virtName, SNAME: SNAME };
})();

/* ═══ SEKA VIEW · вкладка LAB → SEKA в SYNTHES CODE ═══════════════════════════
   Визуальный слой только читает состояние SEKA_CORE и отправляет действия.
   Ничего в существующей разметке не переписывается: панель создаётся рядом
   с lobby, вид регистрируется в SXDOCK.PAGES.lab.
   Диагностика: SXSEKA.selftest()   Откат: SXSEKA.off()
   ═════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.SXSEKA) return;
  var CORE = SEKA_CORE, ART = SEKA_ART;
  var V = '1.0.0';
  var K_STATS = 'sx_seka_stats_v1', K_SET = 'sx_seka_settings_v1';
  /* patch9 · правило владельца: без NPC — за столом только ты и Синтез в трёх ролях */
  var ROSTER = [
    { id: 'assistant', role: 'assistant', uk: 'АСИСТЕНТ', en: 'ASSISTANT', style: 'balanced' },
    { id: 'operator', role: 'operator', uk: 'ОПЕРАТОР', en: 'OPERATOR', style: 'cautious' },
    { id: 'dispatcher', role: 'dispatcher', uk: 'ДИСПЕТЧЕР', en: 'DISPATCHER', style: 'aggressive' }
  ];

  function $(id) { return document.getElementById(id); }
  function en() { try { return !!(window.SXCanon && SXCanon.lang && SXCanon.lang() === 'en'); } catch (e) { return false; } }
  function bi(uk, e) { return en() ? e : uk; }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function lsGet(k) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function pct(x) { return Math.round(x * 100) + '%'; }
  function num(x) { return (Math.round(x * 10) / 10).toFixed(1); }
  function reduced() { try { return window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }

  var SET = Object.assign({ bots: 3, anim: true, intuition: true, review: true }, lsGet(K_SET) || {});
  SET.bots = Math.max(1, Math.min(ROSTER.length, +SET.bots || 3));   /* раньше было до 6 ботов */
  var STATS = Object.assign(CORE.newStats(), lsGet(K_STATS) || {});
  function saveSet() { lsSet(K_SET, SET); }
  function saveStats() { lsSet(K_STATS, STATS); }

  var S = { tab: 'table', G: null, evSeen: 0, adv: null, advKey: null, estimated: false, estimate: 50, intu: null,
            hint: false, grade: null, timer: null, dealAnim: false, zoom: null, show: null, drill: null, confirmReset: false };
  var root = null, labMem = null, origOpen = null, moSub = null, moPanel = null;
  var uiRng = CORE.rngFrom((Date.now() ^ 0x5eca) >>> 0);

  /* ── Стили ──────────────────────────────────────────────────────────────── */
  function css() {
    if ($('sx-seka-style')) return;
    var st = document.createElement('style'); st.id = 'sx-seka-style';
    st.textContent = "#view-seka{--k-c:#69d9ee;--k-p:#a78bfa;--k-line:#263246;--k-text:#e8edf5;--k-muted:#9aa7bb;--k-warn:#f9c478;--k-bad:#ff7a8a;color:var(--k-text)}\n#view-seka .skx-defs{position:absolute;width:0;height:0;overflow:hidden}\n#view-seka .skx-head{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-start;justify-content:space-between;margin-bottom:12px}\n#view-seka .skx-ttl{font-family:var(--orb,inherit);font-weight:700;letter-spacing:.12em;font-size:14px}\n#view-seka .skx-sub{font:10px/1.6 var(--mono,monospace);letter-spacing:.16em;color:var(--k-muted)}\n#view-seka .skx-pills{display:flex;flex-wrap:wrap;gap:6px}\n#view-seka .skx-pill{font:10px/1 var(--mono,monospace);letter-spacing:.06em;padding:6px 9px;border:1px solid var(--k-line);border-radius:99px;color:var(--k-muted)}\n#view-seka .skx-pill.ok{color:var(--k-c);border-color:rgba(105,217,238,.35)}\n#view-seka .skx-pill.warn{color:var(--k-warn);border-color:rgba(249,196,120,.35)}\n#view-seka .skx-tabs{display:flex;gap:6px;overflow-x:auto;margin-bottom:14px;scrollbar-width:none}\n#view-seka .skx-tabs::-webkit-scrollbar{display:none}\n#view-seka .skx-tabs button{flex:0 0 auto;min-height:38px;padding:0 14px;border-radius:99px;border:1px solid var(--k-line);background:transparent;color:var(--k-muted);font:12px var(--mono,monospace);cursor:pointer}\n#view-seka .skx-tabs button[aria-selected=true]{color:#fff;border-color:var(--k-c);background:rgba(105,217,238,.08)}\n#view-seka .skx-h2{font-weight:700;font-size:15px;margin:0 0 6px}\n#view-seka .skx-hint{font-size:12.5px;line-height:1.6;color:var(--k-muted);margin:6px 0}\n#view-seka .skx-fine{font-size:11px;line-height:1.55;color:rgba(154,167,187,.75);margin:10px 0 0}\n#view-seka .skx-lbl{font:10px/1.6 var(--mono,monospace);letter-spacing:.12em;text-transform:uppercase;color:var(--k-muted);margin:6px 0}\n#view-seka .skx-card-box{border:1px solid var(--k-line);border-radius:14px;padding:16px;background:rgba(16,22,32,.65);margin-bottom:12px}\n#view-seka .skx-btn{min-height:42px;padding:0 16px;border-radius:12px;border:1px solid var(--k-line);background:#141c28;color:var(--k-text);font:600 13px inherit;cursor:pointer;font-family:inherit}\n#view-seka .skx-btn.sm{min-height:32px;padding:0 12px;font-size:12px}\n#view-seka .skx-btn.pri{border-color:var(--k-c);background:rgba(105,217,238,.14);color:#fff}\n#view-seka .skx-btn.bad{border-color:rgba(255,122,138,.45);color:#ffd3d9}\n#view-seka .skx-btn.ghost{background:transparent;color:var(--k-muted)}\n#view-seka .skx-btn:disabled{opacity:.38;cursor:not-allowed}\n#view-seka .skx-btn:focus-visible,#view-seka .skx-card.face:focus-visible{outline:2px solid var(--k-c);outline-offset:2px}\n#view-seka .skx-lnk{background:none;border:0;color:var(--k-muted);text-decoration:underline;font:inherit;cursor:pointer;padding:0}\n#view-seka .skx-btns{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}\n#view-seka .skx-btns.center{justify-content:center}\n#view-seka .skx-row{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin:12px 0}\n#view-seka .skx-seg{display:flex;border:1px solid var(--k-line);border-radius:10px;overflow:hidden}\n#view-seka .skx-seg button{min-width:40px;min-height:38px;background:transparent;border:0;border-right:1px solid var(--k-line);color:var(--k-muted);cursor:pointer;font:600 13px inherit}\n#view-seka .skx-seg button:last-child{border-right:0}\n#view-seka .skx-seg button[aria-pressed=true]{background:rgba(105,217,238,.16);color:#fff}\n#view-seka .skx-tgs{display:grid;gap:8px;margin:12px 0}\n#view-seka .skx-tg{display:flex;gap:10px;align-items:center;font-size:13px;cursor:pointer}\n#view-seka .skx-tg input{width:18px;height:18px;accent-color:var(--k-c)}\n#view-seka .skx-roster{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 14px}\n#view-seka .skx-roster span{font:11px var(--mono,monospace);padding:4px 8px;border-radius:8px;background:rgba(255,255,255,.04);color:var(--k-muted)}\n#view-seka .skx-in{width:110px;min-height:42px;border-radius:12px;border:1px solid var(--k-line);background:#0d131d;color:#fff;font:700 18px inherit;text-align:center}\n#view-seka .skx-bar{display:flex;flex-wrap:wrap;gap:12px;align-items:center;font:11px var(--mono,monospace);color:var(--k-muted)}\n#view-seka .skx-bar .skx-lnk{margin-left:auto}\n#view-seka .skx-si{width:1em;height:1em;vertical-align:-.12em;display:inline-block}\n\n#view-seka .skx-table{position:relative;width:calc(100% - 24px);margin:34px auto 44px;aspect-ratio:16/6.4;min-height:230px;max-height:360px;border-radius:50%/46%;\n  background:radial-gradient(ellipse at 50% 45%,#17253c 0%,#0f1726 58%,#0a0f18 100%);border:1px solid #2a3a55;\n  box-shadow:inset 0 0 60px rgba(105,217,238,.07),0 0 0 6px #0d121b,0 0 0 7px #263246}\n#view-seka .skx-table::before{content:\"\";position:absolute;inset:9%;border-radius:50%;border:1px dashed rgba(105,217,238,.13);pointer-events:none}\n#view-seka .skx-center{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);text-align:center;display:flex;flex-direction:column;align-items:center;gap:2px}\n#view-seka .skx-deck .skx-card{width:30px}\n#view-seka .skx-bank{font:700 24px var(--orb,inherit);color:#fff;line-height:1.1}\n#view-seka .skx-bank small{display:block;font:9px var(--mono,monospace);letter-spacing:.2em;color:var(--k-muted);text-transform:uppercase}\n#view-seka .skx-phase{font:10px var(--mono,monospace);letter-spacing:.1em;color:var(--k-c)}\n#view-seka .skx-seat{position:absolute;transform:translate(-50%,-50%);min-width:76px;max-width:118px;text-align:center;padding:6px 8px;border-radius:12px;\n  background:rgba(10,14,20,.9);border:1px solid var(--k-line);font-size:11px;transition:border-color .2s,box-shadow .2s,opacity .2s}\n#view-seka .skx-seat.turn{border-color:var(--k-c);box-shadow:0 0 0 1px var(--k-c),0 0 16px rgba(105,217,238,.28)}\n#view-seka .skx-seat.folded,#view-seka .skx-seat.out{opacity:.42}\n#view-seka .skx-seat.tie{border-color:var(--k-warn)}\n#view-seka .skx-seat.win{border-color:var(--k-c);animation:skx-win 1.8s ease-out 1}\n#view-seka .skx-sn{font-weight:700;letter-spacing:.06em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n#view-seka .skx-sn i{font-style:normal;font-weight:400;color:var(--k-muted);font-size:9.5px}\n#view-seka .skx-sm{font:10.5px var(--mono,monospace);color:var(--k-muted);white-space:nowrap}\n#view-seka .skx-sm b{color:#fff}\n#view-seka .skx-dark{color:var(--k-p)}\n#view-seka .skx-la{font:10px/1.3 var(--mono,monospace);color:var(--k-muted);min-height:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n#view-seka .skx-pts{color:var(--k-c);font-weight:700}\n#view-seka .skx-mini{display:flex;gap:3px;justify-content:center;margin:4px 0;min-height:20px}\n#view-seka .skx-mini .skx-card{width:26px}\n\n#view-seka .skx-card{display:block;width:100%;aspect-ratio:5/7;position:relative;border-radius:8%;padding:0;margin:0;border:0;background:none;transition:transform .2s,opacity .2s,filter .2s}\n#view-seka button.skx-card{cursor:zoom-in}\n#view-seka .skx-card svg{display:block;width:100%;height:100%}\n#view-seka .skx-card.combo,#view-seka .skx-card.inc{transform:translateY(-7%);filter:drop-shadow(0 0 6px rgba(105,217,238,.55))}\n#view-seka .skx-card.dim{opacity:.42}\n#view-seka .skx-card.jk svg{filter:drop-shadow(0 0 6px rgba(167,139,250,.5))}\n#view-seka .skx-me{display:flex;flex-direction:column;align-items:center;gap:8px;margin-top:6px}\n#view-seka .skx-hand{display:flex;gap:10px;justify-content:center}\n#view-seka .skx-hand .skx-card{width:min(26vw,124px)}\n#view-seka .skx-val{font-size:13px;color:var(--k-muted);text-align:center;line-height:1.7}\n#view-seka .skx-val b{color:#fff;font-size:18px}\n#view-seka .skx-v{color:var(--k-c)}\n#view-seka .skx-actions{margin-top:12px}\n#view-seka .skx-actions .skx-btns{justify-content:center}\n#view-seka .skx-wait{text-align:center;font:12px var(--mono,monospace);color:var(--k-muted);padding:12px}\n#view-seka .skx-intu{border:1px solid rgba(167,139,250,.35);border-radius:14px;padding:12px 14px;background:rgba(167,139,250,.06)}\n#view-seka .skx-slider{display:flex;align-items:center;gap:12px}\n#view-seka .skx-slider input{flex:1;accent-color:var(--k-p);min-height:32px}\n#view-seka .skx-slider b{min-width:48px;text-align:right;font-size:18px}\n#view-seka .skx-svara,#view-seka .skx-result{text-align:center;font-size:13px;padding:10px 12px;border-radius:12px;border:1px solid var(--k-line);background:rgba(255,255,255,.03);line-height:1.6}\n#view-seka .skx-svara{border-color:rgba(249,196,120,.45)}\n#view-seka .skx-result.won{border-color:var(--k-c);background:rgba(105,217,238,.07)}\n#view-seka .skx-coach{margin-top:12px;border:1px solid var(--k-line);border-radius:14px;padding:10px 14px;background:rgba(16,22,32,.65)}\n#view-seka .skx-coach-r{font-size:12.5px;line-height:1.6;padding:6px 0;border-bottom:1px solid rgba(255,255,255,.05)}\n#view-seka .skx-coach-r .skx-lbl{display:inline;margin-right:6px;color:var(--k-c)}\n#view-seka .skx-ev{display:flex;flex-wrap:wrap;gap:6px;margin-top:4px;font:11px var(--mono,monospace)}\n#view-seka .skx-ev span{padding:2px 7px;border-radius:7px;background:rgba(255,255,255,.04);color:var(--k-muted)}\n#view-seka .skx-ev span.rec{color:#fff;background:rgba(105,217,238,.16)}\n#view-seka .skx-vd.ok{color:var(--k-c)}#view-seka .skx-vd.mid{color:var(--k-warn)}#view-seka .skx-vd.bad{color:var(--k-bad)}\n#view-seka .skx-log{margin-top:12px;font-size:12px;color:var(--k-muted)}\n#view-seka .skx-log summary{cursor:pointer;min-height:32px;line-height:32px;font:11px var(--mono,monospace);letter-spacing:.1em;text-transform:uppercase}\n#view-seka .skx-log ol{margin:4px 0 0;padding-left:20px;line-height:1.7}\n#view-seka .skx-insp{display:grid;grid-template-columns:minmax(110px,170px) 1fr;gap:14px;align-items:start;border:1px solid var(--k-line);border-radius:14px;padding:12px;margin:12px 0;background:rgba(16,22,32,.8)}\n#view-seka .skx-insp-c svg{width:100%;height:auto;display:block}\n#view-seka .skx-warnbox{font-size:12.5px;line-height:1.6;padding:8px 10px;border-radius:10px;border:1px dashed var(--k-c);color:#d9f6fb}\n#view-seka .skx-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-bottom:12px}\n#view-seka .skx-tile{border:1px solid var(--k-line);border-radius:14px;padding:12px;background:rgba(16,22,32,.65);display:flex;flex-direction:column;gap:2px}\n#view-seka .skx-tile b{font:700 22px var(--orb,inherit);color:#fff}\n#view-seka .skx-tile span{font-size:11.5px;color:var(--k-muted)}\n#view-seka .skx-tile i{font-style:normal;font:10px var(--mono,monospace);color:rgba(154,167,187,.7)}\n#view-seka .skx-spark{display:flex;align-items:flex-end;gap:3px;height:56px;margin:6px 0 12px}\n#view-seka .skx-spark i{flex:1;max-width:14px;background:linear-gradient(var(--k-p),rgba(167,139,250,.25));border-radius:3px 3px 0 0}\n#view-seka .skx-gallery{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:12px;margin:12px 0}\n#view-seka .skx-gallery figure{margin:0}\n#view-seka .skx-gallery figcaption{font-size:10.5px;color:var(--k-muted);text-align:center;margin-top:4px}\n#view-seka .skx-rules ul{margin:6px 0 12px;padding-left:20px;font-size:13px;line-height:1.7}\n#view-seka .skx-cap1{font:700 17px var(--orb,system-ui,sans-serif);fill:#e8edf5;letter-spacing:.08em}\n#view-seka .skx-cap2{font:11px var(--mono,ui-monospace,monospace);fill:#9aa7bb}\n#view-seka .skx-idx{font:700 32px system-ui,sans-serif;fill:#f2f5fa}\n#view-seka .skx-idx.jk{fill:#69d9ee}\n#view-seka .skx-ill-t{font:9px var(--mono,ui-monospace,monospace);fill:#f9c478;letter-spacing:.1em}\n#view-seka .skx-ten{font:700 92px system-ui,sans-serif;fill:none;stroke:#3a4a62;stroke-width:2}\n#view-seka .skx-brand{font:700 10px system-ui,sans-serif;fill:#9aa7bb;letter-spacing:.14em}\n#view-seka .skx-virt{font:700 20px system-ui,sans-serif;fill:#69d9ee}\n#view-seka .skx-virt-l{font:9px ui-monospace,monospace;fill:#69d9ee;letter-spacing:.1em}\n#view-seka .skx-blink{animation:skx-blink 1.2s steps(2) infinite}\n#view-seka .skx-fly{animation:skx-fly .48s cubic-bezier(.2,.8,.2,1) both}\n@keyframes skx-fly{from{transform:translate(var(--dx,0),var(--dy,0)) scale(.45) rotate(-10deg);opacity:0}to{transform:none;opacity:1}}\n@keyframes skx-win{0%{box-shadow:0 0 0 0 rgba(105,217,238,.55)}100%{box-shadow:0 0 0 16px rgba(105,217,238,0)}}\n@keyframes skx-blink{50%{opacity:0}}\n#view-seka.skx-noanim *,#view-seka.skx-noanim *::before{animation:none!important;transition:none!important}\n@media (prefers-reduced-motion:reduce){#view-seka *{animation:none!important;transition:none!important}}\n@media (max-width:640px){\n  #view-seka .skx-table{aspect-ratio:4/3.5;width:calc(100% - 12px);margin:30px auto 40px;border-radius:46%/40%}\n  #view-seka .skx-seat{min-width:62px;max-width:82px;padding:4px 5px;font-size:10px;border-radius:10px}\n  #view-seka .skx-sn i{display:none}\n  #view-seka .skx-sm{font-size:9.5px}\n  #view-seka .skx-la{font-size:9px}\n  #view-seka .skx-mini .skx-card{width:18px}\n  #view-seka .skx-bank{font-size:20px}\n  #view-seka .skx-btn{flex:1 1 auto}\n  #view-seka .skx-insp{grid-template-columns:110px 1fr}\n}\n";
    document.head.appendChild(st);
  }

  /* ── Карты в DOM ─────────────────────────────────────────────────────────
     Закрытая карта рендерится ТОЛЬКО рубашкой: ни id, ни масти, ни подписи
     в разметке нет — DARK MODE нельзя «подсмотреть» через инспектор. */
  function cardBack(cls) { return '<span class="skx-card back ' + (cls || '') + '">' + ART.back() + '</span>'; }
  function cardFace(c, o) {
    o = o || {};
    var cls = 'skx-card face' + (c.j ? ' jk' : '') + (o.cls ? ' ' + o.cls : '');
    var v = o.virt ? ' data-virt="' + o.virt.r + o.virt.s + '"' : '';
    return '<button type="button" class="' + cls + '" data-k="zoom" data-card="' + c.id + '"' + v + '>' + ART.face(c, { en: en(), virt: o.virt || null }) + '</button>';
  }

  /* ── Подключение к навигации SYNTHES ───────────────────────────────────── */
  function ensurePanel() {
    var el = $('view-seka'); if (el) return el;
    var host = document.querySelector('[data-view="lobby"]');
    if (!host || !host.parentNode) return null;
    el = document.createElement('div');
    el.className = 'panel'; el.id = 'view-seka';
    el.setAttribute('data-page', 'space'); el.setAttribute('data-view', 'seka');
    el.hidden = true; el.style.padding = '18px';
    host.parentNode.appendChild(el);
    el.addEventListener('click', onPanelClick);
    el.addEventListener('input', onPanelInput);
    el.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target && e.target.id === 'skx-drill-in') { e.preventDefault(); drillCheck(); } });
    return el;
  }
  function register() {
    if (!window.SXDOCK || !SXDOCK.PAGES || !SXDOCK.PAGES.lab || !SXDOCK.SLOT || !SXDOCK.OWNER) return false;
    if (SXDOCK.PAGES.lab.indexOf('seka') < 0) SXDOCK.PAGES.lab.push('seka');
    SXDOCK.SLOT.seka = 'lab'; SXDOCK.OWNER.seka = 'space';
    if (!origOpen) {
      origOpen = SXDOCK.open;
      SXDOCK.open = function () {
        var r = origOpen.apply(this, arguments);
        try { var rt = SXDOCK.route(); if (rt.page === 'lab' && rt.view === 'seka') show(); } catch (e) {}
        return r;
      };
    }
    return true;
  }
  function onCapture(e) {
    var t = e.target; if (!t || !t.closest || !window.SXDOCK) return;
    var b = t.closest('#subnav [data-sub="seka"]');
    var lab = t.closest('#nav [data-page="lab"]');
    if (b || (lab && labMem === 'seka')) { e.stopPropagation(); e.preventDefault(); SXDOCK.open('lab', 'seka'); return; }
    if (t.closest('#nav [data-page]') || t.closest('#subnav [data-sub]') || t.closest('[data-go]')) setTimeout(check, 0);
  }
  function check() {
    try {
      var r = SXDOCK.route(), el = $('view-seka');
      if (r.page === 'lab') labMem = r.view;
      if (r.page === 'lab' && r.view === 'seka' && el && el.hidden) show();
    } catch (e) {}
  }
  function relabel() {
    var b = document.querySelector('#subnav [data-sub="seka"]');
    if (b && b.textContent !== 'SEKA') b.textContent = 'SEKA';
  }
  function show() {
    var el = ensurePanel(); if (!el) return;
    Array.prototype.forEach.call(document.querySelectorAll('[data-view]'), function (n) { n.hidden = (n !== el); });
    labMem = 'seka'; relabel(); render(); pump();
    try { window.scrollTo({ top: 0, behavior: 'instant' }); } catch (e) { window.scrollTo(0, 0); }
  }
  function visible() { return !!(root && !root.hidden); }

  /* Меню ☰ оболочки sx2 перестраивается при каждом открытии: добавляем пункт после отрисовки. */
  var moMenu = null;
  function injectMenu() {
    var dr = $('sx2-drawer'); if (!dr || dr.querySelector('[data-seka-item]')) return;
    var groups = dr.querySelectorAll('.g'), grp = null;
    Array.prototype.forEach.call(groups, function (g) { var t = g.querySelector('.gt'); if (t && /^\s*lab\s*$|virtual ?lab|virtuall ?field/i.test(t.textContent)) grp = g; });
    if (!grp) return;
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'it'; b.setAttribute('data-seka-item', '1'); b.textContent = bi('SEKA · тренажер', 'SEKA · trainer');
    b.onclick = function () { try { if (window.SXSHELL && SXSHELL.close) SXSHELL.close(); } catch (e) {} SXDOCK.open('lab', 'seka'); };
    grp.appendChild(b);
  }
  function watchMenu() {
    var dr = $('sx2-drawer');
    if (!dr) { if (watchMenu.n++ < 40) setTimeout(watchMenu, 250); return; }
    moMenu = new MutationObserver(function () { injectMenu(); });
    moMenu.observe(dr, { childList: true }); injectMenu();
  }
  watchMenu.n = 0;

  /* ── Поток партии ──────────────────────────────────────────────────────── */
  function delay() { return (SET.anim && !reduced()) ? 700 : 160; }
  function startGame() {
    var players = [{ id: 'you', name: bi('ТИ', 'YOU'), kind: 'human' }].concat(ROSTER.slice(0, SET.bots).map(function (b) {
      return { id: b.id, name: bi(b.uk, b.en), kind: 'synthes', role: b.role, style: b.style };
    }));
    S.G = CORE.createGame({ players: players });
    S.evSeen = 0; S.grade = null; S.intu = null; S.show = null; S.zoom = null;
    nextHand();
  }
  function nextHand() { CORE.newHand(S.G); S.dealAnim = true; S.grade = null; S.intu = null; changed(); }
  function changed() { ingest(); render(); pump(); }
  function ingest() {
    var G = S.G; if (!G) return;
    G.events.forEach(function (ev) {
      if (ev.n < S.evSeen) return;
      S.evSeen = ev.n + 1;
      if (ev.t === 'deal') S.dealAnim = true;
      if (ev.t === 'showdown') S.show = ev;
      if (ev.t === 'svara') STATS.svaras++;
      if (ev.t === 'refill' && ev.p === 'you') STATS.refills++;
      if (ev.t === 'win') {
        STATS.hands++;
        if (ev.winners.indexOf('you') >= 0) { if (ev.winners.length > 1) STATS.splits++; else STATS.wins++; }
        saveStats();
      }
    });
  }
  function pump() {
    clearTimeout(S.timer); S.timer = null;
    var G = S.G; if (!G || !visible()) return;
    if (G.phase === 'betting') {
      var p = CORE.byId(G, G.turn);
      if (p && p.kind === 'synthes') S.timer = setTimeout(function () {
        if (!S.G || S.G !== G || G.turn !== p.id) return;
        CORE.act(G, p.id, CORE.botDecide(G, p.id, uiRng)); changed();
      }, delay());
    } else if (G.phase === 'svara') {
      CORE.svaraOpen(G).forEach(function (id) { if (CORE.byId(G, id).kind === 'synthes') CORE.botSvara(G, id, uiRng); });
      if (CORE.svaraReady(G)) S.timer = setTimeout(function () {
        if (S.G !== G || !CORE.svaraReady(G)) return;
        CORE.svaraDeal(G); changed();
      }, SET.anim && !reduced() ? 2200 : 600);
      else render();
    }
  }
  function myKey() {
    var G = S.G, me = CORE.byId(G, 'you');
    return G.handNo + ':' + G.svara + ':' + G.evN + ':' + (me.dark ? 'd' : 's');
  }
  function prepareHuman() {
    var G = S.G;
    if (!G || G.phase !== 'betting' || G.turn !== 'you') return;
    var k = myKey();
    if (S.advKey === k) return;
    S.advKey = k; S.adv = CORE.advise(G, 'you', 1500, uiRng);
    S.estimated = !SET.intuition; S.estimate = 50; S.hint = false; S.intu = null;
  }
  function human(action) {
    var G = S.G; if (!G || G.turn !== 'you' || !S.adv) return;
    if (SET.intuition && !S.estimated) return;
    var g = CORE.grade(S.adv, action);
    STATS.decisions++; STATS[g.verdict]++; STATS.evLoss += g.loss; saveStats();
    S.grade = { g: g, adv: S.adv };
    if (CORE.act(G, 'you', action).ok) changed();
  }
  function estimateSubmit(skip) {
    if (!S.adv) return;
    S.estimated = true;
    if (!skip) {
      var actual = S.adv.equity.share * 100, err = Math.abs(S.estimate - actual);
      S.intu = { est: S.estimate, actual: actual, err: err };
      STATS.intu.n++; STATS.intu.sumAbs += err; STATS.intu.recent.push(Math.round(err));
      if (STATS.intu.recent.length > 30) STATS.intu.recent.shift();
      saveStats();
    }
    render();
  }

  /* ── Тренажёр счёта ────────────────────────────────────────────────────── */
  function drillNew() { S.drill = { cards: CORE.randomHand(uiRng, 0.3), t0: Date.now(), done: false }; render(); setTimeout(function () { var i = $('skx-drill-in'); if (i) i.focus(); }, 30); }
  function drillCheck() {
    var d = S.drill, i = $('skx-drill-in'); if (!d || d.done || !i) return;
    var v = parseInt(i.value, 10); if (!(v >= 0)) return;
    var ev = CORE.evaluate(d.cards), ms = Date.now() - d.t0;
    d.done = true; d.answer = v; d.ev = ev; d.ms = ms; d.ok = v === ev.points;
    STATS.drill.n++; if (d.ok) STATS.drill.correct++; STATS.drill.sumMs += ms;
    STATS.drill.recent.push(d.ok ? 1 : 0); if (STATS.drill.recent.length > 30) STATS.drill.recent.shift();
    saveStats(); render();
  }
  function explain(ev, cards) {
    var byId = {}; cards.forEach(function (c) { byId[c.id] = c; });
    function lbl(id) {
      if (id === 'JK') return 'JK→' + ev.jokerAs.r + ART.suitIcon(ev.jokerAs.s);
      var c = byId[id]; return c.r + ART.suitIcon(c.s);
    }
    function val(id) { var r = id === 'JK' ? ev.jokerAs.r : byId[id].r; return CORE.RULES.value[r]; }
    if (ev.kind === 'three_aces') return bi('три тузи', 'three aces') + ' (' + ev.used.map(lbl).join(' ') + ') = 33';
    if (ev.kind === 'two_aces') return bi('два тузи', 'two aces') + ' (' + ev.used.map(lbl).join(' ') + ') = 22';
    return bi('масть ', 'suit ') + ART.suitIcon(ev.suit) + ': ' + ev.used.map(function (id) { return lbl(id) + '(' + val(id) + ')'; }).join(' + ') + ' = ' + ev.points;
  }

  /* ── Рендер ─────────────────────────────────────────────────────────────── */
  var TABS = [['table', 'Стіл', 'Table'], ['drill', 'Рахунок', 'Counting'], ['stats', 'Статистика', 'Stats'], ['deck', 'Колода', 'Deck'], ['rules', 'Правила', 'Rules']];
  function render() {
    root = ensurePanel(); if (!root) return;
    if (root.hidden) return;
    root.classList.toggle('skx-noanim', !SET.anim);
    var R = CORE.RULES;
    var h = ART.defs() +
      '<div class="skx-head"><div><div class="skx-ttl">SEKA · ' + bi('ТРЕНАЖЕР БЕЗ LLM', 'TRAINER WITHOUT LLM') + '</div>' +
      '<div class="skx-sub">' + esc(ART.BRAND) + '</div></div><div class="skx-pills">' +
      '<span class="skx-pill ok">' + bi('ОФЛАЙН · 0 API · 0 КЛЮЧІВ', 'OFFLINE · 0 API · 0 KEYS') + '</span>' +
      '<span class="skx-pill warn">SEKA-21 v' + R.version + ' · ' + bi('ПРАВИЛА НЕ ЗАТВЕРДЖЕНО', 'RULES NOT APPROVED') + '</span>' +
      '<span class="skx-pill">' + bi('ТРЕНУВАЛЬНІ ФІШКИ ≠ TOKEN ENGINE', 'TRAINING CHIPS ≠ TOKEN ENGINE') + '</span></div></div>' +
      '<div class="skx-tabs" role="tablist">' + TABS.map(function (t) {
        return '<button type="button" role="tab" data-k="tab" data-v="' + t[0] + '" aria-selected="' + (S.tab === t[0]) + '">' + bi(t[1], t[2]) + '</button>';
      }).join('') + '</div><div class="skx-body">';
    if (S.tab === 'table') h += S.G ? tableHTML() : setupHTML();
    else if (S.tab === 'drill') h += drillHTML();
    else if (S.tab === 'stats') h += statsHTML();
    else if (S.tab === 'deck') h += deckHTML();
    else h += rulesHTML();
    h += '</div>';
    root.innerHTML = h;
    if (S.tab === 'table' && S.G && S.dealAnim) { S.dealAnim = false; animateDeal(); }
  }

  function toggle(k, on, uk, e) {
    return '<label class="skx-tg"><input type="checkbox" data-k="set" data-v="' + k + '"' + (on ? ' checked' : '') + '><span>' + bi(uk, e) + '</span></label>';
  }
  function setupHTML() {
    var h = '<div class="skx-card-box"><div class="skx-h2">' + bi('Новий стіл', 'New table') + '</div>' +
      '<p class="skx-hint">' + bi('Суперники — Синтез у ролях Асистент, Оператор, Диспетчер. Правило столу: NPC не грають — лише людина й Синтез. Помічник рахує шанс методом Монте-Карло і оцінює твої рішення. Ні мовних моделей, ні мережевих запитів.',
        'Opponents — Synthes as Assistant, Operator, Dispatcher. Table rule: no NPCs — only a human and Synthes. The coach estimates your chance via Monte Carlo and grades your decisions. No language models, no network calls.') + '</p>' +
      '<div class="skx-row"><span class="skx-lbl">' + bi('Ролей Синтезу за столом', 'Synthes roles at the table') + '</span><div class="skx-seg">';
    for (var i = 1; i <= ROSTER.length; i++) h += '<button type="button" data-k="bots" data-v="' + i + '" aria-pressed="' + (SET.bots === i) + '">' + i + '</button>';
    h += '</div></div><div class="skx-tgs">' +
      toggle('intuition', SET.intuition, 'Інтуїція: оцінюю свій шанс перед ходом', 'Intuition: estimate my chance before acting') +
      toggle('review', SET.review, 'Розбір: після роздачі показувати карти Синтезу', 'Review: reveal Synthes cards after the hand') +
      toggle('anim', SET.anim, 'Анімації роздачі та виділення', 'Deal and highlight animations') + '</div>' +
      '<div class="skx-roster">' + ROSTER.slice(0, SET.bots).map(function (b) { return '<span>SYNTHES·' + bi(b.uk, b.en) + ' · ' + styleName(b.style) + '</span>'; }).join('') + '</div>' +
      '<button type="button" class="skx-btn pri" data-k="start">' + bi('Почати гру', 'Start game') + '</button></div>';
    return h;
  }
  function styleName(s) { return { cautious: bi('обережний', 'cautious'), balanced: bi('баланс', 'balanced'), aggressive: bi('агресивний', 'aggressive') }[s] || s; }

  function seatPos(i, n) {
    var t = (i + 0.5) / n, a = (150 + t * 240) * Math.PI / 180;
    var x = 50 + 46 * Math.cos(a), y = 50 + 46 * Math.sin(a);
    return { x: Math.max(13, Math.min(87, x)), y: Math.max(9, y) };
  }
  function revealed(p) {
    var G = S.G, sh = S.show;
    if (sh && sh.hand === G.handNo && ((G.phase === 'done' && sh.svara === G.svara) || (G.phase === 'svara' && sh.svara === G.svara - 1))) {
      for (var i = 0; i < sh.players.length; i++) if (sh.players[i].p === p.id) return sh.players[i];
    }
    if (G.phase === 'done' && SET.review && p.hand.length === 3) {
      var e = CORE.evaluate(p.hand);
      return { p: p.id, cards: p.hand.map(function (c) { return c.id; }), points: e.points, kind: e.kind, suit: e.suit, used: e.used, jokerAs: e.jokerAs, review: true };
    }
    return null;
  }
  function winners() { var G = S.G; return G.phase === 'done' && G.result ? G.result.winners : []; }
  function topIds() { var sh = S.show, G = S.G; return (sh && G.phase === 'svara' && sh.hand === G.handNo) ? sh.top : []; }
  function handCards(rv, size) {
    return rv.cards.map(function (id) {
      var c = CORE.card(id), inCombo = rv.used.indexOf(id) >= 0;
      return cardFace(c, { virt: c.j ? rv.jokerAs : null, cls: (rv.review ? '' : (inCombo ? 'combo' : 'dim')) + ' ' + (size || '') });
    }).join('');
  }
  function lastLabel(p) {
    if (p.folded) return bi('пас', 'fold');
    return { call: bi('підтримав', 'called'), raise: bi('підвищив', 'raised') }[p.last] || '';
  }
  function seatHTML(p, pos) {
    var G = S.G, rv = revealed(p), w = winners().indexOf(p.id) >= 0, tie = topIds().indexOf(p.id) >= 0;
    var cls = 'skx-seat' + (G.turn === p.id ? ' turn' : '') + (p.folded ? ' folded' : '') + (!p.inHand ? ' out' : '') + (w ? ' win' : '') + (tie ? ' tie' : '');
    var cards = '';
    if (rv) cards = handCards(rv, 'mini');
    else if (p.inHand && p.hand.length) cards = p.hand.map(function (_, i) { return cardBack('mini skx-dealt'); }).join('');
    return '<div class="' + cls + '" style="left:' + pos.x.toFixed(1) + '%;top:' + pos.y.toFixed(1) + '%" data-seat="' + p.id + '">' +
      '<div class="skx-sn">' + esc(p.name) + (p.kind === 'synthes' ? ' <i>SYNTHES · ' + styleName(p.style) + '</i>' : '') + '</div>' +
      '<div class="skx-mini">' + cards + '</div>' +
      '<div class="skx-sm"><b>' + p.chips + '</b>' + (p.inHand && !p.folded && p.dark && G.phase === 'betting' ? ' · <span class="skx-dark">' + bi('ТЕМНА', 'DARK') + '</span>' : '') +
      (rv ? ' · <span class="skx-pts">' + rv.points + '</span>' : '') + '</div>' +
      '<div class="skx-la">' + (rv ? '' : esc(lastLabel(p))) + '</div></div>';
  }
  function phaseLabel() {
    var G = S.G;
    if (G.phase === 'betting') return G.svara ? bi('Свара · торги', 'Svara · betting') + ' ' + G.svara : bi('Торги', 'Betting');
    if (G.phase === 'svara') return bi('Свара', 'Svara') + ' ' + G.svara;
    if (G.phase === 'done') return bi('Роздачу завершено', 'Hand over');
    return '';
  }
  function tableHTML() {
    var G = S.G, me = CORE.byId(G, 'you');
    prepareHuman();
    var opps = G.players.filter(function (p) { return p.id !== 'you'; });
    var h = '<div class="skx-bar"><span>' + bi('Роздача', 'Hand') + ' #' + G.handNo + '</span><span>seed ' + G.handSeed.toString(16) + '</span>' +
      '<span>' + bi('ставка', 'stake') + ' ' + G.stake + '</span><button type="button" class="skx-lnk" data-k="quit">' + bi('Завершити гру', 'End game') + '</button></div>';
    h += '<div class="skx-table" id="skx-table">';
    opps.forEach(function (p, i) { h += seatHTML(p, seatPos(i, opps.length)); });
    h += '<div class="skx-center"><div class="skx-deck" id="skx-deck">' + cardBack('mini') + '</div>' +
      '<div class="skx-bank">' + G.bank + '<small>' + bi('банк', 'bank') + '</small></div><div class="skx-phase">' + esc(phaseLabel()) + '</div></div>';
    var meW = winners().indexOf('you') >= 0, meT = topIds().indexOf('you') >= 0;
    h += '<div class="skx-seat me' + (G.turn === 'you' ? ' turn' : '') + (meW ? ' win' : '') + (meT ? ' tie' : '') + (me.folded ? ' folded' : '') + '" style="left:50%;top:100%" data-seat="you">' +
      '<div class="skx-sn">' + esc(me.name) + '</div><div class="skx-sm"><b>' + me.chips + '</b>' +
      (me.inHand && !me.folded && me.dark && G.phase === 'betting' ? ' · <span class="skx-dark">' + bi('ТЕМНА', 'DARK') + '</span>' : (lastLabel(me) ? ' · ' + lastLabel(me) : '')) + '</div></div>';
    h += '</div>';
    h += myHandHTML(me) + inspectorHTML() + actionsHTML(me) + coachHTML() + logHTML();
    return h;
  }
  function myHandHTML(me) {
    var G = S.G, h = '<div class="skx-me">';
    if (!me.inHand || (G.phase === 'svara' && G.pending && G.pending.tied.indexOf('you') < 0)) {
      var canJoin = G.phase === 'svara' && CORE.svaraOpen(G).indexOf('you') >= 0;
      return h + '<p class="skx-hint">' + (canJoin ? bi('Ти поза сварою, але можеш увійти — рішення нижче.', 'You are outside the svara but may join — decide below.')
        : bi('Ти не береш участі в цій сварі.', 'You are not in this svara.')) + '</p></div>';
    }
    var rv = revealed(me);
    if (rv) { h += '<div class="skx-hand">' + handCards(rv, '') + '</div><div class="skx-val">' + explain(CORE.evaluate(me.hand), me.hand) + '</div>'; }
    else if (me.dark) {
      h += '<div class="skx-hand">' + me.hand.map(function () { return cardBack('skx-dealt'); }).join('') + '</div>';
      h += '<div class="skx-val">' + bi('Темна: карти закриті, ставка коштує половину.', 'Dark: cards closed, stakes cost half.') +
        (G.phase === 'betting' && !me.folded ? ' <button type="button" class="skx-btn sm" data-k="look">' + bi('Відкрити карти', 'Look at cards') + '</button>' : '') + '</div>';
    } else {
      var e = CORE.evaluate(me.hand);
      h += '<div class="skx-hand">' + me.hand.map(function (c) { return cardFace(c, { virt: c.j ? e.jokerAs : null, cls: 'skx-dealt' + (e.used.indexOf(c.id) >= 0 ? ' inc' : '') }); }).join('') + '</div>';
      h += '<div class="skx-val"><b>' + e.points + '</b> · ' + explain(e, me.hand) + (e.jokerAs ? ' · <span class="skx-v">' + bi('джокер призначено віртуально', 'joker assigned virtually') + '</span>' : '') + '</div>';
    }
    return h + '</div>';
  }
  function inspectorHTML() {
    if (!S.zoom) return '';
    var c = CORE.card(S.zoom.id); if (!c) return '';
    var inf = ART.info(c, en()), v = S.zoom.virt;
    return '<div class="skx-insp"><div class="skx-insp-c">' + ART.face(c, { en: en(), virt: v }) + '</div><div>' +
      '<div class="skx-h2">' + esc(inf.name) + '</div><p class="skx-hint">' + (c.j ? esc(inf.sub) : esc(ART.cardName(c, en())) + ' · ' + esc(inf.sub)) + '</p>' +
      (c.j && v ? '<p class="skx-warnbox">' + bi('Віртуальне призначення: ', 'Virtual assignment: ') + v.r + ART.suitIcon(v.s) + ' — ' +
        bi('рахується лише для цієї руки. Фізично це джокер без постійної масті.', 'counted for this hand only. Physically it is a joker with no fixed suit.') + '</p>' : '') +
      (c.r === 'K' ? '<p class="skx-hint">' + bi('Місце для портрета. Реальні люди не зображені — потрібне окреме юридичне погодження.', 'Portrait slot. No real people are depicted — separate legal clearance required.') + '</p>' : '') +
      (c.r === 'J' ? '<p class="skx-hint">' + bi('Оригінальний робот-плейсхолдер замість захищених персонажів.', 'Original placeholder robot instead of protected characters.') + '</p>' : '') +
      '<button type="button" class="skx-btn sm" data-k="unzoom">' + bi('Закрити', 'Close') + '</button></div></div>';
  }
  function actionsHTML(me) {
    var G = S.G, h = '<div class="skx-actions">';
    if (G.phase === 'betting' && G.turn === 'you') {
      var a = S.adv;
      if (SET.intuition && !S.estimated) {
        return h + '<div class="skx-intu"><div class="skx-lbl">' + bi('Інтуїція: який твій шанс забрати банк?', 'Intuition: what is your chance to take the bank?') + '</div>' +
          '<div class="skx-slider"><input type="range" min="0" max="100" step="5" value="' + S.estimate + '" data-k="est" aria-label="estimate"><b id="skx-est-v">' + S.estimate + '%</b></div>' +
          '<div class="skx-btns"><button type="button" class="skx-btn pri" data-k="estimate">' + bi('Оцінити', 'Estimate') + '</button>' +
          '<button type="button" class="skx-btn ghost" data-k="skip">' + bi('Пропустити', 'Skip') + '</button>' +
          (me.dark ? '<button type="button" class="skx-btn ghost" data-k="look">' + bi('Відкрити карти', 'Look at cards') + '</button>' : '') + '</div></div></div>';
      }
      var L = a.legal;
      h += '<div class="skx-btns">' +
        '<button type="button" class="skx-btn bad" data-k="act" data-v="fold">' + bi('Пас', 'Fold') + '</button>' +
        '<button type="button" class="skx-btn" data-k="act" data-v="call"' + (L.indexOf('call') < 0 ? ' disabled' : '') + '>' + bi('Підтримати', 'Call') + ' · ' + a.cost.call + '</button>' +
        '<button type="button" class="skx-btn pri" data-k="act" data-v="raise"' + (L.indexOf('raise') < 0 ? ' disabled' : '') + '>' + bi('Підвищити до ', 'Raise to ') + Math.min(CORE.RULES.maxStake, G.stake + CORE.RULES.step) + ' · ' + a.cost.raise + '</button>' +
        '<button type="button" class="skx-btn ghost" data-k="hint"' + (S.hint ? ' disabled' : '') + '>' + bi('Підказка', 'Hint') + '</button></div>';
    } else if (G.phase === 'betting') {
      var tp = CORE.byId(G, G.turn);
      h += '<div class="skx-wait">' + bi('Хід: ', 'Turn: ') + esc(tp ? tp.name : '') + '…</div>';
    } else if (G.phase === 'svara') {
      var P = G.pending, open = CORE.svaraOpen(G);
      h += '<div class="skx-svara"><b>' + bi('Свара', 'Svara') + '</b> · ' + bi('рівні очки: ', 'tied: ') + P.tied.map(function (id) { return esc(CORE.byId(G, id).name); }).join(', ') +
        ' · ' + bi('банк переходить у нову роздачу', 'bank carries into a new deal') + '</div>';
      if (open.indexOf('you') >= 0) h += '<div class="skx-btns"><button type="button" class="skx-btn pri" data-k="svara" data-v="1">' + bi('Увійти за ', 'Join for ') + P.joinCost + '</button>' +
        '<button type="button" class="skx-btn ghost" data-k="svara" data-v="0">' + bi('Не входити', 'Stay out') + '</button></div>';
    } else if (G.phase === 'done') {
      var r = G.result, names = r.winners.map(function (id) { return esc(CORE.byId(G, id).name); }).join(', ');
      var why = { fold: bi('усі інші спасували', 'everyone else folded'), showdown: bi('найбільше очок', 'highest points'), split: bi('ліміт свар: банк поділено', 'svara limit: bank split') }[r.reason];
      h += '<div class="skx-result' + (r.winners.indexOf('you') >= 0 ? ' won' : '') + '"><b>' + names + '</b> · ' + r.bank + ' · ' + why + '</div>' +
        '<div class="skx-btns"><button type="button" class="skx-btn pri" data-k="next">' + bi('Наступна роздача', 'Next hand') + '</button></div>';
    }
    return h + '</div>';
  }
  function evRow(a) {
    var A = { fold: bi('пас', 'fold'), call: bi('підтримати', 'call'), raise: bi('підвищити', 'raise') };
    return ['fold', 'call', 'raise'].filter(function (k) { return k in a.ev; }).map(function (k) {
      return '<span class="' + (a.rec === k ? 'rec' : '') + '">' + A[k] + ' ' + (a.ev[k] >= 0 ? '+' : '') + num(a.ev[k]) + '</span>';
    }).join('');
  }
  function coachHTML() {
    var h = '', G = S.G;
    if (S.intu) h += '<div class="skx-coach-r"><span class="skx-lbl">' + bi('Інтуїція', 'Intuition') + '</span> ' + bi('твоя оцінка ', 'your estimate ') + S.intu.est + '% · ' +
      bi('розрахунок ', 'computed ') + Math.round(S.intu.actual) + '% · ' + bi('похибка ', 'error ') + Math.round(S.intu.err) + bi(' п.п.', ' pp') + '</div>';
    var showNow = G.phase === 'betting' && G.turn === 'you' && S.adv && S.estimated && S.hint;
    if (showNow) {
      var a = S.adv;
      h += '<div class="skx-coach-r"><span class="skx-lbl">' + bi('Модель', 'Model') + '</span> ' + bi('шанс ', 'chance ') + pct(a.equity.share) + ' (' + a.equity.sims + bi(' симуляцій', ' sims') + ', ' + a.nOpp + bi(' супер.', ' opp.') + ') · ' +
        bi('потрібно для підтримки ', 'needed to call ') + pct(a.potOdds) + '<div class="skx-ev">EV: ' + evRow(a) + '</div></div>';
    }
    if (S.grade) {
      var g = S.grade.g, A2 = { fold: bi('пас', 'fold'), call: bi('підтримати', 'call'), raise: bi('підвищити', 'raise') };
      var vv = { match: ['✓ ' + bi('збіг з моделлю', 'matches the model'), 'ok'], ok: ['≈ ' + bi('допустимо', 'acceptable'), 'mid'], miss: ['✗ ' + bi('втрата', 'loss') + ' ' + num(g.loss), 'bad'] }[g.verdict];
      h += '<div class="skx-coach-r"><span class="skx-lbl">' + bi('Рішення', 'Decision') + '</span> ' + A2[g.action] + ' · ' + bi('модель: ', 'model: ') + A2[g.rec] +
        ' · ' + bi('шанс ', 'chance ') + pct(S.grade.adv.equity.share) + ' · <span class="skx-vd ' + vv[1] + '">' + vv[0] + '</span><div class="skx-ev">EV: ' + evRow(S.grade.adv) + '</div></div>';
    }
    return h ? '<div class="skx-coach">' + h + '<div class="skx-fine">' + bi('Модель навчальна: шанс × очікуваний банк − твій внесок; суперники продовжують з імовірністю 50%.', 'Teaching model: chance × expected bank − your stake; opponents continue with 50% probability.') + '</div></div>' : '';
  }
  function evText(ev) {
    var G = S.G; function nm(id) { var p = CORE.byId(G, id); return p ? esc(p.name) : id; }
    switch (ev.t) {
      case 'ante': return bi('Внески по ', 'Antes of ') + ev.amount + ' · ' + bi('банк ', 'bank ') + ev.bank;
      case 'deal': return ev.svara ? bi('Свара: нова роздача', 'Svara: new deal') : bi('Роздача', 'Deal') + ' #' + ev.hand;
      case 'look': return nm(ev.p) + ' ' + bi('подивився карти', 'looked at cards');
      case 'fold': return nm(ev.p) + ' · ' + bi('пас', 'fold');
      case 'call': return nm(ev.p) + ' · ' + bi('підтримав', 'called') + ' ' + ev.amount + (ev.dark ? bi(' (темна)', ' (dark)') : '');
      case 'raise': return nm(ev.p) + ' · ' + bi('підвищив до ', 'raised to ') + ev.stake + ' (' + ev.amount + ')' + (ev.dark ? bi(' (темна)', ' (dark)') : '');
      case 'showdown': return bi('Розкриття: ', 'Showdown: ') + ev.players.map(function (x) { return nm(x.p) + ' ' + x.points; }).join(', ');
      case 'svara': return bi('Свара між ', 'Svara between ') + ev.tied.map(nm).join(', ') + ' · ' + bi('вхід ', 'entry ') + ev.joinCost;
      case 'svara_join': return nm(ev.p) + ' ' + bi('увійшов у свару', 'joined the svara') + ' · ' + ev.amount;
      case 'win': return ev.winners.map(nm).join(', ') + ' · ' + bi('банк ', 'bank ') + ev.bank;
      case 'refill': return nm(ev.p) + ' · ' + bi('тренувальні фішки оновлено', 'training chips refilled');
    }
    return ev.t;
  }
  function logHTML() {
    var ev = S.G.events.slice(-8).reverse();
    return '<details class="skx-log"><summary>' + bi('Журнал роздачі', 'Hand log') + '</summary><ol>' + ev.map(function (e) { return '<li>' + evText(e) + '</li>'; }).join('') + '</ol></details>';
  }
  function animateDeal() {
    if (!SET.anim || reduced()) return;
    var deck = $('skx-deck'); if (!deck) return;
    var d = deck.getBoundingClientRect(), dx0 = d.left + d.width / 2, dy0 = d.top + d.height / 2;
    var els = root.querySelectorAll('.skx-dealt');
    Array.prototype.forEach.call(els, function (el, i) {
      var r = el.getBoundingClientRect();
      el.style.setProperty('--dx', (dx0 - (r.left + r.width / 2)).toFixed(0) + 'px');
      el.style.setProperty('--dy', (dy0 - (r.top + r.height / 2)).toFixed(0) + 'px');
      el.style.animationDelay = (i * 45) + 'ms';
      el.classList.add('skx-fly');
    });
  }

  function drillHTML() {
    if (!S.drill) drillNewSilent();
    var d = S.drill, h = '<div class="skx-card-box"><div class="skx-h2">' + bi('Тренажер рахунку', 'Counting drill') + '</div>' +
      '<p class="skx-hint">' + bi('Порахуй очки руки якомога швидше. Час і точність ідуть у статистику.', 'Count the hand as fast as you can. Time and accuracy go to stats.') + '</p>' +
      '<div class="skx-hand">' + d.cards.map(function (c) { return cardFace(c, { virt: d.done && c.j ? d.ev.jokerAs : null }); }).join('') + '</div>';
    if (!d.done) h += '<div class="skx-btns center"><input id="skx-drill-in" class="skx-in" type="number" inputmode="numeric" min="10" max="33" placeholder="10–33">' +
      '<button type="button" class="skx-btn pri" data-k="dcheck">' + bi('Перевірити', 'Check') + '</button></div>';
    else h += '<div class="skx-result' + (d.ok ? ' won' : '') + '">' + (d.ok ? '✓ ' : '✗ ' + bi('ти: ', 'you: ') + d.answer + ' · ') + explain(d.ev, d.cards) + ' · ' + (d.ms / 1000).toFixed(1) + bi(' с', ' s') + '</div>' +
      '<div class="skx-btns center"><button type="button" class="skx-btn pri" data-k="dnext">' + bi('Наступна рука', 'Next hand') + '</button></div>';
    return h + '</div>';
  }
  function drillNewSilent() { S.drill = { cards: CORE.randomHand(uiRng, 0.3), t0: Date.now(), done: false }; }

  function tile(v, uk, e, sub) { return '<div class="skx-tile"><b>' + v + '</b><span>' + bi(uk, e) + '</span>' + (sub ? '<i>' + sub + '</i>' : '') + '</div>'; }
  function spark(arr, max, inv) {
    if (!arr.length) return '<div class="skx-hint">—</div>';
    return '<div class="skx-spark">' + arr.map(function (v) { var hgt = Math.max(4, Math.min(100, v / max * 100)); return '<i style="height:' + hgt + '%" class="' + (inv ? (v ? 'ok' : 'bad') : '') + '"></i>'; }).join('') + '</div>';
  }
  function statsHTML() {
    var s = STATS, d = s.decisions || 0;
    var h = '<div class="skx-tiles">' +
      tile(s.hands, 'Роздач зіграно', 'Hands played') +
      tile(s.hands ? pct(s.wins / s.hands) : '—', 'Виграно сам', 'Won outright', s.splits ? bi('поділено: ', 'split: ') + s.splits : '') +
      tile(d, 'Рішень оцінено', 'Decisions graded') +
      tile(d ? pct(s.match / d) : '—', 'Збіг з моделлю', 'Match with model', d ? bi('допустимо ', 'ok ') + s.ok + ' · ' + bi('помилок ', 'misses ') + s.miss : '') +
      tile(d ? num(s.evLoss / d) : '—', 'Сер. втрата EV', 'Avg EV loss', bi('фішок на рішення', 'chips per decision')) +
      tile(s.intu.n ? Math.round(s.intu.sumAbs / s.intu.n) + bi(' п.п.', ' pp') : '—', 'Похибка інтуїції', 'Intuition error', s.intu.n + bi(' оцінок', ' estimates')) +
      tile(s.drill.n ? pct(s.drill.correct / s.drill.n) : '—', 'Точність рахунку', 'Counting accuracy', s.drill.n ? (s.drill.sumMs / s.drill.n / 1000).toFixed(1) + bi(' с у середньому', ' s average') : '') +
      tile(s.svaras + ' / ' + s.refills, 'Свари / оновлення фішок', 'Svaras / chip refills') + '</div>' +
      '<div class="skx-card-box"><div class="skx-lbl">' + bi('Похибка інтуїції, останні 30 (нижче — краще)', 'Intuition error, last 30 (lower is better)') + '</div>' + spark(s.intu.recent, 50) +
      '<div class="skx-lbl">' + bi('Тренажер рахунку, останні 30', 'Counting drill, last 30') + '</div>' + spark(s.drill.recent.map(function (x) { return x ? 100 : 30; }), 100, false) + '</div>' +
      '<p class="skx-fine">' + bi('Статистика зберігається лише в цьому браузері (', 'Stats are stored only in this browser (') + K_STATS + ').</p>' +
      '<button type="button" class="skx-btn ' + (S.confirmReset ? 'bad' : 'ghost') + '" data-k="reset">' + (S.confirmReset ? bi('Натисни ще раз, щоб скинути', 'Tap again to reset') : bi('Скинути статистику', 'Reset stats')) + '</button>';
    return h;
  }
  function deckHTML() {
    return '<p class="skx-hint">' + bi('21 карта: 10–A чотирьох мастей і джокер SYNTHES. Масті нейтральні, нових значень і кольорів не призначено.', '21 cards: 10–A in four suits plus the SYNTHES joker. Suits stay neutral; no new meanings or colours assigned.') + '</p>' +
      inspectorHTML() +
      '<div class="skx-gallery"><figure>' + cardBack('') + '<figcaption>' + bi('Сорочка', 'Back') + '</figcaption></figure>' +
      CORE.DECK.map(function (c) { return '<figure>' + cardFace(c, {}) + '<figcaption>' + esc(ART.cardName(c, en())) + '</figcaption></figure>'; }).join('') + '</div>' +
      '<p class="skx-fine">' + bi('Образи оригінальні. Назви GPT, CLAUDE, GEMINI — лише підписи без логотипів і без схвалення компаній. Королі: портрети реальних людей не використано до юридичного погодження. Валети: замість захищених персонажів — оригінальні роботи. Десятки: дизайн очікує рішення власника.',
        'Artwork is original. GPT, CLAUDE, GEMINI are captions only — no logos and no company endorsement. Kings: no real-person portraits until legal clearance. Jacks: original robots instead of protected characters. Tens: design pending the owner’s decision.') + '</p>';
  }
  function rulesHTML() {
    var R = CORE.RULES, T = R.trainer;
    return '<div class="skx-card-box skx-rules"><div class="skx-h2">SEKA-21 · v' + R.version + ' · ' + bi('статус: не затверджено', 'status: not approved') + '</div><ul>' +
      '<li>' + bi('Колода 21: 10, J, Q, K, A × 4 масті + джокер SYNTHES. Кожному по 3 карти.', 'Deck of 21: 10, J, Q, K, A × 4 suits + SYNTHES joker. 3 cards each.') + '</li>' +
      '<li>' + bi('Очки — сума карт однієї масті: A = 11; K, Q, J, 10 = 10. Рахується найкраща масть.', 'Points = sum of cards of one suit: A = 11; K, Q, J, 10 = 10. The best suit counts.') + '</li>' +
      '<li>' + bi('Два тузи = 22. Три тузи = 33 (максимум).', 'Two aces = 22. Three aces = 33 (maximum).') + '</li>' +
      '<li>' + bi('Джокер віртуально стає будь-якою картою, якої немає в руці, щоб дати найбільше очок. Інтерфейс позначає це як VIRT.', 'The joker virtually becomes any card not in the hand to maximise points. The UI marks it VIRT.') + '</li>' +
      '<li>' + bi('Внесок ', 'Ante ') + R.ante + '. ' + bi('Ставка від ', 'Stake from ') + R.minStake + bi(' до ', ' to ') + R.maxStake + bi(', крок ', ', step ') + R.step + '. ' + bi('Дії: пас, підтримати, підвищити.', 'Actions: fold, call, raise.') + '</li>' +
      '<li>' + bi('Темна: поки не подивився карти, платиш половину ставки.', 'Dark: until you look at your cards you pay half the stake.') + '</li>' +
      '<li>' + bi('Розкриття, коли всі в грі вирівняли ставку. Залишився один — забирає банк без розкриття.', 'Showdown once everyone still in has matched the stake. One left — takes the bank without showing.') + '</li>' +
      '<li>' + bi('Рівні очки — свара: банк переходить у нову роздачу між рівними; інші можуть увійти за половину банку.', 'Equal points — svara: the bank carries into a new deal among the tied; others may join for half the bank.') + '</li></ul>' +
      '<div class="skx-lbl">' + bi('Спрощення тренажера (не правила SEKA)', 'Trainer simplifications (not SEKA rules)') + '</div><ul>' +
      '<li>' + bi('Старт ', 'Start ') + T.startChips + bi(' фішок; нижче ', ' chips; below ') + T.refillBelow + bi(' — оновлення (лічильник у статистиці).', ' — refill (counted in stats).') + '</li>' +
      '<li>' + bi('Після ', 'After ') + T.maxSvara + bi(' свар поспіль банк ділиться між рівними.', ' svaras in a row the bank is split among the tied.') + '</li>' +
      '<li>' + bi('Фішки тренувальні: TOKEN ENGINE і баланс застосунку не читаються й не змінюються.', 'Chips are for training: TOKEN ENGINE and the app balance are neither read nor changed.') + '</li></ul>' +
      '<p class="skx-fine">' + bi('Замінити правила: SXSEKA.core.RULES (окремий модуль, логіка торгів від вигляду відокремлена).', 'Replace rules: SXSEKA.core.RULES (separate module, betting logic is decoupled from the view).') + '</p></div>';
  }

  /* ── События панели ────────────────────────────────────────────────────── */
  function onPanelClick(e) {
    var b = e.target.closest && e.target.closest('[data-k]'); if (!b || b.disabled) return;
    var k = b.getAttribute('data-k'), v = b.getAttribute('data-v');
    if (k !== 'reset') S.confirmReset = false;
    if (k === 'tab') { S.tab = v; S.zoom = null; render(); pump(); }
    else if (k === 'bots') { SET.bots = +v; saveSet(); render(); }
    else if (k === 'start') startGame();
    else if (k === 'quit') { clearTimeout(S.timer); S.G = null; S.zoom = null; render(); }
    else if (k === 'next') nextHand();
    else if (k === 'act') human(v);
    else if (k === 'look') { if (S.G && CORE.look(S.G, 'you')) { S.dealAnim = false; changed(); } }
    else if (k === 'estimate') estimateSubmit(false);
    else if (k === 'skip') estimateSubmit(true);
    else if (k === 'hint') { S.hint = true; STATS.hints++; saveStats(); render(); }
    else if (k === 'svara') { if (S.G && CORE.svaraDecide(S.G, 'you', v === '1')) changed(); }
    else if (k === 'zoom') { S.zoom = { id: b.getAttribute('data-card'), virt: parseVirt(b.getAttribute('data-virt')) }; render(); var ins = root.querySelector('.skx-insp'); if (ins && ins.scrollIntoView) ins.scrollIntoView({ block: 'nearest' }); }
    else if (k === 'unzoom') { S.zoom = null; render(); }
    else if (k === 'dcheck') drillCheck();
    else if (k === 'dnext') drillNew();
    else if (k === 'reset') {
      if (!S.confirmReset) { S.confirmReset = true; render(); return; }
      STATS = CORE.newStats(); saveStats(); S.confirmReset = false; render();
    }
  }
  function parseVirt(s) { if (!s) return null; return { r: s.slice(0, -1), s: s.slice(-1) }; }
  function onPanelInput(e) {
    var t = e.target; if (!t) return;
    if (t.getAttribute('data-k') === 'est') { S.estimate = +t.value; var o = $('skx-est-v'); if (o) o.textContent = S.estimate + '%'; }
    if (t.getAttribute('data-k') === 'set') { SET[t.getAttribute('data-v')] = !!t.checked; saveSet(); }
  }

  /* ── Диагностика ───────────────────────────────────────────────────────── */
  function selftest() {
    var rows = [];
    function t(n, ok, d) { rows.push({ test: n, ok: !!ok, detail: d || '' }); }
    var D = CORE.DECK, ids = D.map(function (c) { return c.id; });
    t('01 колода 21 уникальная', D.length === 21 && new Set(ids).size === 21);
    function P(a) { return CORE.evaluate(a.map(CORE.card)).points; }
    var cases = [[['AS', 'AH', 'AD'], 33], [['AS', 'KS', 'QS'], 31], [['AS', 'AH', 'KC'], 22], [['JK', 'AS', 'AH'], 33], [['JK', 'AS', 'KS'], 31], [['10S', 'JH', 'QD'], 10], [['JK', '10S', 'JH'], 21]];
    var bad = cases.filter(function (c) { return P(c[0]) !== c[1]; });
    t('02 эталонные руки', !bad.length, bad.map(function (c) { return c[0].join(' '); }).join('; '));
    var mn = 99, mx = 0;
    for (var i = 0; i < 21; i++) for (var j = i + 1; j < 21; j++) for (var k = j + 1; k < 21; k++) { var p = CORE.points3(D[i], D[j], D[k]); mn = Math.min(mn, p); mx = Math.max(mx, p); }
    t('03 диапазон 1330 рук', mn === 10 && mx === 33, mn + '..' + mx);
    t('04 вид зарегистрирован в SXDOCK', !!(window.SXDOCK && SXDOCK.PAGES.lab.indexOf('seka') >= 0 && SXDOCK.SLOT.seka === 'lab'));
    t('05 панель на месте', !!document.querySelector('[data-page="space"][data-view="seka"]'));
    var leak = '';
    if (S.G && S.G.phase === 'betting') {
      S.G.players.forEach(function (p) {
        if (p.id === 'you' && !p.dark) return;
        var seat = root && root.querySelector('[data-seat="' + p.id + '"]');
        var html = (p.id === 'you') ? ((root && root.querySelector('.skx-me')) || {}).innerHTML || '' : (seat ? seat.innerHTML : '');
        p.hand.forEach(function (c) { if (html.indexOf('data-card="' + c.id + '"') >= 0) leak += p.id + ':' + c.id + ' '; });
      });
    }
    t('06 закрытые карты не попадают в DOM', !leak, leak || (S.G ? S.G.phase : 'нет партии'));
    t('07 слой не обращается к сети', !/fetch\(|XMLHttpRequest|WebSocket/.test(String(SEKA_CORE.advise) + String(render)));
    var __g = CORE.createGame({ players: [{ id: 'you', kind: 'human' }, { id: 'npc', name: 'ORION', kind: 'bot', style: 'balanced' }, { id: 'a', kind: 'synthes', role: 'assistant' }, { id: 'x', kind: 'synthes', role: 'pilot' }, { id: 'h2', kind: 'human' }] });
    t('08 правило: без NPC — лише людина й ролі Синтезу', __g.players.length === 2 && __g.rejected.join(',') === 'npc,x,h2' && ROSTER.every(function (b) { return CORE.RULES.participants.synthesRoles.indexOf(b.role) >= 0; }), 'відхилено: ' + __g.rejected.join(', '));
    if (window.console && console.table) console.table(rows);
    return { ok: rows.every(function (r) { return r.ok; }), version: V, rules: CORE.RULES.id + '@' + CORE.RULES.version + ' (' + CORE.RULES.status + ')', rows: rows };
  }

  function off() {
    clearTimeout(S.timer);
    window.removeEventListener('click', onCapture, true);
    if (moSub) moSub.disconnect(); if (moPanel) moPanel.disconnect(); if (moMenu) moMenu.disconnect();
    Array.prototype.forEach.call(document.querySelectorAll('[data-seka-item]'), function (n) { n.parentNode.removeChild(n); });
    if (window.SXDOCK) {
      var i = SXDOCK.PAGES.lab.indexOf('seka'); if (i >= 0) SXDOCK.PAGES.lab.splice(i, 1);
      delete SXDOCK.SLOT.seka; delete SXDOCK.OWNER.seka;
      if (origOpen) SXDOCK.open = origOpen;
    }
    var el = $('view-seka'); var wasOn = el && !el.hidden; if (el) el.parentNode.removeChild(el);
    var st = $('sx-seka-style'); if (st) st.parentNode.removeChild(st);
    delete window.SXSEKA;
    try { if (wasOn && window.SXDOCK) SXDOCK.open('lab'); } catch (e) {}
    console.log('[SXSEKA] слой снят; статистика в localStorage сохранена (' + K_STATS + ')');
  }

  function boot(tries) {
    if (!register()) { if ((tries || 0) < 40) setTimeout(function () { boot((tries || 0) + 1); }, 250); else console.warn('[SXSEKA] SXDOCK не найден — вкладка не подключена'); return; }
    css(); root = ensurePanel();
    window.addEventListener('click', onCapture, true);
    var sub = $('subnav');
    if (sub) { moSub = new MutationObserver(function () { relabel(); check(); }); moSub.observe(sub, { childList: true }); relabel(); }
    if (root) { moPanel = new MutationObserver(function () { if (!root.hidden) { render(); pump(); } else { clearTimeout(S.timer); } }); moPanel.observe(root, { attributes: true, attributeFilter: ['hidden'] }); }
    var lang = $('language'); if (lang) lang.addEventListener('change', function () { setTimeout(function () { if (visible()) render(); }, 30); });
    watchMenu();
    console.log('[SXSEKA ' + V + '] LAB → SEKA · правила ' + CORE.RULES.id + '@' + CORE.RULES.version + ' (' + CORE.RULES.status + ') · откат: SXSEKA.off()');
  }

  window.SXSEKA = {
    V: V, core: CORE, art: ART,
    open: function () { if (window.SXDOCK) SXDOCK.open('lab', 'seka'); },
    selftest: selftest, off: off,
    stats: function () { return JSON.parse(JSON.stringify(STATS)); },
    _state: function () { return S; }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 0); }, { once: true });
  else setTimeout(boot, 0);
})();

})();
