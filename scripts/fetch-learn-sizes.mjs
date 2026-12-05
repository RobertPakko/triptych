#!/usr/bin/env node
/**
 * Records the pixel size of every Learn page painting in data/learn-sizes.json, so the salon
 * wall can be laid out before any image loads. Only files missing from that file are fetched.
 *
 * It reads a small Commons thumbnail rather than the API (which rate-limits shared IPs): the
 * thumbnail has the original's aspect ratio, which is all the layout needs.
 *
 * Usage: npm run data:sizes [-- --save <dir>]   (--save keeps the thumbnails, for checking by eye)
 */
import { writeFile, mkdir } from 'node:fs/promises';
import { imageSize } from 'image-size';
import { indexCandidates, readAnonymous, readJson, resolveWork } from './learn-common.mjs';

const USER_AGENT = 'TriptychBuild/0.1 (daily art game data build; https://www.mediawiki.org/wiki/API:Etiquette)';
const SIZES = 'data/learn-sizes.json';
const saveAt = process.argv.includes('--save') ? process.argv[process.argv.indexOf('--save') + 1] : null;

const [learn, candidates] = await Promise.all([readJson('data/learn.json'), readJson('data/candidates.json')]);
const sizes = await readJson(SIZES).catch(() => ({}));
const byId = indexCandidates(candidates, await readAnonymous());

const files = new Map();
for (const m of [...learn.movements, ...(learn.entrance ? [learn.entrance] : [])])
  for (const ref of m.works) {
    const w = resolveWork(ref, byId);
    if (!w) console.warn(`${m.movement}: unknown work ${JSON.stringify(ref)}`);
    else files.set(w.file, w);
  }

if (saveAt) await mkdir(saveAt, { recursive: true });
let fetched = 0;
for (const [file, w] of files) {
  if (sizes[file] && !saveAt) continue;
  const url = `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file.replace(/ /g, '_'))}?width=330`;
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
    if (res.ok) {
      const buf = new Uint8Array(await res.arrayBuffer());
      const { width, height } = imageSize(buf);
      sizes[file] = [width, height];
      if (saveAt) await writeFile(`${saveAt}/${w.id.replace(/[^\w-]/g, '_')}.jpg`, buf);
      fetched++;
      break;
    }
    if (attempt === 3) {
      console.warn(`Failed ${res.status}: ${file}`);
      break;
    }
    await new Promise((r) => setTimeout(r, 2000 * attempt));
  }
  await new Promise((r) => setTimeout(r, 250));
}

const sorted = Object.fromEntries(Object.entries(sizes).sort(([a], [b]) => a.localeCompare(b)));
await writeFile(SIZES, JSON.stringify(sorted, null, 1) + '\n');
console.log(`Fetched ${fetched} size(s); ${Object.keys(sorted).length} recorded.`);
