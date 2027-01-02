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
node scripts/feature-smoke.mjs
```

- `npm test` runs the unit tests in `tests/`. Several start the real Stockfish. One needs the GPU engine and skips itself without it.
- `scripts/feature-smoke.mjs` runs every file in `scripts/checks`, or only those you name: `node scripts/feature-smoke.mjs puzzle-rush endgames`. Each file checks one feature in an app of its own with a fresh profile. The head of the script says what a check can use. `season: true` fills the library with the thirty reviewed games of `tests/season.ts`.
- The first start and the weekly backup are off in tests. A check asks for them with `env: { VESPER_ASKS: "welcome,weekly" }`.
- The five desktop tests drive the built app. They use their own profile, a window that stays off the screen, and local stand-ins for Lichess, Chess.com, Wikibooks, the puzzle set and the tablebase, so they need no internet and no account. Their screenshots go to `.tmp/`.
- `scripts/smoke.mjs` is a sixth desktop test. It needs the GPU engine.
- `node scripts/update-smoke.mjs` checks updates in the built app, from a folder and from a local stand-in for GitHub. Run it after touching `src/updates.ts`, `src/releases.ts`, `src/boot.ts` or `src/home.ts`.
- GitHub runs all of this except the last two on every pull request, side by side on several machines, and builds the installer.
- Format changed files with `npx prettier --write`.

Change or add a test with every change to logic. A number the app shows needs a measurement, see the rules below.

## Where things are

| Area                                 | Files                                                                                                                                                                                                                  |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Main process, requests               | `src/main.ts` checks every request of the window, `src/preload.ts` lists them                                                                                                                                          |
| The look                             | `docs/design.md` has the rules, `src/frame.ts` measures the window, `src/base.css` has colors and letters, `src/kit.tsx` the parts of every page, `src/ui.tsx` the bar and the rooms                                   |
| Engine processes                     | `src/engine.ts`: the pool that runs engine processes side by side, single searches and chains                                                                                                                          |
| Games and PGN                        | `src/game.ts`, saved games in `src/store.ts`, what may change in them in `src/keeping.ts`                                                                                                                              |
| Review scoring and labels            | `src/review.ts`, sacrifices in its `facts`, `offers` and `acceptance`                                                                                                                                                  |
| What a score is worth, book moves    | `src/odds.ts` (by the rating of the players), `src/theory.ts` with `assets/theory.json`, learned by `scripts/learn-theory.ts`                                                                                          |
| Accuracy and game rating             | `src/accuracy.ts` with its network `src/accuracy.json` and the scale of the game rating in `src/rating.json`, the network `src/level.ts` with its weights `src/level.json`                                             |
| The review                           | `src/study.tsx` is the page, the summary and its numbers in `src/panels.tsx`, game details and another review in `src/game-menu.tsx`, the board in `src/board.tsx`, settings in `src/tools.tsx`                        |
| Graph and lines of the review        | `src/timeline.tsx`, `src/ways.tsx`, which moves they show in `src/moments.ts`                                                                                                                                          |
| What the coach says about a move     | `src/talk.ts`, habits for next time in `src/habits.ts`, the story of a game in `src/recap.ts`, verdicts and moods in `src/voice.ts`, the robot's face in `src/coach.tsx`                                               |
| A key moment in steps, guided review | `src/steps.ts` (which steps, what the board plays, the arrow), shown by `src/coach-panel.tsx`                                                                                                                          |
| Practice in a review                 | `src/refute.ts`: what the board and the coach show after a wrong try, without the better move                                                                                                                          |
| Taken pieces                         | `src/spoils.tsx`, beside the players of a game and of a review                                                                                                                                                         |
| Lines beside the game                | `src/strands.ts`, below the rows of `src/score.tsx`. The time beside a move is `timesOf` in `src/pace.ts`                                                                                                              |
| Moves typed on the keyboard          | `src/typing.ts`, connected in `src/board.tsx`                                                                                                                                                                          |
| What the coach remembers             | `src/memory.ts`, counted from the causes in `src/weakness.ts`                                                                                                                                                          |
| What the coach sees on the board     | `src/sense.ts` (threats, pins, weak pieces), `src/squares.ts` (what a square is good for), `src/explain.ts` (what a move does)                                                                                         |
| How moves are written                | `src/notation.ts` (numbers and rows), the score sheet in `src/score.tsx`                                                                                                                                               |
| Move icons, signs                    | `src/badge.tsx`, `src/art.tsx`                                                                                                                                                                                         |
| Library                              | `src/library.tsx`, the band above the list in `src/shelf-band.tsx`, what it shows, filters and adds up in `src/shelf.ts`                                                                                               |
| Reviews in the background            | `src/inbox.ts`, the quiet review in `src/main.ts`, low priority in `src/engine.ts`                                                                                                                                     |
| Opening trainer                      | `src/openings.tsx`, `src/training.ts`, course texts in `assets/courses.json`, read by `src/courses.ts`                                                                                                                 |
| Own openings and learned lines       | `src/my-openings.ts`                                                                                                                                                                                                   |
| Opponents who leave the line         | `src/detour-room.tsx`, the replies in `src/detour.ts`                                                                                                                                                                  |
| Opening texts and plans              | `src/lessons.ts` finds the text for a position, `src/plans.ts` reads plans off the board                                                                                                                               |
| Bots                                 | `src/rivals.ts` (strength dial), `src/bot-engine.ts`, `src/human.ts`, room in `src/bots.tsx`, posters, faces and colors in `src/figures.tsx`                                                                           |
| What the bots say                    | `src/banter.ts` (when, from the board and the bot's own search), the lines in `src/lines.ts`                                                                                                                           |
| What weak bots overlook              | `src/oversight.ts`, used by `chooseReply` in `src/bot-engine.ts`                                                                                                                                                       |
| How long a bot takes                 | `src/tempo.ts`                                                                                                                                                                                                         |
| Rating against the bots, Echo        | `src/ladder.ts`, `mirrorAt` in `src/rivals.ts`                                                                                                                                                                         |
| Coach beside a bot game              | `src/aside.ts` (when he warns and his words), shown in `src/bots.tsx`                                                                                                                                                  |
| Talk after a bot game                | `src/afterwards.ts`                                                                                                                                                                                                    |
| Premoves                             | `src/premove.ts` (how pieces move, the board as planned), the `ahead` prop of `src/board.tsx`, played in `src/bots.tsx`                                                                                                |
| Draw offers                          | `src/truce.ts` (the answer, a table for each character, the pause after a no, its own offers, when it resigns), words in `src/lines.ts`                                                                                |
| Play from here                       | the sheet `src/here-sheet.tsx`, `matchFrom` in `src/match.ts`, `takeUp` in `src/bots.tsx`                                                                                                                              |
| Connected accounts                   | `src/accounts.tsx`, what to import in `src/sync.ts`                                                                                                                                                                    |
| All games of an account              | `src/history.ts` (one step back at a time), shown in `src/accounts.tsx`                                                                                                                                                |
| A PGN file with many games           | `src/collection.ts` takes it apart and finds games the library has. `quiet` on a game keeps it out of the background reviews                                                                                           |
| Games added by hand                  | `src/add-games.tsx`, a position set up on the board in `src/editor.tsx`                                                                                                                                                |
| First start                          | `src/welcome.tsx`, the answers and what follows from them in `src/student.ts`                                                                                                                                          |
| Window, messages, idle engines       | `src/window-state.ts`, `src/notices.ts`, `src/idle.ts`; when reviews wait in `src/attention.ts`                                                                                                                        |
| Everything from the internet         | `src/online.ts`: Lichess, Wikibooks, the puzzle set, the tablebase, Chess.com                                                                                                                                          |
| Home                                 | `src/today.tsx`, what it picks for the day in `src/day.ts`, plan, streak and advice in `src/progress.ts`                                                                                                               |
| Weak spots                           | the cause of a costly move and the ranking in `src/weakness.ts`, shown on Home and on the Mistakes page                                                                                                                |
| Progress room                        | `src/insights.tsx`, the student's games as its pages read them in `src/games.ts`                                                                                                                                       |
| Overview page of Progress            | `src/trend-page.tsx`, the numbers in `src/trends.ts`, the chart and its small figures in `src/chart.tsx`                                                                                                               |
| Mistakes page of Progress            | `src/mistake-page.tsx`, the counts in `src/ledger.ts`                                                                                                                                                                  |
| Opponents page of Progress           | `src/duel-page.tsx`, both sides and turned games in `src/duel.ts`, after a loss and late hours in `src/rhythm.ts`                                                                                                      |
| What the coach says on Home          | `src/greeting.ts`                                                                                                                                                                                                      |
| The road to candidate master         | `src/road.ts` (its four parts, stops and words), drawn by `src/road-board.tsx` on Home and on the Goal page `src/goal-page.tsx`                                                                                        |
| Week page of Progress                | `src/week-page.tsx`, what a week holds and its advice in `src/week.ts`                                                                                                                                                 |
| Openings page of Progress            | `src/opening-report.tsx`, what it reads out of the games in `src/repertoire.ts`                                                                                                                                        |
| Time page of Progress                | `src/time-report.tsx`, thinking times, thresholds and time trouble in `src/pace.ts`                                                                                                                                    |
| Puzzles                              | `src/puzzles.tsx`, the panel beside a puzzle in `src/puzzle-side.tsx`, rating, repeats and day counts in `src/tactics.ts`                                                                                              |
| Kept stock of puzzles                | `src/stash.ts`, the only way the rooms get puzzles                                                                                                                                                                     |
| Hints and the walk through a puzzle  | `src/hints.ts` asks the question, `src/walk.ts` writes the coach's sentences                                                                                                                                           |
| What hangs here, Tactic or not       | `src/hang-room.tsx`, `src/tactic-room.tsx`, both choose their positions in `src/scan.ts`                                                                                                                               |
| Mistakes from own games              | `src/mistakes.ts`, shown inside the puzzle room                                                                                                                                                                        |
| Puzzle rush                          | `src/rush-room.tsx`, rules, levels and the stock of fetched puzzles in `src/rush.ts`                                                                                                                                   |
| Guess the move                       | `src/guess-room.tsx`, points, coach sentence and saves in `src/classics.ts`, games in `assets/classics.json`                                                                                                           |
| Board vision                         | `src/vision-room.tsx` (start), `src/vision-timed.tsx` (60-second rounds), `src/vision-follow.tsx` (the game without pieces), `src/vision-board.tsx` and `src/vision-bits.tsx` (shared parts), logic in `src/vision.ts` |
| Endgames                             | `src/endgames.tsx` plays a lesson, `src/endgame-list.tsx` is the list, lessons and tablebase rules in `src/endings.ts`                                                                                                 |
| Endgames of own games                | `src/own-endgames.ts`, in the shape of a lesson                                                                                                                                                                        |
| Sounds                               | `src/tones.ts` makes the samples, `src/hear.ts` decides which sound a move has and when a clock is low, `src/sound.ts` plays them                                                                                      |
| General page of Settings             | `src/general.tsx` with `src/general-rows.tsx`, `src/sound-settings.tsx`, `src/backup-settings.tsx` and `src/update-settings.tsx`                                                                                       |
| Backup and restore                   | `src/backup.ts` (the file), `src/backup-store.ts` (the browser's stores), `src/backup-files.ts` (the disk, main process)                                                                                               |
| Weekly backup                        | `src/backup-weekly.ts` (main process), asked for by `src/ui.tsx`                                                                                                                                                       |
| Look of the piece pictures           | `scripts/pieces.mjs` draws it into them during the build                                                                                                                                                               |
| Logo and Windows icon                | `src/logo.ts`, drawn into the icon by `scripts/generate-icon.mjs`                                                                                                                                                      |
| Updates of an installed copy         | `src/updates.ts` (versions on the disk), `src/releases.ts` (from GitHub), `src/bundle.ts` (the archive), `src/boot.ts`, `src/home.ts`, `scripts/ship.mjs`, `scripts/bundle.mjs`                                        |
| Installer and releases               | `scripts/package.mjs`, `scripts/windows-installer.mjs`, `.github/`                                                                                                                                                     |

## Rules

**Nothing personal leaves the PC or enters the repository.** The window itself is offline. Requests go out only from `src/online.ts`, to the sites named there, and from `src/releases.ts`, which asks the repository the copy was built from for a newer version and sends nothing but the address. Those of `src/online.ts` carry only opening moves, a rating range, a puzzle theme, a lesson position or a user name the player typed in. Do not add telemetry, statistics, crash reports or any other request. Tests never use a real account or the player's own data in `%LOCALAPPDATA%\Vesper Chess`. Keep real names, user names, e-mail addresses and paths of anyone's PC out of code, tests, screenshots and commits.

**A review repeats exactly.** The same game with the same settings gives the same review on any PC. Each search runs on one thread with a fixed number of nodes. It starts with a cleared hash, or as part of a chain that does (`Pool.chain`), and speed comes from running searches side by side. In the deeper look every move is a chain of its own. Do not give a review a time limit or a search more threads. `tests/engine.test.ts` checks this.

**Numbers must be believable.** Accuracy, game rating and bot ratings were fitted to real games. Change a formula or a threshold only with a measurement that shows it got closer, and put the numbers in the pull request. `scripts/train-accuracy.py` teaches the network in `src/accuracy.json`, `scripts/train-level.py` the one in `src/level.json`, and `scripts/fit-rating.ts` fits the scale in `src/rating.json` to the reports in `scripts/game-ratings.json`. Each prints how it does on players or reports it never saw. `scripts/bot-elo.ts` measures the bots and `scripts/consistency.ts` the stability of a review. The games they need are collected by `scripts/collect-accuracy.mjs`, scored by `scripts/score-games.ts` and packed by `scripts/pack-accuracy.ts`, or come from the Lichess database with `scripts/collect-lichess.py` and `scripts/pack-lichess.ts`. They stay out of the repository. `src/level.ts` and `scripts/train-level.py` describe a move in the same way and in the same order: change both or none, train again, and `tests/level.test.ts` will tell whether they still agree. `tests/model.test.ts` does the same for the accuracy. `docs/research.md` lists the published work the model rests on, and what was tried and left alone.

**It works on a small PC.** Nothing may refuse to run on a PC with two processors. GitHub's machine is several times slower than a desktop, and its speed changes from one run to the next by a factor of two. A review is a fixed amount of engine work, so it takes minutes there: a test that waits for a review, or for a line the engine builds move by move, uses `patience` from `scripts/test-window.mjs`, and everything else waits by `moment`. Never write a short fixed limit into a test. To try a test on two processor threads, run `cmd /c "start /affinity 3 /wait /b node scripts/bot-smoke.mjs"`.

**Interface text is short.** No subtitles, hints, tips or captions that explain what is already on screen. The coach and the opening lessons are the exception: there the text is the content. The bots talk like people.

**The coach talks like a person and is never wrong.** It says what the move does, what the other side threatens or answers, why the better move is better, and how it fits the game so far, in up to about five sentences. It says “you” when it knows the side. Every statement is checked on the board or follows an engine line, and the rules at the top of `src/talk.ts` say how. If a reason is also true for the other move, it is no reason. When there is nothing worth saying, it says less. `tests/coach.test.ts` reads every move of thirty games. After a change to the rules, read some of the new texts yourself with the board next to them.

**Moves are written as on a score sheet**: a number, White's move, Black's move, one row for each pair (`src/score.tsx`), and in running text “12. Bxg5 Bb4+” (`written` in `src/notation.ts`).

**Artwork and data are original or licensed.** Say where anything new comes from in `NOTICES.md`, with its license. Art made with an AI tool is fine: say that it was. Nothing taken from another chess product.

**The window stays locked down.** It is sandboxed and has no Node access. Whatever it asks of the main process goes through `src/preload.ts` and is checked in `src/main.ts`. Check every new request the same way, and load nothing remote into the window.

**Names.** A logic file and its screen never share a name (`tactics.ts` and `puzzles.tsx`), because the bundler and the type checker would pick different ones.

**A backup holds everything.** Whatever is saved in `localStorage` or the `studies` store is part of a backup without further work. A value that only makes sense on one PC gets a key that begins with `pc.` and stays there. A backup is JSON, so what JSON cannot hold needs care in `gameOf` of `src/backup.ts`: the rows of a stopped review have gaps, for example. A new field of a review that a screen cannot do without gets a check there too. Do not raise the version of the IndexedDB database: an update that fails goes back to the version before it, which could not open it any more.

**Updates keep their formats.** `update.json`, `state.json`, `release.json` and the list of a release are read by the `boot.cjs` that came with the installer, which no update replaces.

**The app has one look.** `docs/design.md` says how a page is made: the board is as tall as the window, the panel goes on where its lines end, one yellow field is the next thing to do. Read it before you change or add a page, and build with the parts of `src/kit.tsx`.

**Everything fits the smallest window.** That is 1060 x 720 with its frame, which leaves 1044 x 681 for the page. No page ever scrolls there, only lists do, also with two connected accounts and an error showing. Every feature check asks `misfits` of `scripts/test-window.mjs`, which names whatever is cut off, half visible or over the edge. In a feature check `size(w, h)` gives a page 16 x 39 larger than asked, so ask for less, as `scripts/checks/library.mjs` does.

**Drawing stays cheap.** A CSS `filter` costs the graphics card a pass for every element in every frame. A screen may show two hundred pieces, so nothing on a board or a small diagram gets one. Put the look into the picture instead, in `scripts/pieces.mjs`. A list that scrolls next to a board needs a solid `background-color`, or the browser draws the whole window again at every step: see `.scroller` in `src/kit.css`. A picture that is costly to draw and sits on something that changes gets `will-change: transform`. Never put that on text, which loses its sharp edges, or on `.board`, because a dragged piece is placed against the window.

**A large library stays quick.** `p`, `last` and `accuracy` of a card in `src/shelf.ts`, and `accuracy` and `rating` in `src/progress.ts` and `src/games.ts`, are worked out when they are read. Do not copy these objects with a spread, and do not read those fields for every game of the library.

**`sans`, `ucis` and `clocks` of a game in `src/games.ts` are read when asked for.** The same goes for them: no spread. `npx tsx scripts/bench-progress.ts` says how long each page of Progress takes with 300 games.

**The date of a game is not always when it was played.** A pasted game has the day it was added. Use `moment()` from `src/rhythm.ts` for anything about hours.

**Not every move of a game is the student's.** A bot game may start from its own FEN (`Match.fen`) and may be taken up from a review (`Match.from`). Use `turn`, `viewMatch` and `sheet` from `src/match.ts`, never the length of `moves`, for the side to move and the move number, and read a saved game with `readMatch`. Use `takenUp` and `ownRows` from `src/mistakes.ts` before counting anything for the student.

**A change to a label rule needs a new `model` name** in `src/review.ts`. Saved reviews keep the labels they were made with until the student presses **Review again**: opening a game never starts the engine for a finished review. The first look must mark every offered piece for the deeper look, also one its own short line already takes, or the move never gets the search that decides whether it is Brilliant.

**After changing an endgame lesson** run `npx tsx scripts/check-endgames.ts <id,id…>`, which plays those lessons against the real tablebase, or all of them without ids. Except in the basic mates, it fails when no first move can spoil the result. Never change the id of a lesson, because saved progress hangs on it. Give a lesson a `line` only where the longest resistance would hide its point. The score that counts as won without a connection (`SURE` in `src/endings.ts`) was measured against the tablebase: change it only with a new measurement.

**Never type the moves of a famous game from memory.** Add the game to `scripts/classics-list.ts` and run `npx tsx scripts/collect-classics.ts`, which rewrites `assets/classics.json`. It takes a game only when two public sources have the same moves, and prints the event as the source names it, to compare by eye. The few half-moves a page prints in an odd way are read by hand and listed under `known`. Rebuild the bots' opening data with `scripts/learn-games.ts` and `scripts/learn-players.ts`.

## Rules of single parts

- **Board**: without `ahead` it must behave as before, because many rooms use it. With it, the grid shows moves that have not been played yet, so do not take a change of the grid for a move.
- **Keys** belong to the window on top. A room says what its keys do with `useKeys` from `src/kit.tsx`, which rests while a `.modal` is open, a pawn is promoted or somebody types. Otherwise typing into the Add games sheet would move the board below it. The yellow button is a `Go` from the same file, which Enter presses. A mouse click leaves no focus on its button (`src/ui.tsx`), so that is true after a click as well. `Board` takes letters and digits first while it takes moves (`src/typing.ts`), so a shortcut of a room must not be a letter from a to h, or it goes through a prop like `loneF`: F flips the board when no move of the f-pawn follows.
- **Draw offers**: the answer stays free of chance, or asking often would save lost games.
- **Echo** has its strength in its id, `mirror:1180`. Look an opponent up with `rivalById` and compare opponents with `kin`, never by the id alone.
- **Coach beside a bot game**: he warns only of a real blunder and never names the better move. He searches while the student is to move, never while the bot thinks, and nothing at all runs when he is off.
- **Work on this**: when the board does not prove a problem, name nothing. A new or changed kind needs a test position that has it and a look-alike that does not. "Free" means the capture costs a pawn at most. A pin counts as walked into only when it was not there before the move. Use `practice()` and `invite()` from `src/weakness.ts`, so that the button and the session agree on their 40 positions at most.
- **Openings page**: positions are compared as EPD, never by move order. `follow()` in `src/repertoire.ts` gives the EPDs of a game without replaying it by the full rules. It only takes moves that were already checked, from the usual starting position.
- **Puzzles**: the panel beside a puzzle never shows its rating or themes before it is solved. Every puzzle, also one of a rush or a repeat, counts in `days` of `src/tactics.ts`. Only rated ones move the rating. Puzzles are asked for through `puzzles()` of `src/stash.ts`, never from `window.desk` directly, so that they go on without the internet. `pc.stock` set to `off` stops the stock, for checks that count requests. A solved puzzle is never shown again.
- **What hangs, tactic or not**: `src/scan.ts` leaves out every position whose answer could be argued about. Keep it that strict: a quiet position with a tactic in it teaches the wrong thing.
- **Board vision**: a question in Follow the game has exactly one right answer, which cannot be read from the last move or the list of moves. A new kind of question gets its own test in `tests/vision.test.ts`. A screen looks for a game with `seek()`, which runs in slices, never with `story()`, which does the whole search at once.
- **Sounds**: play one only with `sound(kind)` from `src/sound.ts`. `Board` already plays every move it shows, so a screen adds only `right`, `wrong`, `end` or `low`, once per event. The desktop tests are muted and listen to the `sound` event on `window`. `src/sound.ts` must stay importable in Node, without a window or an audio device.
- **Timed rounds** in a desktop test move the time with `page.clock` and never wait for real seconds.

## Pull requests

- One change, one branch, one pull request against `main`. Nobody pushes to `main`.
- Say what changed and why, which checks you ran, and that an assistant wrote or helped with it. You answer for what you send: read the diff and run the tests yourself. A `Co-Authored-By` line for the assistant is welcome.
- Update `README.md` when the app behaves differently afterwards, and `NOTICES.md` when something from outside comes in.
- A merge into `main` publishes a release when the version in `package.json` is new. The maintainer raises the version. Leave it alone in a contribution.
