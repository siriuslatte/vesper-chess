// Settings. Everything counts from the moment it is changed.
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  boards,
  defaultTheme,
  keys,
  Piece,
  pieceSets,
  type Theme,
} from "./art";
import { Offer, useBackup } from "./backup-settings";
import { Badge } from "./badge";
import { Guide, type Look } from "./coach";
import { INITIAL_FEN, position, sans } from "./game";
import { General } from "./general";
import { Act, NumberRow, Slide } from "./general-rows";
import { engines } from "./keeping";
import { Choice, Over, Row, Rows, Say, Seg, Switch } from "./kit";
import { display, presets, reason, type Config, type Paths } from "./shared";
import type { Env, Study } from "./store";
import type { Options } from "./study";
import "./settings.css";
type SettingsProps = {
  env: Env;
  items: Study[];
  c: Config;
  opt: Options;
  theme: Theme;
  /** Saves what has changed. It counts from that moment on. */
  apply: (value: { config?: Config; options?: Options; theme?: Theme }) => void;
  refresh: () => void;
  /** Opens the connected accounts. */
  accounts: () => void;
  /** Whether games review themselves in the background. */
  auto?: boolean;
  setAuto?: (on: boolean) => void;
  tell: (text: string) => void;
  close: () => void;
};
const pages = ["General", "Board", "Review", "Engines"] as const;
/** What lies behind a row of these pages. */
const deeper = {
  images: "Your own images and colors",
  scoring: "Advanced scoring",
  paths: "Local paths",
};
type Deeper = { open: (page: keyof typeof deeper) => void };
type Skin = { skin: Theme; set: (theme: Theme) => void };
type Engine = { c: Config; edit: (c: Config) => void };
/** How the test of an engine went. */
type Test = { mood: Look; title: string; text?: ReactNode };
export function Settings(props: SettingsProps) {
  const { env, c, opt, theme, apply, refresh, tell, close } = props,
    [page, choose] = useState<(typeof pages)[number]>("General"),
    [sub, open] = useState<keyof typeof deeper>(),
    [test, learn] = useState<Test>(),
    box = useRef<HTMLDivElement>(null),
    from = useRef(sub),
    backup = useBackup(props),
    { found, work } = backup;
  const over = () => box.current!.closest<HTMLElement>(".over")!;
  // What was pressed may be gone. The keyboard stays with the window, and
  // coming back it is on the row that led away, which is the last one.
  useEffect(() => {
    const all = over(),
      at = document.activeElement,
      row =
        from.current &&
        !sub &&
        all.querySelector<HTMLElement>(".rows > :last-child");
    from.current = sub;
    if (at === all || at === document.body) (row || all).focus();
  }, [page, sub, found, work?.name]);
  // Enter does what the yellow field says as long as nothing has the focus.
  useEffect(() => {
    const all = over(),
      key = (e: KeyboardEvent) => {
        if (e.key !== "Enter" || e.repeat || e.target !== all) return;
        // The button that gets the focus back must not hear it.
        e.preventDefault();
        all.querySelector<HTMLElement>(".go")?.click();
      };
    all.addEventListener("keydown", key);
    return () => all.removeEventListener("keydown", key);
  }, []);
  const skin = { skin: theme, set: (theme: Theme) => apply({ theme }) },
    engine = { c, edit: (config: Config) => apply({ config }) };
  return (
    <Over
      name="Settings"
      title={found ? "Replace everything?" : sub ? deeper[sub] : "Settings"}
      // A click on the cross brings its event along and closes everything.
      // Escape comes alone and goes back one step.
      close={(click?: unknown) => {
        if (work?.name === "Restoring") return;
        if (click || (!found && !sub)) close();
        else if (found) backup.cancel();
        else open(undefined);
      }}
    >
      <div className="settings" ref={box}>
        {found ? (
          <Offer {...backup} />
        ) : (
          <>
            {!sub && (
              <Seg
                label="Pages"
                value={page}
                options={pages.map((p) => [p, p])}
                choose={(to) => {
                  // The focus has no reason to go back to a button of the page.
                  if (!work) backup.used.current = "";
                  choose(to);
                }}
              />
            )}
            {sub === "images" ? (
              <Images {...skin} tell={tell} />
            ) : sub === "scoring" ? (
              <Scoring {...engine} />
            ) : sub === "paths" ? (
              <Places
                env={env}
                tell={tell}
                done={() => {
                  refresh();
                  learn(undefined);
                }}
              />
            ) : page === "General" ? (
              <General {...props} backup={backup} />
            ) : page === "Board" ? (
              <Boards {...skin} {...{ opt, apply, open }} />
            ) : page === "Review" ? (
              <Reviews {...engine} {...{ opt, apply, open }} />
            ) : (
              <Engines {...engine} {...{ env, test, learn, open }} />
            )}
            <div className="acts">
              {sub && <button onClick={() => open(undefined)}>Back</button>}
              <button className="go" onClick={close}>
                Done
              </button>
            </div>
          </>
        )}
      </div>
    </Over>
  );
}
const letters = (images: Theme["images"]) =>
  Object.keys(images).some((k) => k.length === 1);
function Boards({
  skin,
  set,
  opt,
  apply,
  open,
}: Skin & Deeper & Pick<SettingsProps, "opt" | "apply">) {
  const { light, dark, ...pieces } = skin.images,
    own = letters(pieces),
    plain = boards.some((b) => b.light === skin.light && b.dark === skin.dark);
  return (
    <>
      <div className="boards" role="group" aria-label="Board">
        {boards.map((b) => (
          <button
            key={b.name}
            aria-pressed={skin.light === b.light && skin.dark === b.dark}
            style={{ "--light": b.light, "--dark": b.dark } as CSSProperties}
            onClick={() =>
              set({ ...skin, light: b.light, dark: b.dark, images: pieces })
            }
          >
            <i />
            <b>{b.name}</b>
          </button>
        ))}
      </div>
      <div
        className="sets"
        role="group"
        aria-label="Pieces"
        style={{ "--light": skin.light, "--dark": skin.dark } as CSSProperties}
      >
        {pieceSets.map((p) => {
          const preview: Theme = { ...skin, set: p.id, images: {} };
          return (
            <button
              key={p.id}
              aria-pressed={skin.set === p.id && !own}
              onClick={() =>
                set({
                  ...preview,
                  images: { ...(light && { light }), ...(dark && { dark }) },
                })
              }
            >
              {Array.from("KnQ", (k) => (
                <i key={k}>
                  <Piece k={k} theme={preview} />
                </i>
              ))}
              <b>{p.name}</b>
            </button>
          );
        })}
      </div>
      <Rows>
        <Switch
          on={opt.rivals}
          turn={(rivals) => apply({ options: { ...opt, rivals } })}
        >
          Opponent colors
        </Switch>
        <Choice
          label="Page"
          value={opt.page}
          options={[
            ["side", "As Black"],
            ["light", "Always light"],
            ["dark", "Always dark"],
          ]}
          choose={(page) => apply({ options: { ...opt, page } })}
        />
        <Row
          note={own || light || dark || !plain ? "In use" : undefined}
          press={() => open("images")}
        >
          Use your own images and colors
        </Row>
      </Rows>
    </>
  );
}
const switches = [
  ["badges", "Board classifications"],
  ["coach", "Coach markings"],
  ["best", "Best move arrow"],
  ["graph", "Evaluation graph"],
  ["bar", "Evaluation bar"],
  ["auto", "Autoplay engine lines"],
] as const;
function Reviews({
  c,
  edit,
  opt,
  apply,
  open,
}: Engine & Deeper & Pick<SettingsProps, "opt" | "apply">) {
  const toggle = (options: Options) => apply({ options });
  return (
    <Rows>
      {(["sf", "lc"] as const)
        .filter((k) => c.mode === k || c.mode === "hybrid")
        .map((k) => (
          <Row
            key={k}
            title="Positions searched: first look / deep look"
            note={
              presets[c.preset][k]
                .map((n) => n.toLocaleString("en"))
                .join(" / ") + " nodes"
            }
          >
            {engines[k]}
          </Row>
        ))}
      <Choice
        label="Effort"
        value={c.preset}
        options={(Object.keys(presets) as Config["preset"][]).map((k) => [
          k,
          k,
        ])}
        choose={(preset) => edit({ ...c, preset })}
      />
      {switches.map(([k, name]) => (
        <Switch key={k} on={opt[k]} turn={(on) => toggle({ ...opt, [k]: on })}>
          {name}
        </Switch>
      ))}
      <Slide
        min={300}
        max={4000}
        step={100}
        value={opt.delay}
        says={(ms) => (ms / 1000).toFixed(1) + " s"}
        set={(delay) => toggle({ ...opt, delay })}
      >
        Autoplay delay
      </Slide>
      <Row press={() => open("scoring")}>Advanced scoring</Row>
    </Rows>
  );
}
const labels = ["Excellent", "Good", "Inaccuracy", "Mistake"],
  points = (n: number) =>
    n.toLocaleString("en", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 6,
    });
function Scoring({ c, edit }: Engine) {
  return (
    <>
      <Say>
        A move gets a label when it costs no more than this, in expected points.
        Review a game again to see a change.
      </Say>
      <Rows tall>
        {c.cuts.map((v, i) => {
          // Each one lies between its neighbors.
          const low = c.cuts[i - 1] ?? 0,
            high = c.cuts[i + 1] ?? 1;
          return (
            <NumberRow
              key={i}
              lead={<Badge name={labels[i]} />}
              step={0.01}
              value={v}
              says={points}
              min={+(low + 0.01).toFixed(2)}
              max={+(high - 0.01).toFixed(2)}
              ok={(n) => n > low && n < high}
              set={(n) =>
                edit({ ...c, cuts: c.cuts.map((x, j) => (j === i ? n : x)) })
              }
            >
              {labels[i]}
            </NumberRow>
          );
        })}
        <Slide
          min={0}
          max={1}
          step={0.1}
          value={c.sensitivity}
          says={(n) => n.toFixed(1)}
          set={(sensitivity) => edit({ ...c, sensitivity })}
        >
          Rating sensitivity
        </Slide>
      </Rows>
    </>
  );
}
/** A processor without what its maker adds to the name. */
const chip = (name: string) =>
  name
    .replace(/\((R|TM)\)|\bCPU\b|\S+-Core Processor|@.*/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
const sentence = (text: string) => text.replace(/[^.!?]$/, "$&.");
function Engines({
  c,
  edit,
  env,
  test,
  learn,
  open,
}: Engine & Deeper & { env: Env; test?: Test; learn: (t: Test) => void }) {
  async function check(engine: "sf" | "lc") {
    learn({ mood: "think", title: "Testing…" });
    try {
      const { info, lines } = await window.desk.search(
          {
            root: { fen: INITIAL_FEN, moves: [] },
            budget: engine === "sf" ? 18000 : 512,
            pv: 1,
            engine,
          },
          c,
        ),
        { name, device, backend, network } = info;
      learn({
        mood: "happy",
        title: name + " works",
        text: (
          <>
            It runs on {chip(device)}
            {backend !== "CPU" && ` (${backend})`} with{" "}
            {network === "Engine default" ? (
              "its own network"
            ) : (
              <i>{network}</i>
            )}
            . Its first move is {sans(position(INITIAL_FEN), lines[0].pv)[0]},
            at {display(lines[0], true)}.
          </>
        ),
      });
    } catch (e) {
      learn({
        mood: "oops",
        title: "The test failed",
        text:
          sentence(reason(e)) +
          (engine === "lc" ? " Choose Stockfish to continue on CPU." : ""),
      });
    }
  }
  const network = env.networkOK;
  return (
    <>
      <Rows>
        <NumberRow
          value={c.pv}
          min={1}
          max={5}
          set={(pv) => edit({ ...c, pv })}
        >
          Analysis lines
        </NumberRow>
        {network || c.mode !== "sf" ? (
          <Choice
            label="Engine"
            value={c.mode}
            options={(["sf", "lc", "hybrid"] as const).map((k) => [
              k,
              engines[k],
            ])}
            choose={(mode) => edit({ ...c, mode })}
          />
        ) : (
          <Row note={engines.sf}>Engine</Row>
        )}
        <NumberRow
          value={c.threads}
          min={1}
          max={env.threads}
          set={(threads) => edit({ ...c, threads })}
        >
          Parallel CPU searches
        </NumberRow>
        <NumberRow
          value={c.hash}
          min={8}
          max={512}
          set={(hash) => edit({ ...c, hash })}
        >
          Hash MB each
        </NumberRow>
        <Act
          name="Test CPU"
          note={chip(env.cpu)}
          press={() => void check("sf")}
        />
        {network && (
          <>
            <Act
              name="Test GPU"
              note={env.gpu || "Not tested yet"}
              press={() => void check("lc")}
            />
            <label className="entry">
              <b>GPU backend</b>
              <select
                value={c.backend}
                onChange={(e) => edit({ ...c, backend: e.target.value })}
              >
                <option>cuda-fp16</option>
                <option>cuda</option>
                <option>cuda-auto</option>
              </select>
            </label>
          </>
        )}
        <Row press={() => open("paths")}>Local paths</Row>
      </Rows>
      {test ? (
        <Say
          who={<Guide mood={test.mood} />}
          title={test.title}
          news={test.title}
        >
          <p role="status">{test.text}</p>
        </Say>
      ) : (
        !network && (
          <Say title="Stockfish only">
            This copy reviews with Stockfish. A GPU engine can be added under
            Local paths.
          </Say>
        )
      )}
    </>
  );
}
/** What a path ends with. It is empty where there is none. */
const last = (path: string) =>
  path
    .split("\\")
    .filter(Boolean)
    .pop()
    ?.replace(/\.exe$/i, "");
const paths: [key: keyof Paths, name: string][] = [
  ["sf", "CPU engine"],
  ["nn", "CPU network"],
  ["lc", "Leela"],
  ["net", "Leela network"],
  ["tb", "Syzygy folder"],
];
function Places({
  env,
  tell,
  done,
}: Pick<SettingsProps, "env" | "tell"> & { done: () => void }) {
  async function select(k: keyof Paths, reset = false) {
    try {
      await window.desk.choose(k, reset);
      done();
    } catch (e) {
      tell(reason(e));
    }
  }
  return (
    <>
      <Say>
        Only choose UCI programs you trust. They run with your Windows
        permissions.
      </Say>
      <Rows>
        {paths.map(([k, name]) => (
          <div className="twin" key={k}>
            <Row
              title={env.paths[k]}
              note={last(env.paths[k]) || "Engine default"}
              press={() => select(k)}
            >
              {name}
            </Row>
            <button
              aria-label={"Reset " + name}
              disabled={!env.paths[k]}
              onClick={() => select(k, true)}
            >
              Reset
            </button>
          </div>
        ))}
        <Row title={env.home} note={<bdi>{env.home}</bdi>}>
          Local data
        </Row>
      </Rows>
    </>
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
function Images({ skin, set, tell }: Skin & Pick<SettingsProps, "tell">) {
  const many = useRef<HTMLInputElement>(null),
    one = useRef<HTMLInputElement>(null),
    // What the one image is for: a piece, or the light or dark squares.
    slot = useRef("");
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
      tell(reason(e));
    }
  }
  const pick = (k: string) => {
    slot.current = k;
    one.current!.click();
  };
  return (
    <>
      <Say>Only use images you have permission to use.</Say>
      <div className="palette" role="group" aria-label="Pieces">
        {Array.from(keys, (k, i) => {
          const side = (i + Math.floor(i / 6)) % 2 ? "dark" : "light",
            image = skin.images[side];
          return (
            <button
              key={k}
              title={
                (k < "a" ? "w" : "b") +
                k.toUpperCase() +
                (skin.images[k] ? ", your image" : "")
              }
              style={{
                backgroundColor: skin[side],
                backgroundImage: image && `url(${image})`,
              }}
              onClick={() => pick(k)}
            >
              <Piece k={k} theme={skin} />
            </button>
          );
        })}
      </div>
      <Rows>
        <Row note="wK.png, bQ.png" press={() => many.current!.click()}>
          Choose piece files
        </Row>
        {(["light", "dark"] as const).map((k) => {
          const name = k === "light" ? "Light squares" : "Dark squares";
          return (
            <div className="twin" key={k}>
              <label className="entry">
                <input
                  type="color"
                  value={skin[k]}
                  onChange={(e) => set({ ...skin, [k]: e.target.value })}
                />
                <b>{name}</b>
              </label>
              <button
                aria-label={"Choose an image for the " + k + " squares"}
                onClick={() => pick(k)}
              >
                Choose image
              </button>
            </div>
          );
        })}
        <Row press={() => set(defaultTheme)}>Restore Vesper theme</Row>
      </Rows>
      <input
        hidden
        multiple
        type="file"
        ref={many}
        aria-label="Choose piece files"
        accept="image/*"
        onChange={(e) => {
          void map(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        hidden
        type="file"
        ref={one}
        accept="image/*"
        onChange={(e) => {
          void map(e.target.files, slot.current);
          e.target.value = "";
        }}
      />
    </>
  );
}
