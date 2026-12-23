import type { PageProps } from "./games";
export function OpeningReport({ games }: PageProps) {
  return <div className="card">{games.length}</div>;
}
