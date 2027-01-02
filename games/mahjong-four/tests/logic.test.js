'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');
const { gradeLesson } = require('../../../shared/lessons.js');
const LESSONS = require('../js/lessons.js')(L);

const rng = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** '123c 55b EEE' -> tiles; E S W N winds, R G D (white) dragons. */
function T(text) {
  const used = new Array(34).fill(0);
  const list = [];
  for (const part of text.split(' ')) {
    const at = 'cbl'.indexOf(part[part.length - 1]);
    for (const ch of at >= 0 ? part.slice(0, -1) : part) { const k = at >= 0 ? at * 9 + +ch - 1 : 27 + 'ESWNRGD'.indexOf(ch); list.push(k * 4 + used[k]++); }
  }
  return list;
}
const c = (text) => L.counts(T(text));

test('it is known how far a hand is from mahjong', () => {
  assert.equal(L.away(c('123c 555b 789b 44l RRR')), -1);
  assert.equal(L.away(c('123c 555b 789b 44l RR')), 0);
  assert.equal(L.away(c('123c 555b 78b 44l RR')), 1, 'one tile short counts as not drawn yet');
  assert.equal(L.away(c('1133557799c 22b EE')), -1, 'seven pairs');
  assert.equal(L.away(c('19c 19b 19l ESWNRGD E')), -1, 'thirteen orphans');
  assert.equal(L.away(c('147c 258b 369l ESWN')), 6);
  assert.equal(L.away(c('11122233344455c')), -1);
  assert.equal(L.away(c('444c 55b'), 3), -1, 'three sets lie on the table');
  assert.deepEqual(L.waits(c('456c 234b 777l NN 67b'), 0), [13, 16]);
  assert.deepEqual(L.waits(c('1112345678999c'), 0), [0, 1, 2, 3, 4, 5, 6, 7, 8], 'the nine gates');
});

test('the worth of a hand', () => {
  const names = (w) => w.list.map(([n]) => n);
  const run = L.worth(T('123c 456c 789b 234l 55b'), [], {});
  assert.deepEqual(names(run), ['Nothing shown before', 'Only runs']);
  assert.equal(run.points, 4);
  const flush = L.worth(T('123c 456c 789c 222c 55c'), [], {});
  assert.ok(names(flush).includes('All one suit'));
  const half = L.worth(T('111c 999c 55c RRR'), [{ type: 'pung', tiles: T('EEE') }], { seat: 0, round: 0, own: true });
  assert.deepEqual(names(half).sort(), ['Drew the last tile oneself', 'One suit and honours', 'Only threes', 'Three of the round’s wind', 'Three of your own wind', 'Three red dragons'].sort());
  assert.ok(names(L.worth(T('1133557799c 22b EE'), [], {})).includes('Seven pairs'));
  assert.equal(L.worth(T('19c 19b 19l ESWNRGD E'), [], {}).points, 64);
  assert.equal(L.worth(T('123c 456c 789b 23l 556b'), [], {}), null);
});

test('whole deals keep all tiles, and points go round', () => {
  for (let i = 0; i < 60; i++) {
    const r = rng(i + 1);
    const s = L.autoplay(L.deal(i % 4, 0, r), [{}, { slip: 0.2 }, { wary: true }, { slip: 0.6 }], r);
    const all = s.wall.concat(...s.hands, ...s.melds.flat().map((m) => m.tiles), s.pond.map((p) => p.tile));
    assert.equal(all.length, 136);
    assert.equal(new Set(all).size, 136);
    assert.equal(s.end.gains.reduce((a, b) => a + b, 0), 0);
    if (s.end.winner >= 0) { assert.ok(s.end.gains[s.end.winner] > 0); assert.ok(L.wins(L.counts(s.hands[s.end.winner]), s.melds[s.end.winner].length)); }
  }
});

test('who looks closely wins more often', () => {
  const won = [0, 0, 0, 0];
  for (let i = 0; i < 160; i++) { const r = rng(i + 500); const s = L.autoplay(L.deal(i % 4, 0, r), [{}, { slip: 0.6 }, {}, { slip: 0.6 }], r); if (s.end.winner >= 0) won[s.end.winner]++; }
  assert.ok(won[0] + won[2] > 2 * (won[1] + won[3]), won.join());
});

test('claims: a pung from all, a chow only from the one before, mahjong before all', () => {
  const s = L.deal(0, 0, rng(3));
  s.hands = [T('123456789c 1234b'), T('55c 11b 2468l ESWNR'), T('34c 11b 1357l ESWNG'), T('55c 678b 678l 345b 77b').slice(0, 13)];
  s.pond = [{ tile: 4 * 4 + 3, by: 0 }];
  s.phase = 'claim';
  assert.deepEqual(L.claims(s, 1).map((x) => x.type), ['pung']);
  assert.deepEqual(L.claims(s, 2).map((x) => x.type), [], 'no chow from across');
  const got = L.settle(s, [null, L.claims(s, 1)[0], null, { type: 'mahjong', tiles: [] }]);
  assert.equal(got.seat, 3);
  assert.equal(s.phase, 'over');
});

test('every lesson can be solved, and wrong answers get a reason', () => {
  for (const { name, steps } of LESSONS) for (const step of steps) {
    if (step.options) { step.options.forEach(([, ok, text], i) => { const g = gradeLesson(step, i); assert.equal(g.ok, !!ok); assert.ok(text || step.yes, name); }); assert.equal(step.options.filter((o) => o[1]).length, 1); continue; }
    assert.equal(new Set(step.hand).size, step.hand.length, name);
    const sets = (n, from = 0) => (n ? step.hand.slice(from).flatMap((t, i) => sets(n - 1, from + i + 1).map((r) => [t, ...r])) : [[]]);
    const answers = sets(step.take || 1).map((l) => gradeLesson(step, step.take ? l : l[0]));
    assert.ok(answers.some((a) => a.ok && a.text), `${name}: ${step.say}`);
    assert.ok(answers.some((a) => !a.ok && a.text), `${name}: ${step.say}`);
  }
});
