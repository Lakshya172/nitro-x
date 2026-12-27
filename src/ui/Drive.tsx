import type { Session } from '../multiplayer/session'
import type { GridSettings } from '../game/contracts'
import type { Result } from '../game/race'
import './race.css'
import { useEffect, useRef, useState } from 'react'
import { preferences, type Preference } from '../config/quality'
import { useDisplay } from './store'
import type { mountDrive } from '../engine/drive'
import type { Status } from '../engine/showroom'
import './drive.css'
import './mobile.css'

function Controls({ race }: { race: boolean }) {
  return (
    <div className="pads">
      <div>
        <button aria-label="Steer left" data-action="left">
          <svg viewBox="0 0 32 32">
            <path d="M21 5 10 16l11 11" />
          </svg>
        </button>
        <button aria-label="Steer right" data-action="right">
          <svg viewBox="0 0 32 32">
            <path d="M11 5 22 16 11 27" />
          </svg>
        </button>
      </div>
      <div>
        {race && (
          <button data-action="nitro" aria-label="Nitro">
            <svg viewBox="0 0 32 32">
              <path fill="currentColor" d="M15 2 5 18h9l-3 12 16-17H17l5-11z" />
            </svg>
          </button>
        )}
        <button aria-label="Brake" data-action="brake">
          <svg viewBox="0 0 32 32">
            <path d="M4 10h24v12H4zM10 14v4m6-4v4m6-4v4" />
          </svg>
        </button>
        <button aria-label="Accelerate" data-action="accelerate">
          <svg viewBox="0 0 32 32">
            <path d="M9 3h14v26H9zM14 8v16m4-16v16" />
          </svg>
        </button>
      </div>
    </div>
  )
}

export function Drive({
  exit,
  settings,
  online,
}: {
  exit: () => void
  settings?: GridSettings
  online?: Session
}) {
  const [attempt, retry] = useState(0)
  const [rows, finish] = useState<readonly Result[]>()
  const root = useRef<HTMLElement>(null)
  const session = useRef<ReturnType<typeof mountDrive>>(undefined)
  const [status, report] = useState<Status>('loading')
  const quality = useDisplay((s) => s.quality)
  const [stage, setStage] = useState('Loading engine')
  const [paused, pause] = useState(false)
  useEffect(() => {
    let active = true
    document.title = online
      ? 'NITRO-X • Private Race'
      : settings
        ? 'NITRO-X • Solo Race'
        : 'NITRO-X • Test Drive'
    void import('../engine/drive')
      .then(async (engine) => {
        if (!active) return
        setStage('Initializing physics')
        const begin = performance.now()
        await engine.initPhysics()
        performance.clearMeasures('physics-init')
        performance.measure('physics-init', { start: begin })
        if (!active) return
        setStage('Preparing circuit')
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        )
        if (active && root.current)
          session.current = engine.mountDrive(
            root.current,
            useDisplay.getState(),
            report,
            pause,
            settings,
            finish,
            online,
          )
      })
      .catch((error) => {
        console.error(error)
        if (active) report('failed')
      })
    return () => {
      document.title = 'NITRO-X • Showroom'
      active = false
      session.current?.dispose()
      session.current = undefined
    }
  }, [settings, attempt, online])
  return (
    <main className={settings ? 'drive solo' : 'drive'} ref={root}>
      <canvas
        key={attempt}
        aria-label={
          online
            ? 'Private Race on Neon City Circuit 01'
            : settings
              ? 'Solo Race on Neon City Circuit 01'
              : 'Test drive on Neon City Circuit 01'
        }
      />
      <div className="telemetry" hidden={status !== 'ready' || paused || !!rows}>
        {settings && (
          <>
            <div className="standing" role="group" aria-label="Position and lap">
              <b data-rank="" /> / {settings.racers}
              <small>
                Lap <span data-lap="" />
              </small>
            </div>
            <div className="raceTime">
              <small>Time left</small>
              <b data-time="" />
            </div>
            <div data-countdown="" aria-live="polite" />
            <div data-nitro="">
              <span>Nitro</span>
              <b data-charge="" />
              <i />
            </div>
          </>
        )}
        {online && (
          <aside className="network" data-connected={online.connected}>
            <strong>
              {online.connected
                ? (online.host ? 'Host' : 'Guest') + ' · ' + online.latency + ' ms'
                : 'Reconnecting…'}
            </strong>
            {online.round?.display.order.map((r, i) => (
              <span key={r.car.id} className={r.car.id === online.room.seat ? 'mine' : ''}>
                {i + 1} {r.name}
              </span>
            ))}
          </aside>
        )}
        <header>
          <div className="location">
            <img src={import.meta.env.BASE_URL + 'mark.svg'} alt="" />
            <div>
              Neon City <em>01</em>
              <span data-sector="" />
            </div>
          </div>
          <nav aria-label="Driving controls">
            <button
              title="Reset vehicle (R)"
              aria-label="Reset vehicle"
              onClick={() => session.current?.reset()}
            >
              <svg viewBox="0 0 24 24">
                <path d="M8 9H3V4m0 5a9 9 0 1 1 1 8" />
              </svg>
            </button>
            <button
              title="Pause (Esc)"
              aria-label="Pause"
              onClick={() => session.current?.pause(true)}
            >
              <svg viewBox="0 0 24 24">
                <path strokeWidth="4" d="M8 4v16m8-16v16" />
              </svg>
            </button>
          </nav>
        </header>
        <div className="map">
          <svg viewBox="0 0 164 102" aria-label="Neon City circuit map">
            <path data-route="" />
          </svg>
          {settings &&
            Array.from({ length: settings.racers - 1 }, (_, i) => (
              <div key={i} data-rival={i + 1} />
            ))}
          <div data-position="" />
        </div>
        <div className="speedometer">
          <div data-speed="" />{' '}
          <span>
            <b data-gear="" />
            KM/H
          </span>
          <div className="revs" />
        </div>
        <div className="keys">
          <kbd>W</kbd>
          <kbd>A</kbd>
          <kbd>S</kbd>
          <kbd>D</kbd> Drive{' '}
          {settings && (
            <>
              <kbd>Space</kbd> Nitro
            </>
          )}{' '}
          <kbd>R</kbd> Reset <kbd>Esc</kbd> Pause
        </div>
        <Controls race={!!settings} />
        <div className="tip">{settings ? 'Rotate for landscape' : 'Rotate for a wider view'}</div>
        {import.meta.env.DEV && <output data-debug="" />}
      </div>
      {status === 'ready' && paused && !rows && (
        <div className="pause" role="dialog" aria-modal="true" aria-label="Paused">
          <div>
            <small>Neon City / 01</small>
            <h1>{online ? 'Race menu' : 'Paused'}</h1>
            {online && <p>The online race continues while this menu is open.</p>}
            <button className="reset" autoFocus onClick={() => session.current?.pause(false)}>
              Resume
            </button>
            <button
              onClick={() => {
                if (settings && !online) {
                  session.current?.restart()
                  return
                }
                session.current?.reset()
                session.current?.pause(false)
              }}
            >
              {settings && !online ? 'Restart race' : 'Reset vehicle'}
            </button>
            <label className="quality">
              Graphics quality
              <select
                value={quality}
                onChange={(e) => {
                  const next = e.target.value as Preference
                  useDisplay.setState({ quality: next })
                  session.current?.changeQuality(next)
                }}
              >
                {preferences.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </label>
            <button onClick={exit}>{settings ? 'Return to menu' : 'Return to showroom'}</button>
          </div>
        </div>
      )}
      {status === 'ready' && rows && settings && (
        <div role="dialog" aria-modal="true" aria-label="Race results" className="pause results">
          <div>
            <small>
              Neon City 01 &nbsp; / &nbsp; {settings.minutes} min &nbsp; / &nbsp;{' '}
              {settings.mode === 'solo' ? settings.difficulty : 'Private Race'}
            </small>
            <h1>
              Race <em>results</em>
            </h1>
            <table>
              <thead>
                <tr>
                  <th>Pos</th>
                  <th>Driver</th>
                  <th>Laps</th>
                  <th>Lap distance</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr
                    key={row.id}
                    className={row.id === (online?.room.seat ?? 'player') ? 'player' : ''}
                  >
                    <td>{row.rank}</td>
                    <td>{row.name}</td>
                    <td>{row.laps}</td>
                    <td>{Math.floor(row.distance)} m</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="again">
              <button onClick={exit}>Main menu</button>
              {!online && (
                <button className="reset" autoFocus onClick={() => session.current?.restart()}>
                  Rematch
                </button>
              )}
            </div>
          </div>
        </div>
      )}
      {status !== 'ready' && (
        <div className="cover" role="status">
          <div className="logo">
            NITRO-<em>X</em>
          </div>
          {status === 'loading' ? (
            <>
              <div className="load" />
              <small>Neon City / 01</small>
              <span>{stage}…</span>
            </>
          ) : (
            <p>
              {status === 'lost'
                ? 'Graphics connection lost. Waiting for recovery…'
                : status === 'unsupported'
                  ? 'WebGL 2 is unavailable.'
                  : 'Could not load Neon City.'}
            </p>
          )}
          {(status === 'failed' || status === 'unsupported') && (
            <button
              className="reset"
              onClick={() => {
                pause(false)
                finish(undefined)
                report('loading')
                setStage('Loading engine')
                retry((n) => n + 1)
              }}
            >
              Retry
            </button>
          )}
          <button onClick={exit}>{settings ? 'Return to menu' : 'Return to showroom'}</button>
        </div>
      )}
    </main>
  )
}
