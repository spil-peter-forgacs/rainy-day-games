/* Network first, so updates show up at once; the cache takes over when offline. */
const CACHE = 'rainy-day-games-v1';
// Every file the games need offline. `npm test` fails if one is missing here.
const FILES = [
  './',
  'index.html',
  'games.js',
  'css/menu.css',
  'manifest.webmanifest',
  'icons/icon.svg',
  'icons/icon-192.png',
  'shared/fonts/bricolage-grotesque-latin.woff2',
  'shared/game.css',
  'shared/audio.js',
  'shared/shell.js',
  'shared/scenery.js',
  'shared/landscape.js',
  'shared/village.js',
  'shared/mole.svg',
  'shared/village.svg',
  'shared/village-wide.svg',
  'shared/menu.js',

  'games/water-sort/index.html',
  'games/water-sort/css/style.css',
  'games/water-sort/js/logic.js',
  'games/water-sort/js/render.js',
  'games/water-sort/js/main.js',
  'games/water-sort/icons/icon.svg',
  'games/water-sort/icons/picture.webp',

  'games/puddle-blocks/index.html',
  'games/puddle-blocks/css/style.css',
  'games/puddle-blocks/js/logic.js',
  'games/puddle-blocks/js/render.js',
  'games/puddle-blocks/js/main.js',
  'games/puddle-blocks/icons/icon.svg',
  'games/puddle-blocks/icons/picture.webp',

  'games/2048/index.html',
  'games/2048/css/style.css',
  'games/2048/js/logic.js',
  'games/2048/js/main.js',
  'games/2048/icons/icon.svg',
  'games/2048/icons/picture.webp',

  'games/montana/index.html',
  'games/montana/css/style.css',
  'games/montana/js/deals.js',
  'games/montana/js/logic.js',
  'games/montana/js/main.js',
  'games/montana/icons/icon.svg',
  'games/montana/icons/picture.webp',

  'games/rain-pipes/index.html',
  'games/rain-pipes/css/style.css',
  'games/rain-pipes/js/logic.js',
  'games/rain-pipes/js/render.js',
  'games/rain-pipes/js/main.js',
  'games/rain-pipes/icons/icon.svg',
  'games/rain-pipes/icons/picture.webp',

  'games/sun-shower/index.html',
  'games/sun-shower/css/style.css',
  'games/sun-shower/js/logic.js',
  'games/sun-shower/js/render.js',
  'games/sun-shower/js/main.js',
  'games/sun-shower/icons/icon.svg',
  'games/sun-shower/icons/picture.webp',

  'games/mossy-stones/index.html',
  'games/mossy-stones/css/style.css',
  'games/mossy-stones/js/logic.js',
  'games/mossy-stones/js/main.js',
  'games/mossy-stones/icons/icon.svg',
  'games/mossy-stones/icons/picture.webp',

  'games/rainy-rails/index.html',
  'games/rainy-rails/css/style.css',
  'games/rainy-rails/js/logic.js',
  'games/rainy-rails/js/render.js',
  'games/rainy-rails/js/main.js',
  'games/rainy-rails/icons/icon.svg',
  'games/rainy-rails/icons/picture.webp',

  'games/sudoku/index.html',
  'games/sudoku/css/style.css',
  'games/sudoku/js/logic.js',
  'games/sudoku/js/main.js',
  'games/sudoku/icons/icon.svg',
  'games/sudoku/icons/picture.webp',

  'games/cabbage-patrol/index.html',
  'games/cabbage-patrol/css/style.css',
  'games/cabbage-patrol/js/logic.js',
  'games/cabbage-patrol/js/render.js',
  'games/cabbage-patrol/js/main.js',
  'games/cabbage-patrol/icons/icon.svg',
  'games/cabbage-patrol/icons/picture.webp',

  'games/duckling-march/index.html',
  'games/duckling-march/css/style.css',
  'games/duckling-march/js/logic.js',
  'games/duckling-march/js/render.js',
  'games/duckling-march/js/main.js',
  'games/duckling-march/icons/icon.svg',
  'games/duckling-march/icons/picture.webp',

  'games/dry-feet/index.html',
  'games/dry-feet/css/style.css',
  'games/dry-feet/js/logic.js',
  'games/dry-feet/js/main.js',
  'games/dry-feet/icons/icon.svg',
  'games/dry-feet/icons/picture.webp',

  'games/rain-chain/index.html',
  'games/rain-chain/css/style.css',
  'games/rain-chain/js/logic.js',
  'games/rain-chain/js/render.js',
  'games/rain-chain/js/main.js',
  'games/rain-chain/icons/icon.svg',
  'games/rain-chain/icons/picture.webp',

  'games/mahjong/index.html',
  'games/mahjong/css/style.css',
  'games/mahjong/js/logic.js',
  'games/mahjong/js/pictures.js',
  'games/mahjong/js/main.js',
  'games/mahjong/icons/icon.svg',
  'games/mahjong/icons/picture.webp',

  'games/night-train/index.html',
  'games/night-train/css/style.css',
  'games/night-train/js/logic.js',
  'games/night-train/js/render.js',
  'games/night-train/js/main.js',
  'games/night-train/icons/icon.svg',
  'games/night-train/icons/picture.webp',

  'games/pinball/index.html',
  'games/pinball/css/style.css',
  'games/pinball/js/logic.js',
  'games/pinball/js/render.js',
  'games/pinball/js/main.js',
  'games/pinball/icons/icon.svg',
  'games/pinball/icons/picture.webp',

  'games/rain-barrel/index.html',
  'games/rain-barrel/css/style.css',
  'games/rain-barrel/js/logic.js',
  'games/rain-barrel/js/render.js',
  'games/rain-barrel/js/main.js',
  'games/rain-barrel/icons/icon.svg',
  'games/rain-barrel/icons/picture.webp',

  'games/lanterns/index.html',
  'games/lanterns/css/style.css',
  'games/lanterns/js/logic.js',
  'games/lanterns/js/main.js',
  'games/lanterns/icons/icon.svg',
  'games/lanterns/icons/picture.webp',

  'games/umbrella-code/index.html',
  'games/umbrella-code/css/style.css',
  'games/umbrella-code/js/logic.js',
  'games/umbrella-code/js/main.js',
  'games/umbrella-code/icons/icon.svg',
  'games/umbrella-code/icons/picture.webp',

  'games/drip-drop/index.html',
  'games/drip-drop/css/style.css',
  'games/drip-drop/js/logic.js',
  'games/drip-drop/js/main.js',
  'games/drip-drop/icons/icon.svg',
  'games/drip-drop/icons/picture.webp',

  'games/lettuce-watch/index.html',
  'games/lettuce-watch/css/style.css',
  'games/lettuce-watch/js/logic.js',
  'games/lettuce-watch/js/render.js',
  'games/lettuce-watch/js/main.js',
  'games/lettuce-watch/icons/icon.svg',
  'games/lettuce-watch/icons/picture.webp',

  'games/marble-run/index.html',
  'games/marble-run/css/style.css',
  'games/marble-run/js/logic.js',
  'games/marble-run/js/render.js',
  'games/marble-run/js/main.js',
  'games/marble-run/icons/icon.svg',
  'games/marble-run/icons/picture.webp',

  'games/table-tennis/index.html',
  'games/table-tennis/css/style.css',
  'games/table-tennis/js/logic.js',
  'games/table-tennis/js/render.js',
  'games/table-tennis/js/main.js',
  'games/table-tennis/icons/icon.svg',
  'games/table-tennis/icons/picture.webp',

  'games/stained-glass/index.html',
  'games/stained-glass/css/style.css',
  'games/stained-glass/js/logic.js',
  'games/stained-glass/js/render.js',
  'games/stained-glass/js/main.js',
  'games/stained-glass/icons/icon.svg',
  'games/stained-glass/icons/picture.webp',

  'games/wizard-beads/index.html',
  'games/wizard-beads/css/style.css',
  'games/wizard-beads/js/logic.js',
  'games/wizard-beads/js/render.js',
  'games/wizard-beads/js/main.js',
  'games/wizard-beads/icons/icon.svg',
  'games/wizard-beads/icons/picture.webp',

  'games/rain-chain-deluxe/index.html',
  'games/rain-chain-deluxe/css/style.css',
  'games/rain-chain-deluxe/js/logic.js',
  'games/rain-chain-deluxe/js/render.js',
  'games/rain-chain-deluxe/js/main.js',
  'games/rain-chain-deluxe/icons/icon.svg',
  'games/rain-chain-deluxe/icons/picture.webp',

  'games/puddle-blocks-deluxe/index.html',
  'games/puddle-blocks-deluxe/css/style.css',
  'games/puddle-blocks-deluxe/js/logic.js',
  'games/puddle-blocks-deluxe/js/render.js',
  'games/puddle-blocks-deluxe/js/main.js',
  'games/puddle-blocks-deluxe/icons/icon.svg',
  'games/puddle-blocks-deluxe/icons/picture.webp',

  'games/sunny-spots/index.html',
  'games/sunny-spots/css/style.css',
  'games/sunny-spots/js/levels.js',
  'games/sunny-spots/js/logic.js',
  'games/sunny-spots/js/render.js',
  'games/sunny-spots/js/main.js',
  'games/sunny-spots/icons/icon.svg',
  'games/sunny-spots/icons/picture.webp',

  'games/chess/index.html',
  'games/chess/css/style.css',
  'games/chess/js/logic.js',
  'games/chess/js/pieces.js',
  'games/chess/js/main.js',
  'games/chess/icons/icon.svg',
  'games/chess/icons/picture.webp',

  'games/picture-swap/index.html',
  'games/picture-swap/css/style.css',
  'games/picture-swap/js/logic.js',
  'games/picture-swap/js/main.js',
  'games/picture-swap/icons/icon.svg',
  'games/picture-swap/icons/picture.webp',

  'games/sliding-tiles/index.html',
  'games/sliding-tiles/css/style.css',
  'games/sliding-tiles/js/logic.js',
  'games/sliding-tiles/js/main.js',
  'games/sliding-tiles/icons/icon.svg',
  'games/sliding-tiles/icons/picture.webp',

  'games/four-hedges/index.html',
  'games/four-hedges/css/style.css',
  'games/four-hedges/js/logic.js',
  'games/four-hedges/js/main.js',
  'games/four-hedges/icons/icon.svg',
  'games/four-hedges/icons/picture.webp',

  'games/peekaboo/index.html',
  'games/peekaboo/css/style.css',
  'games/peekaboo/js/logic.js',
  'games/peekaboo/js/main.js',
  'games/peekaboo/icons/icon.svg',
  'games/peekaboo/icons/picture.webp',

  'games/darts/index.html',
  'games/darts/css/style.css',
  'games/darts/js/logic.js',
  'games/darts/js/main.js',
  'games/darts/icons/icon.svg',
  'games/darts/icons/picture.webp',

  'games/picture-logic/index.html',
  'games/picture-logic/css/style.css',
  'games/picture-logic/js/pictures.js',
  'games/picture-logic/js/logic.js',
  'games/picture-logic/js/main.js',
  'games/picture-logic/icons/icon.svg',
  'games/picture-logic/icons/picture.webp',

  'games/solitaire/index.html',
  'games/solitaire/css/style.css',
  'games/solitaire/js/deals.js',
  'games/solitaire/js/logic.js',
  'games/solitaire/js/main.js',
  'games/solitaire/icons/icon.svg',
  'games/solitaire/icons/picture.webp',

  'games/gem-digger/index.html',
  'games/gem-digger/css/style.css',
  'games/gem-digger/js/levels.js',
  'games/gem-digger/js/logic.js',
  'games/gem-digger/js/render.js',
  'games/gem-digger/js/main.js',
  'games/gem-digger/icons/icon.svg',
  'games/gem-digger/icons/picture.webp',

  'games/garden-cafe/index.html',
  'games/garden-cafe/css/style.css',
  'games/garden-cafe/js/logic.js',
  'games/garden-cafe/js/main.js',
  'games/garden-cafe/icons/icon.svg',
  'games/garden-cafe/icons/picture.webp',

  'games/train-yard/index.html',
  'games/train-yard/css/style.css',
  'games/train-yard/js/levels.js',
  'games/train-yard/js/logic.js',
  'games/train-yard/js/render.js',
  'games/train-yard/js/main.js',
  'games/train-yard/icons/icon.svg',
  'games/train-yard/icons/picture.webp',

  'games/umbrella-flight/index.html',
  'games/umbrella-flight/css/style.css',
  'games/umbrella-flight/js/logic.js',
  'games/umbrella-flight/js/render.js',
  'games/umbrella-flight/js/main.js',
  'games/umbrella-flight/icons/icon.svg',
  'games/umbrella-flight/icons/picture.webp',

  'games/hidden-things/index.html',
  'games/hidden-things/css/style.css',
  'games/hidden-things/js/scenes.js',
  'games/hidden-things/js/logic.js',
  'games/hidden-things/js/main.js',
  'games/hidden-things/icons/icon.svg',
  'games/hidden-things/icons/picture.webp',

  'games/caterpillar-twist/index.html',
  'games/caterpillar-twist/css/style.css',
  'games/caterpillar-twist/js/levels.js',
  'games/caterpillar-twist/js/logic.js',
  'games/caterpillar-twist/js/render.js',
  'games/caterpillar-twist/js/main.js',
  'games/caterpillar-twist/icons/icon.svg',
  'games/caterpillar-twist/icons/picture.webp',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('rainy-day-games-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          event.waitUntil(caches.open(CACHE).then((cache) => cache.put(request, copy)));
        }
        return response;
      })
      .catch(() => caches.open(CACHE).then((cache) => cache.match(request, { ignoreSearch: true })).then((hit) => hit || Response.error()))
  );
});
