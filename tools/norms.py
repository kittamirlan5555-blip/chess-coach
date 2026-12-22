"""Считает по открытым партиям Lichess (CC0, с оценками движка), как играют люди разного рейтинга.
Те же формулы, что в js/core.js, чтобы сравнение было честным."""
import io, json, math, re, sys
import chess, chess.pgn
NEED = 2500
BANDS = [(a, a + 200) for a in range(800, 2400, 200)]
wp = lambda c: 100 / (1 + math.exp(-0.00368208 * max(-1000, min(1000, c))))
VAL = {2: 3, 3: 3, 4: 5, 5: 9}
def heavy(b): return sum(v * bin(b.pieces_mask(p, True) | b.pieces_mask(p, False)).count("1") for p, v in VAL.items())
acc = {b: dict(n=0, moves=0, bl=0, open=0., mid=0., end=0., no=0, nm=0, ne=0, win=0, winpts=0., lose=0, losepts=0.) for b in BANDS}
def band(r): return next((b for b in BANDS if b[0] <= r < b[1]), None)
def ev(s): return (1000 if not s.startswith("#-") else -1000) if s[0] == "#" else float(s) * 100
hdr, seen = {}, 0
for line in io.TextIOWrapper(sys.stdin.buffer, "utf8", errors="ignore"):
    if line[0] == "[":
        k, _, v = line[1:].partition(" "); hdr[k] = v.strip()[1:-2]; continue
    if len(line) < 5: continue
    h, hdr = hdr, {}
    if "%eval" not in line or "Rapid" not in h.get("Event", ""): continue
    try: rw, rb = int(h["WhiteElo"]), int(h["BlackElo"])
    except (KeyError, ValueError): continue
    B = [band(rw), band(rb)]
    if abs(rw - rb) > 150 or not any(b and acc[b]["n"] < NEED for b in B): continue
    evs = re.findall(r"\[%eval ([^\]]+)\]", line)
    san = re.sub(r"\{[^}]*\}|\d+\.+|1-0|0-1|1/2-1/2|\*|[?!]", " ", line).split()
    if len(san) < 20 or len(evs) < len(san) - 1: continue
    b = chess.Board(); prev = 20.; D = [[0, 0, 0., 0., 0., 0, 0, 0, 0, 0] for _ in "wb"]
    try:
        for i, s in enumerate(san[:len(evs)]):
            c = i % 2; sg = 1 if c == 0 else -1; end = heavy(b) <= 16; e = ev(evs[i]); d = max(0, wp(prev * sg) - wp(e * sg)); x = D[c]
            x[0] += 1; x[1] += d >= 20; k = 2 if end else 0 if i < 20 else 1; x[2 + k] += d; x[5 + k] += 1
            for z, g in ((0, 1), (1, -1)):
                if e * g >= 300: D[z][8] = 1
                if e * g <= -300: D[z][9] = 1
            b.push_san(s); prev = e
    except ValueError: continue
    r = {"1-0": 1., "0-1": 0.}.get(h.get("Result"), .5); seen += 1
    for c in (0, 1):
        if not B[c] or acc[B[c]]["n"] >= NEED: continue
        a, x, s = acc[B[c]], D[c], r if c == 0 else 1 - r
        a["n"] += 1; a["moves"] += x[0]; a["bl"] += x[1]; a["open"] += x[2]; a["mid"] += x[3]; a["end"] += x[4]; a["no"] += x[5]; a["nm"] += x[6]; a["ne"] += x[7]
        if x[8]: a["win"] += 1; a["winpts"] += s
        if x[9]: a["lose"] += 1; a["losepts"] += s
    if all(a["n"] >= NEED for a in acc.values()) or seen > 60000: break
out = []
for (lo, hi), a in acc.items():
    if a["n"] < 300: continue
    out.append(dict(lo=lo, n=a["n"], bl=round(40 * a["bl"] / a["moves"], 2), open=round(a["open"] / a["no"], 2), mid=round(a["mid"] / max(1, a["nm"]), 2), end=round(a["end"] / max(1, a["ne"]), 2), conv=round(100 * a["winpts"] / max(1, a["win"])), save=round(100 * a["losepts"] / max(1, a["lose"]))))
json.dump(out, open("data/norms.json", "w")); print(json.dumps(out, indent=0))
