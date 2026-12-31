/*
 * The family at the card table: Mother Rabbit, Granddad Hedgehog, Uncle Eagle and Little Mouse, drawn from the waist up
 * and standing on 0,0. What they feel is set with data-mood on the <svg> (see family.css): idle, think, happy, sad,
 * angry, sleep, cook, read. `talk(who, about, pick)` is what they say.
 */
(function (root) {
  'use strict';

  const { P, L, C, E, R, G, INK, range, flowerHead } = root.Scenery;
  const part = (name, inner) => `<g class="${name}">${inner}</g>`;

  /** Eyes that are open, shut or laughing; the face decides with its mood. */
  const eyes = (x1, x2, y, r, { white = '#fff', ring = '', lash = false } = {}) => part('open', [x1, x2].map((x) => C(x, y, r, white, ring)).join('')
      + part('pupils', [x1, x2].map((x) => C(x, y, r * 0.6, INK) + C(x + r * 0.22, y - r * 0.24, r * 0.2, '#fff')).join(''))
      + (lash ? L(`M${x1 - r} ${y - r * 0.5}l-4-3M${x1 - r * 0.4} ${y - r}l-2-4M${x2 + r} ${y - r * 0.5}l4-3M${x2 + r * 0.4} ${y - r}l2-4`, INK, 2) : ''))
    + part('shut', [x1, x2].map((x) => L(`M${x - r} ${y}q${r} ${r * 0.9} ${r * 2} 0`, INK, 2.8)).join(''))
    + part('glad', [x1, x2].map((x) => L(`M${x - r} ${y + 2}q${r} ${-r * 1.3} ${r * 2} 0`, INK, 3)).join(''));
  /** Four mouths in one place. */
  const mouths = (x, y, w, tongue = '#e2627a') => part('calm', L(`M${x - w} ${y}q${w} ${w * 0.5} ${w * 2} 0`, INK, 2.6))
    + part('smile', P(`M${x - w * 1.2} ${y - 1}q${w * 1.2} ${w * 2.4} ${w * 2.4} 0z`, '#7a2436') + E(x, y + w * 0.75, w * 0.55, w * 0.32, tongue))
    + part('frown', L(`M${x - w} ${y + w * 0.6}q${w} ${-w * 0.9} ${w * 2} 0`, INK, 2.6)) + part('oh', E(x, y + 2, w * 0.42, w * 0.6, '#7a2436'));
  const brows = (x1, x2, y, w, color) => part('brows', L(`M${x1 - w} ${y}q${w} -4 ${w * 2} 0M${x2 - w} ${y}q${w} -4 ${w * 2} 0`, color, 4));

  const BODY = {
    rabbit: () => part('body', P('M-44 0Q-46-52-20-60H20Q46-52 44 0z', '#5f8fc4') + P('M-26 0Q-30-40-15-58h30Q30-40 26 0z', '#fff6ea')
        + range(6).map((i) => C(-14 + (i % 3) * 14, -34 + Math.floor(i / 3) * 18, 2.6, '#e2627a')).join('') + L('M-15-58Q-19-64-20-68M15-58Q19-64 20-68', '#fff6ea', 5))
      + part('head', part('ears', P('M-17-104Q-36-150-22-166-6-164-5-108z', '#c9a27c') + P('M-17-112Q-28-146-21-157-11-150-10-112z', '#f3c3bd') + part('flop', P('M7-108Q8-160 24-164 42-156 34-138 30-128 20-104z', '#c9a27c') + P('M12-112Q14-150 24-155 33-148 26-136 22-128 17-110z', '#f3c3bd') + P('M24-164q18 4 24 26 0 12-8 12-8-10-20-24z', '#b98f68')))
        + E(0, -86, 33, 29, '#d9b48f') + E(0, -74, 21, 15, '#f7e8d6') + P('M-33-96Q-22-124 0-124T33-96Q0-112-33-96z', '#d6405f') + range(5).map((i) => C(-20 + i * 10, -108 - (i === 2 ? 4 : i % 2 ? 2 : -3), 2.2, '#fff')).join('')
        + C(-23, -76, 6, '#f0a6a0', ' opacity=".75"') + C(23, -76, 6, '#f0a6a0', ' opacity=".75"')
        + eyes(-12, 12, -88, 7, { lash: true }) + brows(-13, 13, -101, 5, '#a37a55') + P('M-5-79h10l-5 6z', '#c2506a') + mouths(0, -69, 7) + L('M-22-73l-16-4M-22-69l-16 2M22-73l16-4M22-69l16 2', '#b98f68', 1.6))
      + part('ladle', L('M34-26L56-62', '#c98b45', 5) + E(59, -66, 10, 7, '#8a9aa2', -30) + C(35, -24, 9, '#d9b48f')),

    hedgehog: () => part('spikes', P(`M-58 0${range(15).map((i) => { const a = Math.PI + (i * Math.PI) / 14; const [c, s] = [Math.cos(a), Math.sin(a)]; const [d, t] = [Math.cos(a + 0.11), Math.sin(a + 0.11)]; return `L${(c * 62).toFixed(1)} ${(s * 104 - 14).toFixed(1)}L${(d * 50).toFixed(1)} ${(t * 90 - 14).toFixed(1)}`; }).join('')}L56 0z`, '#7d6a5c') + P(`M-48 0${range(12).map((i) => { const a = Math.PI + (i * Math.PI) / 11; return `L${(Math.cos(a) * 51).toFixed(1)} ${(Math.sin(a) * 90 - 14).toFixed(1)}L${(Math.cos(a + 0.14) * 42).toFixed(1)} ${(Math.sin(a + 0.14) * 78 - 14).toFixed(1)}`; }).join('')}L46 0z`, '#a09084'))
      + part('body', P('M-40 0Q-42-44-18-52H18Q42-44 40 0z', '#4c7a5a') + P('M-10-52L0-22 10-52z', '#fff6ea') + L('M0-22V0', '#3a6147', 3) + C(-6, -14, 2.5, '#e6b84a') + C(-6, -4, 2.5, '#e6b84a') + L('M-28-30h10M18-30h10', '#3a6147', 3))
      + part('head', E(0, -72, 32, 28, '#f0cfa4') + C(-25, -92, 8, '#c99e72') + C(25, -92, 8, '#c99e72') + part('cap', P('M-30-88Q-26-118 2-118 34-120 48-92 36-100 28-88 0-100-30-88z', '#3f6fb0') + L('M-29-88Q0-101 29-88', '#fff', 7) + C(49, -88, 7, '#fff'))
        + eyes(-12, 12, -76, 6.5) + `<g fill="none" stroke="#c98b2a" stroke-width="2.5"><circle cx="-12" cy="-76" r="10.5"/><circle cx="12" cy="-76" r="10.5"/><path d="M-1.500-76h3M-22.500-77l-8-3M22.500-77l8-3"/></g>`
        + brows(-13, 13, -89, 6, '#f7f3ea') + mouths(0, -54, 6) + part('tache', P('M0-62Q-14-66-26-54-14-52-6-55L0-58 6-55Q14-52 26-54 14-66 0-62z', '#f7f3ea')) + E(0, -65, 6.5, 5, INK) + C(-2, -67, 1.6, '#fff')),

    eagle: () => part('body', P('M-50 0Q-56-54-24-66H24Q56-54 50 0z', '#5a3d2b') + P('M-24 0L-14-62H14L24 0z', '#f4f1ea') + P('M-32 0Q-30-40-17-62L0-30V0zM32 0Q30-40 17-62L0-30V0z', '#7a2d3f') + C(5, -16, 2.4, '#e6b84a') + C(5, -6, 2.4, '#e6b84a')
        + L('M-46-14q6 6 2 14M-38-18q6 8 3 18M46-14q-6 6-2 14M38-18q-6 8-3 18', '#472d1e', 3))
      + part('head', P('M-30-56l8-8-14-6 8-10-12-10 12-6Q-28-134 4-134 36-132 34-96l10 8-12 8 6 10-12 4 6 10-14-2-8 8-8-7-10 7-8-9z', '#fbf8f1') + P('M-8-132q4-16 18-14-6 5-4 10 8-6 14-2-8 3-10 10z', '#fbf8f1') + L('M-26-66q4 6 10 6M26-66q-4 6-10 6M-6-60q6 5 12 0', '#d8d2c4', 2.5)
        + eyes(-13, 13, -100, 7, { white: '#ffd867' }) + brows(-14, 14, -110, 9, '#8a7f6a')
        + part('beak', part('smile', P('M-10-78q10 18 20 0z', '#7a2436')) + part('oh', P('M-9-78q9 16 18 0z', '#7a2436')) + P('M-13-90Q0-101 13-90 16-76 4-70 2-60-3-64-14-74-13-90z', '#f0a520') + P('M-13-82Q0-76 13-83q0 8-9 12-2 9-7 6-9-7-10-17z', '#d98a12') + C(-5, -88, 1.6, '#8a5a10') + C(5, -88, 1.6, '#8a5a10')))
      + part('tie', P('M0-58l-16-9v18zM0-58l16-9v18z', '#2f6f8c') + C(0, -58, 5, '#245a73')),

    mouse: () => part('tail', L('M30-6Q62-10 54-34T64-60', '#d59aa6', 5)) + part('body', P('M-32 0Q-34-36-15-44H15Q34-36 32 0z', '#e0b83c') + P('M-32 0Q-33-12-31-20H31Q33-12 32 0z', '#d9822b') + C(-10, -10, 3, '#fff') + C(10, -10, 3, '#fff'))
      + part('head', part('ears', C(-30, -92, 24, '#9aa1ad') + C(-30, -91, 16, '#f0b9c4') + C(30, -92, 24, '#9aa1ad') + C(30, -91, 16, '#f0b9c4'))
        + P('M-31-68Q-32-98 0-98T31-68Q29-42 0-38-29-42-31-68z', '#b4bac5') + E(0, -52, 16, 11, '#e4e7ec') + P('M-5-97q-4-12 4-14-2 5 2 7 2-7 8-6-6 4-6 13z', '#9aa1ad')
        + eyes(-12, 12, -69, 8.5) + brows(-13, 13, -83, 5, '#7f8693') + mouths(0, -47, 7) + part('teeth', R(-4, -47, 8, 6, '#fff', 1.5)) + C(0, -55, 5, '#e2627a') + C(-1.5, -57, 1.4, '#fff') + C(-23, -56, 5, '#f0a6b0', ' opacity=".8"') + C(23, -56, 5, '#f0a6b0', ' opacity=".8"') + L('M-15-52l-20-4M-15-49l-20 4M15-52l20-4M15-49l20 4', '#8a909b', 1.6))
      + part('scarf', P('M-22-44Q0-32 22-44l4 9Q0-20-26-35z', '#d6336c') + P('M8-34l14-3 6 26-12 4z', '#d6336c') + L('M-13-38l-2 9M-3-36v9M8-37l1 9M13-24l12-4M15-15l11-3', '#fff', 3)),
  };
  /** Backs of the cards somebody holds, as a fan. */
  function fan(count) {
    const step = Math.min(13, 56 / Math.max(1, count - 1));
    return part('fan', range(count).map((i) => `<g transform="translate(0 6) rotate(${((i - (count - 1) / 2) * step).toFixed(1)})"><rect x="-9.500" y="-41" width="19" height="29" rx="3" fill="#fffdf8" stroke="rgba(18,50,59,.35)" stroke-width="1"/><rect x="-7" y="-38.500" width="14" height="24" rx="2" fill="#2b6f8f"/><path d="M0-35l4 8.500-4 8.500-4-8.500z" fill="#7fb7d1"/></g>`).join(''));
  }
  const paws = { rabbit: '#d9b48f', hedgehog: '#f0cfa4', eagle: '#5a3d2b', mouse: '#b4bac5' };
  const zzz = part('zzz', '<text x="30" y="-104">z</text><text x="42" y="-120">Z</text><text x="56" y="-140">Z</text>');
  const picture = (who) => `<svg viewBox="0 0 144 174" class="person ${who}" data-mood="idle" aria-hidden="true"><g transform="translate(72 172)">${BODY[who]()}<g class="cards"></g>${part('paws', E(-15, -4, 11, 8, paws[who]) + E(15, -4, 11, 8, paws[who]))}${zzz}</g></svg>`;

  /* ---------- What they say ---------- */

  const NAMES = { rabbit: 'Mother Rabbit', hedgehog: 'Granddad Hedgehog', eagle: 'Uncle Eagle', mouse: 'Little Mouse' };
  const SHORT = { rabbit: 'Mother', hedgehog: 'Granddad', eagle: 'Uncle', mouse: 'Mouse' };
  const WORDS = {
    rabbit: {
      come: ['My turn already?', 'Coming, coming!', 'Just let me stir…', 'One moment, the soup!', 'What is trump again?', 'Sorry, the dumplings!'],
      go: ['Back to my pot!', 'It smells so good', 'Don’t look at my cards!', 'Five more minutes', 'More salt, I think'],
      take: ['Oh! Is that mine?', 'Did I win that?', 'Look, I took one!', 'How lovely!'],
      lose: ['Oh well, soup is ready soon', 'Never mind, dear', 'Was that a good card?', 'Oh, I meant the other one'],
      partner: ['Surprise! We belong together', 'It was me, dear!', 'I had it all the time'],
      win: ['We won? Dumplings for all!', 'I must cook during cards more often'], bad: ['Anyway, who wants soup?', 'I only looked at the oven'],
      brave: ['Kontra! Is that the word?', 'I feel lucky today'], call: ['I like this one', 'This one looks nice'], tap: ['Have you washed your hands?', 'Carrot soup today', 'Are you hungry, dear?', 'Sit up straight, dear'], rest: ['I’m only cooking today'],
    },
    hedgehog: {
      come: ['Hm? What? My turn?', 'I wasn’t asleep!', 'Zzz… oh. Yes.', 'I was only resting my eyes', 'Who woke me?', 'Hrmpf. Let me see…'],
      go: ['Wake me when it’s time', 'Zzz…', 'Good night', 'Just a little nap'],
      take: ['Old, but not cold', 'I saw that in my dream', 'That’s how we did it in ’58', 'Heh. Thank you'],
      lose: ['Hrmpf', 'I let you have that one', 'My glasses are foggy'],
      partner: ['Yes, it’s me. Good night', 'You are with me, youngster', 'I knew it all along'],
      win: ['I could do that asleep. I did!', 'Experience, my dear'], bad: ['Bad cards. Good chair', 'I dreamed we had won'],
      brave: ['Kontra. Now I’m awake', 'You’ll regret waking me'], call: ['This one. It served me well', 'Hmm… that one'], tap: ['Zzz… hm? No, no', 'In my days we had thirteen suits', 'Is it spring yet?', 'Mind my slippers'], rest: ['Let me sleep today'],
    },
    eagle: {
      come: ['Let me see', 'As I expected', 'Interesting', 'I count the cards, you know'],
      go: ['Your move', 'Think well', 'Proceed'],
      take: ['Naturally', 'Precisely as planned', 'Thank you', 'I saw that from up there'],
      lose: ['A minor loss', 'Well played', 'Hm. Noted', 'That was calculated'],
      partner: ['We are together. Try to keep up', 'It is I', 'You may relax now, partner'],
      win: ['Was there any doubt?', 'A clean evening’s work'], bad: ['Remarkable. Once more', 'The cards were against me'],
      brave: ['Kontra', 'I doubt that very much'], call: ['This one will do', 'I have made my choice'], tap: ['Watch what they throw away', 'Patience wins', 'I never look at others’ cards', 'Posture, please'], rest: ['I’ll read my paper today'],
    },
    mouse: {
      come: ['Me! Me! My turn!', 'Oh, oh, I know!', 'Watch this!', 'This is so exciting!', 'Yes! Finally!'],
      go: ['Hurry, hurry!', 'Who’s next?', 'Eek, what now?', 'I can’t sit still!'],
      take: ['YES! Mine!', 'Wheee!', 'Did you see that?!', 'Best trick EVER!'],
      lose: ['Nooo!', 'That’s so unfair!', 'My beautiful cards…', 'Grrr, next time!'],
      partner: ['It’s me! IT’S ME!', 'Surprise! We’re a team!', 'I nearly told you!'],
      win: ['We won, we won, WE WON!', 'I’m the champion! Cheese!'], bad: ['Again! Again! Please!', 'I demand another game!'],
      brave: ['KONTRA! Ha!', 'I’m not afraid!'], call: ['This one! No, wait. Yes, this one!', 'I want THIS one!'], tap: ['Hihihi, that tickles!', 'Are you winning? Am I?', 'I’ve got the best cards! Oops', 'Can we play all night?'], rest: ['I’m just watching. It’s hard!'],
    },
  };
  let last = '';
  function talk(who, about, random = Math.random) {
    const list = WORDS[who][about].filter((t) => t !== last);
    last = list[Math.floor(random() * list.length)] || WORDS[who][about][0];
    return last;
  }

  /* ---------- The room ---------- */

  const stove = () => `<svg viewBox="-60 -150 120 152" class="stove" aria-hidden="true">${R(-46, -62, 92, 62, '#e8ded0', 6) + R(-50, -68, 100, 9, '#8a8f94', 3) + R(-34, -46, 68, 36, '#4a4f55', 5) + R(-28, -40, 56, 24, '#ffb347', 3) + P('M-20-16q-4-12 4-20 0 6 4 8 2-10 8-14 0 8 6 12 2-4 2-8 10 10 6 22z', '#ff7a2e') + L('M-26-52h52', '#8a8f94', 3)
    + part('pot', R(-26, -96, 52, 28, '#c8443a', 6) + R(-32, -92, 64, 6, '#a3332b', 3) + part('lid', E(0, -97, 28, 6, '#d9584d') + C(0, -104, 4, '#f0c14b')))
    + part('steam', L('M-12-112q-8-8 0-15t0-14', '#fff', 5) + L('M10-112q8-8 0-15t0-14', '#fff', 5))}</svg>`;
  const chair = () => `<svg viewBox="-70 -150 140 152" class="chair" aria-hidden="true">${P('M-54 0V-104Q-54-146 0-146T54-104V0z', '#9c4f5c') + P('M-42 0V-100Q-42-134 0-134T42-100V0z', '#b8636f') + [[-20, -104], [20, -104], [0, -84], [-20, -62], [20, -62]].map(([x, y]) => C(x, y, 3, '#8a4350')).join('') + R(-68, -46, 26, 46, '#8a4350', 11) + R(42, -46, 26, 46, '#8a4350', 11)}</svg>`;
  /** The window is as wet as the day. */
  const view = () => `<svg viewBox="0 0 120 92" class="window" aria-hidden="true"><defs><clipPath id="pane"><rect x="8" y="8" width="104" height="74" rx="4"/></clipPath></defs>${R(0, 0, 120, 92, '#8a5a33', 8) + R(8, 8, 104, 74, '#7fa6b8', 4)}<g clip-path="url(#pane)">${E(30, 90, 50, 26, '#5d8a5c') + E(92, 94, 46, 32, '#4c7a50') + R(83, 44, 6, 26, '#6b4a34') + C(86, 38, 15, '#3f7048') + part('rain', range(16).map((i) => L(`M${(i * 37) % 118} ${(i * 53) % 92 - 92}l-3 12M${(i * 37) % 118} ${(i * 53) % 92}l-3 12`, '#dcebf2', 1.6)).join(''))}</g>${R(57, 8, 6, 74, '#8a5a33') + R(8, 42, 104, 5, '#8a5a33') + P('M-6 4H34Q28 50-2 66zM126 4H86Q92 50 122 66z', '#e6a94a') + L('M-8 3H128', '#6b4326', 6)}</svg>`;
  const paper = () => `<svg viewBox="-34 -44 68 46" class="paper" aria-hidden="true">${P('M-32-40L0-36 32-40V0L0 4-32 0z', '#f4f1ea') + L('M0-36V4', '#c9c3b4', 2) + L('M-27-33l21 2.500M6-30.500l21-2.500', '#4a4f55', 4) + L('M-27-24l21 2M-27-17l21 2M-27-10l21 2M6-22l21-2M6-15l21-2M6-8l21-2', '#a8a294', 2)}</svg>`;

  root.Family = { picture, fan, talk, NAMES, SHORT, WORDS, stove, chair, view, paper, ORDER: ['rabbit', 'eagle', 'mouse', 'hedgehog'] };
})(window);
