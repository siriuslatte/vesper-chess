import type { PageProps } from "./games";
export function TrendPage({ games }: PageProps) {
  return <div className="card">{games.length}</div>;
}
