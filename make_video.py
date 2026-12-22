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
import datetime as dt
import os
import re
import shutil
import subprocess
import sys
from zoneinfo import ZoneInfo

import audio
from ledger import ClaimRefused, Ledger, load_json, save_json

for _s in (sys.stdout, sys.stderr):
    try:
        _s.reconfigure(encoding="utf-8")
    except Exception:  # noqa: BLE001
        pass

HERE = os.path.dirname(os.path.abspath(__file__))
TOWN = os.path.join(HERE, "town")
OUT_DIR = os.path.join(HERE, "out")
TZ = ZoneInfo("America/New_York")
PUBLISH_SLOTS = [(11, 0), (13, 30), (16, 0), (18, 30), (21, 0)]  # ET, inside the 10:30a-9:30p window
WINDOW = ((10, 30), (21, 30))  # never publish outside this (ET)
LEAD = dt.timedelta(minutes=45)  # narration + render + upload (renders have taken up to 33 min)
BUILD_TRIES = 3  # stories to try for one slot before giving up, so one broken plan cannot block the channel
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


class NotUploaded(Exception):
    """The upload certainly did not create a video."""


class MaybeUploaded(Exception):
    """The connection died mid-upload: the video may exist."""


def now_et():
    return dt.datetime.now(TZ)


def series_ready(t, topics):
    """A series part may post only once every earlier part of the same series has left the bank."""
    s = t.get("series")
    return not s or not any(o.get("series") == s and o.get("part", 0) < t.get("part", 0) for o in topics)


def pick_topic(topics, state, powers=False, skip=()):
    """Powers slots take the next "powers" plan; other slots follow CYCLE. Either falls back to whatever is left,
    preferring the other kind of slot's plans last. Ids in skip (already posted, or just failed) are never picked."""
    ready = [t for t in topics if t["id"] not in skip and series_ready(t, topics)]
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
        # youtube_upload.py exits 3 when it cannot tell whether YouTube kept the video
        error = MaybeUploaded if r.returncode == 3 else NotUploaded
        why = re.search(r"^REASON: (.*)", r.stdout, re.M)
        log(f"::error::Upload failed: {why.group(1) if why else 'no reason given'}")
        raise error(f"upload failed: {safe(r.stderr[-500:])}")
    m = re.search(r"youtu\.be/(\S+)", r.stdout)
    return m.group(1) if m else ""


def _at(day, hm):
    return dt.datetime(day.year, day.month, day.day, hm[0], hm[1], tzinfo=TZ)


def in_window(lead=LEAD):
    """True while a video whose build starts now still lands inside the posting window."""
    now = now_et()
    return _at(now.date(), WINDOW[0]) <= now <= _at(now.date(), WINDOW[1]) - lead


def slot_publish_time(day, idx, lead=LEAD):
    """The slot's time, or None if it has passed or is too close to build for."""
    when = _at(day, PUBLISH_SLOTS[idx])
    return when if when > now_et() + lead else None


def build_next(args, ledger, powers=False):
    """Pick and build a story, moving on to another one if a plan fails to build."""
    failed = set()
    while True:
        ledger.sync()
        topics, state = ledger.topics(), ledger.state()
        if args.id:
            topic = next((t for t in topics if t["id"] == args.id), None)
        else:
            topic = pick_topic(topics, state, powers, skip=ledger.posted_ids() | failed)
        if not topic:
            if failed:
                raise RuntimeError("no other story left to try")
            raise SystemExit("Topic bank is empty (or that id is not in it).")
        advance = not powers and topic.get("format", "rule") == CYCLE[state.get("cycle_i", 0) % len(CYCLE)]
        topic = fill(topic)
        log(f"Topic: {topic['id']} ({topic.get('format', 'rule')}) {safe(topic.get('title', ''))}")
        try:
            return topic, build(topic), advance
        except Exception as e:  # noqa: BLE001
            log(f"::warning::building {topic['id']} failed ({safe(str(e))})")
            failed.add(topic["id"])
            if args.id or len(failed) >= BUILD_TRIES:
                raise


def produce_one(args, ledger, slot=None, day=None):
    """Build one story and post it. slot/day: the slot of the day to schedule it for; without them, post now."""
    topic, video, advance = build_next(args, ledger, powers=slot in POWER_SLOTS)
    if args.no_upload:
        log(f"--no-upload: kept {video}")
        return
    # Decide when it goes out after the render, because a slow render can run past the slot.
    when = slot_publish_time(day, slot, dt.timedelta(minutes=2)) if slot is not None else None
    if when is None and not in_window(dt.timedelta(0)):
        raise RuntimeError("the build finished outside the posting window, so it was not posted")
    privacy = "scheduled" if when else args.privacy
    row_day = (day or now_et().date()).isoformat()
    claim = ledger.claim(topic["id"], row_day, privacy, slot=slot, advance_cycle=advance)
    publish_at = when.astimezone(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ") if when else None
    log(f"Uploading, scheduled for {publish_at}..." if publish_at else "Uploading, public now...")
    try:
        upload(video, topic, publish_at=publish_at, privacy=args.privacy)
    except NotUploaded:
        ledger.release(claim)
        raise
    except MaybeUploaded as e:
        log(f"::warning::{topic['id']} may or may not be on the channel ({e}). It will not be posted again.")
    else:
        log("Uploaded.")
    os.remove(video)
    log(f"Done. {len(ledger.topics())} topics left in the bank.")


def upload_problem():
    """Why YouTube would refuse an upload right now, or None. Asked before a ~25 min render; uploads nothing."""
    r = subprocess.run([sys.executable, "youtube_upload.py", "--check"], cwd=HERE, capture_output=True, text=True)
    if r.returncode == 0:
        return None
    why = re.search(r"^REASON: (.*)", r.stdout, re.M)
    return why.group(1) if why else "the check itself failed"


def fill_day(args, ledger):
    """Fill the rest of today's slots. Exits with an error only if nothing could be posted."""
    day = now_et().date()  # fixed for the whole run, which can cross midnight
    done = ledger.filled(day.isoformat())
    if done >= len(PUBLISH_SLOTS):
        log("All slots for today are already filled.")
        return
    problem = upload_problem()
    if problem:
        log(f"::warning::YouTube is not accepting uploads: {problem}. No story was used; a later run will retry.")
        # The channel's daily upload limit clears by itself, so it is only an error once a whole day was missed.
        recent = (day.isoformat(), (day - dt.timedelta(days=1)).isoformat())
        if "uploadLimitExceeded" in problem and any(ledger.filled(d) for d in recent):
            return
        raise SystemExit("Nothing was posted in this run.")
    posted = 0
    for idx in range(done, len(PUBLISH_SLOTS)):
        if now_et().date() != day:
            log("The day is over; the next run starts on the new one.")
            break
        if slot_publish_time(day, idx) is None and not in_window():
            log(f"slot {idx + 1} has passed and it is outside the posting window; skipping it.")
            continue
        try:
            produce_one(args, ledger, slot=idx, day=day)
            posted += 1
        except ClaimRefused as e:
            log(f"slot {idx + 1}: not uploaded, {e}.")
            break
        except Exception as e:  # noqa: BLE001
            log(f"::warning::slot {idx + 1} failed ({safe(str(e))}); a later run will retry.")
            if not posted:
                raise SystemExit("Nothing was posted in this run.")
            break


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
    ledger = Ledger()
    if args.fill_day:
        fill_day(args, ledger)
        return
    if not args.no_upload and not in_window():
        raise SystemExit("Refusing to post now: outside the 10:30 AM - 9:30 PM ET posting window.")
    for _ in range(max(1, args.count)):
        produce_one(args, ledger)


if __name__ == "__main__":
    main()
