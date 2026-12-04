#!/usr/bin/env node
/**
 * Step 1 of the data pipeline.
 *
 * Queries Wikidata for flat visual art (paintings, prints, scrolls, manuscript
 * pages, textiles, mosaics, reliefs and so on, see FLAT_TYPES) that has a
 * Commons image, and groups it into (artist, movement) "triptych candidates".
 * Each work is ranked by its Wikipedia sitelink count, our proxy for how
 * recognisable it is.
 *
 * A work's movement comes from the work itself (P135) when Wikidata has one.
 * Much non-European art is only tagged on the artist (Hokusai is "ukiyo-e",
 * his prints carry no movement), so when a work has none and its artist has
 * exactly one movement, the work inherits it and is marked
 * movementFrom: "artist". Check those by eye before using them.
 *
 * Works with no named artist (most ancient, Indigenous and folk art) can't be
 * artist rounds, so they go to a separate pool grouped by movement (P135) or
 * culture (P2596), for hand-picked rounds and the Learn page.
 *
 * Also fetches the autocomplete lists (notable painters and printmakers, and
 * art movements).
 *
 * Output (committed, so curation diffs are reviewable):
 *   data/candidates.json            – every artist+movement pair with >= 3 usable works
 *   data/anonymous-candidates.json  – anonymous works grouped by movement or culture
 *   data/artists.json               – autocomplete list of artists
 *   data/movements.json             – autocomplete list of movements
 *
 * Usage: npm run data:fetch  (takes a few minutes; Wikidata rate-limits us)
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const ENDPOINT = 'https://query.wikidata.org/sparql';
// Wikimedia asks automated clients to identify themselves.
const USER_AGENT = 'TriptychBuild/0.2 (daily art game data build; https://www.mediawiki.org/wiki/API:Etiquette)';

// Kinds of flat work we accept. minLinks is the sitelink floor for works whose
// movement is tagged on the work itself: paintings are plentiful, so we keep
// only well-known ones; the rest are rarer and often only in museum imports.
const FLAT_TYPES = {
  Q3305213: { label: 'painting', minLinks: 3 },
  Q18761202: { label: 'watercolor', minLinks: 0 },
  Q11060274: { label: 'print', minLinks: 0 },
  Q28913685: { label: 'woodblock print', minLinks: 0 },
  Q18219090: { label: 'woodcut print', minLinks: 0 },
  Q1396354: { label: 'color woodcut', minLinks: 0 },
  Q75837457: { label: 'print impression', minLinks: 0 },
  Q277583: { label: 'hanging scroll (kakemono)', minLinks: 0 },
  Q93184: { label: 'drawing', minLinks: 0 },
  Q1190781: { label: 'handscroll (emakimono)', minLinks: 0 },
  Q28104579: { label: 'album leaf', minLinks: 0 },
  Q1144689: { label: 'folding screen', minLinks: 0 },
  Q741226: { label: 'byōbu', minLinks: 0 },
  Q282129: { label: 'miniature', minLinks: 0 },
  Q48498: { label: 'illuminated manuscript', minLinks: 0 },
  Q87167: { label: 'manuscript', minLinks: 0 },
  Q213924: { label: 'codex', minLinks: 0 },
  Q1363377: { label: 'folio', minLinks: 0 },
  Q132137: { label: 'icon', minLinks: 0 },
  Q219423: { label: 'mural', minLinks: 0 },
  Q22669139: { label: 'fresco', minLinks: 0 },
  Q133067: { label: 'mosaic', minLinks: 0 },
  Q28823: { label: 'textile', minLinks: 0 },
  Q184296: { label: 'tapestry', minLinks: 0 },
  Q28966302: { label: 'embroidery', minLinks: 0 },
  Q163446: { label: 'carpet', minLinks: 0 },
  Q1064538: { label: 'quilt', minLinks: 0 },
  Q245117: { label: 'relief', minLinks: 0 },
  Q178743: { label: 'stele', minLinks: 0 },
  Q1370517: { label: 'lintel', minLinks: 0 },
};
const TYPE_VALUES = Object.keys(FLAT_TYPES).map((t) => `wd:${t}`).join(' ');

const MIN_ARTIST_SITELINKS = 25;
// Sitelinks favour European artists (Shen Zhou and Wen Zhengming have 24, Wu
// Changshuo 13), so the floor for inheriting an artist's movement is lower.
const MIN_INHERIT_ARTIST_SITELINKS = 10;
const MIN_MOVEMENT_ARTISTS = 3;
// Works inherited from an artist's movement are mostly obscure museum imports;
// keep only this many per artist so the file stays reviewable.
const MAX_INHERITED_PER_ARTIST = 15;
const MAX_ANONYMOUS_PER_STYLE = 30;
const ARTIST_BATCH = 80;
// Titles of non-European works are often only in their own language.
const LANGS = 'en,mul,fr,de,es,it,nl,ja,zh,ko';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function sparql(query) {
  const body = new URLSearchParams({ query });
  for (let attempt = 1; attempt <= 4; attempt++) {
    await sleep(1500); // stay well under the query service's rate limit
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
    console.warn(`  SPARQL attempt ${attempt} failed: ${res.status}`);
    const retryAfter = Number(res.headers.get('retry-after'));
    await sleep(retryAfter ? retryAfter * 1000 : 5000 * attempt);
  }
  throw new Error('SPARQL query failed after 4 attempts');
}

const qid = (uri) => uri.split('/').pop();
const isQid = (s) => /^Q\d+$/.test(s);
const commonsFile = (uri) => decodeURIComponent(uri.split('/Special:FilePath/').pop());

const toWork = (r, type) => ({
  work: qid(r.work.value),
  title: r.workLabel.value,
  type: FLAT_TYPES[type ?? qid(r.type.value)].label,
  image: commonsFile(r.image.value),
  sitelinks: Number(r.links.value),
  year: r.year ? Number(r.year.value) : null,
});

/** Works with a named artist and a movement on the work itself, one query per type. */
async function fetchTaggedWorks() {
  const out = [];
  for (const [type, { label, minLinks }] of Object.entries(FLAT_TYPES)) {
    const rows = await sparql(`
      SELECT ?work ?workLabel ?creator ?creatorLabel ?movement ?movementLabel ?image ?links
             (MIN(YEAR(?inception)) AS ?year) WHERE {
        ?work wdt:P31 wd:${type};
              wdt:P170 ?creator;
              wdt:P135 ?movement;
              wdt:P18 ?image;
              wikibase:sitelinks ?links .
        ?creator wdt:P31 wd:Q5 .
        FILTER(?links >= ${minLinks})
        OPTIONAL { ?work wdt:P571 ?inception }
        SERVICE wikibase:label { bd:serviceParam wikibase:language "${LANGS}". }
      }
      GROUP BY ?work ?workLabel ?creator ?creatorLabel ?movement ?movementLabel ?image ?links
    `);
    console.log(`  ${label}: ${rows.length}`);
    for (const r of rows) {
      out.push({
        ...toWork(r, type),
        artist: qid(r.creator.value),
        artistName: r.creatorLabel.value,
        movement: qid(r.movement.value),
        movementName: r.movementLabel.value,
        movementFrom: 'work',
      });
    }
  }
  return out;
}

/**
 * Artists whose untagged works inherit a movement: notable artists with
 * exactly one movement, plus the hand-picked `inherit` list in
 * movement-rules.json (artist QID -> movement QID) for artists with several.
 */
async function fetchInheritingArtists(inherit) {
  const rows = await sparql(`
    SELECT ?a ?aLabel ?m ?mLabel WHERE {
      {
        SELECT ?a (SAMPLE(?mm) AS ?m) WHERE {
          ?a wdt:P135 ?mm; wdt:P31 wd:Q5; wikibase:sitelinks ?l .
          FILTER(?l >= ${MIN_INHERIT_ARTIST_SITELINKS})
        }
        GROUP BY ?a HAVING(COUNT(DISTINCT ?mm) = 1)
      }
      SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul". }
    }
  `);
  const picked = Object.entries(inherit);
  const pickedRows = picked.length
    ? await sparql(`
      SELECT ?a ?aLabel ?m ?mLabel WHERE {
        VALUES (?a ?m) { ${picked.map(([a, m]) => `(wd:${a} wd:${m})`).join(' ')} }
        SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul". }
      }
    `)
    : [];
  const artists = new Map();
  for (const r of [...rows, ...pickedRows]) {
    const a = { id: qid(r.a.value), name: r.aLabel.value, movement: qid(r.m.value), movementName: r.mLabel.value };
    if (!isQid(a.name) && !isQid(a.movementName)) artists.set(a.id, a);
  }
  return [...artists.values()];
}

async function fetchInheritedWorks(artists) {
  const out = [];
  for (let i = 0; i < artists.length; i += ARTIST_BATCH) {
    const batch = artists.slice(i, i + ARTIST_BATCH);
    const byId = new Map(batch.map((a) => [a.id, a]));
    const rows = await sparql(`
      SELECT ?work ?workLabel ?creator ?type ?image ?links (MIN(YEAR(?inception)) AS ?year) WHERE {
        VALUES ?creator { ${batch.map((a) => `wd:${a.id}`).join(' ')} }
        VALUES ?type { ${TYPE_VALUES} }
        ?work wdt:P170 ?creator; wdt:P31 ?type; wdt:P18 ?image; wikibase:sitelinks ?links .
        FILTER NOT EXISTS { ?work wdt:P135 ?any }
        OPTIONAL { ?work wdt:P571 ?inception }
        SERVICE wikibase:label { bd:serviceParam wikibase:language "${LANGS}". }
      }
      GROUP BY ?work ?workLabel ?creator ?type ?image ?links
    `);
    const perArtist = new Map();
    for (const r of rows) {
      const a = byId.get(qid(r.creator.value));
      if (!perArtist.has(a.id)) perArtist.set(a.id, []);
      perArtist.get(a.id).push({
        ...toWork(r),
        artist: a.id,
        artistName: a.name,
        movement: a.movement,
        movementName: a.movementName,
        movementFrom: 'artist',
      });
    }
    for (const works of perArtist.values()) {
      works.sort((x, y) => y.sitelinks - x.sitelinks);
      out.push(...works.slice(0, MAX_INHERITED_PER_ARTIST));
    }
    process.stdout.write(`  artists ${Math.min(i + ARTIST_BATCH, artists.length)}/${artists.length}, ${out.length} works\r`);
  }
  process.stdout.write('\n');
  return out;
}

/** Works with no named artist, grouped by movement or culture, one query per type. */
async function fetchAnonymousWorks() {
  const out = [];
  for (const [type, { label, minLinks }] of Object.entries(FLAT_TYPES)) {
    let rows;
    try {
      rows = await sparql(`
        SELECT ?work ?workLabel ?style ?styleLabel ?prop ?image ?links (MIN(YEAR(?inception)) AS ?year) WHERE {
          ?work wdt:P31 wd:${type}; wdt:P18 ?image; wikibase:sitelinks ?links .
          FILTER(?links >= ${minLinks})
          { ?work wdt:P135 ?style . BIND("movement" AS ?prop) }
          UNION
          { ?work wdt:P2596 ?style . BIND("culture" AS ?prop) }
          FILTER NOT EXISTS { ?work wdt:P170 ?c . ?c wdt:P31 wd:Q5 }
          OPTIONAL { ?work wdt:P571 ?inception }
          SERVICE wikibase:label { bd:serviceParam wikibase:language "${LANGS}". }
        }
        GROUP BY ?work ?workLabel ?style ?styleLabel ?prop ?image ?links
      `);
    } catch (e) {
      console.warn(`  ${label}: skipped (${e.message})`);
      continue;
    }
    console.log(`  ${label}: ${rows.length}`);
    for (const r of rows) {
      out.push({ ...toWork(r, type), style: qid(r.style.value), styleName: r.styleLabel.value, styleProperty: r.prop.value });
    }
  }
  return out;
}

async function fetchArtistsAndMovements() {
  // Notable painters and printmakers plus the movements Wikidata attaches to
  // them. Movements are derived from this set because querying all artists
  // times out.
  const rows = await sparql(`
    SELECT ?p ?pLabel ?links ?m ?mLabel WHERE {
      VALUES ?job { wd:Q1028181 wd:Q11569986 }
      ?p wdt:P106 ?job; wdt:P31 wd:Q5; wikibase:sitelinks ?links .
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
    if (isQid(name)) continue;
    if (!artists.has(id)) artists.set(id, { id, name, sitelinks: Number(r.links.value) });
    if (r.m && !isQid(r.mLabel.value)) {
      const mid = qid(r.m.value);
      if (!movements.has(mid)) movements.set(mid, { id: mid, name: r.mLabel.value, painters: new Set() });
      movements.get(mid).painters.add(id);
    }
  }
  return {
    artists: [...artists.values()].sort((a, b) => b.sitelinks - a.sitelinks),
    movements: [...movements.values()]
      .filter((m) => m.painters.size >= MIN_MOVEMENT_ARTISTS)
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
    // A work can appear twice (multiple images or types); keep the first.
    if (!g.works.has(w.work)) {
      g.works.set(w.work, {
        id: w.work,
        title: w.title,
        type: w.type,
        image: w.image,
        year: w.year,
        sitelinks: w.sitelinks,
        ...(w.movementFrom === 'artist' && { movementFrom: 'artist' }),
      });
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

function groupAnonymous(works) {
  const groups = new Map();
  for (const w of works) {
    if (!groups.has(w.style)) groups.set(w.style, { style: w.style, styleName: w.styleName, property: w.styleProperty, works: new Map() });
    const g = groups.get(w.style);
    if (!g.works.has(w.work)) g.works.set(w.work, { id: w.work, title: w.title, type: w.type, image: w.image, year: w.year, sitelinks: w.sitelinks });
  }
  return [...groups.values()]
    .filter((g) => !isQid(g.styleName))
    .map((g) => {
      const all = [...g.works.values()].sort((a, b) => b.sitelinks - a.sitelinks);
      return { ...g, total: all.length, works: all.slice(0, MAX_ANONYMOUS_PER_STYLE) };
    })
    .filter((g) => g.total >= 3)
    .sort((a, b) => b.total - a.total);
}

async function main() {
  console.log('Fetching works tagged with a movement…');
  const tagged = await fetchTaggedWorks();

  console.log('Fetching artists whose works inherit their movement…');
  const rules = JSON.parse(await readFile('data/movement-rules.json', 'utf8'));
  const singles = await fetchInheritingArtists(rules.inherit ?? {});
  console.log(`  ${singles.length} artists`);
  console.log('Fetching their untagged works…');
  const inherited = await fetchInheritedWorks(singles);

  const candidates = groupCandidates([...tagged, ...inherited]);
  console.log(`  ${candidates.length} artist+movement candidates with >= 3 works`);

  console.log('Fetching anonymous works…');
  const anonymous = groupAnonymous(await fetchAnonymousWorks());
  console.log(`  ${anonymous.length} movements/cultures with >= 3 anonymous works`);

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
  await writeFile('data/anonymous-candidates.json', JSON.stringify(anonymous, null, 2) + '\n');
  await writeFile('data/artists.json', JSON.stringify(artists, null, 2) + '\n');
  await writeFile('data/movements.json', JSON.stringify(movements, null, 2) + '\n');
  console.log('Wrote data/candidates.json, data/anonymous-candidates.json, data/artists.json, data/movements.json');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
