import {
  randomId,
  type Room,
  type Seat,
  type Signaling,
  type Transport,
  type LinkState,
  type Signal,
} from './contracts'

export const networkError =
  'Direct connection failed. Try a different network. No TURN relay is configured.'
// Non-trickle ICE. Buffer local candidates in the description and publish one
// atomic SDP per side. An answer is valid for exactly one live offer.
export class Peer implements Transport {
  private pc?: RTCPeerConnection
  private control?: RTCDataChannel
  private state?: RTCDataChannel
  private serial = 0
  private off: () => void
  private since = performance.now()
  private last = 0
  private closed = false
  private retryAt = 0
  private attempts = 0
  private packets = 0
  private window = 0
  status: LinkState = 'connecting'
  readonly stats = { connectedMs: 0, maxBuffered: 0, sent: 0, received: 0, dropped: 0 }
  constructor(
    private directory: Signaling,
    private room: Room,
    private slot: Seat,
    readonly remote: string,
    private receive: (data: string | ArrayBuffer, ordered: boolean) => void,
    private change: () => void,
  ) {
    this.off = directory.listen(room, slot, remote, (s) => void this.accept(s))
    if (this.host) void this.offer()
  }
  private get host() {
    return this.room.seat === 's0'
  }
  private reset() {
    const old = this.pc
    this.pc = undefined
    this.control?.close()
    this.state?.close()
    old?.close()
    this.control = this.state = undefined
  }
  private build(serial: number) {
    this.reset()
    this.serial = serial
    const stun = import.meta.env.VITE_STUN_URL
    const pc = new RTCPeerConnection({
      iceServers: typeof stun === 'string' && stun.startsWith('stun:') ? [{ urls: stun }] : [],
    })
    this.pc = pc
    this.retryAt = performance.now() + 8500
    pc.oniceconnectionstatechange = () => {
      if (this.pc === pc && ['failed', 'disconnected'].includes(pc.iceConnectionState))
        this.interrupt()
    }
    pc.onconnectionstatechange = () => {
      if (this.pc === pc && ['failed', 'disconnected', 'closed'].includes(pc.connectionState))
        this.interrupt()
    }
    if (this.host) {
      this.bind(pc, pc.createDataChannel('control'))
      this.bind(pc, pc.createDataChannel('frames', { ordered: false, maxRetransmits: 0 }))
    } else pc.ondatachannel = (e) => this.bind(pc, e.channel)
    return pc
  }
  private bind(pc: RTCPeerConnection, ch: RTCDataChannel) {
    const ordered = ch.label === 'control'
    if (
      pc !== this.pc ||
      (ordered ? this.control : this.state) ||
      (ordered
        ? !ch.ordered || ch.maxRetransmits !== null || ch.maxPacketLifeTime !== null
        : ch.label !== 'frames' || ch.ordered || ch.maxRetransmits !== 0)
    ) {
      ch.close()
      return
    }
    if (ordered) this.control = ch
    else this.state = ch
    ch.binaryType = 'arraybuffer'
    const open = () => {
      if (
        this.pc !== pc ||
        this.control?.readyState !== 'open' ||
        this.state?.readyState !== 'open' ||
        this.status === 'connected'
      )
        return
      this.status = 'connected'
      this.last = performance.now()
      this.stats.connectedMs = this.last - this.since
      this.attempts = 0
      this.change()
    }
    ch.onopen = open
    if (ch.readyState === 'open') open()
    ch.onclose = () => {
      if (pc === this.pc) this.interrupt()
    }
    ch.onerror = ch.onclose
    ch.onmessage = (e) => {
      if (this.pc !== pc) return
      const t = performance.now()
      if (t - this.window >= 1000) {
        this.packets = 0
        this.window = t
      }
      const size =
        typeof e.data === 'string'
          ? e.data.length
          : e.data instanceof ArrayBuffer
            ? e.data.byteLength
            : Infinity
      if (++this.packets > 160 || size > 2048 || (!ordered && typeof e.data === 'string')) {
        this.stats.dropped++
        return
      }
      this.last = t
      this.stats.received += size
      this.receive(e.data, ordered)
    }
  }
  private async publish(pc: RTCPeerConnection, description: RTCSessionDescriptionInit) {
    await pc.setLocalDescription(description)
    if (pc.iceGatheringState !== 'complete')
      await new Promise<void>((resolve) => {
        const finish = () => {
          clearTimeout(timer)
          pc.onicegatheringstatechange = null
          resolve()
        }
        const timer = setTimeout(finish, 3000)
        pc.onicegatheringstatechange = () => {
          if (pc.iceGatheringState === 'complete') finish()
        }
      })
    if (pc !== this.pc) return
    const sdp = pc.localDescription!.sdp
    if (sdp.length > 16384 || !sdp.includes('a=candidate:')) throw Error(networkError)
    await this.directory.post(this.room, this.slot, this.remote, this.serial, sdp)
  }
  private async offer() {
    const pc = this.build(randomId())
    this.attempts++
    try {
      await this.publish(pc, await pc.createOffer())
    } catch {
      if (this.pc === pc) this.interrupt()
    }
  }
  private async accept(s: Signal) {
    if (this.closed || s.from !== this.remote || s.sdp.length > 16384) return
    if (this.host) {
      const pc = this.pc
      if (!pc || s.serial !== this.serial || pc.signalingState !== 'have-local-offer') return
      try {
        await pc.setRemoteDescription({ type: 'answer', sdp: s.sdp })
      } catch {
        if (pc === this.pc) this.interrupt()
      }
    } else {
      if (this.serial === s.serial) return
      if (this.status === 'connected') this.interrupt()
      const pc = this.build(s.serial)
      try {
        await pc.setRemoteDescription({ type: 'offer', sdp: s.sdp })
        await this.publish(pc, await pc.createAnswer())
      } catch {
        if (pc === this.pc) this.interrupt()
      }
    }
  }
  interrupt() {
    if (this.closed || this.status === 'failed') return
    if (this.status === 'connected') this.since = performance.now()
    this.reset()
    this.status = 'reconnecting'
    this.retryAt = performance.now() + 650
    this.change()
  }
  poll(now: number, preparing = false) {
    if (this.closed || this.status === 'failed') return
    if (this.status === 'connected') {
      // Shader compilation and WASM initialization can block the main thread.
      // While on the grid, Session enforces its own bounded load / ACK deadline.
      if (!preparing && now - this.last > 4500) this.interrupt()
      return
    }
    if (now - this.since > 15000 || (this.attempts >= 3 && now >= this.retryAt)) {
      this.status = 'failed'
      this.reset()
      this.change()
      return
    }
    if (this.host && now >= this.retryAt) void this.offer()
  }
  send(data: string | ArrayBuffer, ordered = false) {
    const channel = ordered ? this.control : this.state
    if (!channel || channel.readyState !== 'open') return false
    this.stats.maxBuffered = Math.max(this.stats.maxBuffered, channel.bufferedAmount)
    if (channel.bufferedAmount > (ordered ? 32768 : 8192)) {
      this.stats.dropped++
      return false
    }
    try {
      if (typeof data === 'string') channel.send(data)
      else channel.send(data)
      this.stats.sent += typeof data === 'string' ? data.length : data.byteLength
      return true
    } catch {
      return false
    }
  }
  close() {
    this.closed = true
    this.off()
    this.reset()
  }
}
