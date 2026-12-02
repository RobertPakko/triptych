# Notes for agents

## Writing fun facts

Fun facts live in the `fact` field of each round in `data/schedule.json` (run `npm run data:build` to copy them into `src/data/puzzles.json`).

- **Never use em-dashes (—) or en-dashes used as dashes (–).** They read as AI-generated. Use a comma, colon, parentheses, or split the sentence instead.
- Keep each fact to one or two short sentences, factual and checkable.

## Writing Learn page text

The Learn page's movement descriptions live in `data/learn.json`. The same rules apply (no em-dashes or en-dashes; `npm run data:build` rejects them). A new movement in the schedule needs an entry there before the build passes. Pick 4 to 6 works that show the movement's look at a glance, check them by eye, then run `npm run data:sizes` and `npm run data:build`.
