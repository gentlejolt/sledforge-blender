# SPDX-License-Identifier: GPL-3.0-or-later
"""Snow and AI lanes whose points or faces were added, removed or replaced."""
import bpy, json, math
from mathutils.bvhtree import BVHTree
from mathutils import Vector
from . import tools

# Face attributes written on import. Blender copies them when a face is cut, extruded or
# duplicated, so new faces know which original they came from. Zero means unknown.
SOURCE,GROUND,GRIP='SF Source','SF Ground','SF Base Grip'

def tag(mesh,item):
    for name,values in [(SOURCE,range(1,len(item['faces'])+1)),
                        (GROUND,[1 if g else 2 for g in item['ground']]),
                        (GRIP,[max(0,g)+1 for g in item['surface']])]:
        mesh.attributes.new(name,'INT','FACE').data.foreach_set('value',list(values))

def column(mesh,name,size,kind=int):
    attr=mesh.attributes.get(name)
    if not attr or len(attr.data)!=size:return None
    values=[0]*size if kind is int else [0.]*size
    attr.data.foreach_get('value',values)
    return values

def changed(o):
    """True when the snow no longer has the faces it was imported with."""
    from . import topology
    return bool(o.modifiers or o.data.shape_keys) or ('sf_topology' in o and topology(o.data)!=o['sf_topology'])

def snow(o):
    """Read any snow mesh, with modifiers applied, as plain triangles for the engine."""
    from . import game
    graph=bpy.context.evaluated_depsgraph_get()
    shape=o.evaluated_get(graph)
    mesh=shape.to_mesh(preserve_all_data_layers=True,depsgraph=graph)
    try:
        mesh.calc_loop_triangles()
        faces=len(mesh.polygons)
        if not faces:raise ValueError('Snowfield has no faces')
        if not mesh.uv_layers:raise ValueError('Snowfield lost its UV map. Undo, or import the course again.')
        source=column(mesh,SOURCE,faces)
        if source is None:
            # Tracks made by script before 0.3 used these names, counting from zero.
            old=column(mesh,'sf_src_face',faces)
            if old is None:raise ValueError('This snow was imported by an older version. Import the course again to remodel it.')
            source=[i+1 for i in old]
        ground=column(mesh,GROUND,faces)
        if ground is None:
            old=column(mesh,'sf_ground',faces)
            ground=[1 if g else 2 for g in old] if old else [0]*faces
        grip=column(mesh,GRIP,faces)
        if grip is None:
            edge=column(mesh,'sf_edge',len(mesh.vertices),float)
            grip=[1 if not edge or sum(edge[v] for v in p.vertices)/len(p.vertices)<.4 else 2 for p in mesh.polygons]
        paint=column(mesh,'SF Surface',faces) or [0]*faces
        keys=[]
        for m in mesh.materials:
            m=m.original if m else None
            keys.append(m.get('sf_texture') if m else None)
        uv=mesh.uv_layers[0].data
        colors=[]
        for name in tools.layers[:2]:
            layer=mesh.color_attributes.get(name)
            if not layer or layer.domain!='POINT':raise ValueError('Snowfield lost its '+name+' colors. Undo, or import the course again.')
            colors.append([[round(255*min(1,max(0,q))) for q in v.color_srgb[:3]] for v in layer.data])
        out=dict(points=[],faces=[],source=[],keys=[],uv=[],ground=[],grip=[],day=[],night=[])
        index,tops=dict(),[]
        model=o.sf_model if o.sf_model.mesh else None;M=o.matrix_world.to_3x3();turned=M.determinant()<0
        upright=M.inverted_safe().transposed()
        for t in mesh.loop_triangles:
            i=t.polygon_index;p=mesh.polygons[i]
            if t.area<1e-6:continue
            key=keys[p.material_index] if p.material_index<len(keys) else None
            # Slot 0 holds original faces whose texture has no picture. They keep what they had.
            if not key and (p.material_index or not source[i]):
                raise ValueError('Give every new snow face a texture from the palette. Face '+str(i)+' has none.')
            # The game draws the side Blender calls the back. Someone adding a plane or filling a hole
            # expects to see and ride its top, so turn new faces that would only show from below.
            corners=list(zip(t.vertices,t.loops))
            # A model of the user's own is already turned, whichever way it faces.
            if turned if model else not source[i] and t.normal.z>.25:corners.reverse()
            face=[]
            for v,_ in corners:
                if v not in index:
                    index[v]=len(index)
                    out['points'].append(game(o.matrix_world@mesh.vertices[v].co))
                    for name,values in zip(('day','night'),colors):out[name].append(values[v])
                face.append(index[v])
            out['faces'].append(face)
            out['source'].append(max(0,source[i]-1))
            out['keys'].append(key or '')
            out['uv'].append([max(0,min(255,round(q*256))) for _,j in corners for q in uv[j].uv])
            # New faces without a history carry sleds unless they are steep.
            out['ground'].append(model.ride and not model.solid and (upright@t.normal).normalized().z<-.25 if model else ground[i]==1 or (ground[i]==0 and abs(t.normal.z)>.25))
            out['grip'].append(paint[i]-1 if paint[i] else max(0,grip[i]-1))
            tops.append(i)
            if model and model.both:
                for k in out:
                    if k not in ('points','day','night'):out[k].append(out[k][-1])
                q=out['uv'][-1];out['faces'][-1]=face[::-1];out['uv'][-1]=q[4:]+q[2:4]+q[:2];out['ground'][-1]=False
        return out,tops,faces
    finally:shape.to_mesh_clear()

def whole(root):
    """Snowfield and every landmark placed beside it, as one mesh. Also the faces of Snowfield itself."""
    out,tops,faces=snow(tools.terrain(root))
    for o in root.all_objects:
        if o.get('sf_key')!='piece':continue
        more=snow(o)[0];n=len(out['points'])
        for f in more['faces']:out['faces'].append([i+n for i in f])
        for k in out:
            if k!='faces':out[k]+=more[k]
    return merge(out),tops,faces

RIDER=1.8        # a sled with its rider fits below anything higher than this
def solid(root,mesh):
    """{model: points} where solid models stand in the way of a sled. The ground map turns them into steep bumps."""
    from . import xyz
    models=[o for o in root.all_objects if o.get('sf_key')=='piece' and o.sf_model.mesh and o.sf_model.solid];out={}
    if not models:return out
    snow=Ground([xyz(p) for p in mesh['points']],[f for f,g in zip(mesh['faces'],mesh['ground']) if g])
    for o in models:
        M=o.matrix_world;o.data.calc_loop_triangles();seen={}
        for t in o.data.loop_triangles:
            a,b,c=[M@o.data.vertices[i].co for i in t.vertices];n=max(1,math.ceil(max((b-a).length,(c-a).length,(c-b).length)/.4))
            for i in range(n+1):
                for j in range(n+1-i):
                    p=a+(b-a)*(i/n)+(c-a)*(j/n);seen.setdefault((round(p.x/.3),round(p.y/.3),round(p.z/.6)),p)
        out[o]=[]
        for p in seen.values():
            z=snow.near(p)
            if z is not None and -.6<p.z-z<RIDER:out[o].append(Vector((p.x,p.y,z)))
    return out

def blocked(stand,lanes):
    """Solid models that a racer of the game would hit. They follow their lane and steer around nothing."""
    out=[];lines=[]
    for o in lanes:
        q=[(o.matrix_world@v.co).to_2d() for v in o.data.vertices];lines+=[(q[e.vertices[0]],q[e.vertices[1]]) for e in o.data.edges]
    for o,points in stand.items():
        for p in points:
            q=p.to_2d()
            def far(a,b):
                d=b-a;t=min(1,max(0,(q-a).dot(d)/max(d.length_squared,1e-9)));return (a+d*t-q).length
            if any(far(a,b)<1.2 for a,b in lines):
                from . import game
                out.append(dict(text=f'Racers run into {o.name}. Move it away from their lane',at=game(p)));break
    return out

def merge(mesh):
    """Share points that have the same place and colors. Every point costs the console memory."""
    seen,to,keep={},[],[]
    for i,q in enumerate(zip(mesh['points'],mesh['day'],mesh['night'])):
        k=tuple(map(tuple,q))
        if k not in seen:seen[k]=len(keep);keep.append(i)
        to.append(seen[k])
    for k in ('points','day','night'):mesh[k]=[mesh[k][i] for i in keep]
    mesh['faces']=[[to[i] for i in f] for f in mesh['faces']]
    return mesh

def pieces(root):return any(o.get('sf_key')=='piece' for o in root.all_objects)

def order(o):
    """Vertex numbers of a lane in riding order, starting at its first point."""
    links=[[] for _ in o.data.vertices]
    for e in o.data.edges:
        a,b=e.vertices
        links[a].append(b);links[b].append(a)
    if len(links)<4 or any(len(q)!=2 for q in links):raise ValueError(o.name+' must stay one closed loop')
    def walk(step):
        order=[0,step]
        while True:
            a,b=order[-2:]
            following=links[b][0] if links[b][1]==a else links[b][1]
            if following==0:return order
            order.append(following)
            if len(order)>len(links):raise ValueError(o.name+' must stay one closed loop')
    paths=[walk(step) for step in links[0]]
    if len(paths[0])!=len(links):raise ValueError(o.name+' must stay one closed loop')
    # Points cut into the first edge lie between points 0 and 1.
    return min(paths,key=lambda p:p.index(1))

def lane(o):
    """Points of a lane in riding order, starting at its first point."""
    from . import game
    return [game(o.matrix_world@o.data.vertices[i].co) for i in order(o)]

def request(root,items):
    """The engine's description of a remodelled course, or None when points only moved."""
    from . import topology, game
    field=items['Snowfield']
    lanes=[items['lane%d'%i] for i in range(4) if 'lane%d'%i in items]
    recut=any(topology(o.data)!=o.get('sf_topology') for o in lanes)
    if not changed(field) and not recut and not pieces(root):return None,None
    mesh,tops,faces=whole(root)
    mesh['road']='sf_line' in root      # the route is new, so nothing tied to the old one applies
    if recut:
        mesh['lanes']=[lane(o) for o in lanes]
        from . import lanes as rules
        mesh['laneFlags']=[rules.in_order(o,order(o)) for o in lanes]
    stand=solid(root,mesh);mesh['solid']=[game(p) for q in stand.values() for p in q];mesh['blocked']=blocked(stand,lanes)
    return mesh,(tops,faces)

class Ground:
    """Find the snow above or below a point."""
    def __init__(self,points,faces):self.tree=BVHTree.FromPolygons(points,faces)
    def near(self,p):
        best=None
        for direction in (-1,1):
            q=Vector((p.x,p.y,p.z+direction*-.01))
            hit=self.tree.ray_cast(q,Vector((0,0,direction)))[0]
            if hit and (best is None or abs(hit.z-p.z)<abs(best-p.z)):best=hit.z
        return best

def fit(s):
    """Put everything back at the height above the snow it had on import. Safe to repeat."""
    from . import run,xyz
    bpy.context.view_layer.update()
    root=s.root
    items={i['key']:i for i in json.loads(run(**json.loads(root['sf_request'])))['items']}
    def rideable(points,faces,ground):return Ground(points,[f for f,g in zip(faces,ground) if g])
    old=items['Snowfield']
    before=rideable([xyz(p) for p in old['points']],old['faces'],old['ground'])
    field=tools.terrain(root)
    if changed(field) or pieces(root):
        mesh=whole(root)[0]
        now=rideable([xyz(p) for p in mesh['points']],mesh['faces'],mesh['ground'])
    else:now=rideable([field.matrix_world@v.co for v in field.data.vertices],old['faces'],old['ground'])
    def shift(p,origin,default):
        base=before.near(origin) if origin else None
        gap=default if base is None else origin.z-base
        # Aim where the snow should be, so things on a bridge stay on the bridge.
        level=now.near(Vector((p.x,p.y,p.z-gap)))
        return 0 if level is None else level+gap-p.z
    moved=0
    for o in root.all_objects:
        key=o.get('sf_key','');item=items.get(key)
        kind=key.rstrip('0123456789')
        if kind in ('lane','wild','bear','ram','wolf') and o.type=='MESH':
            home=[xyz(p) for p in item['points']] if item and len(item['points'])==len(o.data.vertices) else None
            inverse=o.matrix_world.inverted()
            for i,v in enumerate(o.data.vertices):
                p=o.matrix_world@v.co
                d=shift(p,home[i] if home else None,.5)
                if abs(d)>.02:
                    v.co=inverse@Vector((p.x,p.y,p.z+d));moved+=1
            o.data.update()
        elif kind in ('start','zone') or (item and 'ref' in item):
            if not item:continue
            place=o.matrix_world.translation if o.type=='EMPTY' else sum((o.matrix_world@v.co for v in o.data.vertices),Vector())/len(o.data.vertices)
            # Build road puts starts and gates at its own heights, and unused triggers out of reach.
            # Lifting those back would leave invisible wipeouts on the new road.
            if 'sf_gap' in o or (kind=='zone' and 'sf_line' in root):
                if 'sf_gap' not in o:continue
                level=now.near(Vector((place.x,place.y,place.z-o['sf_gap'])))
                d=0 if level is None else level+o['sf_gap']-place.z
                if abs(d)>.02:
                    o.location.z+=d;moved+=1
                continue
            pts=[xyz(p) for p in item['points']]
            home=sum(pts,Vector())/len(pts)
            if before.near(home) is None:continue
            d=shift(place,home,0)
            if abs(d)>.02:
                o.location.z+=d;moved+=1
    return moved
