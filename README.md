# Short-form story autoposter

Builds vertical animated story Shorts from a topic bank: each topic is a narration script plus a shot plan.
A three.js scene rendered with Remotion (software GL, no GPU) stages the story with a recurring blocky cast;
edge-tts narrates it with word timings for one-word captions; the music bed and sound effects are synthesized.
Videos are uploaded on a schedule from GitHub Actions.

- `make_video.py`: picks the next topic (formats rotate), narrates, mixes, renders, uploads.
- `ledger.py`: what has been posted. A story is taken out of the bank and pushed to main before it is uploaded, so
  it can never go up twice. Use the Actions "Run workflow" button to retry, not "Re-run" on an old run.
- `check_bank.py`: checks the bank for repeats and plans that cannot render. Tests: `python -m unittest discover -s tests`.
- `audio.py`: narration, original music bed, sound effects, mix.
- `town/`: the renderer (sets, cast, camera director). See `STORY_GUIDE.md` for the plan format.

## Configuration
Repository secrets (never committed): `CLIENT_SECRET_JSON`, `TOKEN_JSON` (from `youtube_authorize.py`) and
`TOWN_NAME`. Logs are redacted in CI (`REDACT_LOGS=1`) because Actions logs are public.

## Local use
    cd town && npm ci && cd ..
    python make_video.py --no-upload        # build the next topic into out/
