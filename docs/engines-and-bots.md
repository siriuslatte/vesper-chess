# Local opponent and review guide

## Practice opponents

| Opponent | Estimated Elo | Playing preference                  |
| -------- | ------------: | ----------------------------------- |
| Pip      |           450 | Captures, early queen sorties       |
| Clover   |           650 | Pawn advances and a large center    |
| Ziggy    |           850 | Knight jumps and forks              |
| Saffron  |          1100 | Fast development and active bishops |
| Bram     |          1320 | King safety, Caro-Kann structures   |
| Ember    |          1500 | Gambits, including 1.e4 e5 2.f4     |
| Miso     |          1700 | Exchanges and simplified positions  |
| Vega     |          1900 | Sicilians and direct attacks        |
| Indigo   |          2150 | Fianchettoes and long diagonals     |
| Onyx     |          2500 | Forcing lines, deeper calculation   |

Play untimed or choose one of twelve clocks, from 1 minute to 60. A plus sign gives the seconds added after each move. The player clock starts when the board opens. Opening another room pauses both clocks, and Play continues the same game. Take back restores the clock at the beginning of your prior turn. Clocks and results are included in exported PGNs. Threefold repetition and the fifty-move claim are automatic. Games are capped at 1,024 half-moves. A loss on time becomes a draw when the other side has insufficient mating material according to chessops.

## How the bots choose a move

Each bot begins with a move that suits its character and plays its own favorite openings first, then replies that people really play, weighted by how common they are. After that Stockfish 19 scores every legal move at full strength for up to 1.1 seconds. A small model then picks one the way a player of that strength would.

The model was fitted to about 31,500 decisions from the Lichess open database, January 2014, CC0, covering players from 1050 to 2250. It weighs how good a move looks at a glance, after a short look and after a deep one, plus habits such as capturing, recapturing, developing and saving an attacked piece. On positions it had not seen it chose the human move 31 to 46% of the time. Large mistakes were about as common as in the real games: 15.6% against 14.2% near 1500. Style then tips close choices. Rebuild it with `scripts/learn-games.ts` and `scripts/learn-players.ts`.

Below 1100 the data has nobody to learn from, so Pip, Clover and Ziggy also overlook things (`src/oversight.ts`): an attacked piece, a square that is not safe, a guard that walks away, a free piece, a mate on the next move. Pip misses one of its own attacked pieces about six times in ten, a recapture hardly ever. What it does not see does not count, and everything else it judges as before. These three also know fewer opening moves. From 1100 up nothing changes. The rates are reasoned and **have not been measured in games yet**.

Echo stands beside the ladder and is always about as strong as you: its strength follows your rating against the bots, and your usual rating while that rests on few games.

## Measured strength

The first three rows are from before those three learned to overlook things, so they are too high now. Measure them again with `npx tsx scripts/bot-elo.ts 60 2 .tmp/bot-low.json low`, on a PC that is free. Its last column counts the moves that leave a piece hanging.

The bots played each other and Stockfish's limited levels, with shorter searches than in the app. Stockfish's levels hold the scale in place. That scale is not an online rating, and a player's feel for a label differs from it. A game report against the earlier bots also showed its 1500 to be too easy, so bots from 1500 up aim about 200 above their label here.

| Bot     | Label | Measured on Stockfish's scale | Likely range |
| ------- | ----: | ----------------------------: | ------------ |
| Pip     |   450 |                           839 | 633–988      |
| Clover  |   650 |                           938 | 739–1098     |
| Ziggy   |   850 |                          1140 | 987–1273     |
| Saffron |  1100 |                          1248 | 1182–1307    |
| Bram    |  1320 |                          1494 | 1420–1570    |
| Ember   |  1500 |                          1662 | 1566–1735    |
| Miso    |  1700 |                          1909 | 1859–2002    |
| Vega    |  1900 |                          2180 | 2112–2282    |
| Indigo  |  2150 |                          2416 | 2328–2507    |
| Onyx    |  2500 |                          2625 | 2559–2693    |

Stockfish has no level below 1320, so the first four values rest on games between the bots and are the least certain. From 1500 up the dial runs past the ratings in the data, and those bots are strong rather than strictly human. Rerun with `scripts/bot-elo.ts`. The strength dial is in `src/rivals.ts`. [Games of the last full run](bot-elo.json) predate the final setting of the first four bots.

## Repeatable reviews

Stockfish reviews used to share four threads and a warm hash between positions. Over six fresh reviews of four games (127 half-moves), 43 moves received more than one label. Each search now uses one thread, and up to eight searches run side by side. The first look clears the hash before every search. The deeper look clears it before every move. The same settings give identical labels, scores and best moves on every run.

The table compares Stockfish presets with a reference of 10 million nodes per search. It comes from the same engine, so it measures depth and not absolute truth. Large errors are moves whose expected score loss is off by more than 0.05.

| Setup        | Labels changed between runs | Labels matching | Best moves matching | Large errors | Time, all four games |
| ------------ | --------------------------: | --------------: | ------------------: | -----------: | -------------------: |
| Balanced     |                           0 |              95 |                  91 |           12 |                  5 s |
| Deep         |                           0 |             103 |                  90 |            8 |                 14 s |
| Max, default |                           0 |             112 |                  98 |            6 |                 62 s |

These numbers use the vesper-2 scoring curve. The earlier shared-thread Balanced setup matched 93 to 108 labels depending on the run, measured with the old curve.

Version 1.8.0 let up to eight moves in a row share one engine memory, from the last to the first, to judge them better. It was measured afterwards, on 12 games of `tests/fixtures/season.json.gz` with 618 moves in the deeper look at Max:

| Setup             | Labels matching | Best moves matching | Average error of a move's loss | Average loss of a player in a game, off by | Time with 8 engines |
| ----------------- | --------------: | ------------------: | -----------------------------: | -----------------------------------------: | ------------------: |
| Eight moves share |           82.0% |               83.3% |                        0.00633 |                                     0.0018 |               674 s |
| Four moves share  |           81.7% |               82.0% |                        0.00626 |                                     0.0015 |               587 s |
| Every move alone  |           82.4% |               84.5% |                        0.00657 |                                     0.0011 |               512 s |
| Alone, half nodes |           82.8% |               82.2% |                        0.00800 |                                     0.0017 |               263 s |

The reference is a search of 10 million nodes for every move alone, which favors the last two rows a little. The time is worked out from the length of each job on a machine with four processors. Between the first and the third row, the difference in the error of a move is within chance (0.00024 ± 0.00032). The score of a single position is slightly less exact alone, by 0.0009 ± 0.0003. That does not outweigh waiting a third longer and losing up to eight moves per engine with every pause, so every move is searched alone. Half the nodes raise the error of a move for certain.

Lc0 alone changed one label in two Deep runs. Rerun with `node_modules\.bin\tsx.cmd scripts/consistency.ts 5 sf Max`. Build the reference first with `scripts/consistency.ts 1 reference Max 8 256`, about ten minutes. [Raw results](consistency.txt).

## Review engine speed

This section describes the earlier shared-thread engine and is kept for comparison.

The following runs used this PC’s Ryzen 5 5600X and RTX 4060 Ti, the same three games (82 half-moves), Balanced budgets and no score cache. Times in seconds include a cold engine start. The new run used four CPU threads and the old run used two.

| Mode          | Original total | New first pass | New total | Label agreement | Top move agreement | Uncertain |
| ------------- | -------------: | -------------: | --------: | --------------: | -----------------: | --------: |
| Stockfish     |          2.179 |          0.642 |     1.583 |           80.5% |              74.4% |         1 |
| Lc0 CUDA FP16 |         10.144 |          1.256 |     2.496 |           73.2% |              69.5% |         5 |
| Hybrid        |         12.428 |          1.291 |     3.124 |           73.2% |              69.5% |         5 |

[Initial benchmark](benchmark-v1.json) and [new benchmark](benchmark.json) provide hardware, per-move traces and settings. The agreement columns use the new run’s own Stockfish 500,000-node reference. Multithreading and model changes can affect the timing and the final moves, and each benchmark computed its own reference. Hybrid used 46 Stockfish verification searches at critical positions, with 18 disagreements on the label. It continues to score every move using Lc0 for consistency.

The [two-thread interim run](benchmark-tuned-2.json) took 2.609 seconds CPU, 2.462 seconds GPU and 4.119 seconds Hybrid. The [CPU trial](cpu-trials.json) held that deeper reference fixed while testing two through six threads with three repetitions. Four threads gave a median 1.438 seconds and 58/82 exact top-move matches, versus 2.779 seconds and 59/82 at two. Higher thread counts lost more top-move agreement. Rerun with `node_modules\.bin\tsx.cmd scripts/cpu-trials.ts`. Use Deep to spend more search time on a game you especially want to study.

For the bundled Lc0 binary, ClearTree drops tree visits but preserves cached network evaluations with seven history plies. The GPU uses a minibatch of 64 and a single search thread. A different executable keeps conservative new-game resets. UCI workers retry missing final exact scores. A fallback to a prior complete iteration is marked uncertain. Independent CPU and GPU queues allow verification to run in parallel. Stockfish remains a CPU engine. There is no GPU port or reduction in node budgets.

Brilliant (!!) requires evidence of a meaningful sacrifice. Vesper can verify a capture even when the defender’s top choice declines it. The coach can then replay **If they take**. The piece can be the one that moved or one that was left to be taken elsewhere. The count is visible even at zero, except in a low window. The [sample queen sacrifice](brilliant.pgn) finishes with 1.Qxc6+ bxc6 2.Ba6#.
