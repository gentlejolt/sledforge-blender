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
