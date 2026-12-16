# SPDX-License-Identifier: GPL-3.0-or-later
"""Remodel snow in Blender, export it and read it back. Set SLED_EMU to race the results too."""
import bpy,bmesh,json,math,os,subprocess,sys,tempfile,zipfile
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[1]
stage=tempfile.TemporaryDirectory()
zipfile.ZipFile(ROOT/'dist/SledForge-Blender.zip').extractall(stage.name)
sys.path[:0]=[stage.name,str(ROOT/'playtest')]
import sledforge as sf
sf.register()
c=bpy.context;s=c.scene.sf
for o in list(bpy.data.objects):bpy.data.objects.remove(o)      # the default cube, camera and light
s.source=os.environ['STORM_BIN']
op=bpy.ops.sled.workshop
folder=tempfile.TemporaryDirectory(prefix='sledforge-')
s.output=folder.name+'/test.bin'

def load(slot):
    s.slot=str(slot);op(action='load')
    items={o['sf_key']:o for o in s.root.all_objects if o.get('sf_key')}
    return items,items['Snowfield']
def heights(x,y,z,slot):
    """Read collision back with the separate Storm JS reader, as Blender Z."""
    code='''import {openAsBlob} from 'node:fs';import {Disc} from '%s/disc.js';import {loadCourse} from '%s/course.js'
const d=await new Disc(await openAsBlob(process.argv[1])).open(),t=(await loadCourse(d,await d.program(),+process.argv[2],false)).terrain
const [x,y,z]=process.argv.slice(3).map(Number),r=t.sample(x,y,z);console.log(r.height)'''%((ROOT/'tests/storm-js',)*2)
    r=subprocess.run(['node','--input-type=module','-e',code,'--',s.output,str(slot),*[str(round(100*q)) for q in (x,-z,-y*-1)]],capture_output=True,text=True)
    assert not r.returncode,r.stderr
    return -float(r.stdout)/100
def report():return json.loads(s.root['sf_report'])
def race(slot,name):
    if not os.environ.get('SLED_EMU'):return
    import playtest
    shots=os.environ.get('SHOTS')
    for wait in (0,20,30):
        r=playtest.race(Path(s.output).with_suffix('.cue'),slot,wait=wait,shots=shots and f'{shots}/{name}.png')
        if r['ok']:break
    print('RACE',name,r['seconds'],r['problems'],flush=True)
    assert r['ok'],r
def edit(snow):
    m=bmesh.new();m.from_mesh(snow.data);return m
def finish(m,snow):
    m.to_mesh(snow.data);m.free();snow.data.update()

# A ramp across the trail, cut finer than the original faces.
items,snow=load(9)
a,b=[items['lane0'].matrix_world@items['lane0'].data.vertices[i].co for i in (20,21)]
mid=(a+b)/2;ahead=(b-a).normalized()
m=edit(snow)
near=[f for f in m.faces if (f.calc_center_median()-mid).xy.length<14 and abs(f.calc_center_median().z-mid.z)<6]
bmesh.ops.subdivide_edges(m,edges=list({e for f in near for e in f.edges}),cuts=1,use_grid_fill=True)
assert all(f[m.faces.layers.int['SF Source']] for f in m.faces)
for v in m.verts:
    d=(v.co-mid).xy.length
    if d<10 and abs(v.co.z-mid.z)<6:v.co.z+=2.5*(1-(d/10)**2)**2
count=len(m.faces);finish(m,snow)
before=mid.z
sf.export(s)
print('ramp',count,'faces',report())
assert not report()['problems']
assert 'Remodelled' in report()['notes'][0]
top=heights(mid.x,mid.y,mid.z+3,9)
assert 1.2<top-before<3.6,(top,before)
race(9,'ramp')

# More AI points, and a modifier on the snow. This replaces the previous build.
m=bmesh.new();lanes=[items['lane%d'%i] for i in range(4)]
for lane in lanes:
    n=len(lane.data.vertices)
    m.from_mesh(lane.data);m.edges.ensure_lookup_table()
    bmesh.ops.subdivide_edges(m,edges=[m.edges[0],m.edges[10]],cuts=1)
    m.to_mesh(lane.data);m.clear()
m.free()
snow.modifiers.new('Weld','WELD').merge_threshold=.001
sf.export(s)
assert len(sf.remodel.lane(lanes[0]))==n+2
race(9,'lanes')
assert sorted(os.listdir(folder.name))==['test.bin','test.cue'],os.listdir(folder.name)

# A bridge over the trail: both levels must hold a sled.
items,snow=load(10)
p=items['lane0'].matrix_world@items['lane0'].data.vertices[12].co
m=edit(snow)
old=min(m.faces,key=lambda f:(f.calc_center_median()-p).length)
uv=m.loops.layers.uv[0];z=p.z+9
quad=[m.verts.new(Vector((p.x+x,p.y+y,z)),old.verts[0]) for x,y in ((-8,-8),(8,-8),(8,8),(-8,8))]
deck=m.faces.new(quad,old)
for l,q in zip(deck.loops,((0,0),(.9,0),(.9,.9),(0,.9))):l[uv].uv=q
deck[m.faces.layers.int['SF Ground']]=1
finish(m,snow);c.view_layer.update()
world=snow.matrix_world@Vector((p.x,p.y,z))
sf.export(s)
assert abs(heights(p.x,p.y,z+1,10)-z)<.3,heights(p.x,p.y,z+1,10)
assert abs(heights(p.x,p.y,p.z,10)-p.z)<2,heights(p.x,p.y,p.z,10)
race(10,'bridge')

# A plane made by hand has no history. Whichever way it faces, it must be rideable and drawn from above.
for flip in (False,True):
    items,snow=load(10)
    p=items['lane0'].matrix_world@items['lane0'].data.vertices[12].co;z=p.z+9
    m=edit(snow);uv=m.loops.layers.uv[0]
    quad=[m.verts.new(Vector((p.x+x,p.y+y,z))) for x,y in ((-8,-8),(8,-8),(8,8),(-8,8))]
    deck=m.faces.new(quad[::-1] if flip else quad);deck.material_index=1
    for l in deck.loops:l[uv].uv=((l.vert.co.x-p.x)/17+.5,(l.vert.co.y-p.y)/17+.5)
    finish(m,snow)
    mesh=sf.remodel.snow(snow)[0]
    for f,g,u in zip(mesh['faces'][-2:],mesh['ground'][-2:],mesh['uv'][-2:]):
        a,b,d=[Vector(mesh['points'][i]) for i in f]
        assert g and (b-a).cross(d-a).y>0,(flip,f)        # game Y grows downward, as on original snow
        for i,(x,y) in zip(f,zip(u[::2],u[1::2])):
            q=mesh['points'][i];assert abs(((q[0]/100-p.x)/17+.5)*256-x)<2 and abs(((-q[2]*-1/100-p.y)/17+.5)*256-y)<2
    sf.export(s)
    assert abs(heights(p.x,p.y,z+1,10)-z)<.3

# Fit everything to snow: lanes follow a raised patch, and pressing it twice changes nothing.
items,snow=load(10)
lane=items['lane0'];first=lane.matrix_world@lane.data.vertices[5].co
for v in snow.data.vertices:
    d=(snow.matrix_world@v.co-first).xy.length
    if d<20:v.co.z+=3
snow.data.update()
assert sf.remodel.fit(s)>0
raised=lane.matrix_world@lane.data.vertices[5].co
assert abs(raised.z-first.z-3)<.1,(raised,first)
assert sf.remodel.fit(s)==0
sf.export(s);assert not report()['problems'],report()

# Warnings: a stray object, and a lane over nothing.
bpy.ops.mesh.primitive_cube_add();cube=c.object
for v in lane.data.vertices[:]:
    if v.index in (5,6,7):v.co.x+=120
assert op(action='check')=={'FINISHED'}
text=' '.join(p['text'] for p in report()['problems']);print(text)
assert cube.name+' is not part' in text and 'crosses a gap' in text
for i in range(len(report()['problems'])):bpy.ops.sled.show(index=i)
bpy.data.objects.remove(cube)

# Draw the panel against a stand-in layout, since tests have no window.
class Layout:
    used=[]
    def __getattr__(self,name):
        if name in ('box','row','column'):return lambda **k:Layout()
        def call(*a,**k):
            self.used.append(k.get('text') or (a[0] if a and isinstance(a[0],str) else name))
            return type('Button',(),{})()
        return call
panel=type('Panel',(),{'layout':Layout()})()
sf.Panel.draw(panel,c)
for label in ('Check track','Write disc copy','Play in emulator','Fit everything to snow'):assert label in Layout.used,Layout.used

# Finding an emulator: a plain program, a Mac app or a file inside it, and a bad path.
import plistlib
apps=Path(folder.name)/'apps';inside=apps/'Other.app/Contents/MacOS';inside.mkdir(parents=True)
for f in (inside/'helper',inside/'real',apps/'emu'):f.write_bytes(b'')
(inside.parent/'Info.plist').write_bytes(plistlib.dumps({'CFBundleExecutable':'real'}))
assert sf.find_emulator(str(apps/'emu'))==apps/'emu'
for chosen in (str(apps/'Other.app')+'/',str(inside/'helper')):assert sf.find_emulator(chosen)==inside/'real',chosen
assert sf.find_emulator(str(apps/'gone')) is None and sf.find_emulator(str(apps/'Gone.app')) is None
# What gets started, with the real launch replaced.
started=[];real,sf.subprocess.Popen=sf.subprocess.Popen,lambda args,**k:started.append(args)
choice,sf.preferences=sf.preferences,lambda:type('P',(),{'emulator':str(apps/'emu')})()
try:
    cue=sf.play(s)
    duck=apps/'duckstation-qt';duck.write_bytes(b'')
    sf.preferences=lambda:type('P',(),{'emulator':str(duck)})()
    sf.play(s)
finally:sf.subprocess.Popen=real;sf.preferences=choice
assert started==[[str(apps/'emu'),str(cue)],[str(duck),'--',str(cue)]],started

# Somebody else's file is never replaced.
other=Path(folder.name)/'other.bin';other.write_bytes(b'mine')
s.output=str(other)
try:op(action='export')
except RuntimeError as e:assert 'already exists' in str(e),e
else:raise AssertionError('Replaced a foreign file')
assert other.read_bytes()==b'mine'
folder.cleanup()
print('SledForge remodel test passed')
