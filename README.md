# SledForge for Blender

Create and remix tracks for the PlayStation game Sled Storm in Blender. Import an original course, sculpt its snow, edit racing lines and place objects, then export a new disc image for testing.

**Status:** Experimental. Exported tracks need gameplay testing. The add-on has been tested with Blender 5.3.1 on macOS. Windows instructions are provided but Windows testing is still needed.

## What you need

- Blender 5.3.1
- Node.js 22 or later, available on your PATH
- Your own unmodified USA/Canada Sled Storm disc image in the supported split BIN/CUE format. Select Track 01. PAL, merged and previously modified images are not supported.
- An emulator or suitable PlayStation hardware for testing

The repository and add-on contain no game disc or extracted game assets. The add-on reads assets locally from your disc.

## Install

1. Install [Blender](https://www.blender.org/download/) and the [Node.js LTS release](https://nodejs.org/en/download). On Windows, use the installer and enable **Add to PATH**. Restart Blender after installing Node.
2. Download **SledForge-Blender.zip** from the repository's Releases page. If downloading the source instead, use the ZIP in `dist`.
3. In Blender, open **Edit → Preferences → Add-ons**, open the menu at the upper right, choose **Install from Disk**, and select the ZIP. Enable SledForge.
4. Open a clean scene. In the 3D viewport press **N** and select the **SledForge** tab.

For detailed Windows setup and troubleshooting, see the [guide](GUIDE.md).

## First track

1. In the sidebar, select your original Track 01 BIN and a course. Click **Import disc course**.
2. Select **Snowfield** in the Terrain collection. Press Tab to enter Edit Mode and use proportional editing to shape a gentle jump.
3. Return to Object Mode. Place the 3D cursor on the snow, select **Snowman** and click **Add at 3D cursor**.
4. Choose a new output BIN filename and click **Write and verify disc copy**. When the matching original CUE is available, a new CUE is created and points to the original audio tracks.
5. Open the new CUE in your emulator and select the original course name. Save your Blender project separately as a .blend file.

To start fresh, choose a destination course and **New route from scratch**, edit the closed route, then click **Build track from loop**. See the [guide](GUIDE.md) for surface painting, textures, AI paths and export details.

## Current limitations

The terrain editor preserves mesh topology. Arbitrary imported objects, reusable course pieces and shared track packages are not yet supported. Existing scenery, AI paths and triggers may need manual adjustment after major terrain edits. Exports use the selected original course slot and its menu name. Texture, collision and archive budgets constrain designs. Successful export does not guarantee a playable race or compatibility with physical hardware.

Original tracks have passed unchanged round-trip checks. Modified examples were read back with Storm JS. Gameplay in DuckStation and on physical hardware needs further testing, particularly for new features. Keep your original disc image and test a copy.

## Building the add-on

Run `python3 compiler/build.py` from the repository root. It rebuilds `sledforge/engine.cjs` from the shared compiler sources and creates `dist/SledForge-Blender.zip`. The generated ZIP is included for convenient installation.

## Project and game assets

This is an independent fan project and is not affiliated with Electronic Arts. Sled Storm and its assets belong to their respective owners. Do not upload disc images, extracted game files or Blender projects containing packed game textures to this repository.

## License

SledForge for Blender, its compiler and documentation are licensed under the [GNU General Public License, version 3 or any later version](LICENSE) (GPL-3.0-or-later). This license covers the project's original work and excludes Sled Storm and its game assets.
