// Downloads the pictures the entrance-hall render needs: a few paintings per room, glimpsed
// through the doorways, and the handprint on the pillar. They land in scripts/hall/art (not
// committed) with a manifest that build_hall.py reads.
//
//   node scripts/hall/fetch-art.mjs
import { mkdir, writeFile, readFile, access } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, 'art');
const learn = JSON.parse(await readFile(join(here, '../../src/data/learn.json'), 'utf8'));

/** At most this many paintings hang salon-style on each room's back wall. */
const PER_ROOM = 30;

const exists = (p) => access(p).then(() => true, () => false);

async function download(url, file) {
  const path = join(out, file);
  if (await exists(path)) return;
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(url, { headers: { 'User-Agent': 'triptych-hall-render/1.0' } });
    if (res.ok) {
      await writeFile(path, Buffer.from(await res.arrayBuffer()));
      return;
    }
    if (res.status !== 429 && res.status < 500) throw new Error(`${res.status} ${url}`);
    await new Promise((r) => setTimeout(r, 3000 * (attempt + 1)));
  }
  throw new Error(`gave up on ${url}`);
}

await mkdir(out, { recursive: true });
const manifest = { rooms: [], entrance: null };

for (const room of learn.rooms) {
  // One work from each of the room's movements, so the wall mixes styles, then a second from
  // each, and so on, until the wall is full.
  const movements = learn.movements.filter((m) => m.room === room.id);
  const fits = (w) => w.width / w.height < 2.2 && w.height / w.width < 2.2;
  const works = [];
  for (let k = 0; works.length < PER_ROOM && movements.some((m) => m.works[k]); k++) {
    for (const m of movements) if (m.works[k] && fits(m.works[k]) && works.length < PER_ROOM) works.push(m.works[k]);
  }
  const files = [];
  for (const [i, w] of works.entries()) {
    const file = `${room.id}-${i}.jpg`;
    await download(`${w.image}?width=400`, file);
    files.push({ file, width: w.width, height: w.height });
  }
  manifest.rooms.push({ id: room.id, wall: room.wall, works: files });
  console.log(room.id, files.length);
}

const piece = learn.entrance.works[0];
await download(`${piece.image}?width=800`, 'entrance.jpg');
manifest.entrance = { file: 'entrance.jpg', width: piece.width, height: piece.height };

await writeFile(join(out, 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log('done');
