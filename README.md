# SledForge for Blender

Create and remix tracks for the PlayStation game Sled Storm in Blender. Import an original course, sculpt its snow, edit racing lines and place objects, then export a new disc image for testing.

| | |
|---|---|
| ![Racing past an oil rig model beside the trail](docs/game-models.jpg) | ![Racing through a cave on a new road](docs/game-cave.jpg) |
| ![Snowmen beside a grassy trail](docs/game-snowmen.jpg) | ![A block of ice spikes that splits the road](docs/game-ice.jpg) |

Tracks made with SledForge, running in the game.

![A new road being laid in Blender](docs/blender-road.jpg)

**New here?** [Install it](#install), then follow the [how-tos with pictures](docs/HOW-TO.md).

**Status:** Experimental, and ready for adventurous track makers. New and remixed tracks have been raced to the finish in an emulator, with all four riders.

| | Tested | Not tested yet |
|---|---|---|
| Computer | Mac | Windows, Linux |
| Blender | 5.3.1 | Older versions. 4.3 and later can install the add-on |
| Emulator | DuckStation, PCSX-ReARMed | Others, and a real PlayStation |
| Courses | Changed versions of 1 to 11 raced | Racing on 12 to 14, Super Snocross 4 to 6. Their exports are checked |

Reports on anything in the last column are very welcome.

## What you need

- Blender 5.3.1, the version it is tested with
- Node.js 22 or later, available on your PATH
- Your own unmodified USA/Canada Sled Storm disc image in the supported split BIN/CUE format. Select Track 01. PAL, merged and previously modified images are not supported.
- An emulator or suitable PlayStation hardware for testing

The repository and add-on contain no game disc or extracted game assets. The add-on reads assets locally from your disc.

## Install

1. Install [Blender](https://www.blender.org/download/) and the [Node.js LTS release](https://nodejs.org/en/download). On Windows, use the installer and enable **Add to PATH**. Restart Blender after installing Node.
2. Download **SledForge-Blender.zip** from the repository's Releases page. If downloading the source instead, use the ZIP in `dist`.
3. In Blender, open **Edit → Preferences → Add-ons**, open the menu at the upper right, choose **Install from Disk**, and select the ZIP. Enable SledForge.
4. Open a clean scene. In the 3D viewport press **N** and select the **SledForge** tab.

For detailed Windows setup and troubleshooting, see the [guide](GUIDE.md). For pictures of each step, see the [how-tos](docs/HOW-TO.md).

## Try a track right away

| | |
|---|---|
| ![Racing towards a crashed UFO beside the trail](docs/game-ufo.jpg) | ![A yeti standing over a gap in the trees](docs/game-yeti.jpg) |

**Cryptid Country** is a narrow, twisting forest track with jumps, a cave, a crashed UFO and a crowd of cryptids. Three shortcuts are hidden along the way. It replaces Pine Valley.

1. Download [Cryptid Country.sledpatch](examples/Cryptid%20Country.sledpatch) with the download button on that page.
2. In the **SledForge** tab, choose your original Track 01 BIN, press **Apply track patch** and pick the file.
3. Press **Play** and the track's name, then choose **Pine Valley** in the game.

The patch holds no game files. It only works together with your own disc.

## First track

1. In the sidebar, select your original Track 01 BIN and a course. Click **Import disc course**.
2. Select **Snowfield** in the Terrain collection. Press Tab to enter Edit Mode and use proportional editing to shape a gentle jump.
3. Return to Object Mode. Place the 3D cursor on the snow, select **Snowman** and click **Add at 3D cursor**.
4. Press **Check track**. It lists problems without writing anything. Click one to jump to it.
5. Press **Write disc copy**. It writes a new BIN and CUE beside your disc and never changes the original. Keep them there, because the CUE uses the original music tracks.
6. Press **Play in emulator** and select the original course name. Save your Blender project separately as a .blend file.

To add a model of your own, such as a lighthouse or a billboard, bring it in with **File → Import**, select it and press **Add selected model at 3D cursor**.

To build a new track, import a course and press **Start a road**. Bend the line, drop jumps, chasms, caves and other pieces on it, and press **Build road**. The road builder is optional, and you can shape everything by hand instead. See the [guide](GUIDE.md) for surface painting, textures, AI paths and export details.

To mix two courses, press **Collect landmarks** for a course's buildings, wrecks and ice, or **Lift road section** for a whole stretch of its road, and place them on your new road, also on another course. See the [how-to](docs/HOW-TO.md#mix-two-courses-landmarks-and-road-sections).

To play a track somebody shared, choose your Track 01 BIN, press **Apply track patch** and pick the `.sledpatch` file. You do not need to import a course.

## Design a track with an AI agent

You can connect the agent of your choice, such as Claude, Codex or Cursor, to Blender and have it help you. Ask for one specific change, or describe a whole track and let it build that with SledForge's own tools. Cryptid Country was made this way.

It needs [MCP for Blender](https://github.com/ahujasid/mcp-for-blender), a separate free project. See the [how-to](docs/HOW-TO.md#design-a-track-with-an-ai-agent) for the steps and some things to ask for.

## Current limitations

Your own models become fixed scenery. They cannot move or be knocked over. After major terrain edits, press **Fit everything to snow** and look over scenery and hazards yourself. Exports use the selected original course slot and its menu name, and draw a new map of the route for the race screen. Texture, collision and archive budgets constrain designs. Successful export does not guarantee a playable race or compatibility with physical hardware.

All 14 original courses come back byte for byte when exported unchanged. Keep your original disc image and play a copy.

## Sharing tracks and reporting problems

Press **Save track patch** and share the small `.sledpatch` file, usually under 100 KB. Others press **Apply track patch** and get a playable copy of their own disc. The patch holds what you changed and points to the player's disc for the rest, so the game's pictures are not in it.

A disc copy and a .blend file both contain the game's own data, so please do not post either.

When you report a problem, name the course, your system, your Blender, Node and emulator versions, and what **Check track** says. Screenshots help. Please attach no game files.

## Building the add-on

Run `python3 compiler/build.py` from the repository root. It rebuilds `sledforge/engine.cjs` from the shared compiler sources and creates `dist/SledForge-Blender.zip`. The generated ZIP is included for convenient installation. Tests are listed at the end of the [guide](GUIDE.md), and `playtest/` races exported tracks in the real game without a window. Contributors should start with [AGENTS.md](AGENTS.md) and the file formats in [ENGINE-NOTES.md](ENGINE-NOTES.md).

`tests/storm-js` holds a separate disc reader from Storm JS, a port of the game to the browser. The tests use it to check what SledForge writes.

## Project and game assets

This is an independent fan project and is not affiliated with Electronic Arts. Sled Storm and its assets belong to their respective owners. Do not upload disc images, extracted game files or Blender projects containing packed game textures to this repository.

## License

SledForge for Blender, its compiler and documentation are licensed under the [GNU General Public License, version 3 or any later version](LICENSE) (GPL-3.0-or-later). This license covers the project's original work and excludes Sled Storm and its game assets.
