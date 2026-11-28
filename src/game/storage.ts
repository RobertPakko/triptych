import type { GameProgress } from './types';

const KEY = 'triptych:progress:v1';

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
