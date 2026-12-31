/*
 * Faces of playing cards: `Deck.leaf(suit, rank)` for the deck with acorns, leaves, bells and hearts, `Deck.french(suit,
 * rank)` for spades, hearts, clubs and diamonds, and `Deck.tarokk(n)` for the trumps of Tarokk. All give the inside of a card.
 */
(function (root) {
  'use strict';

  const { P, L, C, E, range } = root.Scenery;
  const pic = (box, inner, cls) => `<svg viewBox="${box}" class="${cls}" aria-hidden="true">${inner}</svg>`;

  /* ---------- Acorns, leaves, bells and hearts ---------- */

  const SIGNS = [
    P('M12 23Q4.500 18 5 10h14Q19.500 18 12 23z', '#c98b45') + P('M3.500 11Q4 4.500 12 4.500T20.500 11q-8.500 2.500-17 0z', '#5d7a35') + L('M12 4.500q0-2 1.500-3.500', '#5d7a35', 2) + L('M8.500 14q0 3 1.500 5', '#f0c48a', 1.500),
    P('M12 22Q1.500 17 4.500 8 8 5 12 1.500 16 5 19.500 8 22.500 17 12 22z', '#4c9a3f') + L('M12 23.500V7M12 18l-4.500-4M12 18l4.500-4M12 13L9 10M12 13l3-3', '#2e6b2a', 1.300),
    C(12, 12.5, 10, '#e6a817') + L('M2.500 11.500h19M2.500 14.500h19', '#b5790d', 1.400) + C(12, 18, 1.8, '#7a5410') + L('M12 18v4', '#7a5410', 1.300) + P('M9.500 3.500L12 .5l2.500 3z', '#d6336c') + L('M6 8q2-3 5-3', '#ffe08a', 1.600),
    P('M12 22Q1 14.500 2.500 7.500 4.500 1.500 12 6.500 19.500 1.500 21.500 7.500 23 14.500 12 22z', '#d6336c') + L('M5.500 8q.5-2.500 2.800-2.500', '#ff9dbb', 1.600),
  ];
  const LEAF = ['A', '10', 'K', 'O', 'U', '9', '8', '7'];
  const LEAF_NAMES = ['ace', 'ten', 'king', 'over', 'under', 'nine', 'eight', 'seven'];
  const SUITS = ['acorns', 'leaves', 'bells', 'hearts'];
  const INKS = ['#7a4a1c', '#2e6b2a', '#8f5f06', '#b8265a'];
  const SEASON = ['candle', 'mushroom', 'cherry', 'butterfly']; // winter, autumn, summer, spring stand on the aces
  const COURT = { K: 'owl', O: 'cat', U: 'frog' };
  const sign = (suit, cls = 'sign') => pic('0 0 24 24', SIGNS[suit], cls);
  const stand = (name) => pic('-68 -112 136 116', root.Scenery.thing(name), 'court');
  /** Small signs in rows, as on real cards. */
  const SPOTS = { 7: [2, 1, 2, 2], 8: [2, 2, 2, 2], 9: [3, 3, 3], 10: [3, 2, 2, 3] };
  function spots(n, one) {
    const rows = SPOTS[n];
    const step = 92 / rows.length;
    return rows.map((k, y) => range(k).map((i) => `<g transform="translate(${50 + (i - (k - 1) / 2) * 30 - 12} ${step * (y + 0.5) - 12})">${one}</g>`).join('')).join('');
  }
  function leaf(suit, rank) {
    const name = LEAF[rank];
    const middle = COURT[name] ? stand(COURT[name]) : name === 'A' ? stand(SEASON[suit]) : pic('0 0 100 92', spots(name, SIGNS[suit]), 'spots');
    const crown = name === 'K' ? pic('0 0 24 14', P('M1 13L0 2l6 5L12 0l6 7 6-5-1 11z', '#e6a817'), 'crown') : '';
    return `<span class="face" style="color:${INKS[suit]}"><b>${name}</b><i>${sign(suit)}</i><em class="${name === '10' || name > '6' && name < 'A' ? 'many' : ''}">${crown}${middle}</em></span>`;
  }
  const leafName = (suit, rank) => `${LEAF_NAMES[rank]} of ${SUITS[suit]}`;

  /* ---------- Spades, hearts, clubs and diamonds ---------- */

  const PATHS = [
    'M12 2C9.500 6.500 3 9.500 3 14.500A4.600 4.600 0 0 0 11 17.300L9 22h6l-2-4.700A4.600 4.600 0 0 0 21 14.500C21 9.500 14.500 6.500 12 2z',
    'M12 21.500C5 16 2.500 12.500 2.500 8.500A5 5 0 0 1 12 6.300 5 5 0 0 1 21.500 8.500C21.500 12.500 19 16 12 21.500z',
    'M12 2a4.700 4.700 0 0 0-4 7.200 4.700 4.700 0 1 0 3 7.300L9 22h6l-2-5.500a4.700 4.700 0 1 0 3-7.300A4.700 4.700 0 0 0 12 2z',
    'M12 1.500L20.500 12 12 22.500 3.500 12z',
  ];
  const FRENCH = ['spades', 'hearts', 'clubs', 'diamonds'];
  const RED = '#cf2f3d';
  const BLACK = '#1d3440';
  const frenchSign = (suit, cls = 'sign') => pic('0 0 24 24', P(PATHS[suit], suit % 2 ? RED : BLACK), cls);
  const ANIMAL = { J: 'frog', Q: 'cat', K: 'owl', R: 'duck' };
  const FULL = { A: 'ace', J: 'jack', R: 'rider', Q: 'queen', K: 'king' };
  function french(suit, name) {
    const crown = name === 'K' ? pic('0 0 24 14', P('M1 13L0 2l6 5L12 0l6 7 6-5-1 11z', '#e6a817'), 'crown') : '';
    return `<span class="face" style="color:${suit % 2 ? RED : BLACK}"><b>${name}</b><i>${frenchSign(suit)}</i><em>${crown}${ANIMAL[name] ? stand(ANIMAL[name]) : frenchSign(suit, 'one')}</em></span>`;
  }
  const frenchName = (suit, name) => `${FULL[name] || name} of ${FRENCH[suit]}`;

  /* ---------- Tarokks: twenty-one numbers and the skíz ---------- */

  const ROMAN = ['I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'VIIII', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX', 'XXI', 'Skíz'];
  const THINGS = ['ladybird', 'acorn', 'leaf', 'cherry', 'apple', 'pear', 'carrot', 'pumpkin', 'basket', 'teapot', 'cup', 'lantern', 'umbrella', 'kite', 'boat', 'drum', 'guitar', 'balloon', 'cake', 'crown', 'fish', 'mole'];
  function tarokk(n) {
    const honour = n === 1 || n >= 21;
    return `<span class="face tarokk${honour ? ' honour' : ''}"><b>${ROMAN[n - 1]}</b><em>${n === 21 ? pic('-60 -60 120 120', range(12).map((i) => `<path d="M-7-32L0-56 7-32z" fill="#f0a90c" transform="rotate(${i * 30})"/>`).join('') + C(0, 0, 34, '#ffd034') + C(-11, -5, 4, '#12323b') + C(11, -5, 4, '#12323b') + L('M-12 9q12 10 24 0', '#12323b', 4) + E(-20, 6, 5, 3.5, '#f7922e') + E(20, 6, 5, 3.5, '#f7922e'), 'court') : stand(THINGS[n - 1])}</em></span>`;
  }
  const tarokkName = (n) => (n === 22 ? 'skíz' : `tarokk ${n}`);

  root.Deck = { leaf, leafName, LEAF, sign, SUITS, french, frenchName, frenchSign, FRENCH, tarokk, tarokkName, ROMAN, back: '<span class="back"></span>' };
})(window);
