# 🔗 Battle Link Up — Join PulseVR live word-chain race

A real-time, 4-team word-chain game. The host runs the show from a laptop,
players race from their phones via a link, and a big broadcast view streams into
VRChat. 3 rounds × 6 chains, 60 seconds per chain.

## Quick start (run it locally)

```bash
cd battle-link-up
npm install
npm start
```

Then open:

- **Host screen:** http://localhost:3000/host.html — create the room, run the game
- **Player join:** http://localhost:3000/play.html?room=CODE — phone-friendly, pick a team
- **Broadcast view:** http://localhost:3000/broadcast.html?room=CODE — the big screen

Run the automated full-game test (it starts its own server if none is running):

```bash
npm test
```

## Game rules (as built)

- **Up to 4 teams, max 4 players per team** (16 players total). Teams are
  Red, Blue, Gold, Purple.
- **The chain:** the first word is shown. Teams race to guess the next word
  that links on, then the next, until the 4-word chain is complete.
  Example: **HIGH → SCHOOL → LUNCH → TIME**.
- **Race method:** all teams race on the *same* chain at the same time.
  The first correct guess locks that word in for everyone.
- **One Typer per team:** only one player per team can submit official
  guesses. The first player to tap "Become Typer" gets it. The Typer can
  release it, the host can clear it, and it frees automatically if the
  Typer disconnects or leaves — so a teammate can claim it.
- **Secret team chat:** any team member can whisper a suggested word.
  Suggestions go **only to their own team** — never to other teams, never
  to the broadcast view, and never to the host. Suggesters see
  "Your Typer is [name] — send them ideas" and get no guess box.
- **Wrong guesses are private too:** "Not it — try again" goes only to the
  guessing team, so opponents get no hints. Wrong guesses cost nothing.
  Correct guesses go public to everyone.
- **3 rounds × 6 chains = 18 chains per game**, 60 seconds per chain.
  **Strict timer:** the chain ends the moment the clock hits zero — a guess
  in the last second does NOT add time. If time runs out, the rest of the
  chain is revealed and the game moves on.
- **Scoring:** 10 points per correct word + 10 bonus to the team that types
  the final word. Round 1 is ×1, **Round 2 is double (20/20)**,
  **Round 3 is triple (30/30)**. A swept chain is worth 40 / 80 / 120.
  Scores carry across all 3 rounds — most points after Round 3 wins.
- **Host controls:** editable chain list (one chain per line, 4 words each,
  18–60 chains; the game shuffles them and uses 18, no repeats),
  Start Game / Start Chain / Next Chain / Reveal Chain / Skip Chain /
  End Game / Restart Anytime / Remove Player / Clear Typer, live leaderboard.
- **Word bank:** 64 preloaded 4-word chains. Every adjacent pair forms a real
  common compound word or phrase (HIGH SCHOOL, SCHOOL LUNCH, LUNCH TIME).

## Hosting on the internet

The game needs a public server so 16 phones can reach it. Easiest path — Render:

1. Push this folder to a GitHub repo.
2. In Render: New → Web Service → connect the repo. It reads `render.yaml` automatically.
3. You get a URL like `https://battle-link-up.onrender.com` — that's your player link.

Alternatives: Railway (`railway up`), Fly.io (`fly launch`), or any Node host.
One small Node process handles 16 players easily.

> Free tiers sleep when idle — open the host page ~10 minutes before showtime
> so the server is warm when players join.

## Broadcasting into VRChat (live)

VRChat video players play **video streams**, not web pages — so the path is:

1. Open the **broadcast view** (`/broadcast.html?room=CODE`) in a browser on the host PC.
2. Capture that browser window in **OBS** (Window Capture, 1920×1080).
3. Stream from OBS to **Twitch or YouTube** (Stream key from your channel dashboard).
4. In the VRChat world, add the Twitch/YouTube stream URL to the video player.
   (Most lounge worlds with a screen use a player that resolves Twitch/YouTube links —
   e.g. via the world's video player UI. Paste your channel URL.)

The broadcast view is designed for this: huge gold chain pills, big countdown,
round + multiplier, team scores, and chain count. It never shows team
suggestions, wrong guesses, or Typer names.

## Event runbook

1. ~10 min before — open the host page to wake the server, create the room.
2. Put the **player link** (or just the 4-letter code) in the Members Lounge / Discord.
3. Players join on phones, pick a team, claim Typer.
4. Hit **Start Game**, then **Start Chain** for each chain.
   Each chain: 60 seconds of racing → chain completes or time runs out →
   **Next Chain**. 18 chains ≈ 30–40 minutes.
5. After Round 3, Chain 6, hit **Next Chain** — final results show the winner.

## Tweaks

- Seconds per chain are set on the host's **Create Room** screen.
- To change the chains, edit `CHAINS` in `server.js`, or edit the chain list
  on the host screen before creating the room.
- Team cap (4 per team), rounds (3), and chains per round (6) are constants
  at the top of `server.js`.
