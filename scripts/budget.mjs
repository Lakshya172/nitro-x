import { readFileSync, readdirSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
const assets = readdirSync('dist/assets')
const js = assets.filter((name) => name.endsWith('.js'))
const bytes = js.reduce(
  (sum, name) => sum + gzipSync(readFileSync('dist/assets/' + name)).length,
  0,
)
console.log('Showroom JS (gzip):', bytes, 'bytes')
if (!js.length || bytes > 250 * 1024) throw Error('Expected at most 250 KiB of compressed JS')
