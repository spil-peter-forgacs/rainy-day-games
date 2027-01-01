/* What Granddad Hedgehog teaches about Tarokk. `L` are the rules; cards are written as in `C`. The steps are explained in shared/lessons.js. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TarokkLessons = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX', 'XXI', 'S'];
  /** 'S' is the skíz, 'XX' a tarokk, 'sK' the king of spades; the last card of a suit is 1. */
  const C = (text) => (ROMAN.includes(text) ? ROMAN.indexOf(text) : 22 + 'shcd'.indexOf(text[0]) * 5 + 'KQRJ1'.indexOf(text[1]));
  const H = (text) => text.split(' ').map(C);

  return function lessons(L) {
    const SUIT = ['spade', 'heart', 'club', 'diamond'];
    /** A trick in which one card is right; the rules explain the others themselves. */
    function trick(say, table, hand, right, yes, low = 'You may play that, but it doesn’t win. Look for something better') {
      const lying = table.map(([who, c]) => [who, C(c)]);
      const mine = H(hand);
      const led = L.suit(lying[0][1]);
      return {
        say, yes, table: lying, hand: mine, right: [C(right)], trick: true,
        no: (c) => (L.allowed(mine, lying.map(([, card], seat) => ({ seat, card }))).includes(c) ? low : mine.some((x) => L.suit(x) === led) ? (led === 4 ? 'They played a tarokk. You have one, so you must play one, too' : `You have a ${SUIT[led]}, so you must play a ${SUIT[led]}`) : 'You can’t follow the suit. Then you must play a tarokk, if you have one'),
      };
    }
    const keep = (c) => (L.KINGS.includes(c) ? 'A king must stay in your hand' : L.HONOURS.includes(c) ? 'The skíz, the XXI and the I must stay' : 'No tarokks, as long as you have other cards');

    return [
      { name: 'The cards', steps: [
        { say: 'These are tarokks, the trumps. There are 21 with a number. The higher number is stronger. Tap the strongest!', hand: H('XII V XIX IX'), right: H('XIX'), no: { '*': 'Roman numbers, I know. X is ten, V is five. Find the biggest' }, yes: 'Nineteen, right. I is the weakest, XXI the strongest number.' },
        { say: 'And this odd fellow is the skíz. He has no number, and he beats all the others. Who is the strongest here?', hand: H('XXI S XX'), right: H('S'), no: { '*': 'Strong, but the skíz is stronger' }, yes: 'The skíz. Nothing beats him, remember that.' },
        { say: 'Then there are four suits, with only five cards each. King, queen, rider, jack, and a small one. Which one comes right after the king?', hand: H('sJ sQ s1 sR'), right: H('sQ'), no: { '*': 'King, queen, rider, jack. So who stands next to the king?' }, yes: 'The queen. But even the smallest tarokk beats any king!' },
      ] },
      { name: 'Taking a trick', steps: [
        trick('Everybody plays one card, and the strongest one takes all four. Mouse began with the queen of spades. Take it from her!', [['Mouse', 'sQ'], ['Uncle', 's1'], ['Mother', 'sJ']], 'VII sK sR', 'sK', 'The king beats the queen. And you had to play a spade, because she began with one.', 'A spade, good. But it’s weaker than her queen'),
        trick('Now Uncle began with a heart, and you have no hearts at all. What now?', [['Uncle', 'hK'], ['Mother', 'hJ']], 'cQ IV dJ', 'IV', 'Without the suit you must play a tarokk. And it takes his king. He’ll be cross!'),
        trick('Mother began with a tarokk. Then everybody has to play one. Take the trick, but don’t waste more than you need.', [['Mother', 'X'], ['Mouse', 'III'], ['Uncle', 'XIV']], 'S XVI VI cK', 'XVI', 'Just enough. Save the skíz for a better moment.', 'You may, but is it the best one? You want to win it, and as cheaply as you can'),
      ] },
      { name: 'What cards are worth', steps: [
        { say: 'We don’t count tricks, we count points. Three tarokks are worth five each: the strongest, the second strongest, and the very weakest. We call them honours. Show me all three.', hand: H('XX I S XII XXI'), take: 3, button: 'These three', right: H('S XXI I'), no: { '*': 'The skíz, the XXI and the little I. The others are worth just one point' }, yes: 'The three honours. The weak little I is worth as much as the skíz!' },
        { say: 'A king is worth five, a queen four, a rider three, a jack two. All the rest are worth one. How much is this trick worth?', table: [['', C('dK')], ['', C('dQ')], ['', C('II')], ['', C('d1')]], options: [['4 points', false, 'The four cards count what they are worth, not one each'], ['11 points', true, 'Five and four and one and one. Eleven!'], ['20 points', false, 'Too much. Only the king is worth five here']] },
        { say: 'All cards together are worth 94 points. Who plays alone against the others, or with a partner, needs 48 of them. You made 46. Did you win?', options: [['Yes', false, 'So close! But 46 is less than half of 94. The others have 48'], ['No', true, 'No, the others have 48. Two points, that’s one jack. So every card matters.']] },
      ] },
      { name: 'Bidding', steps: [
        { say: 'Each of us has nine cards, and six lie in the middle. That’s the talon. To bid, you need at least one honour: the skíz, the XXI or the I. May you bid with these?', hand: H('XVIII XV IX VI I hK hJ c1 d1'), options: [['Yes, I may', true, 'You have the little I. That is an honour, so you may.'], ['No, I can’t', false, 'Look again. There is a very small tarokk']] },
        { say: 'Your bid says how many cards you want from the talon: three, two, one, or none at all. Fewer cards are harder, so they count more. Mouse says “Three!”. What can you say to beat her?', options: [['Three', false, 'She has said that already. You have to dare more'], ['Two', true, 'With two you make do with fewer cards, so your bid is higher.'], ['Four', false, 'Nobody gets four. Higher means fewer cards here']] },
        { say: 'Count your tarokks. With seven or more, and some strong ones among them, you can dare it. What would you say here?', hand: H('S XIX XVII XII XI VIII IV hK c1'), options: [['Bid three', true, 'Seven tarokks, the skíz and a king. That’s a fine hand!'], ['Pass', false, 'You could. But with seven tarokks and the skíz? Be a little braver']] },
        { say: 'And here?', hand: H('XXI X VII II sQ hR cJ dQ d1'), options: [['Bid three', false, 'You have the XXI, so you may. But only four tarokks? They would eat you up'], ['Pass', true, 'Wise. An honour alone doesn’t make a good hand.']] },
      ] },
      { name: 'Putting cards away', steps: [
        { say: 'You took three cards from the talon, so now you have twelve. Put three away. Kings and honours must stay, and tarokks, too. If a suit is gone completely, you can trump it later!', hand: H('S XIX XV XII IX VI III hK hQ c1 cJ dJ'), take: 3, button: 'Put away', fits: (list) => list.length === 3 && list.every((c) => H('hQ c1 cJ dJ').includes(c)), no: (_, list) => keep(list.find((c) => !H('hQ c1 cJ dJ').includes(c))), yes: (list) => (list.includes(C('hQ')) ? 'That’s allowed. Even better: both clubs and the diamond. Then two suits are empty, and the queen comes home under her king.' : 'Perfect! No clubs and no diamonds left. If somebody plays those, you take them with a tarokk.') },
        { say: 'What you put away still counts for your side. So which of these two would you rather put away?', hand: H('dQ c1'), right: H('dQ'), no: { '*': 'You could, but it only brings one point. The queen alone would be caught by the king' }, yes: 'Four points, safe in your pocket. Alone she would have fallen to the king.' },
      ] },
      { name: 'The secret partner', steps: [
        { say: 'Here comes the best part. You won the bidding, so you call a partner: the strongest tarokk below the XXI that you don’t have. Who holds it plays with you. Which one do you call?', hand: H('S XVIII XVII XI VII IV hK cK cQ'), options: [['The XX', true, 'You don’t have the XX, so you call it. Somebody has it now and smiles quietly.'], ['The XIX', false, 'You don’t have that one either. But there is a stronger one'], ['The XVIII', false, 'You hold that one yourself. You would be all alone']] },
        { say: 'And now? Look well.', hand: H('XXI XX XIX XIV X V sK dK dQ'), options: [['The XX', false, 'You hold the XX yourself. Then you would play alone against three'], ['The XIX', false, 'You hold that one, too'], ['The XVIII', true, 'XX and XIX are yours, so it’s the turn of the XVIII.']] },
        { say: 'This time Mouse won the bidding, and she calls the XX. What does that mean for you?', hand: H('XX XVI XIII VIII II hQ h1 cR dJ'), options: [['Nothing', false, 'Look at your first card!'], ['I’m her partner', true, 'You are! But shh, don’t tell. They all find out when you play the XX.'], ['I must say so', false, 'Oh no, it’s a secret! The cards will tell them soon enough']] },
      ] },
      { name: 'With and against', steps: [
        trick('You are Mouse’s secret partner. She is winning this trick, and you come last. Help your side!', [['Mouse', 'cK'], ['Uncle', 'c1'], ['Mother', 'cJ']], 'XX cQ cR V', 'cQ', 'Four points more for the two of you. That’s how one helps a partner.', 'Allowed. But the trick is yours together, so give it the most points you can'),
        trick('Now Uncle is your enemy, and he wins this one for sure. What do you give him?', [['Uncle', 'hK'], ['Mother', 'h1'], ['Mouse', 'hJ']], 'XV hQ hR', 'hR', 'The smallest loss. The queen would have cost you one point more.', 'The poor queen! He’d love that. Give him less'),
        trick('This happens only now and then. Somebody dares to play the XXI…', [['Uncle', 'XI'], ['Mother', 'XXI'], ['Mouse', 'IV']], 'S XVIII V', 'S', 'Ha! The skíz caught the XXI. That’s worth 21 points extra. She’ll talk about it for weeks.', 'And let the XXI go home? There is one card that catches it'),
        { say: 'Two cards left, and nobody else has any tarokks. If the little I wins the very last trick, that’s five points extra. So which one do you play now?', hand: H('I VIII'), right: H('VIII'), no: { '*': 'Then the VIII would win the last trick, and that brings nothing extra' }, yes: 'Exactly. The VIII now, and the little I at the very end. We call him the pagát.' },
      ] },
    ];
  };
});
