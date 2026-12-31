/* Pictures of the plants: small ones first, then in bloom. They stand on 0,0 and are about 100 high. */
(function (root) {
  'use strict';

  const { P, L, C, E, range, round, flowerHead, shine, thing } = root.Scenery;
  const GREEN = '#57ad55';
  const DARK = '#3f8f45';
  const stem = (h, bow = 0) => L(`M0 0Q${bow} ${-h / 2} 0 ${-h}`, DARK, 6);
  const leaves = (y, w = 20) => E(-w * 0.8, -y, w, w * 0.42, GREEN, 28) + E(w * 0.8, -y - 5, w, w * 0.42, GREEN, -28);
  const sprout = () => L('M0 0V-18', DARK, 5) + E(-10, -21, 11, 6, '#7cc96a', 24) + E(10, -21, 11, 6, '#7cc96a', -24);
  const YOUNG = {
    mushroom: () => E(0, -8, 13, 11, '#f6e7cc') + P('M-16-12Q-14-28 0-28T16-12z', '#e23b3f') + C(-4, -20, 3, '#fff') + C(6, -18, 2.4, '#fff'),
    carrot: () => L('M0 0Q-10-20-18-36M0 0Q0-24 0-44M0 0Q10-20 18-34', GREEN, 5) + round(3, (a, i) => E(-18 + i * 18, -38 - (i === 1 ? 8 : 0), 7, 10, '#7cc96a')),
    lavender: () => range(5).map((i) => L(`M${(i - 2) * 4} 0L${(i - 2) * 10} -36`, GREEN, 4) + E((i - 2) * 10, -40, 4, 8, '#9fc78f')).join(''),
    strawberry: () => leaves(12, 22) + leaves(26, 16) + flowerHead(0, -36, 9, '#fff'),
    pumpkin: () => L('M-30-4Q-10-26 0-8T32-14', DARK, 5) + E(-24, -18, 17, 12, GREEN, -20) + E(18, -24, 18, 13, GREEN, 18) + flowerHead(2, -20, 10, '#ffc021', '#f0a90c'),
    cactus: () => E(0, -20, 14, 22, '#4f9a62') + L('M-6-32v22M0-36v30M6-32v22', '#3b7d4e', 2),
    apple: () => L('M0 0V-40', '#7b5330', 7) + C(0, -52, 20, GREEN) + C(-12, -44, 12, '#6cbf5f') + C(12, -46, 12, '#6cbf5f'),
  };
  const bud = (color, h) => stem(h, 4) + leaves(h * 0.35) + P(`M-9 ${-h}Q-11 ${-h - 18} 0 ${-h - 22}Q11 ${-h - 18} 9 ${-h}Q0 ${-h + 7}-9 ${-h}z`, color) + P(`M-9 ${-h}Q-6 ${-h - 10}-2 ${-h - 2}Q0 ${-h - 12} 3 ${-h - 2}Q6 ${-h - 10} 9 ${-h}Q0 ${-h + 8}-9 ${-h}z`, GREEN);
  const face = (x, y) => C(x - 6, y, 2.2, '#12323b') + C(x + 6, y, 2.2, '#12323b') + L(`M${x - 5} ${y + 5}q5 4 10 0`, '#12323b', 2);
  const BLOOM = {
    daisy: () => stem(56, 5) + leaves(20) + L('M0-18Q-16-28-22-40M0-14Q18-24 24-34', DARK, 4) + round(9, (a) => E(Math.cos(a) * 17, -62 + Math.sin(a) * 17, 12, 6.5, '#fff', (a * 180) / Math.PI)) + C(0, -62, 11, '#ffc928') + face(0, -64) + flowerHead(-24, -44, 13, '#fff') + flowerHead(26, -38, 12, '#fff'),
    mushroom: () => thing('mushroom') + `<g transform="translate(32 0) scale(.45)">${thing('mushroom')}</g>`,
    tulip: () => [[-22, 44, '#ffb03a'], [22, 48, '#b56cf0'], [0, 62, '#e2436c']].map(([x, h, c]) => L(`M0 0Q${x * 0.3} ${-h / 2} ${x} ${-h}`, DARK, 5) + P(`M${x - 13} ${-h - 22}L${x - 6} ${-h - 15} ${x} ${-h - 26} ${x + 6} ${-h - 15} ${x + 13} ${-h - 22}Q${x + 17} ${-h + 5} ${x} ${-h + 6}T${x - 13} ${-h - 22}z`, c)).join('') + E(-17, -14, 20, 6, GREEN, 40) + E(17, -14, 20, 6, GREEN, -40),
    carrot: () => [[-24, 0.62], [22, 0.66], [0, 0.82]].map(([x, k]) => `<g transform="translate(${x} 5) scale(${k})">${thing('carrot')}</g>`).join('') + E(0, 5, 44, 7, '#8a5a36'),
    sunflower: () => stem(66, -5) + leaves(26, 24) + round(14, (a, i) => E(Math.cos(a) * 24, -74 + Math.sin(a) * 24, 13, 6.5, i % 2 ? '#ffc021' : '#f5a30a', (a * 180) / Math.PI)) + C(0, -74, 18, '#7b4a24') + C(-6, -76, 2.6, '#fff') + C(6, -76, 2.6, '#fff') + L('M-6-69q6 5 12 0', '#ffe2ae', 2.4),
    lavender: () => range(7).map((i) => { const [x, h] = [(i - 3) * 10, 56 + ((i * 5) % 3) * 9]; return L(`M${(i - 3) * 4} 0L${x} ${-h + 14}`, GREEN, 3.5) + range(5).map((k) => C(x + (k % 2 ? 3.2 : -3.2), -h + 14 - k * 6, 4.6, k % 2 ? '#8a5fd6' : '#a97cf0')).join(''); }).join(''),
    strawberry: () => leaves(14, 28) + leaves(34, 22) + E(0, -48, 15, 9, GREEN) + [[-20, -18], [20, -20], [0, -34]].map(([x, y]) => P(`M${x - 12} ${y - 8}Q${x} ${y - 17} ${x + 12} ${y - 8}Q${x + 11} ${y + 9} ${x} ${y + 15}Q${x - 11} ${y + 9} ${x - 12} ${y - 8}z`, '#e23b4a') + P(`M${x - 9} ${y - 11}l5 5 4-6 4 6 5-5-9-5z`, DARK) + range(4).map((i) => C(x - 5 + (i % 2) * 9, y - 1 + Math.floor(i / 2) * 7, 1.2, '#ffe08a')).join('')).join('') + flowerHead(-24, -44, 8, '#fff'),
    rose: () => stem(58, 6) + leaves(22, 22) + C(0, -68, 20, '#d02040') + P('M-20-68Q-18-50 0-48T20-68Q10-56 0-60-10-56-20-68z', '#b01834') + L('M-9-72q3-10 10-9t8 9-8 8-7-5 4-5', '#ff8aa0', 3) + E(-14, -50, 10, 4, GREEN, 30) + E(14, -50, 10, 4, GREEN, -30),
    pumpkin: () => L('M-40-6Q-20-34 0-48T38-16', DARK, 5) + E(-34, -20, 17, 12, GREEN, -20) + E(38, -26, 15, 11, GREEN, 18) + thing('pumpkin') + face(0, -28),
    cactus: () => P('M-14 0V-58a14 14 0 0 1 28 0V0z', '#4f9a62') + L('M-14-26H-26V-42M14-34H26V-50', '#4f9a62', 11) + L('M-6-56V-6M0-62V-6M6-56V-6', '#3b7d4e', 2) + flowerHead(0, -76, 13, '#ff86bf') + flowerHead(-26, -50, 7, '#ff86bf') + face(0, -44),
    apple: () => P('M-7 0L-5-44H5L7 0z', '#7b5330') + C(0, -70, 28, GREEN) + C(-22, -56, 20, '#4c9a4a') + C(22, -56, 20, '#4c9a4a') + C(-8, -82, 15, '#6cbf5f') + [[-22, -58], [16, -74], [22, -52], [-4, -56], [-8, -84]].map(([x, y]) => C(x, y, 6.5, '#e23b3f') + C(x - 2, y - 2, 1.6, '#ff9a9d')).join(''),
    rainbow: () => stem(54, 5) + leaves(20, 24) + round(7, (a, i) => E(Math.cos(a) * 21, -68 + Math.sin(a) * 21, 15, 10, ['#ff5a5f', '#ff9a2e', '#ffd034', '#57c46a', '#3fa9f5', '#6b6ff0', '#c05ae0'][i], (a * 180) / Math.PI)) + C(0, -68, 13, '#fff') + face(0, -70) + shine('M-6-76q3-3 6-3', 2),
  };
  const BUD = { daisy: '#fff', tulip: '#e2436c', sunflower: '#ffc021', rose: '#d02040', rainbow: '#c05ae0' };
  root.Plants = {
    /** `stage` from 0 to 1. */
    draw(kind, stage) {
      if (stage >= 1) return BLOOM[kind]();
      if (stage < 0.34) return sprout();
      const k = 0.7 + stage * 0.45;
      return `<g transform="scale(${k.toFixed(2)})">${YOUNG[kind] ? YOUNG[kind]() : bud(BUD[kind], 30 + stage * 18)}</g>`;
    },
  };
})(window);
