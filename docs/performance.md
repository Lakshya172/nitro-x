# Performance budgets

## Phase 1 measurements

Production preview on Windows 11, Ryzen AI 7 350, Chrome 159.0.8154.113 headless with Radeon 860M via ANGLE D3D11, 1360×800, DPR 1, High. Run `npm run build` and `npm run measure` with Chrome installed. The script serves the build locally on 4189, measures showroom auto-rotation, switches three times, holds W for six seconds on the first visit and samples renderer counters once a second. Browser automation is included in switch timings.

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

| Profile  | DPR ceiling | Reflection resolution per axis | Future shadow map / LOD |
| -------- | ----------- | ------------------------------ | ----------------------- |
| Low      | 1           | Off                            | Off / 0                 |
| Balanced | 1.25        | 25%                            | 512 / 1                 |
| High     | 1.5         | 50%                            | 1024 / 2                |
| Ultra    | 2           | 75%                            | 2048 / 3                |

Coarse pointers default to Balanced, other devices to High. A further area cap targets about 4.19 million pixels. Shadow and LOD fields are reservations. The renderer batches geometry by finish and uses built-in frustum culling. Idle rendering stops after motion settles.

- Target sustained 60 FPS on capable desktop and mobile hardware (16.67 ms/frame), with a stable 30 FPS fallback (33.33 ms). Present at higher refresh rates where measured headroom permits. Keep simulation at fixed ticks.
- For later races, start with p95 CPU budgets of 4 ms simulation and 5 ms submission per 60 Hz frame. Track GPU time separately when timer queries are supported. Use rolling frame time and hysteresis to reduce render scale before lowering LOD, shadows and selective bloom. Delay upgrades during thermal stress. Avoid quality changes during isolated loading spikes.
- Instance repeated city and boundary geometry, split distant track sectors for culling, pool particles and pickups, share materials and prefer compressed GLB and KTX2 with capability-aware fallbacks. Release inactive GPU resources with explicit ownership.
- Log profile, renderer, viewport, power mode and build. Measure frame p50/p95/p99, dropped frames, input latency, draw calls, triangles, textures and geometry counts. Use heap snapshots when available. Compare warm steady states over ten rematches. Investigate any monotonic resource growth, unexpected retained listeners or increasing heap after collection.
- Before release test Chrome and Edge on both laptop GPUs, Android Chrome, iPhone Safari, tablet Safari and desktop Firefox. Exercise resizing, orientation changes, context loss, tab suspension and an unsupported path. Record emulation separately.
