# Handing over Rainy Day Games

For whoever goes on with this project, a person or an AI. [README.md](README.md) says what is where,
[RELEASING.md](RELEASING.md) how it gets to people. This page says how things are done here, and why.
It does not list the games: `games.js` does, and it is always right.

## What it is

One collection of small games for phones first and computers second: a website on GitHub Pages that also works offline,
and an Android app that shows the very same files. No accounts, no ads, no tracking, no server. Everything a player does
stays on their device.

Decisions that hold everything together:

- **Plain files.** HTML, CSS and JavaScript, no build step, no libraries. Every page also opens from a folder.
- **Own work.** Pictures, sounds, names and levels are made here. No brand names or characters of others, also not in the
  search words in `games.js`.
- **Every game stands alone** in `games/<id>/`. What two games need goes to `shared/`.
- **Nobody gets stuck.** Two levels beyond the first unsolved one are open; nearly every puzzle has undo and hints.
  The first press on Hint shows something, the second one does it.
- **Few steps** from opening to playing, and scores that stay on the device.
- **For everybody:** dark mode, reduced motion, keyboard, spoken status (`#live`), upright and lying screens,
  and never colour alone to tell things apart.

## How a game is built

| File | Contents |
| --- | --- |
| `js/logic.js` | The rules without any drawing. Runs in Node and in the page, so it can be tested |
| `js/render.js` | The drawing, in larger games |
| `js/main.js` | Input, game loop, sounds, saving |
| `tests/logic.test.js` | Proves that all levels can be solved, and that the computer players get better from one to the next |

- **Levels** come from a random generator that starts from the level number, so level 12 is the same for everybody. Each
  one is checked by a solver or a robot. Changing a generator changes levels people already have scores for.
- **`shared/shell.js`** does saving, top scores, level list, settings and the result. Its first lines explain the options.
- **Saved games** are in `localStorage` under `<id>-v1`. When the format changes, read the old one too, or count up the version.
- **Computer players** think in a worker made from the text of `logic.js`, so nothing stalls and files still open from a folder.
- **Backgammon** learned by itself: `tools/backgammon.js` plays against itself and writes `js/brain.js`.
- **3D games** use `shared/solid.js`, a small WebGL 2 engine: shapes from coloured triangles, one sun with shadows, water.
  Where WebGL 2 is missing they say so and name the flat game to play instead.
- **Word Wreath** has its words in `js/words.js`. Another language needs another file like it.
- **Pictures** of things and landscapes come from `shared/scenery.js` and `shared/landscape.js`; the village of the menu is made
  by `tools/village.js`.

## Working on it

1. Make a branch.
2. Change something, then run `npm test`. It takes a few minutes and also checks that every game is listed, explained and cached.
3. Run `python3 tools/check.py`: it opens every game in a browser without a network and reports errors.
   `python3 tools/check.py <id> <id>` checks only some of them and saves screenshots.
4. Look at it, upright, lying, dark, and 320 pixels wide. Then try it on a real phone.
5. Merge to `main` and push. That updates the website and releases a new Android app.

For a new game follow the steps in the README, and take a similar game as a pattern: Rain Pipes for a puzzle,
Checkers for a rival, Cloud Breaker for quick hands, Garden Golf 3D for 3D.

## Easy to get wrong

- A new file has to be in the list in `sw.js`, or it is missing offline. `npm test` tells.
- An id in a page may not be one that `shell.js` uses: `next`, `again`, `result`, `target`, `scores`, `level`, `status`, `levels`,
  `live`, `help`, `settings`.
- `Sound.pour()` needs three numbers. An error in the game loop stops the game until the next touch.
- `shared/game.css` draws every `svg` as lines. For a filled picture set `stroke: none` and `fill`.
- Things that move all the time need a still version for reduced motion.
- **The signing key** of the Android app must never get into this public repository. RELEASING.md says where it belongs.
  Without it no update can be installed over the app people have.
- The old repository `water_sort_puzzle` is only kept for its history.

## Open ends

Nothing here is promised; the owner decides.

- **Languages.** All texts are English and stand in the pages and scripts. The first step is to collect them in one file per
  language, best tried with one game and one language.
- **Licence.** There is none yet, so by default nobody else may use the code.
- **Google Play.** Account, app id, name check and a closed test, see RELEASING.md.
- **Optional:** feedback and votes from players, an About page, a puzzle of the day, special levels made by hand.
- **Only a real phone can tell** how fast the 3D games run on older devices, and whether the strength of the hit in golf, the
  speed of Cloud Breaker and the time in Gone Fishing feel right.
