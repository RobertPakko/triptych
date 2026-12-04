/** Shared by the Learn scripts: resolve data/learn.json's work refs against the candidates. */
import { readFile } from 'node:fs/promises';

export const readJson = async (p) => JSON.parse(await readFile(p, 'utf8'));

/**
 * Map of work QID -> work (with its artist's name) over every candidate group, plus the works
 * with no named artist (artist ''), so a museum entry can use either.
 */
export function indexCandidates(candidates, anonymous = []) {
  const byId = new Map();
  for (const g of candidates) for (const w of g.works) if (!byId.has(w.id)) byId.set(w.id, { ...w, artist: g.artistName });
  for (const g of anonymous) for (const w of g.works) if (!byId.has(w.id)) byId.set(w.id, { ...w, artist: '' });
  return byId;
}

export const readAnonymous = () => readJson('data/anonymous-candidates.json').catch(() => []);

/**
 * A ref is a QID string, { id, ...overrides } or a full { file, title, artist, year } for a
 * Commons file outside the candidates. Returns { id, title, artist, year, file } or null.
 */
export function resolveWork(ref, byId) {
  if (typeof ref === 'string') ref = { id: ref };
  if (ref.file) return { id: ref.id ?? `file:${ref.file}`, title: ref.title, artist: ref.artist ?? '', year: ref.year ?? null, file: ref.file };
  const w = byId.get(ref.id);
  if (!w) return null;
  return { id: w.id, title: w.title, artist: w.artist, year: ref.year ?? w.year ?? null, file: w.image, ...(ref.title && { title: ref.title }) };
}
