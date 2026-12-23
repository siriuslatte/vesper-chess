import test from "node:test";
import assert from "node:assert/strict";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { isPage } from "../src/caller";
const page = (folder: string) => resolve("/", folder, "dist/index.html");
test("the window's page is known in every folder and spelling", () => {
  for (const folder of [
    "Vesper Chess",
    "Jürgen Groß",
    "O'Brien",
    "a~b",
    "[chess]",
    "a%20b",
    "100%",
    "a#b",
    "日本",
  ]) {
    const file = page(folder),
      { href } = pathToFileURL(file);
    assert.ok(isPage(file, href), href);
    // As a browser may write the same address.
    const other = href
      .replaceAll("%7E", "~")
      .replaceAll("%5B", "[")
      .replaceAll("%5D", "]");
    assert.ok(isPage(file, other), other);
  }
});
test("a small drive letter and a server in capitals are known too", () => {
  // A browser writes the drive large and the server small.
  assert.ok(isPage("c:\\a\\index.html", "file:///C:/a/index.html"));
  assert.ok(isPage("\\\\PC\\Docs\\index.html", "file://pc/Docs/index.html"));
  assert.ok(!isPage("c:\\a\\index.html", "file:///D:/a/index.html"));
  assert.ok(!isPage("c:\\a\\index.html", "file:///C:/A/index.html"));
  assert.ok(!isPage("\\\\PC\\Docs\\index.html", "file://pc2/Docs/index.html"));
});
test("no other address may ask", () => {
  const file = page("a%20b"),
    { href } = pathToFileURL(file);
  for (const url of [
    undefined,
    "",
    "about:blank",
    "data:text/html,x",
    "https://example.com/dist/index.html",
    href.replace("file:///", "file://server/"),
    href.replace("%2520", "%20"),
    href.replace("dist/", "dist%2F"),
    href + "?x",
    href + "#x",
    href + "/x",
    pathToFileURL(join(file, "../other.html")).href,
  ])
    assert.ok(!isPage(file, url), url);
});
