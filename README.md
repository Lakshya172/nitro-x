# NITRO-X

Race the APEX GT through **Neon City · Circuit 01**, a 2.06 km banked street circuit. Choose **Solo Race** in the showroom to face one to three computer drivers. **Test Drive** still opens the circuit for untimed practice.

![Four cars waiting for the start](docs/screenshots/race-grid.jpg)

## Private Race

Choose **Private Race** and enter a nickname. Create a room and send its code privately. Friends choose **Join by code** from other browsers. Pick finishes and mark Ready. The host selects a duration and starts after all 2–4 drivers connect. Keep the host tab in the foreground. Opening the driving menu releases your controls while everyone keeps racing. A permanent disconnect ends the session. Create a new room to race again.

The local version needs Node 26, Java 25 and two terminals. Run `npm ci`, then keep `npx --yes firebase-tools@16.0.1 emulators:start --only auth,database --project demo-nitro-x` running alongside `npm run dev`. Visit the loopback /nitro-x/ URL in two independent browsers. Without configured Firebase, Pages keeps online entry disabled. Solo and practice remain available independently.

[Local setup, security and network limits](docs/networking.md) · [Private race evidence](docs/phase-5.md) · [Lobby](docs/screenshots/p5-ready.jpg) · [Race](docs/screenshots/p5-race.jpg)

## Solo Race

1. Pick 1, 3, 5 or 10 minutes, 2–4 total racers, and Easy, Medium or Hard opponents. Choose your paint and graphics quality.
2. Select **Start race**. Hold the accelerator during the three-second countdown to launch at GO.
3. Follow the chevrons. Drive through green bolts to add 35 percentage points to your initial 30% nitro. Hold Space while accelerating, or press the lightning button alongside the pedal. A full tank lasts four seconds.
4. Cover the most valid distance before time expires. The game counts complete laps and distance through the current lap. Backtracking loses ground. R recovers to the last valid gate. Use Pause to restart, or choose Rematch after the results.

[Setup](docs/screenshots/race-setup.jpg) · [Race](docs/screenshots/race-pack.jpg) · [Pickup](docs/screenshots/pickup.jpg) · [Boost](docs/screenshots/activation.jpg) · [Pause](docs/screenshots/race-pause.jpg) · [Results](docs/screenshots/results.jpg) · [Touch controls](docs/screenshots/touch-pack.jpg)

## Test Drive

![APEX GT on the Neon City starting grid](docs/screenshots/drive-desktop.jpg)

[Straight](docs/screenshots/straight.jpg) · [Pulse Tunnel](docs/screenshots/tunnel.jpg) · [Skyline Bend](docs/screenshots/corner.jpg) · [Pause](docs/screenshots/pause.jpg) · [Desktop Ultra](docs/screenshots/ultra.jpg)

Emulated touch layouts · [Balanced](docs/screenshots/drive-landscape.jpg) · [Low](docs/screenshots/low.jpg) · [Portrait](docs/screenshots/drive-phone.jpg)

## Drive

| Action              | Keyboard         | Touch                 |
| ------------------- | ---------------- | --------------------- |
| Accelerate          | W or ↑           | Tall green pedal      |
| Brake, then reverse | Hold S or ↓      | Hold the short pedal  |
| Steer               | A / D or ← / →   | Left and right arrows |
| Nitro during a race | Space + throttle | Bolt + accelerator    |
| Recover / reset     | R                | Circular arrow        |
| Pause or resume     | Escape           | Pause, then Resume    |

Accelerate into Pulse Tunnel. Use the 150, 100 and 50 metre boards to judge braking for the sweeping right turn. Follow the green chevrons through the switchback and the harbour crossing, then drive through the chequered line to continue around the circuit.

Steering and throttle work together. Pause to change graphics quality, reset or return to the showroom. Your paint and quality choices carry across modes in this session. Focus loss and context interruptions require manual resume. F3 toggles the development HUD. Solo races run locally. Audio and online play remain future work.

## Mobile and graphics

![Landscape controls](docs/screenshots/p4-wide.jpg)

Use landscape for a wider view. Hold the right pedal and steer with your other thumb. Touch the bolt to boost, or brake while steering. Slide off a button to release it. After rotating, touching another app or restoring the tab, lift and press again. Select Resume if paused. Portrait stays playable. No orientation lock is required.

Select **Automatic** in display settings, race setup or Pause for responsive quality. It starts on Balanced for primary touch devices and High elsewhere. Sustained slow frames progressively reduce resolution and effects, with a 30 FPS drawing fallback. Sustained headroom restores detail. Low, Balanced, High and Ultra pin a profile for the session. MSAA changes at the next scene entry. See the [tested browsers and physical device limits](docs/phase-4.md).

## Showroom

![The Apex GT in the NITRO-X WebGL showroom](docs/screenshots/desktop.jpg)

[Portrait preview](docs/screenshots/phone.jpg) · [Landscape preview](docs/screenshots/landscape.jpg) · [Third-party notices](public/THIRD-PARTY-NOTICES.txt)

## Run locally

Use Node 26.4.0 and npm 11 (the tested toolchain). From the repository root run

```sh
npm ci
npm run browsers
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Open [the showroom](http://127.0.0.1:5173/nitro-x/). Drag, swipe or focus the canvas and press the arrow keys to rotate the Apex GT. Home resets the view. Choose one of five paint finishes. Display settings control rotation and quality. The fullscreen control appears on supported browsers. The intro respects reduced motion.

## Verify

| Command                | Result                                                                                                                            |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `npm run verify`       | Lint, format check, unit and integration tests, strict type check, production build, size gate and Playwright                     |
| `npm run format`       | Format tracked source and docs                                                                                                    |
| `npm run build`        | Generate static assets in `dist/`                                                                                                 |
| `npm run preview`      | Serve the build at [the Pages subpath](http://localhost:4173/nitro-x/)                                                            |
| `npm run test:e2e`     | Launch a fresh preview on port 4173 against an existing build                                                                     |
| `npm run agentos`      | Validate development workflow records and distribution isolation after building                                                   |
| `npm run measure:race` | Benchmark the High preview from free drive through a three-minute race. Append `-- --rematches` for accelerated lifecycle testing |
| `npm run measure`      | Measure the showroom, driving and five drive sessions in installed Chrome on port 4189 after building                             |

Phase 4 measurement commands use the production build. Run separately with installed Chrome. Use `npm run measure:race -- --matrix` for the short comparison, `--endurance` for ten minutes or `--rematches --heap` for retained object counts. Use `npm run measure:input` for event-to-submission proxies and `npm run measure:wasm` for the local packaging experiment. See [optional additional browsers](docs/phase-4.md#device-matrix).

Stop any preview on 4173 before running browser tests. On Linux use `npm run browsers -- --with-deps`. Browser binaries stay in the ignored project-local `.playwright/` folder. No backend, environment file or API key is required.

## Delivery

[GitHub](https://github.com/Lakshya172/nitro-x) uses a protected `main` and one PR per phase. The [CI and Pages workflow](.github/workflows/ci.yml) verifies PRs. Only verified pushes to main may deploy to [the production target](https://lakshya172.github.io/nitro-x/). Feature branches stay local or in review until approved. No service worker or server-side rewrite is required.

## Engineering guide

- [Phase 4 traceability and screenshots](docs/phase-4.md)
- [Phase 3 traceability](docs/phase-3.md) and [Raptors Way adaptation](AGENTOS.md)
- [Working agreement](AGENTS.md) and [phase gates](docs/roadmap.md)
- [Architecture and dependency decisions](docs/architecture.md) and [online design](docs/networking.md)
- [Performance budgets and procedure](docs/performance.md)
- [Assets, credits and licenses](docs/assets.md)
- [Checkpoint, known issues, risks and handoff](docs/handoff.md)
