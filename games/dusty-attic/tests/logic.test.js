'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

test('mazes have no dead ends, all is in reach, and nobody begins beside the mouse', () => {
  for (let n = 1; n <= 80; n++) {
    const level = L.createLevel(n);
    const dist = L.far(level, level.start);
    assert.ok(dist.every((d) => d >= 0), `level ${n}`);
    for (let c = 0; c < dist.length; c++) {
      assert.ok(L.sides(level, c).length >= 2, `dead end in level ${n}`);
      for (let d = 0; d < 4; d++) { const o = L.next(level, c, d); if (o >= 0) assert.equal(L.next(level, o, L.back(d)), c); }
    }
    for (const k of level.dust) assert.ok(dist[k.cell] >= 6);
    assert.deepEqual(L.createLevel(n), level);
  }
});

test('each kind comes in its level, and every level can be won', () => {
  for (const [kind, n] of Object.entries(L.COMES)) assert.ok(L.createLevel(n).dust.filter((k) => k.kind === kind).length >= 2, kind);
  for (let n = 1; n <= 60; n++) {
    let won = 0;
    for (let i = 0; i < 12 && won < 2; i++) if (L.robot(L.createLevel(n), i * 17 + n).over === 'won') won++;
    assert.equal(won, 2, `level ${n}`);
  }
});

/** One long corridor with the mouse at its left end. */
function corridor(kind, cell = 6) {
  const open = [2, 10, 10, 10, 10, 10, 10, 8];
  const level = { level: 1, w: 8, h: 1, open, start: 0, lives: 2, pace: 1, dust: [{ kind, cell }, { kind: 'roller', cell: 7 }] };
  const s = L.begin(level, L.rng(4));
  for (const k of s.dust) k.rest = 99;
  s.me.d = 1;
  return s;
}
const go = (s, seconds) => { const events = []; for (let t = 0; t < seconds; t += L.STEP) L.step(s, events); return events.map((e) => e.type); };

test('a bubble flies to the first bit of dust, and heaps fall into two', () => {
  const s = corridor('roller');
  assert.ok(L.blow(s));
  assert.equal(L.blow(s), false, 'not two at once');
  assert.deepEqual(go(s, 1), ['clean']);
  const heap = corridor('heap');
  L.blow(heap);
  go(heap, 0.75);
  assert.equal(heap.dust.length, 3);
  assert.ok(heap.dust.every((k) => k.kind === 'roller'));
});

test('the shy ones come and go, and can be hit all the same', () => {
  const s = corridor('shy');
  s.dust[0].clock = L.SEEN + 0.1;
  assert.ok(L.hidden(s.dust[0]));
  L.blow(s);
  assert.deepEqual(go(s, 1), ['clean']);
  const k = corridor('shy');
  k.dust[0].clock = 0;
  assert.deepEqual(go(k, L.SEEN + L.HIDDEN + 0.1), ['vanish', 'appear']);
});

test('dust costs a heart, but not two at once', () => {
  const s = corridor('roller', 1);
  s.me.safe = 0;
  s.me.want = 1;
  const events = go(s, 1.5);
  assert.deepEqual(events, ['ouch']);
  assert.equal(s.me.lives, 1);
});
