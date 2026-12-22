# Town story guide (for whoever refills topics.json)

Bank size (user's call, Dec 21): keep at least 70 unposted plans (two weeks at 5 a day), at least 28 of them
`powers`. A weekly refill tops it back up to 70.

Every video is one entry in `topics.json`: the narration lines plus a shot plan. The renderer
(`town/`) turns it into a 1080x1920 Short with the recurring cast, word-by-word captions,
an original music bed and sound effects. Narration is edge-tts `en-US-JennyNeural` at +55% / +30Hz
(about 300 words per minute).

The town's name is never written in this repo: write `{TOWN}` and it is filled in at render time from the
`TOWN_NAME` secret.

## Formats
Five videos a day (publishAt 11:00, 1:30, 4:00, 6:30, 9:00 PM ET). The 1:30 and 6:30 slots always take a
`powers` plan; the other three rotate rule, whatif, rule, size, rule, science.

| format | opener | shape |
|---|---|---|
| `powers` | "In {TOWN}, [power rule]." or "What if you woke up with [power]?" | superpower / fantasy story (see below): the power or rank, the narrator as underdog, a big aura reveal, twist, question |
| `rule` | "In {TOWN}, [one visual rule]." | rule, 2-3 townsfolk living with it, "except me / my mom", it goes wrong, twist, question |
| `whatif` | "What if [everyday thing] happened in {TOWN}?" | the change, 3 escalating consequences, a twist, "would you...?" |
| `science` | "What happens if [real science question]?" (true science, told with the cast) | 3-4 real facts staged as scenes, a surprising last fact, a question |
| `size` | "How big is [thing] next to [the cast]?" | 4-6 comparisons on the `stage` set (scale up), the last one huge, a question |

Script rules (from the Dec 15 analysis of top "In this town" Shorts):
- 32-38 s: about 130-155 words over 14-20 lines (the voice runs ~245 wpm with pauses). Hard cap 45 s.
  `make_video.py` logs a note when a render lands outside 32-38 s.
- The first words state the rule or the question. No intro.
- Prefer rules with a number, an age or a time ("at 13", "every Tuesday", "3 times").
- Each line gets its own shot, and long lines get two or three (a cut every 1-1.5 s).
- There is no end card: the video stops about half a second after the last word and loops straight back
  to the first line. So the last line should loop: it ends on a twist or a choice question that leads back
  into the opener (e.g. last line "...so would YOU move to {TOWN}?" before "In {TOWN}, ..." starts again,
  or the twist sets the rule off again). Never end on a plain description, and never say "like and subscribe".
- Avoid saturated rules: huss/partying, dancing on your name, "pick one power at 13", name-said-3-times.
- Title: "In {TOWN}, [Rule] [one emoji]" in title case. No "#shorts" (it is stripped at upload anyway). Never use "Roblox".
- Use the recurring cast so the channel reads as a show.
- Superpower / power-rank rules do well (user's call, Dec 2026): use the `academy` set with its neon `board`, `aura`
  colours on the cast, `power`/`fist` poses and `embers`/`sparkle` fx. Give each video one big aura reveal
  (flash + zoom on the change) and make the narrator the underdog. Example: `aura-rank` in topics.json.
- `powers` (2 a day, the user's favourite): superpowers, power ranks, elements, magic school, dragons and other
  fantasy creatures, power swaps, villain/hero origins. Same plan fields as `rule`. Lean on the VFX: auras,
  `power`/`fist` poses, `embers`/`sparkle`/`flash`, `zoom` on the reveal. Mostly `academy`, plus town sets for
  "powers loose in town" stories. Avoid the saturated "everyone picks one power at 13".
- Light romance is OK on Weirdville where it fits the story (user's call, Dec 21): crushes, blushing, asking
  someone to prom, a dance, holding hands, a love-struck rival. Keep it age-appropriate and sweet: no kissing,
  nothing suggestive, never the whole point of a video. `prom` set, `confetti`/`sparkle`, `pink` aura work well.
- Mix sets: prom/party rules go in `prom` (use `confetti`), school rules in `school`, town-wide rules outdoors.
- Dialogue reads best as `two` shots (tight, both faces 3/4 to camera); close-ups land the reactions.

## Series (multi-part stories)
Series give viewers a reason to subscribe: the same cast, one story told over 2-4 videos.
- Add `"series": "kebab-name"` and `"part": 1` (2, 3...) to each plan. Ids are `<series>-<part>`
  (e.g. `golden-key-2`). Title: "In {TOWN}, [Rule] (Part N) [emoji]". Description starts "Part N of M."
- Every part of a series uses the same `format` (normally `rule`, or `powers` for a powers series), so the parts
  land in the same kind of slot.
- `make_video.py` holds back a part until every lower part of its series has left `topics.json`, so the parts
  always post in order. Keep them next to each other in the bank so they post a slot or two apart.
  Adding the next part of a running series to the end of the bank is safe.
- Part 1 states the rule like any other video. Later parts open with a one-line recap that still states the
  rule ("In {TOWN}, my best friend found the golden key, became king, and banished me.").
- CLIFFHANGERS (user's rule, Dec 20): every part except the last MUST end on a cliffhanger. This overrides the
  loop rule above for those parts. The final line leaves the story mid-crisis with the outcome unknown:
  a threat about to land ("Then she read out her first law, and the whole town gasped."), a reveal cut off
  before it is explained ("It didn't say my name anymore."), or a danger with no way out yet ("And nobody who
  gets banished from {TOWN} has ever come back."). Ask yourself: does the viewer need the next part to find out
  what happens? If not, rewrite the ending.
  - Never end a non-final part on a resolution, a happy beat, a plain fact, a joke punchline or a
    "would you...?" question. Those belong to the last part.
  - Hold the reveal: the last line names that something is coming, not what it is. Part N+1 opens with a
    one-line recap and then pays it off within its first three lines.
  - The final shot is a reaction (`close`/`medium` on a shocked or worried face, `redalert`/`zoom`/`shake`)
    with a `"PART N+1"` sticker timed to one of the last two words (`medium` or wider so it stays in frame).
  - Description: "Part N of M." plus a teaser of the cliffhanger, never its answer.
- The last part ends on a twist plus a choice question, like a normal video.
- Series written so far: `midnight-sign` (3 parts, posted Dec 18-19), `golden-key` (3 parts).

## Plan fields
```json
{ "id": "kebab-id", "format": "rule", "title": "...", "description": "one line", "tags": ["..."],
  "keys": ["words to caption in yellow"],
  "lines": ["one narration sentence per line"],
  "shots": [ { "line": 0, "w": 0, "set": "square", "cam": "wide", "on": "me", "with": "pip",
               "acts": { "me": { "at": "l", "expr": "smug", "pose": "point", "talk": true } },
               "crowd": { "mood": "watch" }, "stickers": [ { "text": "+1", "color": "#ffd21f", "w": 3 } ],
               "fx": ["shake"], "board": "TEXT ON THE CHALKBOARD", "props": [ { "name": "cake", "at": "c" } ] } ] }
```
- A shot starts on word `w` (0-based) of narration line `line`. Shots must be in order.
- `set` carries over to later shots until it changes. Sets and their spots:
  - `square`: c l r back front hall bakery candy far_l far_r fountain (the town hall, the bakery and the candy shop)
  - `street`: c l r door road far_l far_r car
  - `school` (classroom): c board teacher desk1-desk6 l r door. `board` sets the chalkboard text.
  - `home` (living room and kitchen): c couch kitchen table door l r tv
  - `park`: c l r bench slide pond far_l far_r back
  - `shop`: c counter aisle l r door
  - `stage` (plain orange studio, for size comparisons): c l r back far_l far_r
  - `prom` (party hall: balloons, string lights, a banner; warm sunset light): c l r stage back door far_l far_r front.
    `board` sets the banner text.
  - `academy` (hero academy: neon quest board, rank crests, dark blue with cyan/purple neon): c l r board back door
    far_l far_r front. `board` sets the neon board: `"TITLE|line 2|line 3|line 4"`.
  - `at` can also be `[x, z]` in set coordinates (characters are about 5.4 units tall).
- Cast ids: `me` (the narrator, yellow shirt, messy hair), `pip` (best friend, blue cap), `mom`, `dad`, `sis`, `grandma`,
  `mayor` (top hat), `teacher`, `baker`, `bully`, `cop`, `king`.
  A character appears in a shot only if it is `on`, `with` or listed in `acts`.
- `cam`: wide, drone, medium, close, two (on + with), ots (over with's shoulder onto on), low (hero/tall),
  crane (rises from face to top: tall things), pull (close to wide), push (wide to close), top, pov.
- `acts` per character: `at`, `expr`, `pose`, `talk`, `face` ("cam", "away" or a cast id).
  These persist into later shots until changed: `scale` (1 = normal, 0.25 tiny, 3 giant), `neck` (extra neck
  length), `stack` (number of blocks on the head) + `stackColor`, `tint` (whole-body colour, null to clear),
  `prop`, `aura` (power flames around the body: red purple blue gold green white pink; `""` clears it).
  Add `"grow": true` to animate a change over the shot.
- `expr`: neutral smile smug grin suspicious proud shocked awe nervous bored wink worried angry sad cry sleepy love dizzy
- `pose`: idle wave arms_up cheer point shrug facepalm think run walk sit fall dance hug hold crossed scared shiver jump bow sneak float spin power (charging stance) fist (punch forward)
- `prop` (held): phone book cake candy ball umbrella money trophy flower gift icecream pizza cup sword wand balloon broom
  megaphone clipboard burger donut key clock heart backpack lamp shovel fish, or `sign:TEXT`.
  Set props (`props`): the same names plus `rubble` (a cracked floor), tub, tree, whale, crate.
- `crowd.mood`: walk idle watch cheer shocked laugh scared run frozen dance sleep hidden. Crowd extras can also get
  `stack` / `scale` / `neck` as [min, max] ranges, `tint`, `prop` and `expr` (for "everyone in town has...").
- `stickers`: short pop-up text (8 characters or fewer reads best), timed to word `w`.
- `fx`: shake flash zoom lava night rain snow confetti redalert slowpush freeze hearts, embers (rising sparks, for
  power scenes), sparkle (twinkles). Soft dust motes float in every other shot.
- Look (Dec 2026): rounded blocks, soft warm lighting, depth of field on the shot's subject, anime-style faces with
  blush, white sentence-case captions. `two` is a tight dialogue framing with both characters turned 3/4 to camera.

Before pushing any change to `topics.json`, run `python check_bank.py`: it fails on repeated stories (in the bank or
already posted), series parts out of order, and names the renderer does not know. Never put a posted story back.

Check a plan locally without TTS: `python make_video.py --no-upload --plan p.json --words w.json`.
