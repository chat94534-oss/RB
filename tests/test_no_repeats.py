"""Proves a story cannot be posted twice. Uses throwaway git repos and a fake renderer/uploader; nothing is posted.

python -m unittest discover -s tests
"""
import argparse
import datetime as dt
import json
import os
import subprocess
import sys
import tempfile
import types
import unittest
from unittest import mock

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
sys.modules.setdefault("audio", types.ModuleType("audio"))  # needs numpy and edge-tts; not used here

import check_bank  # noqa: E402
import ledger as L  # noqa: E402
import make_video as M  # noqa: E402

BANK = [{"id": f"{f}-{n}", "format": f, "title": f"{f} {n}", "lines": [f"{f} {n}"]}
        for n in range(6) for f in ("rule", "powers", "whatif", "size", "science")]


def git(cwd, *args):
    return subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@example.invalid", *args], cwd=cwd,
                          check=True, capture_output=True, text=True).stdout


class NoRepeats(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.tmp = tmp.name
        self.origin = os.path.join(self.tmp, "origin.git")
        git(self.tmp, "init", "--bare", "-b", "main", self.origin)
        seed = self.runner("seed")
        os.makedirs(os.path.join(seed, "logs"))
        L.save_json(os.path.join(seed, "topics.json"), BANK)
        L.save_json(os.path.join(seed, "state.json"), {"cycle_i": 0, "used": []})
        open(os.path.join(seed, "logs", "history.csv"), "w").close()
        git(seed, "add", "-A")
        git(seed, "commit", "-m", "seed")
        git(seed, "push", "origin", "HEAD:main")
        self.clock = dt.datetime(2026, 12, 21, 8, 0, tzinfo=M.TZ)
        self.uploads = []
        self.upload_error = None
        self.problem = None
        self.build_errors = set()
        for name, fake in (("now_et", lambda: self.clock), ("build", self.build), ("upload", self.upload),
                           ("log", lambda m: None), ("upload_problem", lambda: self.problem)):
            p = mock.patch.object(M, name, fake)
            p.start()
            self.addCleanup(p.stop)

    def runner(self, name):
        """A checkout as a GitHub runner has it."""
        path = os.path.join(self.tmp, name)
        git(self.tmp, "clone", self.origin, path)
        return path

    def build(self, plan, words=None):
        self.clock += dt.timedelta(minutes=25)
        if plan["id"] in self.build_errors:
            raise RuntimeError("broken plan")
        fd, path = tempfile.mkstemp(dir=self.tmp)
        os.close(fd)
        return path

    def upload(self, video, plan, publish_at=None, privacy="public"):
        if self.upload_error:
            raise self.upload_error
        self.uploads.append((plan["id"], publish_at))

    def fill(self, repo):
        M.fill_day(argparse.Namespace(id=None, no_upload=False, privacy="public"), L.Ledger(repo, "main"))

    def remote(self, path):
        return git(self.origin, "show", f"main:{path}")

    def ids(self):
        return [u[0] for u in self.uploads]

    def test_run_that_waited_in_the_queue(self):
        """Dec 21: the second run was checked out at the commit from before the first run posted."""
        first, stale = self.runner("a"), self.runner("b")
        self.fill(first)
        self.fill(stale)
        self.assertEqual(len(self.uploads), 5)
        self.assertEqual(len(set(self.ids())), 5)

    def test_days_never_repeat_a_story_or_a_slot(self):
        stale = self.runner("old")
        for day in range(21, 26):
            self.clock = dt.datetime(2026, 12, day, 8, 0, tzinfo=M.TZ)
            for _ in range(3):
                self.fill(stale)
        self.assertEqual(len(self.uploads), 25)
        self.assertEqual(len(set(self.ids())), 25)
        self.assertEqual(len({u[1] for u in self.uploads}), 25)
        self.assertEqual(json.loads(self.remote("state.json"))["used"], self.ids())

    def test_state_cannot_be_saved(self):
        repo = self.runner("a")
        with open(os.path.join(self.origin, "hooks", "pre-receive"), "w") as f:
            f.write("#!/bin/sh\nexit 1\n")
        os.chmod(f.name, 0o755)
        with self.assertRaises(SystemExit):
            self.fill(repo)
        self.assertEqual(self.uploads, [])

    def test_bank_changes_on_main_during_a_render(self):
        repo, other, build = self.runner("a"), self.runner("refill"), self.build

        def build_while_refilled(plan, words=None):
            git(other, "pull", "origin", "main")
            bank = L.load_json(os.path.join(other, "topics.json"), None)
            bank.append({"id": f"new-{len(bank)}-{plan['id']}", "format": "rule", "title": "x", "lines": ["x"]})
            L.save_json(os.path.join(other, "topics.json"), bank)
            git(other, "commit", "-am", "refill")
            git(other, "push", "origin", "HEAD:main")
            return build(plan)
        with mock.patch.object(M, "build", build_while_refilled):
            self.fill(repo)
        self.assertEqual(len(set(self.ids())), 5)
        bank = [t["id"] for t in json.loads(self.remote("topics.json"))]
        self.assertEqual(len(bank), len(BANK) + 5 - 5)
        self.assertFalse(set(bank) & set(self.ids()))

    def test_two_runs_at_the_same_moment(self):
        a, b = L.Ledger(self.runner("a"), "main"), L.Ledger(self.runner("b"), "main")
        a.claim("rule-0", "2026-12-21", "scheduled", slot=0)
        with self.assertRaises(L.ClaimRefused):
            b.claim("rule-0", "2026-12-21", "scheduled")
        with self.assertRaises(L.ClaimRefused):
            b.claim("rule-1", "2026-12-21", "scheduled", slot=0)

    def test_refill_puts_a_posted_story_back(self):
        repo = self.runner("a")
        self.fill(repo)
        git(repo, "pull", "origin", "main")
        L.save_json(os.path.join(repo, "topics.json"), BANK)
        git(repo, "commit", "-am", "bad refill")
        git(repo, "push", "origin", "HEAD:main")
        self.clock = dt.datetime(2026, 12, 22, 8, 0, tzinfo=M.TZ)
        self.fill(repo)
        self.assertEqual(len(set(self.ids())), 10)

    def test_refused_upload_goes_back_in_the_bank(self):
        before = json.loads(self.remote("topics.json")), json.loads(self.remote("state.json"))
        self.upload_error = M.NotUploaded("quota")
        with self.assertRaises(SystemExit):
            self.fill(self.runner("a"))
        self.assertEqual((json.loads(self.remote("topics.json")), json.loads(self.remote("state.json"))), before)
        self.assertEqual(self.remote("logs/history.csv"), "")

    def test_daily_upload_limit(self):
        """Dec 22: the channel was over its daily limit, so runs rendered for nothing and failed."""
        repo = self.runner("a")
        self.fill(repo)
        self.clock = dt.datetime(2026, 12, 22, 8, 0, tzinfo=M.TZ)
        self.problem = "HTTP 400 uploadLimitExceeded"
        with mock.patch.object(M, "build", side_effect=AssertionError("must not render")):
            self.fill(repo)  # quiet: it clears by itself
            self.clock += dt.timedelta(days=1)
            with self.assertRaises(SystemExit):
                self.fill(repo)
        self.assertEqual(len(self.uploads), 5)
        self.problem = None
        self.fill(repo)
        self.assertEqual(len(set(self.ids())), 10)

    def test_unclear_upload_is_never_retried(self):
        self.upload_error = M.MaybeUploaded("connection lost")
        self.fill(self.runner("a"))
        self.assertEqual(len(json.loads(self.remote("state.json"))["used"]), 5)

    def test_broken_plan_does_not_block_the_channel(self):
        self.build_errors = {"rule-0"}
        self.clock = dt.datetime(2026, 12, 21, 6, 0, tzinfo=M.TZ)
        self.fill(self.runner("a"))
        self.assertEqual(len(self.uploads), 5)
        self.assertNotIn("rule-0", self.ids())

    def test_nothing_goes_out_outside_the_window(self):
        repo = self.runner("a")
        for start in (dt.datetime(2026, 12, 21, 0, 10), dt.datetime(2026, 12, 22, 16, 0),
                      dt.datetime(2026, 12, 23, 20, 40), dt.datetime(2026, 12, 24, 23, 50)):
            self.clock = start.replace(tzinfo=M.TZ)
            n = len(self.uploads)
            self.fill(repo)
            for _, at in self.uploads[n:]:
                when = (dt.datetime.fromisoformat(at.replace("Z", "+00:00")).astimezone(M.TZ) if at else self.clock)
                self.assertTrue((10, 30) <= (when.hour, when.minute) <= (21, 30), when)


class Bank(unittest.TestCase):
    def test_repeats_are_reported(self):
        a, b = {"id": "a", "title": "One 🎈", "lines": ["Hi."]}, {"id": "b", "title": "one #shorts", "lines": ["Yo."]}
        self.assertEqual(check_bank.bank_errors([a, b], set(), {}), ["b: same title as a"])
        self.assertEqual(check_bank.bank_errors([a, a], set(), {}), ["a: id is in the bank 2 times"])
        self.assertEqual(check_bank.bank_errors([a], {"a"}, {}), ["a: already posted"])
        self.assertEqual(len(check_bank.bank_errors([b], {"a"}, {"a": a})), 1)

    def test_current_bank(self):
        self.assertEqual(check_bank.main(), 0)


if __name__ == "__main__":
    unittest.main()
