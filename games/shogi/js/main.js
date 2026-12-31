/* The board and pieces of Shogi. The game itself runs in shared/duel.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const SIGNS = ['', '歩', '香', '桂', '銀', '金', '角', '飛', '玉', 'と', '杏', '圭', '全', '', '馬', '龍'];
  const PICTURES = {
    1: '<circle cy="-9" r="8"/><path d="M-6-3H6L10 15H-10z"/>',
    2: '<path d="M0-20L7-8H3V16H-3V-8H-7z"/>',
    3: '<path d="M-13 15H12Q13 3 8-6 4-13-1-14L-4-19-7-13Q-12-9-16 0-17 5-13 6-9 5-5 3-7 9-13 15z"/>',
    4: '<path d="M7-17A17 17 0 1 0 7 15 13.500 13.500 0 0 1 7-17z"/>',
    5: '<circle r="9.500"/><path d="M0-19l4 6h-8zM0 19l4-6h-8zM-19 0l6-4v8zM19 0l-6-4v8zM-13.500-13.500l7 1.500-5.500 5.500zM13.500-13.500l-7 1.500 5.500 5.500zM-13.500 13.500l7-1.500-5.500-5.500zM13.500 13.500l-7-1.500 5.500-5.500z"/>',
    6: '<path d="M0-20q3 3 2 6 9 6 7 15-2 6-6 8H-3Q-7 7-9 1-11-8-2-14-3-17 0-20zM-11 11H11V17H-11z"/>',
    7: '<path d="M-14-18H-8V-13H-3V-18H3V-13H8V-18H14V-7H10L11 9H-11L-10-7H-14zM-14 11H14V17H-14z"/>',
    8: '<path d="M-16 11L-18-10-8-3 0-17 8-3 18-10 16 11zM-16 13H16V18H-16z"/>',
  };
  /** Small marks round the edge: a dot for one step, a line for as far as one likes. */
  function ways(kind) {
    const at = (u, v) => [u * 28, v * 30 + 2];
    const out = L.STEPS[kind].map(([u, v]) => { const [x, y] = Math.abs(v) === 2 ? [u * 13, -32] : at(u, v); return `<circle cx="${x}" cy="${y}" r="4.200"/>`; });
    for (const [u, v] of L.LINES[kind]) { const [x, y] = at(u, v); const k = u && v ? 0.7 : 1; out.push(`<path class="far" d="M${x - u * 4 * k} ${y - v * 4 * k}L${x + u * 5 * k} ${y + v * 5 * k}"/>`); }
    return `<g class="ways">${out.join('')}</g>`;
  }
  function piece(d, { signs, ways: show }) {
    const kind = Math.abs(d);
    const up = kind > 8;
    const face = signs ? `<text y="19" text-anchor="middle">${SIGNS[kind]}</text>` : `<g transform="translate(0 4) scale(${show ? 1.12 : 1.35})">${PICTURES[up ? kind - 8 : kind]}</g>`;
    return `<svg viewBox="-42 -47 84 94" aria-hidden="true" class="tile ${d > 0 ? 'first' : 'second'}${up ? ' up' : ''}"><path class="shade" d="M0-41L29-31 39 45H-39L-29-31z"/><path class="wood" d="M0-45L29-35 39 41H-39L-29-35z"/>${show && !signs ? ways(kind) : ''}${face}</svg>`;
  }

  const lines = `<svg id="lines" viewBox="0 0 9 9" aria-hidden="true"><rect class="zone" width="9" height="3"/><rect class="zone" y="6" width="9" height="3"/><path d="${Array.from({ length: 10 }, (_, i) => `M0 ${i}H9M${i} 0V9`).join('')}"/>${[[3, 3], [6, 3], [3, 6], [6, 6]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".08"/>`).join('')}</svg>`;

  window.createDuel({
    store: 'shogi-v1',
    cols: 9, rows: 9, sides: ['Light', 'Dark'],
    settings: { signs: false, ways: true },
    lines,
    piece,
    taken: (before, after) => (before.b.filter(Boolean).length > after.b.filter(Boolean).length ? 1 : 0),
    beside: (p, who) => [7, 6, 5, 4, 3, 2, 1].map((kind) => ({ d: who * kind, n: p.hands[who > 0 ? 0 : 1][kind], from: L.HAND + (who > 0 ? 0 : 20) + kind })).filter((e) => e.n),
    /** Asks whether a piece shall be promoted. */
    choose(p, found, move) {
      const d = p.b[L.from(found[0])];
      const { settings } = JSON.parse(localStorage.getItem('shogi-v1') || '{}');
      $('choices').replaceChildren(...found.slice().sort((a, b) => L.promo(b) - L.promo(a)).map((m) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.innerHTML = `${piece(d + (L.promo(m) ? 8 * Math.sign(d) : 0), { signs: false, ways: true, ...settings })}${L.promo(m) ? 'Promote' : 'Keep'}`;
        button.addEventListener('click', () => { $('promote').close(); move(m); });
        return button;
      }));
      $('promote').showModal();
    },
    first: 'You begin, from below',
  });
  function $(id) { return document.getElementById(id); }
})();
