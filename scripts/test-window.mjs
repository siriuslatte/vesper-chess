// A test window that is covered by another window stops painting, and a
// screenshot then waits until it times out. These switches keep it painting,
// so the desktop tests also pass while the PC is in use.
export const painting = [
  "--disable-features=CalculateNativeWinOcclusion",
  "--disable-backgrounding-occluded-windows",
  "--disable-renderer-backgrounding",
];
// A review is a fixed amount of engine work: seconds on a fast PC, minutes on
// the small machine that builds the releases. This is how long a test waits
// for one, or for a line that Stockfish builds move by move, in milliseconds.
export const patience = 600000;
// And this is how long it waits for anything else: a screen, a click, one
// answer of the engine. That machine is not only slow, its speed also changes
// from one run to the next by a factor of two.
export const moment = 60000;
/**
 * Runs in the page and names everything that does not fit where it stands:
 * words that are cut off, blocks below the edge, rows that are half visible,
 * and text that would have to be scrolled. What ends in "…" may be longer, as
 * a name can have any length.
 */
export function misfits() {
  const found = [],
    say = (e, what) =>
      found.push(
        what +
          ": " +
          (typeof e.className === "string" && e.className
            ? "." + e.className.split(" ").join(".")
            : e.tagName.toLowerCase()) +
          " " +
          (e.innerText || "").replace(/\s+/g, " ").trim().slice(0, 50),
      );
  const root = document.documentElement;
  for (const e of [root, document.body])
    if (e.scrollWidth > innerWidth || e.scrollHeight > innerHeight)
      say(e, "the page scrolls");
  const seen = (e) => e.checkVisibility({ visibilityProperty: true });
  for (const panel of document.querySelectorAll(".panel, .over")) {
    const box = panel.getBoundingClientRect();
    for (const e of panel.children) {
      const r = e.getBoundingClientRect();
      if (!r.height || !seen(e) || e.matches(".unseen")) continue;
      if (r.bottom > box.bottom + 1.5 || r.top < box.top - 1.5)
        say(e, "over the edge");
    }
  }
  for (const list of document.querySelectorAll(".scroller, .wall.checked")) {
    const box = list.getBoundingClientRect();
    if (!box.height || !seen(list)) continue;
    for (const e of list.children) {
      const r = e.getBoundingClientRect();
      if (r.top < box.bottom - 2 && r.bottom > box.bottom + 2)
        say(e, "half a row");
    }
    // What is cut off could stand in the space below the list.
    const next = [...list.children].find(
      (e) => e.getBoundingClientRect().top > box.bottom - 2,
    );
    if (
      next &&
      list.parentElement.matches(".rest") &&
      list.parentElement.getBoundingClientRect().bottom - box.bottom >
        next.getBoundingClientRect().height - 2
    )
      say(next, "room for another row");
  }
  // Other boxes give way when there is much to say. They end with a whole row
  // as well.
  for (const box of document.querySelectorAll(".panel *, .over *")) {
    if (box.scrollHeight <= box.clientHeight + 2 || !seen(box)) continue;
    if (box.matches(".scroller, .wall, .words")) continue;
    if (!/auto|scroll/.test(getComputedStyle(box).overflowY)) continue;
    const { bottom } = box.getBoundingClientRect();
    for (const e of box.querySelectorAll(".entry, .track")) {
      const r = e.getBoundingClientRect();
      if (e.closest(".scroller") || !seen(e)) continue;
      if (r.top < bottom - 2 && r.bottom > bottom + 2) say(e, "half a row");
    }
  }
  for (const e of document.querySelectorAll(".words"))
    if (seen(e) && e.scrollHeight > e.clientHeight + 2) say(e, "must scroll");
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT),
    range = document.createRange(),
    told = new Set();
  for (let node = walk.nextNode(); node; node = walk.nextNode()) {
    const e = node.parentElement;
    if (!node.data.trim() || told.has(e) || !seen(e)) continue;
    if (e.closest(".unseen, svg, script, style, option")) continue;
    range.selectNodeContents(node);
    const text = range.getBoundingClientRect();
    if (!text.width) continue;
    // Up to the first box that cuts it off.
    for (let at = e; at && at !== document.body; at = at.parentElement) {
      const style = getComputedStyle(at);
      if (style.textOverflow === "ellipsis") break;
      if (style.overflowX === "visible") continue;
      const box = at.getBoundingClientRect(),
        long = /auto|scroll/.test(style.overflowY);
      if (text.right > box.right + 1.5 || text.left < box.left - 1.5)
        say(e, "cut at the side");
      else if (
        !long &&
        (text.bottom > box.bottom + 4 || text.top < box.top - 4)
      )
        say(e, "cut in height");
      else if (!long) continue;
      told.add(e);
      break;
    }
  }
  return found;
}
