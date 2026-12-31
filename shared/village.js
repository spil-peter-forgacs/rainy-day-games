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
    wide: { file: 'shared/village-wide.svg', width: 1500, height: 820, side: 500, core: 840, land: [565, 776], sign: 40, places: { logic: [520, 420, 510], puzzle: [860, 560, 668], balls: [1235, 560, 668], cards: [235, 610, 716] } },
  };

  /** How the picture lies in a view: `scale`, and `left` and `top` of the core's upper left corner (0, 0). */
  function place(width, height) {
    const art = width > height ? ART.wide : ART.tall;
    const scale = Math.min(width / art.width, height / art.core);
    return { art, scale, left: (width - art.width * scale) / 2, top: height - art.height * scale };
  }

  // The mole under its umbrella, which is 340 wide with its middle at 0, 0. `S` is Scenery.
  const line = (d, color, width, more = '') => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round"${more}/>`;
  const canopy = ({ P }) => P('M-170 50a170 150 0 0 1 340 0q-28-28-56.6 0-28-28-56.6 0-28-28-56.8 0-28-28-56.6 0-28-28-56.6 0-28-28-56.8 0z', '#e23b3f')
    + P('M-113 50Q-100-90 0-100 100-90 113.4 50q-28-28-56.6 0-28-28-56.8 0-28-28-56.6 0-28-28-56.4 0z', '#f2595d') + P('M-56.6 50Q-50-80 0-100 50-80 56.8 50q-28-28-56.8 0-28-28-56.6 0z', '#ff8a8d')
    + line('M0-100v-16', '#7b5330', 9) + line('M-128-10q22-46 66-64', '#fff', 10, ' stroke-opacity=".5"');
  const mole = ({ G, E, thing }) => line('M0-10V226', '#7b5330', 9) + G(-62, 274, 1.75, thing('mole')) + E(2, 214, 17, 14, '#f0a9a0', -10);
  /** Where the mole stands after landing: the middle of the umbrella and its size. */
  function landed(width, height) {
    const { art, scale, left, top } = place(width, height);
    const k = Math.min(width / 10, height / 12.5) / 126;
    return { x: left + art.land[0] * scale, y: top + art.land[1] * scale - 262 * k, k };
  }

  return { ART, place, canopy, mole, landed };
});
