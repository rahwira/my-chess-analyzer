// Local Realtime-Database-compatible test server (firebase-server + targaryen rules engine)
// loaded with this project's firebase-database.rules.json. Used by tests/e2e-online.mjs.
// Install once outside the project:  npm i --prefix /tmp/fbserver firebase-server@1.1.0 firebase@8
// Then also start the official Auth emulator:  firebase emulators:start --only auth --project demo-chess
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const dir = process.env.FIREBASE_SERVER_DIR ?? '/tmp/fbserver/';
const FirebaseServer = createRequire(dir)('firebase-server');
const rules = JSON.parse(readFileSync(new URL('../firebase-database.rules.json', import.meta.url), 'utf8'));
const port = Number(process.env.FB_DB_PORT ?? 5000);
const server = new FirebaseServer({ port, rest: true }, '127.0.0.1', {});
server.setRules(rules);
console.log(`Firebase DB test server on 127.0.0.1:${port} with project rules`);
