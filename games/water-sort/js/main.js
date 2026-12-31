/* Game state, input and page UI. */
(function () {
  'use strict';

  const L = window.Logic;
  const { createRenderer, PALETTE } = window.Render;
  const $ = (id) => document.getElementById(id);
  const testing = (() => { try { return localStorage.getItem('rainy-day-games-tester') === 'true'; } catch (e) { return false; } })();
  const STORE = `water-sort-v1${testing ? '-test' : ''}`; // testers have scores of their own
  const TOP = 5; // scores kept per level

  /* ---------- Saved progress ---------- */

  function load() {
    try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { return {}; }
  }

  const saved = load();
  const progress = {
    unlocked: saved.unlocked || 1,
    scores: saved.scores || {}, // level -> [{ moves, at, extra }], best first
    fewest: saved.fewest || {}, // level -> minimum, stored once the level is solved
    tapped: 1, // since then every fourth level has taps
    settings: Object.assign({ sound: true, vibration: true, symbols: false }, saved.settings),
  };

  // Earlier versions kept only one best result per level.
  if (!saved.scores) {
    for (const [level, moves] of Object.entries(saved.best || {})) progress.scores[level] = [{ moves }];
  }

  // Levels that got taps are others than before, so their old scores say nothing any more.
  if (!saved.tapped) for (const list of [progress.scores, progress.fewest]) for (const level of Object.keys(list)) if (L.hasTaps(+level)) delete list[level];

  const bestOf = (level) => (progress.scores[level] ? progress.scores[level][0].moves : 0);

  function save() {
    const current = { level: game.level, board: game.board, history: game.history, moves: game.moves, extra: game.extra, taps: game.taps };
    try { localStorage.setItem(STORE, JSON.stringify(Object.assign({ current }, progress))); } catch (e) { /* private mode */ }
  }

  /* ---------- State ---------- */

  const game = { level: 1, board: [], start: [], history: [], moves: 0, extra: false, selected: null, tap: false, taps: [], won: false }; // tap: the selected tube pours through its tap
  let hint = null; // { from, to }
  let route = []; // remaining moves of the last solver run
  let message = '';
  let messageTimer = 0;
  let search = null; // works out the fewest moves for this level while you play

  const view = createRenderer($('canvas'));

  function startLevel(level) {
    Object.assign(game, { level, start: L.createLevel(level), history: [], moves: 0, extra: false, taps: L.tapsOf(level) });
    game.board = L.clone(game.start);
    enterLevel(true);
  }

  function resume(current) {
    if (L.hasTaps(current.level) && !current.taps) { startLevel(current.level); return; }
    Object.assign(game, current, { start: L.createLevel(current.level) });
    if (game.extra) game.start.push([]);
    enterLevel(true);
  }

  function enterLevel(intro) {
    game.selected = null;
    game.tap = false;
    game.taps = game.taps || [];
    game.won = false;
    route = [];
    clearHint();
    say('');
    view.setBoard(game.board, { intro });
    buildTubes();
    relayout();
    findFewest();
    if (game.level === 1) tutorial();
    else if (game.taps.length && !game.moves) say(game.level === 8 ? 'New: a tap lets out the bottom colour, once' : 'Taps let out the bottom colour, once', true);
    refresh();
    save();
  }

  /** Searches in short slices so animations stay smooth. The extra tube is not counted. */
  function findFewest() {
    const mine = L.fewestMoves(L.createLevel(game.level), 60000, L.tapsOf(game.level));
    search = mine;
    const slice = () => { if (search === mine && !mine.run(5)) setTimeout(slice, 30); };
    setTimeout(slice, 900);
  }

  /* ---------- Playing ---------- */

  function tap(i) {
    if (game.won) return;
    view.finish(i); // a tap on a tube that is still pouring completes that pour first
    if (game.won) return;
    const from = game.selected;
    if (game.tap) {
      if (from === i) { openTap(null); window.Sound.drop(); } else if (L.drainAmount(game.board, from, i)) doDrain(from, i); else refuse(i);
      return;
    }
    if (from === null) {
      if (!game.board[i].length || L.isComplete(game.board[i])) return refuse(i);
      select(i);
      window.Sound.pick();
      buzz(8);
    } else if (from === i) {
      select(null);
      window.Sound.drop();
    } else if (L.pourAmount(game.board, from, i)) {
      doPour(from, i);
    } else if (game.board[i].length && !L.isComplete(game.board[i])) {
      select(i); // most likely the player changed their mind
      window.Sound.pick();
    } else {
      refuse(i);
    }
  }

  /** Chooses the tap of a tube, or none. */
  function openTap(i) {
    if (game.won) return;
    view.finish();
    if (i !== null && game.tap && game.selected === i) i = null;
    if (i !== null && !game.board.some((_, to) => L.drainAmount(game.board, i, to))) { refuse(i); say('No tube for this colour yet'); return; }
    view.select(null);
    game.selected = i;
    game.tap = i !== null;
    view.setTaps(game.taps, i);
    if (i !== null) { window.Sound.turn(); buzz(8); say('Now tap where it should go', true); } else say('');
    showHint();
    refresh();
  }
  function doDrain(from, to) {
    const amount = L.drainAmount(game.board, from, to);
    const [color] = game.board[from];
    const before = game.board[to].length;
    const result = L.drain(game.board, from, to);
    after({ from, to, color, amount, result, before, tap: 1 }, view.startDrain);
  }

  function refuse(i) {
    view.shake(i);
    window.Sound.nope();
    buzz(25);
  }

  function select(i) {
    game.selected = i;
    view.select(i);
    showHint();
    refresh();
  }

  function doPour(from, to) {
    const amount = L.pourAmount(game.board, from, to);
    const color = L.top(game.board[from]);
    const before = game.board[to].length;
    after({ from, to, color, amount, result: L.pour(game.board, from, to), before }, view.startPour);
  }
  /** What every move has in common. */
  function after({ from, to, color, amount, result, before, tap }, start) {
    view.finish(from);
    game.history.push({ board: game.board, moves: game.moves, taps: game.taps });
    game.board = result;
    game.moves++;
    game.selected = null;
    game.tap = false;
    if (tap) game.taps = game.taps.filter((t) => t !== from); // it is gone after one use
    game.taps = game.taps.filter((t) => !L.isComplete(result[t]));
    view.setTaps(game.taps);
    placeTaps();
    view.select(null);

    // Keep the solver's route while the player follows it.
    if (route.length && route[0][0] === from && route[0][1] === to && !route[0][2] === !tap) route.shift();
    else route = [];
    clearHint();
    say('');

    const complete = L.isComplete(result[to]);
    start({
      from, to, color, amount, result,
      onPour: (seconds) => window.Sound.pour(seconds, before, before + amount),
      onDone: () => {
        if (complete) { window.Sound.cork(); buzz(20); }
        if (!view.isBusy() && L.isSolved(game.board)) win();
      },
    });
    announce(`${tap ? 'Let out' : 'Poured'} ${amount} ${PALETTE[color].name} into tube ${to + 1}.${complete ? ' Tube finished.' : ''}`);
    if (!L.isSolved(result)) {
      if (!L.usefulMoves(result, game.taps).length) say(game.extra ? 'No moves left. Undo or restart.' : 'No moves left. Undo or add a tube.', true);
      else if (game.level === 1) tutorial();
    }
    refresh();
    save();
  }

  function win() {
    if (game.won) return;
    game.won = true;
    showResult();
    progress.unlocked = Math.max(progress.unlocked, game.level + 1);
    clearHint();
    say('');
    view.celebrate();
    window.Sound.win();
    buzz([20, 40, 60]);
    refresh();
    save();
    $('next').focus({ preventScroll: true });
  }

  function showResult() {
    const { level, moves, extra } = game;
    const old = bestOf(level);
    const score = { moves, at: Date.now() };
    if (extra) score.extra = true;
    const list = (progress.scores[level] || []).concat(score).sort((a, b) => a.moves - b.moves).slice(0, TOP);
    progress.scores[level] = list;
    // A seed for the Little Garden.
    try { localStorage.setItem('rainy-day-games-seeds', +(localStorage.getItem('rainy-day-games-seeds') || 0) + 1); } catch (e) { /* private mode */ }
    search.run();
    if (search.moves) progress.fewest[level] = search.moves;
    const fewest = progress.fewest[level];

    $('result').textContent = `Solved in ${count(moves)}`;
    const parts = [];
    if (old && moves < old) parts.push(`New best! You beat your ${old}.`);
    else if (old && moves === old) parts.push('Same as your best.');
    else if (old) parts.push(`Your best is ${old}.`);
    if (fewest) {
      if (extra) parts.push(`You used the extra tube. It can be done in ${fewest} without it.`);
      else if (moves > fewest) parts.push(`It can be done in ${fewest}.`);
      else parts.push('Perfect: it can’t be done in fewer.');
    }
    $('target').textContent = parts.join(' ');
    $('scores').replaceChildren(...list.map((s) => {
      const row = document.createElement('li');
      const cells = [count(s.moves), s.extra ? 'extra tube' : s.moves === fewest ? 'perfect' : '',
        s === score ? 'now' : s.at ? new Date(s.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : ''];
      row.append(...cells.map((text) => {
        const span = document.createElement('span');
        span.textContent = text;
        return span;
      }));
      row.classList.toggle('now', s === score);
      return row;
    }));
    announce(`Solved in ${count(moves)}. ${parts.join(' ')}`);
  }

  function undo() {
    if (game.won || !game.history.length) return;
    const last = game.history.pop();
    showBoard(last.board, last.moves, last.taps);
  }

  /** Restarting counts as a step you can undo, so it never needs a confirmation. */
  function restart() {
    if (game.won) { startLevel(game.level); return; }
    if (!game.moves) return;
    game.history.push({ board: game.board, moves: game.moves, taps: game.taps });
    showBoard(L.clone(game.start), 0, L.tapsOf(game.level));
  }

  function showBoard(board, moves, taps = []) {
    view.finish();
    game.taps = taps;
    game.tap = false;
    game.board = board;
    game.moves = moves;
    game.selected = null;
    route = [];
    clearHint();
    say('');
    view.setBoard(board, { kick: true });
    relayout();
    window.Sound.drop();
    if (game.level === 1) tutorial();
    refresh();
    save();
  }

  function addTube() {
    if (game.won || game.extra) return;
    view.finish();
    game.tap = false;
    view.setTaps(game.taps);
    game.extra = true;
    game.board = game.board.concat([[]]);
    game.start = game.start.concat([[]]);
    game.history.forEach((h) => { h.board = h.board.concat([[]]); });
    game.selected = null;
    route = [];
    clearHint();
    say('');
    view.setBoard(game.board);
    buildTubes();
    relayout();
    window.Sound.pick();
    refresh();
    save();
  }

  /* ---------- Hints ---------- */

  function findHint() {
    if (!route.length) {
      // The shortest way from here, so hints agree with the "can be done in" number.
      const shortest = L.fewestMoves(game.board, 20000, game.taps);
      shortest.run();
      if (shortest.route) {
        route = shortest.route;
      } else {
        const found = L.solve(game.board, 40000, game.taps);
        if (found.status === 'unsolvable') return null;
        // If the search was cut short, any useful move is still better than nothing.
        route = found.status === 'solved' ? found.moves : L.usefulMoves(game.board, game.taps).slice(0, 1);
      }
    }
    return route[0] ? { from: route[0][0], to: route[0][1], tap: !!route[0][2] } : null;
  }

  function askHint() {
    if (game.won) return;
    view.finish();
    if (game.won) return;
    hint = findHint();
    if (!hint) {
      say(game.extra ? 'No way through from here. Undo a few moves.' : 'No way through from here. Undo or add a tube.', true);
      return;
    }
    if (game.selected !== null && (game.selected !== hint.from || game.tap !== hint.tap)) { game.tap = false; view.setTaps(game.taps); select(null); }
    showHint();
    announce(hint.tap ? `Hint: open the tap of tube ${hint.from + 1} into tube ${hint.to + 1}.` : `Hint: pour tube ${hint.from + 1} into tube ${hint.to + 1}.`);
  }

  function showHint() {
    if (!hint) return;
    const chosen = game.selected === hint.from && game.tap === hint.tap;
    view.setHint(chosen ? hint.to : hint.from, hint.tap && !chosen);
    if (game.level === 1) {
      say(game.selected === hint.from ? 'Now tap where to pour it' : tutorialText(), true);
    }
  }

  function clearHint() {
    hint = null;
    view.setHint(null);
  }

  const tutorialText = () => (game.moves === 0 ? 'Tap a tube to pick it up'
    : game.moves < 3 ? 'Colours only pour onto the same colour' : 'Fill each tube with one colour');

  function tutorial() {
    hint = findHint();
    showHint();
  }

  /* ---------- Page UI ---------- */

  const count = (n) => `${n} ${n === 1 ? 'move' : 'moves'}`;

  function say(text, sticky) {
    clearTimeout(messageTimer);
    message = text;
    if (text && !sticky) messageTimer = setTimeout(() => say(''), 3000);
    renderStatus();
  }

  function renderStatus() {
    const best = bestOf(game.level);
    const goal = best && best === progress.fewest[game.level] ? `${best} is perfect` : `${best} to beat`;
    $('status').textContent = message || count(game.moves) + (best ? `, ${goal}` : '');
    $('status').classList.toggle('strong', !!message);
  }

  const announce = (text) => { $('live').textContent = text; };

  function buzz(pattern) {
    if (progress.settings.vibration && navigator.vibrate) navigator.vibrate(pattern);
  }

  function describe(tube, i) {
    const parts = tube.slice().reverse().map((c) => PALETTE[c].name);
    const content = !parts.length ? 'empty' : L.isComplete(tube) ? `finished, ${parts[0]}` : `from the top: ${parts.join(', ')}`;
    return `Tube ${i + 1}, ${content}${game.selected === i ? ', picked up' : ''}`;
  }

  function refresh() {
    $('level').textContent = `Level ${game.level}`;
    $('undo').disabled = !game.history.length;
    $('restart').disabled = !game.moves;
    $('extra').disabled = game.extra;
    $('tools').style.visibility = game.won ? 'hidden' : '';
    $('done').hidden = !game.won;
    $('next').textContent = `Play level ${game.level + 1}`;
    [...$('tubes').children].forEach((button, i) => {
      button.setAttribute('aria-label', describe(game.board[i], i));
      button.setAttribute('aria-pressed', String(game.selected === i));
    });
    renderStatus();
  }

  function buildTubes() {
    $('tubes').replaceChildren(...game.board.map((_, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'tube';
      button.addEventListener('click', () => tap(i));
      return button;
    }));
  }

  function placeTaps() {
    $('taps').replaceChildren(...game.taps.map((i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'tap';
      button.setAttribute('aria-label', `Tap of tube ${i + 1}`);
      button.addEventListener('click', () => openTap(i));
      const box = view.tapBox(i);
      for (const side of ['left', 'top', 'width', 'height']) button.style[side] = `${box[side]}px`;
      return button;
    }));
  }

  function relayout() {
    const boxes = view.layout($('stage').getBoundingClientRect(), L.tapsOf(game.level));
    [...$('tubes').children].forEach((button, i) => {
      for (const side of ['left', 'top', 'width', 'height']) button.style[side] = `${boxes[i][side]}px`;
    });
    view.setTaps(game.taps, game.tap ? game.selected : null);
    placeTaps();
  }

  function openLevels() {
    const shown = Math.max(testing ? 200 : 30, Math.ceil((progress.unlocked + 5) / 5) * 5);
    $('level-grid').replaceChildren(...Array.from({ length: shown }, (_, k) => {
      const level = k + 1;
      const button = document.createElement('button');
      const best = bestOf(level);
      const perfect = best && best === progress.fewest[level];
      button.type = 'button';
      button.textContent = level;
      if (best) {
        const small = document.createElement('small');
        small.textContent = perfect ? `★ ${best}` : best;
        button.append(small);
      }
      button.disabled = !testing && level > progress.unlocked + 2;
      button.classList.toggle('solved', !!best);
      if (level === game.level) button.setAttribute('aria-current', 'true');
      button.setAttribute('aria-label', `Level ${level}${best ? `, best ${count(best)}${perfect ? ', perfect' : ''}` : button.disabled ? ', locked' : ''}`);
      button.addEventListener('click', () => {
        $('levels').close();
        if (level !== game.level || game.won) startLevel(level);
      });
      return button;
    }));
    $('levels').showModal();
    const now = $('level-grid').querySelector('[aria-current]');
    if (now) { now.scrollIntoView({ block: 'center' }); now.focus({ preventScroll: true }); }
  }

  function applySettings() {
    window.Sound.setEnabled(progress.settings.sound);
    view.setSymbols(progress.settings.symbols);
  }

  /* ---------- Wiring ---------- */

  $('undo').addEventListener('click', undo);
  $('restart').addEventListener('click', restart);
  $('extra').addEventListener('click', addTube);
  $('hint').addEventListener('click', askHint);
  $('next').addEventListener('click', () => startLevel(game.level + 1));
  $('again').addEventListener('click', () => startLevel(game.level));
  $('level').addEventListener('click', openLevels);
  $('open-settings').addEventListener('click', () => $('settings').showModal());
  $('open-help').addEventListener('click', () => $('help').showModal());

  for (const name of ['sound', 'vibration', 'symbols']) {
    const box = $(`set-${name}`);
    box.checked = progress.settings[name];
    box.addEventListener('change', () => {
      progress.settings[name] = box.checked;
      applySettings();
      save();
    });
  }
  if (!navigator.vibrate) $('set-vibration').closest('label').hidden = true;

  for (const dialog of document.querySelectorAll('dialog')) {
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog || e.target.closest('.close')) dialog.close();
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
    const key = e.key.toLowerCase();
    if (key === 'u') undo();
    else if (key === 'h') askHint();
    else if (key === 'escape' && game.selected !== null) select(null);
    else if (key === 'arrowleft' || key === 'arrowright') {
      const buttons = [...$('tubes').children];
      const at = buttons.indexOf(document.activeElement);
      const step = key === 'arrowright' ? 1 : -1;
      buttons[at < 0 ? 0 : (at + step + buttons.length) % buttons.length].focus();
    }
  });

  new ResizeObserver(() => { if (game.board.length) relayout(); }).observe($('stage'));
  window.addEventListener('resize', () => { if (game.board.length) relayout(); });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', view.readTheme);

  view.readTheme();
  applySettings();
  const current = saved.current;
  if (current && Array.isArray(current.board) && current.board.length && !L.isSolved(current.board)) resume(current);
  else startLevel(current && current.level ? Math.min(current.level + 1, progress.unlocked) : progress.unlocked);

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('../../sw.js').catch(() => {});
  }
})();
