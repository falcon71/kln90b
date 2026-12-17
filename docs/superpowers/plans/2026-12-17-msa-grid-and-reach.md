# MSA grid and reach: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (native, then one fresh reviewer).

**Goal:** ship the open-data MSA grid (#196) and read the MSA and the ESA as the KLN 89 trainer does (#597).

**Architecture:** all in `klncore/src/services/MSA.ts`; the units keep calling `getMSA`, `getMSAFromTo`, `getMSAForRoute`.

**Spec:** `docs/superpowers/specs/2026-12-17-msa-grid-and-reach-design.md`

## Global constraints

- es2017 built-ins only; no unit name in core code; page numbers name their guide.
- One commit per issue, `fixes #NN …`, each with its tests and documents. No push.
- No decoded trainer data in the repository.

## Review focus

- A leg or a box over the date line, both directions: the cells on both sides, never the whole row.
- A box at 59.95° S or 73.95° N: the row outside is skipped, the value stays.
- A slip sample outside the grid: no dashes.
- An end exactly on a whole degree, and a leg along one.
- `init` on a failed request still rejects, so that the boot shows its error page.

### Task 1: the grid (#196)

**Files:** `klncore/assets/msa.json`, `klncore/src/services/MSA.ts`, new `klncore/testing/nav/msaGrid.ts`, the MSA tests of
all projects, the READMEs, `klncore/docs/contents.md`, both architecture documents.

**Produces:** `export interface MsaGrid {south, north, west: number, rows: number[][]}` (rows in hundreds of feet, row 0 the
southernmost); `msaOf(sectors: Record<"lat/lon", feet>, base = 1000): MSA` for tests.

- [ ] Change the tests first: the asset is 134 rows of 360, unit `100ft`, -60 to 74; -60 gives a value and -60.01 null; 73.99
  gives a value and 74 null. Run: they fail.
- [ ] Copy the file; read the header in the lookup. Run `npm test -w klncore`.
- [ ] Update the unit tests that hold old values; run both units' tests and the type check.
- [ ] License notices, documents, commit `fixes #196`.

### Task 2: the reach (#597)

**Files:** `klncore/src/services/MSA.ts`, its test, `docs/kln89-trainer-record.md`, the same documents.

- [ ] Tests first: #597's table; box at the date line and at both edges; per trainer trip one high cell that is or is not
  read; a table of legs in all directions with values from the Python model that matched the trainer. Run: they fail.
- [ ] `getMSA`: cells `floor(lat - r)` while `< lat + r`, the same in longitude with `r / cos(lat)`, `r = 0.083183`.
- [ ] `getMSAFromTo`: pieces `min(29, trunc(0.2 * (dLat + dLon) + 1))`, one where `dLon < 0.01`, cut at equal longitudes of the
  great circle; per piece the two walks of the trainer.
- [ ] Remove `legLatitudeRange`; update the expectations of #181, #97 and #392 tests to the new rule.
- [ ] Benchmark a 35-leg plan before and after. Documents, commit `fixes #597`.

### Task 3: verify

- [ ] All tests, the type check, the build of both units; the packages hold the new file.
- [ ] A fresh reviewer with mutations; fix what it finds in the commit it belongs to.
