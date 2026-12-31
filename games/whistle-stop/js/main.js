/* Game loop and input. Drawing is in render.js; menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const S = window.Scenery;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const PLAY = '<path d="M8 5.5v13l10-6.500z" fill="currentColor"/>';
  const STAND = '<path d="M8.500 6v12M15.500 6v12"/>';

  let land = null;
  let state = null;
  let waiting = true; // the clock stands still until the first tap
  let shown = -1;
  let shedKey = '';

  const view = window.createRenderer($('canvas'), frame);
  const shell = window.createShell({
    store: 'whistle-stop-v1',
    unit: ['second', 'seconds'],
    done: 'Everybody is there in',
    timed: true,
    onLevel: (number) => start(number),
  });
  const wagon = { p: view.wagonPicture('p'), g: view.wagonPicture('g') };

  function start(number) {
    land = L.createLevel(number);
    state = L.newGame(land);
    waiting = true;
    shown = -1;
    shedKey = '';
    view.setChosen(-1);
    view.setLand(land, state);
    $('trains').replaceChildren(...state.trains.map((t, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'train';
      button.style.setProperty('--c', view.TRAINS[t.loop].hex);
      button.style.setProperty('--t', view.TRAINS[t.loop].text);
      button.addEventListener('click', () => toggle(i));
      return button;
    }));
    shell.enter(number);
    layout();
    shell.save({ level: number });
    shell.say({ 1: 'Tap a train to start or stop it', 2: 'Two trains on a yellow crossing crash', 4: 'Some change trains on the way', 6: 'Goods need a goods wagon', 8: 'Stop at the red shed for more wagons' }[number] || '');
    refresh();
  }

  function refresh() {
    shell.setMoves(Math.floor(state.clock));
    [...$('trains').children].forEach((el, i) => {
      const { go, wreck } = state.trains[i];
      const key = `${go}${wreck > 0}`;
      if (el.dataset.key === key) return;
      el.dataset.key = key;
      el.disabled = wreck > 0;
      el.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${go ? STAND : PLAY}</svg>${go ? 'Stop' : 'Go'}`;
      el.setAttribute('aria-label', `${go ? 'Stop' : 'Start'} the ${view.TRAINS[state.trains[i].loop].name} train`);
    });
    $('halt').disabled = !state.trains.some((t) => t.go) || state.over;
    $('restart').disabled = !state.clock;
    $('home-count').textContent = `${state.home}/${land.items.length}`;
    $('hearts').textContent = '♥'.repeat(L.LIVES - state.crashes) + '♡'.repeat(state.crashes);
    $('hearts').setAttribute('aria-label', `${L.LIVES - state.crashes} of ${L.LIVES} hearts`);
    showShed();
  }

  /** Buttons for the wagons while a train stands at the shed. */
  function showShed() {
    const i = L.atShed(land, state);
    const t = state.trains[i];
    const key = i < 0 ? '' : `${i}|${state.stock.join('')}|${t.cars.map((c) => c.kind + c.load.length)}`;
    if (key === shedKey) return;
    shedKey = key;
    $('wagons').hidden = i < 0;
    if (i < 0) return;
    const make = (text, kind, work, off) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.innerHTML = `<b aria-hidden="true">${text}</b><img src="${wagon[kind]}" alt="">`;
      b.setAttribute('aria-label', `${text === '+' ? 'Add' : 'Leave'} a ${kind === 'p' ? 'passenger' : 'goods'} wagon`);
      b.disabled = off;
      b.addEventListener('click', work);
      return b;
    };
    const last = t.cars[t.cars.length - 1];
    $('wagons').replaceChildren(
      ...state.stock.map((kind, k) => make('+', kind, () => { if (L.couple(land, state, k)) { Sound.merge(5); shell.buzz(12); } else Sound.nope(); refresh(); view.wake(); }, t.cars.length >= L.MOST)),
      make('−', last.kind, () => { if (L.uncouple(land, state)) Sound.drop(); else Sound.nope(); refresh(); view.wake(); }, t.cars.length < 2 || last.load.length > 0),
    );
  }

  /* ---------- Playing ---------- */

  const still = () => waiting || state.over || document.hidden || shell.dialogOpen();
  function frame(dt) {
    if (!state || still()) return false;
    const events = [];
    L.step(land, state, dt, events);
    for (const event of events) happen(event);
    if (events.length || Math.floor(state.clock) !== shown) { shown = Math.floor(state.clock); refresh(); } else showShed();
    return !state.over;
  }
  function happen(event) {
    if (event.type === 'on') { Sound.pick(); view.item(event); }
    if (event.type === 'off') { Sound.drop(); view.item(event); }
    if (event.type === 'home') { Sound.pop(3 + (state.home % 8)); shell.buzz(10); view.item(event); shell.announce(`${state.home} of ${land.items.length} are there.`); }
    if (event.type === 'crash') {
      view.crash(event.cell);
      Sound.pour(0.35, 1, 0.1);
      Sound.nope();
      shell.buzz([60, 40, 60]);
      const left = L.LIVES - state.crashes;
      if (left) shell.say(`Crash! ${left} ${left === 1 ? 'heart' : 'hearts'} left`);
      shell.announce(`Crash! ${left} hearts left.`);
    }
    if (event.type === 'closed') shell.say('Three crashes. Restart to try again.');
    if (event.type === 'all') {
      const mine = state;
      Sound.whistle();
      view.celebrate();
      shell.save({ level: land.level + 1 });
      setTimeout(() => { if (state === mine) { Sound.win(); shell.buzz([20, 40, 60]); } }, 500);
      setTimeout(() => { if (state === mine) shell.finish(0, { say: state.crashes ? `With ${state.crashes} ${state.crashes === 1 ? 'crash' : 'crashes'}.` : 'Without a single crash!', note: state.crashes ? `${state.crashes} ${state.crashes === 1 ? 'crash' : 'crashes'}` : '' }); }, 1700);
    }
  }

  function toggle(i) {
    if (state.over || !L.toggle(state, i)) return;
    if (waiting) { waiting = false; if (land.level > 1) shell.say(''); }
    if (land.level === 1 && !state.trains[i].go) shell.say('At a platform they get on and off'); else if (land.level === 1) shell.say('Stop it at the platforms');
    if (state.trains[i].go) Sound.toot(); else Sound.tick();
    shell.buzz(8);
    shell.announce(`${view.TRAINS[state.trains[i].loop].name} train ${state.trains[i].go ? 'goes' : 'stops'}.`);
    refresh();
    view.wake();
  }
  function halt() {
    for (const t of state.trains) t.go = false;
    Sound.nope();
    refresh();
    view.wake();
  }

  /* ---------- Input ---------- */

  $('stage').addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button || !state || e.target.closest('button')) return;
    const b = $('canvas').getBoundingClientRect();
    const i = view.trainAt(e.clientX - b.left, e.clientY - b.top);
    if (i >= 0) toggle(i);
  });
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || e.repeat) return;
    const i = Number(e.key) - 1;
    if (state.trains[i]) { view.setChosen(i); toggle(i); } else if (e.key === ' ' && !e.target.closest('button, a')) { e.preventDefault(); halt(); }
  });
  $('halt').addEventListener('click', halt);
  $('restart').addEventListener('click', () => { Sound.drop(); start(land.level); });
  for (const dialog of document.querySelectorAll('dialog')) dialog.addEventListener('close', view.wake);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) view.wake(); });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', view.wake);
  for (const name of Object.values(window.LOOKS).flat()) S.image(name).addEventListener('load', view.wake);

  const layout = () => { if (land) view.layout($('canvas').getBoundingClientRect()); };
  shell.applySettings();
  start(shell.saved ? shell.saved.level : shell.progress.unlocked);
  new ResizeObserver(layout).observe($('canvas'));
})();
