import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
const read = (file) => readFileSync(file, 'utf8')
const cfg = JSON.parse(read('.agentos/config.json'))
assert.equal(cfg.project, 'nitro-x')
assert.equal(cfg.profile, 'frontend')
assert.equal(cfg.version, '1.0.0')
assert.match(cfg.revision, /^[a-f0-9]{40}$/)
assert.deepEqual(cfg.gates, [1, 2, 3, 5, 7])
assert.deepEqual(cfg.reserved, [6, 8])
assert.deepEqual(cfg.reviews, [
  'Architecture',
  'Networking',
  'Physics',
  'Game AI',
  'Performance',
  'UI',
  'QA',
  'Security',
  'Documentation',
])
const workflow = read(cfg.workflow),
  reports = read(cfg.reports),
  mobile = read('docs/phase-4.md'),
  prior = read('docs/phase-3.md')
assert(read(cfg.entry).includes(cfg.workflow) && workflow.includes(cfg.revision))
assert(read('.agentos/LICENSE').includes('2026 AgentOS Template Contributors'))
for (const file of [
  cfg.state,
  'docs/architecture.md',
  'docs/roadmap.md',
  'docs/performance.md',
  'docs/assets.md',
  'README.md',
])
  assert(read(file).length > 200, file)
for (const gate of [...cfg.gates, ...cfg.reserved]) {
  const key = 'QG-00' + gate
  assert(workflow.includes(key), key)
  if (cfg.gates.includes(gate)) assert(reports.includes(key), key + ' evidence missing')
}
for (const review of cfg.reviews)
  assert(workflow.includes('| ' + review + ' ') && reports.includes('### ' + review), review)
for (const [prefix, count] of [
  ['G', 18],
  ['A', 12],
  ['M', 20],
  ['P', 31],
])
  for (let n = 1; n <= count; n++) {
    const key = prefix + String(n).padStart(2, '0')
    const matrix = prefix === 'P' ? reports : prefix === 'M' ? mobile : prior
    const rows = matrix.split('\n').filter((line) => line.startsWith('| ' + key + ' '))
    assert.equal(rows.length, 1, key)
    const cells = rows[0]
      .split('|')
      .slice(1, -1)
      .map((s) => s.trim())
    assert(
      cells.length === 5 && cells.every((s) => s.length > 1) && !cells.includes('Pending'),
      key,
    )
  }
assert(read('.github/workflows/ci.yml').includes('npm run verify'))
assert(JSON.parse(read('package.json')).scripts.verify.includes('npm run agentos'))
for (const file of readdirSync('dist', { recursive: true })) {
  assert(!/agentos|\.pyc?$|harness_engine|raptors-way/i.test(file), file)
  if (/\.(js|html|css|json)$/.test(file))
    assert(!/agentos|raptors-way|harness_engine|QG-00[1-8]/i.test(read('dist/' + file)), file)
}
console.log(
  'Workflow structure, gate references, 81 scope rows and dist isolation checked. Review the cited evidence separately.',
)
