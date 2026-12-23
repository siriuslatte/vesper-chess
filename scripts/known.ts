// The opening book as the app loads it, for the scripts and the tests.
import { readFileSync } from "node:fs";
import { knownPositions } from "../src/theory";
const read = (file: string) => readFileSync("assets/" + file, "utf8").trim();
export const known = knownPositions(
  Array.from("abcde", (k) => read(k + ".tsv")).join("\n"),
  JSON.parse(read("theory.json")),
);
