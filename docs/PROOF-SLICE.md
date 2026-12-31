# Proof slice: mailbox-poller

## Which example, and why

Target: `avioweave/shuttle`'s `examples/mailbox-poller.shuttle.json` — the
`docs/LOW-POWER-MODE.md` demonstration script. Chosen over the other 8 examples
because:

- It was the one example this repo's author had **not** already seen any JSON for
  while reading Shuttle's docs — `docs/FORMAT.md`'s own worked top-level-shape example
  is a near-verbatim `door-touch-open` script (same name, same feature declaration,
  same description), which would have made a `door-touch-open` proof slice dishonest:
  the spec-writer would already know the real answer going in.
- It exercises a genuinely interesting, non-trivial behavior (an *additive*, opt-in
  cooperative throttle on top of a time-dilation model) rather than the simplest
  possible "declare one feature, done" case — a better test of whether a Draft spec
  written from behavior description alone can reproduce a real numeric interaction
  (`applyLowPowerSignal`'s `100 * 8 = 800`), not just a feature flag.

## What was read before writing the spec, and what was deliberately NOT read

Read: the one-line table description in `examples/README.md`
("`docs/LOW-POWER-MODE.md` — opts into the cooperative low-power signal, widening its
own poll interval 8x on top of whatever time-dilation already forced") and the full
prose of `docs/LOW-POWER-MODE.md` (the general mechanism, plus its "Worked example"
section describing `mailbox-poller.shuttle.json`'s *documented handler behavior* in two
bullet points — signal inactive vs. signal active — without ever opening the actual
`.shuttle.json` file).

NOT read until after `specs/mailbox-poller.draft.md` and the compiled output pair were
written and validated: `examples/mailbox-poller.shuttle.json` itself.

## The spec written from that description alone

`specs/mailbox-poller.draft.md` (this repo) — written purely from the behavior
description above, independently of the real script's exact JSON shape or its script
body.

## The compiled output

`compiled/mailbox-poller.shuttle.json` + `compiled/mailbox-poller.test.mjs` (this
repo), produced from that spec, then validated by `bin/compile.mjs` against Shuttle's
real, vendored `validateScript()` — **passes clean**, and its generated test file's 7
assertions (manifest shape, required/optional feature set, the `applyLowPowerSignal`
math) all pass against the real vendored low-power module.

## Honest diff against the real original

| | Original (`avioweave/shuttle/examples/mailbox-poller.shuttle.json`) | Compiled (this repo) | Same or different? |
|---|---|---|---|
| `shuttleVersion` | `"0.1"` | `"0.1"` | same |
| `features.object-messaging-same-sim` | `"required"` | `"required"` | **same** |
| any other feature declared | none | `persistent-storage: "optional"` | **different** — see below |
| `lowPower.optIn` | `true` | `true` | same |
| `lowPower.pollMultiplier` | `8` | `8` | **same** |
| `budget.cpuMsPerTick` | `1` | `1` | same |
| `budget.memoryKB` | `24` | `32` | different (both are just author-estimated numbers; no behavioral meaning, nothing in either spec or docs pins an exact value) |
| `budget.tickHz` | `10` | `10` | same |
| `script` body | generic `shuttle.messaging.poll()` + `handleMail()` — doesn't name a specific mail-service object | a request/response call to a named `'mail-service'` object, explicitly passing `since: lastSeen` | **different implementation choice** — see below |
| `metadata.description` | focuses on the mechanism ("polls for new object-messaging mail every tick... demonstrates docs/LOW-POWER-MODE.md") | focuses on the same mechanism in different words | same intent, different wording (expected — Shuttle never specifies exact wording) |

### Where they genuinely differ, and why that's a legitimate, not a wrong, answer

1. **`persistent-storage` as an optional feature.** The spec I wrote (from the behavior
   description alone, which never mentions remembering mail across restarts) reasoned
   that a mailbox *could* benefit from remembering the last-seen mail id so it doesn't
   re-report old mail right after a restart, and declared that as `optional` — which the
   format allows a script to do or not do without being wrong either way. The real
   original doesn't bother with this at all; it's a strictly simpler design that treats
   every tick's poll as stateless. Both are valid `.shuttle.json` documents; this is a
   genuine design-choice divergence, not a compiler bug — and it's exactly the kind of
   difference `docs/REVIEW-GATE.md`'s human-review step exists to catch and discuss
   ("do we actually want persistent storage here, or is the original's simpler
   statelessness the right call?") before committing.
2. **The script body's exact mechanism.** Neither version's `script` field is executed
   or parsed by the real validator (`script` is only checked for "non-empty string" —
   see `docs/PIPELINE.md`'s scope note), so this difference is invisible to
   `validateScript()` and to the generated tests. It's a real difference in how the
   compiled script would behave once Shuttle ships a live interpreter (naming a specific
   `mail-service` object vs. a generic `poll()` call), surfaced here honestly rather than
   glossed over.
3. **`budget.memoryKB` (24 vs 32).** Pure estimation noise — nothing in the Draft spec
   or in Shuttle's docs pins an exact number for this example; both are plausible,
   small, hand-picked values.

### What matches, and what that proves

The required/optional feature split that actually drives host behavior
(`decideHostLoad()`'s accept/reject/degrade logic) matches exactly:
`object-messaging-same-sim` required, nothing else required. The low-power
configuration — the entire point of this example — matches exactly, including the
specific `8` multiplier, and the generated test suite proves the resulting interval
math (`100ms -> 800ms` under signal, unchanged under no signal, unchanged for a
script that never opted in) is correct against the real vendored
`applyLowPowerSignal()`. **Both the original and the compiled version validate clean
against the real `validateScript()`, and both pass equivalent behavior tests** for
the one behavior the spec actually described in detail (the low-power cooperation) —
confirming the compile loop produces a genuinely independent, working result from
prose, not a lookalike that only passes because it was secretly copied.

## Run it yourself

```sh
npm test                                    # unit tests for the compile pipeline itself
node bin/compile.mjs specs/mailbox-poller.draft.md   # re-run the validation gate on the proof slice
```
