# Multiplayer design · Phases 5 and 6

Everything here is planned. [Protocol contracts](../src/multiplayer/contracts.ts) define the current seam. GitHub Pages serves static files only. It cannot arbitrate a race, secure a private secret or relay peer traffic.

## Session lifecycle

1. Validate identity and a versioned settings schema before discovery. Generate a six-character room code from an unambiguous alphabet with browser cryptographic randomness. Atomically reserve it, retry collisions and never use the code as identity. Separate private rooms from public queues.
2. Use authenticated, least-privilege Firebase Realtime Database rules for participant-scoped room metadata, offers, answers and ICE candidates. Validate membership, size, schema, timestamps and seat count. Use transactions to claim seats and prevent double matching. Test denied cross-room reads and writes in an emulator before provisioning. Never embed admin credentials or permanent relay secrets.
3. Propose a 30-second matchmaking timeout, heartbeat every 10 seconds and a 60-second stale lobby threshold. Use server time, expiry indexes, disconnect cleanup and idempotent leave. Clean expired records via an authorized trusted process if needed. A client-side timeout alone cannot guarantee deletion. Return to the queue screen on timeout or cancellation.
4. Exchange SDP and ICE through scoped signaling. A host connects to up to three peers. Use ordered reliable channels for roster, countdown, acknowledgements and results. Use unordered, replaceable packets for frequent inputs and snapshots. Bound buffered data and drop obsolete frames under pressure. Avoid logging codes, IPs, candidates and descriptions.
5. Use STUN for candidate discovery. Symmetric NATs and restricted networks may need TURN over supported transports. Relay bandwidth and trusted short-lived credential issuance may cost money. Without relay coverage, report a connection failure and offer retry or solo. Review consent, quotas, rules and budget before service activation.

## Race and failure semantics

The host integrates the same fixed-step world as solo. Bind a peer ID to its input stream. Validate finite normalized controls, sequence monotonicity, tick windows, message sizes, protocol version and rate limits. Only the host awards pickups, accepts forward checkpoints, changes race state or computes final progress. The protocol cannot prevent a malicious host from falsifying a result. Competitive integrity would require a trusted authority.

Estimate clock offset with repeated ping samples, prefer low round trips and announce a future host tick for the three-second countdown. Clients predict only local handling, reconcile acknowledged inputs and interpolate remote snapshots with a bounded jitter buffer. Reset stale prediction history after a gap. The pause menu sends neutral input while shared time advances.

On interruption, neutralize input and reserve the seat for a proposed ten-second grace period. Attempt ICE restart and authenticate the returning identity before sending a full snapshot. Mark a timed-out racer disconnected. Abort without ranking if the original host is lost. Host migration is deferred. Clear subscriptions, queues, room records and channels on final leave. Rematches require fresh readiness and tick epochs.

Acceptance includes replayed, malformed and late packets, duplicate claims, disconnects before start and during boost, host loss, network switching, queue cancellation, stale rooms and TURN failure. Record latency, jitter, packet loss and correction sizes under controlled impairment.
