# The making of Ring True: check the story

The film "How to tune a bell you cannot hear" says that the first version of this game passed all 29 of its tests while its main promise was missing. This folder lets you check that.

- `first-version/`: the game on 24 December 2026, before the review's findings were fixed. Serve it from any web server to play it.
- `evidence/quotes.md`: words quoted in the film, and other passages from the same briefs and reports. Those on screen are marked.
- `evidence/review-shots/`: some of the reviewer's own screenshots of that first version.
- `evidence/tests-old-*.txt`: its 29 passing tests. `tests-*.txt`: the 44 of the present game.
- `evidence/measure-first-version.txt`, `measure-now.txt`: the last peal measured before and after.
- `evidence/film-numbers.json`: the numbers shown in the film. `finished-film.txt`: the same numbers, measured again from the finished film's sound.

## What changed

| | First version | Now |
|---|---|---|
| One bell in the tower, left sour: swell | 0.0 dB | 6.8 dB |
| The same bell, tuned: swell | 0.0 dB | 0.0 dB |
| Full peal, throbbing when left sour, compared with tuned | 3% less | 23% more |
| Last peal, loudness pull by pull | -14.8 to -14.6 LUFS | -23.0 to -12.3 LUFS |

Swell is how much louder and softer the lip's note gets, once its steady fading is taken out. The change is plain on one bell and smaller in the full peal.

## Run the old tests

    cd first-version
    node --test tests/model.test.mjs
    node --test tests/audio.test.mjs

The second needs Playwright. If it lives elsewhere, set `PLAYWRIGHT_DIR` to its `node_modules` folder.

The game, the briefs and the review were made by AI. The sound was checked by measurement, not by ear. Commissioned and entered by Mosab.
