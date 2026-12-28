# SPDX-License-Identifier: GPL-3.0-or-later
bl_info = {"name":"SledForge • PS1 Track Workshop","author":"SledForge contributors","description":"Make and remix tracks for Sled Storm on the PlayStation, from your own disc",
           "blender":(4,3,0),"version":(0,6,9),"category":"Import-Export","location":"3D View > Sidebar > SledForge"}
from . import tools,remodel,road,model,lanes
import bpy, json, subprocess, shutil, hashlib, math, os, plistlib, re, sys
from pathlib import Path
from mathutils import Vector
from bpy.props import StringProperty, EnumProperty, IntProperty, BoolProperty

courses=['Pine Valley','Kodiak Canyon','Hard Pack','Eagle Ridge','Glacial Grind',"Goat’s Bluff",'Perilous Pass','Lost Peak']+['Super Snocross '+str(i) for i in range(1,7)]
initial=[[-4900,-2180],[-4900,4300],[-9250,7400],[-7450,10000],[-1380,9300],[1800,4500],[7800,7800],[10300,2900],[7100,-3400],[8900,-8800],[2450,-9200],[220,-5550],[-3210,-8850],[-7600,-8800],[-9000,-5240],[-5100,-4950]]
animals={'bear':0,'ram':2,'wolf':3}
palette=dict(bear='Bear path',ram='Ram path',wolf='Wolf path',snow='Snowman',igloo='Igloo',rabbit='Rabbit crossing',danger='Danger sign',sign='Caution sign',barrel='Barrel',shard='Ice shard',pit='Wipeout box',ice='Ice grip',slush='Water / slush',powder='Powder grip',snowpack='Packed trail')
def options(d):return [(k,v,'') for k,v in d.items()]
def is_track(c):return 'sf_request' in c or 'sf_draft' in c
def switched(s,c):
    """Another track became active. Show only that one, and bring back its own output file."""
    if not s.root:return
    for other in bpy.data.collections:
        if is_track(other):other.hide_viewport=other!=s.root
    if s.root.get('sf_output'):s.output=s.root['sf_output']
def renamed(s,c):
    if s.root:s.root['sf_output']=s.output
class Settings(bpy.types.PropertyGroup):
    tile:IntProperty(default=0)
    bank:EnumProperty(name='Source',items=options({'0':'On this track',**{str(i+1):n for i,n in enumerate(courses)},'15':'My images'}))
    pair:BoolProperty(name='Match grip to texture',description='Assign texture also gives the faces the grip this texture has on the original courses: ice rides like ice, rock like rock. Turn off to change only the look',default=True)
    grip:EnumProperty(name='Grip',items=options({str(i):n for i,n in enumerate(tools.names)}))
    source:StringProperty(name='Track 01 BIN',description='Track 01 of your own original USA/Canada disc. It is only read, never changed',subtype='FILE_PATH')
    slot:EnumProperty(name='Course',items=options({str(i+1):v for i,v in enumerate(courses)}))
    output:StringProperty(name='New BIN',description='The disc copy to write. Each track remembers its own',subtype='FILE_PATH',update=renamed)
    shared:StringProperty(description='The last disc copy made from a track patch')
    hint:StringProperty()
    kind:EnumProperty(name='Place',items=options(palette))
    scratch:EnumProperty(name='Start from',items=[('road','Road builder','Lay a new road through the chosen course with the road builder. Bend its line and drop jumps, caves and other pieces on it'),
                                                  ('loop','Loop builder','Draw a loop, with hills if you like, and build a new course along it: the trail, banks on both sides and sky beyond')])
    style:EnumProperty(name='Banks',items=options(dict(glacier='Glacier',forest='Pine forest',rally='Snow rally',canyon='Canyon',plain='Plain')))
    width:IntProperty(name='Trail width',min=850,max=2100,default=1340,update=lambda self,ctx:width_changed(self,ctx))
    # The game loads at most 1500 different texture placements. Snapping the places of points cut along
    # the bank tops keeps big loops under that. Half leaves more room, Quarter fits the pictures closer.
    snap:EnumProperty(name='Texture steps',items=[('4','Quarter','Pictures fit the bank edges closely. Enough for loops that fill the frame'),('2','Half','Leaves more room for faces you paint by hand. The bank edges are a little rougher')],default='4')
    lane_rules:BoolProperty(name='Show lane rules',description='Color the AI lane points by what CPU riders may do there',default=True)
    swap:BoolProperty(name='Replace signs if full',description='When a course has no room for more objects, use the places of its own signs',default=False)
    bit:EnumProperty(name='Road piece',items=options(road.PIECES))
    stretch:bpy.props.FloatProperty(name='Length',description='How much of the course\'s own road Lift road section takes, from the 3D cursor onward',min=20,max=250,default=road.LENGTH)
    root:bpy.props.PointerProperty(type=bpy.types.Collection,poll=lambda self,v:is_track(v),update=switched)

def disc(path):
    """The original BIN, or a plain explanation of what is wrong with the choice."""
    if not path:raise ValueError('Choose your Track 01 BIN first')
    p=Path(bpy.path.abspath(path)).resolve()
    if p.suffix.lower()=='.cue':raise ValueError('Choose the Track 01 BIN file, not the CUE')
    if not p.is_file():raise ValueError('Cannot find '+(p.name or str(p))+'. Choose your Track 01 BIN again.')
    return str(p)

def ready(s):
    if not s.root or 'sf_request' not in s.root:raise ValueError('Import a course first')

def run(**data):
    # The disc may have moved since the import, or the project may come from another computer.
    # The engine checks the contents, so the BIN chosen in the panel is always as good.
    if not Path(data['source']).is_file():data['source']=disc(bpy.context.scene.sf.source)
    node=shutil.which('node') or next((p for p in ['/opt/homebrew/bin/node','/usr/local/bin/node'] if Path(p).is_file()),None)
    if not node:raise ValueError('Install Node.js 22 or newer, then restart Blender')
    result=subprocess.run([node,str(Path(__file__).with_name('engine.cjs'))],input=json.dumps(data),capture_output=True,encoding="utf-8",
                          creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))      # no console flashing up on Windows
    if result.returncode:
        # Node prints its own lines around the message, so look for the error itself.
        lines=[l for l in result.stderr.splitlines() if l.strip()] or ['The SledForge engine stopped without a message']
        message=next((l for l in lines if l.startswith('Error: ')),lines[0])
        raise ValueError(message.removeprefix('Error: '))
    return result.stdout.strip()

def xyz(p):return Vector((p[0],p[2],-p[1]))*.01
def game(p):return [round(p.x*100),round(-p.z*100),round(p.y*100)]
def topology(mesh):
    return hashlib.sha256(repr(([tuple(e.vertices) for e in mesh.edges],[tuple(f.vertices) for f in mesh.polygons])).encode()).hexdigest()

def material(key,img,image=None):
    m=bpy.data.materials.new('SF '+key)
    m.use_nodes=True
    tree=m.node_tree
    tex=tree.nodes.new('ShaderNodeTexImage')
    tex.location=(-480,280)
    tex.interpolation='Closest'
    if image is None:image=tools.make_image(key,img)
    tex.image=image
    bsdf=tree.nodes.get('Principled BSDF')
    for channel in ('Color','Alpha'):
        tree.links.new(tex.outputs[channel],bsdf.inputs['Base Color' if channel=='Color' else channel])
    attr=tree.nodes.new('ShaderNodeVertexColor')
    attr.name='SF Lighting'
    attr.layer_name='SF Day'
    attr.location=(-480,-40)
    mix=tree.nodes.new('ShaderNodeMixRGB')
    mix.blend_type='MULTIPLY'
    mix.location=(-220,240)
    # Missing attributes have zero alpha on models without terrain lighting.
    tree.links.new(attr.outputs['Alpha'],mix.inputs[0])
    tree.links.new(tex.outputs['Color'],mix.inputs[1])
    tree.links.new(attr.outputs['Color'],mix.inputs[2])
    tree.links.new(mix.outputs[0],bsdf.inputs['Base Color'])
    return m

def collection(name,parent):
    group=bpy.data.collections.new(name)
    parent.children.link(group)
    return group

def build(group,item,images,mats):
    key=item['key']
    pts=list(map(xyz,item['points']))
    faces=item.get('faces',[])
    mesh=None
    origin=sum(pts,Vector())/len(pts)
    if 'flag' not in item and 'yaw' not in item:
        mesh=bpy.data.meshes.new(item['label'])
        if key in ('Snowfield','layout'):origin=Vector()
        edges=[] if faces else [(i,i+1) for i in range(len(pts)-1)]
        if item.get('loop'):edges.append((len(pts)-1,0))
        mesh.from_pydata([v-origin for v in pts],edges,faces)
        mesh.update()
        if faces:
            layer=mesh.uv_layers.new()
            mesh.materials.append(mats[''])
            indices={}
            for i,(name,*uv) in enumerate(item['uv']):
                if name in images:
                    if name not in mats:mats[name]=material(name,images[name])
                    if name not in indices:
                        indices[name]=len(mesh.materials)
                        mesh.materials.append(mats[name])
                    mesh.polygons[i].material_index=indices[name]
                for j in range(3):layer.data[3*i+j].uv=uv[j*2:j*2+2]
        else:
            attr=mesh.attributes.new('route_order','INT','POINT')
            for i,x in enumerate(attr.data):x.value=i
            if 'flags' in item:lanes.tag(mesh,item['flags'])
    o=bpy.data.objects.new(item['label'],mesh)
    group.objects.link(o)
    o.location=origin
    o['sf_key']=key
    if mesh and key!='layout':o['sf_topology']=topology(mesh)
    if not faces:o.show_in_front=True
    if 'flag' in item:
        o.empty_display_type='CUBE'
        o.empty_display_size=1
        o.scale=[abs(x)/2 for x in pts[1]-pts[0]]
        o['sf_flag']=item['flag']
        o.id_properties_ui('sf_flag').update(min=0,max=255)
        o['sf_order']=[1 if a<=b else -1 for a,b in zip(*item['points'])]
        o.lock_rotation=(True,)*3
    if 'yaw' in item:
        o.empty_display_type='ARROWS'
        o.empty_display_size=2
        o.rotation_euler.z=-item['yaw']*math.tau/4096
        o.show_name=True
    return o

def read(o):
    if o.modifiers or (o.data and o.data.shape_keys):raise ValueError('Remove modifiers and shape keys on '+o.name)
    if o.type=='MESH':
        if o.get('sf_topology') and topology(o.data)!=o['sf_topology']:raise ValueError('Restore topology on '+o.name)
        out=dict(points=[game(o.matrix_world@v.co) for v in o.data.vertices])
        if lanes.is_lane(o):
            flags=lanes.in_order(o,range(len(o.data.vertices)))
            if flags is not None:out['flags']=flags
        return out
    if 'sf_flag' in o:
        if any(abs(a)>.0001 for a in o.matrix_world.to_euler()):raise ValueError('Keep triggers axis aligned')
        a,b=[game(o.matrix_world@Vector((t,t,t))) for t in (-1,1)]
        for j,s in enumerate(o['sf_order']):
            if (a[j]-b[j])*s>0:a[j],b[j]=b[j],a[j]
        return dict(points=[a,b],flag=o['sf_flag'])
    return dict(points=[game(o.matrix_world.translation)],yaw=-round(o.matrix_world.to_euler().z*4096/math.tau))

def layout_points(o,marker=None):
    pts=read(o)['points']
    links=[[] for _ in pts]
    for e in o.data.edges:
        a,b=e.vertices
        links[a].append(b);links[b].append(a)
    if len(pts)<4 or any(len(q)!=2 for q in links):raise ValueError('Make one closed loop with at least four vertices')
    if marker:
        # The loop point nearest the Start arrow, then the neighbor the arrow points to.
        at=game(marker.matrix_world.translation);way=marker.matrix_world.col[1]
        first=min(range(len(pts)),key=lambda i:(pts[i][0]-at[0])**2+(pts[i][2]-at[2])**2)
        idx=[first,max(links[first],key=lambda j:(pts[j][0]-pts[first][0])*way.x+(pts[j][2]-pts[first][2])*way.y)]
    else:idx=[0,max(links[0],key=lambda j:pts[j][2])]      # loops drawn before the Start arrow
    while len(idx)<len(pts):
        j=next(x for x in links[idx[-1]] if x!=idx[-2])
        if j in idx:raise ValueError('Use one continuous loop')
        idx.append(j)
    # Heights count from the start point, in game units, so lifting the whole loop changes nothing.
    return [[pts[i][0],pts[i][2]] for i in idx],[pts[i][1]-pts[idx[0]][1] for i in idx],idx[0]

def start_marker(root,at):
    """An orange arrow with START beside it, lying on the loop. The race starts at the loop point
    nearest to it and goes the way it points (its local Y)."""
    mat=bpy.data.materials.get('SledForge start') or bpy.data.materials.new('SledForge start')
    mat.diffuse_color=(1,.55,.05,1)
    me=bpy.data.meshes.new('Start')
    me.from_pydata([(-2.5,-14,0),(2.5,-14,0),(2.5,0,0),(7,0,0),(0,12,0),(-7,0,0),(-2.5,0,0)],[],[(0,1,2,6),(5,6,2,3,4)])
    me.materials.append(mat)
    a=bpy.data.objects.new('Start',me);root.objects.link(a)
    a['sf_key']='loopstart';a.location=at;a.lock_rotation=(True,True,False);a.lock_scale=(True,)*3;a.show_in_front=True
    # The word follows the arrow but does not turn with it, so it always reads the right way up in top view.
    k=bpy.data.curves.new('START','FONT');k.body='START';k.size=10;k.align_x='CENTER';k.extrude=.1;k.materials.append(mat)
    t=bpy.data.objects.new('START',k);root.objects.link(t);t.location=(0,16,1);t.show_in_front=True;t.hide_select=True
    follow=t.constraints.new('COPY_LOCATION');follow.target=a;follow.use_offset=True
    return a

# The most ground a loop may cover, in 512-unit cells (AREA in compiler/model.cjs). The frame leaves room
# for the snow a loop makes beyond its line: half the trail, the banks, and rounding.
LOOP_AREA=(73,63)

def area_frame(root,width):
    """A blue frame around the room a loop may use for the given trail width. It cannot be selected."""
    o=next((o for o in root.objects if o.get('sf_key')=='looparea'),None)
    if not o:
        mat=bpy.data.materials.get('SledForge area') or bpy.data.materials.new('SledForge area')
        mat.diffuse_color=(.1,.45,1,1)
        o=bpy.data.objects.new('Loop area',bpy.data.meshes.new('Loop area'));root.objects.link(o)
        o.data.materials.append(mat);o['sf_key']='looparea';o.hide_select=True;o.show_in_front=True;o.location.z=3.12
    margin=width/2+1190+300
    X,Y=(((n-1)*512/2-margin)/100 for n in LOOP_AREA)
    t=1.5
    pts=[(x,y,0) for x,y in ((-X-t,-Y-t),(X+t,-Y-t),(X+t,Y+t),(-X-t,Y+t),(-X,-Y),(X,-Y),(X,Y),(-X,Y))]
    o.data.clear_geometry();o.data.from_pydata(pts,[],[(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]);o.data.update()
    return o

def width_changed(self,ctx):
    if self.root and self.root.get('sf_draft') and 'sf_request' not in self.root:area_frame(self.root,self.width)

def start_arrow(root):return next((o for o in root.objects if o.get('sf_key')=='loopstart'),None)

def load(ctx,draft=False):
    s=ctx.scene.sf
    source=disc(s.source)
    slot=int(s.slot)
    layout=None
    if draft:
        # trim leaves out the snow far from the trail. Older loop tracks lack it and keep their full grid, so their edits still fit.
        loop=next(o for o in s.root.objects if o.get('sf_key')=='layout');marker=start_arrow(s.root)
        nodes,heights,first=layout_points(loop,marker)
        if marker:marker.location=loop.matrix_world@loop.data.vertices[first].co      # show where the race really starts
        layout=dict(nodes=nodes,width=s.width,style=s.style,bankSkin=dict(plain='',canyon='BC01',rally='IC06').get(s.style,'IA05'),trim=True,snap=int(s.snap))
        if any(heights):layout['heights']=heights
        # The track sits where the loop was drawn: the start's height below the template's start.
        y=round(-(loop.matrix_world@loop.data.vertices[first].co).z*100)
        if marker and y!=-312:layout['level']=y+312
    req=dict(source=source,id=slot,layout=layout)
    data=json.loads(run(**req))
    root=collection('SledForge • '+courses[slot-1],ctx.scene.collection)
    root['sf_request']=json.dumps(req)
    groups={k:collection(k,root) for k in ('Terrain','Props','Scenery','Starts','AI','Wildlife','Triggers','Segments')}
    mats={'':bpy.data.materials.new('Snow')}
    for item in data['items']:
        key=item['key']
        layer=next((v for prefix,v in [('lane','AI'),('wild','Wildlife'),('start','Starts'),('zone','Triggers'),('link','Segments'),('Snowfield','Terrain'),('world','Terrain')] if key.startswith(prefix)), 'Props' if 'ref' in item else 'Scenery')
        o=build(groups[layer],item,data['images'],mats)
        if key=='Snowfield':
            terrain=o
            tools.init(o,item)
            remodel.tag(o.data,item)
    root['sf_budget']=data['budget']
    # Each import is a track of its own and must not write over the build of another one.
    home=Path(bpy.path.abspath(s.output)).parent if s.output else Path(source).parent
    name=re.sub(r'[^\w ]','',courses[slot-1])+' Custom'
    taken={c.get('sf_output') for c in bpy.data.collections}
    files=(home/(name+(f' {n}' if n>1 else '')+'.bin') for n in range(1,1000))
    if s.root and not s.root.get('sf_output'):s.root['sf_output']=s.output      # tracks from before 0.4.2
    root['sf_output']=str(next(f for f in files if not f.exists() and str(f) not in taken))
    tools.thumbnail(root,0,data['images'],mats)
    s.bank='0'
    s.tile=0
    for k in ['Segments','Triggers','Scenery']:groups[k].hide_viewport=True
    activate(ctx,root,terrain)

def activate(ctx,root,o):
    s=ctx.scene.sf
    s.root=root
    ctx.view_layer.update()
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    ctx.view_layer.objects.active=o
    if ctx.area and ctx.area.type=='VIEW_3D':
        region=next(r for r in ctx.area.regions if r.type=='WINDOW')
        with ctx.temp_override(region=region):
            bpy.ops.view3d.view_selected(use_all_regions=False)
        ctx.space_data.shading.color_type='TEXTURE'

def export(s,preview=False,check=False,share=None):
    """Write a disc copy. With preview or check, only compile it and return the engine's answer.
    With share, write a track patch to that path instead."""
    tools.refresh(s.root)
    out=Path(bpy.path.abspath(s.output)).resolve()
    if not (preview or check) and (out.suffix.lower()!='.bin' or '"' in out.name):raise ValueError('Choose a filename ending in .bin')
    edits,objects,zones,surfaces,paths,keyed={},[],[],[],[],{}
    for o in s.root.all_objects:
        key=o.get('sf_key')
        if not key or key in road.KEYS:continue
        if key in keyed and key not in palette and key not in animals:raise ValueError('Duplicate original entity '+key)
        keyed[key]=o
    mesh,faces=remodel.request(s.root,keyed);blocked=mesh.pop('blocked') if mesh else []
    for o in s.root.all_objects:
        key=o.get('sf_key')
        if not key or key in road.KEYS or (mesh and key=='Snowfield'):continue
        if key=='pit':zones.append(read(o)['points'])
        elif key in animals:paths.append([animals[key],read(o)['points']])
        elif key in palette:
            x,y,z=game(o.matrix_world.translation)
            materials={'ice':5,'slush':4,'powder':1,'snowpack':0}
            if key in materials:
                surfaces.append([x,z,round(100*o.empty_display_size*abs(o.matrix_world.to_scale().x)),0,materials[key]])
                continue
            objects.append(dict(kind=key,x=x,z=z,angle=math.degrees(o.matrix_world.to_euler().z)))
        elif mesh and 'lanes' in mesh and key.startswith('lane'):edits[key]=dict(points=mesh['lanes'][int(key[4:])])
        else:edits[key]=read(o)
    result=run(**json.loads(s.root['sf_request']),output=str(out),preview=preview,check=check,report=not preview,replace=True,share=share,title=out.stem,
               mesh=mesh,paint=tools.payload(s.root,bool(mesh)),objects=objects,zones=zones,surfaces=surfaces,paths=paths,edits=edits,swap=s.swap)
    if preview:
        codes=json.loads(result)
        if not mesh:return codes
        # The engine answers per triangle. Report each Blender face once.
        tops,count=faces;whole=[-1]*count
        for i,code in zip(tops,codes):whole[i]=max(whole[i],code)
        return whole
    result=json.loads(result)
    notes=[result['note']] if result['note'] else []
    s.root['sf_report']=json.dumps(dict(problems=result['problems']+blocked+strays(s),notes=notes))
    return result if check or share else result['path']

def strays(s):
    """Visible meshes that look like part of the track but will not be written."""
    found=[]
    tracks=[c for c in bpy.data.collections if is_track(c)]
    tagged={o for c in tracks for o in c.all_objects if o.get('sf_key')}
    for o in bpy.context.scene.objects:
        if o.type=='MESH' and o not in tagged and o.visible_get():
            found.append(dict(text=o.name+' is not part of the track and will not be exported',object=o.name))
    return found

def preferences():
    addon=bpy.context.preferences.addons.get(__package__)
    return addon.preferences if addon else None

def find_emulator(chosen=''):
    """The program to start: the user's choice, else an installed DuckStation, else None."""
    if chosen:
        path=Path(bpy.path.abspath(chosen))
        # A Mac app is a folder, so the file browser may hand back something inside it.
        path=next((p for p in (path,*path.parents) if p.suffix=='.app'),path)
        if path.suffix!='.app':return path if path.is_file() else None
        found=[path]
    elif sys.platform=='darwin':found=[p/'DuckStation.app' for p in (Path.home()/'Applications',Path('/Applications'))]
    elif sys.platform=='win32':
        roots=[os.environ.get('LOCALAPPDATA','')+'/Programs',os.environ.get('LOCALAPPDATA',''),os.environ.get('ProgramFiles','')]
        return next((p for r in roots if r and Path(r).is_absolute() for p in sorted((Path(r)/'DuckStation').glob('duckstation-qt*.exe'))),None)
    else:
        name=shutil.which('duckstation-qt')
        return Path(name) if name else None
    for app in found:
        try:program=app/'Contents/MacOS'/plistlib.loads((app/'Contents/Info.plist').read_bytes())['CFBundleExecutable']
        except (OSError,KeyError,ValueError):continue
        if program.is_file():return program
    return None

def play(s,output=None):
    cue=Path(bpy.path.abspath(output or s.output)).with_suffix('.cue')
    if not cue.is_file():raise ValueError('Write a disc copy first')
    prefs=preferences()
    program=find_emulator(prefs.emulator if prefs else '')
    if not program:raise ValueError('No emulator found. Choose yours under Emulator.')
    # DuckStation takes -- before the disc. Other emulators may not know it.
    extra=['--'] if 'duckstation' in program.name.lower() else []
    subprocess.Popen([str(program),*extra,str(cue)],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,start_new_session=True)
    return cue

def share(s):
    """Save the track as a patch beside its disc copy."""
    path=Path(bpy.path.abspath(s.output)).with_suffix('.sledpatch')
    if not path.parent.is_dir():raise ValueError('Choose a folder that exists under New BIN. The patch is saved there.')
    return path,export(s,share=str(path))

def apply(s,patch):
    """Make a disc copy from someone's patch, beside the original disc."""
    source=disc(s.source)
    if not Path(patch).is_file():raise ValueError('Choose a track patch. Its name ends in .sledpatch')
    made=json.loads(run(source=source,apply=str(patch),output=str(Path(source).parent)))
    s.shared=made['path'];s.hint='In the game, choose '+courses[made['course']-1]
    return made

def place_prop(c,s):
    kind=s.kind
    cached=next((obj for obj in s.root.objects if obj.get('sf_preview')==kind and obj.type=='MESH'),None)
    if cached:
        o=bpy.data.objects.new(palette[kind],cached.data.copy())
        s.root.objects.link(o)
    else:
        donor=5 if kind in ('igloo','shard') else 1
        source=json.loads(s.root['sf_request'])['source']
        data=json.loads(run(source=source,id=donor,prop=kind))
        item=data['item']
        item.update(key=kind,label=palette[kind])
        o=build(s.root,item,data['images'],{'':bpy.data.materials.new('Prop base')})
        # Match the writer's bounding box center and lowest point.
        lo,hi=Vector(o.bound_box[0]),Vector(o.bound_box[6])
        offset=(lo+hi)*.5
        offset.z=lo.z
        for v in o.data.vertices:v.co-=offset
        o.data.update()
    o['sf_key']=kind
    o['sf_preview']=kind
    o.location=c.scene.cursor.location
    # Signs are flat and read backwards from behind, so turn everything toward oncoming riders.
    try:
        lane=road.lane_line(s.root)
        o.rotation_euler.z=lane.heading(lane.find(o.location)[0])+(math.pi/2 if kind=='igloo' else -math.pi/2)
    except ValueError:pass      # a lane that is being reshaped has no direction yet
    o.lock_scale=(True,)*3
    o.lock_rotation=(True,True,False)
    return o

HELP=dict(
    load='Read the chosen course from your disc into a new track',
    draft='Start a new track the way chosen below: a road through the chosen course, or a loop drawn in top view',
    generate='Build a new course along the loop. Building again starts another track',
    turn='Turn the Start arrow around, so the race goes round the loop the other way',
    place='Put the chosen object at the 3D cursor. Shift + right-click moves the cursor',
    model='Turn the selected models of your own into landmarks: simpler, lit for day and night, and standing at the 3D cursor',
    fit='Move lanes, starts, triggers, wildlife and original props back to their height above the snow. Safe to repeat',
    check='Build the track in memory and list anything that would ride badly. Writes no file',
    export='Write a playable copy of your disc with this track on it. Your original is never changed',
    share='Save this track as a small file that others can apply to their own disc. It does not include the original disc',
    playshared='Open the track made from the last patch in your emulator',
    play='Open the latest disc copy of this track in your emulator')
class Workshop(bpy.types.Operator):
    bl_idname='sled.workshop'
    bl_label='SledForge'
    bl_options={'UNDO'}
    action:StringProperty()
    @classmethod
    def poll(cls,c):return c.mode=='OBJECT'
    @classmethod
    def description(cls,c,p):return HELP.get(p.action,'')
    def execute(self,c):
        s=c.scene.sf
        try:
            if self.action not in ('load','draft','generate','playshared','turn'):ready(s)
            if self.action=='draft' and s.scratch=='road':
                load(c)
                o=road.begin(c,s)
                bpy.ops.object.select_all(action='DESELECT');o.select_set(True);c.view_layer.objects.active=o
                self.report({'INFO'},'Bend the Road line, add pieces, then press Build road')
            elif self.action=='draft':
                root=collection('SledForge • Draw route',c.scene.collection)
                root['sf_draft']=True
                o=build(root,dict(key='layout',label='Loop • edit in top view',points=[[x,-312,z] for x,z in initial],loop=True),{}, {})
                o.show_wire=True
                start_marker(root,o.matrix_world@o.data.vertices[0].co)
                area_frame(root,s.width)
                activate(c,root,o)
            elif self.action=='turn':
                a=start_arrow(s.root) if s.root else None
                if not a:raise ValueError('Press New route from scratch with Loop builder first')
                a.rotation_euler.z+=math.pi
                bpy.ops.object.select_all(action='DESELECT');a.select_set(True);c.view_layer.objects.active=a
            elif self.action=='place':
                p=game(c.scene.cursor.location)
                if s.kind in animals:
                    pts=[[p[0]+dx,p[1]-64,p[2]] for dx in ([-600,-200,200,600] if s.kind=='bear' else [-600,600])]
                    o=build(s.root,dict(key=s.kind,label=palette[s.kind],points=pts),{}, {})
                elif s.kind in ('snow','barrel','sign','danger','igloo','shard'):
                    o=place_prop(c,s)
                elif s.kind=='pit':
                    o=build(s.root,dict(key='pit',label='Wipeout',points=[[v+t*r for v,r in zip(p,[500,200,400])] for t in [-1,1]],flag=2),{}, {})
                else:
                    o=bpy.data.objects.new(palette[s.kind],None)
                    s.root.objects.link(o)
                    o['sf_key']=s.kind
                    o.location=c.scene.cursor.location
                    o.empty_display_type='ARROWS'
                    o.empty_display_size=2
                    if s.kind in ('ice','slush','powder','snowpack'):
                        o.empty_display_type='CIRCLE'
                        o.rotation_euler.x=math.pi/2
                        o.empty_display_size=6
                        o.show_in_front=True
                    o.show_name=True
                bpy.ops.object.select_all(action='DESELECT')
                o.select_set(True)
                c.view_layer.objects.active=o
            elif self.action=='model':
                o,note=model.add(c,s)
                bpy.ops.object.select_all(action='DESELECT')
                o.select_set(True)
                c.view_layer.objects.active=o
                self.report({'INFO'},note)
            elif self.action=='export':
                path=export(s)
                problems=json.loads(s.root['sf_report'])['problems']
                self.report({'WARNING'} if problems else {'INFO'},'Wrote '+Path(path).with_suffix('.bin').name+(f'. {len(problems)} things to look at, see Track check' if problems else ' and verified it'))
            elif self.action=='check':
                export(s,check=True)
                problems=json.loads(s.root['sf_report'])['problems']
                self.report({'WARNING'} if problems else {'INFO'},f'{len(problems)} things to look at' if problems else 'No problems found')
            elif self.action=='fit':self.report({'INFO'},f'Moved {remodel.fit(s)} points and objects onto the snow')
            elif self.action=='share':
                path,made=share(s)
                problems=json.loads(s.root['sf_report'])['problems']
                self.report({'WARNING'} if problems else {'INFO'},f"Saved {path.name}, {max(1,round(made['size']/1024))} KB, in the folder {path.parent.name}"+(f'. {len(problems)} things to look at, see Track check' if problems else ''))
            elif self.action=='playshared':self.report({'INFO'},'Opening '+play(s,s.shared).name)
            elif self.action=='play':self.report({'INFO'},'Opening '+play(s).name)
            else:load(c,self.action=='generate')
        except Exception as e:
            self.report({'ERROR'},str(e))
            return {'CANCELLED'}
        return {'FINISHED'}

class ApplyPatch(bpy.types.Operator):
    """Turn a track patch from someone else into a playable copy of your own disc. Your original is never changed"""
    bl_idname='sled.apply'
    bl_label='Apply track patch'
    filepath:StringProperty(subtype='FILE_PATH')
    filter_glob:StringProperty(default='*.sledpatch',options={'HIDDEN'})
    def invoke(self,c,event):
        try:disc(c.scene.sf.source)
        except ValueError as e:
            self.report({'ERROR'},str(e))
            return {'CANCELLED'}
        c.window_manager.fileselect_add(self)
        return {'RUNNING_MODAL'}
    def execute(self,c):
        s=c.scene.sf
        try:made=apply(s,bpy.path.abspath(self.filepath))
        except Exception as e:
            self.report({'ERROR'},str(e))
            return {'CANCELLED'}
        self.report({'INFO'},'Made '+Path(made['path']).with_suffix('.bin').name+'. '+s.hint+('' if made['music'] else '. No music: the original CUE is not beside your Track 01 BIN'))
        return {'FINISHED'}

class Show(bpy.types.Operator):
    """Jump to this spot"""
    bl_idname='sled.show'
    bl_label='Show problem'
    index:IntProperty()
    def execute(self,c):
        p=json.loads(c.scene.sf.root['sf_report'])['problems'][self.index]
        o=bpy.data.objects.get(p.get('object',''))
        at=o.matrix_world.translation.copy() if o else xyz(p['at'])
        c.scene.cursor.location=at
        if o and c.mode=='OBJECT':
            bpy.ops.object.select_all(action='DESELECT')
            o.select_set(True);c.view_layer.objects.active=o
        if c.area and c.area.type=='VIEW_3D':
            view=c.space_data.region_3d
            view.view_location=at;view.view_distance=40
        return {'FINISHED'}

class Preferences(bpy.types.AddonPreferences):
    # Kept with Blender, not the .blend, so it applies to every track and is not shared with one.
    bl_idname=__package__
    emulator:StringProperty(name='Emulator',description='The program that opens finished discs. Leave empty to use DuckStation if it is installed',subtype='FILE_PATH')
    def draw(self,c):self.layout.prop(self,'emulator')

class Panel(bpy.types.Panel):
    bl_idname='SF_PT_workshop'
    bl_label='SledForge'
    bl_space_type='VIEW_3D'
    bl_region_type='UI'
    bl_category='SledForge'
    def draw(self,c):
        s=c.scene.sf
        box=self.layout.box()
        def button(action,title):box.operator('sled.workshop',text=title).action=action
        box.prop(s,'source')
        box.prop(s,'slot')
        button('load','Import disc course')
        button('draft','New route from scratch')
        box.row(align=True).prop(s,'scratch',expand=True)
        if c.mode!='OBJECT':box.label(text='Tab to finish editing')
        prefs=preferences()
        emulator=bool(find_emulator(prefs.emulator if prefs else ''))
        def chooser(box):
            if prefs:box.prop(prefs,'emulator')
            if not emulator:box.label(text='Choose your emulator to play from here',icon='INFO')
        shared=self.layout.box()
        shared.label(text='Tracks from other people')
        shared.operator('sled.apply',text='Apply track patch')
        if s.shared:
            row=shared.row()
            row.enabled=emulator and Path(bpy.path.abspath(s.shared)).is_file()
            row.operator('sled.workshop',text='Play '+Path(s.shared).stem).action='playshared'
            shared.label(text=s.hint,icon='INFO')
            if not s.root:chooser(shared)
        if not s.root:
            box.prop(s,'root',text='Active')
            return
        box=self.layout.box()
        box.prop(s,'root',text='Active')
        box.label(text=s.root.name)
        if 'sf_request' not in s.root:
            box.label(text='Tab, then G moves points in top view.')
            box.label(text='Keep the loop inside the blue frame.')
            box.label(text='G Z raises or lowers them for hills.')
            box.label(text='Move the Start arrow to any point.')
            if start_arrow(s.root):button('turn','Ride the other way')
            box.prop(s,'style')
            box.prop(s,'width')
            box.label(text='Texture steps (game limit 1500):')
            box.row(align=True).prop(s,'snap',expand=True)
            box.label(text='Half leaves room for painting.')
            button('generate','Build track from loop')
            return
        for group in s.root.children:box.prop(group,'hide_viewport',text=group.name,toggle=True,invert_checkbox=True)
        if c.object and 'sf_flag' in c.object and c.object.get('sf_key')!='pit':box.prop(c.object,'["sf_flag"]',text='Trigger flags')
        lanes.panel(self.layout,s,c)
        road.panel(self.layout,s,c)
        model.panel(self.layout,s,c)
        tools.controls(self.layout,s,c)
        box=self.layout.box()
        box.prop(s,'kind')
        button('place','Add at 3D cursor')
        box.prop(s,'swap')
        button('fit','Fit everything to snow')
        box=self.layout.box()
        button('check','Check track')
        found=json.loads(s.root.get('sf_report','{}'))
        for note in found.get('notes',[]):box.label(text=note,icon='INFO')
        for i,p in enumerate(found.get('problems',[])[:8]):
            box.operator('sled.show',text=p['text'],icon='ERROR',emboss=False).index=i
        if len(found.get('problems',[]))>8:box.label(text=f"and {len(found['problems'])-8} more")
        box.prop(s,'output')
        button('export','Write disc copy')
        row=box.row()
        row.enabled=emulator and bool(s.output) and Path(bpy.path.abspath(s.output)).with_suffix('.cue').is_file()
        row.operator('sled.workshop',text='Play in emulator').action='play'
        chooser(box)
        button('share','Save track patch')

classes=(*road.classes,lanes.LaneRule,model.Model,tools.Tile,tools.SF_UL_tiles,tools.ImportImage,tools.Paint,Settings,Workshop,ApplyPatch,Show,Preferences,Panel)
def register():
    for cls in classes:bpy.utils.register_class(cls)
    road.register()
    lanes.register()
    bpy.types.Object.sf_model=bpy.props.PointerProperty(type=model.Model)
    bpy.types.Collection.sf_tiles=bpy.props.CollectionProperty(type=tools.Tile)
    bpy.types.Scene.sf=bpy.props.PointerProperty(type=Settings)
def unregister():
    lanes.unregister()
    road.unregister()
    del bpy.types.Object.sf_model
    del bpy.types.Collection.sf_tiles
    del bpy.types.Scene.sf
    for cls in reversed(classes):bpy.utils.unregister_class(cls)
