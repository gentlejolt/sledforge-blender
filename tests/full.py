# SPDX-License-Identifier: GPL-3.0-or-later
import subprocess,sys,bpy,os,tempfile,hashlib,json,math
from pathlib import Path
import zipfile
stage=tempfile.TemporaryDirectory()
zipfile.ZipFile(Path(__file__).resolve().parents[1]/'dist/SledForge-Blender.zip').extractall(stage.name)
sys.path.insert(0,stage.name)
import sledforge as sf
sf.register()
c=bpy.context
s=c.scene.sf
s.source=os.environ['STORM_BIN']
op=bpy.ops.sled.workshop
with tempfile.TemporaryDirectory() as folder:
    def save(check=False):
        s.output=folder+'/test.bin'
        print(sf.export(s),flush=True)
        b=Path(s.output)
        h=hashlib.sha256(b.read_bytes()).hexdigest()
        if check:subprocess.run(['node',str(Path(__file__).with_name('verify.mjs')),s.source,s.output,s.slot],check=True)
        b.unlink()
        b.with_suffix('.cue').unlink()
        return h
    s.slot='5'
    op(action='load')
    assert save().startswith('59f89f75')
    items={o['sf_key']:o for o in s.root.all_objects}
    snow=items['Snowfield']
    s.tile=next(i for i,t in enumerate(s.root.sf_tiles) if t.name=='IW01')
    for f in snow.data.polygons:f.select=False
    snow.data.polygons[0].select=True
    c.tool_settings.mesh_select_mode=(False,False,True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.sled.paint(action='tile')
    bpy.ops.sled.paint(action='uv')
    bpy.ops.object.mode_set(mode='OBJECT')
    assert snow.data.materials[snow.data.polygons[0].material_index]['sf_texture']=='IW01'
    items['lane0'].data.vertices[1].co.x+=.12
    items['world5.nor'].location.z+=.08
    items['zone0'].location.y+=.2
    items['wild0'].location.x+=.2
    items['Snowfield'].data.vertices[0].co.z+=.24
    next(o for o in items.values() if '.psx' in o.name).location.x+=.14
    save(True)
    # New route from scratch starts a road through the chosen course unless Loop builder is picked.
    assert s.scratch=='road'
    s.slot='2'
    assert op(action='draft')=={'FINISHED'} and sf.road.track(s.root) and c.object==sf.road.track(s.root)
    s.scratch='loop'
    op(action='draft')
    s.slot='1'
    draft=s.root;loop=next(o for o in draft.objects if o.get('sf_key')=='layout');arrow=sf.start_arrow(draft)
    # The race starts at the loop point nearest the Start arrow, either way round.
    seven=loop.matrix_world@loop.data.vertices[7].co
    arrow.location=seven+sf.Vector((2,1,0))
    def rider():
        o=next(o for o in s.root.all_objects if o.get('sf_key')=='start0');return o.matrix_world.translation,o.matrix_world.to_euler().z
    assert op(action='generate')=={'FINISHED'};at,one=rider()
    assert (at-seven).xy.length<6,(at,seven);assert (arrow.location-seven).length<.01
    # A loop drawn flat gives a flat trail, whatever the banks do.
    snow=sf.tools.terrain(s.root);M=snow.matrix_world
    for i in (2,4,10,12):
        p=loop.matrix_world@loop.data.vertices[i].co
        near=[(M@v.co).z for v in snow.data.vertices if ((M@v.co)-p).xy.length<5]
        assert near and max(abs(z-p.z) for z in near)<.09,(i,p.z,near)
    s.root=draft;assert op(action='turn')=={'FINISHED'};op(action='generate');at,two=rider()
    assert (at-seven).xy.length<6 and abs(abs((one-two+math.pi)%math.tau-math.pi)-math.pi)<.3,(one,two)
    s.root=draft;arrow.location=loop.matrix_world@loop.data.vertices[0].co;arrow.rotation_euler.z=0
    # The blue frame shows the room a loop may use. It follows the trail width, and a loop that fills it builds.
    frame=next(o for o in draft.objects if o.get('sf_key')=='looparea');size=lambda:max(v.co.x for v in frame.data.vertices);wide=size()
    s.width=2000;assert size()<wide-2,(wide,size(),'sf_request' in draft);s.width=1340
    X,Y=(max(abs(v.co[j]) for v in frame.data.vertices)-1.5 for j in (0,1))
    old=[v.co.copy() for v in loop.data.vertices]
    kx,ky=(max(abs(v.co[j]) for v in loop.data.vertices) for j in (0,1))
    for v in loop.data.vertices:v.co.x*=.97*X/kx;v.co.y*=.97*Y/ky
    arrow.location=loop.matrix_world@loop.data.vertices[0].co
    assert op(action='generate')=={'FINISHED'}
    assert sf.tools.terrain(s.root).dimensions.x>300,sf.tools.terrain(s.root).dimensions
    assert json.loads(s.root['sf_request'])['layout']['snap']==4
    # Half texture steps also build, and are kept in the request.
    s.root=draft;s.snap='2';assert op(action='generate')=={'FINISHED'}
    assert json.loads(s.root['sf_request'])['layout']['snap']==2;s.snap='4'
    s.root=draft
    for v in loop.data.vertices:v.co.x*=1.15
    try:op(action='generate');raise AssertionError('built a loop bigger than the frame')
    except RuntimeError as e:assert 'blue frame' in str(e),e
    for v,co in zip(loop.data.vertices,old):v.co=co
    arrow.location=loop.matrix_world@loop.data.vertices[0].co
    # Too low: a plain message, no track.
    loop.data.vertices[5].co.z-=80
    try:op(action='generate');raise AssertionError('built a loop that goes too low')
    except RuntimeError as e:assert 'too low' in str(e),e
    # Lowered points make a valley.
    loop.data.vertices[5].co.z+=70;loop.data.vertices[6].co.z-=10
    op(action='generate')
    mesh=sf.tools.terrain(s.root).data
    lowest=min((sf.tools.terrain(s.root).matrix_world@v.co).z for v in mesh.vertices)
    assert lowest<-5,lowest
    assert 'heights' in json.loads(s.root['sf_request'])['layout']
    # The snow stops a little past the bank tops: less than the full 54 x 52 grid, and no loose points.
    assert len(mesh.polygons)<.8*54*52*2,len(mesh.polygons)
    assert sf.tools.terrain(s.root).dimensions.x<=262.45 and sf.tools.terrain(s.root).dimensions.y<=251.17
    used={i for f in mesh.polygons for i in f.vertices}
    assert len(used)==len(mesh.vertices),(len(used),len(mesh.vertices))
    paint=bpy.ops.sled.paint
    s.bank='5'
    paint(action='bank')
    s.tile=next(i for i,t in enumerate(s.root.sf_tiles) if t.source==5 and t.name=='IW01')
    for f in mesh.polygons:f.select=f.index==0
    paint(action='tile')
    img=bpy.data.images.new('Test red',width=16,height=16)
    img.pixels.foreach_set([1,0,0,1]*256)
    img.filepath_raw=folder+'/red.png'
    img.file_format='PNG'
    img.save()
    bpy.ops.sled.image(filepath=img.filepath_raw)
    for f in mesh.polygons:f.select=f.index==1
    paint(action='tile')
    paint(action='uv')
    mesh.uv_layers[0].data[3].uv=(.25,.5)
    for f in mesh.polygons:f.select=(f.center.x+49)**2+(f.center.y-22)**2<90
    s.grip='5'
    paint(action='surface')
    paint(action='litnight')
    paint(action='litday')
    paint(action='refresh')
    mesh.color_attributes['SF Day'].data[0].color_srgb=(1,0,0,1)
    mesh.color_attributes['SF Night'].data[0].color_srgb=(0,0,1,1)
    c.scene.cursor.location=(-49,3,3)
    for k in ('snow','rabbit','pit','ice','bear'):
        s.kind=k
        op(action='place')
    save(True)
    # Courses 10 and 11 have riders facing exactly 180 degrees, so always check them.
    original=hashlib.sha256(Path(s.source).read_bytes()).hexdigest()
    changed=[]
    for i in range(1,15) if os.environ.get('ALL_SLOTS') else (10,11):
        print('Course',i,flush=True)
        s.slot=str(i)
        op(action='load')
        if save()!=original:changed.append(i)
    assert not changed,f'Untouched courses changed on export: {changed}'
print('SledForge full test passed')
