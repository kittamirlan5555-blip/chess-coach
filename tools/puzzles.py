"""Отбирает из открытой базы Lichess (CC0) проверенные задачи по темам и уровням."""
import csv, json, os, random, sys
THEMES = ["rookEndgame", "pawnEndgame", "queenEndgame", "bishopEndgame", "knightEndgame", "promotion", "advancedPawn",
          "mateIn1", "mateIn2", "mateIn3", "backRankMate", "smotheredMate", "kingsideAttack", "exposedKing",
          "fork", "pin", "skewer", "discoveredAttack", "hangingPiece", "trappedPiece", "deflection", "attraction",
          "defensiveMove", "quietMove", "intermezzo", "sacrifice", "attackingF2F7", "crushing"]
OPEN = ["Caro-Kann_Defense", "Scotch_Game", "Italian_Game", "Ruy_Lopez", "Sicilian_Defense", "Pirc_Defense"]
BANDS = [(400, 800), (800, 1000), (1000, 1200), (1200, 1400), (1400, 1600), (1600, 1800), (1800, 2100)]
PER = 60
rnd = random.Random(7)
box = {t: [[0, []] for _ in BANDS] for t in THEMES + OPEN}
for r in csv.DictReader(sys.stdin):
    rating = int(r["Rating"])
    if int(r["Popularity"]) < 88 or int(r["NbPlays"]) < 800 or int(r["RatingDeviation"]) > 90:
        continue
    b = next((i for i, (a, z) in enumerate(BANDS) if a <= rating < z), None)
    if b is None:
        continue
    tags = r["Themes"].split() + [t for t in OPEN if t in (r["OpeningTags"] or "").split()]
    for t in tags:
        if t in box:  # равномерная случайная выборка
            s = box[t][b]; s[0] += 1
            row = [r["PuzzleId"], r["FEN"], r["Moves"], rating]
            if len(s[1]) < PER:
                s[1].append(row)
            else:
                k = rnd.randrange(s[0])
                if k < PER:
                    s[1][k] = row
os.makedirs("data/puzzles", exist_ok=True)
idx = {}
for t, bands in box.items():
    rows = sorted((x for _, l in bands for x in l), key=lambda x: x[3])
    idx[t] = len(rows)
    with open(f"data/puzzles/{t}.json", "w") as f:
        json.dump(rows, f, separators=(",", ":"))
json.dump(idx, open("data/puzzles/index.json", "w"))
print(idx)
