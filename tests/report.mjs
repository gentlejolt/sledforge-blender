// SPDX-License-Identifier: GPL-3.0-or-later
// Rebuild every original course from its own snow mesh. The ground must not move,
// and the track report must not complain about any original course.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {Terrain} from './storm-js/terrain.js'
import {Disc} from './storm-js/disc.js'
const file=new URL('../sledforge/engine.cjs',import.meta.url),engine={}
const code=fs.readFileSync(file,'utf8').replace(/^try\{main\(\)\}.*$/m,'').replace(/^const request=.*$/m,'const request={}').replace('const {id,source,layout,output}=request','let id,source,layout,output')
new Function('require','out',code+'\nObject.assign(out,{readCourse,rebuild,report,view,scene:(c,i)=>{id=i;return scene(c)}})')(createRequire(import.meta.url),engine)
const {readCourse,rebuild,report,view,scene}=engine
const source=process.env.STORM_BIN,bin=new Uint8Array(fs.readFileSync(source))
const program=await (await new Disc(await fs.openAsBlob(source)).open()).program()
for(let id=1;id<=14;id++){
 const c=readCourse(bin,id),snow=scene(c,id).items.find(i=>i.key==='Snowfield')
 assert.deepEqual(report(c),[],'Report on original course '+id)
 const mesh={points:snow.points,faces:snow.faces,source:snow.faces.map((_,i)=>i),keys:snow.uv.map(u=>u[0]),uv:snow.uv.map(u=>u.slice(1).map(a=>Math.round(a*256))),day:snow.day,night:snow.night,ground:snow.ground,grip:snow.surface.map(a=>Math.max(0,a))}
 const after=readCourse(rebuild(bin,id,mesh).bin,id)
 const a=new Terrain(c.files.clx.raw,program),b=new Terrain(after.files.clx.raw,program)
 let samples=0
 for(let x=a.originX+256;x<a.originX+(a.width-3)*128;x+=96)for(let z=a.originZ+256;z<a.originZ+(a.height-3)*128;z+=96)for(const y of [-3000,9000]){
   assert.deepEqual(b.sample(x,y,z),a.sample(x,y,z),`Course ${id} at ${x}, ${y}, ${z}`);samples++
 }
 console.log('Course',id,'clean report,',samples,'ground samples unchanged after a rebuild')
}
