# Compile pipeline

## The one hard rule: compile-once, never interpret-at-runtime

An LLM reasoning about a Draft spec and producing a real `.shuttle.json` + test file is
fundamentally different from an LLM re-deciding what a script does on every execution.
The second one breaks everything Shuttle's own design protects — budgets, time
dilation, host trust, same-behavior-every-time. So:

- A `.draft.md` file is **source**: reviewed and versioned in git like any other.
- Compiling (Draft → Shuttle manifest + script + tests) happens **once**, as a build
  step, never at run time.
- The **compiled output is what actually runs**, deterministically, forever — same as
  compiling any other language. The LLM (or a person) is the compiler, not the
  interpreter.
- Live, per-tick LLM judgment calls (an NPC deciding what to say, where to go) are a
  *different* problem with a different home: `avioweave/minds`. Draft is for static
  object/script behavior — doors, signs, pollers, particle effects.

## Pipeline steps

1. **Author writes `specs/<name>.draft.md`** — structured markdown, four sections, no
   syntax beyond `docs/FORMAT.md`.
2. **Compile.** Today (v0.1 of this repo, no standing LLM-API integration wired up yet)
   compiling is a single reviewed, logged reasoning pass — done by a person or by an LLM
   session reading the spec and hand/LLM-writing `compiled/<name>.shuttle.json` and
   `compiled/<name>.test.mjs` — producing the output pair as *input* to step 3. This
   repo's own proof slice (`docs/PROOF-SLICE.md`) was compiled exactly this way: one
   Claude session read a plain-language behavior description and wrote the pair, without
   looking at the real original script first.
3. **`bin/compile.mjs` validates the pair** — this is the part that's actually code, not
   judgment:
   - Parses the `.draft.md`'s four sections (sanity-checks they're present and
     non-empty; does not try to "understand" English).
   - Loads `compiled/<name>.shuttle.json`, runs it through the **real, vendored**
     `validateScript()` from `avioweave/shuttle` (`vendor/shuttle/validator.mjs` — never
     reimplemented), and **fails loudly** (non-zero exit, every validator error printed)
     if it doesn't validate.
   - Cross-checks the Draft spec's "Features needed" section loosely mentions roughly
     the same feature ids the compiled script actually declares (a sanity check against
     silent drift between spec and output — not a replacement for human review).
   - Runs `compiled/<name>.test.mjs` via `node --test` and fails loudly if any assertion
     fails.
   - Is **idempotent**: running it twice against the same spec+output pair with no
     changes produces byte-identical validation reports (`test/compile.test.mjs` checks
     this directly).
4. **Human or reviewing agent approves** before committing — same gate as
   `requesting-code-review` elsewhere in this family (`docs/REVIEW-GATE.md`). The Draft
   file and its compiled output are committed **together**, never auto-merged without
   that review step actually happening.
5. **If the Draft file changes, recompile and re-review** — same discipline as editing
   source and rebuilding any other compiled language.

## Honest scope note (what this repo does NOT yet do)

- There is no standing, automated "call an LLM API, take whatever it returns, commit it"
  pipeline wired into `bin/compile.mjs`. Step 2 (the actual spec → script reasoning) is
  a human-or-LLM-in-the-loop act today, logged as a reviewed commit — matching the
  design doc's explicit requirement that compiling is "one LLM call, logged and
  reviewable," not a black box. Automating step 2 behind an API call is a reasonable
  next iteration, but it changes nothing about step 3's validation gate or step 4's
  review gate — those stay mandatory regardless of who/what wrote the candidate output.
- Shuttle itself has no live script interpreter yet (`src/validator.mjs` checks the
  manifest shape and that `script` is a non-empty string; it does not execute script
  bodies). `compiled/<name>.test.mjs` therefore tests what's actually testable today:
  the compiled manifest's shape, its feature declarations, and (for the proof slice) a
  plain-JS behavior simulation of the described state machine, run directly against the
  test file's own model of the behavior — not against a live Shuttle engine, because
  none exists yet. When Shuttle ships an interpreter, the generated tests' behavior
  simulation step should be replaced with real execution; that's a Shuttle-side
  dependency, not something Draft can get ahead of.
