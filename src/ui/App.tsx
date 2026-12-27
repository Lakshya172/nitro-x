import { lazy, Suspense } from 'react'
import type { SoloSettings } from '../game/contracts'
import { Drive } from './Drive'
import { useEffect, useRef, useState } from 'react'
import type { mountShowroom, Status } from '../engine/showroom'
import { preferences, type Preference } from '../config/quality'
import { finishes, useDisplay } from './store'

const Private = lazy(() => import('./Private'))
const Setup = lazy(() => import('./Setup'))
const icons = {
  settings: (
    <>
      <circle cx="12" cy="12" r="3.3" />
      <path d="m9.5 2-.6 2.6-2 .95-2.5-.9L2 8.9l2 1.9v2.4l-2 1.9 2.4 4.25 2.5-.9 2 .95.6 2.6h5l.6-2.6 2-.95 2.5.9 2.4-4.25-2-1.9v-2.4l2-1.9-2.4-4.25-2.5.9-2-.95L14.5 2Z" />
    </>
  ),
  expand: <path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6" />,
  shrink: <path d="M9 3v6H3m12-6v6h6m0 6h-6v6m-6 0v-6H3" />,
  close: <path d="M5 5l14 14M5 19 19 5" />,
  rotate: (
    <>
      <path d="M7 9H2V4m0 5C4 4 8 2 13 3a9 9 0 1 1-9 14" />
    </>
  ),
  mouse: (
    <>
      <rect x="6" y="2" width="12" height="20" rx="6" />
      <path d="M12 6v4" />
    </>
  ),
}
function Icon({ name }: { name: keyof typeof icons }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {icons[name]}
    </svg>
  )
}
function Logo() {
  return (
    <div className="logo">
      <img src={import.meta.env.BASE_URL + 'mark.svg'} alt="" />
      <span>
        NITRO-<em>X</em>
      </span>
    </div>
  )
}
function Settings({ close, reset }: { close: () => void; reset: () => void }) {
  const modal = useRef<HTMLDialogElement>(null)
  const { quality, spin } = useDisplay()
  useEffect(() => {
    modal.current?.showModal()
  }, [])
  return (
    <dialog ref={modal} onClose={close} aria-label="Display settings">
      <div className="row">
        <h2>Display settings</h2>
        <button aria-label="Close" onClick={close}>
          <Icon name="close" />
        </button>
      </div>
      <label className="row">
        Graphics quality
        <select
          value={quality}
          onChange={(e) => useDisplay.setState({ quality: e.target.value as Preference })}
        >
          {preferences.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label className="row">
        Auto-rotate
        <input
          type="checkbox"
          checked={spin}
          onChange={(e) => useDisplay.setState({ spin: e.target.checked })}
        />
      </label>
      <button
        className="reset"
        onClick={() => {
          useDisplay.setState({ spin: false })
          reset()
          close()
        }}
      >
        <Icon name="rotate" />
        Reset camera
      </button>
    </dialog>
  )
}

export function App() {
  const [driving, setDriving] = useState<SoloSettings | boolean | 'private'>(false)
  if (driving === 'private')
    return (
      <Suspense fallback={<div className="cover">Loading private rooms…</div>}>
        <Private exit={() => setDriving(false)} />
      </Suspense>
    )
  return driving ? (
    <Drive
      settings={typeof driving === 'object' ? driving : undefined}
      exit={() => setDriving(false)}
    />
  ) : (
    <Showroom enter={setDriving} />
  )
}
function Showroom({ enter }: { enter: (mode: true | SoloSettings | 'private') => void }) {
  const [setup, configure] = useState(false)
  const resetCamera = useRef<(() => void) | undefined>(undefined)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [state, setState] = useState<Status>('loading')
  const [settings, setSettings] = useState(false)
  const [fullscreen, setFullscreen] = useState(!!document.fullscreenElement)
  const [touch, setTouch] = useState(matchMedia('(pointer: coarse)').matches)
  const [error, setError] = useState('')
  const color = useDisplay((s) => s.color)
  useEffect(() => {
    let active = true,
      view: ReturnType<typeof mountShowroom>
    let unsubscribe: (() => void) | undefined
    const screenChange = () => setFullscreen(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', screenChange)
    void import('../engine/showroom')
      .then(({ mountShowroom }) => {
        if (!active || !canvas.current) return
        view = mountShowroom(canvas.current, useDisplay.getState(), setState)
        if (view) {
          unsubscribe = useDisplay.subscribe(view.update)
          resetCamera.current = view.reset
        }
      })
      .catch(() => {
        if (active) setState('failed')
      })
    return () => {
      active = false
      unsubscribe?.()
      document.removeEventListener('fullscreenchange', screenChange)
      resetCamera.current = undefined
      view?.dispose()
    }
  }, [])
  async function toggleFullscreen() {
    try {
      setError('')
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      setError('Fullscreen is unavailable in this browser.')
    }
  }
  const ready = state === 'ready'
  return (
    <main>
      <canvas
        tabIndex={ready ? 0 : -1}
        ref={canvas}
        onPointerDown={(e) => setTouch(e.pointerType === 'touch')}
        aria-label="Apex GT 3D preview. Drag or use arrow keys to rotate. Home resets the view."
      />
      {ready ? (
        <>
          <header>
            <Logo />
            <nav aria-label="Display controls">
              <span className="status">
                <i />
                Engine online
              </span>
              <button
                aria-label="Display settings"
                title="Display settings"
                onClick={() => setSettings(true)}
              >
                <Icon name="settings" />
              </button>
              {document.fullscreenEnabled && (
                <button
                  aria-label={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                  title={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                  onClick={toggleFullscreen}
                >
                  <Icon name={fullscreen ? 'shrink' : 'expand'} />
                </button>
              )}
            </nav>
          </header>
          {error && (
            <button className="warning" onClick={() => setError('')}>
              {error} ×
            </button>
          )}
          <footer>
            <div className="identity">
              <div className="label">
                <b />
                Showroom <span>/</span> 01
              </div>
              <h1>
                APEX <em>GT</em>
              </h1>
            </div>
            <div className="launch">
              <div className="modes">
                <button onClick={() => configure(true)} className="start">
                  Solo Race
                </button>
                <button className="start practice multiplayer" onClick={() => enter('private')}>
                  Private Race
                </button>
                <button onClick={() => enter(true)} className="start practice">
                  Test Drive{' '}
                  <svg viewBox="0 0 28 24" fill="none" stroke="currentColor" strokeWidth="3">
                    <path d="M4 4l8 8-8 8m10-16 8 8-8 8" />
                  </svg>
                </button>
              </div>
              <div className="hint">
                {!touch && <Icon name="mouse" />}
                {touch ? 'Swipe' : 'Drag'} to rotate
              </div>
            </div>
            <div className="palette">
              <div className="label">Paint finish</div>
              <div role="group" aria-label="Paint finish">
                {finishes.map(([name, value]) => (
                  <button
                    key={value}
                    aria-pressed={color === value}
                    aria-label={name}
                    title={name}
                    onClick={() => useDisplay.setState({ color: value })}
                  >
                    <span style={{ backgroundColor: value }} />
                  </button>
                ))}
              </div>
            </div>
          </footer>
          {setup && (
            <Suspense fallback={<div className="cover">Preparing race setup…</div>}>
              <Setup start={enter} close={() => configure(false)} />
            </Suspense>
          )}
          {settings && (
            <Settings reset={() => resetCamera.current?.()} close={() => setSettings(false)} />
          )}
        </>
      ) : (
        <div className="cover" role="status">
          <Logo />
          {state === 'loading' ? (
            <>
              <div className="load" />
              <small>Initializing showroom</small>
            </>
          ) : (
            <>
              <p>
                {state === 'unsupported'
                  ? 'WebGL 2 is unavailable. Enable hardware acceleration or try a browser with WebGL 2 support.'
                  : state === 'lost'
                    ? 'Graphics connection lost. Waiting for recovery…'
                    : 'The showroom could not start. Check your connection and try again.'}
              </p>
              <button className="reset" onClick={() => window.location.reload()}>
                Retry
              </button>
            </>
          )}
        </div>
      )}
    </main>
  )
}
