# How-tos

Short recipes with pictures. Each one starts with your original **Track 01 BIN** chosen in the **SledForge** tab. Press **N** in the 3D viewport if you do not see the tabs on the right. The [guide](../GUIDE.md) has all the details.

- [Play a track somebody shared](#play-a-track-somebody-shared)
- [Build a new road](#build-a-new-road)
- [Mix two courses: landmarks and road sections](#mix-two-courses-landmarks-and-road-sections)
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

## Mix two courses: landmarks and road sections

Take buildings, wrecks and ice from one course, and whole stretches of its road, jumps and all, and use them on another. Hard Grind below runs on Hard Pack's own loop: its opening with the start jump and the side path inside the first bend, its gap jump, and three stretches of Glacial Grind: the dip, the drop over the chasm and the hairpin over the gap.

**Collect landmarks**

![The landmark library above the map: trees, a rock, a bridge and walls from Hard Pack, with Hard Grind's road below](blender-library.jpg)

1. Import a course and press **Start a road** under **Road**.
2. Press **Collect landmarks**. Every set piece of the course, such as buildings, wrecks, ramps and ice, is copied into a row above the map.
3. **Shift + right-click** on the snow beside your road to set the 3D cursor. Click a landmark in the row and press **Place at 3D cursor**. Move it with **G**, turn it with **R** then **Z**, and size it with **S**.

The library is not part of your track. Only what you place goes to the disc. Put landmarks right beside the road or across it: the game shows only about 35 units ahead, so anything farther away is never seen.

**Lift a stretch of road**

![The chasm stretch of Glacial Grind, its ice walls and drop placed in a Hard Pack road, the road running into it at both ends](blender-sections.jpg)

1. **Shift + right-click** on the course's own road where the stretch should start. The race goes from there for **Length** units.
2. Press **Lift road section**. The trail, its banks and everything on them go into a row below the map, with the paths of the CPU riders. Jumps and gaps come along, and so does a side path, when it leaves the trail and joins it again inside the stretch: make the stretch long enough to take in both ends. Water and other places where the course makes you crash come along too, so you cannot get stuck in a pit. If it says the riders split up, a second trail runs through one end: try a little further along.
3. Press **Start a road** if you have not yet, and draw it roughly where the section should go.
4. Click the section in the row, set the 3D cursor on your road and press **Place at 3D cursor**. It lands on the road, turned along it.
5. Press **Build road**. The road bends to run into the section at one end and out at the other, at its width and height, and the CPU riders follow the section's own lines through it.

Draw the road so it already comes in along the section's direction, and give a stretch that bends a matching bend in the road: the hairpin above sits where the road turns right. A section that climbs needs speed, so let the road run downhill into it. The CPU riders stalled on a Glacial Grind climb that the road reached slowly. Race the result with **Play in emulator**.

**Use pieces from another course**

1. Import the other course too, and press **Collect landmarks** or **Lift road section** there.
2. Switch **Active** back to the course you are building, then press **Bring in other libraries**. Copies of the other course's library come into rows below this map.
3. Place them as usual. Their pictures come along.

A course only has room for so many extra pictures. The face tools show how many are left under **Extra textures**. When a piece brings more than fit, **Place** uses this course's own picture that looks most like each missing one, and says so. Hard Pack has room for 30, Glacial Grind for 13, so the course with more room makes the better base. A long stretch can bring 25 by itself.

| Off Glacial Grind's ice, into Hard Pack's forest | Glacial Grind's ice beside Hard Pack's trees |
|---|---|
| ![A rider jumping off a ramp of Glacial Grind ice with Hard Pack's forest ahead](game-mashup-ice.jpg) | ![A rider passing a wall of Glacial Grind ice with Hard Pack's trees on the other side](game-mashup-channel.jpg) |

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
4. The faces also get the grip that texture has on the original courses, so ice rides like ice and rock like rock. The line under **Match grip to texture** says which. Turn that off to change only the look.
5. For any other grip, or for a picture of your own, choose one under **Grip** and press **Assign grip**.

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
