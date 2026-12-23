# Working on Vesper Chess with an AI assistant

Vesper is a chess trainer for Windows: a daily plan, puzzles, endgames, openings, bots and a review of your games with a coach. It is built with Electron, React and TypeScript. Engines, reviews and bots run on the player's own PC.

This file is for a coding assistant and the person directing it. It says how the project is laid out, how to check a change and what to leave alone. `README.md` describes what the app does and how its scoring model works. The project itself was built this way, see **Built with AI** in the README, and contributions made with an assistant are welcome.

## Set up

Windows, Node 24 x64 and npm.

```
npm ci
node scripts/setup.mjs
npm start
```

`scripts/setup.mjs` downloads Stockfish from its official release and checks its hash. Add `--gpu` for Lc0 if the PC has an NVIDIA card. Only `scripts/smoke.mjs` needs it. Engines, downloads and builds are not in the repository.

## Check a change

```
npx tsc --noEmit
npm test
node scripts/build.mjs
node scripts/bot-smoke.mjs
node scripts/trainer-smoke.mjs
node scripts/train-smoke.mjs
node scripts/account-smoke.mjs
```

- `npm test` runs the unit tests in `tests/`. Several start the real Stockfish. One needs the GPU engine and skips itself without it.
- The four desktop tests drive the built app. They use their own profile, a window that stays off the screen, and local stand-ins for Lichess, Chess.com, Wikibooks, the puzzle set and the tablebase, so they need no internet and no account. Their screenshots go to `.tmp/`.
- `scripts/smoke.mjs` is a fifth desktop test. It needs the GPU engine.
- GitHub runs all of this except the GPU test on every pull request and then builds the installer.
- Format changed files with `npx prettier --write`.

Change or add a test with every change to logic. A number the app shows needs a measurement, see the rules below.

## Where things are

| Area                         | Files                                                                                                                          |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Main process, requests       | `src/main.ts` checks every request of the window, `src/preload.ts` lists them                                                  |
| Engine processes             | `src/engine.ts`: the pool that runs engine processes side by side, single searches and chains                                  |
| Games and PGN                | `src/game.ts`, saved games in `src/store.ts`                                                                                   |
| Review scoring and labels    | `src/review.ts`                                                                                                                |
| Accuracy and game rating     | `src/accuracy.ts` with its table `src/accuracy.json`, the network `src/level.ts` with its weights `src/level.json`             |
| The review screen            | `src/ui.tsx`, `src/panels.tsx`, `src/board.tsx`, `src/tools.tsx`                                                               |
| Coach facts and words        | `src/explain.ts`, verdicts and moods in `src/voice.ts`, the robot's face in `src/coach.tsx`                                    |
| Move icons, room icons       | `src/badge.tsx`, `src/rooms.tsx`                                                                                               |
| Library                      | `src/library.tsx`, what it shows and filters in `src/shelf.ts`                                                                 |
| Reviews in the background    | `src/inbox.ts`, the quiet review in `src/main.ts`, low priority in `src/engine.ts`                                             |
| Opening trainer              | `src/openings.tsx`, `src/training.ts`, course texts in `src/courses.ts`                                                        |
| Bots                         | `src/rivals.ts` (strength dial), `src/bot-engine.ts`, `src/human.ts`, room in `src/bots.tsx`, portraits in `src/portraits.tsx` |
| What the bots say            | `src/banter.ts` (when, from the board and the bot's own search), the lines in `src/lines.ts`                                   |
| Connected accounts           | `src/accounts.tsx`, what to import in `src/sync.ts`                                                                            |
| Everything from the internet | `src/online.ts`: Lichess, Wikibooks, the puzzle set, the tablebase, Chess.com                                                  |
| Home                         | `src/today.tsx`, plan, streak and advice in `src/progress.ts`                                                                  |
| Puzzles                      | `src/puzzles.tsx`, rating and repeats in `src/tactics.ts`                                                                      |
| Mistakes from own games      | `src/mistakes.ts`, shown inside the puzzle room                                                                                |
| Endgames                     | `src/endgames.tsx`, lessons and tablebase rules in `src/endings.ts`                                                            |
| Logo and Windows icon        | `src/logo.ts`, drawn into the icon by `scripts/generate-icon.mjs`                                                              |
| Updates of an installed copy | `src/updates.ts`, `src/boot.ts`, `scripts/ship.mjs`                                                                            |
| Installer and releases       | `scripts/package.mjs`, `scripts/windows-installer.mjs`, `.github/`                                                             |

## Rules

**Nothing personal leaves the PC or enters the repository.** The window itself is offline. Requests go out only from `src/online.ts`, to the sites named there, and carry only opening moves, a rating range, a puzzle theme, a lesson position or a user name the player typed in. Do not add telemetry, statistics, crash reports or any other request. Tests never use a real account or the player's own data in `%LOCALAPPDATA%\Vesper Chess`. Keep real names, user names, e-mail addresses and paths of anyone's PC out of code, tests, screenshots and commits.

**A review repeats exactly.** The same game with the same settings gives the same review on any PC. Each search runs on one thread with a fixed number of nodes. It starts with a cleared hash, or as part of a chain that does (`Pool.chain`), and speed comes from running searches and chains side by side. How a game is cut into chains depends on the game alone, never on the PC. Do not give a review a time limit or a search more threads. `tests/engine.test.ts` checks this.

**Numbers must be believable.** Accuracy, game rating and bot ratings were fitted to real games. Change a formula or a threshold only with a measurement that shows it got closer, and put the numbers in the pull request. `scripts/fit-accuracy.ts` learns the table in `src/accuracy.json`, `scripts/train-level.py` the network in `src/level.json` and `scripts/fit-rating.ts` how the two make a game rating. Each prints how it does on players it never saw. `scripts/bot-elo.ts` measures the bots and `scripts/consistency.ts` the stability of a review. The games they need are collected by `scripts/collect-accuracy.mjs` and scored by `scripts/measure-accuracy.ts`, or come from the Lichess database with `scripts/collect-lichess.py` and `scripts/pack-lichess.ts`. They stay out of the repository. `src/level.ts` and `scripts/train-level.py` describe a move in the same way and in the same order: change both or none, train again, and `tests/level.test.ts` will tell whether they still agree. `docs/research.md` lists the published work the model rests on, and what was tried and left alone.

**It works on a small PC.** Nothing may refuse to run on a PC with two processors. GitHub's machine is several times slower than a desktop, and its speed changes from one run to the next by a factor of two. A review is a fixed amount of engine work, so it takes minutes there: a test that waits for a review, or for a line the engine builds move by move, uses `patience` from `scripts/test-window.mjs`, and everything else waits by `moment`. Never write a short fixed limit into a test. To try a test on two processor threads, run `cmd /c "start /affinity 3 /wait /b node scripts/bot-smoke.mjs"`.

**Interface text is short.** No subtitles, hints, tips or captions that explain what is already on screen. The coach says one or two short sentences, to “you” when it knows the side, and only what the board or an engine line shows. The bots talk like people.

**Artwork and data are original or licensed.** Say where anything new comes from in `NOTICES.md`, with its license. Art made with an AI tool is fine: say that it was. Nothing taken from another chess product.

**The window stays locked down.** It is sandboxed and has no Node access. Whatever it asks of the main process goes through `src/preload.ts` and is checked in `src/main.ts`. Check every new request the same way, and load nothing remote into the window.

**Names.** A logic file and its screen never share a name (`tactics.ts` and `puzzles.tsx`), because the bundler and the type checker would pick different ones.

**After changing an endgame lesson** run `npx tsx scripts/check-endgames.ts`, which plays every lesson against the real tablebase. Rebuild the bots' opening data with `scripts/learn-games.ts` and `scripts/learn-players.ts`.

## Pull requests

- One change, one branch, one pull request against `main`. Nobody pushes to `main`.
- Say what changed and why, which checks you ran, and that an assistant wrote or helped with it. You answer for what you send: read the diff and run the tests yourself. A `Co-Authored-By` line for the assistant is welcome.
- Update `README.md` when the app behaves differently afterwards, and `NOTICES.md` when something from outside comes in.
- A merge into `main` publishes a release when the version in `package.json` is new. The maintainer raises the version. Leave it alone in a contribution.
