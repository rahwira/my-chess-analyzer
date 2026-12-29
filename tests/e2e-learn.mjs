// Browser tests for the Tricks and Rankings menus.
// Rankings use mocked API answers (shape from the Lichess / Chess.com docs) because tests must not depend on the internet.
import { chromium } from '@playwright/test';
import { existsSync, mkdirSync } from 'node:fs';
import { TRICKS } from '../src/lib/tricks.ts';

const BASE = process.env.BASE_URL ?? 'http://localhost:4173/';
const SHOTS = 'tests/screenshots-learn';
mkdirSync(SHOTS, { recursive: true });
let failed = 0, total = 0;
async function step(name, fn) {
  total++; const t0 = Date.now();
  try { await fn(); console.log(`  ✓ ${name} (${Date.now() - t0} ms)`); }
  catch (e) { failed++; console.log(`  ✗ ${name}\n      ${String(e.message ?? e).split('\n').slice(0, 3).join('\n      ')}`); }
}
const assert = (c, m) => { if (!c) throw new Error('Assertion failed: ' + m); };

const browser = await chromium.launch({ executablePath: process.env.CHROME || (existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined), args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const sq = (id, s) => page.locator(`#${id}-square-${s}`);

// ---------- mocked live APIs ----------
const TITLES = ['GM', 'GM', 'IM', 'FM', undefined];
const lichessTop = { users: Array.from({ length: 100 }, (_, i) => ({ id: `player${i + 1}`, username: `Player${i + 1}`, title: TITLES[i % 5], perfs: { blitz: { rating: 3300 - i * 5, progress: i % 3 === 0 ? 12 : -4 } } })) };
const lichessUser = { id: 'player1', username: 'Player1', title: 'GM', createdAt: 1300000000000,
  profile: { flag: 'NO', location: 'Oslo', realName: 'Test Grandmaster', fideRating: 2830, bio: 'Hello <b>chess</b> fans' },
  perfs: { blitz: { rating: 3300, games: 5000 }, bullet: { rating: 3250, games: 9000 } }, count: { all: 14000, win: 9000, draw: 2000, loss: 3000 } };
const ccBoard = { live_blitz: Array.from({ length: 50 }, (_, i) => ({ player_id: i, username: `cc_player${i + 1}`, name: i === 0 ? 'Chess Com Star' : undefined, title: 'GM', score: 3200 - i * 6, rank: i + 1, country: 'https://api.chess.com/pub/country/US', url: `https://www.chess.com/member/cc_player${i + 1}`, avatar: 'https://example.com/photo.jpg', trend_score: { direction: 1, delta: 7 } })), live_bullet: [], live_rapid: [], daily: [] };
let failApis = false;
await ctx.route('https://lichess.org/**', (r) => {
  if (failApis) return r.abort();
  const u = r.request().url();
  if (u.includes('/api/player/top/')) return r.fulfill({ json: lichessTop, headers: { 'access-control-allow-origin': '*' } });
  if (u.includes('/api/user/')) return r.fulfill({ json: lichessUser, headers: { 'access-control-allow-origin': '*' } });
  return r.fulfill({ status: 404, body: '' });
});
await ctx.route('https://api.chess.com/**', (r) => {
  if (failApis) return r.abort();
  const u = r.request().url();
  const h = { 'access-control-allow-origin': '*' };
  if (u.endsWith('/leaderboards')) return r.fulfill({ json: ccBoard, headers: h });
  if (u.endsWith('/stats')) return r.fulfill({ json: { chess_blitz: { last: { rating: 3200 }, record: { win: 700, loss: 200, draw: 100 } } }, headers: h });
  if (u.includes('/pub/player/')) return r.fulfill({ json: { username: 'cc_player1', name: 'Chess Com Star', title: 'GM', country: 'https://api.chess.com/pub/country/US', joined: 1400000000, url: 'https://www.chess.com/member/cc_player1', avatar: 'https://example.com/photo.jpg' }, headers: h });
  return r.fulfill({ status: 404, body: '' });
});

console.log('Tricks + Rankings e2e against', BASE);

// ================= TRICKS =================
await step(`Tricks menu lists all ${TRICKS.length} tricks`, async () => {
  await page.goto(BASE + '#/dashboard');
  await page.click('[data-nav="tricks"]');
  await page.locator('[data-testid="tricks-list"]').waitFor();
  assert((await page.locator('[data-trick]').count()) === TRICKS.length, 'count');
  await page.screenshot({ path: `${SHOTS}/01-tricks-list.png` });
});
await step('Category filter and search work', async () => {
  await page.getByTestId('cat-mate').click();
  assert((await page.locator('[data-trick]').count()) === TRICKS.filter((t) => t.category === 'mate').length, 'mates');
  await page.getByTestId('cat-all').click();
  await page.getByTestId('tricks-search').fill('smother');
  const names = await page.locator('[data-trick]').allInnerTexts();
  assert(names.length >= 2 && names.every((n) => /smother/i.test(n)), 'search: ' + names.length);
  await page.getByTestId('tricks-search').fill('');
});
await step('Watch mode: step through the Légal Trap with comments', async () => {
  await page.locator('[data-trick="legal-trap"]').click();
  await page.waitForURL(/#\/tricks\/legal-trap/);
  for (let i = 0; i < 9; i++) await page.getByTestId('trick-next').click();
  const t = await page.getByTestId('trick-step').innerText();
  assert(t.includes('Nxe5') && t.includes('offers the queen'), 'comment for Nxe5: ' + t);
  await page.getByRole('button', { name: 'End' }).click();
  await page.getByText("That's the trick!").waitFor();
  await page.screenshot({ path: `${SHOTS}/02-watch.png` });
});
await step("Try it: wrong move is rejected, then Scholar's Mate played by the learner", async () => {
  await page.goto(BASE + '#/tricks/scholars-mate');
  await page.getByTestId('mode-try').click();
  await sq('practice-board', 'a2').click(); await sq('practice-board', 'a3').click();
  await page.getByTestId('practice-pip').getByText('Not this one').waitFor();
  await sq('practice-board', 'f1').click(); await sq('practice-board', 'c4').click();
  await page.getByTestId('practice-pip').getByText('Yes!').waitFor();
  await page.waitForTimeout(1000); // opponent replies
  await sq('practice-board', 'd1').click(); await sq('practice-board', 'h5').click();
  await page.waitForTimeout(1000);
  await sq('practice-board', 'h5').click(); await sq('practice-board', 'f7').click();
  await page.getByTestId('practice-done').waitFor({ timeout: 5000 });
  await page.getByText('Trick learned').waitFor();
  await page.screenshot({ path: `${SHOTS}/03-try-done.png` });
});
await step('Hint and "Show me" work (Fool\'s Mate as Black)', async () => {
  await page.goto(BASE + '#/tricks/fools-mate');
  await page.getByTestId('mode-try').click();
  await page.waitForTimeout(2600); // White's two moves are played automatically
  await page.getByTestId('hint').click();
  await page.getByTestId('show-me').click();
  await page.getByTestId('practice-done').waitFor({ timeout: 5000 });
});
await step('Progress counter shows 2 tricks done', async () => {
  await page.goto(BASE + '#/tricks');
  await page.getByTestId('tricks-progress').getByText(`2 of ${TRICKS.length} done`).waitFor();
});

// ================= RANKINGS =================
await step('Rankings: Lichess top 100 (live API) with titles and changes', async () => {
  await page.click('[data-nav="rankings"]');
  await page.locator('[data-testid="rank-list"] li').first().waitFor({ timeout: 10000 });
  assert((await page.locator('[data-testid="rank-list"] li').count()) === 100, '100 rows');
  const first = await page.locator('[data-testid="rank-list"] li').first().innerText();
  assert(first.includes('Player1') && first.includes('3300') && first.includes('GM'), 'first row: ' + first);
  await page.getByTestId('rank-updated').getByText('Updated').waitFor();
});
await step('Player profile: real name, title, record, bio as plain text, link; no photos', async () => {
  await page.locator('[data-player="Player1"]').click();
  const prof = page.getByTestId('player-profile');
  await prof.getByText('Test Grandmaster').first().waitFor();
  const t = await prof.innerText();
  assert(t.includes('Grandmaster') && t.includes('Oslo') && t.includes('2830') && t.includes('Wins 64%'), 'profile: ' + t);
  assert(t.includes('Hello <b>chess</b> fans'), 'bio shown as text, not HTML');
  assert((await page.locator('[data-testid="rank-list"] img, [data-testid="player-profile"] img').count()) === 0, 'no images');
  await page.screenshot({ path: `${SHOTS}/04-rankings-profile.png` });
});
await step('Chess.com top 50 with country flags; avatar photos not shown', async () => {
  await page.getByTestId('src-chesscom').click();
  await page.locator('[data-player="cc_player1"]').waitFor({ timeout: 10000 });
  assert((await page.locator('[data-testid="rank-list"] li').count()) === 50, '50 rows');
  const row = await page.locator('[data-player="cc_player1"]').innerText();
  assert(row.includes('Chess Com Star') && row.includes('🇺🇸') && row.includes('▲'), 'row: ' + row);
  await page.locator('[data-player="cc_player1"]').click();
  await page.getByTestId('player-profile').getByText('Wins 70%').waitFor();
  assert((await page.locator('img[src*="example.com"]').count()) === 0, 'no avatar images');
});
await step('API down → clear error with "Try again"', async () => {
  failApis = true;
  await page.getByTestId('src-lichess').click();
  await page.getByTestId('rank-error').waitFor({ timeout: 20000 });
  failApis = false;
  await page.getByTestId('rank-error').getByRole('button', { name: 'Try again' }).click();
  await page.locator('[data-testid="rank-list"] li').first().waitFor({ timeout: 10000 });
});

// ================= MOBILE =================
const m = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })).newPage();
await step('Mobile: bottom nav has Tricks and More; More opens Rankings', async () => {
  await m.goto(BASE + '#/dashboard');
  await m.locator('[data-nav-mobile="tricks"]').waitFor();
  await m.locator('[data-nav-mobile="more"]').tap();
  await m.locator('[data-more="Rankings"]').waitFor();
  const scrollW = await m.evaluate(() => document.documentElement.scrollWidth);
  assert(scrollW <= 390, 'no sideways scroll: ' + scrollW);
  await m.goto(BASE + '#/tricks/philidors-legacy');
  await m.locator('#trick-board-square-e4').waitFor();
  await m.getByTestId('trick-next').tap(); await m.getByTestId('trick-next').tap(); await m.getByTestId('trick-next').tap();
  await m.screenshot({ path: `${SHOTS}/05-mobile-trick.png` });
});

await step('No page errors', async () => { assert(errors.length === 0, errors.join(' | ')); });
await browser.close();
console.log(`\n${total - failed}/${total} passed`);
process.exit(failed ? 1 : 0);
