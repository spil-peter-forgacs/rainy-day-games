/*
 * What every level-based game needs around the game itself: saved progress, top scores,
 * status line, level list, settings and the result panel. The game owns the board.
 *
 * createShell({ store, unit: ['tap', 'taps'], done: 'Cleared in', onLevel })
 * Fewer is better, unless `higher` is set. `settings` adds switches with their start values.
 * `names` replaces the endless levels by a few named ones that are all open; `picture(n)` gives each a picture.
 * `extra` adds named ones beside the numbered levels, like endless modes; they are always open and numbered from 1001.
 * With `timed` the shell runs a clock and the score is the time; a star means: without hints.
 *
 * Games without levels can use wirePage() alone: settings, dialogs and offline support.
 */
(function (root) {
  'use strict';

  const TOP = 5; // scores kept per level
  const EXTRA = 1000;
  const $ = (id) => document.getElementById(id);

  /** Connects the dialogs and settings switches found on the page. */
  root.wirePage = function (settings, onChange, { names = false } = {}) {
    // The page says which game it is: small above the level, or large when there are only names below it.
    $('level').dataset.game = document.title;
    $('level').classList.toggle('titled', names);
    for (const box of document.querySelectorAll('#settings input')) {
      const name = box.id.replace('set-', '');
      box.checked = settings[name];
      box.addEventListener('change', () => {
        settings[name] = box.checked;
        onChange();
      });
    }
    if (!navigator.vibrate) $('set-vibration').closest('label').hidden = true;
    $('open-settings').addEventListener('click', () => $('settings').showModal());
    $('open-help').addEventListener('click', () => $('help').showModal());
    for (const dialog of document.querySelectorAll('dialog')) {
      dialog.addEventListener('click', (e) => {
        if (e.target === dialog || e.target.closest('.close')) dialog.close();
      });
    }
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('../../sw.js').catch(() => {});
    }
    return {
      announce(text) { $('live').textContent = text; },
      buzz(pattern) { if (settings.vibration && navigator.vibrate) navigator.vibrate(pattern); },
      dialogOpen: () => !!document.querySelector('dialog[open]'),
    };
  };

  /** Testers get every level, and scores of their own, so they can't spoil their real ones. */
  const testing = (() => { try { return localStorage.getItem('rainy-day-games-tester') === 'true'; } catch (e) { return false; } })();
  const AHEAD = 2; // levels open beyond the first unsolved one, so nobody gets stuck

  /** Long names get smaller letters, so that the buttons beside them keep their place. */
  function fitTitle() {
    const name = $('level');
    name.style.setProperty('--fit', 1);
    const room = name.parentNode.clientWidth;
    if (room && name.offsetWidth > room) name.style.setProperty('--fit', Math.max(0.55, room / name.offsetWidth).toFixed(3));
  }

  root.createShell = function (options) {
    const store = options.store + (testing ? '-test' : '');
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(store)) || {}; } catch (e) { /* private mode */ }
    const progress = {
      unlocked: options.names ? options.names.length : saved.unlocked || 1,
      scores: saved.scores || {}, // level -> [{ moves, at }], best first
      target: saved.target || {}, // level -> shortest solution the computer knows
      settings: Object.assign({ sound: true, vibration: true, symbols: false }, options.settings, saved.settings),
    };
    let current = saved.current || null;
    // Levels that were made anew: scores of the old ones say nothing any more. `renewed` = { mark, levels(n), to(n) };
    // with `to` they only got another number and keep their scores.
    if (options.renewed) {
      progress.renewed = options.renewed.mark;
      if (saved.renewed !== options.renewed.mark) {
        for (const list of [progress.scores, progress.target]) for (const n of Object.keys(list)) if (options.renewed.levels(+n)) { if (options.renewed.to) list[options.renewed.to(+n)] = list[n]; delete list[n]; }
        if (current && options.renewed.levels(current.level)) current = { level: options.renewed.to ? options.renewed.to(current.level) : current.level };
      }
    }
    let level = 1;
    let moves = 0;
    let message = '';
    let stopped = false;

    const isExtra = (n) => n > EXTRA;
    const nameOf = (n) => (isExtra(n) ? options.extra[n - EXTRA - 1] : options.names ? options.names[n - 1] : `Level ${n}`);
    const after = (n) => (isExtra(n) ? EXTRA + 1 + ((n - EXTRA) % options.extra.length) : options.names ? (n % options.names.length) + 1 : n + 1);

    /** Whether one result is better than another. */
    const beats = (a, b) => (options.higher ? a > b : a < b);
    const count = (n) => (options.timed ? `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`
      : `${n} ${options.unit[n === 1 ? 0 : 1]}`);
    let title = ''; // in place of the level's name
    const bestOf = (n) => (progress.scores[n] ? progress.scores[n][0].moves : 0);
    const starred = (score, target) => !score.note && (options.timed || (!!target && !beats(target, score.moves)));
    const hasStar = (n) => !!bestOf(n) && starred(progress.scores[n][0], progress.target[n]);

    function save(state) {
      if (state) current = state;
      try { localStorage.setItem(store, JSON.stringify(Object.assign({ current }, progress))); } catch (e) { /* private mode */ }
    }

    function render() {
      const best = bestOf(level);
      const name = title || nameOf(level);
      if ($('level').textContent !== name) { $('level').textContent = name; fitTitle(); }
      $('status').textContent = (options.timed && message ? `${count(moves)}  ${message}` : message) || count(moves) + (best ? `, ${options.timed ? count(best) : best} to beat` : '');
      $('status').classList.toggle('strong', !!message);
    }

    function span(text) {
      const el = document.createElement('span');
      el.textContent = text;
      return el;
    }

    /**
     * Stores the score and opens the result panel. `target` is the computer's solution;
     * `exact` says it is the proven minimum. A `note` marks a score that used outside help.
     * `say` replaces the sentence about the computer.
     */
    function finish(target, { exact = false, note = '', say = '' } = {}) {
      const old = bestOf(level);
      const score = { moves, at: Date.now() };
      if (note) score.note = note;
      const list = (progress.scores[level] || []).concat(score).sort((a, b) => (options.higher ? b.moves - a.moves : a.moves - b.moves)).slice(0, TOP);
      progress.scores[level] = list;
      if (target) progress.target[level] = target;
      // Every finished game is a seed for the Little Garden.
      try { localStorage.setItem('rainy-day-games-seeds', +(localStorage.getItem('rainy-day-games-seeds') || 0) + 1); } catch (e) { /* private mode */ }
      if (!options.names && !isExtra(level)) progress.unlocked = Math.max(progress.unlocked, level + 1);

      const parts = [];
      if (old && beats(moves, old)) parts.push(`New best! You beat your ${old}.`);
      else if (old && moves === old) parts.push('Same as your best.');
      else if (old) parts.push(`Your best is ${old}.`);
      if (say) parts.push(note ? `${say} With ${note}.` : say);
      else if (options.timed) parts.push(note ? `With ${note}.` : 'And all by yourself, without hints.');
      else if (note) parts.push(`With ${note}. It can be done in ${target} without.`);
      else if (beats(target, moves)) parts.push(options.higher ? `The computer got ${target}.` : `It can be done in ${target}.`);
      else if (exact) parts.push('Perfect: it can’t be done in fewer.');
      else if (moves === target) parts.push(`As ${options.higher ? 'good' : 'short'} as the computer’s best.`);
      else parts.push(`You beat the computer, which ${options.higher ? 'got' : 'needed'} ${target}!`);

      $('result').textContent = `${options.done} ${count(moves)}`;
      $('target').textContent = parts.join(' ');
      $('scores').replaceChildren(...list.map((s) => {
        const row = document.createElement('li');
        const day = new Date(s.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
        row.append(span(count(s.moves)), span(s.note || (starred(s, target) ? '★' : '')), span(s === score ? 'now' : day));
        row.classList.toggle('now', s === score);
        return row;
      }));
      $('next').textContent = options.names || isExtra(level) ? `Play ${nameOf(after(level))}` : `Play level ${level + 1}`;
      message = '';
      render();
      save();
      showResult(true);
      announce(`${$('result').textContent}. ${parts.join(' ')}`);
      $('next').focus({ preventScroll: true });
    }

    // The clock stands still while the page is hidden, a dialog is open or the level is done.
    if (options.timed) {
      setInterval(() => {
        if (document.hidden || !$('done').hidden || page.dialogOpen() || stopped) return;
        moves++;
        render();
      }, 1000);
    }

    function showResult(on) {
      $('done').hidden = !on;
      $('tools').style.visibility = on ? 'hidden' : '';
    }

    function openLevels() {
      const shown = options.names ? options.names.length : Math.max(testing ? 200 : 30, Math.ceil((progress.unlocked + 5) / 5) * 5);
      $('level-grid').classList.toggle('named', !!options.names);
      $('level-grid').classList.toggle('album', !!options.picture);
      const all = (options.extra || []).map((_, i) => EXTRA + 1 + i).concat(Array.from({ length: shown }, (_, k) => k + 1));
      $('level-grid').replaceChildren(...all.map((n) => {
        const button = document.createElement('button');
        const best = bestOf(n);
        button.type = 'button';
        button.textContent = options.names || isExtra(n) ? nameOf(n) : n;
        button.classList.toggle('extra', isExtra(n));
        if (options.picture) {
          const img = new Image();
          img.src = options.picture(n);
          img.alt = '';
          button.prepend(img);
        }
        if (best) {
          const small = document.createElement('small');
          small.textContent = hasStar(n) ? `★ ${best}` : best;
          button.append(small);
        }
        button.disabled = !testing && !isExtra(n) && n > progress.unlocked + AHEAD;
        button.classList.toggle('solved', !!best);
        if (n === level) button.setAttribute('aria-current', 'true');
        button.setAttribute('aria-label', `${nameOf(n)}${best ? `, best ${count(best)}` : button.disabled ? ', locked' : ''}`);
        button.addEventListener('click', () => {
          $('levels').close();
          if (n !== level || !$('done').hidden) options.onLevel(n);
        });
        return button;
      }));
      $('levels').showModal();
      const now = $('level-grid').querySelector('[aria-current]');
      if (now) { now.scrollIntoView({ block: 'center' }); now.focus({ preventScroll: true }); }
    }

    function applySettings() {
      root.Sound.setEnabled(progress.settings.sound);
      if (options.onSettings) options.onSettings(progress.settings);
    }

    $('level').addEventListener('click', openLevels);
    root.addEventListener('resize', fitTitle);
    if (document.fonts) document.fonts.ready.then(fitTitle);
    $('next').addEventListener('click', () => options.onLevel(after(level)));
    $('again').addEventListener('click', () => options.onLevel(level));
    const page = root.wirePage(progress.settings, () => { applySettings(); save(); }, { names: !!options.names });
    const announce = page.announce;

    return {
      progress, save, finish, announce, applySettings,
      saved: current,
      enter(n) { level = n; stopped = false; showResult(false); render(); },
      setMoves(n) { moves = n; render(); },
      /** Another name than that of the level, e.g. for a lesson; '' takes it away. */
      setTitle(text) { title = text; render(); },
      /** Seconds played on a timed level. */
      time: () => moves,
      stopClock() { stopped = true; },
      say(text) { message = text; render(); },
      buzz: page.buzz,
      dialogOpen: page.dialogOpen,
    };
  };
})(window);
