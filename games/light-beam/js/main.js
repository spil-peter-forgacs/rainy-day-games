/* The garden at night: drawing, turning, hints. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const GLOW = ['', '#ff4d57', '#42d66b', '#ffd83a', '#4d8dff', '#e868ff', '#41e0f0', '#ffffff'];
  const DEEP = ['', '#b3202c', '#1d8a3e', '#c29300', '#1f50b8', '#9a2fb5', '#128a9c', '#b9c6cc'];
  const LETTER = ['', 'R', 'G', 'Y', 'B', 'P', 'S', 'W'];

  let level = null;
  let game = null; // { level, turns, history, moves, hints }
  let light = null;
  let hinted = -1;
  let won = false;
  let cursor = 0;
  const angle = []; // how far each mirror has turned on the screen, in quarters

  const shell = window.createShell({
    store: 'light-beam-v1',
    unit: ['turn', 'turns'],
    done: 'In bloom after',
    onLevel: (number) => start(number),
    onSettings: () => { if (level) { build(); show(); } },
  });
  const { settings } = shell.progress;

  function start(number, saved) {
    level = L.createLevel(number);
    game = { level: number, turns: level.start.slice(), history: [], hints: 0, ...saved };
    hinted = -1;
    won = false;
    light = null;
    cursor = level.things.findIndex((t) => t && t.i !== undefined);
    game.turns.forEach((t, i) => { angle[i] = t; });
    shell.enter(number);
    build();
    layout();
    show();
    const has = (kind) => level.things.some((t) => t && t.kind === kind);
    shell.say(game.history.length ? '' : number === 1 ? 'Tap a mirror to turn it' : number < 9 && has('half') ? 'Half mirrors let light through, too' : number < 9 && has('prism') ? 'A prism parts white light' : number === 4 ? 'Every flower wants its own colour' : '');
  }

  /* ---------- Drawing ---------- */

  const flower = (c, color) => {
    const petals = Array.from({ length: 6 }, (_, i) => `<ellipse cx="0" cy="-.2" rx=".12" ry=".19" transform="rotate(${i * 60})"/>`).join('');
    return `<path d="M0 .1V.42M0 .34q.17-.02.2-.16M0 .38q-.15-.02-.19-.14" class="stem"/><circle class="halo" r=".46" fill="${GLOW[color]}"/><g class="petals" fill="${GLOW[color]}">${petals}</g><circle r=".115" fill="${DEEP[color]}"/><circle class="taste" r=".07"/>${settings.symbols ? `<text y=".065">${LETTER[color]}</text>` : ''}`;
  };
  const lamp = (t) => `<g transform="rotate(${t.dir * 90})"><rect x="-.27" y="-.12" width=".54" height=".5" rx=".13" fill="#8a5a33"/><rect x="-.21" y="-.06" width=".42" height=".38" rx=".09" fill="#a9713f"/><path d="M-.2-.12L-.13-.34H.13L.2-.12z" fill="#c9d3d6"/><ellipse cy="-.34" rx=".14" ry=".045" fill="${GLOW[t.color]}"/><circle cy=".13" r=".1" fill="${GLOW[t.color]}"/></g>`;
  const hedge = (c) => { const k = (c * 37) % 5; return `<g fill="#23583d"><circle cx="-.17" cy=".08" r=".23"/><circle cx=".17" cy=".1" r=".22"/><circle cx="${-0.03 + k * 0.015}" cy="-.13" r=".26"/></g><g fill="#2f7350"><circle cx="-.2" cy=".02" r=".12"/><circle cx=".12" cy=".04" r=".13"/><circle cx="0" cy="-.2" r=".14"/></g><g fill="#ff9dc4"><circle cx="${-0.16 + k * 0.03}" cy="-.1" r=".035"/><circle cx=".2" cy=".12" r=".035"/></g>`; };
  const mirror = (half) => `<g class="glass"><path d="M-.29.29L.29-.29" stroke="#6b7d86" stroke-width=".15"/><path d="M-.29.29L.29-.29" stroke="${half ? '#8fd0ee' : '#eef6f8'}" stroke-width=".09"${half ? ' stroke-dasharray=".12 .085" stroke-linecap="butt"' : ''}/><circle cx="-.29" cy=".29" r=".075" fill="#d9a45a"/><circle cx=".29" cy="-.29" r=".075" fill="#d9a45a"/></g>`;
  const prism = () => '<path d="M0-.33L.33.26H-.33z" fill="rgba(210,240,250,.4)" stroke="#e3f6fb" stroke-width=".05" stroke-linejoin="round"/><path d="M-.13.12L.02-.16" stroke="#fff" stroke-width=".045" stroke-linecap="round"/>';

  function build() {
    const { cols, rows, things } = level;
    const floor = Array.from({ length: cols * rows }, (_, c) => ((c % cols) + Math.floor(c / cols)) % 2 ? `<rect x="${c % cols}" y="${Math.floor(c / cols)}" width="1" height="1" fill="#1c4038"/>` : '').join('');
    $('board').innerHTML = `<svg viewBox="0 0 ${cols} ${rows}" id="garden" aria-hidden="true"><rect width="${cols}" height="${rows}" fill="#193a33"/>${floor}${things.map((t, c) => (t && t.i !== undefined ? `<circle cx="${(c % cols) + 0.5}" cy="${Math.floor(c / cols) + 0.5}" r=".43" class="plate ${t.kind}"/>` : '')).join('')}<g id="beams"></g><g id="things">${things.map((t, c) => {
      if (!t) return '';
      const inner = { lamp: () => lamp(t), flower: () => flower(c, t.color), hedge: () => hedge(c), prism, mirror: () => mirror(false), half: () => mirror(true) }[t.kind]();
      return `<g class="${t.kind}" data-c="${c}" transform="translate(${(c % cols) + 0.5} ${Math.floor(c / cols) + 0.5})">${inner}</g>`;
    }).join('')}</g></svg><div id="taps"></div>`;
    $('taps').style.gridTemplate = `repeat(${rows}, 1fr) / repeat(${cols}, 1fr)`;
    things.forEach((t, c) => {
      if (!t || t.i === undefined) return;
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.c = c;
      b.style.gridArea = `${Math.floor(c / cols) + 1} / ${(c % cols) + 1}`;
      b.addEventListener('click', () => { cursor = c; turn(t.i); });
      $('taps').append(b);
    });
  }
  /** Light as lines from middle to middle; what goes on in the same way becomes one line. */
  function beams() {
    const { cols } = level;
    const runs = [];
    for (const [c, d, color] of light.lines) {
      const [x, y] = [(c % cols) + 0.5, Math.floor(c / cols) + 0.5];
      const [nx, ny] = [x + L.DX[d], y + L.DY[d]];
      const n = Math.floor(ny) * cols + Math.floor(nx);
      const out = nx < 0 || ny < 0 || nx >= cols || ny >= level.rows;
      const goal = out ? null : level.things[n];
      const far = out ? 0.5 : goal && goal.kind === 'hedge' ? 0.66 : goal && goal.kind === 'lamp' ? 0.62 : goal && goal.kind === 'flower' ? 0.8 : 1;
      const from = level.things[c] && level.things[c].kind === 'lamp' ? 0.34 : 0;
      runs.push(`<path d="M${(x + L.DX[d] * from).toFixed(2)} ${(y + L.DY[d] * from).toFixed(2)}L${(x + L.DX[d] * far).toFixed(2)} ${(y + L.DY[d] * far).toFixed(2)}" stroke="${GLOW[color]}"/>`);
    }
    const all = runs.join('');
    return `<g class="wide">${all}</g><g class="thin">${all}</g><g class="core">${all}</g>`;
  }
  function show() {
    const old = light;
    light = L.trace(level, game.turns);
    $('beams').innerHTML = beams();
    let open = 0;
    level.things.forEach((t, c) => {
      if (!t) return;
      const el = $('things').querySelector(`[data-c="${c}"]`);
      if (t.kind === 'flower') {
        const got = light.got.get(c) || 0;
        const right = got === t.color;
        if (right) open++;
        if (right && old && (old.got.get(c) || 0) !== t.color) Sound.plink(520 + open * 110, 0.3);
        el.classList.toggle('open', right);
        el.classList.toggle('wrong', !!got && !right);
        el.querySelector('.taste').setAttribute('fill', got && !right ? GLOW[got] : 'none');
      }
      if (t.i !== undefined) {
        el.querySelector('.glass').style.transform = `rotate(${angle[t.i] * 90}deg)`;
        const b = $('taps').querySelector(`[data-c="${c}"]`);
        b.classList.toggle('hint', hinted === t.i);
        b.tabIndex = c === cursor ? 0 : -1;
        b.setAttribute('aria-label', `${t.kind === 'half' ? 'Half mirror' : 'Mirror'} in column ${(c % level.cols) + 1}, row ${Math.floor(c / level.cols) + 1}, leaning ${game.turns[t.i] ? 'left' : 'right'}`);
      }
    });
    shell.setMoves(game.history.length);
    $('undo').disabled = !game.history.length;
    $('restart').disabled = !game.history.length;
    return open;
  }
  function layout() {
    const box = $('stage').getBoundingClientRect();
    const u = Math.min(box.width / level.cols, box.height / level.rows, 92);
    $('board').style.width = `${Math.floor(u * level.cols)}px`;
    $('board').style.height = `${Math.floor(u * level.rows)}px`;
  }

  /* ---------- Playing ---------- */

  function turn(i, back = false) {
    if (won) return;
    if (!back) game.history.push(i);
    game.turns[i] ^= 1;
    angle[i] += back ? -1 : 1;
    hinted = -1;
    Sound.turn();
    shell.buzz(8);
    const open = show();
    shell.save({ ...game, history: game.history.slice(-200) });
    shell.say('');
    shell.announce(`${open} of ${level.flowers.length} flowers open`);
    if (!L.solved(level, game.turns, light)) return;
    won = true;
    Sound.win();
    shell.buzz([20, 40, 60]);
    $('board').classList.add('won');
    const mine = game;
    setTimeout(() => { $('board').classList.remove('won'); if (game === mine) shell.finish(level.target, { exact: true, note: game.hints ? `${game.hints} ${game.hints === 1 ? 'hint' : 'hints'}` : '' }); }, 1300);
  }
  function undo() { if (won || !game.history.length) return; turn(game.history.pop(), true); }
  function restart() { if (!game.history.length) return; Sound.drop(); const level_ = game.level; start(level_); shell.save({ ...game }); }
  function hint() {
    if (won) return;
    if (hinted >= 0) { game.hints++; turn(hinted); return; }
    const b = L.best(level, game.turns);
    const i = b.turns.findIndex((t, k) => t !== game.turns[k]);
    hinted = i;
    show();
    shell.say(`${b.taps} ${b.taps === 1 ? 'turn' : 'turns'} to go. Press Hint again for this one`);
  }
  $('undo').addEventListener('click', undo);
  $('restart').addEventListener('click', restart);
  $('hint').addEventListener('click', hint);
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen()) return;
    const key = e.key.toLowerCase();
    const way = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key];
    if (way) {
      e.preventDefault();
      const [x, y] = [cursor % level.cols, Math.floor(cursor / level.cols)];
      const next = level.things.map((t, c) => (t && t.i !== undefined && c !== cursor ? c : -1)).filter((c) => c >= 0).map((c) => { const [dx, dy] = [(c % level.cols) - x, Math.floor(c / level.cols) - y]; const along = dx * way[0] + dy * way[1]; return { c, along, cost: along + 2 * Math.abs(way[0] ? dy : dx) }; }).filter((o) => o.along > 0).sort((a, b) => a.cost - b.cost)[0];
      if (next) { cursor = next.c; show(); }
      const b = $('taps').querySelector(`[data-c="${cursor}"]`);
      if (b) b.focus({ preventScroll: true });
    } else if (key === 'u') undo(); else if (key === 'h') hint();
  });
  new ResizeObserver(() => { if (level) layout(); }).observe($('stage'));
  const { saved } = shell;
  shell.applySettings();
  start(saved ? saved.level : 1, saved && saved.turns ? saved : null);
})();
