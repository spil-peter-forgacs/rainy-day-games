'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');
const decide = require('../../../shared/cardmind.js');

const luck = (seed) => () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
/** Plays whole deals and checks that nobody is shown what he can't know, and that every move is allowed. */
function deals(count, check, skill = () => ({ games: 12, ms: 9000 })) {
  const random = luck(41);
  let last = null;
  for (let n = 0; n < count; n++) {
    const s = L.deal(n % 4, random, last);
    for (let steps = 0; L.turn(s) >= 0; steps++) {
      assert.ok(steps < 900);
      const seat = L.turn(s);
      const view = L.view(s, seat);
      assert.ok(view.hands.every((h, p) => (h === null) === (p !== seat)));
      const move = decide(L, view, seat, { ...skill(seat), random });
      assert.ok(L.moves(s).includes(move), `${s.phase} ${move}`);
      L.go(s, move);
    }
    check(s, n);
    last = s;
  }
}
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX', 'XXI', 'S'];
const C = (text) => (ROMAN.includes(text) ? ROMAN.indexOf(text) : 22 + 'shcd'.indexOf(text[0]) * 5 + 'KQRJ1'.indexOf(text[1]));
const at = (hands, called, more = {}) => Object.assign(L.deal(3, luck(3)), { phase: 'play', caller: 0, take: 3, turn: 0, lead: 0, talon: [], called: C(called), hands: hands.map((h) => h.split(' ').map(C)), ...more });

test('the pack is worth 94 points', () => {
  assert.equal(Array.from({ length: 42 }, (_, c) => L.worth(c)).reduce((a, b) => a + b, 0), 94);
});

test('only with an honour one may bid, and always for fewer cards', () => {
  const s = Object.assign(L.deal(3, luck(3)), { hands: ['I II sK', 'II III sQ', 'S III', 'XXI IV'].map((h) => h.split(' ').map(C)), turn: 0, lead: 0 });
  assert.equal(L.moves(s).length, 5);
  L.go(s, L.BID + 2);
  assert.deepEqual(L.moves(s), [L.PASS]);
  L.go(s, L.PASS);
  assert.deepEqual(L.moves(s), [L.PASS, L.BID + 1, L.BID]);
  L.go(s, L.BID + 1);
  L.go(s, L.PASS);
  assert.equal(s.turn, 0);
  L.go(s, L.PASS);
  assert.deepEqual([s.phase, s.caller, s.take, s.room], ['away', 2, 1, [2, 1, 1, 2]]);
});

test('kings and honours stay, tarokks go only when nothing else is left', () => {
  const hand = 'sK sQ XII XXI I h1'.split(' ').map(C);
  assert.deepEqual(L.loose(hand, []), [C('sQ'), C('h1')]);
  assert.deepEqual(L.loose(hand, [C('sQ'), C('h1')]), [C('XII')]);
});

test('the highest missing tarokk below the XXI is called', () => {
  assert.deepEqual(L.calls('XX XIX I'.split(' ').map(C)), [C('XVIII'), C('XX')]);
  assert.deepEqual(L.calls('XVIII I'.split(' ').map(C)), [C('XX')]);
});

test('follow suit, else a tarokk, else anything; the highest tarokk wins', () => {
  const trick = [{ seat: 0, card: C('sQ') }];
  const can = (hand) => L.allowed(hand.split(' ').map(C), trick);
  assert.deepEqual(can('sK s1 XX'), [C('sK'), C('s1')]);
  assert.deepEqual(can('hK V XX'), [C('V'), C('XX')]);
  assert.deepEqual(can('hK d1'), [C('hK'), C('d1')]);
  assert.equal(L.winning(['sQ', 'sK', 'V', 'IV'].map((c, seat) => ({ seat, card: C(c) }))).seat, 2);
});

test('the skíz catches the XXI, and the pagát may win the last trick', () => {
  const s = at(['S I', 'XXI h1', 'XX hK', 'II hQ'], 'XX', { won: [[], [], [], []], tricks: [3, 0, 2, 2] });
  for (const c of ['S', 'XXI', 'XX', 'II', 'I', 'h1', 'hK', 'hQ']) L.go(s, C(c));
  assert.equal(s.phase, 'done');
  const prices = Object.fromEntries(s.list);
  assert.equal(prices['the skíz caught the XXI'], 21);
  assert.equal(prices['the pagát wins the last trick'], 5);
  assert.deepEqual(L.sideOf(s, 0), [0, 2]);
  assert.equal(s.pay.reduce((a, b) => a + b, 0), 0);
});

test('whole deals: every card is somewhere and what one side wins the other pays', () => {
  deals(40, (s) => {
    const cards = s.won.flat().concat(s.away.flat());
    assert.equal(new Set(cards).size, 42);
    assert.equal(s.pay.reduce((a, b) => a + b, 0), 0);
    assert.ok(s.away.flat().every((c) => !L.KINGS.includes(c) && !L.HONOURS.includes(c)));
  });
});

/* ---------- The lessons ---------- */

const { gradeLesson } = require('../../../shared/lessons.js');
const LESSONS = require('../js/lessons.js')(L);

test('every lesson can be solved, and everything else gets an answer that says why', () => {
  for (const { name, steps } of LESSONS) for (const step of steps) {
    const where = `${name}: ${step.say}`;
    if (step.options) {
      assert.equal(step.options.filter(([, ok]) => ok).length, 1, where);
      step.options.forEach(([, ok, text], i) => { const r = gradeLesson(step, i); assert.equal(r.ok, !!ok); assert.ok(r.text && text, where); });
      continue;
    }
    assert.equal(new Set(step.hand).size, step.hand.length, where);
    if (step.take) continue;
    for (const c of step.hand) { const r = gradeLesson(step, c); assert.equal(r.ok, step.right.includes(c), where); assert.ok(r.text.length > 5, where); }
  }
});

test('the lessons keep to the rules', () => {
  const all = LESSONS.flatMap((l) => l.steps);
  for (const step of all.filter((s) => s.trick)) {
    const trick = step.table.map(([, card], seat) => ({ seat, card }));
    const can = L.allowed(step.hand, trick);
    assert.ok(can.includes(step.right[0]), step.say);
    const cards = step.hand.concat(trick.map((t) => t.card));
    assert.equal(new Set(cards).size, cards.length, 'no card twice');
  }
  const wins = (step) => L.winning(step.table.map(([, card]) => ({ seat: 1, card })).concat({ seat: 0, card: step.right[0] })).seat === 0;
  const tricks = all.filter((s) => s.trick);
  assert.deepEqual(tricks.map(wins), [true, true, true, false, false, true]);
  const cheap = tricks[2];
  assert.equal(cheap.right[0], Math.min(...cheap.hand.filter((c) => c > 13 && L.isTarokk(c))));
  const [worth] = all.filter((s) => s.table && !s.trick);
  assert.equal(worth.table.reduce((n, [, c]) => n + L.worth(c), 0), 11);
  const honours = all.find((s) => s.take === 3 && s.right);
  assert.deepEqual(honours.right.slice().sort((a, b) => a - b), L.HONOURS);
  assert.ok(gradeLesson(honours, honours.right).ok);
  const calls = all.filter((s) => s.options && s.options.some(([t]) => /^The X/.test(t)));
  assert.equal(calls.length, 2);
  for (const s of calls) assert.equal(`The ${ROMAN[L.calls(s.hand)[0]]}`, s.options.find(([, ok]) => ok)[0]);
  const away = all.find((s) => s.fits);
  assert.equal(away.hand.length, 12);
  const loose = L.loose(away.hand, []);
  assert.equal(loose.length, 4);
  assert.ok(gradeLesson(away, loose.slice(0, 3)).ok && gradeLesson(away, loose.slice(1)).ok);
  for (const c of away.hand) assert.equal(gradeLesson(away, [loose[1], loose[2], c]).ok || [loose[1], loose[2]].includes(c), loose.includes(c));
  for (const s of all.filter((x) => x.options && x.hand)) assert.equal(s.hand.length, 9, s.say);
  assert.ok(L.moves(Object.assign(L.deal(3, luck(3)), { hands: [all.filter((x) => x.options && x.hand)[0].hand, [], [], []], turn: 0 })).length > 1);
});
