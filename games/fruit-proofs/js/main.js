/* Writing a proof line by line. Pictures are in render.js; menus and scores live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const D = window.Draw;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const LAWS = { multiply: 'Multiply out', add: 'Add up', factor: 'Take out' };
  const FEW = 4; // so many possible steps are shown without asking

  let level = null;
  let game = null; // { level, steps: [{ law, line }], helped }
  let steps = []; // what can be done with the last line
  let chosen = null; // path of the part that was tapped
  let hinted = null;
  let won = false;

  const shell = window.createShell({
    store: 'fruit-proofs-v1',
    unit: ['step', 'steps'],
    done: 'Proved in',
    onLevel: (number) => start(number),
  });

  const line = () => (game.steps.length ? game.steps[game.steps.length - 1].line : level.start);
  function start(number, saved) {
    level = L.createLevel(number);
    game = { level: number, steps: [], helped: 0, ...saved };
    won = false;
    shell.enter(number);
    $('facts').innerHTML = (level.facts || []).map((f) => `<span class="fact">${D.write(level.kind, f[0])}<b>=</b>${D.write(level.kind, f[1])}</span>`).join('');
    show();
    shell.say(game.steps.length ? '' : level.tip || 'Show that the first line equals the last');
    $('paper').scrollTop = 0;
  }
  function show() {
    chosen = hinted = null;
    steps = won ? [] : L.moves(line(), level);
    const name = (law) => LAWS[law] || 'Known';
    const all = [{ line: level.start, law: '' }].concat(game.steps);
    $('lines').innerHTML = all.map((l, i) => { const last = i === all.length - 1; return `<li class="${last && !won ? 'now' : ''}"><i>${i ? '=' : ''}</i>${D.write(level.kind, l.line, last && !won)}<small>${l.law ? name(l.law) : ''}</small></li>`; }).join('');
    $('goal').innerHTML = `<i>=</i>${D.write(level.kind, level.goal)}<small>${won ? 'Proved!' : 'to show'}</small>`;
    $('goal').classList.toggle('there', won);
    shell.setMoves(game.steps.length);
    $('undo').disabled = won || !game.steps.length;
    $('restart').disabled = won || !game.steps.length;
    $('hint').disabled = won;
    $('paper').scrollTop = $('paper').scrollHeight;
    offer();
  }

  const starts = (a, b) => b.every((v, i) => a[i] === v);
  /** The steps in which the tapped part takes part. */
  const fitting = () => (hinted ? [hinted] : chosen ? steps.filter((m) => m.spots.some((s) => starts(s, chosen) || starts(chosen, s))) : steps.length <= FEW ? steps : null);
  function offer() {
    const list = fitting();
    for (const el of $('lines').querySelectorAll('.now .part')) {
      const path = el.dataset.path ? el.dataset.path.split(',').map(Number) : [];
      el.classList.toggle('chosen', !!chosen && path.join() === chosen.join());
      el.classList.toggle('hinted', !!hinted && hinted.spots.some((s) => s.join() === path.join()));
    }
    if (won) { $('steps').innerHTML = `<p>${level.say}</p>`; return; }
    if (!list) { $('steps').innerHTML = '<p>Tap a part of the yellow line to see what can become of it.</p>'; return; }
    if (!list.length) { $('steps').innerHTML = `<p>${steps.length ? 'Nothing can be done with this part. Try another one.' : 'It doesn’t go on from here. Take a step back.'}</p>`; return; }
    const puts = (m) => L.isRow(m.from) && m.from.length === 1 && L.isRow(line()) && line().length > 1; // something comes in where nothing was
    $('steps').innerHTML = list.slice().sort((a, b) => puts(a) - puts(b)).map((m) => (puts(m) ? `<button type="button" data-step="${steps.indexOf(m)}" class="${m === hinted ? 'hinted' : ''}" aria-label="Put in ${D.say(level.kind, m.to)}: ${D.say(level.kind, m.next)}"><span><b class="arrow">=</b>${D.write(level.kind, m.next)}</span><small>Put in</small></button>` : `<button type="button" data-step="${steps.indexOf(m)}" class="${m === hinted ? 'hinted' : ''}" aria-label="${LAWS[m.law] || 'Known'}: ${D.say(level.kind, m.from)} becomes ${D.say(level.kind, m.to)}"><span>${D.write(level.kind, m.from)}<b class="arrow">→</b>${D.write(level.kind, m.to)}</span><small>${LAWS[m.law] || 'Known'}</small></button>`)).join('');
    $('steps').scrollTop = 0;
  }
  const save = () => shell.save({ ...game });

  function take(m) {
    game.steps.push({ law: m.law, line: m.next });
    Sound.cork();
    shell.buzz(8);
    shell.say('');
    if (L.key(m.next) === L.key(level.goal)) { win(); return; }
    save();
    show();
    shell.announce(`Equals ${D.say(level.kind, m.next)}`);
  }
  function win() {
    won = true;
    show();
    shell.save({ level: level.level + 1 });
    Sound.win();
    shell.buzz([20, 40, 60]);
    shell.announce(`Proved. ${level.say}`);
    const mine = level;
    const { helped } = game;
    setTimeout(() => {
      if (level !== mine || !won) return;
      shell.finish(level.target, { exact: true, note: helped ? `${helped} ${helped === 1 ? 'hint' : 'hints'}` : '', say: level.say });
    }, 1500);
  }

  function tap(el) {
    const path = el.dataset.path ? el.dataset.path.split(',').map(Number) : [];
    Sound.pick();
    hinted = null;
    chosen = chosen && chosen.join() === path.join() ? null : path;
    offer();
  }
  $('lines').addEventListener('click', (e) => { const el = e.target.closest('.now .part'); if (el) tap(el); });
  $('lines').addEventListener('keydown', (e) => { const el = e.target.closest('.now .part'); if (el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); tap(el); } });
  $('steps').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) take(steps[+b.dataset.step]); });
  $('undo').addEventListener('click', () => { game.steps.pop(); Sound.drop(); save(); show(); shell.say(''); });
  $('restart').addEventListener('click', () => { game.steps = []; Sound.drop(); save(); show(); shell.say(''); });
  $('hint').addEventListener('click', () => {
    const way = L.prove(level, line(), 15000);
    if (!way) { shell.say('That is a long way round. Take a step back'); return; }
    game.helped++;
    chosen = null;
    hinted = steps.find((m) => L.key(m.next) === L.key(way[0].next));
    Sound.pick();
    offer();
    shell.say(way.length === 1 ? 'Only this one is missing' : `I would do this. Then ${way.length - 1} more`);
    save();
  });

  window.Proof = { take: () => take(L.prove(level, line())[0]), level: () => level, game: () => game };
  const { saved } = shell;
  if (saved && saved.steps) start(saved.level, saved); else start((saved && saved.level) || 1);
})();
