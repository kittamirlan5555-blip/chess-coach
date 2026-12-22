"""Ловушки из живых партий Lichess (CC0): где в дебюте чаще всего ошибаются игроки 900-1800 и как это наказать."""
import collections, io, json, math, re, sys, time
T0 = time.time()
import chess, chess.engine
FAM = {"Caro-Kann": "Каро-Канн", "Scotch Game": "Шотландская", "Italian Game": "Итальянская", "Ruy Lopez": "Испанская", "Sicilian": "Сицилианская", "French": "Французская",
       "Scandinavian": "Скандинавская", "Pirc": "Пирц", "Queen's Gambit": "Ферзевый гамбит", "Slav": "Славянская", "London": "Лондонская", "Russian Game": "Русская", "Petrov": "Русская",
       "Philidor": "Филидора", "King's Gambit": "Королевский гамбит", "Vienna": "Венская", "Four Knights": "Трёх коней", "Queen's Pawn": "Дебют ферзевой пешки", "Modern Defense": "Современная"}
wp = lambda c: 100 / (1 + math.exp(-0.00368208 * max(-1000, min(1000, c))))
ev = lambda s: (-1000 if s.startswith("#-") else 1000) if s[0] == "#" else float(s) * 100
pos = collections.defaultdict(lambda: [0, collections.Counter(), collections.Counter()])  # (дебют, позиция): всего, ходы, пути
drop = collections.defaultdict(lambda: [0, 0.])
hdr, n, cnt = {}, 0, collections.Counter()
for line in io.TextIOWrapper(sys.stdin.buffer, "utf8", errors="ignore"):
    if line[0] == "[":
        k, _, v = line[1:].partition(" "); hdr[k] = v.strip()[1:-2]; continue
    if len(line) < 5: continue
    h, hdr = hdr, {}
    if "%eval" not in line: continue
    f = next((v for k, v in FAM.items() if h.get("Opening", "").startswith(k)), None)
    if not f and "London" in h.get("Opening", ""): f = "Лондонская"
    if not f or cnt[f] >= (25000 if f in ("Каро-Канн", "Шотландская") else 9000): continue
    try:
        if not (900 <= int(h["WhiteElo"]) <= 1800 and 900 <= int(h["BlackElo"]) <= 1800): continue
    except (KeyError, ValueError): continue
    evs = re.findall(r"\[%eval ([^\]]+)\]", line)[:18]
    san = re.sub(r"\{[^}]*\}|\d+\.+|1-0|0-1|1/2-1/2|\*|[?!]", " ", line).split()[:18]
    if len(san) < 8 or len(evs) < len(san): continue
    cnt[f] += 1; n += 1; b = chess.Board(); prev = 20.
    try:
        for i, s in enumerate(san):
            key = (f, b.epd()); e = ev(evs[i]); sg = 1 if b.turn else -1; p = pos[key]; p[0] += 1; p[1][s] += 1
            if p[2] is not None and len(p[2]) < 40: p[2][" ".join(san[:i])] += 1
            d = drop[(key, s)]; d[0] += 1; d[1] += wp(prev * sg) - wp(e * sg); b.push_san(s); prev = e
    except ValueError: continue
    if n % 20000 == 0: print(n, dict(cnt), file=sys.stderr)
    if n >= 170000 or time.time() - T0 > 1500: break
print("партий", n, dict(cnt), file=sys.stderr)
cand = collections.defaultdict(list)
for (key, s), (m, t) in drop.items():
    tot = pos[key][0]
    if m >= 25 and t / m >= 15 and m / tot >= .05 and tot >= 60: cand[key[0]].append((m * (t / m), key, s, m, tot, t / m))
eng = chess.engine.SimpleEngine.popen_uci(sys.argv[1] if len(sys.argv) > 1 else "/usr/games/stockfish")
eng.configure({"Threads": 4, "Hash": 512})
out = []
def save():
    out.sort(key=lambda t: (-t["n"] * t["pct"]))
    json.dump(out, open("data/traps.json", "w"), ensure_ascii=False, separators=(",", ":"))
for f, L in sorted(cand.items(), key=lambda x: (x[0] not in ("Каро-Канн", "Шотландская"), -cnt[x[0]])):
    if time.time() - T0 > 3300: break
    save()
    L.sort(reverse=True); used = collections.Counter()
    for _, (_, epd), s, m, tot, avg in L[:70 if f in ("Каро-Канн", "Шотландская") else 30]:
        b = chess.Board(epd + " 0 1"); side = "w" if b.turn == chess.BLACK else "b"  # кто наказывает
        if used[side] >= 14: continue
        a = eng.analyse(b, chess.engine.Limit(time=.5)); before = a["score"].pov(b.turn).score(mate_score=10000); good = b.variation_san(a["pv"][:1]); goodu = [x.uci() for x in a["pv"][:5]]
        mv = b.parse_san(s); mover = b.turn; b.push(mv); z = eng.analyse(b, chess.engine.Limit(time=.9), multipv=2); one = z[0]; after = -one["score"].pov(b.turn).score(mate_score=10000)
        if wp(before) - wp(after) < 14 or after > -110: continue
        second = z[1]["score"].pov(b.turn).score(mate_score=10000) if len(z) > 1 else -9999
        gap = wp(-after) - wp(second)
        path = pos[(f, epd)][2].most_common(1)[0][0]
        used[side] += 1; pv = [x.uci() for x in one["pv"][:7]]
        out.append(dict(f=f, side=side, line=path, bad=s, badu=mv.uci(), pct=round(100 * m / tot), n=m, pv=pv, ev=-after, was=before, good=good, goodv=goodu, only=round(gap)))
eng.quit()
save()
print(len(out), collections.Counter((t["f"], t["side"]) for t in out))
