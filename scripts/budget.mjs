import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
const graph = JSON.parse(readFileSync('dist/.vite/manifest.json', 'utf8'))
function dependencies(key, seen = new Set()) {
  if (!seen.has(key)) {
    seen.add(key)
    for (const child of graph[key].imports ?? []) dependencies(child, seen)
  }
  return seen
}
const showroom = dependencies('src/engine/showroom.ts', dependencies('index.html'))
const drive = dependencies('src/engine/drive.ts')
for (const key of drive)
  for (const child of graph[key].dynamicImports ?? []) {
    if (!showroom.has(key)) dependencies(child, drive)
  }
if (!Array.from(drive).some((key) => key.includes('rapier3d-compat')))
  throw Error('Missing lazy physics entry')
if (showroom.has('src/engine/drive.ts')) throw Error('Test Drive must load on demand')
for (const key of showroom) drive.delete(key)
function check(label, set, maxKiB) {
  let bytes = 0
  for (const key of set) bytes += gzipSync(readFileSync('dist/' + graph[key].file)).length
  console.log(label, 'JS (gzip):', bytes, 'bytes')
  if (!bytes || bytes > maxKiB * 1024) throw Error(label + ' exceeded its compressed budget')
}
check('Showroom', showroom, 250)
check('Extra Test Drive', drive, 1750)
const privateRace = dependencies('src/ui/Private.tsx')
for (const key of showroom) privateRace.delete(key)
if (showroom.has('src/ui/Private.tsx')) throw Error('Private rooms must load on demand')
check('Private lobby', privateRace, 115)
