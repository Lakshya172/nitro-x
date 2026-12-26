# Architecture and decisions

## Runtime today

The HTML entry mounts a React shell. It loads the WebGL module asynchronously so branding and failure states can appear before the 3D code is ready. A canvas reference, immutable options and a status callback are the integration boundary. Zustand delivers infrequent display changes directly to the renderer. React receives loading, ready, lost, unsupported and error states. Camera angles and frame timestamps stay in the engine.

The renderer builds an original static mesh batched by material, a studio light map, a textured wall and a floor shader. A scaled render target supplies reflections above Low. Drag, keyboard and auto-rotation invalidate frames. The loop sleeps when the view settles. ResizeObserver drives camera projection and pixel-capped buffer sizing. Visibility changes discard elapsed time. Context loss cancels work and surfaces a retry. Restoration schedules a new frame. React cleanup or a non-cached page exit releases listeners, geometry, materials, textures, targets and renderer. The Playwright test checks actual buffer deletion and context retirement.

## Boundaries and next components

| Directory       | Current responsibility                                  | Planned growth                                                                                                                             |
| --------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| src/engine      | Three.js canvas, material batches, prototype and studio | Renderer, interpolated camera, asset cache, pooled particles, quality controller and diagnostics                                           |
| src/game        | Race, input and tuning contracts                        | Simulation clock, Rapier world, collision events, vehicle controller, track gates, bot policies, race state and clock, pickups and ranking |
| src/controls    | InputSource contract                                    | Keyboard, multi-touch and rebinding adapters writing normalized commands at tick boundaries                                                |
| src/audio       | RaceAudio contract                                      | Web Audio graph, gesture unlock, engine loop, environment, boost and mute                                                                  |
| src/multiplayer | Room, packet and transport contracts                    | Discovery, signaling, host replication, clock sync and recovery                                                                            |
| src/ui          | Shell, dialog, paint selection, theme and display store | Menus, lobby, HUD snapshots, pause, results and rematch                                                                                    |
| src/config      | Profile data and buffer scaling                         | Capability probes and measured adaptation thresholds                                                                                       |
| public/assets   | Reserved model, texture and audio directories           | Licensed, profiled delivery files named by manifest ID                                                                                     |
| tests           | Separate Vitest and production Playwright suites        | Replay fixtures, fault injection, device matrix and upgrade checks                                                                         |

The showcase uses pointer capture for preview rotation only. Later input adapters must be independently disposable. The game must remain runnable without DOM, React or a graphics context. The future frame driver will sample commands, accumulate elapsed time, run bounded 1/60-second ticks and interpolate adjacent poses for presentation. Reuse state buffers. Keep world mutation inside ticks, separate collision queries from scoring and publish coarse HUD updates. An overloaded online client resynchronizes from a host snapshot instead of advancing its own authoritative time.

## Decision records

### ADR 001 · Static host and build (accepted)

Use strict TypeScript, Vite, npm lockfile and a single entry point under `/nitro-x/`. Resolve public paths through `import.meta.env.BASE_URL` in modules or `%BASE_URL%` in HTML. Menus remain local state. Use hash navigation for future shareable views because Pages has no application rewrite. The explicit base means a repository rename or custom domain requires changing the config and preview tests. See [Vite deployment guidance](https://vite.dev/guide/static-deploy.html#github-pages).

### ADR 002 · Independent renderer (accepted)

Three.js provides WebGL 2 materials and resource control. The project owns scheduling and teardown, which adds lifecycle code and avoids binding frame frequency to React. React and Zustand handle discrete state. Keep React and UI imports out of engine, game, controls, audio, config and multiplayer. Use browser APIs for pointer capture, visibility and audio. A browser without WebGL 2 receives recovery guidance.

### ADR 003 · Physics and tooling (accepted)

Install Rapier 3D compat to check WebAssembly initialization without extra Vite plugins. Its embedded WASM increases future transfer cost. The Phase 0 smoke test initializes, steps and frees an empty world in Vitest. Defer importing Rapier into the browser until gameplay needs it. Retain TypeScript 6.0.3 because typescript-eslint 8.77.0 declares support below 6.1. Use the tested Node version in CI, review peer constraints and licenses at every upgrade. Vitest covers pure modules. Playwright checks the built site on software WebGL for reproducibility. Device testing remains a separate gate.

### ADR 004 · Prototype art and rendering budgets (accepted)

Procedural metres-based geometry and local font files remove runtime asset requests to third parties. The static model trades animation-ready parts for fewer draw calls and is disposable. Build a proper rig, LODs and asset manifest before using a vehicle in races. The Vite warning threshold is 600 kB to allow the single lazy renderer chunk. A separate 250 KiB compressed total JavaScript gate fails the build.

### ADR 005 · Online hosting (planned)

Reserve Firebase Realtime Database for discovery and signaling, and WebRTC DataChannels for gameplay. This avoids operating a permanent game server initially. Host trust, relay availability and quotas remain open constraints. See [network design](networking.md). No Firebase SDK, TURN allocation, accounts or billing are configured.
