/* The garden on the screen: beds, visitors, seeds and the album. Saving lives in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const S = window.Scenery;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const box = (inner, cls = '') => `<svg viewBox="-60 -104 120 122" class="${cls}" aria-hidden="true">${inner}</svg>`;

  let garden = null;
  let place = -1; // the bed one is asked about

  const shell = window.createShell({
    store: 'little-garden-v1',
    unit: ['day', 'days'],
    names: ['My garden'],
    done: 'The album is full after',
    onLevel: () => show(),
  });
  const today = () => { const d = new Date(); return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000); };
  const earned = () => { try { return +(localStorage.getItem('rainy-day-games-seeds') || 0); } catch (e) { return 0; } };
  /** Levels solved before there was a garden count as a gift. */
  function gift() {
    let n = 0;
    try { for (let i = 0; i < localStorage.length; i++) { const v = JSON.parse(localStorage.getItem(localStorage.key(i))); if (v && v.scores) n += Object.keys(v.scores).length; } } catch (e) { /* something else is kept there */ }
    return n;
  }
  const save = () => shell.save({ level: 1, garden });
  const nameOf = (k) => (L.PLANTS[k] || L.VISITORS[k]).name;

  /** Looks what is new: another day, and seeds from other games. */
  function wake() {
    const lines = [];
    const won = Math.max(0, earned() - garden.counted);
    garden.counted = earned();
    if (won) { garden.seeds += won; lines.push(`${won} ${won === 1 ? 'seed' : 'seeds'} for the ${won === 1 ? 'game' : 'games'} you finished`); }
    const news = L.wake(garden, today());
    if (news.days) {
      if (news.bloomed.length) lines.push(`${[...new Set(news.bloomed)].map(nameOf).slice(0, 3).join(', ')} in bloom`);
      lines.unshift(news.rain ? 'It rains today, so everything gets water' : 'Good to see you again');
      if (news.rain) for (const b of garden.beds) if (b.kind && !L.isReady(b)) b.wet = garden.day;
      for (const k of news.fresh) lines.push(`New in your album: ${nameOf(k)}!`);
      if (news.fresh.length) Sound.win(); else Sound.merge(5);
    }
    save();
    show();
    if (lines.length) { $('letter').innerHTML = lines.map((t) => `<li>${t}</li>`).join(''); $('morning').showModal(); }
    tell();
    full();
  }
  function full() { if (L.found(garden) === L.ALL && !garden.full) { garden.full = true; save(); setTimeout(() => { shell.setMoves(garden.day - garden.since + 1); shell.finish(0, { say: 'You have found every plant and every visitor. The garden stays yours.' }); }, 900); } }
  function tell(text) {
    const thirsty = garden.beds.filter((b) => b.kind && !L.isReady(b) && b.wet !== garden.day).length;
    const empty = garden.beds.some((b) => b.dug && !b.kind);
    shell.say(text || (thirsty ? `${thirsty} ${thirsty === 1 ? 'plant is' : 'plants are'} thirsty` : empty && garden.seeds ? 'Tap an empty bed to sow' : garden.seeds ? 'All done. Come back tomorrow' : 'Every finished game brings a seed'));
  }

  /* ---------- The picture ---------- */

  function sky() {
    const hour = new Date().getHours();
    const rain = L.rains(garden.day);
    const night = hour >= 21 || hour < 6;
    const evening = !night && (hour >= 18 || hour < 8);
    const [a, b] = night ? ['#16204a', '#3f4f8d'] : rain ? ['#7f9fb0', '#c5d8da'] : evening ? ['#7a6bb5', '#ffc79a'] : ['#7cc4ee', '#dff1f5'];
    $('scene').className = night ? 'night' : rain ? 'rain' : '';
    const drops = rain ? `<g class="drops">${S.range(26).map((i) => S.L(`M${(i * 83) % 600} ${((i * 47) % 100) - 100}l-4 14M${(i * 83) % 600} ${(i * 47) % 100}l-4 14`, '#e4f1f6', 2)).join('')}</g>` : '';
    const stars = night ? S.range(16).map((i) => S.C((i * 97) % 600, (i * 31) % 60, 1.6, '#fff')).join('') + S.C(500, 26, 13, '#fff6cf') : rain ? '' : S.C(505, 26, 15, '#ffe27a');
    $('sky').innerHTML = `<svg viewBox="0 0 600 100" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><defs><linearGradient id="air" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="600" height="100" fill="url(#air)"/>${stars}${night ? '' : `<g class="clouds">${[[90, 26, 1], [300, 16, 0.75], [420, 34, 0.9]].map(([x, y, k]) => `<g transform="translate(${x} ${y}) scale(${k})" fill="#fff" fill-opacity="${rain ? 0.95 : 0.8}"><circle cx="-18" cy="4" r="11"/><circle r="16"/><circle cx="19" cy="4" r="12"/><rect x="-28" y="4" width="58" height="11" rx="5.500"/></g>`).join('')}</g>`}
      ${S.E(150, 112, 260, 48, night ? '#2f5a57' : '#8cc98a')}${S.E(470, 116, 250, 44, night ? '#285049' : '#79bb78')}
      <g transform="translate(214 88)">${S.R(-26, -30, 52, 32, '#fff1d8')}${S.P('M-34-28L0-56 34-28z', '#d6405f')}${S.R(-6, -18, 13, 20, '#8a5a33', 2)}${S.R(-21, -22, 11, 10, night || rain ? '#ffd97a' : '#7fb7d1', 1)}${S.R(11, -22, 11, 10, night || rain ? '#ffd97a' : '#7fb7d1', 1)}${S.R(14, -52, 8, 16, '#a3332b')}</g>
      ${S.range(26).map((i) => S.R(i * 24 + 2, 76, 11, 26, '#fffaf0', 3)).join('')}${S.R(0, 82, 600, 5, '#fffaf0')}${drops}</svg>`;
  }
  function show() {
    const s = garden;
    shell.setMoves(s.day - s.since + 1);
    $('seeds').textContent = s.seeds;
    $('found').textContent = `${L.found(s)}/${L.ALL}`;
    [...$('beds').children].forEach((el, i) => {
      const bed = s.beds[i];
      const wet = bed.wet === s.day;
      const ready = L.isReady(bed);
      let inner = '';
      let label = 'Not dug yet';
      if (bed.dug) {
        inner = S.E(0, 4, 54, 13, wet ? '#6b4228' : '#96643c') + S.E(0, 1, 47, 9, wet ? '#7d4f31' : '#ad7a4c');
        label = 'Empty bed';
        if (bed.kind) { const st = L.stage(bed, s.day); inner += `<g class="plant${ready ? ' ready' : ''}">${window.Plants.draw(bed.kind, ready ? 1 : Math.min(0.98, st))}</g>`; label = `${nameOf(bed.kind)}, ${ready ? 'in bloom' : `${bed.grown} of ${L.PLANTS[bed.kind].days} days${wet ? ', has water' : ', thirsty'}`}`; if (!ready && !wet) inner += `<g class="thirst" transform="translate(36 -58)">${S.P('M0-15Q13 2 0 9-13 2 0-15z', '#3f9fe0')}${S.C(-3, 1, 2.4, '#bfe3f7')}</g>`; } else inner += S.L('M-9 0H9M0-9V9', '#d9b287', 4);
      } else inner = `<path d="M-40 3Q0-9 40 3" fill="none" stroke="rgba(18,50,59,.2)" stroke-width="3" stroke-dasharray="7 7"/><text y="-8">+ ${L.BED}</text>`;
      el.innerHTML = box(inner);
      el.classList.toggle('closed', !bed.dug);
      el.setAttribute('aria-label', label);
    });
    $('guests').innerHTML = '';
    s.visitors.forEach((a, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `guest ${a}`;
      b.style.left = `${3 + ((i + s.day) % 5) * 18}%`;
      const flying = ['butterfly', 'bee', 'ladybird', 'bird'].includes(a);
      b.style.top = flying ? `${14 + ((i * 29 + s.day * 7) % 60)}%` : '';
      b.classList.toggle('flies', flying);
      b.style.animationDelay = `${-i * 1.3}s`;
      b.innerHTML = box(S.thing(a));
      b.setAttribute('aria-label', nameOf(a));
      b.addEventListener('click', () => { Sound.plink({ mole: 220, owl: 260, frog: 300, duck: 420, cat: 520, hedgehog: 340 }[a] || 760, 0.25); b.classList.add('hop'); setTimeout(() => b.classList.remove('hop'), 600); shell.say(`${nameOf(a)} came for ${L.VISITORS[a].wants}`); });
      $('guests').append(b);
    });
    $('water').disabled = !s.beds.some((b) => b.kind && !L.isReady(b) && b.wet !== s.day);
    $('pick').disabled = !s.beds.some((b) => L.isReady(b));
  }
  function layout() {
    const r = $('beds').getBoundingClientRect();
    let best = null;
    for (const cols of [4, 5, 7, 10]) { const rows = Math.ceil(L.BEDS / cols); const u = Math.min(r.width / cols, r.height / rows); if (!best || u > best.u) best = { cols, u }; }
    $('beds').style.gridTemplateColumns = `repeat(${best.cols}, ${Math.floor(Math.min(best.u, 150))}px)`;
    $('beds').style.gridAutoRows = `${Math.floor(Math.min(best.u, 150))}px`;
    $('beds').dataset.cols = best.cols;
  }

  /* ---------- Gardening ---------- */

  function hop(i) { const el = $('beds').children[i]; el.classList.remove('hop'); el.getBoundingClientRect(); el.classList.add('hop'); }
  function touch(i) {
    const s = garden;
    const bed = s.beds[i];
    if (!bed.dug) {
      if (L.dig(s, i)) { Sound.turn(); hop(i); save(); show(); tell('A new bed!'); } else { Sound.nope(); shell.say(`A new bed costs ${L.BED} seeds`); }
      return;
    }
    if (!bed.kind) { place = i; choose(); return; }
    if (L.water(s, i)) { Sound.pour(0.35, 0.2, 0.7); shell.buzz(8); hop(i); save(); show(); tell(); return; }
    place = i;
    const ready = L.isReady(bed);
    const p = L.PLANTS[bed.kind];
    $('about').innerHTML = `${box(window.Plants.draw(bed.kind, ready ? 1 : L.stage(bed, s.day)))}<h2>${p.name}</h2><p>${ready ? 'In bloom. Leave it, and visitors may come. Or pick it and sow something new.' : `${bed.grown} of ${p.days} days. It has water for today.`}</p>`;
    $('take').textContent = ready ? `Pick  +${L.worth(bed.kind)}` : 'Dig up';
    $('plant').showModal();
  }
  function choose() {
    $('kinds').replaceChildren(...L.KINDS.map((k) => {
      const p = L.PLANTS[k];
      const open = L.has(garden, k);
      const b = document.createElement('button');
      b.type = 'button';
      b.disabled = !open || garden.seeds < p.cost;
      b.classList.toggle('locked', !open);
      b.innerHTML = `${box(window.Plants.draw(k, 1))}<b>${open ? p.name : '?'}</b><small>${open ? `${p.cost} ${p.cost === 1 ? 'seed' : 'seeds'}, ${p.days} ${p.days === 1 ? 'day' : 'days'}` : `after ${p.after} finds`}</small>`;
      b.addEventListener('click', () => {
        if (!L.sow(garden, place, k)) return;
        $('sow').close();
        Sound.cork();
        shell.buzz(10);
        hop(place);
        save();
        show();
        tell();
      });
      return b;
    }));
    $('purse').textContent = `${garden.seeds} ${garden.seeds === 1 ? 'seed' : 'seeds'}`;
    $('sow').showModal();
  }
  function album() {
    const cell = (k, picture, wants) => { const n = garden.album[k] || 0; return `<li class="${n ? '' : 'hidden-one'}">${box(picture)}<b>${n ? nameOf(k) : wants ? '?' : nameOf(k)}</b><small>${n ? (wants ? `seen ${n === 1 ? 'once' : `on ${n} days`}` : `${n} in bloom`) : wants ? `wants ${wants}` : 'not in bloom yet'}</small></li>`; };
    $('pages').innerHTML = L.ANIMALS.map((a) => cell(a, S.thing(a), L.VISITORS[a].wants)).join('') + L.KINDS.map((k) => cell(k, window.Plants.draw(k, 1), '')).join('');
    $('book').showModal();
  }
  $('beds').append(...Array.from({ length: L.BEDS }, (_, i) => { const b = document.createElement('button'); b.type = 'button'; b.addEventListener('click', () => touch(i)); return b; }));
  $('take').addEventListener('click', () => { const n = L.pick(garden, place); $('plant').close(); Sound.merge(6); hop(place); save(); show(); tell(n ? `${n} ${n === 1 ? 'seed' : 'seeds'} back` : ''); });
  $('water').addEventListener('click', () => { let n = 0; garden.beds.forEach((_, i) => { if (L.water(garden, i)) { n++; setTimeout(() => hop(i), n * 60); } }); if (!n) return; Sound.pour(0.8, 0.1, 0.9); save(); show(); tell(); });
  $('pick').addEventListener('click', () => {
    // One of each kind may stay for the visitors.
    const seen = new Set();
    let sum = 0;
    garden.beds.forEach((b, i) => { if (!L.isReady(b)) return; if (!seen.has(b.kind)) { seen.add(b.kind); return; } sum += L.pick(garden, i); });
    if (!sum) { shell.say('One of each kind stays for the visitors'); Sound.drop(); return; }
    Sound.merge(7);
    save();
    show();
    tell(`${sum} seeds. One of each kind stays`);
  });
  $('album').addEventListener('click', album);
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen()) return;
    const cols = +$('beds').dataset.cols;
    const way = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[e.key];
    if (way) { e.preventDefault(); const list = [...$('beds').children]; const at = list.indexOf(document.activeElement); const next = at < 0 ? 0 : at + way; if (list[next]) list[next].focus({ preventScroll: true }); } else if (e.key.toLowerCase() === 'w') $('water').click(); else if (e.key.toLowerCase() === 'a') album();
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !shell.dialogOpen()) { sky(); wake(); } });
  new ResizeObserver(layout).observe($('beds'));

  const { saved } = shell;
  shell.applySettings();
  garden = saved && saved.garden ? saved.garden : Object.assign(L.newGarden(today(), gift()), { counted: earned() });
  shell.enter(1);
  layout();
  sky();
  wake();
  window.Game = { load(next) { garden = next; show(); sky(); shell.say(''); }, garden: () => garden };
})();
