import type { PageProps } from "./games";
export function WeekPage({ games }: PageProps) {
  return <div className="card">{games.length}</div>;
}
