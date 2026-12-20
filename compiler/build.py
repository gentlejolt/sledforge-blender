#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""Join the compiler sources into sledforge/engine.cjs and pack the add-on ZIP.

The sources share one scope and load in this order:
  base      disc sectors, checksums and RefPack compression
  props     breakable models, their textures and placement
  shapes    trail profiles and terrain shaping
  flow      course bends, collision editing and archive rebuilding
  model     reading courses, generating terrain, the main compile()
  paint     texture, lighting and grip painting
  rebuild   courses whose snow mesh was replaced
  report    warnings about tracks that compile but ride badly
  minimap   the course map on the race screen and where its rider dots go
  patch     sharing a track as a small file
  bridge    the JSON interface used by Blender
"""
from pathlib import Path
import subprocess,zipfile
PARTS='base props shapes flow model paint rebuild report minimap patch bridge'.split()
ROOT=Path(__file__).resolve().parent.parent
ADDON=ROOT/'sledforge'

def build():
    sources=[(ROOT/'compiler'/(name+'.cjs')) for name in PARTS]
    engine=ADDON/'engine.cjs'
    engine.write_text('\n'.join(p.read_text(encoding='utf-8') for p in sources if p.exists()),encoding='utf-8')
    subprocess.run(['node','--check',str(engine)],check=True)
    (ROOT/'dist').mkdir(exist_ok=True)
    archive=ROOT/'dist'/'SledForge-Blender.zip'
    with zipfile.ZipFile(archive,'w',zipfile.ZIP_DEFLATED) as z:
        for p in [ROOT/'LICENSE',ROOT/'GUIDE.md',*sorted(ADDON.glob('*.py')),engine]:z.write(p,'sledforge/'+p.name)
    return archive

if __name__=='__main__':print('Built',build().relative_to(ROOT))
