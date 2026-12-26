# Architecture and decisions

## Runtime today

The HTML entry mounts a React shell. It loads the WebGL module asynchronously so branding and failure states can appear before the 3D code is ready. A canvas reference, immutable options and a status callback are the integration boundary. Zustand delivers infrequent display changes directly to the renderer. React receives loading, ready, lost, unsupported and error states. Camera angles and frame timestamps stay in the engine.

The showroom renderer builds an original static mesh batched by material, a studio light map, a textured wall and a floor shader. A scaled render target supplies reflections above Low. Drag, keyboard and auto-rotation invalidate frames. The loop sleeps when the view settles. ResizeObserver drives camera projection and pixel-capped buffer sizing. Visibility changes discard elapsed time. Context loss cancels work and surfaces a retry. Restoration schedules a new frame. React cleanup or a non-cached page exit releases listeners, geometry, materials, textures, targets and renderer. The Playwright test checks actual buffer deletion and context retirement.

## Boundaries and next components

| Directory       | Current responsibility                                                                       | Planned growth                                                                         |
| --------------- | -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| src/engine      | Showroom, vehicle rig, interpolated chase camera, instanced grounds, effects and diagnostics | Asset cache, track streaming, graphics calibration and LOD                             |
| src/game        | Fixed clock, Rapier world, arcade controller, static barrier definitions and race contracts  | Collision events, track gates, bot policies, race state and clock, pickups and ranking |
| src/controls    | Keyboard and simultaneous pointer input                                                      | Configurable rebinding and touch ergonomics                                            |
| src/audio       | RaceAudio contract                                                                           | Web Audio graph, gesture unlock, engine loop, environment, boost and mute              |
| src/multiplayer | Room, packet and transport contracts                                                         | Discovery, signaling, host replication, clock sync and recovery                        |
| src/ui          | Showroom, Test Drive, pause, recovery, HUD and touch overlay                                 | Menus, lobby, race HUD, results and rematch                                            |
| src/config      | Profile data, buffer scaling, vehicle and camera parameters                                  | Capability probes and measured adaptation thresholds                                   |
| public/assets   | Reserved model, texture and audio directories                                                | Licensed, profiled delivery files named by manifest ID                                 |
| tests           | Separate Vitest and production Playwright suites                                             | Replay fixtures, fault injection, device matrix and upgrade checks                     |

The showcase uses pointer capture for preview rotation only. Later input adapters must be independently disposable. The game must remain runnable without DOM, React or a graphics context. The frame driver samples commands, accumulates elapsed time, runs bounded 1/60-second ticks and interpolates adjacent poses for presentation. Reuse state buffers. Keep world mutation inside ticks, separate collision queries from scoring and publish coarse HUD updates. An overloaded online client resynchronizes from a host snapshot instead of advancing its own authoritative time.

## Decision records

### ADR 001 · Static host and build (accepted)

Use strict TypeScript, Vite, npm lockfile and a single entry point under `/nitro-x/`. Resolve public paths through `import.meta.env.BASE_URL` in modules or `%BASE_URL%` in HTML. Menus remain local state. Use hash navigation for future shareable views because Pages has no application rewrite. The explicit base means a repository rename or custom domain requires changing the config and preview tests. See [Vite deployment guidance](https://vite.dev/guide/static-deploy.html#github-pages).

### ADR 002 · Independent renderer (accepted)

Three.js provides WebGL 2 materials and resource control. The project owns scheduling and teardown, which adds lifecycle code and avoids binding frame frequency to React. React and Zustand handle discrete state. Keep React and UI imports out of engine, game, controls, audio, config and multiplayer. Use browser APIs for pointer capture, visibility and audio. A browser without WebGL 2 receives recovery guidance.

### ADR 003 · Physics and tooling (accepted)

Install Rapier 3D compat to check WebAssembly initialization without extra Vite plugins. Its embedded WASM increases future transfer cost. The Phase 0 smoke test initializes, steps and frees an empty world in Vitest. Phase 1 imports it only through the lazy drive entry. Retain TypeScript 6.0.3 because typescript-eslint 8.77.0 declares support below 6.1. Use the tested Node version in CI, review peer constraints and licenses at every upgrade. Vitest covers pure modules. Playwright checks the built site on software WebGL for reproducibility. Device testing remains a separate gate.

### ADR 004 · Prototype art and rendering budgets (accepted)

Procedural metres-based geometry and local font files remove runtime asset requests to third parties. The static model trades animation-ready parts for fewer draw calls and is disposable. Phase 1 adds the dynamic rig. LODs and a full asset manifest remain pending. The Vite warning threshold is 600 kB to allow the single lazy renderer chunk. Manifest traversal enforces 250 KiB gzip for the shell and showroom together and 1,750 KiB for additional driving code. This preserves the original startup gate and exposes the embedded WASM cost.

### ADR 005 · Online hosting (planned)

Reserve Firebase Realtime Database for discovery and signaling, and WebRTC DataChannels for gameplay. This avoids operating a permanent game server initially. Host trust, relay availability and quotas remain open constraints. See [network design](networking.md). No Firebase SDK, TURN allocation, accounts or billing are configured.

### ADR 006 · Independent drive session (accepted)

The Test Drive button unmounts the showroom and opens a fresh canvas. The dynamic drive import contains Rapier compat. Its initialization promise is reused across visits. Each visit creates a new world, scene, input adapter and camera. Session options copy the current paint and graphics profile. A cancelled load cannot mount a stale renderer. Exiting cancels animation frames, aborts event subscriptions, disconnects the resize observer, frees the world, releases instanced geometry, materials and textures, then disposes the renderer and retires its context. A page entering the browser back-forward cache stays paused.

The static showroom merges the entire Apex GT by finish. The gameplay builder separates wheel geometry before batching. Each wheel has a steering pivot, fixed caliper and spinning hub. The two front pivots steer independently of the chassis. Front lamps, brake-responsive rear LEDs, wing, grille, plate, louvers, contact shadow and a small pool of dust points share the vehicle presentation. A damped body pitches and rolls relative to the wheels. Suspension is visual on the flat test ground. There is no per-wheel road contact simulation.

The simulation owns no Three.js objects or DOM handles. The clock accepts at most 100 ms per frame, or six steps. Previous and current poses interpolate positions and unwrapped heading. Pause drops the partial tick and clears every input. Resume starts with an empty clock and matching pose buffers. Hidden documents and lost contexts stop scheduling. Restored graphics stay paused until explicit resume. Speed, gear and map position are written directly into the HUD. React handles discrete transitions. The gear indicator represents speed bands only.

### ADR 007 · Arcade handling and tuning (accepted)

See [vehicle tuning](../src/config/vehicle.ts). Rapier integrates gravity, ground contact, inertia, longitudinal and lateral impulses, continuous collision detection and collision response against fixed cuboids. A 1,380 kg body uses 1.04 × 0.46 × 2.32 m half-extents (X, Y, Z). Pitch and roll are locked in physics to avoid rollover. Ground friction is zero because the controller applies tire forces. The controller projects velocity onto the vehicle axes, computes the requested velocity change and applies mass times that change as an impulse. Yaw follows a bounded bicycle-model target. No input code writes world positions except reset.

| Parameter                      | Current value                                                                       | Handling goal                                                                                                         |
| ------------------------------ | ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Forward / reverse acceleration | 9.2 / 5.6 m/s²                                                                      | Quick launch with manageable backing speed                                                                            |
| Brake deceleration             | 15.4 m/s²                                                                           | Strong deceleration before the two bends. Hold brake through zero to reverse.                                         |
| Speed caps                     | 61 / 12 m/s                                                                         | About 220 km/h forward and 43 km/h reverse                                                                            |
| Rolling and drag losses        | 0.38 m/s² plus 0.00175 × speed²                                                     | Coast gently at low speed and taper acceleration near maximum                                                         |
| Steering                       | 0.53 rad divided by (1 + 0.0028 × speed²), 2.86 m wheelbase                         | Reduce steering lock at speed. Input and centering rates of 7 and 11 per second avoid discontinuities.                |
| Yaw                            | 1.36 rad/s ceiling, 20 m/s² turn acceleration limit, response 10 per second         | Bound spin and require braking for the 64 m radius bends                                                              |
| Tire grip                      | 10 per second, 23 m/s² correction limit                                             | Permit transient slip. Reduce grip to 65% while braking in a turn above 35% steering.                                 |
| Ground and impacts             | Gravity 9.81 m/s², barrier friction 0.15, restitution 0.16                          | Stable ground contact and a small rebound against walls and impact blocks                                             |
| Suspension and rotation        | 9 per second damping response, pitch 0.026 rad, roll 0.043 rad, tire radius 0.385 m | Convey load transfer and match rotation to signed distance                                                            |
| Camera                         | 6.84–7.89 m setback, 2.05–2.42 m height, 56–63° FOV, maximum bank 0.027 rad         | Maintain sight distance at speed. Follow, heading and aim rates are 12, 8 and 14 per second. Portrait adds clearance. |

The stadium layout shares barrier transforms between physics and rendering. The chase camera compensates for vehicle velocity before smoothing relative motion. It keeps its heading in reverse, raises near barriers and snaps only on entry or explicit reset. Clearance is an approximation based on the stadium and impact pads. Future circuits need geometry-aware obstruction handling.
