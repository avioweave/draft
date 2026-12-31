// Generated test file for compiled/mailbox-poller.shuttle.json, drawn directly from
// specs/mailbox-poller.draft.md's "Acceptance criteria" section.
//
// Shuttle has no live script interpreter yet (see docs/PIPELINE.md's scope note), so
// the behavior-level assertions here exercise the manifest shape and the real
// low-power math from the vendored avioweave/shuttle validator -- not a live sim.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

import { validateScript } from "../vendor/shuttle/validator.mjs";
import { applyLowPowerSignal } from "../vendor/shuttle/low-power.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const scriptPath = join(__dirname, "mailbox-poller.shuttle.json");
const doc = JSON.parse(readFileSync(scriptPath, "utf8"));
const result = validateScript(doc);

test("compiled script validates against Shuttle's real validateScript()", () => {
  assert.equal(result.valid, true, `expected valid, got errors: ${JSON.stringify(result.errors)}`);
});

test("declares object-messaging-same-sim as required and no other required feature", () => {
  assert.deepEqual(result.requiredFeatures, ["object-messaging-same-sim"]);
});

test("persistent-storage is absent or optional, never required", () => {
  const ps = doc.features && doc.features["persistent-storage"];
  assert.notEqual(ps, "required");
  if (ps !== undefined) {
    assert.equal(ps, "optional");
  }
});

test("declares a low-power opt-in with pollMultiplier 8", () => {
  assert.equal(result.lowPower.optIn, true);
  assert.equal(result.lowPower.pollMultiplier, 8);
});

test("effective poll interval widens 8x while the low-power signal is active", () => {
  const widened = applyLowPowerSignal(100, result.lowPower, true);
  assert.equal(widened, 800);
});

test("effective poll interval is unchanged while the low-power signal is inactive", () => {
  const unchanged = applyLowPowerSignal(100, result.lowPower, false);
  assert.equal(unchanged, 100);
});

test("a script that never opted in sees no change under the same active signal", () => {
  const neverOptedIn = applyLowPowerSignal(100, null, true);
  assert.equal(neverOptedIn, 100);
});
