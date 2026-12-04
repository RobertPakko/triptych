# Notes for agents

## Writing fun facts

Fun facts live in the `fact` field of each round in `data/schedule.json` (run `npm run data:build` to copy them into `src/data/puzzles.json`).

- **Never use em-dashes (—) or en-dashes used as dashes (–).** They read as AI-generated. Use a comma, colon, parentheses, or split the sentence instead.
- Keep each fact to one or two short sentences, factual and checkable.

## Writing Learn page text

The Learn page's movement descriptions live in `data/learn.json`: an era, a summary, `cues` (things to look for) and `mistakes` (the movements it's confused with, as `{ "vs", "text" }`, shown under "Common mistakes"). The same rules apply (no em-dashes or en-dashes; `npm run data:build` rejects them).

## Generating new puzzles: keep the salon in step

Whenever you add days to `data/schedule.json`, check the salon (`data/learn.json`) too:

1. **Every movement used as a round's answer needs a Learn entry.** `npm run data:build` fails if one is missing, because the "How can you tell?" button opens it, and because the Movement suggestions in the guess box are exactly the salon's movements (a movement missing from the salon can't be guessed). Add the movement to `data/learn.json` in its rough chronological place, with the text above and 4 to 6 works.
2. **Keep the examples varied.** While a round is unanswered, the salon hides that round's paintings and avoids hanging a painting by its artist on the wall. If all of a movement's examples are by one artist who is about to appear in a puzzle, add a work by someone else so the movement still has something to show.
3. **Pick works by eye.** Choose works that show the movement's look at a glance, check them (title, image and year), then run `npm run data:sizes` (records image sizes for the wall layout) and `npm run data:build`.
