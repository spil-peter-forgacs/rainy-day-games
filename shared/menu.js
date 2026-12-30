/* The menu: last game, today's three, favourites and all games by kind or age. */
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

  /* ---------- What is remembered ---------- */

  const recent = () => read(`${KEY}recent`) || []; // ids, last played first
  const hearts = () => read(`${KEY}hearts`) || [];
  const view = () => read(`${KEY}view`) || 'pictures'; // or 'icons'
  const order = () => read(`${KEY}order`) || 'kind'; // or 'new'
  const open = () => read(`${KEY}open`) || []; // unfolded groups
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

  function show() {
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
      const saved = savedOf(last.id);
      const level = (saved.current && saved.current.level) || saved.unlocked;
      const item = card(last, level && !last.names ? `Level ${level}` : last.about);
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
  dialog.addEventListener('click', (e) => { if (e.target === dialog || e.target.closest('.close')) dialog.close(); });
  $('set-pictures').addEventListener('change', () => { write(`${KEY}view`, $('set-pictures').checked ? 'pictures' : 'icons'); show(); });
  $('set-tester').addEventListener('change', () => { write(`${KEY}tester`, $('set-tester').checked); show(); });

  // Seven taps on the title show the switch for testers.
  let taps = 0;
  document.querySelector('h1').addEventListener('click', () => { if (++taps === 7) $('open-settings').click(); });

  show();
  window.addEventListener('pageshow', (e) => { if (e.persisted) show(); }); // back from a game
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
