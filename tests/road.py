# SPDX-License-Identifier: GPL-3.0-or-later
"""Build a new road with every piece on it, export it and read it back.
SLOTS picks the courses, for example SLOTS=1,5,9. Set SLED_EMU to race the results too."""
import bpy,json,os,sys,tempfile,zipfile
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
PIECES=[(.12,'jump',{}),(.2,'rollers',{}),(.3,'split',{}),(.42,'cave',{}),(.55,'table',{}),(.65,'pinch',{}),(.72,'arch',{}),(.82,'jump',dict(gap=6)),(.9,'banks',dict(style='ledge'))]
ALL=dict(slots=range(1,15)) if os.environ.get('ALL_SLOTS') else dict(slots=[int(q) for q in os.environ.get('SLOTS','5,2,9').split(',')])
failed=[]
for slot in ALL['slots']:
    for o in list(bpy.data.objects):bpy.data.objects.remove(o)
    s.slot=str(slot);op(action='load');s.output=folder.name+'/test.bin'
    assert build(action='begin')=={'FINISHED'}
    curve=road.track(s.root);line=road.curve_line(curve);start=line.find(next(o for o in road.tagged(s.root,'bit')).location)[0]
    # A chasm needs a straight. Take the straightest stretch between two other pieces.
    def bend(q):return max(abs(float(line.at('k',start+q*line.total+d))) for d in range(-30,16))
    chasm=min((q/200 for q in range(10,190) if all(abs(q/200-p[0])*line.total>35+20*(p[1]=='cave') for p in PIECES if not p[2].get('gap'))),key=bend)
    for at,kind,extra in PIECES:
        if extra.get('gap'):at=chasm
        cursor.location=line.spot(start+at*line.total);s.bit=kind;assert build(action='add')=={'FINISHED'}
        for k,v in extra.items():setattr(bpy.context.object.sf_bit,k,v)
    # A shortcut on the stretch that bends most, where one saves time.
    spots=[start+q*line.total for q in np.arange(.02,.98,.02)]
    def saved(q):a,b=line.spot(q),line.spot(q+90);return 90-np.hypot(*(a-b)[:2])
    for q in sorted(spots,key=saved,reverse=True):
        cursor.location=line.spot(q);s.bit='path';assert build(action='add')=={'FINISHED'};way=bpy.context.object
        try:ok=build(action='lay')=={'FINISHED'} and 'shortcut' not in s.root['sf_road'].lower()
        except RuntimeError:ok=False
        # An end on top of another piece, such as the ice of a split, starts with a step of its own.
        trail=ok and road.curve_line(way,False);ends=[line.find(Vector(trail.spot(d)))[0] for d in (0,trail.total)] if ok else []
        for o in road.tagged(s.root,'bit'):
            b=line.find(o.location)[0];ok=ok and all(abs((e-b+line.total/2)%line.total-line.total/2)>o.sf_bit.length/2+o.sf_bit.gap+6 for e in ends)
        if ok:break
        bpy.data.objects.remove(way)
    else:raise AssertionError((slot,'no place for a shortcut'))
    snow=sf.tools.terrain(s.root);flag=snow.data.attributes[sf.remodel.GROUND].data
    ride=sf.remodel.Ground([v.co for v in snow.data.vertices],[tuple(p.vertices) for p,g in zip(snow.data.polygons,flag) if g.value==1]);trail=road.curve_line(way,False);last=None
    for d in np.arange(0,trail.total,.5):
        # Rideable all the way, through both walls of the road, without a step.
        z=ride.near(Vector(trail.spot(d)));assert z is not None and (last is None or abs(z-last)<1),(slot,d,last,z);last=z
    # Pictures on the walls stand upright and are not mirrored, as on the original courses.
    V,F,tex,uv,_=road.arrays(snow.data);sets=road.theme(slot,set(tex));up=right=total=0
    for f in np.flatnonzero(np.isin(tex,[t for k in ('wall','upper','foot','mid','tips') for t in sets[k] if t!='SN01'])):
        p,q=V[F[f]],uv[f];A=np.array([q[1]-q[0],q[2]-q[0]]);see=-np.cross(p[1]-p[0],p[2]-p[0]);size=np.linalg.norm(see)
        if abs(np.linalg.det(A))<1e-4 or abs(see[2])>.8*size:continue
        J=np.linalg.solve(A,np.array([p[1]-p[0],p[2]-p[0]]));total+=size;up-=size*np.sign(J[1][2]);right+=size*np.sign(J[0]@np.cross((0,0,1),see))
    assert not total or min(up,right)>.8*total,(slot,up/total,right/total)
    assert build(action='lay')=={'FINISHED'}
    line=road.curve_line(curve)
    # Wide props of the course stand on snow, such as the top of a wall, or out of sight under the map. Never inside a wall.
    snow=sf.tools.terrain(s.root);M=snow.matrix_world;every=sf.remodel.Ground([M@v.co for v in snow.data.vertices],[tuple(p.vertices) for p in snow.data.polygons])
    for o in s.root.all_objects:
        if o.type!='MESH' or not o.get('sf_key','').endswith('.psx') or not len(o.data.vertices) or max(o.dimensions[:2])<3:continue
        P=[o.matrix_world@v.co for v in o.data.vertices];foot=Vector(((min(p.x for p in P)+max(p.x for p in P))/2,(min(p.y for p in P)+max(p.y for p in P))/2,min(p.z for p in P)))
        if abs(line.find(foot,0)[1])<6:continue      # across the road, as some barriers are
        z=every.near(foot+Vector((0,0,1)));assert foot.z<-60 or (z is not None and abs(z-foot.z)<2),(slot,o.name,foot,z)
    # Snow shaped or painted by hand is noticed, a fresh build and the grip preview are not.
    me=sf.tools.terrain(s.root).data;assert not road.shaped(s.root)
    v=me.vertices[0];z=v.co.z;v.co.z=z+1;assert road.shaped(s.root);v.co.z=z;assert not road.shaped(s.root)
    g=me.attributes['SF Surface'].data[0];k=g.value;g.value=k+1;assert road.shaped(s.root);g.value=k;assert not road.shaped(s.root)
    sf.tools.grip(me,[3]*len(me.polygons));assert not road.shaped(s.root)
    me.vertices[0].co.z+=1
    snow=sf.tools.terrain(s.root);faces=len(snow.data.polygons)
    # Width and height follow the curve.
    line=road.curve_line(curve);q=start+.5*line.total
    ground=sf.remodel.Ground([v.co for v in snow.data.vertices],[tuple(p.vertices) for p in snow.data.polygons])
    for d in (-3,0,3):
        p=Vector(line.spot(q,d));assert abs(ground.near(p)-p.z)<1.2,(slot,d,ground.near(p),p.z)
    # No lane point may lie in a chasm, where a crashed rider would be put back again and again.
    gap=next(o for o in road.tagged(s.root,'bit') if o.sf_bit.gap);g=line.find(gap.location)[0]
    for o in road.tagged(s.root,'lane0'):
        for v in o.data.vertices:
            away=(line.find(o.matrix_world@v.co)[0]-g+line.total/2)%line.total-line.total/2;assert not -4<away<gap.sf_bit.gap,(slot,away)
    # The ice of a split ends where it should, at both ends. It is the only rock in the middle of the road.
    b=next(o for o in road.tagged(s.root,'bit') if o.sf_bit.kind=='split');g=line.find(b.location)[0]
    plain={'SN01',*road.theme(slot,{m['sf_texture'] for m in snow.data.materials if m and m.get('sf_texture')})['trail']}
    for p in snow.data.polygons:
        if snow.data.materials[p.material_index].get('sf_texture') in plain:continue
        for v in p.vertices:
            q,d=line.find(snow.data.vertices[v].co);u=(q-g+line.total/2)%line.total-line.total/2
            assert abs(d)>1 or not b.sf_bit.length/2+1<abs(u)<b.sf_bit.length/2+9,(slot,u,d)
    # A landmark from the old snow joins the export. Building again keeps everything in place.
    old=road.tagged(s.root,'oldsnow')[0];old.hide_set(False);bpy.ops.object.select_all(action='DESELECT');bpy.context.view_layer.objects.active=old;old.select_set(True)
    old.data.polygons.foreach_set('select',[i<40 for i in range(len(old.data.polygons))]);assert build(action='lift')=={'FINISHED'}
    mark=bpy.context.object;assert len(mark.data.polygons)==40;low=line.s[line.z.argmin()];mark.location=line.spot(low,0,6)
    # The library holds the course's set pieces and stays out of the export until one is placed.
    whole=len(sf.remodel.whole(s.root)[0]['faces']);assert build(action='collect')=={'FINISHED'};lib=road.tagged(s.root,'asset')
    assert lib and len(sf.remodel.whole(s.root)[0]['faces'])==whole and all(len(o.data.polygons)>=8 for o in lib),(slot,len(lib))
    assert build(action='collect')=={'FINISHED'} and len(road.tagged(s.root,'asset'))==len(lib)
    lib=road.tagged(s.root,'asset');bpy.context.view_layer.objects.active=lib[0];cursor.location=line.spot(low+40)
    assert build(action='place')=={'FINISHED'};copy=bpy.context.object
    assert copy['sf_key']=='piece' and len(copy.data.polygons)==len(lib[0].data.polygons) and abs(copy.location.z-line.spot(low+40)[2])<3,(slot,copy.location)
    bpy.data.objects.remove(copy)
    place=lambda:{o['sf_key']:o.matrix_world.translation.copy() for o in s.root.all_objects if o.get('sf_key') and o.type=='MESH' and o['sf_key'].endswith('.psx')}
    a=place();assert build(action='lay')=={'FINISHED'};b=place()
    assert len(sf.tools.terrain(s.root).data.polygons)==faces and all((a[k]-b[k]).length<.6 for k in a),[(k,(a[k]-b[k]).length) for k in a if (a[k]-b[k]).length>.6][:5]
    assert len(sf.remodel.whole(s.root)[0]['faces'])<=faces+40
    assert not road.shaped(s.root)
    Path(s.output).unlink(missing_ok=True);Path(s.output).with_suffix('.cue').unlink(missing_ok=True)
    try:sf.export(s)
    except Exception as e:
        print('ROAD',slot,faces,'faces, not written:',str(e).splitlines()[-1],flush=True);failed.append(slot);continue
    if os.environ.get('SHOTS'):bpy.ops.wm.save_as_mainfile(filepath=f"{os.environ['SHOTS']}/road{slot}.blend",copy=True)
    report=json.loads(s.root['sf_report'])
    print('ROAD',slot,faces,'faces',round(line.total),'long',[p['text'] for p in report['problems']],flush=True)
    if any('Too much' not in p['text'] for p in report['problems']):failed.append(slot)
    if os.environ.get('SLED_EMU') and slot<=11:
        import playtest
        shots=os.environ.get('SHOTS')
        for wait in (0,20,30):
            r=playtest.race(Path(s.output).with_suffix('.cue'),slot,wait=wait,shots=shots and f'{shots}/road{slot}.png')
            if r['ok']:break
        print('RACE',slot,r.get('seconds'),r['problems'],flush=True)
        if not r['ok']:failed.append(slot)
folder.cleanup();stage.cleanup()
assert not failed,failed
print('Road tests passed')
