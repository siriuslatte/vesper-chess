import { General } from "./general";
import { useState, useMemo } from "react";
import { parseBoardFen, makeBoardFen, parsePiece } from "chessops/fen";
import { Board } from "./board";
import {
  Icon,
  Piece,
  boards,
  defaultTheme,
  keys,
  pieceSets,
  type Theme,
} from "./art";
import { INITIAL_FEN, parseGames, position, mainTrace } from "./game";
import { presets, type Config, type Paths, display } from "./shared";
import { nameOf, num, tag } from "./panels";
import type { Study, Env } from "./store";
import type { Options } from "./ui";
import type { Row } from "./review";

type Notify = { tell: (s: string) => void };
export function Editor({
  theme,
  launch,
  tell,
  initial = INITIAL_FEN,
}: { theme: Theme; launch: (fen: string) => void; initial?: string } & Notify) {
  const [fields, set] = useState(initial.split(" ")),
    [brush, select] = useState("P"),
    [raw, write] = useState("");
  const grid = parseBoardFen(fields[0]).unwrap();
  const fen = fields.join(" ");
  function update(i: number, v: string) {
    const f = fields.slice();
    f[i] = v;
    set(f);
  }
  function load() {
    try {
      const v = raw.trim().replace(/\s+/g, " ");
      position(v);
      set(v.split(" "));
      write("");
      tell("");
    } catch (e) {
      tell(String(e) + " · Check both kings, pawns, checks and rights.");
    }
  }
  let issue = "";
  try {
    position(fen);
  } catch (e) {
    issue = String(e)
      .replace("Error: ", "")
      .replace("ERR_KINGS", "Place one king of each color.")
      .replace(
        "ERR_OPPOSITE_CHECK",
        "The side that just moved cannot be in check.",
      )
      .replace(
        "ERR_PAWNS_ON_BACKRANK",
        "Move pawns off the first and last ranks.",
      );
  }
  return (
    <div className="editor">
      <div>
        <Board
          grid={grid}
          flip={false}
          theme={theme}
          edit={(n) => {
            if (brush) grid.set(n, parsePiece(brush)!);
            else grid.take(n);
            update(0, makeBoardFen(grid));
          }}
        />
        <div className="row wide">
          <button
            className="outline"
            onClick={() => set("8/8/8/8/8/8/8/8 w - - 0 1".split(" "))}
          >
            Clear board
          </button>
          <button
            className="outline"
            onClick={() => set(INITIAL_FEN.split(" "))}
          >
            Reset
          </button>
          <button
            className={!brush ? "on" : "outline"}
            onClick={() => select("")}
          >
            Eraser
          </button>
        </div>
      </div>
      <div>
        <div className="palette">
          {Array.from(keys, (k) => (
            <button
              title={k}
              key={k}
              className={k === brush ? "on" : ""}
              onClick={() => select(k)}
            >
              <Piece k={k} theme={theme} />
            </button>
          ))}
        </div>
        <div className="row wide">
          <label>
            Side to move
            <select
              value={fields[1]}
              onChange={(e) => update(1, e.target.value)}
            >
              <option value="w">White</option>
              <option value="b">Black</option>
            </select>
          </label>
          <label>
            En passant
            <input
              value={fields[3]}
              maxLength={2}
              onChange={(e) => update(3, e.target.value)}
            />
          </label>
        </div>
        Castling rights
        <div className="row wide">
          {Array.from("KQkq", (k) => (
            <label key={k}>
              <input
                type="checkbox"
                checked={fields[2].includes(k)}
                onChange={(e) =>
                  update(
                    2,
                    Array.from("KQkq")
                      .filter((s) =>
                        s === k ? e.target.checked : fields[2].includes(s),
                      )
                      .join("") || "-",
                  )
                }
              />
              {k}
            </label>
          ))}
        </div>
        <div className="row wide">
          {["Halfmove clock", "Fullmove number"].map((name, i) => (
            <label key={i}>
              {name}
              <input
                type="number"
                min={i}
                max={9999}
                value={fields[i + 4]}
                onChange={(e) => update(i + 4, e.target.value)}
              />
            </label>
          ))}
        </div>
        <div className="row">
          <input
            aria-label="Load FEN"
            placeholder="Paste a FEN"
            value={raw}
            onChange={(e) => write(e.target.value)}
          />
          <button className="outline" onClick={load}>
            Load FEN
          </button>
        </div>
        <p className="mono">{fen}</p>
        <small>{issue || "Valid position"}</small>
        <div className="row wide">
          <button
            className="outline"
            onClick={() => navigator.clipboard.writeText(fen)}
          >
            Copy FEN
          </button>
          <button
            className="primary"
            disabled={!!issue}
            onClick={() => launch(fen)}
          >
            Analyze & play
          </button>
        </div>
      </div>
    </div>
  );
}
type SettingsProps = {
  env: Env;
  items: Study[];
  c: Config;
  opt: Options;
  theme: Theme;
  /** Saves what has changed. It counts from that moment on. */
  apply: (value: { config?: Config; options?: Options; theme?: Theme }) => void;
  refresh: () => void;
} & Notify;
/**
 * A number that is typed. It counts as soon as it is one the setting allows,
 * and what is no such number is gone when the field is left.
 */
function NumberField({
  value,
  ok,
  set,
  ...rest
}: {
  value: number;
  ok: (n: number) => boolean;
  set: (n: number) => void;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value">) {
  const [draft, write] = useState<string>();
  return (
    <input
      {...rest}
      type="number"
      value={draft ?? value}
      aria-invalid={(draft !== undefined && !ok(+draft)) || undefined}
      onChange={(e) => {
        const n = e.target.value.trim() ? +e.target.value : NaN;
        write(e.target.value);
        if (ok(n) && n !== value) set(n);
      }}
      onBlur={() => write(undefined)}
    />
  );
}
async function imageFile(f: File) {
  if (
    f.size > 4000000 ||
    !["image/png", "image/webp", "image/jpeg", "image/svg+xml"].includes(f.type)
  )
    throw Error("Choose PNG, JPEG, WebP or SVG images under 4 MB.");
  const source = URL.createObjectURL(f);
  try {
    const img = new Image();
    img.src = source;
    await img.decode();
    if (
      !img.width ||
      !img.height ||
      img.naturalWidth * img.naturalHeight > 16000000
    )
      throw Error("Use images under 16 megapixels.");
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext("2d")!;
    const r = Math.min(256 / img.width, 256 / img.height);
    ctx.drawImage(
      img,
      (256 - img.width * r) / 2,
      (256 - img.height * r) / 2,
      img.width * r,
      img.height * r,
    );
    return canvas.toDataURL("image/webp", 0.96);
  } finally {
    URL.revokeObjectURL(source);
  }
}
export function Settings({
  env,
  items,
  c,
  opt,
  theme,
  apply,
  refresh,
  tell,
}: SettingsProps) {
  const [page, choose] = useState("General"),
    [test, status] = useState("");
  const cfg = c,
    o = opt,
    skin = theme,
    edit = (config: Config) => apply({ config }),
    toggle = (options: Options) => apply({ options }),
    set = (theme: Theme) => apply({ theme });
  const paths: Record<keyof Paths, string> = {
    sf: "CPU engine (.exe)",
    nn: "CPU NNUE override",
    lc: "Lc0 (.exe)",
    net: "Lc0 network",
    tb: "Syzygy folder",
  };
  async function check(engine: "sf" | "lc") {
    status("Testing a live search…");
    try {
      const out = await window.desk.search(
        {
          root: { fen: INITIAL_FEN, moves: [] },
          budget: engine === "sf" ? 18000 : 512,
          pv: 1,
          engine,
        },
        cfg,
      );
      const { name, backend, device, network } = out.info;
      status(
        [
          name,
          device,
          backend,
          network,
          out.lines[0].pv[0],
          display(out.lines[0], true),
        ].join(" · "),
      );
    } catch (e) {
      status(String(e) + " · Choose Stockfish to continue on CPU.");
    }
  }
  async function select(k: keyof Paths, reset = false) {
    try {
      await window.desk.choose(k, reset);
      refresh();
      status("");
    } catch (e) {
      tell(String(e));
    }
  }
  function number(
    k: "hash" | "threads" | "pv",
    label: string,
    max: number,
    min = 1,
  ) {
    return (
      <label>
        {label}
        <NumberField
          min={min}
          max={max}
          value={cfg[k]}
          ok={(n) => Number.isInteger(n) && n >= min && n <= max}
          set={(n) => edit({ ...cfg, [k]: n })}
        />
      </label>
    );
  }
  async function map(files: FileList | null, key?: string) {
    if (!files?.length) return;
    try {
      const images = { ...skin.images };
      let matched = 0;
      for (const f of Array.from(files).slice(0, 16)) {
        const m = f.name.match(/^([wb])[-_]?([kqrbnp])\./i);
        const id =
          key ||
          (m
            ? m[1].toLowerCase() === "w"
              ? m[2].toUpperCase()
              : m[2].toLowerCase()
            : "");
        if (id) {
          images[id] = await imageFile(f);
          matched++;
        }
      }
      if (!matched)
        throw Error(
          "Name files wK.png, bQ.png, etc. or click a preview to assign one.",
        );
      set({ ...skin, images });
    } catch (e) {
      tell(String(e));
    }
  }
  return (
    <>
      <div className="tabs">
        {["General", "Engines", "Review", "Theme"].map((p) => (
          <button
            key={p}
            className={page === p ? "current" : ""}
            onClick={() => choose(p)}
          >
            {p}
          </button>
        ))}
      </div>
      {page === "General" ? (
        <General {...{ env, items, tell }} />
      ) : page === "Engines" ? (
        <>
          <div className="row wide">
            <label>
              Mode
              <select
                value={cfg.mode}
                onChange={(e) =>
                  edit({ ...cfg, mode: e.target.value as Config["mode"] })
                }
              >
                <option value="sf">Stockfish</option>
                {(env.networkOK || cfg.mode !== "sf") && (
                  <>
                    <option value="lc">Lc0 GPU</option>
                    <option value="hybrid">Hybrid</option>
                  </>
                )}
              </select>
            </label>
            <label>
              Budget
              <select
                value={cfg.preset}
                onChange={(e) =>
                  edit({ ...cfg, preset: e.target.value as Config["preset"] })
                }
              >
                {Object.keys(presets).map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
          </div>
          <p title="Positions searched: first look / deep look">
            Stockfish {presets[cfg.preset].sf.join(" / ")} nodes
            {env.networkOK &&
              " · Lc0 " + presets[cfg.preset].lc.join(" / ") + " nodes"}
          </p>
          <div className="row">
            {number("threads", "Parallel CPU searches", env.threads)}
            {number("hash", "Hash MB each", 512, 8)}
            {number("pv", "Analysis lines", 5)}
          </div>
          <p>
            {env.cpu}
            {env.networkOK && (
              <>
                <br />
                {env.gpu || "Run Test GPU to identify the CUDA adapter."}
              </>
            )}
          </p>
          <div className="row">
            <button className="outline" onClick={() => check("sf")}>
              Test CPU
            </button>
            {env.networkOK && (
              <>
                <button className="outline" onClick={() => check("lc")}>
                  Test GPU
                </button>
                <select
                  aria-label="GPU backend"
                  value={cfg.backend}
                  onChange={(e) => edit({ ...cfg, backend: e.target.value })}
                >
                  <option>cuda-fp16</option>
                  <option>cuda</option>
                  <option>cuda-auto</option>
                </select>
              </>
            )}
          </div>
          <p className="mono">
            {test ||
              (!env.networkOK
                ? "This copy reviews with Stockfish. A GPU engine can be added under Local paths."
                : "Use Test GPU to verify the network and device.")}
          </p>
          <details>
            <summary>Local paths</summary>
            <p>
              Only choose UCI programs you trust. They run with your Windows
              permissions.
            </p>
            {(Object.keys(paths) as (keyof Paths)[]).map((k) => (
              <div className="row setting" key={k}>
                <label>
                  {paths[k]}
                  <small>{env.paths[k] || "Engine default"}</small>
                </label>
                <button onClick={() => select(k)}>Choose</button>
                <button onClick={() => select(k, true)}>Reset</button>
              </div>
            ))}
            <small>Local data · {env.home}</small>
          </details>
        </>
      ) : page === "Review" ? (
        <>
          <label className="setting">
            <input
              type="checkbox"
              checked={o.club}
              onChange={() => toggle({ ...o, club: !o.club })}
            />
            Give the board more width
          </label>
          {(["graph", "bar", "best", "coach", "badges", "auto"] as const).map(
            (k, i) => (
              <label key={k} className="setting">
                <input
                  type="checkbox"
                  checked={o[k]}
                  onChange={() => toggle({ ...o, [k]: !o[k] })}
                />
                {
                  [
                    "Evaluation graph",
                    "Evaluation bar",
                    "Best move arrow",
                    "Coach markings",
                    "Board classifications",
                    "Autoplay engine lines",
                  ][i]
                }
              </label>
            ),
          )}
          <label>
            Autoplay delay · {o.delay} ms
            <input
              type="range"
              min="300"
              max="4000"
              step="100"
              value={o.delay}
              onChange={(e) => toggle({ ...o, delay: +e.target.value })}
            />
          </label>
          <details>
            <summary>Advanced scoring</summary>
            <h3>Expected score loss</h3>
            <p>
              Upper bounds for Excellent, Good, Inaccuracy and Mistake. Review
              again to apply changes.
            </p>
            <div className="row">
              {cfg.cuts.map((v, i) => (
                <NumberField
                  key={i}
                  step=".01"
                  value={v}
                  // Each one lies between its neighbors.
                  ok={(n) =>
                    n > (cfg.cuts[i - 1] ?? 0) && n < (cfg.cuts[i + 1] ?? 1)
                  }
                  set={(n) =>
                    edit({
                      ...cfg,
                      cuts: cfg.cuts.map((x, j) => (j === i ? n : x)),
                    })
                  }
                />
              ))}
            </div>
            <p>
              Rating sensitivity · {cfg.sensitivity.toFixed(1)}
              <input
                type="range"
                min={0}
                max={1}
                step=".1"
                value={cfg.sensitivity}
                onChange={(e) => edit({ ...cfg, sensitivity: +e.target.value })}
              />
            </p>
          </details>
        </>
      ) : (
        <>
          <h3>Board</h3>
          <div className="choices">
            {boards.map((b) => (
              <button
                key={b.name}
                aria-pressed={skin.light === b.light && skin.dark === b.dark}
                onClick={() => {
                  const { light, dark, ...images } = skin.images;
                  set({ ...skin, light: b.light, dark: b.dark, images });
                }}
              >
                <span
                  className="swatch"
                  style={{
                    background:
                      "conic-gradient(" +
                      [b.dark, b.light, b.dark, b.light]
                        .map(
                          (c, i) =>
                            c + " " + i * 25 + "% " + (i + 1) * 25 + "%",
                        )
                        .join(",") +
                      ")",
                  }}
                />
                {b.name}
              </button>
            ))}
          </div>
          <h3>Pieces</h3>
          <div className="choices sets">
            {pieceSets.map((p) => {
              const { light, dark } = skin.images;
              const preview: Theme = { ...skin, set: p.id, images: {} };
              const custom = Object.keys(skin.images).some(
                (k) => k.length === 1,
              );
              return (
                <button
                  key={p.id}
                  aria-pressed={skin.set === p.id && !custom}
                  onClick={() =>
                    set({
                      ...preview,
                      images: {
                        ...(light && { light }),
                        ...(dark && { dark }),
                      },
                    })
                  }
                >
                  <span className="sample">
                    {Array.from("KnQp", (k, i) => (
                      <span
                        key={k}
                        style={{ background: i % 2 ? skin.light : skin.dark }}
                      >
                        <Piece k={k} theme={preview} />
                      </span>
                    ))}
                  </span>
                  {p.name}
                </button>
              );
            })}
          </div>
          <details>
            <summary>Use your own images and colors</summary>
            <p>
              Choose images you have permission to use. Click a piece to map a
              file or import wK, wQ, wR, wB, wN, wP and their black equivalents
              together.
            </p>
            <input
              aria-label="Choose piece files"
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => map(e.target.files)}
            />
            <div className="palette wide">
              {Array.from(keys, (k) => (
                <label
                  key={k}
                  style={{
                    backgroundColor:
                      skin[k === k.toUpperCase() ? "dark" : "light"],
                  }}
                >
                  <Piece k={k} theme={skin} />
                  <span>
                    {k === k.toUpperCase() ? "w" : "b"}
                    {k.toUpperCase()}
                    {skin.images[k] ? " ✓" : ""}
                  </span>
                  <input
                    hidden
                    type="file"
                    onChange={(e) => map(e.target.files, k)}
                  />
                </label>
              ))}
            </div>
            {(["light", "dark"] as const).map((k) => (
              <div className="row wide" key={k}>
                <label>
                  {k} squares
                  <input
                    type="color"
                    value={skin[k]}
                    onChange={(e) => set({ ...skin, [k]: e.target.value })}
                  />
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => map(e.target.files, k)}
                />
                {skin.images[k] && <img height={38} src={skin.images[k]} />}
              </div>
            ))}
          </details>
          <button onClick={() => set(defaultTheme)}>
            Restore Vesper theme
          </button>
        </>
      )}
    </>
  );
}
