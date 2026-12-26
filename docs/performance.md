# Performance budgets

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

Coarse pointers default to Balanced, other devices to High. A further area cap targets about 4.19 million pixels. The showroom sleeps when motion settles. In driving, all tiers preserve kerbs, signs, lane lines, a contact shadow and identical collision meshes.

- Low omits dust, distant silhouettes, rooftop details, rail posts, secondary asphalt sampling and additive rail glow. Starting in Low also disables MSAA.
- Balanced adds the secondary grit texture, roofline, distant towers, posts and slip particles.
- High adds directional asphalt detail, longer sign visibility, rooftop beacons, local rail glow and rear light spill.
- Ultra strengthens the glow and paint environment response and layers a tighter contact shadow. Runtime shadow maps remain reserved.

Changing quality while paused resizes the buffer and updates detail immediately. Context-level MSAA changes on re-entry. Two consecutive sub-46 FPS samples on coarse pointers reduce buffer dimensions to 75%. Two more slow samples cap presentation near 30 Hz. Changing quality or starting a new drive clears that adaptation.

- Target sustained 60 FPS on capable desktop and mobile hardware (16.67 ms/frame), with a stable 30 FPS fallback (33.33 ms). Present at higher refresh rates where measured headroom permits. Keep simulation at fixed ticks.
- For later races, start with p95 CPU budgets of 4 ms simulation and 5 ms submission per 60 Hz frame. Track GPU time separately when timer queries are supported. Use rolling frame time and hysteresis to reduce render scale before lowering LOD, shadows and selective bloom. Delay upgrades during thermal stress. Avoid quality changes during isolated loading spikes.
- Instance repeated city and boundary geometry, split distant track sectors for culling, pool particles and pickups, share materials and prefer compressed GLB and KTX2 with capability-aware fallbacks. Release inactive GPU resources with explicit ownership.
- Log profile, renderer, viewport, power mode and build. Measure frame p50/p95/p99, dropped frames, input latency, draw calls, triangles, textures and geometry counts. Use heap snapshots when available. Compare warm steady states over ten rematches. Investigate any monotonic resource growth, unexpected retained listeners or increasing heap after collection.
- Before release test Chrome and Edge on both laptop GPUs, Android Chrome, iPhone Safari, tablet Safari and desktop Firefox. Exercise resizing, orientation changes, context loss, tab suspension and an unsupported path. Record emulation separately.
