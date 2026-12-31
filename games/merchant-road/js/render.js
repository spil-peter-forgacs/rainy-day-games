/* The map as one SVG: land, roads and towns are drawn once, everybody who moves is a group that slides from tile to tile. */
(function (root) {
  'use strict';

  const L = root.Logic;
  const S = root.Scenery;
  const { P, C, E, R } = S;
  const line = (d, color, width) => S.L(d, color, width);
  const INK = '#12323b';
  const ROOFS = ['#d6405f', '#3f7fc4', '#e39a1f', '#7a55c7'];

  /* ---------- Things: they stand on 0,0 and are about 100 high ---------- */

  const GOODS = {
    bread: () => P('M-46-12Q-58-50-20-56H20Q58-50 46-12 42 0 30 0H-30Q-42 0-46-12z', '#d99a4e') + P('M-40-26Q-44-48-18-50H18Q44-48 40-26 0-40-40-26z', '#efbf7a') + line('M-20-44l10 16M0-46l10 16M18-44l10 14', '#b8772f', 4),
    honey: () => P('M-30-54h60q10 14 10 28 0 26-22 26h-36q-22 0-22-26 0-14 10-28z', '#f5a30a') + R(-34, -66, 68, 14, '#c98b45', 5) + R(-22, -36, 44, 20, '#fff4dc', 4) + C(0, -26, 7, '#ffc928') + line('M20-66q8-16 16-22', '#a3703c', 6),
    wool: () => C(0, -36, 36, '#e8729a') + line('M-30-52Q0-30 30-54M-36-36Q0-10 36-38M-26-14Q0-4 26-14M-14-68Q-30-40-12-4M12-70Q34-40 14-4', '#c24f79', 4) + line('M24-8q20 10 34 2', '#e8729a', 5),
    lantern: () => S.thing('lantern'),
    cheese: () => P('M-48-10L-48-34 34-62Q50-48 48-34V-10z', '#ffd24d') + P('M-48-34L34-62Q50-48 48-34z', '#ffe48f') + C(-22, -20, 7, '#e0a81e') + C(10, -26, 5, '#e0a81e') + C(28, -18, 7, '#e0a81e') + line('M-26-52q-8-10 0-18t0-18M-4-60q-8-10 0-18t0-16', '#8fbf4d', 5),
    fireworks: () => line('M-22 0L-8-48M18 0L8-44', '#a3703c', 5) + P('M-22-44h28v-34L-8-98-22-78z', '#e23b3f') + P('M-22-78L-8-98 6-78z', '#ffd034') + R(-22, -64, 28, 8, '#fff', 1) + P('M2-40h22v-26L13-82 2-66z', '#3f7fc4') + P('M2-66L13-82 24-66z', '#ffd034') + line('M38-90v-14M31-97h14M-44-60v-12M-50-66h12', '#ffb03a', 4),
    potion: () => P('M-12-70h24v22Q38-36 38-16 36 0 18 0h-36Q-36 0-38-16-38-36-12-48z', '#d9ecf5') + P('M-33-26H33Q40 0 18 0h-36Q-40 0-33-26z', '#a35cec') + C(-10, -14, 5, '#d5b0ff') + C(12, -20, 4, '#d5b0ff') + R(-15, -84, 30, 16, '#a3703c', 4) + S.shine('M-20-34q4-8 10-10', 4),
    egg: () => P('M0-88Q38-60 36-32 32 0 0 0T-36-32Q-38-60 0-88z', '#5fbf8a') + [[-14, -52, 8], [12, -62, 6], [16, -30, 10], [-16, -22, 7], [0, -8, 5]].map(([x, y, r]) => C(x, y, r, '#2f8a5b')).join('') + S.shine('M-20-60q4-10 10-14', 4),
  };
  const PARTS = {
    cart: () => R(-46, -40, 92, 20, '#c98f52', 5) + P('M-40-40Q-42-86 0-86T40-40z', '#fff4dc') + line('M-20-42Q-22-80-8-85M20-42Q22-80 8-85', '#e0cfa8', 4) + C(-26, -14, 14, '#6b4326') + C(-26, -14, 5, '#e6c08a') + C(26, -14, 14, '#6b4326') + C(26, -14, 5, '#e6c08a'),
    horse: () => pony('#b5793f', '#6b4326'),
    arms: () => line('M-30 0L24-78', '#a3703c', 9) + P('M14-96l22 10-6 22-18-12z', '#9aa9b2') + line('M30 0L-22-70', '#8a5a33', 9) + P('M-34-88q22-6 26 16l-16 10q-14-8-10-26z', '#c3ced4'),
    floor: () => R(-48, -26, 96, 22, '#a3703c', 4) + R(-40, -20, 80, 11, '#3b2415', 2) + P('M-48-30L-30-58H60L48-30z', '#c98f52') + C(-14, -14, 6, '#5fbf8a') + C(6, -14, 6, '#a35cec') + line('M-8-44h22', '#8a5a33', 5),
  };
  function pony(coat, mane) {
    return line('M-22-22V-2M-10-20V-2M16-20V-2M26-22V-2', coat, 7) + E(2, -32, 32, 17, coat) + P('M18-40L34-72Q42-82 50-74L62-58Q64-48 54-48L46-50 34-28z', coat) + P('M34-74l2-12 8 9z', coat) + line('M18-46Q22-64 34-78', mane, 8) + line('M-29-38Q-42-32-38-12', mane, 7) + C(47, -65, 2.6, INK) + line('M42-50L52-72M46-56H20', '#d6405f', 3);
  }
  /** The merchant's cart with one or two ponies; it looks to the right. */
  function coach(own) {
    const k = 0.72 + own.cart * 0.07;
    const cover = ['#fff4dc', '#ffe0a3', '#ffc9b0', '#cfe5ff', '#e8d4ff'][own.cart];
    const second = own.horse > 1 ? `<g transform="translate(46 -7) scale(.6)">${pony('#d9b98c', '#8a5a33')}</g>` : '';
    return `<g transform="translate(-4 0) scale(.86)">${E(4, 0, 66, 9, 'rgba(18,50,59,.2)')}${second}<g transform="translate(40 0) scale(.62)">${pony(own.horse > 2 ? '#f5efe2' : '#b5793f', own.horse > 2 ? '#c9b48c' : '#6b4326')}</g><g transform="translate(-24 0) scale(${k})">${R(-38, -40, 76, 22, '#c98f52', 5)}${P('M-34-40Q-36-80 0-80T34-40z', cover)}${line('M-14-42Q-16-74-5-79M14-42Q16-74 5-79', 'rgba(107,67,38,.3)', 3)}${C(-20, -12, 12, '#6b4326')}${C(-20, -12, 4, '#e6c08a')}${C(20, -12, 12, '#6b4326')}${C(20, -12, 4, '#e6c08a')}</g><g transform="translate(12 -30) scale(.36)">${S.thing('mole')}${P('M-34-70h68l-12-10v-22h-44v22z', '#3f7fc4')}</g></g>`;
  }
  const fox = (hat = '#3b4a57') => E(0, 0, 24, 6, 'rgba(18,50,59,.22)') + P('M-20-2Q-24-44 0-46T20-2z', '#5a4a6b') + P('M12-14Q34-14 32-38 22-34 10-26z', '#f28c38') + P('M-24-58l-4-26 18 12h20l18-12-4 26Q18-36 0-34T-24-58z', '#f28c38') + P('M-18-52Q-8-50 0-36 8-50 18-52 14-34 0-32T-18-52z', '#fff4e6') + P('M-25-66Q0-56 25-66L22-52Q12-48 4-55H-4Q-12-48-22-52z', '#2a2f38') + C(-11, -57, 3.4, '#fff') + C(11, -57, 3.4, '#fff') + C(-10, -57, 1.7, INK) + C(12, -57, 1.7, INK) + C(0, -40, 3.4, INK) + P('M-22-72Q0-96 22-72z', hat);
  function robbers(strong) {
    const n = strong < 2.4 ? 1 : strong < 4.2 ? 2 : 3;
    const at = [[[0, 0]], [[-20, -4], [18, 0]], [[-26, -4], [26, -4], [0, 2]]][n - 1];
    return at.map(([x, y], i) => `<g transform="translate(${x} ${y}) scale(${n === 1 ? 0.95 : 0.8})">${fox(['#3b4a57', '#7a2f3f', '#2f5b46'][i])}</g>`).join('');
  }
  const goose = () => E(0, 0, 24, 6, 'rgba(18,50,59,.22)') + line('M-6-8V-1M6-8V-1', '#f07f23', 5) + E(-2, -22, 23, 16, '#fff') + P('M-26-26l-14-10 2 18z', '#fff') + R(-20, -30, 28, 14, '#2f6fb5', 6) + line('M12-26Q20-40 14-56', '#fff', 13) + C(15, -60, 10, '#fff') + P('M22-64l16 5-16 5z', '#f07f23') + C(17, -62, 2, INK) + R(4, -92, 22, 26, '#c22f45', 4) + R(4, -72, 22, 5, '#ffd034', 1) + line('M-16-2L-16-84', '#8a5a33', 4) + P('M-21-82h10l-5-18z', '#c3ced4');
  const soldiers = () => `<g transform="translate(-19 -3) scale(.78)">${goose()}</g><g transform="translate(19 1) scale(.78)">${goose()}</g>`;

  const THINGS = { ...GOODS, ...PARTS };
  /** A small picture for the market. */
  const icon = (name) => `<svg viewBox="-60 -106 120 116" aria-hidden="true">${THINGS[name]()}</svg>`;

  /* ---------- The land ---------- */

  function createMap(el) {
    let g = null;
    let wide = false;
    let unit = 40;
    const at = (c) => { const [x, y] = L.xy(c); return wide ? [y, L.COLS - 1 - x] : [x, y]; };
    const mid = (c) => at(c).map((v) => v * 100 + 50);
    const noise = (c, k) => { const v = Math.sin(c * 78.233 * k + g.level * 12.9898) * 43758.5453; return v - Math.floor(v); };

    function blobs(kind, r, color) {
      const list = g.land.map((k, c) => c).filter((c) => g.land[c] === kind);
      return list.map((c) => { const [x, y] = mid(c); return C(x, y, r, color) + L.sides(c).filter((n) => n > c && g.land[n] === kind).map((n) => { const [u, v] = mid(n); return line(`M${x} ${y}L${u} ${v}`, color, r * 1.75); }).join('') + ([c + 1, c + L.COLS, c + L.COLS + 1].every((n) => list.includes(n)) && c % L.COLS < L.COLS - 1 ? C(...mid(c).map((v, i) => (v + mid(c + L.COLS + 1)[i]) / 2), 30, color) : ''); }).join('');
    }
    const tree = (x, y, k, tone) => `<g transform="translate(${x.toFixed(0)} ${y.toFixed(0)}) scale(${k.toFixed(2)})">${E(0, 0, 20, 6, 'rgba(18,50,59,.18)')}${R(-4, -14, 8, 14, '#7b5330', 2)}${tone > 0.45 ? P('M0-74L24-34H14L30-10H-30L-14-34H-24z', tone > 0.72 ? '#2f7a4d' : '#3a8a55') : C(0, -36, 24, '#4f9f4d') + C(-9, -44, 12, '#68b360')}</g>`;
    const peak = (x, y, k) => `<g transform="translate(${x.toFixed(0)} ${y.toFixed(0)}) scale(${k.toFixed(2)})">${P('M-44 0L-8-72Q0-80 8-72L46 0z', '#8f9ea6')}${P('M4-76Q8-72 46 0H12L-2-40z', '#77868f')}${P('M-8-72Q0-80 8-72L20-48 8-54 0-44-10-54-20-48z', '#fff')}</g>`;
    function houses(t) {
      const color = ROOFS[t];
      const house = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})">${R(-20, -28, 40, 28, '#fff4dc', 2)}${P('M-27-26L0-54 27-26z', color)}${R(-6, -16, 12, 16, '#8a5a33', 2)}${R(9, -21, 8, 8, '#7fb7d1', 1)}</g>`;
      return E(0, 14, 62, 20, 'rgba(120,95,50,.35)') + house(-28, 2, 0.95) + house(30, 4, 0.85) + `<g transform="translate(2 -14)">${R(-11, -52, 22, 52, '#f3e3c2', 2)}${P('M-16-50L0-80 16-50z', color)}${line('M0-78V-94', INK, 2.5)}${P('M0-94h20l-6 6 6 6H0z', '#ffd034')}${C(0, -38, 5, INK)}</g>` + house(-2, 18, 1.05);
    }
    function land() {
      const back = [];
      const front = [];
      g.land.forEach((kind, c) => {
        const [x, y] = mid(c);
        const town = g.towns.includes(c);
        if (town) { front.push([y + 20, `<g transform="translate(${x} ${y + 14})">${houses(g.towns.indexOf(c))}</g>`]); return; }
        const near = g.road[c];
        if (kind === L.FOREST) for (let i = 0; i < (near ? 2 : 4); i++) { const [a, b] = near ? [i ? 40 : -40, i ? 6 : 24] : [(i % 2 ? 24 : -24) + noise(c, i + 1) * 18 - 9, (i < 2 ? -8 : 34) + noise(c, i + 5) * 12]; front.push([y + b, tree(x + a, y + b, near ? 0.62 : 0.82 + noise(c, i + 9) * 0.25, noise(c, i + 13))]); }
        if (kind === L.ROCK) { if (near) front.push([y + 6, peak(x - 38, y + 4, 0.42) + peak(x + 40, y + 24, 0.4)]); else { front.push([y + 26, peak(x - 14 + noise(c, 1) * 10, y + 24, 0.95 + noise(c, 2) * 0.2)]); front.push([y + 38, peak(x + 24, y + 38, 0.62)]); } }
        if (kind === L.LAKE && noise(c, 3) < 0.6) back.push(line(`M${x - 22} ${y - 6}q8-8 16 0t16 0M${x - 4} ${y + 18}q7-7 14 0t14 0`, 'rgba(255,255,255,.6)', 4));
        if (kind === L.MEADOW && !near) { if (noise(c, 4) < 0.4) back.push(S.flowerHead(x + noise(c, 5) * 50 - 25, y + noise(c, 6) * 50 - 25, 8, ['#fff', '#ffd6e6', '#fff0a8'][c % 3])); back.push(line(`M${x + noise(c, 7) * 50 - 25} ${y + 26}l-4-14M${x + noise(c, 7) * 50 - 19} ${y + 26}l5-13`, 'var(--grass)', 5)); }
      });
      const paths = [];
      g.road.forEach((r, c) => { if (!r) return; const [x, y] = mid(c); for (const n of L.sides(c)) if (n > c && g.road[n]) { const [u, v] = mid(n); paths.push(`M${x} ${y}L${u} ${v}`); } });
      front.sort((a, b) => a[0] - b[0]);
      return `<g>${blobs(L.FOREST, 58, 'var(--wood)')}${blobs(L.ROCK, 56, 'var(--stone)')}${blobs(L.LAKE, 57, 'var(--shore)')}${blobs(L.LAKE, 48, 'var(--lake)')}${line(paths.join(''), 'var(--edge)', 34)}${line(paths.join(''), 'var(--road)', 25)}${back.join('')}${front.map((f) => f[1]).join('')}</g>`;
    }

    function set(next) { g = next; build(); }
    function build() {
      const [w, h] = wide ? [L.ROWS, L.COLS] : [L.COLS, L.ROWS];
      el.innerHTML = `<svg viewBox="0 0 ${w * 100} ${h * 100}" aria-hidden="true">${land()}<g id="trail"></g><g id="signs"></g><g id="folk"></g></svg>${g.towns.map((c, t) => { const [x, y] = mid(c); return `<button type="button" class="town" data-town="${t}" style="left:${x / w}%;top:${(y + 52) / h}%"><span>${g.names[t]}</span></button>`; }).join('')}`;
      el.style.width = `${w * unit}px`;
      el.style.height = `${h * unit}px`;
      folk.clear();
    }
    function layout(area) {
      const [up, side] = [Math.min(area.width / L.COLS, area.height / L.ROWS), Math.min(area.width / L.ROWS, area.height / L.COLS)];
      const turned = side > up * 1.05;
      const u = Math.floor(Math.min(Math.max(up, side), 84) * 10) / 10;
      if (u === unit && turned === wide) return false;
      [unit, wide] = [u, turned];
      if (g) build();
      return true;
    }
    function tileAt(px, py) { const [a, b] = [Math.floor(px / unit), Math.floor(py / unit)]; const [x, y] = wide ? [L.COLS - 1 - b, a] : [a, b]; return x < 0 || y < 0 || x >= L.COLS || y >= L.ROWS ? -1 : y * L.COLS + x; }

    /* ---------- Who moves ---------- */

    const folk = new Map();
    /** Puts a figure on a tile; it slides there in `ms`. */
    function person(key, c, inner, { ms = 0, left = null, show = true, side = 0 } = {}) {
      let f = folk.get(key);
      const [x, y] = mid(c);
      if (!f) {
        if (!show) return;
        const box = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        box.innerHTML = '<g class="flip"></g>';
        el.querySelector('#folk').append(box);
        f = { box, inner: '', flip: 1, fresh: true };
        folk.set(key, f);
      }
      if (f.inner !== inner) { f.box.firstChild.innerHTML = inner; f.inner = inner; }
      if (left !== null) f.flip = left ? -1 : 1;
      f.box.style.transition = f.fresh || f.hidden ? 'opacity .25s' : `transform ${ms}ms linear, opacity .25s`;
      f.box.style.transform = `translate(${x + side}px, ${y + 30}px)`;
      f.box.firstChild.style.transform = `scaleX(${f.flip})`;
      f.box.style.opacity = show ? 1 : 0;
      f.fresh = false;
      f.hidden = !show;
    }
    const goesLeft = (a, b) => { const [[x], [u]] = [at(a), at(b)]; return u === x ? null : u < x; };
    function show(s, { ms = 0, path = [], goal = -1 } = {}) {
      const pulse = s.bands.map((b, i) => [`band${i}`, b, robbers(b.strong) + (b.hunting ? `<g class="hunt">${C(0, -104, 17, '#d6336c')}${line('M0-113v11M0-96v1', '#fff', 6)}</g>` : ''), L.sees(g, s, b.c)]);
      for (const [key, b, inner, seen] of pulse) person(key, b.c, inner, { ms, show: seen, left: goesLeft(b.from, b.c), side: b.c === s.at ? 30 : 0 });
      s.soldiers.forEach((p, i) => person(`soldier${i}`, p.c, soldiers(), { ms, show: L.sees(g, s, p.c, true) || g.towns.includes(p.c), left: goesLeft(p.from, p.c), side: p.c === s.at || g.towns.includes(p.c) ? 34 : 0 }));
      person('me', s.at, coach(s.own), { ms, left: goesLeft(s.from, s.at) });
      const old = (r) => Math.min(1, (s.clock - r.at) / 45);
      el.querySelector('#signs').innerHTML = s.rumours.filter((r, i) => old(r) < 1 && !L.sees(g, s, s.bands[i].c)).map((r) => { const [x, y] = mid(r.c); return `<g transform="translate(${x} ${y + 26}) scale(.62)" opacity="${(0.85 - old(r) * 0.6).toFixed(2)}">${C(0, -40, 46, '#fff')}<g transform="translate(0 0) scale(.9)">${fox()}</g>${C(34, -76, 17, '#d6336c')}<text x="34" y="-68">?</text></g>`; }).join('')
        + s.birds.map((b) => { const [x, y] = mid(b.c); return `<g class="birds" transform="translate(${x} ${y - 24})">${line('M-26-6q8-10 13 0 5-10 13 0M4-20q7-9 12 0 5-9 12 0M-4 10q6-8 10 0 4-8 10 0', INK, 5)}</g>`; }).join('');
      el.querySelector('#trail').innerHTML = path.map((c) => { const [x, y] = mid(c); return C(x, y, c === goal ? 15 : 8, c === goal ? '#d6336c' : 'rgba(255,255,255,.95)') + (c === goal ? C(x, y, 6, '#fff') : ''); }).join('');
      el.querySelectorAll('.town').forEach((b, t) => b.classList.toggle('here', g.towns[t] === s.at));
    }
    return { set, layout, show, tileAt, get wide() { return wide; } };
  }
  const picture = (who, strong) => `<svg viewBox="-70 -112 140 122" aria-hidden="true">${who === 'robbers' ? robbers(strong) : who === 'soldiers' ? soldiers() : coach(who)}</svg>`;
  root.RoadMap = { createMap, icon, picture, THINGS, coach, robbers, soldiers };
})(window);
