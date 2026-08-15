





# Hinge Auto-Liker

Bot that sends likes (with comments) to Hinge profiles for you, and saves every
profile — photos and videos included — to a spreadsheet.

https://github.com/user-attachments/assets/bbbec08a-bbdf-46d3-857d-4253617ec886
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

6. Tap the **`/rec/v2`** row → **Body** → copy `playerId` → `.env` as `HINGE_PLAYER_ID`.

> 💡 Text the values to yourself, then open on the computer with the `.env` file.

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
| `bun run ai` | Smart mode — AI picks |
| `bun run manual <id>` | Like one specific profile |

**Stop anytime:** press **Ctrl + C**.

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
