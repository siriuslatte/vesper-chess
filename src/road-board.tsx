// The road to candidate master as a board: four pawns walk up it, and each of
// them becomes a queen where the goal is.
import { Piece } from "./art";
import { Squares } from "./chart";
import type { Mark } from "./road";
import "./road.css";
/** The second, fourth, sixth and eighth file. */
const file = (i: number) => 2 * i + 1;
export function RoadBoard({
  list,
  press,
}: {
  list: Mark[];
  press: (m: Mark) => void;
}) {
  return (
    <Squares>
      <div className="road" role="group" aria-label="Road to candidate master">
        {list.map((m, i) => (
          <button
            key={m.id}
            style={{ left: file(i) * 12.5 + "%" }}
            title={m.name + " " + (m.value ?? "—") + " of " + m.goal}
            onClick={() => press(m)}
          >
            <small>{m.goal}</small>
            {/* One rank for where the pawn starts, and six for the way. */}
            <i style={{ height: (1 + 6 * m.part) * 12.5 + "%" }} />
            <span style={{ bottom: (1 + 6 * m.part) * 12.5 + "%" }}>
              <Piece k={m.part < 1 ? "P" : "Q"} />
            </span>
            <b>
              {m.value ?? "—"}
              <small>{m.name}</small>
            </b>
          </button>
        ))}
      </div>
    </Squares>
  );
}
