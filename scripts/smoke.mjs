import { moment, painting, patience } from "./test-window.mjs";
import { _electron as electron } from "playwright-core";
import { mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
mkdirSync(".tmp", { recursive: true });
const packed = process.argv.includes("--packed");
const bots = process.argv.includes("--bots");
const app = await electron.launch({
  env: bots
    ? { ...process.env, LOCALAPPDATA: resolve(".tmp/qa-bots-review") }
    : process.env,
  executablePath: resolve(
    packed
      ? bots
        ? "release/Vesper-Bots/Vesper.exe"
        : "release/Vesper/Vesper.exe"
      : "node_modules/electron/dist/electron.exe",
  ),
  args: [...(packed ? [] : ["."]), "--vesper-test", ...painting],
  timeout: 20000,
});
let page;
try {
  page = await app.firstWindow();
  page.on("console", (e) => {
    if (e.type() === "error") console.log(e.text());
  });
  page.on("pageerror", (e) => console.log(String(e)));
  page.setDefaultTimeout(moment);
  const button = (name) =>
    page.getByRole("button", { name, exact: true }).first();
  const click = async (name) => button(name).click();
  /** A row by its beginning, which what stands at its end does not change. */
  const row = (text) =>
    page.locator(".entry").filter({ hasText: text }).first();
  const go = page.locator(".acts .go"),
    title = page.locator(".title h1"),
    moves = page.locator(".scroller .move"),
    sq = (s) => page.locator("[data-square=" + s + "]");
  // The review on screen is finished.
  const reviewed = async () => {
    await page
      .locator(".tally")
      .getByText("Accuracy", { exact: true })
      .waitFor({ timeout: patience });
    await page
      .getByRole("progressbar", { name: "Review" })
      .waitFor({ state: "detached", timeout: patience });
  };
  // The line over the summary and the sign over the moves lead to the same.
  const details = () => page.getByTitle("Game details").first().click();
  const add = async (pgn) => {
    await click("Games");
    await click("Add games");
    await page.getByLabel("PGN").fill(pgn);
    await click("Add");
  };
  const shot = (name) =>
    page.screenshot({
      path: ".tmp/" + (bots ? "vs-bot-" : "") + name + ".png",
    });
  await page.waitForTimeout(700);
  await shot("initial");
  console.log((await page.locator("body").innerText()).slice(-600));
  // A pasted game reviews itself.
  await add(
    '[Event "Test ' +
      Date.now() +
      '"]\n[White "Arden"]\n[Black "Blake"]\n\n1. f3 e5 2. g4 Qh4# 0-1',
  );
  await reviewed();
  // All eleven labels have their place in the summary.
  assert.equal(
    await page.locator(".tally button[aria-label]:not(.about)").count(),
    22,
  );
  await shot("summary");
  await go.click();
  await page.locator(".graph").click({ position: { x: 8, y: 15 } });
  await moves.nth(2).click();
  await title.getByText(/is a blunder/).waitFor();
  await shot("review");
  await click("Retry");
  await title.getByText("Find a stronger move").waitFor();
  assert(await page.locator("[data-square=g2] .piece").count());
  await sq("g2").click();
  await sq("g4").click();
  await page
    .getByText(/Try again/)
    .first()
    .waitFor();
  await click("Hint");
  await click("Solution");
  await click("Back");
  console.log("Import, graph, moves, review and retry passed");
  // A second review with other settings is kept next to the first.
  await details();
  await row("Review again").click();
  await row("Balanced").click();
  await click("Start review");
  await reviewed();
  await details();
  const versions = page
    .getByRole("group", { name: "Reviews of this game" })
    .getByRole("button");
  assert.deepEqual(
    (await versions.locator("b").allInnerTexts()).map((x) => x.trim()),
    ["Stockfish · Balanced", "Stockfish · Max"],
  );
  await versions.nth(1).click();
  await details();
  assert.equal(await versions.nth(1).getAttribute("aria-current"), "true");
  await click("Close");
  await go.click();
  await moves.nth(2).click();
  console.log("All labels and a second review passed");
  await click("Best line");
  await click("Next move");
  await click("Back");
  await click("Settings");
  await click("Engines");
  await row("Test GPU").click();
  await page.getByText(/Lc0 v.*RTX/).waitFor();
  await shot("gpu");
  await click("Close");
  await click("Games");
  await click("Add games");
  await click("Set up a position");
  await page.getByLabel("FEN").fill("6k1/P7/8/8/8/8/8/6K1 w - - 0 1");
  await shot("editor");
  await click("Analyze");
  await page
    .getByRole("group", { name: "Engine lines" })
    .getByRole("button")
    .first()
    .waitFor();
  await sq("a7").click();
  await sq("a8").click();
  await page.locator(".promotion button").first().click();
  await moves.first().waitFor();
  await click("Undo my move");
  assert(await page.locator("[data-square=a7] .piece").count());
  await click("Games");
  await click("Add games");
  await click("Play both sides");
  await sq("e2").dragTo(sq("e4"));
  await moves.first().waitFor();
  await click("Previous move");
  await sq("d2").click();
  await sq("d4").click();
  await click("Back to the game");
  await click("Games");
  await page.getByLabel("Search games").fill("Arden");
  await page.locator(".game .name").first().click();
  await reviewed();
  console.log(
    "GPU, PV, editor, free analysis, promotion, undo, drag, branch and cached library passed",
  );
  await add(
    '1. e4 {hello} e5 (1... c5 $1 2. Nf3 (2. Nc3)) 2. Bc4 *\n\n[Event "Second"]\n\n1. d4 d5 *',
  );
  await page
    .getByRole("dialog", { name: "Add games" })
    .locator(".entry")
    .first()
    .click();
  await reviewed();
  const dest = resolve(bots ? ".tmp/qa-bots-export.pgn" : ".tmp/export.pgn");
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath });
  }, dest);
  await details();
  await click("Save with the review");
  await page.locator(".toast", { hasText: "saved" }).click();
  const saved = readFileSync(dest, "utf8");
  assert(
    saved.includes("Vesper") &&
      saved.includes("hello") &&
      saved.includes("$1") &&
      saved.includes("Nc3"),
  );
  await click("Settings");
  await click("Board");
  const files = ["w", "b"].flatMap((side) =>
    Array.from("KQRBNP", (k) => ({
      name: side + k + ".svg",
      mimeType: "image/svg+xml",
      buffer: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><circle cx="32" cy="32" r="28" fill="green"/></svg>',
      ),
    })),
  );
  await click("Use your own images and colors");
  await page.getByLabel("Choose piece files").setInputFiles(files);
  const own = 'img[src^="data:image/webp"]';
  await page
    .locator(".palette " + own)
    .nth(11)
    .waitFor();
  await click("Close");
  assert((await page.locator(".board " + own).count()) >= 30);
  await page.reload();
  await click("Games");
  await page.locator(".game .name").first().click();
  await page.locator(".board img").first().waitFor();
  await reviewed();
  await click("Settings");
  await click("Board");
  await click("Vesper classic");
  await click("Walnut");
  await click("Close");
  assert((await page.locator(".board svg.piece").count()) >= 30);
  await click("Settings");
  await click("Board");
  await click("Use your own images and colors");
  await click("Restore Vesper theme");
  await click("Close");
  assert((await page.locator(".board img.piece").count()) >= 30);
  console.log(
    "Collection, annotated download, all twelve theme slots and reload passed",
  );
} finally {
  if (page) {
    await page.screenshot({ path: bots ? ".tmp/qa-end.png" : ".tmp/end.png" });
    console.log((await page.locator("body").innerText()).slice(-500));
  }
  await app.close();
}
