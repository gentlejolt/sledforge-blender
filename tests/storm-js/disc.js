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

// Read only requested data sectors. An input File never leaves the browser.
export class Disc {
  constructor(file) { this.file = file }
  async sectors(start, size) {
    const raw = new Uint8Array(await this.file.slice(start*2352,(start+Math.ceil(size/2048))*2352).arrayBuffer())
    check(raw.length >= Math.ceil(size/2048)*2352,'Incomplete data track')
    const out = new Uint8Array(size)
    for(let i=0,j=24;i<size;i+=2048,j+=2352) out.set(raw.subarray(j,j+Math.min(size-i,2048)),i)
    return out
  }
  async open() {
    const volume = await this.sectors(16,2048)
    check(ascii(volume,1,5)==='CD001','Select the raw 2352-byte data track (Track 01.bin)')
    const root = await this.directory(volume,156)
    check(root.has('SLUS_009.55'),'This build requires the North American SLUS-00955 disc')
    this.root=root
    this.art=await this.directory(root.get('ART'),0)
    return this
  }
  async directory(record,offset) {
    const bytes=await this.read(record.subarray(offset)), entries=new Map()
    for(let i=0;i<bytes.length;){
      const len=bytes[i]
      if(!len){i+=2048-i%2048;continue}
      check(len>=34 && i+len<=bytes.length,'Malformed directory')
      entries.set(ascii(bytes,i+33,bytes[i+32]).split(';')[0],bytes.subarray(i,i+len))
      i+=len
    }
    return entries
  }
  read(record){
    check(record,'Missing file on disc')
    const v=view(record)
    return this.sectors(v.getUint32(2,true),v.getUint32(10,true))
  }
  async program(){
    const bytes=await this.read(this.root.get('SLUS_009.55'))
    check(ascii(bytes,0,8)==='PS-X EXE' && view(bytes).getUint32(16,true)===0x8007db00,'Unsupported program revision')
    return bytes.subarray(2048)
  }
  async course(id){
    const name='LOAD'+String(id).padStart(2,'0')+'.BIG'
    return new Archive(await this.read(this.art.get(name)))
  }
}
export function ascii(bytes,offset,length){return String.fromCharCode(...bytes.subarray(offset,offset+length))}
export class Archive {
  constructor(bytes){
    this.entries=new Map()
    const v=view(bytes)
    check(ascii(bytes,0,4)==='BIGF','Missing BIGF header')
    for(let i=0,k=16;i<v.getUint32(8);i++){
      const offset=v.getUint32(k),length=v.getUint32(k+4),end=bytes.indexOf(0,k+8)
      check(end>=k+8 && end<k+264 && offset+length<=bytes.length,'Invalid BIGF entry')
      this.entries.set(ascii(bytes,k+8,end-k-8).toLowerCase(),bytes.subarray(offset,offset+length))
      k=end+1
    }
  }
  get(name){
    const bytes=this.entries.get(name.toLowerCase())
    check(bytes,'Missing '+name)
    return bytes[0]===16&&bytes[1]===251?unpack(bytes):bytes
  }
}
