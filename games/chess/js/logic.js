/*
 * All rules of chess and a computer player, without any drawing or outside help.
 *
 * Squares are 0 to 63, row by row from the top left (a8) to the bottom right (h1). Pieces are
 * 1 to 6 (pawn, knight, bishop, rook, queen, king), below zero for black. A position is
 *   { b: 64 pieces, turn: 1 or -1, castle: bits 1 2 for white short and long, 4 8 for black,
 *     ep: square a pawn has just jumped over or -1, half: moves since the last pawn or capture, full }
 * A move is one number: from + 64 * to + 4096 * promotion + 32768 * kind.
 *
 * The factory has no needs of its own, so the page can also run it in a worker from its text.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.Logic = factory(); root.LogicText = factory.toString(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const [PAWN, KNIGHT, BISHOP, ROOK, QUEEN, KING] = [1, 2, 3, 4, 5, 6];
  const NAMES = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
  const [PLAIN, PASSING, CASTLING, JUMP] = [0, 1, 2, 3]; // kinds of moves

  const fromOf = (m) => m & 63;
  const toOf = (m) => (m >> 6) & 63;
  const promoOf = (m) => (m >> 12) & 7;
  const kindOf = (m) => m >> 15;
  const pack = (from, to, promo = 0, kind = PLAIN) => from | (to << 6) | (promo << 12) | (kind << 15);
  const nameOf = (s) => 'abcdefgh'[s & 7] + (8 - (s >> 3));

  // Where pieces can go on an empty board. RAYS[s] has eight lines: 0 to 3 straight, 4 to 7 slanted.
  const WAYS = [[0, -1], [0, 1], [-1, 0], [1, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]];
  const all = Array.from({ length: 64 }, (_, s) => s);
  const inside = (x, y) => x >= 0 && y >= 0 && x < 8 && y < 8;
  const RAYS = all.map((s) => WAYS.map(([u, v]) => {
    const line = [];
    for (let x = (s & 7) + u, y = (s >> 3) + v; inside(x, y); x += u, y += v) line.push(y * 8 + x);
    return line;
  }));
  const leaps = (list) => all.map((s) => list.map(([u, v]) => [(s & 7) + u, (s >> 3) + v]).filter(([x, y]) => inside(x, y)).map(([x, y]) => y * 8 + x));
  const JUMPS = leaps([[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]);
  const STEPS = leaps(WAYS);
  // Moving from or to these squares ends the right to castle.
  const KEEP = new Array(64).fill(15);
  KEEP[60] = 12; KEEP[63] = 14; KEEP[56] = 13; KEEP[4] = 3; KEEP[7] = 11; KEEP[0] = 7;

  function parse(fen) {
    const [rows, turn, castle, ep, half, full] = fen.split(' ');
    const b = [];
    for (const sign of rows.replace(/\//g, '')) {
      if (sign >= '1' && sign <= '8') { for (let i = 0; i < Number(sign); i++) b.push(0); continue; }
      const kind = ' pnbrqk'.indexOf(sign.toLowerCase());
      b.push(sign === sign.toLowerCase() ? -kind : kind);
    }
    return {
      b, turn: turn === 'b' ? -1 : 1,
      castle: 'KQkq'.split('').reduce((sum, sign, i) => sum + (castle.includes(sign) ? 1 << i : 0), 0),
      ep: !ep || ep === '-' ? -1 : (8 - Number(ep[1])) * 8 + 'abcdefgh'.indexOf(ep[0]),
      half: Number(half || 0), full: Number(full || 1),
    };
  }
  const newGame = () => parse('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
  const copy = (p) => ({ ...p, b: p.b.slice() });

  /* ---------- Moves ---------- */

  /** Whether `side` could take on square s. */
  function attacked(b, s, side) {
    const row = s >> 3;
    const x = s & 7;
    const py = row + side; // a white pawn stands one row lower
    if (py >= 0 && py < 8) {
      if (x > 0 && b[py * 8 + x - 1] === side * PAWN) return true;
      if (x < 7 && b[py * 8 + x + 1] === side * PAWN) return true;
    }
    for (const e of JUMPS[s]) if (b[e] === side * KNIGHT) return true;
    for (const e of STEPS[s]) if (b[e] === side * KING) return true;
    const rays = RAYS[s];
    for (let w = 0; w < 8; w++) {
      for (const e of rays[w]) {
        const d = b[e] * side;
        if (!d) continue;
        if (d === QUEEN || d === (w < 4 ? ROOK : BISHOP)) return true;
        break;
      }
    }
    return false;
  }
  const kingOf = (b, side) => b.indexOf(side * KING);
  const inCheck = (p, side = p.turn) => attacked(p.b, kingOf(p.b, side), -side);

  /** All moves without looking whether the own king is left in check. With `quiet` off only captures. */
  function rough(p, out, quiet = true) {
    const { b, turn } = p;
    for (let s = 0; s < 64; s++) {
      const d = b[s] * turn;
      if (d <= 0) continue;
      if (d === PAWN) {
        const row = s >> 3;
        const x = s & 7;
        const last = turn > 0 ? 1 : 6; // one step before the far side
        const one = s - 8 * turn;
        const add = (to, kind) => {
          if (row !== last) out.push(pack(s, to, 0, kind));
          else for (const promo of quiet ? [QUEEN, KNIGHT, ROOK, BISHOP] : [QUEEN]) out.push(pack(s, to, promo));
        };
        if ((quiet || row === last) && !b[one]) {
          add(one, PLAIN);
          if (row === 7 - last && !b[one - 8 * turn]) add(one - 8 * turn, JUMP);
        }
        if (x > 0) { const to = one - 1; if (b[to] * turn < 0) add(to, PLAIN); else if (to === p.ep) add(to, PASSING); }
        if (x < 7) { const to = one + 1; if (b[to] * turn < 0) add(to, PLAIN); else if (to === p.ep) add(to, PASSING); }
      } else if (d === KNIGHT || d === KING) {
        for (const to of d === KNIGHT ? JUMPS[s] : STEPS[s]) { const e = b[to] * turn; if (e < 0 || (quiet && !e)) out.push(pack(s, to)); }
        if (d === KING && quiet) {
          const home = turn > 0 ? 60 : 4;
          const rights = turn > 0 ? p.castle & 3 : p.castle >> 2;
          if (s === home && rights && !attacked(b, home, -turn)) {
            if (rights & 1 && !b[home + 1] && !b[home + 2] && !attacked(b, home + 1, -turn)) out.push(pack(s, home + 2, 0, CASTLING));
            if (rights & 2 && !b[home - 1] && !b[home - 2] && !b[home - 3] && !attacked(b, home - 1, -turn)) out.push(pack(s, home - 2, 0, CASTLING));
          }
        }
      } else {
        const rays = RAYS[s];
        for (let w = d === BISHOP ? 4 : 0, end = d === ROOK ? 4 : 8; w < end; w++) {
          for (const to of rays[w]) {
            const e = b[to] * turn;
            if (e > 0) break;
            if (e < 0 || quiet) out.push(pack(s, to));
            if (e) break;
          }
        }
      }
    }
    return out;
  }

  /** Plays a move on this very position. Returns what is needed to take it back. */
  function make(p, m) {
    const { b, turn } = p;
    const from = fromOf(m);
    const to = toOf(m);
    const kind = kindOf(m);
    const back = { taken: b[to], castle: p.castle, ep: p.ep, half: p.half, full: p.full };
    const piece = b[from];
    b[to] = promoOf(m) ? promoOf(m) * turn : piece;
    b[from] = 0;
    if (kind === PASSING) b[to + 8 * turn] = 0;
    if (kind === CASTLING) { const [a, c] = to > from ? [to + 1, to - 1] : [to - 2, to + 1]; b[c] = b[a]; b[a] = 0; }
    p.ep = kind === JUMP ? to + 8 * turn : -1;
    p.castle &= KEEP[from] & KEEP[to];
    p.half = back.taken || piece === turn * PAWN ? 0 : p.half + 1;
    if (turn < 0) p.full++;
    p.turn = -turn;
    return back;
  }

  function unmake(p, m, back) {
    const { b } = p;
    const turn = -p.turn;
    const from = fromOf(m);
    const to = toOf(m);
    const kind = kindOf(m);
    b[from] = promoOf(m) ? turn * PAWN : b[to];
    b[to] = back.taken;
    if (kind === PASSING) b[to + 8 * turn] = -turn * PAWN;
    if (kind === CASTLING) { const [a, c] = to > from ? [to + 1, to - 1] : [to - 2, to + 1]; b[a] = b[c]; b[c] = 0; }
    p.castle = back.castle; p.ep = back.ep; p.half = back.half; p.full = back.full;
    p.turn = turn;
  }

  /** All moves the rules allow. */
  function moves(position) {
    const p = copy(position);
    return rough(p, []).filter((m) => {
      const back = make(p, m);
      const fine = !inCheck(p, -p.turn);
      unmake(p, m, back);
      return fine;
    });
  }

  function play(position, m) {
    const p = copy(position);
    make(p, m);
    return p;
  }

  /** The same key means the same position for the rule of three repetitions. */
  function keyOf(p) {
    // The square behind a pawn only counts when a pawn stands ready to take there.
    let ep = -1;
    if (p.ep >= 0) for (const m of moves(p)) if (kindOf(m) === PASSING) ep = p.ep;
    return `${p.b.join('')}/${p.turn}/${p.castle}/${ep}`;
  }

  /** How things are: '' to go on, or 'mate', 'stalemate', 'repetition', 'fifty', 'material'. */
  function status(p, keys = []) {
    if (!moves(p).length) return inCheck(p) ? 'mate' : 'stalemate';
    const left = p.b.map((d, s) => [Math.abs(d), s]).filter(([d]) => d && d !== KING);
    if (!left.length || (left.length === 1 && (left[0][0] === KNIGHT || left[0][0] === BISHOP))) return 'material';
    if (left.length > 1 && left.every(([d, s]) => d === BISHOP && ((s >> 3) + s) % 2 === ((left[0][1] >> 3) + left[0][1]) % 2)) return 'material';
    const key = keyOf(p);
    if (keys.filter((k) => k === key).length >= 3) return 'repetition';
    return p.half >= 100 ? 'fifty' : '';
  }

  /** How chess players write a move down. */
  function write(p, m) {
    const from = fromOf(m);
    const to = toOf(m);
    const kind = Math.abs(p.b[from]);
    const takes = p.b[to] || kindOf(m) === PASSING;
    const after = play(p, m);
    const end = inCheck(after) ? (moves(after).length ? '+' : '#') : '';
    if (kindOf(m) === CASTLING) return (to > from ? 'O-O' : 'O-O-O') + end;
    if (kind === PAWN) return `${takes ? `${nameOf(from)[0]}x` : ''}${nameOf(to)}${promoOf(m) ? `=${' PNBRQK'[promoOf(m)]}` : ''}${end}`;
    const twins = moves(p).filter((o) => toOf(o) === to && fromOf(o) !== from && Math.abs(p.b[fromOf(o)]) === kind).map(fromOf);
    let which = '';
    if (twins.length) which = twins.every((s) => (s & 7) !== (from & 7)) ? nameOf(from)[0] : twins.every((s) => s >> 3 !== from >> 3) ? nameOf(from)[1] : nameOf(from);
    return ' PNBRQK'[kind] + which + (takes ? 'x' : '') + nameOf(to) + end;
  }

  /* ---------- How good a position is ---------- */

  const WORTH = [0, 100, 320, 332, 500, 940, 0];
  const PHASE = [0, 0, 1, 1, 2, 4, 0];
  const middle = (x) => Math.abs(x - 3.5) - 0.5; // 0 to 3
  /** Value of a white piece on a square, early and late in the game. */
  function placeOf(kind, s, late) {
    const x = s & 7;
    const up = 7 - (s >> 3); // rows from its own side
    const [dx, dy] = [middle(x), middle(s >> 3)];
    const d = dx + dy;
    switch (kind) {
      case PAWN: return late ? [0, 0, 6, 16, 32, 60, 100, 0][up]
        : [0, 0, 4, 10, 18, 34, 60, 0][up] + (dx === 0 ? [0, -14, 6, 20, 22, 8, 0, 0][up] : dx === 1 && up === 3 ? 6 : 0) + (dx === 3 && up > 1 ? -4 : 0);
      case KNIGHT: return 24 - 11 * d + (up === 0 ? -8 : up === 5 || up === 4 ? 8 : 0);
      case BISHOP: return 14 - 5 * d + (up === 0 ? -10 : 0) + (up === 1 && dx === 2 ? 12 : 0);
      case ROOK: return late ? (up === 6 ? 10 : 0) : (up === 6 ? 18 : 0) + (up === 0 ? 6 - 3 * dx : -2);
      case QUEEN: return late ? 12 - 5 * d : (up === 0 ? 0 : 2 - 2 * d) + (up > 3 ? -6 : 0);
      default: return late ? 26 - 13 * d : (up === 0 ? [-6, 4, 26, 18][dx] + (x === 2 ? 4 : 0) : -26 * up) + (up === 0 && x === 5 ? -14 : 0);
    }
  }
  const EARLY = [];
  const LATE = [];
  for (let kind = 0; kind <= 6; kind++) {
    EARLY.push(all.map((s) => (kind ? WORTH[kind] + placeOf(kind, s, false) : 0)));
    LATE.push(all.map((s) => (kind ? WORTH[kind] * (kind === PAWN ? 1.15 : 1) + placeOf(kind, s, true) : 0)));
  }
  const PASSED = [0, 8, 14, 28, 50, 85, 130, 0];

  const files = new Int8Array(20); // pawns per column, white from 1, black from 11
  const front = new Int8Array(20); // the pawn furthest back, in rows from its own side
  /** The value of a position in hundredths of a pawn, seen from the side to move. */
  function evaluate(p) {
    const { b } = p;
    let early = 0;
    let late = 0;
    let phase = 0;
    let bishops = 0;
    files.fill(0);
    front.fill(9);
    for (let s = 0; s < 64; s++) {
      const d = b[s];
      if (d === PAWN) { const x = (s & 7) + 1; files[x]++; front[x] = Math.min(front[x], 7 - (s >> 3)); }
      if (d === -PAWN) { const x = (s & 7) + 11; files[x]++; front[x] = Math.min(front[x], s >> 3); }
    }
    for (let s = 0; s < 64; s++) {
      const d = b[s];
      if (!d) continue;
      const side = d > 0 ? 1 : -1;
      const kind = d * side;
      const e = side > 0 ? s : s ^ 56;
      let a = EARLY[kind][e];
      let z = LATE[kind][e];
      phase += PHASE[kind];
      const [own, their] = side > 0 ? [(s & 7) + 1, (s & 7) + 11] : [(s & 7) + 11, (s & 7) + 1];
      const up = 7 - (e >> 3);
      if (kind === PAWN) {
        if (files[own] > 1) { a -= 9; z -= 14; }
        if (!files[own - 1] && !files[own + 1]) { a -= 12; z -= 12; }
        // `front` counts from the other side for their pawns; passed when none is ahead of it.
        const free = (f) => !files[f] || 7 - front[f] <= up;
        if (free(their) && free(their - 1) && free(their + 1)) { a += PASSED[up] * 0.5; z += PASSED[up]; }
      } else if (kind === ROOK) {
        if (!files[own]) { a += files[their] ? 10 : 22; z += 8; }
      } else if (kind === BISHOP) bishops += side > 0 ? 1 : 16;
      else if (kind === KING && up < 2) {
        for (let f = own - 1; f <= own + 1; f++) { if (files[f] && front[f] <= 2) a += front[f] === 1 ? 12 : 7; else if ((f % 10) >= 1 && (f % 10) <= 8) a -= 9; }
      }
      early += a * side;
      late += z * side;
    }
    if ((bishops & 15) > 1) { early += 25; late += 40; }
    if (bishops >> 4 > 1) { early -= 25; late -= 40; }
    const t = Math.min(24, phase) / 24;
    let value = early * t + late * (1 - t);
    // With nothing but a king left, that king is driven to the edge.
    if (phase < 9 && Math.abs(value) > 350) {
      const strong = value > 0 ? 1 : -1;
      const k = kingOf(b, -strong);
      const o = kingOf(b, strong);
      const far = Math.max(Math.abs((k & 7) - (o & 7)), Math.abs((k >> 3) - (o >> 3)));
      value += strong * ((middle(k & 7) + middle(k >> 3)) * 12 + (7 - far) * 9);
    }
    return Math.round(value * p.turn) + 8;
  }

  /* ---------- Computer player ---------- */

  const MATE = 100000;
  const DEEP = 64;
  let seed = 20261231;
  const random32 = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return (t ^ (t >>> 14)) >>> 0; };
  const ZOBRIST = Array.from({ length: 13 }, () => all.map(() => [random32(), random32() & 0x1fffff]));
  function hash(p) {
    let lo = 0;
    let hi = 0;
    for (let s = 0; s < 64; s++) if (p.b[s]) { const z = ZOBRIST[p.b[s] + 6][s]; lo ^= z[0]; hi ^= z[1]; }
    const more = ZOBRIST[6];
    lo ^= more[p.castle][0]; hi ^= more[p.castle][1];
    if (p.ep >= 0) { lo ^= more[16 + p.ep][0]; hi ^= more[16 + p.ep][1]; }
    if (p.turn < 0) { lo ^= more[63][0]; hi ^= more[63][1]; }
    return hi * 4294967296 + (lo >>> 0);
  }

  /**
   * Looks for a good move.
   *   depth  how many half moves to look ahead at most
   *   ms     how long to think at most
   *   noise  how far off the judgement may be, in hundredths of a pawn; makes weaker players
   *   blind  does not see what can be taken back
   * `past` are earlier positions, so that it knows about repetitions.
   * Returns { move, score, depth }; the score is for the side to move.
   */
  function think(position, { depth = 6, ms = 1000, noise = 0, blind = false, past = [], luck = Math.random } = {}) {
    const p = copy(position);
    const end = Date.now() + ms;
    const table = new Map();
    const killers = Array.from({ length: DEEP + 2 }, () => [0, 0]);
    const history = new Int32Array(64 * 64);
    const line = past.map(hash);
    let nodes = 0;
    let stop = false;

    const orderOf = (m, best, ply) => {
      if (m === best) return 1e9;
      const taken = Math.abs(p.b[toOf(m)]) || (kindOf(m) === PASSING ? 1 : 0);
      if (taken) return 1e7 + WORTH[taken] * 16 - WORTH[Math.abs(p.b[fromOf(m)])];
      if (promoOf(m)) return 9e6 + promoOf(m);
      if (killers[ply][0] === m) return 8e6;
      if (killers[ply][1] === m) return 7e6;
      return history[m & 4095];
    };
    const sorted = (list, best, ply) => {
      const order = list.map((m) => orderOf(m, best, ply));
      return list.map((m, i) => i).sort((a, c) => order[c] - order[a]).map((i) => list[i]);
    };

    /** Only captures, until things are quiet. */
    function calm(alpha, beta, ply) {
      nodes++;
      const still = evaluate(p);
      if (still >= beta || blind || ply > DEEP) return still;
      let best = still;
      let low = Math.max(alpha, still);
      for (const m of sorted(rough(p, [], false), 0, DEEP)) {
        const taken = Math.abs(p.b[toOf(m)]) || 1;
        if (still + WORTH[taken] + 200 < low && !promoOf(m)) continue; // would not help
        const back = make(p, m);
        const score = inCheck(p, -p.turn) ? null : -calm(-beta, -low, ply + 1);
        unmake(p, m, back);
        if (score === null) continue;
        if (score > best) best = score;
        if (score > low) low = score;
        if (low >= beta) break;
      }
      return best;
    }

    function search(left, alpha, beta, ply, nullable) {
      if ((++nodes & 1023) === 0 && Date.now() > end) stop = true;
      if (stop) return 0;
      const key = hash(p);
      if (ply && (p.half >= 100 || line.includes(key, Math.max(0, line.length - p.half)))) return 0;
      const check = inCheck(p);
      const depthNow = left + (check ? 1 : 0);
      if (depthNow <= 0 || ply >= DEEP) return calm(alpha, beta, ply);
      const seen = table.get(key);
      if (seen && ply && seen.left >= depthNow) {
        const s = seen.score > MATE - 200 ? seen.score - ply : seen.score < 200 - MATE ? seen.score + ply : seen.score;
        if (seen.kind === 0 || (seen.kind > 0 && s >= beta) || (seen.kind < 0 && s <= alpha)) return s;
      }
      // If even doing nothing is good enough, a real move will be too.
      if (nullable && !check && depthNow > 2 && beta < MATE - 200 && evaluate(p) >= beta && p.b.some((d) => d * p.turn > PAWN && d * p.turn < KING)) {
        const ep = p.ep;
        p.ep = -1; p.turn = -p.turn;
        const score = -search(depthNow - 3, -beta, -beta + 1, ply + 1, false);
        p.ep = ep; p.turn = -p.turn;
        if (stop) return 0;
        if (score >= beta) return beta;
      }
      let best = -Infinity;
      let bestMove = 0;
      let low = alpha;
      let count = 0;
      line.push(key);
      for (const m of sorted(rough(p, []), seen ? seen.move : 0, ply)) {
        const quiet = !p.b[toOf(m)] && !promoOf(m);
        const back = make(p, m);
        if (inCheck(p, -p.turn)) { unmake(p, m, back); continue; }
        count++;
        let score;
        if (count === 1) score = -search(depthNow - 1, -beta, -low, ply + 1, true);
        else {
          const less = quiet && !check && count > 4 && depthNow > 2 ? (count > 12 ? 2 : 1) : 0;
          score = -search(depthNow - 1 - less, -low - 1, -low, ply + 1, true);
          if (score > low && (less || score < beta)) score = -search(depthNow - 1, -beta, -low, ply + 1, true);
        }
        unmake(p, m, back);
        if (stop) break;
        if (score > best) { best = score; bestMove = m; }
        if (score > low) low = score;
        if (low >= beta) {
          if (quiet) {
            if (killers[ply][0] !== m) killers[ply] = [m, killers[ply][0]];
            history[m & 4095] += depthNow * depthNow;
          }
          break;
        }
      }
      line.pop();
      if (stop) return 0;
      if (!count) return check ? ply - MATE : 0;
      if (table.size > 400000) table.clear();
      table.set(key, { left: depthNow, score: best > MATE - 200 ? best + ply : best < 200 - MATE ? best - ply : best, kind: best <= alpha ? -1 : best >= beta ? 1 : 0, move: bestMove });
      return best;
    }

    const legal = moves(p);
    if (!legal.length) return null;
    // A weak player judges every move a little wrong.
    const wrong = new Map(legal.map((m) => [m, noise ? (luck() + luck() + luck() - 1.5) * noise * 1.4 : 0]));
    let list = legal.slice();
    let result = { move: list[0], score: 0, depth: 0 };
    line.push(hash(p));
    for (let d = 1; d <= depth; d++) {
      const scores = new Map();
      let low = -Infinity;
      for (const m of list) {
        const back = make(p, m);
        let score;
        if (noise || low === -Infinity) score = -search(d - 1, -Infinity, Infinity, 1, true);
        else {
          score = -search(d - 1, -low - 1, -low, 1, true);
          if (score > low) score = -search(d - 1, -Infinity, -low, 1, true);
        }
        unmake(p, m, back);
        if (stop) break;
        scores.set(m, score + wrong.get(m));
        if (score > low) low = score;
      }
      if (stop && scores.size < 1) break;
      list = [...scores.keys()].sort((a, c) => scores.get(c) - scores.get(a)).concat(list.filter((m) => !scores.has(m)));
      const whole = !stop || (scores.has(result.move) && scores.get(list[0]) > scores.get(result.move));
      if (whole) result = { move: list[0], score: scores.get(list[0]), depth: d };
      if (stop || Math.abs(result.score) > MATE - 200 - noise * 3 || (legal.length === 1 && d > 1)) break;
      if (!noise && Date.now() > end - ms * 0.55) break; // the next round would not be finished
    }
    return result;
  }

  // From weak to strong.
  const RIVALS = [
    { name: 'Snail', depth: 1, noise: 190, blind: true },
    { name: 'Duck', depth: 1, noise: 120 },
    { name: 'Frog', depth: 2, noise: 75 },
    { name: 'Hedgehog', depth: 3, noise: 45 },
    { name: 'Fox', depth: 4, noise: 18, ms: 1500 },
    { name: 'Owl', depth: 30, noise: 0, ms: 1800 },
  ];

  /** Number of ways the next `depth` half moves can go, to test the rules. */
  function perft(p, depth) {
    if (!depth) return 1;
    let sum = 0;
    for (const m of rough(p, [])) {
      const back = make(p, m);
      if (!inCheck(p, -p.turn)) sum += perft(p, depth - 1);
      unmake(p, m, back);
    }
    return sum;
  }

  return {
    PAWN, KNIGHT, BISHOP, ROOK, QUEEN, KING, PASSING, CASTLING, NAMES, WORTH, RIVALS, MATE,
    fromOf, toOf, promoOf, kindOf, nameOf, parse, newGame, moves, play, inCheck, kingOf, keyOf, status, write, evaluate, think, perft,
  };
});
