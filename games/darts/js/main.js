/* Drawing, aiming and turns. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const TURN = Math.PI * 2;
  const FLY = 0.2; // seconds a dart is in the air
  const canvas = $('canvas');
  const ctx = canvas.getContext('2d');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const COLORS = ['#2b7fc0', '#e07a2f']; // of the darts

  let state = null;
  let aim = null; // { x, y, held: seconds } while aiming
  let flying = null; // { x, y, t, player }
  let stuck = []; // darts in the board: { x, y, player }
  let texts = [];
  let resting = 0; // seconds until the next thing happens
  let after = null; // what that is
  let unit = 100;
  let middle = [0, 0];
  let theme = {};
  let clock = 0;
  let last = 0;
  let frame = 0;

  const shell = window.createShell({
    store: 'darts-v1',
    unit: ['dart', 'darts'],
    names: L.RIVALS.map((r) => r.name).concat('Two players'),
    done: 'Won with',
    settings: { help: true },
    onLevel: (number) => begin(L.newGame(number - 1)),
    onSettings: () => { if (state) wake(); },
  });

  const two = () => state.level === L.TWO;
  const mine = () => !state.over && !flying && !after && (two() || state.turn === 0);
  const nameOf = (player) => (two() ? `Player ${player + 1}` : player ? L.RIVALS[state.level].name : 'You');

  function begin(next) {
    state = next;
    stuck = state.darts.map(([x, y]) => ({ x, y, player: state.turn }));
    aim = null;
    flying = null;
    texts = [];
    after = null;
    resting = 0;
    shell.enter(state.level + 1);
    show();
    if (state.darts.length === 3) later(0.8, nextTurn); else turn();
    wake();
  }

  function turn() {
    if (state.over) return;
    if (!mine()) { shell.say(`The ${nameOf(1).toLowerCase()} throws`); later(0.9, rivalThrows); return; }
    const first = !state.thrown[0] && !state.thrown[1];
    shell.say(first ? 'Slide to aim, let go to throw' : two() ? `${nameOf(state.turn)} throws` : 'Your turn');
  }

  function later(seconds, work) { resting = seconds; after = work; wake(); }

  function show() {
    shell.setMoves(state.thrown[0]);
    $('restart').disabled = !state.thrown[0] && !state.thrown[1];
    [0, 1].forEach((player) => {
      const el = $(player ? 'second' : 'first');
      el.classList.toggle('busy', !state.over && state.turn === player);
      const darts = state.turn === player ? state.darts.map(([x, y]) => L.scoreAt(x, y)) : [];
      el.innerHTML = `<b>${nameOf(player)}</b><strong>${state.left[player]}</strong><span>${[0, 1, 2].map((i) => (darts[i] ? `<u>${darts[i].points}</u>` : `<i style="background:${COLORS[player]}"${state.turn === player ? '' : ' class="off"'}></i>`)).join('')}</span>`;
    });
    shell.save({ level: state.level + 1, state: state.over ? null : state });
  }

  /* ---------- Throwing ---------- */

  function launch(x, y) {
    flying = { x, y, t: reduced.matches ? FLY : 0, player: state.turn };
    aim = null;
    Sound.whoosh();
    wake();
  }

  function land() {
    const { x, y, player } = flying;
    flying = null;
    stuck.push({ x, y, player });
    const { state: next, hit, bust, won, next: done } = L.throwDart(state, x, y);
    state = next;
    Sound.drop();
    if (hit.times > 1 || hit.points === 50) Sound.merge(hit.points === 50 ? 9 : 4 + hit.times);
    shell.buzz(hit.points > 24 ? [12, 20, 16] : 14);
    texts.push({ x, y: y - 0.1, text: bust ? 'Too much!' : hit.points ? `${hit.points}` : 'Off!', t: 0, big: hit.points > 24 && !bust });
    show();
    shell.announce(`${nameOf(player)}: ${hit.name}, ${bust ? `too much, back to ${state.left[player]}` : `${state.left[player]} left`}.`);
    if (won) { win(player); return; }
    if (bust) { shell.say(`Too much. Back to ${state.left[player]}`); Sound.nope(); }
    if (done) { later(bust ? 1.6 : 1.2, nextTurn); return; }
    if (!two() && player) { later(0.75, rivalThrows); return; }
    turn();
  }

  function nextTurn() {
    state = L.clear(state);
    stuck = [];
    show();
    turn();
  }

  function rivalThrows() { launch(...L.rivalThrow(state)); }

  function win(player) {
    const played = state;
    if (player && !two()) {
      Sound.nope();
      shell.say(`The ${nameOf(1).toLowerCase()} wins. Restart to try again`);
      return;
    }
    Sound.win();
    shell.buzz([20, 40, 60]);
    if (two()) { shell.say(`${nameOf(player)} wins!`); return; }
    setTimeout(() => {
      if (state !== played) return;
      const { name } = L.RIVALS[state.level];
      shell.finish(0, { say: `The ${name.toLowerCase()} still had ${state.left[1]} to go.${L.RIVALS[state.level + 1] ? ` Now try the ${L.RIVALS[state.level + 1].name.toLowerCase()}.` : ''}` });
    }, 1300);
  }

  /** Nobody can hold a dart quite still. It calms down at first, but the arm gets tired. */
  function sway() {
    const { held } = aim;
    const size = reduced.matches ? 0 : 0.03 + 0.09 * Math.exp(-held * 1.6) + Math.max(0, held - 3.5) * 0.012;
    return [aim.x + Math.sin(clock * 2.9) * size + Math.sin(clock * 5.3 + 1) * size * 0.4, aim.y + Math.cos(clock * 3.7) * size + Math.sin(clock * 6.1) * size * 0.35];
  }

  /* ---------- Drawing ---------- */

  function wake() { if (!frame) { last = 0; frame = requestAnimationFrame(tick); } }

  function readTheme() {
    const css = getComputedStyle(document.documentElement);
    const v = (name) => css.getPropertyValue(name).trim();
    theme = { ink: v('--ink'), bg: v('--bg'), panel: v('--panel'), line: v('--line'), accent: v('--accent') };
    wake();
  }

  function layout() {
    const wide = $('stage').clientWidth > $('stage').clientHeight * 1.2;
    $('stage').classList.toggle('wide', wide);
    const area = $('board').getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
    canvas.dpr = dpr;
    unit = Math.min(area.width, area.height, 680) / 2.52;
    middle = [area.left + area.width / 2, area.top + area.height / 2];
    wake();
  }

  const disc = (x, y, r, fill) => { ctx.beginPath(); ctx.arc(x, y, r, 0, TURN); ctx.fillStyle = fill; ctx.fill(); };
  /** One field: slice i between two distances. */
  function field(i, from, to) {
    const a = i * L.SLICE - Math.PI / 2;
    ctx.beginPath();
    ctx.arc(0, 0, to, a - L.SLICE / 2, a + L.SLICE / 2);
    ctx.arc(0, 0, from, a + L.SLICE / 2, a - L.SLICE / 2, true);
    ctx.closePath();
  }

  function drawBoard() {
    const { bull, ring, in: inner, triple, out, double } = L.RINGS;
    disc(0, 0.03, 1.25, 'rgba(8,24,30,.22)');
    disc(0, 0, 1.24, '#12323b');
    disc(0, 0, double + 0.012, '#d9e2e4');
    for (let i = 0; i < 20; i++) {
      const dark = i % 2 === 0;
      for (const [from, to, strong] of [[ring, inner], [inner, triple, true], [triple, out], [out, double, true]]) {
        field(i, from, to);
        ctx.fillStyle = strong ? (dark ? '#d8433f' : '#2f9a62') : dark ? '#24404a' : '#f6ecd2';
        ctx.fill();
      }
    }
    ctx.strokeStyle = '#c3cdd0';
    ctx.lineWidth = 0.008;
    for (let i = 0; i < 20; i++) { const a = (i + 0.5) * L.SLICE - Math.PI / 2; ctx.beginPath(); ctx.moveTo(Math.cos(a) * ring, Math.sin(a) * ring); ctx.lineTo(Math.cos(a) * double, Math.sin(a) * double); ctx.stroke(); }
    for (const r of [inner, triple, out, double]) { ctx.beginPath(); ctx.arc(0, 0, r, 0, TURN); ctx.stroke(); }
    disc(0, 0, ring, '#2f9a62');
    disc(0, 0, bull, '#d8433f');
    for (const r of [ring, bull]) { ctx.beginPath(); ctx.arc(0, 0, r, 0, TURN); ctx.stroke(); }
    ctx.fillStyle = '#fff';
    ctx.font = '750 .15px "Bricolage Grotesque", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    L.ORDER.forEach((number, i) => { const a = i * L.SLICE - Math.PI / 2; ctx.fillText(number, Math.cos(a) * 1.12, Math.sin(a) * 1.12 + 0.008); });
  }

  /** The field that is good to hit now. */
  function drawAdvice() {
    const { number, times } = L.aimFor(state.left[state.turn], state.level < 3 || two());
    const { bull, ring, in: inner, triple, out, double } = L.RINGS;
    ctx.save();
    if (number === 25) { ctx.beginPath(); ctx.arc(0, 0, times === 2 ? bull : ring, 0, TURN); } else {
      const i = L.ORDER.indexOf(number);
      if (times === 1) field(i, triple, out); else field(i, times === 3 ? inner : out, times === 3 ? triple : double);
    }
    ctx.globalAlpha = 0.3 + (reduced.matches ? 0.15 : 0.15 * Math.sin(clock * 4));
    ctx.fillStyle = '#ffd034';
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.lineWidth = 0.028;
    ctx.strokeStyle = '#ffd034';
    ctx.stroke();
    ctx.restore();
  }

  function drawDart(x, y, color, size = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(0.5);
    ctx.scale(size, size);
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(8,24,30,.3)';
    ctx.lineWidth = 0.03;
    ctx.beginPath();
    ctx.moveTo(0.03, 0.02);
    ctx.lineTo(0.1, 0.34);
    ctx.stroke();
    ctx.strokeStyle = '#dfe6ea';
    ctx.lineWidth = 0.016;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 0.1);
    ctx.stroke();
    ctx.strokeStyle = '#5d6b78';
    ctx.lineWidth = 0.034;
    ctx.beginPath();
    ctx.moveTo(0, 0.1);
    ctx.lineTo(0, 0.23);
    ctx.stroke();
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, 0.24);
      ctx.lineTo(s * 0.065, 0.3);
      ctx.lineTo(s * 0.065, 0.41);
      ctx.lineTo(0, 0.37);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 0.01;
      ctx.stroke();
    }
    ctx.restore();
  }

  function draw() {
    const dpr = canvas.dpr || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    ctx.setTransform(dpr * unit, 0, 0, dpr * unit, dpr * middle[0], dpr * middle[1]);
    drawBoard();
    if (mine() && shell.progress.settings.help) drawAdvice();
    for (const d of stuck) drawDart(d.x, d.y, COLORS[d.player]);
    if (flying) {
      const k = flying.t / FLY;
      drawDart(flying.x + (1 - k) * 0.25, flying.y + (1 - k) * 0.9, COLORS[flying.player], 1 + (1 - k) * 1.5);
    }
    if (aim && mine()) {
      const [x, y] = sway();
      ctx.lineCap = 'round';
      for (const [width, color] of [[0.05, '#fff'], [0.024, '#d6336c']]) {
        ctx.lineWidth = width;
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, 0.105, 0, TURN);
        for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.moveTo(x + u * 0.07, y + v * 0.07); ctx.lineTo(x + u * 0.15, y + v * 0.15); }
        ctx.stroke();
      }
      disc(x, y, 0.016, '#d6336c');
    }
    ctx.textAlign = 'center';
    for (const t of texts) {
      const k = Math.min(1, t.t * 7);
      ctx.globalAlpha = Math.min(1, (1.1 - t.t) * 3);
      ctx.font = `800 ${(t.big ? 0.32 : 0.22) * k}px "Bricolage Grotesque", sans-serif`;
      ctx.lineJoin = 'round';
      ctx.lineWidth = 0.07;
      ctx.strokeStyle = '#12323b';
      const y = Math.max(-1.05, t.y - 0.08 - t.t * 0.2);
      const x = Math.max(-0.75, Math.min(0.75, t.x));
      ctx.strokeText(t.text, x, y);
      ctx.fillStyle = t.big ? '#ffd034' : '#fff';
      ctx.fillText(t.text, x, y);
    }
    ctx.globalAlpha = 1;
  }

  function tick(now) {
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
    last = now;
    frame = 0;
    clock += dt;
    if (aim) aim.held += dt;
    if (flying && (flying.t += dt) >= FLY) land();
    else if (after && !shell.dialogOpen() && !flying && (resting -= dt) <= 0) { const work = after; after = null; work(); }
    for (const t of texts) t.t += dt;
    texts = texts.filter((t) => t.t < 1.1);
    draw();
    const moving = flying || after || texts.length || (mine() && (aim || shell.progress.settings.help) && !reduced.matches);
    if (moving && !document.hidden) frame = requestAnimationFrame(tick); else last = 0;
  }

  /* ---------- Input ---------- */

  let finger = -1;
  /** The aim floats above a finger, so that it can be seen. */
  function point(e) {
    const lift = e.pointerType === 'mouse' ? 0 : 0.42;
    const [x, y] = [(e.clientX - middle[0]) / unit, (e.clientY - middle[1]) / unit - lift];
    const held = aim ? aim.held : 0;
    aim = { x: Math.max(-1.2, Math.min(1.2, x)), y: Math.max(-1.2, Math.min(1.2, y)), held };
    wake();
  }
  $('board').addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button || !mine()) return;
    finger = e.pointerId;
    $('board').setPointerCapture(e.pointerId);
    if (e.pointerType !== 'mouse') aim = null;
    point(e);
  });
  $('board').addEventListener('pointermove', (e) => { if (e.isPrimary && mine() && (finger === e.pointerId || e.pointerType === 'mouse')) point(e); });
  $('board').addEventListener('pointerup', (e) => {
    if (finger !== e.pointerId) return;
    finger = -1;
    if (aim && mine()) launch(...L.scatter(sway(), 0.012));
  });
  $('board').addEventListener('pointercancel', () => { finger = -1; aim = null; wake(); });
  $('board').addEventListener('pointerleave', () => { if (finger < 0) { aim = null; wake(); } });

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || !mine()) return;
    const key = e.key.toLowerCase();
    const way = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key];
    if (way) {
      e.preventDefault();
      if (!aim) aim = { x: 0, y: 0, held: 0 };
      const far = e.shiftKey ? 0.03 : 0.09;
      aim.x = Math.max(-1.1, Math.min(1.1, aim.x + way[0] * far));
      aim.y = Math.max(-1.1, Math.min(1.1, aim.y + way[1] * far));
      shell.announce(L.scoreAt(aim.x, aim.y).name);
      wake();
    } else if ((key === ' ' || key === 'enter') && aim && (e.target === document.body || e.target.id === 'board')) { e.preventDefault(); launch(...L.scatter(sway(), 0.012)); }
  });

  $('restart').addEventListener('click', () => { Sound.drop(); begin(L.newGame(state.level)); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && state) wake(); });
  for (const dialog of document.querySelectorAll('dialog')) dialog.addEventListener('close', () => { if (state) wake(); });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', readTheme);

  readTheme();
  shell.applySettings();
  const { saved } = shell;
  begin(saved && saved.state ? saved.state : L.newGame(saved ? saved.level - 1 : 0));
  layout();
  new ResizeObserver(layout).observe($('stage'));
  window.addEventListener('resize', layout);
})();
