// Lines to play on the board: what came of a move and what would have come of
// another one, and what the engine suggests.
import type { Chess } from "chessops/chess";
import { Badge } from "./badge";
import { sans, type RecordGame } from "./game";
import { controlOf } from "./games";
import { Rows } from "./kit";
import { written } from "./notation";
import type { Browse } from "./panels";
import type { Row } from "./review";
import { display, type Line } from "./shared";
/** "10 min" or "3 + 2", as players call it. */
export function clockOf(g: RecordGame) {
  const t = controlOf(g);
  if (!t?.base) return "";
  const time = t.base % 60 ? t.base + " s" : t.base / 60 + "";
  return t.plus ? time + " + " + t.plus : t.base % 60 ? time : time + " min";
}
/** The lines of a reviewed move, beside each other. */
export function Ways({
  r,
  p,
  playing,
  browse,
}: {
  r: Row;
  /** The position before the move. */
  p: Chess;
  /** The line that is on the board right now. */
  playing: { moves: string[] };
  browse: Browse;
}) {
  const [played] = r.actual.pv,
    ways: { name: string; pv: string[]; badge?: string; offset?: number }[] = [
      // An offer is shown as it goes when it is taken.
      r.acceptance
        ? { name: "If they take", pv: r.acceptance, badge: r.label }
        : { name: "Played line", pv: r.actual.pv, badge: r.label },
    ];
  if (r.best.pv[0] !== played)
    ways.push({ name: "Best line", pv: r.best.pv, badge: "Best" });
  if (r.second && ![played, r.best.pv[0]].includes(r.second.pv[0]))
    ways.push({ name: "Second choice", pv: r.second.pv });
  if (r.threat) ways.push({ name: "Threat", pv: r.threat.pv, offset: 1 });
  return (
    <div className="seg" role="group" aria-label="Lines">
      {ways.map((w) => (
        <button
          key={w.name}
          title={w.name}
          aria-pressed={w.pv.join() === playing.moves.join()}
          onClick={() => browse(w.name, w.pv, w.offset)}
        >
          {w.badge && <Badge name={w.badge} />}
          {w.offset ? w.name : sans(p, w.pv)[0]}
        </button>
      ))}
    </div>
  );
}
/** What the engine suggests in a position, one row for each line. */
export function Ideas({
  p,
  lines,
  count = 3,
  white,
  playing,
  browse,
}: {
  p: Chess;
  /** Nothing yet while the engine looks at a new position. */
  lines?: Line[];
  count?: number;
  white: boolean;
  playing?: string[];
  browse: Browse;
}) {
  if (!lines)
    return (
      <div className="rows" aria-busy>
        {Array.from({ length: count }, (_, i) => (
          <div className="entry" key={i} />
        ))}
      </div>
    );
  return (
    <Rows label="Engine lines">
      {lines
        // Between two depths the engine can name the same move twice.
        .filter((l, i) => i === lines.findIndex((x) => x.pv[0] === l.pv[0]))
        .map((l) => {
          const line = sans(p, l.pv).slice(0, 10);
          return (
            <button
              key={l.pv[0]}
              className="entry"
              title={"Depth " + l.depth}
              aria-current={l.pv === playing || undefined}
              onClick={() => browse("Engine line", l.pv)}
            >
              <span className="lead">{display(l, white)}</span>
              <b>{line[0]}</b>
              <span className="flow">{written(p, line, 1)}</span>
            </button>
          );
        })}
    </Rows>
  );
}
