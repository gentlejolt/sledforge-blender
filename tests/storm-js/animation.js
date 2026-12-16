import {pullFrame} from './crash.js'
// EA ANS directory, 44 bytes per clip. MDAF offsets can repeat because
// adjacent frames reuse the same delta. SLUS 4af8c and 4afe8.
export function animations(bytes){
 const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.length)
 const u=k=>d.getUint32(k,true),clips=new Map()
 for(let i=0;i<u(0);i++){
  const entry=4+44*i,start=u(entry+36)
  const name=new TextDecoder().decode(bytes.subarray(entry,entry+20)).split('\0')[0]
  if(!start||u(start+4)!==0x4641444d)continue
  const count=d.getUint16(start+2,true),length=bytes[start],frames=[]
  function at(index){
   index=Math.min(length-1,Math.max(0,index|0))
   while(frames.length<=index){
    const j=frames.length,offset=start+u(start+12+4*j)
    const frame=new Int16Array(count*3)
    if(bytes[start+12+length*4+j]&128){
     for(let k=0;k<count;k++){
      const word=u(offset+4*k)
      frame[3*k]=(word<<21>>22)*4
      frame[3*k+1]=(word<<10>>21)*4
      frame[3*k+2]=(word>>22)*4
     }
    }else{
     for(let k=0;k<frame.length;k++)frame[k]=frames[j-1][k]+4*d.getInt8(offset+k)
    }
    frames.push(frame)
   }
   return frames[index]
  }
  clips.set(name,{id:i,length,count,at,marker:bytes[entry+31],from:bytes[entry+21],to:bytes[entry+25],
   exit:bytes[entry+26],resume:bytes[entry+27]})
 }
 return clips
}
export function applyClip(actor,clip,time,first=0,weight=1){
 const t=Math.max(0,time),a=clip.at(t),b=clip.at(t+1),mix=t%1
 for(let i=0;i<clip.count;i++){
  const v=actor.vertices[first+i]
  for(let j=0;j<3;j++){
   const k=i*3+j
   v[j]+=((a[k]+mix*(b[k]-a[k]))*actor.scale-v[j])*weight
  }
 }
}

export const tricks=['nohander','nofooter','heelclicker','cancan','superman','airwalk','recliner','backflip','nothing','decade','kickout','lookback','parallel','candybar','nacnac','suicide','cancan1hand']
// SLUS 741a0 indexes the base award by ANS id, followed by a separate
// per-tick hold award. ANS marker bit 7 marks a sustained pose.
export function trickBook(view,clips){
 const book=new Map(),names=new Map()
 for(const name of tricks){
  const {id,length,marker}=clips.get(name)
  names.set(id,name)
  book.set(name,{name,length,hold:marker&128?marker&127:0,
   bonus:view.getInt16(0x955d2+4*(id-48),true),points:view.getInt16(0x955d0+4*(id-48),true),links:new Map()})
 }
 for(const [name,clip] of clips){
  if(clip.id>=65&&clip.id<=83)book.get(names.get(clip.from)).links.set(names.get(clip.to),{...clip,name})
 }
 return book
}
export function animateRider(model,ride){
 const {clips,base,vertices}=model,{body,frames,trick}=ride
 const steer=body.steering/341
 const active=ride.fall??ride.restart??trick??ride.bobble??ride.transition,action=active&&clips.get(active.pose)
 if(action){
  const frame=ride.restart?pullFrame(ride.restart):active.frame
  applyClip(model,action,Math.min(action.length-1,frame))
 }
 else{
  const stance=body.airborne?2:ride.stance??2
  const pose=clips.get(['kneeling','sitting','standing'][stance])
  applyClip(model,pose,frames%pose.length)
  const tilt=ride.lean||steer
  const lean=clips.get(['kneel','sit','stand'][stance]+'_turn_'+(tilt<0?'left':'right'))
  applyClip(model,lean,Math.min(1,Math.abs(tilt))*(lean.length-1))
  if(Math.abs(tilt)<.1)applyClip(model,pose,frames%pose.length,0,1-Math.abs(tilt)*10)
 }
 const ski=clips.get(steer<0?'skis_left':'skis_right')
 applyClip(model,ski,Math.abs(steer)*(ski.length-1),138)
 const tread=clips.get('treads')
 applyClip(model,tread,Math.min(model.travel,tread.length-1),152)
 // Fit the helmet to the animated neck ring. The original stores its
 // two helmet meshes separately from the 86 body vertices.
 const diff=(a,b)=>a.map((v,i)=>v-b[i]).slice(0,3)
 const unit=v=>{const n=Math.hypot(...v)||1;return v.map(c=>c/n)}
 const cross=(a,b)=>a.map((_,i)=>a[(i+1)%3]*b[(i+2)%3]-a[(i+2)%3]*b[(i+1)%3])
 const basis=v=>{
  const x=unit(diff(v[7],v[9])),y=unit(cross(diff(v[6],v[8]),x))
  return [x,y,cross(x,y)]
 }
 const [x,y,z]=basis(vertices),original=model.basis??=basis(base)
 for(let i=162;i<vertices.length;i++){
  const p=diff(base[i],base[6])
  const v=original.map(axis=>axis[0]*p[0]+axis[1]*p[1]+axis[2]*p[2])
  for(let j=0;j<3;j++)vertices[i][j]=vertices[6][j]+v[0]*x[j]+v[1]*y[j]+v[2]*z[j]
 }

 if(ride.fall){
  // The renderer still draws one indexed mesh. Express the detached
  // rider in sled-local coordinates so the sled can roll independently.
  const {location,rotation}=ride.fall
  const delta=location.map((v,i)=>v-body.origin[i]/64-(i===1?16:0))
  for(let i=0;i<vertices.length;i++){
   if(i>=86&&i<162)continue
   const v=vertices[i]
   const world=rotation.map((row,j)=>delta[j]+(row[0]*v[0]+row[1]*v[1]+row[2]*v[2])/4096)
   for(let j=0;j<3;j++)v[j]=world.reduce((n,x,k)=>n+x*body.rotation[k][j],0)/4096
  }
 }
}
