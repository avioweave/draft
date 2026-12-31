# Review gate: Draft spec + compiled output are committed together, never auto-merged

This is a hard rule, not a suggestion: **no `.draft.md` file is ever committed without
its matching `compiled/<name>.shuttle.json` + `compiled/<name>.test.mjs`, and no
compiled pair is ever committed without a human or reviewing agent having actually run
`bin/compile.mjs` against it and read the result first.** There is no automation path in
this repo that commits or pushes compiler output without that step.

## What review means concretely

1. `node bin/compile.mjs specs/<name>.draft.md` is run **before** committing anything,
   not after. It validates the already-produced `compiled/<name>.shuttle.json` (and the
   matching `compiled/<name>.test.mjs` via `node --test`) and prints every error it
   finds. A failing run means **nothing about that pair gets committed** until it's
   fixed.
2. A human (or a reviewing agent acting with the same discipline as
   `requesting-code-review`) reads:
   - the Draft spec's behaviors/acceptance criteria,
   - the compiled `.shuttle.json`'s feature declarations and metadata,
   - the generated test file's assertions,
   and confirms the compiled output actually matches the spec's intent — `bin/compile.mjs`
   passing only proves the output is *valid Shuttle*, not that it's the *right* Shuttle.
3. Only after both (1) and (2) are satisfied does the commit happen — and it is **one
   commit containing the spec and its compiled pair together**, so `git log` never shows
   a spec landing on its own, uncompiled, nor a compiled pair landing without its source
   spec.

## Real commit history demonstrating this

This repo's own proof slice (`specs/mailbox-poller.draft.md` +
`compiled/mailbox-poller.shuttle.json` + `compiled/mailbox-poller.test.mjs`) was
authored, compiled, and validated locally (`bin/compile.mjs` run and read) in that order
**before** the first commit touching any of those three files — see `git log --
specs/mailbox-poller.draft.md compiled/mailbox-poller.shuttle.json
compiled/mailbox-poller.test.mjs` on this repo's `main` branch: all three land in the
same commit, with the compile-and-review step's result (`docs/PROOF-SLICE.md`) recorded
in a **separate, later** commit — written only after the validation run's real output
was captured, not before.

## Scaling this beyond one person

Today review is: run `bin/compile.mjs`, read its output, read the diff, decide. As this
repo grows past a handful of specs, the natural next step (not yet built) is a CI check
that runs `bin/compile.mjs` on every spec+output pair touched by a commit and fails the
build if any pair doesn't validate or its tests don't pass — a mechanical backstop for
rule (1) above, never a replacement for rule (2)'s human judgment on intent-matching.
