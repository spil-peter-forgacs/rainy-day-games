/* Jobs, time and buttons. Drawing is in render.js; menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const ABOUT = { dig: 'digs straight down', tunnel: 'digs through walls', build: 'builds twelve steps up', stop: 'sends the others back', umbrella: 'falls softly from now on' };

  let level = null;
  let state = null;
  let chosen = '';
  let waiting = true;
  let paused = false;
  let fast = false;
  let demo = null; // jobs still to be shown, when the computer plays
  let asked = false;
  let rest = 0;
  let alone = 0; // seconds only stoppers are left
  let sounded = {};

  const view = window.createRenderer($('canvas'), frame);
  const shell = window.createShell({
    store: 'mole-crew-v1',
    unit: ['mole', 'moles'],
    done: 'Home safe:',
    higher: true,
    onLevel: (number) => start(number),
  });

  $('shelf').append(...L.JOBS.map((job) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.job = job;
    const picture = document.createElement('canvas');
    window.createRenderer.icon(picture, job);
    const name = document.createElement('small');
    name.textContent = L.NAMES[job];
    const count = document.createElement('b');
    b.append(picture, name, count);
    return b;
  }));

  function start(number, show = false) {
    level = L.createLevel(number);
    state = L.newGame(level);
    demo = show ? level.way.slice() : null;
    chosen = '';
    waiting = !show;
    paused = false;
    asked = false;
    rest = alone = 0;
    view.setLevel(level, state);
    shell.enter(number);
    shell.save({ level: number });
    layout();
    refresh();
    shell.say(show ? 'Watch how it can be done' : `Bring ${level.need === level.moles ? 'all' : `at least ${level.need} of ${level.moles}`} home. Tap to start`);
  }
  function refresh() {
    shell.setMoves(state.home);
    $('home-count').textContent = `${state.home}/${level.need}`;
    $('home-count').classList.toggle('enough', state.home >= level.need);
    $('left-count').textContent = level.moles - state.home - state.lost;
    for (const b of $('shelf').children) {
      const { job } = b.dataset;
      const n = state.jobs[job];
      b.hidden = !level.jobs[job];
      b.lastElementChild.textContent = n;
      b.classList.toggle('poor', !n && job !== 'stop');
      b.classList.toggle('chosen', chosen === job);
      b.setAttribute('aria-pressed', String(chosen === job));
      b.setAttribute('aria-label', `${L.NAMES[job]}, ${n} left. ${ABOUT[job]}`);
    }
    $('restart').disabled = waiting;
    $('pause').disabled = waiting || state.over;
    $('pause').setAttribute('aria-pressed', String(paused));
    $('fast').setAttribute('aria-pressed', String(fast));
    $('ring').disabled = state.over || state.home < level.need || !!demo;
  }

  /* ---------- Time ---------- */

  function frame(dt) {
    if (!state || waiting || paused || state.over || document.hidden || shell.dialogOpen()) return false;
    rest += dt * (fast ? 3 : 1);
    const events = [];
    while (rest >= 1 / L.TICKS && !state.over) {
      rest -= 1 / L.TICKS;
      while (demo && demo.length && demo[0][0] <= state.tick) { const [, i, job] = demo.shift(); if (L.give(level, state, i, job)) given(i, job); }
      L.step(level, state, events);
    }
    const left = L.active(state);
    if (left.length && state.out >= level.moles && left.every((m) => m.state === 'stop')) {
      if (!alone) shell.say('Tap a stopper to let him walk on');
      alone += dt;
      if (alone > 12 || demo) state.bell = true;
    } else alone = 0;
    for (const e of events) happen(e);
    if (events.length) refresh();
    return true;
  }
  function once(name, play, gap) { const now = performance.now(); if (now - (sounded[name] || 0) > gap) { sounded[name] = now; play(); } }
  function happen(e) {
    if (e.type === 'out') Sound.tick();
    if (e.type === 'dig') { view.paint(e.x - 8, e.y - 12, e.x + 8, e.y + 5); view.burst(e.x, e.y, ['#b07b4c', '#9c6a3f'], 2, 9); once('dig', () => Sound.turn(), 150); }
    if (e.type === 'knock') { view.paint(e.x - 8, e.y - 2, e.x + 8, e.y + 4); once('knock', () => Sound.plink(300 + e.n * 45, 0.08), 90); if (e.n === 10) Sound.nope(); }
    if (e.type === 'clink') { Sound.plink(1500, 0.1); view.burst(e.x, e.y, ['#fff', '#ffd034'], 6); }
    if (e.type === 'home') { view.leave(e.x, e.y, true); view.word(e.x, e.y, `${state.home}`); Sound.plink([523, 587, 659, 698, 784, 880, 988, 1047, 1175, 1319][Math.min(9, state.home - 1)], 0.25); shell.buzz(10); if (state.home === level.need) shell.say('Enough are home. Every one more counts'); }
    if (e.type === 'lost') { view.leave(e.x, e.y, false); shell.buzz(40); if (e.why === 'water') { Sound.pop(4); view.burst(e.x, e.y, ['#8fd0ee', '#fff'], 14, 18); } else { Sound.nope(); view.burst(e.x, e.y, ['#ffd034', '#fff'], 10, 16); } if (!demo) shell.say({ water: 'Splash! That one goes home by boat', bump: 'Too deep without an umbrella', deep: 'That one dug too deep' }[e.why]); }
    if (e.type === 'won' || e.type === 'missed') over(e.type === 'won');
  }
  function over(won) {
    const mine = state;
    if (demo) { setTimeout(() => { if (state === mine) start(level.level); }, 1400); return; }
    if (!won) { shell.say(`Only ${state.home} of ${level.need}. Restart to try again`); Sound.drop(); refresh(); return; }
    Sound.win();
    shell.buzz([20, 40, 60]);
    shell.save({ level: level.level + 1 });
    const jobs = state.used.length;
    setTimeout(() => { if (state === mine) shell.finish(level.target, { say: state.home === level.moles ? `Everybody is home! You gave ${jobs} ${jobs === 1 ? 'job' : 'jobs'}, the computer ${level.way.length}.` : `The computer got ${level.target} home.` }); }, 1000);
  }

  /* ---------- Giving jobs ---------- */

  function given(i, job) {
    const m = state.moles[i];
    Sound.cork();
    shell.buzz(10);
    view.burst(m.x, m.y - 3, ['#fff', '#ffd034'], 6, 10);
    shell.announce(`${L.NAMES[job]}, ${state.jobs[job]} left`);
  }
  function begin() { waiting = false; shell.say(chosen ? `${L.NAMES[chosen]}: ${ABOUT[chosen]}` : 'Choose a job, then tap a mole'); Sound.whistle(); refresh(); view.wake(); }
  function tap(px, py) {
    if (state.over || demo) return;
    if (waiting) { begin(); return; }
    const [x, y] = view.toCell(px, py);
    const reach = Math.max(6, 30 / view.unit());
    const near = state.moles.map((m, i) => ({ m, i, d: Math.hypot(m.x + 0.5 - x, m.y - 2.5 - y) })).filter((o) => o.d < reach && o.m.state !== 'home' && o.m.state !== 'lost').sort((a, b) => a.d - b.d);
    if (!near.length) return;
    if (!chosen) {
      const stop = near.find((o) => o.m.state === 'stop');
      if (stop) { L.give(level, state, stop.i, 'stop'); given(stop.i, 'stop'); refresh(); } else shell.say('Choose a job first');
      return;
    }
    const one = near.find((o) => L.can(level, state, o.m, chosen));
    if (!one) {
      Sound.nope();
      shell.say(!state.jobs[chosen] ? `No ${L.NAMES[chosen].toLowerCase()} left` : chosen === 'tunnel' ? 'Only close to a wall, facing it' : chosen === 'umbrella' ? 'That one has an umbrella' : 'Not while falling');
      return;
    }
    L.give(level, state, one.i, chosen);
    given(one.i, chosen);
    if (!state.jobs[chosen] && chosen !== 'stop') { chosen = ''; view.setJob(''); }
    refresh();
    view.wake();
  }
  function choose(job) {
    if (state.over || demo) return;
    chosen = chosen === job ? '' : job;
    Sound.pick();
    view.setJob(chosen);
    if (chosen) shell.say(`${L.NAMES[job]}: ${ABOUT[job]}`); else shell.say('');
    refresh();
  }
  function hint() {
    if (demo) { start(level.level); return; }
    if (asked) { asked = false; start(level.level, true); return; }
    asked = true;
    const count = {};
    for (const [, , job] of level.way) count[job] = (count[job] || 0) + 1;
    shell.say(`I used ${Object.entries(count).map(([job, n]) => `${n} ${L.NAMES[job].toLowerCase()}${n > 1 ? 's' : ''}`).join(', ')}. Press Hint again to watch`);
  }
  $('canvas').addEventListener('pointerdown', (e) => { if (!e.isPrimary || e.button) return; e.preventDefault(); const r = $('canvas').getBoundingClientRect(); tap(e.clientX - r.left, e.clientY - r.top); });
  $('shelf').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) choose(b.dataset.job); });
  $('restart').addEventListener('click', () => { Sound.drop(); start(level.level); });
  $('hint').addEventListener('click', hint);
  $('fast').addEventListener('click', () => { fast = !fast; Sound.tick(); refresh(); });
  $('pause').addEventListener('click', () => { paused = !paused; Sound.tick(); shell.say(paused ? 'Paused. You can still give jobs' : ''); refresh(); view.wake(); });
  $('ring').addEventListener('click', () => { if (state.home < level.need || state.over) return; for (const m of L.active(state)) { m.state = 'lost'; state.lost++; } state.over = true; over(true); });
  // With the keyboard: numbers choose a job, Tab-like arrows go from mole to mole.
  let focus = 0;
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen()) return;
    const key = e.key.toLowerCase();
    if (key >= '1' && key <= '5') { const list = [...$('shelf').children].filter((b) => !b.hidden); if (list[key - 1]) choose(list[key - 1].dataset.job); } else if (key === 'p') $('pause').click(); else if (key === 'f') $('fast').click(); else if (key === 'h') hint(); else if (key === 'arrowleft' || key === 'arrowright') {
      e.preventDefault();
      const list = L.active(state);
      if (!list.length) return;
      focus = (focus + (key === 'arrowright' ? 1 : list.length - 1)) % list.length;
      const m = list[focus];
      view.word(m.x, m.y, '▼');
      shell.announce(`Mole ${state.moles.indexOf(m) + 1}, ${m.state}`);
    } else if ((key === 'enter' || key === ' ') && document.activeElement === document.body) {
      e.preventDefault();
      if (waiting) { begin(); return; }
      const m = L.active(state)[focus];
      const i = state.moles.indexOf(m);
      const job = chosen || (m && m.state === 'stop' ? 'stop' : '');
      if (m && job && L.give(level, state, i, job)) { given(i, job); refresh(); } else Sound.nope();
    }
  });
  document.addEventListener('visibilitychange', () => view.wake());
  for (const d of document.querySelectorAll('dialog')) d.addEventListener('close', () => view.wake());
  function layout() { view.layout($('field').getBoundingClientRect()); }
  new ResizeObserver(layout).observe($('field'));
  const { saved } = shell;
  shell.applySettings();
  start(saved ? saved.level : 1);
  window.Game = { state: () => state, level: () => level, demo: (n, ticks) => { start(n, true); for (let i = 0; i < ticks; i++) { while (demo.length && demo[0][0] <= state.tick) { const [, k, job] = demo.shift(); L.give(level, state, k, job); } L.step(level, state); } view.paint(0, 0, L.W, L.H); refresh(); } };
})();
