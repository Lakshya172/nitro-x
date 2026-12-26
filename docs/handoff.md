# Checkpoint and handoff

## Phase 0 · foundation

- Bootstrap commit `5055851` created a one-line README on public main. Feature work belongs to `chore/phase-0-foundation`. Use [the PR list](https://github.com/Lakshya172/nitro-x/pulls) for review status and [Actions](https://github.com/Lakshya172/nitro-x/actions) for exact CI results.
- Main requires a current `verify` status and a PR including for admins. Force-push and deletion are disabled. No second approver is required by GitHub in this single-owner repository. Explicit owner approval remains a release requirement.
- Pages uses Actions and restricts deployment to main. The first production deployment is intentionally pending approval and merge. Keep production empty during review. No external game infrastructure has been provisioned.
- Reproduce locally using the [README](../README.md). The source of truth for bounds and tuning is the code and tests. Phase 0 uses a stand-alone display car, without runtime physics, races, AI, network sessions or audio.
- Local checks include strict types, ESLint, formatting, Vitest, Rapier initialization, production build and Chromium smoke tests. Desktop verification uses a real WebGL 2 API with software rendering in Playwright. See [the hardware measurement](performance.md) separately.

## Known issues and risk register

| Risk                              | Priority | Owner and mitigation                                                                                                                                           |
| --------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Device coverage                   | High     | QA and mobile must test physical touch devices and Safari. Viewport emulation cannot establish real GPU support, battery cost or input latency.                |
| Thermal and frame-time spikes     | High     | Performance must collect long race traces. Quality selection is manual after the initial pointer-based choice. No automatic frame-time controller yet.         |
| GPU memory and recovery           | Medium   | Graphics must exercise repeated unloads and context restoration on real devices. The preview tests a single cycle. Some drivers may require a reload.          |
| Showroom fidelity                 | Medium   | The static prototype has simplified seams, lighting, contact shadows and wheel wells. Replace with rigged race assets and profile shading at speed in Phase 2. |
| Browser and infrastructure limits | Medium   | Fullscreen depends on platform support. Release must verify first live Pages publish, MIME types, cache behavior and mobile orientation.                       |
| Trust, connectivity and cost      | High     | Multiplayer and security must validate Firebase access rules, host abuse, relay coverage and quotas before enabling online play.                               |
| Dependency upgrades               | Medium   | Architecture must recheck TypeScript peer limits, lockfile integrity, license notices and the compressed JS budget.                                            |

## Next authorized milestone

After owner review, merge approval and a separate go-ahead, create a Phase 1 branch. Start with a headless fixed-step driver and replay tests, then connect Rapier, keyboard input, an isolated handling surface and interpolation. Use the [roadmap](roadmap.md) for the acceptance gate. Keep art production, full gameplay and networking in their later phases.
