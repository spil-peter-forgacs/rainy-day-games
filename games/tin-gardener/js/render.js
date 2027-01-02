/* The garden, its flowers, and the clockwork gardener, all seen from above. */
(function (root) {
  'use strict';

  const P = (d, fill, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
  const C = (x, y, r, fill, more = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${more}/>`;
  const line = (d, colour, width) => `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const HEART = 'M0 15C-22 1-18-16-8-16Q-2-16 0-9Q2-16 8-16C18-16 22 1 0 15z';
  const STAR = 'M0-18L5.300-6.500 17.500-5.300 8.400 3 11 15.300 0 9-11 15.300-8.400 3-17.500-5.300-5.300-6.500z';
  const COLOUR = { '': ['#e9dfc6', '#cdbf9d'], r: ['#e2574c', '#b53c36'], b: ['#4a90d9', '#2b6cb0'] };
  const SIGN = { r: HEART, b: STAR };
  const PETALS = ['#ff86bf', '#ffd034', '#fff', '#c49bff', '#ff9d5c'];

  const stone = (x, y, kind, seed) => `<g class="stone" transform="translate(${x} ${y}) rotate(${(seed % 3 - 1) * 1.5})"><rect x="-46" y="-43" width="92" height="92" rx="19" fill="${COLOUR[kind][1]}"/><rect x="-46" y="-47" width="92" height="91" rx="19" fill="${COLOUR[kind][0]}"/>${kind ? P(SIGN[kind], '#fff', 'transform="scale(1.35)" opacity=".9"') : P(seed % 2 ? 'M-26-22q9-6 18-2' : 'M8 24q10 4 17-3', 'none', `stroke="${COLOUR[''][1]}" stroke-width="5" stroke-linecap="round"`)}</g>`;
  const hedge = (x, y, seed) => {
    const big = 40 + (seed * 7) % 9;
    return `<g class="hedge" transform="translate(${x} ${y}) rotate(${(seed * 67) % 360})">${C(0, 0, big + 5, '#3f7d3a')}${C(-20, 14, big * 0.6, '#4f9646')}${C(20, 10, big * 0.55, '#57a14c')}${C(2, -18, big * 0.6, '#5fac53')}${seed % 4 === 0 ? [[-18, 10], [16, -14], [14, 20]].map(([a, b]) => C(a, b, 5.500, ['#ffe3ef', '#fff3b0', '#fff'][seed % 3])).join('') : ''}</g>`;
  };
  const plant = (x, y, seed, wet = false) => {
    const colour = PETALS[seed % PETALS.length];
    return `<g class="plant${wet ? ' wet' : ''}" data-plant="${seed}"><g transform="translate(${x} ${y})">${C(0, 3, 20, '#5f3d25', 'opacity=".35"')}${C(0, 0, 19, '#a9683f')}${C(0, 0, 14, '#5b3a22')}<g class="dry">${line('M0 6Q-3-6 9-9', '#a98c4a', 5)}${C(11, -8, 6, '#b79a63')}</g><g class="bloom">${[0, 1, 2, 3, 4, 5].map((i) => `<ellipse cx="0" cy="-15" rx="9" ry="13" fill="${colour}" stroke="#12323b" stroke-opacity=".18" stroke-width="2" transform="rotate(${i * 60})"/>`).join('')}${C(0, 0, 9, colour === '#ffd034' ? '#b9742b' : '#ffc93c')}</g></g></g>`;
  };
  /** The robot looks up (north) in its own picture. */
  const ROBOT = `<g class="body">${P('M-33-20h13v46h-13zM20-20h13v46h-13z', '#2f4650')}${line('M-33-9h13M-33 3h13M-33 15h13M20-9h13M20 3h13M20 15h13', '#55717c', 3)}<g class="key">${P('M-4 28h8v12h-8z', '#b98a1f')}${C(-8, 43, 8, '#ffc93c')}${C(8, 43, 8, '#ffc93c')}${C(-8, 43, 3, '#8a6512')}${C(8, 43, 3, '#8a6512')}</g><rect x="-23" y="-27" width="46" height="57" rx="17" fill="#8fb4bd" stroke="#4b6d74" stroke-width="3"/>${line('M0-28V-40', '#4b6d74', 8)}${P('M-11-46h22l-4 9h-14z', '#d4564a')}${C(-10, -23, 7.500, '#fff', 'stroke="#12323b" stroke-width="2"')}${C(10, -23, 7.500, '#fff', 'stroke="#12323b" stroke-width="2"')}${C(-10, -26, 3.600, '#12323b')}${C(10, -26, 3.600, '#12323b')}${C(0, 7, 23, '#d8a63f')}${C(0, 6, 22, '#f2cc6b')}${C(0, 6, 13.500, '#c4473d')}${C(0, 5, 11.500, '#f7d985')}${line('M-16 11q3 9 10 12M16 1q-2-7-8-11', '#d8a63f', 2.500)}</g>`;

  const ICON = {
    F: '<path d="M12 20V5M6 10.500L12 4.500l6 6"/>',
    L: '<path d="M18 19.500V13a5 5 0 0 0-5-5H5.500M10 3.500L5.500 8l4.500 4.500"/>',
    R: '<path d="M6 19.500V13a5 5 0 0 1 5-5h7.500M14 3.500L18.500 8 14 12.500"/>',
    '@': '<path d="M5 12a7 7 0 1 1 2.200 5.100M4.500 20.500l2.400-3.600 3.900 1.700"/>',
  };
  const SIGNS = {
    r: `<svg viewBox="-24 -24 48 48" class="pic" aria-hidden="true"><rect x="-22" y="-22" width="44" height="44" rx="11" fill="#e2574c" stroke="#fff" stroke-width="2"/>${P(HEART, '#fff', 'transform="scale(.85)"')}</svg>`,
    b: `<svg viewBox="-24 -24 48 48" class="pic" aria-hidden="true"><rect x="-22" y="-22" width="44" height="44" rx="11" fill="#4a90d9" stroke="#fff" stroke-width="2"/>${P(STAR, '#fff', 'transform="scale(.85)"')}</svg>`,
    w: `<svg viewBox="-24 -24 48 48" class="pic" aria-hidden="true">${C(0, 0, 21, '#3f7d3a', 'stroke="#fff" stroke-width="2"')}${C(-8, 6, 10, '#57a14c')}${C(8, 4, 9, '#66b558')}${C(0, -8, 10, '#70c060')}</svg>`,
    o: `<svg viewBox="-24 -24 48 48" class="pic" aria-hidden="true"><rect x="-22" y="-22" width="44" height="44" rx="11" fill="#e9dfc6" stroke="#fff" stroke-width="2"/>${line('M0 13V-10M-9-3L0-12 9-3', '#5b3a22', 6)}</svg>`,
    '.': '<svg viewBox="-24 -24 48 48" class="pic" aria-hidden="true"><circle r="6" fill="currentColor"/><circle cx="-15" r="6" fill="currentColor"/><circle cx="15" r="6" fill="currentColor"/></svg>',
  };
  const command = (what) => (ICON[what] ? `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[what]}</svg>` : `<span class="${what}">${what}</span>`);

  function garden(level) {
    const at = (k) => k.split(',').map((v) => +v * 100 + 50);
    let html = '';
    for (let y = -4; y < level.high + 4; y++) for (let x = -5; x < level.wide + 5; x++) if (level.cells[`${x},${y}`] === undefined) html += hedge(x * 100 + 50, y * 100 + 50, Math.abs(x * 31 + y * 17 + 9));
    for (const [k, v] of Object.entries(level.cells)) html += stone(...at(k), v, Math.abs(at(k)[0] * 3 + at(k)[1]) / 50);
    level.flowers.forEach((k, i) => { const [x, y] = at(k); html += plant(x + 27, y - 27, i); });
    return `${html}<g id="splash"></g><g id="robot">${ROBOT}</g>`;
  }

  root.Draw = { garden, command, SIGNS, ROBOT, stone, hedge, plant, ICON, robotAt: (x, y, angle) => `translate(${x * 100 + 50}px, ${y * 100 + 50}px) rotate(${angle}deg)` };
})(window);
