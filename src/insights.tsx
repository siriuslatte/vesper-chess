// The Progress room: what all the student's games say together.
import { useMemo, useState } from "react";
import { DuelPage } from "./duel-page";
import { mine, type PageProps } from "./games";
import { GoalPage } from "./goal-page";
import { Seg, useKeys } from "./kit";
import { MistakePage } from "./mistake-page";
import { OpeningReport } from "./opening-report";
import type { InsightTab } from "./progress";
import { TimeReport } from "./time-report";
import { TrendPage } from "./trend-page";
import { WeekPage } from "./week-page";
const pages: [InsightTab, string, (p: PageProps) => React.ReactNode][] = [
  ["trends", "Overview", TrendPage],
  ["mistakes", "Mistakes", MistakePage],
  ["duel", "Opponents", DuelPage],
  ["openings", "Openings", OpeningReport],
  ["time", "Time", TimeReport],
  ["week", "Week", WeekPage],
  ["goal", "Goal", GoalPage],
];
export function Insights({
  start = "trends",
  ...props
}: Omit<PageProps, "games" | "topics"> & { start?: InsightTab }) {
  const { items, me, book } = props,
    [tab, setTab] = useState(start),
    games = useMemo(() => mine(items, me, book), [items, me, book]),
    Page = pages.find(([id]) => id === tab)![2];
  useKeys({
    Enter: () =>
      document.querySelector<HTMLElement>(".panel > .acts > .go")?.click(),
  });
  return (
    <Page
      {...props}
      games={games}
      topics={
        <Seg
          label="Progress"
          value={tab}
          options={pages.map(([id, name]) => [id, name] as const)}
          choose={setTab}
        />
      }
    />
  );
}
