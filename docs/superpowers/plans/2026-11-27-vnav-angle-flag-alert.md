# Advisory VNAV fixes #501, #514, #517 (and the #516 pin) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A computed angle that ANGLE cannot show is dashed and starts nothing (#501); VNAV holds through a NAV flag
and goes on afterwards (#514); VNV ALERT becomes a one-time message that is skipped only when NAV 4 is on screen at the
moment it falls due (#517); the offset-0 behavior of #516 is pinned as it is.

**Architecture:** All on the branch `vnav-501-514-517`, which already holds the design commit. One commit for the
trainer record, one `references #516` commit with a characterization test, then one `fixes #NN` commit per issue in
the order #501, #514, #517 (#514 builds on the #501 start rule; #517 keeps the #514 null-time rule). `Vnav` stays the
state machine; the alert moves out of the persistent messages into a new calculation tickable `VnavAlert`.

**Tech Stack:** TypeScript (es2017), MSFS Avionics Framework, Vitest unit and render stages.

**Spec:** `docs/superpowers/specs/2026-11-27-vnav-angle-flag-alert-design.md`

## Global Constraints

- Commit messages: `fixes #NN <description>` / `references #516 <description>` / a plain sentence for the record, each
  ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. One commit per issue, with its tests and doc
  changes.
- Before every commit: `npx tsc --noEmit` clean and `npm test` green (all stages).
- Cite sources in comments and test names: Pilot's Guide pages (5-7, 5-8, 5-9, B-4), the KLN 89 trainer check of
  2026-11-27, the issue numbers. Never copy manual text. American English. No counts of growing collections in prose.
- `target: es2017`. DOM changes only in display ticks. Services keep no state: new runtime state goes on
  `NavPageState` in `kln90b/data/VolatileMemory.ts` with an initializer and a line in `VolatileMemory.reset`.
- Display strings (exact): NAV 4 title while flagged `VNV IN--:--` (armed) and `VNV -----ft` (active); Super NAV 5
  VNAV field `V--:--` (armed) and `V-----` (active); dashed ANGLE renders as `ANGLE: -.-°`.
- Do not touch the public contract (H events, LVars, panel.xml keys, SimVars, persisted data).

## Review Focus

1. A NAV flag during an active descent whose end passes while flagged: at the first tick back VNAV ends with the usual
   input reset, it does not stay stuck active. Pinned in Task 3.
2. VNAV to a waypoint further ahead in FPL 0 (not the active one) during a flag: the along-plan branch of
   `getDistanceToTarget` must also give null, not `null - offset + legs`. Pinned in Task 3.
3. A computed angle that is NaN (distance 0 to the target at SEL) must not start VNAV; `Math.round(NaN * 10) !== 0`
   lets it through today. Pinned in Task 2.
4. An alert falling due while the navigation is flagged: no alert, and the arming is not used up, so the alert comes
   when the time returns inside 90 s. Pinned in Task 4.
5. A power cycle with the alert posted: the message goes with `MessageHandler.clear`, and the "done" flag resets with
   `VolatileMemory.reset` (the guard test in `test/render/data/VolatileMemory.test.ts` compares with a fresh instance).
   Pinned in Task 4.

---

### Task 1: Trainer record and the #516 pin

**Files:**
- Modify: `docs/kln89-trainer-record.md` (append at the end, after the last dated block)
- Test: `test/unit/services/Vnav.test.ts` (in `describe('Vnav states')`)

**Interfaces:** none.

- [ ] **Step 1: Append the two dated blocks to `docs/kln89-trainer-record.md`**, in the file's style:

```markdown
**2026-11-27** (agent checks for #516, #514, #517 and #501, VNAV; the KLN 89 trainer; the VM was not started,
stopped or reset)
- VNAV to a waypoint the unit does not sequence, offset 0 (high): in OBS mode after a Direct To, and in Leg mode with
  the last waypoint of FPL 0, VNAV stayed active after the waypoint and the advisory altitude rose again with the
  distance past it (0.3 NM past 700 ft, 5.0 NM past 3700 ft, selected 500); NAV 1 showed FROM and the same value.
  With an offset of +2 NM the advisory kept descending after the waypoint and VNAV ended with the usual reset between
  1.7 and 2.2 NM past it, so a non-zero offset is measured along the track; why offset 0 is not is unknown (#516).
- The trainer's VNAV state follows the position and the stored path: after a jump back before the waypoint an active
  VNAV showed a countdown to the original start point again. VNAV survived a position jump, a Direct To and OBS.
- Navigation flags (#514) cannot be observed: the trainer simulates no satellites (OTH 1 state and OTH 2 dashed, the
  knob does nothing there) and never loses its position.
- The VNAV alert prompt (#517, medium): it appeared only at a recompute, at once, when the countdown was first found
  under about 90 s, also while ALT 2 was up. Without a recompute it never came; one per arming. MSG cleared the prompt
  without showing a message page, so its text could not be read.
- Required vertical speed for steep geometry (#501): no limit by angle (10, 15, 30 and 39 degrees showed their
  values truncated to 100 fpm, and the cursor on the field started VNAV at 30 degrees); above about 9900 fpm the field
  showed dashes, the cursor on it gave +0000 that the knob could not change, and VNAV did not start.
- The maintainer then checked the trainer's VNAV himself and found it broken (it recomputes only when an ALT 2 value is
  turned; resetting its user data did not help). Outcome: #516 kept as not planned, since its behavior is plausible;
  #517 decided on the guides and the maintainer's reading, not on the trainer; #501 fixed (dashes, no start).

**2026-11-27** (agent check for #517 on the third-party AVsoftech KLN 90B trainer, which is unreliable; the VM was not
started, stopped or reset)
- The VNAV alert cannot be observed there: an angle entered on NAV 4 gave VNV ARMED and stayed so through the 90 s
  point and past the start point (level at 19000 ft, 200 kt, 6.1 degrees to an airport 18 NM ahead); the computed angle
  read -0.1 degrees where about 3 was due, and moving the cursor onto it started VNAV at once. No countdown and no VNV
  ALERT appeared. No evidence for #517.
```

- [ ] **Step 2: Commit** `docs/kln89-trainer-record.md` with the message `KLN 89 and AVsoftech trainer checks of the VNAV issues, 2026-11-27`.

- [ ] **Step 3: Write the characterization test** `keeps VNAV active past a waypoint it does not sequence with offset 0, the advisory altitude rising again (KLN 89 trainer 2026-11-27, #516)`:
  `dct({distToActive: 10, ind: 7500, angle: -1.8})` (offset 0), `armVnav()`; assert `Active` and advisory ≈ 3809.5
  (precision 0). Then `nav.distToActive = 0.05; tick()` → `Active`, advisory ≈ 1909.5; then `nav.distToActive = 2`
  (the distance after passing the waypoint) `; tick()` → `Active`, advisory ≈ 2281.9. Comment: the 90B takes only
  offsets before the waypoint; the trainer showed the same rise with offset 0; the maintainer kept it (not planned).

- [ ] **Step 4: Run** `npx vitest run test/unit/services/Vnav.test.ts` → PASS (it characterizes current code).

- [ ] **Step 5: Commit** the test: `references #516 pin: VNAV with offset 0 stays active past a waypoint the unit does not sequence`.

### Task 2: #501 — a computed angle ANGLE cannot show is dashed and starts nothing

**Files:**
- Modify: `kln90b/services/Vnav.ts` (`getAngle` :65-83, `armVnav` :85-95)
- Modify: `docs/architecture.md` (the `Vnav` paragraph, "only on an angle that shows other than 0.0")
- Test: `test/unit/services/Vnav.test.ts` (`describe('Vnav angle')`), `test/render/pages/left/Nav4Vnav.test.ts`

**Interfaces:**
- Produces: `Vnav.getAngle(): Degrees` returns the computed angle unclamped (Task 3 makes it `Degrees | null`).
  `armVnav()` starts only when the angle, rounded to tenths, has an absolute value from 0.1 to 9.9.

- [ ] **Step 1: Replace the two characterization tests** "gives 0 for an angle (a climb) of 10 degrees or more" with:
  - `gives a computed descent of 10 degrees or more as it is and starts nothing (KLN 89 trainer 2026-11-27, #501)`:
    `dct({distToActive: 5, ind: 7500})` → `getAngle()` ≈ -10.444 (precision 2); `armVnav()` → `Inactive`.
  - `gives a computed climb of 10 degrees or more as it is and starts nothing (#501)`:
    `dct({distToActive: 5, ind: 3000, sel: 9000})` → ≈ 11.172; `armVnav()` → `Inactive`.
  - `starts on a computed angle that shows 9.9 (#501)`: `dct({distToActive: 5.28, ind: 7500})` → ≈ -9.901;
    `armVnav()` → `Active`.
  - `starts nothing on a computed angle that rounds to 10.0 (#501, #314)`: `dct({distToActive: 5.24, ind: 7500})` →
    ≈ -9.975; `armVnav()` → `Inactive`.
  - `starts nothing on a computed angle that is not a number (#501)`: `dct({distToActive: 0, ind: 1900})` (0 NM to the
    target at SEL) → `armVnav()` → `Inactive`.

- [ ] **Step 2: Add the render test** in `Nav4Vnav.test.ts`, `describe('NAV 4 VNAV')`:
  `dashes ANGLE for a computed angle of 10 degrees or more and the cursor starts nothing (#501)`: `bootAt(6)` (target 4
  NM ahead, 12.98 deg); `show('L', 'NAV 4')` row 5 is `ANGLE: -.-°`; `cursorToAngle(unit)`; row 0 is `VNV INACTV `.

- [ ] **Step 3: Run** `npx vitest run test/unit/services/Vnav.test.ts test/render/pages/left/Nav4Vnav.test.ts` → the new
  tests FAIL (0 returned / 0.0 shown; the 5.24 NM and NaN cases arm).

- [ ] **Step 4: Implement** in `Vnav.ts`: `getAngle` drops the `Math.abs(angle) >= 10` branch and returns the angle;
  `armVnav` replaces `Math.round(angle * 10) !== 0` with a tenths check (`Math.round(Math.abs(angle) * 10)` from 1 to
  99, which NaN fails). Comment: the field shows dashes for anything else (#314), the 0.0 rule stays (#73), the KLN 89
  had no angle limit and started nothing on its dashed field (trainer 2026-11-27, #501).

- [ ] **Step 5: Update `docs/architecture.md`**: the start condition reads "only on an angle that ANGLE shows as 0.1 to
  9.9 (#73, #501); a computed angle beyond that shows dashes".

- [ ] **Step 6: Run** `npx tsc --noEmit` and `npm test` → clean and PASS.

- [ ] **Step 7: Commit** `fixes #501 NAV 4 dashes a computed angle of 10 degrees or more, and the cursor on it starts no VNAV`.

### Task 3: #514 — VNAV holds while the navigation is flagged

**Files:**
- Modify: `kln90b/services/Vnav.ts` (`tick`, `getAngle`, `getDistanceToTarget`)
- Modify: `kln90b/pages/left/Nav4Page.tsx` (`getTitleString` :108-122)
- Modify: `kln90b/controls/selects/SuperNav5Field1Selector.tsx` (`getVnavString` :55-69)
- Modify: `kln90b/data/PersistentMessages.ts` (`VnavAlertMessage`: no alert with a null time)
- Modify: `docs/architecture.md` (the `Vnav` paragraph: holds while flagged)
- Test: `test/unit/services/Vnav.test.ts`, `test/render/pages/left/Nav4Vnav.test.ts`,
  `test/render/controls/selects/SuperNav5Field1Selector.test.ts`, `test/unit/data/PersistentMessages.test.ts`

**Interfaces:**
- Consumes: the Task 2 start rule in `armVnav`.
- Produces: `Vnav.getAngle(): Degrees | null` (null: no programmed angle and no distance). `Vnav.timeToVnav` and
  `Vnav.advisoryAltitude` are null while flagged with the state kept (`Armed` / `Active`); Task 4 relies on
  "Armed with a null time".

- [ ] **Step 1: Write the failing unit tests** (`describe('Vnav and the NAV flag (#514)')` in `Vnav.test.ts`; the flag
  is `nav.distToActive = null`):
  - `holds an armed VNAV and its inputs while flagged and goes active on the stored path afterwards`:
    `dct({distToActive: 40, ind: 7500, offset: 2, angle: -1.8})`, `armVnav()`; flag, `tick()` → `Armed`,
    `timeToVnav` null, `advisoryAltitude` null, `nav4VnavAngle` -1.8, `nav4VnavWpt` WPT_B, `nav4VnavDist` 2,
    `nav4FromAlt` 0 (a reset would set 1900); `distToActive = 31`, `tick()` → `Active`, advisory ≈ 7437.5.
  - `holds an active VNAV while flagged and goes on along the path`: start at 31 NM as above (Active), flag, `tick()` →
    `Active`, advisory null; `distToActive = 12`, `tick()` → advisory ≈ 3809.5.
  - `ends with the usual reset at the first tick back when the end passed while flagged` (Review Focus 1): Active at
    31 NM, flag, `tick()`, `distToActive = 1.9`, `tick()` → `Inactive`, `nav4FromAlt` 1900, `nav4VnavWpt` null.
  - `holds VNAV to a waypoint further ahead in FPL 0` (Review Focus 2): `vnavFor({fplIdx: 1, active: WPT_B,
    distToActive: 20, ind: 7500, angle: -1.8})`, `nav.nav4VnavWpt = WPT_C`, `armVnav()`; flag, `tick()` → state
    unchanged, `timeToVnav` and `advisoryAltitude` null, `nav4VnavWpt` WPT_C.
  - `gives no computed angle while flagged and starts nothing`: `dct({distToActive: 64.8, ind: 7500})`, flag →
    `getAngle()` null, `armVnav()` → `Inactive`.
  - `shows a programmed angle and arms on an entered angle while flagged`: flag first; `setAngle(-1.8)` → `Armed`,
    `timeToVnav` null, `getAngle()` -1.8.

- [ ] **Step 2: Write the failing render tests.** Flag the navigation with
  `vi.spyOn(unit.props.sensors.in.gps, 'isValid').mockReturnValue(false)` and advance 2000 ms (NavCalculator then
  sets the flag); `mockRestore()` and advance 2000 ms to bring it back.
  - Nav4Vnav: `shows VNV IN--:-- while armed and flagged, and the countdown again afterwards (#514)`: `bootAt(40,
    {angle: -1.8})`, `armVnav()`, NAV 4 on the left; flagged: row 0 `VNV IN--:--`, row 5 `ANGLE:-1.8°`; restored: row 0
    matches `/^VNV IN /` with digits.
  - Nav4Vnav: `shows VNV -----ft while active and flagged (#514)`: `bootAt(31, {angle: -1.8})`, `armVnav()`; flagged:
    row 0 `VNV -----ft`.
  - SuperNav5Field1Selector: `shows V--:-- and V----- while flagged (#514)`: field 1 on VNAV, armed then active cases;
    assert `field1()` starts with `V--:--` / `V-----` (set the VNAV inputs through `unit.props.memory.navPage` and
    `unit.props.vnav`, as Nav4Vnav's `bootAt` does).
  - PersistentMessages: `posts no VNV ALERT while flagged (#514)`: `armed(60)` then `w.timeToVnav = null` →
    `h.tick()` equals `[]`.

- [ ] **Step 3: Run** the four test files → the new tests FAIL (today VNAV goes inactive and resets).

- [ ] **Step 4: Implement** in `Vnav.ts`: `getDistanceToTarget(target): NauticalMiles | null` returns null while
  `distToActive` is null (both branches); `tick` returns right after the waypoint check when that distance is null,
  leaving the state and the inputs (`timeToVnav`/`advisoryAltitude` are already null from the top of `tick`), and
  reuses the distance for the armed and active steps; `getAngle(): Degrees | null` returns null for a computed angle
  without a distance. Comment the hold with #514 and the trainer's stored-path observation.

- [ ] **Step 5: Implement the displays**: `Nav4Page.getTitleString` and `SuperNav5Field1Selector.getVnavString` test
  `timeToVnav === null` / `advisoryAltitude === null` explicitly and return the exact strings of Global Constraints,
  without the `!` assertions. `VnavAlertMessage.isConditionValid` treats a null time like "not armed" (no alert; the
  `null <= 90` trap of #417).

- [ ] **Step 6: Update `docs/architecture.md`**: VNAV holds its state and inputs while the navigation is flagged
  (`distToActive` null: a lost fix or the APR integrity flag), shows dashes for the time and the advisory altitude, and
  goes on along its path when the position returns (#514).

- [ ] **Step 7: Run** `npx tsc --noEmit` and `npm test` → clean and PASS.

- [ ] **Step 8: Commit** `fixes #514 VNAV holds its state and inputs while the navigation is flagged and goes on when the position returns`.

### Task 4: #517 — VNV ALERT as a one-time message, skipped when NAV 4 is on screen as it falls due

**Files:**
- Create: `kln90b/services/VnavAlert.ts`
- Modify: `kln90b/data/VolatileMemory.ts` (new `NavPageState` field and its reset)
- Modify: `kln90b/KLN90BCore.ts` (:420 construct, :446 calculation list after `vnav`, before `this.messageHandler`)
- Modify: `kln90b/data/PersistentMessages.ts` (remove `VnavAlertMessage`, its registration and unused imports)
- Modify: `docs/architecture.md` (boot order list in step 7, the persistent message list, a `VnavAlert` line after
  the `Vnav` paragraph)
- Create: `test/unit/services/VnavAlert.test.ts`
- Modify: `test/unit/data/PersistentMessages.test.ts` (remove `describe('VNV ALERT')`; its cases move to the new file)
- Modify: `test/render/pages/left/Nav4Vnav.test.ts`

**Interfaces:**
- Consumes: `Vnav.state`, `Vnav.timeToVnav` (null while flagged, Task 3).
- Produces: `NavPageState.vnavAlertDone: boolean = false` (reset to false in `VolatileMemory.reset`);
  `export class VnavAlert implements CalcTickable { constructor(vnav: Vnav, navState: NavPageState, pageManager: PageManager, messageHandler: MessageHandler); tick(): void }`.

- [ ] **Step 1: Write the failing unit tests** in `VnavAlert.test.ts`. Stubs: `vnav = {state, timeToVnav}`, `navState =
  {vnavAlertDone: false}`, a page manager whose current page is `Object.create(MainPage.prototype)` with
  `getLeftPage`/`getRightPage` (the `pageOf` pattern of `PersistentMessages.test.ts`), a real `MessageHandler`. After
  each `alert.tick()` call `handler.tick()` and read `handler.getMessages().map(m => m.message.join(' '))`. Each tick
  begins from Inactive unless stated, as VNAV is armed on NAV 4. Tests:
  - `posts VNV ALERT when it falls due 90 s before the start, NAV 4 not on screen (5-8, B-4)` → `['VNV ALERT']`.
  - `posts nothing 91 s before the start (characterization)` → `[]`.
  - `posts nothing when NAV 4 is on the left as it falls due, also after NAV 4 is left (#517)`: due with NAV 4 left →
    `[]`; next tick at 80 s with NAV 2 → `[]`.
  - The same with `Nav4RightPage` on the right.
  - `keeps a posted alert, unread, when NAV 4 is shown and left again (#517)`: posted at 80 s; NAV 4 for a tick, NAV 2
    for a tick → exactly one `VNV ALERT`, `seen` false.
  - `keeps the alert until read after the descent starts and after VNAV ends (design)`: posted; `state = Active` →
    still there; `state = Inactive` → still there; `seen = true` → gone.
  - `posts once per arming, also when the time rises above 90 s and falls again (design)`: posted and read; ticks at
    60, 100, 80 s → one alert in total.
  - `does not post again for a new angle on an armed VNAV (#418)`: posted, read; tick still `Armed` at 70 s → `[]`.
  - `posts again for a new arming after VNAV was inactive`: posted, read; a tick `Inactive`; `Armed` at 60 s → posted.
  - `posts at once when armed already inside the 90 s`: first tick `Armed` at 2 s → posted.
  - `posts nothing while flagged and posts once the time is back inside the 90 s (#514)` (Review Focus 4): `Armed`
    with null time → `[]`, `vnavAlertDone` false; then 60 s → posted.
  - `posts nothing when VNAV goes straight to active`: first tick `Active` → `[]`.

- [ ] **Step 2: Rework the render tests in `Nav4Vnav.test.ts`.** The 80/90/105/150 s tests stay as they are. The
  test "posts no VNV ALERT while NAV 4 is in view (B-4)" becomes `posts no VNV ALERT when NAV 4 is in view as it falls
  due, also after NAV 4 is left (B-4, #517)`: as today, then `show('L', 'NAV 1')`, advance 2000 ms → no `VNV ALERT`.
  Add `keeps VNV ALERT after a visit to NAV 4 (#517)`: `bootAt(33.75, {angle: -1.8})`, `armVnav()`, advance 2000 ms
  (posted, NAV 1 on the left), `show('L', 'NAV 4')`, advance 2000 ms, `show('L', 'NAV 1')`, advance 2000 ms →
  `messages(unit)` contains `VNV ALERT` exactly once.

- [ ] **Step 3: Run** `npx vitest run test/unit/services/VnavAlert.test.ts test/render/pages/left/Nav4Vnav.test.ts` →
  FAIL (no `VnavAlert` module; the alert leaves when NAV 4 is shown).

- [ ] **Step 4: Implement.** Add `vnavAlertDone` to `NavPageState` (comment: one VNV ALERT per arming, #517) and its
  reset. `VnavAlert.tick`: Inactive → clear `vnavAlertDone`; otherwise, if not done and `Armed` with a non-null time
  ≤ 90 s, set done and add `new OneTimeMessage(["VNV ALERT"])` unless NAV 4 is on screen on either side (the
  `MainPage` / `Nav4LeftPage` / `Nav4RightPage` check of today's `VnavAlertMessage`). Class comment: B-4 and 5-8 (about
  90 s, not with NAV 4 in view); the maintainer's reading that only the moment it falls due counts, a posted alert stays
  until read (#517); the KLN 89 trainer's VNAV is broken and gives no evidence. Wire it in `KLN90BCore` and remove
  `VnavAlertMessage` with the `describe('VNV ALERT')` block of `PersistentMessages.test.ts`.

- [ ] **Step 5: Update `docs/architecture.md`** (step 7 boot list, `buildPersistentMessages` list, a `VnavAlert` line).

- [ ] **Step 6: Run** `npx tsc --noEmit` and `npm test` → clean and PASS, including the `VolatileMemory` guard test.

- [ ] **Step 7: Commit** `fixes #517 VNV ALERT is a one-time message, skipped only when NAV 4 is on screen as it falls due`.
