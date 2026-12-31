/* The fish as 3D shapes, all made the same way: a body drawn along a line, painted by a small rule, and fins. */
(function (root) {
  'use strict';

  const { Shape, unit, create, place } = root.Solid;
  const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

  // high and wide: size of the body for a length of 1; thick: where it is thickest; skin(t, up): the colour, t from
  // mouth to tail, up from -1 (belly) to 1 (back).
  const LOOK = {
    perch: { high: 0.31, wide: 0.42, back: '#6d8c35', side: '#a9c254', belly: '#f3f0cc', fin: '#f0793a', skin: (t, up, c) => (up > -0.35 && Math.sin(t * 34) > 0.35 && t > 0.22 && t < 0.85 ? rgb('#567327') : c) },
    goldfish: { high: 0.4, wide: 0.55, back: '#f2701c', side: '#ff9130', belly: '#ffdca6', fin: '#ffb03c', tail: 1.35 },
    trout: { high: 0.27, wide: 0.5, back: '#6b7f95', side: '#a7b6c4', belly: '#f6eaee', fin: '#8a6f9a', skin: (t, up, c) => (Math.abs(up + 0.05) < 0.22 ? rgb('#ef7fa0') : up > 0.15 && Math.sin(t * 61) * Math.sin(up * 11) > 0.55 ? rgb('#46566c') : c) },
    carp: { high: 0.36, wide: 0.55, back: '#7a5a26', side: '#b98b3d', belly: '#f0dca4', fin: '#a3562c', skin: (t, up, c) => (up > -0.4 && Math.sin(t * 48) * Math.sin(up * 13) > 0.5 ? mix(c, rgb('#8a6426'), 0.6) : c) },
    rainfish: { high: 0.34, wide: 0.45, back: '#e2433f', side: '#ffd034', belly: '#4a8fe8', fin: '#8f5fe0', skin: (t, up) => rgb(['#8f5fe0', '#4a8fe8', '#3fc08a', '#ffd034', '#ff8a3c', '#e2433f'][Math.max(0, Math.min(5, Math.floor((up + 1) * 3)))]) },
    pike: { high: 0.18, wide: 0.6, back: '#48663a', side: '#7c9a55', belly: '#eef0cf', fin: '#b5683a', nose: 1.8, skin: (t, up, c) => (up > -0.5 && Math.sin(t * 45 + up * 4) * Math.cos(up * 9) > 0.55 ? rgb('#d5dc95') : c) },
    eel: { high: 0.11, wide: 0.8, back: '#3e5a50', side: '#5b8371', belly: '#c5d8a8', fin: '#4d7363', long: true },
    moonfish: { high: 0.72, wide: 0.24, back: '#d9c878', side: '#fff3bc', belly: '#fffbe6', fin: '#c9b45f', skin: (t, up, c) => (Math.sin(t * 13 + 1) * Math.sin(up * 6 + 2) > 0.62 ? rgb('#e6d284') : c) },
    catfish: { high: 0.27, wide: 0.9, back: '#4a4656', side: '#6f6a7c', belly: '#d8cfd3', fin: '#565164', nose: 0.6, beard: true },
    koi: { high: 0.33, wide: 0.55, back: '#ffb81c', side: '#ffcb3d', belly: '#fff6d8', fin: '#ffe89a', tail: 1.3, skin: (t, up, c) => (Math.sin(t * 11 + up * 2) * Math.cos(t * 5 - up * 3) > 0.42 && up > -0.5 ? rgb('#fffdf2') : c) },
  };

  /** A fish of length 1 that looks to +x, its middle at 0. */
  function fish(id) {
    const f = LOOK[id];
    const s = new Shape();
    const [n, m] = [f.long ? 34 : 26, 18];
    const [back, side, belly] = [f.back, f.side, f.belly].map(rgb);
    const end = 0.84; // then comes the tail
    const size = (t) => { const k = t / end; return f.high / 2 * (f.long ? Math.min(1, Math.sqrt(k * 9)) * Math.sqrt(Math.max(0, 1 - k * 0.9)) : Math.max(0.16 * (k > 0.6 ? 1 : 0), Math.sin(Math.PI * k ** (0.62 * (f.nose || 1) ** 0.5)) ** 0.8)); };
    const at = (i, k) => {
      const t = (i / n) * end;
      const r = size(t);
      const a = (k / m) * Math.PI * 2;
      return [0.5 - t, Math.cos(a) * r + (f.long ? Math.sin(t * 10) * 0.035 * t * 1.6 : 0), Math.sin(a) * r * f.wide * (1 - 0.45 * (t / end) ** 2)];
    };
    const normal = (i, k) => { const [a, b, c, d] = [at(Math.max(0, i - 1), k), at(Math.min(n, i + 1), k), at(i, k - 1), at(i, k + 1)]; const [p, q] = [a.map((v, j) => v - b[j]), c.map((v, j) => v - d[j])]; const x = root.Solid.cross(q, p); const a0 = (k / m) * Math.PI * 2; const out = x[1] * Math.cos(a0) + x[2] * Math.sin(a0) < 0 ? -1 : 1; return unit(x.map((v) => v * out)); };
    const color = (i, k) => {
      const t = (i / n) * end;
      const up = Math.cos((k / m) * Math.PI * 2);
      const c = up > 0.1 ? mix(side, back, Math.min(1, (up - 0.1) * 1.3)) : mix(side, belly, Math.min(1, (0.1 - up) * 1.7));
      return f.skin ? f.skin(t, up, c) : c;
    };
    for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) for (const [a, b] of [[i, k], [i + 1, k], [i + 1, k + 1], [i, k], [i + 1, k + 1], [i, k + 1]]) { s.color = color(a, b); s.point(at(a, b), normal(a, b)); }
    // Fins are flat; both sides are seen.
    s.ink(f.fin);
    const h = f.high;
    const x = 0.5 - end;
    const w = (f.tail || 1) * Math.max(0.2, Math.min(0.32, h * 0.62));
    if (f.long) { for (let i = 6; i < n; i++) { const [g, j] = [i, i + 1].map((v) => Math.min(1, (v - 6) / 6) * 0.036); const [a, b] = [at(i, 0), at(i + 1, 0)]; s.quad(a, b, [b[0], b[1] + j, 0], [a[0], a[1] + g, 0]); const [c, d] = [at(i, m / 2), at(i + 1, m / 2)]; s.quad(c, d, [d[0], d[1] - j, 0], [c[0], c[1] - g, 0]); } const [q] = [at(n, 0)]; s.tri([x + 0.01, q[1] + 0.035, 0], [x + 0.01, q[1] - 0.05, 0], [x - 0.09, q[1] - 0.02, 0]); } else {
      s.tri([x + 0.03, 0.02, 0], [x - 0.17, w * 0.5, 0], [x - 0.1, 0, 0]).tri([x + 0.03, -0.02, 0], [x - 0.17, -w * 0.5, 0], [x - 0.1, 0, 0]).tri([x + 0.03, 0.02, 0], [x + 0.03, -0.02, 0], [x - 0.1, 0, 0]);
      const top = size(0.36) * 0.9;
      const rear = size(0.62) * 0.85;
      s.quad([0.22, top, 0], [0.1, top + h * 0.34 + 0.02, 0], [-0.1, rear + h * 0.24, 0], [-0.13, rear, 0]);
      s.quad([-0.06, -size(0.56) * 0.9, 0], [-0.13, -size(0.6) - h * 0.24, 0], [-0.19, -rear - h * 0.08, 0], [-0.18, -rear * 0.7, 0]);
      for (const z of [-1, 1]) { const o = size(0.3) * f.wide * 0.9 * z; s.tri([0.2, -h * 0.12, o], [0.05, -h * 0.34, o + z * 0.09], [0.04, -h * 0.1, o + z * 0.05]); }
    }
    const e = Math.max(0.021, Math.min(0.036, h * 0.12));
    const t = f.long ? 0.05 : 0.11 * (f.nose || 1);
    for (const z of [-1, 1]) {
      const r = size(t);
      const p = [0.5 - t, r * 0.32, r * f.wide * 0.86 * z];
      s.ink('#ffffff').ball(...p, e, { n: 10 }).ink('#12232b').ball(p[0] + e * 0.35, p[1], p[2] + e * 0.55 * z, e * 0.62, { n: 8 });
    }
    if (f.beard) { s.ink(f.back); for (const z of [-1, 1]) for (const [a, b] of [[0.1, 0.12], [0.03, 0.06]]) s.tri([0.47, -0.03, 0.03 * z], [0.46, -0.05, 0.04 * z], [0.5 - a, -0.12, (0.06 + b) * z]); }
    return s;
  }

  const LOST = {
    /** An old boot, and other things that lie in every lake. */
    boot: () => new Shape().ink('#8a5a33').pillar(-0.12, -0.05, 0, 0.17, 0.19, 0.5, 12).ball(0.12, -0.08, 0, 0.18, { tall: 0.8, n: 12 }).box(0, -0.2, 0, 0.36, 0.16, 0.3).ink('#4a2f1a').box(0.03, -0.26, 0, 0.56, 0.07, 0.34).ink('#e2504a').pillar(-0.12, 0.38, 0, 0.2, 0.2, 0.06, 12),
  };

  /** Pictures of all fish, for the book and the list of wanted ones: { id: address of the picture }. */
  function pictures(ids) {
    const canvas = document.createElement('canvas');
    canvas.width = 264;
    canvas.height = 180;
    const solid = create(canvas, { alpha: true, shadow: 64 });
    const out = {};
    if (!solid) return out;
    for (const id of ids) {
      const f = LOOK[id];
      const s = f.high > 0.6 ? 0.82 : f.long ? 1.02 : 1;
      solid.draw([{ mesh: solid.mesh(fish(id)), at: place(0, f.beard ? 0.03 : 0, 0, { ry: -0.42, s }), shine: 0.35, shade: 'none' }], { eye: [0, 0.32, 2.2], to: [0, 0, 0], angle: 0.42, sun: [0.3, 1, 0.8], sunC: '#a89c84', skyC: '#b2bcc4', lowC: '#808a8c', haze: '#ffffff', far: 999 });
      out[id] = canvas.toDataURL('image/png');
    }
    const lose = solid.gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    return out;
  }

  root.Fish = { shape: fish, LOOK, LOST, pictures };
})(window);
