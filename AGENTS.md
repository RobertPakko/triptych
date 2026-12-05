# Notes for agents

## Writing fun facts

Fun facts live in the `fact` field of each round in `data/schedule.json` (run `npm run data:build` to copy them into `src/data/puzzles.json`).

- **Never use em-dashes (—) or en-dashes used as dashes (–).** They read as AI-generated. Use a comma, colon, parentheses, or split the sentence instead.
- Keep each fact to one or two short sentences, factual and checkable.

## Writing museum text

The museum's movement descriptions live in `data/learn.json`: an era, a summary, `cues` (things to look for) and `mistakes` (the movements it's confused with, as `{ "vs", "text" }`, shown under "Common mistakes"). The same rules apply (no em-dashes or en-dashes; `npm run data:build` rejects them).

## Choosing what goes in the game: flat art from everywhere

Triptych is about **flat visual art from every culture and era**, not just the European canon. When picking rounds or Learn examples, keep both halves of that in mind.

**What counts as flat.** Anything that reads as a picture on a wall when photographed straight on:

- paintings, watercolours, drawings, prints and woodblock prints
- hanging scrolls, handscrolls, album leaves, folding screens
- manuscript pages, miniatures, codex pages, icons
- murals, frescoes, mosaics
- textiles: barkcloth (tapa), weavings, tapestries, embroidery, quilts, carpets
- low reliefs and carved stone panels (Maya lintels and stelae, Chavín and Tiwanaku panels, Egyptian tomb reliefs)

Not freestanding sculpture, vessels, masks, jewellery, weapons or tools. If you have to explain what the object *is* before anyone can look at it as art, it's an anthropology artifact; leave it out.

**The image has to be flat too.** Use only images that are taken straight on, cropped to the work, evenly lit, and show the whole work (or a deliberate, well-known detail). No museum-case shots, angled walls, frames that dominate, or people in front. For textiles and reliefs this matters most: skip a work rather than use a poor photo of it.

**Spread it around.** Aim for every day to mix regions and eras, with at least one round from outside Europe and North America whenever the data allows. Over a week, try to reach East Asia, South Asia and the Islamic world, Africa, the Americas and Oceania, and both pre-1500 and modern work. Don't pad a thin tradition with weak examples: one strong Ethiopian or barkcloth round beats three dull ones.

**Where the data comes from.** `npm run data:fetch` writes:

- `data/candidates.json`: artist+movement groups (the only kind of round the build supports today). Works have a `type` (painting, print, handscroll, textile...). A work marked `"movementFrom": "artist"` had no movement of its own on Wikidata and inherited its artist's only movement (this is how Hokusai's prints become ukiyo-e). Check those by eye: the artist's tag can be wrong for a given work, especially early or late in a career. Artists with several movements on Wikidata only inherit through the hand-picked `inherit` list in `data/movement-rules.json` (artist QID to movement QID); add to it when a major artist is missing, then re-run `npm run data:fetch`. Many non-European works have few or no Wikipedia sitelinks, so the score undersells them; pick by eye, not by score.
- `data/anonymous-candidates.json`: works with no named artist, grouped by movement (P135) or culture (P2596), with up to 30 examples each. Use them for the museum and for rounds with no artist.
- Hand-picked Commons files: `{ file, title, year }` (plus `artist` in the museum, see `data/learn.json`). Use them when a tradition's best images aren't in either candidates file.

**Rounds with no artist.** Ancient, anonymous and folk work (Egyptian tomb painting, Andean textiles) makes a round with no bonus question: leave out `artist` and list the three `works`, each a QID from either candidates file, `{ "id", "title" }` to fix a missing or bad label, or a `{ file, title, year }` Commons file. Years before AD 1 are negative (-1350 shows as "1350 BC"); check them, since Wikidata sometimes drops the minus sign or gives the start of a date range. The game hides the artist question, the share text shows ➖ for the round, and stats don't count it against artist accuracy. Mix these in with artist rounds rather than filling a day with them, since the bonus star is part of the fun.

**Always list a round's three works.** Every round in `data/schedule.json` names its works in `works`. Without that, the build picks the top three from the candidates, and a later `npm run data:fetch` can silently swap the paintings in days people have already played.

**Copyright.** Use only images on Wikimedia Commons (never English Wikipedia's "non-free" uploads, Fandom or Pinterest). Commons only keeps free images, but modern work is still risky: skip artists who died after about 1955 unless the Commons file is clearly licensed, and expect little or nothing for contemporary Indigenous, African or Mexican muralist art.

**Movement names.** Cultures are often duplicated on Wikidata ("Ancient Rome", "culture of ancient Rome", "Roman civilization"). Before using one as an answer, add `synonyms` or `parents` in `data/movement-rules.json` so every reasonable name is accepted, and `rename` it if the Wikidata label is awkward. Cultures aren't on Wikidata's list of art movements, so also add the canonical QID to `include` (and give it a `rename`, such as "Ancient Egyptian"); otherwise the museum entry fails to build. Small cultures that players can't be expected to tell apart (Wari, Chimú, Inka) should get a broader `parents` entry (Andean) so either answer counts. Keep that umbrella to one visual tradition, though: Andean weaving, Maya carving and Aztec codices look nothing alike, so they are separate movements rather than one "Pre-Columbian art". Leave "art" off a name when the rest stands on its own ("Aztec", "Gothic", "Insular"); keep it only where the name needs it ("Abstract art", "Naïve art", "Ledger art").

## Generating new puzzles: keep the museum in step

Whenever you add days to `data/schedule.json`, check the museum (`data/learn.json`) too:

1. **Every movement used as a round's answer needs a museum entry.** `npm run data:build` fails if one is missing, because the "How can you tell?" button opens it, and because the Movement suggestions in the guess box are exactly the museum's movements (a movement missing from the museum can't be guessed). Add the movement to `data/learn.json` in its rough chronological place, with the text above, a `room`, and 4 to 6 works.
2. **Keep the examples varied.** While a round is unanswered, the museum hides that round's paintings and avoids hanging a painting by its artist on the wall. If all of a movement's examples are by one artist who is about to appear in a puzzle, add a work by someone else so the movement still has something to show.
3. **Pick works by eye.** Choose works that show the movement's look at a glance, check them (title, image and year), then run `npm run data:sizes` (records image sizes for the wall layout) and `npm run data:build`.

## Museum rooms

The museum is a map of rooms, each a span of dates (`rooms` in `data/learn.json`, in date order). Players hunting for a style during a round have to work out roughly when it's from and find the right room, so:

- **Rooms are dates only.** A room's `label` is its years ("1500 to 1600"), never a movement or a region, so the map doesn't give answers away. Every room mixes every part of the world that was making art then; there are no regional rooms.
- **Hang each movement once**, in the room covering the years it flourished most, even if it lasted centuries (the Kanō school, Byzantine icons). Its `era` still shows the full span.
- **Six rooms, and they can be crowded.** The museum stays at six rooms: Before 1300, 1300 to 1550, 1550 to 1800, 1800 to 1860, 1860 to 1900 and 1900 onwards. Crowded rooms are fine, since spotting the right style on a busy wall is part of the hunt, and a full room is never a reason to leave out an interesting movement. If one room grows far past the others (the build warns past 18), move its boundary dates rather than adding a seventh room.
- **The entrance hall** (`entrance` in `data/learn.json`) holds one piece beside the map: a cave hand stencil with the owner's own poetic text. It isn't a movement: no round uses it, it isn't a guess, and it has no common mistakes. Leave its text alone, and don't hang prehistoric cave painting in a room.
- **The hall is a render.** The entrance is a panorama made in Blender by `scripts/hall` (`npm run hall:fetch`, then `npm run hall:render`, about 20 minutes on a GPU). It bakes in the six doors, each room's wall colour and a few of its paintings, so re-render after changing a room's `wall` or the number of rooms. Room labels are lettered in the page, so changing a room's dates needs no render.
- **Walls** (`wall`) are a colour per room: `stone`, `green`, `crimson`, `blue`, `ochre` or `white` (defined in `src/global.css`). Pick by era, not by culture: no room should be themed after one region's architecture.
