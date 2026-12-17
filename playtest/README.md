# Playtesting without a window

`playtest.py` boots an exported disc in PCSX-ReARMed, starts a race and grades it. An autopilot drives the player. The verdict comes from the game's own three riders, who must finish the lap.

```sh
export SLED_EMU="/path/to/emulator folder"
python3 playtest/playtest.py "My Run.cue" --slot 9 --laps 3 --shots race.png
```

`suite.py` exports a range of tracks, races each one and deletes it. It also needs `STORM_BIN`. Add a filter to run part of it, for example `suite.py "new|hill 9"`.

`--every 2` takes a picture every two seconds instead of ten. Look at them, because the verdict says nothing about how a track looks.

The autopilot never brakes and can get stuck. After three seconds without progress it is put back on the racing line, farther along each time, so pictures cover the whole lap. `rescues` in the result counts how often. It does not affect the verdict.

## The emulator folder

Nothing in it may be committed.

- `pcsx_rearmed_libretro.dylib`, the PCSX-ReARMed libretro core
- `scph5501.bin`, your PlayStation BIOS
- `select`, a saved state of this core on the **track select** screen, with Super Snocross 1 chosen

The state is made before any course loads, so one state works with every exported disc. Super Snocross 4 to 6 are locked in the current state, so courses 12 to 14 cannot be raced yet. A state with them unlocked only needs a longer `MENU` list in `playtest.py`.

`ride.c` is the whole emulator front end. It is compiled on each run and needs the Xcode command line tools. `lanes.mjs` reads the starting grid and AI lanes from the disc under test.
