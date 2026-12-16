import {animations,applyClip,tricks,trickBook} from './animation.js'
import {mesh} from './course.js'

export function actors(course){
 const b=course.archive.get('world'+course.id+'.gam'),d=new DataView(b.buffer,b.byteOffset,b.length)
 const u=k=>d.getUint32(k,true)
 const props=course.objects.map(obj=>{
  const bounds=[0,1,2].map(j=>{
   const coords=obj.vertices.map(v=>v[j])
   return [Math.min(...coords),Math.max(...coords)]
  })
  const {type}=obj
  const material=obj.faces[0].key
  const label=type===2?'Snowman':type<2?'Barrier':({
   IG01:'Igloo',LRAL:'Rail',TBK1:'Tree',FN02:'Fence',SHAR:'Ice'
  })[material]??'Sign'
  return {obj,bounds,type,label}
 })
 const animals=[]
 for(let i=0;i<u(8);i++){
  const k=0x1590+116*i,name=['bear','bunny','ram','wolf','pengy'][u(k)]
  const path=Array.from({length:Math.min(13,u(k+4)+1)},(_,j)=>[0,2,4].map(h=>d.getInt16(k+12+8*j+h,true)))
  const clips=animations(course.archive.get('l2'+(name==='bear'?'bearan':name)+'.ans'))
  const shape=mesh(course.archive.get('l2'+name+'.psx'))
  const animal={...shape,scale:name==='bear'?.22:.16,clips,name,path,progress:0,dir:1,yaw:0}
  moveAnimal(animal,course,0,[])
  animals.push(animal)
 }
 return {props,animals}
}

function moveAnimal(a,course,t,riders){
 const {name,path,clips}=a
 const close=riders.some(r=>Math.hypot(r.body.origin[0]/64-a.x,r.body.origin[2]/64-a.z)<2800)
 if(a.hit){
  const clip=clips.get('bunny_hit')
  if(t-a.hit>=clip.length)a.hidden=true
  else applyClip(a,clip,t-a.hit)
  return
 }
 const last=path.length-1
 let action='idle'
 if(name==='wolf')action=close?'howl':'idle'
 else if(name==='ram'){action=close?'charge1':'idle'}
 else if(name==='bear')action=close?(t%135<45?'roar':'run'):'walk'
 else if(close||a.progress>0&&a.progress<last)action='run'
 const speed=action==='run'?29:action==='walk'?10:action==='charge1'?23:0
 if(speed&&last){
  const i=Math.min(last-1,Math.floor(a.progress)),p=path[i],q=path[i+1]
  a.progress+=a.dir*speed/Math.max(1,Math.hypot(q[0]-p[0],q[2]-p[2]))
  if(a.progress>=last){a.progress=last;a.dir=-1}
  if(a.progress<=0){a.progress=0;a.dir=1}
 }
 const i=Math.min(last-1,Math.floor(a.progress)),p=path[i],q=path[i+1]
 const [x,y,z]=p.map((n,j)=>n+(q[j]-n)*(a.progress-i))
 const ground=course.terrain.sample(x,y,z)
 a.x=x;a.z=z;a.y=(ground?.height??y+64)-360*a.scale
 a.yaw=Math.atan2(a.dir*(q[0]-p[0]),a.dir*(q[2]-p[2]))
 const clip=clips.get(name+'_'+action)??clips.values().next().value
 applyClip(a,clip,t%clip.length)
}

// Time is in animation frames. Cross the authored exit pose, play the
// connector, then resume partway through the next trick.
function perform(r,book,request){
 let t=r.trick,used=false
 if(!t&&request){
  t=r.trick={name:request,pose:request,frame:0}
  used=true
 }
 if(!t)return false
 const move=book.get(t.name)
 const step=move.length/Math.round(move.length*.58)
 const holding=!t.link&&!request&&r.holdTrick?.(tricks.indexOf(t.name))
 if(holding&&move.hold&&t.frame===move.hold){
  t.ticks=(t.ticks??0)+1
  return used
 }
 const before=t.frame
 t.frame+=step
 if(holding&&move.hold&&before<move.hold&&t.frame>=move.hold)t.frame=move.hold
 // Airwalk loops through frames 6–24 instead of freezing a single pose.
 if(holding&&move.name==='airwalk'){
  if(before>=24){t.frame=6;t.loop=true}
  else if(t.frame>=24)t.frame=24
  if(t.loop&&t.frame>6)t.ticks=(t.ticks??0)+1
 }
 if(t.link){
  if(t.frame>=t.link.length){
   t.frame+=t.link.resume-t.link.length
   t.pose=t.name
   delete t.link
  }
 }else{
  const link=!used&&move.links.get(request)
  if(link&&t.frame>=link.exit&&t.frame<link.exit+3){
   r.chain.push({...move,ticks:t.ticks??0})
   r.trick={name:request,pose:link.name,link,frame:t.frame-link.exit}
   return true
  }
  if(t.frame>=move.length-1e-6){
   r.chain.push({...move,ticks:t.ticks??0})
   r.trick=null
  }
 }
 return used
}

// SLUS 2e62c compares both preceding moves. Base and hold awards
// are truncated separately (2e834 and 2f780). Only holds have a floor.
export function scoreTricks(r,chain=r.chain,bank=true){
 const recent=[...(r.recentTricks??[])]
 let sum=0
 for(const move of chain){
  const repeats=recent.filter(name=>name===move.name).length
  const percent=r.view.getInt16(0xb04f0+2*repeats,true)
  sum+=Math.trunc(move.points*percent/100)+(move.ticks??0)*Math.max(1,Math.trunc(move.bonus*percent/100))
  recent.unshift(move.name)
  if(recent.length>2)recent.pop()
 }
 if(bank)r.recentTricks=recent
 return sum
}

// SLUS 79d24..79d48 and 3ecf4 pass these immediate values to
// 2c9ac, which adds them directly to the rider's score at +0x51c.
export const rewards=[500,500,100,50]
export const rabbitPoints=7500

import {distance} from './distance.js'
export {distance}

// 7a158 checks each vertex against gp+1960 (200). Include the
// inter-tick path so a fast pass doesn't skip a narrow contact.
export function touches(prop,from,to){
 const {bounds,obj}=prop
 for(let i=0;i<3;i++){
  if(Math.max(from[i],to[i])<bounds[i][0]-200||Math.min(from[i],to[i])>bounds[i][1]+200)return false
 }
 const dx=to[0]-from[0],dy=to[1]-from[1],dz=to[2]-from[2]
 const length=dx*dx+dy*dy+dz*dz
 for(const [x,y,z] of obj.vertices){
  const a=x-from[0],b=y-from[1],c=z-from[2]
  const t=length?Math.max(0,Math.min(1,(a*dx+b*dy+c*dz)/length)):0
  if(distance(a-dx*t,b-dy*t,c-dz*t)<200||distance(x-to[0],y-to[1],z-to[2])<200)return true
 }
 // Some wide panels have no vertex near the center. Sweep a sled
 // and rider box over their actual triangles, never through empty
 // space in the object's overall bounds. Y grows downwards.
 prop.faces??=obj.faces.filter(f=>f.key!=='NONE').map(f=>planes(f.ids.map(i=>obj.vertices[i])))
 return prop.faces.some(face=>{
  let enter=0,exit=1
  for(const [x,y,z,lo,hi] of face){
   const start=x*from[0]+y*(from[1]-40)+z*from[2],speed=x*dx+y*dy+z*dz
   if(!speed){
    if(start<lo||start>hi)return false
    continue
   }
   const a=(lo-start)/speed,b=(hi-start)/speed
   enter=Math.max(enter,Math.min(a,b))
   exit=Math.min(exit,Math.max(a,b))
   if(enter>exit)return false
  }
  return true
 })
}

function planes(vertices){
 const axes=[[1,0,0],[0,1,0],[0,0,1]]
 const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a]
 const edges=vertices.map((v,i)=>v.slice(0,3).map((x,j)=>x-vertices[(i+1)%3][j]))
 const directions=[...axes,cross(edges[0],edges[1]),...edges.flatMap(e=>axes.map(a=>cross(e,a)))]
 return directions.map(([x,y,z])=>{
  const dots=vertices.map(([a,b,c])=>x*a+y*b+z*c)
  const radius=58*Math.abs(x)+105*Math.abs(y)+58*Math.abs(z)
  return [x,y,z,Math.min(...dots)-radius,Math.max(...dots)+radius]
 })
}

// 79ea4 emits a textured fragment for each face of wood and signs.
// Keep texture coordinates in the GPU stream and animate just XYZ.
export function shatter(obj,velocity){
 return obj.faces.filter(f=>f.key!=='NONE').map(({ids})=>{
  const corners=ids.map(i=>obj.vertices[i])
  const center=velocity.map((_,i)=>(corners[0][i]+corners[1][i]+corners[2][i])/3)
  return {center,corners,dx:velocity[0]/128+Math.random()*40-20,
   dy:-14-Math.random()*23,dz:velocity[2]/128+Math.random()*40-20,
   spin:(Math.random()-.5)*.55,roll:(Math.random()-.5)*.5}
 })
}

export function flyApart(pieces,age,stream){
 let k=0
 for(const {center:[x,y,z],corners,dx,dy,dz,spin,roll} of pieces){
  const a=Math.sin(spin*age),b=Math.cos(spin*age),c=Math.sin(roll*age),d=Math.cos(roll*age)
  for(const [u,v,w] of corners){
   const h=(w-z)*b-(u-x)*a
   stream[k]=x+age*dx+(u-x)*b+(w-z)*a
   stream[k+1]=y+age*(dy+age*1.48)+(v-y)*d-h*c
   stream[k+2]=z+age*dz+(v-y)*c+h*d
   k+=8
  }
 }
}

export class Events{
 constructor(course,models,rumble,cues){
  this.cues=cues
  this.course=course;this.models=models;this.rumble=rumble
  this.tick=0;this.particles=[];this.messages=[]
  this.previous=new Map();this.buffers=models.map(()=>[])
 }
 get message(){return this.messages[0]?.text??''}
 queue(index,slot=0){
  const buffer=this.buffers[slot]
  if(!tricks[index])return
  while(buffer[0]?.until<this.tick)buffer.shift()
  if(buffer.length>=2)buffer.pop()
  buffer.push({name:tricks[index],until:this.tick+18})
 }
 pending(r){
  const moves=[...r.chain]
  if(r.trick)moves.push({...this.book.get(r.trick.name),ticks:r.trick.ticks})
  if(!moves.length)return ''
  const label=moves.map(m=>m.name).join(' + ')
  if(this.timed)return label
  return label+' · '+scoreTricks(r,moves,false)+' pending'
 }
 award(r,text,points){
  if(this.timed)points=0
  r.score=(r.score??0)+points
  if(!r.human)return
  const last=this.messages[r.slot]
  if(points&&last?.tick===this.tick&&last.points){
   points+=last.points
   text=last.label===text?text:last.label+' + '+text
  }
  this.messages[r.slot]={text:text+(points?' +'+points:''),label:text,points,tick:this.tick,until:this.tick+42}
 }
 step(riders){
  this.tick++
  for(const m of this.messages)if(m&&this.tick>=m.until)m.text=''
  this.particles=this.particles.filter(p=>{
   p.x+=p.dx;p.y+=p.dy;p.z+=p.dz;p.dy+=1.6
   return --p.life>0
  })
  for(const {obj} of this.course.actors.props)if(obj.pieces&&++obj.age>=26)obj.pieces=null
  for(const a of this.course.actors.animals)moveAnimal(a,this.course,this.tick,riders)
  for(const r of riders){
   if(r.finish)continue
   const b=r.body,model=this.models[r.slot],prev=this.previous.get(r)
   const position=b.origin.map(v=>v/64),[x,y,z]=position
   const cue=(key,value)=>{if(!r.slot)this.cues?.event(key,value)}
   const buffer=this.buffers[r.slot]
   const pulse=(power,ms)=>{if(r.human)this.rumble?.(power,ms,r.slot)}
   const recovered=prev&&r.resets!==prev.resets
   if(recovered||r.fall)delete model.landingTick
   if(recovered){
    buffer.length=0
    r.trick=r.bobble=null;r.chain=[];pulse(.8,200)
   }
   if(r.fall||r.restart){
    buffer.length=0
    if(r.fall&&!r.fall.frame){
     this.award(r,'Wipeout',0)
     cue('wipeout')
     pulse(1,260)
    }
    if(r.restart&&!r.restart.frame){cue('restart');this.award(r,'Restarting',0)}
    this.previous.set(r,{resets:r.resets,air:false})
    continue
   }
   if(r.bobble&&++r.bobble.frame>=model.clips.get(r.bobble.pose).length)r.bobble=null
   while(buffer[0]?.until<this.tick)buffer.shift()
   if(b.wall&&!prev?.wall){cue('wall');pulse(.5,100)}
   // The chassis predictor may switch to grounded before the skis
   // reach the snow. Keep the jump open until a support touches.
   const air=b.airborne||!!(prev?.air&&!recovered&&b.points&&!b.points.some(p=>p.touching))
   if(air){
    if(!prev?.air){r.chain=[];r.bobble=null}
    const request=!r.human?(b.ticks>18&&!prev?.air?tricks[(this.tick+r.slot)%tricks.length]:null):
     buffer[0]?.name
    this.book??=trickBook(r.view,model.clips)
    if(perform(r,this.book,request)&&r.human){
     buffer.shift()
     if(buffer.length)buffer[0].until=this.tick+18
    }
   }else if(prev?.air&&!recovered){
    if(prev.vy>1000)cue('landing',prev.vy)
    pulse(Math.min(1,.18+Math.abs(prev.vy)/4200),100)
    if(r.trick||b.rotation[1][1]<2600){
     if(r.trick||r.chain.length){
      cue('miss')
      this.award(r,'Missed landing',0)
      const tilt=b.rotation[1][0]
      r.bobble={pose:'bobble_'+(Math.abs(tilt)<650?'forward':tilt>0?'right':'left'),frame:0}
      for(const axis of [0,2])b.velocity[axis]=Math.trunc(b.velocity[axis]*.8)
      pulse(.85,180)
     }
    }else if(r.chain.length){
     if(this.course.disco&&r.human)model.landingTick=this.tick
     const value=scoreTricks(r)
     this.award(r,r.chain.map(t=>t.name).join(' + '),value)
     cue('trick',r.chain.map(t=>t.name))
     pulse(.32,80)
    }
    buffer.length=0
    r.trick=null;r.chain=[]
   }
   this.previous.set(r,{position,air,vy:b.velocity[1],wall:b.wall,resets:r.resets})
   // Treads is a suspension stroke. Frame zero is compressed.
   const rear=((b.points?.[2]?.compression??0)+(b.points?.[3]?.compression??0))/64
   const extension=(1-rear)*((model.clips?.get('treads')?.length??1)-1)
   model.travel+=(extension-model.travel)*.3
   const sx=b.rotation[0][2]/4096,sz=b.rotation[2][2]/4096
   if(!b.airborne&&b.speed>6&&b.load>0){
    for(let i=0;i<Math.min(10,b.speed/6);i++){
     const side=(Math.random()-.5)*18,back=Math.random()*9
     this.particles.push({x:x-108*sx,y:y+26,z:z-108*sz,dx:sz*side-sx*back,dy:-6-Math.random()*(7+b.speed*.21),dz:-sx*side-sz*back,life:9+Math.random()*7})
    }
   }
   for(const animal of this.course.actors.animals){
    if(animal.hit||animal.name!=='bunny')continue
    // 33920 gives the sled radius 68. BUNNY at a3a68 adds 20.
    if(distance(x-animal.x,y-animal.y,z-animal.z)<88){
     animal.hit=this.tick
     this.award(r,'Rabbit',rabbitPoints)
     cue('rabbit')
     pulse(.32,85)
    }
   }
   const from=recovered?position:prev?.position??position
   for(const prop of this.course.actors.props){
    const {obj,type,label}=prop
    if(obj.hidden||!touches(prop,from,position))continue
    obj.hidden=true
    this.award(r,label,rewards[type])
    cue('break',type)
    pulse(.65,135)
    if(type===1||type===3){
     obj.age=0
     obj.pieces=shatter(obj,b.velocity)
    }else for(const [x,y,z] of obj.vertices)this.particles.push({x,y,z,dx:Math.random()*36-18,dy:-Math.random()*24,dz:Math.random()*36-18,life:16+Math.random()*9,debris:true})
   }
  }
 }
}
