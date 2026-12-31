/* Draws balls and what happens to them, for Cloudburst and Grumpy Cloud. One unit is one ball. */
(function (root) {
  'use strict';

  const C = root.Comb;
  const PALETTE = [['red', '#e23b3f'], ['yellow', '#ffd034'], ['blue', '#2b5ce0'], ['aqua', '#2fd0bd'], ['purple', '#8a3fd6'], ['pink', '#ff86bf']].map(([name, hex]) => ({ name, hex }));
  // One mark per colour, drawn in a 2 x 2 box round 0, 0. Same as in Sun Shower.
  const SYMBOLS = [
    'M-.8 0a.8 .8 0 1 0 1.6 0a.8 .8 0 1 0 -1.6 0z', 'M0 -.85L.9 .7H-.9z', 'M-.7 -.7h1.4v1.4h-1.4z', 'M-.28 -.85h.56v.57h.57v.56h-.57v.57h-.56v-.57h-.57v-.56h.57z',
    'M0 -.95L.75 0L0 .95L-.75 0z', 'M0 .85L-.8 0A.45 .45 0 0 1 0 -.5A.45 .45 0 0 1 .8 0z',
  ].map((d) => new Path2D(d));
  const INK = '#12323b';

  /** `ground` is where falling balls end. */
  root.createPaint = function (ctx, ground) {
    const reduced = root.matchMedia('(prefers-reduced-motion: reduce)');
    let symbols = false;
    let pops = [];
    let falls = [];
    let drops = [];
    let words = [];
    let clock = 0;

    function ball(x, y, color, scale = 1) {
      const r = 0.475 * scale;
      if (color === C.SUN) { sun(x, y, r); return; }
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 7);
      ctx.fillStyle = PALETTE[color].hex;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, y, r * 0.74, Math.PI * 1.12, Math.PI * 1.62);
      ctx.lineWidth = r * 0.2;
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(255,255,255,.55)';
      ctx.stroke();
      if (!symbols) return;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(r * 0.42, r * 0.42);
      ctx.fillStyle = color === 2 || color === 4 ? 'rgba(255,255,255,.85)' : 'rgba(8,24,30,.72)';
      ctx.fill(SYMBOLS[color]);
      ctx.restore();
    }
    function sun(x, y, r) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(reduced.matches ? 0 : clock * 0.7);
      ctx.fillStyle = '#ff9d1e';
      ctx.beginPath();
      for (let i = 0; i < 20; i++) { const a = (i * Math.PI) / 10; ctx.lineTo(Math.cos(a) * r * (i % 2 ? 0.8 : 1.12), Math.sin(a) * r * (i % 2 ? 0.8 : 1.12)); }
      ctx.fill();
      ctx.restore();
      ctx.beginPath();
      ctx.arc(x, y, r * 0.76, 0, 7);
      ctx.fillStyle = '#ffe45c';
      ctx.fill();
      ctx.fillStyle = INK;
      for (const side of [-1, 1]) { ctx.beginPath(); ctx.arc(x + side * r * 0.27, y - r * 0.1, r * 0.09, 0, 7); ctx.fill(); }
      ctx.beginPath();
      ctx.arc(x, y + r * 0.06, r * 0.3, 0.4, Math.PI - 0.4);
      ctx.lineWidth = r * 0.1;
      ctx.lineCap = 'round';
      ctx.strokeStyle = INK;
      ctx.stroke();
    }

    /** Dots along a path [[x, y], ...] and a ring where the ball would stay. */
    function aim({ path, x, y }, color, line, accent) {
      ctx.fillStyle = line;
      let carry = 0.8;
      for (let i = 1; i < path.length; i++) {
        const [[ax, ay], [bx, by]] = [path[i - 1], path[i]];
        const length = Math.hypot(bx - ax, by - ay);
        for (; carry < length - 0.2; carry += 0.44) { ctx.beginPath(); ctx.arc(ax + ((bx - ax) * carry) / length, ay + ((by - ay) * carry) / length, 0.08, 0, 7); ctx.fill(); }
        carry = Math.max(0.2, carry - length);
      }
      ctx.beginPath();
      ctx.arc(x, y, 0.43, 0, 7);
      ctx.globalAlpha = 0.4;
      ctx.fillStyle = PALETTE[color].hex;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.lineWidth = 0.08;
      ctx.strokeStyle = accent;
      ctx.stroke();
    }

    /** The ball in hand and the next one; `slide` 0 to 1 while it moves up. */
    function hand({ x, y }, now, next, slide, line) {
      const s = 1 - (1 - slide) ** 3;
      const nx = x - 2.1;
      ctx.beginPath();
      ctx.arc(x, y, 0.64, 0.25, Math.PI - 0.25);
      ctx.lineWidth = 0.13;
      ctx.lineCap = 'round';
      ctx.strokeStyle = line;
      ctx.stroke();
      ctx.lineWidth = 0.08;
      ctx.stroke(new Path2D(`M${x - 0.98} ${y - 0.16}h-.44l.13 -.13m-.13 .13l.13 .13M${x - 1.42} ${y + 0.2}h.44l-.13 -.13m.13 .13l-.13 .13`));
      ball(nx, y + 0.06, next, 0.72 * s);
      ball(nx + (x - nx) * s, y + 0.06 * (1 - s), now, 0.72 + 0.28 * s);
    }

    function burst({ x, y, popped, fallen, points, chain }) {
      if (points) words.push({ x: Math.max(1.2, Math.min(C.COLS - 1.2, x)), y, t: 0, text: `+${points}`, more: chain > 1 ? `${Math.min(5, chain)}×` : '' });
      if (reduced.matches) return;
      for (const [a, b, c] of popped) pops.push({ x: a, y: b, c, t: -Math.hypot(a - x, b - y) * 0.045 });
      for (const [a, b, c] of fallen) falls.push({ x: a, y: b, c, wait: 0.1 + Math.hypot(a - x, b - y) * 0.02, vx: (Math.random() - 0.5) * 3, vy: -1 - Math.random() * 2 });
    }
    function splash(x, y, color, n, force = 1) {
      if (reduced.matches) return;
      const fill = color === C.SUN ? '#ffc021' : typeof color === 'string' ? color : PALETTE[color].hex;
      for (let i = 0; i < n; i++) drops.push({ x, y, fill, vx: (Math.random() - 0.5) * 7 * force, vy: (-1 - Math.random() * 4) * force, r: 0.05 + Math.random() * 0.07, life: 0.35 + Math.random() * 0.25 });
    }

    /** The sun that comes out after winning, `k` from 0 to 1. */
    function sunshine(x, y, k) {
      const r = 1.9 * k;
      ctx.save();
      ctx.translate(x, y);
      ctx.save();
      ctx.rotate(reduced.matches ? 0 : clock * 0.3);
      ctx.fillStyle = '#ffc021';
      for (let i = 0; i < 12; i++) { ctx.rotate(Math.PI / 6); ctx.beginPath(); ctx.moveTo(-0.36, -r - 0.14); ctx.lineTo(0, -r - 1.1 * k); ctx.lineTo(0.36, -r - 0.14); ctx.fill(); }
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, 7);
      ctx.fill();
      ctx.restore();
      ctx.scale(k, k);
      ctx.fillStyle = ctx.strokeStyle = INK;
      for (const side of [-1, 1]) { ctx.beginPath(); ctx.arc(side * 0.65, -0.3, 0.15, 0, 7); ctx.fill(); }
      ctx.beginPath();
      ctx.arc(0, 0.1, 0.85, 0.5, Math.PI - 0.5);
      ctx.lineWidth = 0.14;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.restore();
    }

    /** Moves everything on and draws it. */
    function effects(dt, ink, panel) {
      clock += dt;
      for (const p of pops) {
        const before = p.t;
        p.t += dt;
        if (p.t < 0) { ball(p.x, p.y, p.c); continue; }
        if (before < 0) splash(p.x, p.y, p.c, p.c === C.SUN ? 12 : 4);
        const k = Math.min(1, p.t / 0.18);
        ctx.globalAlpha = 1 - k;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 0.475 * (1 + k * (p.c === C.SUN ? 2.4 : 0.45)), 0, 7);
        ctx.lineWidth = 0.2 * (1 - k) + 0.02;
        ctx.strokeStyle = p.c === C.SUN ? '#ffc021' : PALETTE[p.c].hex;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      pops = pops.filter((p) => p.t < 0.18);
      for (const f of falls) {
        if ((f.wait -= dt) <= 0) {
          f.vy += 34 * dt;
          f.x += f.vx * dt;
          f.y += f.vy * dt;
          if (f.y > ground) splash(f.x, ground, f.c, 5, 0.8);
        }
        if (f.y <= ground) ball(f.x, f.y, f.c);
      }
      falls = falls.filter((f) => f.y <= ground);
      for (const d of drops) {
        d.vy += 16 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.life -= dt;
        ctx.globalAlpha = Math.max(0, Math.min(1, d.life * 4));
        ctx.fillStyle = d.fill;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, 7);
        ctx.fill();
      }
      drops = drops.filter((d) => d.life > 0);
      for (const w of words) {
        w.t += dt;
        ctx.globalAlpha = Math.max(0, Math.min(1, (1.1 - w.t) * 3));
        ctx.font = '700 0.62px "Bricolage Grotesque", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 0.2;
        ctx.strokeStyle = panel;
        ctx.fillStyle = ink;
        const text = w.more ? `${w.text}  ${w.more}` : w.text;
        const y = w.y - (reduced.matches ? 0 : w.t * 0.9);
        ctx.strokeText(text, w.x, y);
        ctx.fillText(text, w.x, y);
      }
      words = words.filter((w) => w.t < 1.1);
      ctx.globalAlpha = 1;
    }

    return {
      ball, aim, hand, sunshine, burst, splash, effects,
      word(text, x, y) { words.push({ text, x, y, t: 0 }); },
      busy: () => pops.length + falls.length + drops.length + words.length > 0,
      clear() { pops = []; falls = []; drops = []; words = []; },
      setSymbols(on) { symbols = on; },
    };
  };
  root.Balls = { PALETTE, INK };
})(window);
