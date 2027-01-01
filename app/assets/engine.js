// Prisoner 15 training engine. Pure functions, no DOM: used by index.html and by tests/engine.test.js.
(function (root) {
  const VAR = {
    std: { name: 'Push-ups', fam: 'push', sides: 1, sec: 2 },
    uneven: { name: 'Uneven push-ups', fam: 'push', sides: 2, sec: 2.5, sideWord: 'hand on books' },
    squat: { name: 'Squats', fam: 'squat', sides: 1, sec: 2.5 },
    bulg: { name: 'Bulgarian split squats', fam: 'squat', sides: 2, sec: 3, sideWord: 'leg in front' },
  };
  // Every session has two halves. Warm-up half: the first WARM_ROUNDS rounds, standard push-ups and squats, a flat share of capacity.
  // Heavy half: the remaining rounds, push-ups and Bulgarian split squats, a day factor of capacity. Any push-up set can be switched to uneven push-ups.
  const WARM_ROUNDS = 2, WARM_FACTOR = 0.6, FACTOR = { moderate: 0.7, light: 0.6 }, STRONG_PLUS = 0.05, LAST_HEAVY = 1.15;
  // REST is the rest in the heavy half and never shrinks: short rests with one-sided work mean sloppy form. Only the warm-up half rests shrink, to REST_STD_MIN.
  const REST = 30, REST_STD_MIN = 20, WARM = 90, WARM_MIN = 60, LIMIT = 900, BUDGET = 810; // seconds; BUDGET leaves slack under the hard 15:00
  // A normal day has 3 to 6 rounds (Setup). Odd numbers are fine; one-sided exercises are still always done in pairs.
  const MIN_ROUNDS = 3, MAX_ROUNDS = 6, SHORT_ROUNDS = 2;
  // The estimate is multiplied by the user's real pace (actual / estimated time of full sessions), learned in finish().
  const PACE0 = 1.15, PACE_MIN = 0.8, PACE_MAX = 1.8, PACE_W = 0.3;
  // Progress is earned on moderate days only: a light day proves nothing. A clean session gives 1 point, 2 when it felt easy;
  // RAISE_AFTER points raise a capacity by 5%. Two hard or clearly short sessions in a row lower it by 10%.
  const RAISE_AFTER = 3, SHORT = 0.85;
  // Days without a strength session -> share of the capacity to come back with.
  const LAYOFF = [[56, 0.6], [28, 0.7], [14, 0.8], [7, 0.9]];
  // The guided joint warm-up: one move after another, the same share of the warm-up each. Our own list from general training practice.
  const WARMUP = [
    { k: 'neck', name: 'Neck turns', say: 'Neck. Slow turns, left and right.' },
    { k: 'arms', name: 'Arm circles', say: 'Arm circles. Forward, then back.' },
    { k: 'wrists', name: 'Wrist circles', say: 'Wrists. Circle both ways.' },
    { k: 'hips', name: 'Hip circles', say: 'Hips. Big slow circles.' },
    { k: 'knees', name: 'Knee circles', say: 'Knees. Small, gentle circles. Skip it if it hurts.' },
    { k: 'ankles', name: 'Ankle circles', say: 'Ankles. One foot, then the other.' },
    { k: 'halfsquat', name: 'Slow half squats', say: 'Slow half squats.' },
  ];
  function warmMove(total, left) { const i = total > 0 ? Math.min(WARMUP.length - 1, Math.max(0, Math.floor((total - left) / total * WARMUP.length))) : 0; return Object.assign({ i }, WARMUP[i]); }

  function newState() {
    return { v: 3, pace: PACE0, cap: null, ok: {}, hard: {}, flip: {}, best: {}, log: [], active: null, prefs: { sound: true, vibe: true, voice: true, sided: false, aloud: 'off', rounds: 4, count: 'touch', sens: 'high', loud: false } };
  }
  function dateKey(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  // The day's kind follows what was really done: a moderate session is followed by a light one, a missed day never costs a moderate one.
  // Every day kept gives Monday, Wednesday, Friday moderate, Tuesday, Thursday, Saturday light, Sunday recovery. Exhausted sessions do not count as hard work; test day does.
  function kindFor(state, date) {
    if (date.getDay() === 0) return 'recovery';
    const k = dateKey(date), hard = (state.log || []).some(e => { const d = daysBetween(e.date, k); return d >= 0 && d <= 1 && (e.kind === 'moderate' || e.kind === 'test') && e.energy !== 'exhausted'; });
    return hard ? 'light' : 'moderate';
  }
  function away(state, date) { const l = (state.log || [])[state.log.length - 1], from = [l && l.date, state.capAt].filter(Boolean).sort().pop(); return l && from ? daysBetween(from, dateKey(date)) : 0; }
  function layoff(state, date) { const d = away(state, date), r = LAYOFF.find(x => d >= x[0]); return r ? r[1] : 1; }
  // Rounds asked for: 2 easy standard rounds when exhausted and on Sunday; otherwise the normal day from Setup (3 to 6, default 4), one more when strong.
  // buildSession may give fewer when they do not fit in 15 minutes at the user's pace.
  function normalRounds(pref) { return Math.min(MAX_ROUNDS, Math.max(MIN_ROUNDS, Math.round(+pref) || 4)); }
  function rounds(kind, energy, pref) { if (energy === 'exhausted' || kind === 'recovery') return SHORT_ROUNDS; const n = normalRounds(pref); return energy === 'strong' ? Math.min(MAX_ROUNDS, n + 1) : n; }
  function pace(state) { const p = +(state && state.pace); return p >= PACE_MIN && p <= PACE_MAX ? p : PACE0; }
  function minutes(state, st) { return Math.ceil(estimate(st) * pace(state) / 60); }
  // The one place the session rules live: one row per round. n and scale are given by buildSession when it fits the time budget.
  function sessionPlan(state, date, energy, n, scale) {
    const kind = kindFor(state, date), sided = !!(state.prefs || {}).sided; n = n || rounds(kind, energy, (state.prefs || {}).rounds); scale = scale || 1;
    const f = (FACTOR[kind] || FACTOR.light) + (energy === 'strong' ? STRONG_PLUS : 0), rep = x => Math.max(1, Math.round(x)), cap = v => state.cap[v] * scale;
    // Push-ups are always normal ones; with one-sided exercises switched on (prefs.sided) the squats of round 3 and on are Bulgarian split squats and
    // `up` is the target if a push-up set is switched to uneven push-ups (see switchPush). Only one-sided targets get the LAST_HEAVY step.
    return Array.from({ length: n }, (_, i) => {
      const round = i + 1, warm = round <= WARM_ROUNDS, k = warm ? WARM_FACTOR : f, one = warm ? k : k * (kind === 'moderate' && round === n ? LAST_HEAVY : 1), bulg = sided && !warm;
      return { round, push: 'std', squat: bulg ? 'bulg' : 'squat', tp: rep(cap('std') * k), ts: rep(bulg ? cap('bulg') * one : cap('squat') * k), up: rep(cap('uneven') * one) };
    });
  }
  // A rest takes the length of the half the next set belongs to: REST before a heavy set, restStd before a standard one.
  function steps(plan, flip, restStd, warm, sec) {
    const out = [{ t: 'warm', secs: warm }];
    const add = (v, target, round) => {
      if (VAR[v].sides === 1) out.push({ t: 'set', v, side: null, target, round, sec: sec[v] });
      else (flip[v] ? ['R', 'L'] : ['L', 'R']).forEach(side => out.push({ t: 'set', v, side, target, round, sec: sec[v] }));
    };
    const rest = round => round > WARM_ROUNDS ? REST : restStd;
    plan.forEach((r, i) => {
      add(r.push, r.tp, r.round); out.push({ t: 'rest', secs: rest(r.round) });
      add(r.squat, r.ts, r.round); if (i < plan.length - 1) out.push({ t: 'rest', secs: rest(r.round + 1) });
    });
    return out;
  }
  function estimate(st) { return st.reduce((s, x) => s + (x.t === 'set' ? x.target * (x.sec || VAR[x.v].sec) + (x.side ? 6 : 0) : x.secs), 0); }
  // The one-arm push-up and pistol paths: six levels each for the two one-sided variations. Level 0 is the original variation.
  // The ladder is ours, from general training sources; it is not copied from the book. Only floor, books, a chair or a low table are needed.
  const PATH = {
    uneven: [
      { name: 'Uneven push-ups', side: 'hand on books', say: 'hand', sec: 2.5, setup: 'One hand on a low, stable, nonslip stack of books, the other on the floor. Alternate the raised hand.' },
      { name: 'Archer push-ups', side: 'working arm', say: 'arm', sec: 3, setup: 'Hands wide. Bend one arm, keep the other straight and press lightly with its hand. Alternate sides.' },
      { name: 'Archer push-ups, fingertips', side: 'working arm', say: 'arm', sec: 3.5, setup: 'As archer push-ups, but the straight arm touches the floor with its fingertips only.' },
      { name: 'One-arm push-ups, high', side: 'working hand', say: 'hand', sec: 4, setup: 'Working hand on a sturdy, nonslip support about knee high (a stable chair seat against a wall, or a low table). Other hand behind your back, feet wide.' },
      { name: 'One-arm push-ups, low', side: 'working hand', say: 'hand', sec: 4, setup: 'The same on a low support, such as a step or a stack of books. Feet wide.' },
      { name: 'One-arm push-ups', side: 'working hand', say: 'hand', sec: 4.5, setup: 'Working hand on the floor, other hand behind your back, feet wide.' },
    ],
    bulg: [
      { name: 'Bulgarian split squats', side: 'leg in front', say: 'leg', sec: 3, setup: 'Rear foot on a secure chair, the front leg works. Start shallow, with a lower support if needed.' },
      { name: 'Deep Bulgarian split squats', side: 'leg in front', say: 'leg', sec: 3.5, setup: 'The same, down until the front thigh is level.' },
      { name: 'Box pistols, high seat', side: 'working leg', say: 'leg', sec: 3.5, setup: 'Stand on one leg in front of a secure chair, free leg forward. Sit back onto the seat, stand up. A hand on a wall is fine.' },
      { name: 'Box pistols, low seat', side: 'working leg', say: 'leg', sec: 4, setup: 'The same onto a lower seat.' },
      { name: 'Assisted pistols', side: 'working leg', say: 'leg', sec: 4, setup: 'One leg, free leg forward, down as low as you can control with a light hand on a doorframe, and up.' },
      { name: 'Pistols', side: 'working leg', say: 'leg', sec: 4.5, setup: 'One leg, free leg forward, down and up with no support.' },
    ],
  };
  const GRAD = 10; // capacity per side at which the next step opens
  function level(state, v) { return (state.path && state.path[v]) || 0; }
  function info(state, v) { const p = PATH[v]; return p ? p[Math.min(level(state, v), p.length - 1)] : { name: VAR[v].name, side: null, say: null, sec: VAR[v].sec, setup: '' }; }
  function name(state, v) { return info(state, v).name; }
  function ready(state, v) { const p = PATH[v]; return !!p && level(state, v) < p.length - 1 && state.cap[v] >= GRAD; }
  // Moving up is the owner's choice. The capacity restarts at half so the new step begins easy; the best set restarts too.
  function stepUp(state, v, date) {
    if (!ready(state, v)) return false;
    const from = level(state, v), capFrom = state.cap[v]; state.path = state.path || {}; state.path[v] = from + 1;
    state.cap[v] = Math.max(3, Math.round(capFrom / 2)); state.ok[v] = 0; state.hard[v] = 0; state.best[v] = 0;
    (state.pathLog = state.pathLog || []).push({ date, v, from, to: from + 1, capFrom, capTo: state.cap[v] }); return true;
  }
  function stepBack(state, v, date) {
    const from = level(state, v); if (!PATH[v] || from === 0) return false;
    const capFrom = state.cap[v]; state.path[v] = from - 1;
    state.cap[v] = Math.min(GRAD - 1, Math.max(capFrom, capFrom * 2)); state.ok[v] = 0; state.hard[v] = 0; state.best[v] = 0;
    (state.pathLog = state.pathLog || []).push({ date, v, from, to: from - 1, capFrom, capTo: state.cap[v] }); return true;
  }
  // Builds today's session. To fit 15 minutes at the user's pace it shortens the warm-up and the warm-up-half rests first,
  // then drops one round at a time (always a heavy one), then lowers repetitions. Heavy rests stay at REST.
  // Strong is never less than normal: when its longer sets would cost a round, it is the normal session instead.
  function buildSession(state, date, energy) {
    const x = fitSession(state, date, energy); if (energy !== 'strong') return x;
    const y = fitSession(state, date, 'normal'), sum = (z, k) => z.plan.reduce((a, r) => a + r[k], 0);
    return x.rounds < y.rounds || sum(x, 'tp') < sum(y, 'tp') || sum(x, 'ts') < sum(y, 'ts') ? Object.assign(y, { energy, wanted: x.wanted }) : x;
  }
  function fitSession(state, date, energy) {
    const dow = date.getDay(), kind = kindFor(state, date), sec = {}, k = pace(state), ease = layoff(state, date);
    Object.keys(VAR).forEach(v => { sec[v] = info(state, v).sec; });
    const wanted = rounds(kind, energy, (state.prefs || {}).rounds);
    let n = wanted, scale = 1, rest = REST, warm = WARM, plan, st;
    for (;;) {
      plan = sessionPlan(state, date, energy, n, scale * ease); st = steps(plan, state.flip || {}, rest, warm, sec);
      if (estimate(st) * k <= BUDGET) break;
      if (warm > WARM_MIN) warm = WARM_MIN; else if (rest > REST_STD_MIN) rest = REST_STD_MIN;
      else if (n > SHORT_ROUNDS) { n -= 1; rest = REST; warm = WARM; }
      else if (scale > 0.05) scale *= 0.9; else break;
    }
    return { date: dateKey(date), dow, kind, energy, rounds: n, wanted, ease, plan, steps: st, i: 0, secs: 0, done: [] };
  }
  // One-sided exercises are always done in pairs with the same repetitions on both sides.
  function firstSide(ses, st) { return st.side ? ses.done.find(d => d.v === st.v && d.round === st.round && d.side !== st.side && d.done > 0) : null; }
  function hasFirst(ses, st) { return !!firstSide(ses, st); }
  // Any push-up set can be done as uneven push-ups (a pair, equal repetitions on both sides) or as normal ones, until its first repetition
  // is done; once one side of a pair is done the pair is finished. Test day is never switched.
  function canSwitch(ses) { const st = ses && ses.steps[ses.i]; return !!st && !ses.test && st.t === 'set' && VAR[st.v].fam === 'push' && !firstSide(ses, st); }
  function switchPush(state, ses) {
    if (!(state.prefs || {}).sided || !canSwitch(ses)) return null;
    const i = ses.i, st = ses.steps[i], row = (ses.plan || [])[st.round - 1] || {};
    if (st.v === 'std') {
      const side = (state.flip || {}).uneven ? ['R', 'L'] : ['L', 'R'], sec = info(state, 'uneven').sec, target = row.up || Math.max(1, Math.round(state.cap.uneven * WARM_FACTOR));
      ses.steps.splice(i, 1, ...side.map(sd => ({ t: 'set', v: 'uneven', side: sd, target, round: st.round, sec })));
    } else {
      const other = ses.steps[i + 1], pair = other && other.t === 'set' && other.v === st.v && other.round === st.round;
      ses.steps.splice(i, pair ? 2 : 1, { t: 'set', v: 'std', side: null, target: row.tp || Math.max(1, Math.round(state.cap.std * WARM_FACTOR)), round: st.round, sec: info(state, 'std').sec });
    }
    return ses.steps[i];
  }
  // Repetitions asked for in this set: the second side of a pair never asks for more than the first side did.
  // A set that fell short lowers the later sets of that exercise today to what was really done.
  function target(ses, st) {
    const f = firstSide(ses, st); if (f) return Math.max(1, Math.min(st.target, f.done));
    return ses.test ? st.target : Math.min(st.target, ...ses.done.filter(d => d.v === st.v && d.done > 0 && d.done < d.target).map(d => d.done));
  }
  // Stores a finished or shortened session and moves the capacities. feel: 'easy' | 'ok' | 'hard'.
  function finish(state, ses, feel) {
    const sets = ses.done, planned = ses.steps.filter(s => s.t === 'set').length;
    const entry = { date: ses.date, dow: ses.dow, kind: ses.kind, energy: ses.energy, feel, secs: Math.round(ses.secs), partial: sets.length < planned, sets };
    const changes = [], from = Object.assign({}, state.cap);
    // Back after a break: the lower numbers of this session become the capacities, and the way up starts from there.
    if (ses.ease < 1) Object.keys(VAR).forEach(v => { if (state.cap[v]) { state.cap[v] = Math.max(1, Math.round(state.cap[v] * ses.ease)); state.ok[v] = 0; state.hard[v] = 0; } });
    [...new Set(ses.steps.filter(s => s.t === 'set').map(s => s.v))].forEach(v => {
      const mine = sets.filter(s => s.v === v), plannedV = ses.steps.filter(s => s.t === 'set' && s.v === v).length;
      if (!mine.length) return;
      const clean = mine.length === plannedV && mine.every(s => s.done >= s.target);
      mine.forEach(s => { if (s.done >= s.target && s.done > (state.best[v] || 0)) state.best[v] = s.done; });
      if (VAR[v].sides === 2) state.flip[v] = !state.flip[v];
      if (ses.energy === 'exhausted' || ses.kind === 'recovery') return; // the rescue session and Sunday never move a capacity
      const short = !entry.partial && feel !== 'easy' && mine.some(s => s.done > 0 && s.target - s.done >= 2 && s.done < s.target * SHORT), cap = state.cap[v];
      if (feel === 'hard' || short) {
        state.ok[v] = 0; state.hard[v] = (state.hard[v] || 0) + 1;
        if (state.hard[v] >= 2) { state.cap[v] = Math.max(1, Math.round(cap * 0.9)); state.hard[v] = 0; }
      } else if (clean) {
        state.hard[v] = 0; if (ses.kind !== 'moderate') return; // a clean light day keeps the points, it does not add any
        state.ok[v] = (state.ok[v] || 0) + (feel === 'easy' ? 2 : 1);
        if (state.ok[v] >= RAISE_AFTER) { state.cap[v] = cap + Math.max(1, Math.round(cap * 0.05)); state.ok[v] = 0; }
      } else state.ok[v] = 0;
    });
    Object.keys(VAR).forEach(v => { if (from[v] !== state.cap[v] && (VAR[v].sides === 1 || (state.prefs || {}).sided)) changes.push({ v, from: from[v], to: state.cap[v] }); });
    // Learn the real pace from full sessions: how long they took against the estimate.
    if (!entry.partial && ses.secs > 60) { const e = estimate(ses.steps); if (e > 0) state.pace = Math.round(Math.min(PACE_MAX, Math.max(PACE_MIN, pace(state) * (1 - PACE_W) + ses.secs / e * PACE_W)) * 100) / 100; }
    state.log.push(entry); state.active = null;
    return { entry, changes };
  }
  function daysBetween(a, b) { const p = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); }; return Math.round((p(b) - p(a)) / 864e5); }
  // Comeback: where the capacities started and where they are now.
  function comeback(state, vs) { const c0 = state.cap0; return c0 ? vs.filter(v => c0[v] !== state.cap[v]).map(v => `${VAR[v].name} ${c0[v]} → ${state.cap[v]}`).join(' · ') : ''; }
  // Test day: offered every four weeks, never forced. One clean set of each variation, stopped when form slows; the second side matches the first.
  const OPEN = 999, TEST_EVERY = 28;
  function testDue(state, today) { const k = dateKey(today); return !!state.testAt && daysBetween(state.testAt, k) >= TEST_EVERY && !state.log.some(e => e.date === k); }
  function buildTest(state, date) {
    const st = [{ t: 'warm', secs: WARM }];
    ((state.prefs || {}).sided ? ['std', 'squat', 'uneven', 'bulg'] : ['std', 'squat']).forEach((v, i) => {
      if (i) st.push({ t: 'rest', secs: 60 });
      if (VAR[v].sides === 1) st.push({ t: 'set', v, side: null, target: OPEN, round: 1, test: true });
      else (state.flip[v] ? ['R', 'L'] : ['L', 'R']).forEach(side => st.push({ t: 'set', v, side, target: OPEN, round: 1, test: true }));
    });
    return { date: dateKey(date), dow: date.getDay(), kind: 'test', energy: 'test', rounds: 1, plan: [], steps: st, i: 0, secs: 0, done: [], test: true };
  }
  function finishTest(state, ses) {
    const sets = ses.done.filter(s => s.done > 0), changes = [];
    Object.keys(VAR).forEach(v => {
      const mine = sets.filter(s => s.v === v); if (!mine.length) return;
      const n = Math.min(...mine.map(s => s.done));
      changes.push({ v, from: state.cap[v], to: n }); state.cap[v] = n; state.ok[v] = 0; state.hard[v] = 0;
      if (n > (state.best[v] || 0)) state.best[v] = n;
      if (VAR[v].sides === 2) state.flip[v] = !state.flip[v];
    });
    const entry = { date: ses.date, dow: ses.dow, kind: 'test', energy: 'test', feel: 'ok', secs: Math.round(ses.secs), partial: false, sets };
    if (sets.length) { state.log.push(entry); state.testAt = ses.date; }
    state.active = null;
    return { entry, changes };
  }
  // True after BREAK_DAYS full days without a session: the short session is offered first. Training every second day is not a break.
  const BREAK_DAYS = 3;
  function missed(state, today) { const l = state.log[state.log.length - 1]; return !!l && daysBetween(l.date, dateKey(today)) > BREAK_DAYS; }
  // One sentence on Sunday about the week that ends today.
  function verdict(state, today) {
    if (today.getDay() !== 0 || !state.log.length) return '';
    const k = dateKey(today), win = (a, b) => { const days = new Set(); let n = 0; state.log.forEach(e => { const d = daysBetween(e.date, k); if (d >= a && d <= b) { days.add(e.date); n += reps(e); } }); return [days.size, n]; };
    const [d, n] = win(0, 6), prev = win(7, 13)[1];
    if (!d) return 'Quiet week. The next one starts tomorrow.';
    const pct = prev ? Math.round((n - prev) / prev * 100) : 0;
    return `This week: ${d} of 7 days. ${n} repetitions.` + (prev ? ` ${pct >= 0 ? 'Up' : 'Down'} ${Math.abs(pct)}% on last week.` : '');
  }
  function milestone(days) { return days >= 100 ? '100 days. Lifer.' : days >= 30 ? "30 days. You're a regular." : days >= 7 ? '7 days. First week served.' : ''; }
  // Counts one repetition when the face comes near and goes away again. touched() tells it a screen touch already counted this approach.
  function RepDetector(minNear, minGap) {
    minNear = minNear || 120; minGap = minGap || 500; let nearAt = 0, last = -1e9, skip = false;
    return {
      feed(near, t) {
        if (near) { if (!nearAt) nearAt = t; return false; }
        const was = nearAt, ok = was && t - was >= minNear && t - last >= minGap && !skip; nearAt = 0;
        if (was) skip = false;
        if (ok) last = t; return !!ok;
      },
      near() { return !!nearAt; },
      touched() { if (nearAt) skip = true; },
    };
  }
  function reps(entry, fam) { return entry.sets.reduce((s, x) => s + (!fam || VAR[x.v].fam === fam ? x.done : 0), 0); }
  function stats(state, today) {
    const byDay = {}; state.log.forEach(e => { byDay[e.date] = (byDay[e.date] || 0) + reps(e); });
    const week = []; for (let i = 6; i >= 0; i--) { const d = new Date(today); d.setDate(d.getDate() - i); const k = dateKey(d); week.push({ date: k, dow: d.getDay(), reps: byDay[k] || 0, today: i === 0 }); }
    const side = { L: 0, R: 0 }; state.log.forEach(e => e.sets.forEach(s => { if (s.side) side[s.side] += s.done; }));
    return { days: Object.keys(byDay).length, push: state.log.reduce((s, e) => s + reps(e, 'push'), 0), squat: state.log.reduce((s, e) => s + reps(e, 'squat'), 0), week, side, doneToday: !!byDay[dateKey(today)] };
  }
  // Galloway run-walk-run: run and walk seconds for a training pace, from Jeff Galloway's published pace table (per mile).
  const GAL = [[420, 360, 30], [450, 300, 30], [480, 240, 30], [510, 180, 30], [540, 120, 30], [645, 90, 30], [735, 60, 30], [870, 30, 30], [945, 15, 30], [1020, 10, 30], [1110, 8, 30], [Infinity, 5, 30]];
  const MILE = 1.609344;
  function galloway(secPerKm) { const m = secPerKm * MILE, r = GAL.find(x => m <= x[0] + 0.5); return { run: r[1], walk: r[2] }; }
  // Magic Mile (a timed 1.6 km): long-run pace is predicted marathon pace (x 1.3) plus two minutes per mile. Returned per km.
  function longRunPace(mileSecs) { return Math.round((mileSecs * 1.3 + 120) / MILE / 5) * 5; }
  function mmss(s) { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  function parseTime(t) { const m = /^\s*(\d{1,2})[:.,](\d{1,2})\s*$/.exec(t || ''); return m && +m[2] < 60 ? +m[1] * 60 + +m[2] : 0; }
  // Running plan: run/walk steps. A run of 20 minutes or more counts as done; longer is welcome and shorter is still logged.
  // Two done runs that were not hard move one step up; two hard ones move one step down. Runs never change the strength plan.
  const LADDER = [[15, 45], [30, 30], [45, 30], [60, 30], [90, 30], [120, 30], [180, 30], [240, 30], [300, 30]], RUN_DONE = 1200;
  // A new run plan starts gently (30 s run, 30 s walk, 20 minutes). Every run starts with RUN_WARM seconds of brisk walking, counted in the time.
  const RUN_START = 1, RUN_MINS = 20, RUN_WARM = 180;
  function levelFor(pace) { const g = galloway(pace).run; let i = 0; LADDER.forEach((x, k) => { if (x[0] <= g) i = k; }); return i; }
  function finishRun(state, r) {
    const R = state.run, done = r.secs >= RUN_DONE; let change = 0;
    (state.runs = state.runs || []).push({ date: r.date, secs: Math.round(r.secs), run: r.run, walk: r.walk, feel: r.feel, done });
    if (done && !r.custom && r.level === R.level) {
      if (r.feel === 'hard') { R.ok = 0; R.hard = (R.hard || 0) + 1; if (R.hard >= 2 && R.level > 0) { R.level--; R.hard = 0; change = -1; } }
      else { R.hard = 0; R.ok = (R.ok || 0) + 1; if (R.ok >= 2 && R.level < LADDER.length - 1) { R.level++; R.ok = 0; change = 1; } }
    }
    if (change && !R.custom) [R.run, R.walk] = LADDER[R.level];
    return { done, change };
  }
  // Running every second day is suggested, never required.
  function runAdvice(state, today) {
    const runs = state.runs || []; if (!runs.length) return 'First run: any day.';
    const [y, m, d] = runs[runs.length - 1].date.split('-').map(Number);
    const days = Math.round((new Date(today.getFullYear(), today.getMonth(), today.getDate()) - new Date(y, m - 1, d)) / 864e5);
    return days <= 0 ? 'Ran today.' : days === 1 ? 'Ran yesterday. Every second day is enough; your call.' : 'Run day.';
  }
  // ---- The Garmin watch (1.5.0). The watch apps Calm Strength and Calm Run (repository garmin-watchface) work alone with the same rules for a
  // normal day (strength/source/Rules.mc there: change both together). watchState is what they need to know, watchTake enters what they did.
  const dayNo = k => { const [y, m, d] = k.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; }, keyOf = n => new Date(n * 864e5).toISOString().slice(0, 10);
  function runTimes(state) { const r = state.run; return r && r.custom && r.run > 0 && r.walk > 0 ? [r.run, r.walk] : LADDER[r && r.level != null ? r.level : RUN_START]; }
  function watchState(state) {
    const [run, walk] = runTimes(state), out = { run, walk, warm: RUN_WARM }, c = state.cap; if (!c) return out;
    const log = state.log || [], last = log[log.length - 1], hard = log.filter(e => (e.kind === 'moderate' || e.kind === 'test') && e.energy !== 'exhausted').pop(), no = k => k ? dayNo(k) : 0;
    return Object.assign(out, { push: c.std, squat: c.squat, okp: state.ok.std || 0, oks: state.ok.squat || 0, hp: state.hard.std || 0, hs: state.hard.squat || 0, rounds: normalRounds((state.prefs || {}).rounds), pace: Math.round(pace(state) * 100),
      last: no(last && last.date), hard: no(hard && hard.date), from: Math.max(no(last && last.date), no(state.capAt)) });
  }
  // d: the fields the watch sent, all text. Returns false when it cannot be entered yet (no capacities), true when it is done with, also when it was entered before or makes no sense.
  function watchTake(state, d) {
    const id = String(d.id || ''), day = +d.day, secs = Math.round(+d.secs); if (!/^\d{1,12}$/.test(id) || !(day > 15000 && day < 60000) || !(secs >= 0 && secs < 1e5)) return true;
    const ids = state.watch = state.watch || []; if (ids.includes(id)) return true;
    const date = keyOf(day);
    if (d.kind === 'run') {
      const run = +d.run, walk = +d.walk; if (!(run > 0 && walk > 0 && secs >= 60)) return true;
      if (!state.run) state.run = { pace: 420, mins: RUN_MINS, custom: false, level: RUN_START };
      const level = LADDER.findIndex(x => x[0] === run && x[1] === walk), r = { date, secs, run, walk, level: level < 0 ? state.run.level : level, custom: level < 0, watch: true };
      if (state.pendingRun) finishRun(state, Object.assign(r, { feel: 'ok' })); else state.pendingRun = r; // one run can still be asked about: how did it feel?
    } else if (d.kind === 'strength') {
      if (!state.cap) return false;
      const steps = [], done = []; let round = 1, sets = 0;
      for (const x of String(d.plan).split('_')) {
        const m = /^([wpsr])(\d{1,4})$/.exec(x); if (!m) return true; const n = +m[2];
        if (m[1] === 'w' || m[1] === 'r') steps.push({ t: m[1] === 'w' ? 'warm' : 'rest', secs: n });
        else { round = Math.floor(sets++ / 2) + 1; const v = m[1] === 'p' ? 'std' : 'squat'; steps.push({ t: 'set', v, side: null, target: n, round, sec: VAR[v].sec }); }
      }
      const plan = steps.filter(s => s.t === 'set');
      for (const x of String(d.made).split('_')) { const m = /^(\d{1,3})\.(\d{1,3})$/.exec(x), s = plan[done.length]; if (!m || !s) return true; done.push({ v: s.v, side: null, target: +m[1], done: +m[2], round: s.round }); }
      const kind = ['moderate', 'light', 'recovery'].includes(d.type) ? d.type : 'light', feel = ['easy', 'ok', 'hard'].includes(d.feel) ? d.feel : 'ok', active = state.active;
      finish(state, { date, dow: new Date(day * 864e5).getUTCDay(), kind, energy: d.back === '1' ? 'exhausted' : 'normal', ease: Math.min(1, Math.max(0.1, +d.ease / 100 || 1)), steps, done, secs }, feel);
      state.active = active; state.log[state.log.length - 1].watch = true; state.log.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
    } else return true;
    ids.push(id); if (ids.length > 60) ids.shift();
    return true;
  }
  // The only place an old state is upgraded. Pure: returns an upgraded copy, or null when the data is not a Prisoner 15 state (v 1, 2 or 3).
  // v1 (up to v1.0.0) -> v2 (v1.1.0): drops the ladder and step-detection prefs. The log, runs, capacities, best sets, paths and test date are kept as they are.
  // v2 -> v3 (v1.2.0): rounds 3 to 6 (2 becomes 3), the learned pace starts at PACE0, a run plan that was never used starts at 30/30 for 20 minutes.
  function migrate(state, today) {
    if (!state || typeof state !== 'object' || ![1, 2, 3].includes(state.v)) return null;
    const s = JSON.parse(JSON.stringify(state)), base = newState();
    s.v = 3; s.pace = pace(s); s.ok = s.ok || {}; s.hard = s.hard || {}; s.flip = s.flip || {}; s.best = s.best || {}; s.log = Array.isArray(s.log) ? s.log : [];
    s.prefs = Object.assign(base.prefs, s.prefs); delete s.prefs.light; delete s.prefs.detect; delete s.prefs.pacer; s.prefs.rounds = normalRounds(s.prefs.rounds);
    if (s.run && !s.run.custom && !(s.runs || []).length && state.v < 3) { s.run.level = RUN_START; s.run.mins = RUN_MINS; [s.run.run, s.run.walk] = LADDER[RUN_START]; }
    if (s.cap && !s.cap0) s.cap0 = Object.assign({}, s.cap); // the comeback line starts here for histories from before v0.5
    if (s.cap && !s.testAt) s.testAt = s.log.length ? s.log[0].date : dateKey(today || new Date());
    return s;
  }
  const api = { watchState, watchTake, kindFor, away, layoff, MIN_ROUNDS, MAX_ROUNDS, SHORT_ROUNDS, REST_STD_MIN, WARM_MIN, PACE0, RAISE_AFTER, WARMUP, warmMove, normalRounds, pace, minutes, RUN_START, RUN_MINS, RUN_WARM, PATH, GRAD, level, info, name, ready, stepUp, stepBack, OPEN, daysBetween, comeback, testDue, buildTest, finishTest, missed, verdict, milestone, LADDER, RUN_DONE, levelFor, finishRun, runAdvice, galloway, longRunPace, mmss, parseTime, VAR, REST, WARM, LIMIT, BUDGET, newState, dateKey, rounds, sessionPlan, migrate, WARM_ROUNDS, WARM_FACTOR, FACTOR, STRONG_PLUS, LAST_HEAVY, estimate, buildSession, hasFirst, canSwitch, switchPush, target, finish, RepDetector, reps, stats };
  if (typeof module !== 'undefined') module.exports = api; else root.P15 = api;
})(this);
