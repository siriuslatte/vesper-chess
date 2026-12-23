# Trains the network behind the accuracy (src/accuracy.ts) on public games with
# the accuracies Chess.com published, and writes it to src/accuracy.json.
#
#   node scripts/collect-accuracy.mjs 7 games.jsonl 3000        the games
#   npx tsx scripts/score-games.ts games.jsonl scored.jsonl     their scores
#   npx tsx scripts/pack-accuracy.ts packed scored.jsonl
#   python scripts/train-accuracy.py packed [--write]
#
# It is judged on players it never saw: the games are cut into five parts by
# the account they were found through, and every part is guessed by a network
# that learned from the other four. tests/model.test.ts checks that the app
# computes the same numbers.
import argparse
import json
import os

import numpy as np
import torch
from torch import nn

INPUTS = 18


class Net(nn.Module):
    def __init__(self, size, moods):
        super().__init__()
        self.first = nn.Linear(INPUTS, size)
        self.second = nn.Linear(size, size)
        self.points = nn.Linear(size, 1 + moods)
        self.whole = nn.Linear(moods + 1, 16)
        self.last = nn.Linear(16, 1)
        nn.init.zeros_(self.last.weight)
        nn.init.zeros_(self.last.bias)

    def forward(self, moves, mask):
        v = self.points(torch.relu(self.second(torch.relu(self.first(moves)))))
        count = mask.sum(1).clamp(min=1)
        average = ((80 + 30 * v[..., 0]) * mask).sum(1) / count
        mood = (torch.tanh(v[..., 1:]) * mask[..., None]).sum(1) / count[:, None]
        about = torch.cat([mood, (average[:, None] - 80) / 20], 1)
        return average + 10 * self.last(torch.relu(self.whole(about)))[:, 0]


def main():
    a = argparse.ArgumentParser()
    a.add_argument("folder")
    a.add_argument("--to", default="src/accuracy.json")
    a.add_argument("--test", default="tests/fixtures/accuracy.json")
    a.add_argument("--write", action="store_true")
    a.add_argument("--size", type=int, default=32)
    a.add_argument("--moods", type=int, default=6)
    a.add_argument("--steps", type=int, default=2500)
    a.add_argument("--batch", type=int, default=1024)
    a.add_argument("--rate", type=float, default=5e-3)
    a.add_argument("--seeds", type=int, default=2)
    a.add_argument("--moves", type=int, default=100)
    a.add_argument("--memory", type=float, default=0.4)
    a = a.parse_args()
    torch.set_num_threads(2)
    torch.cuda.set_per_process_memory_fraction(a.memory)
    rows = np.array(json.load(open(a.folder + "/players.json")), float)
    flat = np.fromfile(a.folder + "/moves.bin", "<f4").reshape(-1, INPUTS)
    n, start = len(rows), np.concatenate([[0], np.cumsum(rows[:, 0])[:-1]])
    moves = np.zeros((n, a.moves, INPUTS), np.float32)
    mask = np.zeros((n, a.moves), np.float32)
    for i, (at, count) in enumerate(zip(start.astype(int), rows[:, 0].astype(int))):
        count = min(count, a.moves)
        moves[i, :count], mask[i, :count] = flat[at : at + count], 1
    fold, truth, nodes = rows[:, 1].astype(int), rows[:, 2], rows[:, 3]
    X, M = torch.from_numpy(moves).cuda(), torch.from_numpy(mask).cuda()
    Y = torch.from_numpy(truth.astype(np.float32)).cuda()
    # Every search size of a game teaches something, the closest one the most.
    deepest = np.zeros(int(rows[:, 4].max()) + 1)
    np.maximum.at(deepest, rows[:, 4].astype(int), nodes)
    close = nodes == deepest[rows[:, 4].astype(int)]
    weight = np.where(close, 1.0, 0.4) * np.where(rows[:, 6] == 1, 0.5, 1.0)
    W = torch.from_numpy(weight.astype(np.float32)).cuda()

    def learn(pick, seed):
        torch.manual_seed(seed)
        net = Net(a.size, a.moods).cuda()
        best = torch.optim.AdamW(net.parameters(), a.rate, weight_decay=0.05)
        plan = torch.optim.lr_scheduler.OneCycleLR(best, a.rate, total_steps=a.steps)
        index = torch.from_numpy(np.flatnonzero(pick)).cuda()
        for _ in range(a.steps):
            i = index[torch.multinomial(W[index], a.batch, replacement=True)]
            off = nn.functional.smooth_l1_loss(net(X[i], M[i]), Y[i])
            best.zero_grad(set_to_none=True)
            off.backward()
            nn.utils.clip_grad_norm_(net.parameters(), 5.0)
            best.step()
            plan.step()
        return net

    guess = np.zeros(n)
    for k in range(5):
        for seed in range(a.seeds):
            net = learn(fold != k, seed)
            with torch.no_grad():
                i = np.flatnonzero(fold == k)
                guess[i] += net(X[i], M[i]).cpu().numpy() / a.seeds
    guess = guess.clip(0, 100)
    off = guess - truth

    def tell(name, pick):
        if pick.sum() > 20:
            e = np.abs(off[pick])
            print(
                f"{name}: {pick.sum()} players, {e.mean():.2f} off,"
                f" half within {np.median(e):.2f}, nine in ten within"
                f" {np.quantile(e, 0.9):.2f}, leaning {off[pick].mean():+.2f}",
                flush=True,
            )

    for size in np.unique(nodes):
        tell(f"{int(size):>8} positions a move", nodes == size)
    np.save(a.folder + "/guess.npy", guess)
    if a.write:
        write(learn(fold >= 0, 0), a, (X, M, rows))
    os._exit(0)


def write(net, a, data):
    layers = {
        name: {
            "w": [float(f"{v:.5g}") for v in layer.weight.flatten().tolist()],
            "b": [float(f"{v:.5g}") for v in layer.bias.tolist()],
        }
        for name, layer in net.named_children()
    }
    with open(a.to, "w", encoding="utf8", newline="\n") as file:
        json.dump(layers, file, separators=(",", ":"))
        file.write("\n")
    # A few players for the test that holds the app to the same numbers.
    X, M, _ = data
    known = []
    with torch.no_grad():
        for i, moves in json.load(open(a.folder + "/sample.json")):
            value = net(X[i : i + 1], M[i : i + 1]).clamp(0, 100).item()
            known.append({"accuracy": round(value, 3), "moves": moves})
    with open(a.test, "w", encoding="utf8", newline="\n") as file:
        json.dump(known, file, separators=(",", ":"))
        file.write("\n")
    print("saved", a.to, flush=True)


if __name__ == "__main__":
    main()
