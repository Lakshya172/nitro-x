# Performance budgets

## Phase 0 measurements

On Windows 11 x64 with Ryzen AI 7 350, headless Chrome 159.0.8154.113 used the Radeon 860M via ANGLE D3D11. A production build at 1360×800, DPR 1, High, auto-rotation on, yielded 300 requestAnimationFrame intervals over 5000.5 ms after two seconds of warmup. Mean cadence was 59.99 callbacks/s, median 16.7 ms, p95 17.4 ms and maximum 17.5 ms. Run `npm run build` then `npm run measure` with Chrome installed to repeat. The result measures browser scheduling during a small scene. It does not measure GPU completion, long-term stability or gameplay FPS. No mobile performance data is available.

The production JS budget is 250 KiB gzip combined, enforced by scripts/budget.mjs. Initial local output was 214,604 bytes using Node zlib. Browser smoke tests use software WebGL and should not be used for hardware comparisons.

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
