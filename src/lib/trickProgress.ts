// Which tricks were completed in "Try it yourself" (saved on this device).
const LEARNED_KEY = 'mca-tricks-learned';
export function learnedTricks(): string[] {
  try { return JSON.parse(localStorage.getItem(LEARNED_KEY) ?? '[]'); } catch { return []; }
}
export function markLearned(id: string): void {
  try { localStorage.setItem(LEARNED_KEY, JSON.stringify([...new Set([...learnedTricks(), id])])); } catch { /* ignore */ }
}
