/* Fingers, time and sounds. Pictures are in render.js; menus and scores live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const D = window.Draw;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);

  let level = null;
  let s = null;
  let begun = false; // stands still until the first touch
  let paused = false;
  let alone = 0; // for pictures and tests the mouse plays by itself
  let rest = 0;
  let last = 0;
  let steer = -1;
  let lostAt = 0;
  let looks = -1;
  let prints = 0;
  const shown = new Map(); // id of dust or bubble -> its picture

  const shell = window.createShell({
    store: 'dusty-attic-v1',
    unit: ['second', 'seconds'],
    timed: true,
    done: 'All clean in',
    onLevel: (number) => start(number),
  });

  function start(number) {
    level = L.createLevel(number);
    s = L.begin(level);
    begun = paused = false;
    rest = 0; steer = -1; looks = -1; prints = 0;
    shown.clear();
    $('board').setAttribute('viewBox', `-14 -14 ${level.w * 100 + 28} ${level.h * 100 + 28}`);
    $('board').innerHTML = `<g id="floor">${D.floor(level)}</g><g id="prints"></g><g id="soap"></g><g id="dust"></g>${D.mouse()}<g id="pipe"></g><g id="bubbles"></g><g id="pops"></g>`;
    shell.enter(number);
    shell.save({ level: number });
    shell.setMoves(0);
    shell.say(level.tip || 'Swipe to begin');
    counts();
    draw();
    button();
  }
  function counts() {
    const kinds = s.dust.map((k) => `<svg viewBox="-44 -66 88 110">${D.DUST[k.kind]}</svg>`).join('');
    $('counts').innerHTML = Array.from({ length: level.lives }, (_, i) => (i < s.me.lives ? D.HEART : D.HEART.replace('heart', 'heart gone'))).join('') + `<i></i>${kinds}`;
  }
  function button() {
    $('pause').innerHTML = paused ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.500l10 6.500-10 6.500z"/></svg>Go on' : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.500 6v12M15.500 6v12"/></svg>Pause';
    $('pause').disabled = !begun || !!s.over;
    $('restart').disabled = !begun;
  }

  /* ---------- Drawing ---------- */

  const at = (x, y) => `translate(${(x * 100 + 50).toFixed(1)} ${(y * 100 + 50).toFixed(1)})`;
  function picture(id, box, html) {
    let el = shown.get(id);
    if (!el) { $(box).insertAdjacentHTML('beforeend', html()); el = $(box).lastElementChild; shown.set(id, el); }
    return el;
  }
  function draw() {
    const here = new Set();
    const me = L.where(level, s.me);
    for (const k of s.dust) {
      here.add(k.id);
      const el = picture(k.id, 'dust', () => D.dust(k));
      const w = L.where(level, k);
      el.setAttribute('transform', at(w.x, w.y));
      const hidden = L.hidden(k);
      el.classList.toggle('hidden', hidden);
      if (hidden) el.classList.toggle('near', Math.hypot(w.x - me.x, w.y - me.y) < 1.7);
      el.classList.toggle('waits', k.rest > 0 || k.cell === k.to);
    }
    for (const b of s.bubbles) { here.add(b.id); picture(b.id, 'bubbles', () => D.bubble(b.big)).setAttribute('transform', at(b.x, b.y)); }
    for (const [id, el] of shown) if (!here.has(id)) { el.remove(); shown.delete(id); }
    $('me').setAttribute('transform', at(me.x, me.y));
    $('me').classList.toggle('walks', begun && !paused && !s.over && s.me.cell !== s.me.to);
    $('me').classList.toggle('safe', begun && s.me.safe > 0 && !s.over);
    $('me').classList.toggle('foams', s.foam > 0);
    if (looks !== s.me.d) {
      looks = s.me.d;
      if (looks % 2) $('me').querySelector('.face').setAttribute('transform', `translate(0 37) scale(${looks === 3 ? -0.95 : 0.95} .95)`);
      $('pipe').innerHTML = D.pipe(looks);
    }
    $('pipe').setAttribute('transform', at(me.x, me.y + 0.08));
  }
  /** What can't be seen leaves small footprints. */
  function footprints(dt) {
    prints += dt;
    if (prints < 0.3) return;
    prints = 0;
    for (const k of s.dust) {
      if (!L.hidden(k) || k.cell === k.to) continue;
      const w = L.where(level, k);
      $('prints').insertAdjacentHTML('beforeend', `<g class="track" transform="${at(w.x, w.y)} rotate(${k.d * 90})"><ellipse cx="-10" cy="6" rx="6" ry="9" fill="#7b5b3a"/><ellipse cx="10" cy="-6" rx="6" ry="9" fill="#7b5b3a"/></g>`);
      const el = $('prints').lastElementChild;
      setTimeout(() => el.remove(), 1600);
    }
  }
  function pop(x, y, big) {
    $('pops').insertAdjacentHTML('beforeend', `<g transform="${at(x, y)}"><g class="pop">${[0, 1, 2, 3, 4, 5, 6].map((i) => `<circle cx="${Math.round(Math.cos(i * 0.9) * (big ? 34 : 16))}" cy="${Math.round(Math.sin(i * 0.9) * (big ? 34 : 16))}" r="${big ? 9 : 5}" fill="${big && i % 2 ? '#ffd9ec' : '#dff3fb'}" stroke="#8fd0ee" stroke-width="2"/>`).join('')}</g></g>`);
    const el = $('pops').lastElementChild;
    setTimeout(() => el.remove(), 450);
  }

  let words = 0;
  /** Says something for a moment. */
  function flash(text) { shell.say(text); const mine = ++words; setTimeout(() => { if (mine === words && s && begun && !s.over && !paused) shell.say(''); }, 2200); }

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
    if (!alone) s.me.want = steer;
    while (rest >= L.STEP && !s.over) { rest -= L.STEP; if (alone) L.think(s, alone); L.step(s, events); }
    for (const e of events) happen(e);
    footprints(dt);
    shell.setMoves(Math.floor(s.time));
    draw();
  }
  function happen(e) {
    if (e.type === 'plop') { pop(e.x, e.y, false); Sound.tick(); }
    if (e.type === 'clean') { pop(e.x, e.y, true); Sound.pop(3); Sound.plink(520 + s.dusted * 40, 0.2); shell.buzz(12); counts(); if (s.dust.length === 1) flash('Only one left!'); }
    if (e.type === 'drop') { const c = e.cell; $('soap').innerHTML = `<g transform="${at(c % level.w, Math.floor(c / level.w))}">${D.soap}</g>`; }
    if (e.type === 'soap') { $('soap').innerHTML = ''; Sound.merge(2); flash('Foam! Bubbles to all sides'); }
    if (e.type === 'ouch') { Sound.nope(); shell.buzz(50); counts(); if (s.me.lives) flash('Achoo, dust!'); }
    if (e.type === 'lost') { button(); lostAt = performance.now(); shell.say('Too dusty! Swipe to try again'); shell.announce('You lost all hearts.'); }
    if (e.type === 'won') {
      const mine = s;
      Sound.win();
      shell.buzz([20, 40, 60]);
      button();
      const hurt = level.lives - s.me.lives;
      setTimeout(() => {
        if (s !== mine) return;
        shell.save({ level: level.level + 1 });
        shell.finish(0, { note: hurt ? `${hurt} ${hurt === 1 ? 'heart' : 'hearts'} lost` : '', say: hurt ? 'A star is for those who lose no heart.' : 'Not a speck on you!' });
      }, 900);
    }
  }

  /* ---------- Steering ---------- */

  function wake() {
    if (paused) return false;
    if (s.over) { if (s.over === 'lost' && performance.now() - lostAt > 900) start(level.level); else return false; }
    if (!begun) { begun = true; shell.say(''); button(); }
    return true;
  }
  function go(d) {
    if (!wake()) return;
    if (d !== steer) s.me.once = d; // a short flick is at least one step
    steer = d;
  }
  function blow() {
    if (!wake()) return;
    if (L.blow(s)) { Sound.cork(); draw(); }
  }
  // One finger walks, a tap or a second finger blows a bubble.
  let finger = null;
  $('app').addEventListener('pointerdown', (e) => {
    if (e.button || e.target.closest('button, a')) return;
    e.preventDefault();
    if (finger) { blow(); return; }
    finger = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
  });
  window.addEventListener('pointermove', (e) => {
    if (!finger || e.pointerId !== finger.id || shell.dialogOpen()) return;
    const [dx, dy] = [e.clientX - finger.x, e.clientY - finger.y];
    const far = Math.hypot(dx, dy);
    if (far < 16) return;
    finger.moved = true;
    if (Math.max(Math.abs(dx), Math.abs(dy)) > Math.min(Math.abs(dx), Math.abs(dy)) * 1.25) go(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0);
    if (far > 30) { finger.x = e.clientX - (dx / far) * 30; finger.y = e.clientY - (dy / far) * 30; }
  });
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, (e) => {
    if (!finger || e.pointerId !== finger.id) return;
    if (!finger.moved && type === 'pointerup' && !shell.dialogOpen()) blow();
    finger = null;
    steer = -1;
  });
  $('blow').addEventListener('pointerdown', (e) => { e.preventDefault(); blow(); });
  $('blow').addEventListener('click', (e) => { if (!e.detail) blow(); });
  const KEYS = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'];
  const held = [];
  document.addEventListener('keydown', (e) => {
    if (shell.dialogOpen() || !$('done').hidden) return;
    if (e.key === ' ' && !e.target.closest('button, a')) { e.preventDefault(); if (!e.repeat) blow(); return; }
    const d = KEYS.indexOf(e.key);
    if (d < 0) return;
    e.preventDefault();
    if (!held.includes(d)) { held.push(d); go(d); }
  });
  document.addEventListener('keyup', (e) => { const i = held.indexOf(KEYS.indexOf(e.key)); if (i >= 0) { held.splice(i, 1); steer = held.length ? held[held.length - 1] : -1; } });
  window.addEventListener('blur', () => { held.length = 0; steer = -1; });

  $('restart').addEventListener('click', () => { Sound.drop(); start(level.level); });
  $('pause').addEventListener('click', () => { paused = !paused; shell.say(paused ? 'Paused' : ''); button(); });

  /** For pictures and tests: the mouse plays by itself. */
  window.Attic = { state: () => s, auto(seconds, skill = 1) { alone = skill; if (!begun) wake(); for (let t = 0; t < seconds && !s.over; t += 0.05) advance(0.05); alone = 0; button(); }, stop() { paused = true; } };
  start((shell.saved && shell.saved.level) || 1);
  requestAnimationFrame((now) => { last = now; frame(now); });
})();
