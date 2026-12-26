# Checkpoint and handoff

## Phase 2 · Neon City

[Phase 0](https://github.com/Lakshya172/nitro-x/pull/1) and [Phase 1](https://github.com/Lakshya172/nitro-x/pull/2) merged. Phase 2 started from the verified Phase 1 merge `e9d1924` on `feat/phase-2-neon-city-circuit`. Check [open reviews](https://github.com/Lakshya172/nitro-x/pulls) and [Actions](https://github.com/Lakshya172/nitro-x/actions) for current status. Only an owner-approved merge and verified main push can release this branch.

Follow the [README](../README.md) to start locally. Pick a finish, enter Test Drive and accelerate through the [tunnel](screenshots/tunnel.jpg). Brake for [Skyline Bend](screenshots/corner.jpg). Try the switchback at about 90 km/h. Cross the harbour, slow down for the final right turn and continue through the grid. Pause to change quality. Check reset and return to the showroom. F3 toggles developer telemetry.

Codex performed the local implementation and review across graphics, gameplay, UI, performance, asset provenance and delivery. Owner review is pending. The local checks cover clean installation, Chromium setup, audit, lint, formatting, strict type checking, production build and bundle budgets.

- 16 Vitest checks cover replay at 30/60/90/120 Hz, dropped frames, pause, input, vehicle dynamics, impacts, geometry, aligned edges, grid, yaw wrapping, camera clearance and two consecutive simulated laps at about 25 m/s. The steering fixture lives only in the tests.
- Nine Playwright scenarios cover the production subpath, deferred loading, keyboard and emulated multi-touch, pointer cancellation, rotation, pause, reset, reverse, live graphics tiers, context loss, recovery, mode changes and resource disposal.
- [Measurements](performance.md) include the Phase 1 comparison, sustained throttle, warm entries and a separate 20-visit teardown probe. [Architecture](architecture.md) covers coordinates, rendering, physics and presentation. [Assets](assets.md) records original artwork and third-party terms. No dependencies or CI permissions changed.
- [Desktop High](screenshots/drive-desktop.jpg) and [Ultra](screenshots/ultra.jpg) use Chrome at 1440×900. [Balanced](screenshots/drive-landscape.jpg) and [Low](screenshots/low.jpg) use touch emulation at 844×390. [Portrait](screenshots/drive-phone.jpg) uses 390×844. Touch screenshots use DPR 1.5 with the selected render cap.

## Known issues and risk register

| Risk                    | Priority | Owner and mitigation                                                                                                                                                                                                             |
| ----------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Device coverage         | High     | QA should test physical Android, iPhone, tablet and Safari for thermal behavior, touch latency and interruptions.                                                                                                                |
| Runtime cost            | High     | Performance should capture long-session GPU timings and retained objects. Post-collection heap still grew slightly in later visits.                                                                                              |
| First drive             | Medium   | Engineering should profile standalone WASM against the large lazy compat module on a slow connection.                                                                                                                            |
| Camera and handling     | Medium   | Stress sliding in reverse against a wall. The camera query covers deck and boundaries. Very close impacts can frame the roof tightly. Suspension is visual and gears are speed bands.                                            |
| Visual detail           | Medium   | Low shows stair-stepping on fine luminous edges. Distant windows can shimmer. The skyline uses repeated façades. The viaduct has a level centreline. The contact shadow and local rail glow approximate more expensive lighting. |
| Recovery and release    | High     | Recheck context recovery and the live subpath after an approved release. Roll back through a verified, approved revert PR.                                                                                                       |
| Dependencies and access | Medium   | Recheck peer compatibility, notices, audit and transfer limits on upgrades. No backend, billing, or network gameplay is provisioned.                                                                                             |

## Phase boundary

Keep the branch in review. Lap scoring, pickups, nitro, bots, race rules and networking are outside this change. Later [milestones](roadmap.md) require separate authorization.
