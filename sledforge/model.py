# SPDX-License-Identifier: GPL-3.0-or-later
"""Turn any Blender model into a landmark the game can show.

The game wants few triangles, small pictures of 15 colors, and light painted on every point for day
and for night. The model is kept in full on the landmark, so its detail can be changed at any time.
Plain colors become painted light on white faces, which costs no texture space. Pictures are cut to
the part the model uses and join the palette as extra textures.
"""
import bpy, bmesh, math
import numpy as np
from mathutils import Matrix, Vector
from bpy.props import BoolProperty, IntProperty, PointerProperty, StringProperty
from . import tools, remodel

WHITE='SN01'          # plain snow: the game shows the painted light itself
SIZE=64               # the largest texture slots
LONG=12               # longer edges are cut, because the game drops a face whose middle is far away
SUN=Vector((.4,-.5,.77)).normalized()

def again(o,c=None):
    """A setting changed. Make the landmark again from the full model."""
    o=o.id_data
    if o.sf_model.mesh:
        root=next((r for r in bpy.data.collections if 'sf_request' in r and o.name in r.all_objects),None)
        if root:shape(root,o)
class Model(bpy.types.PropertyGroup):
    mesh:PointerProperty(type=bpy.types.Mesh)
    faces:IntProperty(name='Detail',description='Most triangles to keep. Original landmarks use few and let the picture do the work',min=4,max=3000,default=300,update=again)
    pictures:IntProperty(name='Pictures',description='Most pictures to use. The rest of the model gets plain colors',min=0,max=8,default=2,update=again)
    ride:BoolProperty(name='Sleds can ride on it',description='Off: sleds pass through it',default=True)
    solid:BoolProperty(name='Sleds bump into it',description='Stops sleds where the model stands on the snow. They still pass under anything higher than a rider, such as between two legs',default=False)
    both:BoolProperty(name='Show both sides',description='For thin things such as flags and fences. Costs twice the faces',default=False)
    note:StringProperty()

# ---------------------------------------------------------------- reading the model
def gather(c):
    """The selected outside meshes as one mesh, modifiers applied and seams closed."""
    chosen=[]
    for o in c.selected_objects:
        for q in (o,*o.children_recursive):
            if q.type in ('MESH','CURVE','SURFACE','FONT','META') and 'sf_key' not in q and q not in chosen:chosen.append(q)
    if not chosen:raise ValueError('Select your own model first. File → Import brings one in.')
    graph=c.evaluated_depsgraph_get();b=bmesh.new();mats=[]
    uv=b.loops.layers.uv.new('UV');tint=b.loops.layers.float_color.new('Tint')
    for o in chosen:
        e=o.evaluated_get(graph);m=e.to_mesh();M=o.matrix_world
        try:
            own=[s.material for s in o.material_slots] or [None];colors=corner_colors(m)
            layer=m.uv_layers.active.data if m.uv_layers.active else None
            points=[b.verts.new(M@v.co) for v in m.vertices]
            for p in m.polygons:
                ids=list(p.vertices);loops=list(p.loop_indices)
                if M.determinant()<0:ids.reverse();loops.reverse()
                try:f=b.faces.new([points[i] for i in ids])
                except ValueError:continue                       # the same face twice
                mat=own[min(p.material_index,len(own)-1)]
                if mat not in mats:mats.append(mat)
                f.material_index=mats.index(mat);f.smooth=p.use_smooth
                for l,i in zip(f.loops,loops):
                    if layer:l[uv].uv=layer[i].uv
                    l[tint]=colors[i] if colors is not None else (1,1,1,1)
        finally:e.to_mesh_clear()
    if not b.faces:raise ValueError('This model has no faces')
    span=max(size(b));bmesh.ops.remove_doubles(b,verts=b.verts,dist=span*1e-5)
    # Parts that now share an edge would keep Blender from simplifying either of them.
    bmesh.ops.split_edges(b,edges=[e for e in b.edges if len(e.link_faces)>2])
    # Stand it on its own origin, the middle of its foot.
    q=np.array([v.co[:] for v in b.verts]);lo,hi=q.min(0),q.max(0);foot=Vector(((lo[0]+hi[0])/2,(lo[1]+hi[1])/2,lo[2]))
    span=float((hi-lo).max());scale=1 if 1<=span<=80 else 8/max(span,1e-9)
    b.transform(Matrix.Scale(scale,4)@Matrix.Translation(-foot))
    me=bpy.data.meshes.new(chosen[0].name+' full');b.to_mesh(me);b.free()
    for m in mats:me.materials.append(m)
    return me,chosen,scale
def size(b):
    q=np.array([v.co[:] for v in b.verts]);return np.ptp(q,0)
def corner_colors(m):
    a=m.color_attributes.active_color if m.color_attributes else None
    if not a:return None
    q=[tuple(x.color) for x in a.data]
    return q if a.domain=='CORNER' else [q[l.vertex_index] for l in m.loops]

def srgb(q):
    q=np.clip(np.asarray(q,float),0,1);return np.where(q<.0031308,q*12.92,1.055*q**(1/2.4)-.055)
def look(mat):
    """(picture, plain color, uses painted colors) of a material."""
    if not mat:return None,np.ones(3),True
    tree=mat.node_tree;shader=next((n for n in tree.nodes if n.type=='BSDF_PRINCIPLED'),None) if tree else None
    if not tree:return None,srgb(mat.diffuse_color[:3]),False
    socket=shader.inputs['Base Color'] if shader else None
    seen,queue,painted=set(),[l.from_node for l in socket.links] if socket else list(tree.nodes),False
    while queue:
        n=queue.pop(0)
        if n in seen:continue
        seen.add(n)
        if n.type=='TEX_IMAGE' and n.image and n.image.size[0]:return n.image,np.ones(3),False
        painted|=n.type in ('VERTEX_COLOR','ATTRIBUTE')
        if socket:queue+=[l.from_node for i in n.inputs for l in i.links]
    return None,srgb(socket.default_value[:3]) if socket and not socket.links else np.full(3,.6 if not painted else 1),painted
def pixels(image):
    """Rows from bottom to top, with the values stored in the file."""
    q=image.copy()
    try:
        if not q.is_float:q.colorspace_settings.name='Non-Color'
        a=np.empty(len(q.pixels),np.float32);q.pixels.foreach_get(a);a=a.reshape(q.size[1],q.size[0],-1)
        if a.shape[2]<4:a=np.dstack([np.repeat(a[:,:,:1],3,2) if a.shape[2]<3 else a[:,:,:3],np.ones(a.shape[:2])])
        return np.dstack([srgb(a[:,:,:3]),a[:,:,3]]) if q.is_float else a.astype(float)
    finally:bpy.data.images.remove(q)
def sample(a,uv):
    h,w=a.shape[:2];return a[np.floor(uv[...,1]*h).astype(int)%h,np.floor(uv[...,0]*w).astype(int)%w]

# ---------------------------------------------------------------- simplifying
def simplify(me,target):
    """A triangle mesh with at most about target faces. Flat areas go first, since that shows least."""
    work=me.copy();o=bpy.data.objects.new('work',work);scene=bpy.context.scene.collection;scene.objects.link(o)
    def bake():
        nonlocal work
        graph=bpy.context.evaluated_depsgraph_get();new=bpy.data.meshes.new_from_object(o.evaluated_get(graph),preserve_all_data_layers=True,depsgraph=graph)
        o.modifiers.clear();old=work;work=o.data=new;bpy.data.meshes.remove(old);bpy.context.view_layer.update()
    try:
        count=lambda:sum(len(p.vertices)-2 for p in work.polygons)
        if count()>target:
            m=o.modifiers.new('flat','DECIMATE');m.decimate_type='DISSOLVE';m.angle_limit=math.radians(2);m.delimit={'MATERIAL','UV'}
            bpy.context.view_layer.update();bake()
        if count()>target:crumbs(work,target)
        b=bmesh.new();b.from_mesh(work);bmesh.ops.triangulate(b,faces=b.faces);b.to_mesh(work);b.free()
        for _ in range(4):
            if len(work.polygons)<=target:break
            m=o.modifiers.new('fewer','DECIMATE');m.ratio=target/len(work.polygons)*.99;m.use_collapse_triangulate=True
            bpy.context.view_layer.update();bake()
        b=bmesh.new();b.from_mesh(work)
        for _ in range(5):
            long=[e for e in b.edges if e.calc_length()>LONG]
            if not long or len(b.faces)+2*len(long)>target*1.5+60:break
            bmesh.ops.subdivide_edges(b,edges=long,cuts=1);bmesh.ops.triangulate(b,faces=[f for f in b.faces if len(f.verts)>3])
        b.to_mesh(work);b.free()
        return work
    finally:bpy.data.objects.remove(o)
def crumbs(me,target):
    """Bolts and railings would use up the triangles. Drop loose parts too small to notice, and then
    the next smallest ones until the rest can keep some shape."""
    b=bmesh.new();b.from_mesh(me);whole=float(np.linalg.norm(size(b)));seen=set();parts=[]
    for f in b.faces:
        if f in seen:continue
        part,queue={f},[f]
        while queue:
            for e in queue.pop().edges:
                for g in e.link_faces:
                    if g not in part:part.add(g);queue.append(g)
        seen|=part;q=np.array([v.co[:] for g in part for v in g.verts])
        parts.append((float(np.linalg.norm(np.ptp(q,0)))/whole,len(parts),part))
    parts.sort(key=lambda p:p[:2]);left=len(parts);gone=[]
    for big,_,part in parts[:-1]:
        if big<.03 or big<.12 and target<10*left:gone+=part;left-=1
    if gone:bmesh.ops.delete(b,geom=gone,context='FACES');b.to_mesh(me)
    b.free()

# ---------------------------------------------------------------- making the landmark
def light(root):
    """Usual light on this course, by day and by night."""
    m=tools.terrain(root).data;out=[]
    for name in tools.layers[:2]:
        a=np.empty(len(m.vertices)*4,np.float32);m.color_attributes[name].data.foreach_get('color_srgb',a);out.append(np.median(a.reshape(-1,4)[:,:3],0)*255)
    return out
def shape(root,o):
    """Give o a mesh the game can use, made from its full model."""
    me=simplify(o.sf_model.mesh,o.sf_model.faces);n=len(me.polygons)
    if not n:raise ValueError('Nothing is left of this model. Raise Detail.')
    tri=np.empty(3*n,np.int32);me.polygons.foreach_get('vertices',tri);tri=tri.reshape(n,3)
    mat=np.empty(n,np.int32);me.polygons.foreach_get('material_index',mat)
    uv=np.empty(6*n,np.float32);me.uv_layers[0].data.foreach_get('uv',uv);uv=uv.reshape(n,3,2).astype(float)
    tint=np.empty(12*n,np.float32);me.color_attributes['Tint'].data.foreach_get('color',tint);tint=srgb(tint.reshape(n,3,4)[:,:,:3])
    normal=np.array([c.vector[:] for c in me.corner_normals]).reshape(n,3,3)
    points=[v.co.copy() for v in me.vertices];area=np.array([p.area for p in me.polygons])
    color=np.ones((n,3,3));key=np.full(n,WHITE,dtype=object);wanted=[]
    inner=np.array([(1,1,1),(4,1,1),(1,4,1),(1,1,4),(3,3,1),(1,3,3),(3,1,3)],float);inner/=inner.sum(1)[:,None]
    for i in set(mat):
        on=np.flatnonzero(mat==i);image,plain,painted=look(me.materials[i] if i<len(me.materials) else None)
        if not image:color[on]=plain*(tint[on] if painted else 1);continue
        a=pixels(image);q=sample(a,np.einsum('ij,fjk->fik',inner,uv[on]))
        alpha=np.maximum(q[:,:,3:],1e-3);mean=(q[:,:,:3]*alpha).sum(1)/alpha.sum(1);color[on]=mean[:,None]
        # Many simple models use one picture as a box of paints. Such faces are plain.
        busy=np.ptp(q,1).max(1)>.12
        if area[on][busy].sum()>.1*area[on].sum():wanted.append((area[on].sum(),int(i),on,a))
    wanted.sort(key=lambda t:-t[0]);tiles=[]
    for rank,(_,i,on,a) in enumerate(wanted[:o.sf_model.pictures]):
        # Cut out the part in use. Repeats are laid out next to each other, as the game cannot repeat.
        q=uv[on]-np.floor(uv[on].min(1)+1e-4)[:,None];lo,hi=q.min((0,1)),q.max((0,1));span=np.maximum(hi-lo,1e-3)
        w,h=[int(np.clip(2**math.ceil(math.log2(max(1,s*d))),8,SIZE)) for s,d in zip(span,(a.shape[1],a.shape[0]))]
        fine=4;x=lo[0]+(np.arange(w*fine)+.5)/(w*fine)*span[0];y=lo[1]+(np.arange(h*fine)+.5)/(h*fine)*span[1]
        big=sample(a,np.dstack(np.meshgrid(x,y))).reshape(h,fine,w,fine,4);alpha=big[...,3:];cover=alpha.mean((1,3))
        small=np.dstack([(big[...,:3]*alpha).sum((1,3))/np.maximum(alpha.sum((1,3)),1e-3),cover>=.5]).astype(np.float32)
        tiles.append(tile(root,o,rank,small));key[on]=tiles[-1].key;color[on]=1;uv[on]=(q-lo)/span
    day,night=light(root);white=key==WHITE
    shade=.6+.4*(.5+.5*normal@np.array(SUN[:]));shade=np.round(shade*20)/20
    paint=[]
    for level,top in ((day,255),(night,None)):
        # White faces show the light itself, so a plain color is the light times that color.
        l=np.where(white[:,None,None],level/level.max()*(top or level.max()*1.3),level)
        paint.append(np.clip(np.round(l*color*shade[:,:,None]),0,255).astype(int))
    index,where,verts,faces={},[],[],[]
    for f in range(n):
        ids=[]
        for j in (2,1,0):                                 # the game draws the side Blender calls the back
            k=(int(tri[f,j]),*paint[0][f,j],*paint[1][f,j])
            if k not in index:index[k]=len(verts);verts.append(points[k[0]]);where.append(k)
            ids.append(index[k])
        faces.append(ids)
    name=o.sf_model.mesh.name.removesuffix(' full');new=bpy.data.meshes.new(name);new.from_pydata(verts,[],faces)
    slots={}
    for f,k in enumerate(key):
        if k not in slots:slots[k]=len(slots);new.materials.append(palette(root,k))
        new.polygons[f].material_index=slots[k]
    new.uv_layers.new(name='UVMap').data.foreach_set('uv',(np.clip(uv[:,::-1],0,1)*.996).astype(np.float32).ravel())
    for j,layer in enumerate(tools.layers[:2]):
        q=np.array([k[1+3*j:4+3*j]+(255,) for k in where],np.float32)/255
        new.color_attributes.new(layer,'BYTE_COLOR','POINT').data.foreach_set('color_srgb',q.ravel())
    new.color_attributes.new(tools.layers[2],'BYTE_COLOR','CORNER')
    for a,v in ((remodel.SOURCE,0),(remodel.GROUND,0),(remodel.GRIP,1),('SF Surface',0)):new.attributes.new(a,'INT','FACE').data.foreach_set('value',[v]*n)
    new.color_attributes.active_color=new.color_attributes[tools.layers[0]];new.validate();new.update()
    old=o.data;o.data=new
    if old and not old.users:bpy.data.meshes.remove(old)
    bpy.data.meshes.remove(me)
    left=len(wanted)-len(tiles)
    o.sf_model.note=f'{n} faces, {len(tiles)} picture'+('' if len(tiles)==1 else 's')+(f', {left} left out' if left else '')
def tile(root,o,rank,small):
    """One palette entry per picture of the landmark, used again when its settings change."""
    names=o.get('sf_tiles_used','').split();h,w=small.shape[:2]
    t=next((t for t in root.sf_tiles if rank<len(names) and t.key==names[rank]),None)
    shared=t and any(q is not o and names[rank] in q.get('sf_tiles_used','').split() for q in root.all_objects)
    image=bpy.data.images.new(o.sf_model.mesh.name.removesuffix(' full')+(f' {rank+1}' if rank else ''),width=w,height=h,alpha=True)
    image.colorspace_settings.name='Non-Color';image.pixels.foreach_set(small.ravel());image.update()
    if t and not shared:
        image.pack();old=t.image;t.image=image
        if t.material:next(n for n in t.material.node_tree.nodes if n.type=='TEX_IMAGE').image=image
        if old and not old.users:bpy.data.images.remove(old)
        return t
    t=tools.add_image(root,image.name,15,image);names[rank:rank+1]=[t.key];o['sf_tiles_used']=' '.join(names);return t
def palette(root,key):
    from . import material
    t=next((t for t in root.sf_tiles if t.key==key),None)
    if not t:raise ValueError('This course has no plain snow texture')
    if not t.material:t.material=material(t.key,None,t.image);t.material['sf_texture']=t.key
    return t.material

def add(c,s):
    """The button. Returns (landmark, message)."""
    me,chosen,scale=gather(c);root=s.root
    o=bpy.data.objects.new(me.name.removesuffix(' full'),bpy.data.meshes.new('new'));o['sf_key']='piece';o.sf_model.mesh=me
    next((g for g in root.children if g.name.startswith('Road')),root).objects.link(o)
    try:shape(root,o)
    except Exception:bpy.data.objects.remove(o);raise
    o.location=c.scene.cursor.location
    for q in chosen:q.hide_set(True);q.hide_render=True
    return o,o.sf_model.note+('. It was far from track size, so it is now 8 units long. Press S to scale it' if scale!=1 else '')

def panel(layout,s,c):
    box=layout.box();box.label(text='Your own models')
    box.operator('sled.workshop',text='Add selected model at 3D cursor').action='model'
    o=c.object
    if o and o.get('sf_key')=='piece' and o.sf_model.mesh:
        for k in ('faces','pictures','solid','ride','both'):
            if k!='ride' or not o.sf_model.solid:box.prop(o.sf_model,k)
        box.label(text=o.sf_model.note,icon='INFO')
