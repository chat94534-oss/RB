#!/usr/bin/env python3
"""Check topics.json before it is pushed: python check_bank.py

Errors (exit 1): repeated ids, titles or opening lines (within the bank or against posted stories), broken series
order, and plans the renderer cannot stage (unknown sets, spots, cast, poses...). Also prints the stock left.
"""
import json
import os
import re
import sys
from collections import Counter

from ledger import Ledger, load_json

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "town", "src", "engine")
CAST = set("me pip mom dad sis grandma mayor teacher baker bully cop king".split())
POWERS_A_DAY, OTHERS_A_DAY = 2, 3


def _read(name):
    with open(os.path.join(SRC, name), encoding="utf-8") as f:
        return f.read()


def vocabulary():
    """The names the renderer knows, read from its source so this check cannot go stale."""
    plan, chars, world = _read("plan.ts"), _read("chars.ts"), _read("world.ts")

    def union(src, start):
        return set(re.findall(r'"(\w+)"', re.search(re.escape(start) + r"(.*?);", src, re.S).group(1)))
    with open(os.path.join(HERE, "STORY_GUIDE.md"), encoding="utf-8") as f:
        guide = f.read()
    sets = re.findall(r"^  - `(\w+)`[^\n]*(?:\n    [^\n]*)*", guide, re.M)
    spots = [set(re.findall(r"(\w+): \[", s)) for s in re.findall(r"spots: \{(.*?)\} as", world)]
    return {"cam": union(plan, "type CamType ="), "fx": union(plan, "type Fx ="),
            "mood": union(plan, "mood?:"), "expr": union(chars, "type Expr ="), "pose": union(chars, "type Pose ="),
            "sets": set(sets) - {"at"}, "spots": set().union(*spots)}


def norm(text):
    text = re.sub(r"#\w+|\(part \d+\)", "", text.lower())
    return " ".join(re.findall(r"[a-z0-9]+", text))


def plan_errors(t, v):
    out = []
    for key in ("id", "title", "lines", "shots"):
        if not t.get(key):
            return [f"missing {key}"]

    def known(kind, value, where):
        if value is not None and value not in v[kind]:
            out.append(f"{where}: unknown {kind} {value!r}")
    if t.get("format", "rule") not in ("rule", "whatif", "science", "size", "powers"):
        out.append(f"unknown format {t['format']!r}")
    last = (-1, -1)
    for n, s in enumerate(t["shots"]):
        where, line, word = f"shot {n}", s.get("line", -1), s.get("w", 0)
        if not 0 <= line < len(t["lines"]):
            out.append(f"{where}: line {line} does not exist")
            continue
        if word >= len(t["lines"][line].split()):
            out.append(f"{where}: word {word} is past the end of line {line}")
        if (line, word) <= last:
            out.append(f"{where}: out of order")
        last = (line, word)
        known("sets", s.get("set"), where)
        known("cam", s.get("cam"), where)
        for fx in s.get("fx", []):
            known("fx", fx, where)
        known("mood", (s.get("crowd") or {}).get("mood"), where)
        known("expr", (s.get("crowd") or {}).get("expr"), where)
        for who in [s.get("on"), s.get("with"), *s.get("acts", {})]:
            if who and who not in CAST:
                out.append(f"{where}: unknown cast {who!r}")
        for act in s.get("acts", {}).values():
            known("expr", act.get("expr"), where)
            known("pose", act.get("pose"), where)
            if isinstance(act.get("at"), str):
                known("spots", act["at"], where)
    if t["shots"][0].get("line") != 0 or not t["shots"][0].get("set"):
        out.append("the first shot must start on line 0 and name a set")
    return out


def bank_errors(topics, posted, stories):
    """posted: ids already posted. stories: {id: plan} for as many posted stories as we have copies of."""
    errors, seen, parts = [], {}, {}
    for pid in posted:
        if pid in stories:
            for kind, text in (("title", stories[pid]["title"]), ("opening line", stories[pid]["lines"][0])):
                if not stories[pid].get("series"):
                    seen[kind, norm(text)] = pid
    ids = Counter(t.get("id") for t in topics)
    errors += [f"{i}: id is in the bank {n} times" for i, n in ids.items() if n > 1]
    errors += [f"{i}: already posted" for i in ids if i in posted]
    for t in topics:
        if t.get("series"):
            parts.setdefault(t["series"], []).append(t.get("part", 0))
        if not t.get("title") or not t.get("lines"):
            continue
        for kind, text in (("title", t["title"]), ("opening line", t["lines"][0])):
            if kind == "title" and t.get("series"):
                continue  # parts of a series may share a title
            other = seen.setdefault((kind, norm(text)), t["id"])
            if other != t["id"]:
                errors.append(f"{t['id']}: same {kind} as {other}")
    for name, nums in parts.items():
        first = 1 + sum(1 for p in posted if p.rsplit("-", 1)[0] == name and p.rsplit("-", 1)[1].isdigit())
        if nums != list(range(first, first + len(nums))):
            errors.append(f"series {name}: parts {nums} should run in order from {first}")
    return errors


def main():
    ledger = Ledger(HERE, branch="")
    topics, posted = ledger.topics(), ledger.posted_ids()
    stories = {p: load_json(os.path.join(HERE, "stories", f"{p}.json"), None) for p in posted}
    stories = {p: s for p, s in stories.items() if s}
    errors = bank_errors(topics, posted, stories)
    v = vocabulary()
    for t in topics:
        errors += [f"{t.get('id')}: {e}" for e in plan_errors(t, v)]
    powers = sum(1 for t in topics if t.get("format") == "powers")
    others = len(topics) - powers
    print(f"{len(topics)} unposted: {powers} powers ({powers / POWERS_A_DAY:.1f} days), "
          f"{others} others ({others / OTHERS_A_DAY:.1f} days)")
    for e in errors:
        print("ERROR", e)
    print(json.dumps({"errors": len(errors)}))
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
