# Emberhold

Original 2–6 player fantasy trading board game. Three.js + PeerJS, no build step.

## Run locally
```
python3 -m http.server 8765
```
Open http://localhost:8765 → **Local Hotseat** to play on one screen.

## Play online with friends (any country, phone or laptop)
1. **Publish once (free):** on github.com create a public repo → *Add file → Upload files* → drag in `index.html`, `css/`, `js/`, `assets/` → Commit. Then *Settings → Pages → Deploy from branch `main` / root*. After a minute the game lives at `https://<user>.github.io/<repo>/`.
2. **Host** (best on a laptop, plugged in): open the link → **Host Online Realm** → **Share Invite Link**.
3. **Friends** tap the invite link, type a name, tap **Join Realm**.
4. Host taps **Begin the Age**. The host's browser runs the game, so the host keeps that tab open.

Players connect browser-to-browser (WebRTC). The free PeerJS server only introduces them. If someone drops (phone locked, switched apps, signal lost), the game reconnects them automatically. They can also reopen the link and join again with the **same name**.

**If a friend can never connect** (usually strict mobile carriers or office networks): create a free TURN relay account (e.g. metered.ca), then put its server, username and password in the `TURN` list at the top of `js/net.js` and republish.

## Rebuild 3D pieces
```
/Applications/Blender.app/Contents/MacOS/Blender -b --python blender/build_models.py
```
Writes `assets/pieces.glb`. The material `Team` is recolored per player.

## Rules summary
Costs: Road 🌲🪨 · Village 🌲🪨🌾🐑 · Castle ⚒️⚒️⚒️🌾🌾 · Decree 🌾🐑⚒️.
On a 7, anyone holding more than 7 cards discards half, then the dragon moves and the roller steals a card.
Grand Highway (longest road, 5+) and Mightiest Host (largest army, 3+ knights) are worth 2 VP each. First to 10 VP wins.
