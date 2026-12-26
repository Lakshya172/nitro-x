import type { DriverInput } from '../game/contracts'
export interface InputSource {
  sample(target: DriverInput): void
  reset(): void
  dispose(): void
}
