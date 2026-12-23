import test, { after } from "node:test";
import assert from "node:assert/strict";
import { createServer, type ServerResponse } from "node:http";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { gzipSync } from "node:zlib";
// @ts-expect-error A build script, written as plain JavaScript.
import * as script from "../scripts/bundle.mjs";
// @ts-expect-error A build script, written as plain JavaScript.
import { shell } from "../scripts/shell.mjs";
import { BUNDLE, MANIFEST, pack, unpack } from "../src/bundle";
import type { Get } from "../src/online";
import { Releases, limits } from "../src/releases";
import { Updates } from "../src/updates";
const hash = (data: string | Uint8Array) =>
  createHash("sha256").update(data).digest("hex");
type Files = Record<string, string>;
const code = (version: string): Files => ({
  "dist/main.cjs": "// " + version,
  "dist/ui.js": "x".repeat(2000),
  "assets/pieces/a.txt": "",
  "package.json": JSON.stringify({ version }),
});
/** A stand-in for the release pages of GitHub, and a copy that asks them. */
const host = {
  asked: [] as string[],
  answers: new Map<string, (res: ServerResponse) => void>(),
};
const server = createServer((req, res) => {
  host.asked.push(req.url!);
  const answer = host.answers.get(req.url!);
  if (answer) return answer(res);
  res.statusCode = 404;
  res.end("Not found");
});
await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
const at = "http://127.0.0.1:" + (server.address() as { port: number }).port;
after(() => {
  server.closeAllConnections();
  server.close();
});
const get: Get = (url, init) => fetch(url, init);
const home = () => join(mkdtempSync(join(tmpdir(), "vesper-rel-")), "home");
function copy(dir = home(), bundled = "1.8.0", most = limits) {
  const updates = () =>
    new Updates(dir, bundled, { repository: "arden/chess", shell: "s1" });
  return {
    dir,
    updates,
    check: (running = bundled) =>
      new Releases(updates(), get, at, most).check(running),
  };
}
function publish(
  version: string,
  { shell = "s1", listed = {}, packed = {} as Files, notes = "New" } = {},
) {
  const files = code(version),
    list = JSON.stringify({
      version,
      notes,
      shell,
      files: {
        ...Object.fromEntries(
          Object.entries(files).map(([f, text]) => [f, hash(text)]),
        ),
        ...listed,
      },
    }),
    archive = pack(
      new Map(
        Object.entries({ ...files, ...packed }).map(([f, text]) => [
          f,
          Buffer.from(text),
        ]),
      ),
    );
  host.asked = [];
  // Files of a release are handed out by another address, as GitHub does it.
  const page = "/arden/chess/releases/";
  host.answers.set(page + "latest/download/" + MANIFEST, (res) => {
    res.writeHead(302, { location: "/files/list" });
    res.end();
  });
  host.answers.set("/files/list", (res) => res.end(list));
  host.answers.set(page + "download/v" + version + "/" + BUNDLE, (res) =>
    res.end(archive),
  );
  return archive;
}
test("a newer release is fetched once, checked and used at the next start", async () => {
  const c = copy();
  publish("1.8.1", { notes: "Backups. " + "x".repeat(500) });
  assert.deepEqual(await c.check(), { version: "1.8.1" });
  const chosen = c.updates().pick();
  assert.equal(chosen?.version, "1.8.1");
  for (const [f, text] of Object.entries(code("1.8.1")))
    assert.equal(readFileSync(join(chosen!.dir, f), "utf8"), text);
  assert.equal(c.updates().confirm("1.8.1")?.length, 200);
  assert.deepEqual(readdirSync(join(c.dir, "updates")).sort(), [
    "1.8.1",
    "state.json",
  ]);
  // Looking again only reads the list.
  publish("1.8.1");
  assert.deepEqual(await c.check(), { version: "1.8.1" });
  assert.deepEqual(host.asked, [
    "/arden/chess/releases/latest/download/" + MANIFEST,
    "/files/list",
  ]);
  assert.equal(await c.check("1.8.1"), undefined);
  // A start never waits for the internet.
  assert.equal(c.updates().pull("1.8.0"), undefined);
});
test("an older or equal release changes nothing", async () => {
  const c = copy();
  for (const v of ["1.7.9", "1.8.0"]) {
    publish(v);
    assert.equal(await c.check(), undefined);
  }
  assert.ok(!existsSync(join(c.dir, "updates")));
});
test("a release with another Electron or engine is only pointed at", async () => {
  const c = copy();
  publish("1.9.0", { shell: "s2" });
  assert.deepEqual(await c.check(), { version: "1.9.0", page: true });
  assert.equal(host.asked.length, 2);
  assert.equal(c.updates().pick(), undefined);
  assert.equal(
    new Releases(c.updates(), get).page,
    "https://github.com/arden/chess/releases/latest",
  );
});
test("damaged and escaping releases leave everything as it was", async () => {
  const c = copy();
  publish("1.8.1");
  await c.check();
  const files = JSON.stringify(readdirSync(join(c.dir, "updates")));
  const refused = async (reason: RegExp) => {
    await assert.rejects(c.check("1.8.1"), reason);
    assert.equal(c.updates().pick()?.version, "1.8.1");
    assert.equal(
      JSON.stringify(readdirSync(join(c.dir, "updates"))),
      files,
      "nothing half done stays",
    );
    c.updates().confirm("1.8.1");
  };
  publish("1.8.2", { listed: { "dist/ui.js": hash("other") } });
  await refused(/Damaged update file dist\/ui.js/);
  publish("1.8.2", { packed: { "dist/main.cjs": "changed" } });
  await refused(/Damaged update file dist\/main.cjs/);
  publish("1.8.2", { packed: { "extra.txt": "?" } });
  await refused(/Damaged/);
  publish("1.8.2", { listed: { "dist/gone.js": hash("") } });
  await refused(/Damaged/);
  for (const path of ["../../evil.txt", "..\\evil.txt", "C:/evil.txt", "/e"]) {
    publish("1.8.2", {
      listed: { [path]: hash("evil") },
      packed: { [path]: "evil" },
    });
    await refused(/Invalid release/);
  }
  const whole = publish("1.8.2"),
    from = "/arden/chess/releases/download/v1.8.2/" + BUNDLE;
  host.answers.set(from, (res) => res.end(whole.subarray(0, whole.length / 2)));
  await refused(/unexpected end/);
  host.answers.set(from, (res) => {
    res.writeHead(200, { "content-length": whole.length });
    res.write(whole.subarray(0, whole.length / 2), () => res.destroy());
  });
  await refused(/./);
  host.answers.set(from, (res) => res.end("<html>Sign in</html>"));
  await refused(/incorrect header/);
  host.answers.set("/files/list", (res) => res.end("<html>"));
  await refused(/JSON/);
  host.answers.set("/files/list", (res) => res.end("null"));
  await refused(/Invalid release/);
  assert.ok(!existsSync(join(c.dir, "evil.txt")));
});
test("a version that did not start here is not brought in again", async () => {
  const c = copy();
  publish("1.8.1");
  await c.check();
  c.updates().reject("1.8.1");
  assert.equal(await c.check(), undefined);
  publish("1.8.2");
  assert.deepEqual(await c.check(), { version: "1.8.2" });
});
test("whoever asks for it gets a version that did not start once more", async () => {
  const c = copy(),
    r = new Releases(c.updates(), get, at);
  publish("1.8.1");
  await c.check();
  c.updates().reject("1.8.1");
  // Also while the app is looking by itself.
  const found = await Promise.all([r.check("1.8.0"), r.check("1.8.0", true)]);
  assert.deepEqual(found[1], { version: "1.8.1" });
  assert.equal(c.updates().pick()?.version, "1.8.1");
  assert.ok(c.updates().onTrial("1.8.1"));
  c.updates().reject("1.8.1");
  assert.equal(await r.check("1.8.0"), undefined);
});
test("a damaged version is fetched again", async () => {
  const c = copy();
  for (const [v, running] of [
    ["1.8.1", "1.8.0"],
    ["1.8.2", "1.8.1"],
  ]) {
    publish(v);
    await c.check(running);
    c.updates().pick();
    c.updates().confirm(v);
  }
  writeFileSync(join(c.dir, "updates/1.8.2/dist/ui.js"), Buffer.alloc(2000));
  assert.equal(c.updates().pick()?.version, "1.8.1");
  assert.deepEqual(await c.check("1.8.1"), { version: "1.8.2" });
  assert.equal(c.updates().pick()?.version, "1.8.2");
});
test("no network, a busy server and answers without an end", async () => {
  const limit = (time: number) => ({ size: 5000, time }),
    within = (time: number) => ({ list: limit(time), files: limit(time) }),
    dir = home(),
    c = copy(dir, "1.8.0", within(600000)),
    hasty = copy(dir, "1.8.0", within(300));
  const offline = new Releases(c.updates(), get, "http://127.0.0.1:9");
  await assert.rejects(offline.check("1.8.0"));
  const list = "/files/list";
  publish("1.8.1");
  for (const status of [403, 404, 429, 500]) {
    host.answers.set(list, (res) => {
      res.statusCode = status;
      res.end("{}");
    });
    await assert.rejects(c.check(), new RegExp("answered " + status));
  }
  host.answers.set(list, (res) => {
    res.writeHead(200, { "content-length": 9e9 });
    res.write("{");
  });
  await assert.rejects(c.check(), /too large/);
  // No length given, and it goes on and on.
  host.answers.set(list, (res) => {
    const more = () => res.write("x".repeat(1000)) && setTimeout(more, 1);
    more();
    res.on("close", () => (res.write = () => false));
  });
  await assert.rejects(c.check(), /too large/);
  // Begins and then says nothing more, or never says anything.
  host.answers.set(list, (res) => void res.write("{"));
  await assert.rejects(hasty.check(), /timeout/i);
  host.answers.set(list, () => {});
  await assert.rejects(hasty.check(), /timeout/i);
  assert.equal(c.updates().pick(), undefined);
  publish("1.8.1");
  assert.deepEqual(await c.check(), { version: "1.8.1" });
});
test("two looks at the same time are one", async () => {
  const c = copy(),
    r = new Releases(c.updates(), get, at);
  publish("1.8.1");
  const [a, b] = await Promise.all([r.check("1.8.0"), r.check("1.8.0")]);
  assert.deepEqual(a, b);
  assert.equal(host.asked.length, 3);
});
test("a folder comes before a repository, and a wrong name is no address", () => {
  const at = (channel: object) =>
    new Updates("x", "1.0.0", { shell: "s", ...channel });
  assert.equal(at({ repository: "arden/chess" }).repository, "arden/chess");
  assert.ok(at({ repository: "arden/chess" }).connected);
  assert.equal(at({ folder: "f", repository: "a/b" }).repository, undefined);
  assert.ok(at({ folder: "f" }).connected);
  for (const repository of ["arden", "a/b/c", "../x", "a/..", "a/b?c", "a@b/c"])
    assert.ok(!at({ repository }).connected, repository);
  assert.ok(!new Updates("x", "1.0.0").connected);
});
test("an archive comes back as it went in and tar can read it", async () => {
  const files = new Map([
    ["dist/main.cjs", Buffer.from("a".repeat(1024))],
    ["empty", Buffer.alloc(0)],
    ["assets/ä.txt", Buffer.from([0, 1, 2, 255])],
  ]);
  const zipped = pack(files);
  assert.deepEqual(await unpack(zipped), files);
  assert.deepEqual(pack(files), zipped, "always the same bytes");
  await assert.rejects(unpack(zipped, 1000), /larger than/);
  await assert.rejects(unpack(gzipSync(Buffer.alloc(700, 1))), /Damaged/);
  await assert.rejects(unpack(gzipSync(Buffer.alloc(0))), /Damaged/);
  const dir = mkdtempSync(join(tmpdir(), "vesper-tar-"));
  writeFileSync(join(dir, "a.tar.gz"), zipped);
  const tar = join(process.env.SystemRoot || "C:\\Windows", "System32/tar.exe");
  if (!existsSync(tar)) return;
  execFileSync(tar, ["-xzf", "a.tar.gz"], { cwd: dir, windowsHide: true });
  assert.deepEqual(readdirSync(dir).length, 4);
  assert.equal(
    readFileSync(join(dir, "dist/main.cjs"), "utf8"),
    "a".repeat(1024),
  );
});
test("the release script and the app understand each other", async () => {
  const root = mkdtempSync(join(tmpdir(), "vesper-pack-")),
    app = join(root, "app"),
    out = join(root, "out");
  for (const [f, text] of Object.entries(code("1.8.1"))) {
    mkdirSync(join(app, f, ".."), { recursive: true });
    writeFileSync(join(app, f), text);
  }
  writeFileSync(join(app, "update.json"), "{}");
  script.bundle(app, out, { version: "1.8.1", notes: "Backups", shell: "s1" });
  const c = copy();
  publish("1.8.1");
  host.answers.set("/files/list", (res) =>
    res.end(readFileSync(join(out, MANIFEST))),
  );
  host.answers.set("/arden/chess/releases/download/v1.8.1/" + BUNDLE, (res) =>
    res.end(readFileSync(join(out, BUNDLE))),
  );
  assert.deepEqual(await c.check(), { version: "1.8.1" });
  const dir = c.updates().pick()!.dir;
  assert.ok(!existsSync(join(dir, "update.json")));
  assert.equal(c.updates().confirm("1.8.1"), "Backups");
});
test("a release is described by the title of what was merged", () => {
  const { notesOf } = script;
  assert.equal(
    notesOf("Merge pull request #12 from arden/backups\n\nSave a backup.\n"),
    "Save a backup",
  );
  assert.equal(notesOf("Save a backup (#12)\n\n* one\n* two"), "Save a backup");
  assert.equal(
    notesOf("Merge 0123456789abcdef into fedcba9876543210"),
    "A new version",
  );
  const long = notesOf("word ".repeat(60));
  assert.ok(long.length <= 100 && long.endsWith("word…"), long);
});
test("the repository is read from GitHub or from the git remote", () => {
  const { nameOf, repository } = script;
  for (const address of [
    "https://github.com/arden/chess",
    "https://github.com/arden/chess.git",
    "https://arden:secret@github.com/arden/chess.git",
    "git@github.com:arden/chess.git",
    "ssh://git@github.com/arden/chess",
  ])
    assert.equal(nameOf(address), "arden/chess", address);
  assert.equal(nameOf("https://example.com/arden/chess"), undefined);
  assert.equal(nameOf("https://notgithub.com/arden/chess"), undefined);
  assert.equal(repository({ GITHUB_REPOSITORY: "a/b" }), "a/b");
});
test("a shared copy counts only the engines it has", () => {
  const before = process.cwd(),
    root = mkdtempSync(join(tmpdir(), "vesper-shell-")),
    file = (name: string, text: string) => {
      mkdirSync(join(root, name, ".."), { recursive: true });
      writeFileSync(join(root, name), text);
    };
  file("node_modules/electron/package.json", '{"version":"45.0.0"}');
  file(
    "engines/sf/stockfish/stockfish-windows-x86-64-universal.exe",
    "stockfish",
  );
  try {
    process.chdir(root);
    // As GitHub builds it, where the GPU engine was never fetched.
    const there = shell({ share: true });
    assert.equal(shell(), there);
    file("engines/lc/lc0.exe", "lc0");
    file("engines/lc/791556.pb.gz", "network");
    assert.equal(shell({ share: true }), there);
    // The developer's own copy goes on with the number it has always had.
    assert.equal(
      shell(),
      hash("45.0.0" + "stockfish" + "lc0" + "network").slice(0, 24),
    );
  } finally {
    process.chdir(before);
  }
});
test("the source never names a repository", () => {
  for (const f of ["src/updates.ts", "src/releases.ts", "scripts/bundle.mjs"])
    assert.ok(
      !/github\.com\/[\w-]+\/[\w-]+/.test(readFileSync(resolve(f), "utf8")),
      f,
    );
});
