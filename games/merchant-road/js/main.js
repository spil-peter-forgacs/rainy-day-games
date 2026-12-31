/* Driving, throwing and the market. The map is drawn in render.js; menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const { icon } = window.RoadMap;
  const $ = (id) => document.getElementById(id);

  let land = null;
  let state = null;
  let helped = 0;
  let goal = -1; // the tile one is on the way to
  let auto = false; // a tip drives
  let held = null; // the finger that leads the cart: { id, x, y } on the map
  let tip = null;
  let over = false;
  let said = { text: '', until: 0 };
  let [last, rest, kept, turns] = [0, 0, 0, 0];

  const map = window.RoadMap.createMap($('map'));
  const shell = window.createShell({
    store: 'merchant-road-v1',
    unit: ['day', 'days'],
    done: 'Rich after',
    renewed: { mark: 'chase', levels: () => true },
    onLevel: (number) => start(number),
  });
  const save = () => shell.save({ level: land.level, state, helped });
  const here = () => L.inTown(land, state);
  const coins = (n) => `${n} ${n === 1 ? 'coin' : 'coins'}`;
  const nameOf = (k) => L.GOODS[k].name.toLowerCase();

  function start(number, saved) {
    land = L.createLevel(number);
    state = saved && saved.state && saved.state.v === 2 ? saved.state : L.newGame(land);
    helped = saved && saved.helped ? saved.helped : 0;
    goal = -1;
    auto = false;
    tip = null;
    over = false;
    said = { text: '', until: 0 };
    shell.enter(number);
    map.layout($('stage').getBoundingClientRect());
    map.set(land);
    layout();
    save();
    refresh();
    tell();
    wake();
  }
  function refresh() {
    shell.setMoves(L.days(state));
    $('money').textContent = state.money;
    $('goal').textContent = `of ${land.goal}`;
    $('load').textContent = `${L.load(state)}/${L.SHOP.cart.steps[state.own.cart]}`;
    $('market').disabled = here() < 0 || over;
    $('restart').disabled = !state.clock && !L.load(state) && !Object.values(state.own).some(Boolean);
    $('hint').disabled = over;
  }
  /** `text` stays for some seconds; without it stands what one can do. */
  function tell(text, seconds = 2.6) {
    if (text) said = { text, until: performance.now() + seconds * 1000 };
    if (performance.now() < said.until) { shell.say(said.text); return; }
    const t = here();
    shell.say(over ? '' : state.foxes.some((f) => f.loot) ? 'Catch the thief!' : goal >= 0 ? '' : t >= 0 ? (L.load(state) ? 'Tap a town, then steer with your finger' : `Welcome to ${land.names[t]}. See the market`) : 'Tap where you want to go');
  }

  /* ---------- On the road: everybody moves all the time ---------- */

  let frame = 0;
  let still = false; // for pictures
  function wake() { if (!frame) { last = 0; frame = requestAnimationFrame(tick); } }
  function tick(now) {
    if (document.hidden) { frame = 0; return; }
    frame = -1; // not to be started twice from in here
    const dt = Math.min(0.06, last ? (now - last) / 1000 : 0);
    last = now;
    if (!over && !still && !shell.dialogOpen()) {
      rest += dt;
      while (rest >= L.STEP) {
        rest -= L.STEP;
        if (auto && turns++ % 5 === 0) pilot();
        if (held) press();
        const events = [];
        L.step(land, state, events);
        for (const e of events) happen(e);
        if (shell.dialogOpen()) break;
      }
      if (now > said.until && said.text) { said.text = ''; tell(); }
      if (now - kept > 3000) { kept = now; save(); refresh(); }
      reload();
    }
    map.draw(state, goal);
    frame = shell.dialogOpen() ? 0 : requestAnimationFrame(tick);
  }
  let ready = '';
  function reload() {
    const wait = state.ready / L.SHOP.arms.steps[state.own.arms];
    const now = !wait && here() < 0 && L.aimAt(land, state) >= 0;
    const key = `${Math.ceil(wait * 40)}${now}`;
    if (key === ready) return;
    ready = key;
    $('throw').style.setProperty('--wait', wait.toFixed(3));
    $('throw').classList.toggle('now', now);
    $('throw').disabled = wait > 0 || here() >= 0;
  }
  let growl = 0;
  function happen(e) {
    const { type } = e;
    if (type === 'spotted') { if (performance.now() - growl > 900) { growl = performance.now(); Sound.nope(); shell.buzz(20); tell('A fox has seen you!', 1.6); } }
    if (type === 'robbed') { Sound.drop(); shell.buzz([40, 40, 40]); map.word(state, e.goods ? 'Your goods!' : `−${e.coins}`, false); tell(`A fox has ${e.goods ? 'all your goods' : `taken ${coins(e.coins)}`}. Catch him!`, 4); shell.announce($('status').textContent); }
    if (type === 'regained') { Sound.win(); shell.buzz(20); map.word(state, 'Got it back!'); tell('You have everything back'); }
    if (type === 'gone') { Sound.drop(); tell('The thief got away'); }
    if (type === 'hit') { Sound.merge(7); shell.buzz(15); map.word(state, `+${e.coins}`); }
    if (type === 'chased') tell('The soldiers have caught a fox');
    if (type === 'halt') { Sound.toot(); tell('“Halt! What is in your cart?”'); }
    if (type === 'found') { Sound.drop(); shell.buzz([40, 40, 40]); map.word(state, `−${e.goods} ${e.goods === 1 ? 'piece' : 'pieces'}, −${e.coins}`, false); tell(`They found forbidden goods. The fine is ${coins(e.coins)}`, 4); }
    if (type === 'fooled') { Sound.win(); map.word(state, 'Nothing found'); tell('The double floor kept its secret'); }
    if (type === 'chest') { Sound.merge(9); shell.buzz(15); map.word(state, `+${e.coins}`); tell('A chest full of coins!'); if (L.done(land, state)) { refresh(); finish(); return; } }
    if (type === 'gift') { map.word(state, '25'); tell('A friendly farmer lends you some coins', 4); }
    if (type === 'hit' && L.done(land, state)) { refresh(); finish(); return; }
    if (type === 'town') arrive();
    refresh();
    if (type !== 'spotted' && type !== 'halt') save();
  }
  function arrive() {
    if (auto && goal >= 0 && state.me.c !== goal) return; // only took shelter, and goes on when the foxes are gone
    goal = -1;
    auto = false;
    held = null;
    state.goal = -1;
    Sound.merge(5);
    refresh();
    save();
    if (L.done(land, state)) { finish(); return; }
    openMarket();
  }
  function travel(to) {
    if (over || to < 0) return;
    if (!L.drive(land, state, to)) return;
    if (land.towns.includes(to)) state.goal = to;
    if (goal !== to) Sound.tick();
    goal = to;
    tip = null;
    refresh();
    tell();
    wake();
  }
  function hurl(i) {
    if (over) return;
    if (i === undefined && L.aimAt(land, state) < 0) { tell('No fox is near enough', 1.4); return; }
    if (L.hurl(land, state, i)) { Sound.whoosh(); shell.buzz(8); }
  }
  /** A tip on the road drives round the foxes until one steers again. */
  function pilot() {
    const thief = state.foxes.find((f) => f.loot && L.apart(f, state.me) < 7);
    if (thief) L.drive(land, state, L.nearest(thief)); else L.careful(land, state, goal);
    const k = L.aimAt(land, state);
    if (k >= 0 && (state.foxes[k].loot || L.apart(state.foxes[k], state.me) < 1.7)) hurl(k);
  }

  /* ---------- The market ---------- */

  let shop = false;
  function openMarket() {
    if (here() < 0 || over) return;
    shop = false;
    drawMarket();
    if (!$('market-place').open) $('market-place').showModal();
    $('goods').scrollTop = 0;
  }
  function newsLine() {
    if (tip) return tip.text;
    if (state.news) return `News: ${state.news.town === here() ? 'here' : `in ${land.names[state.news.town]}`} they pay a lot for ${nameOf(state.news.kind)}, for ${Math.max(1, Math.ceil((state.news.until - state.clock) / L.DAY))} more days.`;
    return land.level === 1 && !state.clock ? 'Buy what is cheap here, and sell it where it is dear. The small print says where that is.' : '';
  }
  function drawMarket() {
    const t = here();
    const full = L.room(state) < 1;
    $('town-name').textContent = land.names[t];
    $('purse').textContent = `${coins(state.money)}, ${L.load(state)} of ${L.SHOP.cart.steps[state.own.cart]} in the cart`;
    $('news').textContent = newsLine();
    $('tab-goods').setAttribute('aria-pressed', String(!shop));
    $('tab-shop').setAttribute('aria-pressed', String(shop));
    $('goods').hidden = shop;
    $('shop').hidden = !shop;
    const keep = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.do : '';
    $('goods').innerHTML = land.kinds.map((k) => {
      const item = L.GOODS[k];
      const price = L.priceAt(land, state, t, k);
      const others = land.names.map((name, i) => ({ name, i, p: state.book[i][k] })).filter((x) => x.i !== t).sort((a, b) => b.p - a.p);
      const n = state.cart[k] || 0;
      const kind = price <= item.price * 0.8 ? 'cheap' : price >= item.price * 1.25 ? 'dear' : '';
      const say = others[0].p > price * 1.12 ? `${others[0].name} pays ${others[0].p}` : price > others[0].p * 1.12 ? 'nobody pays more' : `${others[0].name} pays ${others[0].p}`;
      return `<div class="row${tip && tip.kind === k ? ' hint' : ''}">${icon(k)}<div><b>${item.name} <span class="cost ${kind}">${price}</span></b><small>${item.secret ? '<span class="secret">Forbidden.</span> ' : ''}${say}</small></div><div class="trade"><button type="button" data-do="sell-${k}" aria-label="Sell ${item.name} for ${price}" ${n ? '' : 'disabled'}>−</button><span>${n}</span><button type="button" data-do="buy-${k}" aria-label="Buy ${item.name} for ${price}" ${full || price > state.money ? 'disabled' : ''}>+</button></div></div>`;
    }).join('');
    $('shop').innerHTML = L.THINGS.map((x) => {
      const item = L.SHOP[x];
      const n = state.own[x];
      const cost = L.costOf(state, x);
      const show = { cart: (v) => `room for ${v}`, horse: (v) => (v === 1 ? 'trotting' : `${v} times as fast`), arms: (v) => `${item.names[item.steps.indexOf(v)].toLowerCase()}, every ${v} s`, floor: (v) => (v ? `hides ${Math.round(v * 100)}% of the time` : 'nothing hidden yet') }[x];
      return `<div class="row${tip && tip.thing === x ? ' hint' : ''}">${icon(x)}<div><b>${item.name}</b><small>${show(item.steps[n])}${cost ? ` → ${show(item.steps[n + 1])}` : ''}</small></div><button type="button" data-do="improve-${x}" ${cost && cost <= state.money ? '' : 'disabled'}>${cost || 'Best'}</button></div>`;
    }).join('');
    $('roads').innerHTML = land.towns.map((c, i) => ({ c, i })).filter(({ c }) => c !== state.me.c).map(({ c, i }) => `<button type="button" data-do="go-${c}" class="${tip && tip.to === c ? 'hint' : ''}">${land.names[i]}<small>${(L.lasts(land, state, state.me.c, c) / L.DAY).toFixed(1)} days</small></button>`).join('');
    const again = keep && document.querySelector(`#market-place [data-do="${keep}"]:not(:disabled)`);
    if (again) again.focus({ preventScroll: true });
  }
  function trade(what) {
    const [act, x] = [what.slice(0, what.indexOf('-')), what.slice(what.indexOf('-') + 1)];
    if (act === 'go') { $('market-place').close(); auto = false; travel(+x); return false; }
    const ok = act === 'buy' ? L.buy(land, state, x) : act === 'sell' ? L.sell(land, state, x) : L.improve(land, state, x);
    if (!ok) return false;
    if (act === 'buy') Sound.cork(); else if (act === 'sell') Sound.plink(880, 0.18); else Sound.win();
    shell.buzz(8);
    if (!(tip && tip.kind === x)) tip = null; else if (act === 'improve') tip = null;
    refresh();
    drawMarket();
    save();
    if (L.done(land, state)) { finish(); return false; }
    return true;
  }
  // Holding a button down goes on buying or selling.
  let repeat = 0;
  $('market-place').addEventListener('pointerdown', (e) => {
    const b = e.target.closest('.trade button');
    if (!b || b.disabled || !e.isPrimary) return;
    const what = b.dataset.do;
    clearTimeout(repeat);
    const more = () => { if (trade(what)) repeat = setTimeout(more, 110); };
    repeat = setTimeout(more, 420);
  });
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, () => clearTimeout(repeat));
  $('market-place').addEventListener('close', () => { clearTimeout(repeat); if (!over) tell(); wake(); });
  $('market-place').addEventListener('click', (e) => { const b = e.target.closest('[data-do]'); if (b && !b.disabled) trade(b.dataset.do); });
  $('tab-goods').addEventListener('click', () => { shop = false; Sound.tick(); drawMarket(); });
  $('tab-shop').addEventListener('click', () => { shop = true; Sound.tick(); drawMarket(); });
  $('market').addEventListener('click', openMarket);

  function finish() {
    over = true;
    const mine = state;
    clearTimeout(repeat);
    refresh();
    setTimeout(() => {
      if (state !== mine) return;
      $('market-place').close();
      Sound.win();
      shell.buzz([20, 40, 60]);
      shell.save({ level: land.level + 1 });
      shell.finish(land.target, { note: helped ? `${helped} ${helped === 1 ? 'tip' : 'tips'}` : '', say: `${state.lost ? `They got you ${state.lost === 1 ? 'once' : `${state.lost} times`} on the way.` : 'Nobody ever got you!'} The robot merchant needed ${land.target} ${land.target === 1 ? 'day' : 'days'}.` });
    }, 700);
  }

  /* ---------- Tips ---------- */

  function hint() {
    if (over) return;
    const open = $('market-place').open;
    if (tip) {
      const a = tip;
      tip = null;
      helped++;
      if (a.act === 'buy') state.goal = a.to;
      if (a.act === 'sell' || a.act === 'buy') { for (let i = 0; i < a.n && !over; i++) if (!trade(`${a.act}-${a.kind}`)) break; return; }
      if (a.act === 'improve') { trade(`improve-${a.thing}`); return; }
      if (open) $('market-place').close();
      travel(a.to);
      auto = true;
      return;
    }
    const a = L.advise(land, state);
    const town = a.to >= 0 ? land.names[land.towns.indexOf(a.to)] : '';
    tip = { ...a, text: { sell: () => `Tip: sell your ${nameOf(a.kind)} here.`, buy: () => `Tip: buy ${a.n} ${nameOf(a.kind)} and take it to ${town}.`, improve: () => `Tip: get this: ${L.SHOP[a.thing].name.toLowerCase()}.`, go: () => `Tip: go to ${town}, round the foxes.` }[a.act]() + ' Press again to do it.' };
    if (here() >= 0) { shop = a.act === 'improve'; drawMarket(); if (!open) $('market-place').showModal(); const row = document.querySelector('#market-place .row.hint'); if (row) row.scrollIntoView({ block: 'nearest' }); } else tell(tip.text, 6);
  }
  $('hint').addEventListener('click', hint);
  $('tip').addEventListener('click', hint);
  $('throw').addEventListener('click', () => hurl());
  $('restart').addEventListener('click', () => { Sound.drop(); start(land.level, { level: land.level }); });

  /* ---------- Steering: tap a place, or lead the cart with the finger ---------- */

  /** The open tile nearest to a point, towns a little sooner. */
  function tileNear(x, y) {
    const c = map.tileAt(x, y);
    const best = { c: -1, d: 1.7 };
    for (let q = 0; q < land.land.length; q++) {
      if (!L.open(land.land, q) || c < 0) continue;
      const [[a, b], [u, v]] = [L.xy(q), map.point(x, y)];
      const d = Math.hypot(a - u, b - v) - (land.towns.includes(q) ? 0.55 : 0);
      if (d < best.d) { best.c = q; best.d = d; }
    }
    return best.c;
  }
  function press() { const c = tileNear(held.x, held.y); if (c >= 0 && c !== goal && c !== state.me.c) travel(c); }
  const inMap = (e) => { const r = $('map').getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  $('map').addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || over || shell.dialogOpen()) return;
    const [x, y] = inMap(e);
    const [u, v] = map.point(x, y);
    auto = false;
    const k = state.foxes.findIndex((f) => f.state !== 'dizzy' && !L.hidden(land, f) && Math.hypot(L.spot(f)[0] - u, L.spot(f)[1] - v) < 0.7 && L.apart(f, state.me) <= L.reach(state));
    if (k >= 0 && !state.ready) { hurl(k); return; }
    const c = tileNear(x, y);
    if (c === state.me.c && here() >= 0) { openMarket(); return; }
    held = { id: e.pointerId, x, y };
    press();
  });
  window.addEventListener('pointermove', (e) => { if (held && e.pointerId === held.id) [held.x, held.y] = inMap(e); });
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, (e) => { if (held && e.pointerId === held.id) held = null; });
  $('map').addEventListener('click', (e) => { const b = e.target.closest('.town'); if (b && !e.detail) { const c = land.towns[+b.dataset.town]; if (c === state.me.c && here() >= 0) openMarket(); else travel(c); } });
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen()) return;
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (way) {
      e.preventDefault();
      auto = false;
      const [dx, dy] = map.wide ? [-way[1], way[0]] : way;
      // As far as it goes that way.
      let c = L.nearest(state.me);
      for (;;) { const [x, y] = [L.xy(c)[0] + dx, L.xy(c)[1] + dy]; const n = y * L.COLS + x; if (x < 0 || y < 0 || x >= L.COLS || y >= L.ROWS || !L.open(land.land, n)) break; c = n; if (land.towns.includes(c)) break; }
      if (c !== state.me.c) travel(c);
    } else if (/^[1-4]$/.test(e.key) && land.towns[e.key - 1] >= 0) travel(land.towns[e.key - 1]); else if (e.key === ' ' && document.activeElement.tagName !== 'BUTTON') { e.preventDefault(); hurl(); } else if (e.key === 'm') openMarket(); else if (e.key === 'h') hint();
  });
  document.addEventListener('visibilitychange', wake);
  for (const d of document.querySelectorAll('dialog')) d.addEventListener('close', wake);

  function layout() {
    const s = $('stage').getBoundingClientRect();
    const c = $('counts').getBoundingClientRect();
    const beside = c.left > s.left + 40;
    if (map.layout({ width: beside ? s.width - c.width - 8 : s.width, height: beside ? s.height : s.height - c.height - 8 }) && state) map.draw(state, goal);
  }
  new ResizeObserver(layout).observe($('stage'));
  const { saved } = shell;
  shell.applySettings();
  start(saved ? saved.level : 1, saved);
  window.Game = { load: (n, s, stop = false) => { still = stop; start(n, { state: s }); }, state: () => state, land: () => land, travel, openMarket, auto: () => { auto = true; } };
})();
