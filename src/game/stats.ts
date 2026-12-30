import { isPerfect, MAX_SCORE, ROUNDS_PER_DAY, todayKey, totalScore } from './puzzles';
import type { GameProgress } from './types';

export interface Stats {
  played: number;
  average: number;
  best: number;
  perfect: number;
  /** Consecutive puzzle days finished, ending today or yesterday. Archive catch-up counts. */
  currentStreak: number;
  maxStreak: number;
  artistAccuracy: number;
  movementAccuracy: number;
  /** Games per final score, index 0..MAX_SCORE; a half counts with the whole score below it. */
  distribution: number[];
}

const DAY_MS = 86_400_000;
const dayIndex = (key: string) => Math.round(Date.parse(`${key}T00:00:00Z`) / DAY_MS);

export const isFinished = (p: GameProgress) => p.results.length >= ROUNDS_PER_DAY;

export function computeStats(games: GameProgress[], today = todayKey()): Stats {
  const done = games.filter(isFinished);
  const scores = done.map((g) => totalScore(g.results));
  const rounds = done.flatMap((g) => g.results);
  // Rounds with no artist offered no bonus, so they don't count against artist accuracy.
  const artistRounds = rounds.filter((r) => !r.noArtist);

  const distribution = Array.from({ length: MAX_SCORE + 1 }, () => 0);
  scores.forEach((s) => distribution[Math.floor(s)]++);

  // A streak is a run of consecutive puzzle dates finished, whenever they were played, so
  // catching up on a missed day from the archive keeps the streak alive.
  const streakDays = new Set(done.map((g) => dayIndex(g.date)));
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
    perfect: done.filter((g) => isPerfect(g.results)).length,
    currentStreak,
    maxStreak,
    artistAccuracy: artistRounds.length ? Math.round((artistRounds.filter((r) => r.artistCorrect).length / artistRounds.length) * 100) : 0,
    movementAccuracy: pct(rounds.filter((r) => r.movementCorrect).length),
    distribution,
  };
}
