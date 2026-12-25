"""Turns the notes of tools/survey.txt into stretches along each road: paint, walls, hedges, barriers, poles, banks and houses."""

import re
from collections import defaultdict

# How dark the tarmac is, from 0 (old) to 1 (new). Stone setts are -1 and dirt -2.
SURFACE = {"n": 1, "g": 0.35, "p": 0, "c": 0, "s": -1, "d": -2}
WALLS = {"w": "white", "y": "plaster", "g": "granite", "c": "rock", "r": "granite"}


# From Street View: 55 to 65 m past a noted wall, five places out of five had no wall, or a low one with a fence.
REACH = 25


def read(lines):
    notes = defaultdict(list)
    for line in lines:
        if not re.match(r"r\d+ ", line):
            continue
        (road, s, top), left, right = (part.split() for part in line.split("|"))
        sides = {}
        for side, words in (("left", left), ("right", right)):
            # A letter, a number, and for houses a colour.
            sides[side] = [(m[1], float(m[2] or 0), m[3]) for m in (re.fullmatch(r"([A-Za-z])(\d*\.?\d*)([wygcr]?)", w) for w in words)]
        notes[road].append((float(s), top[0], top[1:], sides))
    return {road: sorted(n, key=lambda x: x[0]) for road, n in notes.items()}


def along(notes, length, lane):
    """What stands beside one road, its banks, and what grows there: T, b or F as in the notes. Each note holds until halfway to the next, but walls, hedges and vines end after REACH unless the next note has one too. Lanes have their walls right at the edge."""
    if not notes:
        notes = [(length / 2, "s" if lane else "g", "-", {"left": [], "right": []})]
    out = {k: [] for k in ("paint", "walls", "hedges", "barriers", "vines", "poles", "gutters", "barns")}
    banks, growth = [], []

    def add(kind, a, b, **more):
        # Carries on from the note before when nothing changed.
        for e in out[kind]:
            if e["to"] == a and {k: v for k, v in e.items() if k not in ("from", "to")} == more:
                e["to"] = b
                return
        out[kind].append({"from": a, "to": b, **more})

    ends = [0] + [round((a[0] + b[0]) / 2, 1) for a, b in zip(notes, notes[1:])] + [round(length, 1)]
    for k, ((s, top, paint, sides), a, b) in enumerate(zip(notes, ends, ends[1:])):
        add("paint", a, b, edge=0.8 if "e" in paint else 0, centre=0.7 if "m" in paint else 0, fresh=SURFACE[top])
        for side, words in sides.items():
            letters = [w[0] for w in words]
            growth += [(a, b, 1 if side == "left" else -1, letter) for letter in "TbF" if letter in letters][:1]

            def reach(same):
                """How far something seen here goes on each way."""
                next_to = [0 <= j < len(notes) and any(w[0] in same for w in notes[j][3][side]) for j in (k - 1, k + 1)]
                return a if next_to[0] else max(a, s - REACH), b if next_to[1] else min(b, s + REACH)

            for letter, size, _ in words:
                if letter in "WP":
                    add("walls", *reach("WP"), side=side, height=size or 1, role="granite" if letter == "W" else "plaster", **({"out": 0.45} if lane else {}))
                elif letter == "H":
                    add("hedges", *reach("H"), side=side, height=size or 1.5)
                elif letter == "G":
                    add("barriers", a, b, side=side)
                elif letter == "V":
                    add("vines", *reach("V"), side=side, rows=4)
                elif letter == "k":
                    add("gutters", a, b, side=side)
                elif letter in "BK" and size:
                    banks.append((a, b, 1 if side == "left" else -1, size, 1.7 if letter == "K" else 0.95))
                elif letter == "x":
                    out["barns"].append({"at": s, "side": side})
            if "p" in letters or "l" in letters:
                add("poles", a, b, side=side, lamps="l" in letters)
    return out, banks, growth


NOTES = read(open("tools/survey.txt"))

if __name__ == "__main__":
    n = read(["# legend", "r1 100 ge | W1.2 h2w p | K3 T", "r1 300 s- | W1.2 h.. | G".replace(" h..", ""), "r1 20 ge | b | x"])["r1"]
    assert [x[0] for x in n] == [20, 100, 300]
    o, banks, growth = along(n, 400, False)
    assert growth == [(0, 60, 1, "b"), (60, 200, -1, "T")]
    assert o["walls"] == [{"from": 75, "to": 325, "side": "left", "height": 1.2, "role": "granite"}]
    assert [p["fresh"] for p in o["paint"]] == [0.35, -1] and o["paint"][0]["to"] == 200
    assert banks == [(60, 200, -1, 3, 1.7)] and o["barriers"][0]["from"] == 200 and o["barns"] == [{"at": 20, "side": "right"}]
    # A wall without another at the next note ends soon.
    alone, *_ = along(read(["r1 200 g- | W2 | F", "r1 400 g- | F | F"])["r1"], 600, False)
    assert [(w["from"], w["to"]) for w in alone["walls"]] == [(175, 225)]
    print("notes", sum(map(len, NOTES.values())), "on", len(NOTES), "roads")
