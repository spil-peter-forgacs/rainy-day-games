/* The board and pieces of Chinese chess. The game itself runs in shared/duel.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const RED = '兵仕相馬炮車帥';
  const BLACK = '卒士象馬砲車將';
  // Little pictures in a box from -30 to 30.
  const PICTURES = [
    '',
    '<path d="M0-27L6-17V6H-6V-17z"/><path d="M-14 6H14V12H-14z"/><path d="M-4 12H4V24H-4z"/>',
    '<path d="M0-25Q12-18 22-19 23 12 0 26-23 12-22-19-12-18 0-25z"/><path class="cut" d="M0-13l4 8 9 1-7 6 2 9-8-4-8 4 2-9-7-6 9-1z"/>',
    '<path d="M-8-20Q-28-24-27-4-26 10-13 9-10 12-8 16-6 26 4 26 13 25 11 17L5 18Q2 18 3 12 6 8 8 6 24 12 27-4 28-24 8-20 0-25-8-20z"/><circle class="cut" cx="-5" cy="-6" r="2.800"/><circle class="cut" cx="7" cy="-6" r="2.800"/>',
    '<path d="M-20 24H18Q20 6 12-8 6-18-2-20L-6-27-10-18Q-18-12-25 2-27 9-20 10-14 8-8 5-10 13-20 24z"/><circle class="cut" cx="-9" cy="-7" r="2.800"/>',
    '<path d="M-27-3L16-23 23-9-20 9z"/><path d="M19-26l9 17-5 3-9-17z"/><circle cx="-4" cy="12" r="13"/><circle class="cut" cx="-4" cy="12" r="5"/>',
    '<path d="M-22-24H-12V-17H-5V-24H5V-17H12V-24H22V-9H15L17 14H-17L-15-9H-22z"/><path d="M-22 16H22V25H-22z"/>',
    '<path d="M-25 18L-28-14-13-3 0-24 13-3 28-14 25 18z"/><path d="M-25 20H25V26H-25z"/>',
  ];
  function piece(d, { signs }) {
    const kind = Math.abs(d);
    const side = d > 0 ? 'red' : 'black';
    const face = signs ? `<text y="19" text-anchor="middle">${(d > 0 ? RED : BLACK)[kind - 1]}</text>` : `<g>${PICTURES[kind]}</g>`;
    return `<svg viewBox="-50 -50 100 100" aria-hidden="true" class="disc ${side}"><circle class="shade" cy="4" r="44"/><circle class="wood" r="44"/><circle class="ring" r="37"/>${face}</svg>`;
  }

  /** The lines of the board, one unit is one point; the river has no lines. */
  function lines() {
    const p = [];
    for (let y = 0; y < 10; y++) p.push(`M0 ${y}H8`);
    for (let x = 0; x < 9; x++) p.push(x % 8 ? `M${x} 0V4M${x} 5V9` : `M${x} 0V9`);
    p.push('M3 0L5 2M5 0L3 2M3 7L5 9M5 7L3 9');
    const spots = [];
    for (const [x, y] of [[1, 2], [7, 2], [1, 7], [7, 7], ...[0, 2, 4, 6, 8].flatMap((k) => [[k, 3], [k, 6]])]) for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) if (x + u >= 0 && x + u < 9) spots.push(`M${x + u * 0.09} ${y + v * 0.24}V${y + v * 0.09}H${x + u * 0.24}`);
    const waves = [0.9, 2.7, 4.5, 6.3].map((x, i) => `<path class="wave" d="M${x} ${4.42 + (i % 2) * 0.16}q.2-.16 .4 0t.4 0 .4 0"/>`).join('');
    return `<svg id="lines" viewBox="-.5 -.5 9 10" aria-hidden="true"><rect class="river" x="-.5" y="4" width="9" height="1"/>${waves}<path d="${p.join('')}"/><path class="thin" d="${spots.join('')}"/></svg>`;
  }

  const FULL = [0, 5, 2, 2, 2, 2, 2, 1];
  window.createDuel({
    store: 'chinese-chess-v1',
    cols: 9, rows: 10, sides: ['Red', 'Black'],
    settings: { signs: false },
    lines: lines(),
    piece,
    taken: (before, after) => (before.b.filter(Boolean).length > after.b.filter(Boolean).length ? 1 : 0),
    /** What this side has taken. */
    beside: (p, who) => [6, 5, 4, 3, 2, 1].map((kind) => ({ d: -who * kind, n: FULL[kind] - p.b.filter((d) => d === -who * kind).length })).filter((e) => e.n),
    first: 'You are red and begin',
  });
})();
