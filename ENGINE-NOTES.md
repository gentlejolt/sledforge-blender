# Sled Storm engine notes for SledForge

These findings apply to the North American SLUS_009.55 disc. File offsets below refer to decompressed archive members and use little-endian values. Code addresses omit the 0x80000000 prefix. For example, 0x3f7fc maps to raw EXE offset 0x3f7fc − 0x10000 + 0x800. Do not transfer addresses directly to the PAL recompilation.

## When a track looks right but rides wrong

The world mesh draws the snow. CLX supplies the ground. GAM holds the starting grid, routes and object references. A change to one does not update the others. X and Z span the map. **Increasing Y lowers the surface.** When moving a section, check all three files and both lighting variants.

### CLX collision

The sampler at 0x3f7fc is reproduced in `tests/storm-js/terrain.js`, which has the complete algorithm.

- Header words at +0 and +4 give grid dimensions after multiplying each by four and adding four. Subtract 256 from the X and Z origins at +8 and +12. The signed 16-bit grid starts at +20 and contains the count at +16. The layer pair table begins at 24 + 2 × count.
- A coarse cell spans 128 units. A top-left value ≥ −16384 points to a refined block at grid index 2 × (value + 16384). Its six samples form four 64-unit cells with shared far edges. Rebuild neighboring edges when sculpting.
- A resolved value below −26000 selects pair number −26000 − value. Use the second height when query Y exceeds the first decoded height by more than 192 units. Decode by adding 24000. Check a bridge from above and below. Sampling from a fixed sky height can put paths or props on the wrong deck.
- The diagonal runs from the low-X, low-Z corner to the opposite corner. Use the triangle chosen by local Z < local X. **Keep the three low bits while interpolating.** Material is the larger of the low three bits at the other two corners. A paint stroke can therefore affect the neighboring triangle.
- The five suspension probes include two skis at X ±75, Z +80, two rear contacts at X ±45, Z −80, and a center probe. Outer probes sit 50 units below the origin and the center sits 20 below. Suspension travel is 32 units. Test both sides of a narrow chute, especially diagonal seams. A clear centerline alone does not guarantee a safe landing.
- Landing prediction can report water before impact. Check actual contact for hazards. Material 4 identifies water. **Provisional in Storm JS** — skimming needs speed ≥25 simulation units/tick and a floor within 32 units of the shader. These numbers are tuning choices. Never bake them into disc exports. A decoded −2000 is treated as void in the port.

- The count at +16 can be larger than width × height. Kodiak Canyon, Perilous Pass, Lost Peak and Super Snocross 5 keep refined samples past the end of the grid. Use the count, never width × height, to find the pair table. Elsewhere refined samples sit in grid corners that are otherwise empty, so new ground there would overwrite them.
- The pair count is the 32-bit value at 20 + 2 × count. Pair zero is −26000, −26000, which means no ground.
- Some snow is ridden on but never drawn, and some drawn snow overhangs the grid. Rebuilding collision from visible snow alone lost ground along the AI lanes on 10 of 14 courses. `compiler/rebuild.cjs` therefore keeps the original values wherever the snow has not changed. Rebuilding an unchanged course reproduces the sampled ground exactly on all 14.

### World geometry and art

Use worldN.psx with worldN.nor by day, nworldN.psx with nworldN.nor at night. The world header gives vertex and face counts as two 32-bit words. World vertices occupy 12 bytes each. Faces occupy 28 bytes each.

**Face byte +13 equal to 2 switches the three indices to the NOR vertex bank.** Ordinary vertex indices can still pass bounds checks. Using the wrong bank produced long triangles across Hard Pack and Glacial Grind and missing water beneath the bridge. NOR stride is 28 bytes by day and 32 by night. XYZ are signed shorts at +0/+2/+4 and RGB starts at +8. Preserve unknown fields. Type 2 also includes start banners. Do not discard all long faces or treat every type 2 face as liquid.

Face indices are 32-bit at +0/+4/+8. The four-character texture key joins two bytes at +18 with two at +22. UV pairs in vertex order start at +16/+20/+14. Storm JS flips V for rendering. World texture archives use two-digit numbering, e.g. world03.psh. Preserve the original indexed texels and palettes.

| Stock course | ID | Water keys | Water triangles per lighting variant |
|---|---:|---|---:|
| Hard Pack | 3 | WL11–WL14 | 543 |
| Eagle Ridge | 4 | WR01–WR03 | 144 |
| Glacial Grind | 5 | WL11–WL14 | 136 |
| Super Snocross 5 | 13 | WL_A–WL_D | 36 |

These are regression fixtures for stock tracks, never limits on edited tracks. WL11 adjoins WL12 on the right and WL13 below. Keep shared UV boundaries when stretching a crossing.

### GAM routes, wildlife and points

| Field | Location | Editor consequence |
|---|---|---|
| Grid | 0x568 + 8 × slot | Four signed shorts X, Y, Z, heading. Check all four spawns and banner direction. |
| Route | 0x590 + 512 × line + 8 × point | Counts at +0 and +4. Preserve the fourth short. Check every fork and the last-to-first seam. The stride fits 64 records per line. |
| Animal | 0x1590 + 116 × index | Count at +8 in header. Type at record +0, last path index at +4, XYZ at +12 with stride 8, up to 13 points. |
| Breakable | 0x2648 + 28 × index | Count at header +32. Type is a short at record +0. Filename occupies 24 bytes at +4. |

Animal IDs in the loader are bear, bunny, ram, wolf and pengy starting at zero. Reproject the whole path onto the intended CLX layer after moving snow. Check the feet during playback. Face thin signs toward incoming traffic.

0x797d0 loads the listed breakables. Scanning the archive for every possible model can render unused copies on top of active props, leaving a visible sign after scoring. Keep the model and GAM entry together. Award values from 0x79d24–0x79d48 and 0x3ecf4 are 500 for types 0/1, 100 for type 2, 50 for type 3 and 7500 for a rabbit. The type controls the award. Swapping artwork alone can leave the old score.

## Before shipping a new piece

1. Inspect both day and night geometry, including NOR and the start banner.
2. Sample CLX under both skis and treads through the joint, then check the lower route independently at every crossing.
3. Ride slowly and at speed, brake on slush, jump over it and test recovery from a hole.
4. Run a full grid through all forks for multiple laps. Watch for a rider reversing near a seam.
5. Hit a prop once. Verify the model disappears and the score changes once. Check moving wildlife along the full path.
6. Race the exported disc with `playtest/` and look at the pictures. Storm JS is an independent implementation and its AI, thresholds and recovery remain approximate.

For future findings, record the disc revision, file offset or routine, a reproducing course and a test. Keep observations separate from port-specific estimates.

## Steering, posture and restart checks

The North American Glacial Grind recordings show a subtle mismatch between terrain.txt comments and runtime behavior. The low two bits returned by 0x2d43c select the terrain block for 0x37dfc. Standing (clip 14) used block 2, sitting (clip 13) used block 1. Circle switched between those two in both stopped and moving tests. The transition clips 16 and 28 ran for seven ticks in the stationary capture. Preserve the original table order.

Steering and RPM use the surface from 0x37b68 **before** the force calculation. Grip also uses the center contact during force evaluation. Test surface transitions at takeoff and on landing. The signed stick request at 0x706f8 uses the full base angle before the slew and limit at 0x34340. A matching shoulder lean permits a tighter turn. Forward and backward input applies opposite vertical forces to front and rear at 0x34844.

The equipment loop at 0x219d0 uses 14 category offsets at 0xa2f00 and 30 upgrades with eight rows of seven signed values each. It caps the sums at 107 before adding the posture modifiers. Some upgrades work outside those tables, including starter behavior at 0x2f114 and power reverse at 0x382cc.

## Surfaces and their pictures (measured 2026-12-27)

The three material bits of a CLX sample count through the blocks of `terrain.txt` in order: 0 hard packed, 1 light powder, 2 big powder, 3 grass, 4 water, 5 ice, 6 wood, 7 rock. The pictures on the 14 original courses agree with that order.

Measured by comparing each rideable face's picture with the material at its center, weighted by area. A picture's family is the letters its name starts with. Families keep one surface across courses:

| Surface | Families | Share |
|---|---|---|
| 0 packed | HP | 96% |
| 1 powder | SN, and small ones such as BALE, BANK, BW, DW, SB | 97% for SN |
| 2 big powder | MD (mud, courses 7, 10 and 11) | 100% |
| 3 grass | GR, GTX (course 1), GIRD (course 10) | 97 to 100% |
| 5 ice | IZ, IW, IA, IC, ICE, ICEA to ICED, INVS | 96 to 100% |
| 6 wood | WD, WDN, WDR, WDOO, TA, TF, TLB, TMB, TRB | 90 to 100% |
| 7 rock | CA, CB, CC, CD, CEN, CF, CIC, CIS, CL, CS, RA, RC | 84 to 100% |

The rest of each share is mostly faces at an edge, where the center falls on a neighbor's sample. No snow picture goes with 4: water is the separate NOR mesh. BR is mixed (a bridge on course 4, powder on 8 and 11), and so are BE, CT, MN and YUN. The add-on's list is `PAIRS` in `tools.py`, and `tests/grip.py` measures it again.

## Sled stats (tested 2026-12-17)

Every course archive, LOAD00 included, carries the same `ratings.txt`, `upgrades.txt` and `terrain.txt`, stored packed. `ratings.txt` gives each of the eight riders seven numbers: handling, stability, acceleration, top speed, grip, braking, tricks. The program has no binary copy of them.

- **The copy in LOAD00.BIG is the one that counts.** The front end loads LOAD00 at power-on and again after quitting a race. It parses `ratings.txt` into 16-bit values at RAM 0xa2c1c, 14 bytes a rider in file order. The character select bars come from this table.
- After track select, each sled's own stats are built from that table at 0xd4450 and on, one 7-value row for each of the 8 snow types. Only then does the course archive load, and its `ratings.txt` overwrites 0xa2c1c too late to matter. Quitting reloads LOAD00 before the next race, so the course copy never takes effect. Restart in the pause menu keeps the sled stats it had.
- Checked on Pine Valley with top speed 99 for every rider. Edited in the course archive only: the sled stayed at 12, also in a second race. Edited in LOAD00 only: the sled got 99 in the first race after power-on and after quit and reselect, and Ryan's top-speed bar on character select was long. Second races (quit, then reselect) with `--wait` 2 and 4 took 47.4–49.1 s against 51.3–55.9 s on the original, with top speeds of 18–21 instead of 17–19. Everyone finished.
- With the playtest's fixed saved state, a run usually repeats to the tenth of a second: the original disc, a rebuilt unchanged archive and both ignored edits all gave 43.5, 45.3, 45.6, 46.3. An untouched copy under another file name once gave 54 to 58 seconds, so compare several runs, not one.
- Writing the table at 0xa2c1c on the track select screen has the same effect as editing LOAD00 (Pine Valley, three runs each with `--wait` 0, 2 and 4). Top speed 0 cut the AI riders' 90th-percentile speed from 17–19 to 15–16 Blender units a second. The lap took about 13 seconds longer in one run and about the same in the others, because traffic decides much of a lap. Top speed 99 raised it to 22–23 and cut 7 to 9 seconds off the lap, and everyone still finished. Acceleration 0 gave a race identical to stock, so that column did nothing measurable here.
- Measured by writing the table at 0xa2c1c on track select, Pine Valley, `--wait` 0, with the distance each sled covers in its first 3 and 6 seconds. Braking and tricks changed nothing in a race. Acceleration 0 to 40 gave byte-identical races, 50 to 60 changed little, and 80 or more gave about 3% more distance. Top speed mattered up to about 65 and not above. Grip 0 made riders much slower.
- **107 is a hard cap.** The equipment loop at 0x219d0 adds owned upgrades (signed level bytes at 0xd4e18, one per shop category, -1 for none; upgrade rows at 0xd9c18, 112 bytes each) to the rider row and stores any sum of 108 or more as 107 (0x21d90). Larger values in `ratings.txt` race exactly like 107. The top item of every category adds +100 or more to every stat but tricks, so any fully upgraded sled sits at 107.
- The physics reads a stat through 0x37dfc(sled, entry). It looks up entry in a table of 40 words at 0xa3550, adds the snow and posture modifier from 0xd8608, and clamps. Top speed is clamped to −50..100 and gives 0.5 to 1.5 times the table value. Acceleration and grip are clamped to 0..100 and blended 70/30. That blend is scaled ×0.40 on a 400 and ×0.45 on a 600, divided by 5 on an 800, and forced to 100 when the flag below is set. The clamp at 100 explains why top speed stops mattering near 65 to 90.
- The class is a word at 0xd4310 holding 400, 600 or 800, one for the whole race. 0x33270 sets it from the player's engine item at 0xd4dd0 (26 gives 600, 27 gives 800). 0x3442c reads table entries 26, 27 and 28 (113, 123, 135) for the three classes, with siblings at 16–18 and 20–22. Sound banks `Eng_400/600/800.bnk` follow the same word.
- Forcing the class word each tick: distance in 6 s was 83–93 for 400, 90–99 for 600 and 96–107 for 800, and cruising speed went from 17–21 to 20–23 units a second. **1000 is not a class**: the code falls through to mismatched cases and the sleds were slower than a 400 (81–88, 15–17).
- Raising entry 28 from 135 to 170 or 200 on an 800 gave about 4% more distance and 1–2 units a second at the top. Raising entry 26 (400) from 113 to 226 gave 8–12%. On Pine Valley, corners and the riders' driving cap speed near 20–25 units a second whatever the numbers. A long straight course would show more.
- A byte per sled at 0xbfbc8 forces the class to 800 (0x332c8), the blend to 100 and top speed to 110, past what any stats reach. In game mode 6 (gp+0x30E) the AI sleds get it at random (0x199d4). This may be the Storm sled, but that is unconfirmed. Setting it on the player of an 800 with all stats at 107 changed little on Pine Valley.
- **Ludicrous speed (tested 2026-12-17, by writing RAM, not yet on a disc).** Each tread contact point keeps a 16-bit track speed at sled +0x1B0, +0x1F4 and +0x238 (contact points are 0x44 bytes apart from +0x10C, two skis then three treads). 0x34440 adds throttle × (entry 28 × 16 + rpm × entry 18) on an 800 (27/17 on a 600, 26/16 on a 400). Drag removes speed × 3|s| / (120 s4) each frame. Track speed settles at a ceiling set by that entry: 4223 on a 400, 5045 on an 800, and the Storm flag stays at 5045. Doubling entry 28 doubles it (10091, 20182 at ×4). **Overflow: it is signed 16-bit, so stay below about 6× (32767).** At ×8 it reached 31590 and turned erratic.
- Track speed alone does not move the sled faster. Ground speed stayed near 20 units a second with entry 28 at ×4. Quadrupling every other entry in turn with that engine found the second limit: **entry 31** (125, the 800 member of the class trio 107/115/125 at entries 29–31). Entry 28 ×4 with entry 31 ×4 gave a whole field cruising at 38–46 units a second (90th percentile) against 20–22 with the Storm flag, peaks 48–62, speedometer pinned at 103 mph. All riders finished Pine Valley, but laps took 57–85 s against 44–46, with many wipeouts, sleds launched off crests and the camera sometimes under the ground. Entry 31 above ×2 adds nothing in a straight line. Adding the Storm flag on top stopped one AI rider.
- Body velocity is at sled +0x18/+0x1C/+0x20, added to the 64-times-finer position at +0xE4 each frame. Nothing clamps it: tripling it by hand gave 44 units a second and 103 mph until the sled hit the trees, and it kept its speed through the air.
- To ship this, the six numbers at RAM 0xa35b8–0xa35cc (entries 26–31, program offset RAM − 0x10000 + 0x800) would be patched in SLUS_009.55. Patches cannot carry it. The only part of the program SledForge writes is the minimap table, see "Minimap".
- **Patched on a disc (2026-12-17):** entries 26–31 ×4 in SLUS_009.55 (one sector, 364, program at LBA 69) booted and raced from power-on, 400cc quick race on Pine Valley. Cruising speed 33–41 units a second against 17–20, peaks over 100 mph, all four riders finished in 56–121 s against 46–51, each held up 13–21 s by crashes. The playtest saved state already holds the original program in RAM, so test program patches by booting from power-on.
- **One class up (2026-12-17):** entries 26–31 set to 123 135 148 / 115 125 136, so a 400 gets the stock 600 values, a 600 the 800 values, and an 800 a projected 1000 (148 and 136 continue the ratios 135/123 and 125/115). In a straight line a shifted 400 matched a stock 600 (tread ceiling 4597, 81.0 against 81.2 units in seconds 1–5) and a shifted 600 matched a stock 800, so the other class differences (rpm entries, blend scaling) barely matter. The 800 reaches a tread ceiling of 5531. On a disc, from power-on, 400cc quick race on Pine Valley: laps 42.4–44.3 s against 46.4–51.0, cruising 18.4–20.1 against 17.2–19.9, no crashes or hold-ups.
- Tools: `rabbitizer` (pip) disassembles the R3000 correctly. A hand-written decoder garbled `lwl`/`swr`.

Hard Pack route zero has water under checkpoints 23 through 26 (zero-based). A path can be fast enough to race across and still make a bad restart point. Flag checkpoints on water in editor validation and test from rest with a stock 400. Storm JS searches backward for a dry approach. That search is a port heuristic.

## How AI riders follow and pick a lane (traced 2026-12-17)

Every CPU rider steers toward a moving target on one of the course's four AI lanes. The lane stays the same until the rider decides to change it, or until a bump or crash puts it nearer another lane. The lane points are the whole route knowledge: the riders have no other map of the course.

### Lane data

GAM lanes: u32 lane count at +0 (always 4), u32 point count at +4, points at 0x590 + 512 × lane + 8 × point (at most 64 points; SledForge allows 61). Each point is int16 X, Y, Z, then a u16 whose top 12 bits are the heading toward the next point (`<<4`) and whose low 4 bits are flags. The last point joins the first. In a race the game reaches the GAM through the pointer at 0x800c15ec (Pine Valley: 0x801246e0).

### Code and state

The AI routine is 0x6f11c, called once per update with the sled record (records at 0xd8758, stride 0x530). It keeps its state at sled+0x328:

| State | Sled | Meaning |
|---|---|---|
| +0x0, +0xc | 0x328, 0x334 | target point, and the step along the segment toward it in 1/16ths |
| +0x4 | 0x32c | target lane, the lane being steered along |
| +0x8 | 0x330 | laps |
| +0x10 | 0x338 | point behind the target |
| +0x14 | 0x33c | previous target lane |
| +0x20 | 0x348 | last point the sled passed |

Each rider also points at a 16-byte personality record at 0xa4fd8 + 16 × rider (pointer at sled+0x300), in the order of `ratings.txt`:

| Rider | Aggression | Second | Move down /10 | Fourth |
|---|---|---|---|---|
| Ryan | 7 | 7 | 7 | 8 |
| Jackal | 8 | 7 | 8 | 6 |
| Tracey | 5 | 4 | 10 | 3 |
| Gio | 10 | 9 | 8 | 4 |
| Duke | 10 | 7 | 7 | 5 |
| Jamacian | 6 | 8 | 7 | 7 |
| Jay | 4 | 10 | 5 | 10 |
| Sergei | 9 | 4 | 10 | 5 |

A ninth record reads 3 3 0 0. Rolls are `rand() % 10 < value` (rand at 0x84630), so 10 always fires and 0 never does. The second value has a roll at 0x6f650 that no path reaches: the only way there has already set the flag that skips it. The fourth value is not read by lane choice.

### Following the lane

1. **Progress.** 0x6ef70 compares the sled position (+0x28, +0x30) with the segment from the last passed point to the next one (0x6eec0 tells which side of the point the sled is). It moves +0x20 forward, wraps at the point count, and counts laps.
2. **Target.** 0x7035c moves the target 2/16 of a segment ahead of the last one. On lanes 0, 1, 2 and 3, in that order, it takes the first lane whose point there is within 500 units of the sled (distance 0x37a88). If none is, it steps back 1/16 at a time, up to 5 times. If still none, 0x70f94 searches every point of every lane. This search ignores flags and prefers the lowest lane number. It is what puts a rider back on a lane after a bump or crash, and it can switch lanes by itself where lanes come closer than 500 units.
3. **Heading.** Near 0x70260 the heading stored in the lane point is compared with the sled heading (+0x12). The result feeds a 0–5 counter at sled+0x320, which seems to control steering effort. This part is not traced further.
4. **Start.** At the start each rider targets the lane with its own sled number (0x6ecc8).

### Flags

Read as `& 7` at the target point and at the point behind it, for all four lanes:

- **2**: here a rider may step to the next higher lane. **1**: to the next lower lane. **3**: both. **0**: no deliberate change. 0x6fe98 moves one lane at a time toward the lane it wants and refuses the whole change when one step is not allowed.
- **4**: a special line, probably a faster one. A rider more than 1000 progress units behind the reference sled (sled+0x350, the player in single player) scores that lane 6, takes it at once and keeps it. A rider less than 400 behind, or ahead, scores it 4, never picks it and leaves it when on it.
- **8**: never set on a stock disc. 0x3f6c8 sets it at run time on points listed in 6-byte (key, point, lane) records when the key matches a race-state value. Purpose unknown.

Stock flag values, counted on all 14 courses:

| Courses | Lane 0 | Lane 1 | Lane 2 | Lane 3 |
|---|---|---|---|---|
| 1–8, mountain | 0 and 2, two to four 4s | mostly 2 and 3, some 0, 1, 4 | mostly 3, some 1, 2, 0 | mostly 1, some 0, a few 4 |
| 9–14, Snocross | 2 | 3 (some 1) | 3 (some 2) | 1 |

So the arenas allow a change at every point, and the mountain courses block changes with 0 where a lane is narrow or crosses another, and add a special line on lanes 0 and 3.

### Deciding a change (0x6f3d8–0x6f908)

1. Every lane starts at score 5, free. Flag 4 gives 4 or 6 as above.
2. A lane another rider is targeting gets that rider's number. If that rider is more than 1000 units away (tuning entry 25 of the table at 0xa3550), the lane counts as free again. If not, a roll against this rider's aggression decides whether to contest it.
3. The move-down roll (third value) runs at each decision. When it fires and the rider is not on lane 0, it heads for the first free lane counting from lane 0, which can be its own. Its own lane having flag 4 when it should leave also forces a change. A lane scored 6 wins over everything.
4. A random pick among free lanes (`rand() % count`) exists but is only used when neither of those set the reason, which the code above never leaves. 0x6fe98 then checks the flags on the way, so a move from lane 2 to lane 0 needs flag 1 on lane 2 and on lane 1.
5. How often a decision runs is gated by 0x6fa04 and a countdown at sled+0x29c. Not traced further.

### Checked in the game

Pine Valley, one lap, logging sled+0x32c of the three CPU riders every tick:

| Setup | Target changes | What happened |
|---|---|---|
| Stock | 6, 6, 13 | |
| Every rider's chances at 0 | 1–2 each | each rider spent 84–97% of the lap in its own lane |
| Every rider's chances at 10 | 3–6 | riders crowded into the low lanes, as the move-down roll predicts |
| All flags cleared | 3–4 | only the 500-unit search changed lanes, once straight from lane 2 to lane 0 |

### What SledForge writes

Since 0.6.2 every lane point keeps its flags in Blender, in two integer point attributes: `SF Lane Flag` and `SF Lane Check` = 1000 × flag² + 7 (`sledforge/lanes.py`). Blender averages integer attributes on points made by Subdivide (a 0 and a 4 become 2), so a point whose check does not match is treated as new and takes the flags of the point before it in riding order. Import fills both from the disc (`flags` on lane items in `bridge.cjs`). Export sends them with moved points (`edits[lane].flags`) or with reshaped lanes (`mesh.laneFlags`, used by `rebuildLanes`). Where neither end of a segment moved, the heading bits are kept from the disc, so changing only rules changes only the low bits. Files from before 0.6.2 have no attributes: the first rule set on such a lane reads the flags from the disc again, or starts free if the lane was reshaped.

The **CPU riders** buttons write `free` = `laneFlags[lane]` (2, 3, 3, 1, in `base.cjs` and `lanes.FREE`), `keep` = 0, and `catch` = 4 | `laneFlags[lane]`. The game tests each bit on its own (`andi 4` at 0x6f494, 0x6f578, 0x6f634, and `andi 2`/`andi 1` in the step check at 0x6fe98), so a catch-up point can keep its step bits. The step check reads the flags of the lane the rider is on and of each lane passed, never of the lane it ends on. Build road gives a new road `free` everywhere, and on later builds gives each new point the flags of the nearest old point, so building an unchanged road changes nothing.

Until 2026-12-17 new lanes got 2 on every lane. Riders only ever choose a lower lane, and 2 only allows a step up, so every deliberate change was refused and riders changed lane only through the 500-unit search.

Raced on the `new forest 1` road of `playtest/suite.py` (Pine Valley slot), one lap at two start waits, target changes of the three CPU riders:

| Flags | Changes | Most time in one lane |
|---|---|---|
| Old, all 2 (poked into RAM) | 1–2 | 61–98% |
| New, 2 3 3 1 | 3–8 and 25 (wait 0), 3–16 and 39 (wait 20) | 38–72% |

Everyone finished both ways, with similar times. The rider with 25–39 changes is on lane 3. Road lanes run closer together than stock ones, so the 500-unit search probably flips it between lanes. Not looked into further.

Rules set with the buttons on stock Pine Valley, every point of all four lanes, one lap, target changes and share of the lap per lane for the three CPU riders (2026-12-17):

| Rules | Wait 0 | Wait 20 | Lap times (s) |
|---|---|---|---|
| Stock | 6, 6, 13 changes, most in one lane 47–51% | 7–15, 46–57% | 43.5–46.3, 50.7–52.4 |
| All keep | 1–2, 89–98% in their own lane | 2–4, 41–91% | 53.3–58.7, 53.6–55.2 |
| All free | 5–33, 55–76% on lane 0 | 12–41, 48–73% on lane 0 | 44.9–76.2, 57.7–112.7 |

So keep holds riders in their lane and free lets them crowd down to lane 0, as the code says. On a mountain course free everywhere costs some riders a lot of time: the stock zeros are there for a reason. Catch-up points have not been raced: they only act on riders more than 1000 progress units behind the player, and the playtest autopilot is usually last.

## GAM trigger boxes and the start line

**Moving a grid and banner is insufficient for lap counting.** The North American executable registers a table of 3D triggers at 0x3f2bc. In worldN.gam read a u32 count at 0x18 and 20-byte records beginning at 0x1fa0. Each record starts with six signed shorts (minimum XYZ, maximum XYZ). Preserve the two shorts at +12/+14 and the activation value at +16 (4096 in the stock examples). The dispatch byte is at +18. Do not overwrite the later tables.

| Flag | Handler | Meaning |
|---|---|---|
| 0x02 | 0x71b44 | Force a wipeout, including on otherwise solid terrain |
| 0x08 | 0x71bc0 | Finish crossing, sometimes several boxes across a diagonal line |
| 0x10 | 0x71c40 | Arm the finish from the approach side |
| 0x20 | 0x71cb8 | Clear initial grid and crossing flags after riding away |

The bounds test at 0x5a024 includes both edges. The recorded sled point is (origin >> 6) plus 16 in Y. Test the actual height as well as the map footprint. Boxes are axis aligned. Rebuild diagonal gates from multiple boxes after rotating a piece. Keep the approach before the line and the reset farther down the road in race direction. The initial grid is inhibited until reset. Crossing backward from 8 into 16 increments a counter. A following forward pass pays that back before laps can count again (0x71170). Verify both directions and all starting slots.

Forced-wipeout box counts are 10 on Eagle Ridge, 5 on Glacial Grind, 25 on Goat’s Bluff, 16 on Perilous Pass and 38 on Lost Peak. No others were present on the stock disc. All 136 Glacial Grind water triangle centers lie within a forced-fall volume at riding height. Hard Pack and Super Snocross 5 have water but zero such boxes. A texture key or CLX material alone cannot distinguish these cases. When moving a bridge or filling a pit, check for invisible volumes left behind. Keep a dry launch free of those volumes.

Sled contact at 0x4142c uses a radius of 68 per sled and the integer distance at 0x37b08 (largest absolute component plus one quarter of the sum of the others, rounded down). A vertical gap alone of 136 or more separates the centers. Test bridge clearance with riders on both levels and room for suspension travel.

## GAM recovery boxes

The routine at 0x71d0c decides where a crashed rider returns. The count is a u32 at header +36 and the 16-byte records start at 0x2990, with room for 16. Each holds minimum XYZ and maximum XYZ as signed shorts, both edges included, then a lane at +12 and a point index at +14. A rider who crashes inside a box returns to that lane point. Elsewhere it is the nearest lane point.

Only Eagle Ridge (1), Glacial Grind (4), Goat’s Bluff (5) and Lost Peak (1) have boxes. Within a box, every lane point lies at most 2 points from its target on the original disc.

The index means something else once a lane has new points. A new road on Lost Peak sent riders to the far side of the map until `rebuild.cjs` learned to drop the boxes for new roads and to look up the new index for remodelled lanes.

## Texture records (found 2026-12-19)

The game keeps one record per distinct texture placement on the world mesh (`worldN.psx`, NOR faces included): the picture's VRAM entry, its three corners scaled to the picture's size, and a flag that follows from the name. It holds 1500 at most (`topWorldUVIndex` at 0x800c180c, table pointer at 0x800c1820, 12-byte records, code at 0x80048124 in the program loaded during the course load). The 1501st stops the game on its own assertion, `topWorldUVIndex < MAX_WORLD_UV_DATA`, READDATA.C line 349, at 0x80048318, and the loading bar freezes for good. The CPU then sits in the BIOS at 0xbfc0d4c0.

A corner's record value is `(u × width) >> 8` and `((255 − v) × height) >> 8`, with u and v the face bytes and width and height those of the first sprite of that name in `worldN.psh`. Plain snow counts too, but SN01 is small, so few distinct values come out. Counting this way from the files gave the game's own number exactly: 594, 876, 1223 and 1283 on courses 1, 9, 5 and 8, and the loops measured. The originals use 408 to 1283.

Found by sampling the program counter in the windowless harness (`psxRegs` from the libretro core, recompiler off) and reading EPC and the message string. Big loops hung because each triangle cut along the bank tops got its own fractional texture places: 1695 to 1774 records on a frame-filling loop. Snapping those places to quarter grid steps gives 1341 to 1410, half steps about 1030. `textureRecords` in `paint.cjs` counts them and every export refuses a course over 1500. Ground map size, cell grid size, face count and the memory total had all been ruled out before.

## Minimap (found 2026-12-19)

The course map in the bottom left corner of the race screen comes from two places, and both must change together.

**The picture** is `LoadL?.psh` in the course archive (`?` is 1 to 8 for courses 1 to 8 and A to F for courses 9 to 14). It is an ordinary `.psh` of 12 to 46 small 4-bit pictures, type 64 (raw) or 192 (RefPack), each with its own 16-colour palette. Sprite header after the type word: width, height, video memory x (16-bit units) and y, then screen x and y in the 512 × 240 race screen. The game loads them all into sprite group 1 and draws every one at its own screen place each frame (0x800437b0, mirrored about x = 160 by 0x80043b90). Names are a course character, a piece number and a layer:

- `NM`: the band. Opaque, cream (248, 240, 184) in the middle and dark blue (40, 56, 112) at the sides, with the cream about 3.5 pixels and the whole band about 8 pixels wide on a vertical stretch. Rows are 1.6 times taller than columns, so the band is thinner in rows, like art drawn with square pixels and stretched to 512 wide. The finish line is a solid dark blue block across the band, 5 pixels long.
- `MK` and `PS`: the band's anti-aliased outer edge, one pixel wide, at the same places. MK holds grey (coverage × 248), PS blue (coverage × (40, 56, 104)), both with the semi-transparency bit. Drawn together they blend the edge into the background.
- At a crossing the upper road is drawn whole, borders included, over the lower one.

All pieces sit in video memory x 704 to 766 and y 192 to 254. The originals use 1506 to 3309 of those units and leave a free row under every piece. **A piece reaching x 767 showed garbage in the game**, and one packed without the free row showed a dotted line along its edge.

**Where the rider arrows go** is a table of 28-byte records in the game program at RAM 0x800a4d94, one per course 0 to 14 (program offset 0x95594, disc sector 367). Record: x offset, x offset when mirrored, y offset, x scale, z scale, swap, arrow heading. The routine at 0x8006a660 takes a sled's x and z from its record (0x800d8758 + 0x530 × sled), works out `x × scale >> 15` for each, swaps them when swap is 1, and adds the offsets. Measured on Super Snocross 1, the arrow's centre is that point minus half a pixel in both directions. The originals are turned so that the map comes out wide, fit the racing line in about 64 rows from about row 153 to 221, and use an x to z scale ratio near 1.6. All have the same handedness. The two x offsets add up to about 160.

SledForge (`minimap.cjs`) redraws the map whenever the AI lanes differ from the original course, writes it as `LoadL?.psh`, and writes the course's record into the program, keeping its swap, signs and arrow heading. The same happens when a patch is applied, so `SLEDPAT1` needs no change: the record is worked out from the lanes again. Redrawn from their own lanes, all 14 originals come out within 25% of their original scales. Mirror mode is the halfword at RAM 0x800bfb6e: set to 1 at the track select screen, it gives the mirrored world, HUD and map. Seen in the game on Corkscrew Moguls (slot 5, two crossings) with the record written to RAM, normal and mirrored, and on a frame-filling loop on Pine Valley booted from power-on with the record read from the disc.

## Texture palettes

A 4-bit texture in a PSH archive has its own palette behind it. The 32-bit word at palette +8 says whether the game uses it: 16 means its own, other values mean a shared one. Most borrowed textures look right either way. The exceptions show as confetti in wrong colors, which Blender cannot show. Set the word to 16 for every texture that is copied in or drawn.

## Course archives

A build changes only the archive of its own course and, when the AI lanes moved, that course's 28-byte minimap record in the game program (see "Minimap"). Nothing else on the disc differs. Within it most files are merely packed again more tightly to make room, and their contents stay the same. Files from `LoadH` on keep their place. Pictures (`.psh`) keep almost all their bytes even when textures are added, because additions overwrite spare slots.

## Rebuilding a course from a new mesh

- Vertex bytes +6, +7 and +11 are zero in every world mesh on the disc.
- Faces can be reordered freely as long as the box table is rebuilt with them. Type 2 faces index the NOR bank, so they survive a new vertex list untouched.
- All four AI lanes share one point count at GAM +4. Changing it works in the game.
- A second surface needs to be more than 192 units below the first to be told apart. The engine stores both only from 256 units, about 2.6 Blender units.

## Observed in the running game

From `playtest/`, which runs the North American disc in PCSX-ReARMed. These are observations, not traced code.

- **Faces are drawn from one side only, the side Blender shows as the back.** On original snow, (b − a) × (c − a) points along +Y, which is down. Faces wound the other way vanish from above and show from below, yet still carry sleds. Found on Wake of the North Star, where collision was perfect and the trail invisible. Blender draws both sides, so it cannot show this.
- **A course has a memory budget.** Add the unpacked sizes of worldN.psx, worldN.box and worldN.clx. The largest original, course 6, has 480580 bytes. On Glacial Grind, 493000 drew perfectly. From about 502000 the faces nearest the camera went missing, which shows sky or black under the sleds. Near 545000 the loading screen never ended. Faces cost 28 bytes, points 12, cells 4. Removing faces on the far side of the map cured holes at the start, so only the total counts. `report.cjs` warns above 490000.
- **worldN.psx has a limit of its own**, below the total. On Pine Valley, 352832 bytes drew well, 372860 left holes and 378644 never finished loading, although the totals (463860 and 469644) were under the limit above. The largest original is 338840. `report.cjs` warns above 350000. Only measured on Pine Valley.
- The compressed files must also fit the space of the course on the disc. `bridge.cjs` tries again with coarser snow colors when they do not.
- Scenery appears about 35 units ahead, cell by cell.
- The race camera is low. Of something 20 to 30 units away, only the lowest 5 to 7 units are in the picture, and the display covers the top of that.
- **Wall pictures have their top at V 0** and read from left to right for whoever looks at the wall, on all 14 courses. Pine Valley's firs are sets of 3 by 3 pictures (TLB, TMB, TRB below TLM, TMM, TRM below TLT, TMT, TRT), each about 3.5 units wide and high.
- **A steep bump in the ground map works as a solid object.** 400 units on one grid corner stop a sled, and a fast hit throws the rider off.
- **Drawn walls do not stop a sled.** Where the ground map goes on at the same height behind a wall, sleds ride through it. The Shortcut piece hides its ways in and out like this.
- After a wipeout a rider is put on the nearest AI lane point, at the height of the snow there, unless a recovery box says otherwise (see below). A lane point inside a chasm traps its rider for good. One just before a gap leaves no room to get up to speed.
- AI lanes run straight between points. Removing points around a chasm in a bend makes the lanes cut the corner, and riders jam against the inner bank. `road.py` keeps points closer there and never exceeds 61 per lane.
- A chasm whose floor has a type 2 trigger box works. With gaps too long to clear, all four riders wiped out, came back behind the gap and finished.
- Big faces are painted in rough order of distance, so sea under a road shows through it. Start the sea beside the road. Turn faces on the outside of a bank away from the trail for the same reason.
- The camera flight before a race uses fixed places on the original course. Keep the start line where it was, or the flight shows empty map. Seen on Glacial Grind.
- Each trigger box with flag 0 carries a number at +12 that matches a segment at 0x1bb8 + 20 × number. Type 9 marks an unused segment. Their purpose is unknown. Moving all 33 out of reach on Glacial Grind changed neither the picture nor the race.
- Faces with the plain snow texture SN01 show their vertex colors directly, in any color. Saturated red, green and black were checked on Pine Valley. Models with plain colors therefore need no texture slot.
- Vertex colors around 200, 221, 237 give Glacial Grind's normal snow. Much brighter values wash the trail texture out to white.
- Sleds run at 15 to 19 Blender units a second, also down a long 0.35 slope, so a dive adds little. Gravity is about 20 units a second squared. Airtime comes from lip height: a 0.36 lip with a 3 unit drop gave 0.3 s, and a 0.5 lip with a 13 unit drop gave 1.4 s and 18 units of distance.
- The breakable ice wall of Glacial Grind works across the whole trail. All riders smash through it without being held up.
- A wipeout box in water beside the trail resets the rider, who carries on.
- The four sled records start at RAM 0xd8758, 0x530 bytes apart. Position is three 32-bit words, but writing to it only changes a copy. The player's real position is at 0xd883c, in units 64 times finer. The autopilot rescue writes there. Two shorts at +0x11c and +0x120 give the X and Z of a point that turns with the sled, about 43 degrees off its heading.
- Sleds are placed at the GAM starting grid, then drop onto the snow during the countdown.
- Raising AI lanes to follow a new hill made no clear difference to whether the game's riders finished, on Kodiak Canyon, Perilous Pass and Super Snocross 2. X and Z seem to matter far more than height.
- On Perilous Pass the riders sometimes jam around lap 0.37 to 0.57, on the original disc as well.
- The sky only reaches a little below the horizon. Cresting a steep drop shows black under it, because distant snow is not drawn. Hide the far end of long descents with a bend, bank or rise.
