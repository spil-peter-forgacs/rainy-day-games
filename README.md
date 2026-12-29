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

## Add a game

1. Create `games/<id>/` with an `index.html` and `icons/icon.svg`. Link back to the menu with
   `../../index.html`.
2. Add it to `games.js`, and its files to the list in `sw.js`.
3. Save progress in `localStorage` under a key that starts with the game's id.
4. If it has tests, add them to `package.json`.

`npm test` checks these steps.

`shared/` has the common look (`game.css`), sounds (`audio.js`) and, for level-based games, saving,
top scores, level list and settings (`shell.js`). Puddle Blocks shows how to use them; Water Sort still
has its own copy of what is in `shell.js`. 2048 has no levels and uses only `wirePage()` from it.

## Releases

- **Website:** GitHub Pages, from `main`, `/ (root)`.
- **Android:** `.github/workflows/android.yml` builds an APK on every push to `main` and publishes it
  as a release. It needs the repository secrets `SIGNING_KEY` (base64 PKCS12 keystore, alias
  `watersort`) and `SIGNING_PASSWORD`. Never commit the key.

The font is Bricolage Grotesque, under the SIL Open Font License (`shared/fonts/OFL.txt`).
