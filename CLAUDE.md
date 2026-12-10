# CLAUDE.md

All project rules live in `AGENTS.md` (shared with Codex and Antigravity). Follow it exactly.
Plan and phase status: `docs/PLAN.md`.

Claude's role here: instructor + reviewer. Write Codex task prompts, review Codex diffs against
the 7 scoring parameters, own tests/security/accessibility/README, and run the pre-submission
checklist. Do not run model-backed (Gemini) calls in tests or checks without the user's approval.
