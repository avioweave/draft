# AvioWeave Draft

Plain-language requirement specs (`.draft.md`), compiled **once** into real, validated
Shuttle scripts — never interpreted at runtime. Part of the
[AvioWeave](https://github.com/avioweave) family (the Warp/Weft/Shuttle naming lineage
continues: Draft is the real weaving term for a loom's written setup instructions).

## The real point: verbosity is the mechanism, not a shorthand

Most programming is becoming "prompting" — so why not make the plain-language
requirement itself the real source of truth? But the reason this works isn't that a
Draft spec is *shorter* or *easier* than JSON — it's that **a Draft spec is deliberately
over-specified, specifically so a small, low-context model can execute it reliably
without needing to infer anything a terser spec would leave open.** This is a discipline
for writing instructions a weak model can't get wrong, not a shorthand for a strong
model to interpret cleverly. See `docs/FORMAT.md` for what that looks like concretely
(including a real example from this repo's own proof slice, honestly reported — not a
retrofitted talking point).

This repo's first concrete instance targets Shuttle scripts (doors, signs, pollers,
particle effects — the overwhelming majority of what Shuttle scripts do). The same
four-section discipline is meant to generalize to other generative targets later — see
"Future directions" below.

## The one hard design rule: compile-once, never interpret-at-runtime

An LLM reasoning about a Draft spec and producing a real `.shuttle.json` script (+
tests) is fundamentally different from an LLM re-deciding what a script does on every
execution. The second one breaks everything Shuttle's own design protects — budgets,
time dilation, host trust, same-behavior-every-time.

- A `.draft.md` file is **source**, reviewed and versioned in git like any other.
- Compiling (Draft → Shuttle manifest + script + tests) happens **once**, as a build
  step, never at run time.
- The **compiled output is what actually runs**, deterministically, forever.
- Live, per-tick LLM judgment calls belong to a different, already-started project:
  `avioweave/minds`. Draft is for static object/script behavior.

Full pipeline details: `docs/PIPELINE.md`. Format spec + the four required sections:
`docs/FORMAT.md`. Human review gate (spec + compiled output committed together, never
auto-merged): `docs/REVIEW-GATE.md`.

## The proof slice — honest result, front and center

This repo's real, non-optional deliverable: pick one of Shuttle's 9 existing
`examples/*.shuttle.json` scripts, write a *new* Draft spec describing the same behavior
from its docs' plain-language description alone (without looking at the real script
first), actually compile it, and diff the result against the real hand-written
original.

**Target:** `mailbox-poller.shuttle.json` (`docs/LOW-POWER-MODE.md`'s cooperative
low-power demo). **Result:** the compiled output **validates clean** against Shuttle's
real, vendored `validateScript()`, and **the required-feature set and the entire
low-power configuration — the actual point of the example — match the real original
exactly**, including the specific `8x` poll-interval multiplier, proven against the
real `applyLowPowerSignal()` math (not a reimplementation). Two genuine, honestly
reported differences turned up too: the compiled version adds an `optional`
`persistent-storage` feature the original doesn't declare at all (a real design-choice
divergence, not a bug), and the script bodies take different implementation approaches
to the same polling mechanism (invisible to the validator, since `script` bodies aren't
executed yet). Full diff, what matches, what doesn't, and why: **`docs/PROOF-SLICE.md`**
— read that before anything else in this repo if you want the actual evidence instead
of the pitch.

```sh
npm install        # no runtime deps beyond devDependencies; nothing to fetch
npm test            # 10/10 passing — the compile pipeline's own unit/integration tests
node bin/compile.mjs specs/mailbox-poller.draft.md   # re-run the proof slice's validation gate yourself
```

## Layout

- `specs/*.draft.md` — Draft source files.
- `compiled/<name>.shuttle.json` + `compiled/<name>.test.mjs` — compiled output pairs,
  always committed together with their source spec (`docs/REVIEW-GATE.md`).
- `vendor/shuttle/` — an exact, unmodified copy of `avioweave/shuttle`'s real
  `schema.mjs`/`validator.mjs` (+ the sub-validators it imports). **Never
  reimplemented** — see `vendor/shuttle/VENDORED-FROM.md` for the exact commit it was
  copied from and how to refresh it.
- `bin/compile.mjs` — the validation gate: checks a Draft spec's shape, runs the real
  `validateScript()` against its compiled output, cross-checks declared features
  against the spec's prose, and runs the compiled test file — failing loudly and
  exiting non-zero on any problem.
- `test/compile.test.mjs` — unit/integration tests for `bin/compile.mjs` itself:
  idempotency (same input → byte-identical report, twice), and fail-loudly checks
  against a deliberately invalid compiled script and a deliberately failing test file.
- `docs/FORMAT.md`, `docs/PIPELINE.md`, `docs/REVIEW-GATE.md`, `docs/PROOF-SLICE.md`.

## Honest current scope (what this is NOT yet)

- There is no standing, automated "call an LLM API and commit whatever comes back"
  pipeline. The actual spec → script reasoning step is today a human-or-LLM-in-the-loop
  act, logged as a reviewed commit, with `bin/compile.mjs` as the mandatory validation
  gate before anything lands. See `docs/PIPELINE.md`'s scope note.
- Shuttle itself has no live script interpreter yet, so `script` bodies are checked for
  shape (non-empty string) only, not executed — this repo's generated tests exercise
  manifest shape and real math (e.g. `applyLowPowerSignal()`), not a live sim.

## Future directions

- **Automate the compile step itself** behind a real LLM API call once this pattern has
  a few more proof slices behind it — the validation (`bin/compile.mjs`) and review
  (`docs/REVIEW-GATE.md`) gates stay mandatory regardless of what/who produced the
  candidate output.
- **Generalize beyond Shuttle scripts to other generative targets** — images, 3D
  assets, music, sound effects, video. This is Lewis's own refinement of the original
  idea (tracked as
  [avioweave/avioweave#38](https://github.com/avioweave/avioweave/issues/38)): the
  same core discipline — four sections, deliberately over-specified so a small,
  low-context local model (e.g. Kaylee's own Qwen 4) can execute it without inference
  gaps — is meant to carry forward into whatever repo eventually tackles those other
  modalities, rather than each one reinventing the format from scratch. The next
  builder picking up images/3D/music/video should read `docs/FORMAT.md`'s "Verbosity in
  practice" section first and keep the same discipline, adapting only what each
  modality's equivalent of "Behaviors" and "Features needed" actually means for it.
- A CI check that runs `bin/compile.mjs` on every spec+output pair touched by a commit,
  as a mechanical backstop for the validation gate (never a replacement for the human
  review gate) — see `docs/REVIEW-GATE.md`'s "Scaling this beyond one person."

## License

MIT — see `LICENSE`.
