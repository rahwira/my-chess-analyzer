import { useRef, useState } from 'react';
import { Chess, DEFAULT_POSITION, validateFen, type Square } from 'chess.js';
import { Board, EvalBar, type Arrow } from '../components/Board';
import { EngineLinesPanel, useLiveAnalysis } from '../components/EngineLines';
import { PageHeader, useApp } from '../components/ui';

/** Free analysis board: paste any FEN, move pieces for both sides, see Stockfish's lines. */
export default function Analyze({ initialFen }: { initialFen?: string | null }) {
  const { settings, updateSettings, toast } = useApp();
  const start = initialFen && validateFen(initialFen).ok ? initialFen : DEFAULT_POSITION;
  const chessRef = useRef(new Chess(start));
  const [fen, setFen] = useState(start);
  const [input, setInput] = useState(start);
  const [flipped, setFlipped] = useState(false);
  const [on, setOn] = useState(true);
  const live = useLiveAnalysis(fen, on, settings.liveDepth, settings.multiPv);

  function load(f: string) {
    const v = validateFen(f.trim());
    if (!v.ok) { toast('Invalid FEN: ' + v.error, 'err'); return; }
    chessRef.current = new Chess(f.trim());
    setFen(chessRef.current.fen());
    setInput(chessRef.current.fen());
  }
  function drop(from: string, to: string | null): boolean {
    if (!to) return false;
    try {
      chessRef.current.move({ from: from as Square, to: to as Square, promotion: 'q' });
    } catch { return false; }
    setFen(chessRef.current.fen());
    setInput(chessRef.current.fen());
    return true;
  }
  const arrows: Arrow[] = live.lines.slice(0, 3).filter((l) => l.pv[0]).map((l, i) => ({
    startSquare: l.pv[0].slice(0, 2), endSquare: l.pv[0].slice(2, 4),
    color: ['rgba(56,189,248,0.85)', 'rgba(56,189,248,0.45)', 'rgba(56,189,248,0.25)'][i],
  }));

  return (
    <div>
      <PageHeader title="Analysis Board" subtitle="Paste a FEN or move pieces for both sides. Stockfish shows its best lines." right={<a href="#/review" className="btn-ghost">← Games</a>} />
      <div className="grid lg:grid-cols-[minmax(0,1fr)_380px] gap-5 items-start">
        <div>
          <div className="mx-auto w-full max-w-[min(100%,calc(100vh-200px))] flex gap-2">
            <EvalBar score={live.lines[0]?.score ?? null} flipped={flipped} loading={live.running} />
            <div className="flex-1 min-w-0">
              <Board id="analyze-board" fen={fen} boardOrientation={flipped ? 'black' : 'white'} arrows={arrows}
                onPieceDrop={({ sourceSquare, targetSquare }) => drop(sourceSquare, targetSquare)} />
            </div>
          </div>
          <div className="mx-auto w-full max-w-[min(100%,calc(100vh-200px))] grid grid-cols-3 gap-2 mt-3">
            <button className="btn-ghost" onClick={() => { chessRef.current.undo(); setFen(chessRef.current.fen()); setInput(chessRef.current.fen()); }}>↶ Undo</button>
            <button className="btn-ghost" onClick={() => load(DEFAULT_POSITION)}>Reset</button>
            <button className="btn-ghost" onClick={() => setFlipped((f) => !f)}>⇅ Flip</button>
          </div>
        </div>
        <div className="flex flex-col gap-4">
          <div className="card p-4 space-y-2">
            <div className="label">FEN</div>
            <textarea className="input w-full h-20 font-mono text-xs" value={input} onChange={(e) => setInput(e.target.value)} data-testid="fen-input" />
            <div className="flex gap-2">
              <button className="btn-primary flex-1" onClick={() => load(input)} data-testid="load-fen">Load position</button>
              <button className="btn-ghost" onClick={() => navigator.clipboard?.writeText(fen).then(() => toast('FEN copied'))}>Copy</button>
            </div>
          </div>
          <div className="card p-4 grid grid-cols-2 gap-3">
            <label className="text-xs text-slate-400">Depth
              <select className="input w-full mt-1" value={settings.liveDepth} onChange={(e) => updateSettings({ liveDepth: Number(e.target.value) })}>
                {[10, 12, 14, 16, 18, 20, 22, 24].map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </label>
            <label className="text-xs text-slate-400">Lines (MultiPV)
              <select className="input w-full mt-1" value={settings.multiPv} onChange={(e) => updateSettings({ multiPv: Number(e.target.value) })}>
                {[1, 2, 3, 4, 5].map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </label>
            <button className={on ? 'btn-ghost col-span-2' : 'btn-primary col-span-2'} onClick={() => setOn((v) => !v)}>{on ? 'Turn engine off' : 'Turn engine on'}</button>
          </div>
          {on && <EngineLinesPanel fen={fen} live={live} />}
        </div>
      </div>
    </div>
  );
}
