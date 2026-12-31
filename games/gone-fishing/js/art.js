/* The fish, drawn with the brushes of shared/scenery.js. All look to the right, with their middle at 0, 0 and
   about 100 long. Gives FishArt.fish(id) and other pieces as svg text. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../../../shared/scenery.js'));
  else root.FishArt = factory(root.Scenery);
})(typeof self !== 'undefined' ? self : this, function (S) {
  'use strict';

  const { P, L, C, E, range, INK } = S;
  const eye = (x, y, r = 6) => C(x, y, r, '#fff') + C(x + r * 0.25, y, r * 0.55, INK);
  const smile = (x, y, w = 9) => L(`M${x} ${y}q${w / 2} ${w * 0.6} ${w} ${-w * 0.1}`, INK, 2.6);
  const shine = (d) => L(d, '#fff', 4, ' stroke-opacity=".5"');
  const cheek = (x, y) => C(x, y, 4.5, '#ff7f8f', ' fill-opacity=".6"');
  const tail = (x, h, color, w = 22) => P(`M${x + 8} 0L${x - w} ${-h}Q${x - w * 0.45} 0 ${x - w} ${h}z`, color);
  const body = (rx, ry, color, belly) => E(0, 0, rx, ry, color) + P(`M${-rx * 0.86} ${ry * 0.5}Q0 ${ry * 0.12} ${rx * 0.86} ${ry * 0.5}Q0 ${ry * 1.5} ${-rx * 0.86} ${ry * 0.5}z`, belly);
  const fin = (x, y, color, s = 1) => P(`M${x} ${y}q${-16 * s} ${-3 * s} ${-19 * s} ${11 * s}q${13 * s} ${4 * s} ${19 * s} ${-11 * s}z`, color);

  const DRAW = {
    perch: () => tail(-34, 17, '#f0793a') + P('M-18-17Q-6-36 18-18z', '#7a9a3c') + body(38, 21, '#a9c254', '#f0f0c0') + range(4).map((i) => P(`M${-20 + i * 11}-18q4 12 0 24l-5 0q4-14 0-24z`, '#6d8c35')).join('') + fin(6, 6, '#f0793a') + eye(24, -5) + smile(26, 6) + shine('M-6-15q12-3 20 2'),
    goldfish: () => P('M-26 0L-52-24Q-44-6-54 0-44 6-52 24z', '#ffb03c') + P('M-14-19Q-2-40 16-20z', '#ffb03c') + body(34, 23, '#ff8a2c', '#ffd9a0') + fin(4, 7, '#ffb03c', 1.1) + eye(20, -6, 7) + smile(22, 7) + cheek(16, 8) + shine('M-8-16q10-4 18 1'),
    trout: () => tail(-38, 16, '#8a6f9a') + P('M-8-14L4-27 14-14z', '#8a6f9a') + body(42, 16, '#8fa3b8', '#f3e3e8') + P('M-36-1Q0-7 40-1L38 4Q0-1-35 4z', '#ef7fa0') + range(8).map((i) => C(-26 + i * 7, -8 + (i % 2) * 4 - 2, 2, '#4d5f78')).join('') + fin(12, 6, '#8a6f9a', 0.8) + eye(29, -4, 5) + smile(31, 5, 8),
    puffer: () => tail(-28, 12, '#f2b632', 14) + range(14).map((i) => { const a = (i * Math.PI * 2) / 14 + 0.2; return P(`M${Math.cos(a - 0.12) * 28} ${Math.sin(a - 0.12) * 28}L${Math.cos(a) * 40} ${Math.sin(a) * 40}L${Math.cos(a + 0.12) * 28} ${Math.sin(a + 0.12) * 28}z`, '#e09a1f'); }).join('') + C(0, 0, 30, '#ffd257') + P('M-27 11Q0 4 27 11 14 32 0 30-16 32-27 11z', '#fff4d6') + range(4).map((i) => C(-16 + i * 8, -16 + (i % 2) * 7, 3, '#d98a1a')).join('') + fin(-2, 4, '#f2b632', 0.8) + eye(14, -6, 8) + E(26, 7, 5, 4, '#f28a8a') + cheek(12, 9),
    angel: () => P('M-6-14Q-26-52-34-50-22-30-24-8z', '#ffd034') + P('M-6 14Q-26 52-34 50-22 30-24 8z', '#ffd034') + tail(-26, 14, '#ffd034', 14) + P('M34 0Q14-32-10-26-32-14-30 0-32 14-10 26 14 32 34 0z', '#fdfdf2') + P('M8-26Q14 0 8 26L-1 28Q6 0-1-28z', '#2f4a6b') + P('M-14-25Q-9 0-14 25L-23 20Q-18 0-23-20z', '#2f4a6b') + eye(19, -5, 5.5) + smile(24, 5, 7),
    carp: () => tail(-38, 21, '#8a5a33') + P('M-22-19Q-2-38 24-18z', '#8a5a33') + body(42, 23, '#b98544', '#f0d9a8') + range(12).map((i) => L(`M${-24 + (i % 6) * 9 - (i > 5 ? 4 : 0)} ${i > 5 ? -1 : -10}q5 4 0 8`, '#8f6330', 2.2)).join('') + fin(8, 9, '#8a5a33', 1.1) + eye(28, -6) + smile(32, 7, 8) + L('M38 10q6 5 3 11M34 12q2 6-2 10', '#8a5a33', 2.4),
    rainfish: () => tail(-32, 18, '#8f5fe0') + P('M-20-16Q0-36 20-16z', '#e8558f') + E(0, 0, 36, 20, '#4a8fe8') + P('M-35-5Q0-14 35-5 36 0 35 2 0-6-36 2z', '#3fc0a0') + P('M-36 2Q0-6 35 2 32 8 30 10 0 3-32 9z', '#ffd034') + P('M-32 9Q0 3 30 10 18 20 0 20-20 20-32 9z', '#ff7a3c') + fin(4, 5, '#e8558f') + eye(22, -6) + smile(24, 5) + shine('M-8-14q10-3 18 1'),
    eel: () => P('M-52 6Q-38-16-20 0T14 0Q26-14 44-9 56-4 48 5 34 11 24 8 12 22-6 16T-32 14Q-42 18-52 6z', '#4f7f6a') + P('M24 8Q12 22-6 16T-32 14Q-20 14-8 20T24 8z', '#a9cfa0') + range(5).map((i) => C(-34 + i * 15, 4 + Math.sin(i * 2) * 3, 2.6, '#345c4b')).join('') + eye(42, -3, 5) + smile(41, 4, 7),
    pike: () => tail(-42, 16, '#c9803a', 14) + P('M-32-11L-22-24-10-12z', '#c9803a') + P('M-44 0Q-20-18 14-13L52-3Q54 4 46 6L14 12Q-20 16-44 0z', '#6f9a4a') + P('M-36 5Q0 12 46 6L14 12Q-16 16-36 5z', '#e6e8b8') + range(7).map((i) => E(-28 + i * 8, -4 + (i % 2) * 5, 3.4, 2, '#cfe08a')).join('') + fin(0, 6, '#c9803a', 0.8) + eye(24, -6, 5) + L('M52 1Q42 5 32 3', INK, 2.4) + P('M46 3l-2 5-2-4z', '#fff'),
    seahorse: () => P('M-22-30l-8 6 6 4-9 5 7 4-8 6 9 3z', '#ffb03c') + P('M4-48Q-20-52-20-30-20-14-10-4-18 8-8 20 4 30-4 38-14 40-13 32L-20 33Q-20 48-4 47 14 42 8 24 22 6 10-10 6-18 10-24L30-22Q34-28 28-32L14-36Q14-46 4-48z', '#ff8f5a') + range(4).map((i) => L(`M${-12 + i} ${-8 + i * 9}h${20 - i * 2}`, '#e06a35', 2.6)).join('') + P('M-13-8q-15 2-12 17 12-2 13-9z', '#ffd034') + eye(5, -34, 6) + L('M24-26q3 1 4-1', INK, 2.2) + P('M-6-49l2-9 5 6 5-7 2 10z', '#ffb03c'),
    catfish: () => tail(-38, 19, '#4a5a70', 16) + P('M-8-17L-2-32 14-17z', '#4a5a70') + P('M-42 0Q-22-20 14-19 46-16 46 2 44 16 16 18-20 18-42 0z', '#66788f') + P('M-28 9Q10 6 45 6 40 18 16 18-12 18-28 9z', '#dfe5ea') + fin(8, 8, '#4a5a70', 1.1) + eye(28, -7, 5) + L('M32 7Q40 11 46 5', INK, 2.6) + L('M42 6Q58 4 56 18M38 9Q48 16 44 26M30 11Q34 20 28 27', '#4a5a70', 2.6),
    lantern: () => tail(-30, 15, '#3a3f7d') + C(38, -34, 13, '#fff3a0', ' fill-opacity=".35"') + L('M10-22Q18-46 37-35', '#3a3f7d', 3.4) + C(38, -34, 6.5, '#fff3a0') + E(0, 0, 34, 24, '#4d54a3') + P('M-30 10Q4 2 33 7 26 24 0 24-22 24-30 10z', '#8f97d9') + fin(-4, 4, '#3a3f7d') + eye(16, -7, 7.5) + P('M33 5Q20 14 6 8l3 6 4-3 3 6 5-4 3 4 3-6 4 2z', '#fff') + range(3).map((i) => C(-18 + i * 9, 12, 2.6, '#fff3a0')).join(''),
    ray: () => L('M-24 2Q-44 0-54 12', '#5d7f9a', 4.5) + P('M40 2Q20-10 6-34-2-14-28 0-6 12 6 32 20 12 40 2z', '#7fa3bd') + P('M40 2Q20-4 4-18-4-8-20 0-6 6 4 18 20 8 40 2z', '#a9c8dc') + range(5).map((i) => C(-6 + i * 7, i % 2 ? -5 : 6, 2.4, '#5d7f9a')).join('') + eye(24, -6, 4.5) + eye(24, 8, 4.5) + smile(31, 2, 5),
    moonfish: () => P('M-8-26Q-20-44-30-44-24-28-24-16z', '#c9b45f') + P('M-8 26Q-20 44-30 44-24 28-24 16z', '#c9b45f') + tail(-28, 16, '#c9b45f', 12) + C(0, 0, 33, '#fff1b0') + P('M12-31A33 33 0 0 1 12 31 22 0 12-31z', '#ffe27a') + C(-12, -13, 6, '#ead98a') + C(-17, 9, 4.5, '#ead98a') + C(-2, 18, 5, '#ead98a') + C(-3, -22, 3.5, '#ead98a') + L('M12-7q5-4 9 0', INK, 2.8) + smile(16, 7, 8) + cheek(10, 6),
    swordfish: () => P('M-36 0L-54-22Q-43 0-54 22z', '#2f5f9a') + P('M-14-12Q-6-34 8-34 6-20 16-12z', '#2f5f9a') + P('M-40 0Q-14-19 18-12L62-3 18 6Q-14 16-40 0z', '#4a86c8') + P('M-32 4Q0 5 18 2L62-3 18 6Q-10 14-32 4z', '#dcebf7') + fin(4, 5, '#2f5f9a', 0.9) + eye(18, -4, 4.8) + smile(20, 4, 6),
    koi: () => P('M-26 0Q-40-26-54-22-46-6-52 2-46 10-52 24-38 24-26 0z', '#ffe27a') + P('M-16-15Q0-34 18-15z', '#ffe27a') + body(38, 19, '#ffc021', '#fff6d0') + E(-10, -6, 11, 7, '#ff8a2c') + E(12, -10, 8, 5, '#ff8a2c') + fin(6, 6, '#ffe27a', 1.1) + eye(25, -4) + smile(27, 6) + P('M0-19l3-6 3 6 6 3-6 3-3 6-3-6-6-3z', '#fff', ' fill-opacity=".85"') + shine('M-22-9q8-5 16-5'),
  };

  const jelly = () => range(5).map((i) => L(`M${-22 + i * 11} 6q${i % 2 ? 7 : -7} 12 0 22t0 20`, i % 2 ? '#ff9ad5' : '#e673c0', 4.5)).join('') + P('M-34 8Q-34-34 0-34T34 8Q24 0 17 8 8 0 0 8-8 0-17 8-24 0-34 8z', '#f58ad0') + P('M-20-6Q-18-24-4-26', 'none', ' stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-opacity=".6"') + C(-9, -8, 3.6, INK) + C(11, -8, 3.6, INK) + L('M-4 0q5-4 10 0', INK, 2.6);
  // The boat is 260 wide; the mole sits in it, its rod ends at 118, -128.
  const boat = () => S.G(-30, -14, 1.05, S.thing('mole')) + L('M4-52L118-128', '#7b5330', 6) + P('M-122-30H112Q102 28 62 30H-76Q-112 28-122-30z', '#c8503c') + P('M-122-30H112L109-14H-119z', '#fff4dc') + P('M-108 4H100L96 14H-104z', '#a23c2c') + E(20, -58, 9, 8, '#f0a9a0');

  return { fish: (id) => DRAW[id](), ids: Object.keys(DRAW), jelly, boat };
});
