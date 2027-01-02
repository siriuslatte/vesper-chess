// Everything else there is to do with a game: what is known about it, its
// reviews, and ways to take it somewhere.
import { useState } from "react";
import type { RecordGame } from "./game";
import { facts } from "./games";
import { engines, versionOf } from "./keeping";
import { Choice, Over, Rest, Row, Rows, Say } from "./kit";
import type { Report } from "./review";
import { presets, type Config } from "./shared";
export function GameMenu({
  g,
  reports,
  report,
  pick,
  again,
  editor,
  copy,
  train,
  save,
  close,
}: {
  g: RecordGame;
  /** The finished reviews, when there are several. */
  reports: Report[];
  report?: Report;
  pick: (x: Report) => void;
  /** Opens the choice for another review. */
  again?: () => void;
  editor: () => void;
  copy: () => void;
  /** Practices the opening, when the game began where games begin. */
  train?: () => void;
  /** Saves the game: as it came, with the lines added, or with the review. */
  save: (what: "original" | "lines" | "review") => void;
  close: () => void;
}) {
  const then = (f: () => void) => () => {
    close();
    f();
  };
  return (
    <Over name="Game details" close={close}>
      <Rest className="facts" label="About the game">
        {facts(g).map(([k, v]) => (
          <Row key={k} note={v} title={v}>
            {k}
          </Row>
        ))}
      </Rest>
      {reports.length > 1 && (
        <Rows label="Reviews of this game">
          {[...reports]
            .sort((a, b) => versionOf(a).localeCompare(versionOf(b)))
            .map((x) => (
              <Row
                key={versionOf(x)}
                on={x === report}
                note="Review"
                press={then(() => pick(x))}
              >
                {versionOf(x)}
              </Row>
            ))}
        </Rows>
      )}
      <Rows>
        {again && (
          <Row note={report && versionOf(report)} press={again}>
            Review again
          </Row>
        )}
        {train && <Row press={train}>Train this opening</Row>}
        <Row press={then(editor)}>Set up this position</Row>
        <Row press={then(copy)}>Copy FEN</Row>
        <Row press={() => save("original")}>Save the game</Row>
        <Row press={() => save("lines")}>Save with my lines</Row>
        <Row press={() => save("review")}>Save with the review</Row>
      </Rows>
    </Over>
  );
}
/** Another review of a game, with another engine or more time. */
export function Again({
  c,
  network,
  reports,
  start,
  close,
}: {
  c: Config;
  /** Whether the second engine is there as well. */
  network: boolean;
  /** The reviews there are already. */
  reports: Report[];
  start: (c: Config) => void;
  close: () => void;
}) {
  const [x, set] = useState(c);
  return (
    <Over name="Review again" close={close}>
      <Say title="How deep should I look?" />
      {network && (
        <Choice
          label="Engine"
          value={x.mode}
          options={(["sf", "lc", "hybrid"] as const).map((k) => [
            k,
            engines[k],
          ])}
          choose={(mode) => set({ ...x, mode })}
        />
      )}
      <Rows tall label="Effort">
        {(Object.keys(presets) as Config["preset"][]).map((preset) => (
          <Row
            key={preset}
            on={preset === x.preset}
            note={
              reports.some(
                (r) => r.config.mode === x.mode && r.config.preset === preset,
              )
                ? "Done before"
                : undefined
            }
            press={() => set({ ...x, preset })}
          >
            {preset}
          </Row>
        ))}
      </Rows>
      <div className="acts">
        <button className="go" onClick={() => start(x)}>
          Start review
        </button>
      </div>
    </Over>
  );
}
