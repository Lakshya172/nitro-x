import type { PrivateSettings } from '../game/contracts'
import { circuit } from '../game/grounds'
import {
  active,
  canStart,
  expired,
  type Meta,
  type Players,
  type Room,
  type RoomDirectory,
  type Seat,
  type Signaling,
  type Transport,
} from './contracts'
import { Peer, networkError } from './peer'
import { NetworkClock } from './protocol'
import { Round } from './round'

type Directory = RoomDirectory & Signaling
export class Session {
  players: Players = {}
  meta?: Meta
  readonly peers = new Map<Seat, Peer>()
  readonly clocks = new Map<Seat, NetworkClock>()
  settings?: PrivateSettings
  round?: Round
  error = ''
  notice = ''
  starting = false
  private stop?: () => void
  private timer?: ReturnType<typeof setInterval>
  private loop?: ReturnType<typeof setInterval>
  private ended = false
  private lastPing = -Infinity
  private deadline = Infinity
  private loaded = false
  private locked = false
  private roster: Seat[] = []
  private lastSeen = new Map<Seat, number>()
  private acknowledged = new Set<Seat>()
  constructor(
    readonly directory: Directory,
    readonly room: Room,
    private paints: string[],
    private update: () => void,
  ) {}
  get host() {
    return this.room.seat === 's0'
  }
  get local() {
    return this.players[this.room.seat]
  }
  get latency() {
    return Math.max(0, ...[...this.clocks.values()].map((c) => c.rtt))
  }
  get connected() {
    return [...this.peers.values()].every((p) => p.status === 'connected')
  }
  get ready() {
    return (
      !!this.meta &&
      !this.meta.locked &&
      !this.starting &&
      canStart(
        this.players,
        (s) => s === this.room.seat || this.peers.get(s)?.status === 'connected',
        this.directory.now(),
      )
    )
  }
  open() {
    this.stop = this.directory.watch(
      this.room,
      (m) => {
        this.meta = m
        this.sync()
      },
      (p) => {
        this.players = p
        this.sync()
      },
      this.fail,
    )
    this.timer = setInterval(() => this.poll(), 200)
  }
  private fail = (message: string) => {
    if (this.ended) return
    if (this.round?.display.results) {
      this.close()
      return
    }
    this.error = message
    this.close()
    this.update()
  }
  private sync() {
    if (this.ended || !this.meta || !this.local) return
    const list = active(this.players)
    if (this.settings && list.join() !== this.roster.join() && !this.round?.display.results) {
      this.fail('A driver left the race. The session has ended.')
      return
    }
    const targets = this.host ? list.slice(1) : (['s0'] as Seat[])
    for (const [s, p] of this.peers) {
      if (this.players[s]?.uid === p.remote) continue
      p.close()
      this.peers.delete(s)
      this.clocks.delete(s)
      this.lastSeen.delete(s)
      if (this.host) void this.directory.clean(this.room, s, p.remote).catch(() => {})
    }
    for (const s of targets) {
      if (this.peers.has(s)) continue
      const remote = this.players[s]!.uid
      this.clocks.set(s, new NetworkClock())
      this.peers.set(
        s,
        new Peer(
          this.directory,
          this.room,
          this.host ? s : this.room.seat,
          remote,
          (v, ordered) => this.receive(s, v, ordered),
          () => this.changed(s),
        ),
      )
    }
    if (this.meta.locked && (!this.host || this.locked) && !this.settings) {
      this.roster = list
      this.deadline = performance.now() + 40000
      this.settings = {
        mode: 'private',
        minutes: this.meta.minutes,
        racers: list.length as PrivateSettings['racers'],
        trackId: circuit.spec.id,
        drivers: list.map((id) => {
          const player = this.players[id]!
          return { id, name: player.name, paint: this.paints[player.paint]! }
        }),
      }
    }
    this.update()
  }
  private changed(s: Seat) {
    if (this.ended) return
    const peer = this.peers.get(s)
    if (peer?.status === 'failed') {
      if (this.round?.display.results) return
      this.fail(this.host ? networkError : 'Host unavailable. ' + networkError)
      return
    }
    if (peer?.status === 'connected') {
      this.lastPing = -Infinity
      this.notice = ''
    } else {
      const index = this.roster.indexOf(s)
      this.round?.interrupt(index)
      if (!this.round?.gate.committed) this.round?.gate.ack.delete(index)
      if (!this.meta?.locked && this.local?.ready) void this.edit({ ready: false })
      this.acknowledged.delete(s)
    }
    this.update()
  }
  private send(s: Seat, type: string, value = 0, time = 0) {
    this.peers.get(s)?.send(JSON.stringify({ epoch: this.room.epoch, type, value, time }), true)
  }
  private receive(s: Seat, v: string | ArrayBuffer, ordered: boolean) {
    const r = this.round,
      i = this.roster.indexOf(s)
    if (this.ended) return
    if (typeof v !== 'string') {
      if (i >= 0) r?.receive(i, v, ordered)
      if (!this.host && r?.display.results) this.send(s, 'finished')
      return
    }
    if (!ordered || v.length > 192) return
    let msg
    try {
      msg = JSON.parse(v)
    } catch {
      return
    }
    if (
      !msg ||
      msg.epoch !== this.room.epoch ||
      !Number.isFinite(msg.value) ||
      !Number.isFinite(msg.time)
    )
      return
    const { type, value, time } = msg,
      now = performance.now()
    if (type === 'ping') {
      this.send(s, 'pong', value, now)
      return
    }
    if (type === 'pong') {
      this.clocks.get(s)?.sample(value, time, now)
      return
    }
    if (!r || !this.loaded || i < 0) return
    const gate = r.gate
    if (this.host) {
      if (type === 'loaded') {
        gate.loaded.add(i)
        if (gate.committed) this.send(s, 'commit', gate.start)
      }
      if (type === 'ack' && this.connected && gate.confirm(i, value, now)) this.commit()
      if (type === 'reset' && gate.committed) r.reset(i)
      if (type === 'finished' && r.display.results) this.acknowledged.add(s)
    } else {
      const delta = value - (now + this.clocks.get(s)!.offset)
      if (
        type === 'plan' &&
        !gate.committed &&
        delta > 0 &&
        delta < 4000 &&
        (!gate.start || gate.start === value)
      ) {
        gate.start = value
        this.send(s, 'ack', value)
      }
      if (type === 'commit' && gate.start && gate.start === value) gate.committed = true
    }
  }
  private commit() {
    for (const s of this.peers.keys()) this.send(s, 'commit', this.round!.gate.start)
  }
  private poll() {
    if (this.ended) return
    const now = performance.now()
    if (this.meta && expired(this.meta, this.directory.now())) {
      this.fail('Room expired. Create a fresh room.')
      return
    }
    for (const [s, p] of this.peers) {
      p.poll(now, !!this.settings && !this.round?.gate.committed)
      if (this.ended) return
      if (p.status === 'connected') {
        this.lastSeen.set(s, now)
        if (now - this.lastPing >= 1000) this.send(s, 'ping', now)
      } else if (
        this.host &&
        !this.settings &&
        this.directory.now() - (this.players[s]?.pulse ?? 0) > 30000 &&
        now - (this.lastSeen.get(s) ?? 0) > 10000
      ) {
        this.lastSeen.set(s, now)
        void this.directory.evict(this.room, s).catch(() => {})
      }
    }
    if (now - this.lastPing >= 1000) this.lastPing = now
    const r = this.round
    if (this.settings && !r?.gate.committed && now > this.deadline) {
      this.fail('Start timed out. Check each connection and try again.')
      return
    }
    if (r && this.loaded) {
      const gate = r.gate
      if (this.host) {
        if (gate.committed) {
          if (r.display.results) {
            for (const s of this.peers.keys())
              if (!this.acknowledged.has(s)) r.resend(this.roster.indexOf(s))
          } else if (r.display.tick < 180) this.commit()
        } else if (this.connected) {
          gate.plan(now)
          if (gate.start) {
            this.deadline = gate.start - 200
            for (const s of this.peers.keys()) this.send(s, 'plan', gate.start)
          }
        }
      } else if (!gate.committed && this.clocks.get('s0')?.synchronized) this.send('s0', 'loaded')
      if (import.meta.env.DEV)
        window.dispatchEvent(
          new CustomEvent('network:sample', {
            detail: {
              ...r.stats,
              tick: r.display.tick,
              latency: this.latency,
              links: [...this.peers.values()].map((p) => ({ ...p.stats })),
            },
          }),
        )
    }
    this.update()
  }
  async edit(values: { paint?: number; ready?: boolean }) {
    try {
      await this.directory.edit(this.room, values)
    } catch {
      this.notice = 'Seat change refused. Check the room status.'
    }
  }
  async duration(minutes: Meta['minutes']) {
    if (!this.host || this.starting) return
    try {
      await this.directory.configure(this.room, { minutes })
    } catch {
      this.notice = 'Could not update race duration.'
    }
  }
  async start() {
    if (!this.host || !this.ready) return
    if (this.meta!.expires - this.directory.now() < this.meta!.minutes * 60000 + 50000) {
      this.notice = 'This room expires too soon. Choose a shorter duration or create a fresh room.'
      return
    }
    this.starting = true
    this.update()
    try {
      await this.directory.configure(this.room, { locked: true })
      this.locked = true
      this.sync()
    } catch {
      this.starting = false
      this.notice = 'Start refused. Check that all drivers are ready.'
    }
  }
  attach() {
    if (!this.round) {
      const links = new Map<number, Transport>()
      for (const [s, p] of this.peers) links.set(this.roster.indexOf(s), p)
      this.round = new Round(
        this.settings!,
        this.roster.indexOf(this.room.seat),
        this.room.epoch,
        links,
      )
    }
    return this.round
  }
  prepared() {
    if (this.ended || this.loaded) return
    this.loaded = true
    this.loop = setInterval(
      () => this.round?.advance(performance.now() + (this.clocks.get('s0')?.offset ?? 0)),
      8,
    )
  }
  reset() {
    if (this.host) this.round?.reset(0)
    else this.send('s0', 'reset')
  }
  close() {
    if (this.ended) return
    this.ended = true
    clearInterval(this.timer)
    clearInterval(this.loop)
    this.stop?.()
    for (const peer of this.peers.values()) peer.close()
    this.round?.dispose()
    const db = this.directory
    void Promise.race([db.leave(this.room), new Promise((resolve) => setTimeout(resolve, 2200))])
      .catch(() => {})
      .finally(() => db.dispose())
  }
}
