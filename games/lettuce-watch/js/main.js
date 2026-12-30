/* Game loop and input. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const COIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2c2 5 7 8 7 13a7 7 0 0 1-14 0c0-5 5-8 7-13z" fill="#58b7e6"/><ellipse cx="9" cy="15" rx="1.4" ry="3" fill="#fff" fill-opacity=".7" transform="rotate(20 9 15)"/></svg>';

  let level = null;
  let state = null;
  let before = null; // the garden at the start of this wave, which is what gets saved
  let chosen = -1; // kind of animal to place
  let picked = null; // animal on the grass
  let tip = null; // what a hint advises
  let fast = false;
  let hints = 0;
  let spare = 0;
  let lastSound = 0;

  const view = window.createRenderer($('canvas'), frame);
  const shell = window.createShell({
    store: 'lettuce-watch-v1',
    unit: ['lettuce', 'lettuces'],
    done: 'You saved',
    higher: true,
    onLevel: (number) => startLevel(number),
  });

  function startLevel(number, saved) {
    level = L.createLevel(number);
    state = saved ? saved.state : L.copy(level.fresh);
    hints = saved ? saved.hints : 0;
    before = L.copy(state);
    fast = false;
    spare = 0;
    shell.enter(number);
    view.setLevel(level, state);
    choose(-1);
    relayout();
    refresh();
    save();
    shell.say(number === 1 && !state.animals.length ? 'Choose an animal, then tap the grass' : '');
  }

  const save = () => { if (!state.over) shell.save({ level: level.number, state: before, hints }); };
  const relayout = () => view.layout($('stage').getBoundingClientRect());

  function refresh() {
    shell.setMoves(state.lettuces);
    $('coins').innerHTML = `${COIN}${state.coins}`;
    $('coins').setAttribute('aria-label', `${state.coins} drops to spend`);
    $('wave').innerHTML = `<i>Wave </i>${Math.min(level.waves.length, state.wave + 1)}/${level.waves.length}`;
    $('go').textContent = state.running ? (fast ? '×2' : '×1') : 'Go';
    $('go').setAttribute('aria-label', state.running ? 'Double speed' : 'Start the wave');
    $('go').setAttribute('aria-pressed', String(state.running && fast));
    $('go').disabled = state.over;
    $('hint').disabled = state.over;
    $('restart').disabled = !state.animals.length && !state.wave && !state.running;
    [...$('tools').children].forEach((el, kind) => {
      el.classList.toggle('poor', state.coins < L.costOf(kind));
      el.setAttribute('aria-pressed', String(kind === chosen));
    });
    $('tools').hidden = !!picked;
    $('chosen').hidden = !picked;
    if (picked) {
      const cost = L.costOf(picked.kind, picked.rank + 1);
      const { name } = L.ANIMALS[picked.kind];
      $('train').innerHTML = picked.rank < 2 ? `Stronger ${name.toLowerCase()}<small>${cost} drops</small>` : `Strongest ${name.toLowerCase()}`;
      $('train').disabled = picked.rank >= 2 || state.coins < cost;
      $('release').innerHTML = `Let go<small>+${L.worthOf(picked)} drops</small>`;
    }
  }

  /* ---------- Playing ---------- */

  /** Called before every picture. Returns whether snails are moving. */
  function frame(dt) {
    if (!state || !state.running || state.over || tip || document.hidden || shell.dialogOpen()) return false;
    spare += fast ? dt * 2 : dt;
    const events = [];
    while (spare >= L.STEP) {
      spare -= L.STEP;
      L.step(level, state, events);
    }
    for (const event of events) happen(event);
    if (events.some((e) => e.type !== 'act')) refresh();
    return state.running || !state.over;
  }

  function happen(event) {
    view.show(event);
    const now = performance.now();
    const quiet = now - lastSound < 70;
    if (event.type === 'act' && !quiet) { lastSound = now; if (event.kind === 1) Sound.tick(); else Sound.flip(); }
    if (event.type === 'gone') { if (!quiet) Sound.pop(event.pest === 'king' ? 8 : 2); lastSound = now; }
    if (event.type === 'eaten') { Sound.nope(); shell.buzz(50); shell.announce(`${state.lettuces} lettuces left`); }
    if (event.type === 'wave') {
      Sound.merge(8);
      shell.buzz(15);
      before = L.copy(state);
      shell.announce(`Wave done. ${state.coins} drops to spend.`);
      save();
    }
    if (event.type === 'lost') {
      choose(-1);
      shell.say('All eaten! Restart and try another plan.');
      shell.announce('All lettuces are eaten. Restart to try again.');
      shell.save({ level: level.number });
    }
    if (event.type === 'won') win();
  }

  function win() {
    choose(-1);
    shell.save({ level: level.number + 1 });
    view.celebrate();
    Sound.win();
    shell.buzz([20, 40, 60]);
    const mine = state;
    setTimeout(() => {
      if (state !== mine) return;
      const lost = L.LETTUCES - state.lettuces;
      shell.finish(L.LETTUCES, { note: hints ? `${hints} ${hints === 1 ? 'hint' : 'hints'}` : '', say: lost ? `The snails got ${lost}.` : 'Not a single leaf was eaten!' });
    }, 1500);
  }

  function go() {
    clearTip();
    if (state.running) { fast = !fast; Sound.tick(); refresh(); return; }
    before = L.copy(state);
    save();
    if (!L.startWave(level, state)) return;
    choose(-1);
    shell.say('');
    Sound.toot();
    refresh();
    view.wake();
  }

  /** Chooses a kind of animal to place, or none with -1. */
  function choose(kind) {
    chosen = kind;
    picked = null;
    clearTip();
    view.pick(null);
    view.choose(kind);
    refresh();
  }

  function pick(animal) {
    choose(-1);
    picked = animal;
    view.pick(animal);
    refresh();
    if (animal) Sound.pick();
  }

  function changed() {
    if (!state.running) { before = L.copy(state); save(); }
    refresh();
    view.wake();
  }

  function placeAt(cell) {
    if (L.place(level, state, chosen, cell)) {
      Sound.merge(4);
      shell.buzz(12);
      shell.say(level.number === 1 && state.animals.length === 1 && !state.wave ? 'Press Go when you are ready' : '');
      const again = state.coins >= L.costOf(chosen) ? chosen : -1;
      choose(again);
      changed();
      return;
    }
    Sound.nope();
    shell.say(state.coins < L.costOf(chosen) ? 'Not enough drops yet' : 'Nothing can stand here');
  }

  /* ---------- Hints ---------- */

  function clearTip() {
    if (!tip) return;
    tip = null;
    view.setTip(null);
    shell.say('');
  }

  /** The first press shows what the computer would do, the second one does it. */
  function hint() {
    if (state.over) return;
    if (tip) {
      const advice = tip;
      clearTip();
      if (L.follow(level, state, advice)) { Sound.merge(4); shell.buzz(12); }
      changed();
      return;
    }
    choose(-1);
    const advice = L.advise(level, state);
    if (!advice) { shell.say(state.running ? 'Save up a little first' : 'All set, press Go'); return; }
    hints++;
    tip = advice;
    view.setTip(advice.train ? { cell: advice.train.cell, kind: advice.train.kind, rank: advice.train.rank + 1 } : advice);
    shell.say(advice.train ? 'Make this one stronger. Hint again does it' : `A ${L.ANIMALS[advice.kind].name.toLowerCase()} here. Hint again places it`);
  }

  /* ---------- Input ---------- */

  let held = false;
  const inside = (e) => !e.target.closest('button, a');
  $('app').addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button || state.over || !inside(e)) return;
    clearTip();
    held = true;
    if (chosen >= 0) view.setHover(view.cellAt(e.clientX, e.clientY));
  });
  window.addEventListener('pointermove', (e) => {
    if (!e.isPrimary || chosen < 0 || (!held && e.pointerType !== 'mouse')) return;
    view.setHover(view.cellAt(e.clientX, e.clientY));
  });
  window.addEventListener('pointerup', (e) => {
    if (!e.isPrimary || !held) return;
    held = false;
    const cell = view.cellAt(e.clientX, e.clientY);
    view.setHover(-1);
    if (cell < 0) { choose(-1); return; }
    const animal = state.animals.find((a) => a.cell === cell);
    if (animal) { pick(picked === animal ? null : animal); return; }
    if (chosen >= 0) placeAt(cell);
    else if (picked) choose(-1);
    else if (L.canStand(level, state, cell)) shell.say('Choose an animal first');
  });
  window.addEventListener('pointercancel', () => { held = false; view.setHover(-1); });

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || state.over) return;
    const key = e.key.toLowerCase();
    if (key >= '1' && key <= '4') choose(chosen === key - 1 ? -1 : key - 1);
    else if (key === 'g') go();
    else if (key === 'h') hint();
    else if (key === 'escape') choose(-1);
  });

  L.ANIMALS.forEach(({ name, cost }, kind) => {
    const el = document.createElement('button');
    el.type = 'button';
    const label = document.createElement('b');
    label.textContent = cost[0];
    el.append(view.portrait(kind), label);
    el.setAttribute('aria-label', `${name}, ${cost[0]} drops`);
    el.title = name;
    el.addEventListener('click', () => {
      if (state.over) return;
      choose(chosen === kind ? -1 : kind);
      Sound.pick();
      const about = ['Frog: quick, one at a time', 'Sprinkler: slows all snails near it', 'Hedgehog: pricks all snails near it', 'Thrush: strong and sees far'][kind];
      shell.say(chosen === kind ? about : '');
    });
    $('tools').append(el);
  });
  $('train').addEventListener('click', () => { if (picked && L.train(state, picked)) { Sound.merge(7); shell.buzz(14); changed(); } });
  $('release').addEventListener('click', () => { if (picked) { L.release(state, picked); choose(-1); Sound.drop(); changed(); } });
  $('unchoose').addEventListener('click', () => choose(-1));
  $('go').addEventListener('click', go);
  $('hint').addEventListener('click', hint);
  $('restart').addEventListener('click', () => { Sound.drop(); startLevel(level.number); });
  for (const dialog of document.querySelectorAll('dialog')) dialog.addEventListener('close', view.wake);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) view.wake(); });
  new ResizeObserver(() => { if (level) relayout(); }).observe($('stage'));
  window.addEventListener('resize', () => { if (level) relayout(); });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', view.readTheme);

  const { saved } = shell;
  if (saved && saved.state) startLevel(saved.level, saved);
  else startLevel(saved ? saved.level : shell.progress.unlocked);
  view.readTheme();
  shell.applySettings();
})();
