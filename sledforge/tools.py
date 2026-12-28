# SPDX-License-Identifier: GPL-3.0-or-later
"""Native Blender editing controls for exported terrain attributes."""
import bpy, base64, json, re
from bpy.props import StringProperty,PointerProperty,IntProperty
# In the order of the game's own terrain.txt.
names=['Packed snow','Powder','Deep powder / mud','Grass','Water / slush','Ice','Wood','Rock']
colors=[(.85,.91,1),(.57,.4,.87),(1,.38,.13),(.75,.2,.4),(.03,.27,.89),(.03,.98,.93),(.59,.87,.24),(.99,.8,.02)]
layers=['SF Day','SF Night','SF Grip']
# What each family of pictures rides like on the original courses. A family is the letters its name starts
# with: IZ01 is IZ. Measured on all 14 courses, tests/grip.py checks it against the disc. Families the
# courses use both ways, such as BR (a wooden bridge and plain powder), are left out.
PAIRS={family:n for n,families in {0:'HP',1:'SN ARRW BALE BANK BB BRK BW DAM DW FOAM LROF LSNO LSTS SB UA',2:'MD',3:'GIRD GR GTX',
    5:'IA IC ICE ICEA ICEB ICEC ICED INVS IW IZ',6:'TA TF TLB TMB TRB WD WDN WDOO WDR',7:'CA CB CC CD CEN CF CIC CIS CL CS RA RC'}.items() for family in families.split()}

def paired(tile):
    """The grip that goes with a texture on the original courses, or None. Pictures of the user's own have none."""
    return None if tile.source==15 else PAIRS.get(re.match('[A-Z]*',tile.name).group())

def refresh(root):
    """Bring every object's place up to date. Blender stops updating the place of an object whose
    group is switched off in the viewport, so a gate moved while Triggers was hidden kept its old
    place. Switch the groups on for a moment and back off."""
    hidden=[c for c in [root,*root.children_recursive] if c.hide_viewport]
    for c in hidden:c.hide_viewport=False
    bpy.context.view_layer.update()
    for c in hidden:c.hide_viewport=True

class Tile(bpy.types.PropertyGroup):
    image:PointerProperty(type=bpy.types.Image)
    key:StringProperty()
    source:IntProperty()
    native:bpy.props.BoolProperty()
    material:PointerProperty(type=bpy.types.Material)

class SF_UL_tiles(bpy.types.UIList):
    def draw_item(self,context,layout,data,item,icon,active_data,active_propname,index):
        image=item.image
        if not image:return
        preview=image.preview_ensure()
        layout.label(text=item.name,icon_value=preview.icon_id)
    def filter_items(self,c,data,prop):
        return [self.bitflag_filter_item if t.source==int(c.scene.sf.bank) and self.filter_name.lower() in t.name.lower() else 0 for t in getattr(data,prop)],[]

def terrain(root):
    return next(o for o in root.all_objects if o.get('sf_key')=='Snowfield')

def add_image(root,key,source,image,native=False,mat=None):
    tile=root.sf_tiles.add()
    tile.name=key
    tile.source=source
    tile.image=image
    tile.native=native
    tile.material=mat
    used={t.key for t in root.sf_tiles}
    tile.key=key if native else next('Q%03X'%n for n in range(4096) if 'Q%03X'%n not in used)
    image.pack()
    preview=image.preview_ensure()
    if preview and not preview.image_size[0]:
        preview.image_size=image.size[:]
        preview.image_pixels_float=image.pixels[:]
    return tile

def make_image(key,img):
    image=bpy.data.images.new('SF '+key,width=img['w'],height=img['h'],alpha=True)
    image.pixels.foreach_set([v/255 for v in base64.b64decode(img['data'])])
    image.update()
    image.pack()
    return image

def thumbnail(root,source,images,mats):
    for key,img in sorted(images.items()):
        mat=mats.get(key)
        if mat:
            image=next(n.image for n in mat.node_tree.nodes if n.type=='TEX_IMAGE')
            mat['sf_texture']=key
        else:image=make_image(key,img)
        add_image(root,key,source,image,source==0,mat)
    root['sf_loaded_'+str(source)]=True

def grip(mesh,values):
    attr=mesh.color_attributes.get(layers[2])
    for face,value in zip(mesh.polygons,values):
        col=colors[value] if value>=0 else (.1,.1,.1)
        for j in face.loop_indices:attr.data[j].color_srgb=(*col,1.)

def init(o,item):
    mesh=o.data
    for n in layers[:2]:mesh.color_attributes.new(name=n,type='BYTE_COLOR',domain='POINT')
    mesh.color_attributes.new(name=layers[2],type='BYTE_COLOR',domain='CORNER')
    mesh.attributes.new('SF Surface','INT','FACE')
    for n,key in zip(layers,['day','night']):
        attr=mesh.color_attributes[n]
        for value,rgb in zip(attr.data,item[key]):value.color_srgb=(*[x/255 for x in rgb],1.)
    grip(mesh,item['surface'])
    mesh.color_attributes.active_color=mesh.color_attributes[layers[0]]
    o['sf_base']=json.dumps({k:item[k] for k in ('uv','day','night')},separators=(',',':'))

def selected(c,s):
    o=terrain(s.root)
    if o!=c.active_object:raise ValueError('Select Snowfield and its faces in Edit Mode')
    editing=c.mode=='EDIT_MESH'
    if editing:bpy.ops.object.mode_set(mode='OBJECT')
    ids=[p.index for p in o.data.polygons if p.select]
    if not ids:
        if editing:bpy.ops.object.mode_set(mode='EDIT')
        raise ValueError('Select terrain faces first')
    return o.data,ids,editing

def set_grip(mesh,ids,value):
    field=mesh.attributes['SF Surface']
    attr=mesh.color_attributes[layers[2]]
    for i in ids:
        field.data[i].value=value+1
        for j in mesh.polygons[i].loop_indices:attr.data[j].color_srgb=(*colors[value],1)

def rideable(mesh,ids):
    """The faces that carry sleds, by the same rule as the export. Grip on a wall would land on the ground at its foot."""
    ground=mesh.attributes.get('SF Ground')
    kind=lambda i:ground.data[i].value if ground else 0
    return [i for i in ids if kind(i)==1 or kind(i)==0 and abs(mesh.polygons[i].normal.z)>.25]

def assign(c,s,mode):
    """Change the selected faces. Returns a message about grip that came along with a texture, if any."""
    mesh,ids,editing=selected(c,s)
    try:
        if mode=='surface':set_grip(mesh,ids,int(s.grip))
        elif mode=='tile':
            t=current(s)
            if not t:raise ValueError('Select an image in the current bank')
            if not t.material:
                from . import material
                t.material=material(t.key,None,t.image)
                t.material['sf_texture']=t.key
            if mesh.materials.find(t.material.name)<0:mesh.materials.append(t.material)
            slot=mesh.materials.find(t.material.name)
            for i in ids:mesh.polygons[i].material_index=slot
            if s.pair:
                value=paired(t)
                if value is None:return f'Assigned {t.name}. It has no usual grip, so the grip stays as it was'
                floor=rideable(mesh,ids);set_grip(mesh,floor,value)
                if not floor:return f'Assigned {t.name}. Sleds do not ride on these faces, so the grip stays as it was'
                return f'Assigned {t.name} with its usual grip: {names[value]}'+(f', on the {len(floor)} of {len(ids)} faces sleds ride on' if len(floor)<len(ids) else '')
        else:
            for i in ids:
                for j,uv in zip(mesh.polygons[i].loop_indices,[(0,0),(255/256,0),(0,255/256)]):
                    mesh.uv_layers[0].data[j].uv=uv
        mesh.update()
    finally:
        if editing:bpy.ops.object.mode_set(mode='EDIT')

def current(s):
    if 0<=s.tile<len(s.root.sf_tiles):
        t=s.root.sf_tiles[s.tile]
        if t.source==int(s.bank):return t

def used(root):
    out=set()
    for o in (terrain(root),*(o for o in root.all_objects if o.get('sf_key')=='piece')):
        mesh=o.data
        out|={mesh.materials[i].get('sf_texture') for i in {p.material_index for p in mesh.polygons} if mesh.materials[i]}
    return out

def pack(image):
    w,h=image.size
    if not w or not h:raise ValueError('Missing image file')
    data=bytes(max(0,min(255,round(255*x))) for x in image.pixels[:])
    return dict(w=w,h=h,data=base64.b64encode(data).decode())

def payload(root,images_only=False):
    o=terrain(root)
    if images_only:
        active=used(root)
        return dict(images={t.key:pack(t.image) for t in root.sf_tiles if not t.native and t.key in active},tiles=[],marks=[],day=[],night=[])
    if 'sf_base' not in o:return None
    mesh=o.data
    base=json.loads(o['sf_base'])
    active=used(root)
    data=dict(images={t.key:pack(t.image) for t in root.sf_tiles if not t.native and t.key in active},tiles=[],marks=[])
    uv=mesh.uv_layers[0].data
    surface=mesh.attributes['SF Surface'].data
    for i,p in enumerate(mesh.polygons):
        if surface[i].value:data['marks'].append([i,surface[i].value-1])
        mat=mesh.materials[p.material_index]
        if not mat or 'sf_texture' not in mat and p.material_index:
            raise ValueError('Use a palette material on face '+str(i))
        original=base['uv'][i]
        name=mat.get('sf_texture',original[0])
        coords=[a for j in p.loop_indices for a in uv[j].uv]
        if any(a<-.0001 or a>1.0001 for a in coords):raise ValueError('UV outside 0–1 on face '+str(i))
        if name!=original[0] or coords!=original[1:]:
            data['tiles'].append([i,name if name!=original[0] else '',[max(0,min(255,round(a*256))) for a in coords]])
    for n,key in zip(layers,['day','night']):
        data[key]=[]
        for i,v in enumerate(mesh.color_attributes[n].data):
            rgb=[round(x*255) for x in v.color_srgb[:3]]
            if rgb!=base[key][i]:data[key].append([i,rgb])
    return data

class ImportImage(bpy.types.Operator):
    """Add a picture of your own to the palette. High contrast shapes work best"""
    bl_idname='sled.image'
    bl_label='Import texture'
    bl_options={'UNDO'}
    filepath:StringProperty(subtype='FILE_PATH')
    filter_glob:StringProperty(default='*.png;*.jpg;*.jpeg;*.bmp;*.tga',options={'HIDDEN'})
    def invoke(self,c,event):
        c.window_manager.fileselect_add(self)
        return {'RUNNING_MODAL'}
    def execute(self,c):
        s=c.scene.sf
        from . import ready
        try:
            ready(s)
            image=bpy.data.images.load(self.filepath,check_existing=False)
            if not image.size[0]:raise ValueError('This file is not a picture Blender can read')
        except (ValueError,RuntimeError) as e:
            self.report({'ERROR'},str(e).strip().removeprefix('Error: '))
            return {'CANCELLED'}
        if max(image.size)>128:
            ratio=128/max(image.size)
            image.scale(*[max(1,round(x*ratio)) for x in image.size])
        # Blender exposes scene-linear values for sRGB files. Keep game bytes.
        image.colorspace_settings.name='Non-Color'
        add_image(s.root,image.name,15,image)
        s.bank='15'
        s.tile=len(s.root.sf_tiles)-1
        return {'FINISHED'}

HELP=dict(
    textures='Show the snow with its textures',bank='Read the textures of this course from your disc',
    tile='Put the chosen texture on the selected faces',uv='Lay the texture squarely on each selected face',
    surface='Make the selected faces ride like the chosen surface',clear='Give the selected faces their original grip back',
    refresh='Build the ground in memory and color each face by the grip the game will use',
    litday='Show textures and daylight together',litnight='Show textures and night light together',
    **{'SF Day':'Show the daylight colors, ready for Vertex Paint','SF Night':'Show the night colors, ready for Vertex Paint','SF Grip':'Show where the snow is packed, powder, ice or slush'})
class Paint(bpy.types.Operator):
    bl_idname='sled.paint'
    bl_label='SledForge terrain'
    bl_options={'UNDO'}
    action:StringProperty()
    @classmethod
    def description(cls,c,p):return HELP.get(p.action,'')
    def execute(self,c):
        from . import run,export,ready
        s=c.scene.sf
        mode=self.action
        try:
            ready(s)
            o=terrain(s.root)
            if mode=='clear':
                mesh,ids,editing=selected(c,s)
                for i in ids:mesh.attributes['SF Surface'].data[i].value=0
                if editing:bpy.ops.object.mode_set(mode='EDIT')
                self.report({'INFO'},'Cleared selected overrides. Check compiled grip to refresh.')
            elif mode=='bank':
                source=int(s.bank)
                if source in range(1,15) and not s.root.get('sf_loaded_'+s.bank):
                    images=json.loads(run(source=json.loads(s.root['sf_request'])['source'],id=source,catalog=True))
                    thumbnail(s.root,source,images,{})
                s.tile=next((i for i,t in enumerate(s.root.sf_tiles) if t.source==source),-1)
            elif mode in ('tile','surface','uv'):
                message=assign(c,s,mode)
                if message:self.report({'INFO'},message)
            elif mode=='refresh':
                if c.mode!='OBJECT':raise ValueError('Use Object Mode to read back collision')
                grip(o.data,export(s,True))
                mode=layers[2]
            if mode in ('litday','litnight'):
                name=layers[int(mode=='litnight')]
                for mat in o.data.materials:
                    if mat and mat.node_tree:
                        attr=mat.node_tree.nodes.get('SF Lighting')
                        if attr:attr.layer_name=name
                if c.area and c.area.type=='VIEW_3D':c.space_data.shading.type='MATERIAL'
            if mode in layers or mode in ('textures','surface','tile'):
                if mode=='surface':mode=layers[2]
                if mode=='tile':mode='textures'
                edit=c.mode=='EDIT_MESH'
                if edit:bpy.ops.object.mode_set(mode='OBJECT')
                if mode in layers:o.data.color_attributes.active_color=o.data.color_attributes[mode]
                if c.area and c.area.type=='VIEW_3D':
                    sh=c.space_data.shading
                    sh.type='SOLID'
                    sh.light='FLAT'
                    sh.color_type='VERTEX' if mode in layers else 'TEXTURE'
                if edit:bpy.ops.object.mode_set(mode='EDIT')
        except Exception as e:
            self.report({'ERROR'},str(e))
            return {'CANCELLED'}
        return {'FINISHED'}

def controls(layout,s,c):
    o=terrain(s.root)
    if 'sf_base' not in o:
        layout.label(text='Reimport for paint tools')
        return
    box=layout.box()
    def button(row,name,title):row.operator('sled.paint',text=title).action=name
    box.label(text='Snowfield • face tools')
    row=box.row(align=True)
    for n,t in zip(['textures']+layers,['Art','Day','Night','Grip']):button(row,n,t)
    row=box.row(align=True)
    button(row,'litday','Lit day')
    button(row,'litnight','Lit night')
    box.prop(s,'bank')
    if not s.root.get('sf_loaded_'+s.bank) and s.bank!='15':
        button(box,'bank','Load course textures')
    else:
        box.template_list('SF_UL_tiles','',s.root,'sf_tiles',s,'tile',rows=5)
        t=current(s)
        if t and t.image:
            row=box.row(align=True)
            row.template_icon(icon_value=t.image.preview_ensure().icon_id,scale=3)
            row.label(text=f'{t.name}   {t.image.size[0]} × {t.image.size[1]}')
        else:button(box,'bank','Select first texture')
    row=box.row(align=True)
    row.operator('sled.image',text='Import image')
    button(row,'tile','Assign texture')
    box.prop(s,'pair')
    t=current(s)
    if s.pair and t:
        value=paired(t)
        box.label(text='No usual grip: grip stays as it is' if value is None else 'Rides like: '+names[value])
    button(box,'uv','Reset selected UVs')
    active=used(s.root)
    count=sum(1 for t in s.root.sf_tiles if not t.native and t.key in active)
    budget=s.root['sf_budget']
    row=box.row()
    row.alert=count>budget
    row.label(text=f'Extra textures   {count} / {budget} before props')
    box=layout.box()
    box.prop(s,'grip')
    row=box.row(align=True)
    button(row,'surface','Assign grip')
    button(row,'clear','Clear override')
    button(box,'refresh','Check compiled grip')
    box.label(text='Day / Night → Vertex Paint')
