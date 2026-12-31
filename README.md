# Rainy Day Games

A collection of small games for phone and desktop: one website and one Android app.
Plain HTML, CSS and JavaScript, no build step. Open `index.html` to play.

| Folder | Contents |
| --- | --- |
| `index.html`, `games.js`, `css/` | The menu |
| `games/<id>/` | One folder per game |
| `shared/` | Files used by more than one game |
| `android/` | Android app that shows the same files |
| `sw.js` | Offline support |
| `tools/` | Takes the pictures for the menu (`pictures.py`) and draws the village (`village.js`), traces outlines for Dot to Dot (`outlines.py`), lets Backgammon learn (`backgammon.js`), opens every game in a browser without a network (`check.py`) |

## Add a game

1. Create `games/<id>/` with an `index.html` and `icons/icon.svg`. Link back to the menu with
   `../../index.html`.
2. Add it to `games.js`, and its files to the list in `sw.js`. `tools/pictures.py` takes its menu picture.
3. Save progress in `localStorage` under a key that starts with the game's id.
4. If it has tests, add them to `package.json`.

`npm test` checks these steps.

`shared/` has the common look (`game.css`), sounds (`audio.js`) and, for level-based games, saving,
top scores, level list and settings (`shell.js`). Puddle Blocks shows how to use them; Water Sort still
has its own copy of what is in `shell.js`. 2048 has no levels and uses only `wirePage()` from it.

The menu has two views: a village (`shared/village.js`, `shared/village*.svg`) and a list. The first opening is a short
flight that uses the code of the game Umbrella Flight. Drawings for games and landscapes come from `shared/scenery.js`
and `shared/landscape.js`. The 3D games are drawn by `shared/solid.js`, a small WebGL engine.

Who takes over the project starts with [HANDOFF.md](HANDOFF.md).

Seven taps on the title of the menu show a switch for testers: it opens all levels and keeps separate scores.

## Releases

Everything about publishing, for the website, the Android app and Google Play, is in
[RELEASING.md](RELEASING.md). In short: a push to `main` updates the website and releases a new APK.

The font is Bricolage Grotesque, under the SIL Open Font License (`shared/fonts/OFL.txt`).
