#!/usr/bin/env python3
"""Town-story Shorts: story plan -> narration -> 3D blocky render -> scheduled upload.

Each topic in topics.json is a full story plan (lines + shots, see town/src/engine/plan.ts). The renderer is
three.js inside Remotion (software GL, no GPU needed), so it runs on a stock GitHub Actions runner.

Usage:
  python make_video.py --fill-day            # build and schedule every remaining slot today
  python make_video.py --no-upload --id X    # build one video locally and keep it in out/
  python make_video.py --no-upload --plan stories/x.json --words words.json   # skip TTS (local test)
"""
import argparse
import csv
import datetime as dt
import json
import os
import re
import shutil
import subprocess
import sys
from zoneinfo import ZoneInfo

import audio

for _s in (sys.stdout, sys.stderr):
    try:
        _s.reconfigure(encoding="utf-8")
    except Exception:  # noqa: BLE001
        pass

HERE = os.path.dirname(os.path.abspath(__file__))
TOWN = os.path.join(HERE, "town")
TOPICS_FILE = os.path.join(HERE, "topics.json")
STATE_FILE = os.path.join(HERE, "state.json")
LOGS_DIR = os.path.join(HERE, "logs")
OUT_DIR = os.path.join(HERE, "out")
HISTORY_CSV = os.path.join(LOGS_DIR, "history.csv")
TZ = ZoneInfo("America/New_York")
PUBLISH_SLOTS = [(11, 0), (13, 30), (16, 0), (18, 30), (21, 0)]  # ET, inside the 10:30a-9:30p window
WINDOW = ((10, 30), (21, 30))  # never publish outside this (ET)
# Two of the five daily slots are superpower / fantasy stories (format "powers"); the rest follow CYCLE.
POWER_SLOTS = {1, 3}  # 1:30 PM and 6:30 PM ET
# format rotation for the other slots: mostly rule stories, with the other formats mixed in
CYCLE = ["rule", "whatif", "rule", "size", "rule", "science"]
FPS = 30
REDACT = os.environ.get("REDACT_LOGS", "") == "1"
# The town / channel name is not stored in the repo: it comes from the TOWN_NAME secret and replaces {TOWN}.
TOWN_NAME = os.environ.get("TOWN_NAME", "Townsville")
DEFAULT_TAGS = ["{TOWN}", "in this town", "animation", "story", "shorts"]


def fill(x):
    """Replace the {TOWN} placeholder everywhere in a plan (lines, title, description, tags, stickers)."""
    if isinstance(x, str):
        return x.replace("{TOWN}", TOWN_NAME).replace("{town}", TOWN_NAME.lower())
    if isinstance(x, list):
        return [fill(v) for v in x]
    if isinstance(x, dict):
        return {k: fill(v) for k, v in x.items()}
    return x


def safe(text):
    return "[redacted]" if REDACT else text


def log(msg):
    print(f"[{dt.datetime.now().strftime('%H:%M:%S')}] {msg}", flush=True)


def load_json(path, default):
    if not os.path.exists(path):
        return default
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def save_json(path, data):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    os.replace(tmp, path)


def series_ready(t, topics):
    """A series part may post only once every earlier part of the same series has left the bank."""
    s = t.get("series")
    return not s or not any(o.get("series") == s and o.get("part", 0) < t.get("part", 0) for o in topics)


def pick_topic(topics, state, powers=False):
    """Powers slots take the next "powers" plan; other slots follow CYCLE. Either falls back to whatever is left,
    preferring the other kind of slot's plans last."""
    ready = [t for t in topics if series_ready(t, topics)]
    is_pw = [t for t in ready if t.get("format") == "powers"]
    not_pw = [t for t in ready if t.get("format") != "powers"]
    if powers:
        return (is_pw or not_pw or [None])[0]
    want = CYCLE[state.get("cycle_i", 0) % len(CYCLE)]
    for t in not_pw:
        if t.get("format", "rule") == want:
            return t
    return (not_pw or is_pw or [None])[0]


# No end card: the video stops shortly after the last word so the Short loops straight back into the
# opening line. Keep TAIL in sync with town/src/Town.tsx.
TAIL = 0.45
TARGET_SECONDS = (32, 38)


def clean_title(title):
    """Titles go up without #shorts (YouTube files vertical videos under Shorts on its own)."""
    t = re.sub(r"\s*#shorts\b", "", title, flags=re.I)
    return re.sub(r"\s{2,}", " ", t).strip()


def render(plan, words, mix_rel, out_path):
    total = int((words[-1]["e"] + TAIL) * FPS) + 1
    props_path = os.path.join(TOWN, "public", "run", "props.json")
    save_json(props_path, {"plan": plan, "words": words, "total": total, "audio": mix_rel})
    cmd = ["npx", "remotion", "render", "src/index.ts", "Town", out_path, f"--props={props_path}",
           "--gl=swangle", f"--concurrency={os.environ.get('RENDER_CONCURRENCY', os.cpu_count() or 4)}",
           "--crf=20", f"--x264-preset={os.environ.get('X264_PRESET', 'medium')}", "--timeout=240000", "--log=error"]
    if os.environ.get("CHROME_BIN"):
        cmd.append(f"--browser-executable={os.environ['CHROME_BIN']}")
    log(f"Rendering {total} frames ({total / FPS:.1f}s)...")
    t0 = dt.datetime.now()
    subprocess.run(cmd, cwd=TOWN, check=True)
    log(f"  render took {(dt.datetime.now() - t0).seconds}s")
    return total


def build(plan, words=None):
    run_dir = os.path.join(TOWN, "public", "run")
    shutil.rmtree(run_dir, ignore_errors=True)
    os.makedirs(run_dir, exist_ok=True)
    os.makedirs(OUT_DIR, exist_ok=True)
    if words is None:
        log("Narration (edge-tts)...")
        voice, words = audio.narrate(plan["lines"], run_dir)
    else:
        voice = os.path.join(run_dir, "voice.wav")
        n = int((words[-1]["e"] + 0.2) * audio.SR)
        audio._write_wav(voice, __import__("numpy").zeros(n, dtype="float32"))
    seconds = words[-1]["e"] + TAIL + 0.05
    log(f"  {len(words)} words, {seconds:.1f}s")
    lo, hi = TARGET_SECONDS
    if seconds < lo or seconds > hi:
        log(f"  NOTE: {seconds:.1f}s is outside the {lo}-{hi}s target (see STORY_GUIDE.md)")
    if seconds > 45:
        log("  WARNING: longer than the 45s hard cap")
    seed = sum(map(ord, plan["id"]))
    audio.mix(plan, words, voice, seconds, os.path.join(run_dir, "mix.wav"), seed)
    out = os.path.join(OUT_DIR, f"{plan['id']}.mp4")
    render(plan, words, "run/mix.wav", out)
    save_json(os.path.join(OUT_DIR, f"{plan['id']}.words.json"), words)
    return out


def upload(video, plan, publish_at=None, privacy="public"):
    desc = plan.get("description") or plan["lines"][0]
    desc = desc.strip() + fill("\n\nWelcome to {TOWN}, where every town rule is a little bit wrong.\n#shorts #{town} #inthistown")
    tags = list(dict.fromkeys(fill((plan.get("tags") or []) + DEFAULT_TAGS)))
    cmd = [sys.executable, "youtube_upload.py", video, "--title", clean_title(plan["title"]), "--description", desc,
           "--tags", ",".join(tags), "--category", "1", "--privacy", privacy]
    if publish_at:
        cmd += ["--publish-at", publish_at]
    r = subprocess.run(cmd, cwd=HERE, capture_output=True, text=True)
    if r.returncode != 0:
        raise RuntimeError(f"upload failed: {safe(r.stderr[-500:])}")
    m = re.search(r"youtu\.be/(\S+)", r.stdout)
    return m.group(1) if m else ""


def append_history(topic_id, privacy):
    os.makedirs(LOGS_DIR, exist_ok=True)
    with open(HISTORY_CSV, "a", newline="", encoding="utf-8") as f:
        csv.writer(f).writerow([dt.datetime.now(TZ).date().isoformat(), topic_id, privacy])


def slots_filled_today():
    if not os.path.exists(HISTORY_CSV):
        return 0
    today = dt.datetime.now(TZ).date().isoformat()
    with open(HISTORY_CSV, newline="", encoding="utf-8") as f:
        return sum(1 for r in csv.reader(f) if len(r) >= 3 and r[0] == today and r[2] in ("public", "scheduled"))


def _at(hm):
    today = dt.datetime.now(TZ).date()
    return dt.datetime(today.year, today.month, today.day, hm[0], hm[1], tzinfo=TZ)


def in_window():
    """True while a video posted right now (after a ~25 min render) still lands inside the window."""
    now = dt.datetime.now(TZ)
    return _at(WINDOW[0]) <= now <= _at(WINDOW[1]) - dt.timedelta(minutes=30)


def slot_publish_time(idx):
    h, m = PUBLISH_SLOTS[idx]
    today = dt.datetime.now(TZ).date()
    when = dt.datetime(today.year, today.month, today.day, h, m, tzinfo=TZ)
    if when <= dt.datetime.now(TZ) + dt.timedelta(minutes=30):  # leave time for the render
        return None
    return when.astimezone(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def produce_one(args, publish_at, powers=False):
    topics = load_json(TOPICS_FILE, [])
    state = load_json(STATE_FILE, {"cycle_i": 0, "used": []})
    topic = next((t for t in topics if t["id"] == args.id), None) if args.id else pick_topic(topics, state, powers)
    if not topic:
        os.makedirs(LOGS_DIR, exist_ok=True)
        open(os.path.join(LOGS_DIR, "BANK_EMPTY.txt"), "w").write(dt.datetime.now().isoformat())
        raise SystemExit("Topic bank is empty.")
    topic = fill(topic)
    log(f"Topic: {topic['id']} ({topic.get('format', 'rule')}) {safe(topic.get('title', ''))}")
    video = build(topic)
    if args.no_upload:
        log(f"--no-upload: kept {video}")
        return
    if publish_at:
        log(f"Uploading, scheduled for {publish_at}...")
        upload(video, topic, publish_at=publish_at)
        privacy = "scheduled"
    else:
        upload(video, topic, privacy=args.privacy)
        privacy = args.privacy
    log("Uploaded.")
    topics = [t for t in load_json(TOPICS_FILE, []) if t["id"] != topic["id"]]
    save_json(TOPICS_FILE, topics)
    if not powers and topic.get("format", "rule") == CYCLE[state.get("cycle_i", 0) % len(CYCLE)]:
        state["cycle_i"] = state.get("cycle_i", 0) + 1
    state.setdefault("used", []).append(topic["id"])
    save_json(STATE_FILE, state)
    append_history(topic["id"], privacy)
    os.remove(video)
    log(f"Done. {len(topics)} topics left in the bank.")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--privacy", default="public", choices=["public", "unlisted", "private"])
    ap.add_argument("--no-upload", action="store_true")
    ap.add_argument("--id")
    ap.add_argument("--plan", help="render a plan file directly (local test)")
    ap.add_argument("--words", help="use these word timings instead of TTS (local test)")
    ap.add_argument("--fill-day", action="store_true")
    ap.add_argument("--count", type=int, default=1, help="without --fill-day: post this many now")
    args = ap.parse_args()
    if args.plan:
        plan = fill(load_json(args.plan, None))
        words = load_json(args.words, None) if args.words else None
        log(f"Built {build(plan, words)}")
        return
    if not args.fill_day:
        if not args.no_upload and not in_window():
            raise SystemExit("Refusing to post now: outside the 10:30 AM - 9:30 PM ET posting window.")
        for _ in range(max(1, args.count)):
            produce_one(args, None)
        return
    done = slots_filled_today()
    if done >= len(PUBLISH_SLOTS):
        log("All slots for today are already filled.")
        return
    for idx in range(done, len(PUBLISH_SLOTS)):
        publish_at = slot_publish_time(idx)
        if publish_at is None and not in_window():
            log(f"slot {idx + 1} has passed and it is outside the posting window; skipping it.")
            continue
        try:
            produce_one(args, publish_at, powers=idx in POWER_SLOTS)
        except SystemExit:
            raise
        except Exception as e:  # noqa: BLE001
            log(f"slot {idx + 1} failed ({safe(str(e))}); a later run will retry.")
            break


if __name__ == "__main__":
    main()
