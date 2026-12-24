# Prisoner 15

A minimal, offline Android morning routine: push-ups and squats, never more than 15 minutes. No account, no network permission, no libraries.

- Normal push-ups and squats in rounds. The first 2 rounds are easier (warm-up half), the rest a little longer. Moderate and light days alternate by what you really did; Sunday is 2 easy rounds.
- Energy: Exhausted (2 easy rounds), Normal (4 by default; Setup offers 3 to 6) and Strong (one more). A session that does not fit in 15 minutes gets shorter rests, then fewer rounds.
- One-sided exercises (uneven push-ups, Bulgarian split squats) are an option in Setup, off by default. When on, they are done in pairs with equal repetitions on both sides.
- The last push-up set of a moderate day is open ("15+"): the target is enough, clean repetitions past it count.
- Push-ups are counted by touching the marked pad with your nose (counted at first contact), by the proximity sensor, or both. Squats are counted aloud at a steady pace, so nothing has to be tapped (Setup: off, normal, slow).
- Targets come from your own capacities. They rise slowly when moderate sessions are clean, faster when they feel easy, and go down after two short or hard sessions or after a week or more off.
- Short sessions are stored as work done. The session ends by itself at 15:00.
- Two tabs, Strength and Run. Run: Galloway run-walk-run with a step plan (15/45 s up to 5 min / 30 s). Two comfortable runs of 20+ minutes move one step up. The timer speaks "Run" and "Walk" with the screen off, keeps going past the target until you stop, and lowers your music only while it speaks. Running every second day is suggested, never required.

- Comeback: the home screen shows where your numbers started and where they are, a test day is offered every four weeks, a missed day preselects the short session, Sunday gives one sentence about the week, and Setup saves or loads a backup file of your history.

- Workout voice: counts 3, 2, 1 into the first set, announces round, exercise, side and target, and gives one short tension cue; Setup can switch it off.

- Path (a section of Record, only with one-sided exercises on): six steps from the uneven push-up to the one-arm push-up, and from the Bulgarian split squat to the pistol. You move up by choice once the capacity reaches 10; the capacity then restarts at half. The home screen has one message line: the first of resume, test day, missed day, next step, Sunday sentence, milestone, comeback.

## Releases

Every build is published as a GitHub Release with the signed APK attached. It is automatic: pushing a tag like `v0.8.0` (equal to `versionName` in `app/AndroidManifest.xml`) runs `.github/workflows/release.yml`, which runs the engine and screen tests, builds, checks the signing key and version, and publishes the release. Release notes come from `docs/releases/vX.Y.Z.md`.

One-time setup, in the repository's Settings, Secrets and variables, Actions, New repository secret:

- `KEYSTORE_B64`: the keystore file from the private `apk-signing-keys` repository (`apk-prisoner-15/prisoner15.keystore`) as base64. On Linux or macOS: `base64 -w0 prisoner15.keystore` (macOS: `base64 -i prisoner15.keystore`). On Windows PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("prisoner15.keystore"))`.
- `KS_PASS`: the value after `KS_PASS=` in `apk-prisoner-15/signing.env` in the same repository.

Phone-only alternative: one secret, `KEYS_TOKEN`, a fine-grained personal access token (github.com, Settings, Developer settings) with read-only Contents access to `jacekkotowski/apk-signing-keys`. The workflow then reads the keystore and password from that repository, so `KEYSTORE_B64` and `KS_PASS` are not needed.

To release without pushing a tag: Actions tab, Release, Run workflow, enter the version (for example `0.8.0`). Tick dry run to test, build and check the signature without publishing anything.

## Layout

- `app/assets/engine.js`: the training plan, progression, repetition detector and statistics. Pure functions.
- `app/assets/index.html`: the interface, shown in a WebView.
- `app/src/pl/prisoner15/`: `RunService` (run-walk timer, speech), `MainActivity` (WebView, proximity sensor, tones, vibration), `Reminder` (morning notification with snooze).

## Build

Hand-built, no Gradle: aapt2, javac, d8, zipalign, apksigner from Android SDK build-tools 36.0.0 and platform android-36.

    printf 'KS_FILE=/path/to/prisoner15.keystore\nKS_PASS=...\n' > signing.env
    ./build.sh

The keystore is never committed. Updates install over an older build only when signed with the same key.

## Tests

    node tests/engine.test.js
    node tests/ui.js        # needs Playwright; the Release workflow runs both
