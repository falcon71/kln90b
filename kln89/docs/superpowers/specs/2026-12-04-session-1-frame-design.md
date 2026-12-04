# Session 1: the frame

The design of the first roadmap session of the KLN 89B ([roadmap](../../roadmap.md), block 1). Written on
2026-12-04 on the branch `kln89-session1-frame`. Page numbers like `3-12` are pages of the *KLN 89/89B Pilot's
Guide*. "The trainer" is the KLN 89 trainer; its readings of 2026-12-04 are in
[the trainer record](../../../../docs/kln89-trainer-record.md) and in
[the display report](../../../../docs/kln89-trainer-data/2026-12-04/report-display-font.md).

## Intent

The hello world becomes a unit that powers on, shows the frame of its screen and lets the knobs walk through
placeholder pages. Nothing it shows is real yet. Every later session only adds pages and services to this frame, so
the session's real product is the set of patterns the later sessions follow: the boot, the ticks, the page model,
the cursor and the field model, the settings and their storage, the way engine code reaches the core, and the test
harness.

## Goals

- Power on and off with the power knob. Powered, the unit shows the status column, the divider, the page area, the
  page bar and the page id.
- The outer knob walks the page types of the bezel, the inner knob the pages of a type, and the unit comes back to
  the last page it showed of a type.
- The cursor: CRSR turns it on and off, the field is underlined and flashes, `*CRSR*` stands in the page id, the
  outer knob moves between fields.
- The field model every later page needs: readonly fields, cyclic fields stepped with CLR, the ENT prompt, the slot
  of the message prompt, the scratchpad.
- `TickController` and `PowerSupply` are in the core, with the settings cut and the failure hook proven on them.
- User settings saved under keys that start with `KLN89B.`, the reader of the aircraft configuration with its error
  page, the error page for exceptions.
- A test harness that boots the unit headless, reads the 23 by 4 screen and operates the front panel.
- `docs/architecture.md` of the KLN 89, and the conventions in CLAUDE.md.
- `HEvents.ts` is a plain list of constants like the KLN 90B's, and every H event is logged unfiltered.

## Non-goals

Each of these belongs to a later session and is not built here, even where it would be cheap:

- The start-up pages and the start with the engine running (sessions 2 and 3). A power-on goes straight to the
  normal pages.
- Real values in the status column (session 8), messages and the message page (session 8).
- What MSG, OBS, ALT, NRST and Direct-To do. The unit takes the events and does nothing with them.
- Keyboard input (session 4), brightness (session 16), the hot-swap switch (session 9).
- **The aircraft's power.** The unit follows only its knob. The KLN 90B reads the supply from the SimVar that
  `Input.ElectricitySimVar` names, in `SimVarSync`; the roadmap assigns this input to no session. It is entered
  into the roadmap under session 9 at the close, where `SimVarSync` and the hot-swap switch are.
- The split of the KLN 90B's `VolatileMemory` (the maintainer, 2026-12-04: it stays untouched until an engine file
  that reads it moves).

## Anti-goals

- A change of the KLN 90B's behavior. Its tests pass unchanged after every commit.
- A KLN 89 that reads or writes a storage key of the KLN 90B.
- A unit name in the core, in a condition, a parameter or an option.
- A DOM change outside a display tick, with the two exceptions of section 6.
- KLN 90B text or layout on the KLN 89's screen without evidence in the guide or the trainer.

## Constraints

- The rules of the three CLAUDE.md files and of the roadmap's "What holds in every session".
- A move to the core is a commit of its own that changes no behavior; a cut is a commit in `kln90b` that changes no
  behavior, made before the move. The tests move with the code, and core code is tested in `klncore` without a
  unit's harness.
- The KLN 90B's build fails on an import cycle, so a cut must not create one.
- `target: es2017`.
- The dots stay on whole pixels (docs/font.md).

## Approaches

How the engine part of the frame reaches the KLN 89. The UI side was not open: the roadmap fixes that the KLN 89's
pages, controls, cursor controller and page tree are its own, built like the KLN 90B's.

- **A. Move `TickController` and `PowerSupply` to the core** after cut commits in `kln90b`. The core declares the
  settings it reads as a type and takes a settings manager of that type. Costs a handful of commits in released
  code, held by the KLN 90B's tests. Sessions 2 and 3 find the power event and the settings pattern in the core,
  which `Sensors.ts` and the receiver import. **Chosen by the maintainer.**
- **B. Move only `TickController` and copy `PowerSupply`.** Fewer commits in `kln90b` now, but the power model is
  the same in both units, so it would be a copy of shared logic, and session 2 has to move the power event anyway.
- **C. Copy both and design the cuts on paper.** Rejected: the roadmap wants the cuts proven on real cases.

Not taken inside A: passing each setting on its own into a core class. `Sensors.ts` and `NavCalculator.ts` read
dozens.

## The design

### 1. `HEvents.ts` and the event log

- `eventName`, the `EVENTS` record and the `NAMES` map go. The file holds the constants only.
- It gains two internal events for the turned inner knob while it is pulled out, as the KLN 90B has
  (`KLN90B_Internal_RightScan_Left` and `_Right` there). They are the KLN 89's own strings, because no aircraft
  sends them: `KLN89B_Internal_Scan_Left` and `KLN89B_Internal_Scan_Right`.
- `KLN89BCore.onInteractionEvent` logs each event as the KLN 90B does: the event as it came and the event after the
  scan rewrite, with no filter.
- The test of the file keeps what is still worth holding: every borrowed string by its constant, and that no two
  constants hold the same string.
- `HelloWorld.ts` and its test go. So does the hello line with the sunrise: the bundle's use of the core is proven
  by the unit running on `TickController` and `PowerSupply`.

### 2. The cuts and the moves

Order: all cuts in `kln90b` first, each its own commit with the KLN 90B's tests green, then the moves, each its
own commit.

**The error event.** `ErrorEvent` and `reportErrors` leave `controls/ErrorPage.tsx` for a file without UI, which
then moves to the core. `TickController` and every other publisher import it from there.

**The power supply.** Today `PowerSupply.ts` imports the brightness manager, two pages, `PageProps`, the
`propsReady` event, the KLN 90B's user settings, its H events and its power LVar. After the cuts it knows none of
them:

| Today | After the cut |
|---|---|
| Handles the brightness events | The KLN 90B's own wiring handles them |
| Sets `WelcomePage` or `NullPage`, and swaps its props at `propsReady` | Calls two callbacks the unit passes in, at the same places as today: before the power event is published. The KLN 90B's callbacks hold the page switch and the props swap |
| `props.userSettings.getSetting("powercycles")` | Takes a settings manager of the core's settings type (below) |
| `EVT_POWER`, `EVT_POWER_ON`, `EVT_POWER_OFF`, `LVAR_POWER` | The three event strings and the LVar name are passed in |
| `batteryFailed: () => boolean` | Unchanged. This is the failure hook |
| `HOURS_TO_SECONDS` of `services/KLNNavmath` | The number itself |

The callbacks get the data of the power event that follows them (the time since the last power change, the memory
loss), so a unit can reset its memory with it before it shows a page.

`PowerEvent`, `PowerEventData`, `UserMemoryLostEvent` and `RIDE_THROUGH_TIME` move with the class.

**The tick controller** moves as it is once the two event types are in the core. Its header comment says which
evidence is the KLN 90B's (the CRT timing, the video).

**The reader of the aircraft configuration.** The generic part of `KLN90BPlaneSettingsParser` is extracted in
`kln90b` into a class of its own and then moved: finding the `<Instrument>` by a name that is passed in, reading a
dotted key as text, boolean or choice, and collecting the problem lines. The KLN 90B's parser keeps its keys, its
heading reader, its strap rules and its LVar writes, and uses the reader.

**Where they go.** `klncore/src/` follows the folders of the units: `TickController.ts`, `PowerSupply.ts` and the
error event at the top, the reader and the settings type under `settings/`. Names are the builder's.

**Tests.** `test/unit/TickController.test.ts` moves with its class. The KLN 90B's tests of the power supply boot a
whole unit; they stay in `kln90b` and pass unchanged. The core gets its own tests of `PowerSupply` and of the
reader that need no unit: the knob, the first electricity reading, the ride-through and its end by the knob, the
power cycle count, the memory loss event before the power event, the callbacks before the power event, and for the
reader each kind of value with its problem line. Test support both units need moves to `klncore/testing/` by the
same rule, piece by piece (the blink cycle helper, for example).

### 3. The two cuts as patterns

**Settings.** The core declares a type with the settings it reads and their value types; `powercycles` is its
first member. A core class takes the SDK's `UserSettingManager` of that type. Each unit's own settings class
defines the settings (name, default) and satisfies the type; a unit whose name for a setting differs maps it with
the SDK's aliasing. The storage stays the unit's: its own manager, its own save key. A later move adds the settings
of its class to the core's type and nothing else.

**Volatile memory.** Not applied to the KLN 90B in this session. The pattern, written into `docs/architecture.md`
of the KLN 89 and into `klncore/CLAUDE.md` for the session that moves the first engine file that keeps such state:

- An engine class in the core declares the state it keeps as a type of its own, with its rule for a power-on, and
  takes the state object in its constructor.
- The unit's `VolatileMemory` holds these state objects beside the state of its pages, and resets all of them on
  the power event.
- So the engine never imports a unit's memory, and the unit's memory is still the one place that holds everything
  a power-on forgets.

No empty interface is created in the core for it now.

**Failure hooks.** The pattern is the one `PowerSupply` has: the class takes what can fail as a function or an
object the unit passes in. The KLN 89 passes a source in which nothing fails; in this session that is
`() => false` for the battery.

### 4. The boot

```
KLN89B.tsx          the BaseInstrument: template id, isInteractive, Init → core.init(xmlConfig),
                    onInteractionEvent → core
KLN89BCore.ts       the bus, the settings, the hardware, the power supply, the page manager, the ticks
KLN89BPlatform.ts   what the core needs from outside the sim's globals; no member yet
Hardware.ts         whether the inner knob is pulled out
LVars.ts            the LVars the unit writes, behind constants
```

- The core's constructor builds the bus, the user settings with their save manager, the H event publisher and the
  page manager. `init(xmlConfig)` reads the aircraft configuration, initializes the page manager, publishes the
  problem lines, builds the power supply, the volatile memory and the tick controller, and publishes `propsReady`.
  An exception in `init` reaches the error page.
- `PageProps` is the one services bag, as on the KLN 90B: the bus, the user settings, the plane settings, the page
  manager, the hardware and the memory. Every session adds to it.
- The power supply's callbacks: at a power-on the volatile memory is reset first and then the page manager starts
  the main page; at a power-off the page manager shows the `NullPage`. The memory is reset in the callback and not
  on the power event, because the callback runs first and the first page must not be built on what the last
  power-on left. The KLN 90B does not meet this: its callback shows the Turn-On page, and the main page comes
  later.
- **Input:** `onInteractionEvent` rewrites the inner knob to the internal scan events while the knob is pulled,
  toggles the pulled state on `EVT_SCAN`, logs, publishes the H event on the bus and hands the event to the page
  manager. Exceptions go to the error page.
- **LVars.** The aircraft built for the KLN 90B animates the power knob and the pulled knob from two LVars the
  KLN 90B writes. The KLN 89 writes the same two, borrowed, behind constants in `LVars.ts`, so that the knobs move
  in the cockpit.
- `KLN89BPlatform` has no member in this session and still exists, because the roadmap's layout has it and the
  harness passes its fake through the same constructor from session 2 on.

### 5. Settings and storage

- `settings/KLN89BUserSettings.ts`: a `DefaultUserSettingManager` with `powercycles` as its only setting, and the
  save manager beside it.
- The save key is `KLN89B.<ATC MODEL>.profile_1`: per aircraft model like the KLN 90B's, with the prefix that
  keeps the two units apart.
- `settings/KLN89BPlaneSettings.ts`: the unit's parser over the core's reader. It finds the instrument by the
  unit's own name, `<Name>KLN89B</Name>`. The name is not borrowed: `panel.xml` is a text file the maintainer
  edits for the aircraft that carries the unit (the maintainer, 2026-12-04). An aircraft's `panel.xml` without
  such an instrument gives every key its default, as on the KLN 90B. **It has no key yet:** every key comes with its function,
  the first in session 2. The parser, the event with the problem lines and the error page exist and are tested
  through the reader's tests in the core and through an event published in a render test.
- A test boots the unit with KLN 90B data in the storage (`<ATC MODEL>.profile_1.powercycles` and others), powers
  on and off, and holds that every key the unit wrote starts with `KLN89B.`, that the KLN 90B's values are
  unchanged, and that the KLN 89's count started from its own default.

### 6. The screen

`src/Screen.ts` keeps the grid constants and `pageBarColumn`; `buildScreen` goes, and the screen is built by
components as on the KLN 90B.

```
PageContainer            permanent: the screen, the panel.xml error page, the error page
  └ current Page         NullPage, or MainPage
       MainPage
         ├ StatusColumn  6 cells by 4 rows
         ├ divider       the glyph `|` in cell 6 of every row
         ├ page area     16 cells by 4 rows: the top of the page stack
         ├ overlay       23 cells by 4 rows: the top of the overlay stack, hides the three above
         └ page bar
```

- **Page classes.** A normal page (16 by 4) and a full-screen page (23 by 4) are two base classes, as
  `SixLineHalfPage` and `SixLinePage` are on the KLN 90B. `MainPage` keeps one page stack and one overlay stack.
  No full-screen page exists in this session; the overlay stack is built and tested with a test page.
- **The page bar** follows the type of the base page. A page says whether it has a bar (docs/font.md lists the
  pages without one), so `MainPage` can hide it.
- **Display ticks.** The display runs on the core's tick controller at its 250 ms. Input handlers change state; the
  DOM changes in the next tick. Two exceptions, both as on the KLN 90B: the page container swaps the full page
  (`NullPage`, `MainPage`) at once at a power-on and a power-off, because the power-off stops the ticks and no
  later tick could draw the dark screen; and the two error pages show at once, because they are not the unit's
  screen. Everything inside `MainPage` follows the rule, and the test of the rule covers every control of the
  front panel but the power knob.
- **Flashing.** Every fourth tick is the dark one: 0.75 s lit and 0.25 s dark. The trainer measured about 0.85 s
  and 0.25 s. The cursor, the ENT prompt and the message prompt flash on this one clock, as in the trainer.
- **The cursor's look** (trainer): the field's cells are underlined. In the dark phase of a normal page the
  characters go dark and the underline stays lit; on a full-screen page the underline goes dark too. A cell in
  reverse video goes dark as a whole.
- **A fourth font of the cells** makes the first case possible: the bottom dot row of the cell for every character
  and nothing else. `tools/font/font.mts` writes it beside the three others, the stylesheet gets its family and a
  class, and docs/font.md gets its row. A flashing field then changes its class in a tick and never its text.
- The reverse font and the underline fonts have not been seen in the sim yet (docs/font.md, "Open"). After the
  build the maintainer is asked for a screenshot of the popped-out panel with the cursor on. The session does not
  wait for it.

### 7. The status column

What the pilot sees in this session, with the cursor off and on:

```
--.-nm|                   --.-nm|
------|                   ------|
   Leg|>Not built yet        Leg|>Not built yet      (the field underlined, flashing)
SET 3 |                   *CRSR*|
```

- **Row 1 and 2:** the invalid distance and the invalid ident, fixed until session 8.
- **Row 3:** two cells for the prompt, then the mode. The ENT prompt flashes there while the field under the
  cursor accepts ENT. The message prompt has its place in the same two cells and an input that nothing sets yet.
  When both want the cells the message prompt wins; session 8 checks this in the trainer when it has messages. The
  mode reads `Leg`, fixed until session 13.
- **Row 4:** the page id, or `*CRSR*` while the cursor is on. A page can give the row a content of its own in place
  of both, which NAV 4 will need (session 12).
- **The page id** is six cells: the type, then a blank or `+`, then the number, left aligned: `NAV 1 `, `SET 11`,
  `APT+4 `. The `+` stands when the page has more than one screen (3-11). A page without a number shows its type
  only.
- **The scratchpad** shows a message for 5 s (3-11): 20 display ticks. It is a block in reverse video over the six
  cells of rows 3 and 4, with one line of text in each (trainer: `  No  ` / ` Nrst `). A page or a service asks for
  it with an event on the bus that carries the two lines; nothing publishes it in this session, and a test does. A
  message of one line is centered on row 4 with row 3 blank inside the block. That is an assumption: the trainer
  has shown only a message of two lines.

### 8. Fields and the cursor

- `pages/Page.tsx` has `UiElement`, `UIElementChildren`, `Page` and `PageProps` in the KLN 90B's shape, without
  the left and right pairs: one cursor, one page name.
- `pages/CursorController.ts` starts as a copy of the KLN 90B's. Its rules were checked on the KLN 89 trainer and
  the copy keeps them with their comments: the cursor starts on the first field every time, the outer knob stops
  at the first and the last field, ENT moves on only when a field handled it, a field that turns readonly under
  the cursor loses it. `keyboard(key)` stays in the `Field` interface; session 4 implements it.
- **Fields of this session:**
    - `TextDisplay`: readonly text.
    - `CyclicField`: a list of texts of one width. It draws the marker `>` in the cell before the text. With the
      cursor on it, CLR steps to the next text and wraps (3-17). The marker is not underlined (trainer, NAV 1).
      The inner knob does nothing on it. A page passes the index and a callback, so the choice lives where the
      page keeps it.
    - `Button`: a prompt text that accepts ENT, so that the ENT prompt has a first user. In tests only in this
      session, unless a placeholder needs it.
- **Reverse video for a pending entry** and the editors come with session 2 and 4. The stylesheet and the screen
  reader know the reverse class already.

### 9. Page selection and the placeholder pages

- `pages/PageTreeController.ts` is a copy of the KLN 90B's over the KLN 89's page class; `pages/PageTrees.ts` has
  one tree. The groups are the page types in the order of the bezel, and the outer knob wraps between OTH and APT
  (3-12). The inner knob wraps inside a type. The last page of a type is remembered until the power-off.
- A tree slot is found by `instanceof`, so every slot is a class of its own. The placeholders are made by one
  factory that returns a class per slot.
- **The slots:** APT 1 to 6, VOR 1 and 2, NDB 1 and 2, INT 1 and 2, USR 0 to 3, ACT (one page, no number), NAV 1
  to 4, FPL 0 to 25, CAL 1 to 8, SET 1 to 11, OTH 1 to 6. APT 7 and 8 and the OTH pages of the interfaces come with
  their sessions.
- **A placeholder page** shows one cyclic field on row 3 of the page area and nothing else: `>Not built yet` and
  `>Session NN`, the session of the roadmap that builds the page. The page id names the page. So the maintainer sees in the aircraft what comes when, the
  cursor has a field on every page, and CLR has something to step. The choice of each page is kept in the volatile
  memory, so it survives a page change and is forgotten at a power-off; that is the first page state in the
  memory.
- The first page after a power-on is NAV 1 until session 8 has the active waypoint.
- A session that builds a page replaces the placeholder class in the tree with its own; the last placeholder and
  the factory go with the last page.
- **`MainPage` dispatch** in this session:

  | Event | Cursor off | Cursor on |
  |---|---|---|
  | CRSR | Turns the cursor on, if the page has a field | Turns it off |
  | Outer knob | Next or previous page type | Next or previous field |
  | Inner knob | Next or previous page of the type | To the field |
  | Inner knob, pulled | To the page's scan handler (none handles it yet) | As the pushed knob |
  | CLR | To the page | To the field |
  | ENT | To the page | To the field |
  | MSG, OBS, ALT, NRST, Direct-To, the GPS APR switch | Not handled | Not handled |

  A page pushed on the stack that does not handle a knob is popped and the event dispatched again, as on the
  KLN 90B (the rule is from the KLN 89 trainer). No page is pushed in this session; a test page holds the rule.

### 10. The volatile memory of the KLN 89

`data/VolatileMemory.ts` holds the state of the pages. A power-on resets everything in it, in the power supply's
callback (section 4); the reset changes the object in place, so a holder of the memory never has a stale one. A
test holds that a placeholder's choice is forgotten over a power cycle. In this session it holds the placeholders' choices. Section 3 says how engine state joins it
later.

### 11. The error pages

`controls/ErrorPage.tsx` and `controls/PanelXmlErrorPage.tsx` are copies of the KLN 90B's with the KLN 89's name,
version and report address. They are plain HTML over the screen, not the dot matrix, because they speak to the
aircraft developer and not to the pilot. They stay per unit: they are controls, and their styles are in each
unit's stylesheet.

### 12. The test harness

- Vitest gets the two stages the frame needs, as projects like the KLN 90B's: `unit` (Node) for `test/unit/` and
  `render` (happy-dom) for `test/render/`. The flight stage comes in session 8.
- `test/harness/boot.ts`: boots a `KLN89BCore` on the fake clock with options for the aircraft configuration, the
  storage and the ATC model, and returns the unit with its front panel, its screen and a way to advance the time.
- `test/harness/render/screen.ts`: reads the 23 by 4 screen from the DOM as text, with a mask of the same shape
  that tells normal, underlined, reverse, dark and underline-only cells, and gives the dot column of the page bar
  or null. It reads positions, not the order of the elements, so the overlay and the scratchpad are read as the
  pilot sees them. Plain DOM code without imports, as the KLN 90B's reader is, so that the sim debugger can run it
  in the sim one day.
- `test/harness/FrontPanel.ts`: the power knob, the seven buttons, CRSR, the two knobs, and pulling and pushing the
  inner knob, each sending the event of `HEvents.ts`.
- What the core's tests and both units need is taken from `kln90b/test/harness/` into `klncore/testing/` by the
  rule of section 2.

### 13. The tests

The behaviors that get a test, each at the cheapest stage that sees it. The plan lists the cases.

- Power: off shows nothing, on shows the frame at NAV 1, off again clears it and stops the ticks; the two knob
  LVars follow.
- Page selection: every type with its bar column and its page id, the wrap in both directions on both knobs, the
  last page of a type, the `+` form with a test page of several screens.
- The cursor: on and off, `*CRSR*`, the underline and both phases of the flash, the outer knob between the fields
  of a test page and its stops at both ends, no cursor on a page without a field.
- The cyclic field, the ENT prompt, the message prompt's slot, the scratchpad with its 20 ticks, a page's own row 4.
- The overlay stack and the pushed page rule, with test pages.
- That the DOM does not change between an input and the next display tick.
- An exception in an input handler, in a display tick and in `init` on the error page; the problem lines on the
  panel.xml error page.
- The storage test of section 5.
- The instrument's identity tests of today stay, without the hello world ones. The font tests gain the fourth
  font.
- In `klncore`: the tests of section 2.

Tick cost is not measured: the frame computes nothing.

### 14. Documents

- `kln89/docs/architecture.md`: new, in the shape of the KLN 90B's, for what exists.
- `kln89/CLAUDE.md`: "What this is" without the hello world; an "Architecture in brief"; the conventions that
  outlive the roadmap (the display tick rule, state in the volatile memory, the settings pattern, the failure
  hooks, the storage prefix with its test, text and units, the harness and its stages).
- `klncore/CLAUDE.md`: the settings type, the state pattern, the failure hook pattern.
- The root CLAUDE.md and the READMEs where they still say hello world; `kln90b/docs/architecture.md` and
  `kln90b/CLAUDE.md` for the files that moved; docs/font.md for the fourth font.
- The roadmap at the close: block 1 done, the aircraft's power entered under session 9, and what the session left.

## Working assumptions

Things neither the guide nor the trainer settles, taken from the KLN 90B or chosen, and marked as assumptions in
the code:

- The ride-through of a power loss for 1.5 s is from the KLN 90B's maintenance manual. It comes with the shared
  `PowerSupply`, and no source says the KLN 89 has it.
- The display tick of 250 ms and the calculation tick of 1 s are the KLN 90B's.
- The flash of 0.75 s and 0.25 s against the trainer's 0.85 s and 0.25 s.
- A scratchpad message of one line (section 7).
- The message prompt wins the prompt cells over the ENT prompt (section 7).
- NAV 1 as the first page until session 8.
- That the choice of a cyclic field survives a page change. The guide does not say; NAV 1 would be awkward
  otherwise.

## Left to the builder

- The names and the exact signatures of what moves to the core, and the number and order of the cut commits.
- How the KLN 90B's wiring takes over the brightness events and the page callbacks.
- Which pieces of the KLN 90B's harness move in this session.
- The DOM structure and the class names of the screen, as long as the reader can read cells by position and the
  dots stay on whole pixels.
- The method names of the page classes, where the KLN 90B's do not fit one page area.
- The cases of the tests.
