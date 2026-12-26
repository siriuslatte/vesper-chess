# Vesper Chess

A chess trainer for Windows: a daily plan, puzzles, endgames, openings, bots that play and talk like people, a review of your games with a coach, and a look back at all of them. Engines, reviews and bots run on your own PC. There is no login and no subscription.

![Home](docs/home.png)

![Game review](docs/review.png)

![Progress](docs/progress.png)

![Play bots](docs/bot-roster.png)

## Install

Download `Vesper-Chess-Setup-x64.msi` from the [latest release](../../releases/latest) and run it. It installs for your Windows user only and needs no administrator rights. The installer is not signed, so Windows asks before it runs: choose **More info**, then **Run anyway**. Vesper finds newer versions by itself and offers **Restart to update**. Copies from version 1.7.1 or earlier need one newer installer first. Your games and progress are kept apart from the program and stay.

The only network requests fetch opening lessons, puzzles, endgame verdicts, the games of an account you connect and newer versions of Vesper, see below. The starting example is the Opera Game and its first review runs locally.

## Built with AI

Vesper was built with the help of AI. Nearly all of its code, tests and texts were written by AI coding assistants, Anthropic's Claude and OpenAI's GPT, directed and tried out by the project's owner. The logo, the bot portraits and the default piece images were drawn or generated with AI tools as well.

Use it with that in mind. Every change is tested, but no person has read every line. The numbers it shows, such as accuracy, game rating and bot ratings, are estimates of this project. Vesper is an independent project and is not affiliated with Chess.com or Lichess.

Contributions made with AI are welcome. [AGENTS.md](AGENTS.md) tells an assistant how the project is laid out, how to check a change and what to leave alone.

## Home

The app opens on **Home**. **Today** lists the day's training: five puzzles on the problem that costs you the most, or ten mixed ones while there is none, mistakes from your own games when some are due, opening lines to review, one endgame, and a game to play and review. Each step opens the right room and ticks itself off. The five count only when the puzzle has that theme and you solved it without a mistake or a hint. The theme stays the same all day.

The robot greets you with one thing it counted in your games and your training, another one each day.

- **Road to candidate master** shows four marks: your puzzle rating, your rating where you play, endgames learned and opening lines learned. When no game states your rating, the level of your last reviewed games stands in for it. The targets are rough estimates from this project. Each mark shows the way to the next stop: every 100 rating points, every 5 endgames and every 3 opening lines.
- **Work on this** names the problem that cost you the most points in your last 20 reviewed games, such as hanging pieces, missed forks or walking into mate. It shows how often it happens, whether it is getting better or worse, and the positions it comes from. One click lets you practice exactly those. A problem is named only when the moves on the board prove it, and when it came up three times in at least two games. Until then the card names your weakest phase, your blunders per game or the puzzle theme you fail most.
- **Your games** needs to know which player you are in imported games. It takes the name that appears in most of them. Change it under **You play as**. Bot games always count, except those taken up from a review.
- Days with any training, game or import make the streak. A day without work ends it the day after.

## Connect an account

On Home, under **Your games**, pick Chess.com or Lichess, type the user name and choose **Connect**. No password is asked for: both sites hand out finished games of any player. Only the user name is sent, to the site it belongs to.

- The newest 20 standard games come in at once. After that Vesper looks for new ones shortly after it opens, every ten minutes, and when its window comes back to the front, which is right after a game elsewhere. Variants are left out.
- An imported game knows which side was yours, so reviews open on your side and your statistics, mistakes and plan count it without asking who you are.
- Games against Chess.com’s own bots do not come in this way: Chess.com leaves them out of the public feed that needs no password. Copy such a game on Chess.com (Share → PGN) and paste it under **Import PGN**. A pasted game reviews itself as soon as it opens. Games against the Lichess computer do come in.
- Imported games and finished bot games review themselves in the background, the newest first. These searches run at low priority, so they only use the processor when nothing else wants it, and a review you start yourself always goes first. Finished reviews wait under **Library → New reviews** until you open them. The Library button counts them, Home offers the newest, and **Next new review** in a review opens the following one. Turn this off under **Accounts → Review my games by themselves**.
- When a Chess.com game was reviewed on Chess.com, its feed carries their accuracy, and the report shows it under Vesper's own as **On Chess.com**.
- **Import all games** goes back through the whole history of an account, month by month on Chess.com and a hundred games at a time on Lichess. You can pause it, and it goes on after a restart. These older games are reviewed when you open them, not by themselves.
- When a review is ready and the window is not in front, Windows shows a message. A click opens the review. Turn it off under **Settings → General**. Reviews in the background wait while you play a bot or solve.
- The sliders button in **Your games** opens **Accounts**: choose which of Bullet, Blitz, Rapid and Daily to import, fetch 20 older games or **Import all games**, add an account on the other site or disconnect. Disconnecting keeps the games. A game that was pasted in by hand earlier is not added twice.

## Library

- **New reviews** holds reviews you have not looked at, **All games** everything else, **Archive** what you put away.
- Filter by source (Chess.com, Lichess, bots, pasted), result, your side, speed and review state, search players, openings and dates, and order by date or by your accuracy. Results and sides need to know which player you are: a connected account or a bot game says so, pasted games use the name under **You play as**.
- The band above the list adds up whatever you filter: games, wins, draws and losses, accuracy, and the openings you play most. Click an opening to see only its games.
- Hover a game to archive it, or tick its circle to select several and archive, mark as seen or delete them. Deleting asks first and cannot be undone. A deleted game of a connected account is not imported again.

## The coach

The coach comments every move the way a person beside you would: what the move does, what the other side threatens or answers, what the better move was for and how it goes on from there, and how it all fits the game so far. After a slip there is sometimes a habit to take along, and when the same slip comes back in one game, he says so. When he knows which side was yours (a connected account, a bot game, or the side chosen in the move list), he talks to you: “Rd2 hits your queen on e2, and they win time.” Without a side he speaks of White and Black. The Overview tells the story of the whole game in a few sentences. Click a move in the text to see it on the board.

Key moments go in steps: what the move was after, what it overlooked, what the better move is about, and something for the next time. Each step plays on the board with one arrow: blue for the better move, red for a threat, gold for an idea. **Start guided review** goes through the three to six moments that decided the game.

The coach also remembers. “That’s the third knight left hanging this week” comes with the boards of the earlier games, and a click opens them. He counts only reviewed games before the one on the board, and he notices when you take a chance you used to miss.

Moves can also be typed on every board that takes them: `Nf3`, `exd5`, `O-O` or `e7e8q`. When two pieces can go there, the board shows both and the next letter decides. Enter confirms and Escape forgets.

**Retry** gives you the position back. When your try fails, the answer to it is played on the board with a red arrow and the coach says why. Then the position returns for another try, and the better move stays yours to find.

The list of moves shows how long each one took, when the game has clock times. Long thinks are yellow, and mistakes made fast with plenty of time left are red. The limits are those of the Time page. Moves you try on the board stay in the list as lines of their own, below the move they replace.

Every statement is checked on the board or follows an engine line. Material is counted when the captures are over. The words are put together in `src/talk.ts`, what he sees on the board is in `src/sense.ts`. No text is sent anywhere, and there is no read-aloud.

## Puzzles

- **Puzzles at your level** are rated. The first wrong move, a hint or the solution counts as failed, and you can still play it out. Your rating starts at 1200 and moves fast for the first dozen puzzles.
- Puzzles are not installed. They come from the [Lichess puzzle set](https://database.lichess.org/#puzzles) (CC0) through its [table on Hugging Face](https://huggingface.co/datasets/Lichess/chess-puzzles). Every one of its six million puzzles can come up: none is left out for being new or seldom played. One request brings a hundred near your rating, from a random place in the set, and they are handed out 5 at a time as your rating moves. The last 20,000 you saw are skipped. A puzzle few people have played has an unsure rating and moves yours less. When that is slow, and for rare themes, one puzzle at a time comes from the [Lichess API](https://lichess.org/api#tag/Puzzles), which only knows five levels up to about 2200. Only a rating range or a theme is sent.
- A failed puzzle is kept on this PC and returns under **Try again** after 1, 3 and 7 days. Three clean repeats and it is gone.
- **Your mistakes** takes every Mistake, Miss and Blunder from your reviewed games and asks for a better move. Stockfish accepts any move within 0.03 of the best. These never leave the computer and return on the same schedule as opening lines. **Open game** shows the move in its review.
- Pick a theme below to train one idea. The share you solved appears on each theme once you have played four of it.
- Beside a puzzle you see your rating and where it is going, how many you have solved in a row, and your last seven days. Once it is solved you also see its rating, its themes and how well you do with each.
- **Puzzle rush**: solve as many puzzles as you can in 3 minutes, in 5 minutes, or in survival without a clock. They start at a rating of about 500 and get 40 points harder with every solved one. The third mistake ends the run. The clock stands still while puzzles are loading. Afterwards you can open every missed puzzle with its solution, and it comes back under **Try again**. Your best is kept for each way to play. A run counts for the day but does not change your puzzle rating.
- **Guess the move**: play 48 famous games from 1851 to 2024 again from the winner's side. The master's move earns 10 points, one that is just as good 8, and one that gives a little away 5 or 2. The coach adds a short sentence when the move shows something on the board. You can leave a game and resume it. The end shows how many of the master's moves you found, with your best and worst moment. The games ship with the app, so this works without internet.
- **Board vision** trains the names and colors of the squares, the shortest ways of a knight, and following a game without seeing the pieces. It keeps your bests and shows which squares take you the longest.

## Endgames

Forty-nine positions that decide real games, from the queen mate and the square of the pawn to Lucena, Philidor, the short side, opposite-colored bishops and queen against rook. You play them out against the best defense.

- The room shows every position on a small board, sorted by kind, with the number you have learned. Filter by kind or by level: First steps, Club, Advanced and Master. The card at the top is the next one for you.
- After every move the [Lichess tablebase](https://lichess.org/api#tag/Tablebase) says whether the win or the draw is still there. A move that gives it away is refused and explained, and counts as a slip. In drawn positions Stockfish picks the attacker's most testing move among those the tablebase allows. In a few studies the other side follows the classic main line for as long as you do, because the longest resistance would hide the point.
- Only the lesson position is sent. Without internet, or with more than seven pieces, Stockfish judges instead and the panel says so. A score of 1.5 pawns or more then counts as won. In 1,092 moves of these lessons that agreed with the tablebase every time.
- A lesson counts as learned after one run without a slip or hint, and comes back for review like an opening line. `npx tsx scripts/check-endgames.ts` checks every lesson against the tablebase. Lesson ids after it, separated by commas, check only those.

## Play bots

Choose **Play bots**, pick an opponent, select White, Random or Black, and choose a clock: no timer, or one of twelve bullet, blitz and rapid controls from 1 minute to 60. With a clock an opponent thinks for a share of the time it has left, so it can play bullet without losing on time. The gallery is sorted into five strength bands. A check mark shows who you have beaten and how often, and **Next** marks the one above your best win. Each profile shows the bot's style, the openings it likes (click one to practice it) and your record against it. You can also open it through **New game**. Ten offline opponents range from Pip (450) to Onyx (2500). Ratings are approximate practice targets. See [playing styles and measurements](docs/engines-and-bots.md). The opponent’s difficulty never weakens the review engine.

- Use **Take back** to undo your last turn and any reply. **Save & leave** pauses the game. Return through **Play bots**. One unfinished match is saved at a time.
- While an opponent thinks you can line up moves by click or drag, as many as you like. Each is played as soon as its turn comes and costs a tenth of a second. If one turns out to be illegal, all of them are dropped. A right click or a click on an empty square takes them back. A pawn that reaches the last rank becomes a queen.
- **Draw** offers a draw. The opponent decides from how it judges the position, how much is left to play and its character, never by chance. After a no you can ask again five moves later.
- **Play from here**, the robot below the board of a review, plays on from the position on the board, also from a side line or a board you set up. Choose the opponent and your side. The game has no timer, keeps the moves that led there and goes to Library. It does not count for your record against the opponent or for your statistics. Its review counts only the moves played after that point. Mistakes you make in it still come back as exercises.
- The opponents talk, each in its own voice. They react to what happens on the board: pieces won, lost and traded, a sacrifice, checks, forks, castling, promotions and the opening by name. They notice a take-back, a long think and a low clock, remember your earlier games, and after a few wins send you on to the next opponent. Some lines come from the search behind their own move: an opponent is surprised by a strong move, relieved when you miss a chance it gave you, and says so when it sees a mate coming. A beginner notices little of this, a master all of it. They speak now and then, not after every move, and do not repeat themselves within a game. **Chat** turns it off.
- Finished games with moves go to Library. **Review game** opens your side and runs the normal engine settings. Choose **Rematch** to play the same side again or **Change opponent** to return to the roster.
- Choose **Settings → Engines** to change the review engine or select Deep. Existing profiles keep the saved number of CPU threads. Four tested well on this Ryzen 5 5600X. Use **Review again** to refresh an older saved report with the new classifier. Try [the queen sacrifice](docs/brilliant.pgn) to see Brilliant (!!).

## Learn openings

**Openings** covers all 3,865 named variations, in 13 popular courses per color and a full list below them.

- Lessons are not installed. Choosing a variation fetches it, keeps it in memory and drops it when you pick another one or leave. Nothing of the lesson is written to disk. Your schedule and the moves of lines you trained are kept, so reviews work.
- The moves after a named variation come from the [Lichess masters database](https://lichess.org/api#tag/Opening-Explorer). Stockfish checks rare moves on your side. Texts come from the coach's own notes, then [Wikibooks](https://en.wikibooks.org/wiki/Chess_Opening_Theory), then the board itself. The buttons under the line show what masters play next. Click one to study that branch.
- Only opening moves are sent, never a name, a game or a rating. Requests to Lichess go one at a time. Without internet, or if Lichess stops answering, Stockfish continues the line and the board supplies the texts.
- **Learn** shows each move with the reason behind it, and what people usually play next with a word on each. At the end stand the plans for your side, the ones that fit the board you have, and what the other side is hoping for. **Practice** asks for the moves from memory. A wrong move is checked by Stockfish and explained. A good move from another line is accepted as good and does not count as a mistake.
- Finished lines come back for review after 1, 3, 7, 16, 35 and 80 days. Mistakes bring them back sooner.
- **Play a bot** continues from the end of the line. **Train this opening** under **Game details** opens the variation a reviewed game followed.

## Progress

**Progress** looks back at all of your games, imported ones and bot games. Games taken up from a review are left out.

- **Overview** shows 30 days, 90 days or all of your games: how many there were, the score, the accuracy and the blunders per game, each against the equally long time before it. A comparison needs five games on both sides, an average needs three. The chart has one point per game for accuracy, game rating or the rating on Chess.com and Lichess, and a click opens the game. Color, speed, opening and kind of opponent narrow it down. Below it stand the accuracy by phase, color and speed, and how many moves with each label a game has.
- **Mistakes** lists every kind of mistake with how often it comes up per game, in slices of equally many games. **Better** or **Worse** needs twenty games and a difference of two and a half standard deviations between the newer and the older half. **Other mistakes** are costly moves whose cause the board does not prove. The chosen kind shows its boards and can be practiced.
- **Opponents** puts you next to the players of the same games: accuracy, phases, time and move labels. Bots count for everything but the time. **Won positions** are games in which you had at least 85% winning chances on your turn, **Lost positions** those with at most 15%. Every one links to its game.
- **The next game** compares your accuracy after a loss with that after a win or a draw, when the game began within an hour. **Late in the evening** compares games begun between ten at night and four with the others. Both stay inside one speed, need eight reviewed games on each side, and use only games whose time of play is known: those of an account, bot games, and pasted games that name their second in `UTCDate` and `UTCTime`.
- **Week** goes from Monday to Sunday and back to your first day in the app. It shows what you did on each day, the games, the best one, the most expensive move, the puzzles and the other training, and one thing to work on. The best game is the most accurate one you did not lose, with at least eight moves of your own outside the book. From three reviewed games on, the advice comes from that week alone.
- **Openings** lists what you play with White and with Black, how it scores and how accurately you play it. Both numbers appear from three games on. The board shows where you or your opponent usually leave the known moves, with your move and, unless it was a good one, the better or usual one. Known moves are those a review labels Book. Games without a review follow the same rule: named lines and moves many people play.
- **Weak spots** on the same page are the positions of the first twelve moves that cost you the most points across your reviewed games, whatever the move order. Each one opens the game or the line in the opening trainer, and most can be practiced on the spot.
- **Time** shows where your clock goes, for each speed you play. It uses every game that states its starting time and has clocks for at least five of your moves. The time of a move is your clock before it plus the increment minus your clock after it. The first move of each side is left out.
- **Time left** is the average share of the starting time after each move, for you and for your opponents. The line ends where half of your games were over, and rests on the games that lasted that long. Bots move at a pace of their own, so a speed you play mostly against bots shows only your own numbers. **Time per move** splits a game into the same three phases as the review.
- A move is fast when it took at most a third of its share of the clock, and never more than ten seconds. It is slow from one and a half shares on. The share is the starting time plus 40 increments, divided by 40 moves: 4.5 seconds in a 3 minute game and 15 in one of 10 minutes.
- **Mistakes by thinking time** is the share of fast, normal and slow moves labelled Mistake, Miss or Blunder. Book moves, forced moves and plain recaptures are left out. Hard positions get more time, so slow moves go wrong more often for everyone. Your opponents' numbers show what is usual.
- A mistake is **rushed** when it was costly, fast, and played with at least a third of the starting time still on the clock. **Practice** gives you up to 40 of them, the worst first. **Lowest clock** marks the games in which you fell below a tenth of the starting time, and **Longest thinks** shows what you played after your longest slow moves.

## Working with games

- Use **Import PGN** to open or paste text, or drop a PGN on the window. A file with many games shows the first of them: pick one, or take them all in with **Import all**. Games you already have are left out, also those in the archive, and games from a file do not review themselves until you open them. A file may hold up to 200 MB. Each single game has these limits: Invalid moves are rejected before the current study is replaced. standard chess only, UTF-8 PGN, up to 4 MB, 100,000 tokens, 80 nested branches, 1,024 half-moves per engine review. A selected game from a collection is reserialized. Its tags, moves, NAGs, variations and comments are preserved semantically. Only a single import keeps the original text apart from outer whitespace.
- Run review. The overview fills in immediately, then critical positions are searched again. The graph runs along the bottom of the screen with icons for the key moves and the evaluation of the position. Click an icon, the graph or the move list to open Coach. Arrow keys move along the graph when it has the focus. Before a review it shows the material. Scores and the graph use White’s perspective. The graph scales centipawns through tanh(cp / 350), with mates at the ends. Hover the engine footer for provenance. Clock annotations give the latest recorded time per player. The header menu opens game metadata and export choices. Original text, current study and engine-annotated study are separate exports. New engine comments begin with Vesper.
- Coach shows on two small boards where the played move leads and where the better one leads. Analysis shows every engine line with a small board. While a line plays, the boards stay and the active one is marked, so one click changes to another line. An empty board offers the usual first moves. In a low window the Overview leaves out labels nobody got.
- Arrow keys step through the line. Home and End jump to the main line endpoints. F flips the board. Escape returns from a demonstration or retry. Click two squares or drag. Right-drag draws and right-click marks a square. A left click clears drawings. Use the board controls to step through suggested moves. **Best line** starts before the reviewed move. **Reply** plays the answer to a move that gave something away. It is called **Threat** when that answer is a check, a capture or a trap.
- **Retry** hides the solution, the result and the evaluation graph, and lists the moves you tried. Play a legal move. The engine compares that move against its best move from the same pre-move history, accepting a loss at most 0.02. Feedback reports expected score loss and evaluation. Use Hint, Solution or Return to review. **Review again** asks for an engine and an effort, and keeps finished reviews with other settings. Switch between them at the top of Overview.
- **New game** starts a two-sided board or a separate editor. The pencil below the board starts editing from the current position. Set a brush and click squares. Load all six FEN fields, edit rights and counters, or copy the position. Analysis runs automatically on a valid position. The editor checks standard material, kings, checks, castling and en passant consistency. It does not reconstruct the entire history of arbitrary FENs.
- Playing an alternative creates a branch, and so does a move after the end of a finished game. Branch choices appear at the fork and on the first move after it. Undo removes the latest local edit in this session. Returning to the main line preserves variations. The review covers the main line. Free analysis follows any variation. A threefold repetition or 100 halfmoves without capture or pawn move is treated as a claimed draw for local play. Existing PGNs can continue past a claim. All engine requests include the original root and ordered moves.
- Use **Settings → Theme** to pick one of six boards and the Ivory or Vesper classic pieces. Open **Use your own images and colors** there for custom colors, tile images and a preview of twelve pieces. Load files individually by clicking a preview or map a group named wK, wQ, wR, wB, wN, wP and bK, bQ, bR, bB, bN, bP. Only use artwork you have permission to use. PNG, WebP, JPEG and SVG are decoded as images and rasterized to 256 px locally. Maximum 4 MB and 16 megapixels per file. Every change counts at once. Restore resets to the original vector set.
- Moves, captures, checks, the end of a game, a low clock and the answers in exercises have short wooden sounds. **Settings → General** has a switch and a volume for them.
- The library, theme, settings, practice data and engine caches live under `%LOCALAPPDATA%\Vesper Chess`. The QA profile is separate. Data is local and unencrypted. To keep a copy, save a backup, see below. The engine caches are not part of it, because scores can be regenerated. The renderer is sandboxed, with isolated validated IPC, blocked web navigation and no Node access. Only choose trusted local executables. An external UCI program runs under your account and is outside Electron's sandbox.

## Backup

A backup is also saved by itself every week, where you last saved one by hand, or in the app's own folder. The newest four stay. Vesper only deletes weekly files it wrote itself. Turn this off under **Settings → General**.

**Settings → General → Save a backup** writes all games, reviews, training progress and settings into one `.vesper` file. **Restore** shows what a file holds next to what you have now and replaces everything after you confirm. It is all or nothing. What it replaced is kept in the app's own folder, the newest three times, and **Undo restore** brings them back one by one, the last one first. Engine paths, processor and graphics card settings stay with each PC. The file is not encrypted.

## Engines and setup

The supplied folder includes [official Stockfish 19 universal](https://stockfishchess.org/download/) with embedded NNUE, and [Lc0 v0.32.1](https://github.com/LeelaChessZero/lc0/releases/tag/v0.32.1) Windows CUDA 12 with 791556.pb.gz. See the [Stockfish FAQ](https://official-stockfish.github.io/docs/stockfish-wiki/Stockfish-FAQ.html) for CPU inference and [Lc0 architecture](https://lczero.org/dev/overview/) for GPU network evaluation. All searches run as child processes without a shell.

Settings → Engines → Test CPU or Test GPU displays the executable identification, device, backend, weights and a search result. Lc0 startup requires a successful 256-node search and a reported GPU. CUDA FP16 was tested on the local RTX 4060 Ti. Other GPUs and backends are unverified. On a failure, choose Stockfish. CPU operation is independent. There is no silent fallback to CPU for GPU reports. Use Local paths for trusted Windows UCI executables, NNUE and Lc0 weights or a Syzygy directory. Custom engines need standard UCI score and PV output, node limits and searchmoves. A custom GPU build must support the chosen CUDA backend and device reporting. A replacement engine can differ in score calibration.

| Preset        | CPU first / refined nodes | Lc0 first / refined nodes |
| ------------- | ------------------------: | ------------------------: |
| Quick         |            6,000 / 30,000 |                 128 / 512 |
| Balanced      |           18,000 / 90,000 |               384 / 1,536 |
| Deep          |          70,000 / 400,000 |             1,536 / 8,192 |
| Max (default) |       100,000 / 2,000,000 |             1,536 / 8,192 |

Max gives every move outside the opening book the second search. The other presets only revisit critical moves.

Budgets apply per search. Engine node counts represent different work. Stockfish runs several searches side by side, one thread each. The first look clears the hash before every search. The deeper look clears it before every move. So the same settings give the same review every time, whatever the number of parallel searches. Lc0 runs one search at a time. Hybrid can verify positions on CPU while the GPU refines them. Settings allows 1–8 parallel CPU searches bounded by logical processors, up to 512 MB of hash each and 150,000 GPU cache entries. Interactive work gets the next search slot. Pause cancels a review and keeps partial results, or the finished review the game had before. Resume reconstructs the job from compatible cached searches. Startup, death and 30-second command timeouts are reported. Changes to display options do not rescore. Change engine, budget or thresholds and use Review again to request a new report.

Engine cache keys include rules, FEN, ordered history, executable and explicit network hashes, backend, options, tablebase path and timestamp, budget, MultiPV and root constraint. Embedded net versions follow the executable. The report stores engine provenance, settings, rows and separate model version. A model change can reuse raw searches. Files inside a tablebase folder are not individually hashed. Clear the scores directory with Vesper closed after replacing tables in place.

## Independent scoring model, vesper-7

- Review uses two principal variations from the pre-move root. Exact scores from a common iteration are preferred. A missing played choice gets an equal-budget search restricted to that move. Bounded scores are discarded. Only legal PVs are retained. Mate signs give 1 or 0, terminal draws give 0.5 and decisive Stockfish tablebase scores with hits and absolute cp at least 19000 map to 1 or 0. Ordinary tablebase hits alone do not prove the root outcome.
- Expected points are always from the mover’s perspective. Loss is max(0, best − played). The labels use 1 / (1 + exp(−k × cp)), where k grows with the player’s rating from 0.0037 at 1000 to 0.0075 at 2400 and stays level outside of that: the stronger the player, the more an advantage is worth. These are the slopes that give a move the label it has on Chess.com, see [docs/research.md](docs/research.md). **Rating sensitivity** in Settings turns this down to one curve for everybody, the one of a player rated 1500, which is also used for a game without ratings. Everything else, such as which positions to practice, uses 0.0028 for every player. White-oriented display reverses Black’s signs separately, including mate distance.
- Stockfish and Lc0 modes score all moves with that engine. Hybrid keeps Lc0 as the single scoring source and attaches separate Stockfish findings at critical moves. A different label or top choice is visible in Coach. Reports keep both evaluations and lines. Free analysis in Hybrid uses Lc0.
- The second pass revisits noisy scores, losses over 0.01, best-choice gaps over 0.04, mate lines, tactical evidence, sacrifices and replies to large errors. Low confidence marks inversions over 0.005, a missing second choice when one exists, or shallow nonmate evidence below depth 4 CPU or 2 GPU. Output changes with budget. These are estimates.
- Priority is Book, forced Best, Brilliant, Great, the rules for mates, Tricky, then regular labels. A move is Book when the position after it is known, whatever the way to it, when it gives away at most 0.15 and when no mate was on the board. Known are the positions of the local CC0 list of named openings, and about 7,000 more that players rated over 2000 reached at least 30 times in 221,742 games of the Lichess database. A game can leave the book and come back. ECO is the deepest completed named line.
- Special labels require refined confident evidence. Brilliant is a sacrifice that is the best move, in a position that is not bad (at least 0.475). In the endgame it also has to be 0.12 better than any other move. The sacrifice is a piece of at least minor value that the other side can win. The piece that moved is one when it is worth two points more than what it took, whether it gets taken or not. Winning a pawn back on that square does not undo it. A piece left elsewhere is one when it costs two points or more beyond what the move wins, more than the player threatens to win in return, and when it could have been kept. It counts once, when it is first left there, and not on a move out of check or one that gives check. The coach names the most expensive piece on offer and its square, and shows in a separate line what happens on taking it. Great is the only good move: the top choice (at least 0.35), at least 0.10 better than the second one, which is worth less than 0.75. A recapture and a checkmate are never Great. Neither is another move anyone finds, unless the player is rated below 1000: taking a piece that is worth more than the taker or that cannot be taken back, or promoting to a queen. These limits were measured on moves with Chess.com's own labels, see [docs/research.md](docs/research.md).
- A loss above 0.20 is a Blunder when the best answer wins at least a point of material at once, beyond what the move itself took, or when the move runs into mate. Without that it takes more than 0.70. Any other loss above 0.10 is a Miss when the opponent had just given away 0.10 or more and the position was worth at least 0.35, and a Mistake otherwise. Mates have their own rules. Letting a mate go is a Miss, or Good when the mate was longer than two moves and the position stays won. Running into mate in a lost position is a Mistake when the mate comes within three moves, and otherwise an Inaccuracy, or Good when nothing was left to lose.
- Tricky requires loss in (0.02, 0.10] and only one good answer, with the second at least 0.15 worse and at most 0.42 for the defender. Recaptures and checks are too obvious to count. A replayable mate after the second defense also qualifies. Motif detection is conservative and incomplete. Geometry supplies attacks and absolute pins, and continuations support captures, skewers and sacrifices. It cannot assess human difficulty directly.
- Following the [published loss boundaries](https://support.chess.com/en/articles/8572705-how-are-moves-classified-what-is-a-blunder-or-brilliant-etc), round loss to six decimals. Zero on the top choice is Best. Other zero-loss choices are Excellent. Positive intervals use inclusive upper bounds 0.02, 0.05, 0.10, 0.20 for Excellent, Good, Inaccuracy, Mistake respectively. Larger losses are Blunder or Mistake, as above. Settings changes the four regular boundaries.
- Accuracy comes from a small network in `src/accuracy.json`. It gives every move points: from how good the position was, what the move gave away, whether it was the engine's own choice, whether it was book, and how closely the engine had looked. The accuracy is their average without forced moves, with a small correction for the whole game. It learned from 3,470 public games with the accuracies Chess.com published for them. On players it had not seen, with 200,000 positions a move, it is typically 2.0 points from Chess.com's number, with half within 1.6 and nine in ten within 4.2. A review looks at most moves twice, quickly and then deeper. The accuracy is read from both looks, and the deeper one counts three quarters. On 45 games whose full reviews are public, reviewed by the app itself, the 90 players are typically 3.1 points off, without a lean to either side. Chess.com does not agree with itself more closely: one public game got 73 to 83 depending on the strength chosen for its review. What a move gave away is always the difference of two scores from searches of the same size. Refit with `scripts/collect-accuracy.mjs`, `scripts/score-games.ts`, `scripts/pack-accuracy.ts` and `scripts/train-accuracy.py`.
- Game rating is the level a player showed in one game, on Chess.com's scale. Chess.com does not publish the rule. 136 reports of people about their own reviews, collected with their sources in `scripts/game-ratings.json`, agree on a simple one: the average rating of the two players counts for about three quarters, and the accuracy moves the number up or down by as much as 670 points, with 74 as the middle. `scripts/fit-rating.ts` fits it and judges each report by a rule that never saw it: typically 131 points off, with half within 107. With the accuracy the app finds by itself, 88 players of public reviews are typically 183 points off, where their own rating would be 305 off. When a game does not state the ratings, the network in `src/level.json` stands in for them. It learned from millions of public Lichess games how strong the players of such games usually are, see `scripts/train-level.py`. The number is rounded to 50, as on Chess.com, and a game with fewer than five moves of a player's own outside the book has none. A short or quiet game says little: its number stays near the rating the player states, and without one there is none. [docs/research.md](docs/research.md) lists the published work behind the model. Phases use 12 or fewer pieces for endgame, otherwise through move 10 for opening, then middlegame. Four plies are required for a phase summary.

## Releases and updates

Every change comes in through a pull request. When one is merged into `main`, GitHub Actions tests the app, builds the installer and publishes it as a release, tagged with the version in `package.json`. A merge that leaves the version as it is publishes nothing new. Each release also carries `Vesper-Chess-Update.json` and `Vesper-Chess-Update.tar.gz`, made by `node scripts/bundle.mjs` from the packaged copy.

A copy installed from a release finds newer ones by itself, shortly after the start, every six hours and with **Check for updates** in Settings. It reads the list of files in the newest release of the repository it was built from and downloads one archive over HTTPS. Nothing about you or your PC is sent along. Each file is checked against its SHA-256 before use. **Restart to update** appears when a version is ready, and the next start uses it anyway. A version that fails to open its window twice is dropped for the last good one. **Check for updates** tries it once more. After an update a line says what is new: the title of the merged pull request. When Electron or an engine changed, **Get version** opens the page with the new installer in the browser instead.

A copy built on the developer's own PC with `npm run installer` looks in `release/updates` on that PC instead, at startup and every 20 seconds while open. The rest works the same way. Publish with `node scripts/ship.mjs "What changed"`. Add `--minor` for a release with new features. With `--tested` it publishes the version in `package.json` without testing it again, and only if GitHub has passed this very commit. `node scripts/update-smoke.mjs` tries good and broken updates on the built app, from a folder and from a local stand-in for GitHub. Add `--packed` for the packaged one.

**A copy for someone else.** `npm run share` builds `release/share/Vesper-Chess-Setup-x64.msi`, the same installer the releases carry. It has the current code and no path of this computer, and it follows the releases of the repository in the git remote. It leaves out the GPU engine, which needs an NVIDIA card and is most of the size, and reviews with Stockfish. Nothing from `%LOCALAPPDATA%\Vesper Chess` is part of any installer. Do not install the shared copy on this PC, because it would replace the one that updates itself from `release/updates`. Changes to Electron or the engines need the full installer, `npm run installer`.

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
node scripts/feature-smoke.mjs
```

The last four use a local stand-in for Lichess, Chess.com, Wikibooks, the puzzle set and the tablebase, so they need no internet and no real account. The last one runs every check in `scripts/checks`, or only those you name. The logo in `src/logo.ts` is also the Windows icon: packaging draws the icon from it. `tests/fixtures/tablebase.json` holds recorded tablebase answers, made with `scripts/record-tablebase.ts`.

The explicit setup command retrieves pinned official releases and checks SHA-256. Omit --gpu for a CPU-only setup on a clean tree. Electron's official Windows runtime is installed on first use. The desktop smoke test targets the GPU package. The benchmark runs on the same three games, 82 plies, with disk cache disabled and a new pool per run, four CPU threads, 96 MB CPU hash and MultiPV 2. It sums first-pass and completed wall time across games, including initialization. The reference uses Stockfish at 500,000 nodes per search. Stability means exact primary label or first-move agreement across all plies. See [machine results](docs/benchmark.json), including settings, traces and verification disagreements. These short games are a regression sample, not a strength ranking.

Max Stockfish is the default because it agreed best with a 10-million-node reference, see [Local opponent and review guide](docs/engines-and-bots.md). The published benchmark file predates repeatable searches and the Max preset. See [workflow checklist](docs/workflow.md) and [notices](NOTICES.md). Other hardware, third-party engine behavior and actual local Syzygy data have not been independently tested.
