# SledForge Blender guide

## Windows installation

1. Install [Blender](https://www.blender.org/download/). The add-on was tested in Blender 5.3.1 on macOS. Close Blender before installing Node.
2. Get the [Node.js LTS Windows Installer](https://nodejs.org/en/download) for your processor, usually x64. Run the .msi and leave **Add to PATH** enabled. Node 22 or newer is required. No npm packages or additional build tools are necessary.
3. Open a new PowerShell window and run `node --version`. Expect v22 or newer. If Windows cannot find it, check `where.exe node`, repair the Node installation and relaunch Blender. If Blender still can't see Node, sign out and back in.
4. Download **SledForge-Blender.zip** and keep it zipped. In Blender open **Edit → Preferences → Add-ons**, open the menu at the upper right and choose **Install from Disk**. Select the ZIP, confirm and enable SledForge. For an upgrade, remove the previous version first and restart Blender after installation.
5. Open a clean scene. Hover over the 3D viewport, press **N** and choose **SledForge**. Use the file picker beside **Track 01 BIN** to select the original North American split data track. Keep the matching CUE and music tracks together. A merged BIN, PAL image or previously modified BIN will fail the integrity check.
6. Select a course and click **Import disc course**. Choose an unused output filename such as **My Run.bin** in the disc folder. Test the resulting CUE in DuckStation. 

The Node process runs locally. No game assets are bundled. To share the tool, distribute the ZIP and this guide. For old .blend projects, keep the earlier add-on for exporting the smaller scratch layouts. Import again or create a fresh route for the new paint controls.

## Snowfield face tools

Select **Snowfield** in Terrain. Use **Tab** for Edit Mode and **3** on the number row for face selection. Select a patch before assigning an image or grip. These tools target Snowfield. The special water and banner mesh and prop models keep their original materials.

- **Textures.** Choose **On this track** to use local textures. Choose another course and click **Load course textures** to browse its thumbnails. Click a tile and **Assign texture**. The assignment uses the existing UVs. **Reset selected UVs** maps each triangle onto the same half of a square. In Blender's UV Editor, rotate, move or scale the UVs of the first UV map within the unit square. Coordinates are rounded to 8-bit values. Use the palette to make new materials exportable.
- **Custom art.** Use **Import image**, choose a PNG, then **Assign texture**. The preview uses the imported image, scaled to at most 128 pixels on its longest edge. The game copy is resized to a spare indexed texture slot, sometimes as small as 8 × 8, and quantized to 15 opaque colors plus transparency. High contrast shapes work best. The counter measures extra images assigned to faces against reusable duplicate slots across both texture archives. Local textures cost no extra slot. Props may need some of the same slots. Export also checks the final compressed archive size.
- **Grip.** Choose a material and click **Assign grip**. This changes collision independently of art. **Grip** shows the requested paint. Return to Object Mode and click **Check compiled grip** to rebuild in memory and display the material sampled at each triangle center after applying the collision grid. Packed snow is white, powder purple, slush blue, ice turquoise and empty samples dark. This is a sampled view. Small faces can miss the grid and adjacent faces can share samples. Paint wider swaths across trails. **Clear override** removes selected face overrides. Run **Check compiled grip** to update the colors. Face grip takes priority over circular markers. IDs 2, 3, 6 and 7 are exposed by number because their exact handling is unconfirmed.
- **Lighting.** Select **Day** or **Night** to activate that vertex color layer, then switch to Vertex Paint. Paint on SF Day or SF Night. Keep alpha opaque. Shared vertices affect neighboring faces. Use **Lit day** or **Lit night** to combine terrain textures and that lighting layer in Material Preview. **Art** returns to the unlit texture view. These are Blender previews of baked color, without the game's headlights, animated water or console rendering. An unmatched night vertex or face can prevent an edit from exporting.

## First edit

1. Choose a course, then **Import disc course**. Select Snowfield in Terrain. Use **Tab** for Edit Mode, **1** for vertices and **O** for proportional editing. Select snow along a straight, press **G Z 1** and adjust the falloff with the wheel. One Blender unit corresponds to 100 game units. Collision heights have roughly 0.08-unit steps. Keep jumps broad.
2. **Tab** back to Object Mode. **Shift + right-click** on the snow to set the 3D cursor. Pick Snowman and **Add at 3D cursor**. New props show their disc models at the cursor. Use Solid shading with Texture color to see the artwork. Export uses XY and Z rotation and snaps the original model to the ground. Mesh edits to new props are preview only. Use **R Z** for orientation. Sign models are single planes. Test their facing in game.
3. Choose a fresh output such as My Run.bin in the original disc folder and press **Write and verify disc copy**. Wait for completion. The tool writes a full data track, refusing to overwrite files. If it finds the original matching CUE, it writes a sibling CUE referencing the original music tracks. Keep those files available. Open the new CUE in DuckStation and choose the original course name. Restart instead of loading a save state.
4. Save the .blend to continue later. The active collection stores its source path and target slot. Importing or generating another course hides the previous collection. To resume it, set Active and enable the collection's monitor in the Outliner. Visibility is for editing only. Export includes hidden entities. Keep personal .blend files local because they contain extracted game art.

## Build a new course

Select the destination slot and press **New route from scratch**. Edit the example loop in top view (numpad 7). Move vertices in XY, subdivide edges for more control or dissolve intermediate vertices. You can replace the example route by keeping only vertex zero, extruding a chain, then selecting both ends and pressing F. Keep the first point at X −49, Y −21.8. Depart toward positive Y and return from below with room to line up. The terrain spans 262.44 × 251.16 Blender units, close to the mean of the 14 stock terrain meshes. Keep the centerline within X ±120 and Y ±114, including rounded corners. Super Snocross 4 uses a coarser 37 × 37 grid to fit its archive. Other slots use 55 × 53. Leave clearance between parallel trails. Use one closed loop with four or more vertices.

Return to Object Mode. Pick a bank style and trail width in game units, then **Build track from loop**. The builder uses Super Snocross 1 as its gameplay template for all destinations, including four AI lanes, start banner, spawns, course segments and finish triggers. Sculpt the resulting snow vertically. Generating again starts a separate track. Draft Z heights are ignored.

## What goes back to disc

- **Terrain** exports vertex displacement to day and night geometry and updates the CLX collision grid. Coincident vertices share edits. Avoid folding faces or pulling the ground away from fixed decorations. Water and banners are separate NOR geometry where present. Moving a water plane doesn't change the physical hazard. Grip circles paint collision materials, including slush. Use uniform scale for radius. A wipeout box always forces a fall.
- **AI** contains four independent closed edge loops. Move vertices without changing their order or count. An edited lane gets new headings preserving the low control bits. Check each fork, landing and lap seam. **Starts** contains four riders plus the start reference. Rotate around Z. Moving starts doesn't relocate the banner or finish logic.
- **Triggers** are axis-aligned boxes. Scale and translate them. Keep original flags unless deliberately changing behavior. 2 forces a fall, 16 arms the finish, 8 records the finish and 32 resets it. Preserve other flags. **Segments** exposes the decoded endpoint pairs in GAM. Their remaining fields and type 9 records pass through unchanged.
- **Props** contains referenced breakables as meshes. **Scenery** contains additional archive models, including unused alternatives which may overlap. Editing an unused model doesn't activate it. Move existing objects directly, including Z. Add new igloos, signs, barrels, shards and snowmen using the palette. New props can be duplicated or deleted. Up to 30 breakables fit. The optional replacement setting reuses sign slots when full.
- **Wildlife** contains existing paths. For new bear, ram and wolf paths, place the cursor at snow height and adjust the path vertices in 3D. Rabbit markers generate a crossing that follows the terrain. Six total wildlife paths fit. Available textures and compressed archive space can further limit combinations.

Keep original topology and entity counts intact after generation. Avoid remeshing, modifiers or adding arbitrary Blender objects for export. Use the Snowfield palette and first UV layer for texture edits. Only tagged entities are written. Scenery, AI, hazards and existing prop heights require manual alignment after major terrain edits. New courses replace an existing slot and retain its menu name. Unknown game records, sky, music and animation data are preserved. Readback verifies file contents. Playtest race behavior and lap counting in the emulator.

## Developer checks

Run `python3 compiler/build.py` at the repository root, followed by `node --check sledforge/engine.cjs`. To test the packaged ZIP, set the STORM_BIN environment variable to the full path of your original Track 01 data file. With Blender on PATH, run the following command. The test uses a temporary directory and needs room for one disc copy.

```sh
blender --background --factory-startup --python-exit-code 1 --python smoke.py
```

The test compares an untouched Glacial Grind export byte for byte against the source and verifies that editing a waypoint changes the export.

For the full test, run:

```sh
blender --background --factory-startup --python-exit-code 1 --python tests/full.py
```

It edits terrain, textures, lighting, grip, AI lanes, triggers, props and wildlife, builds a new course, then reads the exported discs back with a separate reader from Storm JS (in `tests/storm-js`). It also checks that untouched exports of Super Snocross 2 and 3 match the source. Set `ALL_SLOTS=1` to check all 14 courses.

## License

SledForge for Blender is licensed under GPL-3.0-or-later. The full terms are in LICENSE. Game assets are excluded.
