# Session 8b of the KLN 89: the messages, NAV 2, NAV 3, OTH 4 and the power cycle. Implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** the KLN 89 shows its messages (the `M` prompt, the message page, `GPS Course is`, the remark and deleted
waypoint messages), NAV 2 with its Save page, NAV 3, OTH 4's arrow and refusal, keeps a Direct To over a short
power-off, and starts on the page of the last active waypoint, with the Power-On page covering a boot that now waits
for the last active waypoint.

**Architecture:** the KLN 90B's message model (`Message`, `OneTimeMessage`, `MessageHandler`), its 5-minute rule of a
power-off, `startPageWaypoint` and its restore of the last active waypoint move to `klncore`, each after a cut in
`kln90b` and as a commit of its own. The KLN 89 then builds its message page, its texts, its course message tickable,
its flight timer and its pages over them, and restructures its boot so that the power supply exists before the awaited
work and the Power-On page covers it.

**Tech Stack:** TypeScript (ES2017 target), `@microsoft/msfs-sdk` FSComponent, Vitest (unit, render, flight).

**Spec:** [docs/superpowers/specs/2026-12-07-session-8b-messages-design.md](../specs/2026-12-07-session-8b-messages-design.md).
Read it first; § below are its sections, and its §3 has every cell the pages need. Read the three CLAUDE.md files
(root, `kln89/`, `klncore/`) and `kln89/docs/architecture.md` before Task 1. The trainer reports of 2026-12-06 behind
§3 are in `docs/kln89-trainer-data/2026-12-06/report-session-8b*.md` (untracked until Task 17 commits them).

## Global Constraints

- The branch is `kln89-session8b-messages`; nothing is pushed, nothing merged without the maintainer.
- **Every cut and every move is a commit of its own** and changes no KLN 90B behavior: after it `npm test -w kln90b`,
  `npm test -w klncore`, `npm run typecheck` and `npm run build -w kln90b` (no import cycle, #557) pass, with KLN 90B
  tests changed only in import paths.
- **The core imports from no unit**; in the core every page number names its guide (`KLN 90B 3-29`, `KLN 89 3-17`).
- ES2017 only in shipped sources; the type check of `tsconfig.src.json` catches newer built-ins.
- KLN 89 storage keys start with `KLN89B.`; nothing new is saved in this session.
- DOM changes only in display ticks (the Power-On page's own timer stays the one exception); flashing changes classes,
  never text; nothing covers; one character per cell; special glyphs as `\u` escapes, checked afterwards with a Node
  search for characters above U+007F in `src/` and `test/`.
- KLN 89 texts exactly: `*`, `GPS Course is nnn°` (the course as NAV 1's DTK formats it, `formatBearing3` and
  `DEGREE`), `All Wpt Remarks Used` / `Delete on OTH 5 Page`, `WPT xxxxx Deleted` (the ident trimmed), `Data base Error:Publ` / `Data Not Usable` /
  `Service Required`, `Pass` / `Fail`, `No Message`,
  `>PRESENT POSN`, `Ref:`, `Fr`, `Save WPT at`, `WPT Id:`, `Overwrite:`, `?`, `SAV`, `Time`, `Depart`, `ETA`,
  `Flight`, scratchpads `Active` / `Wpt` and `Remrks` / `Full` (existing), `USR DB` / `Full` (existing).
- Every displayed value with a unit through `props.unitFormat` (SET 8); times through `props.clock` and
  `props.timezones`.
- Commit messages are plain sentences ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- After a core change run the tests of all three projects.
- A test of a rounding, a threshold or a sign uses an input on which the wrong version differs (roadmap, session 8a's
  lesson); a behavior with an asynchronous answer gets a test where another input comes before the answer (session 4).

## Review Focus

1. **A power-on by the knob before the boot is done** (the pilot turns the knob while the sim loads): the Power-On page
   runs its time and then holds until the boot is done, then the Self Test page; no frame, no error (Task 6).
2. **MSG while the message page lists more than fits, and a message added while it shows:** the second page shows the
   rest; a message posted while the page is open does not change the open page and is read only when shown (Task 8).
3. **Save page with the fix lost after it was pushed, or the store filling meanwhile:** the frozen position is saved;
   a full store refuses with `USR DB` / `Full` and the page stays (Task 14).
4. **NAV 2 with the nearest VOR search failing or answering after the page was left:** no error page for a late
   answer to a page that is gone, the reference blank and dashes while none is known (Task 13).
5. **The course message across a power-off:** an armed course message is disarmed by the power-on, and a Direct To
   kept over a short power-off raises no second message (Task 9).

---

## Part 1: cuts and moves (kln90b, klncore)

No behavior changes: the proof is the existing suites staying green and the type checks. Each task is one commit unless
it says two.

### Task 1: Cut the KLN 90B's own message classes out of `MessageHandler.ts`

**Files:**
- Create: `kln90b/src/data/StatusMessages.ts` (`ScratchpadMessage`, `AirspaceAlertMessage`, `InsideAirspaceMessage`,
  moved verbatim with their comments)
- Modify: `kln90b/src/data/MessageHandler.ts` (keeps `Message`, `OneTimeMessage`, `MessageHandler`; drops the imports
  of `Sensors`, `AirspaceAreas`, `VolatileMemory`), and every importer of the three classes (grep `ScratchpadMessage`,
  `AirspaceAlertMessage`, `InsideAirspaceMessage` in `kln90b/src` and `kln90b/test`)

- [ ] **Step 1:** move the three classes; fix the imports.
- [ ] **Step 2:** run `npm run typecheck -w kln90b`, `npm test -w kln90b`, `npm run build -w kln90b`: all pass.
- [ ] **Step 3:** commit `The KLN 90B's status line and airspace messages leave MessageHandler.ts`.

### Task 2: Move `MessageHandler.ts` to the core

**Files:**
- Move: `kln90b/src/data/MessageHandler.ts` → `klncore/src/data/MessageHandler.ts` (`git mv`, then edit imports only)
- Modify: every kln90b importer to `@klncore/data/MessageHandler`
- Test (new, own commit): `klncore/test/unit/MessageHandler.test.ts`

**Interfaces:**
- Produces: `Message {seen: boolean; readonly message: string[]; isConditionValid(): boolean; onPowerOff?(): void}`,
  `OneTimeMessage(message: string[])`, `MessageHandler implements CalcTickable` with `persistentMessages: Message[]`,
  `hasMessages()`, `getMessages(): Message[]`, `hasUnreadMessages()`, `addMessage(m)`, `removeMessage(m)`, `clear()`,
  `tick()`; all as they are in the KLN 90B.

- [ ] **Step 1:** `git mv` the file, fix the imports; comments that cite a page number name the KLN 90B's guide.
- [ ] **Step 2:** typecheck, the tests of all three projects and the KLN 90B build pass; commit
  `MessageHandler moves to the core`.
- [ ] **Step 3: Write the core test** `MessageHandler.test.ts`: a one-time message is listed and unread after
  `addMessage`; `seen = true` keeps it until the next `tick()`, which drops it; `hasUnreadMessages` false then and
  `hasMessages` false; a persistent message whose condition holds is listed at `tick()` once (not twice on a second
  tick), and a read one whose condition lapses gets `seen = false`; `clear()` empties the list, calls `onPowerOff` of
  every persistent message and keeps their `seen` (#351); `removeMessage` takes one message out at once. Run it
  (`npm test -w klncore`): PASS (it pins existing code; mutate `tick`'s filter to `true` once to see it fail, restore).
- [ ] **Step 4:** commit `A core test of the message handler`.

### Task 3: Move the 5-minute rule of a power-off to the core

**Files:**
- Modify: `klncore/src/PowerEvent.ts` (add the constant and the function)
- Modify: `kln90b/src/data/VolatileMemory.ts:314,507` (use them; drop the local `RESET_TIME`)
- Test: `klncore/test/unit/PowerEvent.test.ts` (new)

**Interfaces:**
- Produces: `export const RESET_TIME = 5 * 60 * 1000` (KLN 90B 6-5; KLN 89 4-47, 5-7, 5-32) and
  `export function isLongInterruption(evt: PowerEventData): boolean` (`evt.timeSincePowerChange > RESET_TIME ||
  evt.memoryLost === true`).

- [ ] **Step 1:** test: `isLongInterruption` false at 300000 ms, true at 300001 ms, true at 1 ms with `memoryLost`.
- [ ] **Step 2:** run it: FAIL (not defined). Implement; the KLN 90B calls it. Run all three projects' tests: PASS.
- [ ] **Step 3:** commit `The 5-minute rule of a power-off moves to the core`.

### Task 4: Move `startPageWaypoint` to the core's `NavState`

**Files:**
- Modify: `klncore/src/data/NavState.ts` (the field, set from the constructor's `lastActiveWaypoint`), 
  `kln90b/src/data/VolatileMemory.ts:136,170` (drop the field and the constructor's assignment; line 497 stays)

**Interfaces:**
- Produces: `NavState.startPageWaypoint: Facility | null`, initially the constructor's `lastActiveWaypoint`; each unit
  sets it at a power-on before a leg can activate (#422).

- [ ] **Step 1:** move the field with its comment (naming both guides: KLN 90B 3-8, KLN 89 3-7); typecheck, all tests,
  KLN 90B build: PASS. Commit `startPageWaypoint moves to the core's NavState`.

### Task 5: Move the restore of the last active waypoint to the core

**Files:**
- Create: `klncore/src/data/flightplan/LastActiveWaypoint.ts`
- Modify: `kln90b/src/KLN90BCore.ts:396-418` (calls it; keeps its conditions in the callback)
- Test: `klncore/test/unit/LastActiveWaypoint.test.ts`

**Interfaces:**
- Produces: `export async function restoreLastActiveWaypoint(settings: UserSettingManager<CoreUserSettingsTypes>,
  loader: KLNFacilityLoader, onMissing: (icao: IcaoValue) => void): Promise<Facility | null>`: `null` for an empty
  setting; V1 (12 characters) or V2 parsed as now; a failed load logs as now, calls `onMissing(icao)` and returns
  `null`; a string that does not parse returns `null` without `onMissing`. The KLN 90B's callback checks the memory loss
  count (#461) and `isCodedTerminalIntersection` (#542) and posts `WAYPOINT x DELETED`.

- [ ] **Step 1:** extract the block into the function, in the KLN 90B first if that keeps the diff a pure move; then
  move it (one or two commits, the builder's call). All tests and the build pass. Commit
  `The restore of the last active waypoint moves to the core`.
- [ ] **Step 2: Core test** over `MemoryFacilityClient` and a settings fake: an empty setting gives `null` and no
  callback; a V2 string of a stored VOR gives the VOR; a V1 string of the same VOR gives it too; a V2 string of a
  missing VOR calls `onMissing` once with its `IcaoValue` (ident checked) and gives `null`. Commit with Task 2's test
  commit if it is still open, else `A core test of the restore of the last active waypoint`.

---

## Part 2: the KLN 89

Each task is TDD in the unit's style: the test first, run it red, implement, run it green, commit.

### Task 6: The boot waits, and the Power-On page covers it

**Files:**
- Modify: `kln89/src/KLN89BCore.ts` (`asyncInit` order, `onPowerOn`), `kln89/src/pages/PageManager.ts`,
  `kln89/src/pages/PowerOnPage.tsx`, `kln89/src/pages/StartupTiming.ts` (if a helper is needed),
  `kln89/src/pages/Page.tsx` (`PageProps.messageHandler`)
- Test: `kln89/test/render/PowerOn.test.ts`, `kln89/test/render/Boot.test.ts` (new, or in an existing boot test file)

**Interfaces:**
- Consumes: `restoreLastActiveWaypoint` (Task 5), `MessageHandler`, `OneTimeMessage` (Task 2).
- Produces:
  - `PageProps.messageHandler: MessageHandler`; the handler is ticked in the calculation tick after `NavCalculator`
    and cleared in `onPowerOff`.
  - `PowerOnPageProps = {bus: EventBus, onDone: () => void, forced?: boolean}` (no longer the full `PageProps`):
    `forced` starts at the Power-On text (`POWER_ON_ROWS`, row 1 flashing) and never calls `onDone` by itself.
  - `PageManager.startPowerOn(props: PageProps | null, ...)` / `startMainPage` as the builder shapes them, so that:
    a power-on before the boot is done shows the Power-On page (forced with the engine running, the full start-up by
    the knob) and the boot's end continues it (`PageManager.bootDone(props: PageProps)` or equivalent): forced → the
    frame at its first page; by the knob → the Self Test page once the Power-On page's time has run out, at once if it
    already has.
- Order in `asyncInit`: settings, panel.xml, inputs, the receiver, **the power supply** (its `onPowerOn` before the
  boot is done only records the event and shows the Power-On page), the display ticks (`TickController` with the page
  manager and no calculations; `addCalculations` later), `hEventPublisher.startPublish()`, the forced power-on with the
  engine running, then the facility loader, the user waypoints' restore, **`await restoreLastActiveWaypoint`** with
  `onMissing` posting `new OneTimeMessage([\`WPT ${icao.ident} Deleted\`])`, then `NavState(..., lastActive)`, the
  memory and the rest as now, `addCalculations`, and the boot's end: a recorded power-on runs what `onPowerOn` runs now
  (`memory.reset(evt)`, the searches, the scan lists) and continues the start-up. The receiver's forced acquisition
  stays after the forced power-on.

- [ ] **Step 1: Failing tests:**
  - `engine running: the Power-On page shows until the last active waypoint has answered`: boot with
    `engineRunning: true`, a `GatedFacilityClient` (closed) and a stored V2 `activeWaypoint` of a test VOR; after a
    display tick the screen's rows are `POWER_ON_ROWS` (row 1 may be in its dark phase: compare on a lit tick), no
    frame; `release` the VOR's call; after a tick the frame shows (status column, page id).
  - `by the knob before the boot is done: the Power-On page holds after its time, then Self Test`: boot off, gated;
    `panel.power()`; `advance(START_UP_MS + 5000)`: still `POWER_ON_ROWS`; release; tick: the Self Test page.
  - `a missing last active waypoint posts WPT xxxxx Deleted`: stored V2 of an ident the database lacks; after the boot
    `props.messageHandler.getMessages()` has one message `['WPT ZZZ Deleted']` (with the test's ident).
  - `a boot that hangs fails the self test` (§7.6): engine running, gated, never released; `advance(HANG_TIME_MS)`:
    an error on the error page (`unit.errors` has one whose message starts `Start-up self-test failed`), the Self Test
    page with `Fail` in place of `Pass` (cells 13 to 16 of row 3), and the message
    `['Data base Error:Publ', 'Data Not Usable', 'Service Required']` listed; then ENT through the start-up pages
    reaches the frame at NAV 1 with nothing active; releasing the call afterwards changes nothing. The same by the knob:
    the Self Test page shows `Fail`.
  - Run them: FAIL.
- [ ] **Step 2:** implement. The hang is a race of the awaited restore with `HANG_TIME_MS` (`klncore/src/services/PendingCalls.ts`);
  the Self Test page takes whether the test failed from the volatile memory or a flag the boot sets (the builder's
  call). Update `test/harness/boot.ts`/`pages.ts` where they assume the frame right after the boot
  (`poweredUnit` waits until the boot is done; nothing gated there by default).
- [ ] **Step 3:** run `npm test -w kln89`: PASS, all old start-up tests included. Commit
  `The KLN 89's boot waits for the last active waypoint under the Power-On page`.

### Task 7: The short power-off and the first page

**Files:**
- Modify: `kln89/src/data/VolatileMemory.ts` (`reset`), `kln89/src/pages/PageManager.ts` (`startMainPage`'s first page),
  `kln89/test/harness/pages.ts` (`powerCycleToFrame`'s doc and an option for the time off)
- Test: `kln89/test/render/PowerCycle.test.ts` (new), `kln89/test/render/Storage.test.ts`

**Interfaces:**
- Consumes: `isLongInterruption` (Task 3), `NavState.startPageWaypoint` (Task 4).
- Produces: `VolatileMemory.reset(evt)` sets `nav.startPageWaypoint = nav.activeWaypoint.lastactiveWaypoint` first,
  then drops the Direct To only when `isLongInterruption(evt)`; `PageManager.startMainPage` shows APT 5 of
  `startPageWaypoint` when its facility type is an airport (the APT type's state in `memory.aptPage` set to it, not
  nearest), else NAV 1. `powerCycleToFrame(unit, offMs = 0)` advances `offMs` between off and on.

- [ ] **Step 1: Failing tests** (each with a Direct To made through the page, D-> ident ENT ENT, from the harness's
  `navigation.ts` or the panel):
  - `a power-off of 4 min keeps the Direct To`; `a power-off of 6 min drops it` (NAV 1 line 1 blank, status `--.-nm`).
  - `the first page after a power cycle is APT 5 of an airport target` (page id `APT 5`, the airport's ident);
    `NAV 1 after a VOR target`; `NAV 1 with nothing ever active`.
  - `engine running with a stored airport starts on its APT 5` (boot with storage only).
  - Storage: the boot reads `KLN89B.<model>.profile_1.activeWaypoint` and not the KLN 90B key of the same model (a
    KLN 90B value present and the KLN 89's empty: NAV 1, nothing restored).
  - Run: FAIL.
- [ ] **Step 2:** implement; Step 3: `npm test -w kln89` PASS; commit
  `The KLN 89 keeps a Direct To over a short power-off and starts on the last active waypoint's page`.

### Task 8: The prompt, the message page and MSG

**Files:**
- Create: `kln89/src/pages/MessagePage.tsx`
- Modify: `kln89/src/controls/StatusColumn.tsx` (drop `MessagePromptEvents`; pull the prompt),
  `kln89/src/pages/MainPage.tsx` (MSG, the message page's keys, the page bar), `kln89/src/pages/FullScreenPage.tsx`
  (`keepsPageBar()`), `kln89/src/pages/FourLinePage.tsx` (the doc of `closesForNearestMenu`, which now serves MSG too),
  `kln89/src/pages/NearestMenuPage.tsx` (closes for MSG)
- Test: `kln89/test/unit/MessagePage.test.ts` (packing), `kln89/test/render/MessagePage.test.ts`,
  `kln89/test/render/StatusColumn.test.ts`

**Interfaces:**
- Consumes: `PageProps.messageHandler`.
- Produces:
  - `export type MessagePrompt = 'off' | 'flashing' | 'steady'` and `export function messagePrompt(handler:
    MessageHandler): MessagePrompt` in `StatusColumn.tsx`; the column calls it in each tick.
  - `export function packMessages(messages: readonly Message[]): Message[][]` in `MessagePage.tsx`: newest first (the
    handler lists oldest first), whole messages, at most four rows a page (a message's rows = its lines).
  - `export function messageRows(page: readonly Message[]): string[]`: four rows of 23 cells, `*` in cell 0 and the
    first line from cell 1, further lines from cell 1, blank rows after.
  - `class MessagePage extends FullScreenPage`: takes a snapshot at construction; `showNext(): boolean` (false after the
    last page); marks the messages of a page `seen` when that page is first shown (display tick); `keepsPageBar()`
    true while it lists messages; with none, `No Message` in row 1 from cell 5.
  - `MainPage.messagePressed(page: FourLinePage)`: over the frame it drops a pushed page whose `closesForNearestMenu()`
    is true (and the NRST menu), turns off a cursor that is on beneath as NRST does, and pushes the message page on
    the overlay stack. On the message page (`onOverlayEvent` sees a `MessagePage` on top): MSG → `showNext()` or pop;
    outer/inner knob (pushed or pulled) → pop, then the event to the frame; CRSR → pop, then CRSR on the page beneath
    if it has fields; D-> → pop, then `directToPressed`; NRST → pop, then `nearestPressed`; CLR, ENT → nothing. The
    start-up overlays keep their rules (MSG does nothing).

- [ ] **Step 1: Failing unit tests:** `packMessages`, newest first and whole: given oldest-first `[a(1), b(4), c(1)]`
  the pages are `[[c], [b], [a]]` (c alone because b does not fit beside it) and `[a(1), c(1)]` gives `[[c, a]]`;
  `messageRows([GPS Course is 174°])` row 0 is `'*GPS Course is 174°     '` (23 cells), rows 1 to 3 blank.
- [ ] **Step 2: Failing render tests:** the prompt off with no message, flashing with an unread one (dark on the dark
  tick), steady with a read lasting one (a test `Message` whose condition holds), and the `M` over the Ent prompt on
  the Direct To page with a default; MSG with no message shows `No Message` (row 1, cells 5 to 14), no page bar, no
  status column, and the second MSG returns to the page with its cursor state; MSG with one message shows it, the page
  bar of the page beneath stays (its left edge unchanged), the second MSG returns and the prompt is off; two pages:
  leaving after page 1 keeps the prompt flashing (T29); each key of §7.3 (the outer knob changes the page type
  beneath, CRSR returns with the cursor on, CLR and ENT change nothing, D-> shows the Direct To page over the page
  beneath, NRST the menu); MSG over the Direct To page and over the NRST menu: the second MSG returns to the page
  beneath them; MSG over the approval of a waypoint (`WaypointConfirmPage`): the second MSG returns to the approval;
  MSG during the Self Test page does nothing. Run: FAIL.
- [ ] **Step 3:** implement; remove `MessagePromptEvents` and its publisher in tests (`publishMessagePrompt` in
  `StatusColumn.test.ts` becomes messages in the handler). Step 4: `npm test -w kln89` PASS. Commit
  `The KLN 89's message page and the message prompt from the handler`.

### Task 9: `GPS Course is`

**Files:**
- Create: `kln89/src/data/CourseMessage.ts`
- Modify: `kln89/src/KLN89BCore.ts` (a calculation tickable after `NavCalculator`, before the handler's tick; its
  `onPowerOn` disarm from `onPowerOn`)
- Test: `kln89/test/unit/CourseMessage.test.ts`, `kln89/test/render/CourseMessage.test.ts`

**Interfaces:**
- Consumes: `MessageHandler`, `OneTimeMessage`, `ModeController.getDtkOrObsMagnetic(): number | null`,
  `ActiveWaypoint.getActiveWpt()`, `ActiveWaypoint.isDctNavigation()`, the bus event `activeWaypointChanged`
  (`ActiveWaypointChangedEvents`).
- Produces: `export function courseChanged(former: number | null, next: number): boolean` (true for `former === null`
  or a smallest angular difference above 5°); `export class CourseMessage implements CalcTickable` with
  `constructor(bus: EventBus, nav: NavState, modeController: ModeController, handler: MessageHandler)`, `tick()`,
  `onPowerOn()` (disarms, forgets the last track). The posted message is a `OneTimeMessage([\`GPS Course is
  ${formatBearing3(Math.round(dtk))}${DEGREE}\`])` (round as NAV 1's line 3 does); before posting it removes an unread
  former course message it posted.

- [ ] **Step 1: Failing unit tests** for `courseChanged`: `(null, 10)` true; `(100, 105)` false; `(100, 106)` true;
  `(100, 94)` true; `(358, 3)` false; `(357, 3)` true; `(3, 357)` true.
- [ ] **Step 2: Failing render tests:** a typed Direct To with nothing active posts `*GPS Course is ...` (the DTK NAV 1
  shows) within one calculation tick and the `M` flashes; a recenter at once (0°) posts nothing; after the aircraft is
  moved sideways so that the recentered DTK changes by 4° nothing, by 10° the message (`moveAircraft` of the harness);
  two Direct Tos before MSG list one message with the newer course; a cancel posts nothing; a Direct To without a fix
  posts nothing until the fix returns, then the message (use `poweredUnitWithoutFix` and let the receiver acquire, or
  the harness's means of giving the fix back); a short power-off with a Direct To kept posts nothing new. Run: FAIL.
- [ ] **Step 3:** implement; PASS; commit `The KLN 89's course message after a Direct To`.

### Task 10: `All Wpt Remarks Used`

**Files:** Modify `kln89/src/pages/RemarkRows.ts` (`storeLine`); Test `kln89/test/render/pages/Apt6Page.test.ts`
(and the USR 3 test file).

- [ ] **Step 1: Failing tests:** with 100 remarks stored, a remark on the 101st airport shows the scratchpad
  `Remrks` / `Full` as now and lists the message `['All Wpt Remarks Used', 'Delete on OTH 5 Page']` with the `M`
  flashing; a second refusal before MSG keeps one listed message; the same on USR 3 of a user waypoint.
- [ ] **Step 2:** implement (post unless an unread message of this text is listed); PASS; commit
  `The KLN 89 lists the message of a full remark store`.

### Task 11: CLR on NAV 1 with the cursor off does nothing

**Files:** Modify `kln89/src/pages/Nav1Page.tsx:160-166`; Test `kln89/test/render/pages/Nav1Page.test.ts`.

- [ ] **Step 1:** change the test that steps line 2 with the cursor off to expect line 2 and line 4 unchanged after
  three CLRs (the trainer, 2026-12-06); run: FAIL. Step 2: `clear()` returns `super.clear()` only with the cursor on,
  else `false`; the doc cites the trainer. PASS; commit `CLR on NAV 1 with the cursor off does nothing, as the trainer
  shows`.

### Task 12: OTH 4's arrow and refusal

**Files:** Modify `kln89/src/pages/WaypointListPage.tsx` (a refusal hook in `ListRow.clear`), `kln89/src/pages/Oth4Page.tsx`,
`kln89/src/data/Format.ts` (export `ACTIVE_ARROW = '▶'`; `Nav1Page.tsx` and `WaypointPage.tsx` import it instead
of their local copies); Test `kln89/test/render/pages/Oth4Page.test.ts`.

**Interfaces:** `WaypointListPage.refusal(icao: IcaoValue): ScratchpadMessage | null` (protected, default `null`);
`ListRow.clear` shows the refusal by `showScratchpad` and opens no question when it is not null. `Oth4Page.refusal`
gives `['Active', 'Wpt']` for the active waypoint (compare `IcaoValue`s with `ICAO.valueEquals`); `rowText` puts
`ACTIVE_ARROW` in cell 19 of the active waypoint's row, read at each display tick.

- [ ] **Step 1: Failing tests:** with a Direct To to a user waypoint, its row has the arrow in cell 19 and the others
  a blank; the arrow goes when the Direct To is cancelled; CLR on its row shows `Active` / ` Wpt  ` in status rows 2
  and 3 (reverse), no `Del` question, and the waypoint stays in the repository; CLR on another row asks as before.
- [ ] **Step 2:** implement; PASS; commit `OTH 4 marks the active user waypoint and refuses to delete it`.

### Task 13: NAV 2

**Files:** Create `kln89/src/pages/Nav2Page.tsx`; Modify `kln89/src/pages/PageTrees.ts:53` (NAV 2 slot),
`kln89/src/data/VolatileMemory.ts` (`nav2Format: 0 | 1`, 0 the Ref format, reset at a power-on); Test
`kln89/test/render/pages/Nav2Page.test.ts`.

**Interfaces:** consumes `props.nearestVor.find(lat, lon): Promise<VorFacility | null>`, the `WaypointEditor` and the
radial and distance code of INT 2 / USR 2 (reuse, do not copy: extract a shared helper if they have none); produces
`Nav2Page.enter()` pushing `SaveWaypointPage` (Task 14) with the cursor off and a fix.

- [ ] **Step 1: Failing tests** (cells of §3): the Ref format with the nearest VOR (`Ref:` cells 8 to 11, ident from
  15, radial 8 to 10, degree 11, `Fr` 12 and 13, distance right-aligned with its unit; one case in km); CRSR lands on
  the title (cells 9 to 20 underlined), CLR there gives the lat/lon format and back; the format kept after NAV 1 and
  back, reset by a power cycle; the outer knob reaches `Ref` in the Ref format only; an entered VOR is approved on its
  page, the second ENT returns with the cursor on `Ref` and its radial; NAV 1 and back gives the nearest VOR again;
  the nearest VOR is looked up again after 10 s when the aircraft moved nearer to another; without a fix the ident
  blank and `---°Fr ----nm` (and dashes in the lat/lon format); a nearest search that answers after the page was left
  changes nothing and raises no error (gated client); the status column row 1 shows the active ident.
- [ ] **Step 2:** implement; PASS; commit `The KLN 89's NAV 2`.

### Task 14: The Save page and the shared creation

**Files:** Create `kln89/src/pages/SaveWaypointPage.tsx`, `kln89/src/data/UserWaypointCreation.ts`; Modify
`kln89/src/pages/UsrPage.tsx` (`createWaypoint` delegates); Test `kln89/test/unit/UserWaypointCreation.test.ts`,
`kln89/test/render/pages/SaveWaypointPage.test.ts`.

**Interfaces:**
- `export function lowestFreeUsrIdent(repository: KLNFacilityRepository): string | null` (`USR01` … `USR99`, null when
  all are taken; only user waypoints count).
- `export function addUserWaypoint(props: PageProps, ident: string, lat: number, lon: number): UserFacility | null`
  (the body of today's `UsrPage.createWaypoint`: a stored one of the ident is returned as it is, a full store shows
  `USR DB` / `Full` and returns null) and `export function moveUserWaypoint(props: PageProps, facility: UserFacility,
  lat: number, lon: number): void` (the repository's `update`, as USR 1's edit). Name the file's functions as the
  builder likes if `addUserWaypoint` clashes with the test harness's helper of the same name.
- `SaveWaypointPage extends FourLinePage`, pushed by NAV 2 (`constructor(props, mainPage, lat, lon)`), the keys of §8.2:
  no page bar, the Ent prompt while the ident is not blank, `*CRSR*` / `SAV`, the overwrite question in row 3; after a
  save `mainPage.showFirstPage('USR')` with the waypoint as the USR type's state and the cursor off.

- [ ] **Step 1: Failing unit tests:** `lowestFreeUsrIdent` with none → `USR01`; with `USR01`, `USR03` → `USR02`; with
  `USR01`..`USR03` → `USR04`; with a VOR `USR01` in the database but no user waypoint → `USR01`; all 99 → null.
- [ ] **Step 2: Failing render tests:** ENT on NAV 2 with the cursor off shows the page with the frozen position and
  `WPT Id:USR01`; with the cursor on ENT does nothing; the aircraft moves, ENT saves the frozen position and USR 1 of
  `USR01` shows with the cursor off; a spelled ident (inner knob `A` then more) saves under it; a VOR's ident saves a
  user waypoint of it; an existing user waypoint's ident asks `Overwrite:A    ?` (cells 7 to 22), CLR returns to the
  ident, ENT moves it; a full store refuses with `USR DB` / `Full` and the page stays; CLR on the default returns to
  NAV 2, after an edit restores the default; CRSR shows `SAV` and then only the outer knob acts (returns to NAV 2);
  the outer knob stops at the first character; no page bar. Also: the USR pages' creations still pass unchanged.
- [ ] **Step 3:** implement; PASS; commit `The KLN 89's Save page of NAV 2`.

### Task 15: NAV 3 and the flight timer

**Files:** Create `kln89/src/pages/Nav3Page.tsx`, `kln89/src/data/FlightTimer.ts`; Modify `PageTrees.ts` (NAV 3),
`VolatileMemory.ts` (`flightTimer: FlightTimerState`, reset at a power-on), `KLN89BCore.ts` (the tickable); Test
`kln89/test/unit/FlightTimer.test.ts`, `kln89/test/render/pages/Nav3Page.test.ts`.

**Interfaces:** `export interface FlightTimerState {departure: Date | null; flightSeconds: number}`;
`export class FlightTimer implements CalcTickable` with `constructor(gps: NavGps, clock: Clock, state:
FlightTimerState)`: each tick with a valid fix and a groundspeed above 30 kt adds one second and, the first time, sets
`departure` to `clock.now()`. NAV 3's ETA uses the same distance and groundspeed as NAV 1's ETE and its dash rule.

- [ ] **Step 1: Failing unit tests:** at 30 kt nothing; at 31 kt the departure is set and one second counts; at 0 kt
  afterwards no count and the departure stays; at 31 kt again counting goes on; without a fix nothing.
- [ ] **Step 2: Failing render tests** (cells of §3): nothing active at 0 kt `Time  UTC  hhmm`, `Depart     ----`,
  `ETA ------ ----`, `Flight    --:--`; a Direct To at 0 kt `ETA <ident> ----`; moving at 120 kt the ETA HHMM of now
  plus the ETE in the zone, `Depart` HHMM and `Flight 0:01` after 60 to 119 s; a zone other than UTC (one test with
  a local offset) shifts `Time`, `Depart` and `ETA`; CRSR lands on the zone, the inner knob changes it at once and
  SET 2 shows the new zone; a power cycle dashes `Depart` and `Flight`.
- [ ] **Step 3:** implement; PASS; commit `The KLN 89's NAV 3 and its flight timer`.

### Task 16: The flight test

**Files:** Test `kln89/test/flight/Messages.test.ts` (new) over `test/harness/flight/Flight.ts`.

- [ ] **Step 1:** a flight from standstill: a Direct To by the panel, the message listed with the DTK NAV 1 shows; the
  aircraft accelerates past 30 kt; NAV 3 shows `Depart` at the time it passed 30 kt (± one tick) and `Flight` counting;
  after landing (0 kt) `Flight` stands. Run: PASS once Tasks 9 and 15 are in (this pins the integration). Commit
  `A flight test of the course message and the flight timer`.

### Task 17: The close

**Files:** `kln89/CLAUDE.md`, `kln89/docs/architecture.md`, `kln89/docs/roadmap.md`, root `CLAUDE.md` (the table row),
`docs/kln89-trainer-record.md` (a dated block per check of 2026-12-06 for this session, with the maintainer's reading of
the trainer's display defect and its missing remark limit as faults of the Windows port), the three trainer reports.

- [ ] **Step 1:** the documents say what was built; "the boot does not wait for the facility database" is corrected
  everywhere it is said (grep `does not wait`); the roadmap marks 8b done with "Against the plan", moves the done
  entries out of "Left for later", and adds the calls of the design (each "a call") and the stop on `Leg` of the Save
  page under session 13.
- [ ] **Step 2:** the Node search for characters above U+007F in `kln89/src` and `kln89/test` shows only intended
  ones; `npm run typecheck`, `npm test` (all projects), `npm run build` pass.
- [ ] **Step 3:** commit `The documents of session 8b of the KLN 89`.
