# Trains the network behind the game rating (src/level.ts) on public games and
# writes it to src/level.json. It needs PyTorch and a graphics card.
#
#   python scripts/collect-lichess.py 2025-09 0-19 texts        games as text
#   npx tsx scripts/pack-lichess.ts texts/2025-09-0.tsv packed/2025-09-0
#   python scripts/train-level.py packed/2025-06-0 packed/2025-09-0 packed/...
#   npx tsx scripts/fit-rating.ts                               the final scale
#
# The first folder is the exam: games of another month that are never trained
# on. The network reads the moves of a game in both directions and guesses the
# rating of White and of Black. src/level.ts computes exactly the same thing in
# the app, and tests/level.test.ts holds the two together.
import argparse
import base64
import glob
import json
import os
import queue
import threading
import time

import numpy as np
import torch
from torch import nn

SPEEDS = 5
CURVE = 0.0028
CENTER, SPREAD = 1640, 400


def load(folders):
    """All folders in one block of moves, so memory never holds them twice."""
    order = lambda name: int(name.split("-")[-1][:-4])
    parts = [
        (folder, name)
        for folder in folders
        for name in sorted(glob.glob(folder + "/moves-*.bin"), key=order)
    ]
    moves = np.empty((sum(os.path.getsize(p) for _, p in parts) // 16, 8), np.int16)
    games, at, last = [], 0, None
    for folder, name in parts:
        if folder != last:
            g = np.fromfile(folder + "/games.bin", "<i4").reshape(-1, 10)
            g = g.astype(np.int64)
            g[:, 0] += at
            games.append(g)
            last = folder
        size = os.path.getsize(name) // 16
        with open(name, "rb") as file:
            file.readinto(memoryview(moves[at : at + size]).cast("B"))
        at += size
    return np.concatenate(games), torch.from_numpy(moves)


def features(m, whole):
    """What the network is told about a move, in the order of facts() in level.ts."""
    before, after = m[..., 0].float(), m[..., 1].float()
    mating = lambda x: x.abs() > 20000
    win = lambda x: torch.where(
        mating(x), (x > 0).float(), torch.sigmoid(CURVE * x.clamp(-9999, 9999))
    )
    x, z = win(before), win(after)
    loss = (x - z).clamp(min=0)
    ply, flags = m[..., 6].float(), m[..., 5].long()
    bit = lambda k: ((flags >> k) & 1).float()
    mover = (flags >> 6) & 7
    taken = ((flags >> 9) & 7) * (1 - ((flags >> 5) & 1))
    out = [x, z, loss, loss.sqrt()]
    out += [before.clamp(-1500, 1500) / 500, after.clamp(-1500, 1500) / 500]
    out += [(before > 20000).float(), (before < -20000).float()]
    out += [(after > 20000).float(), (after < -20000).float()]
    out += [(after >= 29999).float(), (m[..., 2] == 1).float()]
    out += [ply / 60, (ply < 16).float(), ply % 2]
    out += [m[..., 2].float() / 30, m[..., 3].float() / 32]
    out += [bit(k) for k in range(6)]
    out += [(mover == k).float() for k in range(6)]
    out += [(taken == k).float() for k in range(1, 6)]
    spent = m[..., 4].float()
    known = (spent >= 0).float()
    spent, whole = spent.clamp(min=0), whole[:, None].clamp(min=30.0)
    left = m[..., 7].float().clamp(min=0) / whole
    out += [known, torch.log1p(spent) / 4 * known]
    out += [(spent / whole * 20).clamp(max=4) * known, left.clamp(max=1.5) * known]
    return torch.stack(out, -1)


INPUTS = 38


class Net(nn.Module):
    """Every layer reads the game forwards, and backwards from its last move."""

    def __init__(self, size, layers, drop):
        super().__init__()
        self.enter = nn.Linear(INPUTS, size)
        width = lambda k: size if k == 0 else 2 * size
        gru = lambda k: nn.GRU(width(k), size, batch_first=True)
        self.ahead = nn.ModuleList(gru(k) for k in range(layers))
        self.behind = nn.ModuleList(gru(k) for k in range(layers))
        self.drop = nn.Dropout(drop)
        self.leave = nn.Sequential(
            nn.Linear(4 * size + SPEEDS + 2, size), nn.ReLU(), nn.Linear(size, 1)
        )

    def forward(self, moves, mask, about):
        x = torch.relu(self.enter(moves))
        count = mask.sum(1, keepdim=True)
        at = torch.arange(moves.shape[1], device=moves.device)[None]
        # Turns each game around in place and leaves the padding at the end.
        turn = torch.where(at < count, count - 1 - at, at).unsqueeze(-1)
        flip = lambda v: v.gather(1, turn.expand(-1, -1, v.shape[2]))
        for k, (ahead, behind) in enumerate(zip(self.ahead, self.behind)):
            if k:
                x = self.drop(x)
            x = torch.cat([ahead(x)[0], flip(behind(flip(x))[0])], 2)
        sides = []
        for side in (0, 1):
            own = (mask & (at % 2 == side)).unsqueeze(-1).float()
            sides.append((x * own).sum(1) / own.sum(1).clamp(min=1))
        guess = lambda a, b: self.leave(torch.cat([a, b, about], 1))
        return torch.cat([guess(*sides), guess(*sides[::-1])], 1)


def main():
    a = argparse.ArgumentParser()
    a.add_argument("exam")
    a.add_argument("folders", nargs="+")
    a.add_argument("--to", default="src/level.json")
    a.add_argument("--size", type=int, default=128)
    a.add_argument("--layers", type=int, default=2)
    a.add_argument("--steps", type=int, default=32000)
    a.add_argument("--batch", type=int, default=1024)
    a.add_argument("--plies", type=int, default=160)
    a.add_argument("--rate", type=float, default=3e-3)
    a.add_argument("--drop", type=float, default=0.05)
    a.add_argument("--save", default="", help="progress, to go on from later")
    a.add_argument("--memory", type=float, default=0.65)
    a.add_argument("--every", type=int, default=4000)
    a = a.parse_args()
    # The work is on the graphics card. More threads would only spin.
    torch.set_num_threads(1)
    # Above this Windows moves the card's memory to the main one, which is slower
    # by a factor of ten. PyTorch tidies up what it holds instead.
    torch.cuda.set_per_process_memory_fraction(a.memory)
    torch.manual_seed(0)
    start = time.time()

    names = [f for pattern in a.folders for f in sorted(glob.glob(pattern))]
    games, moves = load([f.replace("\\", "/") for f in names])
    exam = load([a.exam])
    print(f"{len(games):,} games, {len(moves):,} moves", flush=True)

    def pick(data, index):
        games, moves = data
        g = games[index]
        # A few lengths only, so the card can reuse its memory.
        long = int(min(a.plies, -(-g[:, 1].max() // 12) * 12))
        at = np.minimum(g[:, :1] + np.arange(long), len(moves) - 1)
        m = moves[torch.from_numpy(at.ravel())].view(len(g), long, 8)
        return torch.from_numpy(g), m

    def batch(g, m, unnamed=0.0, timeless=0.0):
        """`unnamed` and `timeless` games lose their time control or clocks."""
        g, m = g.cuda(non_blocking=True), m.cuda(non_blocking=True)
        lost = lambda share: torch.rand(len(g), device="cuda") < share
        count = g[:, 1].clamp(max=a.plies)
        mask = torch.arange(m.shape[1], device="cuda")[None] < count[:, None]
        m = m * mask[..., None]
        blind, no_name = lost(timeless), lost(unnamed)
        m[..., 4] = torch.where(blind[:, None] | no_name[:, None], -1, m[..., 4])
        speed = nn.functional.one_hot(g[:, 5].clamp(0, 4), SPEEDS).float()
        speed = speed * ~no_name[:, None]
        length = g[:, 1:2].float() / 60
        about = torch.cat([speed, length, torch.log(length)], 1)
        whole = (g[:, 8] + 40 * g[:, 9]).float()
        rating = (g[:, 2:4].float() - CENTER) / SPREAD
        return (features(m, whole), mask, about), rating

    net = Net(a.size, a.layers, a.drop).cuda()
    best = torch.optim.AdamW(net.parameters(), a.rate, weight_decay=0.01)
    plan = torch.optim.lr_scheduler.OneCycleLR(
        best, a.rate, total_steps=a.steps + 1, pct_start=0.15
    )

    def test(**hide):
        net.eval()
        order = np.argsort(exam[0][:, 1])
        off = []
        with torch.no_grad(), torch.amp.autocast("cuda", dtype=torch.bfloat16):
            for i in range(0, len(order), 1024):
                given, rating = batch(*pick(exam, order[i : i + 1024]), **hide)
                off.append((net(*given).float() - rating).abs().cpu() * SPREAD)
        net.train()
        # The long games of a test would otherwise keep the card's memory full.
        torch.cuda.empty_cache()
        off = torch.cat(off)
        return f"{off.mean():.1f} off, half within {off.median():.0f}"

    # Rare ratings and unequal players come up more often than they are played.
    level = np.clip((games[:, 2:4].mean(1) - 500) // 50, 0, 43).astype(int)
    common = np.bincount(level, minlength=44)
    weight = np.minimum(8, (common / common.max() + 1e-4) ** -0.3)[level]
    gap = np.abs(games[:, 2] - games[:, 3])
    total = np.cumsum(weight * (1 + np.minimum(4, gap / 150)))
    ready = queue.Queue(24)

    def feed(seed):
        dice = np.random.default_rng(seed)
        while True:
            # Eight batches at once, cut by length: far less padding.
            index = np.searchsorted(total, dice.random(a.batch * 8) * total[-1])
            order = games[index, 1] + dice.random(len(index)) * 6
            index = index[np.argsort(order)]
            for k in dice.permutation(8):
                ready.put(pick((games, moves), index[k * a.batch : (k + 1) * a.batch]))

    for seed in range(3):
        threading.Thread(target=feed, args=(time.time_ns() + seed,), daemon=True).start()
    begin = 1
    if a.save and os.path.exists(a.save):
        saved = torch.load(a.save, map_location="cuda")
        net.load_state_dict(saved["net"])
        best.load_state_dict(saved["best"])
        plan.load_state_dict(saved["plan"])
        begin = saved["step"] + 1
        print("going on from step", begin, flush=True)
    for step in range(begin, a.steps + 1):
        given, rating = batch(*ready.get(), unnamed=0.1, timeless=0.4)
        with torch.amp.autocast("cuda", dtype=torch.bfloat16):
            guess = net(*given)
        loss = (guess.float() - rating).abs().mean()
        best.zero_grad(set_to_none=True)
        loss.backward()
        nn.utils.clip_grad_norm_(net.parameters(), 1.0)
        best.step()
        plan.step()
        if step % a.every == 0 or step == a.steps:
            print(
                f"step {step}, {time.time() - start:.0f}s: with clocks {test()};"
                f" without {test(timeless=2.0)};"
                f" without a time control {test(unnamed=2.0)}",
                flush=True,
            )
            if a.save:
                state = {"net": net.state_dict(), "best": best.state_dict()}
                state |= {"plan": plan.state_dict(), "step": step}
                torch.save(state, a.save)
    write(net, a)
    print("saved", a.to, flush=True)
    # The driver may fail while Python shuts down. The work is done by now.
    os._exit(0)


def write(net, a):
    """The weights as whole numbers of two bytes, with one scale for each part."""
    parts = {"i.w": net.enter.weight, "i.b": net.enter.bias}
    for side, layers in (("f", net.ahead), ("b", net.behind)):
        for k, layer in enumerate(layers):
            for name, part in (
                ("x", layer.weight_ih_l0),
                ("h", layer.weight_hh_l0),
                ("bx", layer.bias_ih_l0),
                ("bh", layer.bias_hh_l0),
            ):
                parts[f"{side}{k}.{name}"] = part
    for name, layer in (("o0", net.leave[0]), ("o1", net.leave[2])):
        parts[name + ".w"], parts[name + ".b"] = layer.weight, layer.bias
    rows = []
    for name, part in parts.items():
        v = part.detach().float().cpu().numpy().ravel()
        scale = float(np.abs(v).max()) / 32767
        text = base64.b64encode(np.round(v / scale).astype("<i2").tobytes())
        rows.append([name, scale, text.decode()])
    try:
        with open(a.to, encoding="utf8") as file:
            scale = json.load(file)["scale"]
    except (OSError, KeyError):
        scale = {"base": 0, "level": 1000, "square": 0, "accuracy": 0}
    with open(a.to, "w", encoding="utf8", newline="\n") as file:
        json.dump(
            {
                "size": a.size,
                "layers": a.layers,
                "inputs": INPUTS,
                "plies": a.plies,
                "scale": scale,
                "weights": rows,
            },
            file,
            indent=1,
        )
        file.write("\n")


if __name__ == "__main__":
    main()
