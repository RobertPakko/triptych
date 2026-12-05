#!/usr/bin/env node
/**
 * Builds the Learn page data: data/learn.json (hand-written text and example works) plus
 * data/learn-sizes.json (image sizes, from `npm run data:sizes`) into src/data/learn.json.
 *
 * Runs after build-puzzles.mjs (as part of `npm run data:build`), so it can check that every
 * movement used as an answer has a Learn entry for the "How can you tell?" button.
 */
import { writeFile } from 'node:fs/promises';
import { indexCandidates, readAnonymous, readJson, resolveWork } from './learn-common.mjs';

const [learn, candidates, sizes, movements, puzzles, schedule] = await Promise.all([
  readJson('data/learn.json'),
  readJson('data/candidates.json'),
  readJson('data/learn-sizes.json').catch(() => ({})),
  readJson('src/data/movements.json'),
  readJson('src/data/puzzles.json'),
  readJson('data/schedule.json'),
]);

const errors = [];
const byId = indexCandidates(candidates, await readAnonymous());
const movementName = new Map(movements.map((m) => [m.id, m.name]));
const workOverrides = schedule.workOverrides ?? {};
const dashes = /[–—]/;

const imageUrl = (file) => `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file.replace(/ /g, '_'))}`;
const commonsPage = (file) => `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file.replace(/ /g, '_'))}`;
const slugify = (s) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

// The museum's rooms, in date order. Each movement hangs in one of them.
const WALLS = new Set(['stone', 'green', 'crimson', 'blue', 'ochre', 'white']);
const roomIds = new Set();
for (const r of learn.rooms ?? []) {
  if (roomIds.has(r.id)) errors.push(`room ${r.id}: listed twice`);
  roomIds.add(r.id);
  if (dashes.test(r.label)) errors.push(`room ${r.id}: no em-dashes or en-dashes, please: "${r.label}"`);
  if (!WALLS.has(r.wall)) errors.push(`room ${r.id}: unknown wall "${r.wall}" (one of ${[...WALLS].join(', ')})`);
}
if (!roomIds.size) errors.push('data/learn.json needs a rooms list');

const seenWorks = new Map();
const out = learn.movements.map((m) => {
  const name = movementName.get(m.movement);
  const where = name ?? m.movement;
  if (!name) errors.push(`${where}: not in the movement list`);
  if (!roomIds.has(m.room)) errors.push(`${where}: room "${m.room}" is not in the rooms list`);
  if (!m.mistakes?.length) errors.push(`${where}: needs at least one common mistake`);
  for (const text of [m.era, m.summary, ...m.cues, ...(m.mistakes ?? []).flatMap((x) => [x.vs, x.text])])
    if (dashes.test(text)) errors.push(`${where}: no em-dashes or en-dashes, please: "${text}"`);
  if (m.works.length < 4 || m.works.length > 6) errors.push(`${where}: has ${m.works.length} works, wants 4 to 6`);

  return {
    id: m.movement,
    name: name ?? m.movement,
    slug: slugify(name ?? m.movement),
    era: m.era,
    room: m.room,
    summary: m.summary,
    cues: m.cues,
    mistakes: m.mistakes,
    works: buildWorks(m.works, where),
  };
});

/** A museum piece's works, resolved, checked and sized. */
function buildWorks(refs, where) {
  return refs.map((ref) => {
    const w = resolveWork(ref, byId);
    if (!w) {
      errors.push(`${where}: unknown work ${JSON.stringify(ref)}`);
      return null;
    }
    if (seenWorks.has(w.id)) errors.push(`${where}: ${w.title} is also under ${seenWorks.get(w.id)}`);
    seenWorks.set(w.id, where);
    if (!w.title || /^Q\d+$/.test(w.title)) errors.push(`${where}: ${w.id} has no English title on Wikidata; give it one with { "id", "title" }`);
    const size = sizes[w.file];
    if (!size) errors.push(`${where}: no size for "${w.file}" (run npm run data:sizes)`);
    const year = typeof ref === 'object' && ref.year ? ref.year : (workOverrides[w.id]?.year ?? w.year);
    return {
      id: w.id,
      title: w.title,
      artist: w.artist,
      year,
      image: imageUrl(w.file),
      source: commonsPage(w.file),
      width: size?.[0] ?? 1,
      height: size?.[1] ?? 1,
    };
  });
}

// The entrance hall's one piece: poetry rather than a movement, so no round or guess uses it.
const e = learn.entrance;
const entrance = e && {
  id: e.movement,
  name: e.name,
  slug: 'entrance',
  era: e.era,
  room: 'entrance',
  summary: e.summary,
  cues: e.cues,
  mistakes: e.mistakes,
  works: buildWorks(e.works, 'entrance'),
};
if (e) {
  if (e.mistakes.some((x) => x.vs)) errors.push('entrance: its mistakes have no vs');
  for (const text of [e.name, e.era, e.summary, ...e.cues, ...e.mistakes.map((x) => x.text)])
    if (dashes.test(text)) errors.push(`entrance: no em-dashes or en-dashes, please: "${text}"`);
}

const covered = new Set(out.map((m) => m.id));
for (const day of puzzles.days)
  for (const r of day.rounds)
    if (!covered.has(r.movement.id)) errors.push(`${day.date}: ${r.movement.name} has no Learn entry in data/learn.json`);

// Only rooms with something on the walls appear on the map. A room much fuller than the
// rest is a sign it should be split (see the museum notes in AGENTS.md).
const rooms = (learn.rooms ?? [])
  .map((r) => ({ id: r.id, label: r.label, wall: r.wall, count: out.filter((m) => m.room === r.id).length }))
  .filter((r) => r.count > 0);
for (const r of rooms) if (r.count > 18) console.warn(`Note: room ${r.label} has ${r.count} movements; consider splitting it.`);

if (errors.length) {
  console.error(`Learn data has ${errors.length} problem(s):\n  ` + [...new Set(errors)].join('\n  '));
  process.exit(1);
}

await writeFile('src/data/learn.json', JSON.stringify({ rooms: rooms.map(({ count, ...r }) => r), entrance, movements: out }) + '\n');
console.log(`Built Learn data: ${rooms.length} rooms, ${out.length} movements, ${seenWorks.size} works.`);
