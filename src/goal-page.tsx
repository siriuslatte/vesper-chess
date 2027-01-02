// The way to candidate master: how far its four parts are, and what to train
// for the next stop.
import { useMemo, useState } from "react";
import type { PageProps } from "./games";
import { Row, Rows, Say, Stage } from "./kit";
import { behind, onTheRoad, standing, training } from "./road";
import { RoadBoard } from "./road-board";
import { useArrows } from "./trend-page";
export function GoalPage({ items, me, go, topics }: PageProps) {
  const list = useMemo(() => standing(items, me), [items, me]),
    [at, pick] = useState(() => list.indexOf(behind(list))),
    { title, text } = onTheRoad(list, list[at]),
    { cta, go: to } = training[list[at].id];
  useArrows(["ArrowUp", "ArrowDown"], at, list.length, pick);
  return (
    <Stage
      name="trends"
      field={<RoadBoard list={list} press={(m) => pick(list.indexOf(m))} />}
    >
      {topics}
      <Say title={title}>{text}</Say>
      <Rows tall label="Goal">
        {list.map((m, i) => (
          <Row
            key={m.id}
            lead={m.value ?? "—"}
            note={
              m.next ? "Next " + m.next : m.part === 1 && m.goal + " reached"
            }
            on={i === at}
            press={() => pick(i)}
          >
            {m.name}
          </Row>
        ))}
      </Rows>
      <div className="acts">
        <button className="go" onClick={() => go(to)}>
          {cta}
        </button>
      </div>
    </Stage>
  );
}
