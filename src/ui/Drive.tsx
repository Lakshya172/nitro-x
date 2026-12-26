import { useEffect, useRef, useState } from 'react'
import { useDisplay } from './store'
import type { mountDrive } from '../engine/drive'
import type { Status } from '../engine/showroom'
import './drive.css'

function Controls() {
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

export function Drive({ exit }: { exit: () => void }) {
  const root = useRef<HTMLElement>(null)
  const session = useRef<ReturnType<typeof mountDrive>>(undefined)
  const [status, report] = useState<Status>('loading')
  const [paused, pause] = useState(false)
  useEffect(() => {
    let active = true
    document.title = 'NITRO-X • Test Drive'
    void import('../engine/drive')
      .then(async (engine) => {
        if (!active) return
        await engine.initPhysics()
        if (active && root.current)
          session.current = engine.mountDrive(root.current, useDisplay.getState(), report, pause)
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
  }, [])
  return (
    <main className="drive" ref={root}>
      <canvas aria-label="Test drive on the proving ground" />
      <div className="telemetry" hidden={status !== 'ready' || paused}>
        <header>
          <div className="location">
            <img src={import.meta.env.BASE_URL + 'mark.svg'} alt="" />
            Test Drive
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
          <kbd>D</kbd> Drive <kbd>R</kbd> Reset <kbd>Esc</kbd> Pause
        </div>
        <Controls />
        <div className="tip">Rotate for a wider view</div>
        {import.meta.env.DEV && <output data-debug="" />}
      </div>
      {status === 'ready' && paused && (
        <div className="pause" role="dialog" aria-label="Paused">
          <div>
            <small>Test Drive</small>
            <h1>Paused</h1>
            <button className="reset" autoFocus onClick={() => session.current?.pause(false)}>
              Resume
            </button>
            <button
              onClick={() => {
                session.current?.reset()
                session.current?.pause(false)
              }}
            >
              Reset vehicle
            </button>
            <button onClick={exit}>Return to showroom</button>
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
              <small>Preparing test drive</small>
            </>
          ) : (
            <p>
              {status === 'lost'
                ? 'Graphics connection lost. Waiting for recovery…'
                : status === 'unsupported'
                  ? 'WebGL 2 is unavailable.'
                  : 'Could not load the proving ground.'}
            </p>
          )}
          <button onClick={exit}>Return to showroom</button>
        </div>
      )}
    </main>
  )
}
