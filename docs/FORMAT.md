# Draft file format (.draft.md)

A Draft file is **source** — reviewed and versioned in git exactly like any other
source file in this family (see the Warp/Weft/Shuttle naming lineage this project
continues). It is loose, structured English: anyone can write one, with no syntax to
learn beyond four required sections, each a `##` heading.

**The real point of this format isn't "plain language instead of JSON" — it's that
verbosity is the actual mechanism that makes a loosely-worded instruction reliably
producible.** A Draft spec is deliberately *over*-specified, specifically so that a
small, low-context model (not a frontier model doing clever inference) can compile or
follow it without needing to fill gaps a terser spec would leave open. Think of the
four sections as a discipline for writing instructions a weak model can't get wrong,
not a shorthand for a strong model to interpret cleverly. This repo's first concrete
instance targets Shuttle scripts (below), but the same four-section discipline
(Intent / Behaviors-or-equivalent / Features-or-constraints / Acceptance criteria) is
meant to generalize to other generative targets — images, 3D assets, music, sound
effects, video — in later repos or sections; see `README.md`'s "Future directions" for
the broader framing and who to credit for it.

The compiler (today: an LLM doing one reviewed, logged compile pass — see
`docs/PIPELINE.md`) turns a Draft file into a real `.shuttle.json` script + test file,
validated against Shuttle's actual `validateScript()`. **Compiling happens once, as a
build step — the compiled output is what runs, deterministically, forever.** Draft is
never interpreted at runtime.

## The four required sections

### `## Intent`
One or two sentences: what this thing is for. Plain language, no structure required
beyond being a sentence a person would actually say.

### `## Behaviors`
A numbered list of "when X, do Y" statements. As plain as the author wants — the
compiler resolves ambiguity, not the author.

### `## Features needed`
Which Shuttle capabilities this will require, stated loosely ("needs to detect touch",
"talks to other objects in the sim", "remembers something across restarts") rather than
the exact registry id. The compiler maps loose language to Shuttle's real feature-id
registry (`object-messaging-same-sim`, `object-messaging-cross-sim`, `http-request`,
`client-to-client-messaging`, `persistent-storage`, `physics-write` as of Shuttle v0.1)
and decides required vs. optional. State which behaviors are "nice if available, fine if
not" vs. "this doesn't work at all without it" — that's the required/optional signal the
compiler needs.

### `## Acceptance criteria`
Concrete, checkable statements — "touching the door opens it and it stays open for 5
seconds unless someone is still in the doorway," not "the door should feel responsive."
These become the generated test suite's actual assertions, not vibes. Every acceptance
criterion should be testable without running the real sim (the compiled test file
exercises validator-level checks and, once Shuttle ships a live interpreter, behavior
simulation — see `docs/PIPELINE.md`'s honest scope note).

## Verbosity in practice: what this looked like for the proof slice

A concrete, honest check of the principle above against this repo's own work (not
invented after the fact): `specs/mailbox-poller.draft.md`'s behavior #4 doesn't just say
"widen the interval while the signal is active" — it adds a full sentence spelling out
that the widening reverts **the moment** the signal clears and never stays "stuck wide"
afterward. A frontier model reading "widen while active" would correctly infer that
constraint on its own; a small local model (Kaylee's own Qwen 4, the real target
consumer this principle is written for) is far more likely to implement a widen-and-
never-revert bug, or revert only on an explicit new signal, if that sentence isn't
there. Likewise behavior #5 and the matching acceptance criterion both state the
counterfactual outright ("a mailbox that never opted in would see no change at all
under the same signal") instead of leaving it as an implied contrast — redundant for a
strong model, but exactly the kind of explicit edge case a weak model needs stated
rather than derived. Both of those sentences were already in the spec before this
framing was written down; they weren't retrofitted to make a point.

## Real example

```markdown
# door-touch-open.draft.md

## Intent
A door object that opens when someone touches it and closes itself again after a short
delay, unless someone is still standing in the doorway.

## Behaviors
1. When the door is touched, it opens immediately.
2. Once open, it schedules itself a "close" message five seconds later.
3. When that scheduled message arrives, if the doorway is clear it closes; if someone is
   still standing in the doorway, it re-schedules the same five-second check instead of
   closing on top of them.
4. The door only ever talks to itself (the scheduled close message) and to objects in
   the same sim that can tell it whether the doorway is occupied — it never needs to
   reach another sim, the client-only channel, or the network.

## Features needed
- Needs to message other objects/itself within the same sim (to schedule and receive its
  own delayed "close" check and to ask about doorway occupancy) — this is the whole
  mechanism, so it's required, not optional.
- Does not need cross-sim messaging, HTTP, client-only messaging, persistent storage, or
  physics writes — the door's state (open/closed) doesn't need to survive a restart and
  it never reaches outside its own sim.

## Acceptance criteria
- Touching the door while closed results in it being open immediately after.
- Five seconds after opening with a clear doorway, the door is closed.
- If the doorway is still occupied at the five-second mark, the door is still open and a
  new five-second check has been scheduled.
- The compiled script declares `object-messaging-same-sim` as `required` and declares no
  other feature.
```

This is a real, independently-written spec for the same behavior as Shuttle's own
`examples/door-touch-open.shuttle.json` (used here only to illustrate the format — the
actual proof-slice compile in this repo targets a **different** example; see
`docs/PROOF-SLICE.md` for why door-touch-open specifically was *not* reused as the proof
target: this repo's author had already read its feature declaration while reading
Shuttle's `docs/FORMAT.md`, which quotes it almost verbatim as the format's own worked
example).

## What the compiler actually produces

For a Draft file `specs/<name>.draft.md`, the compiled pair lives at
`compiled/<name>.shuttle.json` and `compiled/<name>.test.mjs`, committed **together**
with the spec after review (`docs/REVIEW-GATE.md`). `bin/compile.mjs` is the tool that
checks that pair is internally consistent and genuinely valid Shuttle — it does not
invent the JSON itself from heuristics (that would just be a second, worse LLM), it
validates what the compile pass (human or LLM) produced and fails loudly if it's wrong.
