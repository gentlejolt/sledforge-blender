// SPDX-License-Identifier: GPL-3.0-or-later
// Rebuild every original course from its own snow mesh. The ground must not move,
// and the track report must not complain about any original course.
// Lanes with more points must still put crashed riders back at the same places, and a new road nowhere old.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {Terrain} from './storm-js/terrain.js'
import {Disc} from './storm-js/disc.js'
const file=new URL('../sledforge/engine.cjs',import.meta.url),engine={}
const code=fs.readFileSync(file,'utf8').replace(/^try\{main\(\)\}.*$/m,'').replace(/^const request=.*$/m,'const request={}').replace('const {id,source,layout,output}=request','let id,source,layout,output')
new Function('require','out',code+'\nObject.assign(out,{readCourse,rebuild,report,recoveryBoxes,textureRecords,withMinimap,courseMap,readMapRecord,sprites,view,scene:(c,i)=>{id=i;return scene(c)}})')(createRequire(import.meta.url),engine)
const {readCourse,rebuild,report,recoveryBoxes,textureRecords,withMinimap,courseMap,readMapRecord,sprites,view,scene}=engine
// Texture records the game itself counted after loading (ENGINE-NOTES "Texture records").
const RECORDS={1:594,5:1223,8:1283,9:876}
const source=process.env.STORM_BIN,bin=new Uint8Array(fs.readFileSync(source))
const program=await (await new Disc(await fs.openAsBlob(source)).open()).program()
for(let id=1;id<=14;id++){
 const c=readCourse(bin,id),snow=scene(c,id).items.find(i=>i.key==='Snowfield')
 assert.deepEqual(report(c),[],'Report on original course '+id)
 const records=textureRecords(c,id)
 assert.ok(records<=1500&&(!RECORDS[id]||records===RECORDS[id]),'Texture records on course '+id+': '+records)
 const mesh={points:snow.points,faces:snow.faces,source:snow.faces.map((_,i)=>i),keys:snow.uv.map(u=>u[0]),uv:snow.uv.map(u=>u.slice(1).map(a=>Math.round(a*256))),day:snow.day,night:snow.night,ground:snow.ground,grip:snow.surface.map(a=>Math.max(0,a))}
 const after=readCourse(rebuild(bin,id,mesh).bin,id)
 const a=new Terrain(c.files.clx.raw,program),b=new Terrain(after.files.clx.raw,program)
 let samples=0
 for(let x=a.originX+256;x<a.originX+(a.width-3)*128;x+=96)for(let z=a.originZ+256;z<a.originZ+(a.height-3)*128;z+=96)for(const y of [-3000,9000]){
   assert.deepEqual(b.sample(x,y,z),a.sample(x,y,z),`Course ${id} at ${x}, ${y}, ${z}`);samples++
 }
 console.log('Course',id,'clean report,',samples,'ground samples unchanged after a rebuild')
 // The race screen's map: kept when the lanes are, and drawn again from them like the original.
 assert.equal(withMinimap(bin,bin,id).bin,bin)
 const was=readMapRecord(bin,id),{record,file}=courseMap(c,was,'1'),tiles=sprites(file),used=new Set()
 assert.deepEqual([record[5],Math.sign(record[3]),Math.sign(record[4]),record[6]],[was[5],Math.sign(was[3]),Math.sign(was[4]),was[6]],'Map turn on course '+id)
 for(const j of [3,4])assert.ok(Math.abs(record[j]/was[j]-1)<.25,`Map scale on course ${id}: ${record} against ${was}`)
 assert.ok(tiles.length<=45&&tiles.every(t=>/^1[0-9A-Z](NM|MK|PS)$/.test(t.name)),'Map pieces on course '+id)
 for(const t of tiles){
   const m=view(file),vx=m.getUint16(t.p+8,true),vy=m.getUint16(t.p+10,true)
   assert.ok(t.w%4===0&&vx>=704&&vx+t.w/4<=767&&vy>=192&&vy+t.h<=255,`Map piece ${t.name} outside its video memory on course ${id}`)
   for(let x=vx;x<vx+t.w/4;x++)for(let y=vy;y<=vy+t.h;y++){assert.ok(!used.has(x*256+y),`Map pieces overlap on course ${id}`);used.add(x*256+y)}
 }
 const boxes=recoveryBoxes(c.files.gam.raw)
 assert.equal(boxes.length,{4:1,5:4,6:5,8:1}[id]??0)
 if(!boxes.length)continue
 const home=(q,i)=>{const b=recoveryBoxes(q.files.gam.raw)[i];return scene(q,id).items.find(a=>a.key==='lane'+b.lane).points[b.point]}
 const lanes=[0,1,2,3].map(i=>scene(c,id).items.find(a=>a.key==='lane'+i).points).map(l=>l.filter((_,i)=>i%3!==1||boxes.some(b=>b.point===i)))
 const cut=readCourse(rebuild(bin,id,{...mesh,lanes}).bin,id)
 boxes.forEach((b,i)=>assert.deepEqual(home(cut,i),home(c,i),`Course ${id}, recovery box ${i}`))
 assert.equal(recoveryBoxes(readCourse(rebuild(bin,id,{...mesh,road:true}).bin,id).files.gam.raw).length,0)
 console.log('Course',id,'keeps its',boxes.length,'recovery places when the lanes get new points')
}
