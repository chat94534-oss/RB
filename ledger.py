"""The record of what has been posted: topics.json, state.json and logs/history.csv on the main branch.

A story is claimed (taken out of the bank and pushed to main) BEFORE it is uploaded. If the claim cannot be
pushed, nothing is uploaded, so a crashed, late or overlapping run can lose a story but never post it twice.

On GitHub Actions (STATE_BRANCH set) the files live in a separate worktree that is reset to the latest main
before every read, so a run that waited in the queue never works from the bank as it was when it was triggered.
Without STATE_BRANCH (local use) the files are simply the ones next to this script.
"""
import csv
import json
import os
import subprocess
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
PUSH_TRIES = 5


class ClaimRefused(Exception):
    """The story or the slot is already taken; do not upload."""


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


class Ledger:
    def __init__(self, repo=HERE, branch=None):
        self.repo = repo
        self.branch = os.environ.get("STATE_BRANCH", "") if branch is None else branch
        self.dir = repo
        if self.branch:
            self.dir = os.path.join(tempfile.mkdtemp(prefix="ledger-"), "state")
            self._fetch()
            self._git("worktree", "add", "--detach", self.dir, "FETCH_HEAD", cwd=repo)

    # --- git
    def _git(self, *args, cwd=None):
        r = subprocess.run(["git", *args], cwd=cwd or self.dir, capture_output=True, text=True)
        if r.returncode:
            raise RuntimeError(f"git {args[0]} failed: {r.stderr.strip()[-300:]}")
        return r.stdout

    def _fetch(self):
        self._git("fetch", "--no-tags", "origin", self.branch, cwd=self.repo)

    def sync(self):
        """Drop anything unpushed and take the latest main."""
        if self.branch:
            self._fetch()
            # FETCH_HEAD is per worktree, so resolve it in the repo that fetched.
            self._git("reset", "--hard", self._git("rev-parse", "FETCH_HEAD", cwd=self.repo).strip())

    def _commit(self, message, change):
        """Apply change() to the latest files and push. A rejected push starts over from the new main, so there
        is never a merge to conflict. Raises if it could not be pushed."""
        if not self.branch:
            return change()
        for attempt in range(PUSH_TRIES):
            self.sync()
            result = change()
            self._git("add", "topics.json", "state.json", "logs/history.csv")
            self._git("-c", "user.name=autopost", "-c", "user.email=autopost@users.noreply.github.com",
                      "commit", "-m", f"{message} [skip ci]")
            try:
                head = self._git("rev-parse", "HEAD").strip()
                self._git("push", "origin", f"{head}:refs/heads/{self.branch}", cwd=self.repo)
                return result
            except RuntimeError:
                if attempt == PUSH_TRIES - 1:
                    self.sync()
                    raise

    # --- files
    def _path(self, name):
        return os.path.join(self.dir, *name.split("/"))

    def topics(self):
        return load_json(self._path("topics.json"), [])

    def state(self):
        return load_json(self._path("state.json"), {"cycle_i": 0, "used": []})

    def history(self):
        path = self._path("logs/history.csv")
        if not os.path.exists(path):
            return []
        with open(path, newline="", encoding="utf-8") as f:
            return [r for r in csv.reader(f) if len(r) >= 3]

    def _write_history(self, rows):
        path = self._path("logs/history.csv")
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", newline="", encoding="utf-8") as f:
            csv.writer(f, lineterminator="\n").writerows(rows)

    def posted_ids(self):
        return set(self.state().get("used", [])) | {r[1] for r in self.history()}

    def filled(self, day):
        return sum(1 for r in self.history() if r[0] == day and r[2] in ("public", "scheduled"))

    # --- claims
    def claim(self, topic_id, day, privacy, slot=None, advance_cycle=False):
        """Mark a story as posted. slot: 0-based slot of `day` it is for; refused if that slot is filled."""
        def change():
            if topic_id in self.posted_ids():
                raise ClaimRefused("this story was already posted")
            if slot is not None and self.filled(day) > slot:
                raise ClaimRefused("another run already filled this slot")
            topics, state = self.topics(), self.state()
            index = next((i for i, t in enumerate(topics) if t["id"] == topic_id), None)
            if index is None:
                raise ClaimRefused("this story is no longer in the bank")
            topic = topics.pop(index)
            state.setdefault("used", []).append(topic_id)
            if advance_cycle:
                state["cycle_i"] = state.get("cycle_i", 0) + 1
            row = [day, topic_id, privacy]
            save_json(self._path("topics.json"), topics)
            save_json(self._path("state.json"), state)
            self._write_history(self.history() + [row])
            return {"topic": topic, "index": index, "row": row, "advance_cycle": advance_cycle}
        return self._commit(f"state: claim {topic_id}", change)

    def release(self, claim):
        """Put a claimed story back. Only for uploads that certainly did not create a video."""
        topic_id = claim["topic"]["id"]

        def change():
            topics, state = self.topics(), self.state()
            if not any(t["id"] == topic_id for t in topics):
                topics.insert(claim["index"], claim["topic"])
            state["used"] = [u for u in state.get("used", []) if u != topic_id]
            if claim["advance_cycle"]:
                state["cycle_i"] = max(0, state.get("cycle_i", 0) - 1)
            save_json(self._path("topics.json"), topics)
            save_json(self._path("state.json"), state)
            self._write_history([r for r in self.history() if r != claim["row"]])
        self._commit(f"state: release {topic_id}", change)
