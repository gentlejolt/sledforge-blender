// The course map in the corner of the race screen (ENGINE-NOTES "Minimap").
// LoadL?.psh holds the picture in pieces on three layers. NM is the band itself, MK and PS its
// soft outer edge, which the game subtracts and adds back semi-transparently. Where the rider
// dots go is a 28-byte record per course in the game program, so both change together.
const MAP_TABLE=0x95594,MAP_LBA=69,MAP_STRETCH=1.6,MAP_BOX={left:25,right:135,bottom:219,height:64}
const MAP_BLUE=[40,56,112],MAP_CREAM=[248,240,184],MAP_EDGE=[40,56,104]
const MAP_OUTER=3,MAP_CORE=1.15,MAP_MARK=1.55,MAP_LEVEL=250
const MAP_TILES=45,MAP_PALETTE=[35,0,0,0,16,0,1,0,16,0,0,0,0,0,240,0]
function mapRecordAt(id){const at=MAP_TABLE+28*id;return [MAP_LBA+(at>>11),24+(at&2047)]}
function readMapRecord(bin,id){
 const [lba,k]=mapRecordAt(id),v=view(bin.subarray(lba*2352,lba*2352+2352))
 return Array.from({length:7},(_,i)=>v.getInt32(k+4*i,true))
}
function writeMapRecord(bin,id,r){
 const [lba,k]=mapRecordAt(id),s=bin.subarray(lba*2352,lba*2352+2352),v=view(s)
 r.forEach((x,i)=>v.setInt32(k+4*i,x,true));sector(s)
}
// The four AI lanes, averaged, as a closed line of game x, y, z.
function mapRoute(c){
 const g=view(c.files.gam.raw),n=g.getUint32(0,true),m=g.getUint32(4,true)
 return Array.from({length:m},(_,k)=>[0,2,4].map(j=>{let s=0;for(let l=0;l<n;l++)s+=g.getInt16(0x590+512*l+8*k+j,true);return s/n}))
}
function sameRoute(a,b){
 const g=c=>view(c.files.gam.raw),A=g(a),B=g(b),m=A.getUint32(4,true)
 if(m!==B.getUint32(4,true)||A.getUint32(0,true)!==B.getUint32(0,true))return false
 for(let l=0;l<A.getUint32(0,true);l++)for(let k=0;k<m;k++)for(const j of [0,4])if(A.getInt16(0x590+512*l+8*k+j,true)!==B.getInt16(0x590+512*l+8*k+j,true))return false
 return true
}
function smoothRoute(P,steps=8){
 const n=P.length,out=[]
 for(let i=0;i<n;i++){
   const [a,b,c,d]=[-1,0,1,2].map(k=>P[(i+k+n)%n])
   for(let s=0;s<steps;s++){const t=s/steps,t2=t*t,t3=t2*t;out.push([0,1,2].map(j=>.5*(2*b[j]+(c[j]-a[j])*t+(2*a[j]-5*b[j]+4*c[j]-d[j])*t2+(3*b[j]-a[j]-3*c[j]+d[j])*t3)))}
 }
 return out
}
// The record keeps the course's own turn and arrow heading and fits the route in the box the
// originals use. Screen x = x offset + (world × scale >> 15), and the same for y.
function mapRecord(old,route,size=1){
 const swap=old[5],sx=Math.sign(old[3])||1,sz=Math.sign(old[4])||1
 const range=j=>{const a=route.map(p=>p[j]);return [Math.min(...a),Math.max(...a)]}
 const [x0,x1]=range(0),[z0,z1]=range(2),across=swap?z1-z0:x1-x0,down=swap?x1-x0:z1-z0
 const k=size*Math.min(MAP_BOX.height/Math.max(down,1),(MAP_BOX.right-MAP_BOX.left)/MAP_STRETCH/Math.max(across,1))
 const fx=Math.max(1,Math.round(k*(swap?1:MAP_STRETCH)*32768)),fz=Math.max(1,Math.round(k*(swap?MAP_STRETCH:1)*32768))
 const r=[0,0,0,sx*fx,sz*fz,swap,old[6]],uv=mapProject(r,route),U=uv.map(p=>p[0]),V=uv.map(p=>p[1])
 r[0]=Math.round((MAP_BOX.left+MAP_BOX.right)/2-(Math.min(...U)+Math.max(...U))/2)
 r[2]=Math.round(MAP_BOX.bottom-Math.max(...V))
 r[1]=162-r[0]
 return r
}
// Where the game centres a rider's arrow, in screen pixels measured from pixel edges.
function mapProject(r,P){
 return P.map(([x,,z])=>{let a=x*r[3]/32768,b=z*r[4]/32768;if(r[5])[a,b]=[b,a];return [r[0]+a-1,r[2]+b-1]})
}
function mapStart(c,route){
 const g=view(c.files.gam.raw),n=g.getUint32(24,true),boxes=[]
 for(let i=0;i<n;i++){const k=0x1fa0+20*i;if(g.getUint8(k+18)&8)boxes.push([0,4].map(j=>(g.getInt16(k+j,true)+g.getInt16(k+6+j,true))/2))}
 const [x,z]=boxes.length?[0,1].map(j=>boxes.reduce((s,b)=>s+b[j],0)/boxes.length):[g.getInt16(0x568,true),g.getInt16(0x56c,true)]
 let best=0
 route.forEach((p,i)=>{if(Math.hypot(p[0]-x,p[2]-z)<Math.hypot(route[best][0]-x,route[best][2]-z))best=i})
 return best
}
// Three layers of 4-bit pixels. NM: 1 to 15 from dark blue to cream. MK and PS: coverage 1 to 15.
function drawMap(points,heights,start){
 const n=points.length,segs=[],len=[0]
 for(let i=0;i<n;i++){
   const [a,b]=[points[i],points[(i+1)%n]],u=(b[0]-a[0])/MAP_STRETCH,v=b[1]-a[1],l=Math.hypot(u,v)
   segs.push({a,u,v,l,ya:heights[i],yb:heights[(i+1)%n],s:len[i]});len.push(len[i]+l)
 }
 const total=len[n],mark=len[start]
 const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),pad=Math.ceil(MAP_OUTER*MAP_STRETCH)+2
 const X0=Math.floor(Math.min(...xs))-pad,Y0=Math.floor(Math.min(...ys))-MAP_OUTER-2
 const W=Math.ceil(Math.max(...xs))+pad-X0,H=Math.ceil(Math.max(...ys))+MAP_OUTER+2-Y0
 const nm=new Uint8Array(W*H),edge=new Uint8Array(W*H),along=new Float32Array(W*H).fill(-1)
 const near=new Map()
 segs.forEach((s,i)=>{
   const lo=[Math.min(s.a[0],s.a[0]+s.u*MAP_STRETCH),Math.min(s.a[1],s.a[1]+s.v)],hi=[Math.max(s.a[0],s.a[0]+s.u*MAP_STRETCH),Math.max(s.a[1],s.a[1]+s.v)]
   for(let y=Math.floor(lo[1]-MAP_OUTER-1);y<=hi[1]+MAP_OUTER+1;y++)for(let x=Math.floor(lo[0]-MAP_OUTER*MAP_STRETCH-1);x<=hi[0]+MAP_OUTER*MAP_STRETCH+1;x++){
     const key=(y-Y0)*W+(x-X0);if(!near.has(key))near.set(key,[]);near.get(key).push(i)
   }
 })
 for(const [key,list] of near){
   const px=key%W+X0,py=Math.floor(key/W)+Y0
   let covered=0,cream=0,best=1e9,where=-1
   for(let sy=0;sy<4;sy++)for(let sx=0;sx<4;sx++){
     const x=px+(sx+.5)/4,y=py+(sy+.5)/4,hits=[]
     for(const i of list){
       const s=segs[i],dx=(x-s.a[0])/MAP_STRETCH,dy=y-s.a[1],t=s.l?Math.max(0,Math.min(1,(dx*s.u+dy*s.v)/(s.l*s.l))):0
       const d=Math.hypot(dx-t*s.u,dy-t*s.v)
       if(d<MAP_OUTER)hits.push({d,h:s.ya+(s.yb-s.ya)*t,at:s.s+t*s.l})
     }
     if(!hits.length)continue
     // Hits close together along the route are one pass of the road. Game y grows downward, so
     // the pass with the smallest y is the upper road and hides what passes below.
     hits.sort((a,b)=>a.at-b.at)
     const passes=[]
     for(const h of hits){
       const last=passes.at(-1),gap=last&&h.at-last.end
       if(last&&gap<MAP_OUTER*4){last.end=h.at;if(h.d<last.best.d)last.best=h}else passes.push({end:h.at,best:h})
     }
     if(passes.length>1&&passes[0].best.at+total-passes.at(-1).end<MAP_OUTER*4){const a=passes.pop();if(a.best.d<passes[0].best.d)passes[0].best=a.best}
     const top=Math.min(...passes.map(p=>p.best.h)),own=passes.filter(p=>p.best.h<=top+MAP_LEVEL).map(p=>p.best)
     const h=own.reduce((a,b)=>b.d<a.d?b:a)
     covered++
     let gap=Math.abs(h.at-mark);gap=Math.min(gap,total-gap)
     if(h.d<MAP_CORE&&gap>MAP_MARK)cream++
     if(h.d<best){best=h.d;where=h.at}
   }
   if(!covered)continue
   if(covered>=15)nm[key]=1+Math.round(cream/covered*14)
   else edge[key]=covered
   along[key]=where
 }
 return {X0,Y0,W,H,nm,edge,along,total}
}
function mapColor([r,g,b],stp){return (r>>3)|(g>>3)<<5|(b>>3)<<10|(stp?0x8000:0)}
function mapPalettes(){
 const mix=t=>MAP_BLUE.map((c,j)=>Math.round(c+(MAP_CREAM[j]-c)*t))
 const nm=[0],mk=[0],ps=[0]
 for(let i=1;i<16;i++){
   nm.push(mapColor(mix((i-1)/14)))
   const a=i/16
   mk.push(mapColor([248,248,248].map(c=>c*a),true))
   ps.push(mapColor(MAP_EDGE.map(c=>c*a),true))
 }
 return {NM:nm,MK:mk,PS:ps}
}
// Cut the picture into pieces along the route, so the pieces cover little empty space, and
// place them in the game's 256 by 64 pixel corner of video memory.
const MAP_BINS=96
function mapBin(img,k){return Math.min(MAP_BINS-1,Math.floor(img.along[k]/img.total*MAP_BINS))}
// The cheapest way to cut the route into a given number of runs of bins, each drawn as one box.
function mapCuts(bins){
 const n=bins.length,cost=[],box=(a,b)=>{let r=null;for(let i=a;i<b;i++)if(bins[i])r=r?[Math.min(r[0],bins[i][0]),Math.min(r[1],bins[i][1]),Math.max(r[2],bins[i][2]),Math.max(r[3],bins[i][3])]:bins[i].slice();return r}
 for(let a=0;a<n;a++){cost.push([]);for(let b=a+1;b<=n;b++){const r=box(a,b);cost[a][b]=r?((r[2]-r[0]+4)&~3)/4*(r[3]-r[1]+1):0}}
 return pieces=>{
   const f=Array.from({length:pieces+1},()=>new Array(n+1).fill(Infinity)),from=f.map(r=>r.map(()=>0))
   f[0][0]=0
   for(let p=1;p<=pieces;p++)for(let b=1;b<=n;b++)for(let a=p-1;a<b;a++){const c=f[p-1][a]+cost[a][b];if(c<f[p][b]){f[p][b]=c;from[p][b]=a}}
   const runs=[];for(let p=pieces,b=n;p>0;p--){const a=from[p][b];runs.unshift([a,b,box(a,b)]);b=a}
   return {area:f[pieces][n],runs}
 }
}
function mapTiles(img){
 const {W,H,nm,edge}=img,bins={NM:new Array(MAP_BINS).fill(null),EDGE:new Array(MAP_BINS).fill(null)}
 for(let k=0;k<W*H;k++){
   if(!nm[k]&&!edge[k])continue
   const b=bins[nm[k]?'NM':'EDGE'],j=mapBin(img,k),x=k%W,y=Math.floor(k/W),r=b[j]??=[x,y,x,y]
   r[0]=Math.min(r[0],x);r[1]=Math.min(r[1],y);r[2]=Math.max(r[2],x);r[3]=Math.max(r[3],y)
 }
 const cut={NM:mapCuts(bins.NM),EDGE:mapCuts(bins.EDGE)},options=[]
 for(let a=3;a<=MAP_TILES-6;a++)for(let b=3;a+2*b<=MAP_TILES;b++)options.push([a,b])
 const plans=options.map(([a,b])=>{const n=cut.NM(a),e=cut.EDGE(b);return {a,b,n,e,area:n.area+2*e.area}}).sort((x,y)=>x.area-y.area)
 for(const plan of plans){
   const tiles=[]
   for(const [layer,names,runs] of [['NM',['NM'],plan.n.runs],['EDGE',['MK','PS'],plan.e.runs]])runs.forEach(([lo,hi,r],j)=>{
     if(!r)return
     for(const name of names)tiles.push({layer,lo,hi,name,x:r[0],y:r[1],w:(r[2]-r[0]+4)&~3,h:r[3]-r[1]+1})
   })
   if(packTiles(tiles))return {area:plan.area,tiles}
 }
 return null
}
// Skyline packing: each piece goes where it rests lowest, largest pieces first. The originals never
// use the last column or row of the area, and pieces placed there showed garbage in the game.
const MAP_VRAM=63
function packTiles(tiles){
 const order=[...tiles].sort((a,b)=>b.h*b.w-a.h*a.w||b.h-a.h),sky=new Array(MAP_VRAM).fill(0)
 for(const t of order){
   const w=t.w/4
   if(w>MAP_VRAM)return null
   let best=null
   for(let x=0;x+w<=MAP_VRAM;x++){
     let y=0;for(let i=x;i<x+w;i++)y=Math.max(y,sky[i])
     if(y+t.h<=MAP_VRAM&&(!best||y<best[1]))best=[x,y]
   }
   if(!best)return null
   // The game reads one row past a piece, so the originals leave a free row under each.
   const [x,y]=best
   for(let i=x;i<x+w;i++)sky[i]=y+t.h+1
   t.vx=704+x;t.vy=192+y
 }
 return tiles
}
function mapFile(img,tiles,prefix){
 const {X0,Y0,W,nm,edge}=img,pal=mapPalettes(),digits='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ',count={}
 for(const t of tiles.tiles){t.index=t.name==='PS'?count.MK-1:(count[t.name]=(count[t.name]||0)+1)-1}
 const list=[...tiles.tiles].sort((a,b)=>b.index-a.index||['PS','NM','MK'].indexOf(a.name)-['PS','NM','MK'].indexOf(b.name))
 const parts=list.map(t=>{
   const px=new Uint8Array(t.w*t.h/2),layer=t.name==='NM'?nm:edge
   for(let y=0;y<t.h;y++)for(let x=0;x<t.w;x++){
     const X=t.x+x,Y=t.y+y;if(X>=W)continue
     const k=Y*W+X,c=layer[k],j=c&&mapBin(img,k);if(!c||j<t.lo||j>=t.hi)continue
     px[(y*t.w+x)>>1]|=c<<((x&1)*4)
   }
   const packed=pack(px),raw=packed.length<px.length,data=raw?packed:px,size=(16+data.length+7)&~7
   const out=new Uint8Array(size+48),v=view(out)
   v.setUint32(0,(size<<8)|(raw?192:64),true)
   ;[t.w,t.h,t.vx,t.vy,X0+t.x,Y0+t.y].forEach((a,i)=>v.setUint16(4+2*i,a,true))
   out.set(data,16);out.set(MAP_PALETTE,size)
   pal[t.name].forEach((c,i)=>v.setUint16(size+16+2*i,c,true))
   return {name:prefix+digits[t.index]+t.name,out}
 })
 const head=16+8*parts.length,length=parts.reduce((s,p)=>s+p.out.length,head),d=new Uint8Array(length),v=view(d)
 d.set([83,72,80,80]);v.setUint32(4,length,true);v.setUint32(8,parts.length,true);d.set([71,73,77,88],12)
 let at=head
 parts.forEach((p,i)=>{
   for(let j=0;j<4;j++)d[16+8*i+j]=p.name.charCodeAt(j)
   v.setUint32(20+8*i,at,true);d.set(p.out,at);at+=p.out.length
 })
 return d
}
function mapEntry(list){return list.findIndex(f=>/^LoadL.\.psh$/i.test(f.name))}
// A new map, and the record that puts the dots on it, for any course whose AI lanes moved.
// Courses with their original lanes keep the original map, so untouched exports stay identical.
// The map file and dot record for a course's lanes, turned like the course's original map.
// A long route may need more video memory than the game has for its map: then draw it smaller,
// and give up below 60%.
function courseMap(c,old,prefix){
 const route=smoothRoute(mapRoute(c)),start=mapStart(c,route)
 for(const size of [1,.92,.85,.78,.72,.66,.6]){
   const record=mapRecord(old,route,size),img=drawMap(mapProject(record,route),route.map(p=>p[1]),start),tiles=mapTiles(img)
   if(tiles)return {record,size,file:mapFile(img,tiles,prefix)}
 }
 return null
}
function withMinimap(original,bin,id){
 const c=readCourse(bin,id),o=readCourse(original,id),g=view(c.files.gam.raw),lanes=g.getUint32(0,true),points=g.getUint32(4,true)
 if(sameRoute(c,o))return {bin,map:false}
 // Lanes from a shared patch are checked like everything else in it.
 if(lanes<1||lanes>4||points<3||points>64)return {bin,map:false}
 const list=entries(c.d),at=mapEntry(list),split=list.findIndex(f=>/^LoadH/i.test(f.name))
 check(at>=0&&at<split,'This course has no minimap file.')
 // Even at the smallest size the game's minimap memory may be too small: keep the old minimap then.
 const old=unpack(list[at].bytes),made=courseMap(c,readMapRecord(original,id),String.fromCharCode(old[16]))
 if(!made)return {bin,map:false,big:true}
 const {record,file}=made
 const out=bin.slice()
 if(Buffer.compare(file,old)){
   list[at].bytes=pack(file)
   try{layArchive(c.d,list,split,list[split].a)}
   catch(e){if(/exceeds the disc slot/.test(e.message))return {bin,map:false,full:true};throw e}
   writeArchive(out,c)
 }
 writeMapRecord(out,id,record)
 return {bin:out,map:true,record}
}
