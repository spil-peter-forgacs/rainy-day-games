/* Travelling, the market and meetings. The map is drawn in render.js; menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const { icon, picture } = window.RoadMap;
  const $ = (id) => document.getElementById(id);
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  let land = null;
  let state = null;
  let helped = 0;
  let goal = -1; // the tile one is on the way to
  let path = [];
  let token = 0; // a new one stops the journey
  let going = false;
  let tip = null;
  let over = false;

  const map = window.RoadMap.createMap($('map'));
  const shell = window.createShell({
    store: 'merchant-road-v1',
    unit: ['day', 'days'],
    done: 'Rich after',
    onLevel: (number) => start(number),
  });
  const save = () => shell.save({ level: land.level, state, helped });
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const here = () => L.townAt(land, state.at);
  const coins = (n) => `${n} ${n === 1 ? 'coin' : 'coins'}`;
  const nameOf = (k) => L.GOODS[k].name.toLowerCase();

  function start(number, saved) {
    token++;
    land = L.createLevel(number);
    state = saved && saved.state ? saved.state : L.newGame(land);
    helped = saved && saved.helped ? saved.helped : 0;
    goal = -1;
    path = [];
    going = false;
    tip = null;
    over = false;
    shell.enter(number);
    map.layout($('stage').getBoundingClientRect());
    map.set(land);
    layout();
    save();
    refresh();
    tell();
    if (state.meet) meet();
  }
  function refresh(ms = 0) {
    shell.setMoves(L.days(state));
    $('money').textContent = state.money;
    $('goal').textContent = `of ${land.goal}`;
    $('load').textContent = `${L.load(state)}/${L.SHOP.cart.steps[state.own.cart]}`;
    $('market').disabled = here() < 0 || going || over;
    $('rest').disabled = going || over;
    $('restart').disabled = !state.clock && !L.load(state) && !Object.values(state.own).some(Boolean);
    $('hint').disabled = over;
    map.show(state, { ms, path, goal });
  }
  function tell(text) {
    const t = here();
    shell.say(text || (over ? '' : t >= 0 ? (L.load(state) ? 'Tap a town to go there' : `Welcome to ${land.names[t]}. See the market`) : 'Tap where you want to go'));
  }

  /* ---------- On the way ---------- */

  async function travel(to) {
    if (over || state.meet || to < 0 || to === state.at) return;
    const mine = ++token;
    goal = to;
    if (land.towns.includes(to)) state.goal = to;
    going = true;
    tip = null;
    shell.say('');
    while (mine === token && state.at !== goal) {
      path = L.plan(land, state, goal);
      if (!path.length) { Sound.nope(); break; }
      const next = path[0];
      const events = L.go(land, state, next);
      path = path.slice(1);
      const ms = calm.matches ? 60 : Math.round(230 * L.takes(land, state, next));
      refresh(ms);
      if (land.land[next] === L.LAKE && !land.road[next]) Sound.plink(300, 0.12); else Sound.flip();
      await wait(ms);
      if (mine !== token) return;
      save();
      const kinds = events.map((e) => e.type);
      if (kinds.includes('meet')) { going = false; meet(); return; }
      if (kinds.includes('greet')) { Sound.toot(); shell.say('The soldiers greet you and wave you on'); }
      if (events.some((e) => e.type === 'chased' && e.seen)) shell.say('Soldiers have chased robbers away!');
      if (kinds.includes('seen') && state.at !== goal) { going = false; path = L.plan(land, state, goal); Sound.nope(); shell.buzz(30); refresh(); shell.say('Robbers! Tap where you want to go now'); return; }
      if (state.birds.length && !kinds.includes('seen')) shell.say('Birds fly up. Somebody hides there');
    }
    if (mine !== token) return;
    going = false;
    goal = -1;
    path = [];
    refresh();
    if (here() >= 0) state.goal = -1;
    tell();
    if (here() >= 0) { Sound.merge(5); openMarket(); }
  }
  function rest() {
    if (going || over || state.meet) return;
    const events = L.rest(land, state, 2);
    tip = null;
    Sound.drop();
    refresh(300);
    save();
    if (events.some((e) => e.type === 'meet')) { meet(); return; }
    tell(here() >= 0 ? 'Some hours later. The robbers were seen here' : 'You wait a little');
  }

  /* ---------- Meetings ---------- */

  const percent = (p) => `${Math.round(p * 100)}%`;
  function meet() {
    const o = L.odds(state);
    const goods = L.load(state);
    const robbers = state.meet.who === 'robbers';
    const secret = L.secrets(state);
    Sound.nope();
    shell.buzz([30, 40, 30]);
    $('who').innerHTML = picture(state.meet.who, state.meet.strong);
    $('meet-title').textContent = robbers ? 'Robbers!' : 'Soldiers of the Queen';
    const toll = L.toll(state);
    $('meet-text').textContent = robbers ? (goods ? 'They want everything in your cart.' : 'Your cart is empty, so they want your money.') : `They want to look into your cart. ${secret.map((k) => L.GOODS[k].name).join(' and ')} ${secret.length === 1 && !/s$/.test(L.GOODS[secret[0]].name) ? 'is' : 'are'} forbidden!`;
    const list = robbers ? [['run', 'Race away', 'if they catch you, all is gone', percent(o.run)], ['fight', 'Fight', `with ${L.SHOP.arms.names[state.own.arms].toLowerCase()}; if you win, their purse is yours`, percent(o.fight)], ['give', toll.goods ? 'Give them half' : 'Pay them', toll.goods ? `${toll.goods} of your ${goods} pieces` : coins(toll.coins), 'sure']]
      : [['show', 'Let them look', state.own.floor ? 'perhaps they don’t find the double floor' : `they will find it: a fine of ${coins(L.fine(state))}`, percent(o.show)], ['run', 'Race away', `if they catch you, the fine is ${coins(L.fine(state, true))}`, percent(o.run)]];
    $('choices').replaceChildren(...list.map(([choice, name, about, chance]) => { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = `<span>${name}<small>${about}</small></span><em>${chance}</em>`; b.addEventListener('click', () => decide(choice)); return b; }));
    if (!$('meet').open) $('meet').showModal();
    $('meet').focus();
  }
  function decide(choice) {
    const r = L.decide(land, state, choice);
    if (!r) return;
    save();
    refresh();
    const robbers = r.who === 'robbers';
    const lost = [r.goods ? `${r.goods} ${r.goods === 1 ? 'piece' : 'pieces'}` : '', r.coins < 0 ? coins(-r.coins) : ''].filter(Boolean).join(' and ');
    if (r.ok) { if (choice === 'give') Sound.drop(); else Sound.win(); } else Sound.drop();
    $('meet-title').textContent = choice === 'give' ? 'They let you go' : r.ok ? { run: 'Away you are!', fight: 'You have won!', show: 'They found nothing' }[choice] : robbers ? 'They got you' : 'They found it';
    $('meet-text').textContent = (choice === 'give' ? `It cost you ${lost}.` : r.ok ? { run: 'Your horses were faster.', fight: `They run into the woods and leave ${coins(r.coins)} behind.`, show: 'The double floor kept its secret.' }[choice] : lost ? `You lost ${lost}.` : 'But there was nothing to take.') + (r.gift ? ' A friendly farmer lends you some coins to start again.' : '');
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = 'Go on';
    b.addEventListener('click', () => { $('meet').close(); if (goal >= 0) travel(goal); else tell(); });
    $('choices').replaceChildren(b);
    b.focus();
  }
  $('meet').addEventListener('cancel', (e) => e.preventDefault());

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
    return land.level === 1 && !state.clock ? 'Buy what is cheap here, and sell it where it is dear. The small print says where that is.' : 'The faces on the map show where robbers were seen.';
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
      const show = { cart: (v) => `room for ${v}`, horse: (v) => (v === 1 ? 'trotting' : `${v} times as fast`), arms: (v) => item.names[item.steps.indexOf(v)], floor: (v) => (v ? `hides ${Math.round(v * 100)}% of the time` : 'nothing hidden yet') }[x];
      return `<div class="row${tip && tip.thing === x ? ' hint' : ''}">${icon(x)}<div><b>${item.name}</b><small>${show(item.steps[n])}${cost ? ` → ${show(item.steps[n + 1])}` : ''}</small></div><button type="button" data-do="improve-${x}" ${cost && cost <= state.money ? '' : 'disabled'}>${cost || 'Best'}</button></div>`;
    }).join('');
    $('roads').innerHTML = land.towns.map((c, i) => ({ c, i })).filter(({ c }) => c !== state.at).map(({ c, i }) => `<button type="button" data-do="go-${c}" class="${tip && tip.to === c ? 'hint' : ''}">${land.names[i]}<small>${(L.lasts(land, state, L.plan(land, state, c)) / L.DAY).toFixed(1)} days</small></button>`).join('');
    const again = keep && document.querySelector(`#market-place [data-do="${keep}"]:not(:disabled)`);
    if (again) again.focus({ preventScroll: true });
  }
  function trade(what) {
    const [act, x] = [what.slice(0, what.indexOf('-')), what.slice(what.indexOf('-') + 1)];
    if (act === 'go') { $('market-place').close(); travel(+x); return false; }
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
  let press = 0;
  $('market-place').addEventListener('pointerdown', (e) => {
    const b = e.target.closest('.trade button');
    if (!b || b.disabled || !e.isPrimary) return;
    const what = b.dataset.do;
    clearTimeout(press);
    const more = () => { if (trade(what)) press = setTimeout(more, 110); };
    press = setTimeout(more, 420);
  });
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, () => clearTimeout(press));
  $('market-place').addEventListener('close', () => { clearTimeout(press); if (!going && !over) tell(); });
  $('market-place').addEventListener('click', (e) => { const b = e.target.closest('[data-do]'); if (b && !b.disabled) trade(b.dataset.do); });
  $('tab-goods').addEventListener('click', () => { shop = false; Sound.tick(); drawMarket(); });
  $('tab-shop').addEventListener('click', () => { shop = true; Sound.tick(); drawMarket(); });
  $('market').addEventListener('click', openMarket);

  function finish() {
    over = true;
    const mine = state;
    clearTimeout(press);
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
    if (over || state.meet || going) return;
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
      return;
    }
    const a = L.advise(land, state);
    const town = a.to >= 0 ? land.names[land.towns.indexOf(a.to)] : '';
    tip = { ...a, text: { sell: () => `Tip: sell your ${nameOf(a.kind)} here.`, buy: () => `Tip: buy ${a.n} ${nameOf(a.kind)} and take it to ${town}.`, improve: () => `Tip: get this: ${L.SHOP[a.thing].name.toLowerCase()}.`, go: () => `Tip: go to ${town}.` }[a.act]() + ' Press again to do it.' };
    if (here() >= 0) { shop = a.act === 'improve'; drawMarket(); if (!open) $('market-place').showModal(); const row = document.querySelector('#market-place .row.hint'); if (row) row.scrollIntoView({ block: 'nearest' }); } else shell.say(tip.text);
  }
  $('hint').addEventListener('click', hint);
  $('tip').addEventListener('click', hint);
  $('rest').addEventListener('click', rest);
  $('restart').addEventListener('click', () => { Sound.drop(); start(land.level, { level: land.level }); });
  $('map').addEventListener('click', (e) => {
    const b = e.target.closest('.town');
    const r = $('map').getBoundingClientRect();
    const c = b ? land.towns[+b.dataset.town] : map.tileAt(e.clientX - r.left, e.clientY - r.top);
    if (c < 0 || over || state.meet) return;
    if (c === state.at) { if (going) { token++; going = false; goal = -1; path = []; refresh(); } if (here() >= 0) openMarket(); return; }
    travel(c);
  });
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen()) return;
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (way) {
      e.preventDefault();
      if (going) return;
      const [dx, dy] = map.wide ? [-way[1], way[0]] : way;
      const [x, y] = [L.xy(state.at)[0] + dx, L.xy(state.at)[1] + dy];
      if (x >= 0 && y >= 0 && x < L.COLS && y < L.ROWS) travel(y * L.COLS + x);
    } else if (/^[1-4]$/.test(e.key) && land.towns[e.key - 1] >= 0) travel(land.towns[e.key - 1]); else if (e.key === 'm') openMarket(); else if (e.key === 'h') hint(); else if (e.key === 'r') rest();
  });

  function layout() {
    const s = $('stage').getBoundingClientRect();
    const c = $('counts').getBoundingClientRect();
    const beside = c.left > s.left + 40;
    if (map.layout({ width: beside ? s.width - c.width - 8 : s.width, height: beside ? s.height : s.height - c.height - 8 }) && state) refresh();
  }
  new ResizeObserver(layout).observe($('stage'));
  const { saved } = shell;
  shell.applySettings();
  start(saved ? saved.level : 1, saved);
  window.Game = { load: (n, s) => start(n, { state: s }), state: () => state, land: () => land, travel, openMarket };
})();
