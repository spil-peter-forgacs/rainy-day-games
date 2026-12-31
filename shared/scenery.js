/*
 * Drawing kit: small pictures of things, animals and houses, and whole landscapes made of them.
 * Everything is SVG text, so it stays sharp and needs no files. The same seed gives the same picture.
 *
 *   Scenery.thing(name)            what is inside the <svg>; stands on 0,0 and is about 100 high
 *   Scenery.landscape({ seed, width, height, sky, wet })   a whole picture as SVG text
 *   Scenery.url(svg)               the same as an address for images
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Scenery = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------- Small words for shapes ---------- */

  const n = (v) => Math.round(v * 10) / 10;
  const P = (d, fill, more = '') => `<path d="${d}" fill="${fill}"${more}/>`;
  const L = (d, stroke, width = 4, more = '') => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${more}/>`;
  const C = (x, y, r, fill, more = '') => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${fill}"${more}/>`;
  const E = (x, y, rx, ry, fill, turn = 0) => `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}" fill="${fill}"${turn ? ` transform="rotate(${n(turn)} ${n(x)} ${n(y)})"` : ''}/>`;
  const R = (x, y, w, h, fill, r = 0) => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${fill}"${r ? ` rx="${n(r)}"` : ''}/>`;
  const G = (x, y, size, inner, turn = 0, flip = false) => `<g transform="translate(${n(x)} ${n(y)})${turn ? ` rotate(${n(turn)})` : ''} scale(${flip ? -Math.round(size * 1000) / 1000 : Math.round(size * 1000) / 1000} ${Math.round(size * 1000) / 1000})">${inner}</g>`;
  const INK = '#12323b';
  const shine = (d, width = 5) => L(d, '#fff', width, ' stroke-opacity=".55"');
  const eyes = (x1, x2, y, r = 4) => C(x1, y, r, '#fff') + C(x2, y, r, '#fff') + C(x1 + r * 0.2, y, r * 0.55, INK) + C(x2 + r * 0.2, y, r * 0.55, INK);
  const range = (count) => Array.from({ length: count }, (_, i) => i);
  const round = (count, work) => range(count).map((i) => work((i * Math.PI * 2) / count, i)).join('');

  /** Mulberry32 as a function that returns the next number from 0 to 1. */
  function rng(seed) {
    let s = seed | 0;
    return () => {
      s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- Things ---------- */

  const flowerHead = (x, y, r, color, heart = '#ffd034') => round(6, (a) => C(x + Math.cos(a) * r * 0.72, y + Math.sin(a) * r * 0.72, r * 0.48, color)) + C(x, y, r * 0.42, heart);

  const THINGS = {
    // Animals
    duck: () => P('M-40-30Q-56-52-60-58-38-52-28-44z', '#ffc021') + E(0, -28, 46, 28, '#ffc021') + C(26, -64, 25, '#ffd034') + E(-8, -30, 24, 14, '#f0a90c', -12) + E(53, -60, 14, 7, '#f07f23') + C(33, -70, 5, INK) + C(35, -72, 1.7, '#fff') + shine('M12-76q4-8 12-9') + L('M-6-1h12M14-1h12', '#f07f23', 5),
    frog: () => E(-34, -12, 20, 12, '#4a9630') + E(34, -12, 20, 12, '#4a9630') + E(0, -28, 42, 28, '#5aa83a') + E(0, -20, 28, 18, '#b4e08b') + C(-20, -56, 15, '#5aa83a') + C(20, -56, 15, '#5aa83a') + eyes(-20, 20, -57, 10) + L('M-22-36q22 18 44 0', INK, 4) + C(-33, -34, 5, '#ff9db0') + C(33, -34, 5, '#ff9db0'),
    snail: () => P('M-52 0Q-60-14-34-14H30Q42-16 42-40 42-52 52-52 64-52 62-34 60 0 30 0z', '#e8a0b8') + C(-4, -38, 32, '#b5651d') + L('M-4-38q8-8 14 1t-6 18-26-3-2-32 34 0', '#ffe2b0', 5) + L('M48-50l-4-18M58-50l6-17', '#e8a0b8', 4) + C(44, -70, 4, INK) + C(64, -69, 4, INK) + L('M50-28q6 4 10-1', INK, 3),
    hedgehog: () => P(`M-52-6${range(9).map((i) => { const a = Math.PI + (i * Math.PI) / 9.5; return `L${n(Math.cos(a) * 56 - 4)} ${n(Math.sin(a) * 56 - 12)}L${n(Math.cos(a + 0.17) * 40 - 4)} ${n(Math.sin(a + 0.17) * 40 - 12)}`; }).join('')}L40-6z`, '#6b4630') + P('M10-6Q8-40 34-40 48-38 66-16 66-4 50-4z', '#f0c99b') + C(40, -26, 5, INK) + C(66, -13, 6, INK) + C(16, -34, 8, '#d9a878') + L('M44-10q6 3 11-1', INK, 3) + L('M-28-3h10M24-3h10', '#d9a878', 7),
    mole: () => E(0, -34, 36, 36, '#6d5a6e') + E(4, -24, 22, 22, '#8b768c') + E(-16, -3, 14, 7, '#f0a9a0') + E(18, -3, 14, 7, '#f0a9a0') + eyes(-8, 14, -46, 7) + E(5, -36, 9, 7, '#ff86a8') + E(-34, -30, 9, 12, '#f0a9a0', 20) + E(36, -30, 9, 12, '#f0a9a0', -20) + E(0, -62, 36, 9, '#e0b04f') + P('M-22-62a22 21 0 0 1 44 0z', '#efc766') + L('M-20-65q20 6 40 0', '#e23b3f', 5),
    cat: () => L('M-28-14Q-62-10-54-48', '#e08a3a', 12) + E(0, -26, 34, 28, '#f09a48') + E(4, -20, 19, 20, '#fbd9ae') + C(8, -66, 26, '#f09a48') + P('M-14-76l-2-24 20 12zM30-78l4-22-20 10z', '#f09a48') + eyes(0, 18, -68, 6) + P('M5-58h8l-4 5z', '#e2627a') + L('M9-53v3M2-49q3.500 3 7-1 4 4 7 1', INK, 2.5) + L('M-10-60l-16-3M-10-56l-16 2M28-60l16-3M28-56l16 2', '#fff', 2) + L('M-10-3h12M14-3h12', '#fbd9ae', 8) + L('M-2-90l1 7M8-91v7M18-90l-1 7', '#c96f22', 4),
    owl: () => E(0, -44, 33, 44, '#8a6242') + E(0, -34, 22, 30, '#e3c49a') + P('M-30-76l-4-22 24 12zM30-76l4-22-24 12z', '#8a6242') + C(-13, -66, 15, '#f7ead2') + C(13, -66, 15, '#f7ead2') + C(-12, -66, 7, INK) + C(12, -66, 7, INK) + C(-10, -68, 2.5, '#fff') + C(14, -68, 2.5, '#fff') + P('M-5-58h10l-5 10z', '#f0a020') + E(-31, -40, 9, 26, '#6e4c31', 8) + E(31, -40, 9, 26, '#6e4c31', -8) + L('M-10-34l4 4 4-4M4-34l4 4 4-4M-4-22l4 4 4-4', '#b98e63', 3) + L('M-12-1h8M6-1h8', '#f0a020', 6),
    mouse: () => L('M-26-8Q-62 2-58-24', '#c98fa0', 5) + E(0, -20, 32, 22, '#a5abb5') + C(-2, -48, 15, '#a5abb5') + C(-2, -48, 9, '#e8b4c0') + C(20, -50, 13, '#959ca7') + P('M4-20Q14-42 34-32 50-22 46-16 38-6 18-8z', '#b5bbc4') + C(28, -26, 4.5, INK) + C(47, -18, 5, '#e2627a') + L('M36-16l16 4M36-14l14 9', '#8a909b', 2),
    bird: () => P('M-30-36L-62-26l6-14z', '#1e55a8') + E(0, -34, 34, 26, '#3f86d8') + E(8, -26, 24, 17, '#ffb07a') + C(22, -54, 18, '#3f86d8') + P('M38-58l18 5-17 6z', '#f0a020') + C(27, -57, 4.5, INK) + C(28.5, -58.5, 1.5, '#fff') + E(-8, -38, 20, 11, '#2a6bbf', 18) + L('M0-10v10M12-10v10', '#c9722a', 4),
    fish: () => P('M-26-28L-56-48Q-48-28-56-8z', '#e8622e') + E(4, -28, 40, 24, '#ff8a3c') + P('M-6-50q10-14 24-10l4 14z', '#e8622e') + P('M22-49q-12 21 0 42 22-6 22-21t-22-21z', '#ffd9a0') + C(30, -32, 6, '#fff') + C(31, -32, 3.4, INK) + L('M-14-36q5 8 0 16M0-40q6 12 0 24', '#e8622e', 3.5),
    ladybird: () => C(26, -20, 13, INK) + P('M-32-6a32 32 0 0 1 60-14Q30-6 20-6z', '#e23b3f') + L('M-4-38Q4-22 0-6', INK, 4) + C(-18, -18, 5, INK) + C(-12, -31, 4, INK) + C(11, -24, 5, INK) + C(31, -23, 3, '#fff') + L('M32-32l6-10M26-33l1-11M-20-4v4M-2-4v4M16-4v4', INK, 3),
    butterfly: () => P('M-2-46Q-24-96-52-78-62-52-6-40zM2-46Q24-96 52-78 62-52 6-40z', '#ff86bf') + P('M-4-40Q-44-36-40-14-20 4-2-32zM4-40Q44-36 40-14 20 4 2-32z', '#8a3fd6') + C(-34, -66, 8, '#fff') + C(34, -66, 8, '#fff') + C(-24, -20, 6, '#ffd034') + C(24, -20, 6, '#ffd034') + E(0, -38, 5, 24, INK) + L('M-1-60q-6-16-14-20M1-60q6-16 14-20', INK, 3),
    bee: () => E(-6, -56, 14, 20, '#dff1fb', -24) + E(12, -58, 14, 20, '#eef8fd', 14) + E(0, -30, 32, 21, '#ffd034') + L('M-10-49q-7 19 0 38M4-51q-7 21 0 42', INK, 7) + C(25, -34, 5, INK) + L('M26-46q4-12 12-12M18-49q2-12 8-14', INK, 3) + L('M22-24q6 4 10-1', INK, 3) + P('M-31-34l-13 4 13 5z', INK),

    // Things to find
    key: () => C(-26, -26, 22, '#e6a817') + C(-26, -26, 11, 'none', ' stroke="#fff" stroke-width="0"') + `<circle cx="-26" cy="-26" r="15" fill="none" stroke="#ffd35c" stroke-width="9"/>` + C(-26, -26, 8.5, '#7a5410') + R(-6, -31, 60, 10, '#e6a817', 3) + R(34, -24, 8, 16, '#e6a817', 2) + R(46, -24, 8, 21, '#e6a817', 2) + shine('M0-29h44', 3),
    spoon: () => R(-5, -62, 10, 62, '#b9c4cc', 5) + E(0, -78, 17, 23, '#cfd8de') + E(0, -78, 11, 16, '#a9b6bf') + shine('M-8-86q2-8 6-9', 4),
    fork: () => R(-5, -56, 10, 56, '#b9c4cc', 5) + P('M-17-100h6v26h7v-26h8v26h7v-26h6v32q0 16-17 16t-17-16z', '#cfd8de'),
    candle: () => P('M-30-10h60l-8 10h-44z', '#c98b2a') + E(0, -11, 32, 7, '#e6a817') + R(-11, -62, 22, 52, '#fff4dc', 3) + P('M-11-58q0 16 5 16t4-10v-10h-9z', '#ffe2ae') + L('M0-62v-7', INK, 3) + P('M0-94q14 15 7 23-7 6-14 0-7-8 7-23z', '#ff9a2e') + P('M0-82q6 7 3 11-3 3-6 0-3-4 3-11z', '#ffe27a'),
    teapot: () => P('M30-44q30-6 34-34l8 2Q70-34 34-22z', '#d6336c') + `<path d="M-30-50q-36 0-30 24 6 16 32 12" fill="none" stroke="#b8265a" stroke-width="9"/>` + E(0, -34, 40, 34, '#e0487e') + E(0, -64, 24, 8, '#b8265a') + P('M-22-66q22-16 44 0z', '#e0487e') + C(0, -78, 7, '#ffd034') + R(-22, -5, 44, 5, '#b8265a', 2) + flowerHead(-2, -34, 14, '#fff') + shine('M-28-46q4-12 12-16'),
    cup: () => `<path d="M28-44q24-4 22 14-2 14-26 14" fill="none" stroke="#2b7fc0" stroke-width="8"/>` + P('M-32-56h64l-6 42q-3 12-16 12h-20q-13 0-16-12z', '#4aa3df') + E(0, -56, 32, 8, '#2b7fc0') + E(0, -55, 26, 5.5, '#7a4a28') + L('M-10-70q-6-8 0-14t0-13M10-70q-6-8 0-14t0-13', '#cfe3ea', 4) + E(0, -1, 40, 5, '#8fc7ea') + shine('M-22-42l3 20'),
    book: () => P('M-46-8l12-52 70 8-10 54z', '#8a2f4f') + P('M-42-8l11-46 63 7-9 48z', '#fdf6e6') + P('M-46-12l12-52 70 8-10 52z', '#c23b63') + P('M-46-12l12-52 10 1-12 52z', '#9b2c4e') + L('M-8-46l28 3M-10-38l20 2.500', '#ffd9a0', 4) + P('M-6-28l24 3-1 8-24-3z', '#ffd9a0'),
    ball: () => C(0, -32, 32, '#e23b3f') + P('M0-64Q-26-32 0 0 26-32 0-64z', '#fff') + P('M-31-40Q-28-58-12-62-24-48-26-20-34-30-31-40zM31-40Q28-58 12-62 24-48 26-20 34-30 31-40z', '#2b7fc0') + C(0, -61, 5, '#ffd034') + shine('M-20-44q3-8 9-12'),
    apple: () => P('M0-52Q-16-64-32-50-44-28-24-6-12 4 0-3 12 4 24-6 44-28 32-50 16-64 0-52z', '#e23b3f') + L('M0-52q0-14 8-20', '#7b5330', 5) + E(19, -68, 15, 7, '#57ad55', -24) + shine('M-24-40q2-8 9-10', 6),
    pear: () => P('M0-80q14 0 15 18 2 14 14 24 12 14 4 28-9 13-33 13T-33-10q-8-14 4-28 12-10 14-24 1-18 15-18z', '#c9d644') + L('M0-80q0-10 7-15', '#7b5330', 5) + E(17, -88, 13, 6, '#57ad55', -20) + shine('M-20-24q0-8 6-13', 6),
    carrot: () => P('M-20-56q20-12 40 0L3-2q-3 5-6 0z', '#f58a2c') + L('M-12-42h12M4-30h9M-7-20h9', '#d96c12', 3.5) + P('M0-58Q-28-72-26-96-6-88 0-66 4-94 14-102 22-82 6-60 26-84 34-82 32-62 4-56z', '#57ad55'),
    mushroom: () => P('M-14-40h28l5 34q0 6-19 6t-19-6z', '#f6e7cc') + P('M-44-38Q-42-82 0-82T44-38Q0-24-44-38z', '#e23b3f') + E(0, -36, 30, 5, '#d8c4a0') + C(-20, -56, 7, '#fff') + C(6, -68, 8, '#fff') + C(24, -50, 6, '#fff') + C(-2, -48, 4.5, '#fff'),
    acorn: () => P('M-24-44h48q0 34-24 44-24-10-24-44z', '#c98b45') + P('M-30-42q2-26 30-26t30 26q-30 10-60 0z', '#7b5330') + L('M0-68q0-9 5-13', '#7b5330', 6) + L('M-18-52l10 8M-4-56l10 10M10-56l10 9', '#93683f', 3) + shine('M-13-32q1 10 5 16'),
    leaf: () => P('M0 0Q-46-20-30-62-14-76 26-92 44-34 0 0z', '#e8892c') + L('M0 0Q-2-40 18-78M-2-26l-20-14M0-42l-16-14M2-30l19-12M7-50l15-12', '#b5601a', 3.5),
    feather: () => P('M-26 0Q-34-44 6-86 26-100 34-98 34-52-14-10z', '#4aa3df') + L('M-26 0Q-8-46 30-94', '#dff1fb', 3.5) + P('M-2-32l22-10-8 18z', '#fff'),
    clock: () => C(0, -40, 38, '#d6336c') + C(0, -40, 30, '#fffdf5') + round(12, (a, i) => C(Math.cos(a) * 24, -40 + Math.sin(a) * 24, i % 3 ? 1.6 : 3, INK)) + L('M0-40v-18M0-40l13 7', INK, 4) + C(-24, -80, 10, '#e6a817') + C(24, -80, 10, '#e6a817') + L('M-22-10l-8 10M22-10l8 10', '#b8265a', 7) + L('M0-80v-8', '#e6a817', 5),
    lantern: () => `<path d="M-17-78q0-20 17-20t17 20" fill="none" stroke="#5d4630" stroke-width="5"/>` + R(-26, -80, 52, 10, '#8a5a33', 4) + R(-28, -8, 56, 8, '#8a5a33', 3) + R(-23, -70, 46, 62, '#ffb84a', 6) + E(0, -36, 15, 23, '#ffe27a') + P('M0-58q12 15 6 23-6 6-12 0-6-8 6-23z', '#fff4cf') + L('M-23-70v62M23-70v62', '#8a5a33', 5),
    boot: () => P('M-26-90h36v48q0 10 14 13 24 5 24 21v8h-74z', '#ffd034') + R(-30, -96, 44, 13, '#f0a90c', 5) + R(-28, -8, 78, 8, '#c98b2a', 4) + shine('M-15-76v40', 6),
    glove: () => P('M-22-2v-40Q-44-54-38-66-28-70-18-56l-2-28q0-8 8-8t9 8l1 20 1-24q0-8 8-8t8 8l-1 26 5-18q3-8 10-5t4 11l-9 40v24z', '#8a3fd6') + R(-28, -12, 52, 12, '#6a2bb0', 5) + C(0, -36, 7, '#ffd034'),
    hat: () => E(0, -8, 48, 10, '#e0b04f') + P('M-27-12Q-28-54 0-54T27-12z', '#efc766') + P('M-28-22q28 9 56 0v11q-28 9-56 0z', '#e23b3f') + flowerHead(20, -20, 10, '#fff'),
    sock: () => P('M-20-88h34v44q0 8 12 12 20 7 18 20-3 12-24 12H4Q-20 0-20-26z', '#2fd0bd') + R(-23, -94, 40, 14, '#fff', 5) + L('M-20-66h34M-20-52h34', '#fff', 6) + P('M44-12q-3 12-24 12h-8q2-18 26-22 7 4 6 10z', '#fff'),
    umbrella: () => L('M0-84V-12a10 10 0 0 0 20 0', '#7b5330', 5) + P('M-52-46a52 50 0 0 1 104 0q-9-9-17.300 0-9-9-17.300 0-9-9-17.400 0-9-9-17.300 0-9-9-17.300 0-9-9-17.400 0z', '#e23b3f') + P('M-17.400-46Q-16-84 0-96 16-84 17.300-46q-9-9-17.300 0-9-9-17.400 0z', '#ff8a8d') + L('M0-96v-6', '#7b5330', 5) + shine('M-38-64q8-16 20-22'),
    kite: () => P('M0-100L34-60 0-14-34-60z', '#ffd034') + P('M0-100L34-60H0z', '#e23b3f') + P('M0-14L-34-60H0z', '#2b7fc0') + L('M0-14Q-14-6-2 0', INK, 2.5) + P('M-14-8l-10-5v10zM-14-8l10-5v10z', '#8a3fd6'),
    bell: () => P('M-34-18q9-7 9-32 0-34 25-34t25 34q0 25 9 32z', '#e6a817') + R(-38, -20, 76, 9, '#c98b2a', 4) + C(0, -7, 8, '#c98b2a') + `<circle cx="0" cy="-89" r="6" fill="none" stroke="#c98b2a" stroke-width="5"/>` + shine('M-15-46q1-18 9-24', 6),
    crown: () => P('M-42-2l-6-56 24 22L0-76l24 40 24-22-6 56z', '#ffc021') + R(-42, -14, 84, 14, '#e6a817', 4) + C(-48, -60, 6, '#e23b3f') + C(0, -78, 7, '#e23b3f') + C(48, -60, 6, '#e23b3f') + C(-22, -7, 4, '#2b7fc0') + C(0, -7, 4, '#2fd0bd') + C(22, -7, 4, '#2b7fc0'),
    ring: () => `<circle cx="0" cy="-26" r="22" fill="none" stroke="#e6a817" stroke-width="9"/>` + P('M-20-68l10-12h20l10 12L0-46z', '#7fd6f5') + P('M-20-68h13L0-46zM20-68H7L0-46z', '#4ab3e0') + shine('M-6-76h9', 3),
    balloon: () => L('M0-34q-10 16 0 24t0 10', '#8a9aa2', 2.5) + E(0, -68, 28, 33, '#2fb5c9') + P('M-6-33h12l-6-6z', '#1f8fa1') + shine('M-15-76q2-12 10-15', 6),
    cake: () => E(0, -4, 46, 7, '#cfd8de') + R(-34, -40, 68, 36, '#f7c9a0', 5) + R(-34, -26, 68, 8, '#e2627a') + P('M-36-44q0-10 10-10h52q10 0 10 10v8q-6 10-12 0-6 9-12 0-6 11-12 0-6 9-12 0-6 10-12 0-6 9-12 0z', '#fff') + C(0, -60, 9, '#e23b3f') + L('M0-68q2-8 8-10', '#57ad55', 3),
    cherry: () => L('M-16-26Q-8-62 16-78M18-20Q24-52 16-78', '#57ad55', 4) + C(-18, -18, 18, '#d02040') + C(20, -16, 16, '#e23b3f') + E(28, -80, 14, 7, '#57ad55', 16) + shine('M-28-22q1-7 6-9', 4),
    star: () => P(`M${range(10).map((i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5; const r = i % 2 ? 17 : 40; return `${n(Math.cos(a) * r)} ${n(-40 + Math.sin(a) * r)}`; }).join('L')}z`, '#ffd034', ' stroke="#f0a90c" stroke-width="5" stroke-linejoin="round"') + C(-7, -44, 3, INK) + C(7, -44, 3, INK) + L('M-6-34q6 5 12 0', INK, 3),
    heart: () => P('M0-8Q-46-34-38-58-28-78 0-56 28-78 38-58 46-34 0-8z', '#e2436c') + shine('M-26-52q1-8 9-9', 6),
    gem: () => P('M-34-52l14-20h40l14 20L0-4z', '#5fd3c4') + P('M-34-52h22L0-4zM34-52H12L0-4z', '#2fb5a3') + P('M-20-72l8 20h24l8-20z', '#b5f0e6'),
    brush: () => R(-6, -58, 12, 58, '#e08a3a', 6) + R(-8, -70, 16, 16, '#b9c4cc', 2) + P('M-8-70q-6-14 2-22 8-6 6-16 14 12 8 38z', '#2b5ce0'),
    scissors: () => L('M-10-34L16-92M10-34L-16-92', '#b9c4cc', 9) + `<circle cx="-18" cy="-18" r="13" fill="none" stroke="#e23b3f" stroke-width="8"/><circle cx="18" cy="-18" r="13" fill="none" stroke="#e23b3f" stroke-width="8"/>` + C(0, -56, 4, INK),
    anchor: () => L('M0-70V-8M-20-54h40', '#4a6a7a', 9) + `<circle cx="0" cy="-80" r="10" fill="none" stroke="#4a6a7a" stroke-width="7"/>` + L('M-36-34q2 30 36 30t36-30', '#4a6a7a', 9) + P('M-46-28l8-16 10 14zM46-28l-8-16-10 14z', '#4a6a7a'),
    guitar: () => R(-5, -104, 10, 56, '#7b4a28', 3) + R(-9, -112, 18, 16, '#5a3218', 4) + P('M0-60q18 0 17 14-1 8 7 14 8 9 4 20-7 14-28 14T-28-12q-4-11 4-20 8-6 7-14-1-14 17-14z', '#d9822b') + C(0, -32, 9, '#5a3218') + R(-10, -14, 20, 4, '#5a3218', 1) + L('M-2-96v84M2-96v84', '#ffe9c4', 1.2),
    drum: () => P('M-36-46v36q0 10 36 10t36-10v-36z', '#e23b3f') + L('M-36-40l18 34 18-34 18 34 18-34', '#ffd034', 3.5) + E(0, -46, 36, 11, '#c98b2a') + E(0, -47, 31, 8, '#fff4dc') + L('M10-54l34-30M-10-54l-30-32', '#c98b45', 5) + C(45, -85, 5, '#e08a3a') + C(-41, -87, 5, '#e08a3a'),
    pumpkin: () => E(-20, -28, 22, 28, '#e87a1e') + E(20, -28, 22, 28, '#e87a1e') + E(0, -28, 22, 30, '#f7922e') + L('M0-56q-2-12 8-16', '#57803a', 7) + shine('M-10-44q1-6 5-8'),
    present: () => R(-34, -44, 68, 44, '#8a3fd6', 4) + R(-38, -56, 76, 16, '#a35cec', 4) + R(-7, -56, 14, 56, '#ffd034') + P('M0-56q-30-4-24-20 8-12 24 20zM0-56q30-4 24-20-8-12-24 20z', '#ffd034'),
    boat: () => L('M0-26v-66', '#7b5330', 5) + P('M4-90Q38-60 36-34H4z', '#fffdf5') + P('M-4-80Q-26-58-28-34h24z', '#ff8a8d') + P('M-50-26H52Q42 0 24 0h-46Q-42 0-50-26z', '#c23b3f') + L('M-46-18h92', '#fff', 5),
    can: () => `<path d="M-12-56q0-26 26-26t24 40" fill="none" stroke="#2a8f6a" stroke-width="7"/>` + P('M-26-20l-34-38 8-6 30 26z', '#2a8f6a') + E(-58, -62, 5, 13, '#1f7354', 45) + R(-28, -56, 58, 56, '#3db489', 6) + E(1, -56, 29, 7, '#1f7354') + shine('M-16-42v28', 6),
    pot: () => L('M0-30v-32', '#3f8f45', 5) + E(-15, -40, 14, 7, '#57ad55', 28) + E(15, -40, 14, 7, '#57ad55', -28) + flowerHead(0, -74, 22, '#ff86bf') + P('M-24-28h48l-7 28h-34z', '#c8623a') + R(-28, -36, 56, 12, '#dd774a', 4),
    basket: () => `<path d="M-32-34q0-44 32-44t32 44" fill="none" stroke="#a3703c" stroke-width="7"/>` + C(-16, -38, 12, '#e23b3f') + C(6, -42, 13, '#c9d644') + C(22, -36, 10, '#e23b3f') + P('M-42-34h84l-10 34h-64z', '#c98f52') + L('M-38-22h76M-35-11h70M-24-33l4 32M-8-33l1 32M8-33l-1 32M24-33l-4 32', '#a3703c', 3),
  };

  const cache = new Map();
  function thing(name) {
    if (!cache.has(name)) cache.set(name, THINGS[name]());
    return cache.get(name);
  }

  const wrap = (width, height, inner, more = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"${more}>${inner}</svg>`;
  const url = (svg) => `data:image/svg+xml,${encodeURIComponent(svg)}`;

  /** The thing as a picture for a canvas, with its feet at 80, 124 in a box of 160 x 136. Pages only. */
  const images = new Map();
  function image(name, inner = thing(name)) {
    if (!images.has(name)) {
      const img = new Image();
      img.src = url(wrap(160, 136, G(80, 124, 1, inner), ' width="480" height="408"'));
      images.set(name, img);
    }
    return images.get(name);
  }
  /** Draws a thing standing on x, y; `size` is the height of 100 units of the drawing. */
  function draw(ctx, name, x, y, size, turn = 0, flip = false) {
    const img = image(name);
    if (!img.complete || !img.naturalWidth) return;
    const k = size / 100;
    ctx.save();
    ctx.translate(x, y);
    if (turn) ctx.rotate(turn);
    ctx.scale(flip ? -k : k, k);
    ctx.drawImage(img, -80, -124, 160, 136);
    ctx.restore();
  }

  return { image, draw, P, L, C, E, R, G, rng, round, range, flowerHead, eyes, shine, INK, THINGS, thing, wrap, url };
});
