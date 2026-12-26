# Phase 4 verification and traceability

[PR #5](https://github.com/Lakshya172/nitro-x/pull/5) · [Performance data](phase-4-performance.md) · [Decisions](architecture.md) · [Prior requirements](phase-3.md)

## Plan and scope

Classified as a mobile performance and reliability change. Start from merged PR #4, preserve a production baseline, isolate pointer ownership and renderer policy, exercise failure paths and compare identical driving scenarios. Preserve the 60 Hz simulation and Phase 3 tests. One Codex contributor performed the reviews below. Hardware claims stop at the devices tested.

| ID  | Scope           | Implementation                                                     | Evidence                                                                       | Outcome                                 |
| --- | --------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------ | --------------------------------------- |
| M01 | Foundation      | Feature branch from 7903ca2                                        | PR #4 merge SHA, current workflow and handoff                                  | Verified                                |
| M02 | Preserve game   | Unchanged src/game and earlier suites                              | Circuit, physics, race, showroom and drive tests                               | Regression suite                        |
| M03 | Devices         | WebGL 2 detection and optional APIs                                | Browser matrix below                                                           | Physical phones and tablets outstanding |
| M04 | Touch controls  | src/controls/driver.ts                                             | Multi-owner unit, real CDP touch sequences in mobile, race and drive specs     | Browser tested                          |
| M05 | Viewports       | src/ui/mobile.css and safe-area properties in theme.css            | Nine HUD bounds tests, orientation and screenshots                             | Emulated                                |
| M06 | Latency         | Native events, direct pressed feedback and pre-draw input sampling | scripts/measure-input.mjs                                                      | Submission proxy                        |
| M07 | Automatic       | src/config/quality.ts and engine/drive.ts                          | Threshold, recovery, override and tick tests                                   | Synthetic load                          |
| M08 | Rendering       | Shared rig textures, rail overdraw, particle work and LOD          | Four tier captures and renderer samples                                        | Desktop measured                        |
| M09 | Four cars       | scripts/measure-race.mjs                                           | Matched matrix, sector and simultaneous boost samples                          | Desktop measured                        |
| M10 | Stability       | World ownership and CDP snapshots                                  | Ten minutes and ten accelerated rematches in performance log                   | Phone thermals outstanding              |
| M11 | Physics startup | Lazy compat, scripts/measure-wasm.mjs                              | Same bytes, cold and cached loads, repeated race entry                         | Retained compat                         |
| M12 | Interruptions   | drive.ts and showroom.ts                                           | Visibility, blur, bfcache events, restore and denial tests                     | Browser tested                          |
| M13 | Accessibility   | Drive.tsx, App.tsx and CSS                                         | Accessible buttons, focused Resume, reduced motion, text labels and retry      | Browser tested                          |
| M14 | Presentation    | Compact setup, intro, gauges and restrained transitions            | Gallery, narrow viewport recheck and rematch journey                           | Reviewed                                |
| M15 | Verification    | tests/unit/adaptive.test.ts and tests/browser/mobile.spec.ts       | Earlier suites retained, size budget enforced by build                         | See checks                              |
| M16 | Comparison      | BENCH_DIST selects saved baseline                                  | Paired settings in performance log                                             | Same laptop                             |
| M17 | Engineering     | AGENTOS.md, config and scripts/agentos.mjs                         | Gate evidence below, dist audit, complete 50-row history                       | Development only                        |
| M18 | Documentation   | README and docs                                                    | Control instructions, device matrix, ADRs, measurements and handoff            | Reviewed                                |
| M19 | PR              | feat/phase-4-mobile-optimization                                   | [Head checks](https://github.com/Lakshya172/nitro-x/pull/5/checks) and gallery | Owner review                            |
| M20 | Acceptance      | Scope and matrix above                                             | Browser, deterministic and lifecycle checks, risks below                       | Physical verification open              |

## Device matrix

Run `node scripts/playwright.mjs install firefox webkit` followed by `npm run test:devices` after a production build. This optional local matrix requires installed Chrome and Edge. The CI suite uses Chromium software WebGL. Each local engine opens the production subpath, starts a four-car race, accelerates, pauses, changes quality, rotates twice through viewport resizing and returns to the showroom. Touch contexts also tap steering. All use Windows browser processes.

| Browser                                                         | CSS viewport                | Input method               | Observed                                                                                 |
| --------------------------------------------------------------- | --------------------------- | -------------------------- | ---------------------------------------------------------------------------------------- |
| Chrome 159.0.8154.113                                           | 1360×800                    | Keyboard and mouse         | WebGL 2 journey                                                                          |
| Edge 159.0.4402.78                                              | 1280×720                    | Keyboard and mouse         | WebGL 2 journey                                                                          |
| Playwright Firefox 162.0.1                                      | 1280×720                    | Keyboard and mouse         | WebGL 2 journey                                                                          |
| Chrome 159 mobile emulation                                     | 844×390 and 1024×768, DPR 2 | Taps and keyboard          | WebGL 2 journey, fullscreen exposed                                                      |
| Playwright WebKit 27.2                                          | 844×390 and 1024×768, DPR 2 | Emulated taps and keyboard | WebGL 2 journey, fullscreen and orientation lock unavailable, zero reported touch points |
| Physical Android Chrome, Android tablet, iPhone and iPad Safari | Unavailable                 | Real fingers               | Outstanding                                                                              |

Test actual phones for simultaneous steering, throttle and boost, interruption by a call, app switching, Safari toolbar changes, notches, battery and heat over a ten-minute race, and 60/30 cadence. Verify background return requires Resume and the timer has stayed frozen. Browser emulation cannot establish input-to-photon latency or thermal performance.

## Gallery

Production captures, CSS pixel scale. Touch and portrait images use emulation. Each quality capture starts a separate Test Drive at 960×540, DPR 2, reduced motion, with its own WebGL context.

| View     | Setup                                        | Racing                                  | Paused                                     |
| -------- | -------------------------------------------- | --------------------------------------- | ------------------------------------------ |
| Desktop  | [1440×900](screenshots/p4-desktop-setup.jpg) | [High](screenshots/p4-desktop.jpg)      | [Prior layout](screenshots/race-pause.jpg) |
| Phone    | [844×390](screenshots/p4-wide-setup.jpg)     | [Landscape](screenshots/p4-wide.jpg)    | [Menu](screenshots/p4-wide-paused.jpg)     |
| Small    | [568×320](screenshots/p4-small-setup.jpg)    | [Compact](screenshots/p4-small.jpg)     | [Menu](screenshots/p4-small-paused.jpg)    |
| Portrait | [390×844](screenshots/p4-portrait-setup.jpg) | [Portrait](screenshots/p4-portrait.jpg) | [Menu](screenshots/p4-portrait-paused.jpg) |
| Tablet   | [1024×768](screenshots/p4-tablet-setup.jpg)  | [Landscape](screenshots/p4-tablet.jpg)  | [Menu](screenshots/p4-tablet-paused.jpg)   |

[Low](screenshots/p4-low.jpg) · [Balanced](screenshots/p4-balanced.jpg) · [High](screenshots/p4-high.jpg) · [Ultra](screenshots/p4-ultra.jpg)

## Reviews and gates

### Physics

No game or tuning files changed. TickClock still runs at 60 Hz. The new pressure fixture exercises 2,160 ticks over 36 seconds. Input sampling and stepping precede the presentation cap. Countdown, timer, pause, reset and rematch fixtures cover state boundaries.

### Game AI

Existing deterministic braking, steering, recovery, overtaking, nitro and progress fixtures still apply. Near and far opponent models share the same authoritative vehicle state. Detail changes never remove a competitor from the world.

### Performance

See the [comparison and limitations](phase-4-performance.md). The rig reuses three texture maps per scene. Each remaining decal and shader texture follows scene disposal. Local additive rail glow uses a single transparent pass. Automatic trims dust, spark writes and distant detail before lowering presentation cadence. The showroom rests when settled. A controlled browser probe at 640×360 and DPR 2 drove the production Test Drive loop with injected 60 ms timestamps, then 16.67 ms timestamps. It visited reduction stages 0–7, resized from 800 to 720 to 512 backing pixels wide, recorded 30 draws per simulated second while capped, recovered to stage 6, and returned to 1280 pixels with manual Ultra. This measures controller behavior under synthetic timing. The WASM experiment runs only in Node and an isolated browser page.

### UI

Reviewed grid legibility, map positioning, distinct reset and pause targets, brake and steering feedback, text for active boost, portrait advice and cutoff protection. The narrow-layout test compares bounding boxes at 320×568 through 1024×768 with simulated insets. Desktop, phone, tablet and graphics captures are linked above. Real thumb reach and screen-reader behavior remain to be checked.

### QA

QG-001 links each feature to the table above. Local `npm run verify` passed lint, formatting, 43 Vitest cases, type checking, production build, size budgets, workflow checks and 15 Playwright cases. QG-003 combines unit and production browser tests with the device and benchmark matrix. QG-007 also covers the Test Drive portrait hint. The original rotation test caught an unintended copy change. Restored the original Test Drive instruction and kept the landscape label for Solo Race. Explicit pointer capture previously kept steering active after drag-out. Window movement checks now release that pointer and preserve the other pedal. The new HUD test initially detected overlapping speed and charge at 568×320 and 640×320. A first spacing adjustment cleared the bounds test but placed the charge indicator over the exhaust. The final layout puts it on a dark backing below the reset controls. See the narrow capture and automated overlap test. A 101-touch repeat exposed delayed movement at launch. A bounded player interpolation adjustment and unit test now cover that case. See the repeated measurements in the performance report.

### Security

QG-005 covers the dependency audit (zero vulnerabilities reported), staged secret scans, rights review, locked dependencies and unchanged Actions permissions. The standalone WASM test reads the installed package and serves fixed in-memory resources on loopback. Snapshot code records aggregate counters only. No remote script executes in the game. The local AgentOS check scans the distribution and retains prior scope checks.

### Documentation

QG-002 covers branch ancestry, scoped diff, bundle budgets, [handoff and rollback](handoff.md), review evidence and PR checks. QG-006 and QG-008 stay reserved. No numerical rating or independent agents are claimed. [Workflow](../AGENTOS.md) documents the original upstream validator limitation.
