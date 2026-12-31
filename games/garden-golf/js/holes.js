/* The 18 holes of Garden Golf on a lawn of 10 by 15. `edge` is the outline, corner by corner: x, y, x, y ...
   blocks: closed shapes to play round; walls: lines; rocks and mushrooms: [x, y, radius], mushrooms throw the ball
   off; sand and water: [x, y, half width, half height] round or, with a fifth value 1, square; slopes: [x, y, width,
   height, push x, push y]; mills: [x, y, length of a sail, sails, turns a second]; gates: [x, y, x, y, way x, way y,
   seconds]; moles: pairs of holes [x, y, x, y]. `par` is for people; a careful computer needs less. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HOLES = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  return [
    { name: 'Straight on', par: 2, tee: [5, 12.4], cup: [5, 3.2], edge: [3.4, 1.6, 6.6, 1.6, 6.6, 13.6, 3.4, 13.6] },
    { name: 'Round the corner', par: 3, tee: [3, 12.4], cup: [7.4, 3.1], edge: [1.4, 1.6, 8.8, 1.6, 8.8, 4.8, 4.6, 4.8, 4.6, 13.6, 1.4, 13.6] },
    { name: 'Three stones', par: 3, tee: [5, 12.4], cup: [5, 3], edge: [2.2, 1.5, 7.8, 1.5, 7.8, 13.6, 2.2, 13.6], rocks: [[5, 8.2, 0.75], [3.6, 5.4, 0.55], [6.4, 5.4, 0.55]] },
    { name: 'Sandpit', par: 3, tee: [3.4, 12.4], cup: [6.6, 2.9], edge: [2, 1.5, 8, 1.5, 8, 13.6, 2, 13.6], sand: [[4.4, 7.4, 2.4, 1.5], [6.6, 4.9, 1.2, 0.7]] },
    { name: 'Duck pond', par: 3, tee: [5, 12.6], cup: [5, 2.8], edge: [1.2, 1.4, 8.8, 1.4, 8.8, 13.8, 1.2, 13.8], water: [[5, 7.6, 2.3, 2.2]] },
    { name: 'Zigzag', par: 4, tee: [2.6, 12.6], cup: [7.4, 2.7], edge: [1.2, 9, 4.6, 9, 4.6, 5.6, 5.9, 5.6, 5.9, 1.4, 8.9, 1.4, 8.9, 8.6, 7.4, 8.6, 7.4, 12, 4.1, 12, 4.1, 13.8, 1.2, 13.8] },
    { name: 'Uphill', par: 3, tee: [5, 12.6], cup: [5, 3], edge: [2.8, 1.5, 7.2, 1.5, 7.2, 13.7, 2.8, 13.7], slopes: [[2.8, 5, 4.4, 4.6, 0, 4.6]] },
    { name: 'Windmill', par: 3, tee: [5, 12.8], cup: [5, 2.6], edge: [2.6, 1.4, 7.4, 1.4, 7.4, 13.8, 2.6, 13.8], mills: [[5, 7.4, 1.9, 4, 0.16]] },
    { name: 'Mole’s shortcut', par: 3, tee: [2.8, 12.4], cup: [7.2, 2.8], edge: [1.2, 1.4, 8.8, 1.4, 8.8, 13.7, 1.2, 13.7], walls: [[1.2, 7.6, 8.8, 7.6]], moles: [[2.8, 9, 7.2, 5.9]], rocks: [[5.6, 10.8, 0.6]] },
    { name: 'Slalom', par: 5, tee: [2.4, 12.8], cup: [7.8, 2.4], edge: [1.2, 1.2, 8.8, 1.2, 8.8, 13.9, 1.2, 13.9], walls: [[1.2, 10.6, 6.2, 10.6], [8.8, 7.6, 3.8, 7.6], [1.2, 4.6, 6.2, 4.6]] },
    { name: 'Mushroom ring', par: 3, tee: [5, 12.8], cup: [5, 4.4], edge: [1.4, 1.3, 8.6, 1.3, 8.6, 13.8, 1.4, 13.8], mushrooms: [[3.4, 3.4, 0.5], [6.6, 3.4, 0.5], [3, 5.6, 0.5], [7, 5.6, 0.5], [5, 7.4, 0.6], [3.4, 9.6, 0.45], [6.6, 9.6, 0.45]] },
    { name: 'Garden gate', par: 3, tee: [5, 12.8], cup: [5, 2.6], edge: [2, 1.4, 8, 1.4, 8, 13.8, 2, 13.8], walls: [[2, 8.6, 3.6, 8.6], [6.4, 8.6, 8, 8.6], [2, 5.2, 3.6, 5.2], [6.4, 5.2, 8, 5.2]], gates: [[3.6, 8.6, 5.2, 8.6, 1.2, 0, 3.2], [4.8, 5.2, 6.4, 5.2, -1.2, 0, 2.6]] },
    { name: 'Two streams', par: 4, tee: [2.6, 12.8], cup: [7.4, 2.6], edge: [1.2, 1.2, 8.8, 1.2, 8.8, 13.9, 1.2, 13.9], water: [[2.7, 9.2, 1.5, 0.55, 1], [7.7, 9.2, 1.1, 0.55, 1], [2.1, 5.4, 0.9, 0.55, 1], [6.9, 5.4, 1.9, 0.55, 1]] },
    { name: 'Hillside', par: 3, tee: [2.6, 12.6], cup: [2.8, 2.8], edge: [1.2, 1.3, 8.8, 1.3, 8.8, 13.8, 1.2, 13.8], blocks: [[1.2, 7.2, 4.4, 7.2, 4.4, 8.6, 1.2, 8.6]], slopes: [[4.4, 6, 4.4, 4, 4.2, 0], [1.2, 1.3, 7.6, 3, 1.6, 0]], sand: [[7.8, 3, 0.9, 1.1]] },
    { name: 'Round house', par: 3, tee: [5, 13], cup: [5, 3.2], edge: [3.2, 1.4, 6.8, 1.4, 8.8, 3.6, 9, 7.4, 8.4, 11, 6.6, 13.9, 3.4, 13.9, 1.6, 11, 1, 7.4, 1.2, 3.6], blocks: [[3.4, 5.6, 6.6, 5.6, 7, 7.4, 6.6, 9.4, 3.4, 9.4, 3, 7.4]], rocks: [[2.2, 5, 0.4], [7.8, 9.6, 0.4]] },
    { name: 'Short or safe', par: 3, tee: [2.4, 12.8], cup: [2.6, 2.7], edge: [1.1, 1.2, 8.9, 1.2, 8.9, 13.9, 1.1, 13.9], blocks: [[4.4, 4.6, 5.8, 4.6, 5.8, 10.6, 4.4, 10.6]], water: [[1.7, 7.6, 0.6, 1.9, 1], [3.9, 7.6, 0.5, 1.9, 1]], sand: [[7.4, 7.6, 1.1, 1.2]] },
    { name: 'Two mills', par: 4, tee: [3, 13], cup: [7.2, 2.5], edge: [1.4, 1.2, 8.8, 1.2, 8.8, 7.2, 5.4, 7.2, 5.4, 13.9, 1.4, 13.9], mills: [[3.4, 9.2, 1.7, 3, -0.18], [6.2, 4.2, 1.7, 4, 0.14]] },
    { name: 'Grand garden', par: 4, tee: [2.2, 13], cup: [7.8, 2.4], edge: [1, 1.1, 9, 1.1, 9, 14, 1, 14], walls: [[1, 9.4, 9, 9.4], [4.2, 1.1, 4.2, 6]], moles: [[7.6, 10.6, 2.4, 2.6]], water: [[5.2, 12, 0.9, 1]], slopes: [[1, 4.4, 3.2, 2.6, 0, 2.6]], mushrooms: [[6.4, 6.9, 0.55], [2.6, 8, 0.4]], rocks: [[7.4, 4.4, 0.5]], sand: [[5.4, 2.4, 0.9, 0.9]] },
  ];
});
