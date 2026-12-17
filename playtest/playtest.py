#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""Race an exported disc in the real game, without a window, and grade it.

    python3 playtest/playtest.py "My Run.cue" --slot 9 --laps 1

Needs a folder (SLED_EMU or --emu) holding pcsx_rearmed_libretro.dylib, scph5501.bin
and `select`, a saved state on the track select screen with Super Snocross 1 chosen.
None of those belong in this repository. See playtest/README.md.
"""
import argparse,json,math,os,struct,subprocess as sp,sys,tempfile,zlib
from pathlib import Path

HERE=Path(__file__).resolve().parent
FILES=('pcsx_rearmed_libretro.dylib','scph5501.bin','select')
MENU=[9,10,11,1,2,3,4,5,6,7,8]   # order on the track select screen
CROSS,LEFT,RIGHT=1,64,128        # libretro button bits
STEP=6                           # frames between steering decisions, 10 a second
NAMES=['Autopilot','Rider 2','Rider 3','Rider 4']

def png(path,w,h,rgb):
    rows=b''.join(b'\0'+rgb[y*w*3:(y+1)*w*3] for y in range(h))
    def chunk(t,d):return struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d))
    head=struct.pack('>2I5B',w,h,8,2,0,0,0)
    Path(path).write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',head)+chunk(b'IDAT',zlib.compress(rows))+chunk(b'IEND',b''))

def sheet(path,images,cols=6):
    cols=min(cols,len(images))
    if not cols:return
    W,H=max(i[0] for i in images),max(i[1] for i in images)
    rows=-(-len(images)//cols)
    out=bytearray(W*cols*H*rows*3)
    for n,(w,h,d) in enumerate(images):
        for y in range(h):
            o=((n//cols*H+y)*W*cols+n%cols*W)*3
            out[o:o+w*3]=d[y*w*3:(y+1)*w*3]
    png(path,W*cols,H*rows,bytes(out))

def dense(lane,step=150):
    """Points along a closed lane, each tagged with its fraction of the lap."""
    n=len(lane)
    for i in range(n):
        a,b=lane[i],lane[(i+1)%n]
        m=max(1,int(math.dist(a,b)/step))
        for t in range(m):yield (i+t/m)/n,[p+(q-p)*t/m for p,q in zip(a,b)]

class Course:
    def __init__(self,lanes):
        self.samples=[s for lane in lanes for s in dense(lane)]
        # Lanes split at forks, so follow one lane instead of the average.
        self.line=list(dense(lanes[0]))
    def distance(self,p,q):
        return math.hypot(p[0]-q[0],p[2]-q[2],.5*(p[1]-q[1]))
    def locate(self,p,last=None):
        """(laps travelled, distance from the nearest lane), searching near the last position."""
        best=self.scan(p,last,-.04,.08)
        # Cutting a long corner or being put back on the trail can leave that window.
        if best is None or best[1]>2500:best=min(filter(None,(best,self.scan(p,last,-.25,.25))),key=lambda b:b[1])
        return best
    def scan(self,p,last,lo,hi):
        best=None
        for u,q in self.samples:
            if last is not None:
                d=(u-last+.5)%1-.5
                if not lo<d<hi:continue
                u=last+d
            e=self.distance(p,q)
            if best is None or e<best[1]:best=(u,e)
        return best
    def target(self,laps,ahead=1100):
        n=len(self.line);u=laps%1
        k=min(range(n),key=lambda i:abs(self.line[i][0]-u))
        while ahead>0:
            a,b=self.line[k%n][1],self.line[(k+1)%n][1]
            ahead-=math.hypot(b[0]-a[0],b[2]-a[2]);k+=1
        return self.line[k%n][1]

class Emulator:
    def __init__(self,cue,emu,tmp):
        self.tmp=tmp
        for f in FILES:os.symlink((emu/f).resolve(),Path(tmp)/f)
        sp.run(['cc','-w','-O2',str(HERE/'ride.c'),'-o',tmp+'/ride'],check=True)
        self.p=sp.Popen(['./ride',str(cue)],cwd=tmp,stdin=sp.PIPE,stdout=sp.PIPE,stderr=sp.DEVNULL,text=True)
    def send(self,s):print(s,file=self.p.stdin,flush=True)
    def ask(self,s):
        self.send(s);r=self.p.stdout.readline()
        if not r:raise RuntimeError('The emulator stopped')
        return r
    def sleds(self):
        t=list(map(int,self.ask('t').split()))
        return [t[5*j:5*j+5] for j in range(4)]
    def picture(self):
        self.ask('ishot.ppm')
        _,size,_,data=Path(self.tmp,'shot.ppm').read_bytes().split(b'\n',3)
        return (*map(int,size.split()),data)
    def close(self):
        self.p.kill();self.p.wait()

def where(q):return f'X {q[0]/100:.1f}, Y {q[2]/100:.1f}, Z {-q[1]/100:.1f}'

def race(cue,slot,laps=1,emu=None,shots=None,limit=300,wait=0,every=10,log=lambda *a:None):
    emu=Path(emu or os.environ.get('SLED_EMU') or '.')
    missing=[f for f in FILES if not (emu/f).is_file()]
    if missing:raise SystemExit(f'Missing {", ".join(missing)}. Set SLED_EMU to the emulator folder, see playtest/README.md.')
    if slot not in MENU:raise SystemExit('Choose course 1 to 11. Super Snocross 4 to 6 are locked in the saved state.')
    cue=Path(cue).resolve()
    binary=cue.parent/cue.read_text(encoding='utf-8').split('"')[1]
    data=json.loads(sp.check_output(['node',str(HERE/'lanes.mjs'),str(binary),str(slot)]))
    course=Course(data['lanes'])
    images=[]
    with tempfile.TemporaryDirectory() as tmp:
        game=Emulator(cue,emu,tmp)
        try:
            game.send('lselect 0 60'+f' {RIGHT} 4 0 56'*MENU.index(slot)+f' {CROSS} 6')
            # The menu shows sleds too, so wait until all four sit on this disc's grid.
            for _ in range(60):
                game.send('0 30');grid=game.sleds()
                if all(min(math.hypot(q[0]-g[0],q[2]-g[2]) for g in data['grid'])<120 for q in grid):break
            else:
                images.append(game.picture())
                return dict(slot=slot,loaded=False,ok=False,problems=['The course did not load'])
            at=[course.locate(q)[0] for q in grid]
            at=[a-1 if a>.5 else a for a in at]
            mark=at[:];done=[None]*4;far=[0]*4;stall=[0]*4;longest=[0]*4;went=None;rescues=0
            for f in range(limit*60//STEP):
                sleds=game.sleds()
                if went is None and any(math.hypot(a[0]-b[0],a[2]-b[2])>200 for a,b in zip(sleds,grid)):went=f
                for j,q in enumerate(sleds):
                    if went is None or done[j] is not None:continue
                    at[j],e=course.locate(q,at[j]);far[j]=max(far[j],e)
                    if at[j]>mark[j]+.004:mark[j]=at[j];stall[j]=0
                    else:stall[j]+=1;longest[j]=max(longest[j],stall[j])
                    if at[j]>=laps:done[j]=round((f-went)*STEP/60,1)
                if f%max(1,round(every*60/STEP))==0:
                    if shots:images.append(game.picture())
                    log(f'{f*STEP//60:4d}s',*['%.3f'%a for a in at],*[tuple(q[:3]) for q in sleds[:2]])
                # The autopilot never brakes and wedges itself against rocks. Put it back on the lane a little
                # further on, so the pictures cover the whole lap. It has no say in the verdict anyway.
                if stall[0]>=30 and stall[0]%30==0 and done[0] is None:
                    q=course.target(at[0],1500*stall[0]//30);game.send('p%d,%d,%d'%(q[0],q[1]-150,q[2]));rescues+=1
                waiting=[s for s,d in zip(stall,done) if d is None]
                if not waiting or min(waiting)>300:break
                x,y,z,u,v=sleds[0];X,_,Z=course.target(at[0])
                turn=math.remainder(math.atan2(Z-z,X-x)-(math.atan2(v-z,u-x)-.756),math.tau)
                # Holding the player at the start reshuffles the traffic for a second opinion.
                if f<wait*10:game.send(f'0 {STEP}');continue
                game.send(f'{CROSS|(LEFT if turn>.08 else RIGHT if turn<-.08 else 0)} {STEP}')
        finally:
            game.close()
            if shots:sheet(shots,images)
    problems=[]
    for j,name in enumerate(NAMES):
        if done[j] is None:problems.append(f'{name} stopped at lap {at[j]:.2f}, Blender {where(sleds[j])}')
        elif longest[j]>80:problems.append(f'{name} was held up for {longest[j]*STEP//60}s')
    # The game's own riders decide. The autopilot never brakes, so it only adds information.
    return dict(slot=slot,loaded=True,ok=all(done[1:]),seconds=done,laps=[round(a,2) for a in at],
                held_up=[s*STEP//60 for s in longest],rescues=rescues,farthest=[round(d) for d in far],problems=problems)

if __name__=='__main__':
    a=argparse.ArgumentParser(description=__doc__,formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument('cue')
    a.add_argument('--slot',type=int,required=True,help='1 to 8 mountain courses, 9 to 11 Super Snocross 1 to 3')
    a.add_argument('--laps',type=int,default=1,choices=(1,2,3))
    a.add_argument('--emu',help='emulator folder, instead of SLED_EMU')
    a.add_argument('--shots',help='write a PNG sheet of pictures taken along the way')
    a.add_argument('--every',type=float,default=10,help='seconds between pictures')
    a.add_argument('--limit',type=int,default=300,help='most seconds of game time')
    a.add_argument('--wait',type=int,default=0,help='seconds to hold the autopilot at the start, to vary the race')
    a.add_argument('-v',action='store_true',help='print progress')
    o=a.parse_args()
    result=race(o.cue,o.slot,o.laps,o.emu,o.shots,o.limit,o.wait,o.every,print if o.v else lambda *_:None)
    print(json.dumps(result,indent=1))
    sys.exit(0 if result['ok'] else 1)
