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
- **Boards for two:** Chinese Chess, Shogi and Go share their page (`shared/duel.js`) and all but Go the look-ahead
  (`shared/thinker.js`). A new board game only needs its rules and its pieces.
- **Card games** sit at the family's kitchen table: `shared/cardtable.js` is the table for four, `shared/deck.js` draws Hungarian,
  French and tarokk cards, `shared/family.js` the four characters with their moods and what they say. They think with
  `shared/cardmind.js`: it imagines the hidden cards many times over, never looks at the real ones, and plays each deal to the end.
  A new card game needs its rules and a quick way to play a card. The family also plays Dominoes.
- **Lessons**: `shared/lessons.js` is a small school for one game: somebody of the family explains, asks, and the player answers with a card or
  a button. Tarokk has one (`games/tarokk/js/lessons.js` holds only the steps, a test proves that each can be solved and keeps to the rules).
  `school` in `createCardTable` adds a first deal with open cards and advice; it is not saved and not counted.
- **Tin Gardener** lets a random program lay its own garden (`grow`). `tools/gardens.js` keeps the gardens in which the solver finds no shorter
  program (`PICKS`); the solver writes a program only as far as the robot gets, otherwise there would be far too many.
- **Rails Ahead**: the stationmaster (`plan`, `advise`) plays every level at the speed of a person before anybody gets to see it, and gives the hints.
- **Puffball Push**: everybody in the maze thinks with the same `think`, only `skill` differs; it also leads the player in the tests. After `HURRY`
  seconds the clouds grow, so that no round goes on for ever.
- **Dusty Attic**: a new kind of dust needs its way of moving in `MOVES`, a level in `COMES`, a speed in `PACES` and a picture in `DUST`.
- **Fruit Proofs**: an expression is a list (`norm` puts it in its usual form), `moves` gives all steps the laws allow, `prove` finds the shortest
  proof. A new level is one line in `LEVELS`; its shortest proof goes into `TARGETS`, a test compares them.
- **Mahjong for Four** counts with `away` how many tiles a hand is from mahjong; the others, the hints and the advice all come from `weigh`.
  It has lessons, too.
- **Spider and Free Cells** share `shared/patience.js`. Their `DEALS` are deals that were solved beforehand, and the hint
  comes from a solver, too.
- **`about.html`** holds the privacy policy, too. Keep it true: whoever adds anything that leaves the device has to change it.
- **The name of the game** stands in its header by itself: `shell.js` takes it from the `<title>` of the page.
- **Little Garden** grows with every finished level of any game. `shell.js` counts them under `rainy-day-games-seeds`; Water Sort
  and 2048, which don't use the shell, count for themselves.
- **Garden Guard** has no path: `field` in its rules gives every tile its distance to the cabbages round all that is planted, and visitors
  walk downhill in it. The number in the middle of its `PICKS` is how tough the visitors are.
- **Merchant Road** moves everybody in small steps (`step`). `robotDays` plays each level with five kinds of luck; the robot dodges foxes
  (`dodge`), and with `bold` it drives straight on. The tests want the bold one to be robbed far more often: that is what makes it a game.
- **Amoeba** thinks in rows of five squares (`ROWS`). The owl also looks for wins by fours alone (`chain`), and never allows one.
- **Relatives share code:** Glass Tower uses the rules of Wishing Well, Grumpy Cloud the honeycomb of Cloudburst.
- **When levels are made anew**, the option `renewed` of `shell.js` drops the scores of the old ones once.
- **Numbers that were searched for**, like `PICKS`, are the random starts that gave good levels. After a change of the
  generator they have to be searched again: try starts, keep those that the robot in `logic.js` can solve.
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
5. After adding or renaming a game run `python3 tools/readme.py`, with `pictures` for new pictures in the README.
6. Merge to `main` and push. That updates the website and releases a new Android app.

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
- **Other shops.** itch.io and the Microsoft Store take the website nearly as it is; Steam needs a Windows program round
  it, a fee per app, and a note about pictures and texts made with AI.
- **Optional:** feedback and votes from players, a puzzle of the day, special levels made by hand.
- **Optional:** lessons for the harder card and board games, like those of Tarokk and Mahjong for Four.
- **Optional, trains:** Whistle Stop with trains that can also go backwards, slowly and only from a standstill, with some levels made for
  shunting. And a new, calm game on a much bigger table, perhaps in 3D, where one lays the tracks, bridges and tunnels oneself.
  Try laying tracks with a finger on one small table first.
- **Only a real phone can tell** how fast the 3D games run on older devices, and whether the strength of the hit in golf, the
  speed of Cloud Breaker, the time in Gone Fishing, the pace of Cloudburst and Rainbow Tunnel, the wasps in Honey Paws,
  and tilting the phone in Marble Maze 3D feel right.
