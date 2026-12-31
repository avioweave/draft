#!/usr/bin/env node
// Draft compile-pipeline validator (docs/PIPELINE.md).
//
// Usage:
//   node bin/compile.mjs specs/<name>.draft.md
//
// Takes a .draft.md spec and its already-produced compiled output pair
// (compiled/<name>.shuttle.json + compiled/<name>.test.mjs) and:
//   1. sanity-checks the Draft spec has all four required sections, non-empty;
//   2. loads the compiled .shuttle.json and runs it through Shuttle's REAL, vendored
//      validateScript() (vendor/shuttle/validator.mjs) -- never reimplemented;
//   3. fails loudly (non-zero exit, every error printed) if it doesn't validate;
//   4. cross-checks the spec's "Features needed" prose loosely mentions the feature ids
//      the compiled script actually declares (best-effort sanity check, not a
//      replacement for human review -- see docs/REVIEW-GATE.md);
//   5. runs the matching compiled/<name>.test.mjs via `node --test` and fails loudly on
//      any failing assertion.
//
// This script never invents .shuttle.json content from the spec -- that's the
// (human-or-LLM) compile step itself, per docs/PIPELINE.md's honest scope note. This is
// the validation gate a candidate compiled pair must pass before being reviewed and
// committed.

import { readFileSync, existsSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

import { validateScript } from "../vendor/shuttle/validator.mjs";
import { FEATURE_IDS } from "../vendor/shuttle/schema.mjs";

const REQUIRED_SECTIONS = ["Intent", "Behaviors", "Features needed", "Acceptance criteria"];

export function parseDraftSections(markdown) {
  const sections = {};
  const lines = markdown.split("\n");
  let current = null;
  let buf = [];
  const flush = () => {
    if (current) sections[current] = buf.join("\n").trim();
    buf = [];
  };
  for (const line of lines) {
    const m = /^##\s+(.+?)\s*$/.exec(line);
    if (m) {
      flush();
      current = m[1].trim();
    } else if (current) {
      buf.push(line);
    }
  }
  flush();
  return sections;
}

export function checkDraftShape(markdown) {
  const errors = [];
  const sections = parseDraftSections(markdown);
  for (const name of REQUIRED_SECTIONS) {
    if (!(name in sections)) {
      errors.push(`missing required section "## ${name}"`);
    } else if (sections[name].length === 0) {
      errors.push(`section "## ${name}" is empty`);
    }
  }
  return { errors, sections };
}

/** Best-effort cross-check: every feature id the compiled script DECLARES should be
 * mentioned somewhere (loosely) in the spec's "Features needed" prose -- catches a
 * compile pass that silently added a feature the spec never asked for. Does NOT try to
 * go the other direction (spec mentions something not declared) since the spec is
 * allowed to describe things the compiler legitimately decided weren't needed. */
export function crossCheckFeatures(featuresNeededProse, declaredFeatureIds) {
  const warnings = [];
  const prose = (featuresNeededProse || "").toLowerCase();
  const hints = {
    "object-messaging-same-sim": ["same sim", "same-sim", "other object"],
    "object-messaging-cross-sim": ["cross-sim", "cross sim", "another sim", "different sim"],
    "http-request": ["http", "outbound request", "web request"],
    "client-to-client-messaging": ["client-to-client", "client to client", "no server"],
    "persistent-storage": ["remember", "persist", "across restart", "survive a restart", "storage"],
    "physics-write": ["physics", "velocity", "collision shape"],
  };
  for (const id of declaredFeatureIds) {
    const h = hints[id] || [id];
    if (!h.some((needle) => prose.includes(needle))) {
      warnings.push(`declared feature "${id}" has no obvious mention in "Features needed" prose`);
    }
  }
  return warnings;
}

function fail(message) {
  console.error(`\nCOMPILE FAILED: ${message}\n`);
  process.exitCode = 1;
}

export function compile(draftPath) {
  const dir = dirname(draftPath);
  const rootDir = join(dirname(fileURLToPath(import.meta.url)), "..");
  const name = basename(draftPath).replace(/\.draft\.md$/, "");
  const scriptPath = join(rootDir, "compiled", `${name}.shuttle.json`);
  const testPath = join(rootDir, "compiled", `${name}.test.mjs`);

  const report = { name, draftPath, scriptPath, testPath, errors: [], warnings: [], validation: null, testsPassed: null };

  if (!existsSync(draftPath)) {
    report.errors.push(`draft spec not found: ${draftPath}`);
    return report;
  }
  const markdown = readFileSync(draftPath, "utf8");
  const shape = checkDraftShape(markdown);
  report.errors.push(...shape.errors);

  if (!existsSync(scriptPath)) {
    report.errors.push(`compiled script not found: ${scriptPath} (compile step must produce this before validation)`);
    return report;
  }
  const doc = JSON.parse(readFileSync(scriptPath, "utf8"));
  const validation = validateScript(doc);
  report.validation = validation;
  if (!validation.valid) {
    report.errors.push(...validation.errors.map((e) => `validateScript: ${e}`));
  }

  const declared = [...validation.requiredFeatures, ...validation.optionalFeatures];
  for (const id of declared) {
    if (!FEATURE_IDS.includes(id)) report.errors.push(`unknown feature id declared: ${id}`);
  }
  report.warnings.push(...crossCheckFeatures(shape.sections["Features needed"], declared));

  if (!existsSync(testPath)) {
    report.errors.push(`compiled test file not found: ${testPath}`);
  } else if (report.errors.length === 0) {
    // Strip any inherited node:test-runner-internal env markers before spawning the
    // child `node --test` run -- without this, running compile.mjs FROM INSIDE another
    // `node --test` process (as this repo's own test/compile.test.mjs does, to exercise
    // compile.mjs end-to-end) makes the child test runner think it's a nested reporter
    // process and silently skip running the file ("run() is being called recursively").
    const childEnv = Object.fromEntries(
      Object.entries(process.env).filter(([k]) => !k.startsWith("NODE_TEST") && !k.startsWith("NODE_CHANNEL"))
    );
    const run = spawnSync(process.execPath, ["--test", testPath], { encoding: "utf8", env: childEnv });
    report.testsPassed = run.status === 0;
    report.testOutput = run.stdout + run.stderr;
    if (!report.testsPassed) {
      report.errors.push(`compiled test file failed (exit ${run.status}) -- see testOutput`);
    }
  }

  return report;
}

function main() {
  const draftArg = process.argv[2];
  if (!draftArg) {
    console.error("usage: node bin/compile.mjs specs/<name>.draft.md");
    process.exit(2);
  }
  const report = compile(draftArg);
  console.log(JSON.stringify({ ...report, testOutput: undefined }, null, 2));
  if (report.testOutput) {
    console.log("--- node --test output ---");
    console.log(report.testOutput);
  }
  if (report.errors.length > 0) {
    fail(`${report.errors.length} error(s) -- see above`);
  } else {
    console.log(`\nOK: ${report.name} compiles and validates clean.${report.warnings.length ? ` (${report.warnings.length} warning(s) above)` : ""}\n`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
