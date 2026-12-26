# Phase 4 · Mobile and rendering

## Matched race matrix

Installed Chrome 159.0.8154.113, headless Windows 11, Ryzen AI 7 350, Radeon 860M via ANGLE D3D11, 1360×800 CSS pixels, DPR 1, High. Production previews served at /nitro-x/. Use `npm run measure:race -- --matrix` with the current script. Set BENCH_DIST to a saved production directory from 7903ca2 to repeat Phase 3. The short matrix uses fresh pages, W, no player steering, barrier contact allowed. Ten seconds per car count, Medium for races. The last race uses Hard with Space above 48 km/h for about twelve seconds. Both builds recorded four simultaneous boosts. Entry time is excluded from cadence. Hardware, browser, automation and profile match. Run order, power state and background scheduling were uncontrolled.

These are requestAnimationFrame intervals in milliseconds. FPS means callbacks per second, independent of panel presentation. Spikes count intervals strictly over 33.34 ms. 1 denotes Test Drive. Stress is a separate ten-minute run, with overlapping development and browser activity.

| Build and racers |   FPS |  p50 |  p95 |  p99 |  Max | Spikes | Intervals |
| ---------------- | ----: | ---: | ---: | ---: | ---: | -----: | --------: |
| P3 · 1           | 60.00 | 16.7 | 17.3 | 17.6 | 17.8 |      0 |       600 |
| P3 · 2           | 60.00 | 16.7 | 17.2 | 17.4 | 17.6 |      0 |       599 |
| P3 · 3           | 60.00 | 16.7 | 17.2 | 17.5 | 17.7 |      0 |       599 |
| P3 · 4           | 60.00 | 16.7 | 16.8 | 17.2 | 19.1 |      0 |       600 |
| P3 · 4 boost     | 59.92 | 16.7 | 17.2 | 17.6 | 33.4 |      1 |       715 |
| P4 · 1           | 59.65 | 16.7 | 17.2 | 33.3 | 33.4 |      3 |       596 |
| P4 · 2           | 60.05 | 16.7 | 17.2 | 33.3 | 33.5 |      5 |       600 |
| P4 · 3           | 60.05 | 16.7 | 17.0 | 33.3 | 33.4 |      4 |       600 |
| P4 · 4           | 60.25 | 16.7 | 16.8 | 17.4 | 17.6 |      0 |       602 |
| P4 · 4 boost     | 60.00 | 16.7 | 17.3 | 17.6 | 17.9 |      0 |       716 |
| Stress · 600 s   | 60.76 | 16.7 | 17.2 | 17.6 | 50.1 |     80 |     36474 |

Per-tick and CPU submission milliseconds are ranges of roughly one-second sample averages. Fleet includes the physics world and vehicle controllers. Pilots include input and boost selection. In Test Drive, fleet uses the single drive timing. Resource columns sample renderer.info. Heap is post-collection decimal MB at the end of the scenario. Texture counts reflect map reuse. GPU completion, total VRAM, power and temperature are unmeasured.

| Build and racers | Tick        | Fleet       | Pilots      | Submit      | Calls   | Triangles     | Geometries | Textures | Heap MB |
| ---------------- | ----------- | ----------- | ----------- | ----------- | ------- | ------------- | ---------- | -------- | ------: |
| P3 · 1           | 0.287–0.458 | 0.287–0.458 | 0.000       | 1.067–1.293 | 85–87   | 139748–140034 | 76         | 18–20    |   13.46 |
| P3 · 2           | 0.489–0.593 | 0.425–0.485 | 0.020–0.053 | 1.120–1.673 | 93–137  | 140594–182725 | 121        | 22–24    |   14.29 |
| P3 · 3           | 0.582–0.672 | 0.469–0.540 | 0.038–0.069 | 1.495–1.983 | 106–181 | 167324–223305 | 163        | 25–27    |   14.69 |
| P3 · 4           | 0.530–0.675 | 0.463–0.561 | 0.018–0.066 | 1.370–2.322 | 94–189  | 140594–245573 | 205        | 28–30    |   15.05 |
| P3 · 4 boost     | 0.612–0.755 | 0.526–0.640 | 0.028–0.070 | 1.300–2.253 | 89–211  | 136535–245705 | 205–215    | 28–31    |   15.11 |
| P4 · 1           | 0.318–0.405 | 0.318–0.405 | 0.000       | 0.715–0.890 | 82–85   | 136084–136370 | 76         | 18–20    |   13.33 |
| P4 · 2           | 0.480–0.587 | 0.407–0.472 | 0.030–0.066 | 0.980–1.312 | 104–135 | 163660–179061 | 121        | 19–21    |   14.16 |
| P4 · 3           | 0.488–0.611 | 0.423–0.521 | 0.030–0.047 | 0.907–1.589 | 103–179 | 163648–219641 | 163        | 19–21    |   14.57 |
| P4 · 4           | 0.546–0.675 | 0.462–0.552 | 0.023–0.066 | 1.213–1.756 | 103–187 | 163412–241909 | 205        | 19–21    |   14.94 |
| P4 · 4 boost     | 0.554–0.752 | 0.474–0.642 | 0.028–0.072 | 1.017–1.749 | 87–209  | 132871–242041 | 205–215    | 19–22    |   14.99 |
| Stress · 600 s   | 0.463–1.557 | 0.398–1.493 | 0.007–0.128 | 0.752–2.721 | 73–202  | 125892–241953 | 205–226    | 19–23    |   12.28 |

The first three Phase 4 samples showed recurring 33 ms intervals despite lower submission cost. A second paired run on the same laptop and settings repeated the first three scenarios in order. Phase 3 p99 was 17.7, 17.6 and 17.6 ms (60.00, 59.99 and 59.99 callbacks/s). Phase 4 p99 was 17.6, 17.5 and 17.7 ms (60.00 callbacks/s in each). No repeat interval exceeded 33.34 ms. The initial tail regression did not reproduce. Its cause is unconfirmed. Retain the change because p95 remained comparable, four-car resource use fell and the longer free-drive run sustained 60 Hz. Continue tracking tail latency under controlled power conditions.

The boosted pack dropped from 31 to 22 sampled textures, 211 to 209 peak draws and 245,705 to 242,041 peak triangles. Shared decal maps remove three duplicate textures per opponent. Drawing the two additive rail strips once removes the redundant back pass. The number of rigs and the 60 Hz simulation are unchanged.

In the boosted short run, Pulse Tunnel sector p50/p95/p99 stayed at 16.7/17.3/17.6 ms across both builds (138 intervals each). Skyline Bend changed from 16.7/17.2/17.6 to 16.7/17.4/17.6 (232 intervals each). Sector names come from the HUD. Pulse Tunnel sector includes the short exit beyond the roof. Launch District p99 changed from 17.6 to 17.5. Camera, traffic and culling change continuously.

## Sustained race

`npm run measure:race -- --endurance` ran the full 600-second race with the player and three Hard opponents, full throttle and boost. The first 1,800 intervals averaged 59.97 callbacks/s with 17.2/17.5 ms p95/p99. The last 1,800 averaged 59.65 with 17.3/33.2 ms and eight spikes. The overall mean was 16.46 ms. Browser cadence varied during concurrent checks. Skyline Bend reached 33.3 ms p99. The final table contained four positions and one highlighted player at 0:00. Collected heap fell from 12.28 to 10.10 MB on return to showroom. The world was released and both tracked renderer counters reached zero. This stress run used the first Phase 4 High build before the last narrow-screen spacing and fallback pacing changes. High bypasses the automatic limit. This run cannot establish thermal causality or performance on a phone.

## Lazy loading and packaging

`npm run measure:wasm` served the installed 0.21.0 compat module from memory under /nitro-x/ with gzip and a one-hour cache. The experiment checked byte equality against the package's 3,082,103-byte standalone WASM and substituted a relative binary URL in memory for the split case. Five alternating pairs used new browser contexts and a second navigation for warm loads. Each imported Rapier, initialized the world, stepped a sphere 60 times and freed the world. Every final y position was 5.074564 m rounded. These timings isolate initialization and stepping from the rest of the game.

| Format          |         Gzip bytes | Cold median ms | Cached median ms |
| --------------- | -----------------: | -------------: | ---------------: |
| Embedded        |          1,645,573 |          170.2 |             40.7 |
| Loader and WASM | 40,982 + 1,176,707 |          145.3 |             29.7 |

Cached resource transfer sizes were zero. Splitting saved 427,884 compressed bytes in this experiment, but it required rewriting private generated glue outside the package's public entry point. Keep the tested lazy entry pending a supported integration and complete replay comparison. The production warning for compat remains. The verified startup and additional drive budgets were 224,691 and 1,663,596 gzip bytes versus 223,962 and 1,663,136 at the Phase 3 baseline. The packaging experiment and AgentOS have no browser runtime imports.

## Retained objects and rematch stress

Use `npm run measure:race -- --rematches --heap`. This waits for actual results and clicks Rematch ten times. Injecting 100 ms per presentation callback advances six ordinary physics ticks and compresses each one-minute race. Frame intervals come from native browser timestamps. Heap snapshots are taken at results outside the frame samples. The inspector classifies JS objects by sets of own properties (for example fleet, racers and pickups) so build-time renaming of classes is harmless. Counts are a diagnostic proxy. Snapshots stay in memory.

| Revision and result | Post-GC MB | V8 code self bytes | JS objects | Closures | Race / fleet / racers |
| ------------------- | ---------: | -----------------: | ---------: | -------: | --------------------- |
| Phase 3 initial     |     15.110 |          4,781,676 |     35,431 |   13,474 | 1 / 1 / 4             |
| Phase 3 rematch 5   |     15.479 |          5,119,596 |     35,562 |   13,474 | 1 / 1 / 4             |
| Phase 3 rematch 10  |     15.653 |          5,287,108 |     35,565 |   13,474 | 1 / 1 / 4             |
| Phase 3 showroom    |     13.338 |          4,739,732 |      9,990 |   12,598 | 0 / 0 / 0             |
| Phase 4 initial     |     15.034 |          4,709,312 |     35,287 |   13,496 | 1 / 1 / 4             |
| Phase 4 rematch 5   |     15.365 |          5,010,432 |     35,417 |   13,496 | 1 / 1 / 4             |
| Phase 4 rematch 10  |     15.521 |          5,158,328 |     35,425 |   13,496 | 1 / 1 / 4             |
| Phase 4 showroom    |     13.323 |          4,717,528 |     10,012 |   12,615 | 0 / 0 / 0             |

The Phase 3 repeat grew by 543,460 bytes while V8 code self size grew by 505,432 bytes. Phase 4 grew by 487,448 bytes while code grew by 449,016 bytes. This is consistent with engine warmup contributing to drift. Heap usage and snapshot self sizes are distinct metrics. Subtraction cannot assign every retained byte. No accumulation of old race graphs appeared in the sampled counts. Monitor longer runs and native allocations separately.

All ten Phase 4 rematches held 220 geometries, 23 textures, 428 nodes, 236 listeners and 22,367,378 backing bytes. Phase 3 had 32 textures and 232 listeners. The extra pointer, orientation and page recovery listeners stay constant. Exit freed the eleventh physics world and left zero tracked geometries and textures. Each results screen had four rows, a highlighted player and 0:00.

Phase 4 rematches measured 59.42–60.00 callbacks/s, 16.7 ms median, p95 16.8–17.2, p99 16.8–18.9 and a 42.4 ms maximum. Samples ranged from 0.112–0.875 ms/tick, 0.092–0.798 ms fleet, 0–0.040 ms pilots and input, 0.64–6.26 ms submission, 75–210 calls and 126,313–242,417 triangles. Software WebGL regression tests ran concurrently during part of this stress run. Compare retained resources across iterations. Use the short matrix above for isolated rendering costs.

## Loading and response measurements

The five-cycle `npm run measure` run used the same desktop and resolution. Showroom entry was 869 ms, the first Test Drive was 691 ms with 131.8 ms physics import and initialization, and warm entries were 415, 409, 384 and 427 ms. Physics initialization then took 0.1–0.2 ms. Every exit released its world and zeroed the tracked geometry and texture counts. Collected heap went from 12.46 to 13.20 MB while 96 nodes and 196 listeners remained after each exit. The 35-second driving sample averaged 60.00 callbacks/s, p50 16.7, p95 17.4, p99 17.6 and maximum 17.9 ms.

`npm run measure:input` runs three Solo Race entries per context. Time from issuing the Start race action to the visible speed gauge includes automation, lazy loading, physics, scene preparation and the first submitted frame. Desktop uses High, 1360×800, DPR 1. Touch uses Balanced, 844×390, DPR 2 and Chrome mobile emulation. Reduced motion is enabled on both. These are individual launch samples on loopback. They cannot predict network downloads.

| Build and layout | First race ms | Warm 1 ms | Warm 2 ms |
| ---------------- | ------------: | --------: | --------: |
| Phase 3 desktop  |           813 |       446 |       431 |
| Phase 4 desktop  |           822 |       454 |       437 |
| Phase 3 touch    |           607 |       457 |       437 |
| Phase 4 touch    |           662 |       447 |       429 |

Both initial Phase 4 first race samples were slower on Phase 4, most noticeably the 55 ms touch difference. The four warm entry differences were within 10 ms. The bundle grew by 729 startup bytes and 460 incremental drive bytes. The unchanged lazy payload and variable scene preparation warrant further device profiling. Keep the small UI and controller additions within existing budgets for their usability and recovery benefits. No claim of faster cold entry.

The same command then resets Test Drive and applies 25 separate accelerations, using W or an emulated touch. Capture-phase event handling starts the clock. A MutationObserver records the first positive speed and the first frame with both positive speed and a changed interpolated minimap pose. Delivery follows the synchronous draw submission. This measures a software response proxy, excluding hardware sensing, OS input queues before dispatch, GPU completion, scanout and display latency. Position interpolation and event phase within a 60 Hz tick affect the measurements.

| Build and input          | Speed p50 / p95 ms | Movement p50 / p95 ms | Movement max ms |
| ------------------------ | -----------------: | --------------------: | --------------: |
| Phase 3 keyboard         |        12.3 / 30.4 |           20.2 / 30.4 |            30.5 |
| Initial Phase 4 keyboard |        11.9 / 21.8 |           18.1 / 30.8 |            31.8 |
| Phase 3 touch            |        16.2 / 32.4 |           19.4 / 33.1 |            34.1 |
| Initial Phase 4 touch    |        16.1 / 32.4 |           31.3 / 33.1 |            33.4 |

The initial moving-pose median rose even though input reached the speed gauge on time. A controlled follow-up reversed build order and ran 101 touch launches per build using the same script with only the touch loop and percentile indices 50, 95 and 100. Near a tick boundary, interpolation can show the old stationary transform for an extra frame. The renderer now uses a half-tick maximum lead on the first gentle movement from rest, still between the two confirmed player poses. At regular speed or during a large impact it uses standard interpolation. Simulation state and race timing are unchanged.

| 101 emulated touches      | Speed p50 / p95 ms | Movement p50 / p95 ms | Movement max ms |
| ------------------------- | -----------------: | --------------------: | --------------: |
| Phase 3                   |        16.2 / 32.7 |           16.8 / 33.0 |            34.6 |
| Phase 4 before adjustment |        16.2 / 32.8 |           30.1 / 33.1 |            34.6 |
| Phase 4 after adjustment  |        16.3 / 32.3 |           16.3 / 32.5 |            34.1 |

The small differences from Phase 3 in the final sample are within browser timing variation. The larger change is the removal of the delayed first pose seen during development. Matrix and lifecycle samples above preceded this localized presentation correction. A separate unit fixture verifies rest, acceleration, reverse and ongoing or abrupt movement.

A final 25-launch check after the adjustment recorded keyboard movement at 14.4/29.8 ms and touch movement at 16.5/32.5 ms p50/p95. First race entry in that repeat was 829 ms on desktop and 611 ms with emulated touch. Warm entries were 468/430 and 450/419 ms respectively.
