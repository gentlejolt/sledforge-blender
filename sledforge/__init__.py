# SPDX-License-Identifier: GPL-3.0-or-later
bl_info = {"name":"SledForge • PS1 Track Workshop","blender":(4,3,0),"version":(0,2,1),"category":"Import-Export","location":"3D View > Sidebar > SledForge"}
from . import tools
import bpy, json, subprocess, shutil, base64, hashlib, math
from pathlib import Path
from mathutils import Vector
from bpy.props import StringProperty, EnumProperty, IntProperty, BoolProperty

courses=['Pine Valley','Kodiak Canyon','Hard Pack','Eagle Ridge','Glacial Grind',"Goat’s Bluff",'Perilous Pass','Lost Peak']+['Super Snocross '+str(i) for i in range(1,7)]
initial=[[-4900,-2180],[-4900,4300],[-9250,7400],[-7450,10000],[-1380,9300],[1800,4500],[7800,7800],[10300,2900],[7100,-3400],[8900,-8800],[2450,-9200],[220,-5550],[-3210,-8850],[-7600,-8800],[-9000,-5240],[-5100,-4950]]
animals={'bear':0,'ram':2,'wolf':3}
palette=dict(bear='Bear path',ram='Ram path',wolf='Wolf path',snow='Snowman',igloo='Igloo',rabbit='Rabbit crossing',danger='Danger sign',sign='Caution sign',barrel='Barrel',shard='Ice shard',pit='Wipeout box',ice='Ice grip',slush='Water / slush',powder='Powder grip',snowpack='Packed trail')
def options(d):return [(k,v,'') for k,v in d.items()]
class Settings(bpy.types.PropertyGroup):
    tile:IntProperty(default=0)
    bank:EnumProperty(name='Source',items=options({'0':'On this track',**{str(i+1):n for i,n in enumerate(courses)},'15':'My images'}))
    grip:EnumProperty(name='Grip',items=options({str(i):n for i,n in enumerate(tools.names)}))
    source:StringProperty(name='Track 01 BIN',subtype='FILE_PATH')
    slot:EnumProperty(name='Course',items=options({str(i+1):v for i,v in enumerate(courses)}))
    output:StringProperty(name='New BIN',subtype='FILE_PATH')
    kind:EnumProperty(name='Place',items=options(palette))
    style:EnumProperty(name='Banks',items=options(dict(glacier='Glacier',forest='Pine forest',rally='Snow rally',canyon='Canyon',plain='Plain')))
    width:IntProperty(name='Trail width',min=850,max=2100,default=1340)
    swap:BoolProperty(name='Replace signs if full',default=False)
    root:bpy.props.PointerProperty(type=bpy.types.Collection,poll=lambda self,v:'sf_request' in v or v.get('sf_draft',False)==True)

def run(**data):
    node=shutil.which('node') or next((p for p in ['/opt/homebrew/bin/node','/usr/local/bin/node'] if Path(p).is_file()),None)
    if not node:raise ValueError('Install Node.js 22+ to run the SledForge writer')
    result=subprocess.run([node,str(Path(__file__).with_name('engine.cjs'))],input=json.dumps(data),capture_output=True,encoding="utf-8")
    if result.returncode:raise ValueError(result.stderr.splitlines()[0])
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
        return dict(points=[game(o.matrix_world@v.co) for v in o.data.vertices])
    if 'sf_flag' in o:
        if any(abs(a)>.0001 for a in o.matrix_world.to_euler()):raise ValueError('Keep triggers axis aligned')
        a,b=[game(o.matrix_world@Vector((t,t,t))) for t in (-1,1)]
        for j,s in enumerate(o['sf_order']):
            if (a[j]-b[j])*s>0:a[j],b[j]=b[j],a[j]
        return dict(points=[a,b],flag=o['sf_flag'])
    return dict(points=[game(o.matrix_world.translation)],yaw=-round(o.matrix_world.to_euler().z*4096/math.tau))

def layout_points(o):
    pts=read(o)['points']
    links=[[] for _ in pts]
    for e in o.data.edges:
        a,b=e.vertices
        links[a].append(b);links[b].append(a)
    if len(pts)<4 or any(len(q)!=2 for q in links):raise ValueError('Make one closed loop with at least four vertices')
    idx=[0,max(links[0],key=lambda j:pts[j][2])]
    while len(idx)<len(pts):
        j=next(x for x in links[idx[-1]] if x!=idx[-2])
        if j in idx:raise ValueError('Use one continuous loop')
        idx.append(j)
    return [[pts[i][0],pts[i][2]] for i in idx]

def load(ctx,draft=False):
    s=ctx.scene.sf
    source=str(Path(bpy.path.abspath(s.source)).resolve())
    slot=int(s.slot)
    layout=None
    if draft:
        layout=dict(nodes=layout_points(next(o for o in s.root.objects if o.get('sf_key')=='layout')),width=s.width,style=s.style,bankSkin=dict(plain='',canyon='BC01',rally='IC06').get(s.style,'IA05'))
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
    root['sf_budget']=data['budget']
    tools.thumbnail(root,0,data['images'],mats)
    s.bank='0'
    s.tile=0
    for k in ['Segments','Triggers','Scenery']:groups[k].hide_viewport=True
    activate(ctx,root,terrain)

def activate(ctx,root,o):
    s=ctx.scene.sf
    if s.root:s.root.hide_viewport=True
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

def export(s,preview=False):
    bpy.context.view_layer.update()
    out=Path(bpy.path.abspath(s.output)).resolve()
    if not preview and (out.suffix.lower()!='.bin' or '"' in out.name):raise ValueError('Choose a new .bin filename')
    edits,objects,zones,surfaces,paths={},[],[],[],[]
    for o in s.root.all_objects:
        key=o.get('sf_key')
        if not key:continue
        if key=='pit':zones.append(read(o)['points'])
        elif key in animals:paths.append([animals[key],read(o)['points']])
        elif key in palette:
            x,y,z=game(o.matrix_world.translation)
            materials={'ice':5,'slush':4,'powder':1,'snowpack':0}
            if key in materials:
                surfaces.append([x,z,round(100*o.empty_display_size*abs(o.matrix_world.to_scale().x)),0,materials[key]])
                continue
            objects.append(dict(kind=key,x=x,z=z,angle=math.degrees(o.matrix_world.to_euler().z)))
        else:
            if key in edits:raise ValueError('Duplicate original entity '+key)
            edits[key]=read(o)
    return run(**json.loads(s.root['sf_request']),output=str(out),preview=preview,paint=tools.payload(s.root),objects=objects,zones=zones,surfaces=surfaces,paths=paths,edits=edits,swap=s.swap)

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
    o.lock_scale=(True,)*3
    o.lock_rotation=(True,True,False)
    return o

class Workshop(bpy.types.Operator):
    bl_idname='sled.workshop'
    bl_label='SledForge'
    bl_options={'UNDO'}
    action:StringProperty()
    @classmethod
    def poll(cls,c):return c.mode=='OBJECT'
    def execute(self,c):
        s=c.scene.sf
        try:
            if self.action=='draft':
                root=collection('SledForge • Draw route',c.scene.collection)
                root['sf_draft']=True
                o=build(root,dict(key='layout',label='Loop • edit in top view',points=[[x,-312,z] for x,z in initial],loop=True),{}, {})
                o.show_wire=True
                activate(c,root,o)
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
            elif self.action=='export':self.report({'INFO'},'Verified '+export(s))
            else:load(c,self.action=='generate')
        except Exception as e:
            self.report({'ERROR'},str(e))
            return {'CANCELLED'}
        return {'FINISHED'}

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
        if c.mode!='OBJECT':box.label(text='Tab to finish editing')
        if not s.root:
            box.prop(s,'root',text='Active')
            return
        box=self.layout.box()
        box.prop(s,'root',text='Active')
        box.label(text=s.root.name)
        if 'sf_request' not in s.root:
            box.label(text='Edit loop in XY. Keep first point.')
            box.prop(s,'style')
            box.prop(s,'width')
            button('generate','Build track from loop')
            return
        for group in s.root.children:box.prop(group,'hide_viewport',text=group.name,toggle=True,invert_checkbox=True)
        if c.object and 'sf_flag' in c.object and c.object.get('sf_key')!='pit':box.prop(c.object,'["sf_flag"]',text='Trigger flags')
        tools.controls(self.layout,s,c)
        box=self.layout.box()
        box.prop(s,'kind')
        button('place','Add at 3D cursor')
        box.prop(s,'swap')
        box.prop(s,'output')
        button('export','Write and verify disc copy')

classes=(tools.Tile,tools.SF_UL_tiles,tools.ImportImage,tools.Paint,Settings,Workshop,Panel)
def register():
    for cls in classes:bpy.utils.register_class(cls)
    bpy.types.Collection.sf_tiles=bpy.props.CollectionProperty(type=tools.Tile)
    bpy.types.Scene.sf=bpy.props.PointerProperty(type=Settings)
def unregister():
    del bpy.types.Collection.sf_tiles
    del bpy.types.Scene.sf
    for cls in reversed(classes):bpy.utils.unregister_class(cls)
