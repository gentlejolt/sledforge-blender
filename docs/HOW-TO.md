# How-tos

Short recipes with pictures. Each one starts with your original **Track 01 BIN** chosen in the **SledForge** tab. Press **N** in the 3D viewport if you do not see the tabs on the right. The [guide](../GUIDE.md) has all the details.

- [Play a track somebody shared](#play-a-track-somebody-shared)
- [Build a new road](#build-a-new-road)
- [Build a course from a loop](#build-a-course-from-a-loop)
- [Paint ice, grass and other textures](#paint-ice-grass-and-other-textures)
- [Add your own model](#add-your-own-model)
- [Steer the CPU riders](#steer-the-cpu-riders)
- [Design a track with an AI agent](#design-a-track-with-an-ai-agent)
- [Test and share your track](#test-and-share-your-track)

## Play a track somebody shared

![The SledForge tab after applying a track patch, with a Play button and the course to choose](blender-share.jpg)

1. Press **Apply track patch** and pick the `.sledpatch` file. You do not need to import a course. No file yet? Try [Cryptid Country](../examples/Cryptid%20Country.sledpatch).
2. SledForge makes a new disc copy beside your original, which it never changes.
3. Press **Play** and the track's name. In the game, choose the course shown below the button.

## Build a new road

![A road line with jumps, banks and an ice arch on it, and the snow built around it](blender-road.jpg)

1. Choose a **Course**, keep **Road builder** picked and press **New route from scratch**. The new road gets the course's style. (On a course you already imported, press **Start a road** under **Road** instead.)
2. Press **Edit the line**. Click a point and press **G** to move it, or **G** then **Z** to raise it. Press **Tab** when done.
3. **Shift + right-click** on the road to set the 3D cursor. Pick a piece, such as **Jump** or **Cave**, and press **Add at 3D cursor**.
4. Press **Build road**. Change anything and press it again, as often as you like.

Racers, lanes, signs and the finish follow the new road. The road builder is optional: you can also shape **Snowfield** by hand.

| Ice in the road | A cave |
|---|---|
| ![Racing towards a block of ice spikes that splits the road](game-ice.jpg) | ![Racing through a dark cave](game-cave.jpg) |

## Build a course from a loop

![A loop track with hills: the trail and its banks, with empty space around them](blender-loop.jpg)

1. Choose a **Course** to replace, pick **Loop builder** and press **New route from scratch**. An orange loop appears.
2. Press **Tab**, click a point and press **G** to move it. Keep the loop inside the blue frame, the largest size raced in the game. To add a point, select two neighbours, right-click and choose **Subdivide**. **X → Dissolve Vertices** removes one. **G** then **Z** lowers or raises it for a hill. The track is built at the height you draw, and can span 74 units from top to bottom. Press **Tab** again.
3. Move the orange **START** arrow with **G** to the point where the race should begin. It points the way the race goes. **Ride the other way** turns it around.

   ![The loop inside the blue frame, with the orange START arrow on one of its points](blender-loop-start.jpg)

4. Pick the **Banks** and **Trail width**, then press **Build track from loop**. Leave **Texture steps** on **Quarter**, unless you plan to paint many faces with pictures afterwards: then choose **Half**. The game loads 1500 different texture placements at most, and the steps keep the cut bank edges from using them all up.

The track is only the trail and its banks, like the original courses. Everything around it is sky.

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

## Steer the CPU riders

![Lane points colored by their rule: green where riders may change lane, red where they keep to it, blue at catch-up points](blender-lanes.jpg)

The three CPU riders have no map of the course. They follow four lines, the AI lanes, and nothing else. Move the lanes and you move the riders. Set rules on the lane points and you decide where they may change lanes.

**Move a lane**

1. In the **Outliner**, open the **AI** collection. It holds **AI lane 1** to **AI lane 4**.
2. Click a lane, press **Tab**, click a point and press **G** to move it. Press **Tab** when done.
3. Press **Fit everything to snow**, then **Check track**. It warns when a lane crosses a gap or runs into a solid model.

**Set where riders may change lane**

1. Click a lane and press **Tab**. To work on several lanes at once, select them all before pressing **Tab**.
2. Click lane points. Hold **Shift** to add more, or press **A** to select them all.
3. Under **CPU riders**, press one of the three buttons:
   - **Riders may change lane** (green): the usual rule. A rider may move to another lane here.
   - **Keep riders in their lane** (red): for narrow places, bridges, tunnels and where lanes cross. Set it on the same points of all four lanes, so nobody moves into the narrow part either.
   - **Catch-up point** (blue): a rider well behind you moves onto this lane here and stays on it until it has caught up. Put it on a shortcut or a faster line, on the points where that line starts. This one has not been tried in a race yet.
4. Press **Tab** when done. Leave **Show lane rules** on to see the colors. A grey point is one you added, and it follows the rule of the point before it.

What the riders do with the lanes:

- Each CPU rider starts on its own lane: **AI lane 2**, **3** and **4**. **AI lane 1** belongs to your sled's start place, and CPU riders move onto it later.
- Riders like lower lanes. Now and then a rider moves one lane down, towards **AI lane 1**, unless another rider is close on that lane. So **AI lane 1** is the line most riders end up on. Make it your best racing line.
- A rider changes lane one step at a time, and only where every lane it passes allows it. A red point on **AI lane 2** stops a rider on lane 3 from reaching lane 1 there.
- Riders only see the lane, not the snow. A lane through a tree, a rock or a model of your own means riders hit it.
- After a crash, a rider is put back on the nearest lane point, whatever its rule. Where two lanes come closer than 5 Blender units, riders may jump from one to the other. Keep lanes apart, or let them meet only where that is fine.
- For a tighter line through a bend, select two neighbouring points and use **Subdivide**. All four lanes must keep the same number of points, from 4 to 61, and each stays one closed loop.
- **Build road** and **Build track from loop** move the lanes for you. A new road starts with green everywhere. Rules you set afterwards stay when you build again, but lane positions do not, so move lanes after the last **Build road**.

The mountain courses come with red stretches and a few catch-up points of their own. Leave them unless you change the route there: on Pine Valley, making everything green sent riders crowding onto **AI lane 1**, and two of them lost a lot of time. Making everything red kept each rider in its own lane nearly all lap. [ENGINE-NOTES](../ENGINE-NOTES.md#how-ai-riders-follow-and-pick-a-lane-traced-2026-12-17) has the details.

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
