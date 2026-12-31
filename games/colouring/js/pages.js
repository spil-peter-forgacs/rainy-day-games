/* The pages to colour, 600 x 780. A page is a list of parts { svg }; parts keep a line between them even when
   they have the same colour, inside a part equal colours that touch are one area. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../../../shared/landscape.js'), require('../../../shared/village.js'));
  else root.PAGES = factory(root.Scenery, root.Village);
})(typeof self !== 'undefined' ? self : this, function (S, V) {
  'use strict';

  const { P, L, C, E, R, G, rng, range, round, thing, flowerHead } = S;
  const [W, H] = [600, 780];
  const DAY = { ...S.SKIES.day, lit: false };
  const INK = '#12323b';
  const FINE = 3.2; // width of lines inside a drawing

  /* ---------- Building blocks; each gives a list of parts ---------- */

  const put = (name, x, y, z, turn = 0, flip = false) => [G(x, y, z, thing(name), turn, flip)];
  const sky = (color = '#bfe6f7') => [R(0, 0, W, H, color)];
  const hill = (y, color, bend = 40, more = 0) => [P(`M-20 ${y}C${W * 0.25} ${y - bend} ${W * 0.6} ${y + bend} ${W + 20} ${y - bend * 0.4 + more}V${H + 20}H-20z`, color)];
  const sun = (x, y, r) => [round(12, (a) => P(`M${x + Math.cos(a - 0.13) * r * 1.18} ${y + Math.sin(a - 0.13) * r * 1.18}L${x + Math.cos(a) * r * 1.62} ${y + Math.sin(a) * r * 1.62}L${x + Math.cos(a + 0.13) * r * 1.18} ${y + Math.sin(a + 0.13) * r * 1.18}z`, '#ffb52e')), C(x, y, r, '#ffd034')];
  const cloud = (x, y, z) => [G(x, y, z, S.cloud('#ffffff'))];
  const flower = (x, y, r, color, heart = '#ffd034') => [L(`M${x} ${y}q${-r * 0.3} ${-r} 0 ${-r * 2.4}`, '#4c9a4a', 9), E(x + r * 0.62, y - r * 0.8, r * 0.56, r * 0.24, '#57ad55', -28), ...bloom(x, y - r * 2.6, r, color, heart)];
  const bloom = (x, y, r, color, heart = '#ffd034', petals = 6) => [round(petals, (a) => C(x + Math.cos(a) * r * 0.68, y + Math.sin(a) * r * 0.68, r * 0.46, color)), C(x, y, r * 0.42, heart)];
  const house = (x, y, z, roof, wall, seed = 3) => [G(x, y, z, S.house(rng(seed), DAY, roof, wall))];
  const tree = (x, y, z, kind) => [G(x, y, z, S.tree(rng(4), DAY, kind))];
  const waves = (y, color, step = 75) => [P(`M-10 ${y}${range(Math.ceil(W / step) + 1).map(() => `q${step / 4} -20 ${step / 2} 0t${step / 2} 0`).join('')}V${H + 10}H-10z`, color)];
  const weed = (x, y, h, color) => [P(`M${x - 11} ${y}q-20 ${-h * 0.25} 0 ${-h * 0.5}t8 ${-h * 0.5}q26 ${h * 0.25} 12 ${h * 0.5}t8 ${h * 0.5}z`, color)];
  const star = (x, y, r, color = '#ffe169') => [P(`M${range(10).map((i) => { const a = (i * Math.PI) / 5 - Math.PI / 2; const q = i % 2 ? r * 0.45 : r; return `${(x + Math.cos(a) * q).toFixed(1)} ${(y + Math.sin(a) * q).toFixed(1)}`; }).join('L')}z`, color)];
  const leaf = (x, y, z, turn, color = '#e08a2e') => [G(x, y, z, P('M0 0C-34-22-30-64 0-92 30-64 34-22 0 0z', color) + L('M0 6V-70M0-26l-15-13M0-26l15-13M0-46l-12-11M0-46l12-11', INK, 2.5), turn)];

  /** A round pattern: rings of shapes, the same all the way round. */
  function mandala(seed) {
    const random = rng(seed * 97 + 5);
    const [x, y] = [W / 2, H / 2];
    const n = [8, 10, 12, 16][Math.floor(random() * 4)];
    const colours = ['#ff8a3c', '#4a8fe8', '#e8558f', '#3aa76d', '#8f5fe0', '#ffd034', '#1fa5b5', '#e2504a', '#9bd36a', '#f7a8c9'].map((c) => [random(), c]).sort((a, b) => a[0] - b[0]).map((e) => e[1]);
    const parts = [R(0, 0, W, H, '#f3ead2')];
    for (const [cx, cy, s] of [[0, 0, 1], [W, 0, -1], [0, H, 1], [W, H, -1]]) parts.push(C(cx, cy, 150, colours[7]), C(cx, cy, 112, colours[8]), ...range(5).map((i) => { const a = (cy ? -1 : 1) * (i * Math.PI) / 8; return C(cx + s * Math.cos(a) * 131, cy + Math.sin(a) * 131, 12, colours[9]); }), C(cx, cy, 62, colours[5]));
    parts.push(C(x, y, 292, colours[0]), C(x, y, 278, '#fff7e2'));
    const spin = (r, inner, half = false) => { for (let i = 0; i < n; i++) parts.push(...inner(i).map((svg) => `<g transform="translate(${x} ${y}) rotate(${((i + (half ? 0.5 : 0)) * 360) / n}) translate(0 ${-r})">${svg}</g>`)); };
    let r = 278;
    let k = 1;
    while (r > 62) {
      const deep = 38 + random() * 34;
      const mid = r - deep / 2;
      const wide = (Math.PI * mid) / n; // half of what one has round the ring
      const [a, b, c] = [colours[k % 10], colours[(k + 3) % 10], colours[(k + 6) % 10]];
      const kind = Math.floor(random() * 6);
      if (kind === 0) spin(mid, () => [E(0, 0, wide * 0.92, deep / 2, a), E(0, 0, wide * 0.5, deep * 0.28, b)]);
      else if (kind === 1) spin(mid, () => [P(`M0 ${-deep / 2}L${wide * 0.94} 0L0 ${deep / 2}L${-wide * 0.94} 0z`, a), C(0, 0, Math.min(wide, deep) * 0.24, b)]);
      else if (kind === 2) spin(mid, () => [P(`M${-wide} ${deep / 2}Q${-wide} ${-deep * 0.7} 0 ${-deep / 2}Q${wide} ${-deep * 0.7} ${wide} ${deep / 2}z`, a), P(`M${-wide * 0.5} ${deep / 2}Q${-wide * 0.5} ${-deep * 0.24} 0 ${-deep * 0.2}Q${wide * 0.5} ${-deep * 0.24} ${wide * 0.5} ${deep / 2}z`, b)]);
      else if (kind === 3) spin(mid, (i) => [P(`M0 ${-deep / 2}C${wide} ${-deep * 0.1} ${wide * 0.8} ${deep / 2} 0 ${deep / 2}C${-wide * 0.8} ${deep / 2} ${-wide} ${-deep * 0.1} 0 ${-deep / 2}z`, i % 2 ? a : b), C(0, deep * 0.16, Math.min(wide, deep) * 0.2, c)]);
      else if (kind === 4) { parts.push(C(x, y, r - 3, a), C(x, y, r - deep + 3, '#fff7e2')); spin(mid, () => [C(0, 0, Math.min(wide * 0.72, deep * 0.32), b)]); } else { spin(mid, () => [P(`M0 ${-deep / 2}L${wide * 0.9} ${deep / 2}H${-wide * 0.9}z`, a)]); spin(mid, () => [P(`M0 ${deep / 2}L${wide * 0.56} ${-deep * 0.42}H${-wide * 0.56}z`, b)], true); }
      r -= deep + 4;
      k += 2;
      if (random() < 0.4 && r > 80) { parts.push(C(x, y, r, colours[(k + 1) % 10]), C(x, y, r - 10, '#fff7e2')); r -= 12; }
    }
    parts.push(...bloom(x, y, r - 4, colours[2], colours[5], 8));
    return parts;
  }

  /* ---------- The pages ---------- */

  const PAGES = [
    ['Snail', () => [...sky(), ...sun(500, 110, 48), ...cloud(130, 130, 1.3), ...cloud(330, 210, 0.9), ...hill(520, '#a9d27c'), ...hill(620, '#7cb657', -30), ...flower(75, 560, 40, '#ff86bf'), ...put('snail', 300, 680, 4), ...put('mushroom', 80, 765, 1.5), ...put('ladybird', 480, 750, 1.2)]],
    ['Duck pond', () => [...sky(), ...sun(100, 110, 46), ...cloud(420, 130, 1.5), ...hill(360, '#a9d27c'), ...tree(500, 370, 1.7, 1), ...house(130, 370, 1.5, '#d9763f', '#fdf1da'), E(300, 600, 330, 190, '#6fb9dc'), ...put('duck', 330, 600, 2.7), ...put('duck', 120, 640, 1.2), ...put('duck', 480, 710, 1.2, 0, true), E(90, 735, 52, 20, '#4f9a4a'), ...bloom(90, 722, 24, '#ffd3e4')]],
    ['Under the umbrella', () => [...sky('#a3cbdc'), ...cloud(120, 110, 1.6), ...cloud(470, 90, 1.7), ...range(9).map((i) => G([60, 150, 260, 380, 500, 555, 45, 300, 440][i], [230, 320, 200, 190, 240, 380, 420, 90, 330][i], 0.42, P('M0-46C7-30 37-8 37 13A37 33 0 0 1-37 13C-37-8-7-30 0-46z', '#2b5ce0'))), ...hill(640, '#8cc463'), E(470, 715, 100, 28, '#6fb9dc'), G(320, 370, 1.15, V.mole(S)), G(320, 370, 1.15, V.canopy(S)), ...flower(90, 745, 36, '#ffd034', '#c9722a')]],
    ['Cat at the window', () => [...sky('#f3dcc0'), R(90, 60, 420, 470, '#a9713f'), R(115, 85, 370, 420, '#bfe6f7'), ...sun(400, 170, 38), P('M115 400Q200 330 300 390T485 380V505H115z', '#8cc463'), R(291, 85, 18, 420, '#a9713f'), P('M60 40H200Q190 330 70 520z', '#e2627a'), P('M540 40H400Q410 330 530 520z', '#e2627a'), R(40, 25, 520, 24, '#7d4f2b', 10), R(60, 515, 480, 40, '#c58d56', 6), R(0, 600, 600, 180, '#d9a771'), ...put('cat', 300, 740, 3.6), ...put('pot', 480, 517, 1.4), ...put('ball', 90, 745, 1.1)]],
    ['Owl at night', () => [...sky('#3a4d8c'), C(460, 130, 70, '#ffe9a8'), ...star(90, 90, 30), ...star(230, 60, 20), ...star(320, 190, 24), ...star(550, 290, 22), ...star(60, 260, 20), ...hill(700, '#4a7478'), P('M-10 560Q300 500 610 580V630Q300 560-10 620z', '#8a5a33'), P('M90 560Q60 480 20 440 80 460 120 545z', '#8a5a33'), ...leaf(40, 450, 0.8, -30, '#4f9a4a'), ...leaf(120, 540, 0.9, 20, '#4f9a4a'), ...leaf(520, 560, 0.9, 25, '#4f9a4a'), ...leaf(570, 620, 0.8, 130, '#4f9a4a'), ...put('owl', 320, 575, 3.8)]],
    ['Frogs', () => [...sky('#8fd0c0'), ...sun(490, 110, 44), P('M-10 300H610V790H-10z', '#6fb9dc'), ...range(5).map((i) => R(30 + i * 28, 170 - (i % 2) * 40, 9, 230 + (i % 2) * 40, '#57ad55', 4)), ...range(5).map((i) => R(24 + i * 28, 150 - (i % 2) * 40, 21, 70, '#8a5a33', 10)), E(320, 600, 230, 70, '#4f9a4a'), ...put('frog', 320, 600, 3.6), E(490, 400, 90, 28, '#4f9a4a'), ...put('frog', 490, 400, 1.3), E(100, 730, 90, 30, '#4f9a4a'), ...bloom(100, 705, 40, '#ffd3e4'), ...put('bee', 230, 200, 1)]],
    ['Butterfly', () => [...sky(), ...cloud(120, 100, 1.2), ...cloud(500, 160, 1.2), ...hill(560, '#a9d27c'), ...put('butterfly', 300, 480, 3.7), ...flower(80, 760, 50, '#ff86bf'), ...flower(210, 740, 42, '#8a3fd6'), ...flower(390, 750, 46, '#e23b3f'), ...flower(520, 760, 50, '#ffd034', '#c9722a')]],
    ['Birthday', () => [...sky('#fbe3ec'), ...put('balloon', 90, 300, 2, -6), ...put('balloon', 220, 220, 1.7, 5), ...put('balloon', 500, 310, 2, 6), R(-10, 640, 620, 150, '#d9a771'), ...put('cake', 300, 655, 3.4), ...put('present', 100, 750, 1.8), ...put('present', 500, 755, 1.9), P('M0 30Q150 110 300 40T600 40V20H0z', '#ffd034'), ...range(9).map((i) => P(`M${20 + i * 66} ${[55, 72, 78, 72, 58, 52, 58, 64, 60][i]}h44l-22 50z`, ['#e23b3f', '#4a8fe8', '#3aa76d'][i % 3]))]],
    ['Boat on the sea', () => [...sky(), ...sun(110, 120, 50), ...cloud(420, 110, 1.5), ...cloud(260, 210, 0.9), ...put('bird', 500, 260, 0.9, 0, true), ...waves(520, '#7cc4e8'), ...put('boat', 310, 600, 4.2), ...waves(590, '#4a9ccc', 100), ...waves(670, '#2f7fb5', 120), ...put('fish', 140, 760, 1)]],
    ['Under the sea', () => [...sky('#7cc9e0'), ...range(8).map((i) => C([80, 110, 70, 500, 530, 330, 350, 480][i], [200, 150, 110, 330, 280, 90, 50, 380][i], [16, 11, 8, 15, 10, 12, 8, 7][i], '#d5f0fa')), ...hill(690, '#ecd9a0', 25), ...weed(70, 720, 300, '#3aa76d'), ...weed(130, 740, 200, '#57ad55'), ...weed(540, 730, 330, '#3aa76d'), ...put('fish', 320, 330, 2.7), ...put('fish', 170, 470, 1.4, 0, true), ...put('fish', 470, 520, 1.6), ...put('anchor', 330, 750, 1.7, 14), ...star(210, 730, 40, '#ff8a3c')]],
    ['Tea time', () => [...sky('#f6e3c8'), ...range(6).map((i) => R(i * 110 - 10, 0, 50, 480, '#efd2ac')), E(300, 640, 330, 170, '#e2627a'), E(300, 630, 290, 140, '#fff4e6'), ...put('teapot', 240, 620, 2.8), ...put('cup', 480, 650, 1.6), ...put('cake', 130, 730, 1.3), ...put('spoon', 390, 740, 1, 70), ...flower(440, 330, 40, '#8a3fd6')]],
    ['Autumn hedgehog', () => [...sky('#f7e2bd'), ...hill(480, '#d9a441'), ...tree(110, 500, 2.4, 0), ...hill(610, '#b98a3a', -24), ...put('hedgehog', 300, 700, 3.3), ...put('mushroom', 520, 730, 1.7), ...put('pumpkin', 90, 750, 1.3), ...leaf(300, 210, 1, 30), ...leaf(450, 300, 1.1, -40, '#c8503c'), ...leaf(530, 170, 1, 100, '#e6b422'), ...leaf(250, 360, 0.9, -70, '#c8503c'), ...put('acorn', 420, 765, 0.8, 20)]],
    ['Little treasure', () => [...sky('#d9cdee'), ...star(80, 90, 34), ...star(500, 80, 40), ...star(300, 60, 26), R(-10, 600, 620, 190, '#b58a5a'), ...put('crown', 300, 390, 3), R(90, 430, 420, 260, '#a9713f', 16), R(90, 430, 420, 60, '#c58d56', 14), R(150, 430, 34, 260, '#e6a817'), R(416, 430, 34, 260, '#e6a817'), R(262, 470, 76, 90, '#e6a817', 12), C(300, 505, 14, INK), ...put('gem', 90, 750, 1.4), ...put('ring', 510, 755, 1.3), ...put('gem', 420, 765, 0.9), ...put('key', 260, 760, 1.4)]],
    ['Music', () => [...sky('#fce9b8'), C(300, 380, 270, '#f7c66b'), C(300, 380, 215, '#fce9b8'), ...hill(660, '#8f5fe0', 20), ...put('guitar', 300, 620, 4.6, 8), ...put('drum', 120, 740, 2), ...put('bell', 500, 730, 1.9), ...star(80, 100, 38, '#e8558f'), ...star(520, 110, 38, '#4a8fe8'), ...star(90, 330, 24, '#3aa76d'), ...star(530, 350, 24, '#e8558f')]],
    ['Fruit', () => [...sky('#dff0c8'), R(-10, 560, 620, 230, '#d9a771'), R(-10, 560, 620, 26, '#b9824f'), ...put('apple', 200, 430, 2.2, -8), ...put('pear', 330, 400, 2.3), ...put('apple', 430, 440, 2, 10), P('M90 420H510Q500 660 300 660T90 420z', '#4a8fe8'), P('M80 400H520V440H80z', '#ffffff'), ...range(6).map((i) => C(150 + i * 60, 520 + Math.sin((i * Math.PI) / 5) * 40, 20, '#ffd034')), ...put('cherry', 110, 745, 1.4), ...put('carrot', 500, 750, 1.5, 60), ...bloom(80, 110, 50, '#ff86bf'), ...bloom(520, 130, 56, '#8a3fd6')]],
    ['Flowers', () => [...sky('#e8f4f8'), R(-10, 640, 620, 150, '#c9a06d'), ...flower(300, 500, 82, '#ff86bf'), ...flower(160, 480, 60, '#ffd034', '#c9722a'), ...flower(450, 480, 62, '#8a3fd6'), ...flower(225, 520, 50, '#e23b3f'), ...flower(385, 530, 52, '#4a8fe8'), P('M190 480H410L385 700H215z', '#e2627a'), P('M205 540H395L389 600H211z', '#fff4e6'), ...range(4).map((i) => C(232 + i * 45, 570, 15, '#3aa76d')), ...put('ladybird', 500, 745, 1.2), ...put('butterfly', 90, 250, 1.1, -14)]],
    ['Busy bees', () => [...sky(), ...sun(90, 100, 44), ...hill(600, '#a9d27c'), ...put('bee', 230, 290, 2.4, -8), ...put('bee', 480, 200, 1.5, 0, true), ...put('bee', 470, 400, 1.2, 10, true), ...flower(130, 750, 66, '#ff86bf'), ...flower(310, 760, 76, '#ffd034', '#c9722a'), ...flower(490, 750, 66, '#8a3fd6')]],
    ['Windy day', () => [...sky(), ...cloud(130, 110, 1.5), ...cloud(480, 90, 1.2), ...put('kite', 420, 380, 2.8, 14), ...put('kite', 150, 330, 1.7, -18), ...hill(560, '#a9d27c'), ...house(480, 590, 1.6, '#2f7fae', '#fff4dc'), ...tree(330, 590, 1.6, 2), ...hill(650, '#7cb657', -30), ...put('mole', 150, 740, 2.1), ...flower(540, 760, 38, '#ff86bf')]],
    ['Village street', () => [...sky(), ...sun(520, 90, 40), ...cloud(170, 100, 1.3), ...hill(430, '#a9d27c'), ...tree(60, 470, 2.1, 0), ...house(210, 480, 2.3, '#c8503c', '#fdf1da'), ...house(440, 490, 2.5, '#2f7fae', '#ffe9c4', 9), P('M-10 560Q300 500 610 570V680Q300 610-10 680z', '#e8d3a2'), ...hill(690, '#7cb657', 20), ...put('hat', 90, 640, 1), ...put('cat', 400, 640, 1.5), ...flower(120, 765, 34, '#ffd034', '#c9722a'), ...flower(520, 765, 38, '#ff86bf')]],
    ['Lighthouse', () => [...sky('#f9d9b0'), ...sun(120, 330, 54), ...cloud(450, 110, 1.4), ...waves(470, '#7cc4e8'), P('M250 620Q280 480 430 470 600 480 610 640V680H240z', '#a9a08c'), G(440, 510, 2.7, S.lighthouse(DAY)), ...waves(610, '#4a9ccc', 100), ...put('boat', 130, 650, 1.5), ...waves(690, '#2f7fb5', 120)]],
    ['Windmill', () => [...sky(), ...cloud(120, 120, 1.4), ...cloud(500, 220, 1), ...hill(560, '#a9d27c'), G(300, 590, 3.7, S.windmill(DAY)), ...hill(630, '#7cb657', -26), ...flower(80, 765, 46, '#e23b3f'), ...flower(190, 750, 40, '#ffd034', '#c9722a'), ...flower(430, 755, 42, '#e23b3f'), ...flower(530, 765, 46, '#ff86bf')]],
    ['Garden shed', () => [...sky('#d9ecd0'), ...hill(420, '#a9d27c'), R(0, 620, 600, 170, '#8a5f3c'), R(0, 560, 600, 60, '#7cb657'), ...put('can', 180, 600, 2.7), ...put('pot', 440, 600, 2.4), ...put('boot', 90, 745, 1.5), ...put('glove', 220, 750, 1.3, 12), ...put('carrot', 360, 750, 1.4), ...put('carrot', 440, 755, 1.3), ...put('basket', 535, 755, 1.3), ...sun(520, 100, 42), ...put('bird', 120, 280, 1.4)]],
    ['Winter evening', () => [...sky('#8fa6cf'), ...star(100, 80, 26), ...star(520, 120, 28), ...star(300, 60, 20), ...hill(470, '#f4f8fb'), ...tree(90, 500, 2.4, 1), ...tree(530, 510, 2.2, 1), ...house(310, 510, 2.4, '#c8503c', '#fdf1da'), ...hill(610, '#dfeaf3', -20), ...put('lantern', 110, 740, 1.8), ...put('sock', 300, 740, 1.5), ...put('glove', 420, 740, 1.5), ...put('hat', 530, 740, 1.2)]],
    ['Mouse in the kitchen', () => [...sky('#fdeccb'), ...range(5).map((i) => R(i * 125, 0, 60, 90, '#f3cf98')), R(-10, 300, 620, 34, '#a9713f'), ...put('cup', 90, 302, 1.6), ...put('teapot', 270, 302, 1.6), ...put('pot', 490, 302, 1.5), R(-10, 620, 620, 170, '#c9a06d'), ...put('mouse', 280, 690, 3.6), ...put('candle', 520, 700, 1.9), ...put('spoon', 110, 750, 1.1, 60)]],
  ].map(([name, build]) => ({ name, build })).concat(range(12).map((i) => ({ name: `Pattern ${i + 1}`, build: () => mandala(i + 1) })));

  /**
   * The page as svg text in which every area has a colour of its own, far from all others, so that it can be
   * recognized again pixel by pixel. `areas[i]` = { color, ink } tells what the i-th of these colours stands for.
   */
  function coded({ build }) {
    const areas = [];
    const codes = new Map();
    const code = (i) => `#${[i % 7, Math.floor(i / 7) % 7, Math.floor(i / 49) % 7].map((v) => (v * 42).toString(16).padStart(2, '0')).join('')}`;
    const svg = build().map((part, p) => part
      .replace(/<\w+[^>]*(rgba\(|opacity)[^>]*\/>/g, '') // shine and shade are not for colouring
      .replace(/<path ([^>]*)fill="none" stroke="([^"]+)" stroke-width="([\d.]+)"/g, (all, d, color, width) => (+width > 7 ? all : `<path ${d}fill="none" stroke="${INK}" stroke-width="${FINE}" vector-effect="non-scaling-stroke"`)) // fine lines are drawn already
      .replace(/(fill|stroke)="(#[0-9a-f]{3,6})"/gi, (_, what, short) => {
        const color = short.length > 4 ? short : `#${[...short.slice(1)].map((c) => c + c).join('')}`;
        const ink = color.toLowerCase() === INK;
        const key = ink ? 'ink' : `${p} ${color}`;
        if (!codes.has(key)) { codes.set(key, code(areas.length)); areas.push({ color, ink }); }
        return `${what}="${codes.get(key)}"`;
      })).join('');
    return { svg: S.wrap(W, H, svg), areas, code };
  }

  return { W, H, FINE, PAGES, coded };
});
