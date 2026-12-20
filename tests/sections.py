# SPDX-License-Identifier: GPL-3.0-or-later
"""Lift a stretch of a course's own road, build a new road through it, export it and read it back.
FROM and TO pick the courses (default 1 and 1, Pine Valley). FROM other than TO copies the pictures across.
SHOTS=folder keeps the .blend and race pictures. Set SLED_EMU to race the result too."""
import bpy,json,os,subprocess,sys,tempfile,zipfile
from pathlib import Path
import numpy as np
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[1]
stage=tempfile.TemporaryDirectory()
zipfile.ZipFile(ROOT/'dist/SledForge-Blender.zip').extractall(stage.name)
sys.path[:0]=[stage.name,str(ROOT/'playtest')]
import sledforge as sf
sf.register()
s=bpy.context.scene.sf;road=sf.road;op=bpy.ops.sled.workshop;build=bpy.ops.sled.road;cursor=bpy.context.scene.cursor
s.source=os.environ['STORM_BIN']
folder=tempfile.TemporaryDirectory(prefix='sledforge-')
if os.environ.get('KEEP'):
    # Keeps the disc copy to look at. Delete it afterwards: it is 280 MB.
    class Kept:name=tempfile.mkdtemp(prefix='sledforge-');cleanup=lambda self:None
    folder.cleanup();folder=Kept()
FROM,TO=int(os.environ.get('FROM',1)),int(os.environ.get('TO',os.environ.get('FROM',1)))
AT=float(os.environ.get('AT',.3))          # where along the original route the section starts
for o in list(bpy.data.objects):bpy.data.objects.remove(o)

# ---- lift
s.slot=str(FROM);assert op(action='load')=={'FINISHED'};home=s.root
lane=road.lane_line(home);s.stretch=60;refused=0
# Where the riders split up, lifting says so. Try farther along until they ride together.
# The straightest stretches first: a hairpin needs a road drawn for it.
def bends(at):return sum(abs(float(lane.at('k',at*lane.total+q))) for q in range(0,60,2))
for at in sorted(np.arange(AT,AT+.5,.04),key=bends) if 'AT' not in os.environ else np.arange(AT,AT+.5,.04):
    cursor.location=lane.spot(at*lane.total)
    try:
        if build(action='section')=={'FINISHED'}:break
    except RuntimeError as e:assert 'riders split up' in str(e),e
    refused+=1
else:raise AssertionError('no stretch to lift')
lifted=bpy.context.object;print('LIFT at',round(at,2),'after',refused,'refused',flush=True)
d=json.loads(lifted['sf_section'])
assert lifted['sf_key']=='asset' and len(lifted.data.polygons)>100 and len(d['lanes'])==4 and len(d['lanes'][0])>=0,(len(lifted.data.polygons),len(d['lanes'][0]))
C=np.array(d['centre']);assert sf.remodel.GROUND in lifted.data.attributes and abs(np.hypot(*np.diff(C[:,:2],axis=0).T).sum()-60)<3,C[-1]
# Cut straight across: nothing behind the start.
assert min(v.co.x for v in lifted.data.vertices)>-.05,min(v.co.x for v in lifted.data.vertices)
print('LIFTED',len(lifted.data.polygons),'faces',len(d['lanes'][0]),'lane points, halves',d['halves'],flush=True)
# Exported faces stay as they were until it is placed.
assert len(sf.remodel.whole(home)[0]['faces'])==len(sf.tools.terrain(home).data.polygons)

# ---- a road through it
if TO!=FROM:
    s.slot=str(TO);assert op(action='load')=={'FINISHED'}
root=s.root;s.output=folder.name+'/test.bin'
assert build(action='begin')=={'FINISHED'}
curve=road.track(root);line=road.curve_line(curve)
# Half a lap from where it was taken, or anywhere on another course.
start=line.find(next(o for o in road.tagged(root,'bit')).location)[0]
there=start+float(os.environ.get('PUT',.55))*line.total
cursor.location=line.spot(there);bpy.context.view_layer.objects.active=lifted
assert build(action='place')=={'FINISHED'};piece=bpy.context.object
assert piece['sf_key']=='piece' and 'sf_section' in piece and piece.name in root.all_objects
assert build(action='lay')=={'FINISHED'},'build failed'
if os.environ.get('SHOTS'):bpy.ops.wm.save_as_mainfile(filepath=f"{os.environ['SHOTS']}/sections{FROM}-{TO}.blend",copy=True)
line=road.road_line(root,curve);T=line.total
cut=road.cuts(line,road.sections(root))[0];print('SECTION at',round(cut['s']),'to',round(cut['end']),'of',round(T),flush=True)
# No snow of the road's own inside the section.
snow=sf.tools.terrain(root)
for p in snow.data.polygons:
    q,dd=line.find(np.array(snow.matrix_world@p.center),.3)
    assert not (2<(q-cut['s'])%T<cut['length']-2 and abs(dd)<6),(q,dd)
# Rideable without a step along the middle of the road, through both seams.
mesh=sf.remodel.whole(root)[0];P=[sf.xyz(p) for p in mesh['points']]
ride=sf.remodel.Ground(P,[f for f,g in zip(mesh['faces'],mesh['ground']) if g])
for e,(a,b) in enumerate(((cut['s']-25,cut['s']+12),(cut['end']-12,cut['end']+25))):
    last=None
    for q in np.arange(a,b,.5):
        for off in (-3,0,3):
            p=Vector(line.spot(q,off));z=ride.near(Vector((p.x,p.y,p.z+1)))
            assert z is not None,('hole',e,q-cut['s'],off)
        z=ride.near(Vector(line.spot(q,0,1)))
        assert last is None or abs(z-last)<.7,('step',e,q,last,z);last=z
# The riders follow the section's own lanes inside it.
W=piece.matrix_world;own=[W@Vector(p) for p in d['lanes'][0]]
pts=[o.matrix_world@v.co for o in road.tagged(root,'lane0') for v in o.data.vertices]
assert all(min((p-q).length for q in pts)<.01 for p in own),'lane points of the section are missing'
print('LANE',len(pts),'points,',len(own),'from the section',flush=True)
assert len(pts)<=61
# Building again moves nothing.
faces=len(snow.data.polygons);before=[tuple(p) for p in pts]
assert build(action='lay')=={'FINISHED'}
assert len(sf.tools.terrain(root).data.polygons)==faces and [tuple(o.matrix_world@v.co) for o in road.tagged(root,'lane0') for v in o.data.vertices]==before

# ---- export and read back
sf.export(s);report=json.loads(root['sf_report'])
print('EXPORT',faces,'+',len(piece.data.polygons),'faces',[p['text'] for p in report['problems']],flush=True)
assert not report['problems'],report['problems']
lanes=[[sf.game(o.matrix_world@v.co) for v in o.data.vertices] for j in range(4) for o in road.tagged(root,'lane%d'%j)]
code='''
import {openAsBlob} from 'node:fs'
import assert from 'node:assert/strict'
import {Disc} from '%s/tests/storm-js/disc.js'
import {loadCourse} from '%s/tests/storm-js/course.js'
const [,out,slot,want,lane]=process.argv
const disc=await new Disc(await openAsBlob(out)).open(),c=await loadCourse(disc,await disc.program(),+slot,false)
assert.equal(c.lines[0].length,+want)
// Ground under every point of the section's own lane, at its height.
for(const [x,y,z] of JSON.parse(lane)){const t=c.terrain.sample(x,y,z);assert.ok(t&&Math.abs(t.height-y)<300,JSON.stringify([x,y,z,t]))}
console.log('READ BACK',c.world.faces.length,'faces')
'''%(ROOT,ROOT)
section=[sf.game(p) for p in own]
r=subprocess.run(['node','--input-type=module','-e',code,'--',s.output,str(TO),str(len(lanes[0])),json.dumps(section)],capture_output=True,text=True)
print(r.stdout,r.stderr[-2000:],s.output if os.environ.get('KEEP') else '',flush=True);assert r.returncode==0
if os.environ.get('SLED_EMU'):
    import playtest
    shots=os.environ.get('SHOTS')
    for wait in (0,20,30):
        res=playtest.race(Path(s.output).with_suffix('.cue'),TO,wait=wait,shots=shots and f'{shots}/sections{FROM}-{TO}.png',every=int(os.environ.get('EVERY',10)))
        if res['ok']:break
    print('RACE',res.get('seconds'),res['problems'],flush=True);assert res['ok']
folder.cleanup();stage.cleanup()
print('Section tests passed')
