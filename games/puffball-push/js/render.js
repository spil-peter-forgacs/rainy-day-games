/* The maze in the wood, the animals and the puffballs. One cell is 100 wide. */
(function (root) {
  'use strict';

  const L = root.Logic;
  const S = root.Scenery;
  const P = (d, fill, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
  const C = (x, y, r, fill, more = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${more}/>`;
  const E = (x, y, rx, ry, fill, more = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${more}/>`;
  const line = (d, colour, width) => `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round"/>`;
  const put = (cell, inner, more = '') => `<g transform="translate(${(cell % L.W) * 100 + 50} ${Math.floor(cell / L.W) * 100 + 50})" ${more}>${inner}</g>`;

  const STUMP = `${E(0, 34, 46, 16, '#2d4a2a', 'opacity=".3"')}${P('M-41-16V26Q-41 44 0 44T41 26V-16z', '#8a5a35')}${line('M-24 6v24M2 12v26M24 4v24', '#6d4526', 5)}${E(0, -16, 41, 23, '#d9a870')}${E(0, -16, 27, 14, 'none', 'stroke="#b07a45" stroke-width="4"')}${E(0, -16, 12, 6, 'none', 'stroke="#b07a45" stroke-width="4"')}`;
  const ROCK = `${E(0, 34, 46, 16, '#2d4a2a', 'opacity=".3"')}${P('M-43 24L-36-14-12-38 20-34 42-6 44 26 20 42-22 42z', '#8d979c')}${P('M-36-14L-12-38 20-34 30-8-4 2z', '#bac2c5')}${line('M-4 4l-4 34', '#78828a', 4)}`;
  const BUSH = (seed) => `${E(0, 34, 44, 13, '#2d4a2a', 'opacity=".28"')}${C(-18, 12, 25, '#4b9440')}${C(20, 12, 24, '#57a14c')}${C(0, -12, 27, '#6bb55b')}${C(-4, 20, 20, '#5fac53')}${[[-20, 4], [14, -14], [22, 20], [-4, 24]].map(([x, y], i) => ((seed + i) % 3 ? C(x, y, 5.500, seed % 2 ? '#e23b3f' : '#fff') : '')).join('')}`;
  /** A puffball: a white round mushroom. */
  const BALL = `${E(0, 30, 27, 8, '#2d4a2a', 'opacity=".28"')}<g class="roll">${C(0, 2, 30, '#fff6e4', 'class="cap" stroke="#cdb58c" stroke-width="3"')}${C(-12, -8, 5, '#dcc59a')}${C(8, -14, 4, '#dcc59a')}${C(13, 4, 5.500, '#dcc59a')}${C(-6, 12, 4.500, '#dcc59a')}</g>`;
  const CLOTH = '<svg class="cloth" viewBox="0 0 30 36" aria-hidden="true"><path d="M3 5L27 3 28 30 4 33z" fill="#fff" stroke="#3b7fc4" stroke-width="3" stroke-linejoin="round"/><path d="M8 10l14-1M9 27l14-2" fill="none" stroke="#3b7fc4" stroke-width="2"/></svg>';

  function ground(level, grid) {
    let html = '';
    for (let c = 0; c < L.W * L.H; c++) { const [x, y] = [c % L.W, Math.floor(c / L.W)]; html += `<rect x="${x * 100}" y="${y * 100}" width="100.500" height="100.500" fill="${(x + y) % 2 ? '#dcc892' : '#e5d3a1'}"/>`; if ((c * 7 + level.level) % 11 === 0) html += P('M0 0q-3-10-9-12M0 0q0-11 3-15M0 0q4-8 10-9', 'none', `transform="translate(${x * 100 + 70} ${y * 100 + 78})" stroke="#9db268" stroke-width="4" stroke-linecap="round"`); }
    return `<rect x="-14" y="-14" width="${L.W * 100 + 28}" height="${L.H * 100 + 28}" rx="26" fill="#9a6f45"/>${html}${grid.map((g, c) => (g === L.STONE ? put(c, (c * 5 + level.level) % 4 ? STUMP : ROCK) : '')).join('')}`;
  }
  const person = (p) => `<g class="who" data-who="${p.id}">${E(0, 36, 32, 10, p.id ? '#2d4a2a' : '#ffc93c', p.id ? 'opacity=".3"' : 'stroke="#12323b" stroke-width="3"')}<g class="in"><g class="face" transform="translate(0 40) scale(.92)">${S.thing(p.who)}</g></g></g>`;
  const portrait = (who) => `<svg viewBox="-62 -112 124 118" aria-hidden="true">${S.thing(who)}</svg>`;
  const cloud = (cells) => cells.map((c, i) => put(c, `<g class="puff" style="animation-delay:${(i ? 0.03 : 0)}s">${C(-20, 8, 30, '#e9dcf7')}${C(20, 10, 29, '#f6eefc')}${C(0, -14, 33, '#fbf6ff')}${C(6, 22, 22, '#dccbf0')}${C(-14, -20, 5, '#b79bd8')}${C(20, -6, 4, '#b79bd8')}${C(-4, 12, 4, '#b79bd8')}</g>`)).join('');

  root.Draw = { ground, person, portrait, cloud, put, BALL, BUSH, STUMP, CLOTH };
})(window);
