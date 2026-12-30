/* The pictures on the tiles: [name, drawing in a 48 x 48 box]. All shapes differ, not only the colours. */
window.PICTURES = (function () {
  'use strict';
  const line = (d, color = '#12323b', width = 3) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const fill = (d, color) => `<path d="${d}" fill="${color}"/>`;
  const dot = (x, y, r, color) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;
  const oval = (x, y, a, b, color, turn = 0) => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${color}"${turn ? ` transform="rotate(${turn} ${x} ${y})"` : ''}/>`;
  const round = (n, r, draw) => Array.from({ length: n }, (_, i) => draw(24 + r * Math.sin((i * 2 * Math.PI) / n), 24 - r * Math.cos((i * 2 * Math.PI) / n), (i * 360) / n)).join('');
  const [RED, YELLOW, BLUE, AQUA, PURPLE, PINK] = ['#e23b3f', '#ffc021', '#2b5ce0', '#1fb8a6', '#8a3fd6', '#ff86bf'];
  const [INK, GREEN, DARK, SKY, BROWN, ORANGE, GREY] = ['#12323b', '#6fb35a', '#4b8f45', '#58b7e6', '#a0714a', '#f07f23', '#8d9aa0'];
  return [
    ['sun', round(8, 17, (x, y, a) => `<path d="M${x - 3.5} ${y + 4}L${x} ${y - 5}L${x + 3.5} ${y + 4}z" fill="${YELLOW}" transform="rotate(${a} ${x} ${y})"/>`) + dot(24, 24, 11, YELLOW)],
    ['cloud', dot(16, 27, 9, SKY) + dot(27, 21, 11, SKY) + dot(36, 29, 7.5, SKY) + fill('M14 36a9 9 0 0 1 2-17h20v17z', SKY)],
    ['drop', fill('M24 5C27 13 38 21 38 30A14 13 0 0 1 10 30C10 21 21 13 24 5z', BLUE) + oval(17, 29, 2.5, 5.5, '#fff', 24)],
    ['umbrella', line('M24 6v4M24 22v16a4 4 0 0 0 8 0') + fill('M5 25a19 17 0 0 1 38 0q-3-3-6.3 0-3-3-6.3 0Q24 21 17.6 25q-3-3-6.3 0-3-3-6.3 0z', RED)],
    ['boot', fill('M13 5h15v21q1 6 8 7 6 1.5 6 7v2H13z', YELLOW) + fill('M13 37h29v5H13zM11 4h19v6H11z', ORANGE)],
    ['duckling', fill('M4 22Q8 40 25 40 41 40 41 26 31 20 21 25 10 27 4 22z', YELLOW) + dot(31, 16, 10, YELLOW) + oval(42, 18, 5, 3, ORANGE) + dot(34, 14, 2, INK)],
    ['snail', fill('M3 40q0-5 6-5h26v-12q0-5 5-5t5 5v9q0 8-9 8z', PINK) + line('M38 18l-3-8M42 18l3-8', PINK) + dot(20, 25, 13, PURPLE) + line('M20 25a3 3 0 0 1 5 2 7 7 0 0 1-12 0 9 9 0 0 1 16-6', '#fff', 2.5)],
    ['frog', oval(24, 30, 18, 12, GREEN) + dot(14, 17, 7, GREEN) + dot(34, 17, 7, GREEN) + dot(14, 16, 4, '#fff') + dot(34, 16, 4, '#fff') + dot(14, 16, 2, INK) + dot(34, 16, 2, INK) + line('M14 31q10 7 20 0')],
    ['leaf', fill('M8 40C4 20 18 6 42 6 44 30 30 44 8 40z', DARK) + line('M6 43Q18 24 33 15M17 29l0-10M21 25l11 1', '#cfe8bd', 2.5)],
    ['flower', round(5, 11, (x, y) => dot(x, y, 8, PINK)) + dot(24, 24, 7, YELLOW)],
    ['mushroom', fill('M18 24h12l2 15q-8 5-16 0z', '#ead9bf') + fill('M4 26A20 19 0 0 1 44 26q-20 6-40 0z', RED) + dot(16, 18, 3.5, '#fff') + dot(28, 13, 3, '#fff') + dot(34, 21, 2.5, '#fff')],
    ['lightning', fill('M28 3L9 27h12l-4 18 22-26H26z', ORANGE)],
    ['moon', fill('M30 5a20 20 0 1 0 13 28A17 17 0 0 1 30 5z', BLUE)],
    ['star', fill('M24 4l5.9 12.8 14 1.7-10.4 9.6 2.8 13.900L24 35l-12.3 7 2.8-13.900L4.1 18.500l14-1.700z', PURPLE)],
    ['rainbow', line('M7 37a17 17 0 0 1 34 0', RED, 5) + line('M12.5 37a11.5 11.5 0 0 1 23 0', YELLOW, 5) + line('M18 37a6 6 0 0 1 12 0', BLUE, 5)],
    ['tea', fill('M7 20h27v10a11 11 0 0 1-11 11h-5A11 11 0 0 1 7 30z', AQUA) + line('M34 23h3a5 5 0 0 1 0 10h-4', AQUA, 4) + line('M15 14q-3-3 0-6M25 14q-3-3 0-6', GREY)],
    ['book', fill('M4 10q11-4 20 2 9-6 20-2v28q-11-4-20 2-9-6-20-2z', BLUE) + fill('M8 13q9-2 14 2v19q-6-3-14-1.500zM40 13q-9-2-14 2v19q6-3 14-1.500z', '#fff')],
    ['fish', fill('M4 24Q16 8 32 22l11-9q-3 11 0 22l-11-9Q16 40 4 24z', ORANGE) + dot(13, 22, 2.5, INK) + line('M21 17q4 7 0 14', '#fff', 2.5)],
    ['shell', fill('M24 42L5 22A19 17 0 0 1 43 22z', PINK) + line('M24 40V8M24 40L12 12M24 40L36 12', '#fff', 2.5) + fill('M17 38h14v5H17z', PINK)],
    ['acorn', fill('M11 20h26q0 16-13 23Q11 36 11 20z', '#c98b4e') + fill('M7 20a17 11 0 0 1 34 0q-17 5-34 0z', BROWN) + line('M24 9V4', BROWN)],
    ['cabbage', round(6, 12, (x, y) => dot(x, y, 9, DARK)) + dot(24, 24, 13, GREEN) + dot(24, 24, 7, '#a9d98c')],
    ['train', fill('M4 14h16v20H4zM20 20h20v14H20z', RED) + fill('M30 9h8v11h-8zM2 10h20v5H2z', INK) + fill('M8 18h8v7H8z', '#fff') + dot(12, 37, 5.5, INK) + dot(25, 37, 5.5, INK) + dot(37, 37, 5.5, INK)],
    ['apple', fill('M24 15q-7-5-13 0-7 8 0 20 5 9 13 6 8 3 13-6 7-12 0-20-6-5-13 0z', RED) + line('M24 15q0-7 4-10', BROWN) + fill('M27 10q5-7 12-4-3 7-12 4z', GREEN)],
    ['bell', fill('M8 36q5-4 5-14a11 11 0 0 1 22 0q0 10 5 14z', YELLOW) + dot(24, 39, 4.5, ORANGE) + line('M24 11V6', ORANGE)],
  ];
})();
