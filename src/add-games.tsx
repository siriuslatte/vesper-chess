// Bringing games in: pasted, from a file, from an account, or played here.
import { useRef, useState } from "react";
import { tagIn } from "./game";
import type { Bunch } from "./collection";
import { outcome } from "./games";
import { Go, Over, Rest, Row, Rows, Say } from "./kit";
import "./add-games.css";
/** A file with many games on its way into the library. */
export type Taking = { share: number; came: number };
const count = (n: number) =>
  n.toLocaleString("en") + (n === 1 ? " new game" : " new games");
export function AddGames({
  bunch,
  taking,
  read,
  file,
  one,
  all,
  stop,
  accounts,
  board,
  editor,
  close,
}: {
  /** The games found in a file, before they come in. */
  bunch?: Bunch;
  taking?: Taking;
  read: (pgn: string) => void;
  file: (f?: File) => void;
  one: (pgn: string) => void;
  all: () => void;
  stop: () => void;
  accounts: () => void;
  /** An empty game, where one plays both sides. */
  board: () => void;
  editor: () => void;
  close: () => void;
}) {
  const [text, write] = useState(""),
    picker = useRef<HTMLInputElement>(null);
  if (taking)
    return (
      <Over name="Add games" close={close}>
        <Say title={taking.came.toLocaleString("en") + " imported"} />
        <progress aria-label="Import" value={taking.share} max={1} />
        <div className="acts">
          <button onClick={stop}>Stop</button>
        </div>
      </Over>
    );
  if (bunch) {
    const chapters =
      new Set(bunch.first.map((pgn) => tagIn(pgn, "Event"))).size > 1;
    return (
      <Over name="Add games" title={count(bunch.fresh)} close={close}>
        <Rest label="Games in the file">
          {bunch.first.map((pgn, i) => (
            <Row
              key={i}
              title={tagIn(pgn, "Event") || undefined}
              // Chapters of a study have their name here.
              note={[
                outcome(tagIn(pgn, "Result") || ""),
                chapters && tagIn(pgn, "Event"),
              ]
                .filter((x) => x && x !== "*")
                .join(", ")}
              press={() => one(pgn)}
            >
              {tagIn(pgn, "White") || "White"} –{" "}
              {tagIn(pgn, "Black") || "Black"}
            </Row>
          ))}
        </Rest>
        <div className="acts">
          <Go press={all}>Import all</Go>
        </div>
      </Over>
    );
  }
  return (
    <Over name="Add games" close={close}>
      <textarea
        className="paste"
        autoFocus
        aria-label="PGN"
        placeholder="Paste a game"
        value={text}
        spellCheck={false}
        onChange={(e) => write(e.target.value)}
      />
      <input
        hidden
        type="file"
        ref={picker}
        accept=".pgn,.txt"
        onChange={(e) => {
          file(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <Rows>
        <Row note="PGN" press={() => picker.current?.click()}>
          Open a file
        </Row>
        <Row note="Chess.com, Lichess" press={accounts}>
          Accounts
        </Row>
        <Row press={board}>Play both sides</Row>
        <Row press={editor}>Set up a position</Row>
      </Rows>
      <div className="acts">
        <button
          className="go"
          disabled={!text.trim()}
          onClick={() => read(text)}
        >
          Add
        </button>
      </div>
    </Over>
  );
}
