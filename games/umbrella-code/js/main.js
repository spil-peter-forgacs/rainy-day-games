/* Game state, board and input. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const COLORS = [['red', '#e23b3f'], ['yellow', '#ffc021'], ['blue', '#2b5ce0'], ['aqua', '#2fd0bd'], ['purple', '#8a3fd6'], ['pink', '#ff86bf'], ['green', '#4f9a3f']];
  const SYMBOLS = [
    'M-.8 0a.8 .8 0 1 0 1.6 0a.8 .8 0 1 0 -1.6 0z', 'M0 -.85L.9 .7H-.9z', 'M-.7 -.7h1.4v1.4h-1.4z', 'M-.28 -.85h.56v.57h.57v.56h-.57v.57h-.56v-.57h-.57v-.56h.57z',
    'M0 -.95L.75 0L0 .95L-.75 0z', 'M0 .85L-.8 0A.45 .45 0 0 1 0 -.5A.45 .45 0 0 1 .8 0z', 'M0 -.95L.26 -.3L.95 -.28L.4 .15L.6 .82L0 .42L-.6 .82L-.4 .15L-.95 -.28L-.26 -.3z',
  ];
  const SUN = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="6" fill="#f0a800"/>${Array.from({ length: 8 }, (_, i) => `<path d="M10.5 4.500L12 .5l1.5 4z" fill="#f0a800" transform="rotate(${i * 45} 12 12)"/>`).join('')}</svg>`;
  const CLOUD = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 19a5 5 0 0 1 .5-10 6.5 6.5 0 0 1 12 2A4 4 0 0 1 18.5 19z" fill="#8d9aa0"/></svg>';

  let level = null;
  let number = 1;
  let tries = []; // { guess, answer }
  let row = []; // the guess being made, null for an open place
  let hints = 0;
  let over = false;

  const shell = window.createShell({
    store: 'umbrella-code-v1',
    unit: ['guess', 'guesses'],
    done: 'Cracked in',
    onLevel: (k) => startLevel(k),
    onSettings: () => { if (level) { palette(); render(); } },
  });

  function umbrella(c) {
    const mark = shell.progress.settings.symbols ? `<path d="${SYMBOLS[c]}" transform="translate(24 17.5) scale(5.5)" fill="${[0, 2, 4, 6].includes(c) ? '#fff' : '#12323b'}"/>` : '';
    return `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 4v5M24 25v13a4.5 4.5 0 0 0 9 0" fill="none" stroke="var(--ink)" stroke-width="3" stroke-linecap="round"/><path d="M3 27a21 20 0 0 1 42 0q-3.5-3.5-7 0-3.5-3.5-7 0-3.5-3.5-7 0-3.5-3.5-7 0-3.5-3.5-7 0-3.5-3.5-7 0z" fill="${COLORS[c][1]}"/>${mark}</svg>`;
  }

  function startLevel(k, saved) {
    level = L.createLevel(k);
    number = k;
    tries = saved ? saved.tries : [];
    row = new Array(level.length).fill(null);
    hints = saved ? saved.hints : 0;
    over = false;
    shell.enter(k);
    palette();
    render();
    relayout();
    tell();
  }

  const tell = () => shell.say(tries.length ? '' : level.twice ? 'A colour may come more than once' : 'Every colour comes once at most');
  const save = () => { if (!over) shell.save({ level: number, tries, hints }); };

  /* ---------- Playing ---------- */

  function add(c) {
    const at = row.indexOf(null);
    if (over || at < 0) { Sound.nope(); return; }
    row[at] = c;
    Sound.pick();
    shell.buzz(8);
    shell.say('');
    render();
    shell.announce(`${COLORS[c][0]} at ${at + 1}`);
  }

  function erase(at) {
    if (over || row[at] === null || at < 0) return;
    row[at] = null;
    Sound.drop();
    render();
  }

  function check() {
    if (over || row.includes(null)) return;
    const guess = row;
    const answer = L.answer(level.code, guess);
    tries = tries.concat({ guess, answer });
    row = new Array(level.length).fill(null);
    shell.announce(`${answer[0]} suns, ${answer[1]} clouds`);
    if (answer[0] === level.length) { win(); return; }
    Sound.merge(2 + answer[0] * 2 + answer[1]);
    shell.buzz(14);
    if (tries.length === L.ROWS) {
      over = true;
      Sound.nope();
      shell.say('This was the code. Try it once more?');
      shell.save({ level: number });
    } else shell.say('');
    render();
    save();
  }

  function win() {
    over = true;
    shell.save({ level: number + 1 });
    render();
    $('board').children[tries.length - 1].classList.add('won');
    Sound.win();
    shell.buzz([20, 40, 60]);
    const mine = level;
    const target = L.computer(level);
    setTimeout(() => {
      if (level !== mine) return;
      const n = tries.length;
      shell.finish(target, {
        note: hints ? `${hints} ${hints === 1 ? 'hint' : 'hints'}` : '',
        say: n < target ? `Faster than the computer, which needed ${target}!` : n === target ? 'As fast as the computer.' : `The computer needed ${target}.`,
      });
    }, 1100);
  }

  /** Fills in a guess that fits everything known so far. */
  function hint() {
    if (over) { startLevel(number); return; }
    row = L.bestGuess(level, tries).slice();
    hints++;
    Sound.pick();
    const left = L.possible(level, tries).length;
    shell.say(left === 1 ? 'Only this one is left' : `${left} codes still fit, this is one of them`);
    render();
    save();
  }

  /* ---------- Board ---------- */

  function palette() {
    $('palette').replaceChildren(...Array.from({ length: level.colors }, (_, c) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.innerHTML = umbrella(c);
      el.setAttribute('aria-label', COLORS[c][0]);
      el.addEventListener('click', () => add(c));
      return el;
    }));
  }

  function spot(c, at, live) {
    const el = document.createElement(live ? 'button' : 'span');
    el.className = `spot${c === null ? '' : ' full'}`;
    el.style.setProperty('--k', at);
    if (c !== null) el.innerHTML = umbrella(c);
    if (live) {
      el.type = 'button';
      el.setAttribute('aria-label', `Place ${at + 1}: ${c === null ? 'open' : COLORS[c][0]}`);
      if (at === row.indexOf(null)) el.classList.add('next');
      el.addEventListener('click', () => erase(at));
    }
    return el;
  }

  function render() {
    const lost = over && tries.length === L.ROWS && tries[tries.length - 1].answer[0] < level.length;
    $('board').replaceChildren(...Array.from({ length: L.ROWS + (lost ? 1 : 0) }, (_, i) => {
      const el = document.createElement('li');
      const past = tries[i];
      const live = !past && !over && i === tries.length;
      const shown = past ? past.guess : live ? row : lost && i === L.ROWS ? level.code : new Array(level.length).fill(null);
      el.className = live ? 'now' : past ? '' : lost && i === L.ROWS ? 'code' : 'later';
      el.append(...shown.map((c, at) => spot(c, at, live)));
      const signs = document.createElement('span');
      signs.className = 'signs';
      if (past) {
        signs.innerHTML = SUN.repeat(past.answer[0]) + CLOUD.repeat(past.answer[1]);
        [...signs.children].forEach((s, k) => s.style.setProperty('--k', i === tries.length - 1 ? k : 0));
        el.setAttribute('aria-label', `${past.guess.map((c) => COLORS[c][0]).join(', ')}: ${past.answer[0]} suns, ${past.answer[1]} clouds`);
      }
      el.append(signs);
      return el;
    }));
    if (lost) relayout();
    const full = !row.includes(null);
    [...$('palette').children].forEach((el, c) => { el.disabled = over || full || (!level.twice && row.includes(c)); });
    $('check').disabled = over || !full;
    $('check').classList.toggle('ready', !$('check').disabled);
    $('erase').disabled = over || row.every((c) => c === null);
    $('hint').lastChild.textContent = over && lost ? 'Try again' : 'Hint';
    shell.setMoves(tries.length);
  }

  function relayout() {
    if (!level) return;
    const area = $('stage').getBoundingClientRect();
    const rows = $('board').children.length || L.ROWS;
    const size = (w, h) => Math.min(50, (h - rows * 4) / rows - 4, (w - 12) / (level.length + 1.7));
    const tall = size(area.width, area.height - 74);
    const wide = size(area.width - 170, area.height);
    const s = Math.floor(Math.max(tall, wide));
    $('stage').classList.toggle('wide', wide > tall);
    $('stage').style.setProperty('--n', level.length);
    $('stage').style.setProperty('--s', `${s}px`);
    $('stage').style.setProperty('--wide', `${s * (level.length + 1.7) + 12}px`);
  }

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen()) return;
    const key = e.key.toLowerCase();
    if (key >= '1' && key <= String(level.colors)) { const c = Number(key) - 1; if (!$('palette').children[c].disabled) add(c); }
    else if (key === 'backspace') erase(row.reduce((last, c, i) => (c === null ? last : i), -1));
    else if (key === 'enter' && !e.target.closest('button')) check();
    else if (key === 'h') hint();
  });

  $('erase').addEventListener('click', () => erase(row.reduce((last, c, i) => (c === null ? last : i), -1)));
  $('check').addEventListener('click', check);
  $('hint').addEventListener('click', hint);
  new ResizeObserver(relayout).observe($('stage'));

  const { saved } = shell;
  if (saved && saved.tries) startLevel(saved.level, saved);
  else startLevel(saved ? saved.level : shell.progress.unlocked);
  shell.applySettings();
})();
