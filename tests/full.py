# SPDX-License-Identifier: GPL-3.0-or-later
import subprocess,sys,bpy,os,tempfile,hashlib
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
    op(action='draft')
    s.slot='1'
    op(action='generate')
    mesh=sf.tools.terrain(s.root).data
    assert abs(sf.tools.terrain(s.root).dimensions.x-262.44)<.01
    assert abs(sf.tools.terrain(s.root).dimensions.y-251.16)<.01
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
