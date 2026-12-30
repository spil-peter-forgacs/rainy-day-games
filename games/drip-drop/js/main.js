/* Game state, pots and input. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const COLORS = ['#e23b3f', '#ffc021', '#2b5ce0', '#1fb8a6', '#8a3fd6', '#ff86bf', '#f07f23', '#6fb35a', '#58b7e6'];
  // Different vessels, so they can be told apart without colours.
  const SHAPES = [
    (c) => `<path d="M18 40h60v24a14 14 0 0 1-14 14H32a14 14 0 0 1-14-14z" fill="${c}"/><path d="M78 48h12M18 48H6" stroke="${c}" stroke-width="7" stroke-linecap="round"/>`, // pot
    (c) => `<path d="M16 40h64q-2 30-20 30H36Q18 70 16 40z" fill="${c}"/><path d="M36 70h24v7H36z" fill="${c}"/>`, // bowl
    (c) => `<path d="M24 40h48l-6 42H30z" fill="${c}"/><path d="M24 44q24-46 48 0" fill="none" stroke="#8d9aa0" stroke-width="4"/>`, // bucket
    (c) => `<path d="M26 40h44v34a7 7 0 0 1-7 7H33a7 7 0 0 1-7-7z" fill="${c}"/><path d="M70 48h6a10 10 0 0 1 0 20h-6" fill="none" stroke="${c}" stroke-width="6"/>`, // mug
    (c) => `<path d="M14 40h50v14a9 9 0 0 1-9 9H23a9 9 0 0 1-9-9z" fill="${c}"/><path d="M64 47h26" stroke="${c}" stroke-width="8" stroke-linecap="round"/>`, // pan
    (c) => `<path d="M28 40h40v8q12 8 10 20-3 14-30 14T18 68q-2-12 10-20z" fill="${c}"/>`, // jug
    (c) => `<path d="M30 40h36l-4 24q-1 8 6 18H28q7-10 6-18z" fill="${c}"/>`, // vase
    (c) => `<path d="M10 40h76l-8 22H18z" fill="${c}"/><path d="M24 62h48v8H24z" fill="${c}"/>`, // tub
    (c) => `<path d="M32 40h32v38a4 4 0 0 1-4 4H36a4 4 0 0 1-4-4z" fill="${c}"/><path d="M32 50h32M32 62h32M32 74h32" stroke="#fff" stroke-opacity=".5" stroke-width="3"/>`, // tin
  ];

  let mode = 0;
  let game = L.newGame();
  let phase = 'idle'; // 'idle', 'listen', 'play' or 'over'
  let turn = 0; // a newer number stops melodies that still play
  let pots = [];

  const shell = window.createShell({
    store: 'drip-drop-v1',
    unit: ['drop', 'drops'],
    names: L.MODES.map((m) => m.name),
    done: 'You remembered',
    higher: true,
    onLevel: (number) => { setMode(number - 1); start(); },
  });

  const wait = (seconds) => new Promise((done) => { setTimeout(done, seconds * 1000); });

  function setMode(next) {
    mode = next;
    turn++;
    phase = 'idle';
    game = L.newGame();
    shell.enter(mode + 1);
    shell.save({ level: mode + 1 });
    shell.setMoves(0);
    pots = Array.from({ length: L.MODES[mode].pots }, (_, i) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'pot';
      el.style.setProperty('--color', COLORS[i]);
      el.setAttribute('aria-label', `Pot ${i + 1}`);
      el.innerHTML = `<svg viewBox="0 0 96 96" aria-hidden="true">${SHAPES[i](COLORS[i])}<ellipse class="water" cx="48" cy="41" rx="${[30, 32, 24, 22, 25, 20, 18, 37, 16][i]}" ry="5" fill="#bfe6f8"${i === 4 ? ' transform="translate(-9 0)"' : ''}/>
        <ellipse class="ring" cx="48" cy="41" rx="34" ry="9" fill="none" stroke="#fff" stroke-width="3"/><g class="splash" fill="#58b7e6"><circle cx="34" cy="30" r="3.5"/><circle cx="48" cy="24" r="4.5"/><circle cx="61" cy="30" r="3"/></g><path class="drop" d="M48 8c2 5 8 9 8 15a8 8 0 0 1-16 0c0-6 6-10 8-15z" fill="#58b7e6"/></svg>`;
      el.addEventListener('pointerdown', (e) => { if (!e.button) { e.preventDefault(); press(i); } });
      el.addEventListener('click', (e) => { if (!e.detail) press(i); }); // keyboard
      return el;
    });
    $('board').replaceChildren(...pots);
    relayout();
    refresh();
    shell.say('Press Start, watch and listen');
  }

  function refresh() {
    $('board').classList.toggle('listening', phase === 'listen');
    $('board').classList.toggle('playing', phase === 'play');
    $('play').lastChild.textContent = phase === 'idle' || phase === 'over' ? 'Start' : 'New game';
    $('again-listen').disabled = phase !== 'play';
  }

  /** Lights up a pot and sounds its note. */
  function ring(i, length = 0.5) {
    const el = pots[i];
    el.classList.remove('hit', 'falls');
    void el.offsetWidth; // starts the animation again
    el.classList.add('hit');
    // Fewer pots use notes that lie further apart.
    Sound.plink(L.NOTES[pots.length === 4 ? [0, 2, 4, 5][i] : i], length);
    clearTimeout(el.timer);
    el.timer = setTimeout(() => el.classList.remove('hit'), Math.min(length, 0.3) * 1000);
  }

  async function listen(pause) {
    const mine = ++turn;
    phase = 'listen';
    game = { ...game, at: 0 };
    refresh();
    shell.say('Listen…');
    await wait(pause);
    const beat = L.beat(game.melody.length);
    for (const i of game.melody) {
      if (mine !== turn) return;
      while (document.hidden || shell.dialogOpen()) { await wait(0.3); if (mine !== turn) return; }
      pots[i].classList.add('falls');
      await wait(0.17);
      if (mine !== turn) return;
      ring(i, beat);
      await wait(beat - 0.1);
    }
    if (mine !== turn) return;
    phase = 'play';
    refresh();
    shell.say('Your turn');
    shell.announce(`Your turn, ${game.melody.length} ${game.melody.length === 1 ? 'drop' : 'drops'}.`);
  }

  function start() {
    game = L.grow(L.newGame(), pots.length);
    shell.setMoves(0);
    listen(0.5);
  }

  function press(i) {
    if (phase === 'idle' || phase === 'over') { ring(i); return; } // just making music
    if (phase !== 'play') return;
    const wanted = game.melody[game.at];
    const [next, what] = L.tap(game, i);
    game = next;
    if (what === 'right' || what === 'round') { ring(i); shell.buzz(8); if (game.at === 1) shell.say(''); }
    if (what === 'round') {
      phase = 'listen';
      refresh();
      shell.setMoves(game.melody.length);
      shell.say(['Well done', 'Lovely', 'Just like the rain', 'Splendid'][game.melody.length % 4]);
      const mine = ++turn;
      setTimeout(() => {
        if (mine !== turn) return;
        game = L.grow(game, pots.length);
        listen(0.35);
      }, 850);
    } else if (what === 'again' || what === 'over') {
      Sound.nope();
      shell.buzz(60);
      pots[i].classList.add('wrong');
      pots[wanted].classList.add('should');
      setTimeout(() => { pots[i].classList.remove('wrong'); }, 400);
      phase = 'listen';
      refresh();
      const mine = ++turn;
      if (what === 'again') shell.say('Not quite. Listen once more, this was your second chance');
      setTimeout(() => {
        for (const el of pots) el.classList.remove('should');
        if (mine !== turn) return;
        if (what === 'again') { listen(0.6); return; }
        phase = 'over';
        refresh();
        shell.setMoves(L.score(game));
        shell.finish(0, { say: L.score(game) < 5 ? 'Tip: say the pots out loud.' : L.score(game) < 9 ? 'More than most people remember.' : 'What a memory!' });
      }, 1500);
    }
  }

  function relayout() {
    if (!pots.length) return;
    const area = $('stage').getBoundingClientRect();
    const n = pots.length;
    let best = [0, 1];
    for (let cols = 1; cols <= n; cols++) {
      const rows = Math.ceil(n / cols);
      if (cols * rows - n > 0) continue;
      const s = Math.min((area.width - 12) / (cols * 1.07), (area.height - 12) / (rows * 1.07), 210);
      if (s > best[0]) best = [s, cols];
    }
    $('board').style.setProperty('--s', `${Math.floor(best[0])}px`);
    $('board').style.setProperty('--cols', best[1]);
  }

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen()) return;
    const n = Number(e.key);
    if (n >= 1 && n <= pots.length) press(n - 1);
  });

  $('play').addEventListener('click', start);
  $('again-listen').addEventListener('click', () => { if (phase === 'play') listen(0.3); });
  new ResizeObserver(relayout).observe($('stage'));

  shell.applySettings();
  setMode(shell.saved ? shell.saved.level - 1 : 0);
})();
