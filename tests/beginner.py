# SPDX-License-Identifier: GPL-3.0-or-later
"""Mistakes and odd orders a newcomer will try. Every one needs a plain answer, and no build or road may suffer."""
import bpy,json,os,sys,tempfile,zipfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
stage=tempfile.TemporaryDirectory()
zipfile.ZipFile(ROOT/'dist/SledForge-Blender.zip').extractall(stage.name)
sys.path.insert(0,stage.name)
import sledforge as sf
sf.register()
s=bpy.context.scene.sf;op=bpy.ops.sled.workshop;road=bpy.ops.sled.road;paint=bpy.ops.sled.paint
original=Path(os.environ['STORM_BIN']).resolve()
for o in list(bpy.data.objects):bpy.data.objects.remove(o)
def says(text,f,**k):
    try:f(**k)
    except RuntimeError as e:assert text in str(e) and 'Traceback' not in str(e),e
    else:raise AssertionError('Expected: '+text)
def found():
    assert op(action='check')=={'FINISHED'}
    return [p['text'] for p in json.loads(s.root['sf_report'])['problems']]

with tempfile.TemporaryDirectory(prefix='sledforge-') as folder:
    folder=Path(folder).resolve()
    # Choosing the disc.
    says('Choose your Track 01 BIN first',op,action='load')
    s.source=str(folder/'gone.bin');says('Cannot find gone.bin',op,action='load')
    s.source=str(folder/'disc.cue');says('not the CUE',op,action='load')
    (folder/'wrong.bin').write_bytes(b'wrong');s.source=str(folder/'wrong.bin');says('original USA/Canada',op,action='load')
    for f,action in ((op,'check'),(op,'export'),(op,'fit'),(road,'begin'),(road,'lay'),(paint,'textures'),(paint,'tile')):says('Import a course first',f,action=action)
    says('Import a course first',bpy.ops.sled.image,filepath='gone.png')

    # Each track keeps its own output file, and no import takes the name of an existing one.
    s.source=str(original)
    s.slot='9';op(action='load');first=s.root;assert Path(s.output).parent==original.parent
    s.output=str(folder/'mine.bin')
    s.slot='10';op(action='load');second=s.root;assert Path(s.output)==folder/'Super Snocross 2 Custom.bin',s.output
    op(action='load');assert Path(s.output)==folder/'Super Snocross 2 Custom 2.bin',s.output
    s.root=first;assert Path(s.output)==folder/'mine.bin' and second.hide_viewport and not first.hide_viewport
    s.root=second;assert Path(s.output)==folder/'Super Snocross 2 Custom.bin' and first.hide_viewport and not second.hide_viewport
    says('Cannot read',bpy.ops.sled.image,filepath=str(folder/'gone.png'))

    # A project from another computer works with the disc chosen here.
    request=json.loads(s.root['sf_request']);request['source']='/elsewhere/Track 01.bin';s.root['sf_request']=json.dumps(request)
    assert not found()
    s.source='';says('Choose your Track 01 BIN first',op,action='check');s.source=str(original)

    # The music is found whatever the CUE is called, and its absence is mentioned.
    disc=folder/'Sled (Track 1).bin';disc.symlink_to(original);s.root=first
    s.source=str(disc);request=json.loads(s.root['sf_request']);request['source']=str(disc);s.root['sf_request']=json.dumps(request)
    for sheet in (None,'FILE "sled (track 1).BIN" BINARY\n  TRACK 01 MODE2/2352\n    INDEX 01 00:00:00\nFILE "Music.bin" BINARY\n  TRACK 02 AUDIO\n    INDEX 01 00:00:00\n'):
        if sheet:(folder/'My dump.cue').write_text(sheet)
        sf.export(s);cue=(folder/'mine.cue').read_text();notes=' '.join(json.loads(s.root['sf_report'])['notes'])
        assert '"mine.bin"' in cue and ('Music.bin' in cue)==bool(sheet) and ('No music' in notes)!=bool(sheet),(cue,notes)
    (folder/'mine.bin').unlink()

    # A gate moved while its group is hidden in the viewport is written where it now stands, not where
    # it was (a loop's finish line once went to the middle of the map and counted no laps).
    # Blender in --background updates hidden objects anyway, so this only guards the order of calls.
    gate=next(o for o in s.root.all_objects if o.get('sf_flag')==8);group=gate.users_collection[0]
    assert group.hide_viewport;gate.location.x+=3;want=gate.location.copy()
    assert op(action='check')=={'FINISHED'}
    assert (gate.matrix_world.translation-want).length<1e-4 and group.hide_viewport,(gate.matrix_world.translation,want)

    # Fit after Build road moves nothing much. Lost Peak keeps 38 wipeout boxes that must stay out of reach.
    s.source=str(original);s.slot='8';op(action='load')
    assert road(action='begin')==road(action='lay')=={'FINISHED'}
    place=lambda:{o['sf_key']:o.matrix_world.translation.copy() for o in s.root.all_objects if str(o.get('sf_key')).startswith(('zone','start'))}
    before=place();assert op(action='fit')=={'FINISHED'};bpy.context.view_layer.update();after=place()
    moved={k:(after[k]-before[k]).length for k in before if (after[k]-before[k]).length>.6};assert not moved,moved
    assert sum(p.z<-70 for p in after.values())>30 and sf.remodel.fit(s)==0
    assert not found()
stage.cleanup()
print('SledForge beginner test passed')
