/* What Uncle Eagle teaches about Mahjong. The steps are explained in shared/lessons.js; tiles are written as in `T`. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MahjongLessons = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /** 'c3' the 3 of circles, 'b' bamboo, 'l' lanterns, 'wE' the east wind, 'dR' the red dragon. Equal ones get different copies. */
  function H(text) {
    const used = {};
    return text.split(' ').map((t) => {
      const k = t[0] === 'w' ? 27 + 'ESWN'.indexOf(t[1]) : t[0] === 'd' ? 31 + 'RGW'.indexOf(t[1]) : 'cbl'.indexOf(t[0]) * 9 + +t[1] - 1;
      used[k] = (used[k] || 0) + 1;
      return k * 4 + used[k] - 1;
    });
  }
  return function lessons(L) {
    const kinds = (list) => list.map(L.kind).sort((a, b) => a - b);
    const isPung = (list) => { const k = kinds(list); return k.length === 3 && k[0] === k[2]; };
    const isChow = (list) => { const k = kinds(list); return k.length === 3 && k[2] < 27 && L.suit(k[0]) === L.suit(k[2]) && k[1] === k[0] + 1 && k[2] === k[1] + 1; };
    /** All tiles of these kinds in a hand are right. */
    const all = (hand, text) => { const want = new Set(H(text).map(L.kind)); return hand.filter((t) => want.has(L.kind(t))); };
    const ask = (say, hand, right, yes, no, more = {}) => { const h = H(hand); return { say, hand: h, right: all(h, right), yes, no: { '*': no }, ...more }; };
    return [
      { name: 'The tiles', steps: [
        ask('There are three suits with the numbers one to nine. Here you see circles, bamboo and lanterns. Tap the five of bamboo.', 'c5 b5 l5 b6', 'b5', 'Correct. The small number in the corner helps in the beginning.', 'Bamboo is green sticks. Count them, or look at the corner'),
        ask('One tile is a small joke, and a very old one: the one of bamboo is a bird. Naturally I approve. Which one is it?', 'c1 b3 b1 dG', 'b1', 'A fine bird. It counts as one stick of bamboo.', 'Look for feathers'),
        ask('Then there are the winds: east, south, west and north. And three dragons: red, green, and the white one, which is only a frame. Tap the white dragon.', 'wE dR dW wN dG', 'dW', 'Precisely. Winds and dragons have no numbers. Every tile is there four times.', 'The white one is so white that you see only its frame') ] },
      { name: 'Threes and runs', steps: [
        { say: 'You collect sets of three. Three equal tiles are called a pung. Show me one.', hand: H('c7 b2 c7 l4 c7 wS'), take: 3, button: 'A pung', fits: isPung, yes: 'A pung of sevens.', no: 'Three that are exactly the same, please' },
        { say: 'Three numbers in a row of one suit are also a set. That is a chow. Find it.', hand: H('b3 l4 b5 c4 b4 l9'), take: 3, button: 'A chow', fits: isChow, yes: 'Three, four, five of bamboo. Well seen.', no: 'Three numbers in a row, and all of the same suit' },
        { say: 'Can east, south and west be a chow?', hand: H('wE wS wW'), options: [['Yes', false, 'They have no numbers, so they can’t be in a row'], ['No', true, 'Right. Winds and dragons only make pungs.']] } ] },
      { name: 'Mahjong!', steps: [
        { say: 'The goal: four sets and one pair, fourteen tiles. This hand is finished. Which two tiles are the pair?', hand: H('c1 c2 c3 b5 b5 b5 b7 b8 b9 l4 l4 dR dR dR'), take: 2, button: 'The pair', fits: (list) => list.length === 2 && list.every((t) => L.kind(t) === 21), yes: 'The two fours. All the rest are sets. Here one calls: mahjong!', no: 'Take away the sets in your mind: a chow, a pung, a chow, a pung. What is left?' },
        { say: 'Here thirteen tiles wait for the last one. Which tile makes it mahjong?', hand: H('c4 c5 c6 b2 b3 b4 l7 l7 l7 wN wN b6 b7'), options: [['The five or the eight of bamboo', true, 'Both will do: five, six, seven or six, seven, eight. It is good to wait for more than one.'], ['The north wind', false, 'The north winds are the pair already. Look at the six and the seven'], ['The seven of lanterns', false, 'You have those three. Which set is not finished?']] } ] },
      { name: 'Your turn', steps: [
        ask('You always hold thirteen tiles. In your turn you draw one and put one down in the middle. Which one of these helps you least?', 'c2 c3 c4 b6 b7 l5 l5 wW', 'wW', 'The lonely wind. It has no friends here, and only three more in the game.', 'That one has company: a neighbour or a twin. Look for the one that stands alone'),
        ask('Again. All numbers now, but one of them is lonely.', 'c1 c5 c6 c7 b3 b3 l8 l9', 'c1', 'Right. The one has no two and no three. Ones and nines also have fewer neighbours than a five.', 'Is there one next to it, or the same again? Then it may become a set') ] },
      { name: 'Taking from the others', steps: [
        { say: 'Mouse puts down the red dragon. Whoever has two of it may call “pung” and take it, no matter whose turn it is. Which two do you show?', table: [['Mouse', H('dR')[0]]], hand: H('dR dR dR c3 b8').slice(1), take: 2, button: 'Pung!', fits: (list) => list.every((t) => L.kind(t) === 31), yes: 'The set then lies open on the table, and you put a tile down.', no: 'The two that are equal to hers' },
        { say: 'A chow may only be taken from the one who plays right before you. That is Granddad, on your left. He puts down the four of circles. What do you show?', table: [['Granddad', H('c4')[0]]], hand: H('c2 c3 c8 b5 l5'), take: 2, button: 'Chow!', fits: (list) => isChow(list.concat(H('c4'))), yes: 'Two, three, four.', no: 'Together with his four there must be three numbers in a row' },
        { say: 'And when a tile is the very last one you need?', options: [['I may take it from anybody', true, 'Yes! For mahjong one may take every tile, also for a chow or the pair.'], ['Only from the one before me', false, 'That is only for a common chow. Mahjong goes before everything']] },
        { say: 'With four equal tiles you can call a “kong”. It counts as one set of three, so you draw one more tile. Show me the kong.', hand: H('b9 b9 b9 b9 c5 c6'), take: 4, button: 'Kong!', fits: (list) => list.length === 4 && list.every((t) => L.kind(t) === 17), yes: 'Four nines. Rare, and very satisfying.', no: 'All four that are the same' } ] },
      { name: 'What it is worth', steps: [
        { say: 'Every mahjong wins. But some are worth more: each beautiful thing in the hand doubles the points. A pung of dragons does. Which other pung?', options: [['Your own wind', true, 'Yes. It stands beside your name. The wind of the round counts as well, and that is east.'], ['Any number', false, 'Numbers are common. Think of winds'], ['Any wind', false, 'Nearly. Only your own one, and the one of the round']] },
        { say: 'If all your tiles are of one suit, together with winds and dragons, that doubles three times. How many points instead of one?', options: [['3', false, 'Doubled, and doubled, and doubled again'], ['8', true, 'Two, four, eight. And without winds and dragons it is far more.'], ['100', false, 'Let us stay on the ground']] },
        { say: 'Who pays? The three others. And the one who put down the last tile…', options: [['…pays double', true, 'So watch what you put down when somebody is close to mahjong! If you draw the last tile yourself, all pay double.'], ['…pays nothing', false, 'On the contrary. It was a gift, after all']] } ] },
    ];
  };
});
