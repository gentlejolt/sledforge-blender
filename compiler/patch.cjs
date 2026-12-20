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
