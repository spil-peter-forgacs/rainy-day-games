/*
 * Looks for the gardens of Tin Gardener: node tools/gardens.js
 * It grows gardens from random starts and keeps those that have no shorter program than the one they grew from.
 * Prints the list PICKS for games/tin-gardener/js/logic.js.
 */
const L = require('../games/tin-gardener/js/logic.js');

const PLAN = [1, 2, 0, 3, 1, 4, 2, 3, 5, 1, 4, 3, 6, 5, 2, 4, 7, 3, 5, 6, 0, 7, 4, 5, 8, 6, 3, 7, 5, 9, 6, 8, 4, 7, 5, 6, 9, 8, 7, 5, 6, 9, 7, 8, 5, 6, 7, 9, 8, 6, 9];
const need = PLAN.reduce((m, k) => { m[k] = (m[k] || 0) + 1; return m; }, {});
const found = {};
for (const k of Object.keys(need).map(Number)) {
  const list = [];
  const seen = new Set();
  const until = Date.now() + 75000;
  for (let seed = 1; list.length < need[k] * 2 && Date.now() < until; seed++) {
    const level = L.grow(seed, L.KINDS[k]);
    if (!L.good(level) || level.high < 3 || level.wide < 3 || seen.has(JSON.stringify(level.program))) continue;
    L.dress(level, k);
    const n = L.size(level.program);
    if (L.solve(level, n - 1, 400000)) continue;
    seen.add(JSON.stringify(level.program));
    list.push([k, seed, n, L.byHand(level), L.solve.gaveUp]);
  }
  list.sort((a, b) => a[2] - b[2] || a[3] - b[3]);
  found[k] = list;
  process.stderr.write(`${k}: ${list.length} of ${need[k]}, ${list.map((l) => `${l[2]}/${l[3]}${l[4] ? '?' : ''}`).join(' ')}\n`);
}
const turn = {};
process.stdout.write(`${JSON.stringify(PLAN.map((k) => { const at = turn[k] = (turn[k] || 0) + 1; const l = found[k][Math.round((at - 1) * (found[k].length - 1) / Math.max(1, need[k] - 1))]; return l ? l.slice(0, 2) : null; }).filter(Boolean))}\n`);
