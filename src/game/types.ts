export interface Work {
  id: string;
  title: string;
  year: number | null;
  /** Commons Special:FilePath URL; append ?width=N for a thumbnail. */
  image: string;
  /** Commons file page, for attribution. */
  source: string;
}

export interface Round {
  /** Null for anonymous, ancient or folk work: the round has no bonus question. */
  artist: { id: string; name: string } | null;
  movement: { id: string; name: string };
  /** Movement QIDs counted as a correct guess. */
  accept: string[];
  /** Movement QIDs close enough for half a point: the answer's common mistakes in the museum. */
  close: string[];
  works: Work[];
  fact: string;
}

export interface Day {
  date: string;
  rounds: Round[];
}

export interface PuzzleBundle {
  startDate: string;
  days: Day[];
}

export interface Option {
  id: string;
  name: string;
}

export interface RoundResult {
  artistGuess: string;
  movementGuess: string;
  artistCorrect: boolean;
  movementCorrect: boolean;
  /** Wrong, but close enough for half a point. */
  movementClose?: boolean;
  /** The round had no artist to guess, so no bonus star was on offer. */
  noArtist?: boolean;
}

export interface GameProgress {
  date: string;
  results: RoundResult[];
  /** Local date the last round was answered; equals `date` unless played from the archive. */
  finishedOn?: string;
}
