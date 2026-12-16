// Independent readback through Storm JS, separate from the writer.
import {openAsBlob} from 'node:fs'
import assert from 'node:assert/strict'
import {Disc} from './storm-js/disc.js'
import {loadCourse} from './storm-js/course.js'
import {actors} from './storm-js/events.js'
const [, , source, out, slot] = process.argv
const open=async path=>new Disc(await openAsBlob(path)).open()
const disc=await open(out),stock=await open(source),exe=await disc.program()
for (const night of [false,true]){
 const c=await loadCourse(disc,exe,+slot,night)
 const {animals,props}=actors(c)
 assert.equal(c.lines.length,4)
 assert.equal(c.grid.length,4)
 if(slot==='1'){
   assert.equal(c.hazards.length,1)
   assert.deepEqual(c.world.vertices[0].slice(3,6),night?[0,0,255]:[255,0,0])
   assert.equal(c.terrain.sample(-4900,-312,2200).material,5)
   const custom=c.world.faces.filter(f=>/^Q...$/.test(f.key))
   assert.equal(custom.length,2)
   const red=custom.find(f=>f.uv[0][0]===64 && f.uv[0][1]===128)
   assert.ok(red)
   assert.deepEqual([...c.art.get(red.key).pixels.slice(0,4)],[255,0,0,255])
   assert.deepEqual(animals.map(a=>a.name).sort(),['bear','bunny'])
   assert.equal(props[0].label,'Snowman')
   for(const key of ['BR01','BR02','BR03','RABB','SMN1'])assert(c.art.has(key),key)
 }else{
   const b=await loadCourse(stock,exe,5,night)
   assert.equal(c.lines[0][1][0],b.lines[0][1][0]+12)
   assert.equal(c.zones[0].z,b.zones[0].z+20)
   assert.equal(animals[0].path[0][0],actors(b).animals[0].path[0][0]+20)
   assert.equal(c.world.vertices.at(-1)[1],b.world.vertices.at(-1)[1]-8)
 }
}
console.log('Storm JS readback passed, day and night',slot)
