# Architecture and decisions

## Runtime today

The HTML entry mounts a React shell. It loads the WebGL module asynchronously so branding and failure states can appear before the 3D code is ready. A canvas reference, immutable options and a status callback are the integration boundary. Zustand delivers infrequent display changes directly to the renderer. React receives loading, ready, lost, unsupported and error states. Camera angles and frame timestamps stay in the engine.

The showroom renderer builds an original static mesh batched by material, a studio light map, a textured wall and a floor shader. A scaled render target supplies reflections above Low. Drag, keyboard and auto-rotation invalidate frames. The loop sleeps when the view settles. ResizeObserver drives camera projection and pixel-capped buffer sizing. Visibility changes discard elapsed time. Context loss cancels work and surfaces a retry. Restoration schedules a new frame. React cleanup or a non-cached page exit releases listeners, geometry, materials, textures, targets and renderer. The Playwright test checks actual buffer deletion and context retirement.

## Boundaries and next components

| Directory       | Current responsibility                                                                          | Planned growth                                                                         |
| --------------- | ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| src/engine      | Showroom, vehicle rig, interpolated chase camera, instanced grounds, effects and diagnostics    | Asset cache, track streaming, graphics calibration and LOD                             |
| src/game        | Fixed clock, Rapier world, arcade controller, circuit sampling and colliders and race contracts | Collision events, track gates, bot policies, race state and clock, pickups and ranking |
| src/controls    | Keyboard and simultaneous pointer input                                                         | Configurable rebinding and touch ergonomics                                            |
| src/audio       | RaceAudio contract                                                                              | Web Audio graph, gesture unlock, engine loop, environment, boost and mute              |
| src/multiplayer | Directory, signaling, WebRTC, validation, prediction and host synchronization                   | Optional trusted services                                                              |
| src/ui          | Showroom, Test Drive, pause, recovery, HUD and touch overlay                                    | Menus, lobby, race HUD, results and rematch                                            |
| src/config      | Profile data, buffer scaling, vehicle and camera parameters                                     | Capability probes and measured adaptation thresholds                                   |
| public/assets   | Reserved model, texture and audio directories                                                   | Licensed, profiled delivery files named by manifest ID                                 |
| tests           | Separate Vitest and production Playwright suites                                                | Replay fixtures, fault injection, device matrix and upgrade checks                     |

The showcase uses pointer capture for preview rotation only. Later input adapters must be independently disposable. The game must remain runnable without DOM, React or a graphics context. The frame driver samples commands, accumulates elapsed time, runs bounded 1/60-second ticks and interpolates adjacent poses for presentation. Reuse state buffers. Keep world mutation inside ticks, separate collision queries from scoring and publish coarse HUD updates. An overloaded online client resynchronizes from a host snapshot instead of advancing its own authoritative time.

## Decision records

### ADR 001 · Static host and build (accepted)

Use strict TypeScript, Vite, npm lockfile and a single entry point under `/nitro-x/`. Resolve public paths through `import.meta.env.BASE_URL` in modules or `%BASE_URL%` in HTML. Menus remain local state. Use hash navigation for future shareable views because Pages has no application rewrite. The explicit base means a repository rename or custom domain requires changing the config and preview tests. See [Vite deployment guidance](https://vite.dev/guide/static-deploy.html#github-pages).

### ADR 002 · Independent renderer (accepted)

Three.js provides WebGL 2 materials and resource control. The project owns scheduling and teardown, which adds lifecycle code and avoids binding frame frequency to React. React and Zustand handle discrete state. Keep React and UI imports out of engine, game, controls, audio, config and multiplayer. Use browser APIs for pointer capture, visibility and audio. A browser without WebGL 2 receives recovery guidance.

### ADR 003 · Physics and tooling (accepted)

Install Rapier 3D compat to check WebAssembly initialization without extra Vite plugins. Its embedded WASM increases future transfer cost. The Phase 0 smoke test initializes, steps and frees an empty world in Vitest. Phase 1 imports it only through the lazy drive entry. Retain TypeScript 6.0.3 because typescript-eslint 8.77.0 declares support below 6.1. Use the tested Node version in CI, review peer constraints and licenses at every upgrade. Vitest covers pure modules. Playwright checks the built site on software WebGL for reproducibility. Device testing remains a separate gate.

### ADR 004 · Prototype art and rendering budgets (accepted)

Procedural metres-based geometry and local font files remove runtime asset requests to third parties. The static model trades animation-ready parts for fewer draw calls and is disposable. Phase 1 adds the dynamic rig. Phase 2 uses profile-based detail and sign distance culling. A full asset manifest remains pending. The Vite warning threshold is 600 kB to allow the single lazy renderer chunk. Manifest traversal enforces 250 KiB gzip for the shell and showroom together and 1,750 KiB for additional driving code. This preserves the original startup gate and exposes the embedded WASM cost.

### ADR 005 · Online hosting (local implementation)

Reserve Firebase Realtime Database for discovery and signaling, and WebRTC DataChannels for gameplay. This avoids operating a permanent game server initially. Host trust, relay availability and quotas remain open constraints. See [network design](networking.md). The client SDK loads with Private Race. Live resources remain unconfigured.

### ADR 006 · Independent drive session (accepted)

The Test Drive button unmounts the showroom and opens a fresh canvas. The dynamic drive import starts a separate lazy import for Rapier compat on demand. Its initialization promise is reused across visits. Each visit creates a new world, scene, input adapter and camera. Session options copy the current paint and graphics profile. A cancelled load cannot mount a stale renderer. Exiting cancels animation frames, aborts event subscriptions, disconnects the resize observer, frees the world, releases instanced geometry, materials and textures, then disposes the renderer and retires its context. A page entering the browser back-forward cache stays paused.

The static showroom merges the entire Apex GT by finish. The gameplay builder separates wheel geometry before batching. Each wheel has a steering pivot, fixed caliper and spinning hub. The two front pivots steer independently of the chassis. Front lamps, brake-responsive rear LEDs, wing, grille, plate, louvers, contact shadow and a small pool of dust points share the vehicle presentation. A damped body pitches and rolls relative to the wheels. The banked deck and fixed contacts are described below.

The simulation owns no Three.js objects or DOM handles. The clock accepts at most 100 ms per frame, or six steps. Previous and current poses interpolate positions and unwrapped heading. Pause drops the partial tick and clears every input. Resume starts with an empty clock and matching pose buffers. Hidden documents and lost contexts stop scheduling. Restored graphics stay paused until explicit resume. Speed, gear and map position are written directly into the HUD. React handles discrete transitions. The gear indicator represents speed bands only.

### ADR 007 · Arcade handling and tuning (accepted)

See [vehicle tuning](../src/config/vehicle.ts). Rapier integrates gravity, ground contact, inertia, longitudinal and lateral impulses, continuous collision detection and collision response against static triangle meshes. A 1,380 kg body has a 1.04 m half-width, 2.32 m half-length and reference height of 0.46 m. Pitch and roll are locked in physics to avoid rollover. Ground friction is zero because the controller applies tire forces. The controller projects velocity onto the vehicle axes, computes the requested velocity change and applies mass times that change as an impulse. Yaw follows a bounded bicycle-model target. No input code writes world positions except reset.

| Parameter                      | Current value                                                                       | Handling goal                                                                                                         |
| ------------------------------ | ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Forward / reverse acceleration | 9.2 / 5.6 m/s²                                                                      | Quick launch with manageable backing speed                                                                            |
| Brake deceleration             | 15.4 m/s²                                                                           | Strong deceleration before tight bends. Hold brake through zero to reverse.                                           |
| Speed caps                     | 61 / 12 m/s                                                                         | About 220 km/h forward and 43 km/h reverse                                                                            |
| Rolling and drag losses        | 0.38 m/s² plus 0.00175 × speed²                                                     | Coast gently at low speed and taper acceleration near maximum                                                         |
| Steering                       | 0.53 rad divided by (1 + 0.0028 × speed²), 2.86 m wheelbase                         | Reduce steering lock at speed. Input and centering rates of 7 and 11 per second avoid discontinuities.                |
| Yaw                            | 1.36 rad/s ceiling, 20 m/s² turn acceleration limit, response 10 per second         | Bound spin and require braking for the tightest bends                                                                 |
| Tire grip                      | 10 per second, 23 m/s² correction limit                                             | Permit transient slip. Reduce grip to 65% while braking in a turn above 35% steering.                                 |
| Ground and impacts             | Gravity 9.81 m/s², barrier friction 0.15, restitution 0.16                          | Stable ground contact and a small rebound against curved walls                                                        |
| Suspension and rotation        | 9 per second damping response, pitch 0.026 rad, roll 0.043 rad, tire radius 0.385 m | Convey load transfer and match rotation to signed distance                                                            |
| Camera                         | 6.84–7.89 m setback, 2.05–2.42 m height, 56–63° FOV, maximum bank 0.027 rad         | Maintain sight distance at speed. Follow, heading and aim rates are 12, 8 and 14 per second. Portrait adds clearance. |

### ADR 008 · One circuit in metres (accepted)

[Neon City](../src/game/grounds.ts) uses a periodic uniform cubic B-spline through the neighbourhood of 17 control points in XZ. Sampling 160 intervals per span gives an arc-length lookup. Resampling the loop into 916 stations yields about 2.25 m spacing over 2,060.64 m. Central differences produce normalized tangents. A wider stencil estimates signed curvature. The cross slope is `0.047 × tanh(80 × curvature)`, raising the outside edge. The centre elevation stays at zero. A lower city floor and portal supports give the harbour crossing its height.

- Y points up. Solo drive starts at (0, 0, 0) facing −Z. Distance increases in travel order and wraps at the seam. The chequered stripe starts at 13 m. The four race grid slots use the first two marked rows. Positive lateral offset points right along (−tz, 0, tx). Deck height equals offset × slope. Both kerbs are flush. Outer walls sit at ±12 m and span −0.20 to +1.48 m relative to the edge.
- `Circuit.at` interpolates centre, unit tangent, slope and curvature. `position` expands an address into XYZ. `project` finds the nearest station and refines along the tangent twice. The query assumes a non-overlapping corridor. The SVG minimap scales all centre samples and the interpolated vehicle with the same Z/X mapping. The HUD follows Launch District, Pulse Tunnel, Skyline Bend, The Switchback and Harbour Viaduct. The enclosed tunnel spans 178–292 m.
- `TrackAddress` binds distance and offset to a circuit ID. `CircuitPlan` exposes grid, ordered checkpoint and pickup locations. Neon City places 24 gates and 14 pickups. `TrackProgress` and `VehicleSample` describe future lap state and per-vehicle snapshots. Navigation can sample future frames. These types confer no race authority. ADR 012 describes local validation.
- Each strip has two vertices per station, joined by indexed triangles. U spans the width. V follows distance with an integer repeat count over the full loop. A repeated final row closes the texture seam. Three.js averages normals across that row. The asphalt shader adds shoulders, lane dashes, kerbs, directional sheen and tunnel lighting. A seeded canvas supplies grit. The road, two walls and Rapier share positions and indices. Physics welds the final row back to the first and enables internal-edge correction.

The rounded horizontal chassis capsule interacts only with walls. Four fixed, frictionless spheres under the axles touch only the deck. These groups avoid bottoming the chassis on bank transitions. CCD remains enabled. A glancing impact can slide along the rail. The controller supplies grip. The rig projects its interpolated centre to the deck and resolves bank into local roll and pitch. Chassis load transfer is damped relative to the wheel pivots. **Suspension travel is visual.** No independent springs or tire compression are simulated. The yaw-only collision body and rendered silhouette can diverge slightly under hard contact.

### ADR 009 · Relative chase and recovery (accepted)

[Chase](../src/engine/chase.ts) takes an optional spatial query. Its adapter reads clearance, road height and upcoming tangent change, and brings the eye inside a 0.7 m wall margin. The camera rises near walls and shortens its look-ahead as the arm compresses. This tests the track corridor and floor only. Signs and structures must stay outside that envelope.

Interpolate the adjacent tick poses along the shortest yaw arc. Apply exponential damping with bounded presentation delta to heading, relative offset, speed, roll, obstacle lift and predicted turn. The look-ahead uses speed and heading alignment and disengages in reverse. Backing up preserves chase orientation. Reset clears simulation history and recentres on the grid under a brief fade and damped lift. Reduced motion disables reset animation, steering bank and speed FOV changes. [Tuning](../src/config/vehicle.ts) stays separate from the track.

### ADR 010 · Runtime art and profile changes (accepted)

Generated façade textures, batched windows, instanced structures, distance-culled signs and fog bound city work. [Road shading](../src/engine/circuit.ts) approximates reflections analytically. The car uses a shared studio environment map and brake-responsive local light sprites. Feathered rail strips keep glow local without a full-screen bloom target. A pooled point buffer covers slip effects. Profile changes update the same renderer, rig and scene while paused and clear adaptive resolution counters. Context MSAA is fixed on entry. Teardown includes shader uniform textures and instanced buffers. See [measures and trade-offs](performance.md).

### ADR 011 · One world per race (accepted)

[Driving and Fleet](../src/game/driving.ts) share the same Car, Motor, pose buffers, CCD and collision groups. Test Drive remains a one-car adapter. [Race](../src/game/race.ts) validates solo settings and creates a fleet with player, bot-1, bot-2 and bot-3 IDs as needed. Grid slots 2, 0, 1, 3 place the player in the second row. Bodies face the local tangent. Capsules also interact with one another. The deck and walls are built once per world. Fleet primes Rapier once at load, then restores all grid transforms and velocities before tick zero.

Each fixed step reads player and bot commands from the previous state, decides boost independently, applies every impulse, steps one world, reads every pose, validates progress, resolves pickups in stable index order and sorts the standings. Physics timing and controller timings use the performance clock only for diagnostics. The 60 Hz tick clock determines every outcome. No state mutation is tied to React renders.

The loading state ends at the first frame. A camera lift and lateral offset ease into the normal chase during the grid countdown. Ticks 0–179 show 3, 2, 1. At tick 180 GO appears with the full duration remaining. Tick 181 completes the first interval of racing. A duration of M minutes expires at exactly M × 3,600 racing ticks. The HUD rounds remaining seconds upward. Solo pause, hidden tabs and graphics loss suspend ticks, clear held input and require manual resume. Rematch and restart free the old world, construct a new Race and clear camera, clock, controls and visual buffers. Renderer, circuit and rigs stay mounted. Main menu releases them.

### ADR 012 · Ordered progress and race authority (accepted)

[Progress](../src/game/progress.ts) measures signed distance relative to the stripe, unwrapping only the short arc across the sampling seam. Positions begin behind it. Gate zero starts the first lap. Another forward crossing after all other gates earns a lap. Each of 24 equally spaced transverse gates spans the driving corridor. A forward crossing must advance the expected station along the local tangent. Reverse motion subtracts distance and unwinds gate crossings. The collider confines continuous movement. A second guard rejects non-finite poses, centres outside the corridor, excessive deck separation, and jumps larger than boosted travel per tick plus 0.47 m collision tolerance. Projected travel allows a further factor of 1.4 on the inside of bends.

Invalid samples cannot replace the last accepted point. Recovery uses the latest legal gate or grid and tries clear lateral offsets. It cannot award distance. Ranking uses signed validated metres, equivalent to completed laps × circuit length plus current lap progress after the start. Entry index breaks ties. Results copy and freeze the final sorted rows. Before the stripe the displayed lap distance is clamped to zero.

Private sessions now bind one validated command stream to each frozen roster index. Solo passes its own local controls and uses pilots. [Network rules](networking.md) define the authoritative clock and failure policy.

### ADR 013 · Deterministic pilots and charge (accepted)

[Pilots](../src/game/bot.ts) sample 180 m ahead every fourth tick, staggered by index. Curvature sets the speed ceiling. Remaining braking distance limits approach speed. A shorter steering target follows tangent and lane offset, with inside bias near the apex. Every tick checks nearby longitudinal and lateral separation, commits to a passing side for up to 65 ticks after traffic clears and slows behind a blocker. A driver stuck below 2 m/s or pointed far away for over 180 consecutive ticks after the launch window requests rule-based recovery. All pilots drive through Motor.

| Difficulty | Target ceiling (m/s) | Corner budget (m/s²) | Braking plan (m/s²) | Minimum charge to start |
| ---------- | -------------------: | -------------------: | ------------------: | ----------------------: |
| Easy       |                   37 |                    9 |                   6 |                     55% |
| Medium     |                   49 |                   13 |                   8 |                     38% |
| Hard       |                   60 |                   16 |                  10 |                     24% |

Easy adds deterministic lane drift and brief wider turns. Hard brakes later and can boost behind moving traffic at launch. These are target choices. Grip, propulsion, impacts and available nitro obey the same limits for all cars.

[Shared tuning](../src/game/contracts.ts) gives each racer 30% initially and caps charge at 100%. A forward throttle command with nitro and no braking consumes 1/240 tank per tick. The motor uses 2.05× forward acceleration and a 1.35× speed ceiling. Excess speed decays on release. Entering one of 14 pickup circles within 2.45 m awards up to 35 percentage points. Claiming hides the token for 480 ticks. Occupancy bits prevent farming by waiting inside a respawn. The first eligible entrant in simulation order wins simultaneous claims.

### ADR 014 · Race presentation and engineering isolation (accepted)

[Race rendering](../src/engine/racing.ts) uses three instanced pickup batches and pooled glow sprites. Nearby rivals use the rigged prototype with fewer wheel and panel subdivisions. At 72 m on High and Ultra or 40 m on lower tiers, a proxy keeps the silhouette and brake response. Culling cuts off at 240 or 170 m respectively. Boost adds exhaust light, trails, particles and a damped five-degree FOV extension. Reduced motion keeps the glow and HUD feedback while suppressing travel effects, pickup oscillation and the intro sweep. DOM updates handle gauge, time, position and markers. React owns setup, loading, pause and frozen results.

[AgentOS](../AGENTOS.md) uses repository documents, a development-only JSON profile and a Node check after Vite. Existing CI runs it through verify. No extra gameplay dependencies, browser hooks, distributed Python or simulated reviews were introduced by this workflow.

### ADR 015 · Touch and interruption ownership (accepted)

[DriverControls](../src/controls/driver.ts) binds once per session. Keyboard codes and individual pointer IDs independently own actions. Multiple fingers may own one action. The last release removes its visual held state. A captured pointer still targets the button after leaving its bounds, so moves check the owning rectangle. Leaving disarms that pointer until another press. Cancellation, lost capture and pointer-up also release it. Blur, pause, results, WebGL loss, hidden documents and disposal clear the input map. Screen events and an orientation media query handle rotation independently of orientation lock. Dynamic viewport sizes and a ResizeObserver follow browser chrome. Insets use environment variables with zero fallbacks. Pads and canvas suppress native gestures. Menus can scroll.

On persisted pagehide stop scheduling. On restored pageshow invalidate once through the same frame guard. Keep the paused simulation until explicit resume. Restore context resources through Three.js, draw again and leave the dialog in control. A fresh attempt after load failure uses a new canvas and cleanup. The existing audio contract remains silent. A later gesture-unlocked audio graph must suspend on the same interruptions and disconnect on disposal. Future connected clients must neutralize local input on interruption and resynchronize to server time without pausing a host race.

### ADR 016 · Bounded adaptive presentation (accepted)

The session stores [preference](../src/config/quality.ts) separately from rendering reductions. Manual profiles hold steady. Automatic starts at Balanced on primary coarse pointers or High otherwise. The on-demand showroom uses that starting profile. Only a continuous driving loop supplies adaptation data. No CPU, GPU or memory fingerprint is required.

Measure native animation intervals in three rolling one-second windows. Ignore gaps above 250 ms and clip an individual interval at 60 ms. Above 21 ms average, reduce one step and clear the window. The stages are 90% linear resolution, then 80% with DPR limited to one, disable optional dust and sparks, trim distant skyline, reduce road sampling and glow, select lower rig and opponent detail, and finally limit drawing to about 30 Hz. Never drop lane markings, lamps, checkpoint cues or physics objects. MSAA is selected at context creation. The recovery threshold is below 18 ms for ten successive window evaluations. A failed upgrade raises the wait at that stage to 28 evaluations. New selections clear reductions. Pause discards history but retains the current stage.

For a launch from rest the player's visible pose and chase response use (1 + alpha) / 2 for the first gentle motion step. The rig samples the latest two confirmed poses without projecting into the future. The normal interpolation factor applies to subsequent movement, idle poses, large impacts, rivals and countdown. The adjustment addresses an extra visible frame of latency at tick boundaries. Rapier, timing, AI and scoring are unchanged.

Every native callback samples input and advances the bounded 60 Hz clock before a possible draw skip. Camera and particle time accumulate across skipped draws. Results, snap frames and paused resizes bypass the cap. This supports a 30 Hz presentation target on slower hardware without halving the simulation rate. The governor observes callbacks, so GPU completion and actual panel refresh remain external measurements.

### ADR 017 · Render and packaging costs (accepted)

Create one set of number plate, halo and shadow maps per drive. Every rig references those maps. Materials that change independently, including braking lights and paint, stay per car. Dispose unique textures on exit. Single-pass additive rail strips avoid transparent double-sided redraw. Disable unused burst and dust buffer writes. Retain the sign texture budget, instanced tokens and skyline, tiered asphalt samples, analytic lighting and distance proxies. Resize backing stores only on actual dimension changes. No new post-processing, audio, network or scoring work.

The [WASM experiment](../scripts/measure-wasm.mjs) proves the standalone binary is byte-identical to the base64 payload at this pinned revision. Its loader substitution depends on generated private code. The shipping path keeps the supported lazy public init, one promise per page and current subpath caching until a supported alternative passes full replay and Pages checks. See [measurements](performance.md).

### ADR 018 · Static multiplayer client

Use the [directory and signaling interfaces](../src/multiplayer/contracts.ts) with anonymous in-memory Firebase Auth and RTDB. Server rules arbitrate room creation and seat claims. Each guest establishes two DataChannels to the host. Neither Firebase nor a Node process serves simulation frames. Credentials, relays and public matchmaking are outside this change.

### ADR 019 · One authority per room

[Session](../src/multiplayer/session.ts) binds a locked roster to [Round](../src/multiplayer/round.ts) after engine load. A 60 Hz accumulator advances independently of drawing. The host runs the existing Race with pilot creation disabled. Each guest owns a [presentation replica](../src/multiplayer/replica.ts) with only one local prediction body. Remote poses are interpolated. Both render through the same narrow RaceDisplay interface. Input reset, pause and presentation changes never suspend the online host clock. A lost host ends the race.

### ADR 020 · Recovery and evidence

Replace a broken peer connection while retaining the room epoch, seat UID and command sequence. A complete snapshot repairs a missing interval. Bound queues, retry time and replay history. Use separate browser processes, security-rule integration tests and a deterministic impaired link to distinguish rendering, network and availability failures. See [measurements](performance.md) and [protocol](networking.md).
