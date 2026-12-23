// Board vision: the exercises to choose from, and what the student has reached.
import { useRef, useState, type ReactNode } from "react";
import { Chess } from "chessops/chess";
import { parseBoardFen } from "chessops/fen";
import { Diagram } from "./board";
import { Icon, Piece, type Theme as Skin } from "./art";
import { Spark } from "./bits";
import { Guide } from "./coach";
import { note } from "./progress";
import { HeatMap, secs, warmth } from "./vision-board";
import { Tile, type RoundProps } from "./vision-bits";
import { Follow } from "./vision-follow";
import { Timed } from "./vision-timed";
import {
  heat,
  readSight,
  scored,
  slowest,
  timed,
  type Drill,
  type Look,
  type Sight,
} from "./vision";
import "./vision.css";
const names: Record<Drill, string> = {
  squares: "Find the square",
  colors: "Light or dark",
  knight: "Knight routes",
  follow: "Follow the game",
};
export function Vision({ skin, leave }: { skin: Skin; leave: () => void }) {
  const [sight, setSight] = useState(() =>
    readSight(localStorage.getItem("vision")),
  );
  const [round, setRound] = useState<{
    drill: Drill;
    n: number;
    flip: boolean;
  }>();
  const kept = useRef(sight);
  function keep(next: Sight) {
    kept.current = next;
    setSight(next);
    try {
      localStorage.setItem("vision", JSON.stringify(next));
    } catch {}
  }
  const go = (drill: Drill) =>
    setRound({
      drill,
      n: (round?.n || 0) + 1,
      flip:
        sight.look === "random" ? Math.random() < 0.5 : sight.look === "black",
    });
  if (round) {
    const { drill } = round,
      props: RoundProps = {
        title: names[drill],
        ...{ sight, skin },
        flip: round.flip,
        finish: (score) => {
          keep(scored(kept.current, drill, score));
          note("drills");
        },
        leave: () => setRound(undefined),
        again: () => go(drill),
      };
    return drill === "follow" ? (
      <Follow
        key={round.n}
        {...props}
        reached={(level) => keep({ ...kept.current, level })}
      />
    ) : (
      <Timed
        key={round.n}
        {...props}
        drill={drill}
        found={(square, ms) => keep(timed(kept.current, square, ms))}
      />
    );
  }
  const hot = heat(sight),
    slow = slowest(sight, 7);
  return (
    <section className="openings train vision">
      <div className="openings-head">
        <button title="Back to the puzzles" onClick={leave}>
          <Icon name="back" />
        </button>
        <h1>Board vision</h1>
        <div className="spacer" />
        <div className="sides" role="group" aria-label="Seen from">
          {(["white", "random", "black"] as const).map((look: Look) => (
            <button
              key={look}
              aria-pressed={look === sight.look}
              onClick={() => keep({ ...sight, look })}
            >
              {look === "random" ? (
                <Icon name="flip" />
              ) : (
                <Piece k={look === "white" ? "K" : "k"} />
              )}
              {look[0].toUpperCase() + look.slice(1)}
            </button>
          ))}
        </div>
      </div>
      <div className="vision-home">
        <div className="vision-cards">
          {(Object.keys(names) as Drill[]).map((d) => (
            <button
              key={d}
              className={"vision-card " + d}
              data-drill={d}
              aria-label={names[d]}
              onClick={() => go(d)}
            >
              <span className="vision-art" aria-hidden>
                {art[d](skin)}
              </span>
              <span className="vision-name">
                <b>{names[d]}</b>
                <Spark values={sight.recent[d] || []} />
                {sight.best[d] ? (
                  <em>
                    <small>Best</small> {sight.best[d]}
                  </em>
                ) : (
                  <Icon name="arrow" size={22} />
                )}
              </span>
            </button>
          ))}
        </div>
        <div className="card vision-heat">
          <h2>{slow.length ? "Your slowest squares" : "The squares"}</h2>
          <HeatMap
            hot={hot}
            squares={sight.squares}
            flip={sight.look === "black"}
          />
          {slow.length ? (
            <ol>
              {slow.map(({ square, ms }) => (
                <li key={square}>
                  <Tile square={square} skin={skin} />
                  <span className="track">
                    <i
                      style={{
                        width: (100 * ms) / slow[0].ms + "%",
                        background: warmth(hot[square] ?? 0.5),
                      }}
                    />
                  </span>
                  <b>{secs(ms)} s</b>
                </li>
              ))}
            </ol>
          ) : (
            <div className="vision-first">
              <Guide mood="happy" />
              <p>Learn their names first. The rest gets easier.</p>
              <button className="primary" onClick={() => go("squares")}>
                <Icon name="target" /> Learn them
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
/** A position only to look at, so it needs no kings. */
function pose(fen: string) {
  const p = Chess.default();
  p.board = parseBoardFen(fen).unwrap();
  return p;
}
const empty = pose("8/8/8/8/8/8/8/8"),
  walk = pose("8/8/8/8/8/8/8/1N6"),
  play = pose("r2q1rk1/ppp2ppp/2np1n2/2b1p1B1/2B1P1b1/2NP1N2/PPP2PPP/R2Q1RK1");
const art: Record<Drill, (skin: Skin) => ReactNode> = {
  squares: (skin) => (
    <>
      <Diagram p={empty} theme={skin} flip={false} />
      <svg viewBox="0 0 8 8">
        <rect x="5" y="3" width="1" height="1" className="lit" />
        <text x="2.800" y="6.800" className="word">
          f5
        </text>
      </svg>
    </>
  ),
  colors: (skin) => (
    <span className="halves">
      <i style={{ backgroundColor: skin.light }} />
      <i style={{ backgroundColor: skin.dark }} />
      <b>c6</b>
    </span>
  ),
  knight: (skin) => (
    <>
      <Diagram p={walk} theme={skin} flip={false} />
      <svg viewBox="0 0 8 8">
        <path
          className="way"
          d="M1.500 7.500 2.500 5.500 4.500 4.500 6.500 3.500"
        />
        {[
          [2.5, 5.5],
          [4.5, 4.5],
        ].map(([x, y]) => (
          <circle key={x} className="stop" cx={x} cy={y} r=".17" />
        ))}
        <path
          className="flag"
          d="M6.300 3.850V3.100M6.300 3.150c.200-.120.350.090.560-.020v.420c-.210.110-.360-.100-.560.020z"
        />
      </svg>
    </>
  ),
  follow: (skin) => (
    <>
      <Diagram p={play} theme={skin} flip={false} />
      <span className="notes">
        <b>Nd5</b>
        <b>Bxf3</b>
        <b>Qxf3</b>
      </span>
    </>
  ),
};
