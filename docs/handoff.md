# Checkpoint and handoff

## Phase 4 · Mobile optimization

The active branch `feat/phase-4-mobile-optimization` starts at [PR #4](https://github.com/Lakshya172/nitro-x/pull/4) merge `7903ca2a3b14d0c2ee6231e21e089e322a8c6a3e`. [PR #5](https://github.com/Lakshya172/nitro-x/pull/5) holds the review. Consult [its commits](https://github.com/Lakshya172/nitro-x/pull/5/commits) and [current checks](https://github.com/Lakshya172/nitro-x/pull/5/checks). No merge, deployment or Phase 5 work is authorized.

Read [the entry point](../AGENTS.md), [review process](../AGENTOS.md), [scope and device evidence](phase-4.md), [measurements](phase-4-performance.md) and [current gate](roadmap.md). The development validator checks the earlier 30 sections and the 20 current sections. No runtime or workflow permissions were added.

### Reproduce

Follow the [README](../README.md). Pick Automatic, four cars, Hard and one minute. Hold throttle and steer, press the bolt, slide one finger off its button, release and brake. Rotate to portrait and back. Pause, choose a manual profile and resume. After switching applications, require Resume and confirm no pedal stays active. Finish and rematch. Compare Test Drive before and after returning to the showroom.

[Decisions 015–017](architecture.md) cover input ownership, adaptive presentation and retained Rapier packaging. Phase 3 physics, AI, gates, inventory and scoring are unchanged. [Prior traceability](phase-3.md) and [decisions 007–014](architecture.md) retain their tuning and test fixtures.

### Open risks and release

- Use real Android phones, Android tablets and iOS/iPadOS Safari for sustained 60/30 cadence, touch latency, battery, thermals, calls, app switching and dynamic browser chrome. Browser emulation alone is insufficient.
- Keep tracking tail frame times, post-GC drift and native memory. Current CDP evidence counts live race graphs by property signatures. It cannot account for every GPU allocation. Low can alias edges. Distant car detail still switches abruptly. MSAA applies on re-entry.
- Retain supported lazy Rapier initialization. The split-loader experiment depends on generated internals. Repeat cold trials under controlled power and network conditions before changing delivery.
- Vehicle contact and AI balancing remain as documented in Phase 3. Future shared races need host authority and independent local lifecycle handling. See [network boundaries](networking.md).
- Review gates and head checks before owner approval. If later merged, verify the Pages subpath and rollback via a tested, approved revert PR. No publish step runs on this PR.

The immediate milestone is owner review and a separate physical-device test pass.
