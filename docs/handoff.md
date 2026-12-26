# Checkpoint and handoff

## Phase 1 · Test Drive

[Phase 0](https://github.com/Lakshya172/nitro-x/pull/1) merged at `7ec33a3`. Its [main workflow](https://github.com/Lakshya172/nitro-x/actions/runs/51927180306) succeeded. Phase 1 lives on `feat/phase-1-driving-engine`. Check [pull requests](https://github.com/Lakshya172/nitro-x/pulls) and [Actions](https://github.com/Lakshya172/nitro-x/actions) for review and build status. Main requires a current verify check and PR including for admins. Owner approval is required before merging. Pages publishes only a verified main push.

- Reproduce using the [README](../README.md). Choose paint and graphics settings before entry. Test Drive loads its own scene and Rapier. Drive down the straight, steer, brake, test an impact, reset and use the pause menu to return. Verify paint persists. F3 toggles developer telemetry.
- [Architecture](architecture.md) explains input, impulses, the static and dynamic builds of the same model, visual suspension, pose interpolation and disposal. [Measurements](performance.md) include transfer budgets, CPU samples and warm/cold switches.
- The local checks covered clean install, audit, lint, formatting, strict type checking, production build, 11 Vitest checks and 8 Playwright scenarios. Identical tick-indexed input yielded identical final poses at 30, 60, 90 and 120 Hz. Browser cases cover keyboard and emulated multi-touch, cancellation, orientation, focus, visibility, pause, reverse, reset, WebGL failure/recovery, resource teardown and Pages URLs.
- The earlier bootstrap was `5055851`. Phase 0 introduced the independent WebGL 2 showroom, display preferences, project workflow, contracts and static hosting. No game backend, external account or billing is configured.

## Known issues and risk register

| Risk                    | Priority | Owner and mitigation                                                                                                                                                                     |
| ----------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Device coverage         | High     | QA and mobile must check physical Android, iPhone, tablet, Safari, thermal behavior and orientation interruptions. Current touch checks are emulated in Chromium.                        |
| Runtime cost            | High     | Performance should measure ten-minute sessions and repeated restarts. The short capture covers straight-line driving on one integrated GPU.                                              |
| First drive transfer    | Medium   | Engineering should evaluate separately served WASM. The lazy compat chunk triggers Vite's size warning and first entry takes longer than subsequent visits.                              |
| Camera and handling     | Medium   | Gameplay should validate long slides, extreme barrier contacts and reverse. Ground is flat, suspension is visual, gears approximate speed bands, and clearance assumes stadium geometry. |
| Visual detail           | Medium   | Graphics should tune the wheel arches at high steering lock, refine materials, add LODs and validate visibility under the next track's lighting.                                         |
| Recovery                | Medium   | QA should stress context loss and memory use over extended runs. WebGL and fullscreen depend on browser and driver support.                                                              |
| Hosting and online play | High     | Release must check assets after the next approved Pages deploy. Multiplayer and security must validate trust, access rules, abuse limits, relay coverage and quotas before provisioning. |
| Dependency changes      | Medium   | Architecture should recheck TypeScript peers, audit, notices and both bundle limits on upgrades.                                                                                         |

## Next milestone

After explicit approval and authorization, create a new Phase 2 branch from reviewed main. Replace the test ground with a continuous circuit, tune a rigged production vehicle and chase camera, and validate all profiles. Keep game rules, bots, nitro and online services within their [scheduled phases](roadmap.md). Roll back any released regression through an approved revert PR.
