# Vesper Chess

A chess trainer for Windows: a daily plan, puzzles, endgames, openings, bots that play and talk like people, and a review of your games with a coach. Engines, reviews and bots run on your own PC. There is no login and no subscription.

![Play bots](docs/bot-roster.png)

![Game review](docs/review.png)

## Install

Download `Vesper-Chess-Setup-x64.msi` from the [latest release](../../releases/latest) and run it. It installs for your Windows user only and needs no administrator rights. The installer is not signed, so Windows asks before it runs: choose **More info**, then **Run anyway**. To update, run the installer of a newer release. Your games and progress are kept apart from the program and stay.

The only network requests fetch opening lessons, puzzles, endgame verdicts and the games of an account you connect, see below. The starting example is the Opera Game and its first review runs locally.

## Built with AI

Vesper was built with the help of AI. Nearly all of its code, tests and texts were written by AI coding assistants, Anthropic's Claude and OpenAI's GPT, directed and tried out by the project's owner. The logo, the bot portraits and the default piece images were drawn or generated with AI tools as well.

Use it with that in mind. Every change is tested, but no person has read every line. The numbers it shows, such as accuracy, game rating and bot ratings, are estimates of this project. Vesper is an independent project and is not affiliated with Chess.com or Lichess.

Contributions made with AI are welcome. [AGENTS.md](AGENTS.md) tells an assistant how the project is laid out, how to check a change and what to leave alone.

## Home

The app opens on **Home**. **Today** lists the day's training: ten puzzles, mistakes from your own games when some are due, opening lines to review, one endgame, and a game to play and review. Each step opens the right room and ticks itself off.

- **Road to candidate master** shows four marks: puzzle rating, the level of your last reviewed games, endgames learned and opening lines learned. The targets are rough estimates from this project.
- **Work on this** names the weakest spot it can see: forced mates you let go, the phase with the lowest accuracy, blunders per game, or the puzzle theme you fail most.
- **Your games** needs to know which player you are in imported games. It takes the name that appears in most of them. Change it under **You play as**. Bot games always count.
- Days with any training, game or import make the streak. A day without work ends it the day after.

## Connect an account

On Home, under **Your games**, pick Chess.com or Lichess, type the user name and choose **Connect**. No password is asked for: both sites hand out finished games of any player. Only the user name is sent, to the site it belongs to.

- The newest 20 standard games come in at once. After that Vesper looks for new ones shortly after it opens, every ten minutes, and when its window comes back to the front, which is right after a game elsewhere. Variants are left out.
- An imported game knows which side was yours, so reviews open on your side and your statistics, mistakes and plan count it without asking who you are.
- Games against Chess.com’s own bots do not come in this way: Chess.com leaves them out of the public feed that needs no password. Copy such a game on Chess.com (Share → PGN) and paste it under **Import PGN**. A pasted game reviews itself as soon as it opens. Games against the Lichess computer do come in.
- Imported games and finished bot games review themselves in the background, the newest first. These searches run at low priority, so they only use the processor when nothing else wants it, and a review you start yourself always goes first. Finished reviews wait under **Library → New reviews** until you open them. The Library button counts them, Home offers the newest, and **Next new review** in a review opens the following one. Turn this off under **Accounts → Review my games by themselves**.
- When a Chess.com game was reviewed on Chess.com, its feed carries their accuracy, and the report shows it under Vesper's own as **On Chess.com**.
- The sliders button next to the account opens **Accounts**: choose which of Bullet, Blitz, Rapid and Daily to import, fetch 20 older games, add an account on the other site or disconnect. Disconnecting keeps the games. A game that was pasted in by hand earlier is not added twice.

## Library

- **New reviews** holds reviews you have not looked at, **All games** everything else, **Archive** what you put away.
- Filter by source (Chess.com, Lichess, bots, pasted), result, your side, speed and review state, search players, openings and dates, and order by date or by your accuracy. Results and sides need to know which player you are: a connected account or a bot game says so, pasted games use the name under **You play as**.
- Hover a game to archive it, or tick its circle to select several and archive, mark as seen or delete them. Deleting asks first and cannot be undone. A deleted game of a connected account is not imported again.

## The coach

The coach says one or two short sentences about a move: what it does, or what goes wrong and what was there instead. When it knows which side was yours (a connected account, a bot game, or the side chosen in the move list), it talks to you: “You win a pawn and attack the rook”, “Qxd6 simply takes your bishop”, “You miss a chance to win a pawn. Now they’re winning.” In puzzles and exercises the move is always yours. Without a side it speaks of White and Black. It only says what the board or an engine line shows, and it only speaks of material that falls within three moves. Facts and words are in `src/explain.ts`. There is no read-aloud.

## Puzzles

- **Puzzles at your level** are rated. The first wrong move, a hint or the solution counts as failed, and you can still play it out. Your rating starts at 1200 and moves fast for the first dozen puzzles.
- Puzzles are not installed. They come from the [Lichess puzzle set](https://database.lichess.org/#puzzles) (CC0) through its [table on Hugging Face](https://huggingface.co/datasets/Lichess/chess-puzzles). Every one of its six million puzzles can come up: none is left out for being new or seldom played. One request brings a hundred near your rating, from a random place in the set, and they are handed out 25 at a time as your rating moves. The last 20,000 you saw are skipped. A puzzle few people have played has an unsure rating and moves yours less. When that is slow, and for rare themes, one puzzle at a time comes from the [Lichess API](https://lichess.org/api#tag/Puzzles), which only knows five levels up to about 2200. Only a rating range or a theme is sent.
- A failed puzzle is kept on this PC and returns under **Try again** after 1, 3 and 7 days. Three clean repeats and it is gone.
- **Your mistakes** takes every Mistake, Miss and Blunder from your reviewed games and asks for a better move. Stockfish accepts any move within 0.03 of the best. These never leave the computer and return on the same schedule as opening lines. **Open game** shows the move in its review.
- Pick a theme below to train one idea. The share you solved appears on each theme once you have played four of it.

## Endgames

Twenty-one positions every tournament player has to know, from the queen mate to Lucena, Philidor, Vancura and queen against rook. You play them out against the best defense.

- After every move the [Lichess tablebase](https://lichess.org/api#tag/Tablebase) says whether the win or the draw is still there. A move that gives it away is refused and explained, and counts as a slip. In drawn positions Stockfish picks the attacker's most testing move among those the tablebase allows.
- Only the lesson position is sent. Without internet, or with more than seven pieces, Stockfish judges instead and the panel says so.
- A lesson counts as learned after one run without a slip or hint, and comes back for review like an opening line. Check every lesson against the tablebase with `npx tsx scripts/check-endgames.ts`.

## Play bots

Choose **Play bots**, pick an opponent, select White, Random or Black, and choose a clock: no timer, or one of twelve bullet, blitz and rapid controls from 1 minute to 60. With a clock an opponent thinks for a share of the time it has left, so it can play bullet without losing on time. The gallery is sorted into five strength bands. A check mark shows who you have beaten and how often, and **Next** marks the one above your best win. Each profile shows the bot's style, the openings it likes (click one to practice it) and your record against it. You can also open it through **New game**. Ten offline opponents range from Pip (450) to Onyx (2500). Ratings are approximate practice targets. See [playing styles and measurements](docs/engines-and-bots.md). The opponent’s difficulty never weakens the review engine.

- Use **Take back** to undo your last turn and any reply. **Save & leave** pauses the game. Return through **Play bots**. One unfinished match is saved at a time.
- The opponents talk, each in its own voice. They react to what happens on the board: pieces won, lost and traded, a sacrifice, checks, forks, castling, promotions and the opening by name. They notice a take-back, a long think and a low clock, remember your earlier games, and after a few wins send you on to the next opponent. Some lines come from the search behind their own move: an opponent is surprised by a strong move, relieved when you miss a chance it gave you, and says so when it sees a mate coming. A beginner notices little of this, a master all of it. They speak now and then, not after every move, and do not repeat themselves within a game. **Chat** turns it off.
- Finished games with moves go to Library. **Review game** opens your side and runs the normal engine settings. Choose **Rematch** to play the same side again or **Change opponent** to return to the roster.
- Choose **Settings → Engines** to change the review engine or select Deep. Existing profiles keep the saved number of CPU threads. Four tested well on this Ryzen 5 5600X. Use **Review again** to refresh an older saved report with the new classifier. Try [the queen sacrifice](docs/brilliant.pgn) to see Brilliant (!!).

## Learn openings

**Openings** covers all 3,865 named variations, in 13 popular courses per color and a full list below them.

- Lessons are not installed. Choosing a variation fetches it, keeps it in memory and drops it when you pick another one or leave. Nothing of the lesson is written to disk. Your schedule and the moves of lines you trained are kept, so reviews work.
- The moves after a named variation come from the [Lichess masters database](https://lichess.org/api#tag/Opening-Explorer). Stockfish checks rare moves on your side. Texts come from the coach's own notes, then [Wikibooks](https://en.wikibooks.org/wiki/Chess_Opening_Theory), then the board itself. The buttons under the line show what masters play next. Click one to study that branch.
- Only opening moves are sent, never a name, a game or a rating. Requests to Lichess go one at a time. Without internet, or if Lichess stops answering, Stockfish continues the line and the board supplies the texts.
- **Learn** shows each move with the reason behind it. **Practice** asks for the moves from memory. A wrong move is checked by Stockfish and explained. A good move from another line is accepted as good and does not count as a mistake.
- Finished lines come back for review after 1, 3, 7, 16, 35 and 80 days. Mistakes bring them back sooner.
- **Play a bot** continues from the end of the line. **Train this opening** under Info opens the variation a reviewed game followed.

## Working with games

- Use **Import PGN** to open or paste text, or drop a PGN on the window. Pick one game from a collection. Invalid moves are rejected before the current study is replaced. Standard chess only, UTF-8 PGN, up to 4 MB, 100,000 tokens, 80 nested branches, 1,024 half-moves per engine review. A selected game from a collection is reserialized. Its tags, moves, NAGs, variations and comments are preserved semantically. Only a single import keeps the original text apart from outer whitespace.
- Run review. The overview fills in immediately, then critical positions are searched again. Click the graph or move list to open Coach. Scores and the graph use White’s perspective. The graph scales centipawns through tanh(cp / 350), with mates at the ends. Hover the engine footer for provenance. Clock annotations give the latest recorded time per player. The header menu opens game metadata and export choices. Original text, current study and engine-annotated study are separate exports. New engine comments begin with Vesper.
- Arrow keys step through the line. Home and End jump to the main line endpoints. F flips the board. Escape returns from a demonstration or retry. Click two squares or drag. Right-drag draws and right-click marks a square. A left click clears drawings. Use the board controls to step through suggested moves. **Best line** starts before the reviewed move. **Show idea** follows the played move. A tactical reply or a demonstrated trap enables **Show threat**.
- **Retry** hides the solution, result, graph and move list. Play a legal move. The engine compares that move against its best move from the same pre-move history, accepting a loss at most 0.02. Feedback reports expected score loss and evaluation. Use Hint, Solution or Return to review. **Review again** asks for an engine and an effort, and keeps finished reviews with other settings. Switch between them at the top of Overview.
- **New game** starts a two-sided board or a separate editor. The pencil below the board starts editing from the current position. Set a brush and click squares. Load all six FEN fields, edit rights and counters, or copy the position. Analysis runs automatically on a valid position. The editor checks standard material, kings, checks, castling and en passant consistency. It does not reconstruct the entire history of arbitrary FENs.
- Playing an alternative creates a branch. Branch choices appear at the fork and on the first move after it. Undo removes the latest local edit in this session. Returning to the main line preserves variations. The review covers the main line. Free analysis follows any variation. A threefold repetition or 100 halfmoves without capture or pawn move is treated as a claimed draw for local play. Existing PGNs can continue past a claim. All engine requests include the original root and ordered moves.
- Use **Settings → Theme** to pick one of six boards and the Ivory or Vesper classic pieces. Open **Use your own images and colors** there for custom colors, tile images and a preview of twelve pieces. Load files individually by clicking a preview or map a group named wK, wQ, wR, wB, wN, wP and bK, bQ, bR, bB, bN, bP. Only use artwork you have permission to use. PNG, WebP, JPEG and SVG are decoded as images and rasterized to 256 px locally. Maximum 4 MB and 16 megapixels per file. Saving replaces the current personal theme. Restore resets to the original vector set.
- The library, theme, settings, practice data and engine caches live under `%LOCALAPPDATA%\Vesper Chess`. The QA profile is separate. Data is local and unencrypted. Back up that folder with the app closed. Scores can be regenerated. The renderer is sandboxed, with isolated validated IPC, blocked web navigation and no Node access. Only choose trusted local executables. An external UCI program runs under your account and is outside Electron's sandbox.

## Engines and setup

The supplied folder includes [official Stockfish 19 universal](https://stockfishchess.org/download/) with embedded NNUE, and [Lc0 v0.32.1](https://github.com/LeelaChessZero/lc0/releases/tag/v0.32.1) Windows CUDA 12 with 791556.pb.gz. See the [Stockfish FAQ](https://official-stockfish.github.io/docs/stockfish-wiki/Stockfish-FAQ.html) for CPU inference and [Lc0 architecture](https://lczero.org/dev/overview/) for GPU network evaluation. All searches run as child processes without a shell.

Settings → Engines → Test CPU or Test GPU displays the executable identification, device, backend, weights and a search result. Lc0 startup requires a successful 256-node search and a reported GPU. CUDA FP16 was tested on the local RTX 4060 Ti. Other GPUs and backends are unverified. On a failure, choose Stockfish and save. CPU operation is independent. There is no silent fallback to CPU for GPU reports. Use Local paths for trusted Windows UCI executables, NNUE and Lc0 weights or a Syzygy directory. Custom engines need standard UCI score and PV output, node limits and searchmoves. A custom GPU build must support the chosen CUDA backend and device reporting. A replacement engine can differ in score calibration.

| Preset        | CPU first / refined nodes | Lc0 first / refined nodes |
| ------------- | ------------------------: | ------------------------: |
| Quick         |            6,000 / 30,000 |                 128 / 512 |
| Balanced      |           18,000 / 90,000 |               384 / 1,536 |
| Deep          |          70,000 / 400,000 |             1,536 / 8,192 |
| Max (default) |       100,000 / 2,000,000 |             1,536 / 8,192 |

Max gives every move outside the opening book the second search. The other presets only revisit critical moves.

Budgets apply per search. Engine node counts represent different work. Stockfish runs several searches side by side, one thread each with a cleared hash, so the same settings give the same review every time, whatever the number of parallel searches. Lc0 runs one search at a time. Hybrid can verify positions on CPU while the GPU refines them. Settings allows 1–8 parallel CPU searches bounded by logical processors, up to 512 MB of hash each and 150,000 GPU cache entries. Interactive work gets the next search slot. Pause cancels a review and keeps partial results. Resume reconstructs the job from compatible cached searches. Startup, death and 30-second command timeouts are reported. Changes to display options do not rescore. Change engine, budget or thresholds and use Review again to request a new report.

Engine cache keys include rules, FEN, ordered history, executable and explicit network hashes, backend, options, tablebase path and timestamp, budget, MultiPV and root constraint. Embedded net versions follow the executable. The report stores engine provenance, settings, rows and separate model version. A model change can reuse raw searches. Files inside a tablebase folder are not individually hashed. Clear the scores directory with Vesper closed after replacing tables in place.

## Independent scoring model, vesper-6

- Review uses two principal variations from the pre-move root. Exact scores from a common iteration are preferred. A missing played choice gets an equal-budget search restricted to that move. Bounded scores are discarded. Only legal PVs are retained. Mate signs give 1 or 0, terminal draws give 0.5 and decisive Stockfish tablebase scores with hits and absolute cp at least 19000 map to 1 or 0. Ordinary tablebase hits alone do not prove the root outcome.
- Expected points are always from the mover’s perspective. Use 1 / (1 + exp(−0.0028 × cp)), the slope that fits thousands of reviewed public games best. Engine win odds assume perfect play and made labels far too strict. Loss is max(0, best − played). White-oriented display reverses Black’s signs separately, including mate distance.
- Stockfish and Lc0 modes score all moves with that engine. Hybrid keeps Lc0 as the single scoring source and attaches separate Stockfish findings at critical moves. A different label or top choice is visible in Coach. Reports keep both evaluations and lines. Free analysis in Hybrid uses Lc0.
- The second pass revisits noisy scores, losses over 0.01, best-choice gaps over 0.04, mate lines, tactical evidence, sacrifices and replies to large errors. Low confidence marks inversions over 0.005, a missing second choice when one exists, or shallow nonmate evidence below depth 4 CPU or 2 GPU. Output changes with budget. These are estimates.
- Priority is Book, forced Best, Brilliant, Great, Miss, Tricky, then regular labels. Book requires a prefix of the local CC0 opening tree, or of moves that at least 10% of players chose in 100 or more games, loss at most 0.10 and no mate in the best score. ECO is the deepest completed named line. Transpositions outside the stored lines can go unrecognized.
- Special labels require refined confident evidence. Brilliant follows the wording Chess.com publishes: a sound sacrifice that is the best move or within 0.02 of it, into a position that is not bad (at least 0.475), from one that was not won anyway (the best other move below 0.88). The sacrifice is a piece of at least minor value on its destination that can be taken for a gain of two points or more, however the taking back on that square goes, so a piece that is simply defended is no offer. It is verified in the main variation or a separate forced capture line: the player does not take the material straight back, and the line is known for five plies or ends in mate. Winning the material back later is what a sacrifice is for. In the opening and middlegame it may be one of several good moves. In the endgame it has to be the top choice by the gap of a Great move. Great requires the top choice and a gap of at least 0.11 × factor to the second choice, and one of two things: it is the only good move (at least 0.45, second choice below 0.625), or the opponent has just lost 0.10 or more and the move turns a game that was not won (below 0.625) into a won one. A move anyone finds is never Great: a recapture, a checkmate, taking a piece that is worth more than the taker or that cannot be taken back, promoting to a queen, or one of at most three ways out of a check. Unrated defaults to 1500. Factor is 1 + sensitivity × clamp((Elo − 1500) / 4000, −0.25, 0.25). Only these difficulty checks use rating.
- Miss requires a previous opponent loss at least 0.10 that changed the mover’s outlook from below 0.59 to at least 0.625, followed by loss at least 0.10 to below 0.59. Dropping a forced mate in six or less also counts, and walking into one is at least a Mistake. Tricky requires loss in (0.02, 0.10] and only one good answer, with the second at least 0.15 worse and at most 0.42 for the defender. Recaptures and checks are too obvious to count. A replayable mate after the second defense also qualifies. Motif detection is conservative and incomplete. Geometry supplies attacks and absolute pins, and continuations support captures, skewers and sacrifices. It cannot assess human difficulty directly.
- Following the [published loss boundaries](https://support.chess.com/en/articles/8572705-how-are-moves-classified-what-is-a-blunder-or-brilliant-etc), round loss to six decimals. Zero on the top choice is Best. Other zero-loss choices are Excellent. Positive intervals use inclusive upper bounds 0.02, 0.05, 0.10, 0.20 for Excellent, Good, Inaccuracy, Mistake respectively. Larger losses are Blunder. Settings changes the four regular boundaries.
- Accuracy gives every move points from a table in `src/accuracy.json`, by how good the position was and how much the move gave away. Good moves earn about 100, blunders less than zero, and the result is the plain average without forced moves. The table was learned from 3,024 public games with the accuracies Chess.com published for them. On players it had not seen, the typical difference is 2.4 points and half are within 1.8. Two searches of one position never agree exactly: the same games scored at two search sizes differ by 1.8 points on average, with the same table. A review looks at most moves twice, quickly and then deeper, so the accuracy is read from both looks and the two are averaged. With the searches of a real review, on 96 of those games and their 192 players, the typical difference from Chess.com's number is 2.6 points from the deeper look alone and 2.3 from both, with half within 1.5 and nine in ten within 4.9. What a move gave away is always the difference of two scores from searches of the same size. These are estimates from this project, not Chess.com values. Refit with `scripts/collect-accuracy.mjs`, `scripts/measure-accuracy.ts` and `scripts/fit-accuracy.ts`.
- Game rating is the level a player showed in one game. `scripts/fit-rating.ts` learned it from the moves of 6,048 players whose real ratings are known. It reads the same table of standings and losses as the accuracy, with numbers of its own, and the length of the game: which moves a player gets right, and where, says far more about a rating than the accuracy does. A larger loss never counts for more, and a short game counts for less, because short games look better than they are. Of a player nothing is known about, the game rating is the rating of the players whose games usually look like this one. On players the numbers had never seen it is typically 398 points from the real rating, where guessing the average for everybody is 648 off and the rating at which the game's accuracy is usual 646. When the game states the player's rating, or only the opponent's, the game is compared with the games of equally rated players, which is how Chess.com describes its own game rating. How far the game stands out among them, less the share of that which is chance, is placed on the 200 points by which the Elo system takes a player's level to differ from game to game. So a usual game shows the player's own rating, half of all games stay within about 110 points of it, and the best game in twenty shows about 270 more. The share that is chance comes from comparing the odd and even moves of each game: a game of n moves holds n / (n + 13.5). Chess.com's own number runs higher: people who logged over a hundred of their reviews found it about 180 points above their real rating on average. In a bot game the comparison uses your rating in your newest imported game. `scripts/measure-rating.ts` prints these numbers, and [docs/research.md](docs/research.md) lists the published work behind the model. Phases use 12 or fewer pieces for endgame, otherwise through move 10 for opening, then middlegame. Four plies are required for a phase summary.

## Releases and updates

Every change comes in through a pull request. When one is merged into `main`, GitHub Actions tests the app, builds the installer and publishes it as a release, tagged with the version in `package.json`. A merge that leaves the version as it is publishes nothing new. The installer of a release does not update itself: install a newer one over it.

A copy built on the developer's own PC with `npm run installer` does update itself. It looks for new code in `release/updates` on that PC, at startup and every 20 seconds while open. Each file is checked against its SHA-256 before use. **Restart to update** appears when a version is ready, and the next start uses it anyway. A version that fails to open its window twice is dropped for the last good one. Publish with `node scripts/ship.mjs "What changed"`. Add `--minor` for a release with new features.

**A copy for someone else.** `npm run share` builds `release/share/Vesper-Chess-Setup-x64.msi`, the same installer the releases carry. It has the current code, no path of this computer and no update folder, so it does not update itself: send a new installer for a new version. It leaves out the GPU engine, which needs an NVIDIA card and is most of the size, and reviews with Stockfish. Nothing from `%LOCALAPPDATA%\Vesper Chess` is part of any installer. Do not install the shared copy on this PC, because it would replace the one that updates itself. Changes to Electron or the engines need the full installer, `npm run installer`.

## Build and verification

Use Node 24 x64 and npm on Windows. From the workspace, run:

```powershell
npm.cmd ci
node scripts/setup.mjs --gpu
npm.cmd start
npm.cmd run check
npm.cmd test
npm.cmd run bench
npm.cmd run portable -- --bots
node scripts/smoke.mjs --bots --packed
node scripts/bot-smoke.mjs --packed
node scripts/trainer-smoke.mjs
node scripts/train-smoke.mjs
node scripts/account-smoke.mjs
```

The last three use a local stand-in for Lichess, Chess.com, Wikibooks, the puzzle set and the tablebase, so they need no internet and no real account. The logo in `src/logo.ts` is also the Windows icon: packaging draws the icon from it. `tests/fixtures/tablebase.json` holds recorded tablebase answers, made with `scripts/record-tablebase.ts`.

The explicit setup command retrieves pinned official releases and checks SHA-256. Omit --gpu for a CPU-only setup on a clean tree. Electron's official Windows runtime is installed on first use. The desktop smoke test targets the GPU package. The benchmark runs on the same three games, 82 plies, with disk cache disabled and a new pool per run, four CPU threads, 96 MB CPU hash and MultiPV 2. It sums first-pass and completed wall time across games, including initialization. The reference uses Stockfish at 500,000 nodes per search. Stability means exact primary label or first-move agreement across all plies. See [machine results](docs/benchmark.json), including settings, traces and verification disagreements. These short games are a regression sample, not a strength ranking.

Max Stockfish is the default because it agreed best with a 10-million-node reference, see [Local opponent and review guide](docs/engines-and-bots.md). The published benchmark file predates repeatable searches and the Max preset. See [workflow checklist](docs/workflow.md) and [notices](NOTICES.md). Other hardware, third-party engine behavior and actual local Syzygy data have not been independently tested.
