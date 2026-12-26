// The Progress room: what all the student's games say together.
import { useMemo, useState } from "react";
import { DuelPage } from "./duel-page";
import { mine, type PageProps } from "./games";
import { MistakePage } from "./mistake-page";
import { OpeningReport } from "./opening-report";
import type { InsightTab } from "./progress";
import { TimeReport } from "./time-report";
import { TrendPage } from "./trend-page";
import { WeekPage } from "./week-page";
import "./insights.css";
const pages: [InsightTab, string, (p: PageProps) => React.ReactNode][] = [
  ["trends", "Overview", TrendPage],
  ["mistakes", "Mistakes", MistakePage],
  ["duel", "Opponents", DuelPage],
  ["openings", "Openings", OpeningReport],
  ["time", "Time", TimeReport],
  ["week", "Week", WeekPage],
];
export function Insights({
  start = "trends",
  ...props
}: Omit<PageProps, "games"> & { start?: InsightTab }) {
  const { items, me, book } = props,
    [tab, setTab] = useState(start);
  const games = useMemo(() => mine(items, me, book), [items, me, book]);
  const Page = pages.find(([id]) => id === tab)![2];
  return (
    <section className="openings train insights">
      <div className="openings-head">
        <h1>Progress</h1>
        <div className="sides">
          {pages.map(([id, name]) => (
            <button
              key={id}
              data-tab={id}
              aria-pressed={id === tab}
              onClick={() => setTab(id)}
            >
              {name}
            </button>
          ))}
        </div>
      </div>
      <div className="train-scroll">
        <Page {...props} games={games} />
      </div>
    </section>
  );
}
