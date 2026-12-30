# Triptych

A daily art guessing game. Each day has 5 rounds; each round shows three works by one artist in one movement. Name the movement for a point (5 in all); name the artist too for a bonus star.

Static site (Vite + React + Mantine), no server. Puzzles are generated at build time from Wikidata, images are served by Wikimedia Commons, and progress lives in `localStorage`. The archive (`#/archive`) and stats (`#/stats`) pages read that same saved progress.

The one exception is community scores: a finished game sends which answers were right (with a random per-device id) to a Supabase table, and the score screen shows your percentile, a histogram and per-round accuracy for that puzzle. The table and its two RPCs live in the [star-voting](https://github.com/RobertPakko/star-voting) repo's migrations (`0122_triptych_scores.sql`), whose Supabase project this borrows. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (in `.env.local`, and as repo secrets for the deploy); without them the feature is simply off.

It installs as a PWA: `public/manifest.webmanifest` plus `public/sw.js`, which is registered only in production builds (`npm run build && npm run preview` to try it). The PNG icons are rendered from `public/favicon.svg`.

## Development

```sh
npm install
npm run dev        # http://localhost:5173
npm run build      # static output in dist/
```

## Data pipeline

```
Wikidata ──npm run data:fetch──▶ data/candidates.json, artists.json, movements.json
                                         │
   data/schedule.json (curated) ─────────┤
   data/movement-rules.json (curated) ───┤
   data/learn.json (curated) ────────────┤
   data/learn-sizes.json ◀─npm run data:sizes
                                         ▼
                         npm run data:build ──▶ src/data/*.json (imported by the app)
```

1. **`npm run data:fetch`** queries Wikidata for paintings with a creator, a movement (on the work itself) and a Commons image. It groups them into artist + movement candidates and ranks works by Wikipedia sitelink count, our proxy for "most recognisable". Re-run it occasionally; the output is committed so changes are reviewable.
2. **`data/schedule.json`** is the curated puzzle list: `startDate` plus one array of 5 rounds per day, easiest first. Each round names an `artist` and `movement` (QIDs) and a `fact` (AI-drafted, human-reviewed). Optional fields:
   - `works`: override the default top-3 works (QIDs or exact titles)
   - `accept`: extra movement QIDs that count as correct
   - Top level: `excludeWorks` (never show these) and `workOverrides` (fix bad Wikidata values such as years)
3. **`data/movement-rules.json`** tidies Wikidata's movements: `synonyms` (merge duplicates), `parents` (a broader guess also scores, e.g. "Baroque" for Dutch Golden Age), `exclude` and `rename`.
4. **`data/learn.json`** is the museum: its rooms (spans of dates, in order) and, for each movement, the room it hangs in, an era, a summary, things to look for, how it differs from the movements it's confused with, and 4 to 6 hand-picked iconic works (the first hangs on the room's wall). Works are QIDs from the candidates, or `{file, title, artist, year}` for any other Commons file. After adding works, run **`npm run data:sizes`**, which records each image's size in `data/learn-sizes.json` so the wall can be laid out before images load.
5. **`npm run data:build`** validates everything and writes `src/data/`. It fails if a round lacks 3 works, reuses a work, or repeats an artist within a day, and if any round's movement has no Learn entry (the "How can you tell?" button needs one).

A movement guess is correct if it's the round's movement, any movement all three works share, or a parent of either. A near miss scores half a point: any movement paired with the answer under "Common mistakes" in the museum, whichever of the two lists the other.

**The schedule runs out on its last day.** Add more days and rebuild before then.
