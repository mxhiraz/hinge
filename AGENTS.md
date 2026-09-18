# Instructions for AI agents

This file tells an AI coding agent (Claude Code, Cursor, Codex, …) how to set
this repo up from a raw Proxyman capture, so the user can paste a request block
and say "set this up" without doing anything else by hand.

Same file works as `CLAUDE.md` — symlink it if your tool wants that name.

---

## What this repo is

A bot that drives the user's **own** Hinge account through Hinge's private API:
fetches the recommendation feed, sends likes with comments, logs every profile
to CSV. Credentials come from the user capturing their own app traffic with
Proxyman. Bun + TypeScript, no build step.

---

## Task: user pastes a raw Proxyman request

The user will paste something like:

```
POST /metric/analytics/v1 HTTP/1.1
Host: prod-api.hingeaws.net
User-Agent: Hinge/11695 CFNetwork/3860.600.12 Darwin/25.5.0
X-Session-Id: 00000000-0000-0000-0000-000000000000
Cookie: __cf_bm=<opaque cloudflare string>
X-Device-Id: 00000000-0000-0000-0000-000000000000
X-OS-Version: 26.5
X-Build-Number: 11695
X-App-Version: 10.4.0
Authorization: Bearer <opaque token>
X-Device-Region: US
X-Device-Model-Code: iPhone17,1
X-Install-Id: 00000000-0000-0000-0000-000000000000

{ "events": [ { "userId": "0000000000000000000", ... } ] }
```

Write `.env` (create it if absent) with this mapping:

| Source in the capture | `.env` variable |
|---|---|
| `Authorization` header, **including** `Bearer ` | `HINGE_AUTHORIZATION` |
| `Cookie` header, whole string | `HINGE_COOKIE` |
| `X-Device-Id` | `HINGE_DEVICE_ID` |
| `X-Session-Id` | `HINGE_SESSION_ID` |
| `X-Install-Id` | `HINGE_INSTALL_ID` |
| `User-Agent` | `HINGE_USER_AGENT` |
| `X-App-Version` | `HINGE_APP_VERSION` |
| `X-Build-Number` | `HINGE_BUILD_NUMBER` |
| `X-OS-Version` | `HINGE_OS_VERSION` |
| `X-Device-Model-Code` | `HINGE_DEVICE_MODEL_CODE` |
| `X-Device-Region` | `HINGE_DEVICE_REGION` |
| body `userId` (or `playerId` in a `/rec/v2` body) | `HINGE_PLAYER_ID` |

Then tell the user the run command. That's the whole task.

### Rules

1. **Secrets go in `.env`, never in a tracked file.** `.env` is git-ignored;
   `config.ts` is not. Never hardcode a token, cookie, or device id into
   `config.ts` or any `.ts` file, even as a "fallback" — this repo has a public
   GitHub remote and that leaks the user's session. If you find credentials in
   tracked source, move them to `.env` and replace them with `requireEnv(...)`.
2. **Take all the device headers, not just the auth pair.** Hinge cross-checks
   the app build against the token. A fresh token with stale `X-App-Version` /
   `X-Build-Number` / `User-Agent` gets rejected. They come as a set.
3. **Copy values byte-for-byte.** Keep the `Bearer ` prefix. Keep the entire
   `__cf_bm=` cookie including trailing dots. No re-wrapping, no trimming.
4. **Don't echo the secrets back** into chat or a commit message. Say which
   variables you set, not what you set them to.
5. **Don't commit `.env`,** and don't `git add -f` it.

---

## Task: user pastes a `.har` file

Strongly prefer this over guessing. Proxyman exports one with
**File → Export → HAR**, and it contains every request *and response body*.
Parse it directly — do not ask the user to find individual requests:

```js
const har = JSON.parse(fs.readFileSync(path, "utf8"));
for (const e of har.log.entries) {
  const u = new URL(e.request.url);
  console.log(e.request.method, u.pathname, e.response.status);
  console.log(e.request.postData?.text);        // the body you need
  // responses are often base64: Buffer.from(text, "base64").toString("utf8")
}
```

List the paths first, then dump `postData.text` for the endpoint that's failing
and diff it against what `hingeApi.ts` sends. This is how the `viewToken`
requirement below was found, after ~20 failed guesses at the body shape.

A `.proxymanlogv2` is a zip of Proxyman's own format — ask for HAR instead.

Remind the user afterwards: a HAR holds a live bearer token and other people's
profile data. It should not be committed, and is worth deleting.

## Task: user reports an HTTP error

| Status | Meaning | Fix |
|---|---|---|
| 401 | Token expired (happens after a few hours) | Ask for a fresh capture, rewrite `.env`. Take the device headers too. |
| 405 | Endpoint changed method | The response `Allow` header names the method it wants. Patch the call in `hingeApi.ts`. |
| 412 | A required token is missing from the body | See `viewToken` below. |
| 400 | Body shape changed | Don't brute-force shapes — ~20 attempts found nothing. Ask for a HAR. |
| 403 | Cloudflare | Usually a stale `__cf_bm` cookie; re-capture. |

### Endpoint history

- `getAccounts` / `getAccountContent` were `GET /user/v3/public?ids=` and
  `GET /content/v2/public?ids=` until app 10.4.0, which made both **POST**.
- Both then also began requiring **`viewToken`** in the body:
  `{"ids": [...], "viewToken": "eyJhbGciOiJkaXIi..."}`. Without it the server
  answers `412 {"message":"Error"}` with no hint as to why.
- The token comes from the feed: `feeds[0].viewToken` on a `/rec/v2` response.
  It **rotates on every feed fetch** and is scoped to that feed's
  recommendations, so always pass the token from the same response the ids came
  from. Never cache it across fetches.
- `/rec/v2` body also carries `filterCircleMembers: false`.
- `/rate/v2/initiate` sends `rating: "like"` (not `"note"`), a real uppercase
  UUID `ratingId`, a whole-second `created` (`2026-09-18T19:05:38Z`, no
  milliseconds), no `hcmRunId`, and omits `content.comment` entirely when there
  is no comment.

---

## Layout

```
index.ts             AI runner — Gemini vets each profile, likes the approved
simpleSendLikes.ts   Non-AI runner — likes everyone, random comment
manualSendLike.ts    One like, one profile, by subject id
hingeApi.ts          Typed client for the private API. All endpoints live here.
config.ts            Env-sourced config. NO SECRETS IN THIS FILE.
lib/cli.ts           Positional arg parsing: [likes] [delay] [workers] + delay floor
lib/pool.ts          Bounded-concurrency runner, staggered starts, jittered delay
lib/comments.ts      Shuffled no-repeat comment picker
comments.json        The comment pool — REGENERATE THIS PER USER (see above)
lib/like.ts          Builds and sends the rating body
lib/{csv,profile,normalize,logger,env,ratingToken}.ts   Helpers
```

## Conventions

- Bun, not Node. `bun run <file>.ts` directly, no build.
- No test framework. Non-trivial logic leaves an `import.meta.main` self-check
  in its own file — see `lib/pool.ts` and `lib/cli.ts`. Run them with
  `bun run lib/pool.ts`. Add to those rather than pulling in a test runner.
- `import.meta.main` needs `(import.meta as any).main` — repo types are
  `@types/node`, not `bun-types`.
- Every runner takes the same optional positional args, parsed by
  `parseRunArgs`: `[targetLikes] [delay] [workers]`. Delay accepts `30s`,
  `500ms`, `2m`, or a bare number read as seconds. CLI beats `.env`.
- Don't add dependencies for things a few lines cover.

## Task: first run for a new user — rewrite `comments.json`

**Do this unprompted, as part of setup.** `comments.json` ships with a default
list. If every person who clones this repo sends the same 50 strings, that set
becomes a signature that identifies the tool — the opposite of what it's for.

So on first setup, replace the `comments` array wholesale with fresh lines
written for *this* user:

- 40+ entries, all newly written, not reworded copies of the defaults.
- Match how they actually text. Ask for their tone (dry, warm, flirty, silly)
  or infer it from how they've been writing to you, then commit to it.
- Vary length — some two words, some a short sentence. Uniform length is itself
  a pattern.
- Keep them generic enough to fit any profile, since simple mode sends them
  without looking at the photos.
- Lowercase and imperfect punctuation reads more human than polished copy.

Keep the `_comment` key explaining the file. Don't touch `lib/comments.ts` —
only the JSON. Mention that you regenerated it, and that they can edit it any
time; it's re-read on each run.

## Pacing

Rate is roughly `workers / delay`. The default is 1 worker at 15-20s, i.e.
sequential sends, ~3-4 likes/min.

Rules when changing it:

- **Never remove the delay, the jitter, or the 10s floor** (`MIN_DELAY_FLOOR_MS`
  in `lib/cli.ts`). If a user asks for no delay, give them the floor and say so.
- **Prefer raising the delay over raising concurrency.** Concurrency > 1 means
  more requests per minute, which is what gets noticed. `lib/pool.ts` staggers
  worker starts so they don't fire in bursts — don't "simplify" that away, there
  is a self-check asserting it.
- A fixed delay is worse than a range: `15-20s` beats `17s`. A single value is
  auto-widened to ±15% for this reason.
- Nobody outside Hinge knows the real rate limit. Never tell a user a number is
  safe — the honest claim is "looks less mechanical", not "won't get banned".

## Don't

- Don't run the bot yourself to "verify" a change. It sends real likes to real
  people from the user's account. Hand them the command and let them run it.
- Don't leave scratch/probe scripts in the repo root.
- Don't touch `simple_likes_*.csv` / `hinge_analysis_*.csv` — user data.
