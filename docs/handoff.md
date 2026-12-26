# Checkpoint and handoff

## Phase 3 · Solo racing

Branch `feat/phase-3-solo-racing` started from the [merged Phase 2 PR](https://github.com/Lakshya172/nitro-x/pull/3) at `0f26a798b969689fcb2934722c4dcf3d22835c8c`. [PR #4](https://github.com/Lakshya172/nitro-x/pull/4) carries gameplay and the adapted engineering process. Use [its commits](https://github.com/Lakshya172/nitro-x/pull/4/commits) and [head checks](https://github.com/Lakshya172/nitro-x/pull/4/checks) for current revision and verification. Owner review remains required. No Phase 4 implementation, direct main push or deployment is part of this branch.

Start with [AGENTS.md](../AGENTS.md), [AgentOS](../AGENTOS.md), the [current gate](roadmap.md) and [30-section review](phase-3.md). The review identifies the single contributor and separates measured results from untested conditions. Existing CI calls the local workflow check through npm run verify. There is no additional runtime to install.

## Reproduce

Use the [README](../README.md) commands. Start Solo Race with four drivers on Hard for one minute. Hold W through the countdown, then Space on the straight. Look for the green lightning rings. Brake before the end of the tunnel. Check an impact, recovery, pause and live graphics. Complete the race and select Rematch. Confirm fresh charge, a full timer and all opponents at the grid. Test Drive remains independently accessible.

- [Architecture](architecture.md) records the provenance of the shared circuit, vehicle tuning in ADR 007, shared world in 011, scoring in 012, AI and nitro in 013 and presentation in 014.
- [Performance](performance.md) records High on Radeon 860M, the Phase 2 comparison, the real-time three-minute race, controller and physics costs, and accelerated lifecycle testing.
- [Assets](assets.md) links the pinned MIT notice. The dependency lock and GitHub Actions permissions are unchanged.

## Remaining risks

| Risk             | Follow-up                                                                                                                                                                                                    |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Hardware         | Check real Android and iOS devices, Safari, screen rotation, thermals and multi-touch under load before claiming support.                                                                                    |
| Memory           | Track retained JS objects over longer races. Sampled renderer counts stabilize after warmup. Counters do not measure total VRAM.                                                                             |
| Difficulty       | Fixed profiles can bunch together or contact a rail. Long full-throttle wall slides can retain considerable forward progress. Test with players before changing grip or pace.                                |
| Visuals          | Distant proxies can pop at the detail boundary. Low can alias bright edges. The suspension and contact shadow are visual. Nearby HUD dots spread apart for legibility. MSAA changes on the next scene entry. |
| Loading          | Lazy compat WASM still triggers the Vite chunk advisory. Profile first load on a slow network before changing physics packaging.                                                                             |
| Future authority | Online clients must never dictate transforms, nitro, time or scoring. See [networking](networking.md). No transport is enabled.                                                                              |
| Release          | Verify PR checks and obtain owner approval before merge. Smoke-test Pages after an approved deployment. Roll back via a tested, approved revert PR.                                                          |

The next proposed milestone is mobile optimization after explicit authorization. Keep this PR open for review.
