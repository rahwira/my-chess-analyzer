import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Empty, PageHeader } from '../components/ui';
import { CLASS_INFO, CLASS_ORDER } from '../lib/review';
import { useData } from './useData';

const tip = { contentStyle: { background: '#212c66', border: '1px solid #4352a3', borderRadius: 10, fontSize: 12 }, labelStyle: { color: '#cbd5e1' } };
const axis = { tick: { fill: '#64748b', fontSize: 11 }, axisLine: false, tickLine: false } as const;

export default function Progress() {
  const data = useData();
  if (!data) return <div className="text-slate-400 p-6">Loading…</div>;
  const { stats } = data;
  const results = [
    { name: 'Wins', value: stats.wins, color: '#ffc93c' },
    { name: 'Draws', value: stats.draws, color: '#64748b' },
    { name: 'Losses', value: stats.losses, color: '#ef4444' },
  ].filter((r) => r.value > 0);
  const quality = CLASS_ORDER.map((c) => ({ name: CLASS_INFO[c].label, value: stats.moveCounts[c], color: CLASS_INFO[c].color }));
  const trend = stats.trend.map((t, i) => ({ ...t, n: `#${i + 1} ${t.label}` }));

  return (
    <div>
      <PageHeader title="My Progress" subtitle="Charts from your reviewed games. Mark which side you played on each game so it counts." />
      {stats.myGames === 0 ? (
        <Empty title="Nothing to show yet" action={<a href="#/play" className="btn-primary">Play a game</a>}>
          Play against Stockfish (your side is saved automatically) or import a PGN and choose “I played as”. Then run Game Review.
        </Empty>
      ) : (
        <div className="grid lg:grid-cols-2 gap-5">
          <div className="card p-4">
            <div className="label mb-2">Results ({stats.myGames} games)</div>
            {results.length === 0 ? <p className="text-sm text-slate-400">No finished games yet.</p> : (
              <div className="h-56">
                <ResponsiveContainer>
                  <PieChart>
                    <Pie data={results} dataKey="value" nameKey="name" innerRadius="55%" outerRadius="85%" paddingAngle={2} stroke="none" isAnimationActive={false}>
                      {results.map((r) => <Cell key={r.name} fill={r.color} />)}
                    </Pie>
                    <Tooltip {...tip} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="card p-4">
            <div className="label mb-2">Move quality (all your reviewed moves)</div>
            {stats.reviewedMyGames === 0 ? <p className="text-sm text-slate-400">Run Game Review on one of your games first.</p> : (
              <div className="h-56">
                <ResponsiveContainer>
                  <BarChart data={quality} margin={{ left: -20, right: 8 }}>
                    <CartesianGrid stroke="#1c2940" vertical={false} />
                    <XAxis dataKey="name" {...axis} interval={0} tick={{ fill: '#64748b', fontSize: 10 }} />
                    <YAxis allowDecimals={false} {...axis} />
                    <Tooltip {...tip} cursor={{ fill: '#1c2940' }} />
                    <Bar dataKey="value" name="Moves" radius={[6, 6, 0, 0]} isAnimationActive={false}>
                      {quality.map((q) => <Cell key={q.name} fill={q.color} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="card p-4 lg:col-span-2">
            <div className="label mb-2">Accuracy per reviewed game</div>
            {trend.length === 0 ? <p className="text-sm text-slate-400">Review your games to build this chart.</p> : (
              <div className="h-64" data-testid="accuracy-chart">
                <ResponsiveContainer>
                  <LineChart data={trend} margin={{ left: -20, right: 12, top: 8 }}>
                    <CartesianGrid stroke="#1c2940" vertical={false} />
                    <XAxis dataKey="n" {...axis} />
                    <YAxis domain={[0, 100]} {...axis} />
                    <Tooltip {...tip} />
                    <Line type="monotone" dataKey="accuracy" name="Accuracy" stroke="#7cc4ff" strokeWidth={2.5} dot={{ r: 4, fill: '#7cc4ff' }} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="card p-4 lg:col-span-2">
            <div className="label mb-2">Errors per game</div>
            {trend.length === 0 ? <p className="text-sm text-slate-400">Review your games to build this chart.</p> : (
              <div className="h-64">
                <ResponsiveContainer>
                  <BarChart data={trend} margin={{ left: -20, right: 12, top: 8 }}>
                    <CartesianGrid stroke="#1c2940" vertical={false} />
                    <XAxis dataKey="n" {...axis} />
                    <YAxis allowDecimals={false} {...axis} />
                    <Tooltip {...tip} cursor={{ fill: '#1c2940' }} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="inaccuracies" name="Inaccuracies" stackId="a" fill={CLASS_INFO.inaccuracy.color} isAnimationActive={false} />
                    <Bar dataKey="mistakes" name="Mistakes" stackId="a" fill={CLASS_INFO.mistake.color} isAnimationActive={false} />
                    <Bar dataKey="blunders" name="Blunders" stackId="a" fill={CLASS_INFO.blunder.color} radius={[6, 6, 0, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
