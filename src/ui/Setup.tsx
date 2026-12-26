import { useEffect, useState, useRef } from 'react'
import type { SoloSettings } from '../game/contracts'
import { circuit } from '../game/grounds'
import { useDisplay, finishes } from './store'
import { profiles, type Quality } from '../config/quality'

const path = circuit.frames
  .filter((_, i) => i % 5 === 0)
  .map((f) => f.z + ',' + f.x)
  .join(' ')
function Choices<T extends string | number>({
  label,
  value,
  choices,
  unit = '',
  select,
}: {
  label: string
  value: T
  choices: readonly T[]
  unit?: string
  select: (choice: T) => void
}) {
  return (
    <fieldset>
      <legend>{label}</legend>
      <div>
        {choices.map((option) => (
          <button key={option} aria-pressed={value === option} onClick={() => select(option)}>
            {option}
            {unit}
          </button>
        ))}
      </div>
    </fieldset>
  )
}
export default function Setup({
  start,
  close,
}: {
  start: (settings: SoloSettings) => void
  close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [minutes, time] = useState<SoloSettings['minutes']>(3)
  const [racers, size] = useState<SoloSettings['racers']>(4)
  const [difficulty, level] = useState<SoloSettings['difficulty']>('Medium')
  const { quality, color } = useDisplay()
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  return (
    <dialog ref={dialog} className="setup" onClose={close} aria-label="Solo Race">
      <div className="event">
        <small>
          <img src={import.meta.env.BASE_URL + 'mark.svg'} alt="" /> Solo vs Bots
        </small>
        <h1>
          Solo <em>Race</em>
        </h1>
        <div className="route">
          <svg viewBox="-569 -50 826 507" aria-label="Neon City track layout">
            <polygon points={path} stroke="#8fac72" strokeWidth="36" opacity=".18" />
            <polygon points={path} stroke="#b5ff28" strokeWidth="11" />
            <circle cx="-13" cy="0" r="18" fill="#fff" stroke="#172011" strokeWidth="7" />
          </svg>
        </div>
        <select aria-label="Circuit" defaultValue={circuit.spec.id}>
          <option value={circuit.spec.id}>Neon City · Circuit 01</option>
        </select>
        <small>2.06 km &nbsp; / &nbsp; 5 sectors &nbsp; / &nbsp; Dusk</small>
      </div>
      <div className="options">
        <button aria-label="Close" className="dismiss" onClick={close}>
          ×
        </button>
        <Choices
          label="Race duration"
          choices={[1, 3, 5, 10] as const}
          value={minutes}
          select={time}
          unit=" min"
        />
        <Choices label="Total racers" choices={[2, 3, 4] as const} value={racers} select={size} />
        <Choices
          label="Difficulty"
          choices={['Easy', 'Medium', 'Hard'] as const}
          value={difficulty}
          select={level}
        />
        <div className="finish">
          <fieldset>
            <legend>APEX GT · Paint</legend>
            <div>
              {finishes.map(([name, paint]) => (
                <button
                  key={name}
                  aria-label={name}
                  title={name}
                  aria-pressed={color === paint}
                  onClick={() => useDisplay.setState({ color: paint })}
                >
                  <i style={{ backgroundColor: paint }} />
                </button>
              ))}
            </div>
          </fieldset>
          <label>
            Graphics
            <select
              value={quality}
              onChange={(e) => useDisplay.setState({ quality: e.target.value as Quality })}
            >
              {Object.keys(profiles).map((q) => (
                <option key={q}>{q}</option>
              ))}
            </select>
          </label>
        </div>
        <button
          className="start"
          onClick={() =>
            start({ mode: 'solo', minutes, racers, difficulty, trackId: circuit.spec.id })
          }
        >
          Start race <span aria-hidden="true">»</span>
        </button>
      </div>
    </dialog>
  )
}
