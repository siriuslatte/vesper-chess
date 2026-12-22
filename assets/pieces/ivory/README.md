# Green & ivory chess asset pack

12 individual RGBA PNG sprites, each 256 × 256 pixels, with transparent backgrounds and consistent scale and baseline. Extracted from the generated chessboard concept; not official Chess.com assets. The source raster is lower resolution than the exported sprites; these are resampled, not native vector artwork.

## License

The twelve images were generated with an AI tool. The app’s owner supplies them under GPL-3.0-or-later, like the rest of Vesper Chess. See `LICENSE` at the top of the repository.

## Integration

- `wK.png` through `bP.png`: `w` = white, `b` = black; `K` king, `Q` queen, `R` rook, `B` bishop, `N` knight, `P` pawn.
- Only the piece images are kept here. The pack’s `theme.json`, `board-reference.png` and `preview.png` are not part of the repository.

Render a responsive 8 × 8 grid of equal square cells, light at a8 and h1, with each sprite occupying its entire square using contain fitting. Do not trim transparent padding or stretch each piece independently. Draw coordinates, highlights, arrows, legal move markers and selection states as separate UI layers. Flip the board by reversing ranks/files, not by rotating individual sprites.
