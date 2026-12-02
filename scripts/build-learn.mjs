#!/usr/bin/env node
/**
 * Builds the Learn page data: data/learn.json (hand-written text and example works) plus
 * data/learn-sizes.json (image sizes, from `npm run data:sizes`) into src/data/learn.json.
 *
 * Runs after build-puzzles.mjs (as part of `npm run data:build`), so it can check that every
 * movement used as an answer has a Learn entry for the "How can you tell?" button.
 */
import { writeFile } from 'node:fs/promises';
import { indexCandidates, readJson, resolveWork } from './learn-common.mjs';

const [learn, candidates, sizes, movements, puzzles, schedule] = await Promise.all([
  readJson('data/learn.json'),
  readJson('data/candidates.json'),
  readJson('data/learn-sizes.json').catch(() => ({})),
  readJson('src/data/movements.json'),
  readJson('src/data/puzzles.json'),
  readJson('data/schedule.json'),
]);

const errors = [];
const byId = indexCandidates(candidates);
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

const seenWorks = new Map();
const out = learn.movements.map((m) => {
  const name = movementName.get(m.movement);
  const where = name ?? m.movement;
  if (!name) errors.push(`${where}: not in the movement list`);
  if (!m.mistakes?.length) errors.push(`${where}: needs at least one common mistake`);
  for (const text of [m.era, m.summary, ...m.cues, ...(m.mistakes ?? []).flatMap((x) => [x.vs, x.text])])
    if (dashes.test(text)) errors.push(`${where}: no em-dashes or en-dashes, please: "${text}"`);
  if (m.works.length < 4 || m.works.length > 6) errors.push(`${where}: has ${m.works.length} works, wants 4 to 6`);

  const works = m.works.map((ref) => {
    const w = resolveWork(ref, byId);
    if (!w) {
      errors.push(`${where}: unknown work ${JSON.stringify(ref)}`);
      return null;
    }
    if (seenWorks.has(w.id)) errors.push(`${where}: ${w.title} is also under ${seenWorks.get(w.id)}`);
    seenWorks.set(w.id, where);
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

  return {
    id: m.movement,
    name: name ?? m.movement,
    slug: slugify(name ?? m.movement),
    era: m.era,
    summary: m.summary,
    cues: m.cues,
    mistakes: m.mistakes,
    works,
  };
});

const covered = new Set(out.map((m) => m.id));
for (const day of puzzles.days)
  for (const r of day.rounds)
    if (!covered.has(r.movement.id)) errors.push(`${day.date}: ${r.movement.name} has no Learn entry in data/learn.json`);

if (errors.length) {
  console.error(`Learn data has ${errors.length} problem(s):\n  ` + [...new Set(errors)].join('\n  '));
  process.exit(1);
}

await writeFile('src/data/learn.json', JSON.stringify(out) + '\n');
console.log(`Built Learn data: ${out.length} movements, ${seenWorks.size} works.`);
