// Over a review: the player takes the position to an opponent of the app.
import { useState } from "react";
import { running, takeUp } from "./bots";
import { unfinished } from "./day";
import { Face } from "./figures";
import { replay, type Root } from "./game";
import { Choice, Over, Rest, Row, Say } from "./kit";
import type { Color } from "./match";
import { isMirror, kin, rivals, type Rival } from "./rivals";

export function HereSheet({
  root,
  bot: known,
  echo,
  enter,
  close,
}: {
  root: Root;
  /** The opponent this game was played against, when it was one of ours. */
  bot?: string;
  /** The opponent at the student's own level. */
  echo: Rival;
  /** Opens the room where the game goes on. */
  enter: () => void;
  close: () => void;
}) {
  const [other] = useState(
    () => running() && unfinished(localStorage.getItem("bot.live")),
  );
  const [bot, pick] = useState(() => {
    const id = known || localStorage.getItem("bot.choice");
    return isMirror(id) ? echo : rivals.find((b) => b.id === id) || rivals[2];
  });
  const [side, choose] = useState<Color>(() =>
    replay(root).p.turn === "white" ? "White" : "Black",
  );
  if (other) {
    const { bot: b, m, p } = other;
    return (
      <Over name="Finish your game first" close={close}>
        <Say
          who={<Face id={b.id} />}
          title={
            <>
              {b.name} <small>{b.elo}</small>
            </>
          }
        >
          {`Move ${p.fullmoves}. You have ${m.side}.`}
        </Say>
        <div className="acts">
          <button className="go" autoFocus onClick={enter}>
            Resume game
          </button>
        </div>
      </Over>
    );
  }
  return (
    <Over name="Play from here" close={close}>
      <Rest label="Opponent">
        {[...rivals, echo].map((b) => (
          <Row
            key={kin(b.id)}
            lead={<Face id={b.id} />}
            note={b.elo}
            on={kin(b.id) === kin(bot.id)}
            press={() => pick(b)}
          >
            {b.name}
          </Row>
        ))}
      </Rest>
      <Choice
        label="Play as"
        name="You play"
        value={side}
        options={[
          ["White", "White"],
          ["Black", "Black"],
        ]}
        choose={choose}
      />
      <div className="acts">
        <button
          className="go"
          autoFocus
          onClick={() => {
            takeUp(root, bot.id, side);
            enter();
          }}
        >
          Play {bot.name}
        </button>
      </div>
    </Over>
  );
}
