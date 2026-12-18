# SPDX-License-Identifier: GPL-3.0-or-later
"""Lane rules: where CPU riders may change lane, and catch-up points.

Each lane point carries flags in the game (ENGINE-NOTES "How AI riders follow and pick a lane"):
bit 2 lets a rider step to the next higher lane, bit 1 to the next lower one, bit 4 marks a catch-up
point. A point keeps its flags in two point attributes. Blender averages integer attributes on points
that Subdivide makes, so the second one is a check: a point whose check does not match its flag was
made in Blender and takes the flags of the point before it, in riding order.
"""
import bpy,bmesh
from bpy.props import EnumProperty

FLAG='SF Lane Flag';CHECK='SF Lane Check'
FREE=(2,3,3,1)          # laneFlags in compiler/base.cjs, the pattern of the Snocross courses
RULES={'free':'Riders may change lane','keep':'Keep riders in their lane','catch':'Catch-up point'}
COLORS={'free':(.2,.85,.3,1),'keep':(.95,.2,.15,1),'catch':(.2,.55,1,1),None:(.55,.55,.55,1)}

def check(f):return 1000*f*f+7
def number(o):return int(o['sf_key'][4:])
def is_lane(o):
    k=o.get('sf_key','') if o else ''
    return o is not None and o.type=='MESH' and isinstance(k,str) and k[:4]=='lane' and k[4:].isdigit()
def flags_for(rule,lane):return {'free':FREE[lane],'keep':0,'catch':4|FREE[lane]}[rule]
def rule_of(f):
    if f is None:return None
    return 'catch' if f&4 else 'free' if f&3 else 'keep'

def tag(mesh,flags):
    """Give every point of a lane mesh its flags."""
    for name in (FLAG,CHECK):
        if name not in mesh.attributes:mesh.attributes.new(name,'INT','POINT')
    mesh.attributes[FLAG].data.foreach_set('value',list(flags))
    mesh.attributes[CHECK].data.foreach_set('value',[check(f) for f in flags])

def own(mesh):
    """Flags per vertex, None for points made in Blender. None for a mesh without flags (older files)."""
    if mesh.is_editmode:
        m=bmesh.from_edit_mesh(mesh);F=m.verts.layers.int.get(FLAG);C=m.verts.layers.int.get(CHECK)
        if F is None or C is None:return None
        pairs=[(v[F],v[C]) for v in m.verts]
    else:
        if FLAG not in mesh.attributes or CHECK not in mesh.attributes:return None
        n=len(mesh.vertices);f=[0]*n;c=[0]*n
        mesh.attributes[FLAG].data.foreach_get('value',f);mesh.attributes[CHECK].data.foreach_get('value',c)
        pairs=zip(f,c)
    return [a if 0<=a<16 and b==check(a) else None for a,b in pairs]

def in_order(o,order):
    """Flags of the points in riding order. A point made in Blender takes those of the point before it."""
    got=own(o.data)
    if got is None:return None
    seq=[got[i] for i in order];known=[f for f in seq if f is not None]
    last=known[-1] if known else FREE[number(o)]
    out=[]
    for f in seq:
        if f is not None:last=f
        out.append(last)
    return out

def carry(old,before,o,first):
    """Flags for a lane that Build road made again, from its old mesh and old matrix.
    Each point takes those of the nearest old point, so building twice changes nothing.
    The first road starts free everywhere: the old course's rules belong to its old route."""
    lane=number(o)
    if first:return tag(o.data,[FREE[lane]]*len(o.data.vertices))
    got=own(old)
    if got is None:return
    known=[(before@v.co,f) for v,f in zip(old.vertices,got) if f is not None]
    if not known:return
    M=o.matrix_world
    tag(o.data,[min(known,key=lambda q:(q[0]-M@v.co).length_squared)[1] for v in o.data.vertices])

def ensure(o):
    """Lanes imported before 0.6.2 have no flags. Read them from the disc, or start free if reshaped."""
    if own(o.data) is not None:return
    from . import run,topology
    flags=None
    if o.get('sf_topology') and topology(o.data)==o['sf_topology']:
        root=next(c for c in bpy.data.collections if 'sf_request' in c and o.name in c.all_objects)
        import json
        data=json.loads(run(**json.loads(root['sf_request'])))
        flags=next(i for i in data['items'] if i['key']==o['sf_key'])['flags']
    edit=o.data.is_editmode
    if edit:
        m=bmesh.from_edit_mesh(o.data)
        F=m.verts.layers.int.get(FLAG) or m.verts.layers.int.new(FLAG);C=m.verts.layers.int.get(CHECK) or m.verts.layers.int.new(CHECK)
        m.verts.ensure_lookup_table()
        for i,v in enumerate(m.verts):
            f=flags[i] if flags else FREE[number(o)];v[F]=f;v[C]=check(f)
        bmesh.update_edit_mesh(o.data)
    else:tag(o.data,flags or [FREE[number(o)]]*len(o.data.vertices))

class LaneRule(bpy.types.Operator):
    """Set what CPU riders do at the selected lane points"""
    bl_idname='sled.lane_rule'
    bl_label='Lane rule'
    bl_options={'REGISTER','UNDO'}
    rule:EnumProperty(items=[(k,v,'') for k,v in RULES.items()])
    @classmethod
    def description(cls,c,p):
        return dict(free='CPU riders may move to another lane at the selected points',
                    keep='CPU riders stay in their lane at the selected points. Use it for narrow places, bridges and where lanes cross',
                    catch='A CPU rider far behind moves onto this lane at the selected points and stays on it until it catches up. Use it for a shortcut or a faster line')[p.rule]
    @classmethod
    def poll(cls,c):return c.mode=='EDIT_MESH' and any(is_lane(o) for o in c.objects_in_mode)
    def execute(self,c):
        done=0
        for o in c.objects_in_mode:
            if not is_lane(o):continue
            ensure(o)
            m=bmesh.from_edit_mesh(o.data);F=m.verts.layers.int[FLAG];C=m.verts.layers.int[CHECK]
            f=flags_for(self.rule,number(o))
            for v in m.verts:
                if v.select:v[F]=f;v[C]=check(f);done+=1
            bmesh.update_edit_mesh(o.data)
        if not done:
            self.report({'WARNING'},'Select some points of an AI lane first');return {'CANCELLED'}
        self.report({'INFO'},f'{RULES[self.rule]}: {done} point'+('s' if done>1 else ''))
        return {'FINISHED'}

def panel(layout,s,c):
    lanes=[o for o in (c.objects_in_mode if c.mode=='EDIT_MESH' else [c.object]) if is_lane(o)]
    if not lanes:return
    box=layout.box();box.label(text='CPU riders')
    if c.mode!='EDIT_MESH':
        box.label(text='Press Tab and select lane points',icon='INFO')
    else:
        for k in RULES:box.operator('sled.lane_rule',text=RULES[k]).rule=k
    box.prop(s,'lane_rules')
    if s.lane_rules:
        col=box.column(align=True)
        for text in ('Green: may change lane','Red: stays in its lane','Blue: catch-up point','Grey: new point, rule of the one before'):col.label(text=text)

handle=None
def draw():
    s=bpy.context.scene.sf
    if not s.lane_rules or not s.root:return
    import gpu
    from gpu_extras.batch import batch_for_shader
    plain=([],[]);marked=([],[])        # rules other than the usual one are drawn last and bigger
    for o in s.root.all_objects:
        if not is_lane(o) or not o.visible_get():continue
        got=own(o.data)
        if got is None:continue
        M=o.matrix_world
        vs=bmesh.from_edit_mesh(o.data).verts if o.data.is_editmode else o.data.vertices
        for v,f in zip(vs,got):
            r=rule_of(f);into=plain if r=='free' else marked
            into[0].append((M@v.co)[:]);into[1].append(COLORS[r])
    try:shader=gpu.shader.from_builtin('POINT_FLAT_COLOR')
    except (ValueError,TypeError):shader=gpu.shader.from_builtin('FLAT_COLOR')
    gpu.state.depth_test_set('NONE')
    for (pts,cols),size in ((plain,7),(marked,12)):
        if not pts:continue
        gpu.state.point_size_set(size)
        batch_for_shader(shader,'POINTS',{'pos':pts,'color':cols}).draw(shader)
    gpu.state.point_size_set(1)

def register():
    global handle
    handle=bpy.types.SpaceView3D.draw_handler_add(draw,(),'WINDOW','POST_VIEW')
def unregister():
    global handle
    if handle:bpy.types.SpaceView3D.draw_handler_remove(handle,'WINDOW');handle=None
