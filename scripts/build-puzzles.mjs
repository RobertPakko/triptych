#!/usr/bin/env node
/**
 * Step 2 of the data pipeline.
 *
 * Combines the fetched Wikidata data with the hand-curated schedule and
 * movement rules, validates everything, and writes the files the app imports:
 *
 *   src/data/puzzles.json    – the daily puzzles
 *   src/data/artists.json    – artist autocomplete options
 *   src/data/movements.json  – movement autocomplete options
 *
 * Usage: npm run data:build
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const readJson = async (p) => JSON.parse(await readFile(p, 'utf8'));

const [candidates, anonymous, artists, movements, rules, schedule, learn] = await Promise.all([
  readJson('data/candidates.json'),
  readJson('data/anonymous-candidates.json').catch(() => []),
  readJson('data/artists.json'),
  readJson('data/movements.json'),
  readJson('data/movement-rules.json'),
  readJson('data/schedule.json'),
  readJson('data/learn.json'),
]);

const errors = [];
const canon = (m) => rules.synonyms[m] ?? m;
const excludedMovements = new Set(rules.exclude);
const excludedWorks = new Set(schedule.excludeWorks ?? []);
const workOverrides = schedule.workOverrides ?? {};

// Movement names, after synonyms and renames.
const movementName = new Map();
for (const m of movements) movementName.set(m.id, m.name);
for (const c of candidates) if (!movementName.has(c.movement)) movementName.set(c.movement, c.movementName);
for (const a of anonymous) if (!movementName.has(a.style)) movementName.set(a.style, a.styleName);
const displayMovement = (id) => rules.rename[id] ?? movementName.get(id) ?? id;

// Every movement each work carries (canonicalised), for answer acceptance.
const workMovements = new Map();
// Candidate groups merged by canonical movement (e.g. "Baroque painting" into "Baroque").
const groups = new Map();
for (const c of candidates) {
  const m = canon(c.movement);
  const key = `${c.artist}|${m}`;
  if (!groups.has(key)) groups.set(key, { artist: c.artist, artistName: c.artistName, movement: m, works: new Map() });
  const g = groups.get(key);
  for (const w of c.works) {
    if (!g.works.has(w.id)) g.works.set(w.id, w);
    if (!workMovements.has(w.id)) workMovements.set(w.id, new Set());
    workMovements.get(w.id).add(m);
  }
}

// Every fetched work by QID, named artist or not, for rounds that list their works outright.
const allWorks = new Map();
for (const g of groups.values()) for (const w of g.works.values()) if (!allWorks.has(w.id)) allWorks.set(w.id, w);
for (const a of anonymous) {
  const m = canon(a.style);
  for (const w of a.works) {
    if (!allWorks.has(w.id)) allWorks.set(w.id, w);
    if (!workMovements.has(w.id)) workMovements.set(w.id, new Set());
    workMovements.get(w.id).add(m);
  }
}

/**
 * A round's work, from its ref: a QID (or { id, ...overrides }) or exact title, or
 * { file, title, year, id? } for any other Commons file. An artist's round looks only in that
 * artist's group (`pool`); a round with no artist (pool null) in every fetched work.
 */
function resolveRef(ref, pool) {
  if (typeof ref === 'object' && ref.file) {
    return { id: ref.id ?? `file:${ref.file}`, title: ref.title, year: ref.year ?? null, image: ref.file };
  }
  const id = typeof ref === 'string' ? ref : ref.id;
  const w = pool?.length ? pool.find((w) => w.id === id || w.title === id) : allWorks.get(id);
  if (!w) return undefined;
  return typeof ref === 'object' ? { ...w, ...ref } : w;
}

// Expand a movement to itself + every (transitive) parent.
function withParents(id, seen = new Set()) {
  if (seen.has(id)) return seen;
  seen.add(id);
  for (const p of rules.parents[id] ?? []) withParents(canon(p), seen);
  return seen;
}

const imageUrl = (file) => `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file.replace(/ /g, '_'))}`;
const commonsPage = (file) => `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file.replace(/ /g, '_'))}`;

const usedWorks = new Set();
const start = new Date(`${schedule.startDate}T00:00:00Z`);
const answerMovements = new Set();
const answerArtists = new Map();

const days = schedule.days.map((rounds, dayIndex) => {
  const date = new Date(start.getTime() + dayIndex * 86400000).toISOString().slice(0, 10);
  if (rounds.length !== 5) errors.push(`${date}: expected 5 rounds, got ${rounds.length}`);
  const seenArtists = new Set();

  return {
    date,
    rounds: rounds.map((r, i) => {
      const where = `${date} round ${i + 1} (${r.label})`;
      const movement = canon(r.movement);
      if (!movementName.has(movement) && !rules.rename[movement]) errors.push(`${where}: movement ${movement} has no name`);

      // A round with no artist (ancient, anonymous or folk art) has no bonus question.
      let g = null;
      if (r.artist) {
        // A round that lists its works needs no group for this exact movement (see below).
        g = groups.get(`${r.artist}|${movement}`) ?? (r.works ? [...groups.values()].find((x) => x.artist === r.artist) : undefined);
        // An artist with no fetched group (most non-European painters have few works on
        // Wikidata) can still have a round of hand-picked works: the name comes from
        // artists.json, or from the round's own artistName.
        const knownName = r.artistName ?? artists.find((a) => a.id === r.artist)?.name;
        if (!g && r.works && knownName) g = { artist: r.artist, artistName: knownName, movement, works: new Map() };
        if (!g) {
          errors.push(`${where}: no candidate group`);
          return null;
        }
        if (seenArtists.has(r.artist)) errors.push(`${where}: artist appears twice on the same day`);
        seenArtists.add(r.artist);
      } else if (!r.works) {
        errors.push(`${where}: a round with no artist must list its works`);
        return null;
      }

      // A round that lists its works may take them from any of the artist's groups, so its
      // answer can be a better movement than the one Wikidata gives those works (Leonardo's
      // Mona Lisa is only tagged "Italian Renaissance", but the round answers High Renaissance;
      // Dürer's works are tagged German Renaissance, but the round answers Northern Renaissance).
      const artistWorks = r.works
        ? new Map([...groups.values()].filter((x) => x.artist === r.artist).flatMap((x) => [...x.works]))
        : g?.works;
      const pool = g && [...artistWorks.values()].sort((a, b) => b.sitelinks - a.sitelinks);
      let works;
      if (r.works) {
        works = r.works.map((ref) => {
          const w = resolveRef(ref, pool);
          if (!w) errors.push(`${where}: work ${JSON.stringify(ref)} not found ${g ? 'in group' : 'in the candidates'}`);
          return w;
        }).filter(Boolean);
      } else {
        works = pool.filter((w) => !usedWorks.has(w.id) && !excludedWorks.has(w.id)).slice(0, 3);
      }
      if (works.length !== 3) errors.push(`${where}: needs 3 works, got ${works.length}`);
      for (const w of works) {
        if (!w.title || /^Q\d+$/.test(w.title)) errors.push(`${where}: ${w.id} has no English title on Wikidata; give it one with { "id", "title" }`);
        if (usedWorks.has(w.id)) errors.push(`${where}: work ${w.title} already used on an earlier day`);
        usedWorks.add(w.id);
      }

      // Accept any movement shared by all three works (plus parents), so a
      // guess is never marked wrong when every image genuinely carries it.
      const shared = [...(workMovements.get(works[0]?.id) ?? [])].filter((m) =>
        works.every((w) => workMovements.get(w.id)?.has(m)),
      );
      const accept = new Set();
      for (const m of [movement, ...shared, ...(r.accept ?? []).map(canon)]) withParents(m, accept);
      for (const m of accept) answerMovements.add(m);
      if (g) answerArtists.set(r.artist, g.artistName);

      return {
        artist: g ? { id: r.artist, name: g.artistName } : null,
        movement: { id: movement, name: displayMovement(movement) },
        accept: [...accept],
        works: works.map((w) => ({ ...w, ...workOverrides[w.id] })).map((w) => ({
          id: w.id,
          title: w.title,
          year: w.year,
          image: imageUrl(w.image),
          source: commonsPage(w.image),
        })),
        fact: r.fact,
      };
    }),
  };
});

for (const m of rules.include ?? [])
  if (!movementName.has(m) && !rules.rename[m]) errors.push(`movement-rules include: ${m} has no name (add one under rename)`);

if (errors.length) {
  console.error(`Schedule has ${errors.length} problem(s):\n  ` + errors.join('\n  '));
  process.exit(1);
}

// Autocomplete lists. Every possible answer must be present.
const artistOptions = new Map(artists.map((a) => [a.id, a.name]));
for (const [id, name] of answerArtists) artistOptions.set(id, name);
const artistList = [...artistOptions].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));

const movementIds = new Set(movements.map((m) => canon(m.id)));
for (const m of answerMovements) movementIds.add(m);
// Styles Wikidata's movement list misses (mostly cultures, such as Ancient Egypt) but that the
// museum shows or a round answers, so they can be guessed.
for (const m of rules.include ?? []) movementIds.add(canon(m));
const movementList = [...movementIds]
  .filter((id) => !excludedMovements.has(id) || answerMovements.has(id))
  .map((id) => ({ id, name: displayMovement(id) }))
  .sort((a, b) => a.name.localeCompare(b.name));

// Near misses: a guess scores half if the museum lists it among the answer's common mistakes,
// or the answer among the guess's.
const movementId = new Map(movementList.map((m) => [m.name, m.id]));
const confusedWith = new Map();
const confuse = (a, b) => confusedWith.set(a, (confusedWith.get(a) ?? new Set()).add(b));
for (const m of learn.movements) {
  for (const { vs } of m.mistakes ?? []) {
    const other = movementId.get(vs);
    if (!other) {
      console.error(`data/learn.json ${displayMovement(m.movement)}: common mistake "${vs}" is not a movement's name`);
      process.exit(1);
    }
    confuse(m.movement, other);
    confuse(other, m.movement);
  }
}
for (const round of days.flatMap((d) => d.rounds))
  round.close = [...(confusedWith.get(round.movement.id) ?? [])].filter((id) => !round.accept.includes(id));

await mkdir('src/data', { recursive: true });
await writeFile('src/data/puzzles.json', JSON.stringify({ startDate: schedule.startDate, days }) + '\n');
await writeFile('src/data/artists.json', JSON.stringify(artistList) + '\n');
await writeFile('src/data/movements.json', JSON.stringify(movementList) + '\n');
console.log(`Built ${days.length} days (${days.length * 5} rounds), ${artistList.length} artists, ${movementList.length} movements.`);
