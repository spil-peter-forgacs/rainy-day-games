# Releasing Rainy Day Games

Last checked: 30 December 2026. Google changes its rules now and then, so follow the links before
you act on a rule below.

| Where | What people get | How it updates |
| --- | --- | --- |
| [Website](https://spil-peter-forgacs.github.io/rainy-day-games/) | All games in the browser, also as a home-screen app | By itself, after a push to `main` |
| [APK](https://github.com/spil-peter-forgacs/rainy-day-games/releases/latest/download/rainy-day-games.apk) | The Android app as a file | New release after a push to `main`; people install it by hand |
| Google Play | The Android app from the store | Not set up yet, see below |

## Everyday release

1. Work on a branch, never directly on `main`.
2. Test: open `index.html`, and run `npm test`.
3. Merge the branch into `main` and push.
4. After about two minutes, check the [Actions tab](https://github.com/spil-peter-forgacs/rainy-day-games/actions).
   Both runs should be green: *pages build and deployment* (website) and *Android* (app).

The version number counts up by itself (`1.0.<build number>`).

**Test a branch on a phone before it goes live:** in the Actions tab open *Android*, choose *Run
workflow*, and pick the branch. When it is done, open the run and download `rainy-day-games-apk`
under *Artifacts*. It is a zip with the APK inside. This does not publish anything.

**Undo a bad release:** `git revert <commit>` on `main` and push. That is a new, higher version, which
Android needs: it does not install an older version over a newer one.

## The two Android files

| File | For | Where to find it |
| --- | --- | --- |
| `rainy-day-games.apk` | Installing directly on a phone | [Releases](https://github.com/spil-peter-forgacs/rainy-day-games/releases) |
| `rainy-day-games.aab` | Uploading to Google Play only; phones cannot open it | Actions tab → latest *Android* run on `main` → *Artifacts* → `rainy-day-games-aab-for-google-play` |

GitHub deletes artifacts after a while (90 days by default). Run the workflow again to get a new one.

## The signing key

Android only accepts an update that is signed with the same key as the installed app.

- The build reads it from two repository secrets (Settings → Secrets and variables → Actions):
  `SIGNING_KEY`, a base64-encoded PKCS12 keystore with the alias `watersort`, and `SIGNING_PASSWORD`.
- GitHub never shows a secret again, so **keep your own backup** of both, outside this repo.
- Never commit the key. The repo is public.
- Without the key, nobody who has the APK can get an update any more.

## Google Play, first time

Expect about four weeks, mostly waiting.

### Decide first, because it cannot be changed later

- [ ] **App ID.** Now `io.github.spilpeterforgacs.rainydaygames` in `android/build.gradle`. It is
      visible in the store address and is fixed after the first upload.
- [ ] **Signing key.** Google signs the app that people download. Choose to give Google the existing
      key if people with today's APK should be able to update to the store version. With a new key
      from Google they must uninstall first and lose their progress.
      ([Play App Signing](https://support.google.com/googleplay/android-developer/answer/9842756))
- [ ] **Name.** Check that "Rainy Day Games" and the names of the games are free to use.

### Steps

1. [ ] **Developer account.** Sign up in the [Play Console](https://play.google.com/console/signup).
       One-time fee of US$25, and Google checks your identity.
       ([Steps](https://support.google.com/googleplay/android-developer/answer/6112435))
       Look closely at which of your contact details Google makes public.
2. [ ] **Create the app** in the console: name, language, "Game", "Free". A free app cannot become a
       paid app later.
3. [ ] **Store page:** short and full description, icon of 512 × 512, feature graphic of 1024 × 500, and
       phone screenshots.
4. [ ] **Forms:** privacy policy (`about.html#privacy` on the website), data safety, age rating, target audience, ads.
       Today the app collects nothing, has no ads and has no internet permission.
5. [ ] **Internal test:** upload the `.aab` and install it on your own phone through the store.
6. [ ] **Closed test:** new personal accounts need at least 12 testers who stay in for 14 days in a row.
       Invite 15 to 20, because the count must not drop below 12.
       ([Rules](https://support.google.com/googleplay/android-developer/answer/14151465))
7. [ ] **Apply for production** and answer the questions about the test. Google usually needs up to a
       week.
8. [ ] **Release.** Start with a small percentage of users if the console offers it.

### Every update after that

1. Do an everyday release as described above.
2. Download the `.aab` from the *Android* run on `main`.
3. In the Play Console: *Production* → *Create new release* → upload it, add a line about what is new,
   and send it for review.

## When something goes wrong

| What you see | What to do |
| --- | --- |
| The website shows the old version | Close and reopen the page once; the offline copy is refreshed in the background |
| "App not installed" on the phone | The installed app has another key, or is newer. Uninstall it first (this deletes progress) |
| No new release after a push | Open the run in the Actions tab. If it warns about `SIGNING_KEY`, the secrets are missing |
| *Test* fails in the build | Run `npm test`; it often is a new file that is missing in the list in `sw.js` |
| Google Play says the version code is already used | Run the workflow again: every run gets a new number |
