// Ten weeks of a made-up student's games, reviewed, with dates that end today.
// scripts/make-season.ts builds the file. The student is called Arden.
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import type { Study } from "../src/store";
export const STUDENT = "Arden";
const text = (file: string) =>
  readFileSync(new URL("../" + file, import.meta.url));
export function season(now = Date.now()): Study[] {
  const { info, config, games } = JSON.parse(
      gunzipSync(text("tests/fixtures/season.json.gz")).toString(),
    ),
    model = String(text("src/review.ts")).match(/model = "([^"]+)"/)![1];
  return games.map(
    (
      g: { ago: number; side: "White" | "Black"; pgn: string; rows: object[] },
      i: number,
    ) => {
      const date = now - g.ago * 86400000 - 3600000,
        day = new Date(date).toISOString().slice(0, 10).replaceAll("-", "."),
        pgn = g.pgn.replace("????.??.??", day);
      return {
        id: "season-" + i,
        pgn,
        original: pgn,
        saved: [],
        attempts: [],
        date,
        own: g.side,
        source: { site: "chess.com", id: "season-" + i },
        report: {
          rows: g.rows.map((r) => ({ ...r, info })),
          complete: true,
          model,
          config,
        },
      } as unknown as Study;
    },
  );
}
