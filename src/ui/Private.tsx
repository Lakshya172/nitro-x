import { useEffect, useRef, useState } from 'react'
import { Session } from '../multiplayer/session'
import { active, normalize, seats } from '../multiplayer/contracts'
import { directory, service, configured } from '../multiplayer/firebase'
import { circuit } from '../game/grounds'
import { Drive } from './Drive'
import { finishes, useDisplay } from './store'
import './private.css'

const track = circuit.frames
  .filter((_, i) => i % 5 === 0)
  .map((f) => f.z + ',' + f.x)
  .join(' ')
const paints = finishes.map((f) => f[1])
function Garage({ value, select }: { value: number; select: (i: number) => void }) {
  return (
    <div className="paints" role="group" aria-label="Paint finish">
      {finishes.map(([name, color], i) => (
        <button
          key={name}
          type="button"
          aria-label={name}
          title={name}
          aria-pressed={value === i}
          onClick={() => select(i)}
        >
          <i style={{ background: color }} />
        </button>
      ))}
      <small>{finishes[value]![0]}</small>
    </div>
  )
}
export default function Private({ exit }: { exit: () => void }) {
  const session = useRef<Session | undefined>(undefined)
  const [join, change] = useState(false)
  const [code, enter] = useState('')
  const [name, setName] = useState('Driver')
  const [paint, setPaint] = useState(() =>
    paints.findIndex((p) => p === useDisplay.getState().color),
  )
  const [busy, wait] = useState(false)
  const [message, report] = useState('')
  const [copy, copied] = useState('Copy code')
  const [, refresh] = useState(0)
  const current = useRef(0)
  useEffect(
    () => () => {
      current.current++
      session.current?.close()
    },
    [],
  )
  const [s, setSession] = useState<Session>()
  const connect = async () => {
    if (busy) return
    wait(true)
    report('')
    const attempt = ++current.current
    let db: Awaited<ReturnType<typeof directory>> | undefined
    const timer = setTimeout(() => {
      if (attempt !== current.current || session.current) return
      current.current++
      void db?.dispose()
      wait(false)
      report('Room service timed out. Check your network or local emulators.')
    }, 15000)
    try {
      if (join) normalize(code)
      if (!window.RTCPeerConnection) throw Error('This browser needs WebRTC support.')
      db = await directory()
      if (current.current !== attempt) {
        await db.dispose()
        return
      }
      const room = await db.enter(join ? code : null, name.trim(), paint)
      if (current.current !== attempt) {
        await db.dispose()
        return
      }
      let selected = false
      const link = new Session(db, room, paints, () => {
        if (current.current !== attempt) return
        if (!selected && link.local) {
          selected = true
          const used = active(link.players)
            .filter((k) => k !== room.seat)
            .map((k) => link.players[k]!.paint)
          if (used.includes(paint))
            void link.edit({ paint: paints.findIndex((_, i) => !used.includes(i)) })
        }
        refresh((n) => n + 1)
      })
      session.current = link
      setSession(link)
      link.open()
    } catch (e) {
      if (current.current === attempt) {
        void db?.dispose()
        report(
          e instanceof Error && !/firebase|http/i.test(e.message)
            ? e.message
            : 'Room connection failed. Check the service configuration.',
        )
      }
    } finally {
      clearTimeout(timer)
      if (current.current === attempt) wait(false)
    }
  }
  if (s?.settings && !s.error) return <Drive settings={s.settings} online={s} exit={exit} />
  const count = s ? active(s.players).length : 0
  return (
    <main className="private">
      <section aria-label="Private Race">
        <div className="venue">
          <div className="logo">
            <img src={import.meta.env.BASE_URL + 'mark.svg'} alt="" />
            NITRO-<em>X</em>
          </div>
          <div>
            <small>Neon City &nbsp; / &nbsp; Circuit 01</small>
            <h1>
              Private <em>Race</em>
            </h1>
          </div>
          <svg viewBox="-569 -50 826 507" aria-label="Neon City track layout">
            <polygon points={track} stroke="#c8ff8e" strokeWidth="40" opacity=".13" />
            <polygon points={track} stroke="#b5ff28" strokeWidth="11" />
            <circle cx="-13" cy="0" r="20" fill="white" />
          </svg>
          {s && !s.error ? (
            <div className="invite">
              <div>
                <small>Room code</small>
                <b data-code="">{s.room.code}</b>
              </div>
              <button
                onClick={() =>
                  navigator.clipboard
                    ? void navigator.clipboard.writeText(s.room.code).then(
                        () => copied('Copied'),
                        () => copied('Select code'),
                      )
                    : copied('Select code')
                }
              >
                {copy}
              </button>
            </div>
          ) : (
            <small>02 – 04 drivers &nbsp; / &nbsp; {service}</small>
          )}
        </div>
        <div className="room">
          {s?.error ? (
            <>
              <h2>Session ended</h2>
              <p role="alert">{s.error}</p>
            </>
          ) : s ? (
            s.local && s.meta ? (
              <>
                <div className="row">
                  <h2>Starting grid</h2>
                  <strong>{count} / 4</strong>
                </div>
                <div className="seats">
                  {seats.map((id) => {
                    const driver = s.players[id],
                      mine = id === s.room.seat
                    const status = mine
                      ? 'connected'
                      : (s.peers.get(id)?.status ?? (driver?.pulse ? 'online' : 'offline'))
                    return (
                      <div key={id} data-seat={id} className={driver ? 'occupied' : ''}>
                        <i style={{ background: driver ? paints[driver.paint] : '#373c43' }} />
                        {driver ? (
                          <>
                            <div>
                              <b>
                                {driver.name}
                                {mine ? ' · You' : ''}
                              </b>
                              <small>
                                {id === 's0' ? 'Host' : 'Guest'} · {finishes[driver.paint]![0]} ·{' '}
                                {status}
                              </small>
                            </div>
                            <span className={driver.ready ? 'lit' : ''}>
                              {driver.ready ? 'Ready' : 'Not ready'}
                            </span>
                          </>
                        ) : (
                          <small>Available seat</small>
                        )}
                      </div>
                    )
                  })}
                </div>
                <div className="durations">
                  <small>Duration</small>
                  {([1, 3, 5, 10] as const).map((m) => (
                    <button
                      key={m}
                      disabled={!s.host || s.starting}
                      aria-pressed={m === s.meta!.minutes}
                      onClick={() => void s.duration(m)}
                    >
                      {m} min
                    </button>
                  ))}
                </div>
                <Garage
                  value={s.local.paint}
                  select={(paint) => void s.edit({ paint, ready: false })}
                />
                {s.notice && <div role="alert">{s.notice}</div>}
                <div className="row">
                  <button
                    className="primary"
                    disabled={s.starting || !s.connected}
                    aria-pressed={s.local.ready}
                    onClick={() => void s.edit({ ready: !s.local!.ready })}
                  >
                    {s.local.ready ? 'Unready' : 'Ready'}
                  </button>
                  {s.host && (
                    <button className="primary" disabled={!s.ready} onClick={() => void s.start()}>
                      Start race
                    </button>
                  )}
                </div>
              </>
            ) : (
              <span>Connecting…</span>
            )
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void connect()
              }}
            >
              <div className="tabs">
                {['Create room', 'Join by code'].map((item, i) => (
                  <button
                    type="button"
                    disabled={busy}
                    key={item}
                    aria-pressed={join === !!i}
                    onClick={() => {
                      change(!!i)
                      report('')
                    }}
                  >
                    {item}
                  </button>
                ))}
              </div>
              <label>
                Driver name
                <input
                  autoComplete="off"
                  value={name}
                  maxLength={16}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </label>
              {join ? (
                <label>
                  Room code
                  <input
                    required
                    placeholder="ABC234"
                    autoComplete="off"
                    maxLength={24}
                    value={code}
                    onChange={(e) => enter(e.target.value.toUpperCase())}
                  />
                </label>
              ) : (
                <p>
                  Share a six-character code with your friends. As host, keep this tab open until
                  the race ends.
                </p>
              )}
              <Garage value={paint} select={setPaint} />
              {message && <div role="alert">{message}</div>}
              <button className="primary" disabled={!configured || busy}>
                {busy ? 'Connecting…' : join ? 'Join room' : 'Create private room'}
              </button>
            </form>
          )}
          <button className="back" onClick={exit}>
            {s && !s.error ? (s.host ? 'Close room' : 'Leave room') : 'Back to menu'}
          </button>
        </div>
      </section>
    </main>
  )
}
