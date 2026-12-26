# Phase 3 traceability and review

[Gates and responsibilities](../AGENTOS.md) · [Performance](performance.md) · [Decisions](architecture.md) · [PR #4](https://github.com/Lakshya172/nitro-x/pull/4) · [Head checks](https://github.com/Lakshya172/nitro-x/pull/4/checks)

G covers the gameplay master. A covers the Raptors Way addition. Paths under game, controls, engine and ui are relative to src. Verified means the cited local checks ran. Approval and deployment remain separate.

| ID  | Scope                       | Implementation                                    | Evidence                                                                           | Status       |
| --- | --------------------------- | ------------------------------------------------- | ---------------------------------------------------------------------------------- | ------------ |
| G01 | Repository and workflow     | Branch from PR #3 merge 0f26a79                   | Git ancestry and PR #4 base main                                                   | Verified     |
| G02 | Shared simulation           | game/driving.ts and race.ts                       | Unit replay, four grid IDs, rear impact transfers momentum                         | Verified     |
| G03 | Setup                       | ui/App.tsx and Setup.tsx                          | Desktop and touch setup captures, Playwright selections and separate Test Drive    | Verified     |
| G04 | Starting grid               | CircuitPlan grid, Race and engine/racing.ts       | Unit fixed poses to GO, grid capture, desktop launch                               | Verified     |
| G05 | Bots                        | game/bot.ts                                       | Difficulty pace, brake, pass, recovery, boost and avoidance checks below           | Verified     |
| G06 | Timer                       | Race.tick, Fleet.tick and remaining               | All four durations run to expiry at 60 Hz, pause snapshot unchanged                | Verified     |
| G07 | Progress and laps           | game/progress.ts and grounds.ts                   | 24 ordered gates then finish, skip, reverse, off-road, vertical and recovery cases | Verified     |
| G08 | Nitro                       | game/contracts.ts, controller.ts and race.ts      | Partial and full tanks, real speed and smooth cutoff tests                         | Verified     |
| G09 | Pickups                     | CircuitPlan, Pickup.visit and racing.ts           | Entry, cap, cooldown, contact latch, visible bolt capture                          | Verified     |
| G10 | Boost presentation          | engine/racing.ts and ui/race.css                  | Activation capture, reduced motion browser path, simultaneous four boosts measured | Verified     |
| G11 | Race HUD                    | ui/Drive.tsx, controls/driver.ts and raceView     | Keyboard and combined touch Playwright tests, pack captures                        | Verified     |
| G12 | Pause                       | drive.ts, Race.pause and TickClock                | Frozen state test, restart, quality and restored WebGL checks                      | Verified     |
| G13 | Results and rematch         | Race.results, restart and Drive.tsx               | Frozen order tests, real expiry capture, ten browser rematches                     | Verified     |
| G14 | Graphics                    | engine/prototype.ts, rig.ts and racing.ts         | Grid and pack captures, draw and geometry samples                                  | Verified     |
| G15 | Performance                 | scripts/measure.mjs and measure-race.mjs          | Performance tables and separate lifecycle run                                      | Verified     |
| G16 | Tests                       | tests/unit and tests/browser                      | Original suites plus race tests and production benchmark journeys                  | Verified     |
| G17 | Documentation               | README, docs and AGENTS.md                        | Architecture, balancing, workflow, performance and handoff review                  | Verified     |
| G18 | PR and captures             | Feature branch and screenshots                    | One PR, gallery and head checks linked below                                       | Owner review |
| A01 | Upstream inspection         | Isolated upstream checkout at the pinned revision | AGENTOS.md provenance and limitations, MIT notice                                  | Verified     |
| A02 | Selective integration       | AGENTS.md, AGENTOS.md and .agentos/config.json    | No overwrite of earlier gates or dependency changes                                | Verified     |
| A03 | Process adaptation          | Review workflow and existing docs                 | Vision, criteria, ADRs, handoff, gate and release map                              | Verified     |
| A04 | Specialist responsibilities | Seven local procedures                            | Named review records below, single Codex contributor                               | Verified     |
| A05 | Gates                       | AGENTOS.md and scripts/agentos.mjs                | Gate evidence below, upstream full-template validation excluded                    | Verified     |
| A06 | Iteration                   | Iterative defect workflow                         | Launch, layout and input checks rerun after fixes                                  | Verified     |
| A07 | Persistent context          | docs/handoff.md                                   | Branch, base, PR, current risks, decisions and tuning links                        | Verified     |
| A08 | Licensing                   | .agentos/LICENSE, docs/assets.md and AGENTOS.md   | Pinned MIT attribution and manual adaptation scope                                 | Verified     |
| A09 | Isolation                   | package.json and scripts/agentos.mjs              | Dist inspection, manifest budgets, no added packages                               | Verified     |
| A10 | Complete racing             | G01–G18 implementation                            | Solo gameplay and evidence remain together on one branch                           | Verified     |
| A11 | Verification                | npm run verify and separate measurements          | NITRO-X and process evidence below                                                 | Verified     |
| A12 | One pull request            | PR #4 against main                                | Combined PR, reserved deployment gates, owner decision pending                     | Owner review |

## Review records

One Codex contributor performed the following reviews. No independent specialists or simulated agent results are represented.

### Physics

[Race tests](../tests/unit/race.test.ts) replay four cars with stable IDs. The rear-impact fixture requires the unpowered front car to move. The paused snapshot includes poses, boost, pickups and remaining time. [Handling](../tests/unit/driving.test.ts) and [circuit](../tests/unit/circuit.test.ts) still test the shared motor, 30–120 Hz presentation and two uninterrupted laps.

### Game AI

Reviewed curvature samples, late and early braking profiles, lane commitment, lateral clearance and the stuck counter in [Pilot](../src/game/bot.ts). The one-minute fixture checks a Medium pass, lane separation, braking, Hard nitro and increasing pace. Three-minute exploratory runs with an idle player covered approximately 6.0, 7.5 and 8.3 km per opponent on Easy, Medium and Hard respectively. No bot needed a reset in those runs. These are tuning observations, not guaranteed finish distances. A separate displaced opponent fixture verifies recovery without a progress award.

### Performance

[Recorded runs](performance.md) compare the Phase 2 baseline and one to four vehicles. The 180-second run uses browser time. The rematch test compresses frame timestamps while retaining every physics tick. Inspect the peak simultaneous boost count, released worlds and resource counts separately from FPS.

### UI

Reviewed [desktop setup](screenshots/race-setup.jpg), [touch setup](screenshots/touch-setup.jpg), [grid](screenshots/race-grid.jpg), [racing](screenshots/race-pack.jpg), [pickup](screenshots/pickup.jpg), [boost](screenshots/activation.jpg), [pause](screenshots/race-pause.jpg), [results](screenshots/results.jpg), [touch](screenshots/touch-pack.jpg), [touch grid](screenshots/touch-grid.jpg), [portrait setup](screenshots/phone3-setup.jpg), [portrait grid](screenshots/phone3-grid.jpg) and [portrait controls](screenshots/phone3-pack.jpg). Playwright exercises reduced motion, keyboard, cancellation and interruption. On physical phones, thermal behavior and thumb reach remain unverified.

### QA

[Browser tests](../tests/browser/race.spec.ts) cover setup, countdown, firing, pause, graphics, context restoration, return, fresh restart and touch. Unit cases advance all four timers, reject invalid progress, verify tank limits and respawn, freeze standings and recreate ten races. The Chrome benchmark waits for the results dialog and selects Rematch ten times. CI also retains the earlier showroom and free-drive suites.

### Security

The only external framework file copied is the MIT notice. The source was read in an ignored checkout. No external bootstrap, runtime, dependencies, workflow permission edits or public credentials were needed. Review of the simulation boundary limits future inputs to validated commands. Authoritative progression, pickups, time and standings belong on the future host. No network endpoint exists. The release owner should recheck the staged scan and dependency report on subsequent changes.

### Documentation

The [README](../README.md) covers controls and reproducible commands. [Assets](assets.md) records rights. The [handoff](handoff.md) records status, active branch, known limitations and next gate. Architecture decisions 011–014 cover tuning, race authority and the process boundary.

## Gate evidence

| Gate   | Evidence and decision boundary                                                                                                                                     |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| QG-001 | Gameplay rows G01–G18, screenshots and race tests above. No phase beyond solo play is authorized.                                                                  |
| QG-002 | Feature branch from the reviewed merge, scoped diff and whitespace check, size checks and rollback in handoff. Consult the PR head checks for remote verification. |
| QG-003 | 30 Vitest cases, 11 production Playwright cases, independent Chrome performance and lifecycle runs. Physical mobile remains outside the tested matrix.             |
| QG-005 | npm audit, staged credential-pattern scan, no package or permissions changes, MIT provenance and post-build distribution scan.                                     |
| QG-007 | First-step stall, setup map, touch HUD and sampling defects below. Tests target the underlying behavior.                                                           |

The repository runs a local static check for configuration, gate references, reviewer records, all 30 rows and production isolation. The [upstream validator limitation](../AGENTOS.md) prevents meaningful full-template validation here. The local check provides no numeric rating. QG-006 and QG-008 are reserved for owner-authorized deployment and release.

## Defects and rechecks

- The first world step blocked GO for up to 183.4 ms in the initial four-car launch. Priming the world while loading and resetting before the grid reduced the four-car launch maximum to 18.2 ms. The grid test also verifies that no state advances before GO.
- A global icon rule constrained the route to 22 pixels high. Scoped SVG sizing restored its aspect ratio. The mobile charge bar overlapped the car. It now sits beside speed in landscape. Rechecked the captures linked above.
- Polling speed after a separate boost assertion missed the short burst under software rendering. A browser observer now checks lateral movement, speed and boost on the same frame. The combined three-touch case also exercises cancellation.
