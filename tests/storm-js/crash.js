// SLUS 37a88 uses the larger component plus half the smaller one.
function horizontal([x,,z]){
 const a=Math.abs(x),b=Math.abs(z)
 return a+b-(Math.min(a,b)>>1)
}
const direction=['forward','right','back','left']
export function crashDirection([dx,,dz]){
 const heading=Math.atan2(dx>>6,dz>>6)*2048/Math.PI
 return ((Math.trunc(heading)-1024)>>10)&3
}
export function pairedCrash(a,b){
 const fast=a.body.speed>b.body.speed?a:b,slow=fast===a?b:a
 if(fast.body.speed-slow.body.speed<51||fast.fall||slow.fall||fast.restart||slow.restart)return
 const side=crashDirection(fast.body.points?.[4].velocity??fast.body.velocity)
 fast.wipeout('wipeout_'+direction[side])
 slow.wipeout('wipeout_'+direction[3-side])
}
export function impact(ride,previous,state){
 const {rotation,velocity,origin}=previous
 const {points,load,airborne}=state
 const [x,y,z]=origin.map(v=>v>>6)
 const g=ride.course.terrain.sample(x,y,z)
 if(!g)return
 const alignment=-(rotation[0][1]*g.nx+rotation[1][1]*g.ny+rotation[2][1]*g.nz)>>12
 const side=direction[crashDirection(points[4].velocity)]
 // SLUS 373e4 checks the *incoming* up axis and the four supports,
 // even when the airborne predictor hasn't noticed the landing yet.
 if(rotation[1][1]<1400&&load>0)return 'wipeout_'+side
 const mask=points.reduce((bits,p,i)=>bits|(p.touching?1<<i:0),0)
 if(mask&&velocity[1]>1250){
  if(alignment<3137)return 'bobble_'+(mask===12?'back':side)
 }else{
  const speed=horizontal(points[0].velocity)
  const last=ride.skiSpeed??0
  ride.skiSpeed=speed
  if(horizontal(velocity)>1000){
   const surface=ride.course.modifiers[ride.stance*8+g.material][6]
   if(speed<(Math.imul(last,Math.trunc(surface*1340/100))>>12))return 'wipeout_'+side
  }else if(!airborne&&velocity[1]>1500&&alignment<2632)return 'wipeout_'+side
 }
}

// The detached rider uses 12 fractional bits. The chassis uses six.
// Copy its orientation once, then ease the rider toward identity.
export function detach(body,pose){
 const position=body.origin.map((v,i)=>((v>>6)+(i===1?16:0))<<12)
 return {pose,frame:0,remaining:75,position,location:position.map(v=>v>>12),
  rotation:body.rotation.map(row=>row.slice())}
}

// SLUS 3e820 reflects a unit direction then restores the integer length.
// Both square-root approximations use the tables from the loaded disc.
function bounce(terrain,v,normal){
 const incoming=v.map(c=>-(c>>12))
 const square=incoming.reduce((s,c)=>s+c*c,0)
 if(!square)return [0,0,0]
 const bits=Math.clz32(square)&~1
 const index=(bits<24?square>>>(24-bits):square<<(bits-24))-64
 const scale=terrain.sqrt[0x98608/2+index]
 const unit=incoming.map(c=>(c*scale)>>((31-bits)>>1))
 const dot=unit.reduce((s,c,i)=>s+c*normal[i],0)>>12
 const length=terrain.length(square)
 return unit.map((c,i)=>{
  const reflected=(-(c-2*((dot*normal[i])>>12))*length)>>12
  return ((reflected<<12)*(i===1?256:3072))>>12
 })
}

export function slide(fall,terrain,velocity){
 fall.frame++
 if(!fall.velocity){
  fall.velocity=[velocity[0]<<6,0,velocity[2]<<6]
  return false
 }
 const {position,location,rotation}=fall
 for(let j=0;j<3;j++){
  position[j]+=fall.velocity[j]
  location[j]=position[j]>>12
  for(let i=0;i<3;i++)rotation[j][i]=(3*rotation[j][i]+(i===j?4096:0))>>2
 }
 fall.velocity[1]+=8192
 const g=terrain.sample(...location)
 if(g&&location[1]>g.height&&fall.velocity[1]>0){
  location[1]=g.height
  fall.velocity=bounce(terrain,fall.velocity,[g.nx,g.ny,g.nz])
 }
 return fall.remaining--===0
}

// SLUS 2f188 rolls 0..3 and maps zero to three pulls. Frames 4..12
// run backwards and forwards again for each extra pull.
// SLUS 2f114. Starter 1 needs one pull and starter 2 starts immediately.
export function ripCord(roll,starter=-1){
 if(starter===1)return null
 const pulls=starter===0?1:(roll&3)||3
 return {pose:'rip_cord',frame:0,duration:20+16*(pulls-1)}
}
export function pullFrame({frame,duration}){
 if(frame<=12)return Math.max(1,frame)
 if(frame<duration-8)return 4+Math.abs((frame-12)%16-8)
 return frame-duration+20
}
