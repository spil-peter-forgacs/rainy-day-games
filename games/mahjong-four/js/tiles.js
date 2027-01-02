/* The faces of the tiles, 60 x 80. Small numbers in the corner help those who are new to them. */
(function (root) {
  'use strict';

  const [RED, GREEN, BLUE, INK] = ['#c8323c', '#2f8a4b', '#2b5fae', '#22333b'];
  const P = (d, fill, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
  const C = (x, y, r, fill, more = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${more}/>`;
  const line = (d, colour, width) => `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const word = (x, y, size, colour, text, more = '') => `<text x="${x}" y="${y}" font-size="${size}" font-weight="800" fill="${colour}" text-anchor="middle" ${more}>${text}</text>`;

  const SPOTS = { 1: [[30, 44]], 2: [[30, 28], [30, 60]], 3: [[15, 24], [30, 44], [45, 64]], 4: [[18, 28], [42, 28], [18, 60], [42, 60]], 5: [[16, 26], [44, 26], [30, 44], [16, 62], [44, 62]], 6: [[18, 24], [42, 24], [18, 44], [42, 44], [18, 64], [42, 64]], 7: [[14, 18], [30, 25], [46, 32], [18, 49], [42, 49], [18, 67], [42, 67]], 8: [[18, 17], [42, 17], [18, 35], [42, 35], [18, 53], [42, 53], [18, 71], [42, 71]], 9: [[13, 22], [30, 22], [47, 22], [13, 44], [30, 44], [47, 44], [13, 66], [30, 66], [47, 66]] };
  function circles(n) {
    const r = n === 1 ? 20 : n < 4 ? 11 : n < 7 ? 9.500 : 7.600;
    return SPOTS[n].map(([x, y], i) => { const colour = n === 1 ? RED : [BLUE, GREEN, RED][(n === 7 && i > 2 ? 2 : n === 9 ? Math.floor(i / 3) : i) % 3]; return C(x, y, r, colour) + C(x, y, r * 0.62, '#fffdf5') + C(x, y, r * 0.34, colour) + (n === 1 ? [0, 60, 120, 180, 240, 300].map((a) => C(30 + Math.cos(a * Math.PI / 180) * 16, 44 + Math.sin(a * Math.PI / 180) * 16, 2.200, '#fffdf5')).join('') : ''); }).join('');
  }
  const STICKS = { 2: [[30, 27], [30, 61]], 3: [[30, 27], [17, 61], [43, 61]], 4: [[18, 27], [42, 27], [18, 61], [42, 61]], 5: [[15, 27], [45, 27], [30, 44], [15, 61], [45, 61]], 6: [[14, 27], [30, 27], [46, 27], [14, 61], [30, 61], [46, 61]], 7: [[30, 18], [14, 42], [30, 42], [46, 42], [14, 66], [30, 66], [46, 66]], 8: [[14, 18], [30, 18], [46, 18], [20, 42], [40, 42], [14, 66], [30, 66], [46, 66]], 9: [[14, 18], [30, 18], [46, 18], [14, 42], [30, 42], [46, 42], [14, 66], [30, 66], [46, 66]] };
  function bamboo(n) {
    // The first bamboo is a bird, as it has always been.
    if (n === 1) return P('M14 62Q10 40 28 34 30 20 41 20 50 20 49 30L55 33 48 36Q48 56 30 60L24 70H19z', GREEN) + P('M16 58Q26 44 40 46 36 58 22 60z', '#7fc069') + C(42, 28, 3, '#fff') + C(42.600, 28, 1.600, INK) + P('M49 30L56 33 48 35z', RED) + line('M30 60v12M36 58v14', RED, 2.500);
    const h = n > 6 ? 9 : 13;
    return STICKS[n].map(([x, y], i) => { const colour = (n === 5 && i === 2) || (n === 7 && !i) || (n === 9 && i % 3 === 1) ? RED : GREEN; return line(`M${x} ${y - h}V${y + h}`, colour, 6.500) + line(`M${x - 4} ${y - h}h8M${x - 4} ${y}h8M${x - 4} ${y + h}h8`, colour, 2.400); }).join('');
  }
  const lantern = (n) => line('M30 12v6M30 62v5M25 67l-1 8M30 67v9M35 67l1 8', '#b98a1f', 2.500) + P('M19 18h22v5H19zM19 58h22v5H19z', '#b98a1f') + P('M20 23h20Q54 40 40 58H20Q6 40 20 23z', RED) + line('M24 24Q14 40 24 57M36 24Q46 40 36 57', '#a3262f', 1.800) + word(30, 50, 27, '#fff3c4', n);
  const wind = (n) => { const a = [90, 180, 270, 0][n]; return C(30, 44, 24, 'none', `stroke="${INK}" stroke-width="2.500"`) + `<g transform="rotate(${a} 30 44)">${P('M30 14L37 28H23z', RED)}</g>` + word(30, 54, 29, INK, 'ESWN'[n]); };
  function dragon(n) {
    if (n === 2) return line('M13 18H47V70H13z', BLUE, 4) + line('M19 24H41V64H19z', BLUE, 1.800);
    const colour = n ? GREEN : RED;
    return P('M14 52Q10 30 26 24L22 12 32 21 42 13 41 27Q52 34 50 48L56 52 50 57Q44 62 34 60L30 72 24 62Q16 60 14 52z', colour) + C(37, 36, 4, '#fff') + C(38, 36, 2, INK) + line('M36 52q7 1 12-3', '#fff', 2.500) + line('M18 42q5-3 8 1M17 51q5-3 8 1', '#fff', 2) + C(49, 46, 1.500, '#fff');
  }
  /** What stands on a tile of kind `k`. */
  function face(k) {
    const n = k % 9 + 1;
    const art = k < 9 ? circles(n) : k < 18 ? bamboo(n) : k < 27 ? lantern(n) : k < 31 ? wind(k - 27) : dragon(k - 31);
    return `<svg viewBox="0 0 60 84" aria-hidden="true">${art}${k < 18 ? word(8, 12, 12, '#8a979c', n) : ''}</svg>`;
  }
  const made = new Map();
  const tile = (k, cls = '') => { if (!made.has(k)) made.set(k, face(k)); return `<span class="tile ${cls}">${made.get(k)}</span>`; };
  root.Tiles = { tile, back: '<span class="tile back"></span>' };
})(window);
