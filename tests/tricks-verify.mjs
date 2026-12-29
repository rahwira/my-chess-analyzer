// Verifies every trick in src/lib/tricks.ts with chess.js AND Stockfish.
// Run: node --experimental-strip-types tests/tricks-verify.mjs   (npm run test:tricks)
import { Chess } from 'chess.js';
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { TRICKS } from '../src/lib/tricks.ts';

const DEPTH = Number(process.env.DEPTH ?? 16);
const sfFile = readdirSync('node_modules/stockfish/src').find((f) => f.includes('lite-single') && f.endsWith('.js'));
const sf = spawn('node', [`node_modules/stockfish/src/${sfFile}`]);
let buf = '';
let waiter = null;
sf.stdout.on('data', (d) => {
  buf += d;
  if (waiter && buf.includes(waiter.until)) { const w = waiter; waiter = null; const out = buf; buf = ''; w.resolve(out); }
});
const send = (s) => sf.stdin.write(s + '\n');
const until = (text) => new Promise((resolve) => { waiter = { until: text, resolve }; if (buf.includes(text)) { waiter = null; const out = buf; buf = ''; resolve(out); } });

send('uci'); await until('uciok');
send('isready'); await until('readyok');

/** Score for the side to move, in centipawns (mate = ±100000 - n). */
async function evaluate(fen, searchMove) {
  send('ucinewgame'); send(`position fen ${fen}`);
  send(`go depth ${DEPTH}${searchMove ? ' searchmoves ' + searchMove : ''}`);
  const out = await until('bestmove');
  const lines = out.split('\n').filter((l) => l.startsWith('info') && l.includes(' score ') && !l.includes('bound'));
  const last = lines[lines.length - 1] ?? '';
  const m = last.match(/score (cp|mate) (-?\d+)/);
  const best = out.match(/bestmove (\S+)/)?.[1];
  if (!m) return { score: 0, best };
  const v = Number(m[2]);
  return { score: m[1] === 'cp' ? v : v > 0 ? 100000 - v : -100000 - v, best };
}

const VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const material = (c, side) => c.board().flat().reduce((s, p) => s + (p ? (p.color === side ? 1 : -1) * VALUES[p.type] : 0), 0);
const uciOf = (m) => m.from + m.to + (m.promotion ?? '');

let failed = 0;
const problems = [];
for (const t of TRICKS) {
  const errs = [];
  const c = new Chess(t.fen);
  const fens = [c.fen()];
  const ucis = [];
  try {
    for (const san of t.moves) { const m = c.move(san); ucis.push(uciOf(m)); fens.push(c.fen()); }
  } catch (e) { errs.push(`illegal move: ${e.message}`); }
  if (!errs.length) {
    // whose move is each ply?
    const colorAt = (i) => new Chess(fens[i]).turn();
    if (colorAt(t.keyFrom) !== t.side) errs.push(`keyFrom ply ${t.keyFrom} is not ${t.side}'s move`);
    // goal
    if (t.goal.type === 'mate' && !c.isCheckmate()) errs.push('final position is not checkmate');
    if (t.goal.type === 'promote' && !t.moves[t.moves.length - 1].includes('=')) errs.push('last move is not a promotion');
    if (t.goal.type === 'material') {
      const gain = material(c, t.side) - material(new Chess(fens[t.keyFrom]), t.side);
      if (gain < t.goal.min) errs.push(`material gain ${gain} < ${t.goal.min}`);
    }
    if (t.goal.type === 'eval' || t.goal.type === 'draw' || t.goal.type === 'material' || t.goal.type === 'promote') {
      if (!c.isGameOver()) {
        const { score } = await evaluate(c.fen());
        const forSide = c.turn() === t.side ? score : -score;
        if (t.goal.type === 'draw' && Math.abs(forSide) > 100) errs.push(`expected a draw, final eval ${forSide}`);
        if (t.goal.type === 'eval' && forSide < t.goal.min) errs.push(`final eval ${forSide} < ${t.goal.min}`);
        if ((t.goal.type === 'material' || t.goal.type === 'promote') && forSide < 150) errs.push(`final eval only ${forSide} for ${t.side}`);
      }
    }
    // Stockfish checks every key move of the trickster
    for (let i = t.keyFrom; i < t.moves.length; i++) {
      if (colorAt(i) !== t.side) continue;
      const best = await evaluate(fens[i]);
      const played = await evaluate(fens[i], ucis[i]);
      const loss = best.score - played.score;
      const ok = best.best === ucis[i] || loss <= 80 || played.score >= 99000 || (t.goal.type !== 'draw' && played.score >= 300);
      if (!ok) errs.push(`ply ${i} ${t.moves[i]}: best ${best.best} (${best.score}) vs played ${played.score}`);
    }
  }
  if (errs.length) { failed++; problems.push(`✗ ${t.id}: ${errs.join(' | ')}`); console.log(`  ✗ ${t.name}\n      ${errs.join('\n      ')}`); }
  else console.log(`  ✓ ${t.name}`);
}
sf.kill();
console.log(`\n${TRICKS.length - failed}/${TRICKS.length} tricks verified (depth ${DEPTH})`);
process.exit(failed ? 1 : 0);
