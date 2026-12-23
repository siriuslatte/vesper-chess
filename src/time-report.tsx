import type { PageProps } from "./games";
export function TimeReport({ games }: PageProps) {
  return <div className="card">{games.length}</div>;
}
