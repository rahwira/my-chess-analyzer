# Test Report — My Chess Analyzer v1.0.0

**Date:** 13 December 2026 · **Build:** `npm run build` (Vite 7, TypeScript strict, 0 type errors)
**Browser:** Google Chrome 158 (desktop 1366×900 and mobile emulation 390×844, touch) · **Engine:** Stockfish 17.1 lite single-threaded WASM

## Summary

| Suite | Result |
|---|---|
| Unit tests (Vitest) — `npm test` | **54 / 54 passed** |
| Tricks verified by Stockfish — `npm run test:tricks` | **59 / 59** |
| Tricks + Rankings browser test — `npm run test:learn` | **12 / 12 passed** |
| Firebase online test (WebRTC disabled) — `TRANSPORT=firebase npm run test:online` | **16 / 16 passed** |
| Firebase security rules — `npm run test:rules` | **21 / 21 passed** |
| Online two-device test — `npm run test:online` | **14 / 14 passed** |
| Browser end-to-end tests (Playwright, real Chrome, real Stockfish) — `npm run test:e2e` | **27 / 27 passed** (final run; earlier 26-check runs also green) |
| Production build | Pass · PWA precache 20 files (~8.1 MB incl. 7.3 MB engine) |
| Console errors during e2e | 0 |

## Unit tests (logic)

- **UCI parsing:** info lines (cp, mate, MultiPV, lower/upper bounds), ignoring non-score lines, `bestmove` incl. `(none)`.
- **Perspective:** scores converted from side-to-move to White's view; win % symmetric (`+3` and `−3` sum to 100%).
- **PGN:** headers, SAN→UCI, FEN per move, multi-game split, illegal-move rejection, export round-trip, custom start FEN (Black to move), variations/NAGs/clock comments preserved in original text.
- **Game rules:** checkmate result, stalemate draw.
- **Classification:** every threshold; "Great" only when it's the only good move, not in decided positions, not with a single legal move.
- **Review perspective (synthetic engine data):** Scholar's mate — Black's 3…Nf6 = Blunder from **Black's** side, White's Qxf7# = Best, accuracy White > Black.
- **Coach:** material counting, "allowed mate" theme, and a regression test that a fair trade (4…Bxf3 5.Qxf3) is **not** called hanging material.
- **Stats + IndexedDB** (fake-indexeddb): W/L/D from your side only, save/list/delete games + reviews, settings defaults and save.

## End-to-end tests (real browser, real engine)

| # | Check | Result |
|---|---|---|
| 1 | Dashboard shows honest empty state | ✓ |
| 2 | All 5 menus navigate | ✓ |
| 3 | Play: click-to-move e2→e4, Stockfish replies | ✓ |
| 4 | Illegal move (Ke1–e3) rejected | ✓ |
| 5 | Drag-and-drop move | ✓ |
| 6 | Undo returns to your turn | ✓ |
| 7 | Resign → game saved → "Review game" opens it | ✓ |
| 8 | Play as Black → engine moves first | ✓ |
| 9 | Import 2 games in one paste | ✓ |
| 10 | Invalid PGN → error shown, nothing saved | ✓ |
| 11 | Real review: 3…Nf6 = Blunder, 4.Qxf7# = Best | ✓ |
| 12 | Page stays responsive during analysis (max timer lag **10–18 ms**) | ✓ |
| 13 | Cancel analysis | ✓ |
| 14 | Opera Game full review; 17.Rd8# = Best; **15.Bxd7+ not a Blunder after deep double-check** | ✓ |
| 15 | Live MultiPV lines appear, toggle off | ✓ |
| 16 | Export PGN = byte-identical to imported text; annotated export has `[%eval]` + classes | ✓ |
| 17 | Analysis board: mate-in-1 FEN → `M1`, line `Rd8#` | ✓ |
| 18 | Dashboard numbers match stored data (3 games) | ✓ |
| 19 | Progress charts + Coach render | ✓ |
| 20 | Data persists after reload (IndexedDB) | ✓ |
| 21a | Delete game with in-app confirmation (no browser pop-up) | ✓ |
| 21 | PWA manifest valid, service worker active | ✓ |
| 22 | **Offline:** network off → reload → app opens and Stockfish analyses | ✓ |
| 23 | No console errors | ✓ |
| 24 | Mobile: bottom nav, sidebar hidden, board fits 390 px, squares > 35 px, no sideways scroll | ✓ |
| 25 | Mobile: tap-to-move | ✓ |
| 26 | Mobile: review list + dashboard layout, no sideways scroll | ✓ |

Screenshots of every screen are saved in `tests/screenshots/` when the e2e test runs.

## Bugs found and fixed during testing

1. **Links with `?ply=` did nothing** when that game was already open (e.g. "See example" from Dashboard). Fixed: the review page now reacts to the link.
2. **False "blunder" on a sound sacrifice:** at depth 12 the lite engine misjudged Morphy's 15.Bxd7+ (confirmed by running Stockfish directly). Fixed by re-checking every Mistake/Blunder at depth + 6.
3. **Coach claimed "you hung material" on a fair trade** (it ignored the piece you had just captured). Fixed: material is now counted from before your move; regression test added.
4. Browser `confirm()` pop-ups are blocked in some embedded viewers → replaced with an in-app confirmation; added **Copy PGN** next to Export.
5. Toast messages covered the board on desktop → moved to the bottom-right corner and shortened.

## Tricks and Rankings menus (29 Dec 2026)

| Suite | Result |
|---|---|
| Trick verification (chess.js + Stockfish depth 16): legal, result happens, key moves confirmed | **59 / 59** |
| Tricks + Rankings browser test (list/filter/search, watch with comments, Try it incl. wrong move, hint, show me, progress; Lichess 100 rows, profile, Chess.com 50 rows with flags, no images, API-down error + retry; mobile More menu) | **12 / 12** |
| Unit tests (incl. fast trick legality/mate check) | **54 / 54** |
| Regression: main 28/28, single file 27/27, PeerJS online 14/14, Firebase online 16/16 (both builds), rules 21/21 | all passed |

Caught by the trick verifier during building: "Monticelli Trap" (Stockfish saw only +0.44 after the key move → removed) and "Pawn Fork" (wins a piece but the example position was not winning → rebuilt).
Rankings use mocked API answers in the documented formats; the real Lichess/Chess.com servers could not be reached from the test environment, so the first real check is on your device.

## Live move comments (29 Dec 2026)

Every move (yours and the opponent's, vs Stockfish and online) gets Super / Okay / Weak / Blunder + comment, computed with the same single-move function as Game Review (`reviewMove`, now shared).
- Unit tests **52/52**, incl. a "no hints" test: for all 7 classes and both sides the comment never contains the best move, the best line, the opponent's reply or the words "best move"/"next".
- Browser: Play — both moves get a badge and the card shows a verdict without hint text (**28/28** main suite, **27/27** single file). Online — Kid's 3...Nf6 shows **Blunder** on his phone and the comment contains no "Qxf7"/"g6" (**14/14** PeerJS, **16/16** Firebase).
- One run of the single-file online test had 4 timeouts; re-run alone and in a second full run: 16/16. Cause: in the test both "phones" run their own move checker on the same 2-core machine. Real phones each have their own processor; on a slow phone the verdict may simply appear a second or two later.

## Kid-friendly redesign (29 Dec 2026)

New look (blueberry + sunny yellow, Baloo 2 / Nunito fonts bundled offline), Pip mascot, sticker book, confetti, sounds, 3D-style pieces. After the redesign every suite was re-run: unit **49/49** (incl. 6 sticker tests: stickers only from real games, promotion counted only for your colour), main app **27/27**, single file **26/26**, online PeerJS **14/14**, online Firebase **16/16** (PWA and single file), rules **21/21**.
Visual check by screenshot on desktop and phone size; fixed during the check: Play header too tall on phones (board and Pip pushed off screen), checkerboard pattern behind the Home text on narrow screens, black 3D pieces blending into the blue squares (now charcoal-plum).

## Online multiplayer via Firebase relay (added 29 Dec 2026)

Problem reported: "vs Friend" only worked on the same network. Cause: direct WebRTC links fail across NAT/CGNAT (typical for Indonesian mobile data) and the free PeerJS relay is unreliable. Fix: Firebase Realtime Database relay.

| Suite | Result |
|---|---|
| Two-device game over Firebase, **WebRTC disabled in both browsers** (any direct-connection attempt fails loudly) — PWA build | **16 / 16 passed** |
| Same, single-file build | **16 / 16 passed** |
| Security rules (real Firebase JS SDK + Auth emulator + rules engine) | **21 / 21 passed** |
| Unit tests (incl. pasting the Firebase config) | **43 / 43 passed** |
| Regression: PeerJS online 14/14, main app 27/27, single file 26/26 | all passed |

Test setup: official Firebase **Auth emulator**; for the database, `firebase-server` (open-source, Realtime-Database-compatible, with the targaryen rules engine) because the official database emulator download is blocked in this test environment. The app code is identical to production; only the server address differs (`?fbdb=…&fbauth=…`).

Bugs found & fixed during this work:
1. Online page could not open in browsers where WebRTC is missing/blocked (PeerJS loaded eagerly) → PeerJS now loads only when Firebase is not configured.
2. Re-sync after a quick reconnect could be missed (Firebase may take up to ~1 min to notice a dropped phone) → presence now stores a new session id per connection; a new id always triggers re-sync.
3. Pasted config with `https://` URLs was corrupted by the comment remover → only whole-line comments are removed (unit test added).
4. Switched one-time reads to a one-time listener so the code works with every server version.

Not tested here: the real Firebase cloud and real mobile networks. Please run one game with one phone on Wi-Fi and the other on mobile data after setup.

## Online multiplayer (two devices)

Tested with two separate Chrome profiles (desktop "Dad" + phone-sized touch "Kid") and a local PeerServer — **14 / 14 passed** on the PWA build and **14 / 14** on the single-file build:
create room → wrong code shows "Room not found" → join via share link (code pre-filled) → both connected with names → moves appear on the other device, Kid's board flipped → out-of-turn move blocked → takeback request accepted → draw offer declined → **Kid reloads → Resume → same game** → Scholar's mate, result on both, game saved on both → rematch with colours swapped → **Dad (room owner) reloads → same code, Kid reconnects automatically** → resign with confirm → both online games in history and open in Game Review → no page errors.
Unit tests for the online rules (turn order, stale/illegal moves, checkmate, promotion choice, resign, draw, takeback, broken-sync rejection, room codes): included in the **39 / 39** unit tests.

Bug found & fixed: opening an invite link while the app was already open did not fill in the room code.

Not tested here: the real PeerJS cloud server and real mobile networks (this test environment cannot reach the cloud server). Please do one test game on your two phones.

## Single-file build (`npm run build:single`)

| Opened as | Result |
|---|---|
| Local file (`file://…/my-chess-analyzer.html`) in Chrome | **26 / 26 passed**, incl. Stockfish running with **no network from the start** |
| Served over http | **25 / 25 passed** (same checks minus the file-only offline check) |

Bug found & fixed: from a local file, Chrome blocks the engine worker from fetching its embedded WASM; the bytes are now handed to the worker directly (postMessage), no fetching needed.
PWA-only checks (service worker, install) are skipped for this build because a lone file cannot have them.

## Hosted preview check

The built app was also opened inside Claude's artifact viewer (sandboxed iframe): UI loads, Stockfish analyses the start position to depth 16 with 3 lines, **0 console errors**. In that viewer, offline mode/install, file downloads and the system share sheet are blocked by the host — use the PWA build on your own HTTPS host for those.

## Not tested / manual checks recommended

- A real Android phone with Chrome (tested with Chrome's mobile emulation only) and the "Install app" prompt on a real HTTPS host.
- Very long games (150+ moves) and big multi-game PGN files (1000+ games) for speed.
- Safari / Firefox (target is Chrome as requested; code uses standard APIs).
