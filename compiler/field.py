# SPDX-License-Identifier: GPL-3.0-or-later
# Blender-only mesh, box table and collision field. Preserve the web editor's defaults.
def expand(src):
    swaps={
      'W=43,H=42':'W=id===12?37:55,H=gridRows,sx=26244/(W-1),sz=25116/(H-1)',
      '-6144+i*352,z=-7168+j*352':'-13122+Math.round(i*sx),z=-12558+Math.round(j*sz)',
      '(x+6144)/352':'(x+13122)/sx','(z+7168)/352':'(z+12558)/sz',
      'a/42':'a/gridRows','a%42':'a%gridRows','i/42':'i/gridRows','i%42':'i%gridRows',
      'new Uint8Array(7392)':'new Uint8Array(12+4*54*52)',
      '-8704,-3584,-9728,41,1,45':'-13824,-3584,-13312,54,1,52',
      'length:1845':'length:54*52','(x+8704)/512)*45+Math.floor((z+9728)':'(x+13824)/512)*52+Math.floor((z+13312)',
      'x>=-5950&&x<=8400&&z>=-6940&&z<=7050':'Math.abs(x)<=12000&&Math.abs(z)<=11400',
      'x< -6144||x>8640||z< -7168||z>7264':'Math.abs(x)>13122||Math.abs(z)>12558',
      'Object.assign(raw,writeMesh(G))':'''Object.assign(raw,writeMesh(G))
 C.W=216; C.size=216*208; C.x=-13568; C.z=-13056
 raw.clx=new Uint8Array(24+2*C.size)
 ;[53,51,C.x,C.z,C.size].forEach((v,i)=>view(raw.clx).setInt32(4*i,v,true))'''
    }
    for key,value in swaps.items():
        assert key in src,key
        src=src.replace(key,value)
    return src
