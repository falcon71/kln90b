# Session 1: The Frame Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The KLN 89B powers on with its knob, shows the frame of its screen and lets the knobs walk placeholder
pages, on `TickController` and `PowerSupply` shared with the KLN 90B through `klncore`.

**Architecture:** Cut commits in `kln90b` free `PowerSupply`, `TickController` and the panel.xml reader of their UI
and unit imports, then each moves to `klncore`. The KLN 89 gets its own boot, pages and controls in the KLN 90B's
structure with one page area: `KLN89BCore` → `PageManager` → `PageContainer` → `MainPage` (status column, one page
stack, one overlay stack, page bar). A headless harness boots it and reads the 23 by 4 screen.

**Tech Stack:** TypeScript (`target: es2017`), `@microsoft/msfs-sdk` (FSComponent JSX, `EventBus`,
`DefaultUserSettingManager`, `UserSettingSaveManager`), Vitest (Node and happy-dom), rollup, Sass.

**Spec:** [../specs/2026-12-04-session-1-frame-design.md](../specs/2026-12-04-session-1-frame-design.md). Read it
first, with the three `CLAUDE.md` files, `kln89/docs/font.md` and block 1 of `kln89/docs/roadmap.md`.

## Global Constraints

- Branch `kln89-session1-frame`. Never push. Commit messages are plain sentences in American English and end with
  the `Co-Authored-By` line of the session.
- **A cut is a commit in `kln90b` that changes no behavior; a move is a commit of its own that changes no
  behavior.** After every commit of tasks 2 to 5: `npm run typecheck` and `npm test` in the repository root are
  green, and `npm run build -w kln90b` succeeds (it fails on an import cycle). A KLN 90B test may change only in
  its import paths.
- The core knows no unit: no import from a unit, no unit name in a condition, parameter or option.
- The KLN 89 never reads or writes a storage key that does not start with `KLN89B.`.
- KLN 89 code uses the constants of `HEvents.ts`, `LVars.ts` and `BorrowedIdentity.ts`, never the strings.
- DOM changes only in display ticks. The two exceptions: `PageContainer` swaps the full page at once, and the two
  error pages show at once.
- One character is one cell. A text row has 23 cells, the status column 6, the page area 16.
- Never copy text from the Pilot's Guide; cite page numbers. Comments cite the guide page or the trainer reading
  that a behavior rests on, and mark the spec's "Working assumptions" as assumptions.
- No counts in prose for things that grow (docs and comments).
- Run a project's commands from its folder or with `-w <project>`. Tests of one file:
  `npx vitest run <path>` in the project folder.

## Review Focus

Inputs the spec implies and no "done when" names. Each has its test in the task named.

1. **An H event before `init` has finished, or while the unit is off** (the sim sends events from the first
   frame): nothing happens and no error page shows. Task 7.
2. **The KLN 90B events the KLN 89 has no control for** (brightness, the left inner knob, the left cursor, the
   keyboard toggles), powered: ignored without an error. Task 7.
3. **Power off and on again inside one display tick:** one set of tick loops runs afterwards, the cursor is off and
   the page is NAV 1. Task 7 (loops), task 9 (cursor).
4. **A `panel.xml` without a `KLN89B` instrument, and a null document:** defaults, no problem line, no exception.
   Tasks 5 and 6.
5. **A scratchpad message while another shows, with a line longer than six cells, and at a power-off:** the new one
   replaces the old and its 20 ticks start again; a longer line throws where it is published; a power-off drops
   the message. Task 10.

---

### Task 1: `HEvents.ts` as a plain list

**Files:**
- Modify: `kln89/src/HEvents.ts`, `kln89/src/KLN89B.tsx`, `kln89/src/HelloWorld.ts`
- Test: `kln89/test/unit/HEvents.test.ts`, `kln89/test/unit/KLN89B.test.ts`, `kln89/test/unit/HelloWorld.test.ts`

**Interfaces:**
- Produces: `EVT_SCAN_LEFT = "KLN89B_Internal_Scan_Left"`, `EVT_SCAN_RIGHT = "KLN89B_Internal_Scan_Right"` in
  `HEvents.ts`, under a comment that they are internal (the turned inner knob while pulled out) and the unit's own
  strings, because no aircraft sends them. `eventName`, `EVENTS` and `NAMES` no longer exist.

- [ ] **Step 1: Rewrite `HEvents.test.ts`.** Two tests: a table of every constant with its string (the seventeen
  borrowed ones as today, plus the two internal ones), read through `import * as HEvents`; and "no two constants
  hold the same event string" over every export that starts with `EVT_`, with the exact count pinned.
- [ ] **Step 2: In `KLN89B.test.ts`** replace the test of the recognized and the ignored event with: both
  `onInteractionEvent(['KLN90B_LeftLargeKnob_Right'])` and `(['KLN90B_Brt_Inc'])` log exactly their event string.
- [ ] **Step 3: Run** `npx vitest run test/unit/HEvents.test.ts test/unit/KLN89B.test.ts` in `kln89`. Expected:
  FAIL (the new constants are missing, the log lines differ).
- [ ] **Step 4: Implement.** Remove `eventName` and its maps from `HEvents.ts` and add the two constants. Remove
  `eventLogLine` from `HelloWorld.ts` and its tests; `KLN89B.onInteractionEvent` logs `args[0]`.
- [ ] **Step 5: Run** `npm test -w kln89` and `npm run typecheck -w kln89`. Expected: PASS.
- [ ] **Step 6: Commit** "The KLN 89B's H events are a plain list of constants, and every event is logged".

### Task 2: The error event and the tick controller reach the core

**Files:**
- Create: `klncore/src/ErrorEvent.ts`, `klncore/src/TickController.ts`, `klncore/src/PowerEvent.ts`
- Modify: every importer in `kln90b/src` and `kln90b/test` of `ErrorEvent`, `reportErrors`, `PowerEvent`,
  `PowerEventData`, `UserMemoryLostEvent`, `TickController`, `DisplayTickable`, `CalcTickable` and the `TICK_TIME_*`
  constants; `kln90b/src/controls/ErrorPage.tsx`, `kln90b/src/PowerSupply.ts`
- Move: `kln90b/src/TickController.ts`, `kln90b/test/unit/TickController.test.ts` →
  `klncore/test/unit/TickController.test.ts`

**Interfaces:**
- Produces: `@klncore/ErrorEvent` (`ErrorEvent`, `reportErrors`), `@klncore/PowerEvent` (`PowerEventData`,
  `PowerEvent`, `UserMemoryLostEvent`), `@klncore/TickController` (unchanged exports).

- [ ] **Step 1: Cut.** In `kln90b`, move `ErrorEvent` and `reportErrors` from `controls/ErrorPage.tsx` to a new
  `src/ErrorEvent.ts`, and the three power event types from `PowerSupply.ts` to a new `src/PowerEvent.ts`; fix the
  imports. Run the checks of "Global Constraints". Commit "The KLN 90B's error event and power event leave the
  files of their publishers".
- [ ] **Step 2: Move the two event files** to `klncore/src/` with `git mv`, fix the imports to `@klncore/…`, run
  the checks, commit "The error event and the power event move to the core".
- [ ] **Step 3: Move `TickController.ts` and its test** with `git mv`. In the header comment, say that the CRT
  timing and the video are evidence of the KLN 90B and that the KLN 89 uses the same rates as an assumption. The
  test must pass in `klncore` alone (`npm test -w klncore`); if it needs a fake only `kln90b/test/harness` has,
  move that piece to `klncore/testing/` in this commit. Run the checks, commit "The tick controller moves to the
  core".

### Task 3: The cuts of the power supply

**Files:**
- Modify: `kln90b/src/PowerSupply.ts`, `kln90b/src/KLN90BCore.ts`, `kln90b/src/BrightnessManager.ts`,
  `kln90b/src/settings/KLN90BUserSettings.ts`
- Create: `klncore/src/settings/CoreUserSettings.ts`

**Interfaces:**
- Produces, still in `kln90b/src/PowerSupply.ts`:

  ```ts
  export interface PowerSupplyOptions {
      bus: EventBus;
      /** The settings manager of the unit; the core reads the settings of CoreUserSettingsTypes */
      userSettings: UserSettingManager<CoreUserSettingsTypes>;
      /** The H events of the power knob, without the "H:" prefix */
      events: { toggle: string; on: string; off: string };
      /** The LVar that holds the position of the power knob */
      powerLVar: string;
      /** Whether the battery has failed, asked at every power-on */
      batteryFailed: () => boolean;
      /** Called at a power-on, after the memory loss event and the power cycle count, before the power event */
      onPowerOn: (evt: PowerEventData) => void;
      /** Called at a power-off, before the power event */
      onPowerOff: (evt: PowerEventData) => void;
  }
  export class PowerSupply { constructor(options: PowerSupplyOptions) /* public methods unchanged */ }
  ```
- Produces: `klncore/src/settings/CoreUserSettings.ts` with
  `export type CoreUserSettingsTypes = { powercycles: number }` and a comment that states the pattern (spec,
  section 3: a move adds the settings of its class here; each unit defines them in its own manager).

One commit per step, each with the checks of "Global Constraints".

- [ ] **Step 1: The brightness events.** `BrightnessManager` subscribes to `EVT_BRT_INC` and `EVT_BRT_DEC` itself;
  `PowerSupply` no longer takes or imports it. Commit "The KLN 90B's brightness knob is handled by its brightness
  manager".
- [ ] **Step 2: The page switch.** `PowerSupply` calls `onPowerOn(evt)` and `onPowerOff(evt)` where it calls
  `pageManager.setCurrentPage` today, with the same data it publishes as the power event right after. The
  `WelcomePage` and `NullPage` switch and the swap of the props at `propsReady` move into the callbacks that
  `KLN90BCore` passes. `PowerSupply` imports no page, no `PageProps` and no `PropsReadyEvent`. Commit "The KLN
  90B's power supply calls back for the page of a power change".
- [ ] **Step 3: The settings, the events and the LVar.** Add `CoreUserSettings.ts`; `KLN90BUserSettingsTypes`
  includes `CoreUserSettingsTypes`; the constructor takes `PowerSupplyOptions`; `KLN90BCore` passes the KLN 90B's
  event constants and `LVAR_POWER`; `HOURS_TO_SECONDS` becomes the number. `PowerSupply.ts` then imports only the
  SDK and `@klncore/…`. Commit "The KLN 90B's power supply takes its settings, events and LVar from the unit".

### Task 4: The power supply moves, with tests of its own

**Files:**
- Move: `kln90b/src/PowerSupply.ts` → `klncore/src/PowerSupply.ts`
- Create: `klncore/test/unit/PowerSupply.test.ts`
- Modify: the importers in `kln90b`

**Interfaces:**
- Consumes: task 3.
- Produces: `@klncore/PowerSupply` (`PowerSupply`, `PowerSupplyOptions`, `RIDE_THROUGH_TIME`).

- [ ] **Step 1: Move** with `git mv`, fix the imports, run the checks, commit "The power supply moves to the core".
- [ ] **Step 2: Write `PowerSupply.test.ts`** against a real `EventBus`, a `DefaultUserSettingManager` with
  `powercycles` (default 0), the fake timers and the fake `SimVar` of `klncore/testing/sim`, recording the order of
  the callbacks and the bus events in one list. Events `{toggle: 'T', on: 'ON', off: 'OFF'}`, LVar `'L:TEST_Power'`.
  Cases:
    - constructed: not powered, the LVar written false;
    - `T` powers on: the list is `onPowerOn`, then `powerEvent {isPowered: true}`; `powercycles` is 1; the LVar is
      true; `T` again: `onPowerOff`, then `powerEvent {isPowered: false}`; `powercycles` stays 1;
    - `ON` twice is one power-on; `OFF` while off does nothing;
    - `batteryFailed` true: `userMemoryLost` comes before `onPowerOn`, and both `onPowerOn` and the power event
      carry `memoryLost: true`;
    - `timeSincePowerChange` of the second event is the fake time between the two changes, in the callback as in
      the event;
    - the first `setElectricityAvailable(false)` applies at once (the knob then leaves the unit off);
    - a loss while powered: still powered after `RIDE_THROUGH_TIME - 1` ms, off after `RIDE_THROUGH_TIME`; power
      back inside the time: no callback, no event, `powercycles` unchanged;
    - the knob off during a ride-through: off at once, and the knob on again leaves it off until
      `setElectricityAvailable(true)`;
    - `forceReadyToUse()` powers on with `timeSincePowerChange` of about 0;
    - `isPoweredOn()` follows each of the above.
- [ ] **Step 3: Run** `npm test -w klncore`. Expected: PASS. Then prove the tests bite: break the order of callback
  and event in the source, see the order case fail, restore (`git diff` clean).
- [ ] **Step 4: Commit** "The power supply is tested in the core".

### Task 5: The reader of the aircraft configuration

**Files:**
- Create: `klncore/src/settings/PanelXmlReader.ts`, `klncore/test/unit/settings/PanelXmlReader.test.ts`
- Modify: `kln90b/src/settings/KLN90BPlaneSettings.ts`

**Interfaces:**
- Produces:

  ```ts
  /** Reads the keys of one <Instrument> of a PlaneHTMLConfig document and collects what it rejects */
  export class PanelXmlReader {
      /** One line per rejected value, for the aircraft developer */
      public readonly problems: string[];
      /** @param xmlConfig null when the aircraft has no panel.xml  @param instrumentName the text of <Name> */
      constructor(xmlConfig: Document | null, instrumentName: string);
      /** The text of the element at the dotted path, or undefined if the key or the instrument is missing */
      public getText(key: string): string | undefined;
      public getString(key: string, defaultValue: string): string;
      public getBoolean(key: string, defaultValue: boolean): boolean;
      public getChoice<T extends string | number>(key: string, choices: readonly T[], defaultValue: T): T;
      /** Records a problem line and returns the default */
      public reject<T>(key: string, text: string, expected: string, defaultValue: T): T;
  }
  ```
  The problem line keeps today's wording: `` `${key}: "${text}" is not ${expected}. The default ${defaultValue} is used.` ``

- [ ] **Step 1: Cut.** Extract the class inside `kln90b` (a new file beside the parser); the KLN 90B's parser
  builds one with the name `"KLN90B"`, reads through it and exposes its `problems`. Checks, commit "The KLN 90B's
  panel.xml parser reads through a reader of its own".
- [ ] **Step 2: Move** to `klncore/src/settings/`, fix the import, checks, commit "The panel.xml reader moves to
  the core".
- [ ] **Step 3: Write `PanelXmlReader.test.ts`** (`// @vitest-environment happy-dom`, documents from `DOMParser`):
    - a null document, a document without an instrument, and one whose only instrument has another name: every
      getter returns its default, `problems` is empty;
    - of two instruments the one with the given name is read;
    - `getBoolean`: `true`, `false`, ` true ` (trimmed); `True`, `1` and an empty element are rejected with the
      exact line `A.B: "True" is not true or false. The default false is used.`;
    - `getChoice` over `[0, 1, 2]` and over `['GAL', 'L']`: a listed value, a trimmed one, and `3` rejected with
      `X: "3" is not one of 0, 1, 2. The default 1 is used.`;
    - `getString` returns the text untrimmed; a dotted path of three levels is found; a missing middle level gives
      the default;
    - two rejections give two lines in order.
- [ ] **Step 4: Run** `npm test -w klncore`; break `trim` in `getBoolean`, see the trimmed case fail, restore.
- [ ] **Step 5: Commit** "The panel.xml reader is tested in the core".

### Task 6: The KLN 89's settings, LVars, hardware and memory

**Files:**
- Create: `kln89/src/LVars.ts`, `kln89/src/Hardware.ts`, `kln89/src/settings/KLN89BUserSettings.ts`,
  `kln89/src/settings/KLN89BUserSettingsSaverManager.ts`, `kln89/src/settings/KLN89BPlaneSettings.ts`,
  `kln89/src/data/VolatileMemory.ts`
- Modify: `kln89/vitest.config.mts` (two projects), move `kln89/test/setup.ts` as the projects need
- Test: `kln89/test/unit/Hardware.test.ts`, `kln89/test/unit/settings/KLN89BPlaneSettings.test.ts`,
  `kln89/test/unit/data/VolatileMemory.test.ts`

**Interfaces:**
- Produces:

  ```ts
  // LVars.ts — TEMPORARY, borrowed: an aircraft built for the KLN 90B animates its knobs from these
  export const LVAR_POWER = "L:KLN90B_Power";      // Bool, the position of the power knob
  export const LVAR_SCAN = "L:KLN90B_RightScan";   // Bool, true while the inner knob is pulled out

  // Hardware.ts
  export class Hardware { isScanPulled: boolean; constructor(); setScanPulled(pulled: boolean): void }

  // settings/KLN89BUserSettings.ts
  export type KLN89BUserSettingsTypes = CoreUserSettingsTypes;   // grows with every session
  export class KLN89BUserSettings extends DefaultUserSettingManager<KLN89BUserSettingsTypes> { constructor(bus: EventBus) }
  /** "KLN89B.<ATC MODEL>.profile_1" */
  export function saveKey(atcModel: string): string;

  // settings/KLN89BUserSettingsSaverManager.ts
  export class KLN89BSettingSaveManager extends UserSettingSaveManager { constructor(bus: EventBus, userSettings: KLN89BUserSettings) }

  // settings/KLN89BPlaneSettings.ts
  export const INSTRUMENT_NAME = "KLN89B";                       // the unit's own, not borrowed (spec, section 5)
  export interface KLN89BPlaneSettings {}                        // every key comes with its function
  export class KLN89BPlaneSettingsParser { readonly problems: string[]; parsePlaneSettings(xmlConfig: Document | null): KLN89BPlaneSettings }

  // data/VolatileMemory.ts
  export class VolatileMemory {
      /** The choice of each placeholder page's cyclic field, by its page id */
      readonly placeholderChoice: Map<string, number>;
      /** Forgets everything, in place */
      reset(evt: PowerEventData): void;
  }
  ```
- Vitest projects as in `kln90b/vitest.config.mts`: `unit` (Node, `test/unit/**`) and `render` (happy-dom,
  `test/render/**`), both with the core's sim fakes installed. The existing tests stay in `test/unit` and keep
  their per-file environment comments.

- [ ] **Step 1: Write the tests.**
    - `Hardware`: constructed, `LVAR_SCAN` is written false; `setScanPulled(true)` writes true once; the same value
      again writes nothing.
    - Parser: a null document and a document with `<Name>KLN89B</Name>` both give `{}` and no problem; a document
      whose only instrument is `<Name>KLN90B</Name>` with KLN 90B keys gives `{}` and no problem (**Review Focus
      4**); `INSTRUMENT_NAME` is `"KLN89B"`.
    - Memory: a set choice is gone after `reset`, and the `Map` is the same object.
    - `saveKey('TT:ATCCOM.AC_MODEL_C172')` is `'KLN89B.TT:ATCCOM.AC_MODEL_C172.profile_1'`.
- [ ] **Step 2: Run** them, expected FAIL (modules missing).
- [ ] **Step 3: Implement** the files. The header of `VolatileMemory.ts` states the pattern of the spec's section
  3 for engine state.
- [ ] **Step 4: Run** `npm test -w kln89` and the type check. Expected: PASS.
- [ ] **Step 5: Commit** "The KLN 89B's settings, LVars, hardware and volatile memory".

### Task 7: The boot, the power and the screen frame, with the harness

The largest task: the first booted unit. It shows the frame with fixed content and one page, NAV 1.

**Files:**
- Create: `kln89/src/KLN89BCore.ts`, `kln89/src/KLN89BPlatform.ts`, `kln89/src/pages/Page.tsx`,
  `kln89/src/pages/PageManager.ts`, `kln89/src/pages/NullPage.tsx`, `kln89/src/pages/MainPage.tsx`,
  `kln89/src/pages/FourLinePage.tsx`, `kln89/src/pages/PlaceholderPage.tsx`,
  `kln89/src/controls/PageContainer.tsx`, `kln89/src/controls/StatusColumn.tsx`,
  `kln89/src/controls/displays/TextDisplay.tsx`
- Create: `kln89/test/harness/boot.ts`, `kln89/test/harness/render/screen.ts`, `kln89/test/harness/FrontPanel.ts`
- Modify: `kln89/src/KLN89B.tsx`, `kln89/src/Screen.ts`, `kln89/KLN89B.scss`
- Delete: `kln89/src/HelloWorld.ts`, `kln89/test/unit/HelloWorld.test.ts`
- Test: `kln89/test/render/Power.test.ts`, `kln89/test/render/Storage.test.ts`,
  `kln89/test/render/harness/screen.test.ts`; modify `kln89/test/unit/KLN89B.test.ts`,
  `kln89/test/unit/Screen.test.ts`

**Interfaces:**
- Consumes: tasks 1 to 6.
- Produces:

  ```ts
  // pages/Page.tsx — UiElement, UIElementChildren, NO_CHILDREN as in kln90b/src/pages/Page.tsx, and:
  export interface PageProps extends ComponentProps {
      bus: EventBus; userSettings: KLN89BUserSettings; planeSettings: KLN89BPlaneSettings;
      pageManager: PageManager; hardware: Hardware; memory: VolatileMemory;
  }
  /** A full screen: NullPage or MainPage */
  export interface Page extends UiElement {
      onInteractionEvent(evt: string): boolean;
      isEnterAccepted(): boolean;
      isCursorActive(): boolean;
  }

  // pages/FourLinePage.tsx — a page of the page area, 16 cells by 4 rows (SixLineHalfPage on the KLN 90B)
  export abstract class FourLinePage implements UiElement {
      abstract readonly pageType: PageType | null;      // null: a page outside the page types
      abstract readonly pageNumber: number | null;      // null: a type with one page (ACT)
      abstract readonly children: UIElementChildren<any>;
      numPages: number; currentPage: number;            // screens of this page; "+" in the page id when > 1
      constructor(props: PageProps);
      setCurrentPage(page: number): void; showLastPage(): void;
      hasPageBar(): boolean;                            // default: pageType !== null
      statusRow(): string | null;                       // default null; six cells that replace the page id and *CRSR*
      abstract render(): VNode;                         // a <pre> of four rows of 16 cells
      tick(blink: boolean): void; protected redraw(): void; protected requiresRedraw: boolean;
  }

  // Screen.ts keeps the grid constants and pageBarColumn, loses buildScreen, and gains
  export const STATUS_COLUMNS = 6; export const PAGE_COLUMNS = 16;
  /** "NAV 1 ", "SET 11", "APT+4 ", "ACT   ": the type, a blank or "+", the number, six cells (3-11) */
  export function pageId(type: PageType, number: number | null, hasMoreScreens: boolean): string;

  // pages/PageManager.ts
  export class PageManager implements DisplayTickable {
      Init(bus: EventBus): void;                        // builds the PageContainer, shows the NullPage
      onInteractionEvent(evt: string): void;            // ignored with console.error before Init
      setCurrentPage<T extends ComponentProps>(type: DisplayComponentFactory<T>, props: T): void;
      startMainPage(props: PageProps): void; getCurrentPage(): Page; getMainPage(): MainPage | null;
      tick(blink: boolean): void;
  }

  // KLN89BCore.ts
  export interface PropsReadyEvent { propsReady: PageProps }
  export class KLN89BCore {
      readonly bus: EventBus; readonly pageManager: PageManager;
      constructor(platform: KLN89BPlatform);
      init(xmlConfig: Document | null): Promise<void>;
      onInteractionEvent(args: string[]): void;
  }
  // KLN89BPlatform.ts
  export interface KLN89BPlatform {}  export const SIM_PLATFORM: KLN89BPlatform;

  // test/harness/boot.ts
  export interface BootOptions { panelXml?: string; storage?: Record<string, unknown>; atcModel?: string }
  export interface HeadlessUnit {
      core: KLN89BCore; panel: FrontPanel; screen: Screen;
      /** Advances the fake clock by display ticks (250 ms each); default 1 */
      ticks(count?: number): Promise<void>;
      /** Every DataStore key with its value, as the unit left it */
      storage(): Record<string, unknown>;
  }
  /** Boots a unit that is off, on the fake clock. Default ATC model "TEST" */
  export function bootUnit(options?: BootOptions): Promise<HeadlessUnit>;

  // test/harness/FrontPanel.ts — each method sends the event of HEvents.ts through core.onInteractionEvent
  export class FrontPanel {
      power(): void; msg(): void; obs(): void; alt(): void; nrst(): void; directTo(): void; clr(): void; ent(): void;
      crsr(): void; apprArm(): void;
      outer(clicks: number): void;   // positive: clockwise
      inner(clicks: number): void;
      pullScan(): void; pushScan(): void;   // send EVT_SCAN only when the state changes
      send(event: string): void;            // a raw event string
  }

  // test/harness/render/screen.ts — plain DOM code, no imports
  export class Screen {
      constructor(root: Element);
      /** The four text rows, 23 characters each, as the pilot sees them; blanks where nothing is drawn */
      text(): string[];
      /** The same shape: "." normal, "U" underlined, "u" the underline alone, "I" reverse video, "B" dark */
      mask(): string[];
      /** The dot column where the page bar starts, or null without a bar */
      pageBarColumn(): number | null;
  }
  ```
- **The DOM contract the reader relies on** (the implementer of the screen and of the reader is the same task):
  every piece of text is in an element with `data-row` (0 to 3) and `data-column` (0 to 22) of its first cell, a
  `<br>` or a newline starts the next row at the same column, a `.d-none` subtree is not read, and a later element
  covers an earlier one cell by cell. The classes `underlined`, `underline-only`, `inverted` and `blink` on the
  element or an ancestor give the mask; `blink` wins. The stylesheet positions an element from the same two
  attributes, so position and reading cannot drift apart.
- `StatusColumn` in this task: row 1 `--.-nm`, row 2 `------`, row 3 `   Leg`, row 4 the page id of the page
  `MainPage` shows. The divider is `|` in column 6 of each row. `PlaceholderPage.tsx` holds one class in this
  task: `Nav1PlaceholderPage` with an empty page area; task 8 replaces it with the factory.
- `KLN89BCore.onInteractionEvent`: the scan rewrite of the spec's section 4 (`EVT_INNER_LEFT`/`RIGHT` →
  `EVT_SCAN_LEFT`/`RIGHT` while pulled; `EVT_SCAN` toggles `hardware`), then `console.log(args[0], evt)`, the H
  event publisher, the page manager; all in a try/catch that publishes `ErrorEvent`.
- The power supply's callbacks: `onPowerOn` → `memory.reset(evt)`, then `pageManager.startMainPage(props)`;
  `onPowerOff` → `pageManager.setCurrentPage(NullPage, {})`.

- [ ] **Step 1: Write `harness/screen.test.ts`** on hand-written DOM: two elements side by side, an element with a
  `<br>`, a `d-none` subtree, a later element covering three cells of an earlier one, each of the four classes and
  `blink` over `underlined`, a page bar at `left: 680px` read as 136, and no bar read as null. Expected values are
  literal rows of 23 characters.
- [ ] **Step 2: Write `Power.test.ts`:**
    - booted: `screen.text()` is four blank rows, `pageBarColumn()` is null, `LVAR_POWER` is false;
    - `panel.power()`: at once (no tick) the rows are
      `'--.-nm|                '`, `'------|                '`, `'   Leg|                '`,
      `'NAV 1 |                '`, the bar is at 91, `LVAR_POWER` is true;
    - `panel.power()` again: blank at once, no bar, and a spy on a display tickable sees no tick in the next
      second;
    - **Review Focus 1:** `core.onInteractionEvent` before `init` resolves and `panel.outer(1)` while off: no
      exception, the error page hidden, the screen unchanged;
    - **Review Focus 2:** powered, `panel.send` of `KLN90B_Brt_Inc`, `KLN90B_LeftSmallKnob_Left`,
      `KLN90B_LeftCursor_Toggle`, `KLN90B_LeftKeyboard_Toggle`: screen unchanged after a tick, error page hidden;
    - **Review Focus 3:** `power()`, `power()`, `power()` without a tick: after `ticks(4)` a display tickable has
      ticked exactly four times;
    - `pullScan()` writes `LVAR_SCAN` true and `pushScan()` false; while pulled, `inner(1)` reaches the bus as
      `EVT_SCAN_RIGHT`, pushed as `EVT_INNER_RIGHT`.
- [ ] **Step 3: Write `Storage.test.ts`:** boot with `storage: {'TEST.profile_1.powercycles': 41,
  'TEST.profile_1.activeWaypoint': 'A      KXYZ '}`, power on and off, let the save manager's timers run;
  every key in `unit.storage()` that the unit wrote starts with `KLN89B.`, the two KLN 90B values are unchanged,
  and `'KLN89B.TEST.profile_1.powercycles'` is 1. A second boot over that storage and one power-on gives 2.
- [ ] **Step 4: Update `KLN89B.test.ts` and `Screen.test.ts`:** the instrument's identity tests stay; the SET 3
  screen and hello line tests go; the instrument's `Init` reaches `core.init` with its `xmlConfig`; `pageId`
  returns `'NAV 1 '`, `'SET 11'`, `'APT+4 '`, `'FPL+25'`, `'ACT   '`.
- [ ] **Step 5: Run** the render project, expected FAIL (modules missing).
- [ ] **Step 6: Implement** the harness, then the unit. `KLN89B.tsx` becomes the thin `BaseInstrument` of
  `kln90b/src/KLN90B.tsx` without the sound callback. Follow `kln90b/src/KLN90BCore.ts`, `PageManager.ts`,
  `controls/PageContainer.tsx` and `MainPage.tsx` for the wiring, without what the spec's "Non-goals" list.
- [ ] **Step 7: Run** `npm test -w kln89`, the type check and `npm run build -w kln89`. Expected: PASS, and the
  build writes the package to `build/falcon71-kln89`.
- [ ] **Step 8: Commit** "The KLN 89B boots, powers on and shows the frame of its screen".

### Task 8: Page selection and the placeholder pages

**Files:**
- Create: `kln89/src/pages/PageTreeController.ts`, `kln89/src/pages/PageTrees.ts`,
  `kln89/src/controls/selects/CyclicField.tsx`, `kln89/src/pages/CursorController.ts` (the interfaces `Field`,
  `CursorHandler`, `EnterResult`, `isField` only; task 9 adds the controller)
- Modify: `kln89/src/pages/PlaceholderPage.tsx`, `kln89/src/pages/MainPage.tsx`
- Test: `kln89/test/render/PageSelection.test.ts`, `kln89/test/unit/pages/PageTrees.test.ts`

**Interfaces:**
- Produces:

  ```ts
  // pages/PageTreeController.ts — a copy of kln90b's over FourLinePage; imports no page
  export type PageTree = readonly (readonly (new (props: PageProps) => FourLinePage)[])[];
  export class PageTreeController {
      currentPage: FourLinePage;
      constructor(tree: PageTree, currentPage: FourLinePage, props: PageProps, onPageChanged: (page: FourLinePage) => void);
      setPage(page: FourLinePage): void; movePage(direction: number): void; moveSubpage(direction: number): void;
  }
  // pages/PageTrees.ts
  export const PAGE_TREE: PageTree;                    // the page types in the order of PAGE_TYPES
  export function buildPageTree(props: PageProps): PageTree;   // PAGE_TREE; later sessions filter here
  // pages/PlaceholderPage.tsx
  /** A page class of its own for one slot of the tree. @param session the roadmap session that builds the page */
  export function placeholderPage(type: PageType, number: number | null, session: number): new (props: PageProps) => FourLinePage;
  // controls/selects/CyclicField.tsx
  /** A field marked ">" whose text CLR steps (3-17). All texts have the same length. */
  export class CyclicField implements Field {
      constructor(texts: readonly string[], index: number, changed: (index: number) => void);
  }
  ```
- The slots and their sessions: APT 1–6 → 5; VOR 1–2, NDB 1–2, INT 1–2 → 4; USR 0–3 → 6; ACT (no number) → 10;
  NAV 1–3 → 8, NAV 4 → 12; FPL 0–25 → 10; CAL 1–8 → 15; SET 1 → 3, 2 → 2, 3 → 16, 4 → 11, 5 → 4, 6 → 7, 7 → 17,
  8 → 2, 9 → 14, 10 → 16, 11 → 16; OTH 1–2 → 3, 3 → 19, 4–5 → 6, 6 → 16.
- A placeholder renders rows 1, 2 and 4 of the page area blank and row 3 as the field: `>Not built yet` or
  `>Session 16   ` (the texts padded to the same 13 cells, then blanks to 16). Its choice is
  `props.memory.placeholderChoice` under its page id. In this task the field only draws; CLR comes in task 9.
- `MainPage` with the cursor off: outer knob → `movePage(±1)`, inner knob → `moveSubpage(±1)`,
  `EVT_SCAN_LEFT`/`RIGHT` → the page's `scanLeft()`/`scanRight()` (default false, nothing happens). The first page
  is the NAV 1 placeholder.

- [ ] **Step 1: Write `PageTrees.test.ts`:** the groups are the eleven types in bezel order with exactly the slot
  numbers above; every slot is a distinct class; a table pins the session of every slot against the list above.
- [ ] **Step 2: Write `PageSelection.test.ts`:**
    - from NAV 1, `outer(1)` and a tick: page id `FPL 0 `, bar at 106; `outer(-1)` from APT: `OTH 1 `, bar 151;
      `outer(1)` from OTH: `APT 1 `, bar 1; a full round of eleven clicks pins every id and bar column;
    - `inner(1)` from NAV 1 gives `NAV 2 `, three more wrap to `NAV 1 `; `inner(-1)` from `FPL 0 ` gives `FPL 25`;
      on ACT the inner knob changes nothing and the id is `ACT   `;
    - go to NAV 3, to FPL, back: `NAV 3 `; power off and on: `NAV 1 `, and FPL then opens at `FPL 0 `;
    - SET 3 shows `'SET 3 |                '` on row 4 and `'   Leg|>Not built yet   '` on row 3;
    - **the tick rule:** after `outer(1)` without a tick the screen still reads NAV 1; after the tick FPL 0;
    - with the knob pulled, `inner(1)` changes neither the page nor the screen.
- [ ] **Step 3: Run**, expected FAIL. **Step 4: Implement.** **Step 5: Run** all of `kln89`, PASS.
- [ ] **Step 6: Commit** "The KLN 89B's knobs walk the page types over placeholder pages".

### Task 9: The cursor, the fields and the fourth font

**Files:**
- Modify: `kln89/tools/font/font.mts`, `kln89/KLN89B.scss`, `kln89/docs/font.md`,
  `kln89/src/pages/CursorController.ts`, `kln89/src/pages/MainPage.tsx`, `kln89/src/pages/FourLinePage.tsx`,
  `kln89/src/controls/StatusColumn.tsx`, `kln89/src/controls/selects/CyclicField.tsx`
- Create: `kln89/src/controls/Button.tsx`, `kln89/test/harness/pages.ts` (test pages)
- Test: `kln89/test/render/Cursor.test.ts`, `kln89/test/unit/font/Font.test.ts` (and the other font tests the new
  file touches)

**Interfaces:**
- Produces:
    - Font: `Variant` gains `'underline-only'` (the bottom dot row of the cell and nothing else); `fontFiles()`
      gains `{fileName: 'kln89b-underline-only.ttf', familyName: 'KLN89BUnderlineOnly'}`; the stylesheet gains the
      `@font-face` and the class `.underline-only`, and a class `.blink` that makes the text transparent.
    - `CursorController`: the class of `kln90b/src/pages/CursorController.ts`, copied with its comments (its rules
      were checked on the KLN 89 trainer), and `NO_CURSOR_CONTROLLER`.
    - `FourLinePage` gains `abstract readonly cursorController: CursorController`, `cursorPressed(): boolean`
      (toggles the cursor), `clear(): boolean`, `enter(): Promise<EnterResult>`, `isEnterAccepted(): boolean`,
      `isCursorActive(): boolean`.
    - `Button implements Field`: `constructor(text: string, enterCallback: () => void)`; accepts ENT.
    - `test/harness/pages.ts`: `showTestPage(unit, page)` sets a page as the base page of `MainPage`, and
      `class FieldsTestPage extends FourLinePage` with, in order, a `CyclicField` on row 1, a `TextDisplay` on row
      2 (readonly) and two `Button`s on rows 3 and 4; `class NoFieldTestPage`; `class ScreensTestPage` with
      `numPages = 3`.
- **How a field looks** (spec, section 6), set in its `tick(blink)` by classes only: not focused: no class;
  focused: `underlined`, and on the dark tick `underline-only`. A field on a full-screen page is dark as a whole
  on the dark tick (`blink`); no such page exists yet, so `Field.setFocused` is all a field knows and the page
  class decides the dark look when the first full-screen page comes (session 2). The marker `>` of a cyclic field
  is outside the classed element.
- `StatusColumn`: row 4 is `*CRSR*` while the cursor is on; row 3 starts with the ENT prompt (U+E010, U+E011) while
  `isEnterAccepted()`, dark on the dark tick, and with two blanks otherwise.
- `MainPage` with the cursor on: the outer and the inner knob go to the cursor controller, a pulled inner knob as
  a pushed one; CLR → `page.clear()` → the controller; ENT → `page.enter()`, through `reportErrors`. With the
  cursor off CLR and ENT go to the page too.

- [ ] **Step 1: Font tests first:** the new file exists in `fontFiles()`, has the same characters as the three
  others, and its glyph for `A` and for the space is exactly the seven dots of dot row 8. Run, FAIL, implement the
  variant, the stylesheet and the row in `docs/font.md`'s table of font files, run `npm run font:sheet`, PASS.
  Commit "A fourth font of the cells: the cursor's underline alone".
- [ ] **Step 2: Write `Cursor.test.ts`:**
    - on SET 3: `crsr()` and a tick: row 4 starts `*CRSR*`, the mask of row 3 is `........UUUUUUUUUUUUU..` (the
      marker normal, the thirteen cells underlined), the bar still at 136; over a blink cycle (four ticks) exactly
      one read has `u` in those thirteen cells and the text is the same in all four;
    - `crsr()` again: page id back, mask all normal;
    - with the cursor on, `clr()`: `>Session 16   `; again: `>Not built yet`; the choice survives
      `crsr()`, `inner(1)`, `inner(-1)`; it is forgotten after a power cycle; `clr()` with the cursor off changes
      nothing; `inner(1)` with the cursor on changes neither the field nor the page;
    - with the cursor on, `outer(1)` on a placeholder (one field) changes neither page nor cursor;
    - `FieldsTestPage`: the cursor starts on the cyclic field; `outer(1)` skips the readonly text to the first
      button, again to the second, again stays; `outer(-1)` three times stops on the first field; turned off and
      on, it starts on the first field again (trainer, T7);
    - on a button the ENT prompt shows in row 3 (`text()[2]` starts with U+E010 U+E011) and is dark on one tick
      in four; on the cyclic field it does not; `ent()` on a button calls its callback once, and the callback of an
      async rejection reaches the error page;
    - `NoFieldTestPage`: `crsr()` changes nothing;
    - `ScreensTestPage` at number 4 of APT: page id `APT+4 `;
    - **Review Focus 3:** cursor on, `power()`, `power()`: the cursor is off and the id is `NAV 1 `;
    - the tick rule for CRSR and CLR: no change of `text()` or `mask()` before the tick.
- [ ] **Step 3: Run**, FAIL. **Step 4: Implement.** **Step 5: Run** all of `kln89` and the build, PASS.
- [ ] **Step 6: Commit** "The KLN 89B's cursor, its cyclic fields and the ENT prompt".

### Task 10: The scratchpad, the message prompt, the stacks and the error pages

**Files:**
- Create: `kln89/src/controls/ErrorPage.tsx`, `kln89/src/controls/PanelXmlErrorPage.tsx`,
  `kln89/src/pages/FullScreenPage.tsx`
- Modify: `kln89/src/controls/StatusColumn.tsx`, `kln89/src/controls/PageContainer.tsx`,
  `kln89/src/pages/MainPage.tsx`, `kln89/src/KLN89BCore.ts`, `kln89/KLN89B.scss`, `kln89/test/harness/pages.ts`
- Test: `kln89/test/render/StatusColumn.test.ts`, `kln89/test/render/PageStacks.test.ts`,
  `kln89/test/render/ErrorPages.test.ts`

**Interfaces:**
- Produces:

  ```ts
  // controls/StatusColumn.tsx
  /** One or two lines of at most six cells; the status column centers them */
  export type ScratchpadMessage = readonly [string] | readonly [string, string];
  export interface ScratchpadEvents { scratchpadMessage: ScratchpadMessage }
  /** Publishes a scratchpad message. Throws on a line longer than six cells or with a character the font lacks */
  export function showScratchpad(bus: EventBus, message: ScratchpadMessage): void;
  export const SCRATCHPAD_TICKS = 20;                 // 5 s (3-11)
  export interface MessagePromptEvents { messagePrompt: 'off' | 'flashing' | 'steady' }

  // pages/FullScreenPage.tsx — 23 cells by 4 rows (SixLinePage on the KLN 90B)
  export abstract class FullScreenPage implements UiElement { /* children, cursorController, render, tick, enter, clear */ }

  // controls/PanelXmlErrorPage.tsx
  export interface PanelXmlErrorEvent { panelXmlErrors: string[] }

  // pages/MainPage.tsx
  pushPage(page: FourLinePage): void; popPage(): void;
  pushOverlayPage(page: FullScreenPage): void; popOverlayPage(): void; getOverlayPage(): FullScreenPage | null;
  ```
- **The scratchpad:** a block in reverse video over cells 0 to 5 of rows 3 and 4. Two lines: line one on row 3,
  line two on row 4. One line: row 3 blank, the line on row 4 (an assumption, spec section 7). A line is centered
  with the odd blank on the right (`' Dup  '`); the trainer's `No` / `Nrst` gives `'  No  '` and `' Nrst '`. It
  shows from the first tick after the event for `SCRATCHPAD_TICKS` ticks and covers the prompt, the mode, the page
  id and `*CRSR*`.
- **The message prompt:** U+E014, U+E015 in reverse video in the two prompt cells of row 3; `flashing` is dark on
  the dark tick, `steady` never. It wins the cells over the ENT prompt (an assumption).
- **A page's own row 4:** `statusRow()` of the shown page, when not null, stands in row 4 with the cursor off and
  on.
- **The stacks:** an overlay hides the status column, the divider, the page area and the bar. A pushed page that
  does not handle a knob with the cursor off is popped and the event dispatched again (the rule of the KLN 89
  trainer, `kln90b/docs/architecture.md`, "MainPage dispatch rules").
- **The error pages** are the KLN 90B's two (`kln90b/src/controls/ErrorPage.tsx`, `PanelXmlErrorPage.tsx`) with
  "KLN 89B" in their texts and their styles in `KLN89B.scss`; `KLN89BCore.init` publishes the parser's problems
  after the page manager's `Init`, and catches its own rejection into `ErrorEvent`.

- [ ] **Step 1: Write `StatusColumn.test.ts`:**
    - `showScratchpad(bus, ['No', 'Nrst'])`: nothing before the tick; then rows 3 and 4 start `'  No  '` and
      `' Nrst '` with mask `IIIIII`, for exactly 20 ticks; on tick 21 `'   Leg'` and the page id are back;
    - `['Dup']`: row 3 six blanks in reverse, row 4 `' Dup  '`;
    - it covers `*CRSR*` and the ENT prompt, and they are back afterwards if still due;
    - **Review Focus 5:** a second message on tick 5 shows for 20 ticks from its own first tick; `['1234567']`
      throws at `showScratchpad`; a power-off while it shows, then a power-on: no scratchpad;
    - `messagePrompt` `flashing`: row 3 starts U+E014 U+E015 with mask `II`, dark on one tick in four; `steady`:
      reverse on all four; with a button focused the message prompt shows and not the ENT prompt; `off` brings the
      ENT prompt back;
    - a test page whose `statusRow()` returns `'DTK123'` shows it in row 4 with the cursor off and on.
- [ ] **Step 2: Write `PageStacks.test.ts`** with test pages: an overlay's four rows of 23 replace the whole
  screen and `pageBarColumn()` is null; popped, the frame is back with the same page and cursor state; a pushed
  page without knob handling: `outer(1)` pops it and the base page's type changes in the same tick; a pushed page
  that handles the inner knob keeps the event; a page with `hasPageBar()` false shows no bar.
- [ ] **Step 3: Write `ErrorPages.test.ts`:** a test page that throws in `tick`, one that throws in its knob
  handler, and a `core.init` whose page manager throws: each shows `.errorpage` at once with the error's message,
  and its OK button hides it; "OK and suppress" keeps a second error hidden. A published
  `panelXmlErrors: ['A: "x" is not true or false. The default false is used.']` shows that line on the panel.xml
  page, and its OK closes it. Booted with a clean `panelXml`, both pages stay hidden.
- [ ] **Step 4: Run**, FAIL. **Step 5: Implement.** **Step 6: Run** all of `kln89` and the build, PASS.
- [ ] **Step 7: Commit** "The KLN 89B's scratchpad, message prompt, page stacks and error pages".

### Task 11: The documents and the close

**Files:**
- Create: `kln89/docs/architecture.md`
- Modify: `kln89/CLAUDE.md`, `kln89/README.md`, `klncore/CLAUDE.md`, `klncore/README.md`, `CLAUDE.md` (root),
  `kln90b/CLAUDE.md`, `kln90b/docs/architecture.md`, `kln90b/test/README.md`, `kln89/docs/font.md`,
  `kln89/docs/roadmap.md`

- [ ] **Step 1: Write the documents** as the spec's section 14 lists them, from the code as built. The roadmap:
  block 1 marked done with the date; `Input.ElectricitySimVar` and the aircraft's power entered into block 9's
  "Builds"; in "What holds in every session" the two cuts corrected to what was done (the settings type, and the
  memory pattern that waits for its first file); "Left for later" with what the session left (the full-screen
  page's dark underline for session 2, the sim screenshot of the cursor and the reverse font if still open, the
  assumptions that session 8 checks in the trainer); a line under "Changes to this roadmap".
- [ ] **Step 2: Check** every path and name the documents mention against the tree (`git grep` for each moved
  file's old path: `kln90b/src/TickController`, `kln90b/src/PowerSupply`, `controls/ErrorPage` as the home of the
  error event, "hello world").
- [ ] **Step 3: Run** `npm run typecheck`, `npm test` and `npm run build -w kln90b`, `npm run build -w kln89` in
  the root. Expected: all green.
- [ ] **Step 4: Commit** "The KLN 89B's architecture document and the close of roadmap session 1".
