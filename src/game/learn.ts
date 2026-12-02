import learnData from '../data/learn.json';
import { availableDays, todayKey } from './puzzles';
import { loadProgress } from './storage';
import type { Work } from './types';

export interface LearnWork extends Work {
  artist: string;
  /** Pixel size of the Commons original (or a thumbnail of it): only the ratio matters. */
  width: number;
  height: number;
}

export interface LearnMovement {
  id: string;
  name: string;
  slug: string;
  era: string;
  summary: string;
  /** Things to look for, one short phrase each. */
  cues: string[];
  /** The movements it is most often mistaken for, and how to tell them apart. */
  mistakes: { vs: string; text: string }[];
  /** 4 to 6 iconic examples; the first hangs on the salon wall. */
  works: LearnWork[];
}

/** Every movement on the Learn page, in rough chronological order. */
export const learnMovements = learnData as LearnMovement[];

export const learnById = (id: string) => learnMovements.find((m) => m.id === id);

/** The movement's English Wikipedia article, found through its Wikidata item. */
export const wikipediaUrl = (id: string) => `https://www.wikidata.org/wiki/Special:GoToLinkedPage/enwiki/${id}`;

/**
 * Paintings the player might still be guessing: every unanswered round of today's puzzle (even
 * before they start it) and of any archive game they've left half-finished.
 */
export function unplayed(today = todayKey()): { works: Set<string>; artists: Set<string> } {
  const works = new Set<string>();
  const artists = new Set<string>();
  for (const day of availableDays(today)) {
    const answered = loadProgress(day.date).results.length;
    if (answered >= day.rounds.length || (answered === 0 && day.date !== today)) continue;
    for (const round of day.rounds.slice(answered)) {
      round.works.forEach((w) => works.add(w.id));
      artists.add(round.artist.name);
    }
  }
  return { works, artists };
}

/**
 * The movement as the player may see it: without those paintings, and led by a painting by
 * some other artist where it can be, so the wall doesn't hint at an open round's answer.
 * Undefined if nothing is left to show.
 */
export function withoutUnplayed(movement: LearnMovement, hidden = unplayed()): LearnMovement | undefined {
  const works = movement.works.filter((w) => !hidden.works.has(w.id));
  const cover = works.find((w) => !hidden.artists.has(w.artist)) ?? works[0];
  if (!cover) return undefined;
  return { ...movement, works: [cover, ...works.filter((w) => w !== cover)] };
}
