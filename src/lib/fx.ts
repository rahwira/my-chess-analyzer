// Little surprises: confetti and sound effects. Both are tiny and need no files.
// Confetti is skipped when the device asks for reduced motion; sounds can be muted.

let soundOn = true;
export function setSoundEnabled(on: boolean) { soundOn = on; }

let ctx: AudioContext | null = null;
function audio(): AudioContext | null {
  if (!soundOn) return null;
  try {
    ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch { return null; }
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.12) {
  const a = audio();
  if (!a) return;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, a.currentTime + start);
  g.gain.setValueAtTime(0.0001, a.currentTime + start);
  g.gain.exponentialRampToValueAtTime(vol, a.currentTime + start + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + start + dur);
  o.connect(g).connect(a.destination);
  o.start(a.currentTime + start);
  o.stop(a.currentTime + start + dur + 0.02);
}

export type Sound = 'move' | 'capture' | 'check' | 'win' | 'lose' | 'sticker' | 'promote';
export function play(s: Sound) {
  switch (s) {
    case 'move': tone(520, 0, 0.07, 'triangle', 0.1); break;
    case 'capture': tone(220, 0, 0.09, 'square', 0.07); tone(330, 0.05, 0.08, 'triangle', 0.09); break;
    case 'check': tone(880, 0, 0.09, 'triangle'); tone(1175, 0.1, 0.12, 'triangle'); break;
    case 'promote': [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.07, 0.12, 'triangle')); break;
    case 'win': [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i * 0.11, i === 5 ? 0.4 : 0.14, 'triangle', 0.13)); break;
    case 'lose': [392, 349, 330].forEach((f, i) => tone(f, i * 0.16, 0.2, 'sine', 0.1)); break;
    case 'sticker': [784, 1175, 1568].forEach((f, i) => tone(f, i * 0.08, 0.14, 'sine', 0.11)); break;
  }
}

/** Sound for a chess.js move result. */
export function moveSound(m: { captured?: string; promotion?: string; san: string }) {
  if (m.san.includes('#')) return; // the win/lose sound follows
  if (m.promotion) play('promote');
  else if (m.san.includes('+')) play('check');
  else if (m.captured) play('capture');
  else play('move');
}

const COLORS = ['#ffc93c', '#34d399', '#ff7a6b', '#7cc4ff', '#ffffff', '#c4a7ff'];

export function confetti(pieces = 140) {
  if (typeof window === 'undefined' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const c = document.createElement('canvas');
  c.setAttribute('aria-hidden', 'true');
  c.dataset.testid = 'confetti';
  Object.assign(c.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '60' });
  document.body.appendChild(c);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = (c.width = window.innerWidth * dpr), H = (c.height = window.innerHeight * dpr);
  const g = c.getContext('2d')!;
  const parts = Array.from({ length: pieces }, () => ({
    x: W / 2 + (Math.random() - 0.5) * W * 0.3, y: H * 0.35,
    vx: (Math.random() - 0.5) * 18 * dpr, vy: (-Math.random() * 16 - 6) * dpr,
    r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.3,
    w: (6 + Math.random() * 6) * dpr, h: (8 + Math.random() * 8) * dpr,
    color: COLORS[(Math.random() * COLORS.length) | 0],
  }));
  const t0 = performance.now();
  const step = (t: number) => {
    const age = t - t0;
    g.clearRect(0, 0, W, H);
    for (const p of parts) {
      p.vy += 0.45 * dpr; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      g.save(); g.translate(p.x, p.y); g.rotate(p.r);
      g.globalAlpha = Math.max(0, 1 - age / 2600);
      g.fillStyle = p.color; g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      g.restore();
    }
    if (age < 2600) requestAnimationFrame(step); else c.remove();
  };
  requestAnimationFrame(step);
}
