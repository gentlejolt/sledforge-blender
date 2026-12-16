// CLX ground sampling, SLUS 0x3f7fc. Coordinates increase downward.
// Keep the three material bits during interpolation, as the game does.
export class Terrain {
  constructor(bytes,program){
    const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
    this.width=d.getInt32(0,true)*4+4
    this.height=d.getInt32(4,true)*4+4
    this.originX=d.getInt32(8,true)-256
    this.originZ=d.getInt32(12,true)-256
    const count=d.getInt32(16,true)
    if(count<this.width*this.height||24+count*2>bytes.length)throw Error('Invalid collision grid')
    this.grid=new Int16Array(bytes.buffer,bytes.byteOffset+20,count)
    this.pairs=new Int16Array(bytes.buffer,bytes.byteOffset+24+count*2,(bytes.length-24-count*2)>>1)
    this.sqrt=new Int16Array(program.buffer,program.byteOffset,program.length/2)
  }
  length(n){
    if(!n||n===-1)return 0
    const shift=Math.clz32(n<0?~n:n)&~1
    const index=(shift>=24?n<<(shift-24):n>>(24-shift))-64
    return (this.sqrt[(0xa8474-0x10000)/2+index]<<((31-shift)>>1))>>>12
  }
  resolve(value,y){
    if(value>=-16384)value=this.grid[(value+16384)*2]
    if(value< -26000){
      const pair=(-26000-value)*2
      value=this.pairs[pair]+192<y-24000?this.pairs[pair+1]:this.pairs[pair]
    }
    return value+24000
  }
  sample(x,y,z,normalize=true,side=null){
    x=(x|0)-this.originX
    z=(z|0)-this.originZ
    const w=this.width
    if(x<0||z<0||x>=(w-1)*128||z>=(this.height-1)*128)return null
    let i=(x>>7)+(z>>7)*w, u=x&127,v=z&127, step=128
    const g=this.grid
    let a=g[i],b=g[i+1],c=g[i+w],d=g[i+w+1]
    // A refined cell stores six samples in two rows, sharing corners
    // on the far edges with neighbouring coarse cells.
    if(a>=-16384){
      const p=(a+16384)*2
      if(u<64 && v<64){a=g[p];b=g[p+1];c=g[p+2];d=g[p+3]}
      else if(u<64){a=g[p+2];b=g[p+3];d=g[p+5]}
      else if(v<64){a=g[p+1];c=g[p+3];d=g[p+4]}
      else {a=g[p+3];b=g[p+4];c=g[p+5]}
      u&=63; v&=63; step=64
    }
    a=this.resolve(a,step===64?this.resolve(g[i],y):y);b=this.resolve(b,y);c=this.resolve(c,y);d=this.resolve(d,y)
    const upper=side??(v<u)
    let nx=(upper?b-a:d-c)*(512/step),nz=(upper?d-b:c-a)*(512/step)
    const height=a+((u*nx+v*nz)>>9)
    let ny=-512
    if(normalize){
      const len=this.length((nx*nx+nz*nz+262144)|0)
      if(len){nx=(nx*4096/len)|0;ny=(ny*4096/len)|0;nz=(nz*4096/len)|0}
    }
    return {height,nx,ny,nz,material:Math.max(b&7,c&7)}
  }
}
