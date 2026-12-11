# Session 19a of the KLN 89, flying approaches: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** the KLN 89 flies a loaded approach: the GPS APR switch, the lamps and FCS LOC ENG, the six approach messages
(moved to the core), the approach's magnetic variation, the Direct To default past the MAP and the page that asks
which use of an approach fix is meant, with flight tests of the whole approach.

**Architecture:** the core's `ModeController` and `NavCalculator` already arm, activate, ramp the scale, check the
gate's integrity and stop at the MAP. The KLN 90B's six approach messages move to the core after behavior-neutral cuts;
two behavior-neutral hooks in the core's `KLNMagvar` let the KLN 89's subclass give navigation and FPL 0's approach rows
the approach's variation; the rest is the KLN 89's own code, pages and tests.

**Tech Stack:** TypeScript (es2017 target for Coherent GT), the MSFS Avionics Framework (`@microsoft/msfs-sdk`,
FSComponent JSX), Vitest (unit, render, flight stages).

**Spec:** [kln89/docs/superpowers/specs/2026-12-10-session-19a-flying-approaches-design.md](../specs/2026-12-10-session-19a-flying-approaches-design.md).
Read it first; section numbers below are its sections. The trainer check is
`docs/kln89-trainer-data/2026-12-10/report-session-19a-approaches.md` (every screen of the use page with its cells).

## Global Constraints

- Work on the branch `kln89-session-19a`; never push; commit messages are plain sentences (no issue is fixed) and end
  with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Every cut and move in `kln90b` is a commit of its own that changes no behavior; the KLN 90B's tests pass unchanged but
  for their imports (root CLAUDE.md). After any core change run `npm test -w klncore`, `npm test -w kln90b` and
  `npm test -w kln89`; `npm run typecheck` before every commit.
- No `if` on the unit type in the core; the unit passes texts and functions.
- Page numbers in comments: the KLN 89's guide in `kln89/`, the KLN 90B's in `kln90b/`; in `klncore` every page names
  its guide (`KLN 90B B-1`, `KLN 89 B-1`), both where both describe it.
- The KLN 89's texts are the trainer program's, verbatim: `Arm GPS Approach`; `If Required Select OBS`; `Press ALT To
  Set Baro`; `Bad Satellite Geometry` / `And RAIM Not Available`; `RAIM Not Available` / `APR Mode Inhibited` /
  `Predict RAIM on OTH 3`; `Press GPS APR for NAV`; `Mag Var for Published` / `Approach Being Used`; scratchpad
  `No Apr` / `In Fpl`; the use page `Used as:`, the labels `IAF`, `FAF`, `MAP`, `MAHP`, `En Route` (eight cells each),
  the entry `%1d %8.8s?`.
- The LVar is `L:KLN90B_FcsLocEng` (Bool), in `kln89/src/LVars.ts`, written through a port named for P892-17.
- Special glyphs as `\u` escapes; check new files for characters above U+007F with Node (kln89/CLAUDE.md).
- DOM changes only in display ticks; a message's `isConditionValid()` is pure and cheap (computed in a calculation tick).
- es2017: no `flatMap`, `trimEnd`, `Object.fromEntries`, `finally`, no `!await`, no named regex groups or lookbehind.
- American English; no counts of things that grow in prose.

## Review Focus

1. **A Direct To typed for a fix that FPL 0 holds en route only, while an approach is loaded:** no use page, the en
   route copy flown as today. Pinned in Task 7 (`no use page for a fix the approach does not use`).
2. **The use page while FPL 0 changes under it** (the approach deleted, or the plan edited, before ENT): the chosen
   index no longer names the fix, and the Direct To must fly the facility, never another waypoint. Pinned in Task 7
   (`a stale use flies the facility`), through `fly()`'s existing index check.
3. **A Direct To kept off the plan after its approach was deleted:** navigation goes back to the variation at the
   aircraft or the manual value, and `Mag Var for Published` / `Approach Being Used` leaves. Pinned in Task 6
   (`the approach variation ends with the approach`).
4. **The GPS APR switch during the start-up pages and over the message page:** nothing during the start-up; acts over
   the message page without closing it. Pinned in Task 4.
5. **A power cycle while armed or active:** a power-on starts en route (NavState's reset), FCS LOC ENG 0, the lamps 0,
   `Press ALT To Set Baro` asked again at the next arming (#513). Pinned in Task 4 (`FCS LOC ENG and the lamps start off
   after a power cycle`) and Task 2 (the core's message test after `onPowerOff`).

---

### Task 1: Cut the six approach messages in the KLN 90B

**Files:**
- Modify: `kln90b/src/data/PersistentMessages.ts`, `kln90b/src/KLN90BCore.ts`
- Test: `kln90b/test/render/data/PersistentMessages.test.ts` (unchanged; must stay green)

**Interfaces:**
- Produces (still in `PersistentMessages.ts` at the end of this task, exported):
  - `ArmGPSApproachMessage(message: string[], navState: NavState)`
  - `IfRequiredSelectObsMessage(message: string[], navState: NavState, modeController: ModeController)`
  - `PressAltToSetBaroMessage(message: string[], navState: NavState, altPageShown: () => boolean, baroTransmitted: () => boolean)`
    with `onPowerOff(): void`
  - `BadGeometryApproachMessage(message: string[], gps: GPS, navState: NavState)` with `onPowerOff(): void`
  - `AprModeInhibitedMessage(message: string[], navState: NavState)`
  - `PressGpsAprMessage(message: string[], navState: NavState)`
  - each `implements Message, CalcTickable`: `tick()` computes the condition into a private flag, `isConditionValid()`
    returns it.
  - the KLN 90B's texts as constants beside `KLN90B_RAIM_NOT_AVAILABLE_TEXT`: `KLN90B_ARM_GPS_APPROACH_TEXT`,
    `KLN90B_IF_REQUIRED_SELECT_OBS_TEXT`, `KLN90B_PRESS_ALT_TO_SET_BARO_TEXT`, `KLN90B_BAD_GEOMETRY_APPROACH_TEXT`,
    `KLN90B_APR_MODE_INHIBITED_TEXT`, `KLN90B_PRESS_GPS_APR_TEXT`, holding exactly the strings the classes hold now.
  - `IntegrityMessages` gains the six as fields; `KLN90BCore` builds them with the integrity messages and adds them to
    the calculation tickables right before the message handler, as it does `integrity.databaseOutOfDate`.

Three commits, each with `npm test -w kln90b` and `npm run typecheck` green:

- [ ] **Step 1: Cut the texts.** Each of the six takes `message: string[]` as its first constructor parameter; the
  builder passes the constants. Run: `npm test -w kln90b`. Expected: PASS. Commit: `The KLN 90B's approach messages
  take their texts from the unit`.
- [ ] **Step 2: Cut the unit's state.** Replace `NavPageState` by the core's `NavState` (`@klncore/data/NavState`) in
  the six; `PressAltToSetBaroMessage` takes `altPageShown` and `baroTransmitted` in place of `PageManager` and the plane
  settings. `KLN90BCore` passes `() => { const main = this.pageManager.getCurrentPage(); return main instanceof MainPage
  && main.getLeftPage() instanceof AltPage; }` and `() => isBaroTransmitted(planeSettings)`; the imports of `MainPage`
  and `AltPage` leave `PersistentMessages.ts`. The build fails on an import cycle, so check `npm run build -w kln90b`
  too. Commit: `The KLN 90B's approach messages read the core's navigation state`.
- [ ] **Step 3: Make them flag messages.** Move each condition into `tick()` (the `SustainedCondition` of
  `BadGeometryApproachMessage` and the arming edge with `altShown` of `PressAltToSetBaroMessage` with it), and tick them
  right before the handler. Run: `npm test -w kln90b`. Expected: PASS, no test changed. Commit: `The KLN 90B's approach
  messages compute their conditions in the calculation tick`.

### Task 2: Move the six messages to the core

**Files:**
- Modify: `klncore/src/data/ReceiverIntegrityMessages.ts` (gets the three receiver messages)
- Create: `klncore/src/data/ApproachMessages.ts` (the three reminders)
- Modify: `kln90b/src/data/PersistentMessages.ts`, `kln90b/src/KLN90BCore.ts` (imports only)
- Create: `klncore/test/unit/data/ApproachMessages.test.ts`; Modify: `klncore/test/unit/data/ReceiverIntegrityMessages.test.ts` (add the three)
- Modify: `klncore/CLAUDE.md` (the `data/` list: the two files and what they hold)

**Interfaces:**
- Consumes: Task 1's classes and signatures, unchanged.
- Produces: the same six classes, exported from `@klncore/data/ReceiverIntegrityMessages`
  (`BadGeometryApproachMessage`, `AprModeInhibitedMessage`, `PressGpsAprMessage`) and `@klncore/data/ApproachMessages`
  (`ArmGPSApproachMessage`, `IfRequiredSelectObsMessage`, `PressAltToSetBaroMessage`).

- [ ] **Step 1: Write the core's failing tests** over `klncore/testing/nav/fakeNav.ts` (a NavState, a ModeController and
  a stub GPS), each class built with a test text such as `['T']`:
  - `ArmGPSApproachMessage`: true with the FAF active, ENR_LEG and `distToActive` 3; false at 3.1; false in ARM_LEG;
    false with `distToActive` null (#417); true with the IAF copy of a fix that is IAF and FAF active (#369).
  - `IfRequiredSelectObsMessage`: true with an `askObs` leg active at 4 NM in Leg mode; false at 4.1, in OBS mode, with
    `distToActive` null.
  - `PressAltToSetBaroMessage`: false en route; true after ENR_LEG to ARM_LEG; false again after `altPageShown` returned
    true once; no new arming for ARM_LEG to ARM_OBS nor for APR_LEG to ARM_LEG (#513); false while `baroTransmitted`;
    after `onPowerOff()` an ENR_LEG to ARM_LEG asks again.
  - `BadGeometryApproachMessage`: true only in APR_LEG once RAIM for 0.3 NM has been lost for more than
    `RAIM_MESSAGE_DELAY`; `AprModeInhibitedMessage` follows `aprIntegrityInhibit`; `PressGpsAprMessage` follows
    `integrityFlag`.
  Each condition is read through `tick()` then `isConditionValid()`.
- [ ] **Step 2: Run them.** Run: `npm test -w klncore`. Expected: FAIL (modules not found).
- [ ] **Step 3: Move** the three receiver classes into `ReceiverIntegrityMessages.ts` in one commit (`The approach
  messages of the receiver move to the core`), then the three reminders into `ApproachMessages.ts` in another (`The
  approach reminders move to the core`), each with its tests and the KLN 90B's imports. Comments name their guide
  (`KLN 90B B-1`, `KLN 89 B-1`; `KLN 89 5-10` for the barometer, `KLN 89 5-15` for OBS, `KLN 89 5-27`, `5-29`).
- [ ] **Step 4: Run all three projects.** Expected: PASS; `git diff -M --stat HEAD~2` shows no change to a KLN 90B test
  beyond imports.

### Task 3: The two variation hooks in the core

**Files:**
- Modify: `klncore/src/data/navdata/KLNMagvar.ts`, `klncore/src/data/navdata/NavCalculator.ts`,
  `klncore/src/services/ModeController.ts`, `klncore/src/data/flightplan/FlightplanColumn.ts`
- Test: `klncore/test/unit/data/navdata/KLNMagvar.test.ts`, `klncore/test/unit/data/flightplan/FlightplanColumn.test.ts`, and the core's tests over `klncore/testing/nav/fakeNav.ts` for the mode controller and the outputs
- Modify: `klncore/CLAUDE.md` (the `KLNMagvar` sentence: the two overridable hooks)

**Interfaces:**
- Produces on `KLNMagvar`:
  - `getNavigationMagvar(): number`, returning `this.getCurrentMagvar()`: the variation of the navigation to the active
    waypoint.
  - `getMagvarForLeg(leg: KLNFlightplanLeg, prev: KLNFlightplanLeg): number`, returning
    `this.getMagvarForCoordinates(prev.wpt)`: the variation of a plan row's DTK.
- Changes: `ModeController.getDtkOrObsMagnetic`, `getBearingToActiveMag` and `getTrackMag` pass
  `this.magvar.getNavigationMagvar()` on their Leg-mode branches; `NavCalculator` uses `getNavigationMagvar()` for the
  outputs' variation (`setOutput`) and for the self test's fixed values; `flightplanColumn`'s `legRow` asks
  `sources.magvar.getMagvarForLeg(next, prev)`.

- [ ] **Step 1: Failing tests** with a test subclass of `KLNMagvar` whose `getNavigationMagvar()` returns
  `getCurrentMagvar() + 20`: `getDtkOrObsMagnetic()` in Leg mode is the DTK made magnetic with the extra 20; the
  recorded DTK output of `fakeNav`'s `RecordingNavOutputs` uses it; and a subclass whose `getMagvarForLeg` returns 30
  for one leg changes that row's `dtkMag` of `flightplanColumn` and no other row. Run: `npm test -w klncore`. Expected:
  FAIL.
- [ ] **Step 2: Implement `getNavigationMagvar` and its callers.** Run all three projects. Expected: PASS, the KLN
  90B's tests unchanged. Commit: `The core's navigation asks the variation of the navigation by a hook of its own`.
- [ ] **Step 3: Implement `getMagvarForLeg` and `legRow`.** Run all three projects. Expected: PASS. Commit: `The flight
  plan column asks the variation of a row by its leg`.

### Task 4: The GPS APR switch, `No Apr` / `In Fpl`, the lamps and FCS LOC ENG

**Files:**
- Modify: `kln89/src/pages/MainPage.tsx` (route `EVT_APPR_ARM`), `kln89/src/KLN89BCore.ts` (`noApproach` text),
  `kln89/src/Interconnect.ts` (port `fcsLocEng`), `kln89/src/LVars.ts` (`LVAR_FCS_LOC_ENG`),
  `kln89/src/data/NavOutputs.ts` (`setMode`, `onPowerChange`), `kln89/docs/aircraft-interface.md`
- Test: Create `kln89/test/render/ApproachModes.test.ts`; Modify `kln89/test/unit/Hardware.test.ts` (the LVar's name)

**Interfaces:**
- Consumes: `ModeController.armApproachPressed()` (core), `NavMode` (core), `EVT_APPR_ARM` (`kln89/src/HEvents.ts`).
- Produces: `MainPage.approachArmPressed(): boolean`; `LVAR_FCS_LOC_ENG = "L:KLN90B_FcsLocEng"`;
  `Interconnect.fcsLocEng: OutputPort` (`new SimVarOutput("FCS LOC ENG")`, its comment P892-17, IM 2-7);
  `NO_APPROACH: ScratchpadMessage = ['No Apr', 'In Fpl']` in `KLN89BCore.ts` beside `NO_ACTIVE_WAYPOINT`.

- [ ] **Step 1: Failing render tests** (`ApproachModes.test.ts`, a `poweredUnit()` with `setApproach` of
  `test/harness/approaches.ts` and `moveAircraft` of `test/harness/nearest.ts` where a distance is needed):
  - `the switch arms an approach beyond 30 NM and keeps 5.0`: navmode ARM_LEG, `xtkScale` 5 after 40 s.
  - `the switch in ARM disarms to en route and 5.0 until the next press`: ENR_LEG, scale 5, and 20 s inside 30 NM
    still ENR_LEG; a second press arms.
  - `the switch in ACTV returns to ARM and 1.0` (set `memory.nav.navmode` to APR_LEG with the FAF active).
  - `No Apr / In Fpl without an approach`: the scratchpad's two rows read `No Apr` and `In Fpl`, mode unchanged; the
    same on a unit with `Approval` `EnRoute`.
  - `the switch does nothing during the start-up pages` (`startedUnit()`, Self Test page showing): mode unchanged, no
    scratchpad.
  - `the switch acts over the message page and leaves it open`.
  - `GPS APPROACH MODE and FCS LOC ENG follow the mode`: 0/false en route, 1/false in ARM, 2/true in ACTV, 3/false on
    the Self Test page with APR_LEG set; the SimVar only with `Output.WriteGPSSimVars`, the LVar always.
  - `FCS LOC ENG and the lamps start off after a power cycle` (Review Focus 5).
  - In `Hardware.test.ts` the exact name `L:KLN90B_FcsLocEng`.
- [ ] **Step 2: Run.** Run: `npx vitest run test/render/ApproachModes.test.ts` in `kln89`. Expected: FAIL.
- [ ] **Step 3: Implement.** `MainPage.onInteractionEvent` takes `EVT_APPR_ARM` first: with an overlay that is not the
  `MessagePage` it returns true and does nothing; otherwise it calls `armApproachPressed()` and returns true.
  `KLN89BCore`'s `navMessage` handler shows `NO_APPROACH` for `noApproach`. `setMode` writes
  `fcsLocEng.write(LVAR_FCS_LOC_ENG, Bool, !isSelfTestActive && mode === NavMode.APR_LEG)` (`//Real unit:` comment
  naming P892-17, IM 2-7, and the call of 0 during the self test); `onPowerChange` writes false. `aircraft-interface.md`
  gets the LVar's row and the switch's behavior.
- [ ] **Step 4: Run** `npm test -w kln89`. Expected: PASS.
- [ ] **Step 5: Commit** `The KLN 89's GPS APR switch, its approach lamps in flight and FCS LOC ENG`.

### Task 5: The six messages in the KLN 89, OTH 1 and NAV 1 under the modes

**Files:**
- Modify: `kln89/src/KLN89BCore.ts` (build and tick the six with the texts), `kln89/src/pages/Oth1Page.tsx`
- Test: Create `kln89/test/render/ApproachMessages.test.ts`; Modify `kln89/test/render/Oth1Page.test.ts` and
  `kln89/test/render/pages/Nav1Page.test.ts`

**Interfaces:**
- Consumes: Task 2's six classes.
- Produces: the texts as constants in `KLN89BCore.ts` (`ARM_GPS_APPROACH_TEXT` and so on, the Global Constraints'
  strings). `PressAltToSetBaroMessage` gets `altPageShown = () => mainPage's page is an Alt1Page or Alt2Page`
  (`pages/AltPage.tsx`) and `baroTransmitted = () => planeSettings.input.airdata.isInterfaced && baroSource !== 0` (the
  rule ALT 1 uses for its read-only barometer; reuse that function, do not copy it).

- [ ] **Step 1: Failing render tests:**
  - each message lists with its exact text in the state of Task 2's tests, set on `memory.nav` (the mode, the active
    leg, `aprIntegrityInhibit`, `integrityFlag`); `Press ALT To Set Baro` leaves when ALT 1 is shown and never comes
    with an air data computer sending the barometer;
  - `RAIM Not Available / APR Mode Inhibited / Predict RAIM on OTH 3` and `Bad Satellite Geometry / And RAIM Not
    Available` by the means of `RaimMessages.test.ts` (`keepSatellites`, `spySolution`);
  - OTH 1 `DEGRD` judged by `halForMode`: an EPE between 0.3 and 1 NM shows `DEGRD` in ACTV and not en route (find the
    state field's expected texts in the existing `Oth1Page` tests);
  - NAV 1's CDI scale in ARM and ACTV: the scale shown and the inner knob's steps over the core's `selectableScales`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Build the six after `receiverMessages` in `KLN89BCore`, push them to the persistent
  messages and tick them in the calculation tick right before the handler, beside the receiver messages. Oth1Page uses
  `halForMode(this.props.memory.nav.navmode)` in place of `EN_ROUTE_HAL_NM`, which goes.
- [ ] **Step 4: Run** `npm test -w kln89`. Expected: PASS.
- [ ] **Step 5: Commit** `The KLN 89's approach messages, and OTH 1 and NAV 1 under the approach modes`.

### Task 6: The approach's variation

**Files:**
- Modify: `kln89/src/data/navdata/KLN89BMagvar.ts`, `kln89/src/KLN89BCore.ts` (its construction),
  `kln89/src/data/ModeMessages.ts`, `kln89/src/data/CourseMessage.ts`
- Test: Create `kln89/test/render/ApproachVariation.test.ts`; Modify `kln89/test/render/ApproachLoad.test.ts`

**Interfaces:**
- Consumes: Task 3's `getNavigationMagvar()` and `getMagvarForLeg(leg, prev)`.
- Produces in `KLN89BMagvar.ts`:
  - `export function activeApproachAirport(active: ActiveWaypoint): AirportFacility | null`: the active leg's
    `parentFacility` when its type is `KLNLegType.APP` and `getActiveFplIdx() >= 0`, else null.
  - constructor `(position, kln89State, approachAirport: () => AirportFacility | null)`; `KLN89BCore` passes
    `() => activeApproachAirport(memory.nav.activeWaypoint)`.
  - `usesApproachVariation(): boolean`; `approachMagvar(airport: AirportFacility): number`, `MagVar.get(airport)`
    (cache the last airport by ICAO and its value: `getMagvarForLeg` runs per row in display ticks).
  - overrides: `getNavigationMagvar()` (the approach's while one applies, else `getCurrentMagvar()`),
    `getMagvarForObs(wpt)` (the approach's while one applies, else today's), `getMagvarForLeg(leg, prev)` (the
    approach's for a leg of type APP with a `parentFacility`, else `super`).

- [ ] **Step 1: Failing render tests.** The boot's world magvar (`klncore/testing/sim/install.ts`) set so that the
  approach's airport and the aircraft differ, and the expectation computed from that function independently:
  - `NAV 1's DTK uses the approach's variation in Auto` and `over a manual value`, while an approach copy is active
    (a Direct To to `UGf`), and the variation at the aircraft or the manual value for the en route `UG`;
  - `the messages`: with a manual value set and an approach copy active `Mag Var for Published / Approach Being Used`
    lists and `Nav Data Referenced To / User-Defined Mag Var` does not; in Auto none; with an approach VOR active in OBS
    mode the approach's and not the VOR's; `Magnetic Var Invalid` not listed while an approach copy is active outside
    the coverage;
  - `FPL 0's DTK column shows the approach rows with the approach's variation` whether or not the approach is active,
    the en route rows unchanged;
  - `the waypoint pages keep the variation at the present position` (the NDB page's bearing line of `UG` with a manual
    value);
  - `the approach variation ends with the approach` (Review Focus 3): the approach deleted under a Direct To to its copy;
  - in `ApproachLoad.test.ts`: a load near the airport that moves a pilot's Direct To posts no `GPS Course is`, as now;
    a load with the approach's variation more than 5 degrees from the aircraft's posts it.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** the overrides; `ModeMessages.tick()` gets an `approach` flag
  (`manual && setSincePowerOn && usesApproachVariation()`), the VOR, true north, user-defined and invalid flags each
  `&& !usesApproachVariation()`; `GpsCourseMessage.update` takes the course through
  `magvar.trueToMag(track, magvar.getNavigationMagvar())`. If the load does not arm the course message for a moved
  Direct To, arm it (design section 8).
- [ ] **Step 4: Run** `npm test -w kln89`. Expected: PASS.
- [ ] **Step 5: Commit** `The KLN 89 navigates an approach by the variation at its airport`.

### Task 7: The Direct To around an approach

**Files:**
- Create: `kln89/src/data/ApproachWaypointUses.ts`, `kln89/src/pages/UsedAsPage.tsx` (the abstract base),
  `kln89/src/pages/ApproachWaypointUsePage.tsx`
- Modify: `kln89/src/pages/WaypointTypePage.tsx` (over the base, title `Used as:`),
  `kln89/src/controls/editors/WaypointEditor.tsx` (option `chooseUse`), `kln89/src/pages/DirectToPage.tsx`
- Test: Create `kln89/test/unit/data/ApproachWaypointUses.test.ts`, `kln89/test/render/pages/ApproachWaypointUsePage.test.ts`;
  Modify `kln89/test/render/pages/DirectToPage.test.ts` and `kln89/test/render/pages/WaypointTypePage.test.ts` (title row)

**Interfaces:**
- Produces:
  - `export type WaypointUseLabel = 'IAF' | 'FAF' | 'MAP' | 'MAHP' | 'En Route'`;
    `export interface WaypointUse { readonly label: WaypointUseLabel; readonly fplIdx: number }`;
    `export function approachWaypointUses(fpl0: Flightplan, facility: Facility): WaypointUse[]`: empty when no leg of
    type APP with a `fixType` has the facility's ICAO; else one entry per fix type in the order IAF, FAF, MAP, MAHP (the
    first copy of each), then `En Route` for the first leg of type USER with the ICAO, if any.
  - `abstract class UsedAsPage extends FourLinePage`: row 0 the ident `padEnd(5)` from cell 7 and `Used as:` from cell
    13; row 1 the number right-aligned in cells 7 and 8; the entries as `Button`s `${n} ${label.padEnd(8)}?` from cell
    10, rows 1 to 3, scrolled so that the cursor's entry shows; outer knob between entries without wrapping, inner knob
    nothing; the keys of `WaypointTypePage` today.
  - `ApproachWaypointUsePage extends UsedAsPage`, `static ask(props, mainPage, facility: Facility, uses: WaypointUse[]):
    Promise<WaypointUse | null>`; the number in row 1 is `uses.length`.
  - `WaypointEditorOptions.chooseUse?: (facility: Facility) => Promise<boolean>`: asked after the ident resolved to one
    waypoint (after `duplicates`), before the approval; false closes the entry as `duplicates`' null does.

- [ ] **Step 1: Failing unit tests** of `approachWaypointUses` over `setApproach` legs of `approachWorld()`: `UG` with
  KUGN NDB 23 gives IAF, FAF, MAHP with their indices; with `UG` also en route after the approach, four with `En Route`
  last; `BAE` with KMKE NDB 01L gives one (MAHP); `MK` with no approach gives none; an en route-only fix gives none.
- [ ] **Step 2: Failing render tests** of the page and the Direct To (the cells of the report, section 1):
  - typed `UG`, ENT: row 0 `UG     Used as:`, row 1 `3` in cell 8 and `1 IAF     ?` from cell 10, rows 2 and 3, the
    cursor on entry 1, `*CRSR*` and the flashing Ent prompt; also on entry 1 when `UGi` is active;
  - outer knob down twice and once more stays on 3; inner knob nothing; ENT on `2 FAF ?` then the approval's ENT flies
    `UGf` (the status column `UGf`, FPL 0's arrow on its row); `3 MAHP` flies `UGh`; `En Route` (four entries, the list
    scrolled to rows 1 to 3 showing entries 2 to 4 with the count `4` in cell 8) flies the en route copy;
  - CLR returns to the Direct To page with `_____` blank;
  - `BAE` typed: no page, the approval, `BAEh` flown;
  - `no use page for a fix the approach does not use` (Review Focus 1);
  - the default from NDB 1 showing `MK`: the page, and ENT on `1 IAF` flies `MKi` without the approval; no page from
    FPL 0's row on `UGf`, from an ACT page, from NAV 4's scan, nor for the active waypoint's default;
  - `a stale use flies the facility` (Review Focus 2): the approach deleted while the use page shows, ENT flies the
    facility by `fly()`'s index check;
  - the default past the MAP: `RW23m` active, `toFrom` TO gives `RW23`; FROM gives `UG` with the index of `UGh`, and ENT
    flies `UGh`;
  - `WaypointTypePage`'s title row reads `Used as:` from cell 13.
- [ ] **Step 3: Run.** Expected: FAIL.
- [ ] **Step 4: Implement.** `DirectToPage` keeps the chosen index of an entry in a field reset at every entry; its
  editor's `chooseUse` asks `approachWaypointUses`: none, today's path; one, that index; several, the page. ENT on a
  default without an index does the same before `fly`. The constructor's rule 4: the MAP active and `memory.nav.toFrom`
  FROM gives the following leg (`getFollowingLeg()`) with index `getActiveFplIdx() + 1` (3-33 rule 4; the trainer,
  2026-12-10). `UsedAsPage` takes `WaypointTypePage`'s layout and keys, and `WaypointTypePage` extends it (the title
  `Used as:`, the program's 0x5D0DC; its class comment says so).
- [ ] **Step 5: Run** `npm test -w kln89`. Expected: PASS.
- [ ] **Step 6: Commit** `The KLN 89's Direct To past the missed approach point and the page that asks how an approach
  fix is used`.

### Task 8: Flight tests of the approach

**Files:**
- Create: `kln89/test/flight/Approach.test.ts`; Modify `kln89/test/harness/approaches.ts` only if a world helper is
  needed (an approach with a hold at its IAF for `If Required Select OBS`: add it to `approachWorld()` as a new airport,
  so that no existing approach changes)

**Interfaces:**
- Consumes: `Flight` (`test/harness/flight/Flight.ts`), `approachWorld()`, the flight's front panel for D->, ENT, OBS and
  the switch (`EVT_APPR_ARM` through `flight.unit`'s event entry).

- [ ] **Step 1: Write the flights** (each a test; assertions on `flight.nav`, `memory.nav.navmode`, the SimVar `GPS
  APPROACH MODE`, `L:KLN90B_FcsLocEng` and the message handler's texts):
  - `a full approach`: from 40 NM en route to KMKE NDB 01L loaded: ENR at 31 NM; ARM at 30 NM with `Press ALT To Set
    Baro`; `xtkScale` from 5 to 1 within 30 s (strictly decreasing samples, 1 at 30 s); ACTV within 2 NM of the FAF
    (`MKf`), FCS LOC ENG true, the scale 0.3 at the FAF; at the IAF that is also the FAF, the active leg afterwards is
    the one to `RW01Lm` (the trainer: the IAF to FAF leg skipped); no sequencing past the MAP (`toFrom` FROM, the MAP
    still active 60 s later); D-> offers `BAE`, ENT flies `BAEh`, ARM kept.
  - `If Required Select OBS` before an IAF with a hold, between 4.0 and 3.8 NM, not in OBS mode.
  - `the cancels`: the switch in ARM (ENR, 5.0, `Arm GPS Approach` within 3 NM of the FAF), again (ARM); the switch in
    ACTV (ARM, 1.0); D-> in ACTV (ARM); OBS in ACTV (ARM_OBS); `DELETE APPR?` in ARM and in ACTV (ENR, 5.0).
  - `the integrity cases`: the gate refused (`RAIM Not Available / APR Mode Inhibited / Predict RAIM on OTH 3`, ARM
    kept); RAIM lost in ACTV (`Bad Satellite Geometry / And RAIM Not Available`, then the flag and `Press GPS APR for
    NAV`; the switch restores the navigation in ARM).
  - `the airspace alert stays silent in the approach modes` (3-71): a restricted area ahead in ARM gives no `Airspace
    Alert`, the same area en route does (the world of `test/flight/AirspaceAlert.test.ts`).
- [ ] **Step 2: Run** `npx vitest run --project flight test/flight/Approach.test.ts` in `kln89`. Expected: PASS with the
  earlier tasks built. A failure that is the core's (the IAF to FAF skip differing from the trainer) is pinned with
  `it.fails('… (#NN)')` and filed as a GitHub issue with both labels `KLN 89` and `KLN 90B`, per the root CLAUDE.md;
  ask the maintainer before filing.
- [ ] **Step 3: Tick cost.** A throwaway benchmark (not committed) times `ModeController.tick()` in ARM at the gate with
  RAIM refused (two predictions), worst of 1000 runs; record the number and the 10x bar in the roadmap's block 19a.
- [ ] **Step 4: Commit** `Flight tests of the KLN 89's approach modes`.

### Task 9: The documents

**Files:**
- Modify: `kln89/CLAUDE.md`, `kln89/docs/architecture.md`, `kln89/docs/roadmap.md`, `kln89/docs/aircraft-interface.md`
  (if Task 4 left anything), `klncore/CLAUDE.md` (if Tasks 2 and 3 left anything)

- [ ] **Step 1: The roadmap.** The table gets rows `19a | Flying approaches: the modes, the messages and the Direct To |
  done, <date>` and `19b | Flying approaches: DME arcs, NAV 4 and OTH 3 | open` in place of 19; block 19 becomes block
  19a (what was built, against the plan, the calls, the trainer check, the tick cost, "Done when") and block 19b (the
  parts of block 19 design section 2 leaves out). "Left for later" under session 19: remove what design section 13 says
  19a takes; the rest moves under "Session 19b". The audit table of block 17 marks the rows of design section 11 built
  (19a); `No` / `Intcpt` stays with 19b. New calls of the build go to "No source: the calls of session 19a".
- [ ] **Step 2: CLAUDE.md and architecture.md** say what the unit now does: the switch, the lamps and FCS LOC ENG, the
  messages, the approach's variation, the Direct To past the MAP, the use page; the `modeController` sentence loses
  "with no GPS APR switch before session 19".
- [ ] **Step 3: Check** `npm run typecheck`, `npm test`, `npm run build` (all units) and the non-ASCII search over the
  new and changed files of `kln89/src` and `kln89/test`. Expected: all green, no new character above U+007F outside a
  `\u` escape.
- [ ] **Step 4: Commit** `The documents of the KLN 89 after session 19a`.
