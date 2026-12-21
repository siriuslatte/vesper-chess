# Green & ivory chess asset pack

12 individual RGBA PNG sprites, each 256 × 256 pixels, with transparent backgrounds and consistent scale and baseline. Extracted from the generated chessboard concept; not official Chess.com assets. The source raster is lower resolution than the exported sprites; these are resampled, not native vector artwork.

## Integration
- `pieces/wK.png` through `pieces/bP.png`: `w` = white, `b` = black; `K` king, `Q` queen, `R` rook, `B` bishop, `N` knight, `P` pawn.
- `theme.json`: piece paths and suggested solid board colors sampled from the concept. The original reference has slight tonal variation; the flat colors are an approximation.
- `board-reference.png`: full visual reference, not a gameplay texture.
- `preview.png`: sprite contact sheet, not a gameplay texture.

Render a responsive 8 × 8 grid of equal square cells, light at a8 and h1, with each sprite occupying its entire square using contain fitting. Do not trim transparent padding or stretch each piece independently. Draw coordinates, highlights, arrows, legal move markers and selection states as separate UI layers. Flip the board by reversing ranks/files, not by rotating individual sprites.
