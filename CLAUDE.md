# Vesper Chess

Private Windows chess trainer for a player who wants to reach candidate master. Engines, reviews and bots run locally. Opening lessons, puzzles and endgame verdicts are fetched and not stored. Only moves, a rating range, a theme or a lesson position are ever sent. Electron, React and TypeScript. Start with `README.md`. `HANDOFF-CLAUDE.md` holds older history.

## Delivering changes

The app is installed on this PC and updates itself. After every finished change run:

```
node scripts/ship.mjs "What changed, in a few words"
```

It raises the version, runs the type check, unit tests and five desktop tests, then publishes to `release/updates`. Add `--minor` for a release with new features.

The user also gives the app to a friend. `npm run share` builds `release/share/Vesper-Chess-Setup-x64.msi` for that: current code, no update folder, no path of this PC, Stockfish only. That copy cannot update itself, so after a release the friend needs a new installer. Never put anything from the user's own data or their account names into code, tests or installers. The installed app checks that folder at startup and every 20 seconds. The text is shown to the user after the update, so write it for them. Call `node` directly, because `npm.cmd` breaks quoted text in Git Bash.

When Electron or an engine file changes, the script stops. Run `npm run installer`, then install `release/Vesper-Chess-Setup-x64.msi`.

Never edit the user's data in `%LOCALAPPDATA%\Vesper Chess`. Tests use their own profiles.

## Where things are

| Area                      | Files                                                                                                                          |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Review scoring and labels | `src/review.ts`                                                                                                                |
| Accuracy and game rating  | `src/accuracy.ts`, learned table in `src/accuracy.json`                                                                        |
| The robot coach's face    | `src/coach.tsx`                                                                                                                |
| Move icons, room icons    | `src/badge.tsx`, `src/rooms.tsx`                                                                                               |
| Coach facts and words     | `src/explain.ts`: one or two short sentences, to “you” when the side is known. Only what the board or an engine line shows     |
| Coach verdicts and moods  | `src/voice.ts`                                                                                                                 |
| Library                   | `src/library.tsx`, what it shows and filters in `src/shelf.ts`                                                                 |
| Reviews in the background | `src/inbox.ts`, the quiet review in `src/main.ts`, low priority in `src/engine.ts`                                             |
| Opening trainer           | `src/openings.tsx`, `src/training.ts`, `src/online.ts` (Lichess, Wikibooks), course texts in `src/courses.ts`                  |
| Bots                      | `src/rivals.ts` (strength dial), `src/bot-engine.ts`, `src/human.ts`, room in `src/bots.tsx`, portraits in `src/portraits.tsx` |
| What the bots say         | `src/banter.ts` (when, from the board and the bot's own search), the lines in `src/lines.ts`                                   |
| Connected accounts        | `src/accounts.tsx`, what to import in `src/sync.ts`, the two sites in `src/online.ts`                                          |
| Logo and Windows icon     | `src/logo.ts`                                                                                                                  |
| Home                      | `src/today.tsx`, plan, streak and advice in `src/progress.ts`                                                                  |
| Puzzles                   | `src/puzzles.tsx`, rating and repeats in `src/tactics.ts`, sources in `src/online.ts`                                          |
| Mistakes from own games   | `src/mistakes.ts`, shown inside the puzzle room                                                                                |
| Endgames                  | `src/endgames.tsx`, lessons and tablebase rules in `src/endings.ts`                                                            |
| Updates                   | `src/updates.ts`, `src/boot.ts`, `scripts/ship.mjs`                                                                            |

Rebuild data with `scripts/learn-games.ts` and `scripts/learn-players.ts`. Accuracy and game rating are calibrated with `scripts/collect-accuracy.mjs`, `measure-accuracy.ts` and `fit-accuracy.ts`, and `measure-rating.ts` shows how far a game rating is from real ratings. Measure bots with `scripts/bot-elo.ts` and review stability with `scripts/consistency.ts`. After adding or changing an endgame lesson, run `npx tsx scripts/check-endgames.ts`, which plays every lesson against the real tablebase.

A logic file and its screen never share a name (`tactics.ts` and `puzzles.tsx`), because the bundler and the type checker would pick different ones.

The project is on GitHub. Work on a branch and open a pull request for every change; never push to `main`. Merging is the owner's step. A merge into `main` runs `.github/workflows/release.yml`, which tests, builds the installer and publishes a release tagged `v` plus the version in `package.json`, unless that tag exists. `scripts/ship.mjs` raises the version when it publishes to the app installed on this PC, so commit that change in the same pull request. Commit as the GitHub login with its noreply address, as the repository is set up, and keep names, e-mail addresses, paths of this PC and anything from `%LOCALAPPDATA%\Vesper Chess` out of commits. The main desktop test, `scripts/smoke.mjs`, needs the GPU engine and only runs here. The other four run on GitHub too.

GitHub's machine has two processors and is several times slower than this PC. A review is a fixed amount of engine work, so it takes minutes there: a test that waits for one uses `patience` from `scripts/test-window.mjs`, never a short fixed limit. Nothing in the app may refuse to work on a small PC either. To see how a test behaves there before pushing, run it on two processor threads: `cmd /c "start /affinity 3 /wait /b node scripts/bot-smoke.mjs"`.

Another assistant sometimes works in this folder. Check file dates before large edits and keep its changes. Use original or licensed artwork only. Keep interface text short: no subtitles, hints, tips or captions that explain what is already on screen. The desktop tests run in a window off the screen (`--vesper-test`), so they can run while the PC is in use.
