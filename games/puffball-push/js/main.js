/* Fingers, time and sounds. Pictures are in render.js; menus and scores live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const D = window.Draw;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const NAME = { duck: 'duck', frog: 'frog', mouse: 'mouse', mole: 'mole', cat: 'cat', owl: 'owl' };

  let level = null;
  let s = null;
  let begun = false; // stands still until the first swipe
  let paused = false;
  let rest = 0;
  let last = 0;
  let steer = -1;
  const balls = new Map(); // ball id -> its picture
  const bushes = new Map();

  const shell = window.createShell({
    store: 'puffball-push-v1',
    unit: ['second', 'seconds'],
    timed: true,
    done: 'Last one left after',
    onLevel: (number) => start(number),
  });

  function start(number) {
    level = L.createLevel(number);
    s = L.begin(level);
    begun = paused = false;
    rest = 0;
    steer = -1;
    balls.clear();
    bushes.clear();
    $('board').setAttribute('viewBox', `-16 -24 ${L.W * 100 + 32} ${L.H * 100 + 42}`);
    $('board').innerHTML = `<g id="ground">${D.ground(level, s.grid)}</g><g id="balls"></g><g id="bushes"></g><g id="folk">${s.people.map(D.person).join('')}</g><g id="clouds"></g><g id="words"></g>`;
    s.grid.forEach((g, c) => { if (g === L.BUSH) { $('bushes').insertAdjacentHTML('beforeend', D.put(c, D.BUSH(c))); bushes.set(c, $('bushes').lastElementChild); } });
    shell.enter(number);
    shell.save({ level: number });
    shell.setMoves(0);
    shell.say({ 1: 'Swipe to walk, push the puffballs', 2: 'Pushed puffballs burst a little later', 3: 'They push at each other, too', 15: 'Only two handkerchiefs now' }[number] || 'Swipe to begin');
    people();
    draw();
    button();
  }
  function people() {
    $('people').innerHTML = s.people.map((p) => `<div class="${p.id ? '' : 'you'}${p.out ? ' out' : ''}">${D.portrait(p.who)}${D.CLOTH.repeat(Math.max(0, p.lives))}</div>`).join('');
  }
  function button() {
    $('pause').innerHTML = paused ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.500l10 6.500-10 6.500z"/></svg>Go on' : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.500 6v12M15.500 6v12"/></svg>Pause';
    $('pause').disabled = !begun || !!s.over;
    $('restart').disabled = !begun;
  }

  /* ---------- Drawing ---------- */

  function draw() {
    const folk = $('folk');
    const order = [];
    for (const p of s.people) {
      const el = folk.querySelector(`[data-who="${p.id}"]`);
      const w = L.where(p);
      el.setAttribute('transform', `translate(${(w.x * 100 + 50).toFixed(1)} ${(w.y * 100 + 50).toFixed(1)})`);
      el.classList.toggle('walks', begun && !paused && p.cell !== p.to && !p.out && !s.over);
      el.classList.toggle('safe', p.safe > 0 && !p.out);
      if (p.d % 2) el.querySelector('.face').setAttribute('transform', `translate(0 40) scale(${p.d === 3 ? -0.92 : 0.92} .92)`);
      order.push([w.y, el]);
    }
    order.sort((a, b) => a[0] - b[0]);
    order.forEach(([, el], i) => { if (folk.children[i] !== el) folk.insertBefore(el, folk.children[i]); });
    const here = new Set();
    for (const b of s.balls) {
      here.add(b.id);
      let el = balls.get(b.id);
      if (!el) {
        $('balls').insertAdjacentHTML('beforeend', `<g><g class="ball up">${D.BALL}</g></g>`);
        el = $('balls').lastElementChild;
        balls.set(b.id, el);
      }
      const f = b.d < 0 ? 0 : b.f;
      const x = b.cell % L.W + (b.d < 0 ? 0 : L.DIRS[b.d][0] * f);
      const y = Math.floor(b.cell / L.W) + (b.d < 0 ? 0 : L.DIRS[b.d][1] * f);
      el.setAttribute('transform', `translate(${(x * 100 + 50).toFixed(1)} ${(y * 100 + 50).toFixed(1)})`);
      if (b.d >= 0) el.querySelector('.roll').setAttribute('transform', `rotate(${Math.round((L.DIRS[b.d][0] * x + L.DIRS[b.d][1] * y) * 190 * (b.d === 3 ? -1 : 1))})`);
      el.firstElementChild.classList.toggle('hot', b.fuse > 0);
    }
    for (const [id, el] of balls) if (!here.has(id)) { el.remove(); balls.delete(id); }
  }
  function word(p, text) {
    const w = L.where(p);
    $('words').insertAdjacentHTML('beforeend', `<g transform="translate(${Math.min(780, Math.max(120, w.x * 100 + 50))} ${Math.max(50, w.y * 100 - 32)})"><text class="word">${text}</text></g>`);
    const el = $('words').lastElementChild;
    setTimeout(() => el.remove(), 1300);
  }

  /* ---------- Time ---------- */

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!s || !begun || paused || s.over || document.hidden || shell.dialogOpen()) return;
    advance(dt);
  }
  function advance(dt) {
    rest += dt;
    const events = [];
    if (s.people[0].skill === undefined) s.people[0].want = steer;
    while (rest >= L.STEP && !s.over) { rest -= L.STEP; L.step(s, events); }
    for (const e of events) happen(e);
    shell.setMoves(Math.floor(s.time));
    draw();
  }
  function happen(e) {
    if (e.type === 'push') { if (!e.by) { Sound.whoosh(); shell.buzz(8); } }
    if (e.type === 'hiss' && !e.by) Sound.nope();
    if (e.type === 'stop') Sound.tick();
    if (e.type === 'bush') { const el = bushes.get(e.cell); if (el) el.remove(); bushes.delete(e.cell); }
    if (e.type === 'burst') {
      Sound.pop(4);
      $('clouds').insertAdjacentHTML('beforeend', `<g>${D.cloud(e.cells)}</g>`);
      const el = $('clouds').lastElementChild;
      setTimeout(() => el.remove(), 620);
    }
    if (e.type === 'hurry') { Sound.toot(); shell.say('The ground gets restless!'); }
    if (e.type === 'sneeze' || e.type === 'out') {
      const p = s.people[e.id];
      const el = document.querySelector(`[data-who="${e.id}"]`);
      el.classList.remove('sneeze');
      void el.getBoundingClientRect();
      el.classList.add('sneeze');
      word(p, 'Achoo!');
      Sound.drop();
      if (!e.id) { shell.buzz(50); shell.say(e.type === 'out' ? '' : `${p.lives} ${p.lives === 1 ? 'handkerchief' : 'handkerchiefs'} left`); } else if (e.type === 'out') { Sound.plink(760, 0.25); shell.say(`The ${NAME[p.who]} is out`); }
      if (e.type === 'out') el.classList.add('out');
      people();
    }
    if (e.type === 'lost') { Sound.nope(); button(); shell.say('Achoo! No handkerchief left. Swipe to try again'); shell.announce('You are out.'); lostAt = performance.now(); }
    if (e.type === 'won') {
      const mine = s;
      Sound.win();
      shell.buzz([20, 40, 60]);
      button();
      const used = level.people[0].lives - s.people[0].lives;
      setTimeout(() => {
        if (s !== mine) return;
        shell.save({ level: level.level + 1 });
        shell.finish(0, { note: used ? `${used} ${used === 1 ? 'sneeze' : 'sneezes'}` : '', say: used ? 'The best ones don’t sneeze at all.' : 'And you did not sneeze once!' });
      }, 1300);
    }
  }
  let lostAt = 0;

  /* ---------- Steering ---------- */

  function go(d) {
    if (paused) return;
    if (s.over) { if (s.over === 'lost' && performance.now() - lostAt > 900) start(level.level); else return; }
    if (!begun) { begun = true; shell.say(''); button(); }
    if (d !== steer) s.people[0].once = d; // a short flick is at least one step
    steer = d;
  }
  let finger = null;
  $('app').addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button || e.target.closest('button, a')) return;
    finger = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  window.addEventListener('pointermove', (e) => {
    if (!finger || e.pointerId !== finger.id || shell.dialogOpen()) return;
    const [dx, dy] = [e.clientX - finger.x, e.clientY - finger.y];
    const far = Math.hypot(dx, dy);
    if (far < 16) return;
    // The side has to be clear, so that a slanting finger does not waver.
    if (Math.max(Math.abs(dx), Math.abs(dy)) > Math.min(Math.abs(dx), Math.abs(dy)) * 1.25) go(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0);
    if (far > 30) { finger.x = e.clientX - (dx / far) * 30; finger.y = e.clientY - (dy / far) * 30; }
  });
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, (e) => { if (finger && e.pointerId === finger.id) { finger = null; steer = -1; } });
  const KEYS = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'];
  const held = [];
  document.addEventListener('keydown', (e) => {
    const d = KEYS.indexOf(e.key);
    if (d < 0 || shell.dialogOpen()) return;
    e.preventDefault();
    if (!held.includes(d)) { held.push(d); go(d); }
  });
  document.addEventListener('keyup', (e) => { const i = held.indexOf(KEYS.indexOf(e.key)); if (i >= 0) { held.splice(i, 1); steer = held.length ? held[held.length - 1] : -1; } });
  window.addEventListener('blur', () => { held.length = 0; steer = -1; });

  $('restart').addEventListener('click', () => { Sound.drop(); start(level.level); });
  $('pause').addEventListener('click', () => { paused = !paused; shell.say(paused ? 'Paused' : ''); button(); });

  /** For pictures and tests: the player is led by the computer. */
  window.Puff = { state: () => s, auto(seconds, skill = 1) { s.people[0].skill = skill; begun = true; for (let t = 0; t < seconds && !s.over; t += 0.05) advance(0.05); button(); }, stop() { paused = true; } };
  start((shell.saved && shell.saved.level) || 1);
  requestAnimationFrame((now) => { last = now; frame(now); });
})();
