/* Canvas renderer: garden, pond and ducklings. One unit is one cell. */
(function (root) {
  'use strict';

  const L = root.Logic;
  const TURN = Math.PI * 2;
  const INK = '#12323b';
  const HOP = 0.17; // seconds per step

  root.createRenderer = function (canvas) {
    const ctx = canvas.getContext('2d');
    const reduced = root.matchMedia('(prefers-reduced-motion: reduce)');
    let garden = null;
    let ducks = []; // { x, y, fromX, fromY, t, dir, bump, home, lost, stuck, grumpy }
    let bits = [];
    let rings = [];
    let hint = -1;
    let party = 0;
    let unit = 40;
    let left = 0;
    let top = 0;
    let theme = {};
    let clock = 0;
    let last = 0;
    let frame = 0;

    function wake() {
      if (!frame) { last = 0; frame = requestAnimationFrame(tick); }
    }

    function readTheme() {
      const css = getComputedStyle(document.documentElement);
      theme = {};
      for (const name of ['ink', 'bg', 'accent', 'panel', 'grass', 'grass-2', 'hedge', 'hedge-2', 'mud', 'mud-2', 'pond', 'pond-2']) {
        theme[name] = css.getPropertyValue(`--${name}`).trim();
      }
      wake();
    }

    const middle = (cell) => [(cell % garden.size) + 0.5, Math.floor(cell / garden.size) + 0.5];
    /** The middle of the pond, which has one cell or four. */
    const pond = () => { const [x, y] = middle(garden.cells.indexOf(L.POND)); return garden.need ? [x + 0.5, y + 0.5] : [x, y]; };

    /** Puts everyone in place without moving. */
    function setGarden(next, list) {
      garden = next;
      const n = garden.size ** 2;
      const facing = ducks;
      ducks = list.map((d, i) => {
        const cell = garden.ducks[i];
        const [x, y] = d < 0 ? pond() : middle(d % n);
        const old = facing.length === list.length ? facing[i].dir : 2;
        return {
          x, y, fromX: x, fromY: y, t: 1, dir: old, bump: 0, cell,
          home: d === L.HOME, lost: d === L.LOST, stuck: d >= n, grumpy: garden.grumpy && i === list.length - 1, swim: i * 2.1,
        };
      });
      bits = [];
      rings = [];
      hint = -1;
      party = 0;
      wake();
    }

    /** Walks everyone to their new places. `lostAt` gives the drain for ducklings that fell in. */
    function march(before, after, dir) {
      const n = garden.size ** 2;
      after.forEach((d, i) => {
        const duck = ducks[i];
        if (before[i] < 0) return;
        duck.dir = duck.grumpy ? (dir + 2) % 4 : dir;
        const from = before[i] % n;
        const to = d >= 0 ? d % n : L.beside(garden.size, from, duck.dir);
        [duck.fromX, duck.fromY] = middle(from);
        [duck.x, duck.y] = middle(to);
        duck.t = reduced.matches ? 1 : 0;
        duck.bump = to === from ? 1 : 0;
        duck.stuck = d >= n;
        duck.freed = before[i] >= n;
        duck.arrives = d;
        if (duck.t === 1) arrive(duck);
      });
      wake();
    }

    function arrive(duck) {
      if (duck.arrives === L.HOME) {
        duck.home = true;
        for (let i = 0; i < 12; i++) spray(duck.x, duck.y, theme['pond-2'], 3.2);
        rings.push({ x: duck.x, y: duck.y, t: 0 });
      } else if (duck.arrives === L.LOST) duck.lost = true;
      else if (duck.stuck && !duck.freed) for (let i = 0; i < 6; i++) spray(duck.x, duck.y + 0.2, theme['mud-2'], 1.8);
      duck.arrives = undefined;
    }

    function spray(x, y, fill, force) {
      if (reduced.matches) return;
      bits.push({ x, y, fill, vx: (Math.random() - 0.5) * force * 1.5, vy: -Math.random() * force, r: 0.03 + Math.random() * 0.05, life: 0.3 + Math.random() * 0.2 });
    }

    function layout(area) {
      const dpr = Math.min(root.devicePixelRatio || 1, 3);
      canvas.width = Math.round(root.innerWidth * dpr);
      canvas.height = Math.round(root.innerHeight * dpr);
      canvas.dpr = dpr;
      unit = area.width / garden.size;
      left = area.left;
      top = area.top;
      wake();
    }

    /* ---------- Drawing ---------- */

    function disc(x, y, r, fill) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TURN);
      ctx.fillStyle = fill;
      ctx.fill();
    }

    /** Joins neighbouring cells of a kind into one soft shape. */
    function patch(kind, inset, radius, fill, drop = 0) {
      const { size, cells } = garden;
      ctx.fillStyle = fill;
      ctx.beginPath();
      cells.forEach((k, c) => {
        if (k !== kind) return;
        const x = c % size;
        const y = Math.floor(c / size);
        ctx.roundRect(x + inset, y + inset + drop, 1 - 2 * inset, 1 - 2 * inset, radius);
        if (x < size - 1 && cells[c + 1] === kind) ctx.rect(x + 0.5, y + inset + drop, 1, 1 - 2 * inset);
        if (y < size - 1 && cells[c + size] === kind) ctx.rect(x + inset, y + 0.5 + drop, 1 - 2 * inset, 1);
        if (x < size - 1 && y < size - 1 && [c + 1, c + size, c + size + 1].every((o) => cells[o] === kind)) ctx.rect(x + 0.5, y + 0.5 + drop, 1, 1);
      });
      ctx.fill();
    }

    function drawGarden() {
      const { size, cells } = garden;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(0, 0, size, size, 0.3);
      ctx.clip();
      ctx.fillStyle = theme.grass;
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = theme['grass-2'];
      for (let y = 0; y < size; y++) for (let x = y % 2; x < size; x += 2) ctx.fillRect(x, y, 1, 1);
      ctx.restore();

      patch(L.MUD, 0.07, 0.42, theme.mud);
      cells.forEach((k, c) => {
        const [x, y] = middle(c);
        if (k === L.MUD) {
          for (const [dx, dy, r] of [[-0.2, -0.12, 0.1], [0.18, 0.02, 0.13], [-0.08, 0.22, 0.08]]) disc(x + dx, y + dy, r, theme['mud-2']);
        } else if (k === L.DRAIN) {
          ctx.fillStyle = '#5b6b72';
          ctx.beginPath();
          ctx.roundRect(x - 0.42, y - 0.42, 0.84, 0.84, 0.14);
          ctx.fill();
          ctx.fillStyle = '#0b1a1f';
          ctx.beginPath();
          ctx.roundRect(x - 0.34, y - 0.34, 0.68, 0.68, 0.08);
          ctx.fill();
          ctx.fillStyle = '#8b9aa0';
          for (const dx of [-0.19, 0, 0.19]) ctx.fillRect(x + dx - 0.035, y - 0.34, 0.07, 0.68);
        } else if (k === L.POND && !garden.need) {
          disc(x, y, 0.49, theme['pond-2']);
          disc(x, y, 0.43, theme.pond);
          ctx.strokeStyle = theme['pond-2'];
          ctx.lineWidth = 0.03;
          for (let i = 0; i < 2; i++) {
            const t = reduced.matches ? 0.4 + i * 0.3 : (clock * 0.3 + i * 0.5) % 1;
            ctx.globalAlpha = 1 - t;
            ctx.beginPath();
            ctx.arc(x, y, 0.08 + t * 0.32, 0, TURN);
            ctx.stroke();
          }
          ctx.globalAlpha = 1;
          ctx.beginPath(); // a lily leaf
          ctx.moveTo(x + 0.24, y + 0.25);
          ctx.arc(x + 0.24, y + 0.25, 0.12, 0.3, TURN - 0.5);
          ctx.fillStyle = theme['hedge-2'];
          ctx.fill();
        }
      });
      if (garden.need) {
        patch(L.POND, 0.02, 0.45, theme['pond-2']);
        patch(L.POND, 0.09, 0.42, theme.pond);
        const [x, y] = pond();
        ctx.strokeStyle = theme['pond-2'];
        ctx.lineWidth = 0.03;
        for (let i = 0; i < 3; i++) {
          const t = reduced.matches ? 0.3 + i * 0.25 : (clock * 0.25 + i / 3) % 1;
          ctx.globalAlpha = 1 - t;
          ctx.beginPath();
          ctx.arc(x, y, 0.1 + t * 0.75, 0, TURN);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
      patch(L.HEDGE, 0.05, 0.24, theme.hedge);
      patch(L.HEDGE, 0.05, 0.24, theme['hedge-2'], -0.07);
      cells.forEach((k, c) => {
        if (k !== L.HEDGE) return;
        const [x, y] = middle(c);
        ctx.strokeStyle = theme.hedge;
        ctx.lineWidth = 0.05;
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (const [dx, dy] of [[-0.2, -0.2], [0.16, -0.08], [-0.1, 0.12]]) {
          ctx.moveTo(x + dx - 0.07, y + dy);
          ctx.quadraticCurveTo(x + dx, y + dy + 0.09, x + dx + 0.07, y + dy);
        }
        ctx.stroke();
      });
    }

    /** A duckling from the side or from the front or back, standing at 0,0. */
    function drawDuck(duck, scale, step, swimming) {
      const { dir } = duck;
      const body = duck.grumpy ? '#9aa7ae' : '#ffd034';
      const wing = duck.grumpy ? '#7a888f' : '#f0b400';
      const beak = '#f07f23';
      ctx.save();
      ctx.scale(dir === 3 ? -scale : scale, scale);
      const sideways = dir === 1 || dir === 3;
      if (!swimming) {
        ctx.fillStyle = beak; // feet
        const lift = Math.sin(step * TURN) * 0.05;
        for (const s of [-1, 1]) {
          ctx.beginPath();
          ctx.ellipse(s * 0.1, 0.33 - Math.max(0, s * lift), 0.075, 0.04, 0, 0, TURN);
          ctx.fill();
        }
      }
      ctx.rotate(Math.sin(step * TURN) * 0.09);
      ctx.fillStyle = body;
      ctx.beginPath();
      if (sideways) {
        ctx.moveTo(-0.36, -0.02); // a little tail
        ctx.quadraticCurveTo(-0.3, 0.32, 0.02, 0.32);
        ctx.quadraticCurveTo(0.3, 0.32, 0.28, 0.05);
        ctx.quadraticCurveTo(0.1, -0.05, -0.1, 0.02);
        ctx.quadraticCurveTo(-0.26, 0.04, -0.36, -0.02);
      } else ctx.ellipse(0, 0.13, 0.27, 0.21, 0, 0, TURN);
      ctx.fill();
      ctx.fillStyle = wing;
      ctx.beginPath();
      if (sideways) ctx.ellipse(-0.05, 0.15, 0.13, 0.075, 0.15, 0, TURN);
      else for (const s of [-1, 1]) ctx.ellipse(s * 0.23, 0.13, 0.06, 0.12, s * -0.3, 0, TURN);
      ctx.fill();
      const hx = sideways ? 0.12 : 0;
      const hy = -0.13;
      if (sideways) {
        ctx.fillStyle = beak;
        ctx.beginPath();
        ctx.ellipse(hx + 0.22, hy + 0.04, 0.09, 0.05, 0, 0, TURN);
        ctx.fill();
      }
      disc(hx, hy, 0.2, body);
      ctx.strokeStyle = body; // tuft
      ctx.lineWidth = 0.045;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(hx, hy - 0.17);
      ctx.quadraticCurveTo(hx - 0.02, hy - 0.26, hx - 0.09, hy - 0.27);
      ctx.moveTo(hx, hy - 0.17);
      ctx.lineTo(hx + 0.04, hy - 0.27);
      ctx.stroke();
      if (dir !== 0) {
        const eyes = sideways ? [0.08] : [-0.085, 0.085];
        for (const e of eyes) disc(hx + e, hy - 0.035, 0.035, INK);
        if (duck.grumpy) { // frowning brows
          ctx.strokeStyle = INK;
          ctx.lineWidth = 0.035;
          ctx.beginPath();
          for (const e of eyes) {
            const inner = sideways ? 1 : -Math.sign(e);
            ctx.moveTo(hx + e - inner * 0.06, hy - 0.115);
            ctx.lineTo(hx + e + inner * 0.05, hy - 0.075);
          }
          ctx.stroke();
        }
        if (!sideways) {
          ctx.fillStyle = beak;
          ctx.beginPath();
          ctx.ellipse(0, hy + 0.06, 0.075, 0.045, 0, 0, TURN);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    function drawDucks() {
      const order = ducks.map((d, i) => i).sort((a, b) => ducks[a].y - ducks[b].y);
      const swimming = ducks.filter((d) => d.home);
      for (const i of order) {
        const d = ducks[i];
        if (d.lost) { // two eyes blink from the drain
          const open = clock % 3 > 0.15;
          for (const s of [-1, 1]) if (open) { disc(d.x + s * 0.1, d.y, 0.06, '#fff'); disc(d.x + s * 0.1, d.y + 0.01, 0.03, INK); }
          continue;
        }
        if (d.home) {
          const [px, py] = pond();
          const k = swimming.indexOf(d);
          const a = (reduced.matches ? 0 : clock * (party > 0 ? 1.6 : 0.7)) + (k * TURN) / swimming.length;
          const r = garden.need ? [0.68, 0.36][k % 2] : swimming.length > 1 || party > 0 ? 0.24 : 0.08;
          ctx.save();
          ctx.translate(px + Math.cos(a) * r, py + Math.sin(a) * r * 0.7 - (party > 0 ? Math.abs(Math.sin(clock * 6 + k)) * 0.12 : 0));
          drawDuck({ ...d, dir: Math.sin(a) < 0 ? 1 : 3 }, 0.5, 0, true);
          ctx.restore();
          continue;
        }
        const t = Math.min(1, d.t);
        const ease = t * t * (3 - 2 * t);
        let x = d.fromX + (d.x - d.fromX) * ease;
        let y = d.fromY + (d.y - d.fromY) * ease;
        if (d.bump) { // leans towards what is in the way
          const push = Math.sin(t * Math.PI) * 0.1;
          x += [0, 1, 0, -1][d.dir] * push;
          y += [-1, 0, 1, 0][d.dir] * push;
        }
        const falling = d.arrives === L.LOST ? 1 - ease * 0.75 : 1;
        const hop = d.bump ? 0 : Math.sin(t * Math.PI) * 0.12;
        ctx.globalAlpha = 0.18;
        ctx.beginPath();
        ctx.ellipse(x, y + 0.33, 0.24, 0.07, 0, 0, TURN);
        ctx.fillStyle = '#000';
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.save();
        ctx.translate(x, y - hop + (d.stuck && t === 1 ? 0.07 : 0));
        drawDuck(d, 1.08 * falling, t < 1 ? t : 0, d.stuck && t === 1);
        ctx.restore();
        if (d.stuck && t === 1) { // up to the belly in mud
          ctx.beginPath();
          ctx.ellipse(x, y + 0.38, 0.32, 0.11, 0, 0, TURN);
          ctx.fillStyle = theme['mud-2'];
          ctx.fill();
        }
        if (hint >= 0) drawArrow(x, y, d.grumpy ? (hint + 2) % 4 : hint);
      }
    }

    function drawArrow(x, y, dir) {
      const push = reduced.matches ? 0 : Math.sin(clock * 6) * 0.05;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate((dir * Math.PI) / 2);
      ctx.translate(0, -0.56 - push);
      ctx.beginPath();
      ctx.moveTo(-0.17, 0.12);
      ctx.lineTo(0, -0.06);
      ctx.lineTo(0.17, 0.12);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 0.2;
      ctx.strokeStyle = theme.panel;
      ctx.stroke();
      ctx.lineWidth = 0.1;
      ctx.strokeStyle = theme.accent;
      ctx.stroke();
      ctx.restore();
    }

    function draw() {
      const dpr = canvas.dpr || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, root.innerWidth, root.innerHeight);
      ctx.setTransform(dpr * unit, 0, 0, dpr * unit, dpr * left, dpr * top);
      drawGarden();
      for (const r of rings) {
        ctx.globalAlpha = 1 - r.t;
        ctx.beginPath();
        ctx.arc(r.x, r.y, 0.3 + r.t * 0.6, 0, TURN);
        ctx.lineWidth = 0.05;
        ctx.strokeStyle = theme['pond-2'];
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      drawDucks();
      for (const p of bits) {
        ctx.globalAlpha = Math.min(1, p.life * 5);
        disc(p.x, p.y, p.r, p.fill);
      }
      ctx.globalAlpha = 1;
    }

    function tick(now) {
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
      last = now;
      frame = 0;
      clock += dt;
      party = Math.max(0, party - dt);
      for (const d of ducks) {
        if (d.t >= 1) continue;
        d.t += dt / HOP;
        if (d.t >= 1) { d.t = 1; arrive(d); }
      }
      for (const p of bits) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 12 * dt;
        p.life -= dt;
      }
      bits = bits.filter((p) => p.life > 0);
      for (const r of rings) r.t += dt * 1.6;
      rings = rings.filter((r) => r.t < 1);
      draw();
      // The pond ripples all the time, unless the player prefers stillness.
      if (!document.hidden && (!reduced.matches || bits.length || ducks.some((d) => d.t < 1))) frame = requestAnimationFrame(tick);
    }
    document.addEventListener('visibilitychange', () => { if (garden) wake(); });

    return {
      HOP, setGarden, march, layout, readTheme,
      setHint(dir) { hint = dir; wake(); },
      celebrate() { party = 5; wake(); },
    };
  };
})(window);
