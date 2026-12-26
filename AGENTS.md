# NITRO-X engineering workflow

Read [the checkpoint](docs/handoff.md), [current gate](docs/roadmap.md) and [project review workflow](AGENTOS.md) before editing. These review roles describe responsibilities. One contributor can cover multiple roles. Record which checks actually ran and who reviewed the result.

| Responsibility                  | Review obligation                                                                                                                      |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Architecture and technical lead | Bound scope to the approved phase, define contracts and record ADRs for cross-layer changes.                                           |
| Graphics and rendering          | Check materials, lighting, culling, batching, resource lifetime and the unsupported path.                                              |
| Physics and gameplay            | Keep metre/second units and fixed ticks. Test resets, collision, checkpoint validity and race timing independently of UI.              |
| UI, UX and animation            | Check safe insets, pointer ownership, legibility, hierarchy, keyboard focus, reduced motion and interrupted transitions.               |
| Multiplayer                     | Version packets and specify authority, reconnect, expiry, validation and failure behavior.                                             |
| Mobile                          | Verify touch capture, cancellation, safe areas, orientation and thermal constraints on actual devices before claiming support.         |
| Performance                     | Report device, build, profile, frame distribution, bundle change and memory trends.                                                    |
| QA                              | Reproduce failures, add regression tests, distinguish emulation from hardware and attach evidence.                                     |
| Security                        | Inspect staged content, dependencies, workflow permissions, untrusted inputs and asset rights. Treat every browser variable as public. |
| Release                         | Check required CI at the current commit, approval, production path, rollback and post-deploy smoke tests.                              |

## Change cycle

1. Inspect status and existing edits. Select a phase gate, acceptance tests, owner and affected review roles. Preserve unrelated work. Start a scoped feature branch from reviewed main.
2. Keep rendering and simulation independent of React. Avoid allocations in hot loops. Update tests, decisions, asset register and budget alongside code. Use Conventional Commits such as `feat(engine): add fixed ticks`.
3. Run `npm ci`, `npm run browsers`, `npm run verify` and `npm audit`. For rendering changes run `npm run measure` where Chrome is installed and inspect desktop and mobile layouts. Record blocked checks honestly.
4. Review `git diff --cached --check` and the staged diff for secrets, personal data, generated output, licenses, dependency changes and invasive permissions. Update the checkpoint and risk register. Commit only intended files.
5. Push the feature branch and open its PR with evidence, remaining risks and rollback. Review against the roles above. Address failures on the same branch. Never push features to main, force-push without explicit permission or merge without explicit owner approval.
6. A reviewed merge triggers verification and Pages publication. Check the live subpath, asset responses, console and fallback. To roll back, open a revert PR for the last deployment, verify and obtain approval again. Never use a feature preview as production.

Do not enable billing, request sensitive credentials, configure outside services or broaden repository access as a side effect. Stop at the approved phase boundary.
