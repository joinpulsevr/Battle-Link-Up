# Battle Link Up — Deploy Checklist (GitHub web UI + Render)

Same route as Bid or Bust. No terminal needed — Karen deploys from her computer.

## 1. Put the code on GitHub (web UI)

1. Go to github.com and sign in.
2. **New repository** — name it `battle-link-up`, Public, no README/license/gitignore
   (the zip already has everything).
3. On the empty repo page, click **"uploading an existing file"**.
4. Drag in the contents of `battle-link-up.zip` — or unzip it first and drag in
   these files/folders:
   - `package.json`, `server.js`, `render.yaml`, `README.md`, `DEPLOY_CHECKLIST.md`
   - `public/` (index.html, host.html, play.html, broadcast.html, style.css, flyer.jpg)
   - `test/` (simulate.js)
   - Do **NOT** upload `node_modules/` — Render installs it for you.
5. Click **Commit changes**.

## 2. Create the Render service

1. Go to render.com and sign in.
2. **New → Web Service** → connect the `battle-link-up` repo.
3. Render reads `render.yaml` automatically:
   - Name: `battle-link-up`
   - Environment: Node, free plan
   - Build command: `npm install`
   - Start command: `npm start`
4. Click **Create Web Service**. Wait for the deploy to finish (a few minutes).

## 3. Verify it is live

1. Open `https://battle-link-up.onrender.com/health`
   - You should see: `{"ok":true,"game":"battle-link-up"}`
2. Open `https://battle-link-up.onrender.com/host.html` — the host screen loads.
3. Open `https://battle-link-up.onrender.com/play.html` — the join screen loads.
4. Open `https://battle-link-up.onrender.com/broadcast.html` — the big screen loads.

## 4. Playtest (2 phones, before showtime)

1. On the host screen, click **Create Room** — note the 4-letter code.
2. Phone 1: open the player link, join Team Red, tap **Become Typer**.
3. Phone 2: open the player link, join Team Blue, tap **Become Typer**.
4. Host: **Start Game** → **Start Chain**.
5. On Phone 1, whisper a suggestion from the secret chat — check Phone 2
   does **NOT** see it.
6. On Phone 1 (Typer), guess the next word — check it locks in on the
   broadcast view and scores update.
7. Let a chain time out once — check it reveals and moves on.

## 5. Showtime

- **Warm up the server ~10 minutes before showtime**: open the host page.
  The free plan sleeps when idle — the first load after sleep takes ~30–60s.
- Share the **player link** (`https://battle-link-up.onrender.com/play.html?room=CODE`)
  or just the 4-letter code.
- Broadcast: open `/broadcast.html?room=CODE` on the host PC → OBS Window
  Capture → stream to Twitch/YouTube → VRChat video player.

## If something goes wrong

- **Page shows Render's "Service Suspended"**: the free plan was suspended —
  check Render dashboard, or redeploy.
- **Players see "Room not found"**: check the code (4 letters), and that the
  host created the room on the same live URL.
- **Game feels stuck**: host can hit **Restart Session** anytime — same room
  code, everyone stays in, scores reset.
- **A player can't join a team**: that team is full (4 players) — pick another team.
- **No Typer on a team**: any teammate can tap **Become Typer**; the host can
  **Clear Typer** to free it.
