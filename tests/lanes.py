# SPDX-License-Identifier: GPL-3.0-or-later
"""Lane rules: set them, subdivide lanes, build a road, and read the flags back from the written disc."""
import bpy,bmesh,json,os,subprocess,sys,tempfile,zipfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
stage=tempfile.TemporaryDirectory()
zipfile.ZipFile(ROOT/'dist/SledForge-Blender.zip').extractall(stage.name)
sys.path[:0]=[stage.name]
import sledforge as sf
sf.register()
c=bpy.context;s=c.scene.sf;L=sf.lanes
s.source=os.environ['STORM_BIN']
op=bpy.ops.sled.workshop
folder=tempfile.TemporaryDirectory(prefix='sledforge-')

def load(slot):
    for o in list(bpy.data.objects):bpy.data.objects.remove(o)
    s.slot=str(slot);op(action='load');s.output=folder.name+'/test.bin'
    return {o['sf_key']:o for o in s.root.all_objects if o.get('sf_key')}
def lanes_on(path,slot):
    """[lane][point] = [x,y,z,heading and flags] from a disc, read with the separate Storm JS reader."""
    code='''import {openAsBlob} from 'node:fs';import {Disc} from '%s/disc.js'
const d=await new Disc(await openAsBlob(process.argv[1])).open(),a=await d.course(+process.argv[2]),g=a.get('world'+process.argv[2]+'.gam')
const v=new DataView(g.buffer,g.byteOffset,g.byteLength)
console.log(JSON.stringify(Array.from({length:4},(_,i)=>Array.from({length:v.getUint32(4,true)},(_,j)=>[0,2,4].map(o=>v.getInt16(0x590+512*i+8*j+o,true)).concat(v.getUint16(0x590+512*i+8*j+6,true))))))'''%(ROOT/'tests/storm-js')
    r=subprocess.run(['node','--input-type=module','-e',code,'--',path,str(slot)],capture_output=True,text=True)
    assert not r.returncode,r.stderr
    return json.loads(r.stdout)
def written():
    try:return lanes_on(s.output,int(s.slot))
    finally:
        for p in Path(folder.name).glob('test.*'):p.unlink()      # disc copies are 280 MB
def select(o,points):
    bpy.ops.object.select_all(action='DESELECT');c.view_layer.objects.active=o;o.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_mode(type='VERT');bpy.ops.mesh.select_all(action='DESELECT')
    m=bmesh.from_edit_mesh(o.data);m.verts.ensure_lookup_table()
    for i in points:m.verts[i].select=True
    m.select_flush(True);bmesh.update_edit_mesh(o.data)
def rule(o,points,kind):
    select(o,points);assert bpy.ops.sled.lane_rule(rule=kind)=={'FINISHED'};bpy.ops.object.mode_set(mode='OBJECT')

# Import keeps the flags of the disc. Pine Valley blocks changes in places and has catch-up points.
items=load(1);stock=lanes_on(s.source,1)
for j in range(4):
    assert L.own(items['lane%d'%j].data)==[p[3]&15 for p in stock[j]],j
assert any(p[3]&15==0 for p in stock[0]) and any(p[3]&4 for l in stock for p in l)

# Rules on a few points change only those flags. Everything else stays as on the disc.
rule(items['lane1'],{5,6,7},'keep');rule(items['lane2'],{10,11},'catch');rule(items['lane3'],{0},'free')
sf.export(s);after=written()
for j,l in enumerate(after):
    for i,p in enumerate(l):
        want=0 if (j,i) in {(1,5),(1,6),(1,7)} else 7 if (j,i) in {(2,10),(2,11)} else 1 if (j,i)==(3,0) else stock[j][i][3]&15
        assert p[3]&15==want,(j,i,p,want)
        assert p[:3]==stock[j][i][:3] and p[3]>>4==stock[j][i][3]>>4,(j,i)
print('rules written',flush=True)

# A file from before 0.6.2 has no flags. The first rule reads them from the disc.
o=items['lane0'];[o.data.attributes.remove(o.data.attributes[n]) for n in (L.FLAG,L.CHECK)]
assert L.own(o.data) is None
rule(o,{3},'keep');got=L.own(o.data)
assert got==[0 if i==3 else p[3]&15 for i,p in enumerate(stock[0])],got

# Subdivide: a new point takes the rule of the point before it, not an average.
n=len(stock[0])
for j in range(4):
    select(items['lane%d'%j],set(range(0,7)));bpy.ops.mesh.subdivide();bpy.ops.object.mode_set(mode='OBJECT')
want=[]
for j in range(4):
    o=items['lane%d'%j];order=sf.remodel.order(o);f=L.in_order(o,order);want.append(f)
    assert len(f)==n+6 and all(f[k]==f[k-1] for k,v in enumerate(order) if v>=n),j
sf.export(s);after=written()
assert [[p[3]&15 for p in l] for l in after]==want
print('subdivided',len(after[0]),'points',flush=True)

# Build road: a new road allows changes everywhere. Building again keeps the rules set since.
items=load(9);build=bpy.ops.sled.road
assert build(action='begin')=={'FINISHED'} and build(action='lay')=={'FINISHED'}
items={o['sf_key']:o for o in s.root.all_objects if o.get('sf_key')}
for j in range(4):assert set(L.own(items['lane%d'%j].data))=={L.FREE[j]},j
rule(items['lane0'],{4,5},'keep')
before=[L.own(items['lane%d'%j].data) for j in range(4)]
assert build(action='lay')=={'FINISHED'}
assert [L.own(items['lane%d'%j].data) for j in range(4)]==before
sf.export(s);after=written()
first=[sf.remodel.order(items['lane%d'%j]) for j in range(4)]
assert [[p[3]&15 for p in l] for l in after]==[[before[j][i] for i in first[j]] for j in range(4)]
print('road keeps rules',flush=True)
print('LANE TESTS PASSED')
