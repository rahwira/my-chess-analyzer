import { Area, AreaChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis, ReferenceDot } from 'recharts';
import type { GameReview } from '../lib/review';
import { CLASS_INFO } from '../lib/review';
import { formatScore, scoreToPawns } from '../lib/uci';

/** Evaluation graph: above the middle line = White is better, below = Black is better. */
export function EvalGraph({ review, current, onSelect }: { review: GameReview; current: number; onSelect: (ply: number) => void }) {
  const data = review.positions.map((p, i) => ({
    i,
    v: scoreToPawns(p.score, 8),
    label: formatScore(p.score),
    move: i === 0 ? 'Start' : `${Math.ceil(review.moves[i - 1].ply / 2)}${review.moves[i - 1].color === 'w' ? '.' : '...'} ${review.moves[i - 1].san}`,
  }));
  const max = Math.max(...data.map((d) => d.v), 0.01);
  const min = Math.min(...data.map((d) => d.v), -0.01);
  const off = max / (max - min); // where 0 sits in the gradient
  const marks = review.moves
    .map((m, idx) => ({ m, i: idx + 1 }))
    .filter(({ m }) => m.classification === 'blunder' || m.classification === 'mistake' || m.classification === 'great');

  return (
    <div className="h-36 sm:h-44 w-full" data-testid="eval-graph">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={data}
          margin={{ top: 6, right: 8, bottom: 0, left: -24 }}
          onClick={(e) => { const idx = (e as { activeTooltipIndex?: number | string } | null)?.activeTooltipIndex; if (idx !== undefined && idx !== null) onSelect(Number(idx)); }}
        >
          <defs>
            <linearGradient id="evalFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset={off} stopColor="#e2e8f0" stopOpacity={0.9} />
              <stop offset={off} stopColor="#131a42" stopOpacity={0.9} />
            </linearGradient>
          </defs>
          <XAxis dataKey="i" hide />
          <YAxis domain={[-8, 8]} ticks={[-8, -4, 0, 4, 8]} tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} />
          <Tooltip
            cursor={{ stroke: '#7cc4ff', strokeWidth: 1 }}
            contentStyle={{ background: '#212c66', border: '1px solid #4352a3', borderRadius: 10, fontSize: 12 }}
            labelFormatter={() => ''}
            formatter={(_v, _n, item) => [(item.payload as { label: string }).label, (item.payload as { move: string }).move]}
          />
          <ReferenceLine y={0} stroke="#475569" />
          <ReferenceLine x={current} stroke="#ffc93c" strokeWidth={2} />
          <Area type="monotone" dataKey="v" stroke="#94a3b8" strokeWidth={1.5} fill="url(#evalFill)" isAnimationActive={false} baseValue={0} />
          {marks.map(({ m, i }) => (
            <ReferenceDot key={i} x={i} y={data[i].v} r={4} fill={CLASS_INFO[m.classification].color} stroke="#131a42" />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
