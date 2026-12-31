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
  let asked = null; // a word on the status line that may stay for a moment
  let looks = ''; // what the beds looked like, to draw only what is new

  const shell = window.createShell({
    store: 'little-garden-v1',
    unit: ['day', 'days'],
    names: ['My garden'],
    done: 'All twelve moved in within',
    onLevel: () => show(true),
  });
  const now = () => Date.now() / 60000;
  const earned = () => { try { return +(localStorage.getItem('rainy-day-games-seeds') || 0); } catch (e) { return 0; } };
  const save = () => shell.save({ level: 1, garden });
  const nameOf = (k) => L.PLANTS[k].name;
  const some = (n, kind) => `${n} ${n === 1 ? L.PLANTS[kind].name.toLowerCase() : L.PLANTS[kind].many}`;
  const seeds = (n) => `${n} ${n === 1 ? 'seed' : 'seeds'}`;
  const long = (minutes) => { const s = Math.ceil(minutes * 60); return s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min` : s >= 90 ? `${Math.ceil(s / 60)} min` : `${s} s`; };
  const days = () => Math.floor((garden.now - garden.since) / 1440) + 1;

  /** Lets the time pass. `back`: the player comes back, so tell what happened. */
  function wake(back) {
    const away = now() - garden.now;
    const wet = L.rains(garden.now);
    const bloomed = L.pass(garden, now());
    const lines = [];
    const games = Math.max(0, earned() - garden.counted);
    garden.counted = earned();
    if (games) { bloomed.push(...L.gift(garden, games)); lines.push(`You finished ${games === 1 ? 'a game' : `${games} games`}: ${seeds(games * L.GIFT.seeds)}, and the plants grew faster`); }
    if (bloomed.length) lines.push(`In bloom: ${[...new Set(bloomed)].map((k) => some(bloomed.filter((x) => x === k).length, k)).join(', ')}`);
    if (wet !== L.rains(garden.now)) sky();
    if (bloomed.length || games || away > 0.4) save();
    show();
    if (back && lines.length && (games || away > 3)) { $('letter').innerHTML = lines.map((t) => `<li>${t}</li>`).join(''); $('morning').showModal(); }
    if (bloomed.length) { if (back) Sound.merge(5); else { Sound.plink(760, 0.3); shell.announce(`${bloomed.map(nameOf).join(', ')} in bloom`); } }
    tell();
  }
  /** Always says what one can do next. */
  function tell(text) {
    if (text) asked = { text, until: Date.now() + 2600 };
    if (asked && Date.now() < asked.until) { shell.say(asked.text); return; }
    asked = null;
    const a = L.advise(garden);
    const w = L.wish(garden);
    shell.say({
      free: () => 'All twelve live here. Plant what you like',
      invite: () => `Everything is there. Invite the ${w.name.toLowerCase()}!`,
      water: () => (a.n === 1 ? 'One plant is thirsty. Tap it' : `${a.n} plants are thirsty. Tap them`),
      sow: () => (a.save ? `Sow ${L.PLANTS[a.kind].many} to earn seeds` : `Tap an empty bed and sow ${some(a.n, a.kind)}`),
      pick: () => 'Pick what you don’t need, for seeds',
      dig: () => `Tap a free place, a new bed costs ${L.BED}`,
      wait: () => (a.kind ? `${nameOf(a.kind)} in bloom in ${long(a.minutes)}` : 'Every finished game brings seeds'),
    }[a.act]());
  }

  /* ---------- The picture ---------- */

  function sky() {
    const hour = new Date().getHours();
    const rain = L.rains(garden.now);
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
  function show(all = false) {
    const s = garden;
    shell.setMoves(days());
    $('seeds').textContent = s.seeds;
    $('found').textContent = `${s.step}/${L.WISHES.length}`;
    showWish();
    const a = L.advise(s);
    const list = s.beds.map((bed) => (bed.kind ? `${bed.kind}${L.isReady(bed) ? 'r' : Math.floor(L.stage(bed) * 60)}${L.isThirsty(bed)}` : `${!!bed.dug}`));
    const old = all ? [] : looks.split(',');
    looks = list.join(',');
    [...$('beds').children].forEach((el, i) => {
      const bed = s.beds[i];
      el.classList.toggle('call', (a.act === 'sow' && !a.save && bed.dug && !bed.kind && s.step < 2) || (a.act === 'water' && L.isThirsty(bed) && s.step < 2));
      if (old[i] === list[i]) return;
      const ready = L.isReady(bed);
      const wet = !!bed.kind && !ready && !L.isThirsty(bed);
      let inner = '';
      let label = 'Not dug yet';
      if (bed.dug) {
        inner = S.E(0, 4, 54, 13, wet ? '#6b4228' : '#96643c') + S.E(0, 1, 47, 9, wet ? '#7d4f31' : '#ad7a4c');
        label = 'Empty bed';
        if (bed.kind) {
          const st = L.stage(bed);
          inner += `<g class="plant${ready ? ' ready' : ''}">${window.Plants.draw(bed.kind, ready ? 1 : Math.min(0.98, st))}</g>`;
          label = `${nameOf(bed.kind)}, ${ready ? 'in bloom' : `${Math.round(st * 100)} percent grown${wet ? '' : ', thirsty'}`}`;
          if (!ready) inner += `<rect x="-36" y="9" width="72" height="8" rx="4" fill="#fffdf5"/><rect x="-34" y="11" width="${(68 * Math.max(0.06, st)).toFixed(1)}" height="4" rx="2" fill="#3f8f45"/>`;
          if (!ready && !wet) inner += `<g class="thirst" transform="translate(36 -58)">${S.P('M0-22Q19 3 0 13-19 3 0-22z', '#fff')}${S.P('M0-15Q13 2 0 9-13 2 0-15z', '#3f9fe0')}${S.C(-3, 1, 2.4, '#bfe3f7')}</g>`;
        } else inner += S.L('M-9 0H9M0-9V9', '#d9b287', 4);
      } else inner = `<path d="M-40 3Q0-9 40 3" fill="none" stroke="rgba(18,50,59,.2)" stroke-width="3" stroke-dasharray="7 7"/><text y="-8">${L.BED} seeds</text>`;
      el.innerHTML = box(inner);
      el.classList.toggle('closed', !bed.dug);
      el.setAttribute('aria-label', label);
    });
    guests();
    $('water').disabled = !s.beds.some(L.isThirsty);
    $('pick').disabled = !L.spare(s).length;
  }
  /** The animal that waits at the fence, and what it wishes. */
  function showWish() {
    const w = L.wish(garden);
    const el = $('wish');
    const done = L.fulfilled(garden);
    const key = w ? JSON.stringify([w.animal, L.progress(garden)]) : 'all';
    if (el.dataset.key === key) return;
    el.dataset.key = key;
    el.classList.toggle('done', done);
    if (!w) { el.innerHTML = `${box(S.thing('heart'))}<div><b>Your garden is full of friends</b></div>`; return; }
    el.innerHTML = `${box(S.thing(w.animal))}<div><b>The ${w.name.toLowerCase()} wishes to see</b><ul>${L.progress(garden).map(([k, n, m]) => `<li class="${n >= m ? 'got' : ''}" aria-label="${n} of ${m} ${L.PLANTS[k].many}">${box(window.Plants.draw(k, 1))}<span>${n}/${m}</span></li>`).join('')}</ul></div>${done ? '<button type="button" id="invite">Invite</button>' : ''}`;
  }
  /** All who have moved in stroll about, never too many at once. */
  let strolling = '';
  function guests() {
    const all = L.WISHES.slice(0, garden.step).map((w) => w.animal);
    const turn = Math.floor(garden.now / 10);
    const here = all.length > 6 ? all.filter((_, i) => (i + turn * 5) % all.length < 6) : all;
    const key = here.join();
    if (key === strolling) return;
    strolling = key;
    $('guests').innerHTML = '';
    here.forEach((a, i) => {
      const w = L.WISHES.find((x) => x.animal === a);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `guest ${a}`;
      b.style.left = `${3 + ((i * 2 + turn) % 6) * 15}%`;
      const flying = ['butterfly', 'bee', 'ladybird', 'bird'].includes(a);
      b.style.top = flying ? `${10 + ((i * 29 + turn * 7) % 60)}%` : '';
      b.classList.toggle('flies', flying);
      b.style.animationDelay = `${-i * 1.3}s`;
      b.innerHTML = box(S.thing(a));
      b.setAttribute('aria-label', w.name);
      b.addEventListener('click', () => { Sound.plink({ mole: 220, owl: 260, frog: 300, duck: 420, cat: 520, hedgehog: 340 }[a] || 760, 0.25); b.classList.add('hop'); setTimeout(() => b.classList.remove('hop'), 600); tell(`${w.name} is happy to live here`); });
      $('guests').append(b);
    });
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
    asked = null;
    if (!bed.dug) {
      if (L.dig(s, i)) { Sound.turn(); hop(i); save(); show(); tell('A new bed!'); } else { Sound.nope(); tell(`A new bed costs ${seeds(L.BED)}`); }
      return;
    }
    if (!bed.kind) { place = i; choose(); return; }
    if (L.water(s, i)) { Sound.pour(0.35, 0.2, 0.7); shell.buzz(8); save(); show(); hop(i); tell(); return; }
    place = i;
    const ready = L.isReady(bed);
    const needed = ready && !L.spare(s).includes(i) && !L.spare(s).some((k) => s.beds[k].kind === bed.kind);
    $('about').innerHTML = `${box(window.Plants.draw(bed.kind, ready ? 1 : L.stage(bed)))}<h2>${nameOf(bed.kind)}</h2><p>${ready ? (needed ? `The ${L.wish(s).name.toLowerCase()} wishes to see it here, so better leave it.` : 'In bloom. Pick it for seeds, or leave it because it is pretty.') : `In bloom in ${long(L.rest(bed))}. ${L.PLANTS[bed.kind].minutes >= 5 && bed.water < 2 ? 'It will want water once more. ' : ''}While it grows you can play something else: every game you finish makes it grow by ${L.GIFT.minutes} minutes.`}</p>`;
    $('take').textContent = ready ? `Pick  +${L.worth(bed)}` : `Dig up  +${L.worth(bed)}`;
    $('plant').showModal();
  }
  function choose() {
    const wants = Object.fromEntries(L.wish(garden) ? Object.entries(L.wish(garden).wants).map(([k, m]) => [k, m - garden.beds.filter((b) => b.kind === k).length]) : []);
    $('kinds').replaceChildren(...L.KINDS.filter((k, i) => L.has(garden, k) || i <= garden.step + 1).map((k) => {
      const p = L.PLANTS[k];
      const open = L.has(garden, k);
      const b = document.createElement('button');
      b.type = 'button';
      b.disabled = !open || garden.seeds < p.cost;
      b.classList.toggle('locked', !open);
      b.classList.toggle('wanted', open && wants[k] > 0);
      b.innerHTML = `${box(window.Plants.draw(k, 1))}<b>${open ? p.name : '?'}</b><small>${open ? `${seeds(p.cost)}, ${long(p.minutes)}` : `the ${L.WISHES.find((w) => w.brings === k).name.toLowerCase()} brings it`}</small>${open && wants[k] > 0 ? `<em>${wants[k]} wanted</em>` : ''}`;
      b.addEventListener('click', () => {
        if (!L.sow(garden, place, k)) return;
        $('sow').close();
        Sound.cork();
        shell.buzz(10);
        save();
        show();
        hop(place);
        tell();
      });
      return b;
    }));
    $('purse').textContent = `You have ${seeds(garden.seeds)}`;
    $('sow').showModal();
  }
  function album() {
    $('pages').innerHTML = L.WISHES.map((w, i) => { const here = i < garden.step; return `<li class="${here ? '' : 'hidden-one'}">${box(S.thing(w.animal))}<b>${here || i === garden.step ? w.name : '?'}</b><small>${here ? 'lives here' : i === garden.step ? 'is waiting' : 'comes later'}</small></li>`; }).join('');
    $('book').showModal();
  }
  function invite() {
    const w = L.moveIn(garden);
    if (!w) return;
    Sound.win();
    shell.buzz([20, 40, 60]);
    save();
    show();
    const next = L.wish(garden);
    $('friend').innerHTML = `${box(S.thing(w.animal), 'dance')}<h2>${w.name} moves in!</h2><p>A present: ${seeds(w.seeds)}${w.brings ? ` and a new plant, ${L.PLANTS[w.brings].minutes < 2 ? 'the ' : ''}${nameOf(w.brings).toLowerCase()}` : ''}.</p>${w.brings ? box(window.Plants.draw(w.brings, 1)) : ''}<p>${next ? `Next comes the ${next.name.toLowerCase()}.` : 'All twelve live in your garden now.'}</p>`;
    $('welcome').showModal();
    tell();
  }
  $('wish').addEventListener('click', (e) => { if (e.target.id === 'invite') invite(); });
  $('welcome').addEventListener('close', () => { if (!L.wish(garden) && !garden.full) { garden.full = true; save(); shell.setMoves(days()); shell.finish(0, { say: 'The garden stays yours, plant what you like.' }); } });
  $('beds').append(...Array.from({ length: L.BEDS }, (_, i) => { const b = document.createElement('button'); b.type = 'button'; b.addEventListener('click', () => touch(i)); return b; }));
  $('take').addEventListener('click', () => { const n = L.pick(garden, place); $('plant').close(); Sound.merge(6); hop(place); save(); show(); tell(n ? `${seeds(n)} for you` : ''); });
  $('water').addEventListener('click', () => { let n = 0; garden.beds.forEach((_, i) => { if (L.water(garden, i)) { n++; setTimeout(() => hop(i), n * 60); } }); if (!n) return; Sound.pour(0.8, 0.1, 0.9); save(); show(); tell(); });
  $('pick').addEventListener('click', () => {
    let sum = 0;
    const list = L.spare(garden);
    for (const i of list) sum += L.pick(garden, i);
    if (!sum) return;
    Sound.merge(7);
    save();
    show();
    list.forEach(hop);
    tell(`${seeds(sum)} for you`);
  });
  $('album').addEventListener('click', album);
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen()) return;
    const cols = +$('beds').dataset.cols;
    const way = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[e.key];
    if (way) { e.preventDefault(); const list = [...$('beds').children]; const at = list.indexOf(document.activeElement); const next = at < 0 ? 0 : at + way; if (list[next]) list[next].focus({ preventScroll: true }); } else if (e.key.toLowerCase() === 'w') $('water').click(); else if (e.key.toLowerCase() === 'a') album();
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !shell.dialogOpen()) { sky(); wake(true); } });
  setInterval(() => { if (!document.hidden && !shell.dialogOpen() && !still) wake(false); }, 1000);
  new ResizeObserver(layout).observe($('beds'));

  let still = false; // for pictures
  const { saved } = shell;
  shell.applySettings();
  if (saved && saved.garden) garden = saved.garden.v === 2 ? saved.garden : Object.assign(L.fromDays(saved.garden, now()), { counted: saved.garden.counted || 0 });
  else garden = Object.assign(L.newGarden(now()), { counted: earned() });
  shell.enter(1);
  layout();
  sky();
  wake(true);
  window.Game = { load(next) { still = true; garden = next; show(true); sky(); shell.say(''); }, garden: () => garden };
})();
