

https://github.com/user-attachments/assets/538e3b8e-3412-4833-9e2a-119d460f9b27


https://github.com/user-attachments/assets/6104ae6d-bb60-41d5-888e-dfce650b2ce0



# Hinge Auto-Liker

Bot that sends likes (with comments) to Hinge profiles for you, and saves every
profile — photos and videos included — to a spreadsheet.


---

## 📖 What's in this README

1. [How it works](#how-it-works) — the big picture
2. [The two modes](#the-two-modes) — pick everyone, or only the good ones
3. [Setup](#setup) — get your login + put it in one file
4. [Run it](#run-it) — the commands
5. [What you get](#what-you-get) — the spreadsheet
6. [Fixes](#fixes) — when something breaks

---

## How it works

```mermaid
flowchart LR
    A["📱 Your phone<br/>Hinge app"] --> B["🕵️ Proxyman<br/>grabs your login"]
    B --> C["📝 .env file<br/>paste login here"]
    C --> D["🤖 Bot runs"]
    D --> E["❤️ Sends likes"]
    D --> F["📄 Saves to<br/>spreadsheet"]
```

---

## The two modes

```mermaid
flowchart TD
    F["Your feed"] --> Q{Which mode?}
    Q -->|Simple| S["❤️ Like everyone<br/>random comment"]
    Q -->|Smart| A["🤖 AI checks photos"]
    A --> D{Good match?}
    D -->|yes| Y["❤️ Like + custom comment"]
    D -->|no| N["⏭️ Skip"]
```

| Mode | What it does | Needs a Google AI key? |
|------|--------------|:---:|
| **Simple** | Likes **everyone** with a random comment. Fast. | No |
| **Smart** | AI looks at each profile, likes **only good matches** with a custom comment. | Yes |

---

## Setup

Do this **once**.

```mermaid
flowchart LR
    A["1️⃣ Get your login<br/>with Proxyman"] --> B["2️⃣ Paste it into<br/>the .env file"] --> C["3️⃣ Run the bot"]
```

### 1. Get your login (Proxyman app)

[Proxyman on the App Store](https://apps.apple.com/in/app/proxyman-capture-https/id1551292695) — it reads what the Hinge app sends, so the bot can act as you.

1. Install **Proxyman** on your iPhone and open it.
2. Tap **Start**. Allow the VPN, and install + **trust** its certificate when asked
   (Settings → General → About → Certificate Trust Settings → turn it **ON**).
3. In Proxyman's search box, type **`hingeaws`**.
4. Open **Hinge** and swipe a few profiles. Rows show up in Proxyman.
5. Tap any row → **Headers**, and copy these:

| Copy this | Into `.env` as |
|-----------|----------------|
| `Authorization` | `HINGE_AUTHORIZATION` |
| `Cookie` | `HINGE_COOKIE` |
| `X-Device-Id` | `HINGE_DEVICE_ID` |
| `X-Session-Id` | `HINGE_SESSION_ID` |
| `X-Install-Id` | `HINGE_INSTALL_ID` |
| `User-Agent` | `HINGE_USER_AGENT` |
| `X-App-Version` | `HINGE_APP_VERSION` |
| `X-Build-Number` | `HINGE_BUILD_NUMBER` |
| `X-OS-Version` | `HINGE_OS_VERSION` |
| `X-Device-Model-Code` | `HINGE_DEVICE_MODEL_CODE` |
| `X-Device-Region` | `HINGE_DEVICE_REGION` |

6. Tap the **`/rec/v2`** row → **Body** → copy `playerId` → `.env` as
   `HINGE_PLAYER_ID`. (The `userId` in a `/metric/analytics/v1` body is the same
   value, and that request fires constantly, so it's easier to catch.)

> ⚠️ The bottom six aren't decoration. Hinge cross-checks the app build against
> your token — a token from build 11695 sent with build 11681 headers is
> rejected. Re-capture **all** of them together, from the same request.

> 💡 Easiest path: right-click the row → **Copy → Copy Request**, paste the whole
> block into the `.env` and match it against the map at the top of
> `.env.example`. Or hand the raw block to an AI agent — see
> [AGENTS.md](./AGENTS.md), it fills `.env` for you.

### 2. Paste into the `.env` file

Make the file (copy the template), then fill in what you copied:

```bash
cp .env.example .env
```

**Smart mode also needs** a free Google AI key from
[aistudio.google.com/apikey](https://aistudio.google.com/apikey) →
put it in `.env` as `GEMINI_API_KEYS="your_key"`.

> 🔑 The login **expires after a few hours.** If the bot stops working, grab a
> fresh `Authorization` + `Cookie` from Proxyman again.

---

## Run it

First time only:

```bash
curl -fsSL https://bun.sh/install | bash   # install the runner
cd ~/Downloads/hinge && bun install         # install the bot
```

Then:

| Command | Does |
|---------|------|
| `bun run simple` | Simple mode — like everyone |
| `bun run simple 50` | Same, but stop after 50 |
| `bun run simple 5000 30s 3` | 5000 likes, 3 at a time, ~30s apart |
| `bun run ai` | Smart mode — AI picks |
| `bun run manual <id>` | Like one specific profile |

**Stop anytime:** press **Ctrl + C**.

### Going slow on purpose

By default the bot sends **one like at a time**, waiting a random 15-20 seconds
between each. Both numbers are optional args — `bun run simple <likes> <delay>
<workers>` — falling back to `.env`.

Delay takes a **range** (`15-20s`, picked fresh each time) or a **single value**
(`30s`, widened to ±15% automatically). A fixed interval is a giveaway; a range
isn't. **A 10-second minimum is enforced in code** — asking for less gets you 10s.

| Command | Rate | 5000 likes takes |
|---------|------|------------------|
| `bun run simple 5000 15-20s` | ~3-4/min | ~24 h |
| `bun run simple 5000 30-45s` | ~1.6/min | ~52 h |
| `bun run simple 500 10-15s` | ~5/min | ~1.7 h |

Raising workers runs sends in parallel. Their start times are staggered so you
don't get bursts of N requests followed by silence — but parallelism still
raises requests per minute, so **prefer a longer delay over more workers.**

The banner prints pacing and a runtime estimate before sending anything.
Long runs die with your terminal — detach with
`nohup bun run simple 5000 15-20s > run.log 2>&1 &`.

### Comments

Each like carries a comment from [`comments.json`](./comments.json). The list is
shuffled and walked without repeating, so the same line doesn't go out twice in
a row.

**Edit that file.** It's re-read every run, no code change needed. The shipped
defaults are identical for everyone who clones this repo — which makes them a
pattern worth not sharing. Write lines that sound like you.

Nobody outside Hinge knows the real rate limit, so none of this is a guarantee
against a ban — it's just less mechanical than the alternative.

---

## What you get

Every run saves a spreadsheet (`.csv`) in this folder with, for each profile:
name, age, city, the comment sent, whether the like went through, and **every
photo and video link**. Saved as it goes, so stopping never loses progress.

---

## Fixes

| Problem | Fix |
|---------|-----|
| Bot stops / "No feeds found" | Login expired — re-copy `Authorization` + `Cookie` in Proxyman. |
| "Missing required environment variable" | `.env` is empty or missing a value. |
| "Gemini API key is required" | Add `GEMINI_API_KEYS` to `.env` (Smart mode only). |
| Nothing shows in Proxyman | Certificate not trusted — redo Setup step 2. |
| `Request failed 401` | Token expired. Re-capture **all** the headers together, not just `Authorization`. |
| `Request failed 412` | Hinge changed the API contract. See below. |

### When Hinge changes the API

This talks to Hinge's private API, which changes without notice. When it does,
the errors are unhelpful (`412 {"message":"Error"}`), so **don't guess at the
fix — capture the truth**:

1. Proxyman → **File → Export → HAR** while the app is doing the thing that
   broke.
2. Hand the `.har` to an AI agent along with [AGENTS.md](./AGENTS.md), or read it
   yourself — it contains every request body and response.
3. Diff the real request against what `hingeApi.ts` sends.

A HAR holds a live token and real profile data. Don't commit it; delete it after.

What's changed so far, all in `hingeApi.ts`:

| App version | Change |
|---|---|
| ≤ 9.119.1 | `GET /user/v3/public?ids=` and `GET /content/v2/public?ids=` |
| 10.4.0 | Both became `POST`, and both began requiring a `viewToken` in the body |

`viewToken` comes from the feed (`feeds[0].viewToken` on `/rec/v2`), rotates on
every fetch, and is scoped to that feed's recommendations — so it's passed from
the same response the ids came from rather than cached.

---

## A word of warning

This automates a real account against Hinge's private API, which their Terms of
Service do not permit. Your account can be rate-limited or banned, and no delay
setting makes that impossible — the defaults are a guess at "looks human", not a
guarantee. The bot also downloads and stores other people's photos, videos, and
profile details to a CSV on your disk; that's personal data belonging to real
people, so keep it local, don't publish it, and delete it when you're done.

Provided as-is, for learning how mobile API clients work. Run it on your own
account and nobody else's, and accept the consequences yourself.

---

## License

[MIT](./LICENSE) — do what you like with the code, no warranty. The warning
above still applies: the license covers the software, not how you use it.
