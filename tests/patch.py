# SPDX-License-Identifier: GPL-3.0-or-later
"""One person saves a track patch, another applies it to their own disc. Set SLED_EMU to race the result."""
import bpy,filecmp,json,os,subprocess,sys,tempfile,types,zipfile
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[1]
stage=tempfile.TemporaryDirectory()
zipfile.ZipFile(ROOT/'dist/SledForge-Blender.zip').extractall(stage.name)
sys.path[:0]=[stage.name,str(ROOT/'playtest')]
import sledforge as sf
sf.register()
c=bpy.context;s=c.scene.sf;op=bpy.ops.sled.workshop;original=Path(os.environ['STORM_BIN']).resolve()
def says(text,f,**k):
    try:f(**k)
    except RuntimeError as e:assert text in str(e) and 'Traceback' not in str(e),e
    else:raise AssertionError('Expected: '+text)
class Layout:
    """Stands in for a panel, to see that it draws and which buttons it has."""
    def __init__(self,seen):self.seen=seen;self.enabled=True
    def __getattr__(self,kind):
        def f(*a,**k):
            if kind in ('operator','label'):self.seen.append(k.get('text'))
            return Layout(self.seen)
        return f
def panel():
    seen=[];sf.Panel.draw(types.SimpleNamespace(layout=Layout(seen)),bpy.context);return seen

with tempfile.TemporaryDirectory(prefix='sledforge-') as maker,tempfile.TemporaryDirectory(prefix='sledforge-') as player:
    maker,player=Path(maker).resolve(),Path(player).resolve()
    # The player keeps the disc elsewhere, under another name, and has imported no course.
    disc=player/'Track 1.bin';disc.symlink_to(original);real=sf.disc
    sf.disc=lambda path:(real(path),str(Path(bpy.path.abspath(path)).absolute()))[1]      # keep the link's own folder
    (player/'Game.cue').write_text('FILE "Track 1.bin" BINARY\n  TRACK 01 MODE2/2352\n    INDEX 01 00:00:00\nFILE "Music.bin" BINARY\n  TRACK 02 AUDIO\n    INDEX 01 00:00:00\n')
    def clean():
        for f in player.iterdir():
            if f.name not in ('Track 1.bin','Game.cue'):f.unlink()
    for o in list(bpy.data.objects):bpy.data.objects.remove(o)
    assert 'Apply track patch' in panel() and 'Save track patch' not in panel()
    says('Choose your Track 01 BIN first',bpy.ops.sled.apply,filepath='x.sledpatch')
    s.source=str(original);says('Import a course first',op,action='share');says('Choose a track patch',bpy.ops.sled.apply,filepath=str(maker/'gone.sledpatch'))
    junk=maker/'junk.sledpatch';junk.write_text('hello');s.source=str(disc);says('not a SledForge track patch',bpy.ops.sled.apply,filepath=str(junk));assert not s.shared

    def round_trip(slot,name,change):
        """Save, apply, and compare with the disc the maker would write."""
        s.source=str(original);s.slot=slot;assert op(action='load')=={'FINISHED'};s.output=str(maker/(name+'.bin'));change()
        assert op(action='share')=={'FINISHED'};patch=maker/(name+'.sledpatch');size=patch.stat().st_size;assert size<400_000,size
        assert not (maker/(name+'.bin')).exists()
        assert op(action='export')=={'FINISHED'}
        s.source=str(disc);assert bpy.ops.sled.apply(filepath=str(patch))=={'FINISHED'}
        made=player/(name+'.bin');assert Path(s.shared)==made.with_suffix('.cue') and filecmp.cmp(made,maker/(name+'.bin'),shallow=False)
        (maker/(name+'.bin')).unlink();assert 'Music.bin' in made.with_suffix('.cue').read_text() and 'Play '+name in panel() and s.hint.endswith(sf.courses[int(slot)-1])
        print('PATCH',name,size,'bytes',flush=True)
        return patch
    def snow():return sf.tools.terrain(s.root)
    def small():
        for v in sorted(snow().data.vertices,key=lambda v:(v.co-snow().data.vertices[900].co).length)[:6]:v.co.z+=.5
    s.source=str(original);s.slot='5';op(action='load');s.output=str(maker/'Same.bin');says('unchanged',op,action='share')
    patch=round_trip('5','Small Change',small);assert patch.stat().st_size<30_000

    # Names in use are left alone, and so are files that are not patches.
    assert bpy.ops.sled.apply(filepath=str(patch))=={'FINISHED'} and Path(s.shared).name=='Small Change 2.cue';clean()
    s.source=str(original);s.output=str(maker/'notes.bin');(maker/'notes.sledpatch').write_text('my notes');says('not a track patch',op,action='share')
    assert (maker/'notes.sledpatch').read_text()=='my notes'
    s.output=str(maker/'Small Change.bin');assert op(action='share')=={'FINISHED'}                          # its own patch may be replaced
    s.output=str(maker/'nowhere/x.bin');says('folder that exists',op,action='share')

    def everything():
        # A new road, a texture from another course, a picture of one's own, props, and an outside model.
        assert bpy.ops.sled.road(action='begin')==bpy.ops.sled.road(action='lay')=={'FINISHED'};line=sf.road.curve_line(sf.road.track(s.root))
        s.kind='igloo';c.scene.cursor.location=line.spot(60,3);assert op(action='place')=={'FINISHED'}
        s.bank='7';bpy.ops.sled.paint(action='bank');s.tile=next(i for i,t in enumerate(s.root.sf_tiles) if t.source==7 and t.name=='CL01')
        c.view_layer.objects.active=snow()
        for i,f in enumerate(snow().data.polygons):f.select=i<30
        assert bpy.ops.sled.paint(action='tile')=={'FINISHED'}
        bpy.ops.mesh.primitive_cube_add(size=4);c.scene.cursor.location=line.spot(90,9);assert op(action='model')=={'FINISHED'}
    patch=round_trip('2','Everything',everything)
    if os.environ.get('SLED_EMU'):
        import playtest
        for wait in (0,20,30):
            r=playtest.race(Path(s.shared),2,wait=wait)
            if r['ok']:break
        print('RACE',r.get('seconds'),r['problems'],flush=True);assert r['ok'],r
    subprocess.run(['node',str(ROOT/'tests/patch.mjs'),str(patch)],check=True);clean()

    # Tracks people already have must keep working.
    for example in sorted((ROOT/'examples').glob('*.sledpatch')):
        assert bpy.ops.sled.apply(filepath=str(example))=={'FINISHED'} and Path(s.shared).stem.startswith(example.stem),example.name
        clean()
    # A course made from a loop, in another place on the disc.
    s.slot='12';s.scratch='loop';assert op(action='draft')=={'FINISHED'} and op(action='generate')=={'FINISHED'}
    root=s.root;assert 'sf_request' in root
    s.output=str(maker/'Loop.bin');s.source=str(original)
    request=json.loads(root['sf_request']);request['source']=str(original);root['sf_request']=json.dumps(request)
    assert op(action='share')=={'FINISHED'};s.source=str(disc);assert bpy.ops.sled.apply(filepath=str(maker/'Loop.sledpatch'))=={'FINISHED'} and 'Super Snocross 4' in s.hint
stage.cleanup()
print('Track patch tests passed')
