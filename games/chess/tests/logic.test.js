'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

const square = (name) => (8 - Number(name[1])) * 8 + 'abcdefgh'.indexOf(name[0]);
const find = (p, text) => L.moves(p).find((m) => L.write(p, m) === text);
/** Plays moves as chess players write them. */
function follow(texts, p = L.newGame()) {
  const keys = [L.keyOf(p)];
  for (const text of texts.split(' ')) {
    const m = find(p, text);
    assert.ok(m !== undefined, `${text} is not possible`);
    p = L.play(p, m);
    keys.push(L.keyOf(p));
  }
  return { p, keys };
}

test('the number of ways to go on is right', () => {
  // Well-known counts that only come out when every rule is right.
  for (const [fen, depth, count] of [
    ['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 4, 197281],
    ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', 3, 97862],
    ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 4, 43238],
    ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 3, 9467],
    ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', 3, 62379],
  ]) assert.equal(L.perft(L.parse(fen), depth), count, fen);
});

test('special moves', () => {
  const { p } = follow('e4 e5 Nf3 Nc6 Bc4 Bc5 O-O');
  assert.deepEqual([p.b[square('g1')], p.b[square('f1')], p.b[square('h1')]], [L.KING, L.ROOK, 0]);
  const passing = follow('e4 a6 e5 d5 exd6').p;
  assert.deepEqual([passing.b[square('d6')], passing.b[square('d5')]], [L.PAWN, 0]);
  const pawn = L.parse('8/P7/8/8/8/k7/8/7K w - - 0 1');
  assert.deepEqual(L.moves(pawn).filter(L.promoOf).map((m) => L.write(pawn, m)).sort(), ['a8=B', 'a8=N', 'a8=Q+', 'a8=R+']);
});

test('all ways a game can end', () => {
  assert.equal(L.status(follow('f3 e5 g4 Qh4#').p), 'mate');
  assert.equal(L.status(L.parse('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')), 'stalemate');
  assert.equal(L.status(L.parse('7k/8/6K1/8/8/8/8/5B2 w - - 0 1')), 'material');
  assert.equal(L.status(L.parse('7k/8/6K1/8/8/8/P7/8 w - - 99 80')), '');
  assert.equal(L.status(L.parse('7k/8/6K1/8/8/8/P7/8 w - - 100 80')), 'fifty');
  const { p, keys } = follow('Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1');
  assert.equal(L.status(p, keys), '');
  const again = follow('Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1 Ng8');
  assert.equal(L.status(again.p, again.keys), 'repetition');
});

test('moves are written the usual way', () => {
  const twins = L.parse('4k3/8/8/8/8/8/8/R3K2R w - - 0 1');
  assert.ok(find(twins, 'Rd1') !== undefined);
  const knights = L.parse('4k3/8/8/8/8/2N3N1/8/4K3 w - - 0 1');
  assert.ok(find(knights, 'Nce4') !== undefined && find(knights, 'Nge4') !== undefined);
});

test('the value of a position is the same seen from the other side', () => {
  let p = L.newGame();
  let n = 7;
  for (let i = 0; i < 150; i++) {
    const list = L.moves(p);
    if (!list.length) break;
    n = (n * 1103515245 + 12345) % 2147483648;
    p = L.play(p, list[n % list.length]);
    const turned = { ...p, b: p.b.map((_, s) => -p.b[s ^ 56]), turn: -p.turn };
    assert.equal(L.evaluate(p), L.evaluate(turned));
  }
});

test('the computer sees mates and free pieces, and never breaks a rule', () => {
  const best = (fen, options) => { const p = L.parse(fen); return L.write(p, L.think(p, { depth: 5, ms: 20000, ...options }).move); };
  assert.equal(best('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1'), 'Rd8#');
  assert.equal(best('kbK5/pp6/1P6/8/8/8/8/R7 w - - 0 1'), 'Ra6');
  assert.equal(best('r2qkb1r/pp2nppp/3p4/2pNN1B1/2BnP3/3P4/PPP2PPP/R2bK2R w KQkq - 1 0'), 'Nf6+');
  assert.equal(best('4k3/8/8/3q4/8/2N5/8/4K3 w - - 0 1', { depth: 2 }), 'Nxd5');
  let p = L.newGame();
  for (let i = 0; i < 60 && !L.status(p); i++) {
    const { move } = L.think(p, { ...L.RIVALS[i % 4], ms: 5000 });
    assert.ok(L.moves(p).includes(move));
    p = L.play(p, move);
  }
});
