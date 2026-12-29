// Two-device online play test: two separate browser profiles (like two phones).
// Needs: a PeerServer (npx peerjs --port 9000) and the app (npm run preview).
// Usage: node tests/e2e-online.mjs   Env: BASE_URL (default http://localhost:4173/), PEER_PORT (9000)
import { chromium } from '@playwright/test';
import { existsSync, mkdirSync } from 'node:fs';

// TRANSPORT=firebase → local Firebase test servers (tests/firebase-test-server.mjs + Auth emulator),
// and direct WebRTC is DISABLED in both browsers, like two phones on networks that block direct links.
const FIREBASE = process.env.TRANSPORT === 'firebase';
const BASE = (process.env.BASE_URL ?? 'http://localhost:4173/') + (FIREBASE
  ? `?fbdb=127.0.0.1:${process.env.FB_DB_PORT ?? 5000}&fbauth=127.0.0.1:${process.env.FB_AUTH_PORT ?? 9099}`
  : `?peerhost=127.0.0.1&peerport=${process.env.PEER_PORT ?? 9000}`);
const SHOTS = FIREBASE ? 'tests/screenshots-online-firebase' : 'tests/screenshots-online';
mkdirSync(SHOTS, { recursive: true });
let failed = 0, total = 0;
async function step(name, fn) {
  total++;
  const t0 = Date.now();
  try { await fn(); console.log(`  ✓ ${name} (${Date.now() - t0} ms)`); }
  catch (e) { failed++; console.log(`  ✗ ${name}\n      ${String(e.message ?? e).split('\n').slice(0, 3).join('\n      ')}`); }
}
const assert = (c, m) => { if (!c) throw new Error('Assertion failed: ' + m); };

const browser = await chromium.launch({ executablePath: process.env.CHROME || (existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined), args: ['--no-sandbox'] });
const dadCtx = await browser.newContext({ viewport: { width: 1280, height: 850 } });
const kidCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
if (FIREBASE) {
  // Any attempt to open a direct (WebRTC) connection fails loudly → shows up as a page error.
  const noWebRTC = () => {
    const Blocked = function () { throw new Error('WebRTC connection attempted (blocked by test)'); };
    for (const k of ['RTCPeerConnection', 'webkitRTCPeerConnection']) Object.defineProperty(window, k, { value: Blocked, configurable: true });
  };
  await dadCtx.addInitScript(noWebRTC);
  await kidCtx.addInitScript(noWebRTC);
}
const dad = await dadCtx.newPage();
let kid = await kidCtx.newPage();
const errors = [];
for (const [n, p] of [['dad', dad], ['kid', kid]]) p.on('pageerror', (e) => errors.push(`${n}: ${e.message}`));

const sq = (p, s) => p.locator(`#online-board-square-${s}`);
async function move(p, from, to) {
  await sq(p, from).click();
  await sq(p, to).click();
}
const moves = (p) => p.locator('[data-testid="online-moves"]').innerText();
// Moves as "1. e4 e5 2. Nf3 …" built from the move texts (the list also shows verdict badges).
const waitMoves = (p, text) => p.waitForFunction((t) => {
  const sans = [...document.querySelectorAll('[data-testid="online-moves"] [data-san]')].map((e) => e.textContent);
  return sans.map((s, i) => (i % 2 === 0 ? `${i / 2 + 1}. ${s}` : s)).join(' ').includes(t);
}, text, { timeout: 15000 });

let code = '';
console.log('Online e2e against', BASE);

await step('Dad creates a room (White) and gets a 6-letter code', async () => {
  await dad.goto(BASE + '#/play');
  await dad.getByTestId('tab-online').click();
  await dad.getByTestId('online-name').fill('Dad');
  await dad.getByRole('button', { name: '⚪ White' }).click();
  await dad.getByTestId('create-room').click();
  await dad.getByText('Waiting for your friend to join').waitFor({ timeout: 15000 });
  code = (await dad.getByTestId('room-code').innerText()).trim();
  assert(/^[A-Z2-9]{6}$/.test(code), 'code ' + code);
  await dad.screenshot({ path: `${SHOTS}/01-dad-room.png` });
});

await step('Wrong code shows "Room not found"', async () => {
  await kid.goto(BASE + '#/online');
  await kid.getByTestId('online-name').fill('Kid');
  await kid.getByTestId('join-code').fill('ZZZZZZ');
  await kid.getByTestId('join-room').click();
  await kid.getByTestId('online-error').getByText('Room not found').waitFor({ timeout: 15000 });
  await kid.getByRole('button', { name: 'Leave' }).click();
});

await step('Kid joins with the share link; both connected, names shown', async () => {
  await kid.goto(BASE + `#/online?join=${code}`);
  await kid.getByTestId('online-name').fill('Kid');
  assert((await kid.getByTestId('join-code').inputValue()) === code, 'code prefilled from link');
  await kid.getByTestId('join-room').click();
  await kid.getByTestId('link-status').getByText('Connected').waitFor({ timeout: 15000 });
  await dad.getByTestId('link-status').getByText('Connected').waitFor({ timeout: 15000 });
  await dad.getByText('⚫ Kid').waitFor({ timeout: 10000 });
  await kid.getByText('⚪ Dad').waitFor({ timeout: 10000 });
  await dad.getByTestId('online-turn').getByText('Your move').waitFor();
  await kid.getByTestId('online-turn').getByText('Dad is thinking').waitFor();
});

await step('Moves appear on the other device; Kid board is flipped (Black at bottom)', async () => {
  await move(dad, 'e2', 'e4');
  await waitMoves(kid, '1. e4');
  const a8 = await sq(kid, 'a8').boundingBox(), a1 = await sq(kid, 'a1').boundingBox();
  assert(a8.y > a1.y, 'kid sees rank 8 at the bottom');
  await move(kid, 'e7', 'e5');
  await waitMoves(dad, 'e4 e5');
});

await step('Cannot move out of turn', async () => {
  await move(kid, 'd7', 'd5'); // Not Kid's turn
  await dad.waitForTimeout(600);
  assert(!(await moves(dad)).includes('d5') && !(await moves(kid)).includes('d5'), 'no d5');
});

await step('Takeback: Dad asks, Kid accepts → move removed on both', async () => {
  await move(dad, 'g1', 'f3');
  await waitMoves(kid, 'Nf3');
  await dad.getByTestId('takeback').click();
  await kid.getByTestId('takeback-offer').getByRole('button', { name: 'Accept' }).click();
  await dad.waitForFunction(() => !document.querySelector('[data-testid="online-moves"]').innerText.includes('Nf3'), null, { timeout: 10000 });
  assert(!(await moves(kid)).includes('Nf3'), 'kid also undone');
  await dad.getByTestId('online-turn').getByText('Your move').waitFor();
});

await step('Draw offer can be declined', async () => {
  await dad.getByTestId('offer-draw').click();
  await kid.getByTestId('draw-offer').getByRole('button', { name: 'Decline' }).click();
  await dad.getByText('Draw declined').waitFor({ timeout: 10000 });
});

await step('Kid reloads the page → Resume → same game continues', async () => {
  await kid.close();
  kid = await kidCtx.newPage();
  kid.on('pageerror', (e) => errors.push(`kid: ${e.message}`));
  await kid.goto(BASE + '#/online');
  await kid.getByTestId('resume').click();
  await kid.getByTestId('link-status').getByText('Connected').waitFor({ timeout: 20000 });
  await waitMoves(kid, 'e4 e5');
  await dad.getByTestId('link-status').getByText('Connected').waitFor({ timeout: 20000 });
});

await step('Play to checkmate (Scholar\'s mate): both see result, both save the game', async () => {
  await move(dad, 'f1', 'c4'); await waitMoves(kid, 'Bc4');
  await move(kid, 'b8', 'c6'); await waitMoves(dad, 'Nc6');
  await move(dad, 'd1', 'h5'); await waitMoves(kid, 'Qh5');
  await move(kid, 'g8', 'f6'); await waitMoves(dad, 'Nf6');
  // Live move coach on Kid's phone: 3...Nf6?? allows mate → Blunder, and the comment gives no hint (no "Qxf7").
  await kid.getByTestId('coach-card').getByText('Blunder').first().waitFor({ timeout: 40000 });
  const kc = await kid.getByTestId('coach-comment').innerText();
  assert(!kc.includes('Qxf7') && !kc.includes('g6'), 'no hint in comment: ' + kc);
  await kid.screenshot({ path: `${SHOTS}/02b-kid-blunder-verdict.png` });
  await move(dad, 'h5', 'f7');
  await dad.getByTestId('online-over').getByText('You won').waitFor({ timeout: 10000 });
  await kid.getByTestId('online-over').getByText('Dad won').waitFor({ timeout: 10000 });
  await dad.getByText('Game saved on this device').waitFor({ timeout: 5000 });
  await kid.getByText('Game saved on this device').waitFor({ timeout: 5000 });
  await dad.screenshot({ path: `${SHOTS}/02-dad-won.png` });
  await kid.screenshot({ path: `${SHOTS}/03-kid-mobile.png` });
});

await step('Rematch: Kid asks, Dad accepts → colours swap', async () => {
  await kid.getByTestId('rematch').click();
  await dad.getByTestId('accept-rematch').click();
  await kid.getByTestId('online-turn').getByText('Your move').waitFor({ timeout: 10000 }); // Kid is White now
  await dad.getByTestId('online-turn').getByText('Kid is thinking').waitFor({ timeout: 10000 });
  await move(kid, 'd2', 'd4');
  await waitMoves(dad, '1. d4');
});

await step('Dad (room owner) reloads → Resume → same code, Kid reconnects automatically', async () => {
  await dad.reload();
  await dad.getByTestId('resume').click();
  assert((await dad.getByTestId('room-code').innerText()).trim() === code, 'same room code');
  await dad.getByTestId('link-status').getByText('Connected').waitFor({ timeout: 60000 });
  await kid.getByTestId('link-status').getByText('Connected').waitFor({ timeout: 60000 });
  await waitMoves(dad, '1. d4');
  await move(dad, 'd7', 'd5');
  await waitMoves(kid, 'd4 d5');
});

await step('Resign (with confirm) ends the game on both devices', async () => {
  await dad.getByTestId('resign').click();
  await dad.getByTestId('confirm-resign').click();
  await kid.getByTestId('online-over').getByText('You won').waitFor({ timeout: 10000 });
  await dad.getByTestId('online-over').getByText('Black resigned').waitFor();
});

await step('Online games appear in history and open in Game Review', async () => {
  await dad.getByRole('button', { name: 'Review game' }).click();
  await dad.waitForURL(/#\/review\/online-/);
  await dad.goto(BASE + '#/review');
  const list = await dad.locator('[data-testid="game-list"]').innerText();
  assert((list.match(/online vs friend/g) ?? []).length === 2, '2 online games saved: ' + list);
  const klist = await (async () => { await kid.goto(BASE + '#/review'); return kid.locator('[data-testid="game-list"]').innerText(); })();
  assert((klist.match(/online vs friend/g) ?? []).length === 2, 'kid has 2 too');
});

if (FIREBASE) await step('Connection panel shows Firebase mode', async () => {
  await dad.goto(BASE + '#/online');
  await dad.getByTestId('connection-settings').getByText('Firebase').first().waitFor();
});

if (FIREBASE) await step('Room owner leaves → room deleted → joining that code says "Room not found"', async () => {
  await dad.getByTestId('online-name').fill('Dad');
  await dad.getByTestId('create-room').click();
  await dad.getByText('Waiting for your friend to join').waitFor({ timeout: 15000 });
  const c2 = (await dad.getByTestId('room-code').innerText()).trim();
  await dad.getByRole('button', { name: 'Leave' }).click();
  await kid.goto(BASE + `#/online?join=${c2}`);
  await kid.getByTestId('join-room').click();
  await kid.getByTestId('online-error').getByText('Room not found').waitFor({ timeout: 15000 });
});

await step('No page errors on either device', async () => { assert(errors.length === 0, errors.join(' | ')); });

await browser.close();
console.log(`\n${total - failed}/${total} passed`);
process.exit(failed ? 1 : 0);
