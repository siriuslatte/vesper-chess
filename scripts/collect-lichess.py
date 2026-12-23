# Collects public games that already carry an engine's evaluation of every
# position, from the Lichess open database (CC0). Lichess's own copy on Hugging
# Face comes in files of 1 GB: each is fetched, read and deleted again, and
# only the games worth learning from are kept.
# Keeps moves, evaluations, clocks and ratings, never a name: players become a
# random-looking number that is only good for keeping them apart.
# Needs pyarrow. python scripts/collect-lichess.py 2025-09 0-8 folder [at once]
import hashlib
import os
import re
import secrets
import sys
import time
import urllib.request
from concurrent.futures import ProcessPoolExecutor, as_completed

HOME = "https://huggingface.co/datasets/Lichess/standard-chess-games/resolve/main/"
MOVE = re.compile(r"([A-Za-z][A-Za-z0-9+#=-]*)[?!]* \{([^}]*)\}")
EVAL = re.compile(r"%eval (#?-?[\d.]+)")
CLOCK = re.compile(r"%clk (\d+):(\d+):(\d+)")
SPEED = re.compile(r"^Rated (\w+)")
COLUMNS = [
    "Event", "TimeControl", "WhiteElo", "BlackElo", "Result", "Termination",
    "White", "Black", "WhiteTitle", "BlackTitle", "WhiteRatingDiff",
    "BlackRatingDiff", "movetext",
]


def line(g, salt):
    """One line for a game that can be learned from, or nothing."""
    if not g["WhiteElo"] or not g["BlackElo"]:
        return ""
    if "BOT" in (g["WhiteTitle"], g["BlackTitle"]):
        return ""
    # A rating that still jumps says little about its player.
    if abs(g["WhiteRatingDiff"] or 0) > 25 or abs(g["BlackRatingDiff"] or 0) > 25:
        return ""
    sans, evals, clocks = [], [], []
    for san, note in MOVE.findall(g["movetext"]):
        e = EVAL.search(note)
        # Checkmate on the board has no evaluation. Any other gap means that
        # what follows cannot be judged.
        if not e and san[-1] != "#":
            return ""
        c = CLOCK.search(note)
        sans.append(san)
        evals.append(e.group(1) if e else "x")
        clocks.append(
            str(int(c[1]) * 3600 + int(c[2]) * 60 + int(c[3])) if c else ""
        )
    if len(sans) < 16:
        return ""
    speed = SPEED.match(g["Event"] or "")
    player = lambda name: hashlib.sha1(salt + name.encode()).hexdigest()[:10]
    return "\t".join(
        [
            speed.group(1) if speed else "",
            g["TimeControl"] or "",
            str(g["WhiteElo"]),
            str(g["BlackElo"]),
            g["Result"],
            g["Termination"] or "",
            player(g["White"]),
            player(g["Black"]),
            " ".join(sans),
            " ".join(evals),
            " ".join(clocks),
        ]
    ) + "\n"


def collect(month, part, folder, salt):
    import pyarrow.compute as pc
    import pyarrow.parquet as pq

    year, m = month.split("-")
    name = f"data/year%3D{year}/month%3D{m}/train-{part:05d}-of-{{:05d}}.parquet"
    held = os.path.join(folder, f"{month}-{part}.parquet")
    url = HOME + name.format(count(month))
    ask = urllib.request.Request(url, headers={"User-Agent": "chess-accuracy-study/1.0"})
    with urllib.request.urlopen(ask) as r, open(held, "wb") as f:
        while chunk := r.read(1 << 22):
            f.write(chunk)
    seen = kept = 0
    file = pq.ParquetFile(held)
    with open(os.path.join(folder, f"{month}-{part}.tsv"), "w", newline="\n") as out:
        for batch in file.iter_batches(50000, columns=COLUMNS):
            seen += batch.num_rows
            batch = batch.filter(pc.match_substring(batch["movetext"], "%eval"))
            for g in batch.to_pylist():
                if l := line(g, salt):
                    out.write(l)
                    kept += 1
    file.close()
    os.remove(held)
    return part, seen, kept


def count(month):
    import json

    year, m = month.split("-")
    api = "https://huggingface.co/api/datasets/Lichess/standard-chess-games/tree/main/data/"
    ask = urllib.request.Request(
        api + f"year={year}/month={m}", headers={"User-Agent": "chess-accuracy-study/1.0"}
    )
    with urllib.request.urlopen(ask) as r:
        return len(json.load(r))


if __name__ == "__main__":
    month, parts, folder = sys.argv[1:4]
    first, _, last = parts.partition("-")
    os.makedirs(folder, exist_ok=True)
    started, salt, games = time.time(), secrets.token_bytes(16), 0
    with ProcessPoolExecutor(int(sys.argv[4]) if len(sys.argv) > 4 else 4) as pool:
        jobs = [
            pool.submit(collect, month, p, folder, salt)
            for p in range(int(first), int(last or first) + 1)
        ]
        for j in as_completed(jobs):
            part, seen, kept = j.result()
            games += kept
            print(
                f"{month} file {part}: {kept} of {seen} games kept, {games} so far,"
                f" {time.time() - started:.0f}s",
                flush=True,
            )
