/* The crossword, the wreath with its letters, and input. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const FLOWERS = ['#ff86bf', '#ffffff', '#ffd034', '#b88af0', '#ff9a5c'];

  let level = null;
  let state = null; // { found, shown: cells opened by hints, extra, hints, order: how the letters lie }
  let picked = []; // places in the wreath
  let hinted = null; // a cell
  let over = false;
  let size = 200; // of the wreath

  const shell = window.createShell({
    store: 'word-wreath-v1',
    unit: ['hint', 'hints'],
    done: 'All words with',
    onLevel: (number) => start(number),
  });

  function start(number, saved) {
    level = L.createLevel(number);
    state = { found: [], shown: [], extra: [], hints: 0, order: [...level.letters].map((_, i) => i), ...saved };
    if (state.order.length !== level.letters.length) state.order = [...level.letters].map((_, i) => i);
    picked = [];
    hinted = null;
    over = false;
    build();
    layout();
    shell.enter(number);
    shell.say(number === 1 && !state.found.length ? 'Slide from letter to letter to make a word' : '');
    refresh();
  }

  const cells = new Map(); // "x,y" -> element
  function build() {
    cells.clear();
    const all = new Map(level.words.flatMap(L.cellsOf).map(([x, y, c]) => [`${x},${y}`, [x, y, c]]));
    $('grid').style.setProperty('--w', level.w);
    $('grid').style.setProperty('--h', level.h);
    $('grid').replaceChildren(...[...all].map(([key, [x, y]]) => {
      const el = document.createElement('i');
      el.style.gridArea = `${y + 1} / ${x + 1}`;
      cells.set(key, el);
      return el;
    }));
    $('letters').replaceChildren(...[...level.letters].map((c, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = c;
      b.tabIndex = -1;
      b.setAttribute('aria-hidden', 'true');
      b.dataset.i = i;
      return b;
    }));
  }

  function refresh(fresh = []) {
    const open = L.open(level, state);
    for (const [key, el] of cells) {
      const c = open.get(key) || '';
      if (el.textContent !== c) el.textContent = c;
      el.classList.toggle('open', !!c);
      el.classList.toggle('hint', key === hinted);
    }
    fresh.forEach((key, i) => { const el = cells.get(key); el.style.setProperty('--d', `${i * 60}ms`); el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); });
    shell.setMoves(state.hints);
    $('extra').hidden = !state.extra.length;
    $('extra').textContent = `+${state.extra.length}`;
    $('restart').disabled = over || (!state.found.length && !state.shown.length);
    $('hint').disabled = $('shuffle').disabled = over;
    $('list').textContent = `${level.words.length - state.found.length} words to go. Letters: ${[...level.letters].join(' ')}. ${level.words.map((e) => (state.found.includes(e.word) ? e.word : L.cellsOf(e).map(([x, y]) => open.get(`${x},${y}`) || 'blank').join(' '))).join('; ')}.`;
    drawWreath();
    if (!over) shell.save({ level: level.number, ...state });
  }

  /* ---------- The wreath ---------- */

  const spot = (i) => { const k = state.order.indexOf(i); const n = level.letters.length; const a = -Math.PI / 2 + (k / n) * Math.PI * 2; const r = size * (n < 6 ? 0.255 : 0.275); return [size / 2 + Math.cos(a) * r, size / 2 + Math.sin(a) * r]; };
  /** Leaves all round, and a flower for every word that was found. */
  function drawWreath() {
    const many = level.words.length;
    let art = '';
    const twigs = 34;
    for (let i = 0; i < twigs; i++) {
      const a = (i / twigs) * Math.PI * 2;
      for (const s of [-1, 1]) art += `<path d="M0 0Q5-6 14-4 11 5 0 0z" fill="${['#4f9d4b', '#6fb35a', '#3f8a4c'][(i + (s > 0 ? 1 : 0)) % 3]}" transform="translate(${(Math.cos(a) * 89).toFixed(1)} ${(Math.sin(a) * 89).toFixed(1)}) rotate(${((a * 180) / Math.PI + 90 + s * 38).toFixed(0)}) scale(1.05)"/>`;
    }
    const done = level.words.filter((e) => state.found.includes(e.word)).length;
    for (let i = 0; i < many; i++) {
      const a = -Math.PI / 2 + ((i + 0.5) / many) * Math.PI * 2;
      const on = i < done;
      const inner = on ? `${[0, 72, 144, 216, 288].map((r) => `<circle cy="-5.4" r="4.7" fill="${FLOWERS[i % 5]}" transform="rotate(${r})"/>`).join('')}<circle r="3.8" fill="${i % 5 === 2 ? '#f07f23' : '#f0a020'}"/>` : '<path d="M0-5Q5 0 0 5-5 0 0-5z" fill="#a9d98c"/>';
      art += `<g transform="translate(${(Math.cos(a) * 89).toFixed(1)} ${(Math.sin(a) * 89).toFixed(1)})"><g class="${on ? 'bloom' : ''}">${inner}</g></g>`;
    }
    if ($('wreath').dataset.key !== `${level.number}-${done}`) { $('wreath').dataset.key = `${level.number}-${done}`; $('wreath').innerHTML = art; }
    for (const b of $('letters').children) { const [x, y] = spot(+b.dataset.i); b.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`; }
    showPick();
  }
  let finger = null; // [x, y] in the wreath while sliding
  function showPick() {
    for (const b of $('letters').children) b.classList.toggle('picked', picked.includes(+b.dataset.i));
    const points = picked.map(spot);
    if (finger && picked.length) points.push(finger);
    $('line').setAttribute('points', points.map((p) => p.map((v) => v.toFixed(1)).join()).join(' '));
    $('word').textContent = picked.map((i) => level.letters[i]).join('');
    $('word').className = '';
  }

  /* ---------- Playing ---------- */

  const theWord = () => picked.map((i) => level.letters[i]).join('');
  function add(i) {
    if (picked.includes(i)) { if (picked[picked.length - 2] === i) { picked.pop(); Sound.tick(); showPick(); } return; }
    picked.push(i);
    Sound.plink(300 + picked.length * 55, 0.07);
    shell.buzz(6);
    showPick();
  }
  function clear() { picked = []; finger = null; showPick(); }

  /** What was made is a word of the crossword, another word, or nothing. `quiet`: not a word yet is no mistake. */
  function check(quiet = false) {
    const word = theWord();
    const kind = word.length > 2 ? L.kindOf(level, word) : '';
    if (quiet && (kind !== 'word' || state.found.includes(word))) return false;
    clear();
    if (word.length < 2) return false;
    const say = (text, look) => { $('word').textContent = text; $('word').className = look; };
    if (kind === 'word' && !state.found.includes(word)) { find(word); say(word, 'good'); return true; }
    if (kind === 'word') { say(word, 'old'); wave(L.cellsOf(level.words.find((e) => e.word === word)).map(([x, y]) => `${x},${y}`)); Sound.tick(); return false; }
    if (kind === 'extra') {
      const old = state.extra.includes(word);
      say(old ? word : `${word} +1`, old ? 'old' : 'good');
      if (old) { Sound.tick(); return false; }
      state.extra.push(word);
      Sound.merge(2);
      shell.say(`${word[0].toUpperCase()}${word.slice(1)} is a word too`);
      shell.announce(`${word}: an extra word.`);
      refresh();
      say(`${word} +1`, 'good');
      return true;
    }
    say(word, 'bad');
    Sound.nope();
    if (word.length < 3) shell.say('Words have three letters or more');
    shell.announce(`${word}: not here.`);
    return false;
  }
  const wave = (keys) => keys.forEach((key, i) => { const el = cells.get(key); el.style.setProperty('--d', `${i * 40}ms`); el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); });

  function find(word) {
    const before = L.open(level, state);
    const keys = L.cellsOf(level.words.find((e) => e.word === word)).map(([x, y]) => `${x},${y}`);
    state.found.push(word);
    after(before, keys);
    shell.say('');
    shell.announce(`${word}. ${level.words.length - state.found.length} to go.`);
  }
  /** Words that got whole by their neighbours count too; when all are there, the wreath is ready. */
  function after(before, keys) {
    for (const w of L.complete(level, state)) if (!state.found.includes(w)) state.found.push(w);
    if (hinted && L.open(level, state).has(hinted)) hinted = null;
    Sound.pop(3 + Math.min(8, state.found.length));
    shell.buzz(16);
    refresh(keys);
    if (state.found.length < level.words.length) return;
    over = true;
    refresh();
    shell.save({ level: level.number + 1 });
    const mine = state;
    setTimeout(() => { if (state === mine) { Sound.win(); shell.buzz([20, 40, 60]); if (!reduced.matches) { wave([...cells.keys()]); $('ring').classList.add('party'); } } }, 450);
    setTimeout(() => { if (state === mine) { $('ring').classList.remove('party'); shell.finish(0, { say: level.extra.length ? `You also found ${state.extra.length} of ${level.extra.length} other words.` : 'What a wreath!' }); } }, reduced.matches ? 700 : 1900);
  }

  /** The first press shows which letter comes, the second one opens it. */
  function hint() {
    if (over) return;
    clear();
    if (hinted) {
      const before = L.open(level, state);
      const key = hinted;
      state.shown.push(key);
      state.hints++;
      hinted = null;
      after(before, [key]);
      if (!over) shell.say('');
      return;
    }
    hinted = L.hint(level, state).cell;
    refresh();
    shell.say('Press Hint again to open this letter');
    shell.announce('Press Hint again to open one letter.');
  }
  function shuffle() {
    if (over) return;
    clear();
    const old = state.order.join();
    do for (let i = state.order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [state.order[i], state.order[j]] = [state.order[j], state.order[i]]; } while (state.order.join() === old);
    Sound.whoosh();
    refresh();
  }

  /* ---------- Input ---------- */

  const local = (e) => { const b = $('ring').getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  const near = ([x, y], reach) => { let best = -1; let d = size * reach; [...level.letters].forEach((_, i) => { const [a, b] = spot(i); const q = Math.hypot(a - x, b - y); if (q < d) { d = q; best = i; } }); return best; };
  let slide = null; // { id, moved, first }
  $('app').addEventListener('pointerdown', (e) => {
    if (e.button || over || e.target.closest('header, footer')) return;
    e.preventDefault();
    const at = local(e);
    const i = near(at, 0.14);
    if (i < 0) { clear(); return; }
    // Tapping goes on with the word, a tap on its last letter tries it.
    const last = picked[picked.length - 1] === i && picked.length > 1;
    if ($('word').className) clear();
    slide = { id: e.pointerId, from: at, moved: false, last };
    if (!picked.includes(i)) add(i);
    hintOff();
  });
  const hintOff = () => { if (hinted) { hinted = null; refresh(); } };
  window.addEventListener('pointermove', (e) => {
    if (!slide || e.pointerId !== slide.id) return;
    const at = local(e);
    if (!slide.moved && Math.hypot(at[0] - slide.from[0], at[1] - slide.from[1]) > 14) { slide.moved = true; const i = near(slide.from, 0.14); if (picked.length > 1 && i >= 0) { picked = [i]; } } // a new word starts here
    if (!slide.moved) return;
    finger = at;
    const i = near(at, 0.085);
    if (i >= 0) add(i);
    showPick();
  });
  const release = (e) => {
    if (!slide || e.pointerId !== slide.id) return;
    const { moved, last } = slide;
    slide = null;
    finger = null;
    if (e.type === 'pointercancel') { clear(); return; }
    if (moved && picked.length > 1) { check(); return; }
    if (moved) { showPick(); return; }
    if (last) check(); else if (!check(true)) showPick();
  };
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || over) return;
    if (e.key === ' ') { if (!e.target.closest('button, a')) { e.preventDefault(); shuffle(); } return; }
    if (e.key === '?') { hint(); return; }
    if (e.key === 'Enter') { if (picked.length) { e.preventDefault(); check(); } return; }
    if (e.key === 'Backspace') { picked.pop(); showPick(); return; }
    if (e.key === 'Escape') { clear(); return; }
    const c = e.key.toLowerCase();
    if (!/^[a-z]$/.test(c)) return;
    if ($('word').className) clear();
    const i = [...level.letters].findIndex((l, k) => l === c && !picked.includes(k));
    if (i < 0) { Sound.nope(); return; }
    add(i);
    shell.announce(theWord());
  });

  $('restart').addEventListener('click', () => { Sound.drop(); start(level.number); });
  $('hint').addEventListener('click', hint);
  $('shuffle').addEventListener('click', shuffle);

  function layout() {
    const b = $('stage').getBoundingClientRect();
    const wide = b.width > b.height * 1.15;
    $('stage').classList.toggle('wide', wide);
    size = Math.floor(wide ? Math.min(b.height - 46, b.width * 0.42, 340) : Math.min(b.width * 0.72, b.height * 0.44, 320));
    $('ring').style.setProperty('--size', `${size}px`);
    const [w, h] = wide ? [b.width - size - 36, b.height - 10] : [b.width - 8, b.height - size - 62];
    $('grid').style.setProperty('--cell', `${Math.floor(Math.min(w / level.w, h / level.h, 52))}px`);
    $('line').parentNode.setAttribute('viewBox', `0 0 ${size} ${size}`);
    if (state) drawWreath();
  }

  const { saved } = shell;
  if (saved && saved.found) { const { level: number, ...rest } = saved; start(number, rest); } else start(saved ? saved.level : shell.progress.unlocked);
  shell.applySettings();
  new ResizeObserver(layout).observe($('stage'));
  window.addEventListener('resize', layout);
})();
