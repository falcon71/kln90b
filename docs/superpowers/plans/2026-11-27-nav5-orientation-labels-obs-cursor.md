# NAV 5 / Super NAV 5 fixes #498, #499, #500 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A failed heading input blanks the HDG-up map and dashes its value instead of falling back to north up (#498);
Super NAV 5 labels the active waypoint outside FPL 0 once, as the star (#499); the hidden OBS course on Super NAV 5 is
no cursor stop (#500).

**Architecture:** Three independent fixes on the branch `nav5-498-499-500`, one `fixes #NN` commit each with its tests
and docs. #498 switches the orientation logic from "a heading arrives" to "a heading input is configured" and treats a
missing heading like a missing track. #499 changes only `SuperNav5Page` drawing. #500 turns `ObsDtkElement.isReadonly`
into a getter that the field 2 selector can veto.

**Tech Stack:** TypeScript, MSFS Avionics Framework (FSComponent), Vitest render stage (happy-dom).

**Spec:** `docs/superpowers/specs/2026-11-27-nav5-orientation-labels-obs-cursor-design.md`

## Global Constraints

- One commit per issue, message `fixes #NN <description>`, ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Keep and add Pilot's Guide references in comments and test names (3-35, 3-37, 3-38, 5-35). Never copy manual text.
- `target: es2017`: getters are fine; no newer runtime features.
- DOM changes only inside display ticks; input handlers only change state.
- The #368 hot-swap characterization tests in `test/render/HeadingInput.test.ts` must stay green unchanged.
- American English in comments, docs and commit messages.

## Review Focus

1. The heading fails while NAV 5 is shown at HDG up (the issue's scenario): the field turns to `---°` and the map
   blanks without reselecting the page. Pinned in Task 1.
2. The heading returns after a failure: the map draws heading up again. Pinned in Task 1 (guards an inverted null check).
3. From field 2 on DTK the cursor still reaches the OBS course (visibility-based readonly would break this). Pinned in
   Task 3.
4. The active waypoint is in FPL 0 yet its active index is -1 (double label through `drawFlightplanLabels`). Not
   reachable through the UI as far as known; guarded by the ICAO check in Task 2, no test.
5. NAV 3's OBS course now turns editable or read-only at once instead of a display tick later. The existing
   `ObsDtkElement.test.ts` and NAV 3 tests must stay green.

---

### Task 1: #498 a failed heading keeps HDG up, blanks the map and dashes the value

**Files:**
- Modify: `kln90b/settings/KLN90BUserSettings.ts:25-31` (doc comment of `effectiveMapOrientation` only)
- Modify: `kln90b/pages/left/Nav5Page.tsx:72-91, :227`
- Modify: `kln90b/pages/left/SuperNav5Page.tsx:163-182, :416`
- Modify: `kln90b/controls/selects/MapOrientationSelector.tsx`
- Modify: `kln90b/controls/SuperNav5Right.tsx:31, :58`
- Modify: `docs/failures.md:905`
- Test: `test/render/failures/FailedInputs.test.ts:111-131` and `:264-287`

**Interfaces:**
- Consumes: `PageProps.planeSettings.input.headingInput: boolean` (configured input, kept current from
  `L:KLN90B_HeadingInput` by `SimVarSync`); `sensors.in.headingGyro: Degrees | null` (null while the input fails).
- Produces: nothing new for later tasks.

- [ ] **Step 1: Rewrite the NAV 5 failure test**

Replace `'a failed RS-232 heading draws the map north up'` with
`'a failed RS-232 heading at HDG up blanks the NAV 5 map and dashes the orientation while the page is shown (3-35, #498)'`.
Same boot (`'Input.HeadingInput': true, 'Input.HeadingInterface': 'RS232'`, `nav5MapOrientation: 3`), heading 90,
**select NAV 5 before the failure**, advance 2000 ms, then assert the precondition `map.drawn` contains `'icon # AC'`.
Then `failures.fail('rs232In')`, `map.reset()`, advance 2000 ms, and assert:

```ts
expect(unit.props.sensors.in.headingGyro).toBeNull();
expect(map.drawn).toEqual([]);                               // like TK up without a track
expect(Screen.read().rows('L')[5].slice(0, 4)).toBe('---°');
expect(storedSetting(unit, 'nav5MapOrientation')).toBe(3);
```

Add `'the NAV 5 map is heading up again once the failed heading is repaired (#498)'`: same setup through the failure,
then `failures.repair('rs232In')` (use whatever repair call `FailedInputs.test.ts` already uses), advance 2000 ms,
expect `map.drawn` to contain `'icon # AC'` and row 5 to start with `'090°'`.

Add `'offers HDG up with a failed heading input (3-35, #498)'`: failed input, NAV 5 selected, move the left cursor
onto the orientation field (as `MapOrientationSelector.test.ts` does); the focused field text is `'HDG^'`.

- [ ] **Step 2: Rewrite the Super NAV 5 failure test**

Rename the `describe` at :268 to `'a failed RS-232 heading (#458, #498)'` and update its comment: the map orientation
keys on the configured input, other consumers on `isHeadingAvailable`. Replace the Super NAV 5 test with
`'Super NAV 5 at HDG up draws no map and dashes the orientation value with a failed heading (3-35, #498)'`: same boot
and failure, `map.reset()` after `showSuperNav5`, advance 2000 ms, right cursor on, and assert `map.drawn` equals `[]`,
`SuperNav5.read().right![3]` contains `'---'` and ends with the HDG-up glyph pair `'Ú^'`, and the stored setting is 3.

- [ ] **Step 3: Run them to verify they fail**

Run: `npx vitest run test/render/failures/FailedInputs.test.ts`
Expected: the new tests FAIL (map draws north up with `'icon $ AC'`, field shows `N^`); the repair test may pass.

- [ ] **Step 4: Implement**

- Every `effectiveMapOrientation(…, sensors.in.isHeadingAvailable())` call in the four files gets
  `planeSettings.input.headingInput` instead. `MapOrientationSelector.build` already receives `options`; keep a
  reference to it for `tick`. `SuperNav5Right` passes the same flag to `getOrientationValueset`; so does
  `MapOrientationSelector.getValueset`.
- In the `HDG_UP` case of `Nav5Page.redraw` and `SuperNav5Page.redraw`: when `headingGyro` is null, clear the canvas and
  return, exactly like the `TK_UP` case; drop the `!`.
- Doc comment of `effectiveMapOrientation`: the flag is the configured input; a configured input that fails keeps HDG
  up (#498), only a hot swap off falls back to north up (#368).
- `docs/failures.md:905`: with an RS-232 heading, the heading is missing; a HDG-up map is not drawn and its value is
  dashed, as TK up without a track (#498); the other heading consumers behave as without a heading input.

- [ ] **Step 5: Run the tests**

Run: `npx vitest run test/render/failures/FailedInputs.test.ts test/render/HeadingInput.test.ts test/render/pages/left/Nav5Page.test.ts test/render/pages/left/SuperNav5Page.test.ts test/render/controls test/unit/settings`
Expected: all PASS, the #368 characterization tests unchanged.

- [ ] **Step 6: Commit**

`fixes #498 a failed heading input keeps HDG up on NAV 5 and Super NAV 5, blanks the map and dashes the orientation`

---

### Task 2: #499 Super NAV 5 labels the active waypoint outside FPL 0, once, as the star

**Files:**
- Modify: `kln90b/pages/left/SuperNav5Page.tsx` (`redraw` around :187-209, `drawNearestList`, `drawAirports`,
  `drawObs`, `drawDirectTo`)
- Test: `test/render/pages/left/SuperNav5Page.test.ts` (new `describe('Super NAV 5 active waypoint outside FPL 0 (3-37, #499)')`)

**Interfaces:**
- Consumes: `ActiveWaypoint.getActiveWpt()`, `getActiveFplIdx()`, `isDctNavigation()`; `ICAO.valueEquals`.
- Produces: nothing for later tasks.

- [ ] **Step 1: Write the failing tests**

Use `superNav5OnRoute({storage: ALL_LAYERS})`, then `unit.panel.directTo(<ident>, {waitMs: 2000})`, then
`showSuperNav5(unit)` and advance 1000 ms. For each target the only drawing of it is the star with one label:

```ts
const of = (id: string) => map.drawn.filter(d => d.endsWith(` ${id}`));
expect(of('KAAB')).toEqual(['icon % KAAB', 'label KAAB KAAB']);
```

- `'labels a Direct To airport outside FPL 0 once, as the star (3-37, #499)'`: target `KAAB`.
- `'labels a Direct To VOR outside FPL 0 once, as the star (3-37, #499)'`: target `LOW`, expect
  `['icon % LOW', 'label LOW LOW']`.
- `'labels the OBS waypoint outside FPL 0 once, as the star (3-37, #499)'`: D-> `LOW`, then `unit.panel.obsMode()`,
  same expectation as above.
- `'keeps the nearest airport symbol and label of a waypoint that is not active (3-37)'`: no D->; `of('KAAB')` equals
  `['icon & KAAB', 'label KAAB KAAB']` (the skip must not hit other waypoints).

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run test/render/pages/left/SuperNav5Page.test.ts`
Expected: the three #499 tests FAIL (the nearest symbol and label plus the star, no star label); the fourth passes.

- [ ] **Step 3: Implement**

- In `redraw`, before the nearest lists, compute the star waypoint once: the active waypoint when its active FPL index
  is -1 and either OBS mode is active with an active waypoint or `isDctNavigation()`; null otherwise.
- `drawNearestList` and `drawAirports` take it and skip an entry equal to it by ICAO, next to the existing FPL 0 skip.
  Update the #233 comment to say the star is the other single drawing.
- `drawObs` and `drawDirectTo` draw `ctx.drawLabel(actWpt, actWpt.icaoStruct.ident)` after the star, only when no FPL 0
  leg equals `actWpt` by ICAO (they then need `legs`). Comment: 3-37, 3-38, #499.

- [ ] **Step 4: Run the tests**

Run: `npx vitest run test/render/pages/left/SuperNav5Page.test.ts`
Expected: all PASS, the existing label-order tests unchanged.

- [ ] **Step 5: Commit**

`fixes #499 Super NAV 5 labels the Direct To and OBS waypoint outside FPL 0, drawn once as the star`

---

### Task 3: #500 the hidden OBS course is no cursor stop on Super NAV 5

**Files:**
- Modify: `kln90b/controls/selects/ObsDtkElement.tsx` (field `isReadonly`, constructor, `tick` :90)
- Modify: `kln90b/controls/selects/SuperNav5Field2Selector.tsx:26`
- Test: `test/render/controls/SuperNav5Left.test.ts` (new `describe('Super NAV 5 OBS course and field 2 (5-35, #500)')`)

**Interfaces:**
- Consumes: `SelectField.value: number` (changes at once on the inner knob); `SuperNav5Field2.DTK`.
- Produces: `ObsDtkElement` constructor gains a last optional parameter `shownInPlace: () => boolean = () => true`;
  `get isReadonly(): boolean` returns `!this.canObsBeEntered() || !this.shownInPlace()`.

- [ ] **Step 1: Write the failing tests**

Start from `enrouteObs()` (NO_OBS, the course can be entered). Move the left cursor to field 2 the way the test
`'visits the map scale and the three configurable lines with the left cursor (3-36)'` in `SuperNav5Page.test.ts` does.

- `it.each([['BRG', 1], ['RAD', 2]])('skips the hidden OBS course with field 2 on %s (5-35, #500)')`: inner left knob
  right `steps` times, outer left knob one step right, then record `unit.props.modeController.getDtkOrObsMagnetic()`,
  turn the inner left knob one step right, and assert the course is unchanged (`toBe` the recorded value) and
  `SuperNav5.read().left[5]` does not start with `'Ù'`.
- `'reaches the OBS course from field 2 on DTK (5-35, #500)'`: field 2 stays DTK; outer one step right, inner one step
  right; the course is the recorded value + 1 (mod 360) and the mode row shows it.

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run test/render/controls/SuperNav5Left.test.ts`
Expected: the BRG and RAD cases FAIL (the course changes by one); the DTK case passes.

- [ ] **Step 3: Implement**

- Replace the `isReadonly` field with the getter above; delete the assignment in `tick`. `"isReadonly" in el` still
  finds the getter on the prototype, and `CursorController.getFields` reads it each time.
- `SuperNav5Field2Selector` passes `() => this.value === SuperNav5Field2.DTK`. Key on the value, not on `isVisible`
  (the course is also hidden while field 2 is focused). Comment: 5-35, #500.

- [ ] **Step 4: Run the tests**

Run: `npx vitest run test/render/controls test/render/pages/left`
Expected: all PASS, including `ObsDtkElement.test.ts` and the NAV 3 tests.

- [ ] **Step 5: Commit**

`fixes #500 the Super NAV 5 cursor skips the OBS course while field 2 shows BRG or RAD`

---

### Task 4: Whole-branch verification

- [ ] **Step 1:** `npx tsc --noEmit` — no errors.
- [ ] **Step 2:** `npm test` — all stages PASS.
- [ ] **Step 3:** `npm run build` — succeeds with only the known circular-dependency and Sass warnings.
- [ ] **Step 4:** `git status` clean; `git log master..` shows the design commit, this plan and the three `fixes` commits.
