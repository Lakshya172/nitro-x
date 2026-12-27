import type { RaceSettings } from '../game/contracts'
export const seats = ['s0', 's1', 's2', 's3'] as const
export type Seat = (typeof seats)[number]
export interface Player {
  uid: string
  name: string
  paint: number
  ready: boolean
  pulse: number
  epoch: number
}
export type Players = Partial<Record<Seat, Player>>
export interface Meta {
  host: string
  created: number
  expires: number
  beat: number
  minutes: RaceSettings['minutes']
  locked: boolean
  epoch: number
}
export interface Signal {
  from: string
  to: string
  serial: number
  epoch: number
  sdp: string
  at: number
}
export interface Room {
  code: string
  seat: Seat
  epoch: number
  uid: string
}
export interface RoomDirectory {
  now(): number
  enter(code: string | null, name: string, paint: number): Promise<Room>
  watch(
    room: Room,
    meta: (m: Meta) => void,
    players: (p: Players) => void,
    lost: (msg: string) => void,
  ): () => void
  edit(room: Room, update: Partial<Pick<Player, 'ready' | 'paint'>>): Promise<void>
  configure(room: Room, change: Partial<Pick<Meta, 'minutes' | 'locked'>>): Promise<void>
  evict(room: Room, slot: Seat): Promise<void>
  clean(room: Room, slot: Seat, guest: string): Promise<void>
  leave(room: Room): Promise<void>
  dispose(): Promise<void>
}
export interface Signaling {
  listen(room: Room, slot: Seat, remote: string, receive: (s: Signal) => void): () => void
  post(room: Room, slot: Seat, to: string, serial: number, sdp: string): Promise<void>
}
export type LinkState = 'connecting' | 'connected' | 'reconnecting' | 'failed'
export interface Transport {
  send(data: string | ArrayBuffer, ordered?: boolean): boolean
  close(): void
}
export const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const randomId = () => crypto.getRandomValues(new Uint32Array(1))[0] || 1
export const newCode = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => alphabet[n & 31]).join('')
export function normalize(raw: string) {
  const code = raw.replace(/[\s-]/g, '').toUpperCase()
  if (code.length !== 6 || [...code].some((x) => !alphabet.includes(x)))
    throw Error('Enter six letters or digits. Avoid I, O, 0 and 1.')
  return code
}
export async function reserve(claim: (code: string) => Promise<boolean>) {
  for (let i = 0; i < 6; i++) {
    const code = newCode()
    if (await claim(code)) return code
  }
  throw Error('Could not reserve a unique room. Try again.')
}
export const expired = (m: Meta, now: number) => m.expires <= now || m.beat <= now - 45000
export const active = (players: Players) => seats.filter((k) => players[k])
export function canStart(players: Players, connected: (s: Seat) => boolean, now: number) {
  const list = active(players)
  return (
    list.includes('s0') &&
    list.length >= 2 &&
    list.every((s) => players[s]!.ready && players[s]!.pulse > now - 30000 && connected(s))
  )
}
export const neutral = () => ({ steer: 0, throttle: 0, brake: 0, nitro: false })
