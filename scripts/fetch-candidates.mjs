#!/usr/bin/env node
/**
 * Step 1 of the data pipeline.
 *
 * Queries Wikidata for paintings that have a creator, an art movement (on the
 * work itself), and a Commons image. Groups them into (artist, movement)
 * "triptych candidates" and ranks each work by its Wikipedia sitelink count,
 * which is our proxy for how recognisable a work is.
 *
 * Also fetches the autocomplete lists (notable painters + art movements).
 *
 * Output (committed, so curation diffs are reviewable):
 *   data/candidates.json   – every artist+movement pair with >= 3 usable works
 *   data/artists.json      – autocomplete list of painters
 *   data/movements.json    – autocomplete list of movements
 *
 * Usage: npm run data:fetch
 */
import { writeFile, mkdir } from 'node:fs/promises';

const ENDPOINT = 'https://query.wikidata.org/sparql';
// Wikimedia asks automated clients to identify themselves.
const USER_AGENT = 'TriptychBuild/0.1 (daily art game data build; https://www.mediawiki.org/wiki/API:Etiquette)';

const MIN_WORK_SITELINKS = 3;
const MIN_ARTIST_SITELINKS = 25;
const MIN_MOVEMENT_PAINTERS = 3;

async function sparql(query) {
  const body = new URLSearchParams({ query });
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: {
        Accept: 'application/sparql-results+json',
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': USER_AGENT,
      },
      body,
    });
    if (res.ok) return (await res.json()).results.bindings;
    console.warn(`SPARQL attempt ${attempt} failed: ${res.status}`);
    await new Promise((r) => setTimeout(r, 3000 * attempt));
  }
  throw new Error('SPARQL query failed after 3 attempts');
}

const qid = (uri) => uri.split('/').pop();
const commonsFile = (uri) => decodeURIComponent(uri.split('/Special:FilePath/').pop());

async function fetchWorks() {
  const rows = await sparql(`
    SELECT ?work ?workLabel ?creator ?creatorLabel ?movement ?movementLabel ?image ?links
           (MIN(YEAR(?inception)) AS ?year) WHERE {
      ?work wdt:P31 wd:Q3305213;
            wdt:P170 ?creator;
            wdt:P135 ?movement;
            wdt:P18 ?image;
            wikibase:sitelinks ?links .
      ?creator wdt:P31 wd:Q5 .
      FILTER(?links >= ${MIN_WORK_SITELINKS})
      OPTIONAL { ?work wdt:P571 ?inception }
      SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul". }
    }
    GROUP BY ?work ?workLabel ?creator ?creatorLabel ?movement ?movementLabel ?image ?links
  `);
  return rows.map((r) => ({
    work: qid(r.work.value),
    title: r.workLabel.value,
    artist: qid(r.creator.value),
    artistName: r.creatorLabel.value,
    movement: qid(r.movement.value),
    movementName: r.movementLabel.value,
    image: commonsFile(r.image.value),
    sitelinks: Number(r.links.value),
    year: r.year ? Number(r.year.value) : null,
  }));
}

async function fetchArtistsAndMovements() {
  // Notable painters plus the movements Wikidata attaches to them. Movements
  // are derived from this set because querying all painters times out.
  const rows = await sparql(`
    SELECT ?p ?pLabel ?links ?m ?mLabel WHERE {
      ?p wdt:P106 wd:Q1028181; wdt:P31 wd:Q5; wikibase:sitelinks ?links .
      FILTER(?links >= ${MIN_ARTIST_SITELINKS})
      OPTIONAL { ?p wdt:P135 ?m }
      SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul". }
    }
  `);
  const artists = new Map();
  const movements = new Map();
  for (const r of rows) {
    const id = qid(r.p.value);
    const name = r.pLabel.value;
    if (/^Qd+$/.test(name)) continue;
    if (!artists.has(id)) artists.set(id, { id, name, sitelinks: Number(r.links.value) });
    if (r.m && !/^Qd+$/.test(r.mLabel.value)) {
      const mid = qid(r.m.value);
      if (!movements.has(mid)) movements.set(mid, { id: mid, name: r.mLabel.value, painters: new Set() });
      movements.get(mid).painters.add(id);
    }
  }
  return {
    artists: [...artists.values()].sort((a, b) => b.sitelinks - a.sitelinks),
    movements: [...movements.values()]
      .filter((m) => m.painters.size >= MIN_MOVEMENT_PAINTERS)
      .map((m) => ({ id: m.id, name: m.name, painters: m.painters.size }))
      .sort((a, b) => b.painters - a.painters),
  };
}

function groupCandidates(works) {
  const groups = new Map();
  for (const w of works) {
    const key = `${w.artist}|${w.movement}`;
    if (!groups.has(key)) {
      groups.set(key, {
        artist: w.artist,
        artistName: w.artistName,
        movement: w.movement,
        movementName: w.movementName,
        works: new Map(),
      });
    }
    const g = groups.get(key);
    // A work can appear twice (multiple images); keep the first.
    if (!g.works.has(w.work)) {
      g.works.set(w.work, { id: w.work, title: w.title, image: w.image, year: w.year, sitelinks: w.sitelinks });
    }
  }
  return [...groups.values()]
    .map((g) => {
      const works = [...g.works.values()].sort((a, b) => b.sitelinks - a.sitelinks);
      return {
        ...g,
        works,
        // Score = sitelinks of the top 3 works; how recognisable the triptych is.
        score: works.slice(0, 3).reduce((s, w) => s + w.sitelinks, 0),
      };
    })
    .filter((g) => g.works.length >= 3)
    .sort((a, b) => b.score - a.score);
}

async function main() {
  console.log('Fetching paintings…');
  const works = await fetchWorks();
  console.log(`  ${works.length} work/movement rows`);
  const candidates = groupCandidates(works);
  console.log(`  ${candidates.length} artist+movement candidates with >= 3 works`);

  console.log('Fetching artists and movements…');
  const { artists, movements } = await fetchArtistsAndMovements();
  // Make sure every answer that can appear in a puzzle is guessable.
  for (const c of candidates) {
    if (!artists.some((a) => a.id === c.artist)) artists.push({ id: c.artist, name: c.artistName, sitelinks: 0 });
    if (!movements.some((m) => m.id === c.movement)) movements.push({ id: c.movement, name: c.movementName, painters: 0 });
  }
  console.log(`  ${artists.length} artists, ${movements.length} movements`);

  await mkdir('data', { recursive: true });
  await writeFile('data/candidates.json', JSON.stringify(candidates, null, 2) + '\n');
  await writeFile('data/artists.json', JSON.stringify(artists, null, 2) + '\n');
  await writeFile('data/movements.json', JSON.stringify(movements, null, 2) + '\n');
  console.log('Wrote data/candidates.json, data/artists.json, data/movements.json');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
