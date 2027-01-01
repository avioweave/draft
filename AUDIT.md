# Audit (2027-01-01)

Scope: verify the live Pages demo (where one exists) with zero console errors, verify
real test coverage, and check icon-set consumption consistency with brand-kit.

## What this repo actually is (read before auditing, per the task brief)

Read `README.md`, `docs/PIPELINE.md`, `docs/FORMAT.md`, `docs/REVIEW-GATE.md`, and
`docs/PROOF-SLICE.md` before touching anything. This is **not** a browser app/demo and
is not meant to have a live Pages site:

- It's a one-shot, human-or-LLM-in-the-loop **compiler**: plain-language `.draft.md`
  requirement specs get compiled **once** (never interpreted at runtime) into real
  Shuttle `.shuttle.json` manifests + generated `.mjs` tests, validated against
  `avioweave/shuttle`'s own real (vendored, never reimplemented) `validateScript()`.
  The explicit design rule (stated in the README, echoed from `avioweave/minds`'
  classical-logic-first principle) is: an LLM may produce the compiled artifact once,
  but must never re-decide behavior on every execution.
- `bin/compile.mjs` is the mandatory validation gate — shape-checks the spec, runs real
  `validateScript()` against the compiled output, cross-checks declared features
  against prose, and runs the compiled test file, failing loudly/non-zero on any
  problem.
- The repo's one concrete deliverable so far is a single honest "proof slice":
  `specs/mailbox-poller.draft.md` was written purely from Shuttle's plain-language
  `docs/LOW-POWER-MODE.md` description (deliberately without reading the real
  `examples/mailbox-poller.shuttle.json` first), compiled, and diffed against the real
  original — documented in full, including the two genuine differences found, in
  `docs/PROOF-SLICE.md`.

Confirmed `gh api repos/avioweave/draft/pages` → `404 Not Found`: **Pages is correctly
not enabled.** There is no `docs/index.html` anywhere in this repo (only markdown docs)
— a CLI compiler with no browser surface has nothing to demo, so "no live Pages site"
is the right state here, not a gap to fix.

## Real test coverage — confirmed, not just claimed

`npm install && npm test` → `node --test test/*.test.mjs`: **10/10 passing**, matching
the README's claim exactly (confirmed by actually running it fresh, not trusting the
README): parser/shape-check unit tests, a feature-cross-check test, and genuinely
meaningful integration checks — `compile()` is idempotent on the real proof-slice pair
(byte-identical report across repeated runs), reports zero errors + a passing compiled
test run for the real pair, and **fails loudly** (non-zero exit, printed errors) when
given a deliberately-invalid compiled script or a deliberately-failing compiled test
file (i.e., the gate's failure path is itself tested, not just its happy path).

Re-ran the proof slice by hand as the README instructs:
`node bin/compile.mjs specs/mailbox-poller.draft.md` → `OK: mailbox-poller compiles and
validates clean.`, with its own embedded `node --test` run showing 7/7 passing
(validates against real `validateScript()`, correct required/optional feature
declarations, correct 8x poll-interval math both while the low-power signal is active
and inactive, and a control check that an opted-out script sees no change under the
same signal). This matches `docs/PROOF-SLICE.md`'s claims — genuinely verified, not
just restated.

## Icon-set consumption

Same pattern as `brand-kit` and `interiors` (see their own AUDIT.md for the full
analysis): `brand-kit` is unpublished (`private: true`), so there is no package to
depend on. This repo has its own independent `icon.svg`/derived favicon — different
artwork from brand-kit's and from sibling repos' (unique `<title>AvioWeave /
draft</title>`), which is the established, deliberate per-repo convention across the
family, not drift. No live demo exists here for a favicon to even appear on, so this is
purely a README-illustration asset.

**Same documentation gap as `interiors`:** brand-kit's README states READMEs should
start with a link to the shared master AvioWeave icon
(`https://avioweave.github.io/brand/avioweave-icon-rounded.svg`); this repo's README,
like every other sibling repo checked, doesn't have that link. Flagging here too rather
than silently adding it to only some repos — needs one org-wide decision from Lewis
(see brand-kit's AUDIT.md for the full writeup), not a per-repo patch.

## Nothing else found needing a fix

No bugs found in the compile pipeline, its tests, or its docs during this pass — the
repo's own "Honest current scope" section in the README already accurately states what
isn't built yet (no automated LLM-API compile step, no live script interpreter), and
that matches the actual code.
