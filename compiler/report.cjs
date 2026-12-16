// SPDX-License-Identifier: GPL-3.0-or-later
// Look over a finished course for mistakes that compile fine but ride badly.
// Original courses must come out clean, see tests/report.mjs.
function heightsAt(c,field,x,z){
 const t=field.sample(x,z),d=view(c.files.clx.raw)
 if(t===-26000)return []
 return (t>-26000?[t]:[0,2].map(o=>d.getInt16(24+2*c.size+(-26000-t)*4+o,true))).map(q=>(q&~7)+24000)
}
// Limits are looser than the worst original course. Super Snocross 3 starts its riders
// 465 units under the snow and the game puts them on top.
function report(c){
 const field=collisionField(c),g=view(c.files.gam.raw),problems=[]
 const pt=k=>[0,2,4].map(o=>g.getInt16(k+o,true)),add=(text,at)=>problems.push({text,at})
 const near=([x,y,z])=>heightsAt(c,field,x,z).reduce((b,h)=>b===null||Math.abs(h-y)<Math.abs(b-y)?h:b,null)
 for(let i=0;i<4;i++){
   const p=pt(0x568+8*i),h=near(p)
   if(h===null)add('Rider '+(i+1)+' starts where there is no snow',p)
   else if(p[1]-h>600)add('Rider '+(i+1)+' starts under the snow',p)
   else if(h-p[1]>900)add('Rider '+(i+1)+' starts high above the snow',p)
 }
 const n=g.getUint32(4,true)
 for(let l=0;l<g.getUint32(0,true);l++){
   let hole=0,first
   for(let i=0;i<n;i++){
     const a=pt(0x590+512*l+8*i),b=pt(0x590+512*l+8*((i+1)%n)),steps=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[2]-a[2])/64))
     for(let s=0;s<steps;s++){
       const p=a.map((q,j)=>Math.round(q+(b[j]-q)*s/steps))
       if(near(p)!==null)hole=0
       else{if(!hole++)first=p;if(hole===HOLE)add('AI lane '+(l+1)+' crosses a gap in the snow',first)}
     }
   }
 }
 const flags=seq(g.getUint32(24,true),i=>g.getUint8(0x1fa0+20*i+18))
 if(!flags.includes(8))add('No finish trigger, so laps will not count',pt(0x568))
 if(!flags.includes(16))add('No trigger arms the finish, so laps will not count',pt(0x568))
 return problems
}
// 64-unit steps. Glacial Grind has a gap of about 2000 units, the longest on the original disc.
const HOLE=40
