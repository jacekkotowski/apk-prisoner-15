// Run: node tests/engine.test.js. No dependencies.
const P = require('../app/assets/engine.js'), assert = require('assert');
const day = n => new Date(2026, 10, 15 + n); // 15 Nov 2026 is a Sunday
// most tests run with one-sided exercises switched on (prefs.sided); plain() is the default app, with them off
const plain = cap => Object.assign(P.newState(), { cap: Object.assign({}, cap) }), st = cap => { const s = plain(cap); s.prefs.sided = true; return s; };
// yesterday was a moderate session, so today is light
const light = (state, d) => { state.log.push({ date: P.dateKey(day(d - 1)), dow: 1, kind: 'moderate', energy: 'normal', feel: 'ok', secs: 600, partial: false, sets: [] }); return state; };
const C = { std: 22, uneven: 8, squat: 30, bulg: 8 };
const run = (state, ses, short, only) => { ses.steps.forEach(q => { if (q.t === 'set') ses.done.push({ v: q.v, side: q.side, target: q.target, done: q.target - (!only || only === q.v ? short || 0 : 0), round: q.round }); }); return ses; };
const vars = ses => [...new Set(ses.steps.filter(q => q.t === 'set').map(q => q.v))];
// week: Monday, Wednesday, Friday moderate; Tuesday, Thursday, Saturday light; Sunday recovery. No more standard-day / uneven-day rotation.
// the plan table: first 2 rounds standard (warm-up half, 0.6 of capacity, flat), the rest one-sided (heavy half)
let plan = P.sessionPlan(st(C), day(1), 'normal');
assert.deepStrictEqual(plan.map(r => [r.round, r.push, r.squat, r.tp, r.ts]), [[1, 'std', 'squat', 13, 18], [2, 'std', 'squat', 13, 18], [3, 'std', 'bulg', 15, 6], [4, 'std', 'bulg', 15, 6]]);
assert.deepStrictEqual(plan.map(r => r.up), [5, 5, 6, 6], 'the target if a set is switched to uneven push-ups');
const C2 = { std: 22, uneven: 20, squat: 30, bulg: 20 };
assert.deepStrictEqual(P.sessionPlan(st(C2), day(1), 'normal').slice(2).map(r => r.up), [14, 16], 'moderate: last heavy round x1.15');
assert.deepStrictEqual(P.sessionPlan(light(st(C2), 2), day(2), 'normal').slice(2).map(r => r.up), [12, 12], 'light: 0.6, no boost');
assert.deepStrictEqual(P.sessionPlan(light(st(C2), 2), day(2), 'strong').slice(2).map(r => r.up), [13, 13, 13], 'strong: +0.05 and one more round');
assert.deepStrictEqual(P.sessionPlan(st(C2), day(1), 'strong').slice(0, 2).map(r => r.tp), [13, 13], 'the warm-up half does not change with energy');
// rounds on a normal day: 3 to 6, odd numbers fine; 3 = 2 standard + 1 one-sided ... 6 = 2 + 4. Exhausted and Sunday give 2; strong one more, at most 6
const SM = { std: 10, uneven: 4, squat: 12, bulg: 4 };
for (const pref of [3, 4, 5, 6]) {
  const q = st(SM); q.pace = 1; q.prefs.rounds = pref; const x = P.buildSession(q, day(1), 'normal');
  assert.deepStrictEqual([x.rounds, x.wanted, x.plan.filter(r => r.squat === 'squat').length, x.plan.filter(r => r.squat === 'bulg').length], [pref, pref, 2, pref - 2], 'rounds ' + pref);
  assert.strictEqual(P.buildSession(q, day(1), 'strong').wanted, Math.min(6, pref + 1));
}
assert.deepStrictEqual([2, 0, 7, 'x', undefined].map(P.normalRounds), [3, 4, 6, 4, 4]);
assert.strictEqual(P.buildSession(st(C), day(1), 'exhausted').rounds, 2);
assert.strictEqual(P.buildSession(st(C), day(0), 'strong').rounds, 2, 'Sunday: 2 easy rounds whatever the energy');
// the real pace decides what fits: at the starting pace 1.15, six rounds of these capacities become 5; heavy rests never shrink below 30 s
const six = st(C); six.prefs.rounds = 6; let s = P.buildSession(six, day(1), 'normal');
assert.deepStrictEqual([s.wanted, s.rounds, P.minutes(six, s.steps)], [6, 5, 13]);
six.pace = 1; s = P.buildSession(six, day(1), 'normal'); assert.strictEqual(s.rounds, 5);
// a heavy session that cannot fit drops heavy rounds, never the two standard ones
const big = st({ std: 60, uneven: 60, squat: 90, bulg: 60 }); big.prefs.rounds = 6; s = P.buildSession(big, day(1), 'normal');
assert.ok(s.rounds < 6 && s.rounds >= 2 && s.plan.slice(0, 2).every(r => r.push === 'std') && P.estimate(s.steps) * P.pace(big) <= P.BUDGET, 'rounds ' + s.rounds);
// for every round count, capacity, day, energy and pace: 2 standard first, rest one-sided in pairs, inside the budget, heavy rests 30 s
for (const pref of [3, 4, 5, 6]) for (const cap of [1, 5, 10, 22, 40, 80, 200]) for (let d = 0; d < 7; d++) for (const e of ['exhausted', 'normal', 'strong']) for (const pace of [0.8, 1.15, 1.8]) {
  const q = st({ std: cap, uneven: cap, squat: cap * 2, bulg: cap }); q.prefs.rounds = pref; q.pace = pace;
  const x = P.buildSession(q, day(d), e), tag = `rounds ${pref} cap ${cap} day ${d} ${e} pace ${pace}`;
  assert.strictEqual(x.plan.length, x.rounds);
  assert.ok(P.estimate(x.steps) * pace <= P.BUDGET && P.BUDGET < P.LIMIT, `fits: ${tag} = ${P.estimate(x.steps)}s`);
  assert.ok(x.rounds >= 2 && x.rounds <= (e === 'exhausted' || d === 0 ? 2 : Math.min(6, pref + (e === 'strong' ? 1 : 0))), 'rounds within the choice ' + tag);
  x.steps.forEach((q2, i) => { if (q2.t === 'rest') { const nx = x.steps[i + 1]; assert.ok(nx.round > P.WARM_ROUNDS ? q2.secs === P.REST : q2.secs >= P.REST_STD_MIN, 'rest ' + tag); } });
  x.plan.forEach((r, i) => assert.deepStrictEqual([r.push, r.squat], i < 2 ? ['std', 'squat'] : ['std', 'bulg'], 'half ' + tag));
  const sets = x.steps.filter(q => q.t === 'set'); assert.ok(sets.every(q => q.target >= 1 && ['push', 'squat'].includes(P.VAR[q.v].fam)));
  if (e === 'exhausted' || d === 0) assert.deepStrictEqual(vars(x), ['std', 'squat'], 'standard only ' + tag);
  for (let r = 1; r <= x.rounds; r++) ['uneven', 'bulg', 'std', 'squat'].forEach(v => {
    const m = sets.filter(q => q.round === r && q.v === v); if (!m.length) return;
    assert.strictEqual(m.length, P.VAR[v].sides, 'pairs ' + tag);
    assert.ok(m.every(q => q.target === m[0].target) && (P.VAR[v].sides === 1 || m.map(q => q.side).sort().join('') === 'LR'), 'equal sides ' + tag);
    if (P.VAR[v].fam === 'squat') assert.strictEqual(r <= P.WARM_ROUNDS, P.VAR[v].sides === 1, 'standard squats in the first two rounds only ' + tag);
  });
}
assert.ok(P.minutes(st(C), P.buildSession(st(C), day(1), 'exhausted').steps) <= 7, 'exhausted is about 5 to 7 minutes with the joint warm-up');
// the guided warm-up: seven moves, each an equal share, in order
assert.deepStrictEqual([90, 80, 50, 1, 0].map(l => P.warmMove(90, l).k), ['neck', 'neck', 'hips', 'halfsquat', 'halfsquat']);
assert.ok(P.WARMUP.length === 7 && P.WARMUP.every(m => m.k && m.name && m.say) && P.WARMUP.some(m => m.k === 'knees'));
assert.strictEqual(P.buildSession(st(C), day(1), 'normal').steps[0].secs, 90);
// sides: both sides each round, equal targets, starting side alternates between sessions
const state = st(C); s = P.buildSession(state, day(2), 'normal');
assert.strictEqual(s.steps.filter(q => q.v === 'bulg').map(q => q.side).join(''), 'LRLR'); assert.ok(!s.steps.some(q => q.v === 'uneven'), 'no uneven push-ups unless the owner switches a set');
P.finish(state, run(state, s), 'ok');
assert.ok(!state.flip.uneven, 'the uneven starting side moves only when uneven sets were done');
assert.strictEqual(P.buildSession(state, day(4), 'normal').steps.find(q => q.v === 'bulg').side, 'R');
const b = P.stats(state, day(2)); assert.strictEqual(b.side.L, b.side.R); assert.ok(b.doneToday && b.days === 1);
// progression: every variation in the session, each on its own three-clean-sessions rule
P.finish(state, run(state, P.buildSession(state, day(4), 'normal')), 'ok');
assert.deepStrictEqual(['std', 'uneven', 'squat', 'bulg'].map(v => state.cap[v]), [22, 8, 30, 8]);
let r = P.finish(state, run(state, P.buildSession(state, day(6), 'normal')), 'easy');
assert.deepStrictEqual(['std', 'uneven', 'squat', 'bulg'].map(v => state.cap[v]), [23, 8, 32, 9]); assert.deepStrictEqual(r.changes.map(c => c.v).sort(), ['bulg', 'squat', 'std']);
// one variation short, the others clean: only the clean ones rise
const s3 = st(C); [1, 3, 5].forEach(d => P.finish(s3, run(s3, P.buildSession(s3, day(d), 'normal'), 1, 'bulg'), 'ok'));
assert.deepStrictEqual(['std', 'uneven', 'squat', 'bulg'].map(v => s3.cap[v]), [23, 8, 32, 8]);
// missed targets, exhausted days and partial sessions never raise; two hard sessions lower
const s2 = st(C);
P.finish(s2, run(s2, P.buildSession(s2, day(1), 'normal')), 'ok'); P.finish(s2, run(s2, P.buildSession(s2, day(3), 'normal'), 2), 'ok');
P.finish(s2, run(s2, P.buildSession(s2, day(5), 'exhausted')), 'easy'); assert.strictEqual(s2.cap.std, 22);
const sun = st(C); [7, 7].forEach(d => P.finish(sun, run(sun, P.buildSession(sun, day(d), 'normal')), 'easy'));
assert.deepStrictEqual(sun.cap, C, 'Sunday recovery never moves a capacity'); assert.deepStrictEqual(vars(P.buildSession(sun, day(7), 'strong')), ['std', 'squat']);
// the real pace is learned from full sessions only: slower than the estimate moves it up, within its limits
const pc = st(C), full = run(pc, P.buildSession(pc, day(1), 'normal')); full.secs = P.estimate(full.steps) * 1.5; P.finish(pc, full, 'ok');
assert.strictEqual(pc.pace, Math.round((1.15 * 0.7 + 1.5 * 0.3) * 100) / 100);
const pp = P.buildSession(pc, day(3), 'normal'); pp.secs = 5000; pp.done.push({ v: 'std', side: null, target: 1, done: 1, round: 1 }); P.finish(pc, pp, 'ok'); assert.strictEqual(pc.pace, 1.25, 'partial sessions teach nothing');
for (let i = 0; i < 30; i++) { const f2 = run(pc, P.buildSession(pc, day(1), 'normal')); f2.secs = 1e5; P.finish(pc, f2, 'ok'); } assert.strictEqual(pc.pace, 1.8);
const exh = st(C); [1, 3].forEach(d => P.finish(exh, run(exh, P.buildSession(exh, day(d), 'exhausted')), 'easy')); assert.deepStrictEqual(exh.cap, C, 'exhausted never raises');
const part = P.buildSession(s2, day(8), 'normal'); part.done.push({ v: 'std', side: null, target: part.plan[0].tp, done: part.plan[0].tp });
r = P.finish(s2, part, 'ok'); assert.ok(r.entry.partial); assert.strictEqual(P.reps(r.entry), 13); assert.strictEqual(s2.cap.std, 22);
P.finish(s2, run(s2, P.buildSession(s2, day(10), 'normal')), 'hard'); P.finish(s2, run(s2, P.buildSession(s2, day(12), 'normal')), 'hard');
assert.deepStrictEqual(['std', 'uneven', 'squat', 'bulg'].map(v => s2.cap[v]), [20, 8, 27, 7]);
// pairs: the second side never asks for more than the first side did, and the first side is known
const ps = P.buildSession(st(C), day(2), 'normal'), iL = ps.steps.findIndex(q => q.v === 'bulg'), qL = ps.steps[iL], qR = ps.steps[iL + 1];
assert.ok(!P.hasFirst(ps, qL) && P.target(ps, qL) === qL.target && qL.side === 'L' && qR.side === 'R' && qL.round === 3);
ps.done.push({ v: 'bulg', side: 'L', target: qL.target, done: 3, round: 3 });
assert.ok(P.hasFirst(ps, qR) && P.target(ps, qR) === 3 && !P.hasFirst(ps, qL));
ps.done[0].done = qL.target + 4; assert.strictEqual(P.target(ps, qR), qR.target);
ps.done[0].done = 0; assert.strictEqual(P.target(ps, qR), qR.target);
// switching a push-up set: normal <-> uneven, any time before its first repetition, equal sides, never on test day
{
  const q = st(C), w = P.buildSession(q, day(1), 'normal'), n0 = w.steps.length, lab = (a, b) => w.steps.slice(a, b).filter(x => x.t === 'set').map(x => x.v + (x.side || '') + x.target);
  w.i = w.steps.findIndex(x => x.t === 'set'); assert.ok(P.canSwitch(w));
  assert.strictEqual(P.switchPush(q, w).v, 'uneven'); assert.deepStrictEqual(lab(w.i, w.i + 4), ['unevenL5', 'unevenR5', 'squat18']); assert.strictEqual(w.steps.length, n0 + 1);
  assert.strictEqual(P.switchPush(q, w).v, 'std'); assert.deepStrictEqual(lab(w.i, w.i + 3), ['std13', 'squat18']); assert.strictEqual(w.steps.length, n0, 'back to normal before the first side');
  // a heavy-half set is switched too, with the heavy target; the pair keeps its equal sides
  w.i = w.steps.findIndex(x => x.t === 'set' && x.round === 3); P.switchPush(q, w); assert.deepStrictEqual(lab(w.i, w.i + 3), ['unevenL6', 'unevenR6']);
  w.done.push({ v: 'uneven', side: 'L', target: 6, done: 4, round: 3 }); w.i++;
  assert.ok(!P.canSwitch(w) && P.switchPush(q, w) === null && P.target(w, w.steps[w.i]) === 4, 'one side done: the pair is finished, with equal repetitions');
  w.i++; assert.ok(!P.canSwitch(w), 'squats are never switched');
  const t = P.buildTest(st(C), day(1)); t.i = t.steps.findIndex(x => x.t === 'set'); assert.ok(!P.canSwitch(t) && P.switchPush(st(C), t) === null, 'test day is never switched');
  // a finished session with a switched set stores both sides and moves the starting side for next time
  const q2 = st(C), w2 = P.buildSession(q2, day(1), 'normal'); w2.i = w2.steps.findIndex(x => x.t === 'set'); P.switchPush(q2, w2);
  const e2 = P.finish(q2, run(q2, w2), 'ok'); assert.deepStrictEqual(e2.entry.sets.filter(x => x.v === 'uneven').map(x => x.side + x.done), ['L5', 'R5']);
  assert.ok(q2.flip.uneven && P.buildSession(q2, day(3), 'normal').steps.every(x => x.v !== 'uneven'), 'normal again next time');
  const o = P.buildSession(st(C), day(1), 'normal'); delete o.plan[0].up; o.i = o.steps.findIndex(x => x.t === 'set'); assert.ok(P.switchPush(st(C), o), 'a session saved before this version can be switched');
}
// the default app: one-sided exercises are off, everything is plain push-ups and squats, and nothing can be switched
{
  const q = plain(C), w = P.buildSession(q, day(1), 'normal'); assert.deepStrictEqual(w.plan.map(x => [x.push, x.tp, x.squat, x.ts]), [['std', 13, 'squat', 18], ['std', 13, 'squat', 18], ['std', 15, 'squat', 21], ['std', 15, 'squat', 21]]);
  w.i = 1; assert.strictEqual(P.switchPush(q, w), null); assert.deepStrictEqual(vars(P.buildTest(q, day(1))), ['std', 'squat']);
  assert.deepStrictEqual(P.migrate({ v: 3, cap: C, log: [], prefs: { voice: false } }, day(1)).prefs.sided, false, 'off for an app that is updated');
  for (const cap of [1, 5, 22, 60, 200]) for (const pref of [3, 6]) for (const e of ['exhausted', 'normal', 'strong']) for (const pace of [0.8, 1.8]) { const z = plain({ std: cap, uneven: cap, squat: cap * 2, bulg: cap }); z.prefs.rounds = pref; z.pace = pace; const x = P.buildSession(z, day(1), e); assert.ok(P.estimate(x.steps) * pace <= P.BUDGET && x.rounds >= 2); }
}
// strong is never less than normal, whatever the numbers, rounds and pace
for (const c of [5, 10, 16, 22, 30, 40, 60, 100]) for (const pref of [3, 4, 5, 6]) for (const pace of [0.8, 1, 1.15, 1.5, 1.8]) for (const d of [1, 2]) for (const sd of [false, true]) {
  const z = plain({ std: c, uneven: Math.ceil(c / 3), squat: Math.round(c * 1.4), bulg: Math.ceil(c / 3) }); z.prefs.rounds = pref; z.pace = pace; z.prefs.sided = sd; if (d === 2) light(z, 2);
  const n = P.buildSession(z, day(d), 'normal'), s = P.buildSession(z, day(d), 'strong'), sum = (x, k) => x.plan.reduce((a, r) => a + r[k], 0);
  assert.ok(s.energy === 'strong' && s.rounds >= n.rounds && sum(s, 'tp') >= sum(n, 'tp') && sum(s, 'ts') >= sum(n, 'ts'), `strong < normal: ${c} ${pref} ${pace}`); assert.ok(P.estimate(s.steps) * pace <= P.BUDGET);
}
// every second day, with whatever the app offers first, makes progress
{ const q = plain(C); for (const d of [1, 3, 5, 8, 10, 12]) { const x = P.buildSession(q, day(d), P.missed(q, day(d)) ? 'exhausted' : 'normal'); P.finish(q, run(q, x), 'ok'); } assert.deepStrictEqual([q.cap.std, q.cap.squat], [24, 34]); }
// moderate and light follow what was done, not the weekday
{
  const q = plain(C), seen = []; for (let d = 1; d <= 7; d++) { const x = P.buildSession(q, day(d), 'normal'); seen.push(x.kind); P.finish(q, run(q, x), 'ok'); }
  assert.deepStrictEqual(seen, ['moderate', 'light', 'moderate', 'light', 'moderate', 'light', 'recovery']);
  const g = plain(C); for (const d of [2, 4, 6]) { const x = P.buildSession(g, day(d), 'normal'); assert.strictEqual(x.kind, 'moderate', 'Tuesday, Thursday, Saturday only still gives real sessions'); P.finish(g, run(g, x), 'ok'); } assert.strictEqual(g.cap.std, 23);
  const x = plain(C); P.finish(x, run(x, P.buildSession(x, day(1), 'exhausted')), 'ok'); assert.strictEqual(P.kindFor(x, day(2)), 'moderate');
}
// a clean light day adds no points; easy counts double
{
  const go = (q, d, feel) => { const x = P.buildSession(q, day(d), 'normal'); run(q, x); return P.finish(q, x, feel); };
  const a = plain(C); go(a, 1, 'ok'); go(a, 2, 'easy'); assert.strictEqual(a.ok.std, 1);
  const b1 = plain(C); go(b1, 1, 'easy'); go(b1, 3, 'ok'); assert.deepStrictEqual([b1.cap.std, b1.cap.squat], [23, 32]);
}
// a short set lowers the later sets of that exercise today; two short sessions in a row lower the capacity; a break lowers it too
{
  const q = plain(C), x = P.buildSession(q, day(1), 'normal'), sets = x.steps.filter(y => y.t === 'set' && y.v === 'std'); x.done.push({ v: 'std', side: null, target: 13, done: 9, round: 1 });
  assert.strictEqual(P.target(x, sets[1]), 9); x.done.push({ v: 'std', side: null, target: 9, done: 9, round: 2 }); assert.strictEqual(P.target(x, sets[2]), 9); assert.strictEqual(P.target(x, x.steps.find(y => y.v === 'squat')), 18);
  const f2 = plain(C); [1, 3].forEach(d => { const y = P.buildSession(f2, day(d), 'normal'); run(f2, y, 4, 'std'); P.finish(f2, y, 'ok'); }); assert.deepStrictEqual([f2.cap.std, f2.cap.squat], [20, 30]);
  const g = plain(C); P.finish(g, run(g, P.buildSession(g, day(1), 'normal')), 'ok'); assert.deepStrictEqual([7, 8, 15, 29, 57].map(d => P.layoff(g, day(d))), [1, 0.9, 0.8, 0.7, 0.6]);
  const y = P.buildSession(g, day(15), 'normal'); assert.deepStrictEqual(y.plan.map(z => z.tp), [11, 11, 12, 12]); assert.strictEqual(g.cap.std, 22, 'nothing changes until the session is done'); const r3 = P.finish(g, run(g, y), 'ok');
  assert.deepStrictEqual([g.cap.std, g.cap.squat], [18, 24]); assert.deepStrictEqual(r3.changes, [{ v: 'std', from: 22, to: 18 }, { v: 'squat', from: 30, to: 24 }]); assert.strictEqual(P.layoff(g, day(16)), 1);
  g.capAt = P.dateKey(day(40)); assert.strictEqual(P.layoff(g, day(41)), 1, 'numbers set by hand are trusted');
}
// proximity counter: near then far is one repetition; flicker and bounces are ignored
const d = P.RepDetector(); let n = 0; const f = (near, t) => { if (d.feed(near, t)) n++; };
f(true, 1000); f(false, 1600); f(true, 1650); f(false, 1700); f(true, 2600); f(true, 2700); f(false, 3300); f(false, 3400); f(true, 3450); f(false, 3600);
assert.strictEqual(n, 2);
// Galloway: slower pace means shorter runs; magic mile gives the long-run pace
const g = k => { const x = P.galloway(k); return x.run + '/' + x.walk; };
assert.strictEqual(g(335), '120/30'); assert.strictEqual(g(360), '90/30'); assert.strictEqual(g(420), '60/30'); assert.strictEqual(g(500), '30/30'); assert.strictEqual(g(800), '5/30');
let prev = 1e9; for (let k = 180; k <= 800; k += 5) { const x = P.galloway(k); assert.ok(x.run <= prev && x.walk === 30); prev = x.run; }
assert.strictEqual(P.longRunPace(480), 460); assert.strictEqual(P.parseTime('8:30'), 510); assert.strictEqual(P.parseTime('x'), 0); assert.strictEqual(P.mmss(390), '6:30');
// a screen touch already counted this approach: the sensor does not count it again, and a touch without the face near swallows nothing
const d2 = P.RepDetector(); let n2 = 0; const h2 = (near, t) => { if (d2.feed(near, t)) n2++; };
h2(true, 1000); d2.touched(); h2(false, 1700); assert.strictEqual(n2, 0);
h2(true, 2600); h2(false, 3300); assert.strictEqual(n2, 1);
d2.touched(); h2(true, 5000); h2(false, 5700); assert.strictEqual(n2, 2);
// running: start level from pace, 20 minutes counts as done, two comfortable done runs step up, short and custom runs never move the plan
const rs = P.newState(); rs.run = { pace: 420, mins: 30, custom: false, level: P.levelFor(420) }; [rs.run.run, rs.run.walk] = P.LADDER[rs.run.level];
assert.strictEqual(rs.run.run, 60); assert.strictEqual(P.levelFor(460), 1); assert.strictEqual(P.runAdvice(rs, day(1)), 'First run: any day.');
const runOf = (secs, feel, extra) => Object.assign({ date: P.dateKey(day(1)), secs, run: rs.run.run, walk: rs.run.walk, level: rs.run.level, custom: false, feel }, extra);
assert.deepStrictEqual(P.finishRun(rs, runOf(600, 'easy')), { done: false, change: 0 });
P.finishRun(rs, runOf(1250, 'ok', { custom: true, steps: 2400, km: 2.1 })); assert.ok(rs.runs[1].steps === undefined && rs.runs[1].km === undefined); P.finishRun(rs, runOf(2400, 'ok')); assert.strictEqual(rs.run.level, 3);
assert.deepStrictEqual(P.finishRun(rs, runOf(1200, 'easy')), { done: true, change: 1 }); assert.deepStrictEqual([rs.run.run, rs.run.walk], [90, 30]);
P.finishRun(rs, runOf(1500, 'hard')); P.finishRun(rs, runOf(1500, 'hard')); assert.strictEqual(rs.run.level, 3);
assert.strictEqual(rs.runs.length, 6); assert.ok(!rs.runs[0].done && rs.runs[2].done);
assert.strictEqual(P.runAdvice(rs, day(1)), 'Ran today.'); assert.ok(P.runAdvice(rs, day(2)).startsWith('Ran yesterday')); assert.strictEqual(P.runAdvice(rs, day(3)), 'Run day.');
// comeback line, never miss twice, weekly verdict, milestones
const fresh = () => ({ std: 22, uneven: 8, squat: 30, bulg: 8 });
const cs = st(fresh()); cs.cap0 = fresh(); assert.strictEqual(P.comeback(cs, ['std', 'squat']), ''); cs.cap.std = 26;
assert.strictEqual(P.comeback(cs, ['std', 'squat']), 'Push-ups 22 → 26');
assert.ok(!P.missed(cs, day(1))); P.finish(cs, run(cs, P.buildSession(cs, day(1), 'normal')), 'ok');
assert.ok(!P.missed(cs, day(1)) && !P.missed(cs, day(3)) && !P.missed(cs, day(4)) && P.missed(cs, day(5)));
assert.strictEqual(P.verdict(cs, day(3)), ''); assert.ok(/^This week: 1 of 7 days\. \d+ repetitions\.$/.test(P.verdict(cs, day(7))), P.verdict(cs, day(7)));
P.finish(cs, run(cs, P.buildSession(cs, day(8), 'exhausted')), 'ok'); assert.ok(/1 of 7 days.*Down \d+% on last week\.$/.test(P.verdict(cs, day(14))));
assert.strictEqual(P.verdict(cs, day(28)), 'Quiet week. The next one starts tomorrow.');
assert.deepStrictEqual([6, 7, 29, 30, 100].map(P.milestone), ['', '7 days. First week served.', '7 days. First week served.', "30 days. You're a regular.", '100 days. Lifer.']);
// test day: due after four weeks, all four variations inside 15 minutes, sides equal, capacities set from the result
const ts = st(fresh()); ts.testAt = P.dateKey(day(1)); assert.ok(!P.testDue(ts, day(28)) && P.testDue(ts, day(29)));
const t = P.buildTest(ts, day(29)), tsets = t.steps.filter(q => q.t === 'set');
assert.deepStrictEqual(tsets.map(q => q.v + (q.side || '')), ['std', 'squat', 'unevenL', 'unevenR', 'bulgL', 'bulgR']); assert.ok(t.steps.filter(q => q.t !== 'set').reduce((a, q) => a + q.secs, 0) <= 300);
const rec = (q, n) => t.done.push({ v: q.v, side: q.side, target: P.target(t, q), done: n, round: 1 });
rec(tsets[0], 27); rec(tsets[1], 35); rec(tsets[2], 9); assert.strictEqual(P.target(t, tsets[3]), 9); rec(tsets[3], 9);
const tr = P.finishTest(ts, t); assert.deepStrictEqual([ts.cap.std, ts.cap.squat, ts.cap.uneven, ts.cap.bulg], [27, 35, 9, 8]);
assert.ok(tr.changes.length === 3 && ts.testAt === P.dateKey(day(29)) && !P.testDue(ts, day(30)) && ts.log.length === 1 && ts.flip.uneven && !ts.flip.bulg);
const t0 = P.buildTest(ts, day(60)); P.finishTest(ts, t0); assert.strictEqual(ts.log.length, 1);
// paths: level 0 is the original variation; the next step opens at capacity 10 and halves the capacity; stepping back never makes it instantly ready
const pt = st(fresh()); assert.deepStrictEqual([P.name(pt, 'uneven'), P.name(pt, 'bulg'), P.name(pt, 'std')], ['Uneven push-ups', 'Bulgarian split squats', 'Push-ups']);
assert.ok(!P.ready(pt, 'uneven') && !P.ready(pt, 'std') && P.info(pt, 'bulg').side === 'leg in front'); assert.strictEqual(P.stepUp(pt, 'uneven', '2026-12-01'), false);
pt.cap.uneven = 10; pt.best.uneven = 9; assert.ok(P.ready(pt, 'uneven')); assert.ok(P.stepUp(pt, 'uneven', '2026-12-01'));
assert.deepStrictEqual([pt.path.uneven, pt.cap.uneven, pt.best.uneven, P.name(pt, 'uneven')], [1, 5, 0, 'Archer push-ups']); assert.strictEqual(pt.pathLog.length, 1);
const pw = P.buildSession(pt, day(2), 'normal'); pw.i = pw.steps.findIndex(q => q.t === 'set'); P.switchPush(pt, pw); assert.strictEqual(pw.steps.find(q => q.v === 'uneven').sec, 3, 'a switched set uses the path level');
assert.ok(P.stepBack(pt, 'uneven', '2026-12-02') && pt.path.uneven === 0 && pt.cap.uneven === 9 && !P.ready(pt, 'uneven') && !P.stepBack(pt, 'uneven', '2026-12-03'));
for (let i = 0; i < 5; i++) { pt.cap.bulg = 10; assert.ok(P.stepUp(pt, 'bulg', '2026-12-10')); }
assert.strictEqual(P.name(pt, 'bulg'), 'Pistols'); pt.cap.bulg = 40; assert.ok(!P.ready(pt, 'bulg') && !P.stepUp(pt, 'bulg', '2026-12-11'));
P.PATH.uneven.concat(P.PATH.bulg).forEach(x => assert.ok(x.name && x.setup && x.side && x.say && x.sec > 0));
// every path level stays inside 15 minutes, mixed sessions at every round count
for (let lv = 0; lv < 6; lv++) for (const cap of [3, 10, 40, 150]) for (const pref of [3, 4, 5, 6]) {
  const q = st({ std: cap, uneven: cap, squat: cap, bulg: cap }); q.path = { uneven: lv, bulg: lv }; q.prefs.rounds = pref;
  const x = P.buildSession(q, day(2), 'normal'); assert.ok(P.estimate(x.steps) * P.pace(q) <= P.BUDGET && x.rounds >= 2, `level ${lv} cap ${cap} rounds ${pref}`);
}
// migration: a v0.8-shaped state is upgraded by migrate() alone; nothing is lost
const old = {
  v: 1, cap: { std: 24, uneven: 9, squat: 32, bulg: 7 }, cap0: { std: 20, uneven: 6, squat: 28, bulg: 5 }, ok: { std: 1, uneven: 1 }, hard: {}, flip: { uneven: true }, best: { std: 20, uneven: 8 },
  path: { uneven: 1 }, pathLog: [{ date: '2026-11-10', v: 'uneven', from: 0, to: 1, capFrom: 10, capTo: 5 }], testAt: '2026-10-20', active: null,
  log: [
    { date: '2026-11-01', dow: 0, kind: 'recovery', push: 'std', squat: 'squat', energy: 'normal', feel: 'ok', secs: 300, partial: false, sets: [{ v: 'std', side: null, target: 12, done: 12, round: 1 }, { v: 'squat', side: null, target: 16, done: 16, round: 1 }] },
    { date: '2026-11-03', dow: 2, kind: 'light', push: 'uneven', squat: 'bulg', energy: 'normal', feel: 'easy', secs: 500, partial: false, sets: [{ v: 'uneven', side: 'L', target: 2, done: 2, round: 1, rung: 2 }, { v: 'uneven', side: 'R', target: 2, done: 2, round: 1, rung: 2 }, { v: 'bulg', side: 'L', target: 4, done: 4, round: 1 }, { v: 'bulg', side: 'R', target: 4, done: 4, round: 1 }] },
  ],
  runs: [{ date: '2026-11-02', secs: 1300, run: 60, walk: 30, feel: 'ok', done: true, steps: 2600, km: 2.2 }], run: { pace: 420, mins: 30, custom: false, level: 1, run: 60, walk: 30, ok: 1, hard: 0 },
  prefs: { sound: true, vibe: true, voice: false, detect: true, light: 'ladder', rounds: 4, count: 'both', sens: 'normal', loud: true },
};
const frozen = JSON.stringify(old), mig = P.migrate(old);
assert.strictEqual(JSON.stringify(old), frozen, 'migrate is pure');
assert.strictEqual(mig.v, 3); assert.strictEqual(mig.pace, P.PACE0); assert.ok(!('light' in mig.prefs) && !('detect' in mig.prefs));
assert.deepStrictEqual(mig.prefs, { sound: true, vibe: true, voice: false, sided: false, aloud: 'off', rounds: 4, count: 'both', sens: 'normal', loud: true });
['log', 'runs', 'run', 'cap', 'cap0', 'best', 'path', 'pathLog', 'testAt', 'ok', 'flip', 'hard'].forEach(k => assert.deepStrictEqual(mig[k], old[k], k));
assert.strictEqual(P.stats(mig, day(2)).days, P.stats(old, day(2)).days); assert.deepStrictEqual([P.stats(mig, day(2)).push, P.stats(mig, day(2)).squat], [16, 24]);
assert.deepStrictEqual(P.migrate(mig), mig, 'idempotent');
assert.strictEqual(P.migrate(null), null); assert.strictEqual(P.migrate({ v: 4, cap: {}, log: [] }), null); assert.strictEqual(P.migrate({ cap: {}, log: [] }), null);
assert.ok(!('pacer' in P.migrate(Object.assign({}, mig, { prefs: { pacer: 'normal' } })).prefs), 'the 1.4.0 squat voice setting is dropped: off');
const nm = P.migrate({ v: 1, cap: { std: 10, uneven: 5, squat: 15, bulg: 5 }, log: [{ date: '2026-09-01', sets: [] }], prefs: {} }, day(0)); assert.deepStrictEqual([nm.cap0, nm.testAt], [nm.cap, '2026-09-01']);
const ns = P.migrate({ v: 1, cap: { std: 10, uneven: 5, squat: 15, bulg: 5 }, log: [] }, day(0)); assert.strictEqual(ns.testAt, P.dateKey(day(0)));
mig.prefs.sided = true; mig.capAt = P.dateKey(day(2)); const ms = P.buildSession(mig, day(3), 'normal'); // Wednesday: mixed, at the archer level, flipped starting side
assert.deepStrictEqual(ms.plan.map(x => [x.push, x.tp, x.squat, x.ts]), [['std', 14, 'squat', 19], ['std', 14, 'squat', 19], ['std', 17, 'bulg', 5], ['std', 17, 'bulg', 6]]);
ms.i = ms.steps.findIndex(q => q.t === 'set'); P.switchPush(mig, ms); assert.strictEqual(ms.steps.find(q => q.v === 'uneven').sec, 3); assert.strictEqual(ms.steps.find(q => q.v === 'uneven').side, 'R'); assert.strictEqual(P.name(mig, 'uneven'), 'Archer push-ups');
P.finish(mig, run(mig, ms), 'ok'); assert.strictEqual(mig.log.length, 3); assert.strictEqual(mig.cap.std, 24); // ok was 1, this clean session makes 2 of 3
P.finish(mig, run(mig, P.buildSession(mig, day(5), 'normal')), 'ok'); assert.strictEqual(mig.cap.std, 25);
// v2 -> v3: rounds 2 becomes 3, 6 stays; a run plan never used starts at 30/30 for 20 minutes; a used or custom one is kept; v3 is left as it is
const v2 = { v: 2, cap: { std: 10, uneven: 5, squat: 15, bulg: 5 }, log: [{ date: '2026-11-20', dow: 5, kind: 'moderate', energy: 'normal', feel: 'ok', secs: 600, partial: false, sets: [{ v: 'std', side: null, target: 6, done: 6, round: 1 }] }], testAt: '2026-11-20', cap0: { std: 10, uneven: 5, squat: 15, bulg: 5 }, prefs: { rounds: 2 }, run: { pace: 420, mins: 30, custom: false, level: 3, run: 60, walk: 30 } };
const m2 = P.migrate(v2); assert.deepStrictEqual([m2.v, m2.prefs.rounds, m2.run.level, m2.run.run, m2.run.walk, m2.run.mins], [3, 3, 1, 30, 30, 20]); assert.deepStrictEqual(m2.log, v2.log);
assert.strictEqual(P.migrate(Object.assign({}, v2, { prefs: { rounds: 6 }, runs: [{ date: '2026-11-21', secs: 1300, run: 60, walk: 30, feel: 'ok', done: true }] })).run.level, 3);
assert.deepStrictEqual(P.migrate(m2), m2, 'v3 idempotent'); m2.run.mins = 45; assert.strictEqual(P.migrate(m2).run.mins, 45);
// The Garmin watch: what it is told, and entering what it did gives the same state as doing it on the phone
{
  const a = P.newState(); assert.deepStrictEqual(P.watchState(a), { run: 30, walk: 30, warm: 180 }, 'no capacities yet: only the run');
  const no = k => { const [y, m, d] = k.split('-').map(Number); return String(Date.UTC(y, m - 1, d) / 864e5); };
  assert.strictEqual(P.watchTake(a, { kind: 'strength', id: '1', day: '20800', secs: '500', plan: 'p6', made: '6.6' }), false, 'waits for the capacities');
  a.cap = { std: 20, uneven: 5, squat: 30, bulg: 5 }; a.capAt = P.dateKey(day(0)); const b = JSON.parse(JSON.stringify(a));
  const ses = P.buildSession(a, day(1), 'normal'), w = P.watchState(a); assert.deepStrictEqual([w.push, w.squat, w.rounds, w.pace, w.last, w.hard], [20, 30, 4, 115, 0, 0]);
  P.finish(a, run(a, ses), 'easy'); const sets = a.log[0].sets;
  const d = { kind: 'strength', id: '1760000000', day: no(P.dateKey(day(1))), secs: String(a.log[0].secs), feel: 'easy', type: ses.kind, back: '0', ease: '100', plan: ses.steps.map(x => x.t === 'set' ? (x.v === 'std' ? 'p' : 's') + x.target : x.t[0] + x.secs).join('_'), made: sets.map(x => x.target + '.' + x.done).join('_') };
  b.active = { i: 3 }; assert.ok(P.watchTake(b, d) && P.watchTake(b, d)); assert.strictEqual(b.log.length, 1, 'sent twice, entered once'); assert.deepStrictEqual(b.active, { i: 3 }, 'a session open on the phone stays');
  assert.ok(b.log[0].watch); delete b.log[0].watch; ['log', 'cap', 'ok', 'hard', 'pace'].forEach(k => assert.deepStrictEqual(b[k], a[k], k)); assert.deepStrictEqual(P.migrate(JSON.parse(JSON.stringify(b))).watch, ['1760000000']);
  for (const bad of [{}, { id: 'x' }, Object.assign({}, d, { id: '5', plan: 'z9' }), Object.assign({}, d, { id: '6', made: '1' }), Object.assign({}, d, { id: '7', day: '9e9' }), { kind: 'run', id: '8', day: '20800', secs: '30', run: '30', walk: '30' }]) assert.strictEqual(P.watchTake(b, bad), true); assert.strictEqual(b.log.length, 1, 'nonsense is dropped');
  const r = { kind: 'run', day: '20800', secs: '1300', run: '30', walk: '30' };
  P.watchTake(b, Object.assign({ id: '10' }, r)); assert.ok(b.pendingRun && b.pendingRun.watch && b.pendingRun.level === 1 && !(b.runs || []).length, 'asks how it felt');
  P.watchTake(b, Object.assign({ id: '11' }, r)); assert.strictEqual(b.runs.length, 1); assert.ok(b.runs[0].done);
}
console.log('ENGINE PASS');
