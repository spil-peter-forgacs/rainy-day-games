/* The 18 holes of Garden Golf 3D, seen from above: x to the right, y towards the one who plays.
   `edge` is the outline, corner by corner: x, y, x, y ...
   hills: [x, y, radius, height], also hollows with a height below 0; ramps: [0 along x or 1 along y, from, to, height],
   from there on everything lies so much higher; blocks: hedges; walls: beams; rocks and mushrooms: [x, y, radius];
   sand and water: [x, y, half width, half height] round or, with a fifth value 1, square;
   mills: [x, y, sails, turns a second], one plays through the door; gates: [x, y, x, y, way x, way y, seconds];
   moles: pairs of holes. `par` is for people; a careful computer needs less. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HOLES = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  return [
    { name: 'Little bump', par: 2, tee: [4, 15], cup: [4, 3.4], edge: [1.8, 1.6, 6.2, 1.6, 6.2, 16.4, 1.8, 16.4], hills: [[4, 9, 3, 0.55]] },
    { name: 'Over the hill', par: 3, tee: [4.5, 19], cup: [4.5, 3.4], edge: [1.5, 1.5, 7.5, 1.5, 7.5, 20.4, 1.5, 20.4], hills: [[4.5, 11, 5, 1.6]], rocks: [[2.9, 6, 0.6], [6.1, 6, 0.6]] },
    { name: 'Corner bowl', par: 3, tee: [3.4, 17], cup: [11.4, 4.2], edge: [1.4, 5, 4.6, 1.6, 13.6, 1.6, 13.6, 6.8, 5.6, 6.8, 5.6, 18.4, 1.4, 18.4], hills: [[1.6, 2, 4.6, 1.8], [11.4, 4.2, 2.4, -0.35]] },
    { name: 'The old mill', par: 3, tee: [4.5, 17], cup: [4.5, 3.4], edge: [1.8, 1.6, 7.2, 1.6, 7.2, 18.4, 1.8, 18.4], walls: [[1.8, 9.6, 3.3, 9.6], [5.7, 9.6, 7.2, 9.6]], mills: [[4.5, 9.6, 4, 0.14]] },
    { name: 'Valley', par: 3, tee: [4.5, 19], cup: [4.5, 3.4], edge: [1.6, 1.5, 7.4, 1.5, 7.4, 20.4, 1.6, 20.4], ramps: [[1, 13, 17.5, 1.6], [1, 5.2, 9, -1.3]], water: [[2.7, 11, 1.1, 0.9, 1], [6.3, 11, 1.1, 0.9, 1]] },
    { name: 'Between the ponds', par: 3, tee: [5.5, 18], cup: [5.5, 3.2], edge: [1.4, 1.4, 9.6, 1.4, 9.6, 19.4, 1.4, 19.4], water: [[3, 12.4, 1.5, 1.8], [8, 8, 1.5, 2]], hills: [[8.4, 14, 2.6, 0.7], [2.6, 6.4, 2.6, 0.7]], mushrooms: [[5.5, 5.8, 0.55]] },
    { name: 'Egg cup', par: 3, tee: [5, 18], cup: [5, 5], edge: [1.2, 1.4, 8.8, 1.4, 8.8, 19.4, 1.2, 19.4], hills: [[5, 5, 3.6, 1.1], [5, 5, 1.9, -1.2]] },
    { name: 'Mushroom wood', par: 3, tee: [5.5, 18.4], cup: [5.5, 3], edge: [1.4, 1.4, 9.6, 1.4, 9.6, 19.8, 1.4, 19.8], mushrooms: [[5.5, 13.4, 0.7], [3, 11.4, 0.55], [8, 11.4, 0.55], [4.2, 8.6, 0.6], [6.8, 8.6, 0.6], [2.8, 5.6, 0.5], [8.2, 5.6, 0.5], [5.5, 5.8, 0.6]], ramps: [[1, 6.5, 12, -0.7]] },
    { name: 'Snake path', par: 5, tee: [3, 21], cup: [11, 3], edge: [1.2, 13.6, 7.4, 13.6, 7.4, 9.2, 1.4, 9.2, 1.4, 1.4, 12.8, 1.4, 12.8, 4.8, 4.8, 4.8, 4.8, 5.8, 10.8, 5.8, 10.8, 17, 4.8, 17, 4.8, 22.4, 1.2, 22.4], hills: [[9.1, 11.4, 2.6, 0.8]] },
    { name: 'Mole express', par: 3, tee: [3, 18], cup: [9.6, 3.2], edge: [1.2, 1.4, 11.4, 1.4, 11.4, 19.4, 1.2, 19.4], blocks: [[1.2, 9, 8.8, 9, 8.8, 10.6, 1.2, 10.6]], moles: [[3, 12, 6.4, 5.2]], hills: [[3, 12, 1.9, -0.3], [9.9, 14.4, 2.6, 1]], rocks: [[6, 14.4, 0.8]] },
    { name: 'Side hill', par: 3, tee: [3, 18.6], cup: [3.2, 3.2], edge: [1.4, 1.4, 9.4, 1.4, 9.4, 20, 1.4, 20], ramps: [[0, 1.4, 9.4, -1.7]], blocks: [[1.4, 10, 4.6, 10, 4.6, 11.6, 1.4, 11.6]], rocks: [[8.2, 6, 0.7]] },
    { name: 'Garden gates', par: 3, tee: [5, 19], cup: [5, 3], edge: [2, 1.4, 8, 1.4, 8, 20.4, 2, 20.4], walls: [[2, 13.4, 3.6, 13.4], [6.4, 13.4, 8, 13.4], [2, 7.4, 3.6, 7.4], [6.4, 7.4, 8, 7.4]], gates: [[3.6, 13.4, 5.2, 13.4, 1.2, 0, 3.4], [4.8, 7.4, 6.4, 7.4, -1.2, 0, 2.8]], hills: [[5, 10.4, 2.4, 0.5]] },
    { name: 'Island', par: 4, tee: [6.5, 20], cup: [6.5, 5], edge: [1.4, 1.2, 11.6, 1.2, 11.6, 21.4, 1.4, 21.4], water: [[3.1, 11.2, 1.6, 1.1, 1], [9.9, 11.2, 1.6, 1.1, 1], [2.6, 6, 1, 4, 1], [10.4, 6, 1, 4, 1]], sand: [[6.5, 14.4, 2.2, 1.1]], hills: [[6.5, 5, 2.6, 0.5]] },
    { name: 'Two mills', par: 4, tee: [3.6, 20], cup: [9.4, 3], edge: [1.2, 7, 6, 7, 6, 1.4, 11.8, 1.4, 11.8, 14, 6, 14, 6, 21.4, 1.2, 21.4], walls: [[1.2, 14, 2.4, 14], [4.8, 14, 6, 14], [6, 14, 6, 7], [6, 7, 8.2, 7], [10.6, 7, 11.8, 7]], mills: [[3.6, 14, 4, 0.15], [9.4, 7, 3, -0.17]], moles: [[2.4, 9.2, 9.4, 11.6]] },
    { name: 'Long gutter', par: 3, tee: [5, 22], cup: [5, 3.4], edge: [1.6, 1.4, 8.4, 1.4, 8.4, 23.4, 1.6, 23.4], ramps: [[0, 1.6, 4.6, -1.3], [0, 5.4, 8.4, 1.3]], rocks: [[5, 16, 0.6]], mushrooms: [[5, 9.6, 0.55]], sand: [[2.6, 12.6, 0.9, 1.6], [7.4, 12.6, 0.9, 1.6]] },
    { name: 'Mountain top', par: 4, tee: [6, 20], cup: [6, 7], edge: [1.2, 1.4, 10.8, 1.4, 10.8, 21.4, 1.2, 21.4], hills: [[6, 7, 5, 1.5]], sand: [[2.6, 3, 1.1, 0.9], [9.4, 3, 1.1, 0.9]] },
    { name: 'Round the lake', par: 4, tee: [3.4, 20], cup: [11.6, 19.6], edge: [1.2, 6, 2.8, 3, 5.4, 1.4, 9.6, 1.4, 12.2, 3, 13.8, 6, 13.8, 21.4, 9.4, 21.4, 9.4, 17.4, 5.6, 17.4, 5.6, 21.4, 1.2, 21.4], water: [[7.5, 11, 2.7, 4.4]], hills: [[7.5, 2.6, 3, 0.8]], rocks: [[2.6, 12, 0.5], [12.6, 9, 0.5]] },
    { name: 'Grand tour', par: 6, tee: [3.4, 27], cup: [11.6, 3.6], edge: [1.2, 1.4, 13.8, 1.4, 13.8, 28.4, 1.2, 28.4], walls: [[1.2, 21, 2.2, 21], [4.6, 21, 7, 21], [7, 28.4, 7, 14.6], [7, 8.4, 13.8, 8.4]], mills: [[3.4, 21, 4, 0.13]], hills: [[4, 16.6, 2.8, 0.9], [11.6, 3.6, 2.8, 0.9], [11.6, 3.6, 1.5, -0.8]], water: [[10.6, 13, 1.6, 1.4]], mushrooms: [[4, 11.4, 0.6], [2.6, 8.4, 0.5], [6, 8.8, 0.5]], sand: [[4, 4, 1.8, 1.2]], moles: [[10.4, 25.6, 8.6, 6.4]], gates: [[7, 14.4, 7, 11.4, 0, 1.6, 4]], rocks: [[8.4, 3, 0.5]] },
  ];
});
