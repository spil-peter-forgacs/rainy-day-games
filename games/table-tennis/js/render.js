/* Canvas renderer: the table from above, bats, ball and opponent. One unit is one table unit. */
(function (root) {
  'use strict';

  const L = root.Logic;
  const TURN = Math.PI * 2;
  const INK = '#12323b';
  const [WIDE, ABOVE, BELOW] = [L.HALF + 0.95, 2.25, 1.75]; // room around the table

  root.createRenderer = function (canvas, onFrame) {
    const ctx = canvas.getContext('2d');
    const reduced = root.matchMedia('(prefers-reduced-motion: reduce)');
    let state = null;
    let trail = [];
    let marks = []; // where the ball bounced
    let texts = [];
    let kick = [0, 0]; // bats jump forward when they hit
    let mood = 0; // of the opponent: above 0 glad, below 0 sad
    let unit = 30;
    let left = 0;
    let top = 0;
    let clock = 0;
    let last = 0;
    let frame = 0;

    function wake() {
      if (!frame) { last = 0; frame = requestAnimationFrame(tick); }
    }

    function setMatch(next) {
      state = next;
      trail = [];
      marks = [];
      texts = [];
      kick = [0, 0];
      mood = 0;
      wake();
    }

    function layout(area) {
      const dpr = Math.min(root.devicePixelRatio || 1, 3);
      canvas.width = Math.round(root.innerWidth * dpr);
      canvas.height = Math.round(root.innerHeight * dpr);
      canvas.dpr = dpr;
      const h = ABOVE + L.LONG + BELOW;
      unit = Math.min(area.width / (WIDE * 2), area.height / h);
      left = area.left + area.width / 2;
      top = area.top + (area.height - unit * h) / 2 + ABOVE * unit;
      wake();
    }

    function disc(x, y, r, fill) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TURN);
      ctx.fillStyle = fill;
      ctx.fill();
    }

    function drawTable() {
      ctx.fillStyle = 'rgba(0,0,0,.18)';
      ctx.beginPath();
      ctx.roundRect(-L.HALF + 0.1, 0.16, L.HALF * 2, L.LONG, 0.14);
      ctx.fill();
      ctx.fillStyle = '#2a709b';
      ctx.beginPath();
      ctx.roundRect(-L.HALF, 0, L.HALF * 2, L.LONG, 0.12);
      ctx.fill();
      ctx.lineWidth = 0.08;
      ctx.strokeStyle = '#fff';
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, L.LONG);
      ctx.lineWidth = 0.035;
      ctx.stroke();
      for (const m of marks) { // rings where the ball bounced
        ctx.globalAlpha = m.t * 1.4;
        ctx.beginPath();
        ctx.arc(m.x, m.y, 0.14 + (0.5 - m.t) * 0.7, 0, TURN);
        ctx.lineWidth = 0.05;
        ctx.strokeStyle = '#bfe6f8';
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }

    function drawNet() {
      const y = L.LONG / 2;
      ctx.fillStyle = 'rgba(0,0,0,.2)';
      ctx.fillRect(-L.HALF - 0.2, y + 0.05, L.HALF * 2 + 0.4, 0.16);
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      ctx.fillRect(-L.HALF - 0.2, y - 0.08, L.HALF * 2 + 0.4, 0.13);
      for (const s of [-1, 1]) disc(s * (L.HALF + 0.22), y, 0.12, INK);
    }

    function drawBat(side) {
      const x = state.bats[side];
      const up = side ? 1 : -1;
      const y = L.lineOf(side) - up * 0.12 + up * kick[side] * 0.28;
      ctx.save();
      ctx.translate(x, y);
      if (side) ctx.rotate(Math.PI);
      ctx.fillStyle = 'rgba(0,0,0,.2)';
      ctx.beginPath(); ctx.ellipse(0.07, 0.14, 0.56, 0.5, 0, 0, TURN); ctx.fill();
      ctx.fillStyle = '#a0714a';
      ctx.beginPath(); ctx.roundRect(-0.13, 0.3, 0.26, 0.72, 0.1); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, 0, 0.58, 0.5, 0, 0, TURN); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, -0.03, 0.53, 0.45, 0, 0, TURN);
      ctx.fillStyle = side ? '#2b5ce0' : '#e23b3f';
      ctx.fill();
      ctx.restore();
    }

    /** The opponent looks over the edge, and follows the ball with its eyes. */
    function drawRival() {
      const x = state.bats[1] - 0.95 * Math.tanh((state.bats[1] + 1.4) * 2.5); // beside its bat
      const hop = mood > 0 && !reduced.matches ? Math.abs(Math.sin(clock * 10)) * 0.15 : 0;
      const { ball } = state;
      const look = ball ? Math.max(-1, Math.min(1, (ball.x - x) / 3)) : 0;
      const eyes = (ex, ey, r, gap) => {
        for (const s of [-1, 1]) {
          disc(ex + s * gap, ey, r, '#fff');
          disc(ex + s * gap + look * r * 0.4, ey + r * 0.35, r * 0.5, INK);
        }
      };
      ctx.save();
      ctx.translate(x, -1.3 - hop);
      ctx.scale(0.95, 0.95);
      ctx.lineCap = 'round';
      if (state.rival === 0) { // snail
        disc(0.3, -0.12, 0.52, '#b5651d');
        ctx.beginPath();
        for (let a = 0; a < 9; a += 0.4) ctx.lineTo(0.3 + Math.cos(a) * 0.045 * a, -0.12 + Math.sin(a) * 0.045 * a);
        ctx.lineWidth = 0.07; ctx.strokeStyle = '#f0c896'; ctx.stroke();
        ctx.strokeStyle = '#e8a5c0'; ctx.lineWidth = 0.13;
        for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(-0.3 + s * 0.12, 0.05); ctx.lineTo(-0.3 + s * 0.24, -0.4); ctx.stroke(); }
        ctx.beginPath(); ctx.ellipse(-0.3, 0.2, 0.4, 0.33, 0, 0, TURN); ctx.fillStyle = '#e8a5c0'; ctx.fill();
        eyes(-0.3, -0.42, 0.14, 0.24);
      } else if (state.rival === 1) { // duck
        disc(0, 0, 0.55, '#ffd034');
        ctx.beginPath(); ctx.moveTo(0, -0.5); ctx.quadraticCurveTo(-0.05, -0.75, -0.25, -0.78); ctx.moveTo(0, -0.5); ctx.lineTo(0.12, -0.78);
        ctx.lineWidth = 0.1; ctx.strokeStyle = '#ffd034'; ctx.stroke();
        eyes(0, -0.13, 0.14, 0.22);
        ctx.beginPath(); ctx.ellipse(0, 0.2, 0.28, 0.14 + (mood > 0 ? 0.06 : 0), 0, 0, TURN); ctx.fillStyle = '#f07f23'; ctx.fill();
      } else if (state.rival === 2) { // frog
        ctx.beginPath(); ctx.ellipse(0, 0.08, 0.66, 0.46, 0, 0, TURN); ctx.fillStyle = '#8fd14f'; ctx.fill();
        for (const s of [-1, 1]) disc(s * 0.32, -0.32, 0.26, '#8fd14f');
        eyes(0, -0.35, 0.17, 0.32);
      } else { // fox
        for (const s of [-1, 1]) {
          ctx.beginPath(); ctx.moveTo(s * 0.12, -0.35); ctx.lineTo(s * 0.55, -0.85); ctx.lineTo(s * 0.6, -0.1); ctx.closePath(); ctx.fillStyle = '#ee7a2f'; ctx.fill();
          ctx.beginPath(); ctx.moveTo(s * 0.3, -0.4); ctx.lineTo(s * 0.49, -0.65); ctx.lineTo(s * 0.51, -0.25); ctx.closePath(); ctx.fillStyle = INK; ctx.fill();
        }
        ctx.beginPath(); ctx.moveTo(-0.66, -0.2); ctx.quadraticCurveTo(0, -0.7, 0.66, -0.2); ctx.quadraticCurveTo(0.4, 0.35, 0, 0.5); ctx.quadraticCurveTo(-0.4, 0.35, -0.66, -0.2); ctx.fillStyle = '#ee7a2f'; ctx.fill();
        ctx.beginPath(); ctx.moveTo(-0.55, 0); ctx.quadraticCurveTo(-0.15, 0.02, 0, 0.3); ctx.quadraticCurveTo(0.15, 0.02, 0.55, 0); ctx.quadraticCurveTo(0.35, 0.38, 0, 0.5); ctx.quadraticCurveTo(-0.35, 0.38, -0.55, 0); ctx.fillStyle = '#fff'; ctx.fill();
        eyes(0, -0.16, 0.12, 0.25);
        disc(0, 0.42, 0.09, INK);
      }
      if (state.rival !== 1 && state.rival !== 3) { // mouth
        const [mx, my] = state.rival ? [0, 0.12] : [-0.3, 0.2];
        ctx.beginPath();
        if (mood < 0) ctx.arc(mx, my + 0.2, 0.15, Math.PI + 0.4, -0.4); else ctx.arc(mx, my, state.rival ? 0.28 : 0.16, 0.5, Math.PI - 0.5);
        ctx.lineWidth = 0.06; ctx.strokeStyle = INK; ctx.stroke();
      }
      ctx.restore();
    }

    function drawBall() {
      const { ball } = state;
      if (!ball) {
        if (state.server === 0 && !state.over && state.pause === 0) disc(state.bats[0], L.lineOf(0) - 0.62, 0.17, '#fff'); // ready to serve
        return;
      }
      trail.forEach((p) => { ctx.globalAlpha = p.t * 0.8; disc(p.x, p.y, 0.12, '#fff'); });
      ctx.globalAlpha = 1;
      if (Math.abs(ball.x) < L.HALF + 0.3 || ball.dead) disc(ball.x + 0.1 + ball.z * 0.16, ball.y + 0.08 + ball.z * 0.24, 0.16, 'rgba(0,0,0,.28)');
      const r = 0.17 + ball.z * 0.075;
      disc(ball.x, ball.y - ball.z * 0.25, r, '#ffffff');
      disc(ball.x - r * 0.1, ball.y - ball.z * 0.25 - r * 0.1, r * 0.75, '#fff7e0');
    }

    function draw() {
      const dpr = canvas.dpr || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, root.innerWidth, root.innerHeight);
      ctx.setTransform(dpr * unit, 0, 0, dpr * unit, dpr * left, dpr * top);
      ctx.beginPath(); // the floor
      ctx.roundRect(-WIDE, -ABOVE, WIDE * 2, ABOVE + L.LONG + BELOW, 0.5);
      ctx.fillStyle = '#8fb9a3';
      ctx.fill();
      ctx.save();
      ctx.clip();
      drawRival();
      drawTable();
      ctx.font = '800 1.5px "Bricolage Grotesque", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255,255,255,.3)';
      ctx.fillText(state.points[1], 0, L.LONG * 0.25);
      ctx.fillText(state.points[0], 0, L.LONG * 0.75);
      const low = state.ball && state.ball.z < 0.6;
      if (low) drawBall();
      drawNet();
      drawBat(1);
      if (!low) drawBall();
      drawBat(0);
      for (const t of texts) {
        ctx.globalAlpha = Math.min(1, t.life * 2.5);
        ctx.font = '800 .95px "Bricolage Grotesque", sans-serif';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 0.22;
        ctx.strokeStyle = INK;
        ctx.strokeText(t.words, 0, L.LONG / 2 - (1 - t.life) * 0.5);
        ctx.fillStyle = '#fff';
        ctx.fillText(t.words, 0, L.LONG / 2 - (1 - t.life) * 0.5);
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    function show(event) {
      if (event.type === 'hit') { kick[event.side] = 1; if (event.smash) texts.push({ words: 'Smash!', life: 0.7 }); }
      if (event.type === 'bounce') marks.push({ x: event.x, y: event.y, t: 0.5 });
      if (event.type === 'point') {
        mood = event.side ? 1 : -1;
        texts.push({ words: event.why === 'out' ? 'Out!' : event.side ? 'Missed' : 'Point!', life: 1 });
      }
      wake();
    }

    function tick(now) {
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
      last = now;
      frame = 0;
      const moving = onFrame(dt);
      clock += dt;
      kick = kick.map((k) => Math.max(0, k - dt * 6));
      mood = Math.abs(mood) < dt ? 0 : mood - Math.sign(mood) * dt;
      for (const m of marks) m.t -= dt;
      marks = marks.filter((m) => m.t > 0);
      for (const t of texts) t.life -= dt;
      texts = texts.filter((t) => t.life > 0);
      for (const p of trail) p.t -= dt * 2;
      trail = trail.filter((p) => p.t > 0);
      const { ball } = state;
      if (moving && ball && !ball.dead && !reduced.matches && Math.abs(ball.vy) > 9) trail.push({ x: ball.x, y: ball.y - ball.z * 0.25, t: 0.35 });
      draw();
      if (moving || marks.length || texts.length || kick.some(Boolean) || trail.length) { if (!frame) frame = requestAnimationFrame(tick); } else last = 0;
    }

    return {
      setMatch, layout, show, wake,
      unit: () => unit,
      toTable: (px) => (px - left) / unit,
    };
  };
})(window);
