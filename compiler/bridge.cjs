// SPDX-License-Identifier: GPL-3.0-or-later
const fs=require('node:fs'),path=require('node:path')
const request=JSON.parse(fs.readFileSync(0,'utf8'))
const {id,source,layout,output}=request
const gridRows=id===12?37:53
const seq=(n,f)=>Array.from({length:n},(_,i)=>f(i))
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const wildKeys={0:['BR01','BR02','BR03'],2:['RBOD','RHED','RLEG'],3:['WBOD','WHED']}
const wildSource=Object.fromEntries(Object.entries(wildKeys).flatMap(([k,keys])=>keys.map(t=>[t,({0:'02',2:'06',3:'03'})[k]])))
function allocate(dst,r,suffix){
 const ice=new Set(),pine=new Set()
 for(const k of r.keys)if(!wildSource[k])(/^IG0[123]$|^SHAR$/.test(k)?ice:pine).add(k)
 for(const [id,keys] of [['01',pine],['05',ice]])if(keys.size)transplant(r.data('world'+id+suffix+'.psh'),dst,keys,true,9)
 for(const id of new Set(Object.values(wildSource))){
   const keys=new Set([...r.keys].filter(k=>wildSource[k]===id))
   if(keys.size)transplant(r.data('world'+id+suffix+'.psh'),dst,keys,true,9)
 }
}
function scene(c){
 const gam=c.files.gam.raw,g=view(gam),u=k=>g.getUint32(k,true)
 const pts=(k,n,stride=8)=>seq(n,i=>seq(3,j=>g.getInt16(k+i*stride+j*2,true)))
 const items=[],add=(key,label,points,fields={})=>items.push({key,label,points,...fields})
 const props=new Map(seq(u(32),i=>{
   const k=0x2648+28*i
   return [Buffer.from(gam.slice(k+4,k+28)).toString().split('\0')[0].toLowerCase(),k]
 }))
 for(let i=0;i<5;i++){
   const k=0x568+8*i
   add('start'+i,i===4?'Start reference':'Rider '+(i+1),pts(k,1),{k,yaw:g.getInt16(k+6,true)})
 }
 for(let i=0;i<u(0);i++){
   const k=0x590+i*512
   add('lane'+i,'AI lane '+(i+1),pts(k,u(4)),{k,loop:true,flags:seq(u(4),j=>g.getUint16(k+8*j+6,true)&15)})
 }
 for(let i=0;i<u(8);i++){
   const k=0x1590+116*i
   add('wild'+i,['Bear','Rabbit','Ram','Wolf','Penguin'][u(k)],pts(k+12,Math.min(13,u(k+4)+1)),{k:k+12})
 }
 for(let i=0;i<u(20);i++){
   const k=0x1bb8+20*i
   if(g.getInt16(k,true)!==9)add('link'+i,'GAM segment '+i,pts(k+4,2),{k:k+4})
 }
 for(let i=0;i<u(24);i++){
   const k=0x1fa0+20*i,flag=gam[k+18]
   add('zone'+i,({2:'Wipeout',8:'Finish',16:'Arm finish',32:'Reset'})[flag]||'Trigger '+i,pts(k,2,6),{k,flag})
 }
 const list=entries(c.d)
 function mesh(name,d,stride){
   const v=view(d),n=v.getUint32(0,true),m=v.getUint32(4,true)
   check(8+n*stride+m*28<=d.length,name)
   const points=seq(n,i=>seq(3,j=>v.getInt16(8+i*stride+j*2,true)))
   const uv=[],faces=seq(m,i=>{
     const k=8+n*stride+28*i
     uv.push([String.fromCharCode(d[k+18],d[k+19],d[k+22],d[k+23]),...[16,20,14].flatMap(j=>[d[k+j]/256,(255-d[k+j+1])/256])])
     return seq(3,j=>v.getUint32(k+j*4,true))
   })
   if(stride===12){
     const special=[],coords=[]
     for(let i=m-1;i>=0;i--)if(d[8+n*12+28*i+13]===2){
       special.push(...faces.splice(i,1));coords.push(...uv.splice(i,1))
     }
     if(special.length){
       const key='world'+id+'.nor',data=view(unpack(list.find(f=>f.name===key).bytes))
       add(key,'Water and banners',seq(data.byteLength/28,i=>seq(3,j=>data.getInt16(i*28+2*j,true))),{faces:special,uv:coords,nor:true})
     }
   }
   const ref=props.get(name.toLowerCase())
   add(name,ref?['Wall','Barrier','Snowman','Sign / prop'][u(ref)]+' · '+name:name,points,{faces,uv,ref})
 }
 if(request.prop){
   const filename=kinds[request.prop]?.[1]
   const file=list.find(f=>f.name===filename)
   check(file&&filename,'Unknown prop model')
   mesh(filename,unpack(file.bytes),8)
   const item=items.at(-1),images=decodeArt(atlas(c,id))
   return {item,images:Object.fromEntries(item.uv.map(([key])=>[key,images[key]]))}
 }
 mesh('Snowfield',c.files.psx.raw,12)
 for(const f of list)if(props.has(f.name.toLowerCase())||(!layout&&sceneryAsset(f.name)))mesh(f.name,unpack(f.bytes),8)
 const art=atlas(c,id),look=appearance(c),snow=items.find(t=>t.key==='Snowfield')
 snow.day=look.light;snow.night=look.dark;snow.surface=surfaceCodes(c,snow.points,snow.faces)
 snow.ground=groundFaces(c,snow.points,snow.faces)
 return {items,images:decodeArt(art),budget:Math.min(spareSlots(art).length,spareSlots(atlas(c,id,'4')).length)}
}
function decodeArt(art){
 const images={}
 for(const {name,w,h,p,pal} of sprites(art)){
   if(art[p]!==64||art[pal]!==35||!w||!h||images[name]?.w>=w)continue
   const pixels=Buffer.alloc(w*h*4),stride=Math.floor((pal-p-16)/h)
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){
     const a=art[p+16+y*stride+(x>>1)]>>(4*(x&1))&15,b=view(art).getUint16(pal+16+2*a,true)
     pixels.set([(b&31)*255/31,(b>>5&31)*255/31,(b>>10&31)*255/31,b?255:0],4*(y*w+x))
   }
   images[name]={w,h,data:pixels.toString('base64')}
 }
 return images
}
function runJob(coarse){
 let bin=new Uint8Array(fs.readFileSync(source))
 check(require('crypto').createHash('sha256').update(bin).digest('hex')===sha,'Select the original USA/Canada Track 01 BIN.')
 if(request.apply){
   const patch=fs.readFileSync(request.apply),{title,course}=readPatch(patch).head
   // Name the disc after the track, and never write over another one.
   let file,n=1
   do file=path.join(output,title+(n>1?' '+n:'')+'.bin');while(n++<1000&&(fs.existsSync(file)||fs.existsSync(file.slice(0,-4)+'.cue')))
   const {cue,music}=writeBuild(file,source,bin,applyPatch(bin,patch).bin,false)
   return process.stdout.write(JSON.stringify({path:cue,title,course,music}))
 }
 check(slots.includes(id))
 if(request.prop)return process.stdout.write(JSON.stringify(scene(readCourse(bin,id))))
 if(request.catalog)return process.stdout.write(JSON.stringify(decodeArt(atlas(readCourse(bin,id),id))))
 const donorBin=bin
 if(layout){
   const p={...fresh(),...layout,destination:id}
   // Loop tracks from before the movable start keep the template's fixed grid.
   if(!p.trim)check(same(p.nodes[0],start)&&p.nodes[1][1]>start[1]+500,'Keep the first point at the grid and leave heading north (+Y).')
   bin=compile(p,bin)
   checkTextureRecords(readCourse(bin,id),id)
 }
 let note=''
 if(request.mesh){
   const r=rebuild(bin,id,request.mesh,coarse)
   bin=r.bin
   note='Remodelled snow: '+r.changed+' ground points rebuilt'+(r.step>1?', colors simplified to fit the disc':'')
 }
 const c=readCourse(bin,id),s=scene(c)
 if(request.mesh)request.edits.Snowfield={points:s.items.find(t=>t.key==='Snowfield').points}
 if(!output)return process.stdout.write(JSON.stringify(s))
 const p={donorBin,id,newTrack:false,nodes:c.nodes,strokes:request.surfaces,assets:new Map(),objects:request.objects,swapSigns:request.swap}
 const list=entries(c.d),changes=[]
 p.nor=name=>{
   const key=(name==='psx'?'':'n')+'world'+id+'.nor'
   const f=list.find(f=>f.name===key)
   if(f?.bytes.length)return view(p.assets.get(key)||unpack(f.bytes))
 }
 const paint=request.paint
 if(paint){
   if(paint.tiles.length||paint.day.length||paint.night.length){
     const look=appearance(c)
     p.appearance=(name,d)=>look.apply(name,d,paint)
     p.reorder=paint.tiles.some(t=>t[1])
   }
   if(Object.keys(paint.images).length)p.images=paint.images
   if(paint.marks.length){
     p.paint=facePaint(request.edits.Snowfield.points,c.faces,paint.marks)
     p.corners={}
   }
 }
 for(const item of s.items){
   const e=request.edits[item.key]
   check(e&&e.points.length===item.points.length,'Restore original point count for '+item.label)
   // Blender may return 180 degrees as -2048 instead of 2048. Keep the disc value for equal headings.
   if(item.yaw!==undefined&&(e.yaw-item.yaw)%4096===0)e.yaw=item.yaw
   if(e.flags!==undefined){
     check(item.flags&&e.flags.length===item.points.length&&e.flags.every(f=>Number.isInteger(f)&&f>=0&&f<16),'Lane rules do not match the points of '+item.label)
     if(same(e.flags,item.flags))delete e.flags
   }
   if(same(e.points,item.points)&&e.yaw===item.yaw&&e.flag===item.flag&&e.flags===undefined)continue
   changes.push(item)
   if(item.key==='Snowfield'){
     e.points.forEach(([x,y,z],i)=>{
       const [a,b,d]=item.points[i]
       if(y!==b)(p.corners??={})[i]=b-y
       if(x!==a||z!==d)(p.moves??={})[i]=[x-a,z-d]
     })
   }else if(item.nor){
     const changes=new Map(item.points.map((pt,i)=>[pt.join(),e.points[i]]))
     for(const [name,stride] of [[item.key,28],['n'+item.key,32]]){
       const d=unpack(list.find(f=>f.name===name).bytes),v=view(d)
       for(let k=0;k<d.length;k+=stride){
         const pt=seq(3,j=>v.getInt16(k+j*2,true))
         const target=changes.get(pt.join())
         if(target)put(v,k,target)
       }
       p.assets.set(name,d)
     }
   }else if(item.faces){
     const d=unpack(list.find(f=>f.name===item.key).bytes)
     e.points.forEach((pt,i)=>put(view(d),8+i*8,pt))
     p.assets.set(item.key,d)
   }
 }
 function put(v,k,pt){
   pt.forEach((x,j)=>{check(Number.isInteger(x)&&x>=-32768&&x<=32767,'Coordinate out of range');v.setInt16(k+2*j,x,true)})
 }
 if(request.paths.length)p.wild=r=>{
   const keys=r?.keys||new Set()
   for(const [type] of request.paths)for(const k of wildKeys[type])keys.add(k)
   return {keys,extras:r?.extras||[],data:name=>unpack(entries(readCourse(donorBin,Number(name.slice(5,7))).d).find(f=>f.name===name).bytes)}
 }
 p.patch=raw=>{
   const g=view(raw.gam)
   for(const {key,k,loop,faces,points:was} of changes){
     if(faces)continue
     const {points,yaw,flag,flags}=request.edits[key]
     if(flag!==undefined)g.setUint8(k+18,flag)
     if(yaw!==undefined)g.setInt16(k+6,yaw,true)
     points.forEach((pt,i)=>{
       const off=k+i*(flag===undefined?8:6)
       put(g,off,pt)
       if(loop){
         const j=(i+1)%points.length,[x,,z]=points[j],low=flags?flags[i]:g.getUint16(off+6,true)&15
         check(x!==pt[0]||z!==pt[2],'Overlapping AI waypoints')
         // Where neither end moved, only the rules changed: keep the heading from the disc.
         const heading=same(pt,was[i])&&same(points[j],was[j])?g.getUint16(off+6,true)>>4:Math.round(Math.atan2(x-pt[0],z-pt[2])*2048/Math.PI)
         g.setInt16(off+6,(heading<<4)|low,true)
       }
     })
   }
   for(const [type,points] of request.paths){
     const n=g.getUint32(8,true),k=0x1590+116*n
     check(n<6,'Animal paths full')
     raw.gam.fill(0,k,k+116)
     g.setUint32(8,n+1,true);g.setUint32(k,type,true);g.setUint32(k+4,points.length-1,true)
     points.forEach((pt,i)=>put(g,k+12+i*8,pt))
   }
   for(const zone of request.zones){
     const n=g.getUint32(24,true),k=0x1fa0+n*20
     check(k+20<=0x2648,'Trigger table full')
     put(g,k,[...zone.flat(),0,0,4096,2]);g.setUint32(24,n+1,true)
   }
 }
 if(p.strokes.length)p.corners??={}
 if(p.images||p.appearance||p.paint||p.wild||p.strokes.length||changes.length||p.objects.length||request.zones.length)bin=compile(p,bin)
 // The ground map has one sample every 128 units, so grip on a small face may fall between them.
 // Grip comes along with textures, so that must not stop an export. Asked about grip itself, say so.
 if(p.paint?.missed){
   check(!request.preview,'No collision samples under selection. Select a wider patch of trail.')
   note+=(note?'. ':'')+'The painted grip changes nothing: the patch is too small. Select a wider patch of trail'
 }
 const after=readCourse(bin,id)
 checkTextureRecords(after,id)
 if(p.images)for(const suffix of ['','4']){
   const keys=sprites(atlas(after,id,suffix)).map(t=>t.name)
   for(const key of Object.keys(p.images))check(keys.includes(key),'Texture missing '+key)
 }
 if(request.preview)return process.stdout.write(JSON.stringify(request.mesh?surfaceCodes(after,request.mesh.points,request.mesh.faces):surfaceCodes(after,request.edits.Snowfield.points,c.faces)))
 for(const [name,data] of p.assets){
   const saved=unpack(entries(after.d).find(f=>f.name===name).bytes)
   check(Buffer.compare(data,saved)===0,'Asset mismatch '+name)
 }
 if(request.check)return process.stdout.write(JSON.stringify({problems:report(after),note}))
 // The race screen's map follows the new lanes, here and in a shared patch alike.
 const map=withMinimap(donorBin,bin,id)
 bin=map.bin
 if(map.full||map.big)note+=(note?'. ':'')+'The minimap in the corner of the race screen still shows the old course: '+(map.full?'there was no room left on the disc for a new minimap':'this route is too long for the game\'s minimap, even drawn small')
 if(request.share){
   check(!fs.existsSync(request.share)||fs.readFileSync(request.share).subarray(0,8).toString('latin1')===PATCH,'Choose another name. '+path.basename(request.share)+' already exists and is not a track patch.')
   const {patch,fresh}=makePatch(donorBin,bin,id,request.title)
   fs.writeFileSync(request.share,patch)
   return process.stdout.write(JSON.stringify({path:request.share,size:patch.length,fresh,problems:report(after),note}))
 }
 const {cue:sheet,music}=writeBuild(output,source,donorBin,bin,request.replace)
 if(!music)note+=(note?'. ':'')+'No music: the original CUE is not beside your Track 01 BIN'
 console.log(request.report?JSON.stringify({path:sheet,problems:report(after),note}):sheet)
}
const MARK='REM Made by SledForge'
// A build shares its unchanged data with the source where the file system can clone files,
// as on APFS, so it takes a few megabytes instead of 280. Elsewhere this is a normal copy.
function writeBuild(output,source,original,bin,replace){
 const cue=output.slice(0,-4)+'.cue',sheet=findSheet(source)
 check(path.resolve(output)!==path.resolve(source),'Choose a new BIN filename. The original disc is never changed.')
 // Only builds that carry our mark may be replaced.
 const ours=replace&&fs.existsSync(cue)&&fs.readFileSync(cue,'utf8').startsWith(MARK)
 if(!ours)for(const f of [output,cue])check(!fs.existsSync(f),'Choose an unused filename. '+path.basename(f)+' already exists.')
 let text='FILE "'+path.basename(output)+'" BINARY\n  TRACK 01 MODE2/2352\n    INDEX 01 00:00:00\n'
 if(sheet)text=sheet.replace(/^FILE "([^"]+)" /gm,(_,f)=>'FILE "'+(f.toLowerCase()===path.basename(source).toLowerCase()?path.basename(output):path.relative(path.dirname(output),path.join(path.dirname(source),f)))+'" ')
 const temp=output+'.part'
 try{
   // Node cannot clone files on macOS (ENOSYS in version 26), but cp can.
   if(process.platform!=='darwin'||require('node:child_process').spawnSync('/bin/cp',['-c',source,temp]).status)fs.copyFileSync(source,temp,fs.constants.COPYFILE_FICLONE)
   fs.chmodSync(temp,0o644)
   const file=fs.openSync(temp,'r+')
   try{
     for(let i=0;i<bin.length;i+=2352){
       const a=bin.subarray(i,i+2352)
       if(Buffer.compare(a,original.subarray(i,i+2352)))fs.writeSync(file,a,0,a.length,i)
     }
   }finally{fs.closeSync(file)}
   check(Buffer.compare(fs.readFileSync(temp),bin)===0,'The written file does not match. Check the free disk space.')
   fs.renameSync(temp,output)
   fs.writeFileSync(cue,MARK+'\n'+text)
 }finally{fs.rmSync(temp,{force:true})}
 return {cue,music:!!sheet}
}
// The original CUE names the music tracks. Dumps differ in how they name it, so look inside.
function findSheet(source){
 const dir=path.dirname(source),name='"'+path.basename(source).toLowerCase()+'"'
 for(const f of fs.readdirSync(dir).filter(f=>/^[^.].*\.cue$/i.test(f)).sort()){
   const text=fs.readFileSync(path.join(dir,f),'utf8')
   if(!text.startsWith(MARK)&&text.toLowerCase().includes(name))return text
 }
}
// Props and pictures are packed after the snow. When they no longer fit, simpler snow colors may
// still make room, so start over with those. Nothing is written before everything fits.
function main(coarse=1){
 try{runJob(coarse)}
 catch(e){
   if(!request.mesh||coarse===8||!/exceeds the disc slot/.test(e.message))throw e
   main(coarse===1?4:8)
 }
}
try{main()}catch(e){console.error(e.stack);process.exitCode=1}
