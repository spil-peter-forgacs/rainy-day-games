/* The menu: a village with a place for every kind of game, or a list with the last game, today's three,
   favourites and all games by kind or age. */
(function () {
  'use strict';

  const KEY = 'rainy-day-games-';
  const read = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } };
  const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* private mode */ } };
  const $ = (id) => document.getElementById(id);
  const make = (tag, props, ...children) => { const el = Object.assign(document.createElement(tag), props); el.append(...children); return el; };
  const { GAMES, GROUPS } = window;
  const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5L3.800 12.300a5 5 0 0 1 7.100-7.100L12 6.300l1.100-1.100a5 5 0 0 1 7.100 7.100z"/></svg>'.replace(/(\d\.\d)00/g, '$1');

  let words = ''; // looked for
  let group = null; // the place that is open in the village

  /* ---------- What is remembered ---------- */

  const recent = () => read(`${KEY}recent`) || []; // ids, last played first
  const hearts = () => read(`${KEY}hearts`) || [];
  const view = () => read(`${KEY}view`) || 'pictures'; // or 'icons'
  const order = () => read(`${KEY}order`) || 'kind'; // or 'new'
  const open = () => read(`${KEY}open`) || []; // unfolded groups
  const inVillage = () => read(`${KEY}place`) !== 'list';
  const isTester = () => read(`${KEY}tester`) === true;
  const savedOf = (id) => read(`${id}-v1${isTester() ? '-test' : ''}`) || {};

  /** Opened before, from this menu or any other way: then there is something saved. */
  const isOpened = (game) => recent().includes(game.id) || !!read(`${game.id}-v1`);
  // For somebody who has never been here everything is new, so nothing gets a sign yet.
  if (!read(`${KEY}known`)) write(`${KEY}known`, GAMES.some(isOpened) ? [] : GAMES.map((game) => game.id));
  const isNew = (game) => !(read(`${KEY}known`) || []).includes(game.id) && !isOpened(game);

  /* ---------- Cards ---------- */

  function card(game, about = game.about) {
    const pictures = view() === 'pictures';
    const loved = hearts().includes(game.id);
    const link = make('a', { href: `games/${game.id}/index.html` }, // the full file name also works straight from a folder
      make('img', { src: `games/${game.id}/icons/${pictures ? 'picture.webp' : 'icon.svg'}`, alt: '', loading: 'lazy', width: pictures ? 480 : 76, height: pictures ? 360 : 76 }),
      make('span', {}, make('strong', { textContent: game.name }), make('small', { textContent: about })));
    link.addEventListener('click', () => write(`${KEY}recent`, [game.id].concat(recent().filter((id) => id !== game.id))));
    const heart = make('button', { type: 'button', className: 'heart', innerHTML: HEART });
    heart.setAttribute('aria-label', `Favourite: ${game.name}`);
    heart.setAttribute('aria-pressed', String(loved));
    heart.addEventListener('click', () => {
      const list = hearts();
      write(`${KEY}hearts`, list.includes(game.id) ? list.filter((id) => id !== game.id) : list.concat(game.id));
      show();
    });
    const item = make('li', { className: 'card' }, link, heart);
    if (isNew(game)) link.append(make('b', { textContent: 'New' }));
    return item;
  }

  const cards = (games) => make('ul', {}, ...games.map((game) => card(game)));
  const section = (title, games) => make('section', {}, make('h2', { textContent: title }), cards(games));

  /** A kind of game that folds open. */
  function folder(group, title, games) {
    const el = make('details', { open: open().includes(group) },
      make('summary', {},
        make('span', {}, make('strong', { textContent: title }), make('small', { textContent: `${games.length} games${games.some(isNew) ? ', some new' : ''}` })),
        make('span', { className: 'peek' }, ...games.slice(-4).map((game) => make('img', { src: `games/${game.id}/icons/icon.svg`, alt: '', loading: 'lazy' })))));
    let filled = false;
    const fill = () => { if (!filled) el.append(cards(games)); filled = true; };
    if (el.open) fill();
    el.addEventListener('toggle', () => {
      if (el.open) fill();
      write(`${KEY}open`, el.open ? open().filter((id) => id !== group).concat(group) : open().filter((id) => id !== group));
    });
    return el;
  }

  /** Three games that change every day; the first is one that was never opened, if there is any. */
  function today() {
    const now = new Date();
    let seed = now.getFullYear() * 400 + now.getMonth() * 32 + now.getDate();
    const random = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 5; i++) random();
    const left = GAMES.filter((game) => game.id !== recent()[0]);
    const pick = (list) => { const game = list[Math.floor(random() * list.length)]; left.splice(left.indexOf(game), 1); return game; };
    const fresh = left.filter((game) => !isOpened(game));
    const first = pick(fresh.length ? fresh : left);
    const second = pick(left.filter((game) => game.group !== first.group));
    return [first, second, pick(left.filter((game) => game.group !== second.group && game.group !== first.group))];
  }

  /* ---------- The village ---------- */

  const levelOf = (game) => { const saved = savedOf(game.id); const level = (saved.current && saved.current.level) || saved.unlocked; return level > 1000 ? 'Endless' : level && !game.names ? `Level ${level}` : ''; };
  const inGroup = (key) => GAMES.filter((game) => game.group === key);

  function showVillage() {
    const on = inVillage();
    document.body.classList.toggle('village', on);
    $('village').hidden = !on;
    $('swap').setAttribute('aria-label', on ? 'List of all games' : 'Village');
    if (!on) return;
    const last = GAMES.find((game) => game.id === recent()[0]);
    $('on').hidden = !last;
    if (last) {
      $('on').href = `games/${last.id}/index.html`;
      $('on').replaceChildren(make('img', { src: `games/${last.id}/icons/icon.svg`, alt: '' }), make('span', {}, make('small', { textContent: 'Play on' }), make('strong', { textContent: last.name }), make('small', { textContent: levelOf(last) })));
    }
    $('places').replaceChildren(...['puzzle', 'logic', 'balls', 'cards'].map((key) => {
      const sign = make('button', { type: 'button', value: key }, make('span', { textContent: GROUPS[key] }));
      if (inGroup(key).some(isNew)) sign.append(make('b', { textContent: 'New' }));
      sign.addEventListener('click', () => visit(key));
      return sign;
    }));
    layVillage();
  }

  function layVillage() {
    if (!inVillage()) return;
    const [width, height] = [innerWidth, innerHeight];
    const { art, scale, left, top } = window.Village.place(width, height);
    const land = $('land');
    if (!land.src.endsWith(art.file)) land.src = art.file;
    Object.assign(land.style, { left: `${left - art.side * scale}px`, top: `${top}px`, width: `${(art.width + 2 * art.side) * scale}px` });
    for (const sign of $('places').children) {
      const [x, ground, foot] = art.places[sign.value];
      const high = 210 * scale;
      Object.assign(sign.style, { left: `${left + x * scale}px`, top: `${top + ground * scale - high}px`, paddingTop: `${high + (foot - ground - 62) * scale}px`, fontSize: `${Math.max(15, art.sign * scale)}px`, minWidth: `${230 * scale}px` });
    }
    const { x, y, k } = window.Village.landed(width, height);
    Object.assign($('mole').style, { left: `${x - 200 * k}px`, top: `${y - 122 * k}px`, width: `${380 * k}px` });
  }

  /** Walks up to a place and opens the games there. */
  function visit(key) {
    const { art, scale, left, top } = window.Village.place(innerWidth, innerHeight);
    const [x, y] = art.places[key];
    $('village').style.transformOrigin = `${left + x * scale}px ${top + (y - 60) * scale}px`;
    $('village').classList.add('near');
    group = key;
    fillPlace();
    setTimeout(() => { if (group) $('place').showModal(); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 260);
  }
  function fillPlace() {
    $('place-title').textContent = GROUPS[group];
    $('place-games').replaceChildren(cards(inGroup(group).reverse()));
  }
  $('place').addEventListener('close', () => { group = null; $('village').classList.remove('near'); });
  $('swap').addEventListener('click', () => { write(`${KEY}place`, inVillage() ? 'list' : 'village'); show(); scrollTo(0, 0); });
  addEventListener('resize', layVillage);

  /** The first opening: a short flight down to the village. Nobody can lose and Skip ends it. */
  async function arrive() {
    write(`${KEY}arrived`, true);
    write(`${KEY}place`, 'village');
    const canvas = make('canvas', {});
    const text = make('p', { textContent: 'Slide left and right, catch the drops' });
    const skip = make('button', { type: 'button', textContent: 'Skip' });
    const flight = make('div', { id: 'flight' }, canvas, make('h1', { textContent: 'Rainy Day Games' }), text, skip);
    document.body.append(flight);
    let gone = false;
    const leave = () => { if (gone) return; gone = true; flight.classList.add('gone'); setTimeout(() => flight.remove(), 600); $('swap').focus({ preventScroll: true }); $('swap').blur(); };
    skip.addEventListener('click', leave);
    show();
    try {
      for (const src of ['shared/scenery.js', 'shared/audio.js', 'games/umbrella-flight/js/logic.js', 'games/umbrella-flight/js/render.js']) {
        if (!document.querySelector(`script[src="${src}"]`)) await new Promise((done, fail) => { document.head.append(make('script', { src, onload: done, onerror: fail })); });
      }
    } catch (e) { leave(); return; }
    const L = window.Logic;
    const level = L.createFlight(0);
    const state = L.newGame();
    const view = window.createFlightView(canvas, '', () => {});
    const resize = () => view.resize({ x: 0, y: 0, w: innerWidth, h: innerHeight });
    resize();
    addEventListener('resize', resize);
    let finger = null;
    let sound = false; // browsers allow it after the first touch
    let spare = 0;
    let last = 0;
    const key = (e) => { if (e.key === 'Escape') leave(); const way = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (way) { state.aim += way * 0.9; text.classList.add('gone'); } };
    flight.addEventListener('pointerdown', (e) => { finger = e.clientX; sound = true; });
    flight.addEventListener('pointermove', (e) => { if (finger === null) return; state.aim += ((e.clientX - finger) / view.unit) * 1.35; finger = e.clientX; text.classList.add('gone'); });
    for (const type of ['pointerup', 'pointercancel']) flight.addEventListener(type, () => { finger = null; });
    document.addEventListener('keydown', key);
    requestAnimationFrame(function tick(now) {
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
      last = now;
      const events = [];
      if (!gone) for (spare += dt; spare >= L.STEP; spare -= L.STEP) L.step(level, state, events);
      for (const event of events) if (event.type === 'right' || event.type === 'star') { view.pop(event.drop.x, 0, '', event.drop.c === 'star' ? 1 : event.drop.c); if (sound) window.Sound.plink([523, 587, 659, 784, 880, 1047, 1175, 1319][Math.min(7, state.streak)], 0.22); }
      view.draw(level, state, { dt });
      if (state.over && !gone) leave();
      if (flight.isConnected) requestAnimationFrame(tick); else { removeEventListener('resize', resize); document.removeEventListener('keydown', key); }
    });
  }

  function show() {
    showVillage();
    if (group) fillPlace();
    document.body.classList.toggle('icons', view() === 'icons');
    for (const button of document.querySelectorAll('#order button')) button.setAttribute('aria-pressed', String(button.value === order()));
    const found = words && GAMES.filter((game) => `${game.name} ${game.about} ${game.like || ''} ${GROUPS[game.group]}`.toLowerCase().includes(words));
    $('home').hidden = !!words;
    if (words) {
      $('games').replaceChildren(found.length ? cards(found) : make('p', { textContent: 'No game found. Try “ball”, “cards” or “train”.' }));
      return;
    }
    const top = [];
    const last = GAMES.find((game) => game.id === recent()[0]);
    if (last) {
      const item = card(last, levelOf(last) || last.about);
      top.push(make('section', { className: 'last' }, make('h2', { textContent: 'Play on' }), make('ul', {}, item)));
    }
    const three = section('Today’s three', today());
    three.className = 'today';
    top.push(three);
    const loved = GAMES.filter((game) => hearts().includes(game.id));
    if (loved.length) top.push(section('Favourites', loved));
    $('home').replaceChildren(...top);
    $('games').replaceChildren(...(order() === 'new' ? [cards(GAMES.slice().reverse())]
      : Object.entries(GROUPS).map(([group, title]) => folder(group, title, GAMES.filter((game) => game.group === group)))));
  }

  /* ---------- Settings and search ---------- */

  for (const button of document.querySelectorAll('#order button')) button.addEventListener('click', () => { write(`${KEY}order`, button.value); show(); });
  $('search').addEventListener('input', () => { words = $('search').value.trim().toLowerCase(); show(); });

  const dialog = $('settings');
  $('open-settings').addEventListener('click', () => {
    $('set-pictures').checked = view() === 'pictures';
    $('set-tester').checked = isTester();
    $('tester').hidden = !isTester() && taps < 7;
    dialog.showModal();
  });
  for (const el of [dialog, $('place')]) el.addEventListener('click', (e) => { if (e.target === el || e.target.closest('.close')) el.close(); });
  $('again').addEventListener('click', () => { dialog.close(); arrive(); });
  $('set-pictures').addEventListener('change', () => { write(`${KEY}view`, $('set-pictures').checked ? 'pictures' : 'icons'); show(); });
  $('set-tester').addEventListener('change', () => { write(`${KEY}tester`, $('set-tester').checked); show(); });

  // Seven taps on the title show the switch for testers.
  let taps = 0;
  document.querySelector('h1').addEventListener('click', () => { if (++taps >= 7 && !dialog.open) $('open-settings').click(); });

  show();
  if (!read(`${KEY}arrived`) && !matchMedia('(prefers-reduced-motion: reduce)').matches) arrive();
  if (/[?&]tester/.test(location.search)) { taps = 7; $('open-settings').click(); } // the other way: put ?tester behind the address
  window.addEventListener('pageshow', (e) => { if (e.persisted) show(); }); // back from a game
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
