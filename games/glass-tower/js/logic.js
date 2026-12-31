/*
 * Rules of Glass Tower: the falling blocks of Wishing Well, in towers that one sees from the side and can turn round.
 * `quarter` says from which side one looks: 0 from the front (z), then 1, 2, 3 to the right round the tower.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../../wishing-well/js/logic.js'));
  else root.Logic = factory(root.Logic);
})(typeof self !== 'undefined' ? self : this, function (Well) {
  'use strict';

  Well.MODES.splice(0, 3, { name: 'Small tower', n: 3, high: 9, kinds: 7 }, { name: 'Tall tower', n: 4, high: 11, kinds: 9 }, { name: 'Odd tower', n: 4, high: 11, kinds: 12 });
  const RIGHT = [[1, 0], [0, -1], [-1, 0], [0, 1]]; // x and z of a step to the right
  const AWAY = [[0, -1], [-1, 0], [0, 1], [1, 0]];

  /** Steps as one sees them: to the right and away from the player. */
  function move(s, quarter, right, away) {
    const [a, b] = [RIGHT[quarter], AWAY[quarter]];
    return Well.move(s, a[0] * right + b[0] * away, a[1] * right + b[1] * away);
  }
  /** Tips the piece clockwise to the side ('side') or over to the back ('away'), as one sees it; 'round' turns it flat. */
  function turn(s, quarter, how, way = 1) {
    if (how === 'round') return Well.turn(s, 1, -way);
    const [x, z] = how === 'side' ? AWAY[quarter] : RIGHT[quarter];
    const flip = how === 'side' ? 1 : -1;
    return x ? Well.turn(s, 0, x * flip * way) : Well.turn(s, 2, z * flip * way);
  }

  return { ...Well, RIGHT, AWAY, move, turn };
});
