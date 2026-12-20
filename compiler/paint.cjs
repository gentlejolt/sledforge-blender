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
 },check(){check(hits,'No collision samples under selection. Select a wider patch of trail.')}}
}
