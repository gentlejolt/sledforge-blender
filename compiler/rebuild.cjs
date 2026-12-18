// SPDX-License-Identifier: GPL-3.0-or-later
// Courses whose snow mesh was remodelled: new vertices and faces instead of moved ones.
// Everything derived from the mesh is written again: both lighting variants, the
// drawing cells, the collision field and, if their length changed, the AI lanes.
const BUMP=400        // height of the bump that stands for a solid model
const LAYER_GAP=192   // the game picks the lower surface when the sled is this far below the upper one

// Which snow faces carry a sled: an upward face with collision at its own height.
function groundFaces(c,points,faces){
 const field=collisionField(c),d=view(c.files.clx.raw),pairs=24+2*c.size
 return faces.map(f=>{
   const [a,b,e]=f.map(i=>points[i]),[x,y,z]=seq(3,j=>(a[j]+b[j]+e[j])/3)
   const u=[0,1,2].map(j=>b[j]-a[j]),v=[0,1,2].map(j=>e[j]-a[j])
   const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]]
   if(Math.abs(n[1])<.25*Math.hypot(...n))return 0
   let t=field.sample(x,z)
   if(t===-26000)return 0
   const heights=t>-26000?[t]:[0,2].map(o=>d.getInt16(pairs+(-26000-t)*4+o,true))
   return +heights.some(h=>Math.abs((h&~7)+24000-y)<160)
 })
}
function rebuildMesh(c,m,night,step){
 const raw=c.files[night?'npsx':'psx'].raw,old=view(raw),N=old.getUint32(0,true),M=old.getUint32(4,true),table=8+12*N
 const day=c.files.psx.raw,dv=view(day),dn=dv.getUint32(0,true),dayTable=8+12*dn
 const a=worldInfo(day),b=night?worldInfo(raw):a,byKey=new Map(b.faces.map(f=>[f.key,f.k]))
 // Regular faces in import order. Water and banners use a separate vertex bank and stay as they are.
 const record=i=>{
   const f=a.faces[i]
   if(!f)return [day,a.faces[0].k,'']
   const key=String.fromCharCode(day[f.k+18],day[f.k+19],day[f.k+22],day[f.k+23])
   if(!night)return [day,f.k,key]
   const k=b.faces[i]?.key===f.key?b.faces[i].k:byKey.get(f.key)
   return k===undefined?[day,f.k,key]:[raw,k,key]
 }
 const special=seq(M,i=>table+28*i).filter(k=>raw[k+13]===2)
 const n=m.points.length,out=new Uint8Array(8+12*n+28*(m.faces.length+special.length)),v=view(out)
 v.setUint32(0,n,true);v.setUint32(4,m.faces.length+special.length,true)
 const colors=night?m.night:m.day,soft=x=>step===1?x:Math.min(255,(x+step/2)&~(step-1))
 m.points.forEach((p,i)=>{
   const k=8+12*i
   p.forEach((q,j)=>{check(Number.isInteger(q)&&Math.abs(q)<32768,'Snow vertex '+i+' is outside the map');v.setInt16(k+2*j,q,true)})
   out.set(raw.subarray(14,16),k+6);out.set(colors[i].map(soft),k+8);out[k+11]=raw[19]
 })
 m.faces.forEach((f,i)=>{
   const k=8+12*n+28*i,[src,at,was]=record(m.source[i])
   f.forEach((q,j)=>v.setUint32(k+4*j,q,true))
   out.set(src.subarray(at+12,at+28),k+12)
   const key=m.keys[i]||was
   if(key!==was){
     check(/^[\x20-\x7e]{4}$/.test(key),'Invalid texture name')
     out.set(Buffer.from(key.slice(0,2)),k+18);out.set(Buffer.from(key.slice(2)),k+22)
     out[k+13]=key==='SN01'?1:0
   }
   ;[16,20,14].forEach((o,j)=>{out[k+o]=m.uv[i][2*j];out[k+o+1]=255-m.uv[i][2*j+1]})
 })
 special.forEach((k,i)=>out.set(raw.subarray(k,k+28),8+12*n+28*(m.faces.length+i)))
 return out
}
// One box per 512 units, each listing the faces whose centers fall inside it.
function rebuildCells(m,meshes,nor){
 const low=j=>Math.floor(m.points.reduce((a,p)=>Math.min(a,p[j]),1e9)/512),high=j=>Math.floor(m.points.reduce((a,p)=>Math.max(a,p[j]),-1e9)/512)
 const x=low(0),z=low(2),w=high(0)-x+1,h=high(2)-z+1
 check(w*h<=6000,'The snow covers too wide an area')
 return meshes.map((mesh,i)=>{
   const box=new Uint8Array(12+4*w*h),v=view(box)
   ;[x*512,low(1)*512,z*512,w,1,h].forEach((q,j)=>v.setInt16(2*j,q,true))
   groupFaces(mesh,box,nor[i],i?32:28)
   return box
 })
}
// Heights of every rideable surface above each 128-unit grid corner, highest first.
function surfaces({points,faces,ground,grip},X,Z,W,H){
 const cells=Array.from({length:W*H},()=>[])
 faces.forEach((f,i)=>{
   if(!ground[i])return
   const [a,b,c]=f.map(k=>points[k]),det=(b[0]-a[0])*(c[2]-a[2])-(b[2]-a[2])*(c[0]-a[0])
   if(!det)return
   const span=(j,o,n)=>[Math.max(-2,Math.ceil((Math.min(a[j],b[j],c[j])-o)/128)),Math.min(n-3,Math.floor((Math.max(a[j],b[j],c[j])-o)/128))]
   const [u0,u1]=span(0,X,W),[v0,v1]=span(2,Z,H)
   for(let u=u0;u<=u1;u++)for(let v=v0;v<=v1;v++){
     const x=X+128*u-a[0],z=Z+128*v-a[2],r=(x*(c[2]-a[2])-z*(c[0]-a[0]))/det,s=(z*(b[0]-a[0])-x*(b[2]-a[2]))/det
     if(r< -1e-9||s< -1e-9||r+s>1+1e-9)continue
     cells[(v+2)*W+u+2].push([a[1]+r*(b[1]-a[1])+s*(c[1]-a[1]),grip[i]])
   }
 })
 // Smaller Y is higher. Adjacent faces share corners, so merge what is nearly the same height.
 return cells.map(list=>{
   list.sort((p,q)=>p[0]-q[0]||p[1]-q[1])
   const top=list[0],under=list.find(p=>p[0]>top[0]+LAYER_GAP+64)
   return under?[top,under]:list.slice(0,1)
 })
}
// The collision field follows the visible snow. Corners where the snow has not changed keep the
// original values, including ground the original course has but does not draw. Where two surfaces
// cross, as on a bridge, both are stored so sleds can use either.
function rebuildCollision(c,m){
 check(m.ground.some(Boolean),'No rideable snow faces')
 const old=view(c.files.clx.raw)
 const original={points:c.verts.map(p=>p.slice(0,3)),faces:c.faces,ground:groundFaces(c,c.verts,c.faces),grip:surfaceCodes(c,c.verts,c.faces).map(q=>Math.max(0,q))}
 const extent=({points,faces,ground},j)=>faces.reduce((r,f,i)=>ground[i]?f.reduce(([a,b],k)=>[Math.min(a,points[k][j]),Math.max(b,points[k][j])],r):r,[1e9,-1e9])
 const fit=(lo,hi)=>{const o=Math.floor(lo/512)*512;return [o,Math.floor((hi-o)/512)+1]}
 const axis=(j,origin,cells,limit)=>{
   // Some original snow reaches past its collision grid. That alone is no reason to change the grid.
   const [lo,hi]=extent(m,j),[a,b]=extent(original,j)
   if(lo>=Math.min(a,origin)&&hi<=Math.max(b,origin+512*cells-1))return [origin,cells]
   const own=fit(lo,hi),both=fit(Math.min(lo,origin),Math.max(hi,origin+512*cells-1))
   check(own[1]<=limit,'The rideable snow is too large. Keep it within 384 by 327 Blender units.')
   return both[1]<=limit?both:own
 }
 const [X,w]=axis(0,c.x,old.getInt32(0,true),75),[Z,h]=axis(2,c.z,old.getInt32(4,true),64)
 const W=4*(w+1),H=4*(h+1),size=W*H
 const field=collisionField(c),now=surfaces(m,X,Z,W,H)
 const before=surfaces(original,X,Z,W,H)
 // A solid model stops sleds with a steep bump at the corner nearest to each place where it stands.
 const bumps=new Map()
 for(const [x,y,z] of m.solid||[]){
   const i=(Math.round((z-Z)/128)+2)*W+Math.round((x-X)/128)+2,k=now[i]?.findIndex(p=>Math.abs(p[0]-y)<150)??-1
   if(k>=0&&!bumps.has(i))bumps.set(i,[[Math.max(-1984,now[i][k][0]-BUMP),1],...now[i].slice(k+1)])
 }
 bumps.forEach((p,i)=>{now[i]=p})
 const code=([y,g])=>{
   const q=Math.round(y/8)*8
   check(q>-1992&&q<7608,'Snow at Z '+(-y/100).toFixed(1)+' is outside the rideable height range of -76 to 19.9.')
   return (q-24000)|g
 }
 const values=new Int16Array(size),pairs=[],seen=new Map()
 let changed=0,layers=0
 const store=(a,b)=>{
   const key=a+','+b
   if(!seen.has(key)){seen.set(key,pairs.length);pairs.push([a,b])}
   layers++
   return -26000-seen.get(key)
 }
 store(-26000,-26000);layers=0                        // index zero means no ground
 const same=now.map((a,i)=>a.length===before[i].length&&a.every((p,j)=>Math.abs(p[0]-before[i][j][0])<2&&p[1]===before[i][j][1]))
 // On the original grid, patch only the changed corners. That keeps the finer 64-unit cells
 // elsewhere, unless new ground covers the spare corners where their samples are stored.
 if(X===c.x&&Z===c.z&&W===c.W&&h===old.getInt32(4,true)&&!same.some((ok,i)=>!ok&&field.stored[i])){
   const a=field.a,base=old.getInt32(20+2*c.size,true),extra=[],out=c.files.clx.raw.slice(),v=view(out)
   const layer=(p,q)=>{
     const key=p+','+q
     if(!seen.has(key)){seen.set(key,base+extra.length);extra.push([p,q])}
     return -26000-seen.get(key)
   }
   for(let i=0;i<size;i++){
     if(field.stored[i])continue
     const n=now[i]
     if(!same[i]){changed++;v.setInt16(20+2*i,n.length===2?layer(code(n[0]),code(n[1])):n.length?code(n[0]):-26000,true)}
     else if(a[i]>=-16384&&[i+1,i+W,i+W+1].some(j=>j<size&&!same[j]))v.setInt16(20+2*i,a[2*(a[i]+16384)],true)
   }
   check(base+extra.length<6760,'Too much snow is stacked on top of other snow')
   if(!extra.length)return {raw:out,changed,layers:0}
   const end=24+2*c.size+4*base,grown=new Uint8Array(end+4*extra.length),g=view(grown)
   grown.set(out.subarray(0,end));g.setInt32(20+2*c.size,base+extra.length,true)
   extra.forEach((p,i)=>p.forEach((q,j)=>g.setInt16(end+4*i+2*j,q,true)))
   return {raw:grown,changed,layers:extra.length}
 }
 for(let i=0;i<size;i++){
   const a=now[i]
   if(same[i]){
     const t=field.sample(X+128*(i%W-2),Z+128*(Math.floor(i/W)-2))
     values[i]=t>=-26000?t:store(...[0,2].map(o=>old.getInt16(24+2*c.size+(-26000-t)*4+o,true)))
     continue
   }
   changed++
   values[i]=a.length===2?store(code(a[0]),code(a[1])):a.length?code(a[0]):-26000
 }
 check(pairs.length<6760,'Too much snow is stacked on top of other snow')
 const out=new Uint8Array(24+2*size+4*pairs.length),v=view(out)
 ;[w,h,X,Z,size].forEach((q,i)=>v.setInt32(4*i,q,true))
 values.forEach((q,i)=>v.setInt16(20+2*i,q,true))
 v.setInt32(20+2*size,pairs.length,true)
 pairs.forEach((p,i)=>p.forEach((q,j)=>v.setInt16(24+2*size+4*i+2*j,q,true)))
 return {raw:out,changed,layers}
}
// Recovery boxes, 16 bytes each: two corners, then the lane and point where a rider who crashes
// inside is put back. Without a box the game takes the nearest lane point.
function recoveryBoxes(gam){
 const g=view(gam)
 return seq(g.getInt32(36,true),i=>{
   const k=0x2990+16*i,q=seq(8,j=>g.getInt16(k+2*j,true))
   return {k,lo:q.slice(0,3),hi:q.slice(3,6),lane:q[6],point:q[7]}
 })
}
// On a new road the old boxes would send riders to whatever point now has that number.
function dropRecovery(gam){
 const n=recoveryBoxes(gam).length
 gam.fill(0,0x2990,0x2990+16*n)
 view(gam).setInt32(36,0,true)
}
// rules: flags per lane point from Blender, or null for a lane without them.
function rebuildLanes(gam,lanes,rules){
 const g=view(gam),n=lanes[0].length
 const boxes=recoveryBoxes(gam).map(b=>({...b,home:seq(3,j=>g.getInt16(0x590+512*b.lane+8*b.point+2*j,true))}))
 check(lanes.length===4&&lanes.every(l=>l.length===n),'Give all four AI lanes the same number of points')
 check(n>=4&&n<=61,'AI lanes need 4 to 61 points')
 g.setInt32(4,n,true)
 lanes.forEach((lane,l)=>lane.forEach((p,i)=>{
   const k=0x590+512*l+8*i,q=lane[(i+1)%n]
   check(p[0]!==q[0]||p[2]!==q[2],'Overlapping AI waypoints')
   p.forEach((a,j)=>g.setInt16(k+2*j,a,true))
   g.setInt16(k+6,(Math.round(Math.atan2(q[0]-p[0],q[2]-p[2])*2048/Math.PI)<<4)|(rules?.[l]?.[i]??laneFlags[l]),true)
 }))
 // Points have new numbers, so find the one that is now where riders used to be put back.
 for(const {k,lane,home} of boxes){
   const far=lanes[lane].map(p=>Math.hypot(...p.map((a,j)=>a-home[j])))
   g.setInt16(k+14,far.indexOf(Math.min(...far)),true)
 }
}
function rebuild(bin,id,m,coarse=1){
 const c=readCourse(bin,id),list=entries(c.d)
 const nor=['','n'].map(p=>{const f=list.find(f=>f.name===p+'world'+id+'.nor');return f?.bytes.length?view(unpack(f.bytes)):null})
 const {raw:clx,...stats}=rebuildCollision(c,m)
 // Fine color steps compress poorly. The console shows 8-step color, so coarser steps are a
 // fair trade when the course would not fit its space on the disc.
 for(const step of [1,4,8].filter(q=>q>=coarse)){
   const raw=Object.fromEntries(Object.entries(c.files).map(([k,f])=>[k,f.raw.slice()]))
   raw.psx=rebuildMesh(c,m,false,step);raw.npsx=rebuildMesh(c,m,true,step)
   ;[raw.box,raw.nbox]=rebuildCells(m,[raw.psx,raw.npsx],nor)
   raw.clx=clx
   if(m.road)dropRecovery(raw.gam)
   if(m.lanes){
     check(!m.laneFlags||m.laneFlags.every((f,l)=>f===null||f.length===m.lanes[l].length&&f.every(x=>Number.isInteger(x)&&x>=0&&x<16)),'Lane rules do not match the lane points')
     rebuildLanes(raw.gam,m.lanes,m.laneFlags)
   }
   const fresh=readCourse(bin,id)
   try{flowArchive(fresh,{id},raw,null)}
   catch(e){
     if(!/disc slot/.test(e.message)||step===8)throw /disc slot/.test(e.message)?Error('This course no longer fits its space on the disc. Remove some faces.'):e
     continue
   }
   const out=bin.slice()
   writeArchive(out,fresh)
   const after=readCourse(out,id)
   for(const k in raw)check(Buffer.compare(after.files[k].raw,raw[k])===0,'Readback mismatch '+k)
   return {bin:out,step,...stats}
 }
}
function writeArchive(out,{l,d}){
 for(let i=0;i<d.length;i+=2048){
   const j=(l+i/2048)*2352,s=out.subarray(j,j+2352),chunk=d.subarray(i,i+2048)
   if(chunk.every((c,k)=>c===s[24+k]))continue
   s.set(chunk,24);sector(s)
 }
}
