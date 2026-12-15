import json, sys, re
plan = json.load(open(sys.argv[1])); out = []; t = 0.05
for i, line in enumerate(plan["lines"]):
    for w in line.split():
        d = 0.12 + 0.032 * len(re.sub(r"[^A-Za-z0-9]", "", w)) + (0.12 if re.search(r"[.,?!]$", w) else 0)
        out.append({"w": w, "line": i, "s": round(t, 3), "e": round(t + d - 0.02, 3)}); t += d
    t += 0.12
json.dump(out, open(sys.argv[2], "w"))
print(round(t, 2), "s", len(out), "words")
