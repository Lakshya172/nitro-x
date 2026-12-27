// Loopback-only Firebase Rules integration. No cloud credentials, admin access or bypass tokens.
import { initializeApp, deleteApp } from 'firebase/app'
import { getAuth, connectAuthEmulator, signInAnonymously } from 'firebase/auth'
import {
  getDatabase,
  connectDatabaseEmulator,
  set,
  get,
  ref,
  serverTimestamp as ts,
  update,
  remove,
  goOffline,
} from 'firebase/database'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'

const apps = []
async function client(signIn = true) {
  const app = initializeApp(
    {
      projectId: 'demo-nitro-x',
      apiKey: 'local-emulator',
      databaseURL: 'https://demo-nitro-x-default-rtdb.firebaseio.com',
    },
    randomUUID(),
  )
  const auth = getAuth(app)
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  const db = getDatabase(app)
  connectDatabaseEmulator(db, '127.0.0.1', 9000)
  apps.push({ app, db })
  const id = signIn ? (await signInAnonymously(auth)).user.uid : ''
  return { id, at: (path = '') => ref(db, 'rooms/' + path) }
}
const deny = (promise) => assert.rejects(promise, /permission.denied/i)
const member = (uid, ready = false) => ({
  uid,
  epoch: 42,
  name: 'Driver',
  paint: 1,
  pulse: ts(),
  ready,
})
const create = (uid) => ({
  meta: {
    host: uid,
    epoch: 42,
    beat: ts(),
    created: ts(),
    expires: Date.now() + 1795000,
    locked: false,
    minutes: 3,
  },
  players: { s0: member(uid) },
})
try {
  const [a, b, c, d, e, anon] = await Promise.all([
    client(),
    client(),
    client(),
    client(),
    client(),
    client(false),
  ])
  const random = () => randomUUID().slice(0, 6).toUpperCase().replace(/[01]/g, 'Z')
  const code = random(),
    second = random()
  const root = code + '/'
  const collision = random()
  const claims = await Promise.allSettled([a, b].map((c) => set(c.at(collision), create(c.id))))
  assert.equal(claims.filter((t) => t.status === 'fulfilled').length, 1)
  await remove((claims[0].status === 'fulfilled' ? a : b).at(collision))
  await set(a.at(code), create(a.id))
  await set(b.at(second), create(b.id))
  await deny(set(b.at(code), create(b.id)))
  await deny(get(anon.at(root + 'meta')))
  await deny(get(e.at()))
  await deny(get(e.at(root + 'players')))
  await deny(set(e.at(root + 'players/s4'), member(e.id)))
  await deny(set(e.at(root + 'players/s1'), member(d.id)))
  await deny(update(a.at(root + 'meta'), { locked: true }))
  await deny(set(c.at(root + 'players/s2'), { ...member(c.id), epoch: 41 }))
  await deny(update(c.at(root + 'players'), { s1: member(c.id), s2: member(c.id) }))
  await set(d.at(root + 'players/s2'), member(d.id))
  await deny(set(d.at(root + 'players/s1'), member(d.id)))
  await update(d.at(root + 'players/s2'), { pulse: 0 })
  await remove(a.at(root + 'players/s2'))
  const claim = async (user) => {
    for (const key of ['s1', 's2', 's3']) {
      try {
        await set(user.at(root + 'players/' + key), member(user.id))
        return { user, key }
      } catch (err) {
        assert.match(String(err), /permission.denied/i)
      }
    }
  }
  const winners = (await Promise.all([b, c, d, e].map(claim))).filter(Boolean)
  assert.equal(winners.length, 3)
  assert.equal(new Set(winners.map((w) => w.key)).size, 3)
  const { user, key } = winners[0]
  await deny(update(user.at(root + 'meta'), { minutes: 10 }))
  await deny(remove(user.at(code)))
  await deny(update(user.at(root + 'players/s0'), { ready: true }))
  await deny(update(user.at(root + 'players/' + key), { paint: 30 }))
  await deny(update(user.at(root + 'players/' + key), { name: 'x'.repeat(25) }))
  await deny(set(user.at(root + 'results'), { rank: 1 }))
  const offer = { from: a.id, to: user.id, epoch: 42, serial: 1, at: ts(), sdp: 'candidate' }
  await set(a.at(root + 'wire/' + key + '/' + user.id + '/offer'), offer)
  await deny(set(user.at(root + 'wire/' + key + '/' + user.id + '/offer'), offer))
  await deny(get(winners[1].user.at(root + 'wire/' + key + '/' + user.id)))
  await deny(
    set(user.at(root + 'wire/' + key + '/' + user.id + '/answer'), {
      ...offer,
      from: user.id,
      to: a.id,
      sdp: 'a'.repeat(17000),
    }),
  )
  await set(user.at(root + 'wire/' + key + '/' + user.id + '/answer'), {
    ...offer,
    from: user.id,
    to: a.id,
  })
  await update(a.at(root + 'meta'), { minutes: 1, beat: ts() })
  await update(a.at(root + 'players/s0'), { ready: true })
  await deny(update(a.at(root + 'meta'), { locked: true }))
  for (const w of winners) await update(w.user.at(root + 'players/' + w.key), { ready: true })
  await update(a.at(root + 'meta'), { locked: true, beat: ts() })
  await deny(update(user.at(root + 'players/' + key), { ready: false }))
  await deny(update(a.at(root + 'meta'), { minutes: 5 }))
  await deny(update(a.at(root + 'meta'), { locked: false }))
  await remove(user.at(root + 'players/' + key))
  await deny(set(user.at(root + 'players/' + key), member(user.id)))
  await remove(a.at(code))
  assert.equal((await get(b.at(second + '/meta'))).val().host, b.id)
  if (process.argv.includes('--expiry')) {
    await new Promise((resolve) => setTimeout(resolve, 46000))
    await deny(set(c.at(second + '/players/s1'), member(c.id)))
    await remove(c.at(second))
    assert.equal((await get(a.at(second + '/meta'))).exists(), false)
    console.log('Server rejected joining abandoned room and accepted expired room cleanup.')
  } else await remove(b.at(second))
  console.log(
    'Two rooms, four concurrent joiners, identity, bounds, lockdown, scoped signaling and teardown verified.',
  )
} catch (err) {
  console.error(String(err))
  process.exitCode = 1
} finally {
  for (const { app, db } of apps) {
    goOffline(db)
    await deleteApp(app)
  }
}
process.exit(process.exitCode ?? 0)
