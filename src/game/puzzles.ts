import bundle from '../data/puzzles.json';
import artistsData from '../data/artists.json';
import movementsData from '../data/movements.json';
import type { Day, Option, PuzzleBundle, Round, RoundResult } from './types';

const puzzles = bundle as PuzzleBundle;
export const artists = artistsData as Option[];
export const movements = movementsData as Option[];

export const ROUNDS_PER_DAY = 5;
export const MAX_SCORE = ROUNDS_PER_DAY * 2;

/** The player's local calendar date as YYYY-MM-DD (puzzles roll over at local midnight). */
export function todayKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const dayNumber = (key: string) => Math.round(Date.parse(`${key}T00:00:00Z`) / 86_400_000);

/** 1-based puzzle number (Triptych #1, #2, …). */
export function puzzleNumber(date: string): number {
  return dayNumber(date) - dayNumber(puzzles.startDate) + 1;
}

export function getDay(date: string): Day | undefined {
  return puzzles.days.find((d) => d.date === date);
}

/** Past and present days, newest first — what the archive can offer. */
export function availableDays(today = todayKey()): Day[] {
  return puzzles.days.filter((d) => d.date <= today).reverse();
}

export function scoreRound(round: Round, artistGuess: string, movementGuess: string): RoundResult {
  return {
    artistGuess,
    movementGuess,
    artistCorrect: !!round.artist && artistGuess === round.artist.id,
    movementCorrect: round.accept.includes(movementGuess),
    ...(round.close.includes(movementGuess) && { movementClose: true }),
    ...(!round.artist && { noArtist: true }),
  };
}

/** A round's movement points: 1, or a half for a near miss. */
export const movementPoints = (r: RoundResult) => (r.movementCorrect ? 1 : r.movementClose ? 0.5 : 0);

export const totalScore = (results: RoundResult[]) => movementScore(results) + bonusScore(results);

/** Every movement right, and every artist that was asked for. */
export const isPerfect = (results: RoundResult[]) =>
  results.length >= ROUNDS_PER_DAY && results.every((r) => r.movementCorrect && (r.artistCorrect || r.noArtist));

/** Movement points: the headline score, out of ROUNDS_PER_DAY. */
export const movementScore = (results: RoundResult[]) => results.reduce((s, r) => s + movementPoints(r), 0);

/** A score for display: 3.5 is "3½". */
export const formatScore = (score: number) => `${Math.floor(score) || (score % 1 ? '' : 0)}${score % 1 ? '½' : ''}`;

/** Artists right: bonus stars on top of the headline score. */
export const bonusScore = (results: RoundResult[]) => results.filter((r) => r.artistCorrect).length;

/** "3½/5 ★★": movement points out of five, then a star per bonus artist. */
export function scoreLabel(results: RoundResult[]): string {
  const stars = '★'.repeat(bonusScore(results));
  return `${formatScore(movementScore(results))}/${ROUNDS_PER_DAY}${stars ? ` ${stars}` : ''}`;
}

export function shareText(date: string, results: RoundResult[]): string {
  const sq = (r: RoundResult) => (r.movementCorrect ? '🟩' : r.movementClose ? '🟨' : '🟥');
  const rows = results.map((r) => `${sq(r)}${r.artistCorrect ? '⭐' : r.noArtist ? '➖' : '⬜'}`).join('\n');
  return `Triptych #${puzzleNumber(date)}: ${scoreLabel(results)}\n${rows}\n${location.origin}${location.pathname}`;
}

/** A work's year for display: negative years are BC. */
export const formatYear = (year: number) => (year < 0 ? `${-year} BC` : String(year));

/** Commons thumbnail URL at a given width. */
export const thumb = (image: string, width: number) => `${image}?width=${width}`;
