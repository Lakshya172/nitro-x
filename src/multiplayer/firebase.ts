import { initializeApp, deleteApp } from 'firebase/app'
import {
  initializeAuth,
  connectAuthEmulator,
  signInAnonymously,
  inMemoryPersistence,
} from 'firebase/auth'
import {
  getDatabase,
  connectDatabaseEmulator,
  ref,
  get,
  set,
  onValue,
  onDisconnect,
  remove,
  update,
  serverTimestamp,
  goOffline,
} from 'firebase/database'
import {
  expired,
  normalize,
  reserve,
  randomId,
  seats,
  type Meta,
  type RoomDirectory,
  type Signaling,
  type Room,
} from './contracts'

const local =
  ['127.0.0.1', 'localhost'].includes(location.hostname) &&
  (!import.meta.env.VITE_FIREBASE_PROJECT_ID ||
    new URLSearchParams(location.search).has('emulator'))
const config = local
  ? {
      projectId: 'demo-nitro-x',
      apiKey: 'local-emulator',
      databaseURL: 'https://demo-nitro-x-default-rtdb.firebaseio.com',
    }
  : {
      projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
      apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
      databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL,
    }
export const configured = !!(config.apiKey && config.projectId && config.databaseURL)
export const service = local
  ? 'Local emulators'
  : configured
    ? 'Private network'
    : 'Private rooms require Firebase configuration.'
export async function directory(): Promise<RoomDirectory & Signaling> {
  if (!configured) throw Error(service)
  const app = initializeApp(config, 'private-' + crypto.randomUUID())
  const auth = initializeAuth(app, { persistence: inMemoryPersistence })
  if (local) connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  const db = getDatabase(app)
  if (local) connectDatabaseEmulator(db, '127.0.0.1', 9000)
  const at = (code: string, path = '') => ref(db, 'rooms/' + code + '/' + path)
  const offset = ref(db, '.info/serverTimeOffset')
  let shift = 0
  const unsubscribe = onValue(offset, (s) => {
    shift = Number(s.val()) || 0
  })
  const now = () => Date.now() + shift
  const dispose = async () => {
    unsubscribe()
    goOffline(db)
    await deleteApp(app)
  }
  let uid: string
  try {
    uid = (await signInAnonymously(auth)).user.uid
  } catch {
    await dispose()
    throw Error(
      local
        ? 'Start the local Auth and Database emulators first.'
        : 'Anonymous sign-in unavailable. Try again.',
    )
  }
  const ts = serverTimestamp
  const claim = async (action: Promise<void>) => {
    try {
      await action
      return true
    } catch (e) {
      if (!/permission.denied/i.test(String(e))) throw e
      return false
    }
  }
  const player = (room: Room) => at(room.code, 'players/' + room.seat)
  return {
    now,
    dispose,
    async enter(raw, name, paint) {
      if (!/^[A-Za-z0-9][A-Za-z0-9 _-]{0,15}$/.test(name))
        throw Error('Use 1–16 letters, digits, spaces, underscores or dashes.')
      const make = (epoch: number) => ({ uid, name, paint, pulse: ts(), epoch, ready: false })
      if (raw === null) {
        const epoch = randomId()
        const code = await reserve(async (code) =>
          claim(
            set(at(code), {
              meta: {
                host: uid,
                created: ts(),
                expires: now() + 1795000,
                beat: ts(),
                minutes: 3,
                locked: false,
                epoch,
              },
              players: { s0: make(epoch) },
            }),
          ),
        )
        return { uid, code, seat: 's0', epoch }
      }
      const code = normalize(raw)
      const meta = (await get(at(code, 'meta'))).val() as Meta | null
      if (!meta) throw Error('Room not found. Check the code.')
      if (expired(meta, now())) {
        await remove(at(code)).catch(() => {})
        throw Error('This room has expired.')
      }
      if (meta.locked) throw Error('This race has already started.')
      for (const seat of seats.slice(1)) {
        if (await claim(set(at(code, 'players/' + seat), make(meta.epoch))))
          return { uid, code, seat, epoch: meta.epoch }
      }
      throw Error('Room is full or has just started.')
    },
    watch(room, meta, players, lost) {
      const { code, epoch, seat } = room
      const fail = () => lost('Room closed or session expired.')
      const presence = onDisconnect(at(code, 'players/' + seat + '/pulse'))
      let connected = false
      const beat = () => {
        if (!connected) return
        const values: Record<string, unknown> = { ['players/' + seat + '/pulse']: ts() }
        if (seat === 's0') values['meta/beat'] = ts()
        void update(at(code), values).catch(fail)
      }
      const stops = [
        onValue(
          at(code, 'meta'),
          (s) => {
            const m = s.val() as Meta | null
            if (!m || m.epoch !== epoch || expired(m, now())) {
              fail()
              return
            }
            meta(m)
          },
          fail,
        ),
        onValue(
          at(code, 'players'),
          (s) => {
            const list = s.val()
            if (!list || list[seat]?.uid !== uid || list[seat]?.epoch !== epoch) {
              fail()
              return
            }
            players(list)
          },
          fail,
        ),
        onValue(ref(db, '.info/connected'), (s) => {
          connected = !!s.val()
          if (connected) void presence.set(0).then(beat).catch(fail)
        }),
      ]
      const timer = setInterval(beat, 8000)
      return () => {
        clearInterval(timer)
        connected = false
        stops.forEach((stop) => stop())
        void presence.cancel().catch(() => {})
      }
    },
    edit: (room, values) => update(player(room), { ...values, pulse: ts() }),
    configure: (room, values) => update(at(room.code, 'meta'), { ...values, beat: ts() }),
    evict: (room, slot) => remove(at(room.code, 'players/' + slot)),
    clean: (room, slot, guest) => remove(at(room.code, 'wire/' + slot + '/' + guest)),
    async leave(room) {
      if (room.seat === 's0') await remove(at(room.code))
      else {
        await remove(at(room.code, 'wire/' + room.seat + '/' + uid + '/answer')).catch(() => {})
        await remove(player(room))
      }
    },
    listen(room, slot, remote, receive) {
      const key = room.seat === 's0' ? 'answer' : 'offer'
      return onValue(
        at(room.code, 'wire/' + slot + '/' + (room.seat === 's0' ? remote : uid) + '/' + key),
        (s) => {
          const v = s.val()
          if (v?.to === uid && v.epoch === room.epoch && now() - v.at < 25000) receive(v)
        },
        () => {},
      )
    },
    post(room, slot, to, serial, sdp) {
      const key = room.seat === 's0' ? 'offer' : 'answer'
      return set(
        at(room.code, 'wire/' + slot + '/' + (room.seat === 's0' ? to : uid) + '/' + key),
        { from: uid, to, serial, epoch: room.epoch, at: ts(), sdp },
      )
    },
  }
}
