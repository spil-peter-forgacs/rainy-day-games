/* The attic, the mouse and the dust. One cell is 100 wide. */
(function (root) {
  'use strict';

  const S = root.Scenery;
  const P = (d, fill, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
  const C = (x, y, r, fill, more = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${more}/>`;
  const E = (x, y, rx, ry, fill, more = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${more}/>`;
  const line = (d, colour, width, more = '') => `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
  const INK = '#2a2230';

  /* ---------- Dust ---------- */

  /** A woolly ball: a circle with a ragged edge. */
  function wool(r, points, deep, seed) {
    let d = '';
    for (let i = 0; i < points * 2; i++) {
      const a = (i * Math.PI) / points;
      const q = i % 2 ? r * (1 - deep) : r * (1 + ((i * 7 + seed) % 5) * 0.03);
      d += `${i ? 'L' : 'M'}${(Math.cos(a) * q).toFixed(1)} ${(Math.sin(a) * q).toFixed(1)}`;
    }
    return `${d}z`;
  }
  const ball = (r, colour, light, seed, points = 15) => P(wool(r, points, 0.2, seed), colour, `stroke="${colour}" stroke-width="5" stroke-linejoin="round"`) + P(wool(r * 0.72, points, 0.2, seed + 2), light) ;
  const eye = (x, y, r = 8, look = 0) => C(x, y, r, '#fff') + C(x + look, y + 1, r * 0.5, INK);
  const shade = E(0, 34, 27, 7, '#2a1a10', 'opacity=".3"');
  const DUST = {
    roller: shade + ball(30, '#8b95a5', '#aab3c0', 1) + eye(-10, -4) + eye(10, -4) + line('M-7 11q7 6 14 0', INK, 3.500),
    hugger: shade + ball(28, '#6f9a5c', '#90b87b', 2) + line('M-24 4Q-40 0-38-16M24 4Q40 0 38-16', '#6f9a5c', 8) + eye(-9, -5, 7, -2) + eye(9, -5, 7, -2) + line('M-6 10h12', INK, 3.500),
    hunter: shade + ball(30, '#8a5fb0', '#a985ca', 3, 12) + eye(-11, -3) + eye(11, -3) + line('M-20-15l14 6M20-15l-14 6', INK, 4.500) + P('M-10 9h20l-4 8-3-5-3 5-3-5-3 5z', '#fff'),
    hopper: shade + P('M-20-22Q-34-62-20-64-6-62-8-26zM20-22Q34-62 20-64 6-62 8-26z', '#c98a5a') + P('M-17-26Q-24-54-18-56-12-54-12-28zM17-26Q24-54 18-56 12-54 12-28z', '#f0c6a4') + ball(28, '#c98a5a', '#e0aa7e', 4) + eye(-10, -4) + eye(10, -4) + P('M-4 6h8l-4 5z', '#e2627a') + line('M-6 15l6-3 6 3', INK, 3),
    shy: E(0, 34, 22, 6, '#2a1a10', 'opacity=".2"') + P('M-28 26Q-32-34 0-36 32-34 28 26l-10-8-9 9-9-9-9 9-9-9z', '#cfe3ee', 'opacity=".93"') + E(-10, -8, 6, 9, INK) + E(10, -8, 6, 9, INK) + C(-8, -11, 2, '#fff') + C(12, -11, 2, '#fff') + E(0, 10, 5, 6, INK) + C(-19, 4, 4, '#f4b6c6') + C(19, 4, 4, '#f4b6c6'),
    heap: E(0, 40, 38, 8, '#2a1a10', 'opacity=".3"') + ball(40, '#5d5468', '#7a7088', 5, 18) + eye(-14, -8, 10) + eye(14, -8, 10) + line('M-12 15q12-8 24 0', INK, 4) + line('M-26 20l-9 5M27 18l10 4M-4-36l-3-10', '#a79fb3', 4),
  };
  const dust = (k) => `<g class="dust" data-id="${k.id}"><g class="in">${DUST[k.kind]}</g></g>`;
  const mouse = () => `<g id="me"><g class="foam">${[0, 60, 120, 180, 240, 300].map((a) => C(Math.round(Math.cos(a * Math.PI / 180) * 38), Math.round(Math.sin(a * Math.PI / 180) * 30), 11, '#dff3fb', 'stroke="#8fd0ee" stroke-width="3" opacity=".85"')).join('')}</g>${E(0, 34, 30, 8, '#ffc93c', 'stroke="#2a2230" stroke-width="3"')}<g class="in"><g class="face" transform="translate(0 37) scale(.95)">${S.thing('mouse')}</g></g></g>`;
  const pipe = (d) => `<g transform="rotate(${[-90, 0, 90, 180][d]})">${line('M22 0H38', '#b5651d', 6)}<circle cx="45" cy="0" r="8" fill="none" stroke="#b5651d" stroke-width="5"/></g>`;
  const bubble = (big) => `<g>${C(0, 0, big ? 23 : 19, '#e8f7ff', 'fill-opacity=".55" stroke="#9bd6f2" stroke-width="4"')}${line('M-9-3a10 10 0 0 1 8-8', '#fff', 4)}${C(6, 7, 3, '#ffc6e4')}</g>`;
  const soap = '<g class="soap"><rect x="-26" y="-14" width="52" height="32" rx="12" fill="#ff9ec6" stroke="#d6336c" stroke-width="4"/><path d="M-12 2h24" stroke="#fff" stroke-width="5" stroke-linecap="round"/><circle cx="-22" cy="-20" r="8" fill="#dff3fb" stroke="#8fd0ee" stroke-width="3"/><circle cx="18" cy="-24" r="6" fill="#dff3fb" stroke="#8fd0ee" stroke-width="3"/></g>';
  const HEART = '<svg class="heart" viewBox="-30 -30 60 60"><path d="M0 25C-38 0-30-26-13-26Q-3-26 0-15 3-26 13-26C30-26 38 0 0 25z" fill="#d6336c"/></svg>';

  /* ---------- The attic ---------- */

  function floor(m) {
    const [W, H] = [m.w * 100, m.h * 100];
    let html = `<rect x="0" y="0" width="${W}" height="${H}" fill="#d9b98a"/>`;
    for (let y = 0; y < m.h * 2; y++) { html += `<rect x="0" y="${y * 50}" width="${W}" height="50" fill="${y % 2 ? '#d3b181' : '#dcbe91'}"/><path d="M0 ${y * 50}H${W}" stroke="#b99768" stroke-width="2"/>`; for (let x = (y * 137) % 260; x < W; x += 260) html += `<path d="M${x} ${y * 50}v50" stroke="#b99768" stroke-width="2"/>${C(x + 8, y * 50 + 14, 2.500, '#a5814f')}${C(x + 8, y * 50 + 36, 2.500, '#a5814f')}`; }
    // Boards stand between the cells.
    let walls = '';
    for (let c = 0; c < m.w * m.h; c++) {
      const [x, y] = [(c % m.w) * 100, Math.floor(c / m.w) * 100];
      if (x + 100 < W && !(m.open[c] & 2)) walls += `M${x + 100} ${y}v100`;
      if (y + 100 < H && !(m.open[c] & 4)) walls += `M${x} ${y + 100}h100`;
    }
    const all = `${walls}M0 0H${W}V${H}H0z`;
    html += `<path d="${all}" transform="translate(0 7)" fill="none" stroke="#3a2415" stroke-opacity=".35" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>` + line(all, '#6b4630', 16) + line(all, '#96683f', 7, 'transform="translate(0 -3)"');
    return html;
  }

  root.Draw = { floor, dust, mouse, pipe, bubble, soap, HEART, DUST };
})(window);
