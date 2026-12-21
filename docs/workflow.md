# Public workflow and Vesper equivalents

Reviewed the [documented desktop flow and examples](https://support.chess.com/en/articles/8584089-how-does-game-review-work), [classification guidance](https://support.chess.com/en/articles/8572705-how-are-moves-classified-what-is-a-blunder-or-brilliant-etc), [accuracy overview](https://support.chess.com/en/articles/8708970-how-is-accuracy-in-analysis-determined) and [Skills](https://support.chess.com/en/articles/16243840-what-are-skills-on-chess-com). Reference behavior comes from these public pages. No account or private product access was used.

| Public workflow                       | Local implementation                                                                                                                                             |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Start a postgame review and reopen it | Import PGN, Run review, Library, indexed local reports with partial results                                                                                      |
| Highlights and turning points         | Overview shows the largest expected-score drop, side accuracy, result, phase data and a clickable advantage graph                                                |
| Move categories                       | Colored badges, counts per player, classification menu and side filter, with the independent model described in the README                                       |
| Follow the coach                      | Select a move or step with arrow keys. Coach shows played and preferred SAN, both evaluations, evidence, candidate continuation                                  |
| Explore ideas and threats             | Show idea replays the played line. Show threat shows the tactical response or the concrete trap. Best line replays the principal variation. Step, play or return |
| Skip to important moves               | Previous and next key moves cycle through large losses, special finds and missed mates. A classification filter cycles through those matches instead             |
| Correct a decision                    | Retry restores the preceding board. Hint marks the source. Solution reveals the engine choice. Attempts use a same-root engine comparison                        |
| Opening context                       | Local ECO data and observed results for three or more imported games with the same opening                                                                       |
| Practice and skill credit             | Bookmark a move. Practice counts development, castling and tactical evidence from completed reports once per study. Suggestions group large losses by phase      |
| Adjust visual guidance                | Settings controls bar, graph, arrows, badges, theme, autoplay and delay. The side picker lives above the moves                                                   |
| Analyze a variation                   | Analysis runs a separate MultiPV search from the played history. Record branches by moving pieces and export the tree                                            |
| Services outside this app             | No remote analysis, online courses, avatars, account integration, paid features or performance rating                                                            |

Vesper uses its own layout, vector graphics, wording and score model. The local figures cannot be compared directly with proprietary review scores.
