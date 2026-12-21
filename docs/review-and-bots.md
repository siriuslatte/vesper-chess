# Vesper desktop design

The board stays in place while the right panel changes from overview to coaching, retry, or analysis. The default design pairs the green-and-ivory Meadow board and Ivory piece sprites with a graphite workspace. Settings → Theme offers six boards, the Ivory and Vesper classic piece sets, and custom images. Pieces slide between squares, except when the system asks for reduced motion. Amber marks the last move, teal the selected piece, blue the suggested move and red a checked king. Lime marks the main action and active controls. The optional Club layout gives more room to the board and moves navigation to the left rail. Move badges use both a symbol and a label so their meaning survives differences in color perception.

## Review a game

| Step | What the player sees and does |
| --- | --- |
| Open a game | Import or paste PGN, or reopen a game from Library. Show the players, opening, event, and result beside the board. Start a review from the imported game. |
| See what mattered | The overview shows each side’s accuracy, a standout move or the biggest swing, and the move breakdown. While the engine is working, show progress and mark early accuracy as provisional. The evaluation timeline jumps directly to a position. |
| Understand a move | **Start guided review** jumps to the first key move for the selected side. Coach shows what was played, what the engine preferred, and the consequence. Use **Key moves** to skip between moments or the move list to inspect any ply. |
| Learn the alternative | **Best line** replays the continuation on the board. **Retry** restores the position before the decision and hides the answer. Offer a source-square hint, then the solution. Save the position to Practice for another session. |
| Investigate | **Analysis** shows engine variations for the current position. The player can try a move on the board, follow a branch, and return to the original game. |

At the minimum desktop window size, keep the board square and the transport visible. The inspector and move list can scroll independently. The keyboard can step through a game with the arrow keys, jump with Home and End, and flip with F.

## Play a bot

Add **Play bots** as its own destination after the review workflow. Use a local roster with an original portrait, an approximate strength, and a short description of how each bot tends to play. Keep strength and style visible when choosing an opponent. Start with a few bots in each band.

| Band | Proposed estimated Elo | What the roster should offer |
| --- | --- | --- |
| Beginner | 400–799 | Straightforward openings and opportunities to spot hanging pieces |
| Developing | 800–1199 | More consistent development, with occasional missed tactics |
| Club | 1200–1599 | Dependable basic tactics and different opening preferences |
| Advanced | 1600–1999 | Stronger calculation and more varied positional play |
| Expert | 2000+ | Consistent tactics and tighter conversion of advantages |

The player chooses a bot, side, and a clock or untimed play. Reuse the board and player cards. During play, the inspector shows the bot, game status, and move history. When the game ends, save it locally and make **Review game** the primary action, opening the same review workspace with the player’s side selected. Offer a rematch from the result screen.

Treat the displayed band as an estimate. Calibrate the roster against reference opponents at supported time controls before showing precise ratings. Give bots distinct styles through opening preferences and how they choose between plausible moves. Run postgame review with the normal review engine settings so feedback stays consistent across opponents.
