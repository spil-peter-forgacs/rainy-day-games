/* Draws the village of the menu: node tools/village.js */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const S = require('../shared/landscape.js');
const { ART, canopy, mole } = require('../shared/village.js');

const { P, L, C, E, R, G, rng, range, thing, mix } = S;
const LIGHT = { ...S.SKIES.day, lit: true, tree: ['#4c9a4a', '#3d8743', '#6bb253'] };

const tower = P('M-46 0l8-190h76l8 190z', '#e9dcc0') + P('M14 0h32l-8-190H8z', 'rgba(60,30,40,.1)')
  + range(9).map((i) => R(-36 + ((i * 29) % 62), -18 - i * 19, 15, 7, '#cdbb95', 2)).join('')
  + P('M-56-186L0-290 56-186z', '#8a4a9e') + P('M0-290L56-186H30z', '#6d3880') + C(0, -216, 15, '#fff') + C(0, -216, 11, '#ffd86b') + R(-54, -194, 108, 10, '#6d3880', 4)
  + [[-1, -140], [1, -100], [-1, -62]].map(([d, y]) => P(`M${d * 15 - 10} ${y}v-14q0-10 10-10t10 10v14z`, '#ffd86b') + L(`M${d * 15} ${y - 24}v24`, '#fff', 2.5)).join('')
  + P('M-15 0v-32q0-15 15-15t15 15v32z', '#8a5a33') + C(8, -18, 2.4, '#ffd86b') + L('M0-290v-26', '#5d4630', 4) + P('M0-316l30 9-30 10z', '#e23b3f');
const tent = range(8).map((i) => P(`M${-96 + i * 24} -84L${-104 + i * 26} 0h26L${-72 + i * 24}-84z`, i % 2 ? '#fff' : '#e23b3f')).join('') + P('M-26 0Q-22-60 0-78 22-60 26 0z', '#5a2430')
  + range(8).map((i) => P(`M0-190Q${-52 + i * 13}-130 ${-108 + i * 27}-86h27Q${-39 + i * 13}-130 0-190z`, i % 2 ? '#2b7fc0' : '#ffd034')).join('')
  + range(8).map((i) => P(`M${-108 + i * 27}-88h27q-2 20-13.5 20T${-108 + i * 27}-88z`, i % 2 ? '#ffd034' : '#2b7fc0')).join('') + L('M0-190v-28', '#5d4630', 4) + P('M0-218l34 10-34 11z', '#d6336c');
const teahouse = R(-92, -92, 184, 92, '#fdf1da') + P('M92 0v-92H60v92z', 'rgba(60,30,40,.08)') + P('M-112-88Q-70-150 0-156T112-88z', '#4f8f77') + P('M-112-88Q0-104 112-88l-6 9Q0-96-106-79z', '#356b57')
  + [-1, 1].map((d) => R(d * 52 - 22, -66, 44, 40, '#fff', 3) + R(d * 52 - 18, -62, 36, 32, '#ffd86b', 2) + L(`M${d * 52}-62v32M${d * 52 - 18}-46h36`, '#fff', 3)).join('')
  + P('M-17 0v-44q0-16 17-16t17 16v44z', '#a9572f') + C(9, -24, 2.6, '#ffd86b') + range(7).map((i) => P(`M${-28 + i * 8}-66h8v12q-4 7-8 0z`, i % 2 ? '#fff' : '#e2627a')).join('')
  + C(0, -116, 16, '#fff4dc') + P('M0-126q-12 8-12 16 0 6 6 6 4 0 6-4 2 4 6 4 6 0 6-6 0-8-12-16zM-4-98h8l-4-8z', '#12323b');
const pond = E(6, -6, 196, 52, '#b99a6a') + E(6, -10, 186, 47, '#6fb9dc') + E(-32, -22, 110, 18, '#9ad2ea') + E(-118, 2, 20, 8, '#4f9a4a') + E(62, -30, 20, 8, '#4f9a4a') + E(92, 10, 20, 8, '#4f9a4a') + G(92, 10, 0.8, S.flowerHead(0, -4, 11, '#ffd3e4'));
const shade = (x, y, size) => E(x, y, size, size * 0.17, 'rgba(20,50,40,.2)');

function draw(name, art, build) {
  const { width: w, height: h, side } = art;
  const [x0, x1] = [-side, w + side];
  const r = rng(11);
  let o = '';
  let things = [];
  const put = (x, y, z, svg, flip = false, size = 42) => things.push({ y, svg: (size ? shade(x, y, size * z) : '') + G(x, y, z, svg, 0, flip) });
  const flush = () => { o += things.sort((a, b) => a.y - b.y).map((t) => t.svg).join(''); things = []; };
  const hill = (k, points) => { // a soft line through points from the left end to the right end
    let d = `M${x0} ${points[0]}`;
    const step = (x1 - x0) / (points.length - 1);
    points.slice(1).forEach((y, i) => { const x = x0 + step * i; d += `C${x + step / 2} ${points[i]} ${x + step / 2} ${y} ${x + step} ${y}`; });
    o += P(`${d}V${h}H${x0}z`, k);
  };
  const forest = (y, count, size) => { for (let i = 0; i < count; i++) o += G(x0 + r() * (x1 - x0), y(r()), size * (0.8 + r() * 0.5), S.tree(r, { ...LIGHT, tree: ['#6d9f97', '#5d9189', '#78aaa0'] }, 0)); };
  const steps = (list) => { o += list.map(([x, y, z]) => E(x, y + 3 * z, 20 * z, 8 * z, 'rgba(20,60,40,.22)') + E(x, y, 20 * z, 8 * z, '#efe2bd')).join(''); };
  const meadow = (y, count) => { // flowers in front
    const colours = ['#ff86bf', '#ffffff', '#ffd034', '#8a3fd6', '#e23b3f'];
    for (let i = 0; i < count; i++) { const c = colours[Math.floor(r() * 5)]; const x = x0 + r() * (x1 - x0); if (Math.abs(x - art.land[0]) > 95 || r() < 0.2) put(x, y + r() * (h - y), 1 + r() * 0.6, S.stalk(c, c === '#ffd034' ? '#c9722a' : '#ffd034'), r() < 0.5, 0); }
    for (let i = 0; i < count * 0.7; i++) put(x0 + r() * (x1 - x0), y + r() * (h - y), 1 + r() * 0.6, S.tuft('#4e8655'), false, 0);
  };
  const beside = (list) => { // trees, bushes and houses on the meadows left and right of the core
    for (const [y, count, size] of list) for (const at of [-1, 1]) for (let i = 0; i < count; i++) {
      const x = at < 0 ? -30 - (i + r() * 0.7) * (side / count) : w + 30 + (i + r() * 0.7) * (side / count);
      const kind = r();
      put(x, y + r() * 40, size * (0.85 + r() * 0.3), kind < 0.16 ? S.house(r, LIGHT) : kind < 0.36 ? S.bush(r, LIGHT) : S.tree(r, LIGHT));
    }
    flush();
  };
  build({ put, flush, hill, forest, steps, meadow, beside, r });
  const defs = ['a9d27c', '97c96f', '85be62', '74b156', '63a34c'].map((c, i) => S.gradient(`h${i}`, [[0, mix(`#${c}`, '#ffffff', 0.18)], [0.35, `#${c}`], [1, mix(`#${c}`, '#1d5a3a', 0.22)]])).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0} 0 ${x1 - x0} ${h}" width="${x1 - x0}" height="${h}"><defs>${defs}</defs>${o}</svg>\n`;
  fs.writeFileSync(path.join(__dirname, '..', art.file), svg.replace(/(\d\.\d\d)\d+/g, '$1'));
  console.log(name, Math.round(svg.length / 1024), 'KB');
}
const g = (i) => `url(#h${i})`;

draw('tall', ART.tall, ({ put, flush, hill, forest, steps, meadow, beside, r }) => {
  const p = ART.tall.places;
  hill('#93b6c4', [640, 700, 610, 690, 590, 660, 560, 640]);
  hill('#7fa9a4', [720, 690, 740, 690, 735, 700, 730, 690]);
  forest((k) => 716 + k * 34, 46, 0.42);
  hill(g(0), [860, 790, 850, 815, 800, 830, 790, 850]);
  beside([[880, 6, 0.75]]);
  put(120, 850, 0.9, S.house(rng(5), LIGHT)); put(214, 846, 0.74, S.house(rng(9), LIGHT)); put(44, 856, 0.8, S.tree(r, LIGHT, 1)); put(292, 848, 0.7, S.tree(r, LIGHT, 2));
  put(...p.logic.slice(0, 2), 1.12, tower, false, 60); put(664, 872, 0.62, thing('owl')); put(478, 880, 0.66, thing('book')); put(446, 868, 0.8, S.tree(r, LIGHT, 0)); put(720, 876, 0.86, S.tree(r, LIGHT, 1)); put(392, 884, 0.62, S.bush(r, LIGHT));
  flush();
  hill(g(1), [1040, 960, 1010, 965, 1030, 1000, 960, 1030]);
  beside([[1050, 5, 0.95]]);
  put(p.puzzle[0], p.puzzle[1], 1, pond, false, 0); put(232, 1129, 0.86, thing('duck')); put(150, 1142, 0.44, thing('duck'), false, 20); put(330, 1130, 0.4, thing('duck'), true, 20);
  put(96, 1046, 1.18, S.house(rng(21), LIGHT, '#d9763f', '#fdf1da')); put(196, 1042, 0.8, S.tree(r, LIGHT, 1)); put(440, 1132, 0.72, thing('frog')); put(30, 1070, 0.9, S.bush(r, LIGHT));
  put(p.balls[0], p.balls[1], 1.12, tent, false, 112); put(708, 1222, 0.74, thing('ball')); put(470, 1226, 0.8, thing('drum')); put(744, 1150, 0.95, S.tree(r, LIGHT, 2)); put(424, 1190, 0.6, thing('balloon'), false, 0);
  flush();
  hill(g(3), [1300, 1360, 1300, 1290, 1370, 1330, 1370, 1310]);
  beside([[1370, 5, 1.1]]);
  put(p.cards[0], p.cards[1], 1.14, teahouse, false, 104); put(352, 1450, 0.82, thing('teapot')); put(48, 1452, 0.86, S.tree(r, LIGHT, 1)); put(428, 1430, 0.8, S.bush(r, LIGHT));
  flush();
  hill(g(4), [1590, 1560, 1600, 1575, 1590, 1560, 1590, 1570]);
  steps([[470, 930, 0.7], [432, 956, 0.75], [392, 980, 0.8], [420, 1012, 0.85], [452, 1044, 0.9], [492, 1070, 0.92], [440, 1262, 1], [424, 1300, 1], [392, 1336, 1.05], [400, 1376, 1.1], [446, 1470, 1.2], [482, 1510, 1.25], [530, 1550, 1.3]]);
  meadow(1585, 80); put(690, 1660, 1, thing('hedgehog')); put(120, 1660, 0.95, thing('snail'));
  flush();
});

draw('wide', ART.wide, ({ put, flush, hill, forest, steps, meadow, beside, r }) => {
  const p = ART.wide.places;
  hill('#93b6c4', [270, 200, 260, 180, 250, 170, 230, 200]);
  hill('#7fa9a4', [290, 260, 300, 262, 290, 255, 285, 270]);
  forest((k) => 282 + k * 26, 60, 0.42);
  hill(g(0), [380, 340, 372, 330, 360, 350, 335, 380]);
  beside([[400, 6, 0.75]]);
  put(150, 420, 0.95, S.house(rng(5), LIGHT)); put(262, 412, 0.8, S.house(rng(9), LIGHT)); put(60, 426, 0.9, S.tree(r, LIGHT, 1)); put(336, 420, 0.8, S.tree(r, LIGHT, 2));
  put(p.logic[0], p.logic[1], 1.12, tower, false, 60); put(624, 430, 0.62, thing('owl')); put(436, 436, 0.66, thing('book')); put(404, 424, 0.85, S.tree(r, LIGHT, 0)); put(690, 420, 0.8, S.bush(r, LIGHT));
  put(800, 424, 0.95, S.house(rng(21), LIGHT, '#d9763f', '#fdf1da')); put(890, 416, 0.85, S.tree(r, LIGHT, 1)); put(1010, 420, 0.9, S.tree(r, LIGHT, 2)); put(1430, 440, 0.95, S.tree(r, LIGHT, 1));
  flush();
  hill(g(1), [520, 480, 500, 470, 500, 480, 500, 510]);
  beside([[530, 5, 0.95]]);
  put(p.puzzle[0], p.puzzle[1], 1.05, pond, false, 0); put(p.puzzle[0] - 6, p.puzzle[1] + 1, 0.9, thing('duck')); put(p.puzzle[0] - 92, p.puzzle[1] + 14, 0.46, thing('duck'), false, 20); put(p.puzzle[0] + 96, p.puzzle[1] + 2, 0.42, thing('duck'), true, 20); put(1050, 590, 0.72, thing('frog'));
  put(p.balls[0], p.balls[1], 1.2, tent, false, 112); put(1372, 580, 0.8, thing('ball')); put(1100, 520, 0.62, thing('balloon'), false, 0); put(1440, 566, 0.85, thing('drum'));
  put(p.cards[0], p.cards[1], 1.2, teahouse, false, 104); put(410, 618, 0.86, thing('teapot')); put(60, 622, 0.95, S.tree(r, LIGHT, 1)); put(500, 606, 0.8, S.bush(r, LIGHT));
  flush();
  hill(g(4), [730, 700, 740, 715, 735, 712, 730, 720]);
  steps([[610, 500, 0.8], [634, 530, 0.9], [606, 562, 1], [574, 596, 1.05], [590, 634, 1.1], [622, 670, 1.2], [656, 708, 1.25], [684, 746, 1.3]]);
  meadow(745, 80); put(1000, 800, 1, thing('hedgehog')); put(420, 806, 0.95, thing('snail'));
  flush();
});

fs.writeFileSync(path.join(__dirname, '..', 'shared/mole.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-200 -122 380 412" width="380" height="412">${E(-62, 266, 78, 13, 'rgba(20,50,40,.25)') + mole(S) + canopy(S)}</svg>\n`);
