"""Складывает деревья за разные месяцы в одно."""
import glob, gzip, sys
K, N = {}, [[-1, "", 0, 0, 0, 0]]
for f in sorted(glob.glob(sys.argv[1] + "/**/*.gz", recursive=True)):
    m = {-1: -1}; r = 0
    for l in gzip.open(f, "rt"):
        q = l.rstrip("\n").split("\t"); i, p = int(q[0]), int(q[1])
        if p == -1: x = 0; r = int(q[3])
        else:
            if p not in m: continue
            k = (m[p], q[2]); x = K.get(k)
            if x is None: x = K[k] = len(N); N.append([m[p], q[2], 0, 0, 0, 0])
        m[i] = x; n = N[x]
        for z in range(4): n[2 + z] += int(q[3 + z])
    print(f, r, file=sys.stderr)
print("всего партий", N[0][2], "узлов", len(N), file=sys.stderr)
with gzip.open(sys.argv[2], "wt") as o:
    for i, n in enumerate(N):
        if n[2] >= 15: o.write("\t".join(map(str, [i] + n)) + "\n")
