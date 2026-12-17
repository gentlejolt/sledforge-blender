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

Hard Pack route zero has water under checkpoints 23 through 26 (zero-based). A path can be fast enough to race across and still make a bad restart point. Flag checkpoints on water in editor validation and test from rest with a stock 400. Storm JS searches backward for a dry approach. That search is a port heuristic.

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

## Texture palettes

A 4-bit texture in a PSH archive has its own palette behind it. The 32-bit word at palette +8 says whether the game uses it: 16 means its own, other values mean a shared one. Most borrowed textures look right either way. The exceptions show as confetti in wrong colors, which Blender cannot show. Set the word to 16 for every texture that is copied in or drawn.

## Course archives

A build changes only the archive of its own course. Nothing else on the disc differs. Within it most files are merely packed again more tightly to make room, and their contents stay the same. Files from `LoadH` on keep their place. Pictures (`.psh`) keep almost all their bytes even when textures are added, because additions overwrite spare slots.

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
