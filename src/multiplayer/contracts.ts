import type { RaceSettings, DriverInput } from '../game/contracts'

export interface Room {
  code: string
  hostId: string
  settings: RaceSettings
  expiresAtMs: number
}
export interface RoomDirectory {
  create(settings: RaceSettings): Promise<Room>
  join(code: string, signal: AbortSignal): Promise<Room>
  match(settings: RaceSettings, signal: AbortSignal): Promise<Room>
  leave(code: string): Promise<void>
}
export type Packet<State> =
  | { type: 'input'; sequence: number; tick: number; input: DriverInput }
  | { type: 'snapshot'; tick: number; acknowledged: number; state: State }
  | { type: 'clock'; sentMs: number; hostMs: number; startTick: number }
  | { type: 'disconnect'; reason: string }
export interface Transport<State> {
  connect(room: Room, signal: AbortSignal): Promise<void>
  send(peerId: string, packet: Packet<State>, delivery: 'reliable' | 'latest'): void
  subscribe(receive: (peerId: string, packet: Packet<State>) => void): () => void
  close(): void
}
