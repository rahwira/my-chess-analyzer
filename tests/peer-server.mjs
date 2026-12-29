// Local PeerServer for tests (the real app uses the free PeerJS cloud server).
import { PeerServer } from 'peer';
const port = Number(process.env.PEER_PORT ?? 9000);
PeerServer({ port, host: '127.0.0.1', path: '/' }, () => console.log(`PeerServer on 127.0.0.1:${port}`));
