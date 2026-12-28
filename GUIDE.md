# SledForge Blender guide

## Windows installation

1. Install [Blender](https://www.blender.org/download/). The add-on was tested in Blender 5.3.1 on macOS and has not been tried on Windows yet, so please report what you find. Close Blender before installing Node.
2. Get the [Node.js LTS Windows Installer](https://nodejs.org/en/download) for your processor, usually x64. Run the .msi and leave **Add to PATH** enabled. Node 22 or newer is required. No npm packages or additional build tools are necessary.
3. Open a new PowerShell window and run `node --version`. Expect v22 or newer. If Windows cannot find it, check `where.exe node`, repair the Node installation and relaunch Blender. If Blender still can't see Node, sign out and back in.
4. Download **SledForge-Blender.zip** and keep it zipped. In Blender open **Edit → Preferences → Add-ons**, open the menu at the upper right and choose **Install from Disk**. Select the ZIP, confirm and enable SledForge. For an upgrade, remove the previous version first and restart Blender after installation.
5. Open a clean scene. Hover over the 3D viewport, press **N** and choose **SledForge**. Use the file picker beside **Track 01 BIN** to select the original North American split data track. Keep the matching CUE and music tracks together. A merged BIN, PAL image or previously modified BIN will fail the integrity check.
6. Select a course and click **Import disc course**. SledForge fills in **New BIN** with a free filename in the disc folder, such as **Pine Valley Custom.bin**. Change it if you like. Each track remembers its own.

The Node process runs locally. No game assets are bundled. To share the tool, distribute the ZIP and this guide.

## Snowfield face tools

Select **Snowfield** in Terrain. Use **Tab** for Edit Mode and **3** on the number row for face selection. Select a patch before assigning an image or grip. These tools target Snowfield. The special water and banner mesh and prop models keep their original materials.

- **Textures.** Choose **On this track** to use local textures. Choose another course and click **Load course textures** to browse its thumbnails. Click a tile and **Assign texture**. The assignment uses the existing UVs. **Reset selected UVs** maps each triangle onto the same half of a square. In Blender's UV Editor, rotate, move or scale the UVs of the first UV map within the unit square. Coordinates are rounded to 8-bit values. Use the palette to make new materials exportable.
- **Match grip to texture.** While this is on, **Assign texture** also sets the grip that texture has on the original courses: ice, rock, wood, grass, mud, packed trail or powder. The line below it names the grip. Only faces sleds can ride on get it, not walls. Your own images, and the few textures the courses use with several grips, leave the grip as it was. To choose another grip, press **Assign grip** afterwards, or turn the option off to change only the look.
- **Custom art.** Use **Import image**, choose a PNG, then **Assign texture**. The preview uses the imported image, scaled to at most 128 pixels on its longest edge. The game copy is resized to a spare indexed texture slot, sometimes as small as 8 × 8, and quantized to 15 opaque colors plus transparency. High contrast shapes work best. The counter measures extra images assigned to faces against reusable duplicate slots across both texture archives. Local textures cost no extra slot. Props may need some of the same slots. Export also checks the final compressed archive size.
- **Grip.** Choose a material and click **Assign grip**. This changes collision without the texture. **Grip** shows the requested paint. Return to Object Mode and click **Check compiled grip** to rebuild in memory and display the material sampled at each triangle center after applying the collision grid. Packed snow is white, powder purple, slush blue, ice turquoise and empty samples dark. This is a sampled view. Small faces can miss the grid and adjacent faces can share samples. Paint wider swaths across trails. **Clear override** removes selected face overrides. Run **Check compiled grip** to update the colors. Face grip takes priority over circular markers. The names follow the game's own list of surfaces. A patch too small to reach a sample of the collision grid changes nothing, and the export says so.
- **Lighting.** Select **Day** or **Night** to activate that vertex color layer, then switch to Vertex Paint. Paint on SF Day or SF Night. Keep alpha opaque. Shared vertices affect neighboring faces. Use **Lit day** or **Lit night** to combine terrain textures and that lighting layer in Material Preview. **Art** returns to the unlit texture view. These are Blender previews of baked color, without the game's headlights, animated water or console rendering. An unmatched night vertex or face can prevent an edit from exporting.

## First edit

1. Choose a course, then **Import disc course**. Select Snowfield in Terrain. Use **Tab** for Edit Mode, **1** for vertices and **O** for proportional editing. Select snow along a straight, press **G Z 1** and adjust the falloff with the wheel. One Blender unit corresponds to 100 game units. Collision heights have roughly 0.08-unit steps. Keep jumps broad.
2. **Tab** back to Object Mode. **Shift + right-click** on the snow to set the 3D cursor. Pick Snowman and **Add at 3D cursor**. New props show their disc models at the cursor. Use Solid shading with Texture color to see the artwork. Export uses XY and Z rotation and snaps the original model to the ground. Mesh edits to new props are preview only. Use **R Z** for orientation. New props face the oncoming riders at first.
3. Check the filename in **New BIN**, keep it in the original disc folder and press **Write disc copy**. Wait for completion. Writing again replaces your previous SledForge build of that name, and never any other file. If the original CUE lies beside your Track 01 BIN, the new CUE uses the original music tracks, so keep those files. Otherwise the track has no music, and the panel says so after writing. On a Mac a build shares its unchanged data with your original disc and takes only a few megabytes. Press **Play in emulator** and choose the original course name. Restart instead of loading a save state.
4. Save the .blend to continue later. The active collection stores its source path and target slot. Importing or generating another course hides the previous one. To go back to it, choose it under **Active**. Hidden objects are still exported. A project also opens on another computer: choose the Track 01 BIN there. Keep personal .blend files local because they contain extracted game art.

## Lay a new road

This builds a whole new track in the style of the course you imported, with its own walls, caves and scenery. It is optional. To design everything by hand, skip it and see **Remodel the snow**. You can also build a rough road first and shape it by hand afterwards.

1. Choose a course and pick **Road builder** below **New route from scratch** (the default) and press the button. That imports the course and starts the road in one go. On a course you already imported, scroll down to **Road** and press **Start a road** instead. A line appears along the old route.
2. Press **Edit the line**. Click a point and press **G** to move it, or **G Z** to raise and lower it. **Alt + S** makes the road wider or narrower at that point. **Ctrl + T** tilts it. To add a point, select two neighbors, right-click and choose **Subdivide**. Press **Tab** when done. Keep the start where it was, because the camera flight before the race always looks there.
3. Set **Width**. 10 matches the original courses. 8 or less gives a tight forest trail. Choose the **Banks**: high rock walls, ice, pine forest, low snow, a ledge over the sea, or open ground.
4. **Shift + right-click** on the road, choose a piece and press **Add at 3D cursor**. Slide it along later with **G**. It snaps to the road at the next build. With a piece selected, the panel shows its settings.
5. Press **Build road**. Change anything and press it again, as often as you like. Signs, lanes, gates and props follow the road. Build road makes the snow from scratch, so shape or paint **Snowfield** by hand last. If you have, the button asks before it replaces your work.
6. Press **Check track**, then **Write disc copy**.

| Piece | What it does |
|---|---|
| Jump | A ramp with a sharp edge. **Chasm after it** adds a gap. Falling in is a wipeout |
| Tabletop, rollers | A flat-topped hill, or three bumps in a row |
| Split around ice | A block of ice in the middle, with a way around on each side |
| Squeeze | The road gets narrow, from one side or both |
| Cave, ice arch | A tunnel, or a bridge of ice overhead |
| Banks | Other banks for a stretch, on one side or both |
| Shortcut | A narrow second way, with a line of its own. See below |

A road may cross over itself when the levels are at least 6 units apart.

**Shortcuts.** Choose **Shortcut**, press **Add at 3D cursor**, then **Edit the line** and drag its points so that both ends touch the road. It saves time where it cuts off a bend. **Hide the ways in and out** keeps the road's walls in front of it. Sleds ride straight through them, so riders have to know the spot. A sign or a landmark beside it makes a good hint. The other racers stay on the road.

**Landmarks.** **Collect landmarks** copies every set piece of the course, such as buildings, wrecks, ramps and ice, into a library row above the map. Click one, set the 3D cursor beside the road and press **Place at 3D cursor**. The library itself never goes to the disc, only the copies you place. To take only part of something, press **Show old snow** after the first build, then **Tab**, **3**, point at it and press **L** to select everything attached to it, and **Lift selected faces as a landmark**. The game only shows things about 35 units ahead, so put landmarks right beside the road or across it. The camera is low, so the top of anything taller than about 6 units is out of the picture up close.

**Road sections.** **Lift road section** copies the course's own road from the 3D cursor onward, for **Length** units: trail, banks, everything on them, and the lines the CPU riders follow. It goes into a row below the map. Click it, set the 3D cursor on your road and press **Place at 3D cursor**: it lands on the road, turned along it. **Build road** then lays no snow of its own there. It bends the road to meet the section at both ends, at its width, height and heading, and joins the snow. Inside, the riders follow the section's original lines. Turn a section with **R** if it faces the wrong way, and draw the road so that it already comes in along the section's direction: the road swings onto it over at most 50 units. Jumps and gaps come along: where the riders spread out, the section takes in every lane, and a side path that leaves and rejoins inside the stretch comes along whole. Water that makes you crash on its own course still does, and low ground cut off from the trail becomes a crash, so nobody gets stuck. Lifting refuses only where a second trail runs through an end. Give a bending section a matching bend in your road, and a climbing one a downhill run-in: a steep climb that riders took at full speed on its own course stopped them on a road that reached it slowly. Race the result.

**Mixing courses.** Import a second course and press **Collect landmarks** or **Lift road section** there. Make the first course **Active** again and press **Bring in other libraries**: the other library comes in as rows below this map, and placing from it copies its pictures into this track. A course only has so many spare picture slots (**Extra textures** in the face tools: Hard Pack 30, Glacial Grind 13). When they run out, **Place** gives the rest of the pictures this course's closest looking picture and says so.

**Size.** The console has little memory. If **Check track** says there is too much snow, use a shorter road, fewer open banks or fewer landmarks. A higher **Face length** also helps. Bends then look a little more angular.

## Add your own models

Anything Blender can open can stand beside your track. Import a course first.

1. Choose **File → Import** and pick your model, for example a glTF (.glb), FBX or OBJ file. Text and shapes made in Blender work too.
2. **Shift + right-click** on the snow to set the 3D cursor. Select your model in the Outliner. For a model in several parts, select them all, or the one they all belong to.
3. Under **Your own models**, press **Add selected model at 3D cursor**. A copy made for the game appears there and the original is hidden. A model far from track size becomes 8 units long. The road is about 10 wide.
4. Move it with **G**, turn it with **R Z** and size it with **S**. Then press **Check track**.

While the new model is selected, the panel shows its settings. You can change them at any time.

- **Detail** is the most triangles to keep. Flat areas are simplified first, then tiny loose parts go, then the shape itself. Original scenery is very simple: an oil rig is little more than a box and its ladder is one flat rectangle. The picture does the work. Start low and raise it only if the shape suffers.
- **Pictures** is the most textures to use. Each takes one of the few spare places shown under **Extra textures** and is cut down to 64 by 64 pixels and 15 colors. Plain colors cost nothing, so simple colored models are ideal. Anything beyond the limit gets its average color.
- **Sleds can ride on it** gives its top a surface. Its walls stop nobody.
- **Sleds bump into it** makes it solid where it stands on the snow. A hard hit throws the rider off. Sleds still fit under anything higher than a rider, such as between two wide legs. Leave a gap of at least 5 units. Keep solid models off the AI lanes, because the other racers steer around nothing. **Check track** warns about it.
- **Show both sides** is for thin things such as flags and fences, which otherwise vanish from behind. It costs twice the faces.

Colors come from the model's base color, picture or painted colors. Shine, bumps, glow and animation are not used. To change the model itself, edit the hidden original and add it again. Only use models you are allowed to share.

## Build a course from a loop

Select the destination slot, pick **Loop builder** below **New route from scratch** and press the button. Edit the example loop in top view (numpad 7). Move vertices in XY, subdivide edges for more control or dissolve intermediate vertices. You can replace the example route by extruding a chain from one point, then selecting both ends and pressing F.

**The start.** The orange **START** arrow marks where the race begins. Move it with **G** to any point of the loop: the race starts at the loop point nearest to it and goes the way it points. **Ride the other way** turns it around. The starting grid, the gantry and the finish line go there, and the trail levels out around it. A straight gives the riders room to line up. After a build the arrow sits exactly on the point that was used.

**The blue frame.** Keep the loop's line inside the blue frame. The banks may reach past it. The frame is about 325 by 275 units, the largest loop raced. The frame shrinks a little for a wider trail, since its banks need more room. For a bigger course, use the road builder on one of the large original courses.

**Texture steps.** The game can load at most 1500 different texture placements on a course. Past that it hangs on the loading screen. Where the loop builder cuts the snow along the bank tops, every cut triangle would get a placement of its own, so their pictures are lined up on a grid of quarter or half steps. **Quarter** fits the pictures closely and is enough for a loop that fills the frame. **Half** leaves more room for faces you paint by hand later, with slightly rougher bank edges. If a course has too many, SledForge says so before it writes the disc. Super Snocross 4 uses a coarser grid to fit its archive. Leave clearance between parallel trails. Use one closed loop with four or more vertices.

**Hills.** Select a point and press **G Z** to lower or raise it. The trail follows the heights smoothly from point to point, and the banks go with it. The track is built at the height you draw it, so a flat loop gives a flat trail. The bank styles only shape the banks. Keep every point above Z −61. The game draws little above Z 13, so if part of the loop is higher than that, the whole track sinks to fit, and the loop can span 74 units from top to bottom. Near the start the trail levels out by itself. Look at the loop from the side (numpad 1 or 3) to see the profile.

Return to Object Mode. Pick a bank style and trail width in game units, then **Build track from loop**. The builder uses Super Snocross 1 as its gameplay template for all destinations, including four AI lanes, start banner, spawns, course segments and finish triggers. Sculpt the resulting snow vertically. Generating again starts a separate track.

Like the original courses, the track is only the trail and its banks. The snow ends at the top of the banks and the rest is sky. Where two passes of the trail come within about 24 units of each other, or inside a tight bend, the gap is filled with a round shelf rather than leaving a crack of sky. If the two passes are at different heights, the gap stays open instead of becoming a cliff. Loop tracks made before this change keep their full grid, so your edits on them stay where they are.

## Remodel the snow

You can change the shape of Snowfield itself on any course, not just move its points. A whole track can be made this way, without the road builder. If your route leaves the old one, also move the four AI lanes, the starts, the finish triggers and the banner, or keep the start where it is.

- **Add detail.** In Edit Mode, select faces and use **Subdivide**, **Loop Cut** or **Knife**, then raise the new points. New faces keep the texture and grip of the face they came from.
- **Build something new.** Extrude edges, or duplicate faces with **Shift + D** and move them. A deck at least 3 units above other snow becomes a bridge with a rideable level below.
- **Use modifiers.** Modifiers on Snowfield are applied to the export. Your scene is not changed.
- **Reshape the AI lanes.** Subdivide a lane for a tighter line. All four lanes need the same number of points, from 4 to 61, and each must stay one closed loop. See [Steer the CPU riders](docs/HOW-TO.md#steer-the-cpu-riders) for how riders use them, and for the buttons that set where riders may change lane.

Then use the buttons at the bottom of the panel.

1. **Fit everything to snow** moves lanes, starts, triggers, wildlife and original props back to their usual height above the snow. Pressing it again is harmless.
2. **Check track** compiles the course without writing a file and lists problems, such as a lane crossing a gap or an object that will not be exported. Click a problem to jump to it.
3. **Write disc copy**, then **Play in emulator**.

Where the snow is unchanged, the original ground is kept exactly. Rideable snow can cover 384 by 327 Blender units, from Z −76 to 19.9. Very detailed courses may not fit their space on the disc. Distant snow is not drawn, so a long open descent shows black at the end. Hide it with a bend, a bank or a rise.

## Play in emulator

This button opens your latest disc copy. SledForge does not include an emulator, a BIOS or any game data, so you need your own. DuckStation is found automatically in the usual places. Otherwise, choose your emulator's program under **Emulator**. Blender remembers it for every track. The button stays grey until there is an emulator and a disc copy to play.

It has been used with DuckStation on a Mac. Windows, Linux and other emulators are untested. An emulator must accept a CUE file on its command line. If yours does not, open the CUE from the emulator itself.

## Share a track

A finished disc copy is 280 MB and contains the game. A track patch holds only your changes, usually in less than 100 KB.

**To share your track**, give it a good name under **New BIN**, since the patch and the track take that name. Press **Check track**, ride it, then press **Save track patch**. The file appears in the same folder and ends in `.sledpatch`. Press the button again after a change to replace it. Tell people which course the track replaces, and share only models and pictures you are allowed to.

**To play somebody's track:**

1. Choose your own original **Track 01 BIN**. There is no need to import a course.
2. Press **Apply track patch** and pick the `.sledpatch` file. SledForge writes a new disc copy named after the track beside your original disc, which it never changes.
3. Press **Play** and the track's name, then choose the course shown below the button.

Everyone needs the same USA/Canada disc. A damaged download is refused. A patch makes a playable disc, not a Blender project, so keep your .blend file to go on working. Each patch makes a disc with one new track. Delete disc copies you no longer play, both the BIN and the CUE.

## What goes back to disc

- **Terrain** exports vertex displacement to day and night geometry and updates the CLX collision grid. Coincident vertices share edits. Avoid folding faces or pulling the ground away from fixed decorations. Water and banners are separate NOR geometry where present. Moving a water plane doesn't change the physical hazard. Grip circles paint collision materials, including slush. Use uniform scale for radius. A wipeout box always forces a fall.
- **AI** contains four independent closed edge loops. Move their points, or add and remove some as described under Remodel the snow. Moved points get new headings. Each point's lane rule is stored in the `SF Lane Flag` and `SF Lane Check` point attributes and written as the low bits of the point; change it with the **CPU riders** buttons rather than by hand. Check each fork, landing and lap seam. **Starts** contains four riders plus the start reference. Rotate around Z. Moving starts doesn't relocate the banner or finish logic.
- **Triggers** are axis-aligned boxes. Scale and translate them. Keep original flags unless deliberately changing behavior. 2 forces a fall, 16 arms the finish, 8 records the finish and 32 resets it. Preserve other flags. **Segments** exposes the decoded endpoint pairs in GAM. Their remaining fields and type 9 records pass through unchanged.
- **Props** contains referenced breakables as meshes. **Scenery** contains additional archive models, including unused alternatives which may overlap. Editing an unused model doesn't activate it. Move existing objects directly, including Z. Add new igloos, signs, barrels, shards and snowmen using the palette. New props can be duplicated or deleted. Up to 30 breakables fit. The optional replacement setting reuses sign slots when full.
- **Wildlife** contains existing paths. For new bear, ram and wolf paths, place the cursor at snow height and adjust the path vertices in 3D. Rabbit markers generate a crossing that follows the terrain. Six total wildlife paths fit. Available textures and compressed archive space can further limit combinations.

Keep the point counts of props, water and wildlife paths as they are. Snowfield and the AI lanes may be remodelled, see above. Other Blender objects are not exported until you add them under **Your own models**, and Check track points them out. Use the Snowfield palette and first UV layer for texture edits. Only tagged entities are written. After major terrain edits press **Fit everything to snow**, then look over scenery and hazards yourself. New courses replace an existing slot and retain its menu name. The map in the corner of the race screen is drawn again to show the new route. Unknown game records, sky, music and animation data are preserved. Readback verifies file contents. Playtest race behavior and lap counting in the emulator.

## Developer checks

Run `python3 compiler/build.py` at the repository root, then set `STORM_BIN` to the full path of your original Track 01 data file. The tests run the built ZIP. With Blender on PATH:

```sh
blender --background --factory-startup --python-exit-code 1 --python smoke.py
blender --background --factory-startup --python-exit-code 1 --python tests/full.py
blender --background --factory-startup --python-exit-code 1 --python tests/remodel.py
blender --background --factory-startup --python-exit-code 1 --python tests/road.py
blender --background --factory-startup --python-exit-code 1 --python tests/beginner.py
blender --background --factory-startup --python-exit-code 1 --python tests/model.py
blender --background --factory-startup --python-exit-code 1 --python tests/patch.py
node tests/report.mjs
```

- `smoke.py` compares an untouched Glacial Grind export byte for byte with the source.
- `tests/full.py` edits every kind of object, builds a new course and reads the disc back with a separate reader from Storm JS. Set `ALL_SLOTS=1` to check untouched exports of all 14 courses.
- `tests/remodel.py` cuts, bridges and replaces snow, and tries the Check, Fit and Write buttons. Set `SLED_EMU` to race the results.
- `tests/road.py` builds a road with every piece on it. `SLOTS=2,9` picks the courses. Set `SLED_EMU` to race the results.
- `tests/beginner.py` makes the mistakes a newcomer makes and expects plain answers.
- `tests/model.py` adds outside models of many kinds. Set `SLED_EMU` to race past them.
- `tests/patch.py` saves patches and applies them to another copy of the disc. It also runs `tests/patch.mjs`, which damages and forges them.
- `tests/report.mjs` rebuilds all 14 original courses from their snow and checks that the ground does not move.
- `playtest/` races exported discs in the real game without a window. See its README. Agents and contributors should start with `AGENTS.md` in the repository.

## License

SledForge for Blender is licensed under GPL-3.0-or-later. The full terms are in LICENSE. Game assets are excluded.
