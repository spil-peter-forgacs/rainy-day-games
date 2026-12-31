/* Draws the caterpillar on its tiles, the sliding lines and the small picture of how it should be. */
(function (root) {
  'use strict';

  const L = root.Logic;
  const TURN = Math.PI * 2;
  const FONT = '"Bricolage Grotesque", sans-serif';
  const COLOURS = [[122, 196, 70], [255, 208, 52], [255, 138, 60], [240, 84, 140], [146, 86, 214], [64, 134, 232], [54, 200, 190]];

  root.createView = function (canvas) {
    const ctx = canvas.getContext('2d');
    const reduced = root.matchMedia('(prefers-reduced-motion: reduce)');
    let level = null;
    let state = null;
    let numbers = false;
    let theme = {};
    let cell = 60;
    let [left, top] = [0, 0];
    let small = { x: 0, y: 0, k: 0 };
    let sheet = null; // the finished picture, all tiles together
    let slide = null; // { line, by, goal, done } in tiles; `goal` undefined while a finger holds it
    let hint = null; // { line, by }
    let cursor = null; // place, for the keyboard
    let party = 0; // seconds since it was finished, or 0
    let [frame, last, clock] = [0, 0, 0];

    const colour = (k) => { // along the body, 0 at the head
      const f = k * (COLOURS.length - 1);
      const i = Math.min(COLOURS.length - 2, Math.floor(f));
      return COLOURS[i].map((a, j) => Math.round(a + (COLOURS[i + 1][j] - a) * (f - i)));
    };
    const css = (c, by = 0) => `rgb(${c.map((a) => Math.max(0, Math.min(255, Math.round(a + by)))).join()})`;

    /** The whole picture in units of one tile, on any canvas; `wave` lets it wriggle. */
    function paint(g, wave = 0) {
      const { w, h, path } = level;
      const random = L.rng(level.number + 5);
      const disc = (x, y, r, fill) => { g.beginPath(); g.arc(x, y, r, 0, TURN); g.fillStyle = fill; g.fill(); };
      for (let i = 0; i < w * h; i++) {
        const [x, y] = [i % w, Math.floor(i / w)];
        g.fillStyle = (x + y) % 2 ? '#3f7d4e' : '#48895a';
        g.fillRect(x, y, 1.01, 1.01);
        g.strokeStyle = 'rgba(255,255,255,.12)'; // a leaf vein
        g.lineWidth = 0.035;
        g.beginPath();
        g.moveTo(x + 0.08, y + 0.92);
        g.lineTo(x + 0.92, y + 0.08);
        g.stroke();
        for (let k = 0; k < 2; k++) { // flowers in the corners
          const [fx, fy] = [x + (random() < 0.5 ? 0.13 : 0.87), y + (random() < 0.5 ? 0.13 : 0.87)];
          if (random() < 0.45) continue;
          const petal = ['#fff', '#ffd9ec', '#fff2b0'][Math.floor(random() * 3)];
          for (let a = 0; a < 5; a++) disc(fx + Math.cos(a * 1.257) * 0.05, fy + Math.sin(a * 1.257) * 0.05, 0.038, petal);
          disc(fx, fy, 0.03, '#f0a020');
        }
      }
      const n = path.length;
      const at = (i) => { const p = path[i]; return [(p % w) + 0.5, Math.floor(p / w) + 0.5]; };
      const thick = (k) => 0.31 - 0.12 * Math.max(0, (k - 0.75) / 0.25); // thinner at the tail
      const dots = [];
      for (let i = 0; i < n - 1; i++) {
        const [[x0, y0], [x1, y1]] = [at(i), at(i + 1)];
        for (let s = 0; s < 2; s++) { // one segment on the tile, one across the edge
          const k = (i + s / 2) / (n - 1);
          const sway = Math.sin(wave * 9 - k * 22) * 0.05 * Math.min(1, wave * 2);
          dots.push([x0 + ((x1 - x0) * s) / 2 + (y1 - y0) * sway, y0 + ((y1 - y0) * s) / 2 + (x1 - x0) * sway, k, x1 - x0, y1 - y0]);
        }
      }
      const [tx, ty] = at(n - 1);
      dots.push([tx, ty, 1, tx - at(n - 2)[0], ty - at(n - 2)[1]]);
      for (const [x, y, k, dx, dy] of dots) for (const s of [-1, 1]) disc(x + dy * s * thick(k) * 0.98, y + dx * s * thick(k) * 0.98, 0.065, '#2b3d2f'); // feet
      for (let i = dots.length - 1; i >= 0; i--) { // the head lies on top
        const [x, y, k] = dots[i];
        const c = colour(k);
        const r = thick(k);
        disc(x, y, r + 0.025, css(c, -70));
        disc(x, y, r, css(c, i % 2 ? -14 : 0));
        disc(x - r * 0.3, y - r * 0.35, r * 0.32, 'rgba(255,255,255,.3)');
      }
      const [hx, hy] = at(0); // the face looks away from the body
      const [bx, by] = at(1);
      g.save();
      g.translate(hx, hy);
      g.lineCap = 'round';
      g.lineWidth = 0.035;
      g.strokeStyle = '#2b3d2f';
      const tilt = (hx - bx) * 0.05;
      for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 0.1, -0.28); g.quadraticCurveTo(s * 0.13, -0.4, s * 0.21, -0.42); g.stroke(); disc(s * 0.21, -0.42, 0.045, '#e23b3f'); }
      disc(0, 0, 0.37, css(colour(0), -70));
      disc(0, 0, 0.345, css(colour(0), 10));
      disc(-0.12, -0.17, 0.08, 'rgba(255,255,255,.35)');
      for (const s of [-1, 1]) { disc(s * 0.12 + tilt, -0.05, 0.095, '#fff'); disc(s * 0.12 + tilt * 1.7, -0.04 + (hy - by) * 0.02, 0.05, '#12323b'); disc(s * 0.22, 0.09, 0.05, 'rgba(240,84,110,.55)'); }
      g.beginPath();
      g.arc(tilt, 0.07, 0.1, 0.25, Math.PI - 0.25);
      g.stroke();
      g.restore();
      if (numbers) path.forEach((_, i) => {
        const [x, y] = at(i);
        const [nx, ny] = i ? [x, y] : [x + 0.32, y + 0.34];
        disc(nx, ny, 0.16, '#fffaf0');
        g.fillStyle = '#12323b';
        g.font = `800 .21px ${FONT}`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(i + 1, nx, ny + 0.012);
      });
    }

    function make() {
      if (!level) return;
      sheet = document.createElement('canvas');
      const px = Math.ceil(cell * canvas.dpr);
      sheet.cell = px;
      sheet.width = px * level.w;
      sheet.height = px * level.h;
      const g = sheet.getContext('2d');
      g.scale(px, px);
      paint(g);
    }

    function resize() {
      const box = document.getElementById('stage').getBoundingClientRect();
      canvas.dpr = Math.min(root.devicePixelRatio || 1, 3);
      canvas.width = Math.round(root.innerWidth * canvas.dpr);
      canvas.height = Math.round(root.innerHeight * canvas.dpr);
      if (!level) return;
      const { w, h } = level;
      const k = Math.min(30, 112 / h); // a tile of the small picture
      const beside = box.width > box.height;
      const room = beside ? [box.width - 2 * (w * k + 24), box.height - 24] : [box.width - 24, box.height - h * k - 48];
      cell = Math.floor(Math.min(room[0] / w, room[1] / h, 112));
      left = box.left + (box.width - cell * w) / 2;
      top = beside ? box.top + (box.height - cell * h) / 2 : box.top + (box.height - cell * h - h * k - 24) / 2 + h * k + 24;
      small = beside ? { x: left - w * k - 28, y: top, k } : { x: box.left + (box.width - w * k) / 2, y: top - h * k - 24, k };
      make();
      wake();
    }

    function tile(t, x, y) {
      const px = sheet.cell;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x + 1, y + 1, cell - 2, cell - 2, cell * 0.1);
      ctx.clip();
      ctx.drawImage(sheet, (t % level.w) * px, Math.floor(t / level.w) * px, px, px, x, y, cell, cell);
      ctx.restore();
    }

    function draw() {
      ctx.setTransform(canvas.dpr, 0, 0, canvas.dpr, 0, 0);
      ctx.clearRect(0, 0, root.innerWidth, root.innerHeight);
      const { w, h } = level;
      // How it should be.
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(small.x - 5, small.y - 5, w * small.k + 10, h * small.k + 10, 11);
      ctx.fillStyle = theme.panel;
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(small.x, small.y, w * small.k, h * small.k, 7);
      ctx.clip();
      ctx.drawImage(sheet, small.x, small.y, w * small.k, h * small.k);
      ctx.restore();

      ctx.beginPath();
      ctx.roundRect(left - 9, top - 9, w * cell + 18, h * cell + 18, 20);
      ctx.fillStyle = '#7a5230';
      ctx.fill();
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(left - 1, top - 1, w * cell + 2, h * cell + 2, 13);
      ctx.fillStyle = '#573a20';
      ctx.fill();
      ctx.clip();
      if (party) { // whole and alive
        ctx.save();
        ctx.translate(left, top);
        ctx.scale(cell, cell);
        paint(ctx, reduced.matches ? 0 : party);
        ctx.restore();
      } else state.forEach((t, place) => {
        let [x, y] = [place % w, Math.floor(place / w)];
        const mine = slide && (slide.line < h ? slide.line === y : slide.line - h === x);
        if (!mine) { tile(t, left + x * cell, top + y * cell); return; }
        const row = slide.line < h;
        const n = row ? w : h;
        const at = ((((row ? x : y) + slide.by) % n) + n) % n;
        for (const p of at > n - 1 ? [at, at - n] : [at]) { if (row) x = p; else y = p; tile(t, left + x * cell, top + y * cell); }
      });
      ctx.restore();
      if (hint) {
        const row = hint.line < h;
        const [x, y, a, b] = row ? [left, top + hint.line * cell, w * cell, cell] : [left + (hint.line - h) * cell, top, cell, h * cell];
        ctx.beginPath();
        ctx.roundRect(x - 1, y - 1, a + 2, b + 2, 12);
        ctx.lineWidth = 8;
        ctx.strokeStyle = '#fff';
        ctx.stroke();
        ctx.lineWidth = 4.5;
        ctx.strokeStyle = theme.accent;
        ctx.stroke();
        // An arrow moves along the line, as far as it should slide.
        const go = reduced.matches ? 0.7 : (clock % 1.5) / 1.1;
        const [cx, cy] = [x + a / 2, y + b / 2];
        const way = Math.sign(hint.by);
        const far = (Math.min(1, go) - 0.5) * Math.abs(hint.by) * cell * way;
        ctx.save();
        ctx.translate(cx + (row ? far : 0), cy + (row ? 0 : far));
        ctx.rotate((row ? 0 : Math.PI / 2) + (way < 0 ? Math.PI : 0));
        const s = Math.min(cell, 70) * 0.3;
        for (const [color, wide] of [['#fff', s * 0.75], [theme.accent, s * 0.42]]) { ctx.strokeStyle = color; ctx.lineWidth = wide; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(-s * 1.5, 0); ctx.lineTo(s * 1.4, 0); ctx.moveTo(s * 0.5, -s * 0.9); ctx.lineTo(s * 1.4, 0); ctx.lineTo(s * 0.5, s * 0.9); ctx.stroke(); }
        ctx.restore();
      }
      if (cursor !== null) {
        ctx.beginPath();
        ctx.roundRect(left + (cursor % w) * cell + 3, top + Math.floor(cursor / w) * cell + 3, cell - 6, cell - 6, 9);
        ctx.lineWidth = 5;
        ctx.strokeStyle = '#fff';
        ctx.stroke();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#d6336c';
        ctx.stroke();
      }
    }

    function tick(now) {
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
      last = now;
      frame = 0;
      clock += dt;
      if (slide && slide.goal !== undefined) {
        const rest = slide.goal - slide.by;
        const step = Math.max(Math.abs(rest) * 14, 2) * dt;
        if (Math.abs(rest) <= step || reduced.matches) { const { done } = slide; slide = null; done(); } else slide.by += Math.sign(rest) * step;
      }
      if (party) party += dt;
      draw();
      if ((slide && slide.goal !== undefined) || (hint && !reduced.matches) || (party && party < 6 && !reduced.matches)) wake(); else last = 0;
    }
    function wake() { if (!frame && level) frame = requestAnimationFrame(tick); }

    return {
      resize,
      setTheme(t) { theme = t; wake(); },
      setNumbers(on) { numbers = on; make(); wake(); },
      setLevel(l) { level = l; slide = null; hint = null; cursor = null; party = 0; resize(); },
      setState(s) { state = s; wake(); },
      setHint(m) { hint = m; wake(); },
      setCursor(p) { cursor = p; wake(); },
      hold(line, by) { slide = { line, by }; wake(); },
      /** Lets the line slide on to `goal` tiles. */
      release(line, goal, done) { slide = { line, by: slide && slide.line === line ? slide.by : 0, goal, done }; wake(); },
      celebrate() { party = 0.01; hint = null; cursor = null; wake(); },
      get busy() { return !!slide && slide.goal !== undefined; },
      get cell() { return cell; },
      placeAt(x, y) {
        const [a, b] = [Math.floor((x - left) / cell), Math.floor((y - top) / cell)];
        return a >= 0 && b >= 0 && a < level.w && b < level.h ? b * level.w + a : null;
      },
    };
  };
})(window);
