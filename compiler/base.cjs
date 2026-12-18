// SPDX-License-Identifier: GPL-3.0-or-later
const meta={"0": [890, 1283592], "1": [1517, 1526880], "2": [2263, 1569796], "3": [3030, 1651184], "4": [3837, 1629712], "5": [4633, 1646268], "6": [5437, 1630284], "7": [6234, 1482824], "8": [6959, 1585688], "9": [7734, 1328784], "10": [8383, 1397032], "11": [9066, 1314132], "12": [9708, 1242308], "13": [10315, 1349464], "14": [10974, 1338888]}
function check(b,msg='Invalid data'){if(!b)throw Error(msg)}
function view(d){return new DataView(d.buffer,d.byteOffset,d.length)}
function unpack(d){
 check(d[0]==16&&d[1]==251)
 let r=new Uint8Array(d[2]*65536+d[3]*256+d[4]),i=5,k=0;
 check(r.length<500000)
 while(i<d.length){
 let c=d[i++],l=c&3,n=0,o;
 if(c<128){n=3+((c>>2)&7);o=1+((c&96)<<3)+d[i++]}
 else if(c<192){l=d[i]>>6;n=4+(c&63);o=1+((d[i++]&63)<<8)+d[i++]}
 else if(c<224){n=5+((c&12)<<6)+d[i+2];o=1+((c&16)<<12)+256*d[i]+d[i+1];i+=3}
 else if(c<252)l=4*((c&31)+1)
 while(l--)r[k++]=d[i++]
 if(c>=252){check(k===r.length);return r}
 check(!n||o<=k)
 while(n--){r[k]=r[k-o];k++}
 }throw Error('Truncated RefPack')
}
function pack(d){
 const N=d.length,arr=()=>new Int32Array(N+1),cost=arr().fill(1e8),prev=arr(),dist=arr(),lit=arr(),head=new Int32Array(1<<18).fill(-1),chain=arr();
 cost[0]=0
 for(let i=0;i<N;i++){
 for(let n=4;n<=112&&i+n<=N;n+=4){
 if(cost[i]+1+n<cost[i+n]){cost[i+n]=cost[i]+1+n;prev[i+n]=i;dist[i+n]=0}}
 let pos=i;for(let l=1;l<=3&&l<=i;l++)if(cost[i-l]+l<cost[pos]+i-pos)pos=i-l
 let hash=(d[i]*65599+d[i+1]*257+d[i+2])&262143
 let j=chain[i]=head[hash];head[hash]=i
 let best=2
 for(let tries=0;j>=0&&i-j<=131072&&tries++<128;j=chain[j]){
 if(d[i+best]!==d[j+best])continue
 let n=0;while(n<1028&&i+n<N&&d[i+n]==d[j+n])n++
 let o=i-j
 for(let m=Math.max(best+1,o<=1024?3:o<=16384?4:5);m<=n;m++){
 let c=cost[pos]+i-pos+(m<=10&&o<=1024?2:m<=67&&o<=16384?3:4)
 if(c<cost[i+m]){cost[i+m]=c;prev[i+m]=pos;dist[i+m]=o;lit[i+m]=i-pos}
 }
 best=Math.max(best,n);if(best>=1028||best+i==N)break
 }
 }
 let end=N;for(let l=1;l<=3&&l<=N;l++)if(cost[N-l]+l<cost[end]+N-end)end=N-l
 let path=[];for(let k=end;k;k=prev[k])path.push(k)
 let out=[16,251,N>>16,N>>8,N]
 for(let k of path.reverse()){
 let p=prev[k],o=dist[k]-1,l=lit[k],m=k-p-l;
 if(o<0){out.push(223+(k-p)/4,...d.subarray(p,k));continue}
 if(m<=10&&o<1024)out.push(((o>>8)<<5)|((m-3)<<2)|l,o)
 else if(m<=67&&o<16384)out.push(128+m-4,(l<<6)|(o>>8),o)
 else out.push(192|((o>>16)<<4)|(((m-5)>>8)<<2)|l,o>>8,o,m-5)
 out.push(...d.subarray(p,p+l))
 }
 out.push(252+N-end,...d.subarray(end))
 let b=new Uint8Array(out),r=unpack(b);check(r.length===N&&r.every((x,i)=>x===d[i]),'Compression failed');return b
}
const slots=Array.from({length:14},(_,i)=>i+1)
// Low bits of each AI lane point, by lane: 2 lets a rider step to the next higher lane, 1 to the next
// lower one. Stock courses mostly use these, see ENGINE-NOTES "How AI riders pick a lane".
const laneFlags=[2,3,3,1]
const presets={1:[[-6400,-4352,1088,224],[-7296,-2816,960,160],[-7552,-2048,832,-80]],9:[[-1152,-5632,1024,232],[-1152,-2560,896,184],[-1280,-1024,896,240]]}
const sha='59f89f75943f2eb2fff16748444c71a856d57f29c045502f4b460eb172ab6881'
function sector(d){
 check(d[15]==2&&!(d[18]&32),'Expected Mode 2 Form 1')
 let crc=0
 for(let i=16;i<2072;i++){
 crc^=d[i];for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xd8018001:0)
 }
 view(d).setUint32(2072,crc,true)
 let hdr=d.slice(12,16);d.fill(0,12,16)
 for(let [major,minor,mult,step,start] of [[86,24,2,86,2076],[52,43,86,88,2248]]){
 for(let m=0;m<major;m++){
 let pos=(m>>1)*mult+(m&1),a=0,b=0;
 for(let j=0;j<minor;j++){
 let c=d[12+pos];pos=(pos+step)%(major*minor);b^=c;a=gf[a^c]
 }
 a=inv[gf[a]^b];d[start+m]=a;d[start+m+major]=a^b
 }}
 d.set(hdr,12)
}
const gf=[],inv=[]
for(let i=0;i<256;i++){gf[i]=(i<<1)^((i&128)?285:0);inv[i^gf[i]]=i}
