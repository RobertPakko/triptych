# Notes for agents

## Writing fun facts

Fun facts live in the `fact` field of each round in `data/schedule.json` (run `npm run data:build` to copy them into `src/data/puzzles.json`).

- **Never use em-dashes (—) or en-dashes used as dashes (–).** They read as AI-generated. Use a comma, colon, parentheses, or split the sentence instead.
- Keep each fact to one or two short sentences, factual and checkable.
