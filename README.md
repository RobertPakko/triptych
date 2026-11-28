# Triptych

A daily art guessing game. Each day has 5 rounds; each round shows three works by one artist in one movement. Guess the artist and the movement — 1 point each, 10 points total.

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
                                         ▼
                         npm run data:build ──▶ src/data/*.json (imported by the app)
```

1. **`npm run data:fetch`** queries Wikidata for paintings with a creator, a movement (on the work itself) and a Commons image. It groups them into artist + movement candidates and ranks works by Wikipedia sitelink count, our proxy for "most recognisable". Re-run it occasionally; the output is committed so changes are reviewable.
2. **`data/schedule.json`** is the curated puzzle list: `startDate` plus one array of 5 rounds per day, easiest first. Each round names an `artist` and `movement` (QIDs) and a `fact` (AI-drafted, human-reviewed). Optional fields:
   - `works`: override the default top-3 works (QIDs or exact titles)
   - `accept`: extra movement QIDs that count as correct
   - Top level: `excludeWorks` (never show these) and `workOverrides` (fix bad Wikidata values such as years)
3. **`data/movement-rules.json`** tidies Wikidata's movements: `synonyms` (merge duplicates), `parents` (a broader guess also scores, e.g. "Baroque" for Dutch Golden Age), `exclude` and `rename`.
4. **`npm run data:build`** validates everything and writes `src/data/`. It fails if a round lacks 3 works, reuses a work, or repeats an artist within a day.

A movement guess is correct if it's the round's movement, any movement all three works share, or a parent of either.

**The schedule runs out on its last day.** Add more days and rebuild before then.
