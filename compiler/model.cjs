// SPDX-License-Identifier: GPL-3.0-or-later
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),len=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),round=x=>Math.round(x/8)*8
const STEEP=800                   // a gap in a loop track is not filled when its snow differs in height by more than this
// Most ground map cells of 512 units across X and Z for a loop: the largest raced (2026-12-19).
// Bigger loops once hung on loading because they ran out of texture records (TEXTURE_RECORDS), not
// because of this size. Blender draws this as the blue frame (LOOP_AREA in sledforge/__init__.py).
const AREA=[73,63]
const start=[-4900,-2180],names=['Demo','Pine Valley','Kodiak Canyon','Hard Pack','Eagle Ridge','Glacial Grind',"Goat’s Bluff",'Perilous Pass','Lost Peak',...Array.from({length:6},(_,i)=>'Super Snocross '+(i+1))]
const fresh=()=>({format:'SledForge.2',title:'Frostline',style:'glacier',bankSkin:'IA05',sections:[],id:9,newTrack:true,width:1340,nodes:[start,[-4880,2300],[-3360,5120],[-320,4800],[1560,1770],[4500,3050],[6530,1360],[5850,-2930],[2820,-4510],[340,-2210],[-2290,-4870],[-4660,-4660]],strokes:[]})
// Where a loop track starts and which way it heads. Old loop tracks (no trim) keep the template's
// fixed grid. New ones start at their first point, heading along the trail. Positions of the grid
// and the start boxes use the nearest quarter turn, because trigger boxes can only lie square to the map.
function startFrame(P,path){
 if(!P.trim)return {x:start[0],z:start[1],t:0,q:0,wide:1,drop:0}
 const [x,z]=path[0],[u,w]=path[1],[a,b]=path[path.length-1],t=Math.atan2(u-a,w-b),q=Math.round(t/(Math.PI/2))*(Math.PI/2)
 const drop=loopDrop(P)
 return {x,z,t,q,wide:Math.max(1,(P.width/2+250)/(804*Math.cos(t-q))),drop}
}
// How far below the template's start height a loop track starts. The track sits where it was drawn
// (level is the start's height below the template's), unless part of it would be more than 10 units
// above the template's start, where the game draws little: then the whole track sinks to fit.
function loopDrop(P){return P.trim?Math.max(P.level||0,-1000-Math.min(0,...(P.heights||[]))):0}
// A point given across (right) and along (ahead) the start, turned by angle a.
function fromStart(S,across,along,a=S.t){return [S.x+across*Math.cos(a)+along*Math.sin(a),S.z-across*Math.sin(a)+along*Math.cos(a)]}
function curve(nodes,open=false){
 let out=[],n=nodes.length
 if(n<3&&!open||n<2)return nodes.slice()
 for(let i=0;i<n-(open?1:0);i++){
 let [a,b,c,d]=[-1,0,1,2].map(j=>nodes[open?clamp(i+j,0,n-1):(i+j+n)%n])
 for(let k=0;k<12;k++){
 let t=k/12;out.push([0,1].map(j=>b[j]+.5*t*(c[j]-a[j]+t*(2*a[j]-5*b[j]+4*c[j]-d[j]+t*(3*(b[j]-c[j])+d[j]-a[j])))))
 }}
 if(open)out.push(nodes.at(-1))
 return out
}
function spaced(path,n){
 let out=[],s=[0],p=path.concat([path[0]])
 for(let i=1;i<p.length;i++)s.push(s[i-1]+len(p[i],p[i-1]))
 let j=1
 for(let i=0;i<n;i++){let d=s.at(-1)*i/n;while(j<s.length-1&&s[j]<d)j++
 out.push(p[j-1].map((a,k)=>a+(p[j][k]-a)*(d-s[j-1])/(s[j]-s[j-1]||1)))}
 return out
}
function distance(x,z,path){
 let min=Infinity
 for(let i=0;i<path.length;i++){
 let a=path[i],b=path[(i+1)%path.length],u=b[0]-a[0],v=b[1]-a[1],X=x-a[0],Z=z-a[1],t=clamp((X*u+Z*v)/(u*u+v*v||1),0,1)
 min=Math.min(min,(X-u*t)**2+(Z-v*t)**2)
 }
 return Math.sqrt(min)
}
function brush(P,x,z){
 let y=0,m=-1
 for(let [X,Z,r,h,s] of P.strokes){
 let q=1-((X-x)**2+(Z-z)**2)/(r*r)
 if(q>0){y+=h*q*q;if(s>=0)m=s}
 }
 return P.features?.length?designHeight(P,x,z,y,m):[round(clamp(y,-960,960)),m]
}
function terrain(P,open=false){
 let path=curve(P.nodes,open),verts=[],faces=[],W=id===12?37:55,H=gridRows,sx=26244/(W-1),sz=25116/(H-1),reach=[],X0=-13122,Z0=-12558
 path.open=open
 if(P.trim){
 // Trimmed loops get a grid of the same spacing that just covers the route, its banks and the gap fill,
 // so a loop can go anywhere the ground map can reach (loopArea).
 const E=P.width/2+1190+1200+Math.max(sx,sz),xs=path.map(q=>q[0]),zs=path.map(q=>q[1])
 X0=Math.floor(Math.min(...xs)-E);Z0=Math.floor(Math.min(...zs)-E)
 W=Math.ceil((Math.max(...xs)+E-X0)/sx)+1;H=Math.ceil((Math.max(...zs)+E-Z0)/sz)+1
 }
 // Heights of the loop points, in game units below the first point, follow the same curve as the route.
 const rise=P.heights&&curve(P.nodes.map((q,i)=>[P.heights[i],0]),open).map(q=>q[0])
 const below=index=>{let k=index*12,i=Math.floor(k),t=k-i,n=rise.length;return rise[i%n]+(rise[(i+1)%n]-rise[i%n])*t}
 const low=P.trim?7400:1160,S=startFrame(P,path)
 const styled=P.style&&P.style!=='plain',kit=styled||P.sections?.length||P.bankSkin,skins=new Map(),tiles=[]
 for(let i=0;i<W;i++)for(let j=0;j<H;j++){
 let x=X0+Math.round(i*sx),z=Z0+Math.round(j*sz),part=kit||open||rise?pieceSample(P,path,x,z):null,r=part?.r??distance(x,z,path),t=clamp((r-P.width/2)/1190,0,1)
 let [h,m,cut=0]=brush(P,x,z)
 tiles.push(part);reach.push(r)
 h+=part?.lift||0
 let y=round(-312-(1-cut)*t*t*(3-2*t)*(810+145*Math.sin(x/980+z/650))-h)
 if(styled&&Number.isFinite(r)){
 // Broad terrain follows the course. Fade to a flat start grid.
 let fade=clamp((Math.hypot(x-S.x,z-S.z)-1150)/1800,0,1)
 let relief=P.style==='canyon'?1.28:P.style==='rally'?.68:1
 let roll=105*Math.sin(x/1700+z/1450)+70*Math.cos(z/950-x/1400)
 let ridge=225+155*Math.sin(x/740+z/515)+120*Math.cos(z/830-x/480)+92*Math.sin(x/297)*Math.cos(z/330)
 // On new loops the trail itself follows only the drawn heights; the rolling starts on the banks.
 let bank=part.bank
 if(P.trim){const w=t*t*(3-2*t);roll*=w;bank*=w}
 y=round(y-fade*relief*(roll+t*t*ridge+bank)*(1-cut))
 }
 // Hills and valleys from the loop. Fade to a flat start grid.
 if(rise)y=round(y+S.drop+below(part.index)*clamp((Math.hypot(x-S.x,z-S.z)-1150)/1800,0,1))
 {const across=(x-S.x)*Math.cos(S.t)-(z-S.z)*Math.sin(S.t),along=(x-S.x)*Math.sin(S.t)+(z-S.z)*Math.cos(S.t)
 if(Math.abs(across)<1080&&Math.abs(along+120)<580)y=-312+S.drop}
 y=clamp(clamp(y,-1920,low)-(P.corners?.[verts.length]||0),-1920,low)
 verts.push([x,y,z,m<0?(r<P.width/2?0:1):m])
 if(i&&j){let a=i*H+j;faces.push([a-H-1,a-H,a-1],[a-1,a-H,a])}
 }
 function sample(x,z){
 let a=clamp((x-X0)/sx,0,W-1.001),b=clamp((z-Z0)/sz,0,H-1.001),i=Math.floor(a),j=Math.floor(b),k=i*H+j
 a-=i;b-=j
 let Y=n=>verts[n][1]
 return round(a+b<1?Y(k)*(1-a-b)+Y(k+H)*a+Y(k+1)*b:Y(k+H+1)*(a+b-1)+Y(k+1)*(1-a)+Y(k+H)*(1-b))
 }
 // Both triangles in a snow tile use the same material and mirrored UVs.
 if(kit)for(let i=0;i<faces.length;i+=2){
 let corners=[...faces[i],faces[i+1][2]].map(j=>tiles[j])
 let r=corners.reduce((n,t)=>n+t.r,0)/4
 let key=r<P.width*.51?corners.find(t=>t.r<P.width*.53&&t.skin)?.skin:r<P.width*.5+1180?P.bankSkin:null
 if(styled&&P.bankSkin&&!P.baseBank&&r>=P.width*.51){
 let [x,,z]=verts[faces[i][0]],vein=Math.sin(x/1050+z/690)+.5*Math.cos(x/500-z/600)
 if(r<P.width*.5+1450&&vein>.7)key=P.style==='canyon'?'IW01':'IC06'
 if(r>=P.width*.5+1180&&r<P.width*.5+1710&&vein<-.5)key='IA05'
 }
 if(key){skins.set(faces[i],key);skins.set(faces[i+1],key)}
 }
 // Share vertex lighting between the software view and both exported meshes.
 let lighting=styled?verts.map(([x,y,z,m],i)=>{
 if(m!==0&&m!==1)return null
 let q=tiles[i],shadow=clamp((q.r-P.width*.19)/900,0,1)
 let l=clamp(.5+.25*Math.sin(x/490+z/620)+.25*Math.cos(x/1800-z/800),0,1)
 return [238-77*shadow-27*l,249-55*shadow-18*l,255-28*shadow-5*l].map(Math.round)
 }):null
 // Like the original courses, the snow ends at the top of the banks and the rest is sky.
 // Triangles across that line are cut along it. grid keeps each point's place in the grid for its pictures.
 let grid=null,edge=P.width/2+1190,solid=()=>true
 if(P.trim){
 grid=verts.map((_,k)=>[Math.floor(k/H),k%H])
 // Openings narrower than twice GAP close up: two nearby passes leave no crack of sky between their
 // banks, and tight inside corners get a round fill. The snow ends where a point is farther than GAP
 // inside the outline that lies GAP beyond the bank tops. That distance is smooth, so the cut stays clean.
 const GAP=1200,far=edge+GAP,rim=[]
 for(let i=0;i<W;i++)for(let j=0;j<H;j++)for(const [u,w] of [[1,0],[0,1]]){
 // Beyond the grid counts as outside.
 if(u&&(!i||!j||i===W-1||j===H-1)&&reach[i*H+j]<far)rim.push([verts[i*H+j][0],verts[i*H+j][2]])
 if(i+u>=W||j+w>=H)continue
 const a=i*H+j,b=(i+u)*H+j+w
 if((reach[a]<far)===(reach[b]<far))continue
 const t=(far-reach[a])/(reach[b]-reach[a]);rim.push([verts[a][0]+(verts[b][0]-verts[a][0])*t,verts[a][2]+(verts[b][2]-verts[a][2])*t])
 }
 const d=verts.map(([x,,z],k)=>{
 if(reach[k]<=edge||reach[k]>=far)return reach[k]-edge
 let e=Infinity
 for(const [X,Z] of rim)e=Math.min(e,(X-x)**2+(Z-z)**2)
 return Math.min(reach[k]-edge,GAP-Math.sqrt(e))
 })
 // A gap between passes at different heights stays open, since filling it would build a cliff.
 // Each gap is judged as a whole, so its edge stays the clean bank top.
 const seen=new Uint8Array(verts.length)
 for(let k=0;k<W*H;k++){
 if(seen[k]||!(d[k]<0&&reach[k]>edge))continue
 const group=[k],todo=[k];seen[k]=1
 while(todo.length){const n=todo.pop(),i=Math.floor(n/H),j=n%H
 for(const [u,w] of [[1,0],[-1,0],[0,1],[0,-1]]){const a=i+u,b=j+w,m=a*H+b;if(a>=0&&b>=0&&a<W&&b<H&&!seen[m]&&d[m]<0&&reach[m]>edge){seen[m]=1;todo.push(m);group.push(m)}}}
 const ys=group.map(n=>verts[n][1])
 if(Math.max(...ys)-Math.min(...ys)>STEEP)for(const n of group)d[n]=reach[n]-edge
 }
 const made=new Map(),kept=[]
 const cut=(a,b)=>{
 const t=d[a]/(d[a]-d[b])
 if(t<.02)return a
 const key=Math.min(a,b)+','+Math.max(a,b)
 if(made.has(key))return made.get(key)
 const mix=(p,q)=>p.map((v,i)=>v+(q[i]-v)*t),[x,y,z]=mix(verts[a].slice(0,3),verts[b].slice(0,3)).map(Math.round)
 verts.push([x,y,z,verts[a][3]]);grid.push(mix(grid[a],grid[b]))
 if(lighting)lighting.push(lighting[a]&&lighting[b]?mix(lighting[a],lighting[b]).map(Math.round):lighting[a])
 made.set(key,verts.length-1);return verts.length-1
 }
 for(const f of faces){
 const inside=f.map(k=>d[k]<=0)
 if(inside.every(Boolean)){kept.push(f);continue}
 if(!inside.some(Boolean))continue
 const poly=[]
 f.forEach((a,e)=>{const b=f[(e+1)%3];if(inside[e])poly.push(a);if(inside[e]!==inside[(e+1)%3])poly.push(inside[e]?cut(a,b):cut(b,a))})
 for(let k=1;k+1<poly.length;k++){
 const tri=[poly[0],poly[k],poly[k+1]]
 if(new Set(tri).size<3)continue
 kept.push(tri);if(skins.has(f))skins.set(tri,skins.get(f))
 }
 }
 faces=kept
 // The collision map ends with the snow, a little wider so the bank tops stay solid.
 solid=(x,z)=>{
 let a=clamp((x-X0)/sx,0,W-1.001),b=clamp((z-Z0)/sz,0,H-1.001),i=Math.floor(a),j=Math.floor(b),k=i*H+j
 a-=i;b-=j
 return (a+b<1?d[k]*(1-a-b)+d[k+H]*a+d[k+1]*b:d[k+H+1]*(a+b-1)+d[k+1]*(1-a)+d[k+H]*(1-b))<=64
 }
 }
 // Texture places of points cut along the bank tops are snapped to half or quarter grid steps
 // (P.snap). Each distinct placement takes one of the game's 1500 texture records (TEXTURE_RECORDS),
 // and unsnapped cut points gave nearly every edge triangle its own.
 if(grid){const q=P.snap===2?2:4;grid=grid.map(g=>g.map(n=>Math.round(n*q)/q))}
 return shiftCorners(P,{verts,faces,path,sample,solid,skins,lighting,grid,start:S})
}
function readCourse(bin,id){
 let [l,n]=meta[id],d=new Uint8Array(n)
 for(let i=0;i<n;i+=2048){let a=(l+i/2048)*2352+24;d.set(bin.subarray(a,a+Math.min(2048,n-i)),i)}
 let v=view(d),files={},p=16
 check(v.getUint32(0)==0x42494746)
 for(let i=0;i<v.getUint32(8);i++){
 let a=v.getUint32(p),b=v.getUint32(p+4),k=d.indexOf(0,p+8)
 let name=String.fromCharCode(...d.subarray(p+8,k)).replace('world'+id+'.','')
 if(['psx','npsx','box','nbox','clx','gam'].includes(name))files[name]={p,a,b,raw:unpack(d.subarray(a,a+b))}
 p=k+1
 }
 check(Object.keys(files).length===6)
 let mesh=view(files.psx.raw),g=view(files.gam.raw),grid=view(files.clx.raw)
 let N=mesh.getUint32(0,true),M=mesh.getUint32(4,true),count=g.getInt32(4,true)
 let verts=Array.from({length:N},(_,k)=>[8,10,12].map(p=>mesh.getInt16(p+12*k,true)))
 let faces=Array.from({length:M},(_,k)=>[8,12,16].map(p=>mesh.getUint32(p+N*12+k*28,true)))
 faces=faces.filter((f,i)=>(f.original=i,files.psx.raw[8+12*N+28*i+13]!==2))
 let nodes=Array.from({length:count},(_,k)=>[0x590,0x594].map(p=>g.getInt16(p+8*k,true)))
 let [w,h,x,z,size]=[0,4,8,12,16].map(p=>grid.getInt32(p,true)),W=(w+1)*4
 function surface(X,Z){let u=Math.round((X-x)/128)+2,t=Math.round((Z-z)/128)+2,k=t*W+u
 if(u<0||u>=W||k<0||k>=size)return -26000
 return grid.getInt16(20+2*k,true)}
 return {verts,faces,nodes,surface,files,l,d,W,x,z,size}
}
function existing(P,C){
 let lift=P.corners?cornerField(P,C):null
 let verts=C.verts.map(([x,y,z],i)=>{let [h,m]=brush(P,x,z),a=C.surface(x,z);return [x,y-h-(lift?.vertex(i)||0),z,m>=0?m:a===-26000||a>-18000?8:a&7]})
 return shiftCorners(P,{verts,lift,faces:C.faces,path:curve(P.nodes),sample:(x,z)=>{let a=C.surface(x,z),y=a===-26000||a>-18000?0:(a&~7)+24000;return y-brush(P,x,z)[0]-(lift?.(x,z,y)||0)}},C)
}
function geometry(P,C){return P.newTrack?terrain(P):existing(P,C)}
// Verified North American slot 9. The gantry is a connected island
// in both terrain meshes. Rotate it half a turn for the +Z starting grid.
function startGate(c,name='psx',S=startFrame({})){
 const raw=c.files[name].raw,v=view(raw),n=v.getUint32(0,true),first=1166,count=48
 const verts=[],faces=[]
 for(let i=first;i<first+count;i++){
 let k=8+i*12,s=j=>v.getInt16(k+j,true),[x,z]=fromStart(S,4392-s(0),-3019-s(4))
 verts.push([Math.round(x),s(2)-707+S.drop,Math.round(z),raw.subarray(k+6,k+12)])
 }
 for(let k=8+12*n,i=0;k<raw.length;k+=28,i++){
 let f=[0,4,8].map(j=>v.getUint32(k+j,true)-first)
 if(f.every(j=>j>=0&&j<count))faces.push({f,i,attrs:raw.subarray(k+12,k+28)})
 }
 check(faces.length===88,'Start gate mesh mismatch')
 return {verts,faces}
}
function withGate(mesh,box,gate){
 const src=view(mesh),n=src.getUint32(0,true),m=src.getUint32(4,true),N=n+gate.verts.length,M=m+gate.faces.length
 const out=new Uint8Array(8+12*N+28*M),v=view(out)
 v.setUint32(0,N,true);v.setUint32(4,M,true)
 out.set(mesh.subarray(8,8+12*n),8)
 out.set(mesh.subarray(8+12*n),8+12*N)
 gate.verts.forEach(([x,y,z,attrs],i)=>{
 let k=8+12*(n+i)
 ;[x,y,z].forEach((a,j)=>v.setInt16(k+2*j,a,true));out.set(attrs,k+6)
 })
 gate.faces.forEach(({f,attrs},i)=>{
 let k=8+12*N+28*(m+i)
 f.forEach((a,j)=>v.setUint32(k+4*j,n+a,true));out.set(attrs,k+12)
 })
 groupFaces(out,box)
 return out
}
function writeMesh(G){
 // Points no face uses are left out. Pictures still follow the full grid, so UVs use the old numbers.
 let {verts,faces}=G,used=new Int32Array(verts.length).fill(-1),order=[]
 for(let f of faces)for(let a of f)if(used[a]<0){used[a]=0;order.push(a)}
 order.sort((a,b)=>a-b).forEach((a,i)=>used[a]=i)
 let V=order.length,F=faces.length
 // Old loops keep the template's cells. Trimmed ones get one cell per 512 units of their own snow.
 let cells=[-13824,-3584,-13312,54,1,52]
 if(G.grid){
 const low=j=>Math.floor(Math.min(...order.map(i=>verts[i][j]))/512),high=j=>Math.floor(Math.max(...order.map(i=>verts[i][j]))/512)
 cells=[low(0)*512,low(1)*512,low(2)*512,high(0)-low(0)+1,1,high(2)-low(2)+1]
 }
 const [bx,,bz,nx,,nz]=cells
 let raw=new Uint8Array(8+12*V+28*F),v=view(raw),box=new Uint8Array(12+4*nx*nz),b=view(box)
 v.setUint32(0,V,true);v.setUint32(4,F,true)
 cells.forEach((x,i)=>b.setInt16(i*2,x,true))
 let groups=Array.from({length:nx*nz},()=>[])
 for(let f of faces){
 let [x,z]=[0,2].map(k=>f.reduce((a,i)=>a+verts[i][k],0)/3)
 groups[Math.floor((x-bx)/512)*nz+Math.floor((z-bz)/512)].push(f)
 }
 order.forEach((i,n)=>{
 let [x,y,z,m]=verts[i],k=8+12*n
 ;[x,y,z].forEach((a,j)=>v.setInt16(k+j*2,a,true))
 raw.set(G.lighting?.[i]|| (m===5?[70,167,255]:m===2?[191,153,237]:m===1?[117,152,186]:[221,242,255]),k+8)
 })
 let i=0
 groups.forEach((group,j)=>{
 b.setUint16(12+4*j,i,true);b.setUint16(14+4*j,i,true)
 for(let f of group){
 let k=8+12*V+28*i++
 f.forEach((a,j)=>v.setUint32(k+4*j,used[a],true))
 let skin=G.skins?.get(f)
 if(skin){
 let [a,b,c]=tileUV(f,G.lighting,G.grid),[u,w,h,j]=Array.from(skin,ch=>ch.charCodeAt(0))
 raw.set([0,0,...c,...a,u,w,...b,h,j,0,0,0,0],k+12)
 continue
 }
 let uv=G.grid?f.map(a=>G.grid[a].map(n=>Math.round(255*(1-Math.abs(n%2-1))))).flat():f.map(a=>[(Math.floor(a/gridRows)%2)*255,(a%gridRows)*255%510]).flat()
 raw.set([0,1,uv[0],uv[1],uv[2],uv[3],83,78,uv[4],uv[5],48,49,0,0,0,0],k+12)
 }})
 return {psx:raw,npsx:raw,box,nbox:box}
}
function compile(P,bin){
 checkBends(P)
 validateKit(P)
 // The game cannot draw snow much higher than the template's start, but it has room far below it.
 check(!P.heights||Array.isArray(P.heights)&&P.heights.length===P.nodes.length&&P.heights.every(Number.isFinite),'Invalid loop heights.')
 check(P.level===undefined||Number.isFinite(P.level),'Invalid loop height.')
 check(P.snap===undefined||P.snap===2||P.snap===4,'Invalid texture step.')
 check(Math.max(0,...(P.heights||[]))+loopDrop(P)<=6400,'Part of the loop is too low. Keep every point above Z −61, and the whole loop within 74 units from top to bottom.')
 let slot=P.newTrack?(P.destination??9):P.id
 check(slots.includes(slot),'Invalid course slot')
 let source=readCourse(bin,P.newTrack?9:P.id),bent=!!P.bends?.length,C=flowPreview(source,P),G=geometry(P,C),{files,l,d}=C,raw={},v=view(d)
 if(bent)C.nodes=source.nodes.map(([x,z])=>warp(x,z,P.bends))
 for(let k in files)raw[k]=files[k].raw.slice()
 if(bent)bakeFlow(source,P,raw,G.lift)
 else if(G.lift)raw.clx=cornerCollision(C,raw.clx,G.lift,P)
 if(P.newTrack){
 check(P.nodes.length>=4,'Add at least four route points.')
 let w=53,h=51
 C.x=-13568; C.z=-13056
 if(P.trim){
 // The ground map covers the snow, in 512-unit cells, up to the largest the game is known to take.
 const used=[...new Set(G.faces.flat())].map(i=>G.verts[i]),fit=j=>{const lo=Math.min(...used.map(p=>p[j])),hi=Math.max(...used.map(p=>p[j])),o=Math.floor(lo/512)*512;return [o,Math.floor((hi-o)/512)+1,lo,hi]}
 const [x,cw,x0,x1]=fit(0),[z,ch,z0,z1]=fit(2)
 check(cw<=AREA[0]&&ch<=AREA[1],`The loop is too big: its snow is ${Math.round((x1-x0)/100)} by ${Math.round((z1-z0)/100)} Blender units. Keep the loop inside the blue frame.`)
 check(Math.max(-x0,x1,-z0,z1)<32000,'The loop is too far from the middle. Keep it inside the blue frame.')
 ;[C.x,C.z,w,h]=[x,z,cw,ch]
 }else check(G.path.every(([x,z])=>Math.abs(x)<=12000&&Math.abs(z)<=11400),'Route leaves the snowfield. Move edge points inward.')
 Object.assign(raw,writeMesh(G))
 C.W=4*(w+1); C.size=C.W*4*(h+1)
 raw.clx=new Uint8Array(24+2*C.size)
 ;[w,h,C.x,C.z,C.size].forEach((v,i)=>view(raw.clx).setInt32(4*i,v,true))
 raw.nbox=raw.box.slice()
 const trees=P.style==='forest'?woodedBanks(P,G,readCourse(bin,1)):null
 for(let [mesh,box] of [['psx','box'],['npsx','nbox']]){
 raw[mesh]=withGate(raw[mesh],raw[box],startGate(source,mesh,G.start))
 if(trees)raw[mesh]=withGate(raw[mesh],raw[box],trees)
 }
 }else for(let name of ['psx','npsx']){
 let b=view(raw[name])
 for(let i=0;i<b.getInt32(0,true);i++){
 let k=8+12*i,[h,m]=brush(P,b.getInt16(k,true),b.getInt16(k+4,true))
 let y=b.getInt16(k+2,true)
 let x=b.getInt16(k,true),z=b.getInt16(k+4,true)
 if(G.lift)h+=name==='psx'?G.lift.vertex(i):(G.displace?G.heightLift:G.lift)?.(x,z,y)||0
 let move=G.displace?.(x,y,z)
 if(move){b.setInt16(k,x+move[0],true);b.setInt16(k+4,z+move[1],true)}
 check(Math.abs(y-h)<32768,'Corner exceeds mesh height range.')
 b.setInt16(k+2,y-h,true)
 if(m>=0)raw[name].set(m===5?[84,183,255]:m===2?[204,158,244]:[230,248,255],k+8)
 }
 if(P.appearance)P.appearance(name,raw[name])
 if(G.displace||P.reorder)groupFaces(raw[name],raw[name==='psx'?'box':'nbox'],P.nor?.(name),name==='psx'?28:32)
 }
 let grid=view(raw.clx),changed=0
 for(let i=0;!bent&&!G.lift&&i<C.size;i++){
 let k=20+i*2,a=grid.getInt16(k,true),x=C.x+(i%C.W-2)*128,z=C.z+(Math.floor(i/C.W)-2)*128
 let [h,m]=brush(P,x,z)
 if(P.newTrack){
 if(!P.trim&&(Math.abs(x)>13122||Math.abs(z)>12558)||!G.solid(x,z)){grid.setInt16(k,-26000,true);continue}
 if(m<0)m=distance(x,z,G.path)<=P.width*.5?0:1
 grid.setInt16(k,(G.sample(x,z)-24000)|m,true)
 }else if(a!==-26000&&a>=-28000&&a<=-18000){
 let val=((a&~7)-h)|(m<0?a&7:m)
 check(val!==-26000&&val>=-28000&&val<=-18000,'Height conflicts with an empty grid cell. Adjust your brush.')
 if(val!==a)changed++
 grid.setInt16(k,val,true)
 }}
 let game=view(raw.gam),n=game.getInt32(4,true),line=spaced(G.path,n)
 let routeChanged=P.newTrack||JSON.stringify(P.nodes)!==JSON.stringify(C.nodes)
 if(!P.newTrack&&!P.patch)check(G.lift||bent||changed||routeChanged||P.objects?.length,'No changes on rideable ground.')
 if(routeChanged){
 for(let lane=0;lane<4;lane++){
 let pts=P.newTrack?line.map(([x,z],i)=>{
 let [u,w]=line[(i+1)%n],[prevX,prevZ]=line[(i+n-1)%n],a=Math.atan2(u-prevX,w-prevZ),offset=(lane-1.5)*142
 return [x-offset*Math.cos(a),z+offset*Math.sin(a)]
 }):C.nodes.map(([x,z],i)=>{
 let k=0x590+lane*512+i*8
 return [game.getInt16(k,true)+P.nodes[i][0]-x,game.getInt16(k+4,true)+P.nodes[i][1]-z]
 })
 for(let i=0;i<n;i++){
 let k=0x590+lane*512+i*8,[x,z]=pts[i],[u,w]=pts[(i+1)%n]
 let moved=j=>P.newTrack||len(P.nodes[j],C.nodes[j])>0
 if(moved(i)){
 if(!P.newTrack){let a=C.surface(x,z);check(a!==-26000&&a<=-18000,'A shifted AI lane leaves mapped terrain. Reduce the route edit.')}
 ;[x,G.sample(x,z)-48,z].forEach((a,j)=>game.setInt16(k+j*2,Math.round(a),true))}
 if(moved(i)||moved((i+1)%n))game.setInt16(k+6,(Math.round(Math.atan2(u-x,w-z)*4096/(2*Math.PI))<<4)|(P.newTrack?laneFlags[lane]:game.getUint16(k+6,true)&15),true)
 }}
 if(P.newTrack){
 // Align the first Snocross slot with the studio’s southbound start.
 const S=G.start,heading=((Math.round(S.t*4096/(2*Math.PI))+6144)%4096)-2048
 const spot=(across,y,along)=>{const [x,z]=fromStart(S,across,along,S.q);return [Math.round(x),y+S.drop,Math.round(z),heading]}
 for(let i=0;i<4;i++)spot(252-174*i,-319,-194).forEach((q,j)=>game.setInt16(0x568+8*i+j*2,q,true))
 ;spot(-128,34,-1869).forEach((q,j)=>game.setInt16(0x588+j*2,q,true))
 const gate=(i,values)=>values.forEach((q,t)=>game.setInt16(0x1fa0+20*i+2*t,Math.round(q),true))
 for(let i=0;i<19;i++){
 let j=Math.round(i*n/19),[x,z]=line[j],[u,w]=line[(j+1)%n],r=P.width*.66
 let [a,b]=Math.abs(u-x)>Math.abs(w-z)?[180,r]:[r,180],h=P.trim?G.sample(x,z):-312
 gate(i,[x-a,h-2188,z-b,x+a,h+1412,z+b])
 }
 // Finish line, the box that arms it from behind, and the one that clears the grid ahead.
 const slab=(i,from,to)=>{
 const c=[[-819*S.wide,from],[789*S.wide,to]].map(([a,b])=>fromStart(S,a,b,S.q))
 gate(i,[Math.min(c[0][0],c[1][0]),-1243+S.drop,Math.min(c[0][1],c[1][1]),Math.max(c[0][0],c[1][0]),-105+S.drop,Math.max(c[0][1],c[1][1])])
 }
 slab(19,-97,63);slab(20,-368,-208);slab(21,843,1003)
 }
 }
 if(P.patch)P.patch(raw)
 let resources=P.objects?.length?placeObjects(P,G,C,P.donorBin||bin,game):null
 if(P.wild)resources=P.wild(resources)
 if(P.newTrack&&(slot!==9||P.style==='forest'||G.skins.size||P.objects?.some(o=>glacial(o.kind)))){
 let target=readCourse(bin,slot)
 customArchive(target,source,P,raw,resources,bin,new Set(G.skins.values()))
 l=target.l;d=target.d
 }else if(P.patch||G.lift||bent||(!P.newTrack&&resources))flowArchive(C,P,raw,resources)
 else{
 let group=Object.entries(files).sort((a,b)=>a[1].a-b[1].a),pos=group[0][1].a,last=group.at(-1)[1],end=last.a+last.b
 for(let j=1;j<group.length;j++){let f=group[j-1][1];check(group[j][1].a-f.a-f.b<4,'Unexpected archive layout')}
 d.fill(0,pos,end)
 for(let [name,f] of group){
 let bytes=pack(raw[name])
 check(pos+bytes.length<=end,'Course exceeds the archive budget. Simplify the terrain.')
 v.setUint32(f.p,pos);v.setUint32(f.p+4,bytes.length);d.set(bytes,pos);pos=(pos+bytes.length+3)&~3
 }
 if(resources)repack(C,P,resources)
 }
 let out=bin.slice()
 for(let i=0;i<d.length;i+=2048){
 let j=(l+i/2048)*2352,s=out.subarray(j,j+2352),chunk=d.subarray(i,i+2048)
 if(chunk.every((c,k)=>c===s[24+k]))continue
 s.set(chunk,24);sector(s)
 }
 let after=readCourse(out,slot)
 if(resources?.extras.length){
 let archiveFiles=entries(after.d)
 for(let e of resources.extras){let r=archiveFiles.find(f=>f.name===e.name);check(r&&r.bytes.length===e.bytes.length&&r.bytes.every((b,i)=>b===e.bytes[i]),'Object archive verification failed')}
 }
 for(let k in raw){let a=after.files[k].raw;check(a.length===raw[k].length&&a.every((c,i)=>c===raw[k][i]),'Readback mismatch')}
 return out
}
// Preview only. The course's first AI lane supplies the vertical reference.
function routePreview(P,C,G){
 if(P.newTrack)return G.path.map(([x,z])=>[x,z,G.sample(x,z)])
 const game=view(C.files.gam.raw)
 const guide=curve(P.nodes.map((_,i)=>[game.getInt16(0x592+8*i,true),0]))
 const residual=G.path.map(([x,z],i)=>{
  let raw=C.surface(x,z),diff=(raw&~7)+24000-guide[i][0]
  if(raw===-26000||raw< -28000||raw> -18000||Math.abs(diff)>480)return 0
  return diff*Math.min(1,(480-Math.abs(diff))/240)
 })
 return G.path.map(([x,z],i)=>{
  let d=0
  for(let t=-2;t<=2;t++)d+=(3-Math.abs(t))*residual[(i+t+residual.length)%residual.length]/9
  return [x,z,guide[i][0]+d-brush(P,x,z)[0]-(G.lift?.(x,z,guide[i][0]+d)||0)]
 })
}

// A piece spans consecutive control points, so sculpting a join reshapes
// both neighbours. Only the path, profiles and texture names are shared.
const kitNames={straight:'Straight',left:'Left turn',right:'Right turn',jump:'Cliff jump',rise:'Ice ridge',sweep:'S-bend',native:'Route sample',softLeft:'Easy left',softRight:'Easy right',rollers:'Rollers'}
const iceKeys=['IA05','IW01','IC06','BC01','JMP1']
function addSection(p,type,length,skin,source){
 const pts=p.nodes,startIndex=pts.length-1
 let [x,z]=pts.at(-1),[a,b]=pts.at(-2)||[x,z-1000],heading=Math.atan2(x-a,z-b)
 const turn=type==='left'||type==='right'
 // Fit the bend through stations 38–42 onto a quarter turn. Preserve
 // the original spacing and relative angles, reversing for left turns.
 const first=turn?38:type==='jump'?24:type==='rise'?18:type==='sweep'?9:25
 const route=source.nodes.slice(first,first+(turn?5:type==='straight'?3:5))
 let angles=[],sizes=[],height=route.map(([u,v])=>(source.surface(u,v)&~7)+24000)
 for(let i=1;i<route.length;i++){
 let [u,v]=route[i-1],[X,Z]=route[i]
 let angle=Math.atan2(X-u,Z-v),prev=angles.at(-1)??angle
 angles.push(prev+Math.atan2(Math.sin(angle-prev),Math.cos(angle-prev)))
 sizes.push(len(route[i-1],route[i]))
 }
 const total=sizes.reduce((a,b)=>a+b),out=[]
 for(let j=0;j<sizes.length;j++){
 let delta=angles[j]-angles[0]
 if(turn)delta=delta/(angles.at(-1)-angles[0])*Math.PI/2*(type==='left'?-1:1)
 else if(type==='sweep')delta=delta-(angles.at(-1)-angles[0])*j/(sizes.length-1)
 else delta=0
 x+=Math.sin(heading+delta)*length*sizes[j]/total
 z+=Math.cos(heading+delta)*length*sizes[j]/total
 out.push([Math.round(x),Math.round(z)])
 }
 check(pts.length+out.length<=48,'48 points maximum. Close the loop or undo a piece.')
 check(out.every(([x,z])=>x>=-5810&&x<=8260&&z>=-6720&&z<=6830),'Outside the snowfield. Shorten the piece or turn inward.')
 let profile=height.map((h,i)=>height[0]+(height.at(-1)-height[0])*i/(height.length-1)-h)
 if(type==='jump'||type==='rise'){
 let peak=Math.max(1,...profile.map(Math.abs))
 profile=profile.map(h=>Math.round(h/peak*Math.min(type==='jump'?560:390,length*.14)))
 }else profile.fill(0)
 pts.push(...out)
 ;(p.sections??=[]).push({type,from:startIndex,to:pts.length-1,skin,profile})
}
function sectionAt(p,index){return p.sections?.find(s=>index>=s.from&&index<s.to)}
function pieceSample(p,path,x,z){
 let best=Infinity,index=0
 for(let i=0;i<path.length-(path.open?1:0);i++){
 const a=path[i],b=path[(i+1)%path.length],u=b[0]-a[0],v=b[1]-a[1],X=x-a[0],Z=z-a[1]
 const t=clamp((X*u+Z*v)/(u*u+v*v||1),0,1),q=(X-t*u)**2+(Z-t*v)**2
 if(q<best){best=q;index=(i+t)/12}
 }
 let r=Math.sqrt(best),s=sectionAt(p,index),lift=0
 if(s){
 let pos=index-s.from,k=Math.floor(pos),t=pos-k
 lift=(s.profile[k]+(s.profile[k+1]-s.profile[k])*t*t*(3-2*t))*clamp(2-r/(p.width*.6),0,1)
 if(s.landform){
 const f=pos/(s.to-s.from),wave=Math.sin(Math.PI*f)**2
 const [a,b]=[p.nodes[s.from],p.nodes[s.to]]
 const amp=clamp(len(a,b)*.13,65,520)
 const ramp=f<.61?Math.sin(f/.61*Math.PI/2)**2:Math.cos((f-.61)/.39*Math.PI/2)**2
 lift=amp*(s.landform==='jump'?ramp:s.landform==='rise'?.72*wave:s.landform==='rollers'?.45*Math.sin(2*Math.PI*f)**2:0)*clamp(2-r/(p.width*.6),0,1)
 }
 }
 let bank=0
 if(p.style&&p.style!=='plain'&&path.length>4&&r<p.width){
 let j=Math.floor(index*12),at=i=>path[path.open?clamp(j+i,0,path.length-1):(j+i+path.length)%path.length]
 let [a,b]=at(-5),[u,v]=at(5),[X,Z]=at(0)
 let turn=Math.atan2(X-a,Z-b)-Math.atan2(u-X,v-Z)
 let side=((x-X)*(v-b)-(z-Z)*(u-a))/(Math.hypot(u-a,v-b)||1)
 bank=clamp(Math.sin(turn)*side*.39,0,190)*clamp(2-r*2/p.width,0,1)
 }
 return {r,index,lift,bank,skin:r<p.width*.53?s?.skin:(r<p.width*.95?p.bankSkin:'')}
}
function tileUV(face,wide,grid){
 const span=wide?3:1,uv=n=>Math.round(255*(1-Math.abs(n%(span*2)/span-1)))
 return face.map(i=>grid?grid[i].map(uv):[uv(Math.floor(i/gridRows)),uv(i%gridRows)])
}
function validateKit(p){
 if(p.returnAt!==undefined)check(p.newTrack&&Number.isInteger(p.returnAt)&&p.returnAt>=2&&p.returnAt<=p.nodes.length,'Invalid finish point.')
 if(p.style!==undefined)check(p.newTrack&&['glacier','canyon','rally','forest','plain'].includes(p.style),'Invalid scenery style.')
 if(p.autoProps!==undefined)check(p.newTrack&&typeof p.autoProps==='boolean')
 if(p.variation!==undefined)check(Number.isInteger(p.variation)&&p.variation>=0&&p.variation<12)
 if(p.sections===undefined&&p.bankSkin===undefined&&!p.baseBank)return
 check(p.newTrack&&Array.isArray(p.sections)&&p.sections.length<=48,'Invalid track pieces.')
 let end=0
 for(let s of p.sections){
 check(s&&(!s.landform||['flat','rise','jump','rollers'].includes(s.landform))&&Object.hasOwn(kitNames,s.type)&&Number.isInteger(s.from)&&Number.isInteger(s.to)&&s.from>=end&&s.to>s.from&&s.to<(p.returnAt??p.nodes.length)&&(!s.skin||iceKeys.includes(s.skin))&&Array.isArray(s.profile)&&s.profile.length===s.to-s.from+1&&s.profile.every(v=>Number.isInteger(v)&&Math.abs(v)<=640),'Invalid piece.')
 end=s.to
 }
 check(p.baseBank?typeof p.bankSkin==='string'&&/^[A-Z0-9_]{4}$/.test(p.bankSkin):!p.bankSkin||iceKeys.includes(p.bankSkin),'Invalid bank texture.')
}
// Build within the chosen archive. Keep its front end and backgrounds,
// using the tested custom grid, gate, checkpoints and four AI lanes.
function customArchive(target,source,p,raw,resources,bin,skins){
 const list=entries(target.d),base=entries(source.d),split=list.findIndex(f=>/^LoadH/i.test(f.name))
 check(split>0)
 const boundary=list[split].a
 for(let [k,f] of Object.entries(target.files)){
 let item=list.find(a=>a.a===f.a&&a.bytes.length===f.b)
 item.bytes=pack(raw[k])
 }
 const pine=p.style==='forest'?entries(readCourse(bin,1).d):null
 const snow=entries(readCourse(bin,5).d),keys=new Set(resources?.keys||[])
 for(let key of [...keys])if(/^IG0[123]$|^SHAR$/.test(key)){skins.add(key);keys.delete(key)}
 for(let suffix of ['','4']){
 const file=list.find(f=>f.name==='world'+String(p.destination??9).padStart(2,'0')+suffix+'.psh')
 let dst=unpack(base.find(f=>f.name==='world09'+suffix+'.psh').bytes)
 if(pine)transplant(unpack(pine.find(f=>f.name==='world01'+suffix+'.psh').bytes),dst,new Set(pineKeys),true,9)
 if(keys.size)transplant(resources.data('world01'+suffix+'.psh'),dst,keys,true,9)
 if(p.baseBank){
 check(bankChoices(target,p.destination??9).includes(p.bankSkin),'Select a texture from the current base.')
 transplant(unpack(file.bytes),dst,new Set([p.bankSkin]),true,9)
 skins.delete(p.bankSkin)
 }
 if(skins.size)transplant(unpack(snow.find(f=>f.name==='world05'+suffix+'.psh').bytes),dst,skins,true,9)
 file.bytes=pack(dst)
 }
 for(let f of list.slice(0,split))if(/world\d+\.nor$/i.test(f.name))f.bytes=new Uint8Array()
 if(p.destination===12){
 for(const f of list.slice(0,split)){
 if(f.bytes[0]!==16||f.bytes[1]!==251||/world/i.test(f.name))continue
 const smaller=pack(unpack(f.bytes))
 if(smaller.length<f.bytes.length)f.bytes=smaller
 }}
 const extras=resources?.extras||[]
 list.splice(split,0,...extras)
 const d=target.d,v=view(d),size=list.reduce((n,f)=>n+9+f.name.length,16)
 let pos=(size+3)&~3,k=16
 d.fill(0,0,boundary);d.set([66,73,71,70])
 v.setUint32(4,size+list.reduce((n,f)=>n+f.bytes.length,0));v.setUint32(8,list.length);v.setUint32(12,size)
 list.forEach((f,i)=>{
 let offset=f.a
 if(i<split+extras.length){
 offset=pos;check(pos+f.bytes.length<=boundary,'This layout exceeds the selected slot. Try a larger course or fewer objects.')
 d.set(f.bytes,pos);pos=(pos+f.bytes.length+3)&~3
 }
 v.setUint32(k,offset);v.setUint32(k+4,f.bytes.length)
 for(let j=0;j<f.name.length;j++)d[k+8+j]=f.name.charCodeAt(j)
 k+=9+f.name.length
 })
}

// Four consecutive AI intervals in the selected base, aligned to the
// outgoing tangent. Normalize height against the chord for flush joins.
function nativePiece(p,course,index,length,skin,mirror){
 let pts=p.nodes,[x,z]=pts.at(-1),[a,b]=pts.at(-2)||[x,z-1],from=pts.length-1
 let path=Array.from({length:5},(_,j)=>course.nodes[(index+j)%course.nodes.length])
 let [u,v]=path[0],angle=Math.atan2(path[1][0]-u,path[1][1]-v),heading=Math.atan2(x-a,z-b)
 let total=path.slice(1).reduce((sum,q,i)=>sum+len(path[i],q),0)
 check(total>0&&pts.length+4<=48,'Not enough room for four more points.')
 let heights=path.map((_,i)=>view(course.files.gam.raw).getInt16(0x592+8*((index+i)%course.nodes.length),true))
 let profile=heights.map((h,i)=>Math.round(clamp((heights[0]+(heights[4]-heights[0])*i/4-h)*length/total,-480,480)))
 const out=path.slice(1).map(([X,Z])=>{
 let r=Math.hypot(X-u,Z-v)*length/total,theta=heading+(mirror?-1:1)*(Math.atan2(X-u,Z-v)-angle)
 return [Math.round(x+r*Math.sin(theta)),Math.round(z+r*Math.cos(theta))]
 })
 check(out.every(([x,z])=>x>=-5810&&x<=8260&&z>=-6720&&z<=6830),'Try a shorter length, mirror the piece or turn inward.')
 pts.push(...out)
 ;(p.sections??=[]).push({type:'native',from,to:from+4,skin,profile})
}
function bankChoices(c,id){
 if(c.bankChoices)return c.bankChoices
 let list=entries(c.d),d=c.files.psx.raw,counts=new Map()
 for(let i=0;i<c.faces.length;i++){
 let k=8+12*c.verts.length+i*28,key=String.fromCharCode(d[k+18],d[k+19],d[k+22],d[k+23])
 counts.set(key,(counts.get(key)||0)+1)
 }
 let [hi,lo]=['','4'].map(s=>sprites(unpack(list.find(f=>f.name==='world'+String(id).padStart(2,'0')+s+'.psh').bytes)))
 return c.bankChoices=hi.filter(t=>t.w===64&&t.h===64&&lo.some(o=>o.name===t.name&&o.w===32&&o.h===32)).map(t=>t.name).filter(k=>counts.has(k)&&!/^AD|^SN01$/.test(k)).sort((a,b)=>counts.get(b)-counts.get(a)).slice(0,5)
}

// Pine Valley stores a strip of trees as six textured quads in the terrain.
// Keep its UVs and triangle winding, leveling the originally sloped roots.
const pineKeys=['TLB1','TRB1','TLM1','TRM1','TLT1','TRT1']
function woodedBanks(p,g,c){
 const verts=[],faces=[],tree={verts,faces}
 if(g.path.length<12)return tree
 const ids=[4638,4637,4636,1865,1864,1862,1873,1872,1880,1868,1863,1879]
 const mesh=c.files.psx.raw,tiles=c.pineTiles??=c.faces.flatMap((f,i)=>{
 let local=f.map(k=>ids.indexOf(k))
 if(local.includes(-1))return []
 let off=8+12*c.verts.length+28*(f.original??i)+12
 return [{i,f:local,attrs:mesh.slice(off,off+16)}]
 })
 check(tiles.length===12,'Unexpected Pine Valley tree mesh.')
 // Each pair of outer columns is shared in world space. Walk in
 // opposite directions so both banks face in toward the rider.
 const route=g.path,open=route.open
 const length=route.reduce((sum,q,i)=>sum+(i?len(route[i-1],q):open?0:len(route.at(-1),q)),0)
 const n=2*clamp(Math.round(length/1250),3,38)
 const samples=open?Array.from({length:n+1},(_,i)=>route[Math.round(i*(route.length-1)/n)]):spaced(route,n)
 for(let side of [1,-1]){
 const columns=[],at=i=>samples[open?clamp(i,0,n):(i+n)%n]
 for(let i=0;i<samples.length;i++){
 let [x,z]=at(i),[u,v]=at(i-1),[a,b]=at(i+1),dir=Math.atan2(a-u,b-v)
 let r=p.width*.5+670+85*Math.sin(i*1.5+side)
 let X=Math.round(x+side*r*Math.cos(dir)),Z=Math.round(z-side*r*Math.sin(dir))
 const height=1290+148*Math.sin(i*.72+side)+85*Math.cos(i*1.33)
 columns.push([X,Z,g.sample(X,Z)+185,height])
 }
 for(let i=0;i<n;i+=2){
 const cols=[0,1,2].map(j=>columns[(i+j)%columns.length])
 if(side<0)cols.reverse()
 const offset=verts.length
 // Keep inside turns from crossing the trail.
 let clear=q=>distance(q[0],q[1],route)>p.width*.5+175
 if(!cols.every(clear)||cols.slice(1).some(([x,z],j)=>!clear([(x+cols[j][0])/2,(z+cols[j][1])/2])))continue
 ids.forEach((id,k)=>{
 let [x,z,y,height]=cols[k%3],Y=y-Math.floor(k/3)*height/3
 verts.push([x,Math.max(-3440,Math.round(Y)),z,mesh.slice(14+id*12,20+id*12)])
 })
 for(let f of tiles)faces.push({...f,f:f.f.map(k=>k+offset)})
 }
 }
 return tree
}

// Sparse offsets use stable mesh indices. Interpolate the change on each
// original triangle so crossing trails can be distinguished by elevation.
function cornerField(p,c){
 const edits=p.corners||{},points=new Map(),cells=new Map()
 for(let key in edits){
 const v=c.verts[key]
 check(v,'Unknown mesh corner.')
 points.set(v.join(),edits[key])
 }
 const delta=c.verts.map(v=>points.get(v.join())||0)
 for(let [a,b,d] of c.faces){
 if(!delta[a]&&!delta[b]&&!delta[d])continue
 let [x,y,z]=c.verts[a],[X,Y,Z]=c.verts[b],[r,h,s]=c.verts[d]
 let u=X-x,v=Z-z,l=r-x,m=s-z,det=u*m-v*l
 if(!det||Math.max(Math.abs(u),Math.abs(v),Math.abs(l),Math.abs(m))>8500)continue
 function at(A,B,ref){
 let i=((A-x)*m-(B-z)*l)/det,j=((B-z)*u-(A-x)*v)/det,k=1-i-j
 if(Math.min(i,j,k)<-1e-5)return
 return [Math.abs(ref-(k*y+i*Y+j*h)),round(k*delta[a]+i*delta[b]+j*delta[d])]
 }
 for(let i=Math.floor(Math.min(x,X,r)/512);i<=Math.floor(Math.max(x,X,r)/512);i++)
 for(let j=Math.floor(Math.min(z,Z,s)/512);j<=Math.floor(Math.max(z,Z,s)/512);j++){
 let key=i*512+j
 if(!cells.has(key))cells.set(key,[])
 cells.get(key).push(at)
 }
 }
 const lift=(x,z,y)=>{
 let exact=points.get([x,y,z].join())
 if(exact!==undefined)return exact
 let best=320,value=0
 for(let f of cells.get(Math.floor(x/512)*512+Math.floor(z/512))||[]){
 let q=f(x,z,y)
 if(q&&q[0]<best){best=q[0];value=q[1]}
 }
 return value
 }
 lift.vertex=i=>delta[i]
 return lift
}
// Apply deltas at actual CLX sample positions, including packed half cells.
// Give changed two-level samples their own pair so shared entries stay intact.
function cornerCollision(c,raw,lift,p){
 const {stored,a}=collisionField(c),{size,W,x,z}=c,g=view(raw)
 const end=20+2*size,count=g.getInt32(end,true),pairs=[],seen=new Map()
 function edit(t,X,Z,layer=false){
 if(t===-26000||t>=-16384)return t
 const [h,m]=brush(p,X,Z)
 const height=(t&~7)-h-lift(X,Z,(t&~7)+24000)
 const value=height|(p.paint?p.paint.sample(X,Z,height+24000,m<0?t&7:m):(m<0?t&7:m))
 if(value===t)return t
 check((layer?value>=-32768:value> -26000)&&value!==-26000&&value< -16384,'Corner outside collision height range. Reduce its offset.')
 return value
 }
 function put(i,X,Z){
 let t=a[i],n=t
 if(t< -26000){
 let k=end+4+(-26000-t)*4,A=g.getInt16(k,true),B=g.getInt16(k+2,true)
 let u=edit(A,X,Z,true),v=edit(B,X,Z,true)
 if(u===A&&v===B)return
 let key=u+','+v
 if(!seen.has(key)){seen.set(key,-26000-count-pairs.length);pairs.push([u,v])}
 n=seen.get(key)
 }else if(t!==-26000)n=edit(t,X,Z)
 if(n!==t)g.setInt16(20+i*2,n,true)
 }
 for(let i=0;i<size;i++){
 if(stored[i]||a[i]===-26000)continue
 let X=x+(i%W-2)*128,Z=z+(Math.floor(i/W)-2)*128
 if(a[i]>=-16384){
 let k=(a[i]+16384)*2
 for(let [dx,dz] of [[0,0],[64,0],[0,64],[64,64],[128,64],[64,128]])put(k++,X+dx,Z+dz)
 }else put(i,X,Z)
 }
 if(!pairs.length)return raw
 check(count+pairs.length<6768,'Too many layered collision samples.')
 let out=new Uint8Array(raw.length+pairs.length*4);out.set(raw)
 let b=view(out);b.setInt32(end,count+pairs.length,true)
 pairs.forEach(([a,d],i)=>{b.setInt16(raw.length+i*4,a,true);b.setInt16(raw.length+i*4+2,d,true)})
 return out
}

// Project moved faces onto the collision grid. Compare the same patch
// before and after translation to preserve the game's surface offsets.
function shiftCorners(p,g,course,trial=false){
 if(!p.moves)return g
 const byPoint=new Map(),cells=new Map(),previous=g.verts
 for(let [i,v] of Object.entries(p.moves)){
 check(previous[i],'Unknown mesh corner.')
 if(course)byPoint.set(course.verts[i].join(),v)
 }
 const moves=previous.map((v,i)=>course?byPoint.get(course.verts[i].join()):p.moves[i])
 const next=previous.map((v,i)=>{
 if(!moves[i])return v
 const [dx,dz]=moves[i],x=v[0]+dx,z=v[2]+dz
 check(Math.max(Math.abs(x),Math.abs(z))<32768,'Move corners inside the course.')
 return [x,v[1],z,v[3]]
 })
 function triangle(verts,face){
 let [[x,y,z],[X,Y,Z],[r,h,s]]=face.map(i=>verts[i])
 let a=X-x,b=Z-z,c=r-x,d=s-z,det=a*d-b*c
 return {det,x,z,X,Z,r,s,at(u,v){
 if(!det)return
 let i=((u-x)*d-(v-z)*c)/det,j=((v-z)*a-(u-x)*b)/det
 if(i>=-1e-6&&j>=-1e-6&&i+j<=1.000001)return y+(Y-y)*i+(h-y)*j
 }}
 }
 for(let face of g.faces){
 if(!face.some(i=>moves[i]))continue
 let old=triangle(previous,face),now=triangle(next,face)
 if(!old.det)continue
 const span=Math.max(Math.abs(old.x-old.X),Math.abs(old.z-old.Z),Math.abs(old.x-old.r),Math.abs(old.z-old.s))
 if(span>8500)continue
 if(!course||Math.abs(old.det)>span*24)check(now.det/old.det>.08,'Move less or select more corners to avoid folding the mesh.')
 if(trial)continue
 for(let [side,t] of [old,now].entries()){
 for(let i=Math.floor(Math.min(t.x,t.X,t.r)/512);i<=Math.floor(Math.max(t.x,t.X,t.r)/512);i++)
 for(let j=Math.floor(Math.min(t.z,t.Z,t.s)/512);j<=Math.floor(Math.max(t.z,t.Z,t.s)/512);j++){
 let k=i*512+j
 if(!cells.has(k))cells.set(k,[[],[]])
 cells.get(k)[side].push(t.at)
 }
 }
 }
 if(trial)return
 function change(x,z,ref){
 let pair=cells.get(Math.floor(x/512)*512+Math.floor(z/512))
 if(!pair)return 0
 function nearest(list,y){
 let best
 for(let f of list){
 let t=f(x,z)
 if(t!==undefined&&(best===undefined||Math.abs(t-y)<Math.abs(best-y)))best=t
 }
 return best
 }
 let a=nearest(pair[0],ref)
 if(a===undefined||course&&Math.abs(a-ref)>360)return 0
 let b=nearest(pair[1],a)
 return b===undefined?0:round(a-b)
 }
 const sample=g.sample,lift=g.lift
 g.verts=next
 g.sample=(x,z)=>{let h=sample(x,z);return h-change(x,z,h)}
 if(course){
 g.lift=(x,z,y)=>{
 let h=lift?.(x,z,y)||0
 return h+change(x,z,y-h-brush(p,x,z)[0])
 }
 g.lift.vertex=i=>lift?.vertex(i)||0
 g.displace=(x,y,z)=>byPoint.get([x,y,z].join())
 g.heightLift=lift
 }
 return g
}
