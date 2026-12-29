// End-to-end test in a real Chrome browser (Playwright).
// Usage: npm run build && npx vite preview --port 4173   (in another terminal)
//        npm run test:e2e
// Env: BASE_URL (default http://localhost:4173/), CHROME (path to chrome, optional)
import { chromium } from '@playwright/test';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';

const BASE = process.env.BASE_URL ?? 'http://localhost:4173/';
const SINGLE = process.env.SINGLE === '1'; // single-file build: no service worker / PWA checks
const SHOTS = SINGLE ? 'tests/screenshots-single' : 'tests/screenshots';
mkdirSync(SHOTS, { recursive: true });

const results = [];
let failed = 0;
async function step(name, fn) {
  const t0 = Date.now();
  try {
    await fn();
    results.push({ name, ok: true, ms: Date.now() - t0 });
    console.log(`  ✓ ${name} (${Date.now() - t0} ms)`);
  } catch (e) {
    failed++;
    results.push({ name, ok: false, ms: Date.now() - t0, error: String(e.message ?? e).split('\n')[0] });
    console.log(`  ✗ ${name}\n      ${String(e.message ?? e).split('\n').slice(0, 3).join('\n      ')}`);
  }
}
function assert(cond, msg) { if (!cond) throw new Error('Assertion failed: ' + msg); }

const SCHOLAR = `[Event "E2E Scholar"]
[Site "Test"]
[Date "2024.05.01"]
[White "Me"]
[Black "Friend"]
[Result "1-0"]

1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0`;

const OPERA = `[Event "Paris"]
[Site "Paris FRA"]
[Date "1858.??.??"]
[White "Paul Morphy"]
[Black "Duke Karl / Count Isouard"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7
8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7
14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`;

const browser = await chromium.launch({ executablePath: process.env.CHROME || (existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined), args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, acceptDownloads: true });
const page = await ctx.newPage();
const consoleErrors = [];
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message));

const sq = (s) => page.locator(`#play-board-square-${s}`);

console.log('E2E against', BASE);

await step('Dashboard loads with honest empty state', async () => {
  await page.goto(BASE);
  await page.getByText('No games yet').first().waitFor({ timeout: 15000 });
  await page.screenshot({ path: `${SHOTS}/01-dashboard-empty.png` });
});

await step('All 5 menus navigate', async () => {
  for (const [nav, text] of [['play', 'Play Chess'], ['review', 'Game Review'], ['progress', 'My Progress'], ['coach', 'Chess Coach'], ['dashboard', 'Hi,']]) {
    await page.click(`[data-nav="${nav}"]`);
    await page.locator('h1', { hasText: text }).waitFor({ timeout: 10000 });
  }
});

await step('Play: legal move by clicking, engine replies (real Stockfish)', async () => {
  await page.click('[data-nav="play"]');
  await sq('e2').waitFor();
  await sq('e2').click();
  await sq('e4').click();
  await page.locator('[data-testid="your-turn"]').waitFor({ timeout: 30000 });
  const moves = await page.locator('[data-testid="move-list"] [data-san]').allTextContents();
  assert(moves[0] === 'e4', 'first move e4, got ' + moves[0]);
  assert(moves.length === 2, 'engine replied, got ' + JSON.stringify(moves));
  await page.screenshot({ path: `${SHOTS}/02-play.png` });
});

await step('Move coach: every move gets Super/Okay/Weak/Blunder + comment, with no hints', async () => {
  // Both e4 and Stockfish's reply get a badge in the move list.
  await page.waitForFunction(() => document.querySelectorAll('[data-testid="move-list"] [data-san] + span').length >= 2
    && ![...document.querySelectorAll('[data-testid="move-list"] [data-san] + span')].some((e) => e.textContent === '…'), null, { timeout: 30000 });
  const card = await page.getByTestId('coach-card').innerText();
  assert(/Super|Okay|Weak|Blunder/.test(card), 'verdict shown: ' + card);
  assert(!/\bBest\b|best move is|continuation/i.test(card.replace('Detailed: Best', '')), 'no hint text: ' + card);
  await page.screenshot({ path: `${SHOTS}/02b-move-coach.png` });
});

await step('Play: illegal move is rejected', async () => {
  const before = await page.locator('[data-testid="move-list"]').innerText();
  await sq('e1').click(); // king
  await sq('e3').click(); // illegal (blocked/too far)
  await page.waitForTimeout(400);
  const after = await page.locator('[data-testid="move-list"]').innerText();
  assert(before === after, 'move list unchanged after illegal move');
});

await step('Play: drag and drop works', async () => {
  const a = await sq('g1').boundingBox(), b = await sq('f3').boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(a.x + a.width / 2 + ((b.x - a.x) * i) / 12, a.y + a.height / 2 + ((b.y - a.y) * i) / 12);
  await page.mouse.up();
  await page.waitForFunction(() => document.querySelector('[data-testid="move-list"]').innerText.includes('Nf3'), null, { timeout: 5000 });
  await page.locator('[data-testid="your-turn"]').waitFor({ timeout: 30000 });
});

await step('Play: undo returns to your turn', async () => {
  await page.getByRole('button', { name: '↶ Undo' }).click();
  await page.waitForTimeout(300);
  const txt = await page.locator('[data-testid="move-list"]').innerText();
  assert(!txt.includes('Nf3'), 'Nf3 undone');
  await page.locator('[data-testid="your-turn"]').waitFor({ timeout: 5000 });
});

await step('Play: resign ends game, saves it, offers review', async () => {
  await page.getByRole('button', { name: 'Resign' }).click();
  await page.locator('[data-testid="game-over"]').waitFor();
  await page.getByText('Game saved').waitFor({ timeout: 5000 });
  await page.getByRole('button', { name: 'Review game' }).click();
  await page.waitForURL(/#\/review\//);
});

await step('Play as Black: engine (White) moves first', async () => {
  await page.click('[data-nav="play"]');
  await page.getByRole('button', { name: '⚫ Black' }).click();
  await page.getByTestId('new-game').click();
  await page.locator('[data-testid="your-turn"]').waitFor({ timeout: 30000 });
  const txt = await page.locator('[data-testid="move-list"]').innerText();
  assert(/1\.\s*\S+/.test(txt), 'white move present: ' + txt);
});

await step('Import PGN (2 games in one paste)', async () => {
  await page.goto(BASE + '#/review');
  await page.getByTestId('pgn-input').fill(SCHOLAR + '\n\n' + OPERA);
  await page.getByTestId('import-btn').click();
  await page.getByText('Imported 2 games').waitFor({ timeout: 5000 });
  await page.getByText('Paul Morphy vs Duke Karl').waitFor();
});

await step('Bad PGN shows an error, nothing saved', async () => {
  await page.getByTestId('pgn-input').fill('1. e4 e5 2. Ke3 Qxf7 3. Zz9');
  await page.getByTestId('import-btn').click();
  await page.getByText(/failed|Could not read/).first().waitFor({ timeout: 5000 });
  const n = await page.locator('[data-testid="game-list"] li').count();
  assert(n === 3, 'still 3 games, got ' + n);
});

let scholarUrl = '';
await step('Game Review runs real Stockfish; 3...Nf6 = Blunder, Qxf7# = Best', async () => {
  await page.getByText('Me vs Friend').click();
  await page.waitForURL(/#\/review\//);
  scholarUrl = page.url();
  await page.selectOption('select[aria-label="Which side did you play"]', 'w');
  await page.getByTestId('run-review').click();
  await page.locator('[data-testid="summary"]').waitFor({ timeout: 120000 });
  // Responsiveness check happened implicitly; now go to move 6 (3...Nf6)
  await page.goto(scholarUrl.split('?')[0] + '?ply=6');
  await page.locator('[data-testid="move-card"]').waitFor();
  const card = await page.locator('[data-testid="move-card"]').innerText();
  assert(card.includes('Nf6') && card.includes('Blunder'), 'Nf6 blunder: ' + card.slice(0, 200));
  await page.screenshot({ path: `${SHOTS}/03-review-blunder.png` });
  await page.getByTestId('next').click();
  const card2 = await page.locator('[data-testid="move-card"]').innerText();
  assert(card2.includes('Qxf7#') && /Best|Great/.test(card2), 'Qxf7# best: ' + card2.slice(0, 200));
  await page.locator('[data-testid="eval-graph"] svg').first().waitFor();
});

await step('UI stays responsive while engine analyses (Web Worker)', async () => {
  await page.goto(BASE + '#/review');
  await page.getByText('Paul Morphy vs Duke Karl').click();
  await page.getByTestId('run-review').click();
  await page.locator('[data-testid="review-progress"]').waitFor();
  const maxLag = await page.evaluate(() => new Promise((res) => {
    let max = 0, last = performance.now(), n = 0;
    const id = setInterval(() => { const now = performance.now(); max = Math.max(max, now - last - 20); last = now; if (++n >= 50) { clearInterval(id); res(max); } }, 20);
  }));
  assert(maxLag < 250, 'main thread lag ' + maxLag.toFixed(0) + ' ms');
  console.log(`      (max timer lag during analysis: ${maxLag.toFixed(0)} ms)`);
});

await step('Cancel analysis works', async () => {
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.getByText('Review cancelled').waitFor({ timeout: 10000 });
  await page.getByTestId('run-review').waitFor();
});

await step('Full review of Opera Game completes', async () => {
  await page.getByTestId('run-review').click();
  await page.locator('[data-testid="summary"]').waitFor({ timeout: 180000 });
  await page.screenshot({ path: `${SHOTS}/04-review-summary.png` });
  // Final move 17.Rd8# must be best
  await page.getByRole('button', { name: 'Last move' }).click();
  const card = await page.locator('[data-testid="move-card"]').innerText();
  assert(card.includes('Rd8#') && /Best|Great/.test(card), 'Rd8# best: ' + card.slice(0, 120));
  // Regression: 15.Bxd7+ (sound sacrifice) must NOT be a blunder after the deeper double-check.
  await page.goto(page.url().split('?')[0] + '?ply=29'); // 15.Bxd7+ is the 29th half-move
  const c15 = await page.locator('[data-testid="move-card"]').innerText();
  assert(c15.includes('Bxd7+') && !c15.includes('Blunder'), '15.Bxd7+ not a blunder: ' + c15.slice(0, 120));
  const sum = await page.locator('text=re-checked at depth').count();
  assert(sum === 1, 'verification depth shown');
});

await step('Live engine: MultiPV lines appear and can stop', async () => {
  await page.getByRole('button', { name: 'First move' }).click();
  await page.getByTestId('live-toggle').click();
  await page.waitForFunction(() => document.querySelectorAll('[data-testid="engine-lines"] li').length >= 2, null, { timeout: 30000 });
  await page.getByTestId('live-toggle').click();
});

await step('Export PGN returns the original text exactly', async () => {
  await page.goto(scholarUrl.split('?')[0]);
  await page.locator('[data-testid="summary"]').waitFor();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export PGN' }).click()]);
  const text = await (await dl.createReadStream()).toArray().then((c) => Buffer.concat(c).toString());
  assert(text === SCHOLAR, 'exported PGN equals imported text');
  const [dl2] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export with analysis' }).click()]);
  const t2 = await (await dl2.createReadStream()).toArray().then((c) => Buffer.concat(c).toString());
  assert(t2.includes('[%eval') && t2.includes('Qxf7#') && t2.includes('Blunder'), 'annotated export');
});

await step('Analysis board: mate-in-1 FEN → Stockfish says M1', async () => {
  await page.goto(BASE + '#/analyze');
  await page.getByTestId('fen-input').fill('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1');
  await page.getByTestId('load-fen').click();
  await page.waitForFunction(() => /M1/.test(document.querySelector('[data-testid="engine-lines"]')?.innerText ?? ''), null, { timeout: 30000 });
  const t = await page.locator('[data-testid="engine-lines"]').innerText();
  assert(t.includes('Rd8#'), 'best line Rd8#: ' + t);
  await page.screenshot({ path: `${SHOTS}/05-analysis.png` });
});

await step('Dashboard shows real stats (no fake numbers)', async () => {
  await page.goto(BASE + '#/dashboard');
  await page.locator('[data-testid="stat-cards"]').waitFor();
  const t = await page.locator('[data-testid="stat-cards"]').innerText();
  assert(/Total games\s*3/i.test(t.replace(/\n/g, ' ')), 'total games 3: ' + t);
  await page.locator('[data-testid="move-quality"]').waitFor();
  await page.screenshot({ path: `${SHOTS}/06-dashboard.png`, fullPage: true });
});

await step('Progress and Coach render with data', async () => {
  await page.click('[data-nav="progress"]');
  await page.locator('[data-testid="accuracy-chart"] svg').first().waitFor({ timeout: 10000 });
  await page.screenshot({ path: `${SHOTS}/07-progress.png`, fullPage: true });
  await page.click('[data-nav="coach"]');
  await page.getByText('Chess Coach').first().waitFor();
  await page.screenshot({ path: `${SHOTS}/08-coach.png`, fullPage: true });
});

await step('Data persists after reload (IndexedDB)', async () => {
  await page.reload();
  await page.goto(BASE + '#/review');
  await page.getByText('Paul Morphy vs Duke Karl').waitFor();
  assert((await page.locator('[data-testid="game-list"] li').count()) === 3, '3 games persisted');
});

await step('Delete game with in-app confirmation', async () => {
  await page.goto(BASE + '#/review');
  await page.getByText('Me vs Stockfish').first().click();
  await page.getByRole('button', { name: 'Delete' }).click();
  await page.getByTestId('confirm-delete').click();
  await page.getByText('Game deleted').waitFor();
  assert((await page.locator('[data-testid="game-list"] li').count()) === 2, '2 games left');
});

if (!SINGLE) await step('PWA: manifest + service worker active', async () => {
  const mf = await page.evaluate(async () => (await fetch('manifest.webmanifest')).json());
  assert(mf.name === 'My Chess Analyzer' && mf.icons.length >= 2, 'manifest');
  const active = await page.evaluate(async () => { const r = await navigator.serviceWorker.ready; return !!r.active; });
  assert(active, 'service worker active');
});

if (!SINGLE) await step('Offline: app + Stockfish work with network off', async () => {
  await page.goto(BASE + '#/analyze');
  await page.waitForTimeout(1500); // let SW finish precaching
  await ctx.setOffline(true);
  await page.reload();
  await page.getByTestId('fen-input').waitFor({ timeout: 15000 });
  await page.waitForFunction(() => document.querySelectorAll('[data-testid="engine-lines"] li').length >= 1, null, { timeout: 30000 });
  await ctx.setOffline(false);
});

await step('No console errors on desktop', async () => {
  const real = consoleErrors.filter((e) => !/Failed to load resource|ERR_INTERNET_DISCONNECTED/.test(e));
  assert(real.length === 0, real.slice(0, 3).join(' | '));
});

// ---------------- Mobile ----------------
const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const m = await mctx.newPage();
await step('Mobile: bottom navigation + board fits screen', async () => {
  await m.goto(BASE + '#/play');
  await m.locator('[data-nav-mobile="play"]').waitFor();
  assert(await m.locator('aside').isHidden(), 'sidebar hidden on mobile');
  const box = await m.locator('#play-board-square-a1').boundingBox();
  const board = await m.locator('#play-board-board').boundingBox();
  assert(board && board.width <= 390 && board.width > 300, 'board width ' + board?.width);
  assert(box && box.width > 35, 'squares large enough to tap: ' + box?.width);
  const scrollW = await m.evaluate(() => document.documentElement.scrollWidth);
  assert(scrollW <= 390, 'no horizontal scroll: ' + scrollW);
  await m.screenshot({ path: `${SHOTS}/09-mobile-play.png` });
});
await step('Mobile: tap-to-move works', async () => {
  await m.locator('#play-board-square-d2').tap();
  await m.locator('#play-board-square-d4').tap();
  await m.locator('[data-testid="your-turn"]').waitFor({ timeout: 30000 });
  const txt = await m.locator('[data-testid="move-list"]').innerText();
  assert(txt.includes('d4'), 'd4 played: ' + txt);
});
await step('Mobile: review + dashboard layout', async () => {
  await m.goto(BASE + '#/review');
  await m.screenshot({ path: `${SHOTS}/10-mobile-review-list.png` });
  await m.goto(BASE + '#/dashboard');
  await m.screenshot({ path: `${SHOTS}/11-mobile-dashboard.png`, fullPage: true });
  const scrollW = await m.evaluate(() => document.documentElement.scrollWidth);
  assert(scrollW <= 390, 'no horizontal scroll: ' + scrollW);
});

await browser.close();
if (SINGLE && BASE.startsWith('file:')) await (async () => {
  // A single file works with the network off by nature: check the engine with no network at all.
  const octx = await (await chromium.launch({ executablePath: process.env.CHROME || (existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined), args: ['--no-sandbox'] })).newContext({ offline: true });
  const op = await octx.newPage();
  await step('Single file: works fully offline (no network from the start)', async () => {
    await op.goto(BASE + '#/analyze');
    await op.waitForFunction(() => document.querySelectorAll('[data-testid="engine-lines"] li').length >= 1, null, { timeout: 60000 });
  });
  await octx.browser().close();
})();
writeFileSync(SINGLE ? 'tests/e2e-results-single.json' : 'tests/e2e-results.json', JSON.stringify({ base: BASE, date: new Date().toISOString(), results }, null, 2));
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
