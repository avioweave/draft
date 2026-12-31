# Vendored from avioweave/shuttle

These six files are an exact, unmodified copy of `avioweave/shuttle`'s `src/` directory
at commit `f2f53f02d2b3eb9fcd60c4a1b6dd3a7b5af1d48f` (see `.vendored-sha`):

- `schema.mjs` — the JSON Schema (as data) + fixed registries (feature ids, languages,
  crypto families, secret scopes/modes, wake triggers).
- `validator.mjs` — `validateScript()` and `decideHostLoad()`, the real reference
  validator for the `.shuttle.json` format.
- `crypto.mjs`, `secrets.mjs`, `low-power.mjs`, `sleep.mjs` — the sub-validators
  `validator.mjs` imports and calls internally.

**Draft never reimplements Shuttle's validation logic.** `bin/compile.mjs` imports
`validateScript` directly from `./vendor/shuttle/validator.mjs` and treats its verdict as
authoritative. If Shuttle ships a new version of these files, re-run:

```sh
cp ../shuttle/src/{schema,validator,crypto,secrets,low-power,sleep}.mjs vendor/shuttle/
cd ../shuttle && git rev-parse HEAD > ../draft/vendor/shuttle/.vendored-sha
```

and re-run Draft's own test suite before committing the refresh — a vendor update is a
dependency bump like any other, reviewed the same way.
