---
level: high
runners:
  workflow-design: claude
  workflow-design-reviewer: agy
  pj-planner: agy
  pj-reviewer: agy
express: true
decisions: issue
evaluated: 2026-12-09
review-by: 2027-03-09
exclude-labels: ["not yet"]
---
## Why this level

From the first pull request read (there was no earlier evaluation) to 2026-12-09.

This level is proposed as `high`. The code is tidy enough for a smaller model to follow. What argues for the extra seat is the kind of mistake the repository invites: browser behaviour that fails silently in one engine, and reentrancy rules in the state core. Those slips pass a single review and come back as fixes later.

### Design tidiness

- Both stateful halves have the same shape: a pure plan over one mode union, tested in Node per (mode, event), and a thin shell. See `packages/machine/src/plan.ts` with `machine.ts`, and `packages/presenter/src/plan.ts` with `presenter.ts`.
- Geometry is pure functions in `packages/spotlight/src/geometry.ts`, with property-style tests.
- `packages/leko/type-tests/` has one program per vocabulary state.
- CLAUDE.md, DESIGN.md and ONBOARDING.md set out every rule and every trap that was already tried.
- Weak spots:
  - `presenter.ts` and `packages/spotlight/src/scrim.ts` are each over 1,000 lines.
  - The test files are very large: `leko.test.ts`, `machine.test.ts` and `wiring.test.ts` are each over 2,300 lines.
  - `packages/types/src/types.ts` changes most often.
  - The suite runs in three real browser engines, so a round is slow.

### Problem difficulty

- The library rests on behaviour the engines disagree about, and some failures are silent:
  - Safari cuts no hole from a `url(#…)` mask while `CSS.supports` answers true.
  - Chrome mis-rasterises a composited clip path at 2x.
  - Scrolling broke under the pointer in a way no hit-testing assertion caught.
- The machine has a reentrancy gate with one exception (`stop()`), page-load handoff and `pageshow` restore. A sticky target runs a frame loop.
- Recent fixes are those edge cases, found after merge: #70, #76, #77, #78, #103, and the 19-item audit (#97).
- Codegen reads both TypeScript 5.5 to 6 and TypeScript 7 (#125).

### The numbers as they stood

- One run with a recorded level: #148 at standard (default), 2 rounds, 1 send-back, 3 findings, not reverted, not fixed. Only 1 run; ten runs is not enough to compare two designs.
- No level reads the `Level:` lines of nine pj pull requests: #125, #132, #133, #135, #137, #138, #139, #141 and #143. They count as no run. As raw counts they show about 17 send-backs over 13 tasks and 27 findings, the heaviest being #125 and #143.
- Over all 77 pull requests read: 0 reverted, 24 changed again on the same lines by a fix within 14 days (fix rate 0.31).
- Phase times rest on one run and there are no decision waits, so they say nothing yet.

### What would move it

If runs at `high` come back with few send-backs and the 14-day fix rate falls well below 0.31, `standard` is worth trying again. A fix rate that stays near a third at `high` would mean the slips come from somewhere review does not reach.

## Left out of the express runs

Issues labelled `not yet` are left out of the express runs: a good idea, but not for now.
