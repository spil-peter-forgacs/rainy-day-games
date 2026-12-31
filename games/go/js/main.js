/* The board and stones of Go. The game itself runs in shared/duel.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const last = L.SIZE - 1;
  const lines = `<svg id="lines" viewBox="-.5 -.5 ${L.SIZE} ${L.SIZE}" aria-hidden="true"><path d="${Array.from({ length: L.SIZE }, (_, i) => `M0 ${i}H${last}M${i} 0V${last}`).join('')}"/>${[[2, 2], [6, 2], [4, 4], [2, 6], [6, 6]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".09"/>`).join('')}<g id="land"></g></svg>`;
  const piece = (d) => `<svg viewBox="-50 -50 100 100" aria-hidden="true" class="stone ${d > 0 ? 'black' : 'white'}"><circle class="shade" cx="1" cy="4" r="46"/><circle class="body" r="46"/><path class="shine" d="M-30-12A32 32 0 0 1-6-32"/></svg>`;

  const pass = document.getElementById('pass');
  let duel = null;
  duel = window.createDuel({
    store: 'go-v1',
    cols: L.SIZE, rows: L.SIZE, sides: ['Black', 'White'],
    slide: false, turns: false, wait: 4200,
    settings: {},
    lines,
    piece,
    taken: (before, after) => after.taken[0] + after.taken[1] - before.taken[0] - before.taken[1],
    beside: (p, who) => { const n = p.taken[who > 0 ? 0 : 1]; return n ? [{ d: -who, n }] : []; },
    extra: (p, who, end) => (end ? `${who > 0 ? end.black : end.white} points` : ''),
    say: (p, mine) => (mine && p.passes === 1 ? 'Passed. Pass too, and all is counted' : ''),
    first: 'You are black. Tap a crossing',
    /** At the end: whose the land is, and which stones are lost. */
    show(p, end) {
      pass.disabled = !!end;
      document.getElementById('land').innerHTML = end ? end.land.map((v, s) => (v && (!p.b[s] || end.dead.includes(s)) ? `<rect x="${(s % L.SIZE) - 0.16}" y="${Math.floor(s / L.SIZE) - 0.16}" width=".32" height=".32" rx=".06" class="${v > 0 ? 'b' : 'w'}"/>` : '')).join('') : '';
      const dead = new Set(end ? end.dead : []);
      document.querySelectorAll('#places button').forEach((el, s) => el.classList.toggle('dead', dead.has(s)));
      document.getElementById('board').classList.toggle('counted', !!end);
    },
  });
  pass.addEventListener('click', () => { if (duel.mine()) duel.play(L.PASS); });
  document.addEventListener('keydown', (e) => { if (e.key.toLowerCase() === 'p' && !document.querySelector('dialog[open]') && duel.mine()) duel.play(L.PASS); });
})();
