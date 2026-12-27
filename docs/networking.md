# Private multiplayer

A static Pages build can run the lobby and host a WebRTC race in a browser. Local tests use the Firebase emulators. Live services are unconfigured. The host should stay in the foreground and share codes only with trusted friends.

## Local reproduction

Use Node 26, Java 25 on PATH, Chrome and two terminals. No Google account or service keys are needed. From the project root run `npm ci`, `npm run browsers` and `npm run build`. Start a demo project in terminal one.

```sh
npx --yes firebase-tools@16.0.1 emulators:start --only auth,database --project demo-nitro-x
```

In terminal two run `npm run dev`. Visit http://127.0.0.1:5173/nitro-x/?emulator in independent browser sessions. Loopback defaults to emulation without a project ID. The query explicitly forces it on loopback. Auth uses 9099 and RTDB uses 9000. These endpoints intentionally bind only to loopback. A phone on the same Wi-Fi cannot reach them through its own localhost.

Run these checks one at a time while emulators are up. Preview and instrumentation use port 4192. Uninstalling or stopping the emulators leaves solo and Test Drive intact.

| Command                                                                       | Evidence                                                                                                                                                                     |
| ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run test:private`                                                        | Actual anonymous-client rules, multi-room contention and a two-browser drive through reconnect and permanent host loss. Expected permission denials appear in the rules log. |
| `node scripts/rooms.mjs --expiry`                                             | Also wait 46 seconds to verify server expiry and deletion.                                                                                                                   |
| `node scripts/private.mjs --three`                                            | Three browser processes and mixed keyboard/touch.                                                                                                                            |
| `node scripts/private.mjs --full`                                             | Four cars, denied fifth participant, real 60-second race, ordered results, teardown, production metrics and screenshot refresh in docs/screenshots.                          |
| `npm run measure:private`                                                     | Same full scenario on instrumented Vite development server without replacing production captures.                                                                            |
| `node scripts/private.mjs --mobile`                                           | Two emulated phones and permanent guest loss.                                                                                                                                |
| `node scripts/playwright.mjs install firefox webkit`                          | Optional desktop engines. Run `node scripts/private.mjs --firefox` and `node scripts/private.mjs --webkit` separately.                                                       |
| `npx vitest run tests/unit/private.test.ts --reporter verbose --silent=false` | No emulator required. Deterministic impaired transport and physics tests.                                                                                                    |

## Ownership

```mermaid
flowchart LR
  H[Host browser] <-->|Auth, rooms, presence and SDP| F[Firebase]
  F <-->|Scoped lobby and SDP| G[1 to 3 guest browsers]
  G -->|WebRTC commands| H
  H -->|WebRTC snapshots and results| G
  H --> R[One 60 Hz Rapier Race]
  R --> H
  G --> P[Local prediction and remote interpolation]
```

[Contracts](../src/multiplayer/contracts.ts) decouple discovery and signaling from [peer setup](../src/multiplayer/peer.ts). Replace the directory provider or feed another authenticated roster into the same round. The game and render layers use no Firebase APIs. No public queue exists.

## Room schema and access

[Rules](../database.rules.json) default deny. Anonymous Auth uses memory-only persistence per entry. Reloading discards the seat credential. Cryptographic random bytes index a 32-symbol alphabet, excluding I, O, 0 and 1. Hyphens, whitespace and case normalize on join. Six characters provide about 30 bits of discovery space. Treat the code as an invitation. Anyone who guesses it can authenticate and try to take a free seat.

- `rooms/$code/meta` holds host UID, random uint32 epoch, created, expires, beat, locked and minutes. An authenticated caller can check metadata for one exact code. Listing is forbidden. A conditional server write claims an empty or expired code atomically with host s0. Creation retries six times. Timestamp checks use server time. Only the host can configure the room, lock or close an active room.
- `players/s0..s3` hold uid, epoch, name, paint, ready and pulse. Reads require membership. Each guest tries s1–s3 with a write authorized only for a free seat or its own UID. The server checks all siblings for duplicate identities, the current epoch, field allowlists, the five paint indexes and 1–16 character nicknames. The client suggests unused paint. Duplicate nicknames and colors are cosmetic. Use a nickname unrelated to your real identity.
- `wire/$seat/$guestUid/{offer,answer}` stores from, to, serial, epoch, at and SDP up to 16,384 characters per side. Host writes offers, the specific seat owner answers the same serial. Only these parties can read that exchange. Non-trickle ICE gathers candidates into the description for up to three seconds. Descriptions must include candidates. Stale generations, senders, answers and signals over 25 seconds old are ignored. Host removes departed signaling. No scores or frames belong in RTDB.
- Presence refreshes every eight seconds, with disconnect pulse zero rearmed on reconnect. Unlocked stale guests can be evicted after a 30-second stale pulse or disconnect marker and local link grace checks. A host heartbeat older than 45 seconds expires the room. Absolute expiry is approximately 30 minutes from creation. The host checks remaining lease before starting. A normal close removes the subtree. A known expired code can be cleaned by another authenticated caller or replaced. Rules enforce expiry on writes. They do not schedule deletion. Never-revisited abandoned records and anonymous Auth users may remain until trusted cleanup. Review retention and janitor requirements before public use.

## Protocol v1

The host offers an ordered reliable control channel and unordered frames with zero retransmissions. Peers require both channels. Each peer accepts up to 160 messages/s and 2 KiB per message with 192-character JSON control limits. Queues over 8 KiB for frames and 32 KiB for control suppress sends. Fresh snapshots replace dropped updates. A blocked channel ultimately causes a timeout. Binary packets use 32-bit typed arrays on little-endian target browsers. The locked ascending seat list maps compact indexes to stable IDs even with gaps.

1. Every second ping/pong samples monotonic clocks. Prefer low-RTT midpoint offsets. The host locks only with two or more connected, present, ready drivers. Server rules enforce minimum occupancy, pulse and readiness. All browsers build the circuit. Guests announce loaded. Host proposes tick zero two seconds ahead, repeats the plan and requires every distinct guest to acknowledge the same time at least 200 ms before launch. Only then does it commit. Preparation times out at 40 seconds or the earlier plan deadline. The first 180 ticks are countdown. GO begins the timed race. Frame delivery can shift the visible countdown by a fraction of a second.
2. [Inputs](../src/multiplayer/protocol.ts) are 32 bytes at 30 Hz plus changes. Eight words carry tag 0x4e580101, epoch, roster index with nitro high bit, increasing sequence, last host tick, steering and two pedals. Reject non-finite floats, steering beyond ±1, pedals outside 0–1, sequence jumps over 2048, repeats and ticks outside −60/+24. Missing commands hold for up to 15 ticks then neutralize. Menus and focus loss release local controls. Host-approved vehicle reset has a 90-tick cooldown.
3. [Round](../src/multiplayer/round.ts) drives the existing host Race at 60 Hz. Only that world scores contacts, ordered checkpoints, lap distance, 30% initial charge, 35-point pickups, four-second tank, 1.35× cap, eight-second respawns and expiry. Same-tick contested pickups resolve in stable roster order. The independent scheduler uses the existing six-tick catch-up cap. A browser that suspends the host may slow or end a race. Keep it visible.
4. Snapshot frequency is set by snapshotHz, currently 20 Hz. Seven header words carry tag 0x4e580102, epoch, tick, remaining ticks, a 14-pickup mask, count and phase. Each 80-byte record carries index, input acknowledgement, ten pose and motion floats, charge, signed progress, distance, laps, recovery counter, rank, boost/brake bits and next checkpoint. Enforce exact lengths, ranges, unique rankings and timer/phase consistency. Final standings use reliable binary delivery with acknowledgement and retry. The host freezes at zero and guests display host ranks and whole metres.
5. [Replica](../src/multiplayer/replica.ts) retains ten increasing snapshots. It samples remote poses five ticks behind, with no extrapolation past the last sample. A guest predicts only its car against the road and walls using the same Rapier controller. Restore host pose and planar velocity, replay at most 12 unacknowledged ticks and decay visual residual by 27% per step. Hold prediction after 12 ticks without data. Snap at recovery, over 4 m correction or over 0.8 rad yaw discrepancy. Peer contact, vertical velocity and angular momentum are approximate until the next authority update. Competitive parity on high-latency links is unverified.

## Failure, privacy and service limits

A failed ICE state or channel loss starts renegotiation using the same authenticated identity. Outside grid preparation, 4.5 seconds without traffic also triggers renegotiation. Initial graphics loading uses the bounded start deadline because shader compilation can stall application messages. Guests need a valid clock sample before announcing loaded. Replace the connection and serial. Hold the seat for up to 15 seconds after detection with at most three host attempts. Command sequence and race epoch persist. Temporary loss neutralizes the affected controls, other vehicles continue. Explicit departure after locking or permanent peer loss ends the race without new results. Host loss has no migration. After results, leave and create a new room. A countdown disconnect can force a new start if acknowledgements miss their deadline.

Do not log private codes, real names or ICE descriptions in diagnostics. Firebase and the peers process identifiers and network candidates. The Firebase SDK may log rejected paths in the browser console. Direct WebRTC can disclose network addresses to peers. Only join trusted friends. Channel encryption and validated commands cannot stop a modified host fabricating plausible standings. Anonymous identities do not prevent guessing, room spam, resource exhaustion or multiple accounts. Quotas, abuse monitoring, trusted rate enforcement, App Check evaluation and a retention plan are launch prerequisites for an open public service. No claim of cheat prevention.

For an owner-approved live build, enable Anonymous Auth and RTDB, review and publish the supplied rules in the intended project, review authorized origins, and supply VITE_FIREBASE_PROJECT_ID, VITE_FIREBASE_API_KEY and VITE_FIREBASE_DATABASE_URL to the Pages build. The current workflow does not inject live values. Treat all Vite variables as public. Never supply a service key. Optional VITE_STUN_URL accepts a stun: URL. There is no default external STUN, no relay and no TURN credentials. Across NATs or restrictive networks, direct connectivity may fail. The UI reports failure and offers return to menu. A TURN service with short-lived credentials, trusted cleanup or larger quotas could incur costs. None have been provisioned.

[Firebase pricing](https://firebase.google.com/pricing) lists Spark RTDB limits of 100 simultaneous connections, 1 GB storage and 10 GB monthly downloads. Recheck before activation. Four connected browsers normally use four database connections. Budget six SDP descriptions for three guests per negotiation, up to 96 KiB of ASCII SDP plus metadata, presence, protocol and retry overhead. This is a planning estimate for a clean room. Unicode payloads or abandoned records can consume more. Gameplay traffic is direct. The four-car snapshot payload is 348 bytes × 20, or 6,960 bytes/s per guest before control and transport overhead. See [measured traffic and prediction error](performance.md).
