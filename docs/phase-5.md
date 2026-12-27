# Phase 5 · Private racing review

[PR #5](https://github.com/Lakshya172/nitro-x/pull/5) merged to main at 3784472263634ae62314c8cdf83ef7e9064e2a0c before branching. [PR #6](https://github.com/Lakshya172/nitro-x/pull/6) · [Head checks](https://github.com/Lakshya172/nitro-x/pull/6/checks) · [Protocol and reproduction](networking.md) · [Performance](performance.md) · [Handoff and rollback](handoff.md)

## Traceability

Paths are relative to src/multiplayer unless identified by component or directory.

| ID  | Requirement    | Implementation                                                 | Evidence                                                               | Status             |
| --- | -------------- | -------------------------------------------------------------- | ---------------------------------------------------------------------- | ------------------ |
| P01 | Workflow       | PR #5 merge 3784472, feat/phase-5-private-multiplayer          | History and CI links below                                             | Reviewed           |
| P02 | Hosting        | Private lazy entry and firebase.ts                             | Loopback Auth + RTDB and static preview                                | Local only         |
| P03 | Architecture   | Directory, Signaling, Peer, Session, Round, Replica            | ADRs 018–020, import lint                                              | Pass               |
| P04 | Create         | contracts.ts, firebase.ts, database.rules.json                 | Simultaneous claims and exhausted retry tests                          | Pass               |
| P05 | Join           | normalize, enter and slot rules                                | Invalid input, concurrent claims, expired lease and fifth browser      | Pass               |
| P06 | Identity       | In-memory Auth, epoch and UID rules                            | Unauthorized cross-member and anonymous negative tests                 | Pass               |
| P07 | Lobby          | Private.tsx, private.css                                       | Waiting, ready, settings and mobile captures                           | Pass               |
| P08 | Host readiness | canStart, meta rules and Session.start                         | Rejected locks, disabled start, host-only settings                     | Pass               |
| P09 | WebRTC         | peer.ts and scoped wire records                                | Three active peer links, connection replacement and offer failure      | Local only         |
| P10 | Authority      | Race.step and Round                                            | Four-car host, no pilots and frozen results                            | Pass               |
| P11 | Input          | Commands and encodeInput                                       | Replay, wrong seat, NaN, old, future and missing input                 | Pass               |
| P12 | Snapshots      | protocol.ts and SnapshotBuffer                                 | 348-byte frame, stale, length, rank and phase checks                   | Pass               |
| P13 | Prediction     | Replica and local Fleet                                        | Impaired-link matrix and recovery test                                 | Bounded            |
| P14 | Clock          | NetworkClock and StartGate                                     | Duplicate, wrong time, missing ACK and two countdown captures          | Pass               |
| P15 | Contacts       | Shared Fleet capsule contacts                                  | Side, simultaneous, rear, wall, boost and recovery tests               | Pass               |
| P16 | Nitro          | Racer.activate and Pickup.visit                                | Contested contact, 480 ticks, mask and browser boost                   | Pass               |
| P17 | HUD            | Drive.tsx, racing.ts and private.css                           | Race, reconnect and mobile captures with bounds check                  | Pass               |
| P18 | Pause          | drive.ts and Round.release                                     | Timer changed with host menu open, guest menu and solo regressions     | Pass               |
| P19 | Disconnect     | Peer.poll, Session.changed and fail                            | Host and guest loss, countdown exit, reconnect and blocked negotiation | Local only         |
| P20 | Presence       | onDisconnect, heartbeats, evict and clean                      | Real 46-second lease test, leave and deletion                          | No scheduled purge |
| P21 | Security       | Rules, protocol and scoped channels                            | Denied reads/writes, size, malformed, rate and replay review           | Host trusted       |
| P22 | Costs          | networking.md limits and permissions                           | No service keys, live project, billing or TURN added                   | Local only         |
| P23 | Performance    | scripts/private.mjs and network:sample                         | Frame, CPU, heap, wire and impairment tables                           | Measured           |
| P24 | Cross-device   | Playwright engine and viewport matrix                          | Chrome, Firefox and touch. WebKit lacks WebRTC                         | Hardware open      |
| P25 | Development    | firebase.json and scripts/rooms.mjs                            | Demo project, independent identities, two active rooms                 | Pass               |
| P26 | Automated QA   | private.test.ts, rooms.mjs and private.mjs                     | CI scripts and additional local journeys below                         | Covered            |
| P27 | Screenshots    | docs/screenshots/p5-*.jpg                                      | Fourteen real production captures below                                | Captured           |
| P28 | AgentOS        | AGENTOS.md, config and validator                               | Review record and development isolation check                          | Reviewed           |
| P29 | Documentation  | README, ADRs, protocol, costs, assets, performance and handoff | Local link and command checks                                          | Updated            |
| P30 | Pull request   | Dedicated feature branch and PR #6                             | Owner review and head checks linked below                              | Owner review       |
| P31 | End-to-end     | Full private race and offline regressions                      | Identical four-driver standings and closed peer connections            | Local only         |

## Browser evidence

[Create room](screenshots/p5-create.jpg) · [Join by code](screenshots/p5-join.jpg) · [Waiting lobby](screenshots/p5-waiting.jpg) · [Four seats](screenshots/p5-grid.jpg) · [Host settings](screenshots/p5-settings.jpg) · [Ready states](screenshots/p5-ready.jpg) · [Host countdown](screenshots/p5-countdown.jpg) · [Guest countdown](screenshots/p5-guest-countdown.jpg) · [Race](screenshots/p5-race.jpg) · [Interruption](screenshots/p5-interruption.jpg) · [Reconnected](screenshots/p5-reconnected.jpg) · [Results](screenshots/p5-results.jpg) · [Mobile lobby](screenshots/p5-mobile-lobby.jpg) · [Mobile race](screenshots/p5-mobile-race.jpg)

Testing on 27 December 2026 used independent browser processes on one Windows laptop. All links used local ICE, Auth and Database emulators. No TURN, public internet, physical phone, real cellular handover or mobile thermal evidence is available.

| Scenario                                  | Outcome                                                                                                                                                                    |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chrome 159 desktop host and desktop guest | Actual SDP, ICE, both channels, pause/resume and peer replacement. Permanent host closure ended guest session. Also passed with bundled Chromium 161 at 800×450.           |
| Three drivers                             | Two desktop and one emulated touch browser drove and reconnected.                                                                                                          |
| Four drivers                              | Two desktop and two emulated phones. Fifth applicant denied. Both countdown views reached GO. All racers boosted. Shared one-minute result, all peer connections closed.   |
| Two touch profiles                        | 844×390 simultaneous pedal and boost. Guest closure ended host race.                                                                                                       |
| Chrome to Firefox 162.0.1                 | Connected, drove, paused, reconnected and handled permanent host loss.                                                                                                     |
| Chrome to WebKit 27.2                     | The Windows WebKit engine lacked RTCPeerConnection. Verified the unsupported-browser message. No race.                                                                     |
| Additional failure checks                 | `node scripts/private.mjs --countdown` ended the session after a guest left during countdown. `--blocked` forced offer creation failure and verified the no-relay message. |

## Review record

Codex performed these reviews as the implementing contributor. The named responsibilities describe checks, with no independent reviewer or numerical rating implied.

### Architecture

QG-001 links all 31 requirements to working code and evidence above. Host Rapier and presentation clocks have separate owners. Firebase loads only with the private entry. The command map and display boundary keep solo free of transport callbacks.

### Networking

Verified multiple live peers, lock, future plan, acknowledgement, guest replacement connection and identical standings. A deterministic queue varied delay, jitter, loss and ordering. High-delay error and connection-loss corrections remain visible in the measurements.

### Physics

One shared host world applies existing steering, CCD, progress, boost and pickup rules. Tests cover simultaneous impacts and correction after recovery. The guest road-only predictor cannot anticipate every peer collision.

### Game AI

No bots enter a private room. The existing solo pilot tests retain their own deterministic difficulty, brake and recovery coverage.

### UI

Reviewed real grid, code entry, touch, racing, reconnect and standings captures. QG-007 found the compact leaderboard obscuring the map. Moving it to the right of the map cleared the overlap. The touch journey checks their rectangles. The first Linux CI check reached Ready but lost peer liveness during pre-grid load. The preparation deadline now governs silence while loading, with an explicit clock sample before readiness. The private CI scenario selects Low through the actual settings menu for software rendering. A regression test distinguishes preparation from race silence. A separate early rule test identified an incorrect parent depth for the seat epoch. Retesting includes stale epochs and concurrent writes.

### Performance

QG-003 uses production and instrumented runs separately. The four-driver host reached 60.00 FPS at 1280×720 High with 16.8 ms p99 browser intervals. Compare the Phase 4 baseline and allocation caveats in [measurements](performance.md).

### QA

Local verification passed 54 Vitest cases and all 15 Playwright regressions. Separate private-room tests passed in Chrome and bundled Chromium. The staged secret scan had no secret findings. The only email match was the required upstream idb copyright notice. All 180 local documentation links resolved.

Reproduction uses `npm ci`, `npm run browsers`, `npm run verify`, `npm run test:private`, `npm run measure`, the 46-second expiry case and the browser matrix. CI performs verification before its emulator smoke check. The other scenarios remain local checks. [Test commands](networking.md#local-reproduction).

### Security

QG-005 covers deny-by-default database rules, dependency and secret inspection, the runtime isolation check and `npm audit` (zero reported vulnerabilities). No install-script permissions were widened. The npm install warns about unapproved Firebase utility and protobufjs postinstall scripts. Only authenticated participants exchange scoped signals. A six-character invite, anonymous identity and host authority leave abuse and host cheating risks. See the [threat and cost review](networking.md#failure-privacy-and-service-limits).

### Documentation

QG-002 covers scoped changes, staged checks, dependencies, asset notices, build budgets, rollback, handoff and the PR head check. QG-006 and QG-008 stay reserved for separately authorized deployment and release. The Pages workflow continues to publish only after merge to main. No deployment, matchmaking or Phase 6 changes.
