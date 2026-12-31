/*
 * Whole pictures made with the drawing kit: hills, houses, trees, water and weather.
 * Adds house(), tree(), bush(), cloud(), windmill(), lighthouse() and landscape() to Scenery.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./scenery.js'));
  else factory(root.Scenery);
})(typeof self !== 'undefined' ? self : this, function (S) {
  'use strict';

  const { P, L, C, E, R, G, rng, range, round, flowerHead, thing } = S;

  /** Mixes two colours like #aabbcc; t = 0 gives the first one. */
  function mix(a, b, t) {
    const [p, q] = [a, b].map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));
    return `#${p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
  }
  let serial = 0; // gradients need names of their own when several pictures share a page
  function gradient(id, stops, across = false) {
    return `<linearGradient id="${id}" x1="0" y1="0" x2="${across ? 1 : 0}" y2="${across ? 0 : 1}">${stops.map(([at, color, alpha = 1]) => `<stop offset="${at}" stop-color="${color}"${alpha < 1 ? ` stop-opacity="${alpha}"` : ''}/>`).join('')}</linearGradient>`;
  }

  // Light and colours per kind of weather. `lit` windows shine.
  const SKIES = {
    day: { sky: ['#7cc4ee', '#cdeaf7', '#f7f5e0'], far: '#9cc3d8', grass: ['#a9d27c', '#8cc463', '#6fb052', '#579b46'], tree: ['#4c9a4a', '#3d8743', '#6bb253'], cloud: '#ffffff', shade: 0, lit: false },
    evening: { sky: ['#5b5aa8', '#e98a8f', '#ffd79a'], far: '#8c6fa6', grass: ['#c2a56b', '#97955a', '#6f8350', '#566f49'], tree: ['#5d7a4a', '#4a6847', '#7f8a4c'], cloud: '#ffc9b8', shade: 0.1, lit: true },
    night: { sky: ['#16204a', '#2f3f7d', '#6573ad'], far: '#3a4a80', grass: ['#4a7478', '#3b6468', '#2f5558', '#25474a'], tree: ['#2c5a55', '#234b4b', '#36695c'], cloud: '#7c88bd', shade: 0.28, lit: true },
    rain: { sky: ['#6d8fa3', '#a3bfca', '#d5e0de'], far: '#8aa6b2', grass: ['#94bd83', '#7bac71', '#639a62', '#4e8655'], tree: ['#47855a', '#397450', '#5c9a62'], cloud: '#dfe8ea', shade: 0.06, lit: true },
    autumn: { sky: ['#8fc6e0', '#dceaea', '#fbeed2'], far: '#b3b6c4', grass: ['#d9c66f', '#c2b25a', '#a59d4c', '#868b45'], tree: ['#e08a2e', '#cf5f2c', '#f0b03c'], cloud: '#ffffff', shade: 0, lit: false },
    winter: { sky: ['#9dc3de', '#dbe9f2', '#fdf3ec'], far: '#bccfde', grass: ['#f4f8fb', '#e6eff5', '#d6e4ee', '#c6d8e6'], tree: ['#4f8478', '#3f7268', '#639a8a'], cloud: '#ffffff', shade: 0, lit: true, snow: true },
  };

  /* ---------- Things that stand in a landscape, about 100 wide ---------- */

  const ROOFS = ['#c8503c', '#d9763f', '#8a4a9e', '#3f7fae', '#b8455f', '#4f8f77'];
  const WALLS = ['#fdf1da', '#f7dcc0', '#e6eef0', '#f6e2a8', '#f3cfc8', '#dce9d2'];

  function house(random, light, roof = ROOFS[Math.floor(random() * 6)], wall = WALLS[Math.floor(random() * 6)]) {
    const w = 62 + random() * 44;
    const h = 44 + random() * 34;
    const peak = 30 + random() * 26;
    const dark = mix(roof, '#1b1030', 0.25);
    const glass = light.lit ? '#ffd86b' : '#8fc7dd';
    const pane = (x, y, s = 1) => R(x - 9 * s, y - 10 * s, 18 * s, 20 * s, '#fff', 2) + R(x - 7 * s, y - 8 * s, 14 * s, 16 * s, glass, 1) + L(`M${x} ${y - 8 * s}v${16 * s}M${x - 7 * s} ${y}h${14 * s}`, '#fff', 1.8);
    let o = '';
    if (random() < 0.7) o += R(w * 0.18, -h - peak * 0.95, 11, peak * 0.7, mix(wall, '#7a4a3a', 0.55)) + R(w * 0.18 - 2, -h - peak * 0.95 - 4, 15, 6, dark, 1);
    o += R(-w / 2, -h, w, h, wall) + R(-w / 2, -h, w, 8, 'rgba(40,20,40,.14)') + P(`M${w / 2} 0v${-h}h${-w * 0.16}v${h}z`, 'rgba(40,20,40,.07)');
    const shape = Math.floor(random() * 3);
    if (shape === 0) o += P(`M${-w / 2 - 9} ${-h + 4}L0 ${-h - peak}L${w / 2 + 9} ${-h + 4}z`, roof) + P(`M0 ${-h - peak}L${w / 2 + 9} ${-h + 4}h-12L0 ${-h - peak + 13}L${-w / 2 + 3} ${-h + 4}h-12z`, dark);
    else if (shape === 1) o += P(`M${-w / 2 - 8} ${-h + 4}L${-w / 2 + 12} ${-h - peak * 0.8}h${w - 24}L${w / 2 + 8} ${-h + 4}z`, roof) + L(`M${-w / 2 - 6} ${-h + 3}h${w + 12}`, dark, 5) + range(3).map((i) => L(`M${-w / 2 + 14 + i * 5} ${-h - peak * (0.6 - i * 0.2)}h${w - 28 - i * 10}`, dark, 2, ' stroke-opacity=".45"')).join('');
    else o += P(`M${-w / 2 - 8} ${-h + 4}Q${-w / 2 + 4} ${-h - peak} 0 ${-h - peak - 6}Q${w / 2 - 4} ${-h - peak} ${w / 2 + 8} ${-h + 4}z`, roof) + L(`M${-w / 2 - 6} ${-h + 3}h${w + 12}`, dark, 5);
    if (shape !== 1 && peak > 38) o += C(0, -h - peak * 0.34, 8, '#fff') + C(0, -h - peak * 0.34, 5.6, glass);
    if (light.snow) o += L(shape === 1 ? `M${-w / 2 + 10} ${-h - peak * 0.8}h${w - 20}` : `M${-w / 2 - 6} ${-h + 1}L0 ${-h - peak}L${w / 2 + 6} ${-h + 1}`, '#fff', 8);
    const door = random() < 0.5 ? -1 : 1;
    const color = ['#a9572f', '#2f7a8c', '#8a2f4f', '#4c7a3a'][Math.floor(random() * 4)];
    const dx = (door * w) / 4.4;
    o += P(`M${dx - 10} 0v-24q0-9 10-9t10 9v24z`, color) + C(dx + 5, -14, 1.8, '#ffd86b') + R(dx - 13, -3, 26, 4, '#b9a68c', 1);
    o += pane(-dx, -h * 0.46, w > 84 ? 1.15 : 1);
    if (h > 64) o += pane(dx, -h + 17, 0.8) + pane(-dx, -h + 17, 0.8);
    if (random() < 0.6 && !light.snow) o += R(-dx - 12, -h * 0.46 + 12, 24, 5, '#8a5a33', 1) + range(4).map((i) => C(-dx - 9 + i * 6, -h * 0.46 + 10, 3.4, ['#ff86bf', '#e23b3f', '#ffd034', '#fff'][(i + Math.floor(w)) % 4])).join('');
    return o;
  }

  function tree(random, light, kind = Math.floor(random() * 3)) {
    const color = light.tree[Math.floor(random() * 3)];
    const pale = mix(color, '#ffffff', 0.16);
    const dark = mix(color, '#0a2030', 0.2);
    const cap = light.snow ? '#ffffff' : pale;
    if (kind === 0) { // a fir
      return R(-6, -22, 12, 22, '#7b5330') + range(3).map((i) => {
        const [w, y] = [40 - i * 9, -16 - i * 28];
        return P(`M${-w} ${y}Q${-w * 0.4} ${y - 12} 0 ${y - 48}Q${w * 0.4} ${y - 12} ${w} ${y}Q0 ${y + 9} ${-w} ${y}z`, i % 2 ? color : dark) + P(`M${-w * 0.62} ${y - 11}Q${-w * 0.3} ${y - 16} 0 ${y - 48}Q${-w * 0.02} ${y - 20} ${-w * 0.2} ${y - 6}z`, cap, ` fill-opacity="${light.snow ? 0.95 : 0.5}"`);
      }).join('');
    }
    if (kind === 1) { // round, with a crown of leaves
      return P('M-7 0q3-24 0-42h14q-3 18 0 42z', '#8a5f3a') + L('M0-34l14-16M0-28l-14-14', '#8a5f3a', 5) + C(-24, -62, 24, dark) + C(25, -64, 23, dark) + C(0, -88, 30, color) + C(-14, -66, 23, color) + C(16, -68, 22, color) + C(-10, -96, 13, cap, ' fill-opacity=".7"') + C(-26, -70, 9, cap, ' fill-opacity=".55"')
        + (light.snow || random() < 0.6 ? '' : range(5).map((i) => C(-22 + i * 11 + random() * 6, -56 - random() * 44, 4, '#e23b3f')).join(''));
    }
    const thin = mix(color, '#ffe680', 0.28); // tall and slim
    return R(-4, -34, 8, 34, '#e9e2d2') + L('M-3-12h4M0-22h4', '#5d5348', 2.4) + E(0, -74, 23, 48, thin) + E(-7, -84, 10, 28, cap, 6) + P('M0-122Q26-84 18-46 10-28 0-26z', dark, ' fill-opacity=".35"');
  }

  function bush(random, light, flowers = true) {
    const color = light.tree[Math.floor(random() * 3)];
    const o = C(-22, -13, 17, mix(color, '#0a2030', 0.16)) + C(21, -14, 18, mix(color, '#0a2030', 0.16)) + C(0, -22, 22, color) + R(-37, -12, 76, 12, mix(color, '#0a2030', 0.16), 6) + C(-7, -29, 9, light.snow ? '#fff' : mix(color, '#ffffff', 0.18));
    const petal = ['#ff86bf', '#ffffff', '#ffd034', '#e2627a'][Math.floor(random() * 4)];
    return o + (flowers && !light.snow ? range(6).map((i) => flowerHead(-26 + i * 10 + random() * 5, -8 - random() * 24, 4.6, petal, petal === '#ffd034' ? '#e07a1e' : '#ffd034')).join('') : '');
  }

  const cloud = (color) => C(-42, -14, 22, color) + C(-12, -28, 30, color) + C(26, -20, 25, color) + C(50, -10, 15, color) + R(-62, -18, 126, 22, color, 11);

  function windmill(light, turn = 20) {
    return P('M-26 0l9-92h34l9 92z', '#fdf1da') + P('M10 0h16l-9-92h-9z', 'rgba(40,20,40,.1)') + P('M-21-90Q0-128 21-90z', '#c8503c') + P('M-9 0v-20q0-9 9-9t9 9v20z', '#8a5a33') + C(0, -56, 7, light.lit ? '#ffd86b' : '#8fc7dd')
      + G(0, -96, 1, range(4).map((i) => `<g transform="rotate(${i * 90})">${R(-2.5, -66, 5, 66, '#8a5a33')}${R(3, -64, 15, 46, '#fffdf5')}${L('M3-52h15M3-40h15M3-28h15', '#c9a97c', 2)}</g>`).join('') + C(0, 0, 6, '#5d4630'), turn);
  }

  function lighthouse(light) {
    return (light.lit ? P('M0-150L-230-205v90z', '#fff1a8', ' fill-opacity=".35"') + P('M0-150L230-190v64z', '#fff1a8', ' fill-opacity=".28"') : '')
      + P('M-24 0l8-130h32l8 130z', '#fffdf5') + P('M-22.500-24l2-34h41l2 34zM-19-82l2-34h34l2 34z', '#e23b3f') + P('M8 0h16l-8-130H6z', 'rgba(40,20,40,.1)') + R(-22, -138, 44, 9, '#5d6b78', 2) + R(-13, -162, 26, 25, '#ffe27a', 2) + L('M-13-162v24M0-162v24M13-162v24', '#5d6b78', 3) + P('M-19-161Q0-186 19-161z', '#c23b3f') + C(0, -178, 4, '#c23b3f') + P('M-9 0v-16q0-8 9-8t9 8v16z', '#8a5a33');
  }

  /** A balloon with a basket, for the empty sky of tall pictures. */
  function airship(random) {
    const colors = [['#e23b3f', '#fff4dc'], ['#8a3fd6', '#ffd034'], ['#2b7fc0', '#fff4dc'], ['#d6336c', '#ffd9a0'], ['#2a8f6a', '#ffe27a']][Math.floor(random() * 5)];
    return L('M-13-26L-24-62M13-26L24-62M-5-26l-6-34M5-26l6-34', '#7b5330', 2.4) + P('M-15-26h30l-4 24q-11 5-22 0z', '#c98f52') + L('M-14-18h28M-12-9h24', '#a3703c', 2.4)
      + P('M-26-62Q-66-104-58-144A60 58 0 0 1 58-144Q66-104 26-62z', colors[0]) + P('M-12-62Q-40-110-30-160-20-198 0-202 20-198 30-160 40-110 12-62z', colors[1]) + P('M-5-62Q-14-110-11-160-8-196 0-202 8-196 11-160 14-110 5-62z', colors[0]) + P('M-26-62h52l-2-7h-48z', '#7b5330') + S.shine('M-46-140q3-28 22-40', 7);
  }

  const fence = (width) => range(Math.round(width / 16)).map((i) => P(`M${i * 16} 0v-24l5-6 5 6v24z`, '#fffaf0')).join('') + R(-3, -19, width, 4, '#e7dcc6') + R(-3, -9, width, 4, '#e7dcc6');
  const tuft = (color) => L('M-8 0q-1-8-5-12M-2 0q0-10-1-17M4 0q1-9 5-14', color, 3);
  const stalk = (color, heart) => L('M0 0q-2-12 0-24', '#4c9a4a', 3) + E(6, -9, 7, 3, '#57ad55', -28) + flowerHead(0, -28, 9, color, heart);

  /* ---------- Whole pictures ---------- */

  /**
   * A landscape as SVG text.
   *   sky      one of SKIES; left out, the seed decides
   *   focus    the main thing: 'village', 'windmill', 'lighthouse', 'animal'; or the seed decides
   */
  function landscape({ seed = 1, width = 800, height = 600, sky, focus } = {}) {
    const random = rng(seed * 7919 + 13);
    const pick = (list) => list[Math.floor(random() * list.length)];
    const kind = sky || pick(Object.keys(SKIES));
    const light = SKIES[kind];
    const main = focus || pick(['village', 'village', 'windmill', 'lighthouse', 'animal', 'animal']);
    const id = `s${++serial}`;
    const [w, h] = [width, height];
    const unit = Math.min(w, h * 1.33) / 800; // things keep their size in tall pictures too
    let defs = gradient(`${id}a`, [[0, light.sky[0]], [0.6, light.sky[1]], [1, light.sky[2]]]);
    let o = R(0, 0, w, h * 0.75, `url(#${id}a)`);

    // The sky.
    const sunX = w * (0.16 + random() * 0.68);
    const sunY = h * (0.12 + random() * 0.1);
    if (kind === 'night') {
      for (let i = 0; i < 60; i++) o += C(random() * w, random() * h * 0.45, 1 + random() * 1.8, '#fff', ` fill-opacity="${Math.round((0.4 + random() * 0.6) * 10) / 10}"`);
      o += C(sunX, sunY, 60 * unit, '#fff6cf', ' fill-opacity=".18"') + C(sunX, sunY, 36 * unit, '#fff6cf') + C(sunX - 12 * unit, sunY - 8 * unit, 7 * unit, '#ecdfae') + C(sunX + 10 * unit, sunY + 11 * unit, 5 * unit, '#ecdfae');
    } else if (kind === 'evening') o += C(sunX, h * 0.4, 110 * unit, '#fff0c0', ' fill-opacity=".35"') + C(sunX, h * 0.4, 62 * unit, '#fff0c0');
    else if (kind !== 'rain') o += C(sunX, sunY, 74 * unit, '#fff6cf', ' fill-opacity=".5"') + C(sunX, sunY, 42 * unit, '#ffe169');
    for (let i = 0; i < (kind === 'rain' ? 9 : 4); i++) {
      const size = (0.7 + random() * 0.9) * unit;
      o += `<g opacity="${kind === 'rain' ? 0.92 : 0.86}">${G(((i + random()) / (kind === 'rain' ? 9 : 4)) * w, h * (0.07 + random() * 0.2), size * (kind === 'rain' ? 1.35 : 1), cloud(kind === 'rain' && i % 2 ? mix(light.cloud, '#6d8fa3', 0.35) : light.cloud), 0, random() < 0.5)}</g>`;
    }
    if (kind === 'day' && random() < 0.35) { // a rainbow
      const [cx, cy, r0] = [w * (0.3 + random() * 0.4), h * 0.62, w * 0.4];
      ['#e23b3f', '#ff9a3c', '#ffd034', '#57ad55', '#3f86d8', '#8a3fd6'].forEach((color, i) => { o += `<circle cx="${cx}" cy="${cy}" r="${r0 - i * 11 * unit}" fill="none" stroke="${color}" stroke-width="${12 * unit}" stroke-opacity=".5"/>`; });
    }

    if (h > w * 1.1) { // tall pictures have much sky, so something flies there
      const many = 2 + Math.floor(random() * 2);
      for (let i = 0; i < many; i++) {
        const [x, y] = [w * ((i + 0.25 + random() * 0.5) / many), h * (0.25 + random() * 0.17)];
        if (kind === 'rain' || random() < 0.35) o += G(x, y, (0.7 + random() * 0.3) * unit, thing(kind === 'night' ? 'owl' : random() < 0.5 ? 'kite' : 'bird'), (random() - 0.5) * 16, random() < 0.5);
        else o += G(x, y + 60 * unit, (0.62 + random() * 0.4) * unit, airship(random), (random() - 0.5) * 8);
      }
    }

    /** A line of hills: gives the ground's height at every place and its shape. */
    function hills(base, high, waves) {
      const [p1, p2, p3] = [random() * 6.3, random() * 6.3, random() * 6.3];
      const at = (x) => base - high * (Math.sin((x / w) * waves + p1) * 0.55 + Math.sin((x / w) * waves * 2.3 + p2) * 0.28 + Math.sin((x / w) * waves * 4.1 + p3) * 0.08);
      let d = `M0 ${h}L0 ${at(0).toFixed(1)}`;
      for (let x = 20; x < w + 20; x += 20) d += `L${Math.min(x, w)} ${at(Math.min(x, w)).toFixed(1)}`;
      return { at, d: `${d}L${w} ${h}z` };
    }

    const peaks = hills(h * 0.47, h * 0.12, 5);
    o += P(peaks.d, mix(light.far, light.sky[1], 0.35));
    const far = hills(h * 0.53, h * 0.07, 7);
    o += P(far.d, light.far);
    if (main !== 'lighthouse') for (let i = 0; i < 16; i++) { const x = random() * w; o += G(x, far.at(x) + 4, (0.2 + random() * 0.12) * unit, tree(random, { ...light, tree: light.tree.map((c) => mix(c, light.far, 0.62)) }, 0)); }

    const layer = (ground, color, name) => {
      defs += gradient(`${id}${name}`, [[0, mix(color, '#ffffff', 0.14)], [0.5, color], [1, mix(color, '#123040', 0.12)]]);
      return P(ground.d, `url(#${id}${name})`);
    };
    const back = hills(h * 0.62, h * 0.05, 6);
    const things = []; // { y, svg } of one layer, drawn from back to front
    const flush = () => { o += things.sort((a, b) => a.y - b.y).map((t) => t.svg).join(''); things.length = 0; };
    const put = (x, y, size, svg, flip = false, shadow = 40) => things.push({ y, svg: (shadow ? E(x, y, shadow * size, shadow * size * 0.17, 'rgba(20,40,50,.2)') : '') + G(x, y, size, svg, 0, flip) });

    if (main === 'lighthouse') { // the sea instead of hills
      const y = h * 0.56;
      defs += gradient(`${id}w`, [[0, mix('#5fb4d8', light.sky[1], 0.45)], [1, mix('#2f86b8', light.sky[0], 0.35)]]);
      o += R(0, y, w, h - y, `url(#${id}w)`);
      for (let i = 0; i < 26; i++) { const [x, v] = [random() * w, y + 8 + random() * h * 0.24]; o += L(`M${x.toFixed(0)} ${v.toFixed(0)}q${8 * unit}-${5 * unit} ${16 * unit} 0t${16 * unit} 0`, '#fff', 2.4 * unit, ' stroke-opacity=".5"'); }
      o += G(w * (0.2 + random() * 0.2), y + h * 0.1, 0.7 * unit, thing('boat')) + G(w * (0.55 + random() * 0.15), y + h * 0.035, 0.36 * unit, thing('boat'), 0, true);
      const rx = w * 0.8;
      o += E(rx, y + h * 0.14, 150 * unit, 34 * unit, mix('#8c8f94', light.sky[0], 0.15)) + E(rx, y + h * 0.125, 128 * unit, 24 * unit, light.grass[1]);
      o += G(rx, y + h * 0.125, 1.25 * unit, lighthouse(light)) + G(rx - 74 * unit, y + h * 0.137, 0.62 * unit, house(random, light)) + G(rx + 70 * unit, y + h * 0.137, 0.55 * unit, tree(random, light, 1));
    } else {
      o += layer(back, light.grass[0], 'b');
      if (main === 'windmill') { const x = w * (0.22 + random() * 0.56); put(x, back.at(x) + 12, 1.45 * unit, windmill(light, 12 + random() * 60)); }
      const homes = main === 'village' ? 7 : 3;
      const from = random() * 0.12;
      for (let i = 0; i < homes; i++) { const x = w * (from + ((i + 0.3 + random() * 0.4) / homes) * 0.95); put(x, back.at(x) + (10 + random() * 26) * unit, (0.62 + random() * 0.18) * unit, house(random, light)); }
      for (let i = 0; i < 9; i++) { const x = random() * w; put(x, back.at(x) + (2 + random() * 26) * unit, (0.42 + random() * 0.24) * unit, tree(random, light)); }
      flush();
    }

    // The middle, with a path or a pond.
    const mid = hills(h * 0.755, h * 0.035, 5);
    o += layer(mid, light.grass[1], 'm');
    const pond = random() < 0.6 && main !== 'lighthouse';
    const wet = { x: w * (0.25 + random() * 0.5), y: h * 0.84, rx: w * 0.23, ry: h * 0.055 };
    if (pond) {
      const water = mix(light.snow ? '#bfe0ef' : '#5fb4d8', light.sky[0], 0.3);
      o += E(wet.x, wet.y + 5 * unit, wet.rx + 9 * unit, wet.ry + 7 * unit, mix(light.grass[2], '#8a6b45', 0.35)) + E(wet.x, wet.y, wet.rx, wet.ry, water) + E(wet.x - wet.rx * 0.2, wet.y - wet.ry * 0.3, wet.rx * 0.6, wet.ry * 0.4, mix(water, '#ffffff', 0.3));
      if (!light.snow) { for (let i = 0; i < 4; i++) { const [x, y] = [wet.x + (random() - 0.5) * wet.rx * 1.4, wet.y + (random() - 0.2) * wet.ry * 0.9]; o += E(x, y, 13 * unit, 5 * unit, '#4f9a4a') + (i % 2 ? G(x, y, 0.5 * unit, flowerHead(0, -4, 11, '#ffd3e4')) : ''); } }
      if (random() < 0.8) o += G(wet.x + wet.rx * 0.2, wet.y + wet.ry * 0.25, 0.62 * unit, thing('duck'), 0, random() < 0.5) + G(wet.x - wet.rx * 0.32, wet.y + wet.ry * 0.5, 0.34 * unit, thing('duck'));
    } else {
      const x = w * (0.3 + random() * 0.4);
      const sand = mix(light.snow ? '#e8ddcf' : '#ead9ae', light.sky[0], light.shade);
      o += P(`M${x - 12 * unit} ${mid.at(x) + 1}q${60 * unit} ${h * 0.05} ${-10 * unit} ${h * 0.1}T${x - 130 * unit} ${h}h${190 * unit}q${30 * unit}-${h * 0.08} ${20 * unit}-${h * 0.13}T${x + 14 * unit} ${mid.at(x) + 1}z`, sand);
    }
    const free = (x, y, pad = 1.1) => !pond || ((x - wet.x) / (wet.rx * pad)) ** 2 + ((y - wet.y) / (wet.ry * pad * 1.6)) ** 2 > 1;
    if (main === 'village' || random() < 0.5) {
      const x = random() < 0.5 ? w * (0.04 + random() * 0.12) : w * (0.84 + random() * 0.12);
      put(x, mid.at(x) + 34 * unit, 1.32 * unit, house(random, light));
      put(x + 82 * unit, mid.at(x) + 38 * unit, 0.8 * unit, tree(random, light, 1));
    }
    for (let i = 0; i < 6; i++) { const x = random() * w; const y = mid.at(x) + (6 + random() * 44) * unit; if (free(x, y)) put(x, y, (0.78 + random() * 0.34) * unit, tree(random, light)); }
    for (let i = 0; i < 5; i++) { const x = random() * w; const y = mid.at(x) + (20 + random() * 60) * unit; if (free(x, y)) put(x, y, (0.6 + random() * 0.3) * unit, bush(random, light)); }
    if (random() < 0.6) { const x = w * random() * 0.6; const y = mid.at(x + 60) + 30 * unit; if (free(x + 60 * unit, y, 1.3)) put(x, y, 0.95 * unit, fence(170), false, 0); }
    flush();

    // In front: grass, flowers and somebody who lives here.
    const front = hills(h * 0.93, h * 0.022, 7);
    o += layer(front, light.grass[2], 'f');
    if (main === 'animal' || random() < 0.65) {
      const who = pick(['cat', 'hedgehog', 'frog', 'mole', 'snail', 'owl', 'mouse', 'duck']);
      const x = w * (0.2 + random() * 0.6);
      const size = (main === 'animal' ? 2.1 : 1.15) * unit;
      put(x, front.at(x) + 26 * unit, size, thing(who), random() < 0.5, 46);
      if (main === 'animal') put(x + (random() < 0.5 ? -1 : 1) * 135 * unit, front.at(x) + 30 * unit, 1.1 * unit, thing(pick(['mushroom', 'umbrella', 'ball', 'lantern', 'basket', 'kite', 'boot', 'can'])), false, 34);
      if (kind === 'rain' && main === 'animal') things.push({ y: 1e5, svg: G(x + 6 * unit, front.at(x) - 92 * unit, 2.2 * unit, thing('umbrella'), 6) });
    }
    for (let i = 0; i < 22; i++) { const x = random() * w; put(x, front.at(x) + random() * h * 0.07, (0.8 + random() * 0.6) * unit, tuft(mix(light.grass[3], '#ffffff', random() * 0.2)), false, 0); }
    if (!light.snow) {
      const petals = [pick(['#ff86bf', '#e23b3f']), pick(['#ffffff', '#ffd034']), pick(['#8a3fd6', '#4aa3df'])];
      for (let i = 0; i < 26; i++) { const x = random() * w; const c = petals[Math.floor(random() * 3)]; put(x, front.at(x) + (4 + random() * h * 0.08), (0.75 + random() * 0.6) * unit, stalk(c, c === '#ffd034' ? '#c9722a' : '#ffd034'), random() < 0.5, 0); }
    }
    flush();
    if (kind !== 'night' && kind !== 'rain' && !light.snow) for (let i = 0; i < 2; i++) o += G(w * (0.15 + random() * 0.7), h * (0.55 + random() * 0.25), 0.34 * unit, thing(random() < 0.6 ? 'butterfly' : 'bee'), (random() - 0.5) * 30);
    if (kind === 'rain') for (let i = 0; i < 90; i++) { const [x, y] = [random() * w * 1.1, random() * h]; o += `<path d="M${x.toFixed(0)} ${y.toFixed(0)}l${(-6 * unit).toFixed(1)} ${(26 * unit).toFixed(1)}" stroke="#eef7fa" stroke-width="${(2.4 * unit).toFixed(1)}" stroke-opacity=".5" stroke-linecap="round"/>`; }
    if (light.snow) for (let i = 0; i < 90; i++) o += C(random() * w, random() * h, (1.6 + random() * 3) * unit, '#fff', ' fill-opacity=".85"');
    if (kind === 'night') { o += R(0, 0, w, h, '#0c1440').replace('/>', ' fill-opacity=".2"/>'); for (let i = 0; i < 14; i++) { const [x, y] = [random() * w, h * (0.6 + random() * 0.35)]; o += C(x, y, 9 * unit, '#fff1a8', ' fill-opacity=".25"') + C(x, y, 3 * unit, '#fff6cf'); } }
    if (kind === 'evening') o += R(0, 0, w, h, '#ff8a5c').replace('/>', ' fill-opacity=".1"/>');
    return S.wrap(w, h, `<defs>${defs}</defs>${o}`);
  }

  Object.assign(S, { SKIES, mix, gradient, house, tree, bush, cloud, windmill, lighthouse, airship, fence, tuft, stalk, landscape });
  return S;
});
