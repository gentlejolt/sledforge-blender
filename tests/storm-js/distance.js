// SLUS 37b08. The largest component carries full weight.
export function distance(x,y,z){
 x=Math.abs(x);y=Math.abs(y);z=Math.abs(z)
 const m=Math.max(x,y,z)
 return m+((x+y+z-m)>>2)
}

