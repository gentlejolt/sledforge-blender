import {ascii} from './disc.js'
import {Terrain} from './terrain.js'
export const names=['Demo','Pine Valley','Kodiak Canyon','Hard Pack','Eagle Ridge','Glacial Grind','Goat’s Bluff','Perilous Pass','Lost Peak',...Array.from({length:6},(_,i)=>'Super Snocross '+(i+1))]
const view=b=>new DataView(b.buffer,b.byteOffset,b.byteLength)
export function textures(bytes,map=new Map()){
 const v=view(bytes)
 if(ascii(bytes,0,4)!=='SHPP')throw Error('Unknown texture archive')
 for(let i=0;i<v.getUint32(8,true);i++){
  const key=ascii(bytes,16+i*8,4),p=v.getUint32(20+i*8,true)
  const w=v.getUint16(p+4,true),h=v.getUint16(p+6,true),pal=p+(v.getUint32(p,true)>>>8)
  if(bytes[p]!==64||bytes[pal]!==35||!w||!h||map.get(key)?.w>=w)continue
  const stride=Math.floor((pal-p-16)/h),pixels=new Uint8ClampedArray(w*h*4)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const id=(bytes[p+16+y*stride+(x>>1)]>>(4*(x&1)))&15
   const color=v.getUint16(pal+16+id*2,true),j=(x+w*y)*4
   pixels[j]=(color&31)*255/31
   pixels[j+1]=((color>>5)&31)*255/31
   pixels[j+2]=((color>>10)&31)*255/31
   pixels[j+3]=color?255:0
  }
  map.set(key,{w,h,pixels})
 }
 return map
}
export function mesh(bytes,stride=8){
 const d=view(bytes),n=d.getUint32(0,true),m=d.getUint32(4,true)
 if(8+stride*n+28*m>bytes.length)throw Error('Invalid mesh extent')
 const vertices=Array.from({length:n},(_,i)=>{
   const k=8+i*stride
   return [d.getInt16(k,true),d.getInt16(k+2,true),d.getInt16(k+4,true),...(stride===12?bytes.subarray(k+8,k+11):[255,255,255])]
 })
 const faces=Array.from({length:m},(_,i)=>{
   const k=8+stride*n+i*28
   const key=ascii(bytes,k+18,2)+ascii(bytes,k+22,2)
   const ids=[0,4,8].map(o=>d.getUint32(k+o,true))
   if(ids.some(index=>index>=n))throw Error('Invalid vertex reference')
   const uv=[16,20,14].map(o=>[bytes[k+o],255-bytes[k+o+1]])
   return {ids,key,uv}
 })
 return {vertices,faces}
}
// Type 2 world faces index a separate array of lit vertices.
// Night adds another four-byte color field to each 28-byte record.
// The indices also fit in the regular array, so bounds checks alone
// cannot distinguish them. Keep collision (CLX) entirely separate.
export function worldMesh(bytes,normals,night=false){
 const world=mesh(bytes,12)
 const start=8+12*world.vertices.length,base=world.vertices.length
 const d=view(normals),stride=night?32:28
 if(normals.length%stride)throw Error("Invalid NOR record size")
 for(let k=0;k<normals.length;k+=stride){
  world.vertices.push([d.getInt16(k,true),d.getInt16(k+2,true),d.getInt16(k+4,true),...normals.subarray(k+8,k+11)])
 }
 world.faces.forEach((face,i)=>{
  if(bytes[start+28*i+13]!==2)return
  face.ids=face.ids.map(index=>base+index)
  if(face.ids.some(index=>index>=world.vertices.length))throw Error('Invalid NOR vertex reference')
  face.water=/^(WL1[1-4]|WL_[A-D]|WR0[1-3])$/.test(face.key)
 })
 return world
}

// Shared UV edges place WL11 beside WL12 and above WL13. Stitch their
// original texels so a moving sample crosses tile and repeat boundaries.
export function waterSheet({world,art}){
 const face=world.faces.find(f=>f.water)
 if(!face)return null
 const river=face.key.startsWith('WR')
 const keys=river?['WR01','WR02','WR03']:face.key.startsWith('WL_')?
  ['WL_A','WL_B','WL_C','WL_D']:['WL11','WL12','WL13','WL14']
 const cols=river?3:2,rows=river?1:2
 const {w,h}=art.get(keys[0]),width=w*cols,height=h*rows
 const pixels=new Uint8Array(width*height*4),tiles=new Map()
 keys.forEach((key,i)=>{
  const x=i%cols,y=Math.floor(i/cols),tile=art.get(key)
  tiles.set(key,[x,y])
  for(let j=0;j<h;j++)pixels.set(tile.pixels.subarray(j*w*4,(j+1)*w*4),4*((y*h+j)*width+x*w))
 })
 return {width,height,pixels,tiles,cols,rows,river}
}
export function stats(archive,name){
 const text=new TextDecoder().decode(archive.get(name+'.txt')).replace(/\/\*[\s\S]*?\*\//g,'')
 const values=text.match(/-?\d+/g).map(Number)
 return Array.from({length:Math.floor(values.length/7)},(_,i)=>values.slice(i*7,i*7+7))
}
// SLUS 3f2bc registers GAM trigger boxes. 5a024 uses inclusive bounds
// on the integer rider position, independent of the visible triangles.
export function triggers(gam){
 const count=gam.getUint32(0x18,true)
 if(0x1fa0+count*20>Math.min(0x2648,gam.byteLength))throw Error('Invalid GAM trigger extent')
 return Array.from({length:count},(_,i)=>{
  const k=0x1fa0+i*20
  const [x,y,z,u,v,w]=Array.from({length:6},(_,j)=>gam.getInt16(k+j*2,true))
  return {x,y,z,u,v,w,flags:gam.getUint8(k+18)}
 })
}
export function inside(box,x,y,z){
 return x>=box.x&&x<=box.u&&y>=box.y&&y<=box.v&&z>=box.z&&z<=box.w
}
export function forcedFall(course,x,y,z){
 return course.hazards.some(box=>inside(box,Math.floor(x),Math.floor(y)+16,Math.floor(z)))
}
export async function loadCourse(disc,program,id,night=false,disco=false){
 const archive=await disc.course(id),num=String(id).padStart(2,'0')
 const terrain=new Terrain(archive.get('world'+id+'.clx'),program)
 const gam=view(archive.get('world'+id+'.gam'))
 const zones=triggers(gam),hazards=zones.filter(box=>box.flags&2),gates=zones.filter(box=>box.flags&56)
 const read=k=>[0,2,4,6].map(o=>gam.getInt16(k+o,true))
 const grid=Array.from({length:4},(_,i)=>read(0x568+i*8))
 const lines=Array.from({length:gam.getUint32(0,true)},(_,i)=>Array.from({length:gam.getUint32(4,true)},(_,j)=>read(0x590+512*i+8*j)))
 const art=textures(archive.get('world'+num+'.psh'))
 const stem=(night?'n':'')+'world'+id
 const world=worldMesh(archive.get(stem+'.psx'),archive.get(stem+'.nor'),night)
 if(disco){
  const day=worldMesh(archive.get('world'+id+'.psx'),archive.get('world'+id+'.nor'))
  // Some courses reorder vertices at night. Match by position there.
  let lookup
  for(const [i,v] of world.vertices.entries()){
   let d=day.vertices[i]
   if(!d||d[0]!==v[0]||d[1]!==v[1]||d[2]!==v[2]){
    lookup??=new Map(day.vertices.map(p=>[p.slice(0,3).join(),p]))
    d=lookup.get(v.slice(0,3).join())
   }
   for(let j=3;j<6;j++)v[j]=(v[j]+(d?.[j]??255))/2
  }
 }
 // SLUS 797d0 loads exactly the GAM placements. The archive also
 // contains unused variants, often right on top of a placed model.
 const objects=Array.from({length:gam.getUint32(32,true)},(_,i)=>{
  const k=0x2648+28*i,type=gam.getUint16(k,true)
  const key=ascii(new Uint8Array(gam.buffer,gam.byteOffset+k+4,24),0,24).split('\0')[0].toLowerCase()
  return {key,type,...mesh(archive.get(key))}
 })
 const sky=mesh(archive.get((night?'backng':'backg')+id+'.psx'))
 textures(archive.get((night?'backn':'back')+num+'.psh'),art)
 return {id,night,disco,archive,terrain,zones,hazards,gates,grid,lines,world,sky,art,objects,ratings:stats(archive,'ratings'),modifiers:stats(archive,'terrain'),upgrades:stats(archive,'upgrades')}
}
