// SPDX-License-Identifier: GPL-3.0-or-later
const meta={"0": [890, 1283592], "1": [1517, 1526880], "2": [2263, 1569796], "3": [3030, 1651184], "4": [3837, 1629712], "5": [4633, 1646268], "6": [5437, 1630284], "7": [6234, 1482824], "8": [6959, 1585688], "9": [7734, 1328784], "10": [8383, 1397032], "11": [9066, 1314132], "12": [9708, 1242308], "13": [10315, 1349464], "14": [10974, 1338888]}
function check(b,msg='Invalid data'){if(!b)throw Error(msg)}
function view(d){return new DataView(d.buffer,d.byteOffset,d.length)}
function unpack(d){
 check(d[0]==16&&d[1]==251)
 let r=new Uint8Array(d[2]*65536+d[3]*256+d[4]),i=5,k=0;
 check(r.length<500000)
 while(i<d.length){
 let c=d[i++],l=c&3,n=0,o;
 if(c<128){n=3+((c>>2)&7);o=1+((c&96)<<3)+d[i++]}
 else if(c<192){l=d[i]>>6;n=4+(c&63);o=1+((d[i++]&63)<<8)+d[i++]}
 else if(c<224){n=5+((c&12)<<6)+d[i+2];o=1+((c&16)<<12)+256*d[i]+d[i+1];i+=3}
 else if(c<252)l=4*((c&31)+1)
 while(l--)r[k++]=d[i++]
 if(c>=252){check(k===r.length);return r}
 check(!n||o<=k)
 while(n--){r[k]=r[k-o];k++}
 }throw Error('Truncated RefPack')
}
function pack(d){
 const N=d.length,arr=()=>new Int32Array(N+1),cost=arr().fill(1e8),prev=arr(),dist=arr(),lit=arr(),head=new Int32Array(1<<18).fill(-1),chain=arr();
 cost[0]=0
 for(let i=0;i<N;i++){
 for(let n=4;n<=112&&i+n<=N;n+=4){
 if(cost[i]+1+n<cost[i+n]){cost[i+n]=cost[i]+1+n;prev[i+n]=i;dist[i+n]=0}}
 let pos=i;for(let l=1;l<=3&&l<=i;l++)if(cost[i-l]+l<cost[pos]+i-pos)pos=i-l
 let hash=(d[i]*65599+d[i+1]*257+d[i+2])&262143
 let j=chain[i]=head[hash];head[hash]=i
 let best=2
 for(let tries=0;j>=0&&i-j<=131072&&tries++<128;j=chain[j]){
 if(d[i+best]!==d[j+best])continue
 let n=0;while(n<1028&&i+n<N&&d[i+n]==d[j+n])n++
 let o=i-j
 for(let m=Math.max(best+1,o<=1024?3:o<=16384?4:5);m<=n;m++){
 let c=cost[pos]+i-pos+(m<=10&&o<=1024?2:m<=67&&o<=16384?3:4)
 if(c<cost[i+m]){cost[i+m]=c;prev[i+m]=pos;dist[i+m]=o;lit[i+m]=i-pos}
 }
 best=Math.max(best,n);if(best>=1028||best+i==N)break
 }
 }
 let end=N;for(let l=1;l<=3&&l<=N;l++)if(cost[N-l]+l<cost[end]+N-end)end=N-l
 let path=[];for(let k=end;k;k=prev[k])path.push(k)
 let out=[16,251,N>>16,N>>8,N]
 for(let k of path.reverse()){
 let p=prev[k],o=dist[k]-1,l=lit[k],m=k-p-l;
 if(o<0){out.push(223+(k-p)/4,...d.subarray(p,k));continue}
 if(m<=10&&o<1024)out.push(((o>>8)<<5)|((m-3)<<2)|l,o)
 else if(m<=67&&o<16384)out.push(128+m-4,(l<<6)|(o>>8),o)
 else out.push(192|((o>>16)<<4)|(((m-5)>>8)<<2)|l,o>>8,o,m-5)
 out.push(...d.subarray(p,p+l))
 }
 out.push(252+N-end,...d.subarray(end))
 let b=new Uint8Array(out),r=unpack(b);check(r.length===N&&r.every((x,i)=>x===d[i]),'Compression failed');return b
}
const slots=Array.from({length:14},(_,i)=>i+1)
// Low bits of each AI lane point, by lane: 2 lets a rider step to the next higher lane, 1 to the next
// lower one. Stock courses mostly use these, see ENGINE-NOTES "How AI riders pick a lane".
const laneFlags=[2,3,3,1]
const presets={1:[[-6400,-4352,1088,224],[-7296,-2816,960,160],[-7552,-2048,832,-80]],9:[[-1152,-5632,1024,232],[-1152,-2560,896,184],[-1280,-1024,896,240]]}
const sha='59f89f75943f2eb2fff16748444c71a856d57f29c045502f4b460eb172ab6881'
function sector(d){
 check(d[15]==2&&!(d[18]&32),'Expected Mode 2 Form 1')
 let crc=0
 for(let i=16;i<2072;i++){
 crc^=d[i];for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xd8018001:0)
 }
 view(d).setUint32(2072,crc,true)
 let hdr=d.slice(12,16);d.fill(0,12,16)
 for(let [major,minor,mult,step,start] of [[86,24,2,86,2076],[52,43,86,88,2248]]){
 for(let m=0;m<major;m++){
 let pos=(m>>1)*mult+(m&1),a=0,b=0;
 for(let j=0;j<minor;j++){
 let c=d[12+pos];pos=(pos+step)%(major*minor);b^=c;a=gf[a^c]
 }
 a=inv[gf[a]^b];d[start+m]=a;d[start+m+major]=a^b
 }}
 d.set(hdr,12)
}
const gf=[],inv=[]
for(let i=0;i<256;i++){gf[i]=(i<<1)^((i&128)?285:0);inv[i^gf[i]]=i}

// SPDX-License-Identifier: GPL-3.0-or-later
// Game Y increases downwards. Follow the rendered triangles, using
// collision height to choose between overlapping decks on disc courses.
// Two-level cells resolve to the upper deck.
function groundSampler(P,G,C,message){
 const field=P.newTrack?null:(C.groundField??=collisionField(C))
 return (x,z)=>{
 if(!field)return G.sample(x,z)
 let [u,v]=reverseWarp(x,z,P.bends||[]),t=field.sample(u,v)
 check(t!==-26000,message)
 if(t< -26000){
 let k=24+C.size*2+(-26000-t)*4,d=view(C.files.clx.raw)
 t=Math.min(d.getInt16(k,true),d.getInt16(k+2,true))
 }
 check(t>=-28000&&t<=-18000,message)
 let base=(t&~7)+24000,target=base-brush(P,x,z)[0]-(G.lift?.(x,z,base)||0),best=Infinity,y=target
 for(let [i,j,k] of G.faces){
 let A=G.verts[i],B=G.verts[j],D=G.verts[k]
 let X=B[0]-A[0],Z=B[2]-A[2],U=D[0]-A[0],V=D[2]-A[2],det=X*V-Z*U
 if(!det||Math.max(Math.abs(X),Math.abs(Z),Math.abs(U),Math.abs(V))>10000)continue
 let r=((x-A[0])*V-(z-A[2])*U)/det,q=((z-A[2])*X-(x-A[0])*Z)/det
 if(r<0||q<0||r+q>1)continue
 let h=A[1]+r*(B[1]-A[1])+q*(D[1]-A[1])
 if(Math.abs(h-target)<best){best=Math.abs(h-target);y=h}
 }
 return Math.round(y)
 }
}
function rabbitPath(P,G,C,o){
 const a=o.angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a)
 const ground=groundSampler(P,G,C,'Move the rabbit crossing onto mapped snow.')
 const at=j=>[Math.round(o.x+c*(j-3.5)*168),Math.round(o.z+s*(j-3.5)*168)]
 let points=Array.from({length:8},(_,j)=>{let [x,z]=at(j);return [x,ground(x,z)-64,z,0]})
 // Allow clearance between path points over sharp crests.
 for(let i=0;i<7;i++){
 let a=points[i],b=points[i+1],lift=0
 for(let t of [.25,.5,.75])lift=Math.max(lift,Math.ceil(a[1]*(1-t)+b[1]*t-ground(...at(i+t))+48))
 a[1]-=lift;b[1]-=lift
 }
 return points
}
function glacial(k){return k==='igloo'||k==='shard'}
const kinds={igloo:['Igloo','w05sig14.psx',3,'⌂'],shard:['Ice shard','w05sig16.psx',3,'◆'],sign:['Caution sign','w01sig01.psx',3,'⚠'],snow:['Snowman','w01sob01.psx',2,'☃'],rabbit:['Rabbit crossing',null,1,'🐇'],barrel:['Barrel','w01sig15.psx',3,'🛢'],danger:['Danger sign','w01sig06.psx',3,'⛔']}
function entries(d){
 let v=view(d),p=16,r=[]
 for(let j=0;j<v.getUint32(8);j++){
 let a=v.getUint32(p),size=v.getUint32(p+4),k=d.indexOf(0,p+8)
 r.push({name:String.fromCharCode(...d.subarray(p+8,k)),a,bytes:d.slice(a,a+size)});p=k+1
 }
 return r
}
function sprites(d){
 let q=view(d),r=[]
 for(let i=0;i<q.getUint32(8,true);i++){
 let k=16+8*i,p=q.getUint32(k+4,true)
 r.push({name:String.fromCharCode(...d.subarray(k,k+4)),k,p,w:q.getUint16(p+4,true),h:q.getUint16(p+6,true),pal:p+(q.getUint32(p,true)>>>8)})
 }
 return r
}
// Spare slots often borrow the palette of another texture, and the game then ignores the one stored
// with the picture. This word holds 16 when a texture uses its own.
function ownPalette(d,t){view(d).setUint32(t.pal+8,16,true)}
function transplant(src,dst,keys,custom,id){
 let a=sprites(src),b=sprites(dst)
 for(let key of keys){
 if(b.some(t=>t.name===key))continue
 let s=a.find(t=>t.name===key)
 // These equal-size slots are unreferenced by both original terrain meshes.
 let spare=key==='RABB'&&({9:'CMT1',10:'ADOA',11:'ADOA',12:'ADOA',14:'ADOA'})[id]
 check((custom||spare)&&s,'This disc course lacks the '+key+' texture. Try Pine Valley or a new course.')
 let t=spare?b.find(t=>t.name===spare&&t.w===s.w&&t.h===s.h):b.find(t=>t.w===s.w&&t.h===s.h&&(/^(AD..|BUMP|CRD.|LT01|TRK.|LWD.|LROF|CSTP|BACK|CBED|FEN.)$/.test(t.name))&&!keys.has(t.name))
 check(t,'Out of available texture slots for '+key)
 check(src[s.p]===64&&dst[t.p]===64&&src[s.pal]===35&&dst[t.pal]===35)
 dst.set(src.subarray(s.k,s.k+4),t.k)
 dst.set(src.subarray(s.p+16,s.pal),t.p+16)
 dst.set(src.subarray(s.pal+16,s.pal+48),t.pal+16)
 ownPalette(dst,t)
 t.name=key
 }
}
// Separate GAM tables. A fresh layout replaces both tables even when
// targeting a mountain course with existing objects.
const objectPools={
 breakables:{label:'Breakables',limit:30,offset:32},
 wildlife:{label:'Wildlife paths',limit:6,offset:8}
}
function poolFor(kind){return kind==='rabbit'?'wildlife':'breakables'}
function capacity(project,course){
 const game=project.newTrack?null:view(course.files.gam.raw),result={}
 for(let [key,{limit,offset,label}] of Object.entries(objectPools)){
 const original=game?game.getUint32(offset,true)-(key==="breakables"?exchanged(project,course).length:0):0
 const added=(project.objects||[]).filter(o=>poolFor(o.kind)===key).length
 result[key]={label,limit,original,added,free:limit-original-added}
 }
 return result
}
function checkCapacity(project,course){
 for(let {label,free,limit,original,added} of Object.values(capacity(project,course)))
 check(free>=0,label+' exceed capacity. This course can take '+(limit-original)+' additions and the design has '+added+'.')
}
function placeObjects(P,G,C,bin,game){
 checkCapacity(P,C)
 let extras=[],keys=new Set(),donor=entries(readCourse(bin,1).d)
 let ice
 const swaps=exchanged(P,C)
 const data=name=>unpack((/^w(?:orld)?05/.test(name)?(ice??=entries(readCourse(bin,5).d)):donor).find(f=>f.name===name).bytes)
 let animals=game.getUint32(8,true),objects=game.getUint32(32,true)
 for(let o of P.objects||[]){
 let {kind,x,z,angle}=o,theta=angle*Math.PI/180,c=Math.cos(theta),s=Math.sin(theta)
 if(kind==='rabbit'){
 keys.add('RABB')
 check(animals<objectPools.wildlife.limit,'All animal paths are in use.')
 let k=0x1590+116*animals++
 game.setInt32(k,1,true);game.setInt32(k+4,7,true);game.setInt32(k+8,0,true)
 rabbitPath(P,G,C,o).forEach((pt,j)=>pt.forEach((q,i)=>game.setInt16(k+12+8*j+2*i,q,true)))
 continue
 }
 let y=groundSampler(P,G,C,'Place '+kinds[kind][0]+' on mapped ground.')(x,z)
 const slot=objects<30?objects++:swaps.shift()?.i
 check(slot!==undefined,'No breakable slot available.')
 let raw=data(kinds[kind][1]),v=view(raw),n=v.getUint32(0,true),m=v.getUint32(4,true)
 check(raw.length===8+n*8+m*28)
 let pts=Array.from({length:n},(_,j)=>[8,10,12].map(p=>v.getInt16(p+j*8,true)))
 let mid=axis=>{let a=pts.map(p=>p[axis]);return (Math.min(...a)+Math.max(...a))/2}
 let X=mid(0),Y=Math.max(...pts.map(p=>p[1])),Z=mid(2)
 pts.forEach(([a,b,h],i)=>{
 let u=a-X,w=h-Z
 ;[x+u*c-w*s,y+b-Y,z+w*c+u*s].forEach((q,j)=>v.setInt16(8+i*8+j*2,Math.round(q),true))
 })
 for(let i=0;i<m;i++){
 let k=8+n*8+28*i
 keys.add(String.fromCharCode(raw[k+18],raw[k+19],raw[k+22],raw[k+23]))
 }
 let k=0x2648+28*slot,name='sfobj'+String(slot+1).padStart(2,'0')+'.psx'
 game.setInt32(k,kinds[kind][2],true)
 for(let j=0;j<24;j++)game.setUint8(k+4+j,name.charCodeAt(j)||0)
 extras.push({name,bytes:pack(raw)})
 }
 game.setUint32(8,animals,true);game.setUint32(32,objects,true)
 return {extras,keys,data}
}
function repack(C,P,resources){
 let {extras,keys,data}=resources,{d}=C
 if(!extras.length&&!(P.id>=9&&keys.has('RABB')))return
 let list=entries(d),split=list.findIndex(f=>/^LoadH/i.test(f.name))
 check(split>=0)
 for(let suffix of ['','4']){
 let f=list.find(f=>f.name==='world'+String(P.id).padStart(2,'0')+suffix+'.psh')
 let raw=unpack(f.bytes)
 transplant(data('world01'+suffix+'.psh'),raw,keys,P.newTrack,P.id)
 f.bytes=pack(raw)
 }
 let boundary=list[split].a
 list.splice(split,0,...extras)
 let v=view(d),size=list.reduce((p,f)=>p+9+f.name.length,16),pos=(size+3)&~3,p=16
 d.fill(0,0,boundary);d.set([66,73,71,70])
 v.setUint32(4,size+list.reduce((n,f)=>n+f.bytes.length,0));v.setUint32(8,list.length);v.setUint32(12,size)
 for(let [idx,f] of list.entries()){
 let offset=idx>=split+extras.length?f.a:pos
 if(offset===pos){check(pos+f.bytes.length<=boundary,'Archive full. Remove objects or strokes.');d.set(f.bytes,pos);pos=(pos+f.bytes.length+3)&~3}
 v.setUint32(p,offset);v.setUint32(p+4,f.bytes.length)
 for(let j=0;j<f.name.length;j++)d[p+8+j]=f.name.charCodeAt(j)
 p+=9+f.name.length
 }
}
function isBoard(kind){return kind==='danger'||kind==='sign'}
function front(kind){return kind==='danger'?Math.atan2(-7406,-17948):kind==='sign'?Math.atan2(-16840,7413):0}
function orient(o,route){
 if(!isBoard(o.kind)||route.length<4)return
 let pts=spaced(route,400),idx=0
 for(let i=1;i<400;i++)if(len(pts[i],[o.x,o.z])<len(pts[idx],[o.x,o.z]))idx=i
 let q=pts[(idx+394)%400],p=pts[idx]
 o.angle=(Math.round((Math.atan2(q[1]-p[1],q[0]-p[0])-front(o.kind))*12/Math.PI)*15+720)%360
}

// Only signed scenery may be exchanged. Never displace a wall or wildlife path.
function signSlots(c){
 if(!c)return []
 let d=c.files.gam.raw,n=view(d).getUint32(32,true),out=[]
 for(let i=n-1;i>=0;i--){
 let k=0x264c+i*28,name=String.fromCharCode(...d.slice(k,k+24)).split('\0')[0]
 if(/^w\d\dsig\d+\.psx$/i.test(name))out.push({i,name})
 }
 return out
}
function exchanged(p,c){
 if(p.newTrack||!p.swapSigns)return []
 const n=view(c.files.gam.raw).getUint32(32,true)
 return signSlots(c).slice(0,Math.max(0,n+(p.objects||[]).filter(o=>o.kind!=='rabbit').length-30))
}
// Reuse smaller duplicate texture entries, retaining the full-size original.
// Keep both texture archives the same size and preserve their row padding.
function propTextures(dst,resources,suffix,id){
 const slots=sprites(dst),sources=new Map()
 for(const key of resources.keys){
 if(slots.some(t=>t.name===key))continue
 const world=wildSource[key]||(/^(IG0[123]|SHAR)$/.test(key)?'05':'01')
 if(!sources.has(world))sources.set(world,resources.data('world'+world+suffix+'.psh'))
 const src=sources.get(world)
 if(key==='RABB'){transplant(src,dst,new Set([key]),false,id);continue}
 const s=sprites(src).find(t=>t.name===key&&src[t.p]===64&&src[t.pal]===35)
 const t=slots.filter(t=>t.w>=8&&t.h>=8&&dst[t.p]===64&&dst[t.pal]===35&&
 !resources.keys.has(t.name)&&slots.some(o=>o.name===t.name&&o.w>t.w))
 .sort((a,b)=>b.w*b.h-a.w*a.h)[0]
 check(s&&t,'No room for the '+key+' texture of this object. Remove another kind of object first.')
 const stride=q=>Math.floor((q.pal-q.p-16)/q.h),a=stride(s),b=stride(t)
 check(a*2>=s.w&&b*2>=t.w)
 for(let y=0;y<t.h;y++)for(let x=0;x<t.w;x++){
 let u=Math.floor((x+.5)*s.w/t.w),v=Math.floor((y+.5)*s.h/t.h)
 let color=src[s.p+16+v*a+(u>>1)]>>((u&1)*4)&15
 let k=t.p+16+y*b+(x>>1)
 dst[k]=x&1?dst[k]|color<<4:color
 }
 dst.set(src.subarray(s.k,s.k+4),t.k)
 dst.set(src.subarray(s.pal+16,s.pal+48),t.pal+16)
 ownPalette(dst,t)
 t.name=key
 }
}

// SPDX-License-Identifier: GPL-3.0-or-later
const shapes={
 channel:['Channel','Trace the lane. On new layouts this cuts through sidewalls. On disc courses it adds shoulders to existing terrain.'],
 bank:['Banked turn','Trace the bend in race direction. The outside rises automatically, or choose a side.'],
 ramp:['Ramp','Drag in takeoff direction. The crest sits two thirds along the stroke, followed by a landing.'],
 hill:['Hill','Draw from the start of the climb to the end of the descent. Longer strokes give gentler grades.'],
 dip:['Valley','Draw from rim to rim. Depth scales down on short strokes to keep the exit gentle.'],
 waves:['Rollers','Draw a long straight for a series of rounded jumps. Longer strokes add more crests.']
}
const ease=t=>(t=clamp(t,0,1),t*t*(3-2*t))
const cache=new WeakMap()
function metrics(points){
 if(cache.has(points))return cache.get(points)
 let segments=[],total=0,turn=0,prev
 for(let i=1;i<points.length;i++){
 let [x,z]=points[i-1],d=len(points[i],points[i-1])
 if(!d)continue
 let u=(points[i][0]-x)/d,v=(points[i][1]-z)/d
 if(prev)turn+=prev.u*v-prev.v*u
 prev={x,z,u,v,d,total};segments.push(prev);total+=d
 }
 let result={segments,total,outer:turn>0?-1:1}
 cache.set(points,result);return result
}
function nearest(f,x,z){
 let {segments,total,outer}=metrics(f.points),best=Infinity,along,side
 for(let s of segments){
 let X=x-s.x,Z=z-s.z,j=clamp(X*s.u+Z*s.v,0,s.d)
 let r=(X-j*s.u)**2+(Z-j*s.v)**2
 if(r<best){best=r;along=s.total+j;side=Z*s.u-X*s.v}
 }
 return {r:Math.sqrt(best),along,side,total,outer}
}
function designHeight(P,x,z,y,m){
 let banks=0,cut=0,offset=0,valley=0
 for(let f of P.features){
 let {r,along,side,total,outer}=nearest(f,x,z),w=f.width/2
 if(r>w+(f.kind==='channel'?2000:1300))continue
 let edge=1-ease((r-w)/1150),t=along/total
 let fade=ease(Math.min(along,total-along)/Math.min(1100,total*.42))
 let h=f.height
 if(f.kind==='channel'){
 if(P.newTrack){
 cut=Math.max(cut,edge)
 if(r<w&&m<0)m=0
 }
 banks=Math.max(banks,Math.min(h,520)*ease((r-w)/1050)*(1-ease((r-w-1050)/950))*fade)
 }else if(f.kind==='bank'){
 let sign=f.side||outer
 banks=Math.max(banks,Math.min(h,w*.53)*ease((side*sign+w*.4)/(w*1.65))*edge*fade)
 }else{
 let n=f.kind==='waves'?clamp(Math.floor(total/1900),2,8):1
 let ramp=f.kind==='ramp',dip=f.kind==='dip'
 let peak=ramp ? .66 : .5
 let profile=n>1?Math.sin(Math.PI*n*t)**2:ease(t<peak?t/peak:(1-t)/(1-peak))
 let lift=Math.min(h,total*(dip ? .085 : ramp ? .125 : .105)/n,w*(dip ? .35 : .65))*profile*edge
 if(dip)valley=Math.max(valley,lift)
 else offset+=lift
 }
 }
 return [round(clamp(y+banks+offset-valley,-960,960)),m,cut]
}
function validateFeatures(p){
 if(p.features===undefined)return
 check(Array.isArray(p.features)&&p.features.length<=24&&p.features.every(f=>f&&Object.hasOwn(shapes,f.kind)&&Number.isInteger(f.width)&&f.width>=880&&f.width<=2800&&Number.isInteger(f.height)&&f.height>=64&&f.height<=640&&[-1,0,1].includes(f.side)&&Array.isArray(f.points)&&f.points.length>=2&&f.points.length<=64&&f.points.every(a=>Array.isArray(a)&&a.length===2&&a.every(v=>Number.isInteger(v)&&Math.abs(v)<32768))&&metrics(f.points).total>=640),'Invalid terrain feature.')
}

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

// SPDX-License-Identifier: GPL-3.0-or-later
// Terrain faces have a different vertex bank for water and banners.
// Pair day/night faces by their original positions before spatial sorting.
function atlas(c,id,suffix=''){
 return unpack(entries(c.d).find(f=>f.name==='world'+String(id).padStart(2,'0')+suffix+'.psh').bytes)
}
// The game keeps one record per distinct texture placement on the course's snow: the picture plus its
// three corners scaled to the picture's size. It holds 1500 and stops on the loading screen at the
// next one (topWorldUVIndex < MAX_WORLD_UV_DATA in READDATA.C, see ENGINE-NOTES "Texture records").
// This count matches the game's own on the original courses and on loops (2026-12-19).
const TEXTURE_RECORDS=1500
function textureRecords(c,id){
 const size=new Map()
 for(const t of sprites(atlas(c,id)))if(!size.has(t.name))size.set(t.name,[t.w,t.h])
 let most=0
 for(const file of [c.files.psx,c.files.npsx]){
   if(!file)continue
   const raw=file.raw,v=view(raw),n=v.getUint32(0,true),m=v.getUint32(4,true),keys=new Set()
   for(let i=0;i<m;i++){
     const k=8+12*n+28*i,name=String.fromCharCode(raw[k+18],raw[k+19],raw[k+22],raw[k+23]),[w,h]=size.get(name)||[256,256]
     keys.add(name+[16,20,14].map(o=>((raw[k+o]*w)>>8)+','+(((255-raw[k+o+1])*h)>>8)).join(';'))
   }
   most=Math.max(most,keys.size)
 }
 return most
}
function checkTextureRecords(c,id){
 const n=textureRecords(c,id)
 check(n<=TEXTURE_RECORDS,`The course uses ${n} different texture placements, more than the ${TEXTURE_RECORDS} the game can load, so it would hang on the loading screen. Paint fewer faces with pictures, or for a loop choose Half texture steps.`)
}
function spareSlots(d){
 const all=sprites(d)
 return all.filter(t=>t.w>=8&&t.h>=8&&d[t.p]===64&&d[t.pal]===35&&
   all.some(b=>b.name===t.name&&b.w>t.w)&&!all.some(b=>b.k!==t.k&&(b.p===t.p||b.pal===t.pal)))
   .sort((a,b)=>b.w*b.h-a.w*a.h)
}
function imprint(d,images){
 const slots=spareSlots(d)
 for(const [key,img] of Object.entries(images)){
   check(/^[A-Z0-9_]{4}$/.test(key)&&!sprites(d).some(t=>t.name===key),'Texture key conflict '+key)
   const t=slots.shift()
   check(t,'No texture space left after props. Use fewer imported images.')
   const src=Buffer.from(img.data,'base64'),stride=Math.floor((t.pal-t.p-16)/t.h)
   check(src.length===4*img.w*img.h&&stride>=t.w/2,'Invalid texture size')
   const colors=[],count=new Map()
   for(let y=0;y<t.h;y++)for(let x=0;x<t.w;x++){
     let k=4*(Math.floor((y+.5)*img.h/t.h)*img.w+Math.floor((x+.5)*img.w/t.w))
     let v=src[k+3]<128?0:((src[k]>>3)|((src[k+1]>>3)<<5)|((src[k+2]>>3)<<10))||1
     colors.push(v)
     if(v)count.set(v,(count.get(v)||0)+1)
   }
   const dist=(a,b)=>[0,5,10].reduce((r,s)=>r+(((a>>s)&31)-((b>>s)&31))**2,0)
   const palette=[0],nearest=new Map()
   for(let i=1;i<16&&i<=count.size;i++){
     let best,score=-1
     for(let [v,n] of count){
       const err=i===1?1:Math.min(nearest.get(v),dist(v,palette[i-1]))
       nearest.set(v,i===1?Infinity:err)
       if(err*Math.sqrt(n)>score){score=err*Math.sqrt(n);best=v}
     }
     palette.push(best)
   }
   const map=new Map([[0,0]])
   for(const v of count.keys()){
     let j=1
     for(let i=2;i<palette.length;i++)if(dist(palette[i],v)<dist(palette[j],v))j=i
     map.set(v,j)
   }
   d.set(Buffer.from(key),t.k)
   ownPalette(d,t)
   palette.forEach((v,i)=>view(d).setUint16(t.pal+16+2*i,v,true))
   colors.forEach((v,i)=>{
     const k=t.p+16+Math.floor(i/t.w)*stride+((i%t.w)>>1)
     if(i&1)d[k]|=map.get(v)<<4
     else d[k]=map.get(v)
   })
 }
}
function worldInfo(bytes){
 const v=view(bytes),n=v.getUint32(0,true),m=v.getUint32(4,true)
 const points=seq(n,i=>seq(3,j=>v.getInt16(8+12*i+2*j,true)).join())
 const faces=[]
 for(let i=0;i<m;i++){
   const k=8+12*n+28*i
   if(bytes[k+13]===2)continue
   const corners=seq(3,j=>points[v.getUint32(k+4*j,true)])
   faces.push({k,corners,key:corners.slice().sort().join('|')})
 }
 return {points,faces}
}
function appearance(c){
 const day=c.files.psx.raw,night=c.files.npsx.raw,a=worldInfo(day),b=worldInfo(night)
 const lookup=new Map(b.points.map((pt,i)=>[pt,i]))
 const indices=a.points.map((pt,i)=>b.points[i]===pt?i:lookup.get(pt))
 const rgb=(d,i)=>Array.from(d.slice(16+i*12,19+i*12))
 const light=a.points.map((pt,i)=>rgb(day,i))
 const dark=indices.map((j,i)=>j===undefined?light[i]:rgb(night,j))
 const faces=new Map(b.faces.map(f=>[f.key,f]))
 function apply(name,d,e){
   const isDay=name==='psx'
   for(const [i,color] of e[isDay?'day':'night']){
     const j=isDay?i:indices[i]
     check(j!==undefined,'No matching night vertex '+i)
     d.set(color,16+12*j)
   }
   for(const [i,key,uv] of e.tiles){
     const f=a.faces[i],target=isDay?f:(b.faces[i]?.key===f.key?b.faces[i]:faces.get(f.key))
     check(target,'No matching night face '+i)
     const {k,corners}=target
     if(key){
       check(/^[\x20-\x7e]{4}$/.test(key),'Invalid texture name')
       d.set(Buffer.from(key.slice(0,2)),k+18);d.set(Buffer.from(key.slice(2)),k+22)
       d[k+13]=key==='SN01'?1:0
     }
     for(const [j,off] of [16,20,14].entries()){
       const index=corners[j]===f.corners[j]?j:f.corners.indexOf(corners[j])
       d.set([uv[index*2],255-uv[index*2+1]],k+off)
     }
   }
 }
 return {light,dark,apply}
}
// Match the material lookup at the center of each face, including refined cells.
function surfaceCodes(c,points,faces){
 const d=view(c.files.clx.raw),get=i=>d.getInt16(20+2*i,true),w=c.W
 return faces.map(face=>{
   const [x,y,z]=seq(3,j=>Math.floor(face.reduce((a,i)=>a+points[i][j],0)/3))
   const X=x-c.x+256,Z=z-c.z+256,i=(X>>7)+(Z>>7)*w
   if(X<0||Z<0||(X>>7)>=w-1||i+w+1>=c.size)return -1
   let a=get(i),b=get(i+1),l=get(i+w)
   if(a>=-16384){
     const k=(a+16384)*2
     if(!(X&64)&&!(Z&64)){b=get(k+1);l=get(k+2)}
     else if(!(X&64)){b=get(k+3)}
     else if(!(Z&64)){l=get(k+3)}
     else{b=get(k+4);l=get(k+5)}
   }
   const resolve=t=>{
     if(t>=-16384)t=get((t+16384)*2)
     if(t< -26000){
       const k=24+c.size*2+(-26000-t)*4
       t=d.getInt16(k+(d.getInt16(k,true)+192<y-24000?2:0),true)
     }
     return t===-26000?-1:t&7
   }
   return Math.max(resolve(b),resolve(l))
 })
}
function facePaint(points,faces,marks){
 const cells=new Map()
 for(const [index,value] of marks){
   const [[x,y,z],[X,Y,Z],[u,v,w]]=faces[index].map(i=>points[i])
   const det=(X-x)*(w-z)-(Z-z)*(u-x)
   if(!det)continue
   for(let i=Math.floor(Math.min(x,X,u)/512);i<=Math.floor(Math.max(x,X,u)/512);i++)
   for(let j=Math.floor(Math.min(z,Z,w)/512);j<=Math.floor(Math.max(z,Z,w)/512);j++){
     const key=i*512+j
     if(!cells.has(key))cells.set(key,[])
     cells.get(key).push((a,b,h)=>{
       const r=((a-x)*(w-z)-(b-z)*(u-x))/det,s=((b-z)*(X-x)-(a-x)*(Z-z))/det
       if(Math.min(r,s,1-r-s)>=-1e-6&&Math.abs(y+r*(Y-y)+s*(v-y)-h)<320)return value
     })
   }
 }
 let hits=0
 return {sample(x,z,y,m){
   for(const test of cells.get(Math.floor(x/512)*512+Math.floor(z/512))||[]){
     const result=test(x,z,y)
     if(result!==undefined){hits++;return result}
   }
   return m
 },get missed(){return !hits}}
}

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

// SPDX-License-Identifier: GPL-3.0-or-later
// Look over a finished course for mistakes that compile fine but ride badly.
// Original courses must come out clean, see tests/report.mjs.
function heightsAt(c,field,x,z){
 const t=field.sample(x,z),d=view(c.files.clx.raw)
 if(t===-26000)return []
 return (t>-26000?[t]:[0,2].map(o=>d.getInt16(24+2*c.size+(-26000-t)*4+o,true))).map(q=>(q&~7)+24000)
}
// Limits are looser than the worst original course. Super Snocross 3 starts its riders
// 465 units under the snow and the game puts them on top.
function report(c){
 const field=collisionField(c),g=view(c.files.gam.raw),problems=[]
 const pt=k=>[0,2,4].map(o=>g.getInt16(k+o,true)),add=(text,at)=>problems.push({text,at})
 const near=([x,y,z])=>heightsAt(c,field,x,z).reduce((b,h)=>b===null||Math.abs(h-y)<Math.abs(b-y)?h:b,null)
 for(let i=0;i<4;i++){
   const p=pt(0x568+8*i),h=near(p)
   if(h===null)add('Rider '+(i+1)+' starts where there is no snow',p)
   else if(p[1]-h>600)add('Rider '+(i+1)+' starts under the snow',p)
   else if(h-p[1]>900)add('Rider '+(i+1)+' starts high above the snow',p)
 }
 const size=['psx','box','clx'].reduce((n,k)=>n+c.files[k].raw.length,0)
 const over=Math.max(size-ROOM,c.files.psx.raw.length-MESH)
 if(over>0)add('Too much snow for the console by about '+Math.ceil(over/340)*10+' faces. Holes open under the sleds, or the race never loads. Remove faces nobody sees',pt(0x568))
 const n=g.getUint32(4,true)
 for(let l=0;l<g.getUint32(0,true);l++){
   let hole=0,first
   for(let i=0;i<n;i++){
     const a=pt(0x590+512*l+8*i),b=pt(0x590+512*l+8*((i+1)%n)),steps=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[2]-a[2])/64))
     for(let s=0;s<steps;s++){
       const p=a.map((q,j)=>Math.round(q+(b[j]-q)*s/steps))
       if(near(p)!==null)hole=0
       else{if(!hole++)first=p;if(hole===HOLE)add('AI lane '+(l+1)+' crosses a gap in the snow',first)}
     }
   }
 }
 for(const b of recoveryBoxes(c.files.gam.raw)){
   const to=pt(0x590+512*b.lane+8*b.point)
   for(let i=0;i<n;i++){
     const p=pt(0x590+512*b.lane+8*i),away=Math.min((i-b.point+n)%n,(b.point-i+n)%n)
     if(away>AWAY&&p.every((q,j)=>q>=b.lo[j]&&q<=b.hi[j])){add('Riders who crash here are put back far away. A recovery box of the original course covers this spot',p);break}
   }
 }
 const flags=seq(g.getUint32(24,true),i=>g.getUint8(0x1fa0+20*i+18))
 if(!flags.includes(8))add('No finish trigger, so laps will not count',pt(0x568))
 if(!flags.includes(16))add('No trigger arms the finish, so laps will not count',pt(0x568))
 return problems
}
// Bytes of snow, cells and ground map. The largest original course, number 6, has
// 480580. On Glacial Grind holes appeared between 493000 and 502000, and loading failed near 545000.
const ROOM=490000
// The mesh file on its own. The largest original has 338840 bytes. On Pine Valley 352832 drew well,
// 372860 had holes and 378644 never loaded, although those totals were far below ROOM.
const MESH=350000
// Lane points between a crash and the place where its recovery box puts the rider.
const AWAY=6
// 64-unit steps. Glacial Grind has a gap of about 2000 units, the longest on the original disc.
const HOLE=40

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

// SPDX-License-Identifier: GPL-3.0-or-later
// Track patches: small files that turn someone's own original disc into a track.
//
// A build only changes the archive of its course. The patch lists the files of that archive and, for each
// one whose contents changed, how to put it together: pieces to copy from the original disc, and the new
// bytes in between. So the game's pictures and models are named, not included.
//
//   'SLEDPAT1', u32 header length, header as JSON, then Brotli: u32 recipe length, recipe, new bytes
//
// Patches come from strangers. Nothing here trusts a length, an offset or a name, and the finished
// archive must match the hash in the header.
const PATCH='SLEDPAT1',HASH=1<<20,LEAST=12
const digest=d=>require('node:crypto').createHash('sha256').update(d).digest('hex')
const packed=b=>b[0]===16&&b[1]===251
const contents=b=>packed(b)?unpack(b):b
// What copies may refer to: every track texture and model on the disc, in a fixed order.
function library(bin,id){
 const out=[]
 for(const i of [id,...slots.filter(i=>i!==id)])for(const f of entries(readCourse(bin,i).d)){
   const own=i===id&&!/^(load|rest|back)/i.test(f.name)
   if(own||/^world\d+\.psh$/i.test(f.name)||/^w\d\d(sig|sob|wwl|swl)\d+\.psx$/i.test(f.name))out.push(contents(f.bytes))
 }
 return out
}
const hashAt=(d,i)=>(Math.imul(d[i]|d[i+1]<<8|d[i+2]<<16|d[i+3]<<24,0x9e3779b1)^Math.imul(d[i+4]|d[i+5]<<8|d[i+6]<<16|d[i+7]<<24,0x85ebca6b))>>>12
function makeRecipe(files,refs){
 // The latest of equal pieces wins, so add the course's own files last.
 const book=new Int32Array(HASH).fill(-1),at=new Int32Array(HASH),put=r=>{const d=refs[r];for(let i=0;i+8<=d.length;i+=4){const h=hashAt(d,i);book[h]=r;at[h]=i}}
 for(let r=refs.length-1;r>=0;r--)put(r)
 const ops=[],fresh=[],num=n=>{while(n>127){ops.push(n&127|128);n=Math.floor(n/128)}ops.push(n)}
 for(const d of files){
   num(d.length)
   let done=0,i=0
   while(i+8<=d.length){
     const h=hashAt(d,i),r=book[h]
     if(r>=0){
       const s=refs[r];let a=i,b=at[h],n=0
       while(a>done&&b>0&&d[a-1]===s[b-1]){a--;b--}
       while(a+n<d.length&&b+n<s.length&&d[a+n]===s[b+n])n++
       if(n>=LEAST){
         num(a-done);fresh.push(d.subarray(done,a));num(n);num(r);num(b)
         done=i=a+n;continue
       }
     }
     i++
   }
   num(d.length-done);fresh.push(d.subarray(done))
   // Night files repeat much of the day files.
   refs.push(d);put(refs.length-1)
 }
 return {ops:Uint8Array.from(ops),fresh:Buffer.concat(fresh)}
}
function followRecipe(count,refs,ops,fresh){
 let p=0,q=0
 const num=()=>{let n=0,k=1;for(let i=0;i<5;i++){check(p<ops.length,DAMAGED);const c=ops[p++];n+=(c&127)*k;if(c<128)return n;k*=128}throw Error(DAMAGED)}
 const files=[]
 for(let f=0;f<count;f++){
   const size=num();check(size<500000,DAMAGED)
   const d=new Uint8Array(size);let k=0
   while(true){
     const n=num();check(k+n<=size&&q+n<=fresh.length,DAMAGED)
     d.set(fresh.subarray(q,q+n),k);k+=n;q+=n
     if(k===size)break
     const m=num(),r=num(),b=num();check(m>0&&r<refs.length&&b+m<=refs[r].length&&k+m<=size,DAMAGED)
     d.set(refs[r].subarray(b,b+m),k);k+=m
     if(k===size){check(num()===0,DAMAGED);break}
   }
   files.push(d);refs.push(d)
 }
 check(p===ops.length&&q===fresh.length,DAMAGED)
 return files
}
const DAMAGED='This track patch is damaged. Download it again.'
// A title becomes a filename, also on Windows.
const tidy=t=>{
 const name=String(t).replace(/[\x00-\x1f\x7f<>:"/\\|?*]/g,' ').replace(/(^|\s)\.+(?=\s|$)/g,' ').replace(/\s+/g,' ').slice(0,61).replace(/^[. ]+|[. ]+$/g,'')
 return !name?'Track':/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name)?'Track '+name:name
}
const boundaryOf=list=>list.findIndex(f=>/^LoadH/i.test(f.name))
const hashFiles=list=>digest(Buffer.concat(list.flatMap(f=>{const d=contents(f.bytes);return [Buffer.from(f.name+'\0'+d.length+'\0'),d]})))

function makePatch(original,bin,id,title){
 check(Buffer.compare(original,bin),'There is nothing to share yet. This course is unchanged.')
 const before=new Map(entries(readCourse(original,id).d).map(f=>[f.name,f])),all=entries(readCourse(bin,id).d),list=all.slice(0,boundaryOf(all))
 // For every file: 0 as on the disc, 1 the same but packed again, 2 changed and packed, 3 changed and not packed.
 const how=list.map(f=>{
   const b=before.get(f.name)
   if(b&&!Buffer.compare(b.bytes,f.bytes))return 0
   if(b&&packed(f.bytes)&&!Buffer.compare(contents(b.bytes),contents(f.bytes)))return 1
   return packed(f.bytes)?2:3
 })
 const recipe=makeRecipe(list.filter((_,i)=>how[i]>1).map(f=>contents(f.bytes)),library(original,id))
 const body=Buffer.alloc(4+recipe.ops.length+recipe.fresh.length)
 body.writeUInt32LE(recipe.ops.length);body.set(recipe.ops,4);body.set(recipe.fresh,4+recipe.ops.length)
 const zlib=require('node:zlib')
 const squeezed=zlib.brotliCompressSync(body,{params:{[zlib.constants.BROTLI_PARAM_QUALITY]:11,[zlib.constants.BROTLI_PARAM_LGWIN]:22}})
 const head=Buffer.from(JSON.stringify({title:tidy(title),course:id,disc:sha,hash:hashFiles(list),files:list.map((f,i)=>[f.name,how[i]])}))
 const size=Buffer.alloc(4);size.writeUInt32LE(head.length)
 const patch=Buffer.concat([Buffer.from(PATCH),size,head,squeezed])
 check(!Buffer.compare(applyPatch(original,patch).bin,bin),'The patch does not give the same track. Please report this.')
 return {patch,fresh:recipe.fresh.length}
}
function readPatch(patch){
 check(patch.length>12&&patch.subarray(0,8).toString('latin1')===PATCH,'This is not a SledForge track patch.')
 const n=patch.readUInt32LE(8);check(n<100000&&12+n<patch.length,DAMAGED)
 let head
 try{head=JSON.parse(patch.subarray(12,12+n).toString('utf8'))}catch{throw Error(DAMAGED)}
 check(head&&slots.includes(head.course)&&typeof head.title==='string'&&Array.isArray(head.files)&&head.files.length<400&&head.files.every(f=>Array.isArray(f)&&/^[\w.-]{1,24}$/.test(f[0])&&[0,1,2,3].includes(f[1])),DAMAGED)
 check(head.disc===sha,'This patch is for another version of the game.')
 return {head:{...head,title:tidy(head.title)},body:patch.subarray(12+n)}
}
function applyPatch(original,patch){
 const {head,body}=readPatch(patch),id=head.course
 let d
 try{d=require('node:zlib').brotliDecompressSync(body,{maxOutputLength:16<<20})}catch{throw Error(DAMAGED)}
 check(d.length>=4&&4+d.readUInt32LE(0)<=d.length,DAMAGED)
 const n=d.readUInt32LE(0),made=followRecipe(head.files.filter(f=>f[1]>1).length,library(original,id),d.subarray(4,4+n),d.subarray(4+n))
 const c=readCourse(original,id),list=entries(c.d),split=boundaryOf(list),before=new Map(list.slice(0,split).map(f=>[f.name,f]))
 const files=head.files.map(([name,how])=>{
   const b=before.get(name);check(how>1||b,DAMAGED)
   return {name,bytes:how===0?b.bytes:how===1?pack(contents(b.bytes)):how===2?pack(made.shift()):made.shift()}
 })
 check(new Set(files.map(f=>f.name)).size===files.length&&hashFiles(files)===head.hash,DAMAGED)
 layArchive(c.d,[...files,...list.slice(split)],files.length,list[split].a)
 const bin=original.slice()
 writeArchive(bin,c);readCourse(bin,id)
 return {bin:withMinimap(original,bin,id).bin,head}
}

// SPDX-License-Identifier: GPL-3.0-or-later
const fs=require('node:fs'),path=require('node:path')
const request=JSON.parse(fs.readFileSync(0,'utf8'))
const {id,source,layout,output}=request
const gridRows=id===12?37:53
const seq=(n,f)=>Array.from({length:n},(_,i)=>f(i))
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const wildKeys={0:['BR01','BR02','BR03'],2:['RBOD','RHED','RLEG'],3:['WBOD','WHED']}
const wildSource=Object.fromEntries(Object.entries(wildKeys).flatMap(([k,keys])=>keys.map(t=>[t,({0:'02',2:'06',3:'03'})[k]])))
function allocate(dst,r,suffix){
 const ice=new Set(),pine=new Set()
 for(const k of r.keys)if(!wildSource[k])(/^IG0[123]$|^SHAR$/.test(k)?ice:pine).add(k)
 for(const [id,keys] of [['01',pine],['05',ice]])if(keys.size)transplant(r.data('world'+id+suffix+'.psh'),dst,keys,true,9)
 for(const id of new Set(Object.values(wildSource))){
   const keys=new Set([...r.keys].filter(k=>wildSource[k]===id))
   if(keys.size)transplant(r.data('world'+id+suffix+'.psh'),dst,keys,true,9)
 }
}
function scene(c){
 const gam=c.files.gam.raw,g=view(gam),u=k=>g.getUint32(k,true)
 const pts=(k,n,stride=8)=>seq(n,i=>seq(3,j=>g.getInt16(k+i*stride+j*2,true)))
 const items=[],add=(key,label,points,fields={})=>items.push({key,label,points,...fields})
 const props=new Map(seq(u(32),i=>{
   const k=0x2648+28*i
   return [Buffer.from(gam.slice(k+4,k+28)).toString().split('\0')[0].toLowerCase(),k]
 }))
 for(let i=0;i<5;i++){
   const k=0x568+8*i
   add('start'+i,i===4?'Start reference':'Rider '+(i+1),pts(k,1),{k,yaw:g.getInt16(k+6,true)})
 }
 for(let i=0;i<u(0);i++){
   const k=0x590+i*512
   add('lane'+i,'AI lane '+(i+1),pts(k,u(4)),{k,loop:true,flags:seq(u(4),j=>g.getUint16(k+8*j+6,true)&15)})
 }
 for(let i=0;i<u(8);i++){
   const k=0x1590+116*i
   add('wild'+i,['Bear','Rabbit','Ram','Wolf','Penguin'][u(k)],pts(k+12,Math.min(13,u(k+4)+1)),{k:k+12})
 }
 for(let i=0;i<u(20);i++){
   const k=0x1bb8+20*i
   if(g.getInt16(k,true)!==9)add('link'+i,'GAM segment '+i,pts(k+4,2),{k:k+4})
 }
 for(let i=0;i<u(24);i++){
   const k=0x1fa0+20*i,flag=gam[k+18]
   add('zone'+i,({2:'Wipeout',8:'Finish',16:'Arm finish',32:'Reset'})[flag]||'Trigger '+i,pts(k,2,6),{k,flag})
 }
 const list=entries(c.d)
 function mesh(name,d,stride){
   const v=view(d),n=v.getUint32(0,true),m=v.getUint32(4,true)
   check(8+n*stride+m*28<=d.length,name)
   const points=seq(n,i=>seq(3,j=>v.getInt16(8+i*stride+j*2,true)))
   const uv=[],faces=seq(m,i=>{
     const k=8+n*stride+28*i
     uv.push([String.fromCharCode(d[k+18],d[k+19],d[k+22],d[k+23]),...[16,20,14].flatMap(j=>[d[k+j]/256,(255-d[k+j+1])/256])])
     return seq(3,j=>v.getUint32(k+j*4,true))
   })
   if(stride===12){
     const special=[],coords=[]
     for(let i=m-1;i>=0;i--)if(d[8+n*12+28*i+13]===2){
       special.push(...faces.splice(i,1));coords.push(...uv.splice(i,1))
     }
     if(special.length){
       const key='world'+id+'.nor',data=view(unpack(list.find(f=>f.name===key).bytes))
       add(key,'Water and banners',seq(data.byteLength/28,i=>seq(3,j=>data.getInt16(i*28+2*j,true))),{faces:special,uv:coords,nor:true})
     }
   }
   const ref=props.get(name.toLowerCase())
   add(name,ref?['Wall','Barrier','Snowman','Sign / prop'][u(ref)]+' · '+name:name,points,{faces,uv,ref})
 }
 if(request.prop){
   const filename=kinds[request.prop]?.[1]
   const file=list.find(f=>f.name===filename)
   check(file&&filename,'Unknown prop model')
   mesh(filename,unpack(file.bytes),8)
   const item=items.at(-1),images=decodeArt(atlas(c,id))
   return {item,images:Object.fromEntries(item.uv.map(([key])=>[key,images[key]]))}
 }
 mesh('Snowfield',c.files.psx.raw,12)
 for(const f of list)if(props.has(f.name.toLowerCase())||(!layout&&sceneryAsset(f.name)))mesh(f.name,unpack(f.bytes),8)
 const art=atlas(c,id),look=appearance(c),snow=items.find(t=>t.key==='Snowfield')
 snow.day=look.light;snow.night=look.dark;snow.surface=surfaceCodes(c,snow.points,snow.faces)
 snow.ground=groundFaces(c,snow.points,snow.faces)
 return {items,images:decodeArt(art),budget:Math.min(spareSlots(art).length,spareSlots(atlas(c,id,'4')).length)}
}
function decodeArt(art){
 const images={}
 for(const {name,w,h,p,pal} of sprites(art)){
   if(art[p]!==64||art[pal]!==35||!w||!h||images[name]?.w>=w)continue
   const pixels=Buffer.alloc(w*h*4),stride=Math.floor((pal-p-16)/h)
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){
     const a=art[p+16+y*stride+(x>>1)]>>(4*(x&1))&15,b=view(art).getUint16(pal+16+2*a,true)
     pixels.set([(b&31)*255/31,(b>>5&31)*255/31,(b>>10&31)*255/31,b?255:0],4*(y*w+x))
   }
   images[name]={w,h,data:pixels.toString('base64')}
 }
 return images
}
function runJob(coarse){
 let bin=new Uint8Array(fs.readFileSync(source))
 check(require('crypto').createHash('sha256').update(bin).digest('hex')===sha,'Select the original USA/Canada Track 01 BIN.')
 if(request.apply){
   const patch=fs.readFileSync(request.apply),{title,course}=readPatch(patch).head
   // Name the disc after the track, and never write over another one.
   let file,n=1
   do file=path.join(output,title+(n>1?' '+n:'')+'.bin');while(n++<1000&&(fs.existsSync(file)||fs.existsSync(file.slice(0,-4)+'.cue')))
   const {cue,music}=writeBuild(file,source,bin,applyPatch(bin,patch).bin,false)
   return process.stdout.write(JSON.stringify({path:cue,title,course,music}))
 }
 check(slots.includes(id))
 if(request.prop)return process.stdout.write(JSON.stringify(scene(readCourse(bin,id))))
 if(request.catalog)return process.stdout.write(JSON.stringify(decodeArt(atlas(readCourse(bin,id),id))))
 const donorBin=bin
 if(layout){
   const p={...fresh(),...layout,destination:id}
   // Loop tracks from before the movable start keep the template's fixed grid.
   if(!p.trim)check(same(p.nodes[0],start)&&p.nodes[1][1]>start[1]+500,'Keep the first point at the grid and leave heading north (+Y).')
   bin=compile(p,bin)
   checkTextureRecords(readCourse(bin,id),id)
 }
 let note=''
 if(request.mesh){
   const r=rebuild(bin,id,request.mesh,coarse)
   bin=r.bin
   note='Remodelled snow: '+r.changed+' ground points rebuilt'+(r.step>1?', colors simplified to fit the disc':'')
 }
 const c=readCourse(bin,id),s=scene(c)
 if(request.mesh)request.edits.Snowfield={points:s.items.find(t=>t.key==='Snowfield').points}
 if(!output)return process.stdout.write(JSON.stringify(s))
 const p={donorBin,id,newTrack:false,nodes:c.nodes,strokes:request.surfaces,assets:new Map(),objects:request.objects,swapSigns:request.swap}
 const list=entries(c.d),changes=[]
 p.nor=name=>{
   const key=(name==='psx'?'':'n')+'world'+id+'.nor'
   const f=list.find(f=>f.name===key)
   if(f?.bytes.length)return view(p.assets.get(key)||unpack(f.bytes))
 }
 const paint=request.paint
 if(paint){
   if(paint.tiles.length||paint.day.length||paint.night.length){
     const look=appearance(c)
     p.appearance=(name,d)=>look.apply(name,d,paint)
     p.reorder=paint.tiles.some(t=>t[1])
   }
   if(Object.keys(paint.images).length)p.images=paint.images
   if(paint.marks.length){
     p.paint=facePaint(request.edits.Snowfield.points,c.faces,paint.marks)
     p.corners={}
   }
 }
 for(const item of s.items){
   const e=request.edits[item.key]
   check(e&&e.points.length===item.points.length,'Restore original point count for '+item.label)
   // Blender may return 180 degrees as -2048 instead of 2048. Keep the disc value for equal headings.
   if(item.yaw!==undefined&&(e.yaw-item.yaw)%4096===0)e.yaw=item.yaw
   if(e.flags!==undefined){
     check(item.flags&&e.flags.length===item.points.length&&e.flags.every(f=>Number.isInteger(f)&&f>=0&&f<16),'Lane rules do not match the points of '+item.label)
     if(same(e.flags,item.flags))delete e.flags
   }
   if(same(e.points,item.points)&&e.yaw===item.yaw&&e.flag===item.flag&&e.flags===undefined)continue
   changes.push(item)
   if(item.key==='Snowfield'){
     e.points.forEach(([x,y,z],i)=>{
       const [a,b,d]=item.points[i]
       if(y!==b)(p.corners??={})[i]=b-y
       if(x!==a||z!==d)(p.moves??={})[i]=[x-a,z-d]
     })
   }else if(item.nor){
     const changes=new Map(item.points.map((pt,i)=>[pt.join(),e.points[i]]))
     for(const [name,stride] of [[item.key,28],['n'+item.key,32]]){
       const d=unpack(list.find(f=>f.name===name).bytes),v=view(d)
       for(let k=0;k<d.length;k+=stride){
         const pt=seq(3,j=>v.getInt16(k+j*2,true))
         const target=changes.get(pt.join())
         if(target)put(v,k,target)
       }
       p.assets.set(name,d)
     }
   }else if(item.faces){
     const d=unpack(list.find(f=>f.name===item.key).bytes)
     e.points.forEach((pt,i)=>put(view(d),8+i*8,pt))
     p.assets.set(item.key,d)
   }
 }
 function put(v,k,pt){
   pt.forEach((x,j)=>{check(Number.isInteger(x)&&x>=-32768&&x<=32767,'Coordinate out of range');v.setInt16(k+2*j,x,true)})
 }
 if(request.paths.length)p.wild=r=>{
   const keys=r?.keys||new Set()
   for(const [type] of request.paths)for(const k of wildKeys[type])keys.add(k)
   return {keys,extras:r?.extras||[],data:name=>unpack(entries(readCourse(donorBin,Number(name.slice(5,7))).d).find(f=>f.name===name).bytes)}
 }
 p.patch=raw=>{
   const g=view(raw.gam)
   for(const {key,k,loop,faces,points:was} of changes){
     if(faces)continue
     const {points,yaw,flag,flags}=request.edits[key]
     if(flag!==undefined)g.setUint8(k+18,flag)
     if(yaw!==undefined)g.setInt16(k+6,yaw,true)
     points.forEach((pt,i)=>{
       const off=k+i*(flag===undefined?8:6)
       put(g,off,pt)
       if(loop){
         const j=(i+1)%points.length,[x,,z]=points[j],low=flags?flags[i]:g.getUint16(off+6,true)&15
         check(x!==pt[0]||z!==pt[2],'Overlapping AI waypoints')
         // Where neither end moved, only the rules changed: keep the heading from the disc.
         const heading=same(pt,was[i])&&same(points[j],was[j])?g.getUint16(off+6,true)>>4:Math.round(Math.atan2(x-pt[0],z-pt[2])*2048/Math.PI)
         g.setInt16(off+6,(heading<<4)|low,true)
       }
     })
   }
   for(const [type,points] of request.paths){
     const n=g.getUint32(8,true),k=0x1590+116*n
     check(n<6,'Animal paths full')
     raw.gam.fill(0,k,k+116)
     g.setUint32(8,n+1,true);g.setUint32(k,type,true);g.setUint32(k+4,points.length-1,true)
     points.forEach((pt,i)=>put(g,k+12+i*8,pt))
   }
   for(const zone of request.zones){
     const n=g.getUint32(24,true),k=0x1fa0+n*20
     check(k+20<=0x2648,'Trigger table full')
     put(g,k,[...zone.flat(),0,0,4096,2]);g.setUint32(24,n+1,true)
   }
 }
 if(p.strokes.length)p.corners??={}
 if(p.images||p.appearance||p.paint||p.wild||p.strokes.length||changes.length||p.objects.length||request.zones.length)bin=compile(p,bin)
 // The ground map has one sample every 128 units, so grip on a small face may fall between them.
 // Grip comes along with textures, so that must not stop an export. Asked about grip itself, say so.
 if(p.paint?.missed){
   check(!request.preview,'No collision samples under selection. Select a wider patch of trail.')
   note+=(note?'. ':'')+'The painted grip changes nothing: the patch is too small. Select a wider patch of trail'
 }
 const after=readCourse(bin,id)
 checkTextureRecords(after,id)
 if(p.images)for(const suffix of ['','4']){
   const keys=sprites(atlas(after,id,suffix)).map(t=>t.name)
   for(const key of Object.keys(p.images))check(keys.includes(key),'Texture missing '+key)
 }
 if(request.preview)return process.stdout.write(JSON.stringify(request.mesh?surfaceCodes(after,request.mesh.points,request.mesh.faces):surfaceCodes(after,request.edits.Snowfield.points,c.faces)))
 for(const [name,data] of p.assets){
   const saved=unpack(entries(after.d).find(f=>f.name===name).bytes)
   check(Buffer.compare(data,saved)===0,'Asset mismatch '+name)
 }
 if(request.check)return process.stdout.write(JSON.stringify({problems:report(after),note}))
 // The race screen's map follows the new lanes, here and in a shared patch alike.
 const map=withMinimap(donorBin,bin,id)
 bin=map.bin
 if(map.full||map.big)note+=(note?'. ':'')+'The minimap in the corner of the race screen still shows the old course: '+(map.full?'there was no room left on the disc for a new minimap':'this route is too long for the game\'s minimap, even drawn small')
 if(request.share){
   check(!fs.existsSync(request.share)||fs.readFileSync(request.share).subarray(0,8).toString('latin1')===PATCH,'Choose another name. '+path.basename(request.share)+' already exists and is not a track patch.')
   const {patch,fresh}=makePatch(donorBin,bin,id,request.title)
   fs.writeFileSync(request.share,patch)
   return process.stdout.write(JSON.stringify({path:request.share,size:patch.length,fresh,problems:report(after),note}))
 }
 const {cue:sheet,music}=writeBuild(output,source,donorBin,bin,request.replace)
 if(!music)note+=(note?'. ':'')+'No music: the original CUE is not beside your Track 01 BIN'
 console.log(request.report?JSON.stringify({path:sheet,problems:report(after),note}):sheet)
}
const MARK='REM Made by SledForge'
// A build shares its unchanged data with the source where the file system can clone files,
// as on APFS, so it takes a few megabytes instead of 280. Elsewhere this is a normal copy.
function writeBuild(output,source,original,bin,replace){
 const cue=output.slice(0,-4)+'.cue',sheet=findSheet(source)
 check(path.resolve(output)!==path.resolve(source),'Choose a new BIN filename. The original disc is never changed.')
 // Only builds that carry our mark may be replaced.
 const ours=replace&&fs.existsSync(cue)&&fs.readFileSync(cue,'utf8').startsWith(MARK)
 if(!ours)for(const f of [output,cue])check(!fs.existsSync(f),'Choose an unused filename. '+path.basename(f)+' already exists.')
 let text='FILE "'+path.basename(output)+'" BINARY\n  TRACK 01 MODE2/2352\n    INDEX 01 00:00:00\n'
 if(sheet)text=sheet.replace(/^FILE "([^"]+)" /gm,(_,f)=>'FILE "'+(f.toLowerCase()===path.basename(source).toLowerCase()?path.basename(output):path.relative(path.dirname(output),path.join(path.dirname(source),f)))+'" ')
 const temp=output+'.part'
 try{
   // Node cannot clone files on macOS (ENOSYS in version 26), but cp can.
   if(process.platform!=='darwin'||require('node:child_process').spawnSync('/bin/cp',['-c',source,temp]).status)fs.copyFileSync(source,temp,fs.constants.COPYFILE_FICLONE)
   fs.chmodSync(temp,0o644)
   const file=fs.openSync(temp,'r+')
   try{
     for(let i=0;i<bin.length;i+=2352){
       const a=bin.subarray(i,i+2352)
       if(Buffer.compare(a,original.subarray(i,i+2352)))fs.writeSync(file,a,0,a.length,i)
     }
   }finally{fs.closeSync(file)}
   check(Buffer.compare(fs.readFileSync(temp),bin)===0,'The written file does not match. Check the free disk space.')
   fs.renameSync(temp,output)
   fs.writeFileSync(cue,MARK+'\n'+text)
 }finally{fs.rmSync(temp,{force:true})}
 return {cue,music:!!sheet}
}
// The original CUE names the music tracks. Dumps differ in how they name it, so look inside.
function findSheet(source){
 const dir=path.dirname(source),name='"'+path.basename(source).toLowerCase()+'"'
 for(const f of fs.readdirSync(dir).filter(f=>/^[^.].*\.cue$/i.test(f)).sort()){
   const text=fs.readFileSync(path.join(dir,f),'utf8')
   if(!text.startsWith(MARK)&&text.toLowerCase().includes(name))return text
 }
}
// Props and pictures are packed after the snow. When they no longer fit, simpler snow colors may
// still make room, so start over with those. Nothing is written before everything fits.
function main(coarse=1){
 try{runJob(coarse)}
 catch(e){
   if(!request.mesh||coarse===8||!/exceeds the disc slot/.test(e.message))throw e
   main(coarse===1?4:8)
 }
}
try{main()}catch(e){console.error(e.stack);process.exitCode=1}
