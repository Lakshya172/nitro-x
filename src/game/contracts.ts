export type RacePhase =
  'setup' | 'loading' | 'grid' | 'countdown' | 'racing' | 'paused' | 'results' | 'rematch'
export interface RaceSettings {
  minutes: 1 | 3 | 5 | 10
  mode: 'solo' | 'private' | 'matchmaking'
  racers: 2 | 3 | 4
  trackId: string
}
export type Difficulty = 'Easy' | 'Medium' | 'Hard'
export interface SoloSettings extends RaceSettings {
  mode: 'solo'
  difficulty: Difficulty
}
export interface DriverInput {
  steer: number
  throttle: number
  brake: number
  nitro: boolean
}
export interface Simulation {
  readonly tick: number
  readonly phase: RacePhase
  step(inputs: ReadonlyMap<string, Readonly<DriverInput>>): void
  dispose(): void
}
export const tuning = {
  stepHz: 60,
  countdownSeconds: 3,
  nitro: {
    initial: 0.3,
    capacity: 1,
    pickup: 0.35,
    fullSeconds: 4,
    speedMultiplier: 1.35,
    respawnSeconds: 8,
    radius: 2.45,
  },
} as const
export interface PrivateSettings extends RaceSettings {
  mode: 'private'
  drivers: readonly { id: string; name: string; paint: string }[]
}
export type GridSettings = SoloSettings | PrivateSettings
