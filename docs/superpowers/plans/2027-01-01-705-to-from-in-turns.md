# TO/FROM in turns (#705) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** TO/FROM shows TO until a waypoint is sequenced, in both units, and the KLN 89's output is the same as its triangle.

**Architecture:** `NavCalculator.updateCourse` keeps its comparison of bearing and course as a private per-calculation value for its own decisions, and derives `nav.toFrom`
from it and from whether there is a next leg. The KLN 89's output stage then writes the engine's TO/FROM as the KLN 90B's does.

**Tech Stack:** TypeScript, MSFS Avionics Framework, Vitest (unit, render, flight)

**Spec:** [docs/superpowers/specs/2027-01-01-705-to-from-in-turns-design.md](../specs/2027-01-01-705-to-from-in-turns-design.md)

## Global Constraints

- One commit for the issue, `fixes #705 ...`, with its tests and documents. Task 2 amends the commit of Task 1. Never push.
- The core names no unit in code, and a page number in the core names its guide.
- No change of when a turn starts, a waypoint is sequenced or the alert runs: no existing assertion about these may change.
- American English; comments state the rule and its evidence (the KLN 89 trainer, 2026-12-30 and 2027-01-01).

## Review Focus

- The next leg is deleted while its turn is flown: the waypoint is then the last one, and FROM must come behind it (held by `nextLegEdit.test.ts`, stays unchanged).
- The aircraft right on the active waypoint, no bearing: TO in both units, not flagged (Task 2, step 1).
- An aircraft standing behind a waypoint with a next leg, below 2 kt: TO (Task 1, step 3).
- An arc with more than 180 degrees ahead and a next leg, before the aircraft has reached it: TO, and still no turn and no sequencing (Task 1, step 3).
- A Direct To outside the plan while FPL 0 has legs: FROM behind it (Task 1, step 1).

---

### Task 1: The engine's rule

**Files:**
- Modify: `klncore/src/data/navdata/NavCalculator.ts` (`updateCourse`, `tickWithoutTurn`, `isAlertWithTurn`, `atAbeam` in `tick`), `klncore/src/data/NavState.ts` (doc of `toFrom`)
- Create: `klncore/test/unit/data/navdata/NavCalculatorToFrom.test.ts`
- Test: `klncore/test/unit/data/navdata/NavCalculatorArc.test.ts`, `kln90b/test/render/data/navdata/NavCalculator.test.ts`, `kln90b/test/flight/flights/hsiToFromFlags.test.ts`

**Interfaces:**
- Consumes: `fakeNav` (`klncore/testing/nav/fakeNav.ts`), `ActiveWaypoint.getFollowingLeg()`, `ModeController.isObsModeActive()`
- Produces: `NavState.toFrom: ToFrom | null` by the new rule; `NavCalculator.pastAbeamLine: boolean`, private, set by every `updateCourse`

- [ ] **Step 1: Write the failing tests** in `NavCalculatorToFrom.test.ts`. FPL 0: AAA, WWW 15 NM east of it, NNN 15 NM from WWW on `090 + turn`; 160 kt, the aircraft flown
  straight on along 090 (beside the leg where given), one `tick()` a second from 5 NM before WWW until WWW is not active any more. A helper returns per calculation
  `{active, toFrom, output: nav.outputs.last('setToFrom'), off}` with `off` the angle between `bearingToActive` and `desiredTrack`.

```ts
it.each([100, 120, 150])('stays on TO in an anticipated turn of %d degrees', turn => {
    const flown = flyPastW({turn, anticipation: true});
    expect(Math.max(...flown.filter(s => s.active === 'WWW').map(s => s.off))).toBeGreaterThan(90); // Precondition
    expect(new Set(flown.map(s => s.toFrom))).toEqual(new Set([TO]));
    expect(new Set(flown.map(s => s.output))).toEqual(new Set([TO]));
    expect(flown[flown.length - 1].active).toBe('NNN');
});
// The same three assertions without the precondition:
it.each(['1.5 NM outside a turn of 120 degrees, off course, at the abeam line', 'without turn anticipation, 120 degrees', 'over a turn of 178 degrees'])
// FROM: 1 NM before the waypoint TO, 0.1 NM past it FROM, the waypoint still active
it.each(['the last waypoint of FPL 0', 'the missed approach point with a leg behind it', 'a Direct To outside FPL 0, which has legs', 'OBS mode with a leg behind the waypoint'])
```

- [ ] **Step 2: Run** `npx vitest run test/unit/data/navdata/NavCalculatorToFrom.test.ts` in `klncore`. Expected: the three anticipated turns FAIL with FROM in the set; the others pass.
- [ ] **Step 3: Change the assertions that held the old flag.**
  - `NavCalculatorArc.test.ts`, "on the abeam plan slightly less than 180 degrees before the end fix": the precondition becomes the angle itself, `off > 90`, and `toFrom` is expected
    `TO`; its title and comment speak of the abeam line.
  - `NavCalculator.test.ts` (KLN 90B), "shows no ETE and does not sequence past the waypoint": `toFrom` is `true` (TO), with the rule as the comment.
  - `hsiToFromFlags.test.ts`: add a flight `KAAA - ABC - KBBB` with a right turn of 90 degrees at 160 kt by the default pilot, from 5 NM before ABC until 30 s after ABC is
    sequenced; a monitor expects `L:KLN90B_HSI_TF_FLAGS` 1 throughout, and the largest angle between the bearing to ABC and the DTK while ABC is active is above 90 (precondition).
- [ ] **Step 4: Implement.** In `updateCourse`:

```ts
this.pastAbeamLine = nav.bearingToActive !== null && Math.abs(NavMath.diffAngle(nav.bearingToActive, dtk)) > 90;
const hasNextLeg = !this.modeController.isObsModeActive() && leg.toLeg.fixType !== KLNFixType.MAP && nav.activeWaypoint.getFollowingLeg() !== null;
nav.toFrom = this.pastAbeamLine && !hasNextLeg ? FROM : TO;
```

  `atAbeam` and `tickWithoutTurn` read `this.pastAbeamLine` for `nav.toFrom === FROM`, `isAlertWithTurn` its negation for `=== TO`. Comments that say FROM for these decisions say
  "past the abeam line".
- [ ] **Step 5: Run** `npm test -w klncore`, `npm test -w kln90b`, `npm test -w kln89` at the same time, and `npm run typecheck`. Expected: all pass; any other changed assertion
  is a finding, not an edit.
- [ ] **Step 6: Commit** `fixes #705 TO/FROM stays on TO until the waypoint is sequenced, also in a turn of 90 degrees or more`.

### Task 2: The KLN 89's output without the band

**Files:**
- Modify: `kln89/src/data/NavOutputs.ts`, `kln89/src/LVars.ts`, `klncore/src/data/navdata/NavSensors.ts`, `klncore/src/data/navdata/NavCalculator.ts` (`onArc`), `kln90b/src/Sensors.ts`,
  `klncore/testing/nav/fakeNav.ts`
- Delete: `kln89/src/data/ToFromOutput.ts`, `kln89/test/unit/data/ToFromOutput.test.ts`
- Create: `kln89/test/flight/ToFromTurn.test.ts`
- Test: `kln89/test/render/Navigation.test.ts`, `kln89/test/flight/ObsMode.test.ts`, `kln89/test/flight/DmeArc.test.ts` (comment), `klncore/test/unit/data/navdata/NavCalculatorArc.test.ts`
- Docs: `kln89/docs/aircraft-interface.md`, `architecture-brief.md`, `architecture.md`, `borrowed-identity.md`, `decisions.md`, `features.md`; `docs/kln89-trainer-record.md`

**Interfaces:**
- Consumes: `NavState.toFrom` of Task 1
- Produces: `NavOutputs.setToFrom(toFrom: boolean | null): void`, one argument, in the interface, both units and the fake

- [ ] **Step 1: Write the failing tests.**
  - `Navigation.test.ts`: "abeam the waypoint" becomes two positions on the Direct To north to ZZSH, 1 NM east of it: 0.05 NM before the abeam line the LVar is 1, 0.05 NM past it 2, the
    superflags 1 in both. New: with the aircraft right on ZZSH the LVar is 1. The test of the arc without the band goes.
  - `ObsMode.test.ts`: the course turned 86 degrees off the bearing gives 1, 94 degrees gives 2; title and comments without the band.
  - `ToFromTurn.test.ts`: the flight of Task 1, step 3, on the KLN 89: the LVar is 1 and NAV 1's triangle (`decodeDeviation`) `to` throughout, with the same precondition.
- [ ] **Step 2: Run** these three files in `kln89`. Expected: `Navigation` FAILS with -1 and with 0, `ObsMode` with -1. `ToFromTurn` FAILS with -1 or 2.
- [ ] **Step 3: Implement.** `setToFrom` of the KLN 89 writes the LVar through `superflag` itself (`null` 0, TO 1, FROM 2), with the pin comment of `setWpBearing` moved there and the
  evidence for no band. Remove `ToFromOutput.ts`, `onArc` everywhere, the kept fields nothing else reads, and in `NavCalculatorArc.test.ts` the block "the engine tells the
  TO/FROM output whether the DTK is the tangent of a DME arc".
- [ ] **Step 4: Update the documents.** The value table of `aircraft-interface.md` has 0, 1 and 2, with FROM only behind a waypoint without a next leg and in OBS mode. `decisions.md`:
  the entry on the arc is replaced by the ruling of 2027-01-01 with its reason. The trainer record's block gets its outcome line. Dated blocks of `roadmap.md` stay.
  Check: `grep -rn "ToFromOutput\|onArc\b\|85 degrees\|85°" kln89/src kln89/docs klncore/src kln90b/src` leaves only dated records.
- [ ] **Step 5: Run** the three test suites at the same time, then `npm run typecheck` and `npm run build`. Expected: all pass.
- [ ] **Step 6: Amend the commit** of Task 1 with everything, and check `git status` is clean.

### Review

One fresh reviewer over the branch, with mutations of their own, against the spec and both trainer blocks.
