# SPDX-License-Identifier: GPL-3.0-or-later
"""Grip that comes along with a texture: check the pairs against all 14 courses, paint, and read the ground back from the written disc."""
import bpy,json,os,re,subprocess,sys,tempfile,zipfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
stage=tempfile.TemporaryDirectory()
zipfile.ZipFile(ROOT/'dist/SledForge-Blender.zip').extractall(stage.name)
sys.path[:0]=[stage.name]
import sledforge as sf
sf.register()
c=bpy.context;s=c.scene.sf;T=sf.tools
s.source=os.environ['STORM_BIN']
op=bpy.ops.sled.workshop;paint=bpy.ops.sled.paint
folder=tempfile.TemporaryDirectory(prefix='sledforge-')

# Every family in the table rides one way on at least 80% of its area over all courses, and no other family that
# does so on a fair area is missing. BR is wood on course 4 and powder on 8 and 11.
area={}
for slot in range(1,15):
    snow=next(i for i in json.loads(sf.run(source=s.source,id=slot))['items'] if i['key']=='Snowfield')
    for f,uv,ground,surface in zip(snow['faces'],snow['uv'],snow['ground'],snow['surface']):
        if not ground or surface<0:continue
        a,b,d=[snow['points'][i] for i in f]
        size=abs((b[0]-a[0])*(d[2]-a[2])-(b[2]-a[2])*(d[0]-a[0]))/20000
        area.setdefault(re.match('[A-Z]*',uv[0]).group(),[0]*8)[surface]+=size
clear={f:q.index(max(q)) for f,q in area.items() if sum(q)>=10 and max(q)>=.8*sum(q) and f!='BR'}
assert clear==T.PAIRS,(sorted(clear.items()-T.PAIRS.items()),sorted(T.PAIRS.items()-clear.items()))
print('Pairs agree with all 14 courses',flush=True)

def load(slot):
    for o in list(bpy.data.objects):bpy.data.objects.remove(o)
    s.slot=str(slot);op(action='load');s.output=folder.name+'/test.bin';return T.terrain(s.root)
def pick(bank,name):
    s.bank=str(bank);paint(action='bank')
    s.tile=next(i for i,t in enumerate(s.root.sf_tiles) if t.source==bank and t.name==name)
def select(mesh,ids):
    ids=set(ids)
    for v in mesh.vertices:v.select=False
    for e in mesh.edges:e.select=False
    for f in mesh.polygons:f.select=f.index in ids
def marks(mesh):return [v.value for v in mesh.attributes['SF Surface'].data]
def written(points):
    """Surface under each game point of the exported disc, from the separate Storm JS reader. Deletes the disc."""
    code='''import {openAsBlob} from 'node:fs';import {Disc} from '%s/disc.js';import {Terrain} from '%s/terrain.js'
const d=await new Disc(await openAsBlob(process.argv[1])).open(),n=process.argv[2],a=await d.course(+n),t=new Terrain(a.get('world'+n+'.clx'),await d.program())
console.log(JSON.stringify(JSON.parse(process.argv[3]).map(p=>t.sample(...p))))'''%((ROOT/'tests/storm-js',)*2)
    try:
        sf.export(s)
        r=subprocess.run(['node','--input-type=module','-e',code,'--',s.output,s.slot,json.dumps(points)],capture_output=True,text=True)
        assert not r.returncode,r.stderr
        return json.loads(r.stdout)
    finally:
        for f in (Path(s.output),Path(s.output).with_suffix('.cue')):f.unlink(missing_ok=True)

o=load(1);mesh=o.data;ground=[v.value for v in mesh.attributes['SF Ground'].data]
name=lambda f:mesh.materials[f.material_index].get('sf_texture','')
at=next(o for o in s.root.all_objects if o.get('sf_key')=='lane0');at=at.matrix_world@at.data.vertices[8].co
near=[f.index for f in mesh.polygons if ((o.matrix_world@f.center)-at).length<9]
floor=[i for i in near if ground[i]==1];wall=next(i for i,g in enumerate(ground) if g==2 and abs(mesh.polygons[i].normal.z)<.2)
assert len(floor)>8
# Off: only the look changes.
assert s.pair;s.pair=False;pick(5,'IZ01');select(mesh,floor);assert paint(action='tile')=={'FINISHED'};assert not any(marks(mesh))
# On: ice rides like ice, a wall keeps out of it, and Edit Mode works the same.
s.pair=True;select(mesh,floor+[wall]);c.view_layer.objects.active=o
c.tool_settings.mesh_select_mode=(False,False,True);bpy.ops.object.mode_set(mode='EDIT');assert paint(action='tile')=={'FINISHED'};bpy.ops.object.mode_set(mode='OBJECT')
now=marks(mesh);assert name(mesh.polygons[wall])==name(mesh.polygons[floor[0]])!='' and now[wall]==0
assert {i for i,v in enumerate(now) if v}==set(floor) and {now[i] for i in floor}=={6}
# A picture of the user's own changes no grip, whatever its name.
img=bpy.data.images.new('MD01',width=16,height=16);T.add_image(s.root,'MD01',15,img);pick(15,'MD01')
assert T.paired(T.current(s)) is None;select(mesh,floor[:1]);paint(action='tile');assert marks(mesh)==now
# Snow painted over ice rides like powder again.
pick(0,'SN01');select(mesh,floor[:1]);paint(action='tile');assert marks(mesh)[floor[0]]==2
pick(5,'IZ01');select(mesh,floor);paint(action='tile')
spot=max(floor,key=lambda i:-((o.matrix_world@mesh.polygons[i].center)-at).length);p=sf.game(o.matrix_world@mesh.polygons[spot].center)
hit=written([[p[0],p[1]-100,p[2]]])[0];print('Ground under the painted ice',hit)
assert hit['material']==5,hit
# The same after the snow was remodelled.
import bmesh
bm=bmesh.new();bm.from_mesh(mesh);bm.faces.ensure_lookup_table();bmesh.ops.subdivide_edges(bm,edges=list(bm.faces[spot].edges),cuts=1);bm.to_mesh(mesh);bm.free()
assert sf.remodel.changed(o);hit=written([[p[0],p[1]-100,p[2]]])[0];assert hit['material']==5,hit

# One small face between the samples of the ground map: the export goes on and says so.
def misses(f):
    """No ground sample, on whole or half cells of 128 units, falls inside the face."""
    q=[sf.game(o.matrix_world@mesh.vertices[v].co) for v in f.vertices];x,z=[v[0] for v in q],[v[2] for v in q]
    cross=lambda i,X,Z:(x[(i+1)%3]-x[i])*(Z-z[i])-(z[(i+1)%3]-z[i])*(X-x[i])
    for X in range(min(x)//64*64,max(x)+64,64):
        for Z in range(min(z)//64*64,max(z)+64,64):
            side=[cross(i,X,Z) for i in range(3)]
            if min(side)>=0 or max(side)<=0:return False
    return True
for slot in range(1,15):
    o=load(slot);mesh=o.data;ground=[v.value for v in mesh.attributes['SF Ground'].data]
    small=next((f.index for f in mesh.polygons if ground[f.index]==1 and misses(f)),None)
    if small is not None:break
print('Small face',small,'on course',slot);pick(0,'SN01')
select(mesh,[small]);paint(action='tile');assert marks(mesh)[small]==2
written([]);notes=json.loads(s.root['sf_report'])['notes'];assert any('too small' in n for n in notes),notes
try:paint(action='refresh');raise AssertionError('no message about a patch that is too small')
except RuntimeError as e:assert 'wider patch' in str(e),e
print('Grip test passed')
