# How-tos

Short recipes with pictures. Each one starts with your original **Track 01 BIN** chosen in the **SledForge** tab. Press **N** in the 3D viewport if you do not see the tabs on the right. The [guide](../GUIDE.md) has all the details.

- [Play a track somebody shared](#play-a-track-somebody-shared)
- [Build a new road](#build-a-new-road)
- [Paint ice, grass and other textures](#paint-ice-grass-and-other-textures)
- [Add your own model](#add-your-own-model)
- [Design a track with an AI agent](#design-a-track-with-an-ai-agent)
- [Test and share your track](#test-and-share-your-track)

## Play a track somebody shared

![The SledForge tab after applying a track patch, with a Play button and the course to choose](blender-share.jpg)

1. Press **Apply track patch** and pick the `.sledpatch` file. You do not need to import a course. No file yet? Try [Cryptid Country](../examples/Cryptid%20Country.sledpatch).
2. SledForge makes a new disc copy beside your original, which it never changes.
3. Press **Play** and the track's name. In the game, choose the course shown below the button.

## Build a new road

![A road line with jumps, banks and an ice arch on it, and the snow built around it](blender-road.jpg)

1. Choose a **Course** and press **Import disc course**. The new road gets its style.
2. Under **Road**, press **Start a road**, then **Edit the line**. Click a point and press **G** to move it, or **G** then **Z** to raise it. Press **Tab** when done.
3. **Shift + right-click** on the road to set the 3D cursor. Pick a piece, such as **Jump** or **Cave**, and press **Add at 3D cursor**.
4. Press **Build road**. Change anything and press it again, as often as you like.

Racers, lanes, signs and the finish follow the new road. The road builder is optional: you can also shape **Snowfield** by hand.

| Ice in the road | A cave |
|---|---|
| ![Racing towards a block of ice spikes that splits the road](game-ice.jpg) | ![Racing through a dark cave](game-cave.jpg) |

## Paint ice, grass and other textures

![Selected snow faces covered in ice from another course](blender-paint.jpg)

1. Select **Snowfield**, press **Tab**, then **3** to select faces. Click the faces you want. Hold **Shift** to select more.
2. Under **Snowfield • face tools**, choose another course as **Source** and press **Load course textures**.
3. Click a texture and press **Assign texture**. **Import image** uses a picture of your own.
4. To make it ride like ice too, choose **Ice** under **Grip** and press **Assign grip**.

## Add your own model

![An orange oil rig model selected beside the trail, with its settings in the panel](blender-model.jpg)

1. Press **File → Import** and choose a model, such as a .glb, .fbx or .obj file.
2. **Shift + right-click** on the snow where it should stand, then select the model.
3. Press **Add selected model at 3D cursor**. SledForge simplifies it for the game.
4. Move it with **G**, turn it with **R** then **Z**, and size it with **S**. **Detail** sets how many triangles it keeps.

In the game:

![Racing past the oil rig](game-models.jpg)

## Design a track with an AI agent

1. Install SledForge and choose your original Track 01 BIN.
2. Set up [MCP for Blender](https://github.com/ahujasid/mcp-for-blender) by following its own instructions. It works with Claude, Codex, Cursor and other agents that support MCP.
3. Keep Blender open. Give your agent the [guide](../GUIDE.md), so it knows what SledForge can do.
4. Say what you want. Small requests work, and so do big ones:
   - "Make the jump after the cave higher, and check the track."
   - "Add a hidden shortcut that cuts off the last bend."
   - "Put this lighthouse model beside the road and make it solid."
   - "Build a whole new track on Pine Valley: narrow and twisty, with lots of jumps and a haunted theme."
5. Press **Check track** and ride it yourself. Then tell the agent what to change.

The agent runs code in your Blender, so save your project first and look over what it does. Keep the disc copy and the `.blend` to yourself, and share the `.sledpatch` file.

## Test and share your track

1. Press **Check track**. Click a problem in the list to jump to it.
2. Give your track a name under **New BIN** and press **Write disc copy**.
3. Press **Play in emulator** and choose the course you replaced.
4. Happy with it? Press **Save track patch** and share the small `.sledpatch` file. Tell people which course it replaces. Never share the disc copy itself.
