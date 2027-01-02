/* The land, the track and the train, seen from above. One cell is 100 wide. */
(function (root) {
  'use strict';

  const L = root.Logic;
  const P = (d, fill, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
  const C = (x, y, r, fill, more = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${more}/>`;
  const line = (d, colour, width, more = '') => `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}" ${more}/>`;

  /* ---------- Track ---------- */

  const WOOD = '#8a5a35';
  const STEEL = '#5b6a72';
  const bed = (d) => line(d, '#d9cba6', 50);
  const STRAIGHT = bed('M50 0V100') + line('M50 5V100', WOOD, 46, 'stroke-dasharray="8 12"') + line('M36 0V100M64 0V100', STEEL, 6) + line('M35 0V100M63 0V100', '#c3ccd1', 2);
  const CURVE = bed('M50 0A50 50 0 0 0 100 50') + line('M50 0A50 50 0 0 0 100 50', WOOD, 46, 'stroke-dasharray="7 12.600" stroke-dashoffset="-4"') + line('M36 0A64 64 0 0 0 100 64M64 0A36 36 0 0 0 100 36', STEEL, 6) + line('M35 0A65 65 0 0 0 100 65M63 0A37 37 0 0 0 100 37', '#c3ccd1', 2);
  const turned = (inner, a) => (a ? `<g transform="rotate(${a} 50 50)">${inner}</g>` : inner);
  const PIECE = { 5: STRAIGHT, 10: turned(STRAIGHT, 90), 3: CURVE, 6: turned(CURVE, 90), 12: turned(CURVE, 180), 9: turned(CURVE, 270), 15: STRAIGHT + turned(STRAIGHT, 90) };
  const NAME = { 5: 'straight, up and down', 10: 'straight, left and right', 3: 'curve, up and right', 6: 'curve, right and down', 12: 'curve, down and left', 9: 'curve, left and up', 15: 'crossing' };
  const icon = (piece) => `<svg viewBox="0 0 100 100" aria-hidden="true">${PIECE[piece]}</svg>`;

  /* ---------- People of the land ---------- */

  const eyes = (y, d = 9) => C(-d, y, 3.800, '#12323b') + C(d, y, 3.800, '#12323b');
  const FACES = [
    C(0, 0, 25, '#ffd034') + eyes(-5) + `<ellipse cx="0" cy="6" rx="11" ry="6.500" fill="#f07f23"/>` + P('M-4-24q4-9 8 0z', '#f0a90c'),
    C(-17, -19, 11, '#b4bac5') + C(17, -19, 11, '#b4bac5') + C(-17, -19, 6, '#f3b6c6') + C(17, -19, 6, '#f3b6c6') + C(0, 2, 23, '#c6ccd6') + eyes(-3) + C(0, 9, 4.500, '#e46a8b'),
    C(-12, -19, 10, '#6fbf4e') + C(12, -19, 10, '#6fbf4e') + `<ellipse cx="0" cy="2" rx="26" ry="21" fill="#7dce59"/>` + C(-12, -20, 6, '#fff') + C(12, -20, 6, '#fff') + C(-12, -20, 3.300, '#12323b') + C(12, -20, 3.300, '#12323b') + line('M-12 7Q0 17 12 7', '#3c7d3a', 3.500, 'stroke-linecap="round"'),
    P('M-23-6L-20-31-3-20zM23-6L20-31 3-20z', '#e88b3a') + C(0, 1, 23, '#f2a052') + eyes(-4) + P('M-4 5h8l-4 5z', '#b04a3a') + line('M-25 5h-9M-25 11l-8 3M25 5h9M25 11l8 3', '#fff', 2.400),
  ];
  const sitting = (i) => `<g class="waits" data-stop="${i}">${C(0, 6, 31, '#12323b', 'opacity=".16"')}<circle r="33" fill="#fffdf5" stroke="#d6336c" stroke-width="5"/>${FACES[i % FACES.length]}</g>`;

  const rock = (at, seed) => [
    `${C(50, 54, 40, '#2c7d8d', 'opacity=".25"')}${P('M50 12C80 10 92 34 88 56S70 90 46 88 8 74 11 48 26 13 50 12z', '#58b7e6')}${line('M28 42q8-7 16 0t16 0M40 63q8-7 16 0t16 0', '#dff3fb', 4, 'stroke-linecap="round"')}`,
    `${C(50, 56, 40, '#2d5a2c', 'opacity=".25"')}${C(50, 50, 40, '#3f8a3c')}${C(38, 40, 22, '#57a14c')}${C(64, 56, 20, '#4f9646')}${C(56, 34, 14, '#6bb55b')}${seed % 2 ? C(34, 60, 6, '#e23b3f') + C(62, 40, 6, '#e23b3f') + C(56, 70, 6, '#e23b3f') : ''}`,
    `${P('M12 78L26 34 52 18 82 36 90 76 52 90z', '#8d979c')}${P('M26 34L52 18 82 36 56 48z', '#b9c1c4')}${P('M12 78L26 34 56 48 52 90z', '#a1abaf')}`,
  ][seed % 3];
  const hole = () => `${C(50, 56, 42, '#5b3a22', 'opacity=".25"')}${C(50, 50, 43, '#a9774a')}${C(50, 50, 33, '#8a5a35')}${C(50, 50, 27, '#2b1c12')}${C(50, 58, 15, '#6d5a55')}${C(44, 54, 2.800, '#fff')}${C(56, 54, 2.800, '#fff')}${C(50, 61, 5, '#f3a0b0')}`;
  /** A tunnel in a hill outside the board; `d` is the direction away from the board. */
  const tunnel = (level, at, d, home) => `<g transform="translate(${(at % level.w) * 100 + 50 + L.DIRS[d][0] * 100} ${Math.floor(at / level.w) * 100 + 50 + L.DIRS[d][1] * 100}) rotate(${d * 90})">${P('M-62 52C-62-20-34-52 0-52S62-20 62 52z', '#6d9f4f')}${P('M-46 52C-46-4-26-32 0-32S46-4 46 52z', home ? '#d6336c' : '#7c8a91')}${P('M-33 52C-33 8-18-14 0-14S33 8 33 52z', '#22170f')}</g>`;

  /* ---------- Train ---------- */

  const wheels = '<path d="M-31-26h7v52h-7zM24-26h7v52h-7z" fill="#2f4650"/>';
  const LOCO = `${wheels}<rect x="-26" y="-44" width="52" height="84" rx="13" fill="#d4383f"/><rect x="-19" y="-38" width="38" height="44" rx="12" fill="#e9565c"/><rect x="-28" y="8" width="56" height="34" rx="8" fill="#a8272f"/><rect x="-20" y="14" width="40" height="22" rx="5" fill="#ffd9a0"/>${C(0, -22, 12, '#12323b')}${C(0, -22, 7, '#55717c')}${C(-15, -42, 5, '#ffe27a')}${C(15, -42, 5, '#ffe27a')}`;
  const WAGON = `${wheels}<path d="M0-44V-36" stroke="#12323b" stroke-width="7"/><rect x="-27" y="-37" width="54" height="74" rx="11" fill="#2b6fb8"/><rect x="-20" y="-30" width="40" height="60" rx="8" fill="#8fc1ee"/>`;

  function board(level) {
    let html = '';
    for (let at = 0; at < level.w * level.h; at++) { const [x, y] = [at % level.w, Math.floor(at / level.w)]; html += `<rect class="cell${(x + y) % 2 ? ' odd' : ''}" x="${x * 100 + 1}" y="${y * 100 + 1}" width="98" height="98" rx="12"/>`; }
    const put = (at, inner) => `<g transform="translate(${(at % level.w) * 100} ${Math.floor(at / level.w) * 100})">${inner}</g>`;
    level.rocks.forEach((at, i) => { html += put(at, rock(at, at + i + level.seed)); });
    html += '<g id="track"></g><g id="ghost"></g>';
    level.stops.forEach((at, i) => { html += put(at, `<g transform="translate(50 50)">${sitting(i)}</g>`); });
    html += `<g id="train">${[2, 1, 0].map((i) => `<g class="car" data-car="${i}">${i ? `${WAGON}<g class="seats"></g>` : LOCO}</g>`).join('')}</g><g id="smoke"></g>`;
    level.holes.forEach((at) => { html += put(at, hole()); });
    html += tunnel(level, level.start.at, L.back(level.start.d), false) + tunnel(level, level.end.at, level.end.d, true);
    return `${html}<rect id="mark" width="92" height="92" rx="14" visibility="hidden"/><rect id="cursor" width="92" height="92" rx="14" visibility="hidden"/><g id="clock"></g>`;
  }
  const track = (level, s, fresh) => Object.entries(s.laid).map(([at, piece]) => `<g transform="translate(${(at % level.w) * 100} ${Math.floor(at / level.w) * 100})"><g class="piece${+at === fresh ? ' fresh' : ''}"${level.laid[at] !== undefined ? ' opacity=".94" style="filter:sepia(.55)"' : ''}>${PIECE[piece]}</g></g>`).join('');

  /** Where something is that has gone `t` cells along the way: { x, y, a }. */
  function along(level, way, t) {
    const n = Math.max(0, Math.min(way.length - 1, Math.floor(t)));
    const { at, d } = way[n];
    const out = way[n].out < 0 ? d : way[n].out;
    const f = t - n;
    const [cx, cy] = [(at % level.w) * 100 + 50, Math.floor(at / level.w) * 100 + 50];
    const [ix, iy] = L.DIRS[d];
    const [ox, oy] = L.DIRS[out];
    if (f < 0 || f > 1 || out === d) return f > 1 ? { x: cx + ox * 50 + ox * 100 * (f - 1), y: cy + oy * 50 + oy * 100 * (f - 1), a: out * 90 } : { x: cx + ix * 100 * (f - 0.5), y: cy + iy * 100 * (f - 0.5), a: d * 90 };
    // A quarter of a circle round the corner between the two sides.
    const [kx, ky] = [cx - ix * 50 + ox * 50, cy - iy * 50 + oy * 50];
    const w = f * Math.PI / 2;
    const right = (out - d + 4) % 4 === 1;
    return { x: kx - ox * 50 * Math.cos(w) + ix * 50 * Math.sin(w), y: ky - oy * 50 * Math.cos(w) + iy * 50 * Math.sin(w), a: d * 90 + (right ? 90 : -90) * f };
  }

  root.Draw = { board, track, along, icon, PIECE, NAME, FACES, LOCO, WAGON, rock, hole, sitting, tunnel };
})(window);
