# Working on SledForge

Notes for whoever picks this up next, human or agent. Update this file and `ENGINE-NOTES.md` as you learn things, in the same change as the code.

## Map

| Path | What it is |
|---|---|
| `sledforge/__init__.py`, `tools.py` | The Blender add-on: panel, import, export, painting |
| `sledforge/road.py` | The road builder: road curve, pieces, landmarks and the landmark library, scenery per course, and moving lanes, gates and props to the new road |
| `sledforge/remodel.py` | Snow and lanes whose topology changed, and Fit to snow |
| `sledforge/lanes.py` | Lane rules: where CPU riders may change lane, the buttons, and the colored points |
| `sledforge/model.py` | Outside models as landmarks: simplifying, pictures, light, and which side is drawn |
| `sledforge/engine.cjs` | **Generated.** Edit `compiler/*.cjs`, then run `python3 compiler/build.py` |
| `compiler/minimap.cjs` | The course map on the race screen: the picture in `LoadL?.psh` and the record in the game program that places the rider arrows |
| `compiler/patch.cjs` | Track patches: the format, making and applying them |
| `compiler/` | The engine sources. They share one scope and are joined in the order listed in `build.py` |
| `tests/*.py`, `smoke.py` | Blender tests against the packaged ZIP. `beginner.py` tries a newcomer's mistakes |
| `tests/report.mjs` | Rebuilds all 14 original courses and checks that nothing moves, also where riders return after a crash |
| `tests/storm-js/` | A separate disc reader, copied from the Storm JS port. Used to check the writer. Do not edit |
| `playtest/` | Races exported discs in the real game, without a window |
| `examples/` | One shared track as a patch. `tests/patch.py` checks that it still applies |
| `docs/` | Picture how-tos. Screenshots are fine here, extracted game files are not. Retake them when the panel changes |
| `ENGINE-NOTES.md` | File formats and game behavior, with evidence |

Blender calls `engine.cjs` with one JSON request on stdin and reads JSON or a path back. One Blender unit is 100 game units. Blender `(x, y, z)` is game `(x, -z, y)`, so **game Y grows downward**.

## Rules that matter

- **Never commit game data.** No `.bin`, `.cue`, `.blend`, BIOS, saved state, or JSON extracted from the disc.
- **Disc copies are 280 MB.** Use a temporary folder, keep one at a time and delete it straight away, also when a test fails.
- Never write to the original BIN. The engine checks its SHA-256 and refuses to overwrite existing files.
- An import followed by an untouched export must equal the original disc byte for byte, on all 14 courses.
- **Custom tracks do not belong in this repository**, apart from `examples/Cryptid Country.sledpatch`, which the user chose as a track to try right away. Never add its `.blend` or disc copy. Other tracks stay out, and they should not need a script. If a track idea cannot be built with the add-on's own buttons, improve the add-on.
- Commit or push only when the user says so.
- The user is new to Blender. Anything they must do should be a button with a plain message.

## How to check a change

Set `STORM_BIN` to the original Track 01 BIN first.

1. `python3 compiler/build.py`
2. `blender --background --factory-startup --python-exit-code 1 --python tests/full.py`, with `ALL_SLOTS=1` before a release. Tests run the ZIP, so build first.
3. The same for `smoke.py`, `tests/beginner.py`, `tests/lanes.py`, `tests/model.py`, `tests/patch.py`, `tests/remodel.py` and `tests/road.py` (`SLOTS=2,9` picks courses, `SHOTS=folder` keeps race pictures), then `node tests/report.mjs`.
4. `python3 playtest/suite.py [filter]` with `SLED_EMU` set. See `playtest/README.md`. File checks cannot tell you whether a race can be finished. This can.
5. Look at the pictures too (`--shots`, `--every 2`). Wrong colors and backward signs pass every other check.

## How an export flows

1. `export()` collects edits by `sf_key`. `remodel.request()` decides whether snow or lanes changed topology.
2. If not, points are moved in the original files and their fine collision detail survives (`compile` in `model.cjs`).
3. If so, the request carries a `mesh`. `rebuild.cjs` first writes a course with the new snow, then the normal path applies props, triggers and the rest to that. Imported faces carry `SF Source`, `SF Ground` and `SF Base Grip` attributes, which Blender copies to new faces.
4. `road.py` writes an ordinary Snowfield mesh plus `piece` objects, which `remodel.whole()` merges. `road`, `bit` and `oldsnow` objects are never exported. **Build road** can be pressed again and again: it must not move anything when the road has not changed. It replaces Snowfield, so the button asks first when `shaped()` finds changes made by hand. Calling the operator from a script skips that question and only reports a warning.
   A model of the user's own is also a `piece`. Its full mesh stays in `o.sf_model.mesh`, and every setting makes the game mesh again from that.
5. `report.cjs` looks for problems. Its limits are calibrated so that all 14 original courses come out clean. Keep it that way.
6. `withMinimap` redraws the race screen's map when the lanes moved, and writes its record into the game program.
7. `writeBuild` clones the source and patches changed sectors. It only replaces files whose CUE starts with `REM Made by SledForge`.

8. **Save track patch** compiles the same way, then `makePatch` compares the course archive with the original and checks that the patch gives the same disc before saving it. `applyPatch` needs no Blender scene.

## Known limits and ideas

- **Patches people shared must keep working.** `SLEDPAT1` refers to files of the original disc by number, in the order of `library()`, and expects `pack()` output to fit. Never change `library()`. For another format, add a new name and keep reading the old one. `tests/patch.mjs` guards this.
- Patches come from strangers. Keep every length, offset and name checked in `readPatch`, `followRecipe` and `applyPatch`.
- A patch changes one course, so one disc with several shared tracks is possible: only `sha` checks and the file handling stand in the way.
- The road builder was raced on courses 1 to 11 with one sample road each (2026-12-16). All three AI riders finished everywhere. Roads on 12 to 14 were only exported and checked.
- Shortcuts, Pine forest banks and narrow roads were raced on Pine Valley only (2026-12-17). The AI riders never take a shortcut. The playtest rider can, if its line is changed.
- The menu name stays that of the replaced course. The minimap is drawn again from the AI lanes on every export and patch apply where the lanes differ from the original (`withMinimap`), in the original style, and the course's record in the game program is rewritten so the rider arrows follow (ENGINE-NOTES "Minimap"). Untouched lanes keep the original map, so untouched exports stay identical. A route too long for the map's video memory is drawn smaller, down to 60%. When it still does not fit, or the course has no room left on the disc, the old minimap stays and the export says so. The minimap never stops an export. Shortcuts are not drawn, because the lanes do not take them. Mirror mode was checked with the new map of Corkscrew Moguls (2026-12-19): the map flips and the arrows stay on it. The saved state in `playtest/` holds the original program in RAM, so its races show new maps with the old arrow places: test arrows by booting from power-on.
- Courses 12 to 14 have not been raced, because the saved state has them locked.
- **Play in emulator** was used by hand with DuckStation on a Mac (2026-12-16), in an earlier version of the button. Windows paths in `find_emulator` are a best guess. Nothing has been tested on Windows, Linux or a console.
- The emulator path lives in the add-on preferences, so it is never saved into a shared `.blend`.
- Models of the user's own are scenery, with two choices. Sleds ride on top, or bump into them. **Sleds bump into it** raises the ground map by 4 units at each 128-unit corner near the foot of the model (`remodel.solid`, `bumps` in `rebuild.cjs`), so it is a little wider than it looks. Breakable or moving ones would need new archive files.
- Night light on models is matched to the course by numbers and has not been seen in the game.
- **New route from scratch** starts a road builder road on the chosen course by default (`scratch` setting). **Loop builder** is the older web-editor path (`terrain` in `model.cjs`): old requests use one fixed 55 × 53 grid with the route inside ±120 × ±114. With `trim` the grid keeps that spacing but covers only the route's own box, and the ground map and drawing cells follow the snow, up to 73 × 63 ground cells of 512 (`AREA`, drawn in Blender as the blue `looparea` frame minus the bank margin). Loops that filled a bigger frame hung on the loading screen because they passed the game's 1500 texture records (ENGINE-NOTES "Texture records"): every triangle cut along the bank tops had its own texture places. `snap` (2 or 4, Blender's **Texture steps**) rounds the loop's grid places to half or quarter steps, and `checkTextureRecords` refuses any export over 1500, painted faces included. Count records with `textureRecords`, never faces. Loops filling the 73 × 63 frame were raced on courses 1, 5, 9, 10 and 11 in every bank style, with quarter and half steps (2026-12-19): all CPU riders finished. On trimmed loops the bank styles' rolling and corner banking stop at the trail edge, so a flat loop gives a flat trail. Always 45 lane points from Super Snocross 1 (slot 9). With `layout.trim` the snow is cut along the bank tops (triangles split on the line, new points carry fractional grid places in `grid` for their UVs), openings under 24 units are closed using the distance to the outline unless the snow in that opening differs by more than `STEEP` in height (a high and a low pass side by side would get a cliff), and the collision map follows the same field. `layout.heights` (game units below the first point, one per loop point) makes hills: it follows the route's own Catmull-Rom curve and fades out near the start. The track sits at the drawn height (`layout.level`, the start's game y + 312), unless part of it is above y −1312 (Z 13.12): then it sinks as a whole, start included (`loopDrop`), since the game draws little above y −1990. The gates follow the ground on trimmed loops. With `trim` the race starts at the first loop point, heading along the curve (`startFrame`): the gantry turns with the trail, while the grid, the start reference and boxes 19 to 21 (finish 8, arm 16, clear 32) use the nearest quarter turn, because boxes are axis aligned, and grow across the trail for angled starts. Blender sends the loop starting at the point nearest the Start arrow (`loopstart`), toward the neighbor it points to. Moved starts were raced on courses 2, 5 and 9, both directions and at an angle (2026-12-19). The camera flight before the race still uses the template's places. Requests saved without `trim` must keep the full grid and old gates, because Blender edits refer to point numbers. Trimmed loops were raced on courses 1, 5, 8, 9, 10 and 11 in every bank style, and hilly ones (`HILLS` in `playtest/suite.py`) on 5, 9 and 10 (2026-12-19): all CPU riders finished.
- **Collect landmarks** (`collect` in `road.py`) copies a course's set pieces into a library row above the map, tagged `asset`, which is in `KEYS` and never exported. A set piece is any face of a loose part, or of the main sheet with a texture the road builder's `theme` does not use and that is not `HP*` or `SN01`; faces whose boxes come within half a unit are one piece. A group wider than 110 units is split again by texture family (the letters of its texture names): the North Star hull on Glacial Grind touches the cave and cliff walls and otherwise vanished into a 259-unit group. Then pieces are dropped as scraps (under 8 faces or 2.5 units), as ground (wider than 110), as low and flat (rims of water holes), as mostly plain snow or trail (loose lips), and as long thin strips of bank: seen from above they cover less than 7 square units per unit of length, after closing gaps of up to 12 units (`GAP`), so a ring of walls such as a hull counts as covering its inside. Look-alike copies are kept once, with a count. Names are `Landmark N · texture`: guessed names from texture prefixes were wrong more often than right. Pieces are built with `cut`, which copies the faces and every attribute into a new mesh; deleting the rest with bmesh crashed Blender now and then. Checked on all 14 courses (2026-12-19) with pictures: 8 to 40 pieces each, under a second. Hard Pack still lets a few bank strips through. **Place at 3D cursor** copies one as an ordinary `piece`, on the ground faces below the cursor, or at the cursor's height where there are none.
- **A landmark more than about 35 units from the road is never seen in the game**, even a 50-unit tower in the middle of an open loop. Put landmarks beside the road, or across it: the trail runs under the oil rig on Glacial Grind, and a library rig placed at the same offset and turn relative to the new road (`before_lane`, `sf_home`) works the same way.
- When **Build road** moves the course's own props, one 3 units or wider that would overlap the road stands on the first stretch of new snow beside it that is flat for its width and no more than 3 units below the road (a wall top, an open shoulder), measured on the built snow because walls are crests, not the plateaus `OUT` suggests. Without one it goes out of sight under the map at −73. Before, igloos stood half inside walls. Props are moved in groups of the same file number only when they stand within 3 units of each other: sign 01 and barrier 01 on Glacial Grind are far apart, and the barrier was thrown 12 units into the air. A barrier across a chasm still has nothing under it (Pine Valley in `tests/road.py`).
- `tests/road.py` fails on Super Snocross 2 (slot 10): its shortcut has a hole at 7.5 units. It fails the same way at 0.6.7, so it is older than the library.
- A course takes only so many new props ("Breakables exceed capacity", 10 on Glacial Grind), and a prop must stand on mapped ground: half a road width off the line is safe, 6 units off a narrow road is not.
- Water, banners and existing props still need their original point counts.
- No warning yet for long open descents that show black.
- Lane rules (flags) are set per point with the **CPU riders** buttons and kept in point attributes, see ENGINE-NOTES "What SledForge writes". A new road gets the Snocross flags 2, 3, 3, 1 everywhere (`laneFlags` in `base.cjs`, `FREE` in `lanes.py`, keep them equal). Keep and free were raced on Pine Valley (2026-12-17). Catch-up points have not been raced, because they only act on riders far behind the player. The colored points are drawn by a viewport handler and cannot be checked in `--background`; look at them in a real window.
- Sled tuning is not in the add-on. It works by editing `ratings.txt` (and likely `upgrades.txt`) in LOAD00.BIG, not in the course, see ENGINE-NOTES "Sled stats". That changes the whole game, not one track, and `SLEDPAT1` cannot carry it, because it holds one course from 1 to 14. Stats stop at 107 and top speed stops mattering near 65 to 90. Faster classes work by changing entries 26 to 31 of the table at 0xa3550 in the game program, tested on two discs made by hand (ENGINE-NOTES "Ludicrous speed", "One class up"). Apart from the minimap table, the add-on does not write the program file. A real fourth class means changing its code: setting the class to 1000 made sleds slower.

## Lessons

- **Watch the total size of a course**, see ENGINE-NOTES. Holes under the sleds looked like a mesh fault for hours and were a memory limit.
- **Watch the size of worldN.psx too.** It has a lower limit of its own, see ENGINE-NOTES. A course that never finishes loading is usually this.
- **Compare textures with the original numerically.** Until 2026-12-17 the road builder hung every wall picture upside down and mirrored one side. Rock hid it. Trees did not.
- **Judge landmarks in the game, not in Blender.** Blender shows the whole course. The game shows about 35 units, and a ramp hides whatever it leads to. Put a landmark beside or across a low straight.
- **When the game hangs while loading, look at the CPU before guessing.** The harness core exports `psxRegs`. A frozen bar on big loops was the game's own assertion on its texture record table, found in minutes after a day of ruling out sizes.
- **Copy the originals' habits in video memory, even unexplained ones.** New minimap pieces in the one column and row the originals never use showed garbage, and pieces packed without the originals' free row showed dotted lines.
- **Measure claims.** Node's `COPYFILE_FICLONE` silently made full 280 MB copies on macOS. Only free space showed it.

- **Compare with the original course before blaming the exporter.** Riders jam in tight spots on some stock courses too, depending on traffic. `playtest.py --wait` reshuffles the race.
- The playtest autopilot never brakes, so it gets stuck on mountain courses and is then put back on the line. The verdict comes from the game's three own riders.
- **Riders finishing does not prove a track is fine.** On a new Lost Peak road everyone finished, yet crashed riders were sent across the map. Watch positions for jumps, and expect other GAM tables that hold indices.
- **Pass discs to the compiler as `Uint8Array`, never as a Node `Buffer`.** `Buffer.slice` returns a view rather than a copy, so `sector()` wipes the sector address it means to restore, and the game hangs at the start of the loading screen. It looked like an archive layout fault for an hour.
- Blender's Decimate stops dead at edges shared by more than two faces. `model.py` splits those first.
- **Pictures for `docs/`:** in Blender, call `bpy.ops.screen.screenshot_area` in its own step after changing the view. In the same script it captures nothing, because the area has not been drawn yet. Point the Track 01 BIN field at a neutral path such as a link in `/tmp/Sled Storm/`, so no home folder shows, and crop off the sidebar's tab strip (`ffmpeg -vf crop=1546:837:0:0` on a 1574-wide area). A patch applied from such a link still lands beside the real disc, so delete it.
- **Blender stops updating `matrix_world` for objects in a group switched off in the viewport**, and import switches off Triggers, Scenery and Segments. A loop built from scratch wrote all its gates at the map's centre and counted no laps (2026-12-19). Read places only after `tools.refresh(root)`. Tests cannot catch this: in `--background` Blender updates hidden objects anyway.
- Blender returns 180 degrees as either sign. Compare headings modulo 4096, or untouched courses change.
- The compiler began as the engine of a web editor, so some functions serve features Blender does not expose, such as `bends`, `features` and `sections`.
