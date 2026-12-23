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
  // The review on screen is finished.
  const reviewed = () => button("Review again").waitFor({ timeout: patience });
  const shot = (name) =>
    page.screenshot({
      path: ".tmp/" + (bots ? "vs-bot-" : "") + name + ".png",
    });
  await page.waitForTimeout(700);
  await shot("initial");
  console.log((await page.locator("body").innerText()).slice(-600));
  await click("Import PGN");
  await page
    .locator("textarea")
    .fill(
      '[Event "Test ' +
        Date.now() +
        '"]\n[White "Arden"]\n[Black "Blake"]\n\n1. f3 e5 2. g4 Qh4# 0-1',
    );
  // A pasted game reviews itself.
  await click("Import game");
  await reviewed();
  await page.locator(".chart").click({ position: { x: 8, y: 15 } });
  await page.locator(".move").nth(2).click();
  await page.getByText(/is a blunder/).waitFor();
  await shot("review");
  await click("Retry");
  assert(await page.locator("[data-square=g2] .piece").count());
  await page.locator("[data-square=g2]").click();
  await page.locator("[data-square=g4]").click();
  await page
    .getByText(/Try again/)
    .first()
    .waitFor();
  await click("Hint");
  await click("Solution");
  await click("Return to review");
  console.log("Import, graph, moves, review and retry passed");
  // A second review with other settings is kept next to the first.
  await click("Overview");
  assert.equal(await page.locator(".sheet > button").count(), 11);
  await click("Review again");
  await click("Balanced");
  await click("Start review");
  await page.locator(".versions button").nth(1).waitFor();
  assert.deepEqual(await page.locator(".versions button").allInnerTexts(), [
    "Stockfish · Balanced",
    "Stockfish · Max",
  ]);
  await click("Stockfish · Max");
  assert.equal(
    await button("Stockfish · Max").getAttribute("aria-pressed"),
    "true",
  );
  await page.locator(".move").nth(2).click();
  console.log("All labels and a second review passed");
  await click("Best line");
  await click("Next move");
  await click("Return to position");
  await click("Settings");
  await click("Engines");
  await click("Test GPU");
  await page.getByText(/Lc0 v.*RTX/).waitFor();
  await shot("gpu");
  await click("Close");
  await click("New game");
  await page.locator(".modal").getByText("Position editor").click();
  await page.getByLabel("Load FEN").fill("6k1/P7/8/8/8/8/8/6K1 w - - 0 1");
  await click("Load FEN");
  await shot("editor");
  await click("Analyze & play");
  await page.locator(".variation").first().waitFor();
  await page.locator("[data-square=a7]").click();
  await page.locator("[data-square=a8]").click();
  await page.locator(".promotion button").first().click();
  await page.locator(".move").first().waitFor();
  await click("Undo my move");
  assert(await page.locator("[data-square=a7] .piece").count());
  await click("New game");
  await click("Standard position · Play both sides");
  const sq = (s) => page.locator("[data-square=" + s + "]");
  await sq("e2").dragTo(sq("e4"));
  await page.locator(".move").first().waitFor();
  await click("Previous move");
  await sq("d2").click();
  await sq("d4").click();
  await click("Return to main line");
  await click("Library");
  await page.getByPlaceholder(/Search players/).fill("Arden");
  await page.locator(".game").first().click();
  await reviewed();
  console.log(
    "GPU, PV, editor, free analysis, promotion, undo, drag, branch and cached library passed",
  );
  await click("Import PGN");
  await page
    .locator("textarea")
    .fill(
      '1. e4 {hello} e5 (1... c5 $1 2. Nf3 (2. Nc3)) 2. Bc4 *\n\n[Event "Second"]\n\n1. d4 d5 *',
    );
  await click("Import game");
  await page.locator(".modal .item").first().click();
  await reviewed();
  await click("Game details");
  const dest = resolve(bots ? ".tmp/qa-bots-export.pgn" : ".tmp/export.pgn");
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath });
  }, dest);
  await click("Export annotated PGN");
  await click("PGN saved");
  const saved = readFileSync(dest, "utf8");
  assert(
    saved.includes("Vesper") &&
      saved.includes("hello") &&
      saved.includes("$1") &&
      saved.includes("Nc3"),
  );
  await click("Close");
  await click("Settings");
  await click("Theme");
  const files = ["w", "b"].flatMap((side) =>
    Array.from("KQRBNP", (k) => ({
      name: side + k + ".svg",
      mimeType: "image/svg+xml",
      buffer: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><circle cx="32" cy="32" r="28" fill="green"/></svg>',
      ),
    })),
  );
  await page.getByText("Use your own images and colors").click();
  await page.getByLabel("Choose piece files").setInputFiles(files);
  const own = 'img[src^="data:image/webp"]';
  await page
    .locator(".palette " + own)
    .nth(11)
    .waitFor();
  await click("Save settings");
  assert((await page.locator(".board " + own).count()) >= 30);
  await page.reload();
  await click("Review");
  await page.locator(".board img").first().waitFor();
  await reviewed();
  await click("Settings");
  await click("Theme");
  await click("Vesper classic");
  await click("Walnut");
  await click("Save settings");
  assert((await page.locator(".board svg.piece").count()) >= 30);
  await click("Settings");
  await click("Theme");
  await page.getByText("Use your own images and colors").click();
  await click("Restore Vesper theme");
  await click("Save settings");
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
