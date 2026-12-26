// Local-only A/B experiment. Serve two forms of the exact installed package from
// memory. Neither variant modifies node_modules or the production Vite build.
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'

const moduleUrl = import.meta.resolve('@dimforge/rapier3d-compat')
const source = readFileSync(new URL(moduleUrl), 'utf8')
const wasm = readFileSync(new URL('rapier_wasm3d_bg.wasm', moduleUrl))
const payload = '.toByteArray("' + wasm.toString('base64') + '").buffer'
const start = source.indexOf(payload)
assert(start > 0, 'Recheck experiment against the installed glue')
const prefix = source.slice(0, start).replace(/[\w$]+$/, '')
assert(prefix.endsWith('module_or_path:'))
const split =
  prefix + 'new URL("./module.wasm",import.meta.url)' + source.slice(start + payload.length)
const assets = new Map([
  ['embedded.mjs', gzipSync(source)],
  ['split.mjs', gzipSync(split)],
  ['module.wasm', gzipSync(wasm)],
])
const server = createServer((req, res) => {
  const file = req.url.split('/').at(-1)
  if (file === '') {
    res
      .writeHead(200, { 'Content-Type': 'text/html' })
      .end('<!doctype html><title>Physics loading</title>')
    return
  }
  const data = assets.get(file)
  if (!data) {
    res.writeHead(404).end()
    return
  }
  res
    .writeHead(200, {
      'Cache-Control': 'public,max-age=3600',
      'Content-Type': file.endsWith('.wasm') ? 'application/wasm' : 'text/javascript',
      'Content-Encoding': 'gzip',
      'Content-Length': data.length,
    })
    .end(data)
})
const browser = await chromium.launch({ channel: 'chrome' })
try {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  console.log(
    browser.version(),
    Array.from(assets, ([k, v]) => [k, v.length]),
  )
  for (let trial = 0; trial < 5; trial++)
    for (const variant of trial % 2 ? ['split', 'embedded'] : ['embedded', 'split']) {
      const page = await browser.newPage()
      for (const cache of ['cold', 'warm']) {
        await page.goto('http://127.0.0.1:' + server.address().port + '/nitro-x/')
        const stats = await page.evaluate(async (variant) => {
          const start = performance.now()
          const { default: api } = await import('./' + variant + '.mjs')
          const imported = performance.now()
          await api.init()
          const world = new api.World({ x: 0, y: -9.81, z: 0 })
          const body = world.createRigidBody(api.RigidBodyDesc.dynamic().setTranslation(0, 10, 0))
          world.createCollider(api.ColliderDesc.ball(0.5), body)
          world.timestep = 1 / 60
          for (let i = 0; i < 60; i++) world.step()
          const y = body.translation().y
          world.free()
          const total = performance.now() - start
          const transfer = performance
            .getEntriesByType('resource')
            .filter((r) => /mjs|wasm/.test(r.name))
            .map((r) => r.transferSize)
          return { importMs: imported - start, total, y, transfer }
        }, variant)
        assert(stats.y > 4 && stats.y < 6, String(stats.y))
        console.log(JSON.stringify({ trial, variant, cache, ...stats }))
      }
      await page.close()
    }
} finally {
  server.close()
  await browser.close()
}
