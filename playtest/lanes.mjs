// SPDX-License-Identifier: GPL-3.0-or-later
// Print the starting grid and the four AI lanes of one course on a disc.
import {openAsBlob} from 'node:fs'
import {Disc} from '../tests/storm-js/disc.js'
import {loadCourse} from '../tests/storm-js/course.js'
const disc=await new Disc(await openAsBlob(process.argv[2])).open()
const course=await loadCourse(disc,await disc.program(),+process.argv[3],false)
const xyz=p=>Array.isArray(p)?p.slice(0,3):[p.x,p.y,p.z]
console.log(JSON.stringify({grid:course.grid.map(xyz),lanes:course.lines.map(lane=>lane.map(xyz))}))
