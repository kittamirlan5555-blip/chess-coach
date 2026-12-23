"""Дебютная книга под одного игрока: дерево ответов из живых партий, свой ход на каждый, ловушки только с выигрышем фигуры или матом.
python3 tools/book.py книга tree.tsv.gz stockfish выход.json"""
import collections, gzip, json, math, multiprocessing as mp, os, sys, time
import chess, chess.engine
BOOK, TREE, SF, OUT = sys.argv[1:5]; SCALE = float(os.environ.get("NODES", "1")); T0 = time.time()
BOOKS = {"ck": ("b", "e4 c6"), "scotch": ("w", "e4 e5 Nf3 Nc6 d4"), "ruy": ("w", "e4 e5 Nf3 Nc6 Bb5"), "ital": ("w", "e4 e5 Nf3 Nc6 Bc4"), "petrov": ("w", "e4 e5 Nf3 Nf6"), "phil": ("w", "e4 e5 Nf3 d6"),
         "sic": ("w", "e4 c5 c3"), "french": ("w", "e4 e6 d4 d5 exd5"), "scandi": ("w", "e4 d5 exd5"), "pirc": ("w", "e4 d6 d4"), "d4": ("b", "d4 d5")}
PREF = {"ck": """e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5 Be3 cxd4 Nxd4 Ne7|e4 c6 d4 d5 e5 Bf5 h4 h5|e4 c6 d4 d5 e5 Bf5 Bd3 Bxd3 Qxd3 e6|e4 c6 d4 d5 e5 Bf5 Nc3 e6 g4 Bg6|e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Bf4 Bg4 Qb3 Qd7|e4 c6 d4 d5 exd5 cxd5 Nf3 Nc6|e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7 h5 Bh7|e4 c6 d4 d5 Nd2 dxe4 Nxe4 Bf5|e4 c6 Nf3 d5 Nc3 Bg4 h3 Bxf3 Qxf3 e6|e4 c6 Nf3 d5 exd5 cxd5 d4 Nc6|e4 c6 Nf3 d5 e5 Bg4|e4 c6 d4 d5 exd5 cxd5 c4 Nf6 Nc3 e6 Nf3 Be7 cxd5 Nxd5 Bd3 O-O|e4 c6 d4 d5 f3 dxe4 fxe4 e5 Nf3 exd4|e4 c6 Nc3 d5 d4 dxe4|e4 c6 c4 d5|e4 c6 d3 d5|e4 c6 Bc4 d5|e4 c6 f4 d5""",
 "scotch": """e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Be3 Qf6 c3 Nge7 Bc4 Ne5 Be2 Qg6 O-O|e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nc3 Bb4 Nxc6 bxc6 Bd3 d5 exd5 cxd5 O-O|e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Qh4 Nc3 Bb4 Be2|e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nxd4 Qxd4|e4 e5 Nf3 Nc6 d4 d6 dxe5|e4 e5 Nf3 Nc6 d4 Nxd4 Nxe5""",
 "ruy": """e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3|e4 e5 Nf3 Nc6 Bb5 a6 Ba4 b5 Bb3|e4 e5 Nf3 Nc6 Bb5 a6 Ba4 d6 c3|e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Nxe4 d4 b5 Bb3 d5 dxe5|e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O b5 Bb3|e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 Re1 Nd6 Nxe5|e4 e5 Nf3 Nc6 Bb5 d6 d4|e4 e5 Nf3 Nc6 Bb5 Bc5 c3|e4 e5 Nf3 Nc6 Bb5 Nd4 Nxd4 exd4 O-O|e4 e5 Nf3 Nc6 Bb5 Nge7 O-O|e4 e5 Nf3 Nc6 Bb5 f5 d3""",
 "ital": """e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ Bd2|e4 e5 Nf3 Nc6 Bc4 Bc5 c3 d6 d4|e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5 Bb5+ c6 dxc6 bxc6 Bd3|e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7 Kxf7 Qf3+ Ke6 Nc3|e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 Bc5 Bxf7+|e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 Nxe4 Bxf7+|e4 e5 Nf3 Nc6 Bc4 d6 d4|e4 e5 Nf3 Nc6 Bc4 h6 d4|e4 e5 Nf3 Nc6 Bc4 Nd4 Nxd4|e4 e5 Nf3 Nc6 Bc4 Be7 d4""",
 "petrov": "e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5 Bd3|e4 e5 Nf3 Nf6 Nxe5 Nxe4 Qe2|e4 e5 Nf3 Nf6 Nxe5 Nc6 Nxc6 dxc6", "phil": "e4 e5 Nf3 d6 d4 exd4 Nxd4 Nf6 Nc3 Be7 Bf4 O-O Qd2|e4 e5 Nf3 d6 d4 Bg4 dxe5|e4 e5 Nf3 d6 d4 Nc6 dxe5",
 "sic": "e4 c5 c3 d5 exd5 Qxd5 d4 Nf6 Nf3 e6 Bd3 Nc6 O-O|e4 c5 c3 Nf6 e5 Nd5 d4 cxd4 Nf3 Nc6 cxd4 d6 Bc4|e4 c5 c3 Nc6 d4 cxd4 cxd4|e4 c5 c3 d6 d4|e4 c5 c3 e6 d4", "french": "e4 e6 d4 d5 exd5 exd5 Nf3 Nf6 Bd3 Bd6 O-O O-O Bg5",
 "scandi": "e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3 c6 Bc4 Bf5 Bd2|e4 d5 exd5 Qxd5 Nc3 Qd8 d4|e4 d5 exd5 Qxd5 Nc3 Qd6 d4|e4 d5 exd5 Nf6 d4", "pirc": "e4 d6 d4 Nf6 Nc3 g6 Be3 Bg7 Qd2|e4 d6 d4 e5 Nf3|e4 d6 d4 g6 Nc3",
 "d4": "d4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6 Bxc4 Bb4 O-O O-O|d4 d5 c4 c6 cxd5 cxd5|d4 d5 c4 c6 e3 Nf6|d4 d5 c4 c6 Nc3 Nf6|d4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2 e6 Ngf3 Bd6 Bg3 O-O|d4 d5 Nf3 Nf6|d4 d5 e3 Nf6|d4 d5 Nc3 Nf6"}
SIDE, ROOT = BOOKS[BOOK]; FAME = {"ck": ["e4 c6 d4 d5 f3 dxe4 fxe4 e5 dxe5"]}  # известные ловушки: показывать, даже если попадаются редко
ATT = ["e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5"]  # ловушки с атакой на короля, а не с выигрышем фигуры
ME = chess.WHITE if SIDE == "w" else chess.BLACK
VAL = {1: 1, 2: 3, 3: 3, 4: 5, 5: 9, 6: 0}
wp = lambda c: 100 / (1 + math.exp(-0.00368208 * max(-1000, min(1000, c))))
mat = lambda b: sum(VAL[p.piece_type] * (1 if p.color == ME else -1) for p in b.piece_map().values())
cp = lambda s: s.pov(ME).score(mate_score=10000)
eng = None
def E():
    global eng
    if eng is None: eng = chess.engine.SimpleEngine.popen_uci(SF); eng.configure({"Threads": 1, "Hash": 128})
    return eng
def san(b, pv, n):
    b = b.copy(stack=False); o = []
    for m in pv[:n]: o.append(b.san(m)); b.push(m)
    return o
def epd(line):
    b = chess.Board()
    for s in line.split(): b.push_san(s)
    return b.epd()
def epdm(b, s):
    b = b.copy(stack=False); b.push_san(s); return b.epd()
def settle(b, pv):  # материал в конце варианта, на тихой позиции
    b = b.copy(stack=False); s = [mat(b)]; cap = False
    for m in pv[:14]: cap = b.is_capture(m); b.push(m); s.append(mat(b))
    return min(s[-2:]) if len(s) > 1 else s[-1]
def mine(job):  # мой ход: что играть, что тоже годится, чего нельзя
    fen, pref, hum, m0 = job; b = chess.Board(fen); e = E(); tot = sum(v[0] for v in hum.values()) or 1
    R = e.analyse(b, chess.engine.Limit(nodes=int(1500000 * SCALE)), multipv=min(5, b.legal_moves.count())); ev = {r["pv"][0]: (cp(r["score"]), r["pv"]) for r in R if "pv" in r}
    need = [b.parse_san(s) for s, v in hum.items() if v[0] / tot >= .06 and v[0] >= 20] + ([b.parse_san(pref)] if pref else [])
    for m in dict.fromkeys(need):
        if m not in ev: r = e.analyse(b, chess.engine.Limit(nodes=int(500000 * SCALE)), root_moves=[m]); ev[m] = (cp(r["score"]), r["pv"])
    best = max(ev, key=lambda m: ev[m][0]); top = ev[best][0]; pick = best
    if pref and wp(top) - wp(ev[b.parse_san(pref)][0]) < 7: pick = b.parse_san(pref)
    elif top < 9000:
        lim = 1.2 if top > 150 else 3.2; C = [m for m in ev if wp(top) - wp(ev[m][0]) <= lim]
        pick = max(C, key=lambda m: math.log(hum.get(b.san(m), [0])[0] + 3) - (wp(top) - wp(ev[m][0])) * .8)
    p0 = ev[pick][0]; wrong = []
    for s, v in hum.items():
        m = b.parse_san(s)
        if m == pick or v[0] / tot < .06 or v[0] < 20 or m not in ev or wp(top) - wp(ev[m][0]) < 9: continue
        a = b.copy(stack=False); a.push(m); r = e.analyse(a, chess.engine.Limit(nodes=int(1200000 * SCALE))); c = cp(r["score"])
        if wp(top) - wp(c) < 9: continue
        z = full(a, r.get("pv", []), 7); wrong.append([s, round(100 * v[0] / tot, 1), c, san(a, z, 7), settle(a, z) - m0])
    second = max([ev[m][0] for m in ev if m != pick], default=-10000)
    return dict(m=b.san(pick), u=pick.uci(), e=p0, top=top, pv=san(b, ev[pick][1], 10), ok=[b.san(m) for m in ev if m != pick and wp(top) - wp(ev[m][0]) < 4][:4], bad=sorted(wrong, key=lambda x: -x[1])[:4], gap=round(wp(p0) - wp(second), 1), best=b.san(best))
def full(b, pv, n=11):  # движок иногда отдаёт обрывок варианта, достраиваем
    pv = list(pv); q = b.copy(stack=False)
    for m in pv: q.push(m)
    while len(pv) < n and not q.is_game_over():
        x = E().analyse(q, chess.engine.Limit(nodes=int(900000 * SCALE))).get("pv", [])[:4]
        if not x: break
        for m in x: q.push(m); pv.append(m)
    return pv
def deep(job):  # проверка ловушки глубже: чем кончается
    fen, before, u = job; b = chess.Board(fen); r = E().analyse(b, chess.engine.Limit(nodes=int(6000000 * SCALE)), root_moves=[chess.Move.from_uci(u)]); pv = full(b, r["pv"]); c = cp(r["score"])
    return dict(e=c, g=settle(b, pv) - before, pv=san(b, pv, 12), u=[m.uci() for m in pv[:12]])
def threat(fen):  # что грозит тот, кто только что походил, если пропустить ход
    b = chess.Board(fen)
    if b.is_check() or b.is_game_over(): return None
    b.push(chess.Move.null()); b = chess.Board(b.fen()); who = b.turn; r = E().analyse(b, chess.engine.Limit(nodes=int(250000 * SCALE))); pv = r.get("pv")
    if not pv: return None
    if r["score"].relative.is_mate() and r["score"].relative.mate() > 0: return [san(b, pv, 5), 99]
    g = (settle(b, pv[:5]) - mat(b)) * (1 if who == ME else -1); return [san(b, pv, 3), g] if g >= 1 and b.is_capture(pv[0]) or g >= 2 else None
def main():
    par, mv, cnt = {}, {}, {}; kids = collections.defaultdict(list)
    for l in gzip.open(TREE, "rt"):
        q = l.rstrip("\n").split("\t"); i = int(q[0]); par[i] = int(q[1]); mv[i] = q[2]; cnt[i] = tuple(map(int, q[3:7])); kids[int(q[1])].append(i)
    root = ROOT.split(); first = root[:2]; pos = collections.defaultdict(dict); b = chess.Board(); sys.setrecursionlimit(9999)
    def walk(i, d):
        k = b.epd(); P = pos[k]
        for c in kids[i]:
            if d < 2 and mv[c] != first[d]: continue
            try: m = b.parse_san(mv[c])
            except ValueError: continue
            s = b.san(m); o = P.setdefault(s, [0, 0, 0, 0])
            for z in range(4): o[z] += cnt[c][z]
            b.push(m); walk(c, d + 1); b.pop()
    walk(0, 0); print(BOOK, "позиций", len(pos), round(time.time() - T0), "c", flush=True)
    pref = {}
    for ln in PREF[BOOK].split("|"):
        q = chess.Board()
        for s in ln.split():
            m = q.parse_san(s)
            if q.turn == ME: pref.setdefault(q.epd(), q.san(m))
            q.push(m)
    B = chess.Board(); [B.push_san(s) for s in root]; N = [dict(k=[], b=B, p=-1, reach=1., ply=len(root), me=B.turn == ME)]; pool = mp.Pool(mp.cpu_count()); THR = float(os.environ.get("THR", ".004")); PLY = int(os.environ.get("PLY", "20")); front = [0]; seen = {}
    while front:
        my = [i for i in front if N[i]["me"]]; nxt = []
        for i, r in zip(my, pool.map(mine, [(N[i]["b"].fen(), pref.get(N[i]["b"].epd()), pos.get(N[i]["b"].epd(), {}), mat(N[i]["b"])) for i in my], chunksize=1)):
            n = N[i]; h = pos.get(n["b"].epd(), {}); n.update(r); q = n["b"].copy(stack=False); q.push_san(r["m"]); n["k"] = [len(N)]; t = sum(v[0] for v in h.values()); w = h.get(r["m"], [0] * 4); n["n"] = t
            if n["reach"] < THR and n["p"] >= 0 and wp(r["top"]) - wp(N[n["p"]]["e"]) < 13: N[n["p"]]["k"].remove(i); n["k"] = []; n["dead"] = 1; continue
            N.append(dict(k=[], b=q, p=i, reach=n["reach"], ply=n["ply"] + 1, me=False, m=r["m"], u=r["u"], e=r["e"], n=w[0], res=w[1:], pct=round(100 * w[0] / t, 1) if t else 0)); nxt.append(len(N) - 1)
        opp = [i for i in front if not N[i]["me"]] + nxt; front = []
        for i in opp:
            n = N[i]; h = pos.get(n["b"].epd(), {}); t = sum(v[0] for v in h.values())
            if t < 60 or n["ply"] >= PLY or n["reach"] < THR: continue
            for s, v in sorted(h.items(), key=lambda x: -x[1][0])[:14]:
                p = v[0] / t; rc = n["reach"] * p
                if v[0] < 25 or p < .025 or rc < THR and (rc < THR / 12 or p < .04) and not any(epd(l) == epdm(n["b"], s) for l in FAME.get(BOOK, [])): continue
                q = n["b"].copy(stack=False); q.push_san(s); m = n["b"].parse_san(s); n["k"].append(len(N)); N.append(dict(k=[], b=q, p=i, reach=rc, ply=n["ply"] + 1, me=True, m0=s, u0=m.uci(), pct=round(p * 100, 1), n0=v[0], res=v[1:])); front.append(len(N) - 1)
        print("уровень", len(N), "узлов", round(time.time() - T0), "c", flush=True)
    # ловушки: частый ход соперника, после которого я выигрываю минимум фигуру или ставлю мат
    C = []
    for i, n in enumerate(N):
        if n["me"] and n["p"] >= 0 and "e" in n and n["k"]:
            e0 = N[n["p"]].get("e"); n["loss"] = round(wp(n["top"]) - wp(e0), 1) if e0 is not None else 0
            if n["loss"] >= 13 and n["top"] >= 170: C.append(i)
    for i, r in zip(C, pool.map(deep, [(N[i]["b"].fen(), mat(N[N[i]["p"]]["b"]), N[i]["u"]) for i in C], chunksize=1)):
        att = any(epd(l) == N[i]["b"].epd() for l in ATT)
        if r["e"] >= 9000 or (r["g"] >= 2 and r["e"] >= 170) or att: N[i]["trap"] = dict(r, a=1) if att else r
    keep = [i for i, n in enumerate(N) if "dead" not in n]; idx = {o: j for j, o in enumerate(keep)}; N = [N[i] for i in keep]
    for n in N: n["k"] = [idx[k] for k in n["k"]]; n["p"] = idx.get(n["p"], -1)
    for n, r in zip(N, pool.map(threat, [n['b'].fen() for n in N], chunksize=4)):
        if r: n['th'] = r
    pool.close(); out = []
    for n in N:
        o = dict(k=n["k"], n=n.get("n0" if n["me"] else "n", 0), p=n["pct"] if "pct" in n else 100, r=round(n["reach"], 5))
        if n["p"] >= 0: o.update(m=n["m0"] if n["me"] else n["m"], u=n["u0"] if n["me"] else n["u"])
        if n.get("res"): w, d, l = n["res"]; s = (w + d / 2) / max(1, w + d + l) * 100; o["w"] = round(s if ME else 100 - s)
        if n["me"] and "e" in n: o.update(e=n["top"], ok=n["ok"], bad=n["bad"], gap=n["gap"], best=n["best"], pv=n["pv"][:8], l=n.get("loss", 0), t=n["n"])
        elif "e" in n: o["e"] = n["e"]
        if "trap" in n: o["trap"] = n["trap"]
        if "th" in n: o["th"] = n["th"]
        out.append(o)
    json.dump(dict(id=BOOK, side=SIDE, root=root, nodes=out), open(OUT, "w"), ensure_ascii=False, separators=(",", ":"))
    print(BOOK, "узлов", len(out), "моих ходов", sum(n["me"] for n in N), "ловушек", sum("trap" in o for o in out), round(time.time() - T0), "c")
if __name__ == "__main__": main()
