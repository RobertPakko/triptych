import { MAX_SCORE } from './puzzles';
import type { GameProgress } from './types';

/**
 * How everyone else did. Finished games are recorded in a Supabase table (`triptych_scores`,
 * defined in the star-voting repo's migrations, whose project this borrows) through two RPCs;
 * nothing else about the player leaves the device. Without the env vars the feature is off.
 */
const BASE = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
export const communityEnabled = Boolean(BASE && KEY);

export interface Community {
  players: number;
  /** Games per final score, indexed by half points: 0..MAX_SCORE * 2. */
  distribution: number[];
  /** Games that got each answer right: [round 1 artist, round 1 movement, round 2 artist, …]. */
  correct: number[];
}

const PLAYER_KEY = 'triptych:player:v1';
// v2 with the schedule restart (see storage.ts), so a date sent for an old puzzle is sent again.
const SENT_KEY = 'triptych:sent:v2';

/** A random id per device, so replaying a puzzle from the archive doesn't count twice. */
function playerId(): string {
  let id = localStorage.getItem(PLAYER_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(PLAYER_KEY, id);
  }
  return id;
}

const sentDates = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(SENT_KEY) ?? '[]') as string[];
  } catch {
    return [];
  }
};

async function rpc<T>(fn: string, body: object): Promise<T> {
  const res = await fetch(`${BASE}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: KEY!, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${fn}: ${res.status}`);
  return (res.status === 204 ? undefined : await res.json()) as T;
}

async function submit(progress: GameProgress): Promise<void> {
  if (sentDates().includes(progress.date)) return;
  await rpc('triptych_submit_score', {
    p_date: progress.date,
    p_player: playerId(),
    p_correct: progress.results.flatMap((r) => [r.artistCorrect, r.movementCorrect]),
    p_close: progress.results.map((r) => !!r.movementClose),
  });
  localStorage.setItem(SENT_KEY, JSON.stringify([...sentDates(), progress.date]));
}

interface Summary {
  players: number;
  /** Games per final score, keyed by half points ("7" is 3.5). */
  half_points: Record<string, number>;
  correct: number[];
}

async function fetchCommunity(progress: GameProgress): Promise<Community> {
  // Record this game first so the numbers include it. A failed submit (offline, say) still
  // shows everyone else; the next visit to the score screen tries again.
  await submit(progress).catch(() => {});
  const s = await rpc<Summary>('triptych_score_summary', { p_date: progress.date });
  return {
    players: s.players,
    distribution: Array.from({ length: MAX_SCORE * 2 + 1 }, (_, i) => s.half_points[i] ?? 0),
    correct: s.correct,
  };
}

const cache = new Map<string, Promise<Community>>();

/**
 * Records a finished game and fetches its puzzle's numbers, once per page load. Called as the
 * last round is answered, so the result is usually ready before the score screen opens.
 */
export function loadCommunity(progress: GameProgress): Promise<Community> {
  if (!communityEnabled) return Promise.reject(new Error('community scores are not configured'));
  let p = cache.get(progress.date);
  if (!p) {
    p = fetchCommunity(progress);
    p.catch(() => cache.delete(progress.date));
    cache.set(progress.date, p);
  }
  return p;
}

/** Share of players who scored at least `score`, and who scored below it, as 0..1. */
export function standing(c: Community, score: number): { atLeast: number; below: number } {
  const below = c.distribution.slice(0, score * 2).reduce((a, b) => a + b, 0);
  const total = Math.max(1, c.players);
  return { atLeast: (c.players - below) / total, below: below / total };
}
