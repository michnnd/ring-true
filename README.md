# Ring True

A browser game about tuning bells and ringing them. You put a bell on a lathe, hear two close tones throb against each other, and shave metal until the throb stops. Then you hang the bell and ring it in time with the others, exactly as you left it. Your mistakes are in the music.

Five new bells, one old one, about seven minutes. Open `index.html` from any web server or sub-folder (GitHub Pages works as is). No libraries, no network calls, no tracking, no files for sound or pictures. Progress is kept in the browser.

## Controls

| | Touch | Mouse | Keys |
|---|---|---|---|
| Hear a ring | tap it | click it | arrows choose, Enter strikes |
| Cut | hold it | hold it | hold Space |
| Ring | left or right side of the screen | any click rings whichever bell is due | F and J, or Space for whichever is due |
| Begin a ringing | tap anywhere | click anywhere | F, J or Space (any key for the first) |
| Pause, settings | Menu | Menu | Escape |

Everything can be played with the sound off: each ring swells and shrinks with the real throb, green means cut too far, and the menu can show the throb as a number. "Reduce motion" follows the system setting and can be changed.

## How the acoustics work

- A bell is 14 partials. The five that tuners work on (hum, prime, tierce, quint, nominal) should stand at 1/2, 1, 6/5, 3/2 and 2 times the strike note.
- The guide is a plain tone at the right pitch. Bell and guide are two sounds a few hertz apart, so they beat at exactly the difference. Nothing fakes the throb: on the lathe the picture is driven by the measured strength of the two tones together.
- You look down into the bell, so each circle is a height of the wall. A cut lowers one partial most and drags its neighbours a little. Following a working bell tuner's account, the shoulder flattens the prime fastest, the middle the hum, the lip the nominal.
- Nothing ever goes up. If a ring is too low, the only cure is to bring the rest of the bell down to it, and then the whole bell sits low among its neighbours.
- The six bells are tuned in whole-number ratios to the old tenor (5/3, 3/2, 4/3, 5/4, 9/8, 1), so they share tones. A treble with a sharp tierce beats against the tenor's nominal when both ring.
- The tenor's own partials are slightly split pairs, as in many old bells. It throbs 2.78 times a second, once per blow of the ringing. If you cut the throb away, that pulse is gone from the last peal.
- The ringing is plain hunt with the tenor behind, blows 0.36 s apart, with the traditional one-blow gap before each handstroke.

- The last peal grows. Strokes go from half strength to full (a lighter blow is duller as well as quieter), the tower opens, a drone on the bells' own hum notes comes in, and more of the ropes become yours. It ends on the tenor alone. `tools/measure.mjs` prints its loudness pull by pull.

## Simplifications

- A hung bell has no guide note beside it, so the throb left on the lathe would vanish in the tower. Here an untrue ring hangs as a pair, the note it has and the note it should have, and throbs at the rate you left it. A true ring sounds as one. In a real bell such pairs come from lopsidedness, not from tuning.
- Real cuts affect several partials more tangledly than this, and tierce and nominal are hard to separate. Here each height has one clear owner.
- Real upper partials stay a little stretched. Here they settle on whole numbers as their ring comes true, so a good bell sounds plainly better.
- A new bell that is true has no warble at all, so that the old one's means something. A real warble cannot be simply turned out on a lathe.
- A tower bell sounds some time after the pull. Here it sounds at the pull, and one player rings two, as handbell ringers do.
- While the tool cuts, the ring sings steadily.

## Tests

- `node --test tests/model.test.mjs`: tuning, cutting, plain hunt, timing judgement, marks.
- `node --test tests/audio.test.mjs`: renders the real sound engine offline and measures beat rates, partials, levels, onsets and clicks, how far the last peal builds, and how plainly a bell left sour is heard.
- `node --test tests/bugs.test.mjs`: one test for each fault found by a player, and for the before and after buttons.
- `node tests/play.mjs all [folder]`: plays the whole game in real time with real touches, clicks and keys at 390x844, 820x1180 and 1440x900, plus one careless player who overshoots, misses, pauses and leaves the tab.
- `node tools/video.mjs trailer` or `gameplay`: films the game frame by frame with its own sound (needs ffmpeg).
- `node tools/measure.mjs`: loudness of the last peal over time, and how much the tuning is heard in it.

All but the first need Playwright; if it lives elsewhere, set `PLAYWRIGHT_DIR` to its `node_modules` folder. The sound was checked by measurement.

## Credits

Built with AI (Claude, by Anthropic): design, code, art, sound and text. Entered by Mosab.

Cold Hythe and everyone in it are invented. Background reading on bells: Bill Hibberts's pages on bell tuning, an interview with the tuner Benjamin Kipling, and general references on change ringing.
