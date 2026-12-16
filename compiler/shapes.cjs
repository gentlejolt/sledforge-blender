// SPDX-License-Identifier: GPL-3.0-or-later
const shapes={
 channel:['Channel','Trace the lane. On new layouts this cuts through sidewalls. On disc courses it adds shoulders to existing terrain.'],
 bank:['Banked turn','Trace the bend in race direction. The outside rises automatically, or choose a side.'],
 ramp:['Ramp','Drag in takeoff direction. The crest sits two thirds along the stroke, followed by a landing.'],
 hill:['Hill','Draw from the start of the climb to the end of the descent. Longer strokes give gentler grades.'],
 dip:['Valley','Draw from rim to rim. Depth scales down on short strokes to keep the exit gentle.'],
 waves:['Rollers','Draw a long straight for a series of rounded jumps. Longer strokes add more crests.']
}
const ease=t=>(t=clamp(t,0,1),t*t*(3-2*t))
const cache=new WeakMap()
function metrics(points){
 if(cache.has(points))return cache.get(points)
 let segments=[],total=0,turn=0,prev
 for(let i=1;i<points.length;i++){
 let [x,z]=points[i-1],d=len(points[i],points[i-1])
 if(!d)continue
 let u=(points[i][0]-x)/d,v=(points[i][1]-z)/d
 if(prev)turn+=prev.u*v-prev.v*u
 prev={x,z,u,v,d,total};segments.push(prev);total+=d
 }
 let result={segments,total,outer:turn>0?-1:1}
 cache.set(points,result);return result
}
function nearest(f,x,z){
 let {segments,total,outer}=metrics(f.points),best=Infinity,along,side
 for(let s of segments){
 let X=x-s.x,Z=z-s.z,j=clamp(X*s.u+Z*s.v,0,s.d)
 let r=(X-j*s.u)**2+(Z-j*s.v)**2
 if(r<best){best=r;along=s.total+j;side=Z*s.u-X*s.v}
 }
 return {r:Math.sqrt(best),along,side,total,outer}
}
function designHeight(P,x,z,y,m){
 let banks=0,cut=0,offset=0,valley=0
 for(let f of P.features){
 let {r,along,side,total,outer}=nearest(f,x,z),w=f.width/2
 if(r>w+(f.kind==='channel'?2000:1300))continue
 let edge=1-ease((r-w)/1150),t=along/total
 let fade=ease(Math.min(along,total-along)/Math.min(1100,total*.42))
 let h=f.height
 if(f.kind==='channel'){
 if(P.newTrack){
 cut=Math.max(cut,edge)
 if(r<w&&m<0)m=0
 }
 banks=Math.max(banks,Math.min(h,520)*ease((r-w)/1050)*(1-ease((r-w-1050)/950))*fade)
 }else if(f.kind==='bank'){
 let sign=f.side||outer
 banks=Math.max(banks,Math.min(h,w*.53)*ease((side*sign+w*.4)/(w*1.65))*edge*fade)
 }else{
 let n=f.kind==='waves'?clamp(Math.floor(total/1900),2,8):1
 let ramp=f.kind==='ramp',dip=f.kind==='dip'
 let peak=ramp ? .66 : .5
 let profile=n>1?Math.sin(Math.PI*n*t)**2:ease(t<peak?t/peak:(1-t)/(1-peak))
 let lift=Math.min(h,total*(dip ? .085 : ramp ? .125 : .105)/n,w*(dip ? .35 : .65))*profile*edge
 if(dip)valley=Math.max(valley,lift)
 else offset+=lift
 }
 }
 return [round(clamp(y+banks+offset-valley,-960,960)),m,cut]
}
function validateFeatures(p){
 if(p.features===undefined)return
 check(Array.isArray(p.features)&&p.features.length<=24&&p.features.every(f=>f&&Object.hasOwn(shapes,f.kind)&&Number.isInteger(f.width)&&f.width>=880&&f.width<=2800&&Number.isInteger(f.height)&&f.height>=64&&f.height<=640&&[-1,0,1].includes(f.side)&&Array.isArray(f.points)&&f.points.length>=2&&f.points.length<=64&&f.points.every(a=>Array.isArray(a)&&a.length===2&&a.every(v=>Number.isInteger(v)&&Math.abs(v)<32768))&&metrics(f.points).total>=640),'Invalid terrain feature.')
}
