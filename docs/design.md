# How Vesper looks

One idea carries the whole app: **the board is as tall as the window, and the
panel beside it is the rest of the board.** Every line in the panel goes on
where a line of the board ends. Nothing floats, nothing has a frame around it,
and the pieces are the only pictures.

## The frame

`src/frame.ts` measures the window, `src/base.css` has the colors and letters,
`src/kit.tsx` has the parts. A room never measures the window itself.

- `--rank` is one square of the board, `--half` is half of it. **Every height
  in the panel is a number of half ranks.** There are 15 of them below the bar
  on a wide screen and 16 on a narrow one, where the bar goes over the board.
- The first column of the panel (`--first`) is as wide as a square. Numbers,
  faces and the coach stand there. Names start right after it, all on one line
  down the page.
- The smallest window leaves 1044 x 681 pixels. Everything has to fit there
  without scrolling the page. Only a list may scroll, and it ends with a whole
  row.
- The left side is always one of these: a board, a wall of pictures, or a chart
  on the squares of a board. It is never empty.
- The strip between the board and the panel shows who is ahead. It is there
  only where that is known.

## The rules

1. **One yellow field.** `--go` is the one thing to do next. It is the last
   block of the panel, at the bottom right, in every room. There is never a
   second one, and there is none while the thing to do is a move on the board.
   Hints and solutions are not yellow. In a running game the student's own row
   is the yellow field, as long as it is their move.
2. **Ink is what is chosen.** Two light greys by turns are what can be pressed.
   White is what is only there to read.
3. **Three sizes of letters:** 1.375rem bold for a title, a number that counts
   or the yellow field, 1.0625rem for everything else, 0.875rem below a picture
   or on a chart. Only the clocks of a running game are larger, about as high
   as a square, and so are the clock, the score and the called square of an
   exercise against the clock. Weight does the rest. One font, no italics, no
   capitals for emphasis.
4. **Color means something.** Green is good, red is bad, and they are words or
   whole fields, never decoration. An opponent of the app brings its own colors
   for the squares. No gradients, no shadows, no glow, no round corners, no
   borders, no cards, no icons in boxes, no switches that slide.
5. **Say it once, and only if it is needed.** A row is a name and at most one
   detail. There are no subtitles, no instructions, no greetings. The coach may
   talk for up to five sentences; everything else is a few words. Words are
   plain and short, in sentence case: "Play Bram", "Show his move".
6. **A number answers a question** the student has, and it stands beside its
   name. Without enough games there is a plain sentence instead of a zero.
7. **Pictures are real.** A board shows a position that has to do with the
   page. Charts stand on the squares. Posters are made of the same pieces.
8. **Things stay where they are.** The coach stands on the same line and the
   action in the same corner on every page. What is not possible right now is
   grey, and what does not exist is not there at all.
9. **Motion is short and explains something.** Below 300 ms, and none for
   people who have turned it off. Nothing moves by itself but the coach's eyes.
10. **The keyboard works.** Everything that can be pressed is a button in a
    sensible order with a visible focus. Enter does the yellow thing, Escape
    goes back, arrows walk through moves.

A dark page is for someone who plays Black: in a game and in its review. The
student can have it always or never.

## The parts

All of them are in `src/kit.tsx` unless another file is named.

| Part                                                                          | What it is for                                                                                                                                             |
| ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Stage`                                                                       | A page. `field` stands in the place of the board, the children are the panel, `over` lies above the panel.                                                 |
| `Over`                                                                        | Something opened over the panel. It closes with Escape and the focus goes back.                                                                            |
| `Say`                                                                         | The coach and his words. He stands on the bottom line of the block, and the block takes the height that nothing else needs. `who` puts someone else there. |
| `.sum`                                                                        | The coach’s line with two ends: what counts, and what it is measured by.                                                                                   |
| `Rows`, `Row`                                                                 | A list. `lead` is the number in the first column, `note` the detail at the end. Tall rows are a rank high.                                                 |
| `Rest`                                                                        | The same for a list that may be longer than the page. It takes the height that is left.                                                                    |
| `Seg`                                                                         | One of a few, side by side.                                                                                                                                |
| `Choice`                                                                      | The same with a name in the first column.                                                                                                                  |
| `Switch`                                                                      | A row that says On or Off.                                                                                                                                 |
| `Track`                                                                       | Squares that fill one after the other.                                                                                                                     |
| `Wall`                                                                        | Pictures on light and dark squares, in the place of the board.                                                                                             |
| `Go`                                                                          | The yellow field. Enter presses it.                                                                                                                        |
| `.acts`                                                                       | The last block: what to do. The last button is the yellow one.                                                                                             |
| `Board`, `Diagram` in `src/board.tsx`                                         | The board, and a small one that only shows.                                                                                                                |
| `Squares`, `Chart`, `Columns`, `Spark`, `Delta` in `src/chart.tsx`            | Numbers, drawn on the squares of an empty board or in a row.                                                                                               |
| `Man`, `Poster`, `Face` in `src/figures.tsx`, `Scene` in `src/lesson-art.tsx` | Pieces, opponents and openings as pictures.                                                                                                                |
| `ScoreSheet`, `MoveLine` in `src/score.tsx`                                   | The moves of a game, as a list and as one line.                                                                                                            |
| `Guide` in `src/coach.tsx`                                                    | The coach alone, in a mood.                                                                                                                                |
| `useKeys`                                                                     | What the keys do on a page.                                                                                                                                |

A page has exactly one part that takes the height that is left: the coach, a
`Rest`, or a list of moves. Everything else has a fixed number of half ranks.
If a page stays too empty, the rows are tall. If it is too full, something does
not belong there.

Every room has its own style sheet, and each of its selectors begins with a
class of that room. A room only styles what the kit does not have.

## Is it clean?

Before a page is done, look at it in 1044 x 681, 1440 x 900 and 3440 x 1392
and ask:

- What do I see first, and is that the thing that matters here?
- Could this page belong to any other app if I changed the name? Then it is
  not done.
- What can go? Take it away and look again.
- Does every line of the panel meet a line of the board?
- Is there one yellow field, in its corner?
- Is any word cut off, any row half visible, any number without a name?
  `misfits` in `scripts/test-window.mjs` finds the first two by itself, and the
  desktop tests ask it in every room.
