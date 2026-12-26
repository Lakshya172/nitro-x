export interface RaceAudio {
  unlock(): Promise<void>
  update(engineRpm: number, boostActive: boolean): void
  suspend(): Promise<void>
  dispose(): Promise<void>
}
