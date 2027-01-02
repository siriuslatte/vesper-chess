// Setting up a position by hand. It takes the place of the whole page, with a
// board of its own.
import { useState } from "react";
import { makeBoardFen, parseBoardFen, parsePiece } from "chessops/fen";
import { keys, Piece, type Theme } from "./art";
import { Board } from "./board";
import { INITIAL_FEN, position } from "./game";
import { Choice, Over, Row, Rows } from "./kit";
import "./editor.css";
/** What keeps a position from being one, in words. */
function issueOf(fen: string) {
  try {
    position(fen);
    return "";
  } catch (e) {
    const x = String(e);
    if (/ERR_(KINGS|EMPTY)/.test(x)) return "Place one king of each color";
    if (x.includes("ERR_OPPOSITE_CHECK"))
      return "The side that just moved is in check";
    if (x.includes("ERR_PAWNS_ON_BACKRANK"))
      return "Move the pawns off the last ranks";
    if (x.includes("six FEN")) return "The FEN is not complete";
    if (x.includes("Castling")) return "Castling needs king and rook at home";
    if (x.includes("En passant"))
      return "En passant does not fit this position";
    return "This position cannot happen";
  }
}
const tidy = (text: string) => text.trim().replace(/\s+/g, " ");
const sides = [
  ["w", "White"],
  ["b", "Black"],
] as const;
const castles = [
  ["K", "White O-O"],
  ["Q", "White O-O-O"],
  ["k", "Black O-O"],
  ["q", "Black O-O-O"],
] as const;
export function Editor({
  theme,
  launch,
  tell,
  initial,
  close,
}: {
  theme: Theme;
  /** Opens the position for analysis. */
  launch: (fen: string) => void;
  tell: (text: string) => void;
  initial: string;
  close: () => void;
}) {
  const [fields, put] = useState(initial.split(" ")),
    [brush, select] = useState("P"),
    // What someone typed, as long as it is no position.
    [raw, write] = useState<string>();
  const set = (to: string[]) => {
    put(to);
    write(undefined);
  };
  const grid = parseBoardFen(fields[0]).unwrap(),
    fen = fields.join(" "),
    issue = issueOf(raw === undefined ? fen : tidy(raw));
  const update = (i: number, v: string) =>
    set(fields.map((x, n) => (n === i ? v : x)));
  return (
    <Over name="Set up a position" whole close={close}>
      <div className="field">
        <Board
          grid={grid}
          flip={false}
          theme={theme}
          edit={(n) => {
            if (brush) grid.set(n, parsePiece(brush)!);
            else grid.take(n);
            update(0, makeBoardFen(grid));
          }}
        />
      </div>
      <div className="panel editor">
        <div className="palette" role="group" aria-label="Pieces">
          {Array.from(keys, (k) => (
            <button
              title={k}
              key={k}
              aria-pressed={k === brush}
              onClick={() => select(k)}
            >
              <Piece k={k} theme={theme} />
            </button>
          ))}
        </div>
        <div className="seg">
          <button aria-pressed={!brush} onClick={() => select("")}>
            Eraser
          </button>
          <button onClick={() => set("8/8/8/8/8/8/8/8 w - - 0 1".split(" "))}>
            Clear board
          </button>
          <button onClick={() => set(INITIAL_FEN.split(" "))}>Reset</button>
        </div>
        <Choice
          label="Side to move"
          name="To move"
          value={fields[1]}
          options={sides}
          choose={(v) => update(1, v)}
        />
        <div className="choice" role="group" aria-label="Castling rights">
          <span aria-hidden>Castling</span>
          {castles.map(([k, name]) => (
            <button
              key={k}
              aria-label={name}
              aria-pressed={fields[2].includes(k)}
              onClick={() =>
                update(
                  2,
                  castles
                    .map(([x]) => x)
                    .filter((x) => (x === k) !== fields[2].includes(x))
                    .join("") || "-",
                )
              }
            >
              <Piece k={k < "a" ? "K" : "k"} theme={theme} />
              {name.slice(6)}
            </button>
          ))}
        </div>
        <Rows>
          <label className="entry">
            <b>En passant</b>
            <input
              value={fields[3].replace("-", "")}
              placeholder="None"
              maxLength={2}
              spellCheck={false}
              onChange={(e) => update(3, e.target.value || "-")}
            />
          </label>
          {["Moves without a capture", "Move number"].map((name, i) => (
            <label className="entry" key={name}>
              <b>{name}</b>
              <input
                type="number"
                min={i}
                max={9999}
                value={fields[i + 4]}
                onChange={(e) => update(i + 4, e.target.value)}
              />
            </label>
          ))}
          <label className="entry">
            <b>FEN</b>
            <input
              aria-label="FEN"
              value={raw ?? fen}
              spellCheck={false}
              onFocus={(e) => e.target.select()}
              aria-invalid={raw !== undefined}
              onBlur={() => raw?.trim() || write(undefined)}
              onChange={(e) => {
                const text = tidy(e.target.value);
                if (issueOf(text)) write(e.target.value);
                else set(text.split(" "));
              }}
            />
          </label>
          <Row
            press={() =>
              void navigator.clipboard
                .writeText(fen)
                .then(() => tell("FEN copied"))
            }
          >
            Copy FEN
          </Row>
        </Rows>
        <div className="acts">
          <button className="go" disabled={!!issue} onClick={() => launch(fen)}>
            {issue || "Analyze"}
          </button>
        </div>
      </div>
    </Over>
  );
}
