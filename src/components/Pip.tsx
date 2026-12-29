// Pip — the app's own pawn mascot (original drawing). Moods change the face.
import type { ReactNode } from 'react';

export type PipMood = 'happy' | 'wow' | 'think' | 'cheer' | 'oops';

export function Pip({ mood = 'happy', size = 72, bob = false }: { mood?: PipMood; size?: number; bob?: boolean }) {
  const ink = '#131a42';
  return (
    <svg viewBox="0 0 120 140" width={size} height={size * (140 / 120)} className={bob ? 'animate-bob' : ''} aria-hidden="true">
      {/* arms (raised when cheering) */}
      {mood === 'cheer' ? (
        <g stroke={ink} strokeWidth="5" strokeLinecap="round" fill="none">
          <path d="M30 78 L14 52" /><path d="M90 78 L106 52" />
        </g>
      ) : (
        <g stroke={ink} strokeWidth="5" strokeLinecap="round" fill="none">
          <path d="M30 84 L18 98" /><path d="M90 84 L102 98" />
        </g>
      )}
      {/* base */}
      <rect x="18" y="112" width="84" height="20" rx="10" fill="#ffc93c" stroke={ink} strokeWidth="5" />
      {/* body */}
      <path d="M34 112 C38 92 44 80 46 70 L74 70 C76 80 82 92 86 112 Z" fill="#fff4dc" stroke={ink} strokeWidth="5" strokeLinejoin="round" />
      {/* collar */}
      <rect x="36" y="62" width="48" height="14" rx="7" fill="#7cc4ff" stroke={ink} strokeWidth="5" />
      {/* head */}
      <circle cx="60" cy="38" r="28" fill="#fff4dc" stroke={ink} strokeWidth="5" />
      {/* cheeks */}
      <circle cx="42" cy="46" r="5" fill="#ff9e9e" opacity="0.8" />
      <circle cx="78" cy="46" r="5" fill="#ff9e9e" opacity="0.8" />
      <Face mood={mood} ink={ink} />
    </svg>
  );
}

function Face({ mood, ink }: { mood: PipMood; ink: string }) {
  switch (mood) {
    case 'wow':
      return (<g fill={ink}><circle cx="50" cy="34" r="4.5" /><circle cx="70" cy="34" r="4.5" /><ellipse cx="60" cy="50" rx="5" ry="6" />
        <path d="M43 24 L55 22 M65 22 L77 24" stroke={ink} strokeWidth="3.5" strokeLinecap="round" /></g>);
    case 'think':
      return (<g fill={ink}><circle cx="53" cy="33" r="4" /><circle cx="73" cy="33" r="4" />
        <path d="M52 50 L68 48" stroke={ink} strokeWidth="4" strokeLinecap="round" /></g>);
    case 'oops':
      return (<g fill={ink}><path d="M45 34 Q50 30 55 34 M65 34 Q70 30 75 34" stroke={ink} strokeWidth="4" fill="none" strokeLinecap="round" />
        <path d="M52 52 Q60 46 68 52" stroke={ink} strokeWidth="4" fill="none" strokeLinecap="round" /></g>);
    case 'cheer':
      return (<g fill={ink}><path d="M45 34 Q50 28 55 34 M65 34 Q70 28 75 34" stroke={ink} strokeWidth="4" fill="none" strokeLinecap="round" />
        <path d="M48 45 Q60 60 72 45 Z" fill={ink} /></g>);
    default:
      return (<g fill={ink}><circle cx="50" cy="34" r="4.5" /><circle cx="70" cy="34" r="4.5" />
        <path d="M50 47 Q60 55 70 47" stroke={ink} strokeWidth="4" fill="none" strokeLinecap="round" /></g>);
  }
}

/** Pip with a speech bubble. */
export function PipSays({ mood = 'happy', children, size = 64, testid }: { mood?: PipMood; children: ReactNode; size?: number; testid?: string }) {
  return (
    <div className="flex items-end gap-2" data-testid={testid}>
      <div className="shrink-0"><Pip mood={mood} size={size} bob /></div>
      <div key={String(children)} className="relative animate-pop bg-[#fff4dc] text-ink-950 rounded-[18px] rounded-bl-[6px] px-4 py-2.5 text-[15px] font-bold leading-snug shadow-[0_3px_0_rgb(0_0_0/0.25)] mb-3">
        {children}
      </div>
    </div>
  );
}
