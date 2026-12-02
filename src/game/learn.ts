import learnData from '../data/learn.json';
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
  /** How it differs from the movements it is most often mistaken for. */
  contrast: string;
  /** 4 to 6 iconic examples; the first hangs on the salon wall. */
  works: LearnWork[];
}

/** Every movement on the Learn page, in rough chronological order. */
export const learnMovements = learnData as LearnMovement[];

export const learnById = (id: string) => learnMovements.find((m) => m.id === id);
export const learnBySlug = (slug: string) => learnMovements.find((m) => m.slug === slug);

/** The movement's English Wikipedia article, found through its Wikidata item. */
export const wikipediaUrl = (id: string) => `https://www.wikidata.org/wiki/Special:GoToLinkedPage/enwiki/${id}`;
