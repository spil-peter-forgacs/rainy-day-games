#!/usr/bin/env node
/*
 * Lets backgammon learn from itself: node tools/backgammon.js [minutes] writes games/backgammon/js/brain.js.
 * It starts knowing nothing, plays against itself, and after every game moves its guesses towards what came next.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const dir = process.env.DIR || path.join(__dirname, '..', 'games', 'backgammon', 'js');
const L = require(path.join(dir, 'logic.js'));

const [IN, HID] = [L.INPUTS, 32];
const minutes = +(process.argv[2] || 30);
let seed = 7;
const random = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
const die = () => 1 + Math.floor(random() * 6);
const roll = () => { const [a, b] = [die(), die()]; return a === b ? [a, a, a, a] : [Math.max(a, b), Math.min(a, b)]; };

const w = Float64Array.from({ length: IN * HID }, () => (random() - 0.5) * 0.1);
const v = Float64Array.from({ length: HID + 1 }, () => (random() - 0.5) * 0.1);
const net = { w, v, hid: HID };

function game(rate, lambda) {
  let [me, op] = [L.start(), L.start()];
  const seen = [];
  if (random() < 0.5) roll();
  while (true) {
    let best = null;
    let top = -1;
    for (const play of L.plays(me, op, roll())) { const value = L.guess(net, play.me, play.op); if (value > top) { top = value; best = play; } }
    if (best) [me, op] = [best.me, best.op];
    seen.push([me, op]);
    if (me[0] === 15) break;
    [me, op] = [op, me];
  }
  let goal = 1;
  let next = 1;
  for (let i = seen.length - 1; i >= 0; i--) {
    const [a, b] = seen[i];
    const { value, hidden, inputs } = L.look(net, a, b);
    goal = i === seen.length - 1 ? 1 : (1 - lambda) * (1 - next) + lambda * (1 - goal);
    const err = (goal - value) * rate;
    for (let h = 0; h < HID; h++) {
      const back = err * v[h] * (1 - hidden[h] * hidden[h]);
      v[h] += err * hidden[h];
      for (let k = 0; k < inputs.length; k += 2) w[inputs[k] * HID + h] += back * inputs[k + 1];
    }
    v[HID] += err;
    next = value;
  }
  return seen.length;
}

/** How often it wins against the rules made by hand. */
function test(rounds) {
  let won = 0;
  for (let g = 0; g < rounds; g++) {
    let [me, op] = [L.start(), L.start()];
    for (let turn = g; ; turn++) {
      const play = L.think(me, op, roll(), { net: turn % 2 ? net : null });
      if (play) for (const s of play.steps) [me, op] = L.move(me, op, s.from, s.to);
      if (me[0] === 15) { won += turn % 2; break; }
      [me, op] = [op, me];
    }
  }
  return won / rounds;
}

const from = Date.now();
let games = 0;
let shown = 0;
for (;;) {
  const part = (Date.now() - from) / 60000 / minutes;
  if (part >= 1) break;
  for (let i = 0; i < 100; i++) game(0.03 * (1 - part) + 0.004, part < 0.5 ? 0.7 : 0.4);
  games += 100;
  if (part - shown > 0.05) { shown = part; console.log(`${Math.round(part * 100)}%: ${games} games, wins ${(test(200) * 100).toFixed(1)}%`); save(); }
}
save();
console.log(`${games} games, wins ${(test(1000) * 100).toFixed(1)}% against the rules made by hand`);

function save() {
  const bytes = (list) => { const top = Math.max(...list.map(Math.abs)); return [top.toFixed(5), Buffer.from(Int8Array.from(list, (x) => Math.round((x / top) * 127)).buffer).toString('base64')]; };
  fs.writeFileSync(path.join(dir, 'brain.js'), `/* What the computer learned from ${games} games against itself. Made by tools/backgammon.js, do not edit. */\n(function (root, brain) { if (typeof module === 'object' && module.exports) module.exports = brain; else root.Brain = brain; })(typeof self !== 'undefined' ? self : this, ${JSON.stringify([bytes([...w]), bytes([...v])]).replace(/"/g, "'").replace(/,'/g, ", '")});\n`);
}
