// Unit tests for bin/compile.mjs's own logic -- the compile PIPELINE, not any one
// particular spec's content. Run with `npm test` (node --test test/*.test.mjs).

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, copyFileSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

import { parseDraftSections, checkDraftShape, crossCheckFeatures, compile } from "../bin/compile.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(__dirname, "..");
const VENDOR_FILES = ["schema.mjs", "validator.mjs", "crypto.mjs", "secrets.mjs", "low-power.mjs", "sleep.mjs"];

const VALID_DRAFT = `# example.draft.md

## Intent
A thing that does something.

## Behaviors
1. When touched, does the thing.

## Features needed
- Needs same-sim messaging.

## Acceptance criteria
- Touching it does the thing.
`;

test("parseDraftSections splits on ## headings", () => {
  const sections = parseDraftSections(VALID_DRAFT);
  assert.equal(Object.keys(sections).length, 4);
  assert.match(sections["Intent"], /does something/);
  assert.match(sections["Behaviors"], /When touched/);
});

test("checkDraftShape passes on a complete spec", () => {
  const { errors } = checkDraftShape(VALID_DRAFT);
  assert.deepEqual(errors, []);
});

test("checkDraftShape reports each missing required section", () => {
  const broken = "# x\n\n## Intent\nSomething.\n";
  const { errors } = checkDraftShape(broken);
  assert.equal(errors.length, 3);
  assert.ok(errors.some((e) => e.includes("Behaviors")));
  assert.ok(errors.some((e) => e.includes("Features needed")));
  assert.ok(errors.some((e) => e.includes("Acceptance criteria")));
});

test("checkDraftShape reports an empty section distinctly from a missing one", () => {
  const broken = VALID_DRAFT.replace("A thing that does something.", "");
  const { errors } = checkDraftShape(broken);
  assert.ok(errors.some((e) => e === 'section "## Intent" is empty'));
});

test("crossCheckFeatures warns when a declared feature has no mention in prose", () => {
  const warnings = crossCheckFeatures("talks to other objects in the same sim", [
    "object-messaging-same-sim",
    "http-request",
  ]);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /http-request/);
});

test("crossCheckFeatures is silent when every declared feature is mentioned", () => {
  const warnings = crossCheckFeatures("talks to other objects in the same sim", [
    "object-messaging-same-sim",
  ]);
  assert.deepEqual(warnings, []);
});

// --- compile() integration: idempotency, against the repo's real proof-slice pair --
// (this is the actual artifact the review gate in docs/REVIEW-GATE.md depends on)

test("compile() is idempotent on the real proof-slice pair: identical reports on repeated runs", () => {
  const draftPath = join(repoRoot, "specs", "mailbox-poller.draft.md");
  const first = compile(draftPath);
  const second = compile(draftPath);
  assert.deepEqual(first.errors, second.errors);
  assert.deepEqual(first.validation, second.validation);
  assert.equal(first.testsPassed, second.testsPassed);
});

test("compile() reports zero errors and a passing test run for the real proof-slice pair", () => {
  const draftPath = join(repoRoot, "specs", "mailbox-poller.draft.md");
  const report = compile(draftPath);
  assert.deepEqual(report.errors, []);
  assert.equal(report.testsPassed, true);
});

// --- fail-loudly-on-invalid-output: a fresh throwaway fixture tree, run as a subprocess

test("compile.mjs fails loudly (non-zero exit, errors printed) when the compiled script doesn't validate", () => {
  const dir = mkdtempSync(join(tmpdir(), "draft-compile-fail-"));
  try {
    mkdirSync(join(dir, "specs"), { recursive: true });
    mkdirSync(join(dir, "compiled"), { recursive: true });
    mkdirSync(join(dir, "vendor", "shuttle"), { recursive: true });
    mkdirSync(join(dir, "bin"), { recursive: true });
    for (const f of VENDOR_FILES) {
      copyFileSync(join(repoRoot, "vendor", "shuttle", f), join(dir, "vendor", "shuttle", f));
    }
    copyFileSync(join(repoRoot, "bin", "compile.mjs"), join(dir, "bin", "compile.mjs"));

    const draftPath = join(dir, "specs", "broken.draft.md");
    writeFileSync(draftPath, VALID_DRAFT);

    // Invalid: missing the required `budget` field entirely.
    const invalidDoc = {
      shuttleVersion: "0.1",
      metadata: { name: "broken", version: "1.0.0", author: "Test", targetEngineLevel: 1 },
      features: { "object-messaging-same-sim": "required" },
      language: "shuttle-js-subset@1",
      script: "x();",
    };
    writeFileSync(join(dir, "compiled", "broken.shuttle.json"), JSON.stringify(invalidDoc));
    writeFileSync(
      join(dir, "compiled", "broken.test.mjs"),
      'import { test } from "node:test"; test("ok", () => {});\n'
    );

    const run = spawnSync(process.execPath, [join(dir, "bin", "compile.mjs"), draftPath], { encoding: "utf8" });
    assert.notEqual(run.status, 0, "compile.mjs must exit non-zero on an invalid compiled script");
    const output = run.stdout + run.stderr;
    assert.match(output, /COMPILE FAILED/);
    assert.match(output, /budget must be an object/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("compile.mjs fails loudly when the compiled test file itself fails", () => {
  const dir = mkdtempSync(join(tmpdir(), "draft-compile-testfail-"));
  try {
    mkdirSync(join(dir, "specs"), { recursive: true });
    mkdirSync(join(dir, "compiled"), { recursive: true });
    mkdirSync(join(dir, "vendor", "shuttle"), { recursive: true });
    mkdirSync(join(dir, "bin"), { recursive: true });
    for (const f of VENDOR_FILES) {
      copyFileSync(join(repoRoot, "vendor", "shuttle", f), join(dir, "vendor", "shuttle", f));
    }
    copyFileSync(join(repoRoot, "bin", "compile.mjs"), join(dir, "bin", "compile.mjs"));

    const draftPath = join(dir, "specs", "stillbroken.draft.md");
    writeFileSync(draftPath, VALID_DRAFT);

    const validDoc = {
      shuttleVersion: "0.1",
      metadata: { name: "stillbroken", version: "1.0.0", author: "Test", targetEngineLevel: 1 },
      features: { "object-messaging-same-sim": "required" },
      budget: { cpuMsPerTick: 1, memoryKB: 16, tickHz: 10 },
      language: "shuttle-js-subset@1",
      script: "x();",
    };
    writeFileSync(join(dir, "compiled", "stillbroken.shuttle.json"), JSON.stringify(validDoc));
    writeFileSync(
      join(dir, "compiled", "stillbroken.test.mjs"),
      'import { test } from "node:test"; import assert from "node:assert/strict"; test("deliberately fails", () => { assert.equal(1, 2); });\n'
    );

    const run = spawnSync(process.execPath, [join(dir, "bin", "compile.mjs"), draftPath], { encoding: "utf8" });
    assert.notEqual(run.status, 0, "compile.mjs must exit non-zero when the compiled test file fails");
    assert.match(run.stdout + run.stderr, /COMPILE FAILED/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
