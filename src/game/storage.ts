import type { GameProgress } from './types';

// v2: the schedule restarted at #1 on 2026-12-04 with new puzzles, so games saved under v1
// belong to puzzles that no longer exist. Drop them rather than show old scores on new days.
const KEY = 'triptych:progress:v2';
try {
  localStorage.removeItem('triptych:progress:v1');
} catch {
  // Storage unavailable (private mode, say): nothing to clean up.
}

type Store = Record<string, GameProgress>;

function readAll(): Store {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Store;
  } catch {
    return {};
  }
}

export function loadProgress(date: string): GameProgress {
  return readAll()[date] ?? { date, results: [] };
}

export function saveProgress(progress: GameProgress): void {
  const all = readAll();
  all[progress.date] = progress;
  localStorage.setItem(KEY, JSON.stringify(all));
}

/** Every game played on this device — the stats and archive pages read this. */
export function allProgress(): GameProgress[] {
  return Object.values(readAll());
}
