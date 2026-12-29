// Checks firebase-database.rules.json with the real Firebase JS SDK against the local test server + Auth emulator.
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, connectAuthEmulator } from 'firebase/auth';
import { getDatabase, connectDatabaseEmulator, ref, set, onValue, push, remove, serverTimestamp } from 'firebase/database';
const get = (r) => new Promise((res, rej) => onValue(r, res, rej, { onlyOnce: true }));

const cfg = { apiKey: 'demo-key', projectId: 'demo-chess', databaseURL: 'http://127.0.0.1:5000?ns=demo-chess' };
async function client(name, signIn = true) {
  const app = initializeApp(cfg, name);
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  const db = getDatabase(app);
  connectDatabaseEmulator(db, '127.0.0.1', 5000);
  const uid = signIn ? (await signInAnonymously(auth)).user.uid : null;
  return { db, uid };
}
let pass = 0, fail = 0;
async function expectOk(name, p) { try { await p; pass++; console.log('  ✓', name); } catch (e) { fail++; console.log('  ✗', name, '-', e.message); } }
async function expectDenied(name, p) {
  try { await p; fail++; console.log('  ✗', name, '- was allowed'); }
  catch (e) { if (/permission/i.test(e.message + e.code)) { pass++; console.log('  ✓', name); } else { fail++; console.log('  ✗', name, '-', e.message); } }
}
const withTimeout = (p, ms = 5000) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('timeout')), ms))]);

const host = await client('host'), guest = await client('guest'), anon = await client('anon', false);
const code = 'K7MNP2';
await expectDenied('not signed in: cannot create a room', withTimeout(set(ref(anon.db, `rooms/${code}/meta`), { hostUid: 'x', createdAt: 1 })));
// Read rules checked directly with the rules engine: the SDK in emulator mode reads with extra rights when not signed in.
{
  const { createRequire } = await import('node:module');
  const { readFileSync } = await import('node:fs');
  const targaryen = createRequire(process.env.FIREBASE_SERVER_DIR ?? '/tmp/fbserver/')('targaryen');
  const rules = JSON.parse(readFileSync(new URL('../firebase-database.rules.json', import.meta.url), 'utf8'));
  const tdb = targaryen.database(rules, { rooms: { [code]: { meta: { hostUid: 'u1', createdAt: 1 } } } });
  for (const [name, ok] of [
    ['not signed in: cannot read a room', !tdb.as(null).read(`/rooms/${code}`).allowed],
    ['signed in: can read a room by its code', tdb.as({ uid: 'u2' }).read(`/rooms/${code}`).allowed],
    ['nobody can list all rooms (codes cannot be browsed)', !tdb.as({ uid: 'u2' }).read('/rooms').allowed],
  ]) { if (ok) { pass++; console.log('  ✓', name); } else { fail++; console.log('  ✗', name); } }
}
await expectDenied('bad room code rejected', withTimeout(set(ref(host.db, 'rooms/ab-cd!/meta'), { hostUid: host.uid, createdAt: serverTimestamp() })));
await expectDenied('cannot create room claiming someone else as host', withTimeout(set(ref(host.db, `rooms/${code}/meta`), { hostUid: 'someone-else', createdAt: serverTimestamp() })));
await expectDenied('cannot write outside rooms/', withTimeout(set(ref(host.db, 'hack'), 1)));
await expectOk('host creates room', withTimeout(set(ref(host.db, `rooms/${code}/meta`), { hostUid: host.uid, createdAt: serverTimestamp() })));
await expectDenied('guest cannot take over the room', withTimeout(set(ref(guest.db, `rooms/${code}/meta`), { hostUid: guest.uid, createdAt: serverTimestamp() })));
await expectOk('guest reads room', withTimeout(get(ref(guest.db, `rooms/${code}/meta`))));
await expectOk('guest sets presence (session id)', withTimeout(set(ref(guest.db, `rooms/${code}/presence/guest`), 'abc123')));
await expectDenied('presence must be a short id', withTimeout(set(ref(guest.db, `rooms/${code}/presence/guest`), 'x'.repeat(50))));
await expectDenied('unknown presence role rejected', withTimeout(set(ref(guest.db, `rooms/${code}/presence/admin`), 'abc')));
const k = push(ref(guest.db, `rooms/${code}/msgs`)).key;
await expectOk('guest sends a message', withTimeout(set(ref(guest.db, `rooms/${code}/msgs/${k}`), { from: 'guest', m: '{"t":"hello"}' })));
await expectDenied('messages cannot be edited afterwards', withTimeout(set(ref(host.db, `rooms/${code}/msgs/${k}`), { from: 'host', m: '{}' })));
await expectDenied('message with extra fields rejected', withTimeout(set(push(ref(guest.db, `rooms/${code}/msgs`)), { from: 'guest', m: '{}', x: 1 })));
await expectDenied('message from unknown sender rejected', withTimeout(set(push(ref(guest.db, `rooms/${code}/msgs`)), { from: 'eve', m: '{}' })));
await expectDenied('huge message rejected', withTimeout(set(push(ref(guest.db, `rooms/${code}/msgs`)), { from: 'guest', m: 'x'.repeat(25000) })));
await expectDenied('cannot send to a room that does not exist', withTimeout(set(push(ref(guest.db, 'rooms/QQQQQQ/msgs')), { from: 'guest', m: '{}' })));
await expectDenied('guest cannot delete the room', withTimeout(remove(ref(guest.db, `rooms/${code}`))));
await expectOk('host deletes the room', withTimeout(remove(ref(host.db, `rooms/${code}`))));
console.log(`\n${pass}/${pass + fail} rules checks passed`);
process.exit(fail ? 1 : 0);
