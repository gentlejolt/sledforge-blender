# SPDX-License-Identifier: GPL-3.0-or-later
"""Models made elsewhere become landmarks. Set SLED_EMU to race past them too."""
import bpy,json,math,os,subprocess,sys,tempfile,zipfile
import numpy as np
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[1]
stage=tempfile.TemporaryDirectory()
zipfile.ZipFile(ROOT/'dist/SledForge-Blender.zip').extractall(stage.name)
sys.path[:0]=[stage.name,str(ROOT/'playtest')]
import sledforge as sf
sf.register()
c=bpy.context;s=c.scene.sf;op=bpy.ops.sled.workshop
for o in list(bpy.data.objects):bpy.data.objects.remove(o)
folder=tempfile.TemporaryDirectory(prefix='sledforge-')
def pick(*objects):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:o.select_set(True);c.view_layer.objects.active=o
def says(text,f,**k):
    try:f(**k)
    except RuntimeError as e:assert text in str(e) and 'Traceback' not in str(e),e
    else:raise AssertionError('Expected: '+text)
def mat(name,rgb=(.8,.8,.8),image=None):
    m=bpy.data.materials.new(name);m.use_nodes=True;b=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED');b.inputs['Base Color'].default_value=(*rgb,1)
    if image:
        t=m.node_tree.nodes.new('ShaderNodeTexImage');t.image=image;m.node_tree.links.new(t.outputs[0],b.inputs['Base Color'])
    return m
def picture(name,w,h,f):
    y,x=np.mgrid[0:h,0:w];a=np.ones((h,w,4),np.float32);f(a,x,y);i=bpy.data.images.new(name,w,h,alpha=True);i.pixels.foreach_set(a.ravel());i.update();i.pack();return i
def cube(at=(0,0,0),size=4,m=None):
    bpy.ops.mesh.primitive_cube_add(size=size,location=at);o=c.object
    if m:o.data.materials.append(m)
    return o
def adopt(*objects,at=None):
    c.scene.cursor.location=at or spot(0);pick(*objects);assert op(action='model')=={'FINISHED'};return c.object
def extra():return len([t for t in s.root.sf_tiles if not t.native])
def day(o):return np.array([v.color_srgb[:3] for v in o.data.color_attributes['SF Day'].data])

s.source=os.environ['STORM_BIN'];s.slot='1'
says('Import a course first',op,action='model')
op(action='load');s.output=folder.name+'/test.bin';line=sf.road.lane_line(s.root);snow=sf.tools.terrain(s.root)
def spot(q,d=5):
    p=Vector(line.spot(q,d));z=sf.remodel.Ground([v.co for v in snow.data.vertices],[tuple(f.vertices) for f in snow.data.polygons]).near(p);return Vector((p.x,p.y,z or p.z))
pick(snow);says('Select your own model first',op,action='model')

# A plain model needs no texture space. Its foot stands at the cursor and the original steps aside.
red=cube((50,60,70),4,mat('red',(.6,.02,.02)));red=adopt(red,at=spot(40));hidden=bpy.data.objects['Cube']
assert (red.matrix_world.translation-spot(40)).length<.01 and hidden.hide_get() and red['sf_key']=='piece' and extra()==0
low=min(v.co.z for v in red.data.vertices);assert abs(low)<.01 and len(red.data.polygons)==12
r,g,b=day(red).max(0);assert r>.6 and r>4*g and r>4*b,(r,g,b)
# Seen from outside, every face shows its back, which is the side the game draws.
assert all(p.normal.dot(p.center-Vector((0,0,2)))<0 for p in red.data.polygons)
bpy.data.objects.remove(hidden);red.sf_model.faces=200;assert len(red.data.polygons)==12
mesh,_,_=sf.remodel.snow(red);assert sum(mesh['ground'])==2
red.sf_model.ride=False;assert not any(sf.remodel.snow(red)[0]['ground']);red.sf_model.ride=True
red.sf_model.both=True;twice=sf.remodel.snow(red)[0];assert len(twice['faces'])==24 and all(len(v)==24 for k,v in twice.items() if k not in ('points','day','night'));red.sf_model.both=False
# A mirrored copy still shows its outside.
def outward(o):
    m=sf.remodel.snow(o)[0];P=[sf.xyz(p) for p in m['points']];mid=sum(P,Vector())/len(P)
    return all((P[b]-P[a]).cross(P[c]-P[a]).dot((P[a]+P[b]+P[c])/3-mid)<0 for a,b,c in m['faces'])
assert outward(red);red.scale.x=-1;c.view_layer.update();assert outward(red) and sum(sf.remodel.snow(red)[0]['ground'])==2;red.scale.x=1

# A solid model is in the way where it stands, and racers must not have to pass through it.
red.sf_model.solid=True;snowy=sf.remodel.whole(s.root)[0];stand=sf.remodel.solid(s.root,snowy)
assert list(stand)==[red] and stand[red] and all(abs(p.x-red.location.x)<2.1 and abs(p.y-red.location.y)<2.1 for p in stand[red]) and not any(sf.remodel.snow(red)[0]['ground'])
def about(word):op(action='check');return [p['text'] for p in json.loads(s.root['sf_report'])['problems'] if word in p['text']]
home=red.location.copy();red.location=spot(40,0);assert about('Racers run into');red.location.z+=5;c.view_layer.update();assert not sf.remodel.solid(s.root,snowy)[red],'Sleds fit below it';red.location=spot(40,12);c.view_layer.update();assert not about('Racers run into');red.location=home
# The ground map of the written disc has a bump there.
code='''import {openAsBlob} from 'node:fs';import {Disc} from '%s/disc.js';import {loadCourse} from '%s/course.js'
const d=await new Disc(await openAsBlob(process.argv[1])).open(),t=(await loadCourse(d,await d.program(),1,false)).terrain,[x,y,z]=process.argv.slice(2).map(Number)
console.log(t.sample(x,y,z).height)'''%((ROOT/'tests/storm-js',)*2)
def ground(p):return -float(subprocess.run(['node','--input-type=module','-e',code,'--',s.output,*[str(round(100*q)) for q in (p.x,-p.z-3,p.y)]],capture_output=True,text=True,check=True).stdout)/100
for solid in (False,True):
    red.sf_model.ride=False;red.sf_model.solid=solid;assert op(action='export')=={'FINISHED'};z=ground(red.location)
    if solid:assert z-flat>2.5,(flat,z)
    flat=z
red.sf_model.ride=True
red.sf_model.solid=False

# A fine model is thinned out, and its detail can go back up.
bpy.ops.mesh.primitive_monkey_add(size=500);head=c.object;head.modifiers.new('fine','SUBSURF').levels=3
head=adopt(head,at=spot(80));assert 200<len(head.data.polygons)<=300 and abs(max(head.dimensions)-8)<.5,(len(head.data.polygons),head.dimensions)
head.sf_model.faces=60;assert 20<len(head.data.polygons)<=60
head.sf_model.faces=900;assert 600<len(head.data.polygons)<=900
head.sf_model.faces=300

# Pictures: the part in use becomes a texture, repeats are laid out, and a box of paints becomes plain colors.
def stripes(a,x,y):a[...,:3]=np.where((x//8%2)[...,None],(.9,.8,.1),(.1,.1,.5))
wall=cube(m=mat('stripes',image=picture('stripes',64,64,stripes)))
for l in wall.data.uv_layers[0].data:l.uv=l.uv*3-Vector((5,7))
wall=adopt(wall,at=spot(120,-6));assert extra()==1 and wall.sf_model.note.endswith('1 picture')
t=next(t for t in s.root.sf_tiles if not t.native);a=np.array(t.image.pixels[:]).reshape(-1,4)
assert any(np.abs(a[:,:3]-q).max(1).min()<.02 for q in [(.9,.8,.1)]) and any(np.abs(a[:,:3]-q).max(1).min()<.02 for q in [(.1,.1,.5)]),a[:4]
assert all(0<=x<=1 for l in wall.data.uv_layers[0].data for x in l.uv)
wall.sf_model.faces=100;wall.sf_model.pictures=0;assert wall.sf_model.note.endswith('1 left out') and t.key not in sf.tools.used(s.root)
wall.sf_model.pictures=2;assert extra()==1 and t.key in sf.tools.used(s.root)
def paints(a,x,y):a[...,:3]=np.where((x<32)[...,None],(.1,.7,.2),(.7,.1,.6))
box=cube(m=mat('paints',image=picture('paints',64,64,paints)))
for i,l in enumerate(box.data.uv_layers[0].data):l.uv=(.25 if i<12 else .75,.5)
box=adopt(box,at=spot(160));assert extra()==1 and len({tuple(q>.5) for q in (day(box)/day(box).max(1)[:,None]).round(2)})>=2

# Text, and a model in several parts under an empty parent.
bpy.ops.object.text_add();text=c.object;text.data.body='HI';text.data.extrude=.1;text.scale=(5,5,5);c.view_layer.update();text=adopt(text,at=spot(200,-5));assert len(text.data.polygons)>10
parent=bpy.data.objects.new('group',None);c.scene.collection.objects.link(parent);parts=[cube((i*5,0,0),3) for i in range(3)]
for p in parts:p.parent=parent
group=adopt(parent,at=spot(240));assert len(group.data.polygons)==36
copy=red.copy();copy.location=spot(280);red.users_collection[0].objects.link(copy);copy.sf_model.faces=50;assert copy.data!=red.data
line_only=bpy.data.meshes.new('edge');line_only.from_pydata([(0,0,0),(1,0,0)],[(0,1)],[]);o=bpy.data.objects.new('edge',line_only);c.scene.collection.objects.link(o);pick(o);says('no faces',op,action='model');bpy.data.objects.remove(o)
pick(red);says('model of your own',bpy.ops.sled.road,action='lift')

# The whole track compiles cleanly, also after saving and opening it again.
assert op(action='check')=={'FINISHED'};report=json.loads(s.root['sf_report']);assert not report['problems'],report
path=folder.name+'/models.blend';bpy.ops.wm.save_as_mainfile(filepath=path);bpy.ops.wm.open_mainfile(filepath=path)
c=bpy.context;s=c.scene.sf;head=next(o for o in s.root.all_objects if o.get('sf_key')=='piece' and o.sf_model.mesh and len(o.sf_model.mesh.polygons)>9000)
head.sf_model.faces=200;assert len(head.data.polygons)<=200
assert op(action='export')=={'FINISHED'}
if os.environ.get('SLED_EMU'):
    import playtest
    shots=os.environ.get('SHOTS')
    for wait in (0,20,30):
        r=playtest.race(Path(s.output).with_suffix('.cue'),1,wait=wait,shots=shots and shots+'/models.png',every=2)
        if r['ok']:break
    print('RACE',r.get('seconds'),r['problems'],flush=True);assert r['ok'],r

# A road built later keeps the models.
where={o.name:o.matrix_world.translation.copy() for o in s.root.all_objects if o.get('sf_key')=='piece'}
assert bpy.ops.sled.road(action='begin')==bpy.ops.sled.road(action='lay')=={'FINISHED'}
assert all((bpy.data.objects[k].matrix_world.translation-v).length<1e-4 for k,v in where.items())
stage.cleanup();folder.cleanup()
print('Model tests passed')
