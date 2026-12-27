# Performance budgets

## Phase 5 · Private racing

Windows 11, integrated AMD Radeon 860M, ANGLE D3D11, headless Chrome 159.0.8154.113, DPR 1. Four independent browser processes on this laptop used real WebRTC with loopback emulators. No relay or physical mobile connection was measured. [Reproduction commands](networking.md#local-reproduction). All numbers below are observations from individual runs. The Phase 4 comparison below used a different viewport and bot workload.

### Production preview

`node scripts/private.mjs --full` rejected a fifth join and completed one minute after GO. All four clients showed Rio, Echo, Blaze and Atlas in that order. The script opened both desktop menus, closed the guest peer connection, drove using two simultaneous touch inputs on each phone profile and verified all peer connections closed on return. Frame interval percentiles are individual browser callback deltas during driving. FPS and renderer CPU submission are averages over one-second engine windows after three warmup samples. CDP TaskDuration covers main-thread tasks including UI and script work between early driving and results. Heap is an uncollected JS sample in decimal MB. Geometries reflect first and last sampled views, including newly visible road sectors.

| Driver             | Size / profile    |   FPS | p50 / p95 / p99 ms | Submit ms | Task s | JS MB start → end | Geometries |
| ------------------ | ----------------- | ----: | ------------------ | --------: | -----: | ----------------- | ---------- |
| Atlas, host        | 1280×720 High     | 60.00 | 16.7 / 16.8 / 16.8 |      1.78 |  13.47 | 54.17 → 44.28     | 205 → 224  |
| Blaze, interrupted | 960×540 High      | 59.93 | 16.7 / 16.8 / 16.8 |      1.70 |  12.98 | 51.40 → 40.06     | 157 → 198  |
| Rio                | 844×390 Automatic | 59.84 | 16.7 / 16.8 / 16.8 |      1.70 |  13.94 | 50.18 → 40.25     | 124 → 189  |
| Echo               | 844×390 Automatic | 59.82 | 16.7 / 16.8 / 16.8 |      2.07 |  14.67 | 54.05 → 61.39     | 184 → 216  |

The free-drive check (`npm run measure`, 1360×800) recorded 60.00 FPS, 16.8 ms p95 and 16.9 ms p99 over 35 seconds. All five returns freed the world, geometries and textures. Other local checks ran concurrently during this free-drive measurement. Hosting plus rendering stayed near the refresh ceiling in the measured race. The extra JS heap on Echo (+7.34 MB) and increasing visible resource counts deserve a longer multiplayer soak. A single race cannot establish a memory plateau.

A repeat for the results screenshot ran alongside the full regression suite on the same GPU. Host FPS fell to 56.74 with 17.0 ms p95, 49.8 ms p99 and 4.04 ms mean submission. Guest rates ranged from 56.03 to 57.31. All four browsers still finished in agreement. The screenshot uses that second run with animations disabled at capture. Avoid concurrent WebGL test loads for frame comparisons.

### Network instrumentation

`npm run measure:private` runs a separate development build to expose counters without shipping diagnostic events in production. In this run host FPS was 59.97. Host simulation totaled 2404.7 ms over 3780 ticks including countdown (0.636 ms/tick). Input packet dispatch and validation took 15.8 ms across 5640 packets (0.0028 ms/packet). Serialization took 35.3 ms over 1260 snapshots (0.028 ms/frame). Each four-car snapshot was 348 bytes. Guest dispatch including reconciliation took 124.1/1241, 146.1/1260 and 130.6/1260 ms/packet totals (means 0.100, 0.116 and 0.104 ms). Interpolation delay is configured at five ticks (83.3 ms) behind the advancing received timeline, plus transit and rendering delay. No end-to-end input-to-photon measurement is implied.

| Guest | Host sent / received bytes | Last negotiation ms at host | Guest peak buffered bytes | Mean / max pre-correction m |
| ----- | -------------------------- | --------------------------: | ------------------------: | --------------------------- |
| Blaze | 443254 / 69051             |                         942 |                        57 | 0.030 / 11.66               |
| Rio   | 449662 / 69792             |                        1842 |                        58 | 0.410 / 1.72                |
| Echo  | 449737 / 69746             |                        1366 |                        69 | 0.429 / 1.68                |

Totals include control through the last sample, with roughly 7 kB/s of outbound snapshot payload per guest at 20 Hz. They exclude SCTP, encryption, ICE and database overhead. The first link was renegotiated. Host peak bufferedAmount sampled before sends was 348 bytes. Final RTT samples were 3–4 ms. No application backpressure drops were counted. Reconnection can require a visible correction. The two unaffected guests stayed below the four-metre snap threshold.

### Deterministic impairment

The [unit fixture](../tests/unit/private.test.ts) routes a guest through queued packets into a four-car host world. Each seventh transmission can gain six ticks of jitter. Every thirteenth unreliable message drops. The script compares simultaneous host and predicted guest positions during ticks 211–599 and checks identical final order after 3780 authority ticks. The reorder count measures deliveries that bypassed an earlier queued message. These are simulated conditions with contact and braking, not WAN observations. Timing changes the physical path. The rows do not imply that increasing delay improves accuracy.

| One-way delay ms | Lost | Reordered | Position p95 / peak m | Mean pre-correction m |
| ---------------: | ---: | --------: | --------------------- | --------------------: |
|                0 |  242 |       610 | 1.49 / 3.62           |                 0.284 |
|               50 |  242 |       611 | 4.73 / 5.83           |                 0.285 |
|              100 |  241 |       608 | 6.10 / 6.13           |                 0.020 |
|              200 |  242 |       610 | 0.18 / 0.41           |                 0.030 |

The production manifest budget check measured showroom 225,064 bytes, extra drive 1,664,432 bytes and private lobby 80,335 bytes gzip including its additional dependencies. The private entry has a 115 KiB limit. The existing embedded Rapier chunk still produces a size warning.

## Phase 4 · Cross-device reliability

[Matched measurements, CPU and renderer tables, input timing, WASM experiment, endurance and retained object counts](phase-4-performance.md) · [Browser and device matrix](phase-4.md#device-matrix)

High on the integrated Radeon 860M reached 60.00 browser callbacks/s with four concurrent boosts and 17.6 ms p99 at 1360×800, DPR 1. In that test the sampled peak texture count fell from 31 to 22. Some shorter runs still showed 33 ms intervals. Treat mobile layout checks as emulation. Real-device frame rates and thermals remain unmeasured.

## Phase 3 · Solo Race

Windows 11, Ryzen AI 7 350 and integrated Radeon 860M via ANGLE D3D11. Installed headless Chrome 159.0.8154.113 at 1360×800, DPR 1, High. Build with `npm run build`. Use `npm run measure` for the free-drive comparison and `npm run measure:race` for the matrix below. Both serve a production build under /nitro-x/ on port 4189. Run them separately. Each race begins at the actual grid. The script holds W after GO, allowing barrier contact. In the Hard sessions it adds Space above 48 km/h. The boosted counter reached four concurrent users in both. The results capture comes from the uninterrupted three-minute run. Medium uses no player boost and no simultaneous activation was requested.

A fresh Phase 2 build at 0f26a79 measured 60.00 frames/s over 35 seconds, mean 16.67 ms, p95 17.3, p99 17.5 and max 18.0 ms. Tick cost was 0.26–0.48 ms, rendering submission 1.02–1.29 ms, with 82–91 draws, 136,110–140,038 triangles, 76 geometries and 18–21 textures. After five returns, collected heap went from 12.47 to 13.22 MB. Historical measurements follow below.

The Phase 3 repeat of that same 35-second free drive averaged 60.00 FPS, mean 16.67 ms, p95 17.0, p99 17.4 and max 17.7 ms. It submitted 82–90 draws and 136,110–140,038 triangles with 76 geometries and 18–21 textures. Collected heap rose from 12.52 to 13.69 MB across five returns. Each return showed 96 DOM nodes, 195 listeners and a freed world with zero tracked geometries or textures.

The repeat cost more CPU time (0.36–0.72 ms/tick and 1.55–2.65 ms/submission). First drive entry took 2.29 s versus 1.32 s on the Phase 2 run. Even the unchanged, independently cached Rapier import took 460 ms versus 174 ms. Runs were hours apart with power state uncontrolled. Treat load time as an open comparison for matched power conditions. The one-car path creates no race, opponents or pickups. The AgentOS validator runs in Node after bundling.

### Native browser frame intervals

| Scenario                       | Frames |   FPS | Mean ms | p95 ms | p99 ms | Max ms | Over 33.34 ms |
| ------------------------------ | -----: | ----: | ------: | -----: | -----: | -----: | ------------: |
| Test Drive · 10 s              |    600 | 60.10 |   16.64 |   16.8 |   17.2 |   33.4 |             1 |
| 2 cars · 10 s                  |    599 | 59.95 |   16.68 |   17.3 |   33.3 |   33.5 |             3 |
| 3 cars · 10 s                  |    599 | 60.00 |   16.67 |   17.1 |   17.4 |   17.7 |             0 |
| 4 cars · 10 s                  |    600 | 60.00 |   16.67 |   17.2 |   17.6 |   18.2 |             0 |
| 4 cars with nitro · about 12 s |    717 | 60.00 |   16.67 |   17.2 |   17.4 |   17.8 |             0 |
| 4 cars with nitro · 180 s      | 10,815 | 59.99 |   16.67 |   17.3 |   17.6 |   33.6 |            12 |

### CPU, rendering and memory

Per-tick and per-frame costs are ranges of approximately one-second sample averages in milliseconds. Total tick includes clock, controllers, physics, progression and pickups. Fleet includes impulse application, world step and pose reads. Bot timing also includes command selection and boost decisions. The Test Drive measurement combines clock and world work. Rendering records CPU submission only. GPU completion, VRAM bytes and physical mobile performance remain unmeasured.

| Scenario    | Total tick  | Fleet       | Bot and input | Render    | Draws   | Triangles       |
| ----------- | ----------- | ----------- | ------------- | --------- | ------- | --------------- |
| Test Drive  | 0.411–0.561 | Combined    | —             | 0.97–1.92 | 84–87   | 139,748–140,034 |
| 2           | 0.462–0.635 | 0.389–0.543 | 0.033–0.057   | 1.34–2.02 | 111–137 | 171,540–182,725 |
| 3           | 0.546–0.716 | 0.446–0.579 | 0.048–0.082   | 1.70–2.55 | 104–181 | 167,076–223,305 |
| 4           | 0.649–0.834 | 0.552–0.692 | 0.032–0.097   | 1.93–2.64 | 93–189  | 140,282–245,573 |
| 4 boosted   | 0.565–0.728 | 0.462–0.633 | 0.023–0.093   | 1.68–2.58 | 89–211  | 136,535–245,705 |
| 4 sustained | 0.631–1.157 | 0.511–1.031 | 0.020–0.102   | 1.59–3.50 | 85–211  | 136,154–245,705 |

| Scenario    | Geometries | Textures | Collected JS MB in scene → showroom |
| ----------- | ---------: | -------: | ----------------------------------: |
| Test Drive  |         76 |    18–20 |                       13.32 → 12.41 |
| 2           |        121 |    22–24 |                       14.23 → 12.78 |
| 3           |        163 |    25–27 |                       14.63 → 12.83 |
| 4           |        205 |    28–30 |                       15.06 → 12.88 |
| 4 boosted   |    205–215 |    28–31 |                       15.04 → 12.89 |
| 4 sustained |    205–226 |    28–32 |                       15.45 → 13.15 |

Every scenario reported a freed world and zero renderer geometries and textures on exit. Counters sample individual frames and vary with culling and first use. Peak draw count increases in the pack. Lower opponent mesh subdivisions, distance proxies and batched token meshes limit this cost. The initial two-, three- and four-car launches had single-frame stalls of 150, 166.5 and 183.4 ms. CPU samples implicated the first physics step. Priming the collision world at load and restoring the grid reduced those launch maxima to 33.5, 17.7 and 18.2 ms. Frame times still occasionally exceed budget. Different power and scheduling conditions can affect comparisons.

The gzip budget check counted 223,962 bytes for startup and 1,663,136 extra for drive versus 219,107 and 1,657,831 in Phase 2. Setup is lazy and separately loads its UI and the shared circuit definition. The compat module retains its Vite advisory. There are no new package dependencies. The static workflow check runs after build and found no AgentOS content in dist.

### Rematch resource check

Run `npm run measure:race -- --rematches`. This separate lifecycle test plays a one-minute race and clicks Rematch ten times on the results screen. It feeds the presentation clock 100 ms per callback, advancing six actual fixed ticks per frame. It samples cadence independently from native browser timestamps. This compresses 11 races into a stress test and does not reproduce the wall time of eleven ordinary races.

- First race cadence was 58.26 FPS. Rematches 1–10 measured 59.99–60.00 native callbacks/s, p95 17.2–17.3 ms, p99 17.4–17.6 ms and longest interval 18.9 ms.
- Rematch sample averages ranged from 0.207–0.820 ms/tick total, 0.172–0.748 ms fleet, 0.003–0.042 ms pilots and input, and 1.31–4.15 ms/render submission. Samples showed 76–212 draws and 128,145–246,081 triangles.
- Each result had four rows, one highlighted player and 0:00 remaining. The world release counter reached ten. All ten rematches held 220 renderer geometries and 32 textures, 428 DOM nodes, 232 listeners and 22,364,035 backing bytes. The final exit freed the eleventh world and returned geometry and texture counters to zero.
- Post-collection JS heap was 15.03 MB at the first result, 15.21 MB at rematch one, 15.42 MB at five and 15.60 MB at ten. After returning to the showroom it was 13.58 MB. This small upward drift warrants longer retained-object profiling. Stable tracked resources alone cannot prove absence of leaks.

## Phase 2 · Neon City

Run `npm run build` then `npm run measure` with installed Chrome and port 4189 free. The script measures the production preview, waits for showroom rotation, then enters Test Drive five times. It samples browser animation frames under full throttle for nine seconds on the first visit and 35 seconds on the second. The longer run includes barrier contact with no steering. The two-lap physics test is separate. The three remaining visits exercise loading and disposal.

Windows 11, Ryzen AI 7 350, integrated Radeon 860M via ANGLE D3D11, headless Chrome 159.0.8154.113, High at 1360×800 and DPR 1. The comparison uses a fresh Phase 1 build at `e9d1924` instrumented for the same nine seconds and five visits. The original six-second sample remains below.

| Measurement                    | Phase 1 · 9 s |   Phase 2 · 9 s |  Phase 2 · 35 s |
| ------------------------------ | ------------: | --------------: | --------------: |
| Browser frames/s               |         60.00 |           60.00 |           60.00 |
| Mean / median interval (ms)    |  16.67 / 16.7 |    16.67 / 16.7 |    16.67 / 16.7 |
| p95 / p99 interval (ms)        |   17.3 / 17.6 |     17.3 / 17.6 |     17.3 / 17.5 |
| Maximum interval (ms)          |          18.0 |            17.8 |            17.9 |
| Intervals over 33.34 ms        |             0 |               0 |               0 |
| Clock and physics CPU ms/tick  |   0.300–0.422 |     0.315–0.468 |     0.245–0.485 |
| Render submission CPU ms/frame |   0.847–1.003 |     1.054–1.392 |     0.985–1.390 |
| Draw calls                     |         59–67 |           85–87 |           82–91 |
| Submitted triangles            | 94,746–95,214 | 139,748–140,034 | 136,112–140,038 |
| Renderer geometries / textures |       67 / 11 |      76 / 18–20 |      76 / 18–21 |

Values for per-tick and per-frame CPU time are ranges of one-second averages. Renderer counters sample one frame per interval, including warmup after the first sample. Frame intervals measure requestAnimationFrame cadence. GPU completion time, VRAM bytes and end-to-end input latency were unavailable. The increased geometry and shader work fit this machine's frame budget. Mobile layouts used Chromium emulation. Physical device frame rates and thermal stability remain unmeasured.

| Mode switching                 |                           Phase 1 |                           Phase 2 |
| ------------------------------ | --------------------------------: | --------------------------------: |
| Navigation to showroom heading |                          1,562 ms |                          1,444 ms |
| First Test Drive click to HUD  |                          1,316 ms |                          1,350 ms |
| Subsequent entries             |                        348–371 ms |                        435–502 ms |
| Grounds construction           |                      54.7–75.3 ms |                      47.7–65.6 ms |
| Return to showroom heading     |                        324–396 ms |                        324–617 ms |
| JS heap after collection, MB   | 12.12, 12.23, 12.39, 12.70, 12.84 | 12.72, 12.73, 12.90, 13.12, 13.21 |
| Backing storage, MB            |                             11.37 |                             12.18 |

Switch timings include automation. Grounds construction times synchronous scene setup only. Import, spline creation, Rapier world construction, shader compilation and first draw are included in entry. The showroom averaged 60.00 callbacks/s over five seconds. Each exit freed its world and reported zero renderer geometries and textures. Heap rose by 0.49 MB after collection over the five returns. The backing storage change inside the Phase 2 run was 41 bytes.

For a separate disposal check, run `npm run measure -- --switches-only` for 20 short visits with 500 ms in drive. The first, tenth and twentieth post-collection heaps were 12.28, 13.44 and 13.69 MB. All 20 worlds were freed and renderer geometry and texture counters returned to zero. DOM counts were 92 nodes and 194 listeners at 19 exits. A transient 209 nodes and 204 listeners on exit six cleared on the next measurement. Backing storage grew seven bytes. The heap trend slowed but did not fully flatten. Compare retained objects over longer sessions before drawing a leak-free conclusion.

### Loading and rendering costs

The manifest gate reports 219,107 bytes gzip for startup and 1,657,831 additional bytes for driving, within 250 and 1,750 KiB respectively. The 4.33 MB minified Rapier compat module includes embedded WebAssembly and triggers the 600 kB Vite warning. Separate lazy import keeps it off the showroom path and allows independent browser caching across scene edits. Dynamic import plus initialization took 201.7 ms on first entry and at most 0.1 ms on subsequent visits. Loading stages show engine, physics and circuit preparation. Profile standalone streaming WASM over a throttled connection before changing builds. Local preview cannot predict public network delay.

## Phase 1 measurements (historical)

Production preview on Windows 11, Ryzen AI 7 350, Chrome 159.0.8154.113 headless with Radeon 860M via ANGLE D3D11, 1360×800, DPR 1, High. The Phase 1 script serves the build locally on 4189, measures showroom auto-rotation, switches three times, holds W for six seconds on the first visit and samples renderer counters once a second. Browser automation is included in switch timings.

| Observation                                | Local measurement                                                                     |
| ------------------------------------------ | ------------------------------------------------------------------------------------- |
| Showroom startup and auto-rotation         | 2.03 s from navigation to heading, 59.99 callbacks/s over five seconds                |
| Acceleration                               | 59.83 callbacks/s, median 16.7 ms, p95 17.3 ms, longest 33.3 ms                       |
| Clock and physics CPU time                 | 0.43–0.56 ms per tick across one-second samples                                       |
| Rendering CPU time                         | 1.57–1.90 ms per renderer submission. GPU completion time was unavailable.            |
| Three.js counters                          | 64–67 draws, 94,994–95,214 triangles, 67 geometries, 11 textures                      |
| Entry time                                 | 2.306 s cold, 0.654 and 0.725 s warm                                                  |
| Return time                                | 0.669, 0.637 and 0.604 s                                                              |
| JS heap after return and forced collection | 12.53, 12.24 and 12.43 MB. Backing storage stayed at 11.37 MB.                        |
| Disposal                                   | Rapier world freed and renderer geometry count zero on each of three exits            |
| JS transfer estimates                      | 218,727 bytes gzip for index plus showroom, 1,653,074 additional bytes for Test Drive |

The sample shows no monotonic heap increase over three cycles. It cannot establish long-session stability, physical mobile performance or GPU memory usage. The benchmark samples presentation scheduling independently of the fixed 60 Hz simulation. CI uses software rendering, so its timings are unsuitable for hardware claims.

The original 250 KiB startup gate remains. The lazy Rapier compat chunk includes base64 WebAssembly and exceeds Vite's 600 kB warning. The drive-specific limit is 1,750 KiB gzip. Evaluate a standalone WASM build before adding large new dependencies. The test ground batches repeated elements with instancing, limits skyline density on Low and Balanced, and uses a contact texture without real-time shadows, reflections or postprocessing. Low also disables MSAA. After two consecutive sub-46 FPS samples on coarse-pointer hardware, buffer dimensions fall to 75%. Two further slow samples enable a roughly 30 Hz presentation cap for the session. The fallback is one-way until reentry to avoid oscillation. Actual device behavior requires measurement.

## Phase 0 measurements

On Windows 11 x64 with Ryzen AI 7 350, headless Chrome 159.0.8154.113 used the Radeon 860M via ANGLE D3D11. A production build at 1360×800, DPR 1, High, auto-rotation on, yielded 300 requestAnimationFrame intervals over 5000.5 ms after two seconds of warmup. Mean cadence was 59.99 callbacks/s, median 16.7 ms, p95 17.4 ms and maximum 17.5 ms. Run `npm run build` then `npm run measure` with Chrome installed to repeat. The result measures browser scheduling during a small scene. It does not measure GPU completion, long-term stability or gameplay FPS. No mobile performance data is available.

The Phase 0 JS budget was 250 KiB gzip combined, enforced by scripts/budget.mjs. Initial local output was 214,604 bytes using Node zlib. Browser smoke tests use software WebGL and should not be used for hardware comparisons.

## Profiles and targets

| Profile  | DPR ceiling | Showroom reflection per axis | Reserved shadow map / active LOD |
| -------- | ----------- | ---------------------------- | -------------------------------- |
| Low      | 1           | Off                          | Off / 0                          |
| Balanced | 1.25        | 25%                          | 512 / 1                          |
| High     | 1.5         | 50%                          | 1024 / 2                         |
| Ultra    | 2           | 75%                          | 2048 / 3                         |

Primary coarse pointers default to Automatic starting at Balanced. Other devices default to High. A further area cap targets about 4.19 million pixels. The showroom sleeps when motion settles. In driving, all tiers preserve kerbs, signs, lane lines, a contact shadow and identical collision meshes.

- Low omits dust, distant silhouettes, rooftop details, rail posts, secondary asphalt sampling and additive rail glow. Starting in Low also disables MSAA.
- Balanced adds the secondary grit texture, roofline, distant towers, posts and slip particles.
- High adds directional asphalt detail, longer sign visibility, rooftop beacons, local rail glow and rear light spill.
- Ultra strengthens the glow and paint environment response and layers a tighter contact shadow. Runtime shadow maps remain reserved.

Changing quality while paused resizes the buffer and updates detail immediately. Context-level MSAA changes on re-entry. [Automatic](architecture.md#adr-016--bounded-adaptive-presentation-accepted) uses rolling frame times, stepped reductions, asymmetric recovery and a final 30 Hz presentation target. Manual profiles ignore sustained pressure. Six synthetic callback rates from 30 to 120 Hz exercise the 30-draw schedule. Real display delivery can still vary.

- Target sustained 60 FPS on capable desktop and mobile hardware (16.67 ms/frame), with a stable 30 FPS fallback (33.33 ms). Present at higher refresh rates where measured headroom permits. Keep simulation at fixed ticks.
- For later races, start with p95 CPU budgets of 4 ms simulation and 5 ms submission per 60 Hz frame. Track GPU time separately when timer queries are supported. Use rolling frame time and hysteresis to reduce render scale before lowering LOD, shadows and selective bloom. Delay upgrades during thermal stress. Avoid quality changes during isolated loading spikes.
- Instance repeated city and boundary geometry, split distant track sectors for culling, pool particles and pickups, share materials and prefer compressed GLB and KTX2 with capability-aware fallbacks. Release inactive GPU resources with explicit ownership.
- Log profile, renderer, viewport, power mode and build. Measure frame p50/p95/p99, dropped frames, input latency, draw calls, triangles, textures and geometry counts. Use heap snapshots when available. Compare warm steady states over ten rematches. Investigate any monotonic resource growth, unexpected retained listeners or increasing heap after collection.
- Before release test Chrome and Edge on both laptop GPUs, Android Chrome, iPhone Safari, tablet Safari and desktop Firefox. Exercise resizing, orientation changes, context loss, tab suspension and an unsupported path. Record emulation separately.
