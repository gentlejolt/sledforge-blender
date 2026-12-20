#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""Export tracks with the engine, race each one in the real game, and delete it.

    STORM_BIN="...Track 01.bin" SLED_EMU="..." python3 playtest/suite.py [filter]

Keeps at most one 280 MB disc copy at a time, in a temporary folder.
"""
import json,math,os,re,subprocess as sp,sys,tempfile
from pathlib import Path
import playtest
ROOT=Path(__file__).resolve().parent.parent
SOURCE=os.environ['STORM_BIN']
text=(ROOT/'sledforge/__init__.py').read_text(encoding='utf-8')
LOOP=json.loads(re.search(r'^initial=(.*)$',text,re.M)[1])
SKIN=dict(plain='',canyon='BC01',rally='IC06',glacier='IA05',forest='IA05')

def engine(**request):
    r=sp.run(['node',str(ROOT/'sledforge/engine.cjs')],input=json.dumps(request),capture_output=True,text=True)
    if r.returncode:raise ValueError(r.stderr.splitlines()[0])
    return r.stdout

HILLS=[0,0,600,1400,2400,3000,3000,2600,1800,2400,3600,2400,1200,600,200,0]   # game units below the first point

def starting(at,back=False,nodes=None):
    """The loop started at point `at`, ridden the other way round with back."""
    nodes=nodes or LOOP;turned=nodes[at:]+nodes[:at]
    return turned[:1]+turned[1:][::-1] if back else turned

def route(slot,style='glacier',nodes=LOOP,width=1340,heights=None,level=0,snap=None):
    layout=dict(nodes=nodes,width=width,style=style,bankSkin=SKIN[style],trim=True)
    if snap:layout['snap']=snap
    if heights:layout['heights']=heights
    if level:layout['level']=level
    return dict(source=SOURCE,id=slot,layout=layout),lambda edits:None

def hill(slot,height=200,radius=1500,at=.4):
    """Raise the snow across the racing line of an original course, leaving the AI lanes alone."""
    def edit(edits):
        lane=edits['lane0']['points'];c=lane[int(len(lane)*at)]
        for p in edits['Snowfield']['points']:
            d=math.hypot(p[0]-c[0],p[2]-c[2])/radius
            if d<1 and abs(p[1]-c[1])<900:p[1]-=round(height*(1-d*d)**2)
    return dict(source=SOURCE,id=slot,layout=None),edit

def big(nodes=LOOP,room=(16200,13600)):
    """The loop stretched to fill the blue frame Blender draws for a 1340-unit trail."""
    xs,zs=[p[0] for p in nodes],[p[1] for p in nodes];cx,cz=(max(xs)+min(xs))/2,(max(zs)+min(zs))/2
    kx,kz=room[0]*2/(max(xs)-min(xs)),room[1]*2/(max(zs)-min(zs))
    return [[round((x-cx)*kx),round((z-cz)*kz)] for x,z in nodes]

CASES={
    # Filling the blue frame, with quarter texture steps (the default) and half ones.
    **{f'big {style} {slot}':(route,slot,style,big()) for slot,style in [(9,'glacier'),(1,'forest'),(5,'canyon'),(11,'rally'),(9,'plain')]},
    **{f'big half {style} {slot}':(route,slot,style,big(),1340,None,0,2) for slot,style in [(9,'canyon'),(10,'forest')]},
    **{f'new {style} {slot}':(route,slot,style) for slot,style in [(9,'glacier'),(9,'plain'),(9,'canyon'),(10,'forest'),(11,'rally'),(1,'forest'),(5,'glacier'),(8,'canyon')]},
    **{f'hills {style} {slot}':(route,slot,style,LOOP,1340,HILLS) for slot,style in [(9,'glacier'),(10,'plain'),(5,'canyon')]},
    # Starts elsewhere on the loop, in both directions, square to the map and at an angle.
    **{f'start {name} {slot}':(route,slot,'glacier',starting(at,back)) for name,at,back,slot in [('south',0,True,9),('point 7',7,False,2),('point 4',4,False,9),('point 4 back',4,True,5)]},
    # Hills started in a valley, built where they were drawn.
    'start low point 7 9':(route,9,'glacier',starting(7),1340,[h-HILLS[7] for h in starting(7,nodes=HILLS)],HILLS[7]),
    **{f'hill {slot}':(hill,slot) for slot in range(1,12)},
}

def export(case,output):
    make,*args=case;request,edit=make(*args)
    items=json.loads(engine(**request))['items']
    edits={i['key']:{k:i.get(k) for k in ('points','yaw','flag')} for i in items}
    edits={k:{a:b for a,b in v.items() if b is not None} for k,v in edits.items()}
    edit(edits)
    return engine(**request,output=output,preview=False,paint=None,objects=[],zones=[],surfaces=[],paths=[],edits=edits,swap=False)

if __name__=='__main__':
    failed=[]
    for name,case in CASES.items():
        if len(sys.argv)>1 and not re.search(sys.argv[1],name):continue
        with tempfile.TemporaryDirectory(prefix='sledforge-') as d:
            try:
                export(case,d+'/track.bin')
                cue=Path(d)/'track.cue'
                if not cue.exists():cue.write_text('FILE "track.bin" BINARY\n  TRACK 01 MODE2/2352\n    INDEX 01 00:00:00\n')
                shots=os.environ.get('SHOTS')
                # Riders can jam in tight spots even on original courses, depending on traffic.
                # Vary the start before blaming the track.
                for tries,wait in enumerate((0,20,30),1):
                    r=playtest.race(cue,case[1],wait=wait,shots=shots and f'{shots}/{name}.png')
                    if r['ok']:break
                if tries>1:r['problems'].insert(0,f'took {tries} starts')
            except (ValueError,RuntimeError) as e:r=dict(ok=False,problems=[str(e)])
        print(f"{'ok  ' if r['ok'] else 'FAIL'} {name:18} {r.get('seconds','')} {'; '.join(r['problems'])}",flush=True)
        if not r['ok']:failed.append(name)
    print('Failed:',', '.join(failed) or 'none')
    sys.exit(bool(failed))
