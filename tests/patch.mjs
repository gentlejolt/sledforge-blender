// SPDX-License-Identifier: GPL-3.0-or-later
// Track patches hold up against damage and tricks, and leave the game's own art out.
//   node tests/patch.mjs "Track.sledpatch" ...
import fs from 'node:fs'
import zlib from 'node:zlib'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {createHash} from 'node:crypto'
const engine={},code=fs.readFileSync(new URL('../sledforge/engine.cjs',import.meta.url),'utf8').replace(/^try\{main\(\)\}.*$/m,'').replace(/^const request=.*$/m,'const request={}').replace('const {id,source,layout,output}=request','let id,source,layout,output')
new Function('require','out',code+'\nObject.assign(out,{applyPatch,readPatch,makePatch,makeRecipe,followRecipe,library,entries,readCourse,contents,tidy})')(createRequire(import.meta.url),engine)
const {applyPatch,readPatch,makePatch,makeRecipe,followRecipe,library,entries,readCourse,contents,tidy}=engine
const bin=new Uint8Array(fs.readFileSync(process.env.STORM_BIN))
let seed=7;const random=n=>(seed=(seed*1103515245+12345)&0x7fffffff)%n
const plain=/^(This is not a SledForge track patch|This track patch is damaged|This patch is for another)/
const refused=(p,why)=>assert.throws(()=>applyPatch(bin,p),e=>plain.test(e.message)||assert.fail(why+': '+e.stack))

// Patches people already shared refer to this list by number. If it ever changes, old patches break:
// keep reading SLEDPAT1 as it is and give the new format another name.
const shelf=createHash('sha256');for(const id of [1,12])for(const d of library(bin,id))shelf.update(d)
assert.equal(shelf.digest('hex').slice(0,16),'08d8743382821418')

// The recipe alone, on data with and without repeats.
for(let round=0;round<40;round++){
 const noise=n=>Uint8Array.from({length:n},()=>random(256)),a=noise(4000),b=noise(random(50))
 const files=[a.slice(random(2000)),new Uint8Array(0),b,Uint8Array.from([...b,...a.slice(100,100+random(900)),...b]),a]
 const r=makeRecipe(files,[a.slice()]),back=followRecipe(files.length,[a.slice()],r.ops,r.fresh)
 files.forEach((f,i)=>assert.equal(Buffer.compare(f,back[i]),0))
}
assert.equal(tidy('../../a\0b:c.'),'a b c');assert.equal(tidy('...'),'Track');assert.equal(tidy('Wake 2.1'),'Wake 2.1');assert.equal(tidy('nul'),'Track nul')
assert.throws(()=>makePatch(bin,bin,1,'x'),/nothing to share/)

for(const file of process.argv.slice(2)){
 const patch=fs.readFileSync(file),{bin:made,head}=applyPatch(bin,patch)
 // Pictures: new bytes may only be those the maker drew or imported.
 const names=head.files.filter(f=>f[1]>1).map(f=>f[0]),now=new Map(entries(readCourse(made,head.course).d).map(f=>[f.name,contents(f.bytes)]))
 const total=names.reduce((n,f)=>n+now.get(f).length,0),count=list=>makeRecipe(list.map(f=>now.get(f)),library(bin,head.course)).fresh.length
 const art=names.filter(f=>/\.psh$/i.test(f)),props=names.filter(f=>/^(w\d\d|sfobj).*\.psx$/i.test(f))
 console.log(head.title,'|',patch.length,'bytes |',names.length,'changed files,',total,'bytes, of which new:',count(names),'| in pictures',count(art),'| in objects',count(props))
 // Damage anywhere is noticed, and never breaks anything but the patch.
 for(const n of [0,5,11,12,13,200,patch.length>>1,patch.length-1])refused(patch.subarray(0,n),'cut at '+n)
 for(let i=0;i<60;i++){
   const p=Buffer.from(patch),at=random(p.length);p[at]^=1+random(255)
   try{const r=applyPatch(bin,p);assert.equal(Buffer.compare(r.bin,made),0,'changed at '+at)}
   catch(e){assert.match(e.message,plain,e.stack)}
 }
 // Tricks: names that lead elsewhere, other courses, a huge body, and wild recipes.
 const n=patch.readUInt32LE(8),body=patch.subarray(12+n),good=JSON.parse(patch.subarray(12,12+n))
 const forge=(h,b=body)=>{const j=Buffer.from(typeof h==='string'?h:JSON.stringify(h)),s=Buffer.alloc(4);s.writeUInt32LE(j.length);return Buffer.concat([patch.subarray(0,8),s,j,b])}
 assert.equal(readPatch(forge({...good,title:'../../../x\\y'})).head.title,'x y')
 for(const [why,h] of Object.entries({'null':'null','list':'[]','course':{...good,course:99},'text course':{...good,course:'1'},'title':{...good,title:5},'files':{...good,files:{}},'name':{...good,files:[['../x',2],...good.files]},'missing':{...good,files:[['nothere.psx',0],...good.files]},'twice':{...good,files:[...good.files,good.files[0]]},'hash':{...good,hash:'0'},'disc':{...good,disc:'other'},'other course':{...good,course:good.course%14+1}}))refused(forge(h),why)
 refused(forge(good,zlib.brotliCompressSync(Buffer.alloc(40<<20))),'huge')
 const open=zlib.brotliDecompressSync(body)
 for(let i=0;i<60;i++){const b=Buffer.from(open);b[random(Math.min(b.length,4+b.readUInt32LE(0)))]^=1+random(255);try{const r=applyPatch(bin,forge(good,zlib.brotliCompressSync(b,{params:{[zlib.constants.BROTLI_PARAM_QUALITY]:1}})));assert.equal(Buffer.compare(r.bin,made),0)}catch(e){assert.match(e.message,plain,e.stack)}}
}
console.log('Patch tests passed')
