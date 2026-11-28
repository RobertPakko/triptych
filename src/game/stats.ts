import { MAX_SCORE, ROUNDS_PER_DAY, todayKey, totalScore } from './puzzles';
import type { GameProgress } from './types';

export interface Stats {
  played: number;
  average: number;
  best: number;
  perfect: number;
  /** Consecutive days, ending today or yesterday, finished on the day itself. */
  currentStreak: number;
  maxStreak: number;
  artistAccuracy: number;
  movementAccuracy: number;
  /** Games per final score, index 0..MAX_SCORE. */
  distribution: number[];
}

const DAY_MS = 86_400_000;
const dayIndex = (key: string) => Math.round(Date.parse(`${key}T00:00:00Z`) / DAY_MS);

export const isFinished = (p: GameProgress) => p.results.length >= ROUNDS_PER_DAY;

/**
 * Archive games count toward everything but streaks: a streak is days the puzzle was finished
 * on its own day. Games saved before `finishedOn` existed are assumed to have been.
 */
const onTheDay = (p: GameProgress) => (p.finishedOn ?? p.date) === p.date;

export function computeStats(games: GameProgress[], today = todayKey()): Stats {
  const done = games.filter(isFinished);
  const scores = done.map((g) => totalScore(g.results));
  const rounds = done.flatMap((g) => g.results);

  const distribution = Array.from({ length: MAX_SCORE + 1 }, () => 0);
  scores.forEach((s) => distribution[s]++);

  const streakDays = new Set(done.filter(onTheDay).map((g) => dayIndex(g.date)));
  let maxStreak = 0;
  for (const d of streakDays) {
    if (streakDays.has(d - 1)) continue; // only count from the start of each run
    let len = 1;
    while (streakDays.has(d + len)) len++;
    maxStreak = Math.max(maxStreak, len);
  }
  // Today's puzzle not done yet doesn't break the streak until tomorrow.
  let cursor = streakDays.has(dayIndex(today)) ? dayIndex(today) : dayIndex(today) - 1;
  let currentStreak = 0;
  while (streakDays.has(cursor)) {
    currentStreak++;
    cursor--;
  }

  const pct = (n: number) => (rounds.length ? Math.round((n / rounds.length) * 100) : 0);
  return {
    played: done.length,
    average: scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0,
    best: scores.length ? Math.max(...scores) : 0,
    perfect: scores.filter((s) => s === MAX_SCORE).length,
    currentStreak,
    maxStreak,
    artistAccuracy: pct(rounds.filter((r) => r.artistCorrect).length),
    movementAccuracy: pct(rounds.filter((r) => r.movementCorrect).length),
    distribution,
  };
}
