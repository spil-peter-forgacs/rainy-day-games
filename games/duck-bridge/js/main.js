/* Building with the finger, and letting them walk. Drawing is in render.js; menus and scores live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);

  let level = null;
  let game = null; // { level, beams, past, helped }
  let kind = L.PLANK;
  let run = null;
  let worst = null; // how hard each beam had to work in the last walk
  let from = null; // where a new beam begins
  let ghost = null;
  let hinted = null;
  let cursor = null;
  let press = null;
  let rest = 0;

  const view = window.createRenderer($('canvas'), frame);
  const shell = window.createShell({
    store: 'duck-bridge-v1',
    unit: ['coin', 'coins'],
    done: 'Across for',
    onLevel: (number) => start(number),
  });

  function start(number, saved) {
    level = L.createLevel(number);
    game = { level: number, beams: [], past: [], helped: 0, ...saved };
    run = worst = from = ghost = hinted = cursor = null;
    view.setLevel(level);
    shell.enter(number);
    show();
    tell();
  }
  function tell(text) {
    shell.say(text || (game.beams.length ? '' : { 1: 'Drag from one yellow point to the other', 2: 'The rock in the middle holds, too', 3: 'Planks alone would fold. Hold them up with struts', 6: 'Ropes can hang from the clouds' }[game.level] || ''));
  }
  function show() {
    view.set({ beams: game.beams, run, worst, ghost, hint: hinted && !hinted.off ? hinted : null, from: from || null, cursor, ends: from ? ends() : null });
    shell.setMoves(L.cost(game.beams));
    for (const b of $('shelf').querySelectorAll('[data-kind]')) { b.classList.toggle('chosen', +b.dataset.kind === kind); b.setAttribute('aria-pressed', String(+b.dataset.kind === kind)); }
    $('undo').disabled = !!run || !game.past.length;
    $('restart').disabled = !!run || !game.beams.length;
    $('hint').disabled = !!run;
    $('go').innerHTML = run ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h10v10H7z"/></svg>Stop' : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.500l12 7.500-12 7.500z"/></svg>Walk';
    $('go').disabled = !run && !game.beams.length;
  }
  const save = () => shell.save({ ...game, past: game.past.slice(-40) });
  function change(beams) { game.past.push(game.beams); game.beams = beams; worst = hinted = null; save(); show(); tell(); }

  /* ---------- Walking ---------- */

  function go() {
    if (run) { stop(); return; }
    if (!game.beams.length) return;
    from = ghost = hinted = cursor = null;
    run = L.build(level, game.beams);
    rest = 0;
    Sound.whistle();
    shell.say('');
    show();
  }
  function stop(text) {
    if (!run) return;
    worst = run.sticks.map((k) => (k.broken ? 1 : k.worst));
    run = null;
    show();
    tell(text || (worst.some((w) => w >= 1) ? 'Red ones had too much to carry' : ''));
  }
  function frame(dt) {
    if (!run) return false;
    if (document.hidden || shell.dialogOpen()) return true;
    rest += dt;
    const events = [];
    while (rest >= L.STEP && !run.over) { rest -= L.STEP; L.step(level, run, events); }
    for (const e of events) happen(e);
    return true;
  }
  function happen(e) {
    if (e.type === 'crack') { Sound.nope(); Sound.tick(); shell.buzz(40); view.burst(e.x, e.y, ['#c98f52', '#6b4326', '#e0bd84'], 9); }
    if (e.type === 'fall') Sound.toot();
    if (e.type === 'splash') { Sound.pop(5); view.burst(e.x, e.y, ['#dff3fb', '#8fd0ee', '#fff'], 16, 2.6); }
    if (e.type === 'home') { Sound.plink(660 + run.walkers.filter((w) => w.home).length * 90, 0.25); view.burst(e.x, e.y + 0.6, ['#ff86bf', '#ffd034', '#fff'], 6, 1.4); }
    if (e.type === 'lost') { const mine = run; shell.announce('They fell into the water.'); setTimeout(() => { if (run === mine) stop('Splash! Red ones had too much to carry'); }, 700); }
    if (e.type === 'won') {
      const mine = run;
      Sound.win();
      shell.buzz([20, 40, 60]);
      const cost = L.cost(game.beams);
      const { helped } = game;
      setTimeout(() => {
        if (run !== mine) return;
        shell.save({ level: level.level + 1 });
        shell.finish(level.target, { note: helped ? `${helped} ${helped === 1 ? 'hint' : 'hints'}` : '', say: cost < level.target ? `The beaver paid ${level.target}. Yours is cheaper!` : cost === level.target ? 'As cheap as the beaver’s bridge.' : `It holds! The beaver did it for ${level.target}.` });
      }, 900);
    }
  }

  /* ---------- Building ---------- */

  const usable = (x, y) => L.isAnchor(level, x, y) || game.beams.some((b) => (b[0] === x && b[1] === y) || (b[2] === x && b[3] === y));
  /** All points where a beam from `from` may end. */
  function ends() {
    const list = [];
    for (let x = 0; x <= level.gap; x++) for (let y = -3; y <= 4; y++) if (!L.allowed(level, game.beams, [from[0], from[1], x, y, kind])) list.push([x, y]);
    return list;
  }
  function near(x, y, list, most = 9) {
    let best = null;
    for (const p of list) { const d = Math.hypot(p[0] - x, p[1] - y); if (d < most) { most = d; best = p; } }
    return best;
  }
  function joints() { const map = new Map(level.anchors.map((a) => [a.join(), a])); for (const b of game.beams) { map.set(`${b[0]},${b[1]}`, [b[0], b[1]]); map.set(`${b[2]},${b[3]}`, [b[2], b[3]]); } return [...map.values()]; }
  function beamAt(x, y) {
    let [best, most] = [-1, 0.3];
    game.beams.forEach((b, i) => {
      const [dx, dy] = [b[2] - b[0], b[3] - b[1]];
      const t = Math.max(0.12, Math.min(0.88, ((x - b[0]) * dx + (y - b[1]) * dy) / (dx * dx + dy * dy)));
      const d = Math.hypot(x - b[0] - dx * t, y - b[1] - dy * t);
      if (d < most) { most = d; best = i; }
    });
    return best;
  }
  function add(b) {
    const why = L.allowed(level, game.beams, b);
    if (why) { Sound.nope(); return false; }
    Sound.cork();
    shell.buzz(8);
    change(game.beams.concat([b]));
    shell.announce(`${L.KINDS[b[4]].name} built. ${L.cost(game.beams)} coins.`);
    return true;
  }
  const point = (e) => { const r = $('canvas').getBoundingClientRect(); return view.toWorld(e.clientX - r.left, e.clientY - r.top); };
  const reach = () => Math.max(0.42, 26 / view.unit());

  $('canvas').addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button) return;
    e.preventDefault();
    if (run) { if (run.over || run.lost) stop(); return; }
    const [x, y] = point(e);
    cursor = null;
    const j = near(x, y, joints(), reach());
    press = { x, y, moved: false, old: from, on: j };
    if (j && !(from && near(x, y, ends(), reach()) && !(from[0] === j[0] && from[1] === j[1]))) { from = j; Sound.pick(); }
    try { $('canvas').setPointerCapture(e.pointerId); } catch (err) { /* the finger is gone already */ }
    show();
  });
  $('canvas').addEventListener('pointermove', (e) => {
    if (!press || !e.isPrimary || run) return;
    const [x, y] = point(e);
    if (!press.moved && Math.hypot(x - press.x, y - press.y) < Math.max(0.3, 12 / view.unit())) return;
    press.moved = true;
    if (!from) return;
    const goal = near(x, y, ends());
    const next = goal && Math.hypot(x - from[0], y - from[1]) > 0.4 ? [from[0], from[1], goal[0], goal[1], kind] : null;
    if (next && (!ghost || next.join() !== ghost.join())) Sound.tick();
    ghost = next;
    show();
  });
  $('canvas').addEventListener('pointerup', (e) => {
    if (!press || !e.isPrimary || run) { press = null; return; }
    const p = press;
    press = null;
    if (p.moved) { const b = ghost; ghost = null; from = null; if (b) add(b); show(); return; }
    // A tap: the end of a beam, the start of one, or taking one away.
    const [x, y] = [p.x, p.y];
    if (p.old) {
      const goal = near(x, y, ends(), reach());
      const start = p.old;
      if (goal && !(goal[0] === start[0] && goal[1] === start[1])) { from = null; add([start[0], start[1], goal[0], goal[1], kind]); show(); return; }
      if (p.on && p.on[0] === start[0] && p.on[1] === start[1]) { from = null; show(); return; }
    }
    if (p.on) { from = p.on; tell('Now tap where it should end'); show(); return; }
    from = null;
    const i = beamAt(x, y);
    if (i >= 0) { Sound.drop(); change(game.beams.filter((_, k) => k !== i)); } else show();
  });
  $('canvas').addEventListener('pointercancel', () => { press = ghost = from = null; if (!run) show(); });

  function undo() { if (run || !game.past.length) return; game.beams = game.past.pop(); worst = hinted = from = null; Sound.drop(); save(); show(); tell(); }
  function hint() {
    if (run) return;
    if (hinted) { const b = hinted; hinted = null; game.helped++; if (b.off) { Sound.drop(); change(game.beams.filter((c) => !L.same(b, c))); } else { from = null; const k = kind; kind = b[4]; add(b.slice()); kind = k; } show(); return; }
    const twin = (b) => game.beams.find((c) => L.same(b, c));
    const missing = level.best.find((b) => !twin(b));
    const wrong = game.beams.find((c) => !level.best.some((b) => L.same(b, c) && b[4] === c[4]));
    from = null;
    if (missing) { hinted = missing; shell.say(`${L.KINDS[missing[4]].name} here? Press Hint again`); } else if (wrong) { hinted = Object.assign(wrong.slice(), { off: true }); worst = game.beams.map((b) => (b === wrong ? 1 : 0)); shell.say('I’d do without the red one. Press Hint again'); } else shell.say('That will hold. Let them walk!');
    show();
  }
  $('undo').addEventListener('click', undo);
  $('restart').addEventListener('click', () => { if (run || !game.beams.length) return; Sound.drop(); from = null; change([]); });
  $('hint').addEventListener('click', hint);
  $('go').addEventListener('click', go);
  $('shelf').addEventListener('click', (e) => { const b = e.target.closest('[data-kind]'); if (!b) return; kind = +b.dataset.kind; Sound.pick(); hinted = null; const k = L.KINDS[kind]; shell.say(['Planks are for walking on', 'Struts hold, pushed or pulled', 'Ropes only hold when pulled, but they are long'][kind]); shell.announce(`${k.name}, ${k.price} coins for each step of length`); show(); });
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen()) return;
    const key = e.key.toLowerCase();
    const way = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, 1], arrowdown: [0, -1] }[key];
    if (way && !run) {
      e.preventDefault();
      cursor = cursor ? [Math.max(0, Math.min(level.gap, cursor[0] + way[0])), Math.max(-3, Math.min(4, cursor[1] + way[1]))] : [0, 0];
      if (from) { const b = [from[0], from[1], cursor[0], cursor[1], kind]; ghost = L.allowed(level, game.beams, b) ? null : b; }
      show();
      shell.announce(`${cursor[0]}, ${cursor[1]}${usable(...cursor) ? ', joint' : ''}`);
    } else if (key === 'enter' && cursor && !run && document.activeElement === document.body) {
      if (from) { const b = [from[0], from[1], cursor[0], cursor[1], kind]; from = ghost = null; add(b); } else if (usable(...cursor)) from = cursor.slice(); else Sound.nope();
      show();
    } else if (key >= '1' && key <= '3') { kind = key - 1; show(); } else if (key === 'g') go(); else if (key === 'u') undo(); else if (key === 'h') hint(); else if (key === 'escape') { from = ghost = null; if (run) stop(); show(); }
  });

  const layout = () => view.layout($('field').getBoundingClientRect());
  new ResizeObserver(layout).observe($('field'));
  layout();
  const { saved } = shell;
  shell.applySettings();
  start(saved ? saved.level : 1, saved && saved.beams ? saved : null);
  window.Game = { best: () => { game.beams = level.best.slice(); show(); }, build: (beams) => { game.beams = beams; show(); }, go, run: () => run };
})();
