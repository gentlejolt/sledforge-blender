// SPDX-License-Identifier: GPL-3.0-or-later
// A bounded smooth displacement. Its maximum derivative is below one,
// so each step has a unique inverse, including between control points.
function weightAt(x,z,b){
 const u=(x-b[0])/b[2],v=(z-b[1])/b[2],q=1-u*u-v*v
 return q<=0?0:q*q
}
function warp(x,z,bends){
 for(let b of bends){let k=weightAt(x,z,b);x=Math.round(x+k*b[3]);z=Math.round(z+k*b[4])}
 return [Math.round(x),Math.round(z)]
}
function reverseWarp(x,z,bends){
 for(let i=bends.length-1;i>=0;i--){
 let b=bends[i],k=weightAt(x,z,b)
 if(!k)continue
 let a=0,c=1
 for(let j=0;j<17;j++){
 let t=(a+c)/2
 if(t<weightAt(x-b[3]*t,z-b[4]*t,b))a=t;else c=t
 }
 x-=b[3]*c;z-=b[4]*c
 }
 return [x,z]
}
function checkBends(p){
 if(p.bends===undefined)return
 check(!p.newTrack&&Array.isArray(p.bends)&&p.bends.length<=48&&p.bends.every(b=>Array.isArray(b)&&b.length===5&&b.every(Number.isInteger)&&Math.abs(b[0])<32768&&Math.abs(b[1])<32768&&b[2]>=640&&b[2]<=13000&&Math.hypot(b[3],b[4])<=.451*b[2]&&len(b,p.nodes[0])>=b[2]),'Invalid course bend.')
}
function carryEdits(p,b){
 let move=([x,z])=>warp(x,z,[b])
 p.nodes=p.nodes.map(move)
 p.strokes=p.strokes.map(a=>[...move(a),...a.slice(2)])
 for(let f of p.features||[])f.points=f.points.map(move)
 for(let o of p.objects||[]){
 let [x,z]=move([o.x,o.z]),[u,w]=move([o.x+160,o.z])
 o.angle=(o.angle+Math.round(Math.atan2(w-z,u-x)*12/Math.PI)*15+360)%360
 Object.assign(o,{x,z})
 }
 ;(p.bends??=[]).push(b)
}
function flowPreview(c,p){
 if(!p.bends?.length)return c
 let v=c.verts.map(([x,y,z])=>{let [X,Z]=warp(x,z,p.bends);return [X,y,Z]})
 return {...c,verts:v,surface:(x,z)=>c.surface(...reverseWarp(x,z,p.bends))}
}
function moveMesh(bytes,bends,stride=12,rigid=false){
 let d=view(bytes),n=d.getUint32(0,true),faces=d.getUint32(4,true)
 check(bytes.length===8+n*stride+faces*28,'Unexpected mesh size')
 let X=0,Z=0,A=0,B=0,cs=1,sn=0
 if(rigid&&n){
 for(let i=0;i<n;i++){X+=d.getInt16(8+i*stride,true)/n;Z+=d.getInt16(12+i*stride,true)/n}
 ;[A,B]=warp(X,Z,bends)
 let [u,w]=warp(X+128,Z,bends),[a,b]=warp(X,Z+128,bends),angle=Math.atan2(w-B-a+A,u-A+b-B)
 cs=Math.cos(angle);sn=Math.sin(angle)
 }
 for(let i=0;i<n;i++){
 let j=8+i*stride,x=d.getInt16(j,true),z=d.getInt16(j+4,true)
 let [u,v]=rigid?[Math.round(A+cs*(x-X)-sn*(z-Z)),Math.round(B+sn*(x-X)+cs*(z-Z))]:warp(x,z,bends)
 check(Math.abs(u)<32768&&Math.abs(v)<32768,'Move this bend closer to the course.')
 d.setInt16(j,u,true);d.setInt16(j+4,v,true)
 }
}
// Each spatial cell has two start indices. Textured and snow passes
// retain complete 28-byte records, including UVs and material flags.
function groupFaces(mesh,box,nor,stride){
 let d=view(mesh),b=view(box),N=d.getUint32(0,true),M=d.getUint32(4,true),t=8+12*N
 let [x,z,w,h]=[0,4,6,10].map(k=>b.getInt16(k,true)),bins=Array.from({length:w*h},()=>[[],[]])
 check(box.length===12+4*w*h)
 for(let i=0;i<M;i++){
 let k=t+28*i,X=0,Z=0
 for(let j=0;j<3;j++){const idx=d.getUint32(k+j*4,true),special=mesh[k+13]===2&&nor
 const bank=special?nor:d,q=special?idx*stride:8+idx*12
 X+=bank.getInt16(q,true);Z+=bank.getInt16(q+4,true)}
 let u=clamp(Math.floor((X/3-x)/512),0,w-1),v=clamp(Math.floor((Z/3-z)/512),0,h-1)
 bins[u*h+v][mesh[k+13]===1?1:0].push(k)
 }
 let copy=mesh.slice(),i=0
 bins.forEach((g,j)=>g.forEach((list,a)=>{
 b.setUint16(12+j*4+a*2,i,true)
 for(let k of list)mesh.set(copy.subarray(k,k+28),t+28*i++)
 }))
 check(i===M)
}
function moveGame(raw,bends){
 let g=view(raw),s=k=>g.getInt16(k,true),write=(k,v)=>g.setInt16(k,Math.round(v),true)
 function point(k){let [a,b]=warp(s(k),s(k+4),bends);write(k,a);write(k+4,b)}
 let n=s(4)
 for(let j=0;j<s(0);j++){
 let base=0x590+512*j,pts=Array.from({length:n},(_,i)=>[s(base+8*i),s(base+8*i+4)])
 for(let i=0;i<n;i++)point(base+i*8)
 for(let i=0;i<n;i++){
 let k=base+i*8,q=base+(i+1)%n*8,[x,z]=pts[i],[u,v]=pts[(i+1)%n]
 let a=Math.atan2(s(q)-s(k),s(q+4)-s(k+4))-Math.atan2(u-x,v-z)
 write(k+6,s(k+6)+16*Math.round(a*2048/Math.PI))
 }}
 for(let i=0;i<s(8);i++){
 let k=0x1590+116*i
 for(let j=0;j<=Math.min(12,s(k+4));j++)point(k+12+8*j)
 }
 for(let i=0;i<s(20);i++){
 let k=0x1bb8+20*i
 if(s(k)!==9){point(k+4);point(k+12)}
 }
 for(let i=0;i<s(24);i++){
 let k=0x1fa0+20*i
 let [x,z,u,v]=[0,4,6,10].map(j=>s(k+j))
 let q=[[x,z],[x,v],[u,z],[u,v],[(x+u)/2,(z+v)/2]].map(([X,Z])=>warp(X,Z,bends))
 for(let j=0;j<2;j++){let a=q.map(p=>p[j]);write(k+j*4,Math.min(...a));write(k+6+j*4,Math.max(...a))}
 }
}
// CLX uses 128-unit cells, optional 64-unit detail and two-level samples.
// Detail records occupy runs of six otherwise unused cells.
function collisionField(c){
 let {W,x,z,size}=c,H=size/W,d=view(c.files.clx.raw),a=new Int16Array(size),stored=new Uint8Array(size)
 for(let i=0;i<size;i++){
 let t=a[i]=d.getInt16(20+i*2,true)
 if(t>=-16384)stored.fill(1,(t+16384)*2,(t+16384)*2+6)
 }
 function cell(u,v){let i=v*W+u;return u<0||v<0||u>=W||v>=H||stored[i]?-26000:a[i]}
 function corner(u,v){let k=cell(u,v);return k>=-16384?a[2*(k+16384)]:k}
 function sample(X,Z){
 let U=(X-x)/128+2,V=(Z-z)/128+2,u=Math.floor(U),v=Math.floor(V),r=U-u,s=V-v,t=cell(u,v)
 let grid=[corner(u,v),corner(u+1,v),corner(u,v+1),corner(u+1,v+1)]
 if(t>=-16384){
 let k=2*(t+16384),j=(r>=.5?1:0)+(s>=.5?3:0)
 let q=[a[k],a[k+1],grid[1],a[k+2],a[k+3],a[k+4],grid[2],a[k+5],grid[3]]
 grid=[q[j],q[j+1],q[j+3],q[j+4]];r=r*2%1;s=s*2%1
 }
 let n=grid[(r>=.5?1:0)+(s>=.5?2:0)]
 if(n<=-26000||grid.some(q=>q<=-26000||Math.abs(q-n)>768))return n
 let [A,B,D,E]=grid.map(q=>q&~7)
 return round((A*(1-r)+B*r)*(1-s)+(D*(1-r)+E*r)*s)|(n&7)
 }
 return {a,stored,cell,sample}
}
function shiftCollision(c,p,raw,lift){
 let {x,z,W,size}=c,{a,stored,cell,sample}=collisionField(c),H=size/W,g=view(raw),bends=p.bends
 let result=new Int16Array(size),detail=[],occupied=new Uint8Array(size),tails=new Map(),newPairs=[]
 const count=g.getInt32(20+2*size,true)
 function at(X,Z){
 let [u,v]=reverseWarp(X,Z,bends),n=sample(u,v)
 if(n===-26000)return n
 let [h,m]=brush(p,X,Z)
 if(!h&&m<0&&!lift)return n
 function edit(t,layer=false){
 if(t===-26000||t>=-16384)return t
 let q=((t&~7)-h-(lift?.(X,Z,(t&~7)+24000)||0))|(m<0?t&7:m)
 check((layer?q>=-32768:q> -26000)&&q!==-26000&&q< -16384,'Height exceeds the collision range. Reduce the height near this bend.')
 return q
 }
 if(n> -26000)return edit(n)
 let k=24+size*2+(-26000-n)*4,A=edit(g.getInt16(k,true),true),B=edit(g.getInt16(k+2,true),true),key=A+','+B
 if(A===g.getInt16(k,true)&&B===g.getInt16(k+2,true))return n
 if(!tails.has(key)){tails.set(key,-26000-count-newPairs.length);newPairs.push([A,B])}
 return tails.get(key)
 }
 for(let i=0;i<size;i++){
 let X=x+(i%W-2)*128,Z=z+(Math.floor(i/W)-2)*128
 let [u,v]=reverseWarp(X,Z,bends),t=cell(Math.round((u-x)/128)+2,Math.round((v-z)/128)+2)
 result[i]=at(X,Z)
 if(t>=-16384)detail.push([i,X,Z])
 if(result[i]!==-26000||t>=-16384)occupied[i]=1
 }
 let slots=[]
 for(let i=0;i+5<size;i+=2){
 if(i%W+6>W)continue
 let clear=true
 for(let j=i;j<i+6&&clear;j++)if(occupied[j]||occupied[j-W]||occupied[j+W]||occupied[j-1]||occupied[j+1])clear=false
 if(clear){slots.push(i);i+=4}
 }
 // Prefer locations that previously held data and keep full detail along the route.
 slots.sort((a,b)=>stored[a]-stored[b])
 let curveCached=curve(p.nodes);if(slots.length<detail.length)detail.sort((a,b)=>distance(a[1],a[2],curveCached)-distance(b[1],b[2],curveCached))
 for(let [i,X,Z] of detail){
 if(!slots.length)break
 let j=slots.pop()
 for(let [n,[u,v]] of [[0,0],[64,0],[0,64],[64,64],[128,64],[64,128]].entries())result[j+n]=at(X+u,Z+v)
 result[i]=j/2-16384
 }
 for(let i=0;i<size;i++)g.setInt16(20+i*2,result[i],true)
 if(!newPairs.length)return raw
 check(count+newPairs.length<6768,'Too many layered collision samples.')
 let out=new Uint8Array(raw.length+4*newPairs.length);out.set(raw)
 let q=view(out);q.setInt32(20+2*size,count+newPairs.length,true)
 newPairs.forEach(([a,b],i)=>{q.setInt16(raw.length+4*i,a,true);q.setInt16(raw.length+4*i+2,b,true)})
 return out
}
function bakeFlow(C,P,raw,lift){
 let bends=P.bends
 for(let prefix of ['','n']){
 let m=raw[prefix+'psx']
 moveMesh(m,bends)
 groupFaces(m,raw[prefix+'box'])
 }
 moveGame(raw.gam,bends)
 raw.clx=shiftCollision(C,P,raw.clx,lift)
}
function sceneryAsset(name){return /^w\d\d(?:wwl|swl|sig|sob)\d+\.psx$/i.test(name)}
function flowArchive(c,p,raw,resources){
 let list=entries(c.d),split=list.findIndex(a=>/^LoadH/i.test(a.name)),boundary=list[split].a
 let extras=resources?.extras||[],names=Object.entries(c.files)
 for(let f of list.slice(0,split)){
 let found=names.find(([key,r])=>r.a===f.a&&r.b===f.bytes.length)
 if(found)f.bytes=pack(raw[found[0]])
 else if(p.assets?.has(f.name))f.bytes=pack(p.assets.get(f.name))
 else if(p.bends?.length&&sceneryAsset(f.name)){
 let d=unpack(f.bytes);moveMesh(d,p.bends,8,/sig|sob/i.test(f.name));f.bytes=pack(d)
 }else if(f.bytes[0]===16&&f.bytes[1]===251){
 let d=unpack(f.bytes)
 if((resources||p.images)&&/^world\d+\.psh$/i.test(f.name)){
 let suffix=f.name==='world'+String(p.id).padStart(2,'0')+'4.psh'?'4':''
 if(resources){if(layout)allocate(d,resources,suffix);else propTextures(d,resources,suffix,p.id)}
 if(p.images)imprint(d,p.images)
 f.bytes=pack(d)
 continue
 }
 let compressed=pack(d)
 if(compressed.length<f.bytes.length)f.bytes=compressed
 }
 }
 list.splice(split,0,...extras)
 layArchive(c.d,list,split+extras.length,boundary)
}
// Write the first count files one after another. Those from the boundary on stay where they are.
function layArchive(d,list,count,boundary){
 let v=view(d),size=list.reduce((n,f)=>n+9+f.name.length,16),pos=(size+3)&~3,k=16
 d.fill(0,0,boundary);d.set([66,73,71,70])
 v.setUint32(4,size+list.reduce((n,f)=>n+f.bytes.length,0));v.setUint32(8,list.length);v.setUint32(12,size)
 list.forEach((f,i)=>{
 let offset=f.a
 if(i<count){
 offset=pos;check(pos+f.bytes.length<=boundary,'This remix exceeds the disc slot by about '+Math.ceil((list.slice(i).reduce((n,f,j)=>i+j<count?n+f.bytes.length+3:n,pos)-boundary)/1024)+' KB. Use fewer faces, objects or pictures.')
 d.set(f.bytes,pos);pos=(pos+f.bytes.length+3)&~3
 }
 v.setUint32(k,offset);v.setUint32(k+4,f.bytes.length)
 for(let j=0;j<f.name.length;j++)d[k+8+j]=f.name.charCodeAt(j)
 k+=9+f.name.length
 })
}
