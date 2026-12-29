# ♞ My Chess Analyzer

Play chess against **Stockfish**, import your games (PGN), and get a **Game Review** that checks every move — on desktop or phone, even offline.

Everything runs **on your own device**: no account, no server, no paid AI, no API keys.

---

## What it can do

| Menu | What you get |
|---|---|
| **Dashboard** | Total games, wins/losses/draws, move-quality bars, recent games, common mistakes, trend, settings. Shows empty states instead of fake numbers. |
| **Play → vs Friend (online)** | Play another person on a second phone/computer. One creates a room and gets a 6-letter code (or a share link); the other joins. Legal moves only, board flipped for Black, takeback request, draw offer, resign (with confirm), rematch with colours swapped, automatic reconnect, and the finished game is saved on **both** devices for Game Review. |
| **Play** | Play vs Stockfish (difficulty 1–10), as White/Black/Random. Drag **or** tap-tap to move. Legal moves only, promotion picker, undo, restart, resign. Checkmate/stalemate/draw detection. Finished games are saved automatically. |
| **Game Review** | Import PGN (paste or `.pgn` file, many games per file), navigate moves (buttons or ← → keys), run a full review, evaluation bar, evaluation graph (click to jump), per-move card (played vs best, eval before/after, loss, best continuation), game summary, live MultiPV engine lines, export original PGN or PGN with analysis. |
| **Analysis board** | Paste any FEN, move pieces for both sides, choose depth and number of lines (MultiPV 1–5). Link: Review → "Analysis board (FEN)". |
| **My Progress** | Results donut, move-quality chart, accuracy per game, errors per game. |
| **Chess Coach** | Key moments of a reviewed game with a mini-board (green arrow = best move), simple explanation, and a "how to improve" tip. Top lessons across all your games. |

---

## Pro Tricks (menu "Tricks")

59 named tricks in 4 groups: **27 opening traps** (Fool's Mate, Scholar's Mate, Légal, Blackburne Shilling, Elephant, Lasker, Noah's Ark, Siberian, Kieninger, Halosar, Stafford, Englund, Tarrasch, Magnus Smith, Fried Liver, …), **10 tactics** (fork, pin, skewer, discovered/double check, trapped piece, underpromotion, …), **17 checkmate patterns** (smothered, Philidor's Legacy, Anastasia, Arabian, Boden, Epaulette, Opera, Damiano, Lolli, Morphy, Greco, Blind Swine, ladder, …) and **5 endgame techniques** (rule of the square, opposition, breakthrough, Lucena, Philidor).

Each trick has: what it is, how to play it (steps), a step-through with a comment on key moves, and **Try it yourself**: you play the trick's moves, the opponent answers automatically; wrong moves are rejected, with Hint and Show me. Completing 10 earns the 🎩 sticker.

**Every line is verified** by `npm run test:tricks`: all moves legal (chess.js), the promised result really happens (mate / material / promotion / draw), and Stockfish (depth 16) confirms each key move is best, within 0.8 pawns of best, or still clearly winning. While building, this check rejected two weak entries (one removed, one rebuilt). Trick data: `src/lib/tricks.ts`.

## Rankings (menu "Rankings")

Live top players: **Lichess top 100** (`/api/player/top/100/{blitz|bullet|rapid|classical}`) and **Chess.com top 50** (`/pub/leaderboards`), refreshed every 2 minutes while open. Tap a player for name, title, country, location, FIDE rating as written on their profile, ratings, win/draw/loss and their own bio, plus a link to the full profile.
- These are **online** ratings. The official FIDE world ranking is monthly and has no open API; the page links to ratings.fide.com.
- **No photos of players** are shown (initials avatars instead); the full profile link shows them on the original site.
- No "playing style" descriptions: there is no reliable live source for 100 players, so only real data is shown.
- Chess.com requests fall back to JSONP (documented by Chess.com) if a direct browser request is blocked.
- Tested with mocked answers in the documented format; the real sites could not be reached from the test environment.

## Kid-friendly extras

- **Pip**, the app's own pawn mascot, reacts to your moves (captures, checks, castling, promotion), cheers when you win and comforts you when you lose. Pip also shares true chess facts on the Home screen.
- **3D toy pieces** (original drawings, shaded like glossy toys). Switch to classic pieces in Play → Pieces, or Home → Settings.
- **Sticker book**: 12 stickers earned from your real games (first win, checkmate, beat level 5, promote a pawn, clean game, 80+ accuracy, …). New stickers pop up with confetti.
- **Confetti and little sounds** for wins and special moves. Mute with the 🔊 button (sidebar, or next to the Play tabs on phones). Confetti is skipped if the device asks for reduced motion.
- **Move comments while you play** (vs Stockfish and online): every move gets **Super ⭐ / Okay 👌 / Weak 👎 / Blunder 💥** plus the detailed class and a short comment. It uses the same method as Game Review (separate Stockfish worker, depth 12; Weak/Blunder double-checked at depth 16). On purpose it **never shows the best move, a continuation or what the opponent may play next** — only how good the move just played was and how the winning chances changed. Super = Great/Best/Excellent, Okay = Good, Weak = Inaccuracy/Mistake, Blunder = Blunder. Turn off in Play → Move comments.
- **Review praise**: after a review, Pip tells you your best streak of strong moves; a game with no blunders gets confetti.

## Quick start (for beginners)

You need **Node.js 20 or newer** → download from <https://nodejs.org> (pick "LTS").

**Windows:** double-click `start.bat`
**Mac / Linux:** open a terminal in this folder and run `./start.sh`

Then open **http://localhost:4173** in Chrome. That's it!

### Manual commands

```bash
npm install        # first time only (also copies the Stockfish engine into public/stockfish)
npm run dev        # development mode with hot reload → http://localhost:5173
npm run build      # production build into dist/
npm run preview    # serve the production build → http://localhost:4173
npm test           # unit tests (Vitest)
npm run test:e2e   # browser tests (needs `npm run preview` running in another terminal)
```

For `test:e2e` on your own computer, install a browser for Playwright once: `npx playwright install chromium` (or set `CHROME=/path/to/chrome`).

### Single-file version (one .html file)

```bash
npm run build:single   # → dist-single/my-chess-analyzer.html (≈10.7 MB, everything inside)
```

That one file contains the whole app **and** the Stockfish engine. You can:
- double-click it on a computer (opens in Chrome, works with no internet at all),
- copy it to a USB stick / send it to another computer,
- upload just that one file to any web host (rename it `index.html` if you like).

Differences from the normal (PWA) version: no "Install app" button and no automatic updates (a lone file cannot have a service worker). Saved games stay in the browser that opened the file; if you move the file to another folder, Chrome may treat it as a new place, so export important games as PGN first. Opening a local HTML file **on a phone** is unreliable (depends on the file manager), so for phones host the file online and open the link.

### Use it on your phone

1. Put the `dist/` folder on any **HTTPS** static host (for example GitHub Pages, Netlify, Cloudflare Pages). PWAs and offline mode need HTTPS (localhost is the only exception).
2. Open the link in **Chrome on Android** → menu ⋮ → **Install app** / **Add to Home screen**.
3. After the first visit, the app and the Stockfish engine are cached → it works offline.

To test on a phone on the same Wi-Fi without HTTPS: run `./start.sh` and open `http://<your-computer-IP>:4173`. Everything works except install/offline (those need HTTPS).

---

## How it works (simple version)

```
React UI  ──(text commands)──►  Web Worker running Stockfish 17.1 (WebAssembly)
   ▲                                     │
   │  "info depth 12 score cp 34 pv e2e4…"│
   └─────────────────────────────────────┘
chess.js  → checks every move is legal, builds positions (FEN), reads/writes PGN
IndexedDB → stores games, reviews and settings in the browser
Workbox   → service worker that caches the app for offline use
```

- **Stockfish never runs on the main page thread**, so the page never freezes (tested: under 20 ms timer lag during analysis).
- Stockfish reports scores from the *side to move*; the app converts all scores to **White's point of view** so bar and graph are consistent. Black's mistakes are measured from Black's side.

### Folder map

```
src/lib/engine.ts    Stockfish worker wrapper (UCI, queue, cancel, MultiPV, difficulty)
src/lib/uci.ts       UCI text parsing, score helpers, win-% model
src/lib/pgn.ts       PGN split / parse / build, game-over detection
src/lib/review.ts    Game Review algorithm + classification
src/lib/coach.ts     Rule-based coach explanations
src/lib/stats.ts     Dashboard / Progress statistics
src/lib/db.ts        IndexedDB storage
src/pages/*          Dashboard, Play, Review, Analyze, Progress, Coach
src/components/*     Board, EvalBar, EvalGraph, EngineLines, shared UI
scripts/copy-stockfish.mjs   copies the engine files from node_modules on install
tests/e2e.mjs        Playwright browser test (27 checks; SINGLE=1 for the single-file build)
tests/tricks-verify.mjs  Stockfish verification of all tricks (npm run test:tricks)
tests/e2e-learn.mjs  Tricks + Rankings browser test (npm run test:learn)
tests/e2e-online.mjs two-device online test (16 checks Firebase / 14 PeerJS)
tests/firebase-rules-test.mjs  security-rules checks (21)
src/firebaseConfig.ts  ← paste your Firebase config here
src/lib/firebaseLink.ts  Firebase relay connection
firebase-database.rules.json  security rules to paste into Firebase
FIREBASE_SETUP.md  step-by-step Firebase guide
src/lib/online.ts    PeerJS connection (room, reconnect, heartbeat)
src/lib/onlineGame.ts online game rules (pure, unit-tested)
src/pages/Online.tsx online lobby + game screen
vite.single.config.ts  build config for the single-file version
src/lib/engineSource*.ts  where the engine comes from (separate files vs embedded)
```

---

## Online play with a friend (how it works)

1. Both devices open the app (e.g. your GitHub Pages link) and need internet.
2. Player 1: **Play → vs Friend (online) → Create room** → a code like `F7MRZJ` appears. Tap **Share** to send the link.
3. Player 2: opens the link (code is filled in) or types the code → **Join**.
4. If a phone locks or the page reloads, open **vs Friend** again and tap **Resume**; the other device reconnects by itself.

### Two connection modes

| Mode | When | Works across networks? |
|---|---|---|
| **Firebase relay** (recommended) | `src/firebaseConfig.ts` filled in, or config pasted in the app's Connection settings | **Yes** — Wi-Fi ↔ mobile data, different houses. Uses a normal web connection to Google. |
| PeerJS direct (fallback) | No Firebase config | Usually **same Wi-Fi only**: mobile networks (CGNAT) block direct device-to-device links, and PeerJS's free relay is unreliable. |

👉 **Setup: follow [FIREBASE_SETUP.md](FIREBASE_SETUP.md)** (Indonesian, ~10–15 min, free Spark plan). Security rules: `firebase-database.rules.json`.

How the Firebase relay works: each room is `rooms/<CODE>` in your Realtime Database with `meta` (who created it), `presence` (a session id per player, removed automatically when a phone goes offline — a new id triggers an immediate re-sync), and `msgs` (append-only moves/offers as JSON strings). Players sign in anonymously (no account). Every incoming move is checked with chess.js on both phones; if they ever disagree, the room creator's copy wins.

Limits: needs internet on both phones; no chat or clocks; 2 players per room.

### Testing online play locally
- Firebase mode (no real project needed): install test tools once outside the project — `npm i --prefix /tmp/fbtools firebase-tools` and `npm i --prefix /tmp/fbserver firebase-server@1.1.0 firebase@8` — then run the Auth emulator (`firebase emulators:start --only auth --project demo-chess`, port 9099), `npm run firebase:testdb` (port 5000, loads our rules), `npm run preview`, and `TRANSPORT=firebase npm run test:online`. `npm run test:rules` checks the security rules. The test disables direct WebRTC connections in both browsers, so it proves the game works through the relay alone.
- PeerJS mode: `npm run peer:local`, `npm run preview`, `npm run test:online`.

## Updating your GitHub Pages site

Your site: <https://rahwira.github.io/my-chess-analyzer/>. After changing the code:
- **Normal (PWA) version:** `npm run build`, then replace the files in your GitHub repo/branch that Pages serves with the contents of `dist/` (keep the `stockfish/` folder), commit, push. GitHub publishes in about a minute.
- **Single-file version:** `npm run build:single`, rename `dist-single/my-chess-analyzer.html` to `index.html`, upload it in place of the old one.
- On phones that installed the app, close it fully and reopen (sometimes twice) to get the new version.

## Game Review method (documented — not Chess.com's formula)

1. Stockfish analyses **every position** with its **2 best lines** (MultiPV 2) at the chosen depth (default 12).
2. Each evaluation becomes a **win %** using the open logistic model published by Lichess:
   `win% = 50 + 50 × (2 / (1 + e^(−0.00368208 × centipawns)) − 1)`; a forced mate counts as 100% / 0%.
3. **Win-% loss** = mover's win % with the best move − mover's win % after the played move.
4. **Classification** (our own thresholds):

| Class | Rule |
|---|---|
| Best ★ | Played move = Stockfish's top move |
| Great ! | Top move **and** the 2nd-best move loses ≥ 20 win-% points (the only good move), position not already decided (5–95%) |
| Excellent | loss < 2 |
| Good | loss < 5 |
| Inaccuracy ?! | loss < 10 |
| Mistake ? | loss < 20 |
| Blunder ?? | loss ≥ 20 |

5. **Double-check:** every move first marked Mistake or Blunder is re-analysed (positions before and after) at **depth + 6**. Shallow searches can miss sacrifices — e.g. at depth 12 Stockfish-lite calls Morphy's 15.Bxd7+ in the Opera Game a blunder; the deeper check correctly clears it.
6. **Accuracy** per move uses the published Lichess formula `103.1668 × e^(−0.04354 × winLoss) − 3.1669` (0–100). Game accuracy = simple average for that side. **This is not Chess.com's private CAPS/accuracy formula; numbers will differ.**
7. **Brilliant** is **not** implemented: there is no reliable open definition.

### Chess Coach

Rule-based, no AI service. It only uses Stockfish's lines + chess.js:
- *Missed checkmate*: best line had a forced mate, played move didn't keep it.
- *Allowed checkmate*: after your move the opponent has a forced mate.
- *Left material undefended*: following your move and Stockfish's reply line, you lose ≥ 2 points of material (counted from **before** your move, so fair trades are not flagged).
- *Missed material win*: Stockfish's best line wins ≥ 2 points more than your move.
- Otherwise: a general "weaker plan" note.

---

## Known limitations

- **Engine strength:** uses *Stockfish 17.1 lite, single-threaded* (≈7 MB) so it runs on phones and on any host without special headers. It is weaker than full desktop Stockfish; very deep tactics can still be misjudged at low depth (the double-check reduces this).
- **Repetition draws:** the engine is given positions as FEN, so it does not "know" about earlier repetitions. The app itself detects threefold repetition correctly (chess.js replays history).
- **Difficulty levels** use Stockfish's built-in *Skill Level* + short thinking time. They are not calibrated to Elo ratings.
- **PGN variations** (moves in brackets `( … )`) are kept in the stored original PGN and in "Export PGN", but only the main line is shown and analysed.
- **Clock times** in PGN (`[%clk]`) are kept but not displayed. No time controls in Play.
- **Stats need your side:** wins/losses and personal statistics only count games where the app knows which side you played (automatic for games played here; choose "I played as" for imports).
- **Data lives in this browser only.** Clearing browser data deletes your games. Export important games as PGN.
- **No user accounts / cloud sync** (by design for the MVP). Online play needs your Firebase project (or, without it, the free PeerJS service, which in practice works on the same Wi-Fi only).
- **Install as app** requires HTTPS hosting (or localhost).

## Licence notes

- Stockfish is © the Stockfish developers, **GPLv3** (stockfish.js build by Nathan Rugg / Chess.com). The licence text ships in `public/stockfish/COPYING-GPLv3.txt`. If you publish this app, you must also make its source code available under GPLv3-compatible terms.
- chess.js (BSD-2), react-chessboard (MIT), Recharts (MIT), idb (ISC), Workbox (MIT).
- Not affiliated with Chess.com or Lichess. "Inspired by" Game Review; no proprietary formulas are used.
