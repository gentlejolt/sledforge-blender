# SPDX-License-Identifier: GPL-3.0-or-later
from pathlib import Path
import zipfile
root=Path(__file__).resolve().parent
dest=root.parent/'sledforge'
src='\n'.join((root/k).read_text(encoding='utf-8') for k in 'base props shapes flow model'.split())
def inject(old,new):
    global src
    assert src.count(old)==1,old
    src=src.replace(old,new)
inject('else if(p.bends?.length&&sceneryAsset(f.name))','else if(p.assets?.has(f.name))f.bytes=pack(p.assets.get(f.name))\n else if(p.bends?.length&&sceneryAsset(f.name))')
inject('const world=/^(IG0', 'const world=wildSource[key]||(/^(IG0')
inject("?'05':'01'", "?'05':'01')")
inject('if(P.newTrack&&(slot!==9', 'if(P.wild)resources=P.wild(resources)\n if(P.newTrack&&(slot!==9')
inject(' propTextures(d,resources,suffix,p.id)',' if(layout)allocate(d,resources,suffix);else propTextures(d,resources,suffix,p.id)')
inject('placeObjects(P,G,C,bin,game):null','placeObjects(P,G,C,P.donorBin||bin,game):null')
inject('let nodes=Array.from({length:count}', 'faces=faces.filter((_,i)=>files.psx.raw[8+12*N+28*i+13]!==2)\n let nodes=Array.from({length:count}')
inject('let resources=P.objects','if(P.patch)P.patch(raw)\n let resources=P.objects')
inject('if(!P.newTrack)check(G.lift','if(!P.newTrack&&!P.patch)check(G.lift')
inject('else if(G.lift||bent||','else if(P.patch||G.lift||bent||')
inject('if(G.displace)groupFaces', '''if(P.appearance)P.appearance(name,raw[name])
 if(G.displace||P.reorder)groupFaces''')
inject("if(resources&&/^world", "if((resources||p.images)&&/^world")
inject('if(layout)allocate(d,resources,suffix);else propTextures(d,resources,suffix,p.id)', '''if(resources){if(layout)allocate(d,resources,suffix);else propTextures(d,resources,suffix,p.id)}
 if(p.images)imprint(d,p.images)''')
inject('const value=((t&~7)-h-lift(X,Z,(t&~7)+24000))|(m<0?t&7:m)', '''const height=(t&~7)-h-lift(X,Z,(t&~7)+24000)
 const value=height|(p.paint?p.paint.sample(X,Z,height+24000,m<0?t&7:m):(m<0?t&7:m))''')
inject('const extras=resources?.extras||[]\n list.splice', '''if(p.destination===12){
 for(const f of list.slice(0,split)){
 if(f.bytes[0]!==16||f.bytes[1]!==251||/world/i.test(f.name))continue
 const smaller=pack(unpack(f.bytes))
 if(smaller.length<f.bytes.length)f.bytes=smaller
 }}
 const extras=resources?.extras||[]
 list.splice''')
# Group special faces by the NOR vertices instead of unrelated regular vertices.
inject('function groupFaces(mesh,box){','function groupFaces(mesh,box,nor,stride){')
inject('let q=8+d.getUint32(k+j*4,true)*12;X+=d.getInt16(q,true);Z+=d.getInt16(q+4,true)', '''const idx=d.getUint32(k+j*4,true),special=mesh[k+13]===2&&nor
 const bank=special?nor:d,q=special?idx*stride:8+idx*12
 X+=bank.getInt16(q,true);Z+=bank.getInt16(q+4,true)''')
inject("groupFaces(raw[name],raw[name==='psx'?'box':'nbox'])","groupFaces(raw[name],raw[name==='psx'?'box':'nbox'],P.nor?.(name),name==='psx'?28:32)")
inject('faces=faces.filter((_,i)=>files.psx.raw','faces=faces.filter((f,i)=>(f.original=i,files.psx.raw')
inject('28*i+13]!==2)\n let nodes','28*i+13]!==2))\n let nodes')
inject('12*c.verts.length+28*i+12','12*c.verts.length+28*(f.original??i)+12')
from field import expand
src=expand(src)
(dest/'engine.cjs').write_text(src+'\n'+(root/'paint.cjs').read_text(encoding='utf-8')+'\n'+(root/'bridge.cjs').read_text(encoding='utf-8'),encoding='utf-8')
(root.parent/'dist').mkdir(exist_ok=True)
with zipfile.ZipFile(root.parent/'dist'/'SledForge-Blender.zip','w',zipfile.ZIP_DEFLATED) as z:
    z.write(root.parent/"LICENSE","sledforge/LICENSE")
    z.write(root.parent/"GUIDE.md","sledforge/GUIDE.md")
    for name in ('__init__.py','tools.py','engine.cjs'):
        z.write(dest/name,'sledforge/'+name)
