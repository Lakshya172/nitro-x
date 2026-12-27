# NITRO-X engineering review

[AGENTS.md](AGENTS.md) remains the entry point. This frontend adaptation uses [local configuration](.agentos/config.json). The goal is responsive, legible arcade racing under the [phase acceptance criteria](docs/roadmap.md). Read [current state](docs/handoff.md), consult the relevant [decisions](docs/architecture.md), then work from the authorized scope. Keep changes on a feature branch.

## Workflow

1. Classify the request as a feature, defect or release. For features identify observable outcomes, affected modules, representative hardware and failure cases. Plan interfaces, units, ownership and test fixtures before changing state or graphics. Record cross-layer decisions in the architecture log.
2. Implement a narrow working path. Keep rules deterministic and independent of presentation. Verify it in isolation, then in the production preview. Select the review procedures below based on the affected systems.
3. For a defect, reproduce the failure, isolate the cause, correct it and rerun the failing case and adjacent checks. Repeat for unresolved defects. Stop on sufficient evidence or report the actual blocker. No score-driven loop.
4. Attach evidence to [the review](docs/phase-5.md), update the handoff, inspect staged files and open one PR. Confirm CI on its head. Leave merge and publication to the owner.

## Review procedures

| Reviewer      | Evidence to inspect                                                                                                               |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Architecture  | Inspect provider boundaries, fixed-tick ownership, lazy loading and teardown                                                      |
| Networking    | Verify signaling, packet validation, clock handshake, correction, disconnection and reconnect                                     |
| Physics       | Shared world, four interacting bodies, replay, steering, impact and pause tests                                                   |
| Game AI       | Compare difficulty, predicted bends, braking, passes, spacing, recovery and boost decisions against the same track                |
| Performance   | Compare frame percentiles, tick, bot and submission costs, draw load, heap and released resources over rematches                  |
| UI            | Exercise setup through results, focus, countdown, touch combinations, orientation, HUD and reduced motion                         |
| QA            | Verify all timers, gate order, invalid crossings, lap counts, charge, respawns, ties and clean restarts                           |
| Security      | Inspect dependencies, secrets, untrusted inputs, scripts and host authority boundaries. Review permissions and the built artifact |
| Documentation | Check commands, links, measurements, rights, limitations and handoff against the built revision                                   |

Record actual reviewers, issues, fixes and remaining risks. A single contributor may apply multiple procedures. Simulated dispatch is never review evidence.

## Evidence gates

- QG-001 requires a working feature, tests, visible captures and a completed scope matrix.
- QG-002 requires a clean scoped diff, no conflicts, budgets, handoff and rollback plan before submission. Confirm the remote check after opening.
- QG-003 requires deterministic tests, browser journeys and benchmark evidence against the prior baseline. Label emulation and exclude unsupported claims.
- QG-005 requires audit, staged secret and dependency review, asset rights and build isolation.
- QG-007 requires a recorded reproduction, root cause, correction and regression check for defects.
- QG-006 and QG-008 remain reserved for an authorized deployment and release. Recheck CI, approval, rollback, smoke tests and release notes.

Run `npm run agentos` after building. CI includes this via `npm run verify`. The Node check validates configuration, documentation structure, review records and distribution isolation. Human review must still assess evidence and resolve conflicting instructions.

## Provenance

Adapted from [Raptors Way v1.0.0](https://github.com/Rexy-5097/raptors-way/tree/2cf150ff771a9b230bae4602cab83ac2c7a686d8). The exact revision is pinned in the config. [MIT notice](.agentos/LICENSE) retained for copies and substantial portions.

Reviewed README, AGENTOS, ARCHITECTURE, BOOTSTRAP, ENGINEERING_PRINCIPLES, PROJECT_CONFIG.example.yaml, COMPATIBILITY and LICENSE. Adapted the frontend profile and the master, feature, bug and release workflows into this document. Planner, architect and reviewer contracts, code quality, testing, security, UI and documentation standards and the seven named checklists inform the procedures above. Game AI replaces ML review. Existing documents hold state, decisions, metrics and evidence. JSON replaces YAML to avoid an extra parser.

The Python Harness and Loop model dispatch and mock evaluation. Profiles declare flags. Neither executes independent reviewers. The upstream static validator hardcodes its author's absolute REPO_ROOT and expects the full template, runtime, examples and certification files. Those components were deliberately excluded. The upstream validator was not run against this project and no upstream score is claimed. No bootstrap, synthetic suite or runtime ships. Review future upstream changes manually, especially major layout or policy changes.
