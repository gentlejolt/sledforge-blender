# SPDX-License-Identifier: GPL-3.0-or-later
"""Lay a new road through a course from a Blender curve.

The curve is the centre line, heights included. Its point radius scales the width and its tilt
adds banking. Road pieces (empties) put jumps, caves and obstacles on it. Building replaces
Snowfield and moves lanes, starts, gates and props along with the road, so it can be repeated
after every change. The old snow stays in the file, hidden, to lift landmarks from.
"""
import bpy, bmesh, hashlib, json, math, re
import numpy as np
from mathutils import Matrix, Vector
from mathutils.geometry import interpolate_bezier
from bpy.props import EnumProperty, FloatProperty, BoolProperty, PointerProperty
from . import tools, remodel, lanes

STEP=.25
KINDS=dict(jump='Jump',table='Tabletop',rollers='Rollers',split='Split around ice',pinch='Squeeze',cave='Cave',arch='Ice arch',banks='Banks',start='Start line')
#          length height gap
DEFAULT=dict(jump=(12,2.4,0),table=(22,1.8,0),rollers=(27,1.1,0),split=(20,4.5,0),pinch=(16,0,0),cave=(60,9,0),arch=(5,9,0),banks=(60,0,0),start=(0,0,0))
PIECES={**KINDS,'path':'Shortcut'}        # a shortcut is a curve of its own, the others are markers on the road
STYLES=dict(high='High walls',ice='Blue ice',low='Low banks',ledge='Drop-off',open='Open snow',forest='Pine forest')
KEYS=('road','bit','piece','oldsnow','path','asset')      # tagged objects that are not entities of the game; an asset is a landmark in the library, not yet placed

def options(d):return [(k,v,'') for k,v in d.items()]
class Bit(bpy.types.PropertyGroup):
    kind:EnumProperty(name='Piece',items=options({'road':'Road',**PIECES}),default='jump')
    length:FloatProperty(name='Length',min=0,max=600,default=12)
    height:FloatProperty(name='Height',min=0,max=20,default=2.4)
    gap:FloatProperty(name='Chasm after it',description='Length of a gap behind the jump. Falling in is a wipeout',min=0,max=14,default=0)
    depth:FloatProperty(name='Chasm depth',min=3,max=15,default=6)
    side:EnumProperty(name='Side',items=options(dict(both='Both',left='Left',right='Right')))
    style:EnumProperty(name='Banks',items=options(STYLES))
    amount:FloatProperty(name='Squeeze',description='How much of that side the ice takes up',min=.1,max=.7,default=.45)
    width:FloatProperty(name='Width',description='Rideable width. Original courses are mostly 8 to 14 wide. Alt + S on curve points changes it locally',min=6,max=40,default=10)
    hidden:BoolProperty(name='Hide the ways in and out',description='Keep the walls of the road in front of the shortcut. Sleds ride straight through them',default=True)
    grain:FloatProperty(name='Face length',description='Longest piece of snow along the road. Longer pieces save memory, for a long road or many landmarks, but make bends more angular',min=4,max=12,default=6)
    sea:BoolProperty(name='Frozen sea below',default=True)
    floor:FloatProperty(name='Sea level',min=-74,max=19,default=-27)

# Texture sets per course: trail pair, banks low to high, roof, hanging ice, ice floor, sea.
def words(prefix,*ids):return [prefix+i for i in ids]
THEMES={
 1:dict(trail=['HP06','HP07'],wall=['SN01'],upper=words('TBR','2','3','4','5'),top=['SN01'],roof=['CL07','CL03'],sea=['SN01'],
        blue=words('CL0','2','5','6'),dark=words('CL0','6','7'),drip=words('CB0','3','6'),cliff=words('CC0','4','5','6'),
        foot=['TLB1','TMB1','TRB1','TLB3','TMB2','TRB3'],mid=['TLM1','TMM1','TRM1','TLM1','TMM2','TRM1'],tips=['TLT1','TMT1','TRT1','TLT1','TMT2','TRT1']),
 2:dict(trail=['HP11','HP13'],wall=words('CS','01','05','06','08','10'),upper=words('CS','07','08','09'),top=['SN01'],roof=['CEN1','CEN2'],ice=['ICE1','ICE2'],sea=['ICE1','ICE2']),
 # Hard Pack's forest stands in three rows of pictures, as on the course: feet TW11-15, trunks TW06-10, tops TW01-05.
 # High walls are too low for all three, so they show the feet and the tops. Tops under trunks looked like two forests.
 3:dict(trail=['HP01','HP01'],wall=words('TW','11','12','13','14','15'),upper=words('TW','01','02','03','04','05'),top=['SN01'],roof=['YUN1','YUN5'],ice=['ICE1'],sea=['SN01'],
        foot=words('TW','11','12','13','14','15'),mid=words('TW','06','07','08','09','10'),tips=words('TW','01','02','03','04','05')),
 4:dict(trail=['HP14','HP14'],wall=words('CF','09','10','11','12'),upper=words('CF','13','14','15'),top=words('CF','04','05'),roof=['CF04','CF07'],sea=['SN01']),
 5:dict(trail=['HP01','HP02'],wall=words('IC','11','12','13','14','15'),upper=words('CC','06','07','08','09','10'),top=words('CC','01','02','03','04','05'),
        blue=words('BC','09','10','11','12'),roof=['BC01','BC02'],dark=words('BC','05','06','07','08'),drip=words('IW','05','06','07','08'),
        cliff=words('IA','09','10','11','12'),ice=['IZ04'],edge=['IZ01','IZ02'],sea=['IZ03','IZ04'],lip=['JMP2']),
 6:dict(trail=['HP14','HP13'],wall=words('CF','11','12','13','14'),upper=words('CF','20','21','22'),top=['SN01'],roof=['CF06','CF07'],sea=['SN01']),
 7:dict(trail=['HP01','HP02'],wall=words('CL','01','02','03','04'),upper=words('CL','01','02','03','04'),top=['SN01'],roof=['CL05','TF01'],sea=['SN01']),
 8:dict(trail=['HP01','HP02'],wall=words('RC','01','02','03','04'),upper=words('RC','13','14','15','16'),top=['SN01'],roof=['CA01','CA02'],sea=['SN01']),
}
def theme(slot,have):
    t=dict(THEMES.get(slot) or dict(trail=['HP_A','HP_B'],wall=['SN01'],upper=['FEN1'],top=['SN01'],roof=['CFNC','CFON','GIRD'],sea=['SN01']))
    t={k:[q for q in v if q in have] for k,v in t.items()}
    for k,other in (('trail','snow'),('wall','snow'),('upper','wall'),('top','snow'),('roof','wall'),('blue','wall'),('dark','roof'),('drip','wall'),('cliff','wall'),('ice','snow'),('edge','ice'),('sea','snow'),('lip','wall'),('foot','wall'),('mid','upper'),('tips','upper')):
        if not t.get(k):t[k]=['SN01'] if other=='snow' else t[other]
    if not all(q in have for v in t.values() for q in v):raise ValueError('This course has no snow texture to build with')
    if len(t['trail'])<2:t['trail']*=2
    return t

# ---------------------------------------------------------------- the line
class Line:
    """The road sampled every quarter unit of map distance."""
    def __init__(self,points,radius=None,tilt=None):
        p=np.array(points,float);n=len(p);self.raw=p
        radius=np.ones(n) if radius is None else np.array(radius,float);tilt=np.zeros(n) if tilt is None else np.array(tilt,float)
        d=np.r_[0,np.cumsum(np.hypot(*(np.roll(p,-1,0)-p)[:,:2].T))];self.total=T=float(d[-1])
        if T<60:raise ValueError('The road is too short')
        self.n=m=max(16,round(T/STEP));self.step=T/m;self.s=s=np.arange(m)*self.step
        f=lambda q:np.interp(s,d,np.r_[q,q[:1]])
        self.x,self.y,self.z,self.r,self.tilt=[self.blur(f(q),w) for q,w in ((p[:,0],1.5),(p[:,1],1.5),(p[:,2],5),(radius,6),(tilt,6))]
        dx,dy=[(np.roll(q,-1)-np.roll(q,1))/(2*self.step) for q in (self.x,self.y)]
        th=np.unwrap(np.arctan2(dy,dx));self.th=th
        turn=(np.roll(th,-1)-np.roll(th,1)+math.pi)%math.tau-math.pi
        self.k=self.blur(turn/(2*self.step),5)
    def blur(self,q,width):
        w=np.hanning(max(1,int(width/self.step))+2)[1:-1];w/=w.sum();h=len(w)//2
        return np.convolve(np.r_[q[-h-1:],q,q[:h+1]],w,'same')[h+1:h+1+len(q)]
    def at(self,q,s):
        a=getattr(self,q);return np.interp(np.mod(s,self.total),np.r_[self.s,self.total],np.r_[a,a[0]])
    def heading(self,s):return float(self.th[int(round((s%self.total)/self.step))%self.n])
    def side(self,s):
        t=self.heading(s);return np.array([-math.sin(t),math.cos(t),0.])
    def spot(self,s,d=0,h=0):return np.array([self.at('x',s),self.at('y',s),self.at('z',s)+h])+self.side(s)*d
    def find(self,p,level=1.):
        """(distance along the road, offset to the left) of the closest place."""
        e=np.hypot(self.x-p[0],self.y-p[1])+level*np.abs(self.z-p[2]);i=int(e.argmin());s=float(self.s[i])
        return s,float((np.array([p[0],p[1],0])-[self.x[i],self.y[i],0])@self.side(s))

class Path(Line):
    """A shortcut: a line with two ends, sampled like the road."""
    def __init__(self,points,radius,tilt):
        p=np.array(points,float);d=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0)[:,:2].T))];self.total=T=float(d[-1]);self.raw=p
        if T<20:raise ValueError('This shortcut is too short')
        self.n=m=round(T/STEP)+1;self.step=T/(m-1);self.s=s=np.arange(m)*self.step
        self.x,self.y,self.z,self.r,self.tilt=[self.blur(np.interp(s,d,q),w) for q,w in ((p[:,0],1.5),(p[:,1],1.5),(p[:,2],5),(radius,6),(tilt,6))]
        self.th=np.unwrap(np.arctan2(np.gradient(self.y,self.step),np.gradient(self.x,self.step)));self.k=self.blur(np.gradient(self.th,self.step),5)
    def blur(self,q,width):
        # Mirrored around the ends, so they stay where they are.
        w=np.hanning(max(1,int(width/self.step))+2)[1:-1];w/=w.sum();h=len(w)//2
        return np.convolve(np.r_[2*q[0]-q[h+1:0:-1],q,2*q[-1]-q[-2:-h-3:-1]],w,'same')[h+1:h+1+len(q)]
    def at(self,q,s):return np.interp(s,self.s,getattr(self,q))
    def heading(self,s):return float(self.th[min(self.n-1,max(0,int(round(s/self.step))))])

def curve_line(o,closed=True):
    if o.type!='CURVE' or not o.data.splines:raise ValueError('The road must be a curve')
    k=o.data.splines[0];M=o.matrix_world;pts=[];rad=[];tilt=[]
    if len(o.data.splines)>1:raise ValueError('Keep the road one single line')
    if not closed:
        if k.use_cyclic_u or k.type!='BEZIER' or len(k.bezier_points)<2:raise ValueError('A shortcut is a Bezier line with two ends')
        q=k.bezier_points
        for a,b in zip(q,q[1:]):
            c=interpolate_bezier(M@a.co,M@a.handle_right,M@b.handle_left,M@b.co,33)
            for i,p in enumerate(c if b==q[-1] else c[:-1]):
                t=i/32;t=t*t*(3-2*t);pts.append(p[:]);rad.append(a.radius+(b.radius-a.radius)*t);tilt.append(a.tilt+(b.tilt-a.tilt)*t)
        return Path(pts,rad,tilt)
    return Line(*curve_points(o))
def curve_points(o):
    """Points, radius and tilt along a closed road curve, about 32 to a segment."""
    k=o.data.splines[0];M=o.matrix_world;pts=[];rad=[];tilt=[]
    if not k.use_cyclic_u:raise ValueError('Close the road into a loop. Select it, press Tab, then Alt + C.')
    if k.type=='BEZIER':
        q=k.bezier_points
        if len(q)<4:raise ValueError('The road needs at least four points')
        for a,b in zip(q,[*q[1:],q[0]]):
            c=interpolate_bezier(M@a.co,M@a.handle_right,M@b.handle_left,M@b.co,33)[:-1]
            for i,p in enumerate(c):
                t=i/32;t=t*t*(3-2*t);pts.append(p[:]);rad.append(a.radius+(b.radius-a.radius)*t);tilt.append(a.tilt+(b.tilt-a.tilt)*t)
    elif k.type=='POLY':
        for p in k.points:pts.append((M@p.co.to_3d())[:]);rad.append(p.radius);tilt.append(p.tilt)
    else:raise ValueError('Set the road curve to Bezier')
    return pts,rad,tilt

# ---------------------------------------------------------------- road sections lifted from a course
def sections(root):
    """Placed road sections: the object, its data and its centre line on the map."""
    out=[]
    for o in root.all_objects:
        if o.get('sf_key')!='piece' or 'sf_section' not in o:continue
        d=json.loads(o['sf_section']);M=o.matrix_world
        out.append(dict(o=o,d=d,C=np.array([(M@Vector(p))[:] for p in d['centre']])))
    return out
def smooth(t):t=min(1.,max(0.,t));return t*t*(3-2*t)
BLEND=25        # road on each side of a section that leans towards its ends
def road_line(root,road):
    """The road curve, bent into every placed section so that it runs along the section's own centre line."""
    pts,rad,tilt=curve_points(road);secs=sections(root)
    if not secs:return Line(pts,rad,tilt)
    P=np.array(pts,float);R=np.array(rad,float);K=np.array(tilt,float);lock=np.zeros(len(P),bool);width=road.sf_bit.width
    for sec in secs:
        C=sec['C'];n=len(P);name=sec['o'].name
        def near(q):e=np.hypot(*(P[:,:2]-q[:2]).T)+.3*np.abs(P[:,2]-q[2]);e[lock]=1e9;return e
        e0=near(C[0]);i0=int(e0.argmin())
        # The end is looked for ahead of the start only: a section that curls more than the road around it
        # can end beside a part of the road that comes before it.
        ahead_=np.r_[0,np.cumsum(np.linalg.norm(np.diff(np.roll(P,-i0,0)[:,:2],axis=0),axis=1))];long_=np.linalg.norm(np.diff(C[:,:2],axis=0),axis=1).sum()
        e1=np.roll(near(C[-1]),-i0);e1[(ahead_<.2*long_)|(ahead_>2.5*long_+60)]=1e9;i1=(int(e1.argmin())+i0)%n
        if min(e0[i0],e1[(i1-i0)%n])>60:raise ValueError(f'The road line is far from {name}. Move the section onto the road, or the road to it')
        ahead=P[(i0+3)%n]-P[(i0-3)%n];own=C[min(5,len(C)-1)]-C[0]
        if ahead[:2]@own[:2]<0:raise ValueError(f'{name} faces against the road. Select it and press R, Z, 180, Enter')
        k=(i1-i0)%n
        if k>.8*n or k<2:raise ValueError(f'{name} is longer than the road around it. Make the road line longer')
        P,R,K,lock=[np.roll(a,-i0,0) for a in (P,R,K,lock)]
        if lock[:k+1].any():raise ValueError(f'{name} overlaps another section')
        h=sec['d']['halves'];r0,r1=sum(h[0])/width,sum(h[1])/width;f=np.linspace(0,1,len(C))
        O,RO,KO,LO=P[k+1:].copy(),R[k+1:].copy(),K[k+1:].copy(),lock[k+1:]
        if len(O)>1:
            step=np.r_[0,np.cumsum(np.linalg.norm(np.diff(np.r_[C[-1:],O,C[:1]],axis=0)[:,:2],axis=1))]
            after=step[1:-1];before=step[-1]-step[1:-1]
            back=C[-1]-C[max(0,len(C)-6)];back/=max(1e-6,np.hypot(*back[:2]));fore=C[min(5,len(C)-1)]-C[0];fore/=max(1e-6,np.hypot(*fore[:2]))
            # Heights take longer to meet than places: about 8 units of road per unit of height.
            room=step[-1]/2.2;far1=min(room,max(BLEND,8*abs(O[0][2]-C[-1][2])));far0=min(room,max(BLEND,8*abs(O[-1][2]-C[0][2])))
            # The farther the road runs beside the section's own line, the longer it takes to swing onto it:
            # about 5 units of road per unit to the side, up to 50. A short swing kinked the road and riders stuck there.
            def aside(base,d,dist):
                near_=dist<2*BLEND
                return float(np.abs((O[near_,:2]-base[:2])@np.array([-d[1],d[0]])).max()) if near_.any() else 0
            b1=min(room,2*BLEND,max(BLEND,5*aside(C[-1],back,after)));b0=min(room,2*BLEND,max(BLEND,5*aside(C[0],fore,before)))
            for j in range(len(O)):
                if LO[j]:continue
                w1,w0=smooth(1-after[j]/b1),smooth(1-before[j]/b0);s_=w0+w1
                if s_>1:w0,w1=w0/s_,w1/s_
                z1,z0=smooth(1-after[j]/far1),smooth(1-before[j]/far0);s_=z0+z1
                if s_>1:z0,z1=z0/s_,z1/s_
                z=O[j][2]*(1-z0-z1)+C[-1][2]*z1+C[0][2]*z0
                O[j]=O[j]*(1-w0-w1)+(C[-1]+back*after[j])*w1+(C[0]-fore*before[j])*w0;O[j][2]=z
                RO[j]=RO[j]*(1-w0-w1)+r1*w1+r0*w0;KO[j]*=1-w0-w1
        P=np.r_[C,O];R=np.r_[r0+(r1-r0)*f,RO];K=np.r_[np.zeros(len(C)),KO];lock=np.r_[np.ones(len(C),bool),LO]
    return Line(P,R,K)
def cuts(line,secs):
    """Where the sections lie along the road: start, length, end, trail half widths at both ends."""
    out=[]
    for sec in secs:
        a,b=line.find(sec['C'][0],.3)[0],line.find(sec['C'][-1],.3)[0];h=sec['d']['halves']
        out.append(dict(s=a,end=b,length=(b-a)%line.total,h0=h[0],h1=h[1],sec=sec))
    return out
def surface(o,rideable=False):
    """Find the snow of a placed section above or below a point, or only the snow sleds ride on."""
    M=o.matrix_world;g=o.data.attributes[remodel.GROUND].data
    return remodel.Ground([M@v.co for v in o.data.vertices],[tuple(p.vertices) for p in o.data.polygons if not rideable or g[p.index].value==1])

# ---------------------------------------------------------------- shape
# Beyond the rideable edge: four (distance, height) points per style.
OUT=dict(high=((1.1,1.5),(2.1,6.5),(3.4,11),(7.5,12)),ice=((1.3,1.3),(2.3,7),(3.2,12.5),(7.5,14)),low=((1.2,.9),(2.6,2.4),(5,2.6),(8,-1.5)),
         ledge=((.8,.9),(1.4,.95),(1.7,-1.6),(1.8,-3.4)),open=((5,.25),(8,2),(12,7.5),(17,8.5)),forest=((1.1,1.5),(1.6,4.9),(1.9,8.9),(2.2,12.9)),cave=((1.,1.7),(1.2,5.2),None,None))
SHADE=dict(high=(1,1,.94,.8,.92,1.04),ice=(.96,.9,.8,.7,.82,1.04),low=(1,1,.97,.95,1,1),ledge=(1,1,.97,.95,.8,.7),open=(1,1,1,.96,.84,1.02),forest=(1,1,1,1.07,1.12,1.45),cave=(.64,.57,.5,.42,.36,.3))

class Shape:
    """Everything the pieces do to the plain road."""
    def __init__(self,line,width,bits,style,grain=6,cuts=()):
        self.line=line;self.cuts=list(cuts);self.grain=grain;self.narrow=width<=8      # the groomed trail fills a narrow road, which saves a strip of faces
        self.half=width/2;self.style=style;T=line.total
        self.bits=[];self.hard=[]
        for b,s in bits:
            q=dict(kind=b.kind,s=s,length=max(.5,b.length),height=b.height,gap=b.gap if b.kind=='jump' else 0,depth=b.depth,side=b.side,style=b.style,amount=b.amount);self.bits.append(q)
        self.start=next((b['s'] for b in self.bits if b['kind']=='start'),0.)
        self.mouths=[]       # where shortcuts meet the road: middle, half length, side, hidden
    def cut(self,s,margin=0.):
        """The section this place lies in, if any."""
        T=self.line.total
        return next((c for c in self.cuts if (s-c['s']+margin)%T<=c['length']+2*margin),None)
    def mouth(self,s,j,slack=.12):
        return next((m for m in self.mouths if m['j']==j and abs(self.rel(s,m))<=m['half']+slack),None)
    def rel(self,s,b):
        T=self.line.total;return (s-b['s']+T/2)%T-T/2
    def of(self,kind):return [b for b in self.bits if b['kind']==kind]
    def rise(self,s):
        h=0.
        for b in self.bits:
            u=self.rel(s,b);L,H=b['length'],b['height']
            if b['kind']=='jump':
                if -L<u<=0:h+=H*((u+L)/L)**2
                elif 0<u<b['gap']:h-=b['depth']
            elif b['kind']=='table':
                # Up, across the top, and down again.
                t=min(1,max(0,(L/2-abs(u))/(L*.3)));h+=H*t*t*(3-2*t)
            elif b['kind']=='rollers' and abs(u)<L/2:h+=H*math.sin(math.pi*3*(u/L+.5))**2
        return h
    def halves(self,s):
        """Rideable width to the left and right."""
        w=self.half*float(self.line.at('r',s));out=[w,w]
        for b in self.bits:
            u=abs(self.rel(s,b));L=b['length']
            if b['kind']=='start':
                # Four sleds stand side by side here.
                t=min(1,max(0,(34-u)/14));t=t*t*(3-2*t);out=[q+max(0,6.4-q)*t for q in out]
            if b['kind']=='split':
                t=min(1,max(0,(L/2+7-u)/7));t=t*t*(3-2*t);out=[q+max(0,6.6-q)*t for q in out]
        T=self.line.total
        for c in self.cuts:
            # A section keeps its own width, and the road around it grows or shrinks to meet it.
            u=(s-c['s'])%T
            if u<=c['length']:f=u/max(c['length'],1e-6);return [a*(1-f)+b*f for a,b in zip(c['h0'],c['h1'])]
            for gap,h in ((u-c['length'],c['h1']),(T-u,c['h0'])):
                t=smooth(1-gap/16)
                if t>0:out=[q*(1-t)+v*t for q,v in zip(out,h)]
        for b in self.of('pinch'):
            u=abs(self.rel(s,b));L=b['length'];t=min(1,max(0,(L/2+3-u)/5));t=t*t*(3-2*t)
            for j,side in enumerate(('left','right')):
                if b['side'] in ('both',side):out[j]=max(1.6,out[j]*(1-b['amount']*t))
        return out
    def island(self,s):
        """Half width and height of ice in the middle of the road."""
        for b in self.of('split'):
            u=abs(self.rel(s,b))/(b['length']/2)
            if u<1:return 2*(1-u*u)+.12,b['height']*(1-u**4)     # pointed, so sleds glance off
        return None
    def walls(self,s,j):
        """Profile and style of one side, blended between neighbouring banks."""
        w=self.halves(s)[j];k='cave' if self.inside(s) else None
        want=[(self.style,1.)]
        if not k:
            for b in self.of('banks'):
                if b['side'] not in ('both',('left','right')[j]):continue
                t=min(1,max(0,(b['length']/2+8-abs(self.rel(s,b)))/16));t=t*t*(3-2*t)
                if t>0:want=[(q,a*(1-t)) for q,a in want]+[(b['style'],t)]
            p=np.array([sum(a*OUT[q][i][0] for q,a in want) for i in range(4)]);h=np.array([sum(a*OUT[q][i][1] for q,a in want) for i in range(4)])
            # On a jump the kerb must not be lower than the snow it holds.
            return np.r_[[.7*w,w],w+p],np.r_[[0,.06],h],max(want,key=lambda q:q[1])[0]
        H=next(b['height'] for b in self.of('cave') if abs(self.rel(s,b))<=b['length']/2)
        return np.array([.7*w,w,w+1,w+1.2,.62*w,0]),np.array([0,.2,1.8,.55*H,.93*H,H]),'cave'
    def inside(self,s):return any(abs(self.rel(s,b))<=b['length']/2 for b in self.of('cave'))
    def stations(self):
        T=self.line.total;must=set();hard=set()
        for b in self.bits:
            s,L=b['s'],b['length'];k=b['kind']
            if k=='jump':
                must|={s-L,s-L*.66,s-L*.33};hard|={s}
                if b['gap']:hard|={s+b['gap']}
            elif k=='table':must|={s-L/2,s-L*.35,s-L*.2,s+L*.2,s+L*.35,s+L/2}
            elif k=='rollers':must|={s+L*(i/12-.5) for i in range(13)}
            elif k=='split':must|={s+L/2*q for q in (-1,-.7,-.35,0,.35,.7,1)}      # the ends must survive, or the ice trails off along the road
            elif k=='pinch':must|={s+q for q in (-L/2-3,-L/2,L/2,L/2+3)}
            elif k=='banks':must|={s+e*(L/2+q) for e in (-1,1) for q in (-8,0,8)}
            elif k=='cave':hard|={s-L/2,s+L/2}
        for m in self.mouths:must|={m['s']-m['half']-1.6,m['s']-m['half'],m['s']+m['half'],m['s']+m['half']+1.6}
        out=[];eps=.06
        for q in hard:out+=[((q-eps)%T,2),((q+eps)%T,2)]
        for q in must:
            if all(abs((q%T)-a)>.8 for a,_ in out):out.append((q%T,1))
        out=sorted(out);keep=[]
        for q,r in out:
            if keep and r==1 and q-keep[-1]<.8:continue
            keep.append(q)
        # Sections end on a station of their own and need none inside.
        for c in self.cuts:keep=[q for q in keep if (q-c['s']+.8)%T>c['length']+1.6]
        if self.cuts:keep=sorted(keep+[q%T for c in self.cuts for q in (c['s'],c['end'])])
        if not keep:keep=[0.]
        full=[]
        for a,b in zip(keep,[*keep[1:],keep[0]+T]):
            if b-a<=2*eps+.01:full.append(a);continue
            inside=self.cut((a+b)/2)
            if inside and abs((a-inside['s']+T/2)%T-T/2)<.02:full.append(a);continue
            c=max(1,math.ceil((b-a)/self.grain-.1));full+=[a+(b-a)*i/c for i in range(c)]
        return np.array(sorted(q%T for q in full))

class Way:
    """A shortcut: a narrow trail that leaves the road and joins it again."""
    def __init__(self,shape,line,width,style,hidden):
        self.shape=shape;self.line=line;self.width=width;self.style=style;road=shape.line
        s=line.s[::2];self.s=s;near=[road.find(line.spot(q),.3) for q in s];self.near=near
        edge=np.array([shape.halves(a)[0 if d>0 else 1] for a,d in near]);away=np.abs([d for _,d in near])-edge
        if away[0]>2 or away[-1]>2:raise ValueError('Bring both ends of the shortcut onto the road')
        out=np.flatnonzero(away>1.1)
        if not len(out):raise ValueError('This shortcut never leaves the road')
        self.leave,self.join=float(s[out[0]]),float(s[out[-1]])
        for end,first in ((self.leave,True),(self.join,False)):
            # How much of the road's edge the trail crosses, measured with both of its own edges.
            hits=[];j=0 if road.find(line.spot(end),.3)[1]>0 else 1
            for q in np.arange(max(0,end-14),min(line.total,end+14),.25):
                for e in (-1,1):
                    a,d=road.find(line.spot(q,e*(self.half(q)+.3)),.3);w=shape.halves(a)[0 if d>0 else 1]
                    if (d>0)==(j==0) and w-.2<abs(d)<w+2.4:hits.append(shape.rel(a,dict(s=road.find(line.spot(end),.3)[0])))
            lo,hi=min(hits),max(hits);c=road.find(line.spot(end),.3)[0]
            shape.mouths.append(dict(s=(c+(lo+hi)/2)%road.total,half=(hi-lo)/2+.2,j=j,hidden=hidden))
    def crosses(self,corners):
        L=self.line
        for p in (*corners,np.mean(corners,0)):
            i=int(np.hypot(L.x-p[0],L.y-p[1]).argmin());s=float(L.s[i])
            if self.leave<s<self.join and math.hypot(L.x[i]-p[0],L.y[i]-p[1])<self.half(s)+.5 and -1<p[2]-self.height(s)<12:return True
        return False
    def half(self,s):return self.width/2*float(self.line.at('r',s))
    def surface(self,a,d):
        """Height of the road at distance a and offset d, as the road's own mesh has it."""
        L=self.shape.line;bank=float(np.clip(float(L.at('k',a))*5.5,-.13,.13))+float(L.at('tilt',a));w=self.shape.halves(a)[0 if d>0 else 1]
        return float(L.at('z',a))+self.shape.rise(a)-math.copysign(1,d)*math.copysign(1,bank)*min(abs(bank),.35)*min(abs(d),w+1)
    def height(self,s):
        """On the road, the road's height. Behind it, the curve's, with a smooth start."""
        road=self.shape.line
        if s<=self.leave or s>=self.join:return self.surface(*road.find(self.line.spot(s),.3))
        z=float(self.line.at('z',s));reach=min(16,(self.join-self.leave)/2)
        for end,u in ((self.leave,s-self.leave),(self.join,self.join-s)):
            t=min(1,max(0,1-u/reach));z+=(self.surface(*road.find(self.line.spot(end),.3))-float(self.line.at('z',end)))*t*t*(3-2*t)
        return z
    def build(self,M,tex,sets,turned,notes,ST,profile):
        L=self.line;road=self.shape.line;n=max(6,round(L.total/self.shape.grain*1.2));q=np.linspace(0,L.total,n+1)
        out=OUT[self.style] if self.style not in TALL else OUT[self.style][:3];side=strips(self.style)[2:2+len(out)];rows=[];tint=SHADE[self.style]
        for a,(s,d) in zip(self.s,self.near):
            if self.leave+12<a<self.join-12 and abs(d)<self.shape.halves(s)[0 if d>0 else 1]+self.half(a)+3.8 and abs(float(road.at('z',s))-self.height(a))<14:
                notes.append(('This shortcut runs too close to the road',L.spot(a).tolist()));break
        if max(abs(L.k))*(self.width/2+.8)>1:notes.append(('This shortcut bends too tightly for its width',L.spot(float(L.s[np.abs(L.k).argmax()])).tolist()))
        def vert(s,d,h,t):
            p=L.spot(s,d);a,b=road.find(p,.3)
            # Level with the road while on it, so nothing sticks out of the snow.
            z=self.height(s) if abs(b)>self.shape.halves(a)[0 if b>0 else 1]+1.1 else self.surface(a,b)
            return M.vert(np.r_[p[:2],z+h],t)
        for s in q:
            w=self.half(s);row={0:vert(s,0,0,1)}
            for sg in (1,-1):
                row[sg]=vert(s,sg*w,.04,1)
                for i,(d,h) in enumerate(out):row[sg*(i+2)]=vert(s,sg*(w+d),h,tint[i+2])
            rows.append(row)
        def covered(k,floor):
            """Faces on the road, or in front of its walls, are left out."""
            p=np.mean([M.V[i] for i in k],0);a,d=road.find(p,.3);j=0 if d>0 else 1;w=self.shape.halves(a)[j];up=p[2]-self.surface(a,d)
            if abs(up)>15:return False
            if floor:return abs(d)<w-1.2
            x,h=profile[int(np.abs((ST-a+road.total/2)%road.total-road.total/2).argmin())][j]
            return abs(d)<max(w+1.1,float(np.interp(up,np.maximum.accumulate(h[2:]),x[2:])))
        for i in range(n):
            a,b=rows[i],rows[i+1];mid=L.spot((q[i]+q[i+1])/2,0,4);mid[2]+=self.height((q[i]+q[i+1])/2)-L.at('z',(q[i]+q[i+1])/2)
            for sg in (1,-1):
                k=(a[0],b[0],b[sg],a[sg])
                if not covered(k,True):M.face(k,sets['trail'][0 if sg>0 else 1],(0,0,1),1,0,turned=turned,split=i&1,floor=True,span=halfspan(sets,0 if sg>0 else 1))
                for e,(name,ground,grip) in enumerate(side):
                    k=(a[sg*(e+1)],b[sg*(e+1)],b[sg*(e+2)],a[sg*(e+2)])
                    if not covered(k,False):M.face(k,tex(name,i*sg),(0,0,1) if not e else mid-np.mean([M.V[t] for t in k],0),ground,grip,split=i&1)

# ---------------------------------------------------------------- mesh
SHELL=('high','ice','forest')  # walls that can hide a shortcut
LOOKOUT=('ledge','low')      # banks you can see the sea over
TALL=('high','ice')          # walls nobody looks down on, so they need no top
FAR=36                       # about as far as the game draws
class Maker:
    def __init__(self,like):
        self.V=[];self.tint=[];self.F=[];self.tex=[];self.uv=[];self.ground=[];self.grip=[];self.src=[];self.like=like;self.seen={}
    def vert(self,p,tint=1.):
        self.V.append(tuple(map(float,p)));self.tint.append(tint);return len(self.V)-1
    def face(self,k,tex,toward,ground=0,grip=0,turned=False,split=0,floor=False,span=(0,1)):
        """Four corners, bottom left, bottom right, top right, top left. Drawn towards `toward`.
        `span` is the part of the picture from bottom to top: half a trail picture for half the trail."""
        q=[(x,span[0]+(span[1]-span[0])*y) for x,y in ((0,0),(1,0),(1,1),(0,1))]
        if not floor:
            # Pictures of the game have their top at V 0, and read from left to right for whoever looks at
            # the wall. Trees and neighbouring pictures give it away when they are upside down or mirrored.
            a,b,c,d=[np.array(self.V[i]) for i in k];right=np.cross((0,0,1),np.asarray(toward,float))
            q=[(x if (b-a+c-d)@right>=0 else 1-x,1-y) for x,y in q]
        if turned:q=[t[::-1] for t in q]
        for t in (((0,1,2),(0,2,3)) if not split else ((0,1,3),(1,2,3))):
            a,b,c=[np.array(self.V[k[i]]) for i in t];n=np.cross(b-a,c-a)
            if n@n<1e-5:continue
            t=list(t)
            # The game draws the side Blender calls the back.
            if n@np.asarray(toward,float)>0:t=[t[0],t[2],t[1]]
            self.F.append([k[i] for i in t]);self.tex.append(tex);self.uv.append([q[i] for i in t])
            self.ground.append(ground);self.grip.append(grip);self.src.append(self.like[tex])
    def patch(self,p,tex,toward,tint=.9,**k):
        t=[tint]*4 if np.isscalar(tint) else tint
        # Patches that meet share their corners. Points cost the console memory.
        def corner(a,b):
            at=(*(round(float(q),2) for q in a),round(b,1))
            if at not in self.seen:self.seen[at]=self.vert(a,b)
            return self.seen[at]
        self.face([corner(a,b) for a,b in zip(p,t)],tex,toward,**k)

SEAM=16         # road behind a section end that bends towards its height
ZIP=1.2         # gap between the road and a section, closed by a strip that meets every point of the section's cut
def seams(shape,M,ST,rows,centre):
    """Where the road meets a section, its banks reach out to the section's cut edge and its points sit on the
    section's own snow, cut straight across. Both fade out over SEAM units of road."""
    L=shape.line;T=L.total
    for c in shape.cuts:
        ground=surface(c['sec']['o']);ride=surface(c['sec']['o'],True)
        for at,inward in ((c['s'],1),(c['end'],-1)):
            i=int(np.abs((ST-at+T/2)%T-T/2).argmin());f=np.array([math.cos(L.heading(at)),math.sin(L.heading(at)),0.]);n=L.side(at)
            reach=c['sec']['d']['edges'][0 if inward>0 else 1];Wm=c['sec']['o'].matrix_world
            at_,dir_=c['sec']['d']['planes'][0 if inward>0 else 1];cp=np.array(Wm@Vector(at_));cn=np.array(Wm.to_3x3()@Vector(dir_))
            near=[]
            for r in range(len(ST)):
                gap=((at-ST[r]) if inward>0 else (ST[r]-at))%T
                if gap<SEAM:near.append((r,smooth(1-gap/SEAM)))
            # The last row lies on the section's cut, which may face a little differently from the road.
            # The rows behind it shift as far, less and less.
            # It stops ZIP short of the cut, and a strip of faces closes the gap point for point.
            shift={q:((cp-cn*ZIP-np.array(M.V[v]))@cn)/(f@cn) for q,v in enumerate(rows[i][0]) if v is not None}
            for r,t in near:
                g=np.array([math.cos(L.heading(ST[r])),math.sin(L.heading(ST[r])),0.]);done=set()
                for q,v in enumerate(rows[r][0]):
                    if v is None or v in done or q not in shift:continue
                    done.add(v);M.V[v]=tuple(np.array(M.V[v])+g*shift[q]*t)
            # Banks wider or narrower than the section's snow lean in or out to its edge.
            for r,t in near:
                row=rows[r][0];m=L.side(ST[r]);w=shape.halves(ST[r])
                for j,sg in ((0,1),(1,-1)):
                    out=[row[8+sg*(q+3)] for q in range(2,6) if row[8+sg*(q+3)] is not None]
                    if not out:continue
                    d=[float((np.array(M.V[v])-centre[r])@(m*sg)) for v in out];far=max(d)
                    if far<=w[j]+.1:continue
                    k=(reach[j]-w[j])/(far-w[j])
                    for v,x in zip(out,d):
                        if x<=w[j]:continue
                        move=(w[j]+(x-w[j])*k-x)*t;M.V[v]=tuple(np.array(M.V[v])+m*sg*move)
            row=rows[i][0];got={}
            for q,v in enumerate(row):
                if v is None or q in got:continue
                # The trail meets the section's rideable snow only: on a narrow trail between ice walls a point
                # just off the middle found the wall and raised the road 8 units into a step.
                p=np.array(M.V[v]);d=float((p-centre[i])@n);trail=abs(d)<=max(shape.halves(at))+1
                z=(ride if trail else ground).near(Vector(p+cn*(ZIP+.3)))
                got[q]=(d,None if z is None else z-p[2])
            hits=[(d,dz) for d,dz in got.values() if dz is not None]
            if not hits:continue
            delta={q:dz if dz is not None else min(hits,key=lambda h:abs(h[0]-d))[1] for q,(d,dz) in got.items()}
            for r,t in near:
                done=set()
                for q,v in enumerate(rows[r][0]):
                    if v is None or v in done or q not in delta:continue
                    done.add(v);x,y,z=M.V[v];M.V[v]=(x,y,z+delta[q]*t)
            # The strip: the road's last row and the section's own points on its cut, joined in order across.
            So=c['sec']['o'];Sw=So.matrix_world;side=np.array([-cn[1],cn[0],0.])
            rim=sorted({tuple(np.round((Sw@v.co)[:],4)) for v in So.data.vertices if abs((np.array((Sw@v.co)[:])-cp)@cn)<.02 and np.linalg.norm(np.array((Sw@v.co)[:])-cp)<40},key=lambda p:np.array(p)@side)
            A=sorted({v for v in rows[i][0] if v is not None},key=lambda v:np.array(M.V[v])@side);B=[M.vert(p,1.) for p in rim]
            if len(A)<2 or len(B)<2:continue
            la=lambda v:float(np.array(M.V[v])@side);a=b=0
            while a<len(A)-1 or b<len(B)-1:
                if b==len(B)-1 or (a<len(A)-1 and la(A[a+1])<=la(B[b+1])):k=(A[a],A[a+1],B[b]);a+=1
                else:k=(A[a],B[b+1],B[b]);b+=1
                P=np.array([M.V[q] for q in k]);up=abs(np.cross(P[1]-P[0],P[2]-P[0])[2])>.25*np.linalg.norm(np.cross(P[1]-P[0],P[2]-P[0]))
                M.face((*k,k[2]),'SN01',(0,0,1),1 if up else 0,0,floor=True)

def halfspan(sets,j):
    """Which part of the trail picture runs from the middle of the trail to its edge. Where both halves of the
    trail have the same picture, it is one whole trail, faded at both edges (HP01 on Hard Pack): each half takes
    its half of it, or the trail shows two sets of tracks. A pair of pictures (HP01 and HP02 on Glacial Grind)
    is a left and a right half, one each."""
    if sets['trail'][0]!=sets['trail'][1]:return (0,1)
    return (.5,0) if j==0 else (.5,1)

def strips(style):
    """(texture set, rideable, grip) of the six quads from the middle outwards."""
    floor=[('trail',1,0),('snow',1,0)]
    return floor+dict(high=[('snow',1,1),('wall',0,0),('upper',0,0),('top',0,0)],ice=[('edge',1,0),('blue',0,0),('upper',0,0),('top',0,0)],
        low=[('snow',1,1),('snow',0,0),('snow',0,0),('snow',0,0)],ledge=[('snow',1,1),('snow',0,0),('drip',0,0),('cliff',0,0)],
        open=[('snow',1,1),('snow',1,1),('wall',0,0),('top',0,0)],forest=[('snow',1,1),('foot',0,0),('mid',0,0),('tips',0,0)],cave=[('blue',1,1),('blue',0,0),('dark',0,0),('roof',0,0)])[style]

def make(shape,sets,like,turned,sea,level,ways=(),seed=7):
    L=shape.line;T=L.total;ways=[Way(shape,*w) for w in ways];rng=np.random.default_rng(seed);M=Maker(like)
    ST=shape.stations();NS=len(ST);UP=(0,0,1);notes=[]
    noise=[[rng.uniform(-1,1,max(4,int(T/5))) for _ in range(6)] for _ in range(2)]
    def rough(j,i,s):
        a=noise[j][i];return float(np.interp(s/T*len(a),np.arange(len(a)+1),np.r_[a,a[:1]]))
    tex=lambda name,i:'SN01' if name=='snow' else sets[name][i%len(sets[name])]
    centre=np.array([L.spot(s) for s in ST]);rise=np.array([shape.rise(s) for s in ST]);half=np.array([shape.halves(s) for s in ST])
    along=lambda i:np.minimum(np.abs(ST-ST[i]),T-np.abs(ST-ST[i]))
    rows=[];profile=[];over=np.zeros((NS,2),bool)
    for b in shape.of('jump'):
        if b['gap'] and max(abs(float(L.at('k',b['s']+q))) for q in range(-25,int(b['gap'])+8))>1/24:notes.append(('This chasm is too close to a bend. Riders may be too slow to clear it',L.spot(b['s']).tolist()))
    for i,s in enumerate(ST):
        c=centre[i]+[0,0,rise[i]];n=L.side(s);k=float(L.k[int(s/L.step)%L.n])
        bank=float(np.clip(k*5.5,-.13,.13))+float(L.at('tilt',s))
        isle=shape.island(s);cave=shape.inside(s)
        far=along(i)>30;rel=centre-centre[i];gap=np.hypot(rel[:,0],rel[:,1]);dz=rel[:,2]
        profile.append([None,None]);row=[None]*17;row[8]=M.vert(c+[0,0,isle[1] if isle else 0],.8 if isle else (.66 if cave else 1));styles=[]
        for j in (0,1):
            sg=1 if j==0 else -1;d,h,style=shape.walls(s,j);styles.append(style);w=half[i][j]
            lat=rel@(n*sg)
            if k*sg>.01 and style!='cave':
                # The inside of a bend has less room the tighter it is.
                if 1/abs(k)<w+.8:notes.append(('This bend is too tight for the width of the road',c.tolist()))
                reach=max(.3,.92/abs(k)-w)
                if d[5]-w>reach:d[2:]=w+(d[2:]-w)*reach/(d[5]-w)
            # Share the space with roads beside this one, and stay under roads that cross above.
            beside=far&(abs(dz)<9)&(lat>0)&(gap<45)
            if beside.any() and style!='cave':
                room=gap[beside].min()/2
                if room<w+.5:notes.append(('Two parts of the road are too close together',c.tolist()))
                reach=max(.3,room-w)
                if d[5]-w>reach:d[2:]=w+(d[2:]-w)*reach/(d[5]-w)
            above=far&(dz>=5)&(gap<24)
            if above.any():
                h=np.minimum(h,max(.9,dz[above].min()-3.2))
                if style=='cave':notes.append(('A cave runs under another part of the road',c.tolist()))
            below=far&(dz<=-5)&(gap<19)
            over[i][j]=below.any()
            gate=shape.mouth(s,j)
            if gate:h=h.copy();h[2]=min(h[2],.12)
            profile[i][j]=(d,h)
            # Ice in the middle: two extra points that otherwise rest on the centre line.
            for e,(a,b) in enumerate(((.62,.93),(1.,.0))):
                p=c+n*sg*(isle[0]*a if isle else 0)+[0,0,isle[1]*b if isle else 0]
                row[8+sg*(e+1)]=M.vert(p,.72 if isle else (.66 if cave else 1)) if isle else row[8]
            for q in range(6):
                g=rough(j,q,s)*(0,0,.12,.5,.9,.7)[q]*(0 if style=='ledge' else .5 if style=='cave' else 1)
                dd=d[q]+(g*.5 if q>2 and style!='cave' else 0);hh=h[q]+g
                if gate and q==2:dd,hh=d[q],h[q]
                if style=='cave' and q==5:hh=h[q]+rough(0,5,s)*.4
                if above.any():hh=min(hh,h[q])
                tilt=-sg*math.copysign(1,bank)*min(abs(bank),.35)*min(dd,w+1) if style!='cave' or q<3 else 0
                # Walls stand on the plain road, so a jump or chasm in front of them leaves no hole.
                lift=rise[i] if q<2 else max(0,rise[i]) if q==2 else 0
                if q==0 and shape.narrow:continue
                row[8+sg*(q+3)]=M.vert(centre[i]+n*sg*dd+[0,0,hh+tilt+lift],SHADE[style][q])
            if shape.narrow:row[8+sg*3]=row[8+sg*4]
        rows.append((row,styles))
    seams(shape,M,ST,rows,centre)
    gone=[bool(shape.cut((s+((ST[(i+1)%NS]-s)%T)/2)%T,-.01)) for i,s in enumerate(ST)]      # the stretch to the next station lies in a section
    for i in range(NS):
        if gone[i]:continue
        a,b=rows[i],rows[(i+1)%NS];s=ST[i];length=(ST[(i+1)%NS]-s)%T;sharp=length<.2
        mid=(centre[i]+centre[(i+1)%NS])/2+[0,0,max(rise[i],rise[(i+1)%NS])+3]
        step=rise[(i+1)%NS]-rise[i];flat=np.array([math.cos(L.heading(s)),math.sin(L.heading(s)),0.])
        for j in (0,1):
            sg=1 if j==0 else -1;style=a[1][j] if not sharp else b[1][j]
            # Trees that sink to a ledge would lie flat under the snow and flicker through it.
            if {a[1][j],b[1][j]}=={'forest','ledge'}:style='ledge'
            run=[(8,9 if sg>0 else 7,'isle'),(9 if sg>0 else 7,10 if sg>0 else 6,'isle')]+[(8+sg*(q+2),8+sg*(q+3),q) for q in range(6)]
            for x,y,q in run:
                k=(a[0][x],b[0][x],b[0][y],a[0][y])
                if q=='isle':
                    M.face(k,tex('blue',i),L.side(s)*sg+[0,0,.4],1,1);continue
                if q==5 and a[1][j] in TALL and b[1][j] in TALL:continue
                name,ground,grip=strips(style)[q]
                gate=shape.mouth(s,j) and shape.mouth(ST[(i+1)%NS],j)
                # A hidden way in keeps its wall. Walls stop nobody here, because the ground runs on behind them.
                if gate and q>2 and not (gate['hidden'] and style in SHELL):continue
                # Banks that cannot hide a shortcut reach farther out. Leave them open where it runs through.
                if q>2 and style not in SHELL and style!='cave' and any(w.crosses([M.V[t] for t in k]) for w in ways):continue
                if gate and q==2:grip=0
                if sharp:
                    if abs(step)>.5 and q<4:
                        # The end of a jump or the side of a chasm. It faces whichever way is lower.
                        k=(a[0][x],a[0][y],b[0][y],b[0][x]);M.face(k,tex('lip' if step<0 else 'blue',j),flat*(1 if step<0 else -1),1,1);continue
                    if q>1 and a[1][j]!=b[1][j]:continue     # a cave mouth has its own wall
                deep=min(rise[i],rise[(i+1)%NS])<-2.5
                if deep and q<2:name='ice'
                here=np.mean([M.V[t] for t in k],0)
                view=UP if q<3 and style!='cave' else (mid-here if q>2 or style=='cave' else UP)
                if q==5 and style in ('high','ice','open','low'):view=UP
                if q>3 and style=='ledge':view=L.side(s)*sg       # only the sea sees these; from the road they would glitter through the snow
                if name=='trail':M.face(k,sets['trail'][j],view,ground,grip,turned=turned,split=i&1,floor=True,span=halfspan(sets,j))
                else:M.face(k,tex(name,i if j==0 else -i),view,ground,grip,split=i&1)
    for w in ways:w.build(M,tex,sets,turned,notes,ST,profile)
    # ---- cave mouths: a ragged wall of ice around each opening
    for b in shape.of('cave'):
        for end in (-1,1):
            s=(b['s']+end*(b['length']/2-.06))%T;i=int(np.abs((ST-s+T/2)%T-T/2).argmin());row=rows[i][0]
            inner=[np.array(M.V[row[8+q]]) for q in (5,6,7,8)]+[np.array(M.V[row[8-q]]) for q in (7,6,5)]
            f=np.array([math.cos(L.heading(s)),math.sin(L.heading(s)),0.]);n=L.side(s);c=np.array(M.V[row[8]]);last=inner
            for t,(w,h,name,tint) in enumerate(((1.7,1.35,'drip',.95),(2.5,1.6,'cliff',1.05))):
                ring=[]
                for p in inner:
                    x=(p-c)@n;y=p[2]-c[2];ring.append(c+n*(x*w+rng.uniform(-.8,.8))+f*end*(t+1)*1.6+[0,0,y*h+rng.uniform(0,1.6) if y>2.5 else y-7*(t+1)])
                for q in range(len(inner)-1):M.patch((last[q],last[q+1],ring[q+1],ring[q]),tex(name,q),f*end,(tint*.8,tint*.8,tint,tint))
                last=ring
    # ---- ice arches
    for b in shape.of('arch'):
        s=b['s'];f=np.array([math.cos(L.heading(s)),math.sin(L.heading(s)),0.]);w=max(shape.halves(s))+1.6;n=8;deep=b['length']/2;rings=[];base=L.spot(s,0,shape.rise(s))
        for a_ in (-deep,deep):
            for grow in (0,3.2):
                row=[]
                for i in range(n+1):
                    t=math.pi*i/n;r=1+(.12*math.sin(5*t+s) if grow else 0)
                    row.append(base+L.side(s)*(w+grow)*r*math.cos(t)+f*a_*(1 if not grow else .75)+[0,0,-1.5+((b['height']+grow*.8)*r+1.5)*math.sin(t)**.75])
                rings.append(row)
        A,B,C,D=rings;eye=base+[0,0,3]
        for i in range(n):
            m=(A[i]+C[i+1])/2
            M.patch((A[i],A[i+1],B[i+1],B[i]),tex('blue',i),-f);M.patch((C[i],C[i+1],D[i+1],D[i]),tex('blue',i),f)
            M.patch((A[i],C[i],C[i+1],A[i+1]),tex('dark',i),eye-m,.7);M.patch((B[i],B[i+1],D[i+1],D[i]),'SN01',m-eye,1.05)
            if 1<i<n-2:M.patch((A[i]+[0,0,-2.],A[i+1]+[0,0,-2.],A[i+1],A[i]),tex('drip',i),-f,1.1)
    # ---- what carries a road above the sea, and the underside of bridges
    bottom=level if sea else min(centre[:,2])-6
    def edge(r,j):
        """Outermost point of one side. In a cave that is the foot of the wall, since the rest closes overhead."""
        sg=1 if j==0 else -1
        if rows[r][1][j]=='cave':return np.array(M.V[rows[r][0][8+sg*5]])+L.side(ST[r])*sg*2.5
        return np.array(M.V[rows[r][0][8+sg*(7 if rows[r][1][j] in TALL else 5 if rows[r][1][j]=='forest' else 8)]])
    # Faces are precious and the game does not draw far. Skip what no open stretch can see.
    view=np.array([centre[i][:2] for i in range(NS) if set(rows[i][1])&set(LOOKOUT)] or [(1e6,1e6)])
    seen=[np.hypot(*(view-centre[i][:2]).T).min()<FAR for i in range(NS)]
    for i in range(NS):
        o=(i+1)%NS;s=ST[i]
        if (ST[o]-s)%T<.2 or gone[i]:continue
        for j in (0,1):
            sg=1 if j==0 else -1;out=L.side(s)*sg
            p,q=edge(i,j),edge(o,j)
            tall=min(p[2],q[2])-bottom
            if over[i][j] or over[o][j]:continue
            if not (seen[i] or seen[o]):continue
            c=max(1,round(tall/15)) if tall>=.4 else 0;last=(p,q) if c else [np.r_[v[:2],bottom] for v in (p,q)]
            for r in range(1,c+1):
                t=r/c;now=[np.r_[(v+out*(4.5*t**1.6+(math.sin(7*x+3*r) *.5 if r<c else 0)))[:2],v[2]+(bottom-v[2])*t] for v,x in ((p,i),(q,o))]
                M.patch((now[1],now[0],last[0],last[1]),tex('cliff',i+r),out,(1-.36*t,1-.36*t,1-.36*(t-1/c),1-.36*(t-1/c)));last=now
            if sea and (rows[i][1][j] in LOOKOUT or rows[o][1][j] in LOOKOUT):
                # The console paints big faces in rough order of distance, so sea under the road would
                # show through it. The sea starts at the foot of the ice instead.
                wide=[last[0]+out*13,last[1]+out*13]
                M.patch((last[1],last[0],wide[0],wide[1]),tex('sea',i),UP,(.8,.8,.92,.92),ground=0,grip=5)
        cut=over[i].any() and over[o].any()
        if cut:
            e=[edge(r,j) for r in (i,o) for j in (0,1)]
            low=min(v[2] for v in e) if rows[i][1][0]=='ledge' else centre[i][2]-2.6
            e=[np.r_[v[:2],min(low,v[2])] for v in e];M.patch((e[0],e[1],e[3],e[2]),tex('dark',i),(0,0,-1),.75)
        elif over[i].any()!=over[o].any():
            # Close the end of the ice where a bridge starts.
            r=i if not over[i].any() else o;f=np.array([math.cos(L.heading(s)),math.sin(L.heading(s)),0.])*(1 if r==i else -1)
            e=[edge(r,j) for j in (0,1)];top=min(min(v[2] for v in e),centre[r][2]-2.6);c=max(1,round((top-bottom)/15))
            for a_ in range(c):
                z=[top+(bottom-top)*q/c for q in (a_,a_+1)];M.patch((np.r_[e[0][:2],z[1]],np.r_[e[1][:2],z[1]],np.r_[e[1][:2],z[0]],np.r_[e[0][:2],z[0]]),tex('cliff',a_),f,.7)
    # ---- frozen sea
    if sea:
        G=21.;line=np.array([L.spot(s) for s in np.arange(0,T,4)]+[w.line.spot(s) for w in ways for s in np.arange(0,w.line.total,4)]);node={}
        def corner(i,j):
            if (i,j) not in node:node[i,j]=M.vert((i*G+rng.uniform(-2.5,2.5),j*G+rng.uniform(-2.5,2.5),level+rng.uniform(-.3,.3)),rng.uniform(.74,.96))
            return node[i,j]
        lo,hi=np.floor(line.min(0)/G).astype(int)-3,np.ceil(line.max(0)/G).astype(int)+3
        for i in range(lo[0],hi[0]):
            for j in range(lo[1],hi[1]):
                d=np.hypot(line[:,0]-(i+.5)*G,line[:,1]-(j+.5)*G)
                if d.min()<24 or np.hypot(view[:,0]-(i+.5)*G,view[:,1]-(j+.5)*G).min()>FAR+4:continue
                if max(abs((i+1)*G),abs(i*G),abs((j+1)*G),abs(j*G))>320:continue
                M.face((corner(i,j),corner(i+1,j),corner(i+1,j+1),corner(i,j+1)),tex('sea',i+j),UP,0,5,split=(i+j)&1)
    return M,ST,notes

# ---------------------------------------------------------------- light and texture direction, learned from the old snow
def arrays(me):
    n,m=len(me.vertices),len(me.polygons)
    def grab(d,name,size,kind=np.float32):
        a=np.zeros(size,kind);d.foreach_get(name,a);return a
    V=grab(me.vertices,'co',3*n).reshape(-1,3);F=grab(me.loops,'vertex_index',3*m,np.int32).reshape(-1,3)
    tex=[(q.get('sf_texture') or '') if q else '' for q in me.materials];mat=grab(me.polygons,'material_index',m,np.int32)
    colors=[]
    for name in tools.layers[:2]:
        a=np.zeros(4*n,np.float32);me.attributes[name].data.foreach_get('color_srgb',a);colors.append(a.reshape(-1,4)[:,:3]*255)
    return V,F,np.array([tex[i] for i in mat]),grab(me.uv_layers[0].data,'uv',6*m).reshape(-1,3,2),colors
def normals(V,F):
    """Vertex normals on the side the game draws."""
    N=-np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]);out=np.zeros_like(V)
    for j in range(3):np.add.at(out,F[:,j],N)
    return out/np.maximum(np.linalg.norm(out,axis=1),1e-9)[:,None]
def light(old,V,F,tint):
    """Day and night colors in the manner of the original course: how bright is snow facing this way?"""
    OV,OF,tex,_,colors=old;N=normals(OV,OF);new=normals(V,F);out=[]
    plain=np.zeros(len(OV),bool);plain[OF[np.isin(tex,[t for t in set(tex) if t[:2] in ('SN','HP','IC','CF','CS','CL','RC','TW','IA','BC')])].ravel()]=True
    best=None
    for t in np.arange(0,math.tau,math.pi/4):
        sun=np.array([.64*math.cos(t),.64*math.sin(t),.77]);A=np.c_[np.ones(plain.sum()),N[plain,2],np.clip(N[plain]@sun,0,1)]
        X,*_=np.linalg.lstsq(A,colors[0][plain],rcond=None);e=((A@X-colors[0][plain])**2).mean()
        if best is None or e<best[0]:best=(e,sun)
    sun=best[1]
    for c in colors:
        A=np.c_[np.ones(plain.sum()),N[plain,2],np.clip(N[plain]@sun,0,1)];X,*_=np.linalg.lstsq(A,c[plain],rcond=None)
        q=np.c_[np.ones(len(V)),new[:,2],np.clip(new@sun,0,1)]@X
        # The fit is an average, so it is flatter than the real course. Bring flat snow to the course's bright side.
        flat=np.percentile(c[plain&(N[:,2]>.9)],62,axis=0);q*=flat/np.maximum(1,np.array([1,1,max(0,sun[2])])@X)
        out.append(np.clip(np.round(q*np.array(tint)[:,None]/4)*4,0,[232,242,250]))
    return out
def grooves(old,name,lane):
    """True when the trail picture runs up its V axis along the road."""
    V,F,tex,uv,_=old;votes=0
    for f in np.flatnonzero(tex==name)[:400]:
        a,b,c=V[F[f]];M=np.array([(b-a)[:2],(c-a)[:2]]);D=np.array([uv[f][1]-uv[f][0],uv[f][2]-uv[f][0]])
        if abs(np.linalg.det(M))<1e-3 or abs(np.linalg.det(D))<1e-4:continue
        G=np.linalg.solve(M,D);t=lane.heading(lane.find((a+b+c)/3)[0]);h=np.array([math.cos(t),math.sin(t)])
        votes+=1 if abs(h@G[:,1])>abs(h@G[:,0]) else -1
    return votes>0

# ---------------------------------------------------------------- into the scene
def home(root):
    """The group where placed landmarks and sections go: Road, not the libraries (names may end in .001)."""
    return next((g for g in root.children if re.fullmatch(r'Road(\.\d+)?',g.name)),root)
def tagged(root,key):return [o for o in root.all_objects if o.get('sf_key')==key]
def track(root):return next(iter(tagged(root,'road')),None)
def lane_line(root):
    o=next(o for o in root.all_objects if o.get('sf_key')=='lane0')
    from . import xyz
    return Line([xyz(p)[:] for p in remodel.lane(o)])

def begin(c,s):
    """Draw the course's own route as a curve to bend."""
    root=s.root
    if track(root):raise ValueError('This track already has a road. Select it and press Tab to edit it.')
    from . import collection
    line=lane_line(root);field=tools.terrain(root);M=field.matrix_world
    ground=remodel.Ground([M@v.co for v in field.data.vertices],[tuple(p.vertices) for p in field.data.polygons])
    k=bpy.data.curves.new('Road','CURVE');k.dimensions='3D';k.resolution_u=12;sp=k.splines.new('BEZIER')
    # More points in bends, so the curve keeps to the old route.
    turn=np.r_[0,np.cumsum(1+np.abs(line.k)*60)];n=max(10,round(turn[-1]*line.step/44));sp.bezier_points.add(n-1);sp.use_cyclic_u=True
    home=next(o for o in root.all_objects if o.get('sf_key')=='start0');first=line.find(home.matrix_world.translation)[0]
    for i,p in enumerate(sp.bezier_points):
        at=np.interp(first/line.step,np.arange(len(turn)),turn)+i*turn[-1]/n
        q=Vector(line.spot(float(np.interp(at%turn[-1],turn,np.arange(len(turn))))*line.step));z=ground.near(q);p.co=(q.x,q.y,q.z if z is None else z);p.handle_left_type=p.handle_right_type='AUTO'
    o=bpy.data.objects.new('Road',k);group=collection('Road',root);group.objects.link(o)
    o['sf_key']='road';o.sf_bit.kind='road';o.show_in_front=True
    o.sf_bit.floor=round(min(p.co.z for p in sp.bezier_points)-4)
    add(c,s,'start',Vector(line.spot(first)))
    return o

def add(c,s,kind,at):
    road=track(s.root)
    if not road:raise ValueError('Press Start a road first')
    line=road_line(s.root,road);q=line.find(at)[0]
    if kind=='path':return shortcut(road,line,q,at)
    if kind=='start' and any(o.sf_bit.kind=='start' for o in tagged(s.root,'bit')):raise ValueError('The road already has a start line. Move that one.')
    o=bpy.data.objects.new(KINDS[kind],None);road.users_collection[0].objects.link(o)
    o['sf_key']='bit';b=o.sf_bit;b.kind=kind;b.length,b.height,b.gap=DEFAULT[kind]
    o.empty_display_type='SINGLE_ARROW' if kind!='banks' else 'CIRCLE';o.empty_display_size=5;o.show_name=True;o.show_in_front=True
    settle(o,line,q);return o
def shortcut(road,line,s,at):
    """A line from here to a place farther along, bent to the side the cursor is on."""
    k=bpy.data.curves.new('Shortcut','CURVE');k.dimensions='3D';k.resolution_u=12;sp=k.splines.new('BEZIER');sp.bezier_points.add(3)
    long=min(90,line.total/4);d=line.find(at)[1];a,b=Vector(line.spot(s)),Vector(line.spot(s+long));mid=line.spot(s+long/2);n=line.side(s+long/2)
    # Cut the bend, or swing out on a straight.
    away=float((np.array(a+b)/2-mid)@n);off=max(0,24-abs(away))*(math.copysign(1,away) if abs(away)>3 else math.copysign(1,d))
    for p,co in zip(sp.bezier_points,(a,a.lerp(b,.33)+Vector(n*off),a.lerp(b,.67)+Vector(n*off),b)):p.co=co;p.handle_left_type=p.handle_right_type='AUTO'
    o=bpy.data.objects.new('Shortcut',k);road.users_collection[0].objects.link(o);o['sf_key']='path';o.show_in_front=True
    o.sf_bit.kind='path';o.sf_bit.width=6;o.sf_bit.style=road.sf_bit.style if road.sf_bit.style in SHELL else 'high';return o
def settle(o,line,s):
    o.location=line.spot(s,0,.3);o.rotation_euler=(0,math.pi/2,line.heading(s)) if o.empty_display_type=='SINGLE_ARROW' else (0,0,line.heading(s))
    o.lock_rotation=(True,)*3;o.lock_scale=(True,)*3

def lift(c,s):
    """Copy the selected faces of the old or new snow into an object of their own."""
    o=c.active_object
    if not o or o.get('sf_key') not in ('oldsnow','Snowfield','piece'):raise ValueError('Select Old snow, press Tab, then pick the faces to lift')
    if o.sf_model.mesh:raise ValueError('This is a model of your own. Edit the original, then add it again.')
    editing=o.mode=='EDIT'
    if editing:bpy.ops.object.mode_set(mode='OBJECT')
    picked=[p.select for p in o.data.polygons]
    if not any(picked):raise ValueError('Pick the faces to lift first. Point at one and press L for everything attached to it.')
    new=o.copy();new.data=o.data.copy();b=bmesh.new();b.from_mesh(new.data);b.faces.ensure_lookup_table()
    bmesh.ops.delete(b,geom=[f for f,k in zip(b.faces,picked) if not k],context='FACES')
    bmesh.ops.delete(b,geom=[v for v in b.verts if not v.link_faces],context='VERTS')
    M=o.matrix_world;pts=[M@v.co for v in b.verts];lo=Vector(map(min,zip(*pts)));hi=Vector(map(max,zip(*pts)))
    base=Vector(((lo.x+hi.x)/2,(lo.y+hi.y)/2,lo.z))
    for v,p in zip(b.verts,pts):v.co=p-base
    b.to_mesh(new.data);b.free();new.name='Landmark';new.data.name='Landmark'
    for k in list(new.keys()):
        if k.startswith('sf_') and k!='sf_bit':del new[k]
    new['sf_key']='piece';new.matrix_world=Matrix.Translation(base);new.hide_viewport=new.hide_render=False
    home(s.root).objects.link(new)
    bpy.ops.object.select_all(action='DESELECT');new.hide_set(False);new.select_set(True);c.view_layer.objects.active=new
    return new

# ---------------------------------------------------------------- landmark library
GAP=6
def collect(c,s):
    """Sort the course's own set pieces into a library beside the map: anything that is not trail, plain snow or bank.
    Copies that look alike are kept once."""
    root=s.root;src=next(iter(tagged(root,'oldsnow')),None) or tools.terrain(root);me=src.data
    for o in tagged(root,'asset'):
        if 'sf_section' in o or course_of(o)!=json.loads(root['sf_request'])['id']:continue      # sections and other courses' pieces stay
        gone=o.data;bpy.data.objects.remove(o)
        if not gone.users:bpy.data.meshes.remove(gone)
    slot=json.loads(root['sf_request'])['id'];have={m['sf_texture'] for m in me.materials if m and m.get('sf_texture')}
    sets=theme(slot,have);common={q for v in sets.values() for q in v}|{'SN01'};plain=set(sets['trail'])
    tex=[(me.materials[p.material_index] or {}).get('sf_texture') or '' for p in me.polygons]
    b=bmesh.new();b.from_mesh(me);b.faces.ensure_lookup_table();n=len(b.faces)
    # Loose parts: the course's main sheet of snow, and everything standing apart from it.
    part=[-1]*n;k=0
    for f in b.faces:
        if part[f.index]>=0:continue
        part[f.index]=k;todo=[f]
        while todo:
            for e in todo.pop().edges:
                for g in e.link_faces:
                    if part[g.index]<0:part[g.index]=k;todo.append(g)
        k+=1
    main=max(range(k),key=part.count)
    seed=[part[i]!=main or not (tex[i] in common or tex[i].startswith(('HP','SN'))) for i in range(n)]
    # Pieces of one thing touch or nearly touch: join seed faces whose boxes come within half a unit.
    M=src.matrix_world;box=[]
    for f in b.faces:
        P=np.array([(M@v.co)[:] for v in f.verts]);box.append((P.min(0),P.max(0)))
    def join(ids,family=None):
        """Faces that touch or nearly touch, as lists. With family, only faces whose textures start alike."""
        group={i:i for i in ids}
        def top(i):
            while group[i]!=i:group[i]=group[group[i]];i=group[i]
            return i
        def tie(i,j):
            if family and family[i]!=family[j]:return
            a,b=top(i),top(j)
            if a!=b:group[a]=b
        for i in ids:
            for e in b.faces[i].edges:
                for g in e.link_faces:
                    if g.index in group:tie(i,g.index)
        LO=np.array([box[i][0] for i in ids]);HI=np.array([box[i][1] for i in ids])
        for a,i in enumerate(ids):
            for j in np.flatnonzero(np.all(LO[a+1:]<=HI[a]+.5,1)&np.all(LO[a]<=HI[a+1:]+.5,1))+a+1:tie(i,ids[j])
        out={}
        for i in ids:out.setdefault(top(i),[]).append(i)
        return list(out.values())
    def width(faces):return max(np.max([box[i][1] for i in faces],0)[:2]-np.min([box[i][0] for i in faces],0)[:2])
    # A set piece may touch walls of its own kind, such as a wreck frozen into a cliff. Too big a group is split by texture family.
    family={i:re.match('[A-Z]*',tex[i]).group() for i in range(n)}
    things=[]
    for faces in join([i for i in range(n) if seed[i]]):
        things+=join(faces,family) if width(faces)>110 else [faces]
    corners=[[(M@v.co)[:2] for v in f.verts] for f in b.faces]
    def cover(faces,lo):
        """Ground covered seen from above, in square units, with whatever the faces enclose."""
        cells=set()
        for i in faces:
            q=np.array(corners[i])-lo[:2]
            for j in range(1,len(q)-1):
                a,u,v=q[0],q[j]-q[0],q[j+1]-q[0];k=int(max(np.linalg.norm(u),np.linalg.norm(v),np.linalg.norm(u-v))/.7)+1
                g=np.array([(x,y) for x in range(k+1) for y in range(k+1-x)])/k
                cells.update(map(tuple,np.floor(a+g[:,:1]*u+g[:,1:]*v).astype(int)))
        if not cells:return 0
        # Close gaps up to about twice GAP units first: grow, fill what is enclosed, shrink back.
        C=np.array(list(cells));r=GAP;w,h=C.max(0)+2*r+3;grid=np.zeros((w,h),bool);grid[C[:,0]+r+1,C[:,1]+r+1]=True
        def grow(g,on):
            out=g.copy()
            for dx in range(-r,r+1):
                for dy in range(-r,r+1):
                    if dx*dx+dy*dy>r*r:continue
                    s=np.roll(np.roll(g,dx,0),dy,1);out=(out|s) if on else (out&s)
            return out
        big=grow(grid,True);out=np.zeros_like(big);todo=[(0,0)];out[0,0]=True
        while todo:
            x,y=todo.pop()
            for X,Y in ((x+1,y),(x-1,y),(x,y+1),(x,y-1)):
                if 0<=X<w and 0<=Y<h and not out[X,Y] and not big[X,Y]:out[X,Y]=True;todo.append((X,Y))
        return int((grow(~out,False)|grid).sum())
    picked=[];seen={}
    for faces in sorted(things,key=len,reverse=True):
        lo=np.min([box[i][0] for i in faces],0);hi=np.max([box[i][1] for i in faces],0);size=hi-lo
        # Small scraps are bits of wall, and anything wider than a building is ground.
        if len(faces)<8 or max(size)<2.5 or max(size[:2])>110:continue
        # So are low, flat ones, such as the rim of a water hole, and long thin strips of bank. A ring of walls, such as a hull, is not thin.
        if size[2]<5 and size[2]<.35*max(size[:2]):continue
        if max(size[:2])>15 and cover(faces,lo)<7*max(size[:2]):continue
        kinds={}
        for i in faces:kinds[tex[i]]=kinds.get(tex[i],0)+1
        # Loose bits of plain snow or trail are lips and patches, not set pieces.
        if sum(v for q,v in kinds.items() if q in plain or q.startswith(('HP','SN')))>len(faces)/2:continue
        sig=(len(faces),tuple(sorted(kinds.items())),tuple(np.round(sorted(size[:2]))),round(size[2]))
        if sig in seen:seen[sig]+=1;continue
        seen[sig]=1;picked.append((faces,lo,hi,max(kinds,key=lambda q:(q not in common,kinds[q])),sig))
    b.free()
    from . import collection
    group=next((g for g in root.children if g.name.startswith('Landmark library')),None) or collection('Landmark library',root)
    # In rows above the map, biggest first.
    V=np.array([(M@v.co)[:] for v in me.vertices]);x=float(V[:,0].min());y=float(V[:,1].max())+30;row=0;out=[]
    for number,(faces,lo,hi,main_tex,sig) in enumerate(picked[:40],1):
        w=float(hi[0]-lo[0])
        if x+w>V[:,0].max():x=float(V[:,0].min());y+=row+12;row=0
        o=cut(src,faces,root,group,f'Landmark {number} · {main_tex}' + (f' (×{seen[sig]})' if seen[sig]>1 else ''))
        o['sf_key']='asset';o['sf_slot']=slot;o['sf_home']=list(o.location);o.location=(x+w/2,y+(hi[1]-lo[1])/2,0);x+=w+12;row=max(row,float(hi[1]-lo[1]));out.append(o)
    if not out:raise ValueError('Found no landmarks on this course')
    return out
KEYS_OF=dict(FLOAT='value',INT='value',INT8='value',BOOLEAN='value',FLOAT_VECTOR='vector',FLOAT2='vector',FLOAT_COLOR='color',BYTE_COLOR='color',INT32_2D='value')
def cut(src,faces,root,group,name):
    """A copy of some faces of the snow, standing on its own: origin at the middle of its foot.
    Built from scratch with every attribute of those faces, rather than by deleting the rest: that crashed Blender now and then."""
    me=src.data;faces=np.array(sorted(faces));n=len(me.polygons)
    start=np.empty(n,np.int32);me.polygons.foreach_get('loop_start',start);total=np.empty(n,np.int32);me.polygons.foreach_get('loop_total',total)
    corner=np.empty(len(me.loops),np.int32);me.loops.foreach_get('vertex_index',corner)
    loops=np.concatenate([np.arange(start[f],start[f]+total[f]) for f in faces]);used=np.unique(corner[loops]);index=np.full(len(me.vertices),-1);index[used]=np.arange(len(used))
    co=np.empty(len(me.vertices)*3,np.float32);me.vertices.foreach_get('co',co);M=np.array(src.matrix_world);P=co.reshape(-1,3)[used]@M[:3,:3].T+M[:3,3]
    lo,hi=P.min(0),P.max(0);base=np.array([(lo[0]+hi[0])/2,(lo[1]+hi[1])/2,lo[2]])
    polys=[];k=0
    for f in faces:polys.append(index[corner[loops[k:k+total[f]]]].tolist());k+=total[f]
    mesh=bpy.data.meshes.new(name);mesh.from_pydata((P-base).tolist(),[],polys)
    for m in me.materials:mesh.materials.append(m)
    pick=dict(POINT=used,FACE=faces,CORNER=loops)
    for at in me.attributes:
        if at.name.startswith('.') or at.name in ('position',) or at.domain not in pick or at.data_type not in KEYS_OF:continue
        key=KEYS_OF[at.data_type];size=len(getattr(at.data[0],key)) if len(at.data) and key!='value' else 1
        kind=np.int32 if at.data_type in ('INT','INT8','INT32_2D') else bool if at.data_type=='BOOLEAN' else np.float32
        if at.data_type=='INT32_2D':size=2
        q=np.empty(len(at.data)*size,kind);at.data.foreach_get(key,q);q=q.reshape(-1,size)[pick[at.domain]].ravel()
        out=mesh.attributes.get(at.name) or mesh.attributes.new(at.name,at.data_type,at.domain)
        out.data.foreach_set(key,q)
    if me.color_attributes.active_color:mesh.color_attributes.active_color=mesh.color_attributes[me.color_attributes.active_color.name]
    if me.uv_layers.active:mesh.uv_layers.active=mesh.uv_layers[me.uv_layers.active.name]
    mesh.update()
    new=src.copy();new.data=mesh;new.name=name
    for k in list(new.keys()):
        if k.startswith('sf_') and k!='sf_bit':del new[k]
    new.matrix_world=Matrix.Translation(Vector(base));new.hide_viewport=new.hide_render=False;group.objects.link(new);new.hide_set(False)
    return new
def place(c,s):
    """A copy of the chosen library landmark, standing on the snow at the 3D cursor."""
    o=c.active_object
    if not o or o.get('sf_key')!='asset':raise ValueError('Click a landmark in the library first')
    new=o.copy();new.data=o.data.copy();new['sf_key']='piece';new.name=o.name.split(' · ')[0];new.pop('sf_home',None)
    at=c.scene.cursor.location.copy()
    if 'sf_section' in o:
        # On the road where it passes nearest the cursor, turned along it. Build road bends the road to fit.
        road=track(s.root)
        if road:
            line=road_line(s.root,road);q=line.find(np.array(at[:]))[0];C=np.array(json.loads(o['sf_section'])['centre']);ch=C[-1,:2]-C[0,:2];L=float(np.hypot(*ch))
            # Turned so that both ends lie on the road: its far end where the road is as far from the start.
            turn=line.heading(q)
            if L>10:
                u=next((u for u in np.arange(q,q+3*len(C),.5) if np.hypot(*(line.spot(u)-line.spot(q))[:2])>=L),None)
                if u is not None:
                    e=line.spot(u)-line.spot(q);t_=math.atan2(e[1],e[0])-math.atan2(ch[1],ch[0]);own=C[min(5,len(C)-1),:2]-C[0,:2]
                    # A curl would come out facing backwards: then it follows the road's heading, and the road must be drawn around it.
                    if math.cos(t_+math.atan2(own[1],own[0])-line.heading(q))>.3:turn=t_
            new.location=line.spot(q);new.rotation_euler=(0,0,turn)
        else:new.location=at;new.rotation_euler=(0,0,0)
        new.lock_scale=(True,)*3;new.lock_rotation=(True,True,False)
        if course_of(o) not in (None,json.loads(s.root['sf_request'])['id']):new['sf_swapped']=borrow(s.root,new,course_of(o))
        home(s.root).objects.link(new)
        return new
    if course_of(o) not in (None,json.loads(s.root['sf_request'])['id']):new['sf_swapped']=borrow(s.root,new,course_of(o))
    field=tools.terrain(s.root);M=field.matrix_world
    ground=remodel.Ground([M@v.co for v in field.data.vertices],[tuple(p.vertices) for p,g in zip(field.data.polygons,field.data.attributes[remodel.GROUND].data) if g.value==1])
    z=ground.near(at);new.location=(at.x,at.y,at.z if z is None else z)
    home(s.root).objects.link(new)
    return new

LENGTH=60
REACH=10        # bank kept beside the trail of a lifted section
SPLIT=30        # lanes this far apart are two trails
OWN=10          # one lane this far from the other three rides a path of its own
def original_lanes(root):
    """The course's own AI lanes as imported: points and flags."""
    from . import run,xyz
    items={i['key']:i for i in json.loads(run(**json.loads(root['sf_request'])))['items']}
    return [([xyz(p)[:] for p in items['lane%d'%j]['points']],items['lane%d'%j].get('flags')) for j in range(4)]
def lift_section(c,s):
    """Copy the course's own road from the 3D cursor onward, banks and all, into the library."""
    root=s.root;field=tools.terrain(root);src=next(iter(tagged(root,'oldsnow')),None) or field
    if src is field and remodel.changed(field):raise ValueError('This snow was remodelled. Import the course again to lift its road')
    slot=json.loads(root['sf_request'])['id'];long=float(s.stretch)
    lanes_=original_lanes(root);A=np.array([p for p,_ in lanes_])
    # The route is the middle of the lanes that ride together: one lane may take a path of its own.
    far=np.array([[np.linalg.norm(A[j,k]-np.delete(A[:,k],j,0).mean(0)) for k in range(A.shape[1])] for j in range(4)])
    P=np.array([np.delete(A[:,k],far[:,k].argmax(),0).mean(0) for k in range(A.shape[1])]);route=Line(P);T=route.total
    if long>T-30:raise ValueError('That is nearly the whole course. Choose a shorter length')
    me=src.data;M=src.matrix_world;V=np.array([(M@v.co)[:] for v in me.vertices])
    flag=np.zeros(len(me.polygons),np.int32);me.attributes[remodel.GROUND].data.foreach_get('value',flag)
    ride=remodel.Ground([Vector(p) for p in V],[tuple(p.vertices) for p,g in zip(me.polygons,flag) if g==1])
    at=c.scene.cursor.location;s0=route.find(np.array(at[:]))[0];s1=s0+long
    def floor(q,d=0.):
        p=route.spot(q,d);z=ride.near(Vector(p));return float(p[2]-.5) if z is None else z
    def halves(q):
        """Rideable width to the left and right: ground that carries on without a step."""
        out=[]
        for sg in (1,-1):
            last=floor(q);w=1.
            for d in np.arange(.5,30,.5):
                p=route.spot(q,sg*d);z=ride.near(Vector((p[0],p[1],last+.3)))
                if z is None or abs(z-last)>.6:break
                last=z;w=float(d)
            out.append(w)
        return out
    # A lane on a path of its own that leaves and rejoins the others inside the stretch, like the side path
    # beside Hard Pack's first jump, keeps its path and the snow under it. One that runs through either end
    # (lane 1 on much of Glacial Grind, Pine Valley's lane 2) follows the other three: their middle is the route.
    U=np.array([(route.find(P[k],.3)[0]-s0)%T for k in range(len(P))]);inn=[k for k in np.argsort(U) if U[k]<long]
    for j in range(4):
        run=[]
        for k in inn+[None]:
            if k is not None and far[j,k]>OWN and int(far[:,k].argmax())==j:run.append(k);continue
            if run and (run[0]==inn[0] or k is None):      # it runs through an end
                for r in run:A[j,r]=P[r]
            run=[]
    stations=np.linspace(s0,s1,max(3,int(long/8)+1));wide=[halves(q) for q in stations]
    # Where the riders spread out, over a jump or across a wide field, the kept snow follows the lane farthest out.
    # The trail measured sideways stops at the first step, so over a gap it is almost nothing.
    B=A.copy()      # outside the stretch a lone lane counts as on the route too
    for k in set(range(len(P)))-set(inn):
        if far[:,k].max()>OWN:B[int(far[:,k].argmax()),k]=P[k]
    spots=[((route.find(P[k],.3)[0]-s0)%T,[route.find(B[j,k],.3)[1] for j in range(4)]) for k in range(len(P))]
    if any(-20<(u if u<T/2 else u-T)<long+20 and max(map(abs,d))>SPLIT and not (0<u<long) for u,d in spots):
        raise ValueError('The riders split up on this stretch. Lift a stretch where all four ride the same trail')
    def spread(u,sg):return max([x*sg for v,d in spots if abs((v-u+T/2)%T-T/2)<20 for x in d],default=0.)
    # Faces along the stretch, near its height, within the trail and its banks.
    middle=route.spot(s0+long/2);start=np.empty(len(me.polygons),np.int32);me.polygons.foreach_get('loop_start',start)
    total=np.empty(len(me.polygons),np.int32);me.polygons.foreach_get('loop_total',total);corner=np.empty(len(me.loops),np.int32);me.loops.foreach_get('vertex_index',corner)
    mids=np.array([V[corner[a:a+k]].mean(0) for a,k in zip(start,total)]);near=np.flatnonzero(np.hypot(*(mids[:,:2]-middle[:2]).T)<long/2+40)
    picked=[]
    for f in near:
        # Big faces reach well past their middle: take a margin, the cut below trims them.
        q,d=route.find(mids[f],1.);u=(q-s0+12)%T
        if u>long+24:continue
        w=max(np.interp(min(long,max(0,u-12)),stations-s0,[h[0 if d>0 else 1] for h in wide]),spread(u-12,1 if d>0 else -1))+REACH
        if abs(d)<w and -8<mids[f][2]-route.at('z',q)<16:picked.append(int(f))
    # Snow along every lane kept inside the stretch, measured from the lane itself: inside a bend a side path
    # can lie nearer another part of the route than its own.
    segs=[(A[j,a],A[j,b]) for j in range(4) for a,b in zip(inn,inn[1:])]
    if segs:
        S0=np.array([a for a,_ in segs]);S1=np.array([b for _,b in segs]);got=set(picked)
        for f in near:
            if f in got:continue
            m=mids[f];dv=S1-S0;t=np.clip(((m-S0)[:,:2]*dv[:,:2]).sum(1)/np.maximum((dv[:,:2]**2).sum(1),1e-9),0,1)
            c=S0+dv*t[:,None];i=int(np.hypot(*(c-m)[:,:2].T).argmin())
            if np.hypot(*(c[i]-m)[:2])<REACH+4 and -8<m[2]-c[i][2]<16:picked.append(int(f))
    if len(picked)<20:raise ValueError('Found too little snow here. Put the 3D cursor on the trail (Shift + right-click)')
    from . import collection
    group=next((g for g in root.children if g.name.startswith('Road sections')),None) or collection('Road sections',root)
    number=len([o for o in tagged(root,'asset') if 'sf_section' in o])+1
    o=cut(src,picked,root,group,f'Section {number} · {round(long)} long')
    # Its own frame: the start of the centre line, facing along it.
    h0=route.heading(s0);base=Matrix.Translation(Vector((*route.spot(s0)[:2],floor(s0))))@Matrix.Rotation(h0,4,'Z');inv=base.inverted()
    o.data.transform(inv@o.matrix_world);o.matrix_world=Matrix.Identity(4)
    b=bmesh.new();b.from_mesh(o.data)
    ends=[];planes=[]      # the cuts: a point and the direction into the section
    for q,keep in ((s0,1),(s1,-1)):
        # Straight across, only near that end: a section that bends back on itself is not cut twice.
        p=inv@Vector((*route.spot(q)[:2],floor(q)));t=route.heading(q)-h0;n=Vector((math.cos(t),math.sin(t),0))*keep
        faces=[f for f in b.faces if (f.calc_center_median()-p).length<40];verts={v for f in faces for v in f.verts};edges={e for f in faces for e in f.edges}
        bmesh.ops.bisect_plane(b,geom=[*verts,*edges,*faces],plane_co=p,plane_no=n,clear_inner=True)
        left=Vector((-n.y,n.x,0))*keep;on=[(v.co-p).dot(left) for v in b.verts if abs((v.co-p).dot(n))<.02 and (v.co-p).length<40]
        ends.append([round(max(max(on,default=1),1),2),round(max(-min(on,default=-1),1),2)]);planes.append([[round(x,4) for x in p],[round(x,5) for x in n]])
    bmesh.ops.delete(b,geom=[v for v in b.verts if not v.link_faces],context='VERTS')
    b.to_mesh(o.data);b.free();o.data.update()
    # Some original snow carries no ground of its own: the course's ground map there came from snow it never draws.
    # Away from home that leaves holes, so every face flatter than about 45 degrees carries sleds.
    g=o.data.attributes[remodel.GROUND].data;fixed=0
    for p in o.data.polygons:
        if g[p.index].value!=1 and abs(p.normal.z)>.7:g[p.index].value=1;fixed+=1
    lo=lambda p:(inv@Vector(p))[:]
    # Wipeout boxes over the kept snow: on Glacial Grind every water face lies in one. Without them the water
    # of a section is a floor that riders land on and cannot leave.
    pits=[]
    kept=np.array([(base@v.co)[:] for v in o.data.vertices]);klo,khi=kept.min(0),kept.max(0)
    for z in root.all_objects:
        if not (z.get('sf_flag',0)&2) or not str(z.get('sf_key','')).startswith('zone'):continue
        a=np.array(z.location)-np.abs(z.scale);b=np.array(z.location)+np.abs(z.scale)
        a[:2]=np.maximum(a[:2],klo[:2]);b[:2]=np.minimum(b[:2],khi[:2])
        if (b[:2]-a[:2]).min()<.5 or b[2]<klo[2]-5 or a[2]>khi[2]+5:continue
        # Only where snow of the section lies inside it.
        if not any((a<=q).all() and (q<=b).all() for q in kept):continue
        pits.append([[round(float(x),3) for x in lo((x,y,a[2]))] for x,y in ((a[0],a[1]),(b[0],a[1]),(b[0],b[1]),(a[0],b[1]))]+[[0,0,round(float(b[2]-a[2]),3)]])
    # Lane points of all four lanes inside both cuts: on a bend a lane far out can pass an end before the others.
    inside=lambda q:all((Vector(lo(q))-Vector(p)).dot(Vector(n))>.5 for p,n in planes)
    ks=[k for k in range(len(P)) if .5<(route.find(P[k],.3)[0]-s0)%T<long-.5 and all(inside(A[j,k]) for j in range(4))];ks.sort(key=lambda k:(route.find(P[k],.3)[0]-s0)%T)
    data=dict(slot=slot,length=long,centre=[[round(x,3) for x in lo((*route.spot(q)[:2],floor(q)))] for q in np.arange(s0,s1+.01,1.)],
              halves=[[round(max(x,4.),2) for x in wide[0]],[round(max(x,4.),2) for x in wide[-1]]],edges=ends,planes=planes,      # an end on a ramp or over a gap measures almost nothing
              lanes=[[[round(x,3) for x in lo(A[j,k])] for k in ks] for j in range(4)],
              flags=[[lanes_[j][1][k] for k in ks] if lanes_[j][1] else None for j in range(4)],pits=pits)
    o['sf_key']='asset';o['sf_section']=json.dumps(data)
    # In a row above the map, like the landmark library.
    # Below the map, since the landmark library fills the space above it.
    o['sf_home']=list(base.translation)
    o.matrix_world=Matrix.Translation(Vector((float(V[:,0].min())+(number-1)*(long+25),float(V[:,1].min())-50,0)))
    o.lock_scale=(True,)*3
    return o
def course_of(o):
    """The course a library piece was taken from: the imported track it belongs to."""
    if 'sf_section' in o:return json.loads(o['sf_section'])['slot']
    if 'sf_slot' in o:return o['sf_slot']
    home=next((c for c in bpy.data.collections if 'sf_request' in c and o.name in c.all_objects),None)
    return json.loads(home['sf_request'])['id'] if home else None
def others(root):
    """Library pieces of the other imported tracks, by track."""
    out={}
    for c in bpy.data.collections:
        if c is root or 'sf_request' not in c:continue
        mine=[o for o in c.all_objects if o.get('sf_key')=='asset' and course_of(o)==json.loads(c['sf_request'])['id']]
        if mine:out[c]=mine
    return out
def bring(c,s):
    """Copies of the other tracks' libraries in rows below this map, to place from like this track's own.
    Other tracks are hidden while this one is active, so their own pieces cannot be clicked."""
    from . import collection
    root=s.root;found=others(root)
    if not found:raise ValueError('Import another course and press Collect landmarks or Lift road section there first')
    for g in [g for g in root.children if g.name.startswith('From ')]:
        for o in list(g.objects):bpy.data.objects.remove(o)
        bpy.data.collections.remove(g)
    V=np.array([(tools.terrain(root).matrix_world@v.co)[:] for v in tools.terrain(root).data.vertices]);y=float(V[:,1].min())-130;n=0
    for track,pieces in found.items():
        group=collection('From '+track.name.split(' • ')[-1],root);x=float(V[:,0].min())
        for o in sorted(pieces,key=lambda o:('sf_section' not in o,o.name)):
            new=o.copy();new['sf_slot']=course_of(o);group.objects.link(new)
            lo=min((new.matrix_world.to_3x3()@v.co).x for v in o.data.vertices) if len(o.data.vertices) else 0
            w=max(o.dimensions.x,1);new.location=(x-lo,y,0);x+=w+12;n+=1
        y-=90
    return n
def borrow(root,o,slot):
    """A section or landmark from another course: its pictures become tiles of this track. Pictures that are the same are shared."""
    from . import model
    def pixels(img):
        a=np.empty(len(img.pixels),np.float32);img.pixels.foreach_get(a);return a
    def image(m):return next((n.image for n in m.node_tree.nodes if n.type=='TEX_IMAGE'),None) if m and m.node_tree else None
    me=o.data;cache={}
    for i,m in enumerate(me.materials):
        key=m.get('sf_texture') if m else None;img=image(m)
        if not key or not img:continue
        if key=='SN01':
            # Plain snow shows its point colors, on every course alike.
            t=next((t for t in root.sf_tiles if t.key=='SN01'),None)
            if t and t.material:me.materials[i]=t.material
            continue
        mine=pixels(img);found=None
        for t in root.sf_tiles:
            if t.image and tuple(t.image.size)==tuple(img.size) and (t.key==key or t.source==slot):
                if t.image.name not in cache:cache[t.image.name]=pixels(t.image)
                if np.array_equal(cache[t.image.name],mine):found=t;break
        if not found:
            copy=img.copy();copy.name=f'{key} from course {slot}';found=tools.add_image(root,key,slot,copy)
        me.materials[i]=model.palette(root,found.key)
    return fit(root,o)

def fit(root,o):
    """Pictures from other courses fill the course's spare slots, and the game has only so many (Extra textures in the
    face tools). When this piece brings more than are left, its least used pictures show this course's own picture
    that looks most like them instead. Returns how many were swapped."""
    from . import model
    me=o.data;extra={t.key:t for t in root.sf_tiles if not t.native}
    def keys(ob):
        m=ob.data;return {m.materials[i].get('sf_texture') for i in {p.material_index for p in m.polygons} if m.materials[i]}
    taken=set()
    for ob in (tools.terrain(root),*(x for x in root.all_objects if x.get('sf_key')=='piece' and x is not o)):taken|=keys(ob)&extra.keys()
    area={}
    for p in me.polygons:
        k=me.materials[p.material_index].get('sf_texture') if me.materials[p.material_index] else None
        if k in extra and k not in taken:area[k]=area.get(k,0)+p.area
    room=max(0,root.get('sf_budget',0)-len(taken));drop=sorted(area,key=area.get,reverse=True)[room:]
    if not drop:return 0
    def look(img):
        a=np.empty(len(img.pixels),np.float32);img.pixels.foreach_get(a);a=a.reshape(-1,4);solid=a[:,3]>.5
        return np.r_[a[solid,:3].mean(0) if solid.any() else np.zeros(3),a[solid,:3].std(0) if solid.any() else np.zeros(3),1-solid.mean()]
    own=[(t.key,look(t.image)) for t in root.sf_tiles if t.native and t.image and t.key!='SN01']
    swap={}
    for k in drop:
        f=look(extra[k].image);swap[k]=min(own,key=lambda x:float(np.sum((x[1]-f)**2*np.r_[1,1,1,.5,.5,.5,4])))[0]
    for i,m in enumerate(me.materials):
        if m and m.get('sf_texture') in swap:me.materials[i]=model.palette(root,swap[m.get('sf_texture')])
    return len(drop)

def fingerprint(mesh):
    """Everything a person can change on the snow: shape, textures, grip and light. Not the grip preview."""
    h=hashlib.sha1()
    def add(data,name,size,kind):
        a=np.empty(len(data)*size,kind);data.foreach_get(name,a);h.update(a.tobytes())
    add(mesh.vertices,'co',3,np.float32);add(mesh.loops,'vertex_index',1,np.int32);add(mesh.polygons,'material_index',1,np.int32)
    if mesh.uv_layers:add(mesh.uv_layers[0].data,'uv',2,np.float32)
    for name in tools.layers[:2]:
        if name in mesh.attributes:add(mesh.attributes[name].data,'color_srgb',4,np.float32)
    for name in (remodel.GROUND,remodel.GRIP,'SF Surface'):
        if name in mesh.attributes:add(mesh.attributes[name].data,'value',1,np.int32)
    return h.hexdigest()
def shaped(root):
    """Would Build road throw away work on the snow? The first build keeps it as Old snow."""
    return 'sf_built' in root and fingerprint(tools.terrain(root).data)!=root['sf_built']

def lay(c,s):
    """Build the road. Returns (objects carried along, places that need attention)."""
    from . import run
    from . import tools
    tools.refresh(s.root);root=s.root;road=track(root)
    if not road:raise ValueError('Press Start a road first')
    request=json.loads(root['sf_request']);slot=request['id'];line=road_line(root,road);T=line.total
    bits=[]
    for o in tagged(root,'bit'):
        q=line.find(o.matrix_world.translation)[0];settle(o,line,q);bits.append((o.sf_bit,q))
    if not any(b.kind=='start' for b,_ in bits):raise ValueError('Add a Start line piece to the road')
    field=tools.terrain(root);keep=next(iter(tagged(root,'oldsnow')),None)
    before=Line(json.loads(root['sf_line'])) if 'sf_line' in root else lane_line(root)
    if not keep:
        if remodel.changed(field):raise ValueError('This snow was already remodelled. Import the course again and start the road there.')
        keep=bpy.data.objects.new('Old snow',field.data.copy());keep['sf_key']='oldsnow';keep.matrix_world=field.matrix_world
        field.users_collection[0].objects.link(keep);keep.hide_set(True);keep.hide_render=True
    old=arrays(keep.data);tex=old[2];like={k:int(np.flatnonzero(tex==k)[0]) for k in set(tex) if k}
    sets=theme(slot,like)
    own=road.sf_bit;shape=Shape(line,own.width,[(b,q) for b,q in bits if not any((q-c['s'])%T<=c['length'] for c in cuts(line,sections(root)))],own.style,own.grain,cuts(line,sections(root)))
    if shape.cut(shape.start,3):raise ValueError('The start line is inside a road section. Move it onto your own road')
    M,ST,notes=make(shape,sets,like,grooves(old,sets['trail'][0],lane_line(root) if 'sf_line' not in root else before_lane(root)),own.sea,own.floor,
               [(curve_line(o,False),o.sf_bit.width,o.sf_bit.style,o.sf_bit.hidden) for o in tagged(root,'path')])
    V=np.array(M.V);F=np.array(M.F);colors=light(old,V,F,M.tint)
    # ---- mesh, with the names the rest of SledForge looks for
    source=keep.data;me=bpy.data.meshes.new('Snowfield');inverse=field.matrix_world.inverted()
    me.from_pydata([inverse@Vector(p) for p in M.V],[],M.F)
    slots={}
    for i,m in enumerate(source.materials):
        me.materials.append(m)
        if m and m.get('sf_texture'):slots.setdefault(m['sf_texture'],i)
    me.polygons.foreach_set('material_index',np.array([slots[t] for t in M.tex],np.int32))
    me.uv_layers.new(name=source.uv_layers[0].name).data.foreach_set('uv',(np.array(M.uv)*.996).astype(np.float32).ravel())
    for a in source.attributes:
        if a.name.startswith('SF') and a.name not in me.attributes:me.attributes.new(a.name,a.data_type,a.domain)
    for name,q in zip(tools.layers,colors):me.attributes[name].data.foreach_set('color_srgb',np.c_[q/255,np.ones(len(q))].astype(np.float32).ravel())
    for name,q in ((remodel.SOURCE,np.array(M.src)+1),(remodel.GROUND,np.where(np.array(M.ground)>0,1,2)),(remodel.GRIP,np.array(M.grip)+1)):
        me.attributes[name].data.foreach_set('value',q.astype(np.int32))
    tools.grip(me,[g if w else -1 for g,w in zip(M.grip,M.ground)])
    me.color_attributes.active_color=me.color_attributes[tools.layers[0]];me.update()
    gone=field.data;field.data=me
    if not gone.users:bpy.data.meshes.remove(gone)
    carry(root,line,shape,before,json.loads(run(**request)))
    root['sf_line']=json.dumps(np.round(line.raw,3).tolist())
    # A section's centre line can start with a kink where it was cut. The road there is the seam, not a bend.
    ends=[line.spot(q)[:2] for c_ in shape.cuts for q in (c_['s'],c_['end'])]
    notes=[(t_,p) for t_,p in notes if not any(np.hypot(*(np.array(p)[:2]-e))<8 for e in ends)]
    root['sf_road']=json.dumps([dict(text=t,at=game_point(p)) for t,p in thin(notes)])
    root['sf_built']=fingerprint(me);c.view_layer.update();return len(M.F),thin(notes)
def before_lane(root):
    """The lane as imported, to learn how the old trail picture was laid."""
    from . import run,xyz
    data=json.loads(run(**json.loads(root['sf_request'])));return Line([xyz(p)[:] for p in next(i for i in data['items'] if i['key']=='lane0')['points']])
def game_point(p):return [round(p[0]*100),round(-p[2]*100),round(-p[1]*100)]
def thin(notes):
    out=[]
    for t,p in notes:
        if not any(t==a and math.dist(p,b)<40 for a,b in out):out.append((t,p))
    return out

def carry(root,line,shape,before,data):
    """Lanes, starts, gates, segments and props move to the new road."""
    from . import xyz
    items={o['sf_key']:o for o in root.all_objects if o.get('sf_key') and o['sf_key'] not in KEYS}
    first='sf_line' not in root;T=line.total;original={i['key']:i for i in data['items']}
    grid=shape.start;height=lambda s:shape.rise(s)
    level=lambda s,d=0,h=0:line.spot(s,d,max(0,height(s))+h)
    # Lanes: closer points in bends and where the road splits.
    den=1+np.abs(line.k)*45
    for b in shape.bits:
        if b['kind'] in ('split','pinch'):den+=1.6*(np.abs((line.s-b['s']+T/2)%T-T/2)<b['length']/2+8)
    cum=np.r_[0,np.cumsum(den)];n=min(60,max(24,round(T/17)));u=(np.interp(np.arange(n)/n*cum[-1],cum,np.arange(len(cum))*line.step)+grid)%T
    # After a crash the game puts a rider on the nearest lane point. One inside a chasm is a trap, and one
    # just before it leaves no room to get up to speed, so clear both and add one behind the landing.
    for b in shape.of('jump'):
        if not b['gap']:continue
        # In a bend the points must stay closer, or the lanes cut the corner.
        after=b['gap']+5
        for room in (20,14,9,5):
            p=np.array([line.spot(b['s']+q)[:2] for q in np.linspace(-room,after,12)]);e=p[-1]-p[0];q=p-p[0]
            if np.abs(q[:,0]*e[1]-q[:,1]*e[0]).max()/max(1e-6,np.hypot(*e))<1.5:break
        away=np.array([shape.rel(q,b) for q in u]);u=np.r_[u[(away<-room)|(away>after+3)],(b['s']-room)%T,(b['s']+after)%T]
    u=sorted(u,key=lambda q:(q-grid)%T);u=[q for i,q in enumerate(u) if not i or (q-u[i-1])%T>1.5]
    # Inside a section the riders follow its original lanes, rules and all.
    u=[q for q in u if not shape.cut(q,2)];own=[]
    for c in shape.cuts:
        d=c['sec']['d'];W=c['sec']['o'].matrix_world
        for k in range(len(d['lanes'][0])):
            pts=[W@Vector(d['lanes'][j][k]) for j in range(4)]
            own.append((line.find(np.array(sum(pts,Vector())/4),.3)[0],pts,[d['flags'][j][k] if d['flags'][j] else None for j in range(4)]))
    # Just outside both ends of every section, or the lanes cross the bend between its last point and the road's next.
    keep={round(q%T,3) for c in shape.cuts for q in (c['s']-3,c['end']+3)}
    u=sorted({*(round(q,3) for q in u),*keep},key=lambda q:(q-grid)%T)
    while len(u)+len(own)>61:
        # The game has room for 61. Drop the road's point that the lane misses least without it: the one nearest
        # the line between its neighbors, sections' points included. Never the first, nor one beside a section.
        stops=sorted([(q,np.array(line.spot(q))) for q in u]+[(q,np.array(sum(p,Vector())/4)) for q,p,_ in own],key=lambda e:(e[0]-grid)%T)
        at={q:i for i,(q,_) in enumerate(stops)}
        def miss(q):
            i=at[q];a,b,c=stops[i-1][1],stops[i][1],stops[(i+1)%len(stops)][1];e=(c-a)[:2]
            return abs(float(np.cross(e,(b-a)[:2])))/max(1e-6,float(np.hypot(*e)))+.02*float(np.hypot(*e))
        q=min((q for q in u[1:] if q not in keep),key=miss);u.remove(q)
    stops=sorted([(q,None,None) for q in u]+own,key=lambda e:(e[0]-grid)%T);n=len(stops)
    for j,f in enumerate((.6,.2,-.2,-.6)):
        pts=[]
        for q,fixed,_ in stops:
            if fixed:pts.append(fixed[j]);continue
            l,r=shape.halves(q);mid=(l-r)/2;w=(l+r)/2-1.1;d=mid+f*w
            for b in shape.of('split'):
                away=abs(shape.rel(q,b));t=min(1,max(0,(b['length']/2+12-away)/10));t=t*t*(3-2*t)
                if t>0:d=d*(1-t)+(4.2 if f>0 else -4.2)*t+(.35 if abs(f)>.4 else -.35)*math.copysign(1,f)*t
            pts.append(Vector(level(q,d,.5)))
        o=items['lane%d'%j];k=bpy.data.meshes.new(o.name);c=sum(pts,Vector())/n
        k.from_pydata([p-c for p in pts],[(i,(i+1)%n) for i in range(n)],[]);k.attributes.new('route_order','INT','POINT').data.foreach_set('value',list(range(n)))
        was,place=o.data,o.matrix_world.copy()
        o.data=k;o.matrix_world=Matrix.Translation(c);lanes.carry(was,place,o,first)
        if own:
            now=lanes.own(o.data) or [lanes.FREE[j]]*n
            lanes.tag(o.data,[e[2][j] if e[1] and e[2][j] is not None else a for e,a in zip(stops,now)])
    for j in range(5):
        o=items.get('start%d'%j)
        if o:
            o['sf_gap']=.5;o.location=level(grid-(0 if j<4 else 14),(-4.2,-1.4,1.4,4.2,0)[j],.5);o.rotation_euler=(0,0,line.heading(grid)-math.pi/2)
    # Finish gates: one of each is enough. Boxes that belonged to the old route go out of reach.
    def box(o,lo,hi):o.location=[(p+q)/2 for p,q in zip(lo,hi)];o.scale=[max(.01,abs(q-p)/2) for p,q in zip(lo,hi)]
    def band(o,a,b):
        w=max(shape.halves(a))+3;c=np.array([line.spot(q,d) for q in (a,b) for d in (-w,w)]);lo,hi=c.min(0),c.max(0);lo[2]-=5;hi[2]+=9
        for j in (0,1):
            if hi[j]-lo[j]<3:hi[j]+=1.5;lo[j]-=1.5
        box(o,lo,hi);o['sf_gap']=o.location.z-float(line.spot((a+b)/2)[2])
    used=set();gate=None
    for i,(key,o) in enumerate(sorted((k,o) for k,o in items.items() if k.startswith('zone'))):
        flag=o['sf_flag']
        if flag==8 and gate is None:gate=o if first else None
        place={8:(-1.5,1.5),16:(-7.5,-4.5),32:(20,28)}.get(flag)
        if place and flag not in used:used.add(flag);band(o,grid+place[0],grid+place[1])
        else:
            if 'sf_gap' in o:del o['sf_gap']
            box(o,(-60+3*(i%40),-60+3*(i//40),-73),(-58+3*(i%40),-58+3*(i//40),-71))
    snow=[]
    def lap(p):return before.find(p,.6)
    def moved(p,size=0):
        """Where a thing at p goes: the same part of the lap, the same side of the trail."""
        s,d=lap(p);q=(s-begin_at)/before.total*T+grid;w=shape.halves(q%T)[0 if d>0 else 1]
        if first and abs(d)>w-.9-size/2 and 3<=size and not (size>=8.5 and abs(d)<=w):
            # Too wide for the kerb: stand on the first stretch of snow beside the road that is flat for its width,
            # such as the top of a wall, or go out of sight under the map. Measured on the new snow: walls are crests.
            if not snow:
                f=tools.terrain(root);M=f.matrix_world;snow.append(remodel.Ground([M@v.co for v in f.data.vertices],[tuple(p.vertices) for p in f.data.polygons]))
            side=math.copysign(1,d);xs=np.arange(w+.5,w+18,.5);up=Vector((0,0,60))
            zs=np.array([snow[0].near(Vector(line.spot(q,side*x))+up) or -99. for x in xs]);n=max(2,int(min(size,6)/.5))
            floor=float(line.spot(q)[2])-3      # not down on a frozen sea, out of sight
            for i in range(len(xs)-n):
                z=zs[i:i+n+1]
                if z.min()>floor and np.ptp(z)<.8:return s,q%T,np.r_[line.spot(q,side*(xs[i]+xs[i+n])/2)[:2],z.max()]
            return s,q%T,np.r_[line.spot(q)[:2],-73.]
        if first and abs(d)>w-.9-size/2:d=math.copysign(w+.35+max(0,size/2-1.2),d) if size<8.5 or abs(d)>w else 0
        if not first:
            # By how much the road moved here, so building twice moves nothing.
            return s,q%T,np.asarray(p,float)+line.spot(q,d)-before.spot(s,d)
        return s,q%T,line.spot(q,d,max(0,height(q%T))+(.5 if abs(d)>w else 0))
    start=next(i for k,i in original.items() if k=='start0')
    begin_at=before.find(xyz(start['points'][0]),.6)[0] if first else float(root.get('sf_grid',0))
    for key,o in items.items():
        if key.startswith('link'):
            pts=np.array([xyz(p)[:] for p in original[key]['points']]);home=original['start0']['points'][0]
            old=_first_lane(original,xyz);a=(old.find(pts.mean(0),.6)[0]-old.find(xyz(home),.6)[0])/old.total*T+grid
            w=shape.halves(a%T);p,q=line.spot(a,-w[1],.4),line.spot(a,w[0],.4);c=(p+q)/2
            o.matrix_world=Matrix.Translation(c);o.data.vertices[0].co=Vector(p-c);o.data.vertices[1].co=Vector(q-c)
    groups={}
    for key,o in items.items():
        if o.type!='MESH' or key=='Snowfield' or key.startswith(('lane','link','world')) or o.data is None:continue
        # Signs and their broken halves are separate files with the same number.
        groups.setdefault(key[-6:] if key.endswith('.psx') else key,[]).append(o)
    def middle(o):
        v=[o.matrix_world@x.co for x in o.data.vertices];return sum(v,Vector())/max(1,len(v))
    together=[]
    for parts in groups.values():
        # Only when they stand together: on Glacial Grind sign 01 and barrier 01 are far apart.
        heaps=[]
        for o in parts:
            m=middle(o);heap=next((h for h in heaps if (h[0]-m).length<3),None)
            if heap:heap[1].append(o)
            else:heaps.append((m,[o]))
        together+=[h[1] for h in heaps]
    for parts in together:
        v=np.array([(o.matrix_world@x.co)[:] for o in parts for x in o.data.vertices])
        if not len(v):continue
        c=np.r_[(v.min(0)+v.max(0))[:2]/2,v[:,2].min()];s0,s1,p=moved(c,float(np.ptp(v,0)[:2].max()))
        turn=Matrix.Rotation(line.heading(s1)-before.heading(s0),4,'Z');move=Matrix.Translation(p)@turn@Matrix.Translation(-Vector(c))
        for o in parts:o.matrix_world=move@o.matrix_world
    for o in root.all_objects:
        # Added props and circles keep their place on the road too.
        if o.get('sf_preview') and not first:
            s0,s1,p=moved(np.array(o.matrix_world.translation));o.location=p;o.rotation_euler.z+=line.heading(s1)-before.heading(s0)
    root['sf_grid']=grid
    banner(root,items,line,shape,before,begin_at,first)
    # A fall into a chasm is a wipeout.
    for o in [o for o in root.all_objects if o.get('sf_auto')]:bpy.data.objects.remove(o)
    for b in shape.of('jump'):
        if not b['gap']:continue
        w=max(shape.halves(b['s']))+1;c=np.array([line.spot(b['s']+q,d) for q in (.9,b['gap']-.9) for d in (-w,w)]);lo,hi=c.min(0),c.max(0)
        lo[2]-=b['depth']+2;hi[2]-=b['depth']*.55
        o=bpy.data.objects.new('Wipeout in chasm',None);items['zone0'].users_collection[0].objects.link(o)
        o.empty_display_type='CUBE';o['sf_key']='pit';o['sf_auto']=True;o['sf_flag']=2;o['sf_order']=[1,1,1];box(o,lo,hi)
    # So is a fall into a section's water: its course's own wipeout boxes come along.
    for c in shape.cuts:
        W=c['sec']['o'].matrix_world
        for *corners,(_,_,h) in c['sec']['d'].get('pits',[]):
            q=np.array([(W@Vector(p))[:] for p in corners])
            for lo,hi in upright(q[:,:2]):
                o=bpy.data.objects.new('Wipeout in '+c['sec']['o'].name,None);items['zone0'].users_collection[0].objects.link(o)
                o.empty_display_type='CUBE';o['sf_key']='pit';o['sf_auto']=True;o['sf_flag']=2;o['sf_order']=[1,1,1]
                box(o,(*lo,q[0,2]),(*hi,q[0,2]+h))
        # And a fall onto a patch of its ground cut off from the riders' snow, below it: the floor of a gap,
        # or a ledge that went on into more course at home. Stuck there, a rider would never be put back.
        for lo,hi in pockets(c['sec']['o'],c['sec']['d']):
            o=bpy.data.objects.new('Wipeout in '+c['sec']['o'].name,None);items['zone0'].users_collection[0].objects.link(o)
            o.empty_display_type='CUBE';o['sf_key']='pit';o['sf_auto']=True;o['sf_flag']=2;o['sf_order']=[1,1,1];box(o,lo,hi)
def pockets(so,d):
    """Boxes over a section's ground that riders cannot reach from its trail and that lies below it."""
    from mathutils.bvhtree import BVHTree
    W=so.matrix_world;b=bmesh.new();b.from_mesh(so.data);b.transform(W);b.verts.index_update();g=b.faces.layers.int.get(remodel.GROUND)
    if g is None:b.free();return []
    part={};n=0
    for f in b.faces:
        if f[g]!=1 or f in part:continue
        stack=[f];part[f]=n
        while stack:
            x=stack.pop()
            for e in x.edges:
                for y in e.link_faces:
                    if y[g]==1 and y not in part and abs(y.normal.z)>.5:part[y]=n;stack.append(y)
        n+=1
    groups={}
    for f,k in part.items():groups.setdefault(k,[]).append(f)
    lanes=[np.array([(W@Vector(p))[:] for p in lane]) for lane in d['lanes'] if len(lane)>1]
    track=np.array([(W@Vector(p))[:] for p in d['centre']]+[p for L in lanes for p in L])
    # Where riders go, a point every half unit along each lane and the centre line.
    path=[track[:len(d['centre'])]]+[np.concatenate([np.linspace(a,c,max(2,int(np.linalg.norm(c-a)*2))) for a,c in zip(L,L[1:])]) for L in lanes]
    path=np.concatenate(path);co=[v.co.copy() for v in b.verts];out=[]
    for k,fs in groups.items():
        t=BVHTree.FromPolygons(co,[[v.index for v in f.verts] for f in fs])
        if any(t.ray_cast(Vector((p[0],p[1],p[2]+1.5)),Vector((0,0,-1)),3.5)[0] for p in track):continue
        V=np.array([v.co[:] for f in fs for v in f.verts]);lo,hi=V.min(0),V.max(0)
        near=track[np.hypot(*(track[:,:2]-(lo[:2]+hi[:2])/2).T)<max(30,np.ptp(V[:,:2],0).max())]
        if not len(near) or hi[2]>near[:,2].min()-2:continue
        lo=lo-[0,0,1];hi=hi+[0,0,2.5]
        if ((path>=lo-[1,1,1.5])&(path<=hi+[1,1,1.5])).all(1).any():continue
        out.append((lo,hi))
    b.free();return out
def upright(q):
    """Boxes square to the map that stay inside a turned rectangle, since the game's boxes cannot turn.
    A strip's lower edge is the higher of the rectangle's lower edges at its two sides, and the reverse on top."""
    lo,hi=q.min(0),q.max(0)
    if min(abs(math.sin(2*math.atan2(*(q[1]-q[0])[::-1]))),1)<.05:return [(lo,hi)]
    def span(x):
        ys=[a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0]) for a,b in zip(q,np.roll(q,-1,0)) if min(a[0],b[0])<=x<=max(a[0],b[0]) and a[0]!=b[0]]
        return (min(ys),max(ys)) if ys else None
    n=int(np.clip(math.ceil((hi[0]-lo[0])/2.5),4,12));xs=np.linspace(lo[0],hi[0],n+1);out=[]
    for x0,x1 in zip(xs,xs[1:]):
        a,b=span(x0+1e-6),span(x1-1e-6)
        if a and b and min(a[1],b[1])-max(a[0],b[0])>.5:out.append(((x0,max(a[0],b[0])),(x1,min(a[1],b[1]))))
    return out
def _first_lane(original,xyz):return Line([xyz(p)[:] for p in original['lane0']['points']])

def banner(root,items,line,shape,before,begin_at,first):
    """The start banner shares one mesh with the water. Move the banner, sink the old water."""
    o=next((q for k,q in items.items() if k.startswith('world')),None)
    if not o:return
    M=o.matrix_world;q=np.array([(M@v.co)[:] for v in o.data.vertices]);par=list(range(len(q)));seen={}
    def top(i):
        while par[i]!=i:i=par[i]
        return i
    for i,p in enumerate(map(tuple,q.round(2))):par[top(i)]=top(seen.setdefault(p,i))
    for f in o.data.polygons:
        for i in f.vertices[1:]:par[top(i)]=top(f.vertices[0])
    parts={}
    for i in range(len(q)):parts.setdefault(top(i),[]).append(i)
    gate=before.spot(begin_at);near=[k for k in parts.values() if np.hypot(*(q[k].mean(0)-gate)[:2])<26 and np.ptp(q[k][:,2])>1]
    if not near:return
    flat=[i for k in near for i in k];c=np.r_[q[flat].mean(0)[:2],before.at('z',begin_at)];ahead=before.find(c)[0]-begin_at
    ahead=(ahead+before.total/2)%before.total-before.total/2;s=shape.start+ahead
    t=line.heading(s)-before.heading(begin_at+ahead);R=np.array([[math.cos(t),-math.sin(t),0],[math.sin(t),math.cos(t),0],[0,0,1]])
    q2=q.copy();q2[flat]=(q[flat]-c)@R.T+line.spot(s)
    if first:
        for k in parts.values():
            if k not in near:q2[k,2]=-74+(q[k,2]-q[k,2].min())*.02
    back=M.inverted()
    for v,p in zip(o.data.vertices,q2):v.co=back@Vector(p)
    o.data.update()

def panel(layout,s,c):
    road=track(s.root);box=layout.box();box.label(text='Road')
    def button(action,title,where=box):where.operator('sled.road',text=title).action=action
    if not road:
        box.label(text='Lay a new road through this course.');button('begin','Start a road');return
    row=box.row(align=True);button('edit','Edit the line',row);button('old','Show old snow' if not any(o.visible_get() for o in tagged(s.root,'oldsnow')) else 'Hide old snow',row)
    for k in ('width','style','grain','sea')+(('floor',) if road.sf_bit.sea else ()):box.prop(road.sf_bit,k)
    row=box.row(align=True);row.prop(s,'bit',text='');button('add','Add at 3D cursor',row)
    o=c.object
    if o and o.get('sf_key')=='bit':
        b=o.sf_bit;sub=box.box();sub.label(text=KINDS[b.kind])
        for k in dict(jump=('length','height','gap')+(('depth',) if b.gap else ()),table=('length','height'),rollers=('length','height'),split=('length','height'),pinch=('length','side','amount'),
                      cave=('length','height'),arch=('length','height'),banks=('length','style','side'),start=())[b.kind]:sub.prop(b,k)
    if o and o.get('sf_key')=='path':
        sub=box.box();sub.label(text='Shortcut')
        for k in ('width','style','hidden'):sub.prop(o.sf_bit,k)
    if o and o.get('sf_key') in ('oldsnow','piece') and not o.sf_model.mesh:button('lift','Lift selected faces as a landmark')
    row=box.row(align=True);row.prop(s,'stretch');button('section','Lift road section',row)
    row=box.row(align=True);button('collect','Collect landmarks' if not [o for o in tagged(s.root,'asset') if 'sf_section' not in o and course_of(o)==json.loads(s.root['sf_request'])['id']] else 'Collect again',row)
    if o and o.get('sf_key')=='asset':button('place','Place at 3D cursor',row)
    if others(s.root):button('bring','Bring in other libraries')
    button('lay','Build road')
    for n in json.loads(s.root.get('sf_road','[]'))[:4]:box.label(text=n['text'],icon='ERROR')

HELP=dict(
    begin='Draw a line along the old route, ready to bend into a new road',edit='Select the road and start moving its points',
    old='Show or hide the original snow, to lift landmarks from it',add='Put the chosen piece on the road at the 3D cursor. Shift + right-click moves the cursor',
    lift='Copy the selected faces into an object you can move, turn and scale',
    collect='Copy every set piece of this course, such as buildings, wrecks, ramps and ice, into a library above the map. Click one, then Place at 3D cursor. The library is not part of the track, only what you place',
    section='Copy the course\'s own road from the 3D cursor onward, trail, banks and all, into a row below the map. Click it, then Place at 3D cursor, and Build road runs your road through it. The row is not part of the track until you place it',
    bring='Copy the landmark libraries and road sections of your other imported courses into rows below this map, to place here. Their pictures come along',
    place='Put a copy of the selected library landmark on the snow at the 3D cursor. Move, turn and scale it like any object',lay='Make the snow from the road line and its pieces. Press it again after every change')
class Road(bpy.types.Operator):
    bl_idname='sled.road'
    bl_label='SledForge road'
    bl_options={'UNDO'}
    action:bpy.props.StringProperty()
    @classmethod
    def description(cls,c,p):return HELP.get(p.action,'')
    def invoke(self,context,event):
        s=context.scene.sf
        if self.action=='lay' and s.root and track(s.root):
            # Shape changes made in Edit Mode reach the mesh only on leaving it.
            if context.mode!='OBJECT':bpy.ops.object.mode_set(mode='OBJECT')
            if shaped(s.root):
                return context.window_manager.invoke_confirm(self,event,title='Replace your snow?',icon='WARNING',confirm_text='Replace snow',
                    message='Build road makes new snow. Changes you made to Snowfield by hand since the last build will be erased.')
        return self.execute(context)
    def execute(self,c):
        s=c.scene.sf;a=self.action
        from . import ready
        try:
            ready(s)
            if a!='lift' and c.mode!='OBJECT':bpy.ops.object.mode_set(mode='OBJECT')
            o=None
            if a=='begin':o=begin(c,s)
            elif a=='add':o=add(c,s,s.bit,c.scene.cursor.location)
            elif a=='lift':o=lift(c,s)
            elif a=='collect':
                found=collect(c,s);self.report({'INFO'},f'{len(found)} landmarks in the library, above the map');o=found[0]
            elif a=='place':
                o=place(c,s)
                if 'sf_section' in o:self.report({'INFO'},'Placed. Build road now bends the road into it. Move it with G, turn it with R')
                n=o.pop('sf_swapped',0)
                if n:self.report({'WARNING'},f'This course had no room for {n} of its pictures, so they show the closest looking picture of this course')
            elif a=='bring':
                n=bring(c,s);self.report({'INFO'},f'{n} pieces from other courses in rows below the map. Click one, then Place at 3D cursor')
            elif a=='section':
                o=lift_section(c,s);self.report({'INFO'},f'Lifted {len(o.data.polygons)} faces into the row below the map. Click it, then Place at 3D cursor')
            elif a=='old':
                old=next(iter(tagged(s.root,'oldsnow')),None)
                if not old:raise ValueError('The old snow appears here after the first Build road')
                show=old.hide_get();old.hide_set(not show);o=old if show else None
            elif a=='edit':o=track(s.root)
            elif a=='lay':
                lost=shaped(s.root);faces,notes=lay(c,s)
                if lost:self.report({'WARNING'},'Replaced snow that was changed by hand. Undo brings it back')
                self.report({'WARNING'} if notes else {'INFO'},notes[0][0] if notes else f'Built the road, {faces} faces')
            if o:
                bpy.ops.object.select_all(action='DESELECT');o.select_set(True);c.view_layer.objects.active=o
                if a=='edit':bpy.ops.object.mode_set(mode='EDIT')
        except Exception as e:
            if not isinstance(e,(ValueError,RuntimeError)):
                import traceback;traceback.print_exc()
            self.report({'ERROR'},str(e));return {'CANCELLED'}
        return {'FINISHED'}

classes=(Bit,Road)
def register():bpy.types.Object.sf_bit=PointerProperty(type=Bit)
def unregister():del bpy.types.Object.sf_bit
