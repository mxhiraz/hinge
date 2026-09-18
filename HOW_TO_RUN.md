# How to run

See **[README.md](./README.md)** for the full walkthrough (capturing credentials
with Proxyman, the AI vs non-AI runners, what lands in the spreadsheet).

## Quick start

```bash
bun install
cp .env.example .env   # then fill in your captured credentials
bun run simple         # non-AI: like everyone
bun run ai             # AI: like only approved profiles
```

## Commands

| Command | What it does |
|---------|--------------|
| `bun run simple [likes] [delay] [workers]` | Likes everyone, random comment. No AI key needed. |
| `bun run ai [likes] [delay] [workers]` | AI vets each profile, likes only good matches. Needs `GEMINI_API_KEYS`. |
| `bun run manual <subjectId> [ratingToken] [hcmRunId]` | One like, one profile. No pacing args — it's a single request. |
| `bun run profile` | Dump a profile to a text file. |
| `bun run token` | Look up a rating token for a subject id. |

## Pacing

All three positional args are optional and fall back to `.env`:

```bash
bun run simple 5000 15-20s
#            likes ^   ^ delay      ^ workers (optional, default 1)
```

- **likes** — stop after this many likes are sent.
- **delay** — how long to wait between sends. Either a **range** (`15-20s`,
  picked uniformly each time) or a **single value** (`30s`, automatically
  widened to ±15%). Bare numbers mean seconds. **A 10s minimum is enforced in
  code** — ask for `1s` and you get 10s.
- **workers** — how many sends run in parallel. Default `1`, sequential.

Effective rate is roughly `workers / delay`:

| Command | Rate | Time for 5000 |
|---------|------|---------------|
| `bun run simple 5000 15-20s` | ~3-4 likes/min | ~24 h |
| `bun run simple 5000 30-45s` | ~1.6 likes/min | ~52 h |
| `bun run simple 500 10-15s` | ~5 likes/min | ~1.7 h |

The startup banner prints the pacing and a runtime estimate before sending
anything, so you can Ctrl+C if the numbers look wrong.

**On bursts:** with more than one worker, a naive pool fires N requests at
once, sleeps, then fires N more — bursts separated by silence, which is more
obviously automated than a steady trickle. `lib/pool.ts` staggers worker starts
across one delay window so sends stay evenly spaced. Even so, prefer a longer
delay over more workers: parallelism raises requests per minute, and that's the
number that stands out.

## Comments

Simple mode sends a comment with each like, drawn from `comments.json`. The
list is shuffled and walked without repeats, reshuffling only once every
comment has been used — so the same string never lands twice in a row.

**Edit `comments.json` and make the lines your own.** They're re-read on every
run, no code change needed. The shipped defaults are shared by everyone who
clones this repo, which makes them a recognisable signature; your own phrasing
is both safer and less embarrassing.

Long runs die with your terminal. To detach:

```bash
nohup bun run simple 5000 30s 3 > run.log 2>&1 &
tail -f run.log        # watch
pkill -f simpleSendLikes   # stop
```

## Self-checks

No test framework. Two files check their own logic:

```bash
bun run lib/pool.ts   # concurrency limit + jitter window
bun run lib/cli.ts    # duration parsing + arg validation
```

## When it breaks

**`Missing required environment variable ...`** — `.env` isn't filled in.

**`Request failed 401`** — the bearer token expired. Re-capture it, and
re-capture the device/app headers in the same pass; the server cross-checks
them against each other.

**`Request failed 405`** — Hinge moved an endpoint. The `Allow` header in the
response says which method it wants now. `getAccounts` / `getAccountContent` in
`hingeApi.ts` were `GET ?ids=` until app 10.4.0 made them `POST`.

**`Request failed 412` on `/user/v3/public`** — the request is missing
`viewToken`. Both lookup endpoints require the token the feed issued alongside
the ids:

```json
{"ids": ["..."], "viewToken": "eyJhbGciOiJkaXIi..."}
```

It lives at `feeds[0].viewToken` in the `/rec/v2` response, rotates on every
feed fetch, and is scoped to that feed's recommendations — so it must be passed
from the same response the ids came from, never cached. If you see this after
the code already sends one, Hinge probably changed the contract again: export a
HAR from Proxyman (**File → Export → HAR**) and diff the real body against
`hingeApi.ts`.

**`Request failed 400`** — body shape changed. Don't guess; get a HAR.

> A HAR contains a live bearer token and other people's profile data. Don't
> commit it, and delete it when you're done.
