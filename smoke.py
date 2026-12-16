# SPDX-License-Identifier: GPL-3.0-or-later
import sys,bpy,os,tempfile,filecmp
from pathlib import Path
import zipfile
stage=tempfile.TemporaryDirectory()
zipfile.ZipFile(Path(__file__).resolve().parent/'dist/SledForge-Blender.zip').extractall(stage.name)
sys.path.insert(0,stage.name)
import sledforge as sf
sf.register()
c=bpy.context
s=c.scene.sf
s.source=os.environ['STORM_BIN']
op=bpy.ops.sled.workshop
with tempfile.TemporaryDirectory() as folder:
    s.slot='5'
    op(action='load')
    for edited in (False,True):
        if edited:
            lane=next(o for o in s.root.all_objects if o.get('sf_key')=='lane0')
            lane.data.vertices[1].co.x+=.12
        target=Path(folder)/'test.bin'
        s.output=str(target)
        sf.export(s)
        assert target.stat().st_size==Path(s.source).stat().st_size
        assert filecmp.cmp(s.source,target,shallow=False)!=edited
        target.unlink()
        target.with_suffix('.cue').unlink(missing_ok=True)
print('SledForge smoke test passed')
