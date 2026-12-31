/* The village below the clouds: where its pictures are and what stands where in them. The flight lands in it and
   the menu opens the four kinds of games there. `node tools/village.js` draws the two pictures.
   `core` is what has to be seen; around it the meadows go on. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Village = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const ART = {
    tall: { file: 'shared/village.svg', width: 780, height: 1688, side: 600, core: 1210, land: [560, 1556], sign: 31, places: { logic: [560, 866, 944], puzzle: [238, 1128, 1222], balls: [596, 1204, 1296], cards: [196, 1440, 1532] } },
    wide: { file: 'shared/village-wide.svg', width: 1500, height: 820, side: 500, core: 840, land: [700, 772], sign: 40, places: { logic: [520, 420, 510], puzzle: [860, 560, 668], balls: [1235, 560, 668], cards: [235, 610, 716] } },
  };

  /** How the picture lies in a view: `scale`, and `left` and `top` of the core's upper left corner (0, 0). */
  function place(width, height) {
    const art = width > height ? ART.wide : ART.tall;
    const scale = Math.min(width / art.width, height / art.core);
    return { art, scale, left: (width - art.width * scale) / 2, top: height - art.height * scale };
  }

  return { ART, place };
});
