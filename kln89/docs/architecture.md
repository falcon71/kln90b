# KLN 89B architecture reference

Companion to the KLN 89B's [CLAUDE.md](../CLAUDE.md). It covers the wiring that takes several files to see. All paths
are relative to the project folder `kln89/`, and the code lives under `src/`. What the unit shares with the KLN 90B is
in the project `klncore/`, imported as `@klncore/…` (see the root [CLAUDE.md](../../CLAUDE.md) and
[klncore/CLAUDE.md](../../klncore/CLAUDE.md)). It describes the code as of the close of roadmap session 1
(2026-12-04); check the code when this document and the code disagree, and update this document.

The KLN 89B's code follows the structure of the KLN 90B's
([kln90b/docs/architecture.md](../../kln90b/docs/architecture.md)): the same kinds of classes with matching names and
the same wiring. This document says where the KLN 89B differs and
what exists of it so far. Comments such as `3-12` in the code are page numbers in the *KLN 89/89B Pilot's Guide*
(006-08786-0000).

- Part 1, **Core**: boot, ticks, input, settings and storage, aircraft configuration, volatile memory, failure hooks.
- Part 2, **UI**: the page model, page selection, the cursor and the fields, the status column, the screen, the error
  pages.
- Part 3, **Tests**: the harness and its stages.
- **Working assumptions**: what neither the guide nor the trainer settles.

# Part 1: Core

## Core 1. Boot and lifecycle

`KLN89B` (`src/KLN89B.tsx`) is a thin adapter between the sim's `BaseInstrument` lifecycle and the instrument. It
registers the custom element `ELEMENT_NAME` with the template id `TEMPLATE_ID` (both borrowed from the KLN 90B,
`src/BorrowedIdentity.ts`), and `isInteractive` is true so that the sim delivers H events. `Init()` calls
`super.Init()` and then `core.init(xmlConfig)`; `onInteractionEvent` calls `super` and then
`core.onInteractionEvent`. It imports `KLN89B.scss`, which the build writes as the stylesheet of the package.

`KLN89BCore` (`src/KLN89BCore.ts`) is the instrument without the sim's lifecycle: the bus, the services, the pages and
the ticks. The adapter and the tests create it. Its constructor takes a `KLN89BPlatform` (`src/KLN89BPlatform.ts`):
what the core needs from outside the sim's global APIs (`SimVar`, `Coherent` and `DataStore` stay global). The
platform has no member yet; the first comes with the navdata in session 2. The sim passes `SIM_PLATFORM`.

**The constructor** (before the aircraft configuration is available):

- Creates the one `EventBus`.
- Creates `KLN89BUserSettings` and `KLN89BSettingSaveManager`, then calls `load` and `startAutoSave` with the save key
  of Core 4.
- Creates the `HEventPublisher` and the `PageManager`.

**`init(xmlConfig)`** runs `asyncInit` and publishes an exception on the `error` topic (`@klncore/ErrorEvent`), so
that it reaches the error page. That holds only for an exception after step 2, when `pageManager.Init` has built the
container with the error page: one thrown before, by the parser, is logged and published, but no page exists to show
it. The KLN 89B's parser cannot throw today. `asyncInit` does, in order:

1. Parses the aircraft configuration with `KLN89BPlaneSettingsParser` (Core 5).
2. `pageManager.Init(bus)` builds the `PageContainer` and shows the `NullPage`. The problem lines of the parser are
   published as `panelXmlErrors` only now, because the page that shows them did not exist before.
3. Creates the `VolatileMemory` and the **`PageProps`** (`src/pages/Page.tsx`): the one services bag every page and
   control receives, as on the KLN 90B. It holds the bus, the user settings, the plane settings, the page manager,
   the hardware and the memory. Every session adds to it.
4. Creates the `PowerSupply` of the core (below).
5. Creates the `TickController` of the core with the page manager as its only display tickable and no calculations.
6. Starts the `HEventPublisher` and publishes **`propsReady`** (`PropsReadyEvent`) with the props.

**Power.** `PowerSupply` (`klncore/src/PowerSupply.ts`) is the KLN 90B's power model, shared: the knob, the aircraft
power with its ride-through, the power cycle count, the memory loss and the power event. `KLN89BCore` passes it:

- the bus and the user settings, through a variable typed as the SDK's `UserSettingManager` of
  `KLN89BUserSettingsTypes` (Core 4 says why);
- the three power events of `src/HEvents.ts` and the knob LVar `LVAR_POWER` (`src/LVars.ts`);
- the failure hook `batteryFailed: () => false` (Core 7);
- the two callbacks, which run before the power event and get its data:
    - **`onPowerOn`:** first `memory.reset(evt)`, then `pageManager.startMainPage(props)`. The memory is reset here
      and not on the power event, because the callback runs first and the first page must not be built on what the
      last power-on left.
    - **`onPowerOff`:** `pageManager.setCurrentPage(NullPage, {})`.
    - Both publish their exceptions as `error` themselves (UI 6).

The power event then starts or stops the ticks. The unit follows only its knob: nothing calls
`setElectricityAvailable` yet, so the aircraft's power is assumed present. Reading it from `Input.ElectricitySimVar`,
as the KLN 90B's `SimVarSync` does, is session 9's (the roadmap). There is no start with the engine running and no
start-up page yet (sessions 2 and 3): a power-on goes straight to the main page.

`PageManager` (`src/pages/PageManager.ts`) owns the `PageContainer` and decides which full page it shows: `NullPage`
while the unit is off, `MainPage` while it runs. `startMainPage` builds `MainPage` with NAV 1, the first slot of the
NAV type in the page tree, until session 8 has the active waypoint.

## Core 2. Ticks (`@klncore/TickController`)

The core's `TickController` runs the display loop at 250 ms (`TICK_TIME_DISPLAY`); the calculation and signal loops
have no tickables yet. The loops run only while the unit is powered. The display tick passes `blink`, true on every
fourth tick: the dark phase of every flash (UI 5). Each tickable is wrapped in a try/catch that publishes the error.

**The DOM changes only in a display tick.** An input handler changes state, and the next tick draws it. The two
exceptions, both as on the KLN 90B:

- `PageContainer.setCurrentPage` swaps the full page (`NullPage`, `MainPage`) at once at a power-on and a power-off,
  because the power-off stops the ticks and no later tick could draw the dark screen.
- The two error pages show at once (UI 6), because they are not the unit's screen and an error may have stopped the
  ticks.

Every control guards its DOM access with `TickController.checkRef`, because a reference is null while its element is
not rendered.

## Core 3. Input

The sim delivers an H event as `BaseInstrument.onInteractionEvent(args)`; `KLN89B` hands it to
`KLN89BCore.onInteractionEvent`:

1. **The scan rewrite.** While the inner knob is pulled out (`Hardware.isScanPulled`), `EVT_INNER_LEFT` and
   `EVT_INNER_RIGHT` become the internal events `EVT_SCAN_LEFT` and `EVT_SCAN_RIGHT` (3-23), and `EVT_SCAN` pushes
   the knob in; otherwise `EVT_SCAN` pulls it out. `Hardware` (`src/Hardware.ts`) writes the borrowed LVar
   `LVAR_SCAN` only when the position changes, so that the knob moves in the cockpit.
2. **The event log.** Every event is logged unfiltered: the event as it came and the event after the rewrite.
3. `hEventPublisher.dispatchHEvent([evt])` puts the event on the bus `hEvent` topic, where `PowerSupply` listens for
   the power events.
4. `pageManager.onInteractionEvent(evt)` hands it to the page shown; before `init` there is none, and the event is
   logged as ignored. `NullPage` takes every event and does nothing. `MainPage` dispatches it (UI 2).

An exception anywhere in this path is published as `error`. ENT runs async, so `MainPage` hands its promise to
`reportErrors` (`@klncore/ErrorEvent`).

`src/HEvents.ts` is a plain list of constants, one per control of the KLN 89B. The strings of the controls are
borrowed from the KLN 90B (CLAUDE.md, "Temporary"); the two internal scan events are the unit's own strings, because
no aircraft sends them. MSG, OBS, ALT, NRST, Direct-To and the GPS APR switch reach `MainPage`, which does not handle
them yet.

## Core 4. Settings and storage

- `settings/KLN89BUserSettings.ts`: `KLN89BUserSettings`, a `DefaultUserSettingManager` of
  `KLN89BUserSettingsTypes`, which is the core's `CoreUserSettingsTypes` (`klncore/src/settings/CoreUserSettings.ts`)
  so far. Its only setting is `powercycles`. A session that gives the unit a setting adds its key to the type and its
  definition to the class.
- `settings/KLN89BUserSettingsSaverManager.ts`: `KLN89BSettingSaveManager`, the SDK's `UserSettingSaveManager` over
  all settings.
- **The save key** is `saveKey(atcModel)`: `KLN89B.<ATC MODEL>.profile_1`, per aircraft model like the KLN 90B's, with
  the prefix that keeps the two units apart. The KLN 90B's keys start with the ATC model itself, so the KLN 89B never
  reads or writes one of them. `test/render/Storage.test.ts` boots the unit over KLN 90B data, powers it on and off,
  and holds that every key the unit wrote starts with `KLN89B.`, that the KLN 90B's values are unchanged, and that
  the count started from the unit's own default.
- **How a core class gets the settings.** A core class takes the SDK's `UserSettingManager` of the core's settings
  type. The unit passes its manager through a variable typed as `UserSettingManager<KLN89BUserSettingsTypes>`: the
  interface widens to the core's type, the class `KLN89BUserSettings` does not, and a direct assignment fails on
  `tryGetSetting`.

## Core 5. Aircraft configuration (panel.xml `PlaneHTMLConfig`)

`settings/KLN89BPlaneSettings.ts`, `KLN89BPlaneSettingsParser.parsePlaneSettings(xmlConfig)`, reads through the
core's `PanelXmlReader` (`klncore/src/settings/PanelXmlReader.ts`). The reader finds the `<Instrument>` whose `<Name>`
is `INSTRUMENT_NAME`, reads dotted keys as text, boolean or choice, and collects a problem line for every rejected
value, which then gets its default.

- **The instrument name is the unit's own, `KLN89B`, and not borrowed:** `panel.xml` is a text file the maintainer
  edits for the aircraft that carries the unit. An aircraft's `panel.xml` without such an instrument gives every key
  its default, as on the KLN 90B.
- **There is no key yet.** `KLN89BPlaneSettings` is an empty interface; every key comes with its function, the first
  in session 2, and with it the tests of which instrument is read.
- The problem lines go to the `PanelXmlErrorPage` (UI 6) as the `panelXmlErrors` event of
  `controls/PanelXmlErrorPage.tsx`.

## Core 6. Volatile memory and engine state

`data/VolatileMemory.ts` holds the state that survives a page change but not a power cycle. Pages are recreated on
every knob step, so what must outlive a page lives here. So far it holds `placeholderChoice`: the choice of each
placeholder page's cyclic field, by its page id. State the unit keeps over a power cycle is a user setting instead.

`reset` forgets everything, in place, so that every holder of a reference to the memory sees the reset; it runs in
the power supply's `onPowerOn` callback, before the first page is built (Core 1).

**The pattern for engine state**, for the session that moves the first engine file that keeps such state (none has
yet; the KLN 90B's `VolatileMemory` stays as it is until then):

- An engine class in the core declares the state it keeps as a type of its own, with its rule for a power-on, and
  takes the state object in its constructor. It keeps no such state itself.
- The unit's `VolatileMemory` holds these state objects beside the state of its pages, and resets all of them at a
  power-on.
- So no engine class imports a unit's memory, and the unit's memory stays the one place that holds everything a
  power-on forgets.

## Core 7. Failure hooks

The failure system of the KLN 90B comes to the KLN 89B after the first release. A class in the core takes what can
fail as a function or an object the unit passes in; `PowerSupply` takes `batteryFailed`. The KLN 89B passes a source
in which nothing fails: `() => false` for the battery. No session removes a hook.

# Part 2: UI

## UI 0. Mount

`PageManager.Init` builds `controls/PageContainer.tsx` and renders it into `#InstrumentsContainer` of the template
(`resources/html_ui/…/KLN90B/KLN90B.html`, borrowed). `PageContainer` is permanent:

```
div.kln89b                   the panel
  div.screen                 the display: everything the screen reader reads
    div.glow                 the current full page: NullPage, or MainPage
  PanelXmlErrorPage          plain HTML beside the display
  ErrorPage
```

`MainPage` renders the frame:

```
MainPage
  StatusColumn               6 cells by 4 rows, at column 0
  divider                    the glyph | in column 6 of every row
  page area                  16 cells by 4 rows from column 7: the top of the page stack
  overlay                    23 cells by 4 rows: the top of the overlay stack
  page bar                   below the text rows, at the dot column of the page type
```

While the overlay shows, the status column, the divider, the page area and the page bar are hidden.

## UI 1. Page model

- **`pages/Page.tsx`** has `UiElement` (`children`, `tick(blink)`, `render()`), `UIElementChildren` (named children,
  `walk`, `getallFlat`, `forList`), `NO_CHILDREN`, `Page` (a full screen: `NullPage` or `MainPage`) and `PageProps`, in
  the KLN 90B's shape without its left and right pairs: one cursor, one page area.
- **`pages/FourLinePage.tsx`:** a page of the page area, 16 cells by 4 rows, rendered from the top left cell of the
  page area (`SixLineHalfPage` on the KLN 90B). It names its `pageType` and `pageNumber` (null for a page outside the
  page types and for ACT), its `children` and its `cursorController`, and has `numPages` and `currentPage` for a page
  of several screens. The base class passes CRSR, CLR and ENT to the cursor controller. A page overrides
  `innerLeft`/`innerRight` (the knob with the cursor off, on a pushed page), `scanLeft`/`scanRight` (the pulled knob),
  `hasPageBar` (docs/font.md lists the pages without a bar) and `statusRow` (UI 4). `redraw()` is where a page
  changes its DOM, in a tick.
- **`pages/FullScreenPage.tsx`:** a page over the whole screen, 23 cells by 4 rows (`SixLinePage` on the KLN 90B).
  No full-screen page exists yet; the tests use test pages.
- **`pages/MainPage.tsx`:** the screen of the running unit. It keeps:
    - a **page stack** (`PageStack`) of `FourLinePage`s. Element 0 is the base page, the page of the page tree the
      knobs select. `pushPage` shows a page outside the tree over it until `popPage`.
    - an **overlay stack** (`OverlayStack`) of `FullScreenPage`s, with `pushOverlayPage`, `popOverlayPage` and
      `getOverlayPage`. While a full-screen page shows, the status column, the divider, the page area and the page bar
      are hidden, not covered.
    - **The pop rule.** A pushed page that does not handle a knob with the cursor off is popped, and the knob acts on
      the page beneath (the KLN 89 trainer, as the KLN 90B's MainPage notes). The pulled inner knob goes only to the
      page's scan handler and never pops a page (a working assumption). A knob never pops a full-screen page.
    - **`setPage(page)`** makes a page of the tree the base page from the next tick: the pages pushed over the old
      one are popped and destroyed, and the tree controller takes the new page, so that the knobs step the tree from
      it. A page outside the tree throws.
    - A popped page is destroyed, and so is every page of both stacks at a power-off.
- **`pages/NullPage.tsx`:** the dark screen of a unit that is off.

## UI 2. Page selection and input dispatch

`pages/PageTreeController.ts` is a copy of the KLN 90B's controller over `FourLinePage`. A `PageTree` is a list of
groups, the page types in the order of the bezel (`PAGE_TYPES` in `src/Screen.ts`), each a list of page classes.
`movePage` steps the outer knob through the groups and wraps between OTH and APT (3-12); `moveSubpage` steps the inner
knob through the pages of a group, and through the screens of a page of several screens, and wraps inside the group.
Each group remembers the page it was left on until the power-off, when `MainPage` and its controller go. A slot is
found by `instanceof`, so every slot is a class of its own.

`pages/PageTrees.ts` has the one tree, `PAGE_TREE`, which `buildPageTree(props)` returns; later sessions take out the
pages the aircraft does not have. Its table `SLOTS` names every page of every type and the roadmap session that
builds it. **Every slot is a placeholder so far:** `placeholderPage(type, number, session)` in
`pages/PlaceholderPage.tsx` is the factory that returns a class per slot. A placeholder shows one cyclic field in row 3
of the page area, `>Not built yet` and `>Session NN`, and keeps its choice in `memory.placeholderChoice`. **A session
that builds a page replaces the placeholder in `SLOTS`/`PAGE_TREE` with its page class;** the factory and
`PlaceholderPage.tsx` go with the last placeholder.

**`MainPage.onInteractionEvent`** while the frame shows:

| Event | Cursor off | Cursor on |
|---|---|---|
| CRSR | `page.cursorPressed()`: the cursor goes on, if the page has a field | the cursor goes off |
| Outer knob | Base page: the next or previous page type. Pushed page: popped, and the knob dispatched again | The next or previous field |
| Inner knob | Base page: the next or previous page of the type. Pushed page: its `innerLeft`/`innerRight`, or popped and dispatched again | To the field |
| Inner knob, pulled | The page's `scanLeft`/`scanRight`; nothing handles it yet | As the pushed knob |
| CLR | `page.clear()`: nothing handles it | To the field |
| ENT | `page.enter()`: nothing handles it | To the field |
| MSG, OBS, ALT, NRST, Direct-To, the GPS APR switch | Not handled | Not handled |

ENT runs async: its promise goes to `reportErrors`, so that an error of it reaches the error page.

While a full-screen page shows, it takes every event: its cursor takes the knobs, with its cursor off the knobs do
nothing but the pulled knob's scan handler, and CRSR, CLR and ENT go to it.

## UI 3. The cursor and the fields

- **`pages/CursorController.ts`** is a copy of the KLN 90B's; its rules were checked on the KLN 89 trainer and keep
  their comments: the cursor starts on the first field every time, the outer knob stops at the first and the last
  field, ENT moves on only when a field handled it, and a field that turns readonly under the cursor loses it. It finds
  the fields in the order the children are declared; `isField` is duck typing (`"isReadonly" in el`). A page without
  a field has `NO_CURSOR_CONTROLLER`, and CRSR does nothing there.
- **`Field`** (in `CursorController.ts`) is a `UiElement` with the knob, ENT, CLR and `keyboard(key)` handlers, the
  states `isFocused`, `isEntered` and `isReadonly`, and `isEnterAccepted`/`isClearAccepted`. Knob and CLR handlers
  return whether they handled the event; ENT returns an `EnterResult`. `keyboard` returns false everywhere until
  session 4.
- **The fields so far:**
    - `controls/displays/TextDisplay.tsx`: readonly text. A change of `text` shows in the next tick.
    - `controls/selects/CyclicField.tsx`: texts of one width with the marker `>` in the cell before them (3-17). With
      the cursor on it, CLR steps to the next text and wraps. The marker is outside the underlined element (the
      trainer, NAV 1). The page passes the index and a callback, so the choice lives where the page keeps it.
    - `controls/Button.tsx`: a prompt that accepts ENT, so that the ENT prompt flashes while the cursor is on it. Only
      the tests use it so far.
- **The cursor's look** (`controls/FieldLook.ts`). A field draws the cursor on the element that holds its text, by
  classes only, so that its text never changes (`showFieldLook`). With the cursor the field is `underlined`. On the
  dark tick its page's `CursorLook` decides: `UnderlineStaysLit` on a `FourLinePage`, where the characters go dark and
  the underline stays (the class `underline-only`), and `AllDark` on a `FullScreenPage`, where the underline goes dark
  too (`underlined` with `blink`). The page class has `cursorLook`, and each page passes it to its fields.

## UI 4. The status column (`controls/StatusColumn.tsx`)

Six cells by four rows left of the divider (3-8). `MainPage` builds it with the page shown in the page area; it ticks
under a full-screen page too, hidden, so that a scratchpad message runs out.

- **Rows 1 and 2:** the invalid distance and the invalid ident, fixed until session 8.
- **Row 3:** two cells for a prompt, then the mode, ` Leg` until session 13. The prompt is chosen in this order:
    1. the **message prompt**, in reverse video, while `messagePrompt` (`MessagePromptEvents`) is `flashing` or
       `steady`. It is a state kept in the bus cache, so the column takes the last one published, also one published
       before the main page existed. Nothing publishes it yet; whoever does (the message handler of session 8) must
       publish `off` at a power-off. That it wins over the ENT prompt is a working assumption.
    2. the **ENT prompt**, flashing, while the field under the cursor accepts ENT.
    3. two blanks.
- **Row 4:** the page's own row (`FourLinePage.statusRow`) when it gives one, which NAV 4 will need; otherwise
  `*CRSR*` while the cursor is on; otherwise the page id, `pageId(type, number, numPages > 1)` of `src/Screen.ts`:
  the type, a blank or `+`, the number, left aligned in six cells (3-11). A page without a type shows a blank row.
- **The scratchpad.** `showScratchpad(bus, message)` publishes a message of one or two lines of at most six cells;
  it throws on a longer line or on a character the font lacks as text. The column shows it from the next tick for
  `SCRATCHPAD_TICKS` display ticks (5 s, 3-11) in reverse video over rows 3 and 4, each line centered with the odd
  blank on the right. A message of one line stands on row 4 with row 3 blank (a working assumption). The event is not
  cached, so a column built after a power cycle never shows an old message. Nothing publishes one yet.

## UI 5. The screen

Read [docs/font.md](font.md) for the dot grid, the glyphs and the font files. `src/Screen.ts` holds the grid
constants (`COLUMNS`, `ROWS`, `STATUS_COLUMNS`, `PAGE_COLUMNS`, `PAGE_AREA_COLUMN`, the dot size), `PAGE_TYPES`,
`pageBarColumn`, `pageId` and `isTextCharacter`; the components build the elements.

- **The DOM contract.** Every piece of text stands in an element with `data-row` and `data-column` of its first cell;
  `KLN89B.scss` places the element from the same two attributes, and the screen reader of the tests reads them. A
  newline or a `<br>` starts the next row at the element's column. A positioned element is never inside another one.
- **Nothing covers.** Two visible elements never share a cell: text has no background, so both glyphs would light
  up. Whoever shows something else in a cell hides what is there.
- **Hiding is by the class `d-none` only,** never by an inline style or the `hidden` attribute.
- **One font class per element.** The four fonts of the cells have the same characters, and a class picks one:
  none for the glyphs, `inverted` for reverse video, `underlined` for the cursor, `underline-only` for the cursor's
  dark phase on the page area. The map font (`map`) is for the NAV 4 map of session 12. An element carries at most one
  of these classes.
- **Flashing** is by class on the dark tick (`blink` is true): the class `blink` makes an element's text dark, and a
  field changes its font class (UI 3). The cursor, the ENT prompt and the message prompt flash on this one clock. The
  text of a flashing element never changes.
- **The page bar** is a glyph (`PAGE_BAR`) in an element of the class `page-bar` below the text rows; `MainPage` sets
  its left edge to the dot column of the page type and hides it for a page without a bar.
- **Characters.** One character is one cell. Special glyphs are written as `\u` escapes in source and tests
  (docs/font.md lists them).

## UI 6. The error pages

`controls/ErrorPage.tsx` and `controls/PanelXmlErrorPage.tsx` are copies of the KLN 90B's with the KLN 89B's name,
version and report address. They are plain HTML beside the display, not the dot matrix, because they speak to the
aircraft developer, and the screen reader never reads them. They show at once when their event comes:

- `ErrorPage` shows an `error` published on the bus: by `KLN89BCore.init` (shown only if it comes after
  `pageManager.Init` built the container, Core 1), by `KLN89BCore.onInteractionEvent`, by the power callbacks
  `onPowerOn` and `onPowerOff` of `KLN89BCore`, by a tick of the `TickController` and by `reportErrors` for ENT. The
  power callbacks catch and publish their errors themselves, because the power supply calls them from its handler of
  the bus, and the SDK's `EventBus` only logs what a handler throws. OK closes it; "OK and suppress" keeps later
  errors hidden.
- `PanelXmlErrorPage` shows the problem lines of the aircraft configuration (Core 5). The unit runs on with the
  defaults, so OK only closes it.

# Part 3: Tests

The tests run with Vitest in two stages, projects of `vitest.config.mts`; `test/setup.ts` installs the core's fakes
of the sim's globals (`@klncore/testing/sim/`) for both:

- **unit** (Node): `test/unit/`. The identity of the instrument, the H events, the hardware, the grid, the
  stylesheet, the fonts and their document, the settings, the page tree, the cyclic field and the volatile memory.
- **render** (happy-dom): `test/render/`. A booted unit on the fake clock, its screen read by position.

The flight stage comes with session 8. A behavior gets its test at the cheapest stage that sees it. The core's own
classes are tested in `klncore`.

**The harness** (`test/harness/`):

- **`boot.ts`:** `bootUnit(options)` boots a `KLN89BCore` that is off, on the fake clock, with options for the
  `panel.xml` (default `MINIMAL_PANEL_XML`, the unit's instrument without a key), the storage as an earlier session
  left it, the ATC model (default `TEST`) and a hook before `init`. It throws when the boot published an error. It
  returns a `HeadlessUnit`: the core, the front panel, the screen, `ticks(count)` to advance by display ticks,
  `storage()` and the published `errors`. The unit is torn down when the test ends.
- **`render/screen.ts`:** `Screen` reads the display (`.kln89b > .screen`) by position. `text()` gives the four rows
  of 23 characters; `mask()` the same shape with `.` normal, `U` underlined, `u` the underline alone, `I` reverse
  video, `M` the map font and `B` dark; `pageBarColumn()` the dot column of the page bar, or null. It throws on what
  the stylesheet cannot place or the pilot cannot see as the reader does: a cell written twice, an element with two
  of the four font classes (UI 5), a positioned element without both attributes, off the screen or inside another,
  text past the last row or column, text outside a positioned element, and text hidden by other means than `d-none`.
  It is plain DOM code without imports, so that the sim debugger can run it in the sim one day.
- **`FrontPanel.ts`:** the power knob, the seven buttons, CRSR, the GPS APR switch, the two knobs by clicks, and
  pulling and pushing the inner knob, each sending the event of `src/HEvents.ts`. It advances no time.
- **`pages.ts`:** `poweredUnit()` boots and powers on a unit and returns it with the props, `mainPage(unit)`,
  `showTestPage` and `showOverlayTestPage`, and test pages outside the tree (`FieldsTestPage`, `ScanTestPage`,
  `NoFieldTestPage`, `ScreensTestPage`, `StatusRowTestPage`, `NoBarTestPage`, `InnerKnobTestPage`,
  `FullScreenTestPage`, `FullScreenFieldsTestPage`).

# Working assumptions

Neither the guide nor the trainer settles these. Each is taken from the KLN 90B or chosen, and marked as an
assumption in the code:

- The ride-through of a power loss for 1.5 s, from the KLN 90B's maintenance manual. It comes with the shared
  `PowerSupply`; no source says the KLN 89B has it.
- The display tick of 250 ms and the calculation tick of 1 s, the KLN 90B's.
- The flash: lit for three display ticks and dark for one (0.75 s and 0.25 s), against the trainer's 0.85 s and
  0.25 s.
- A scratchpad message of one line: centered on row 4 with row 3 blank. The trainer has shown only messages of two
  lines.
- The message prompt wins the prompt cells over the ENT prompt. Session 8 checks both in the trainer when it has
  messages.
- NAV 1 is the first page after a power-on, until session 8 has the active waypoint.
- The choice of a cyclic field survives a page change. The guide does not say; NAV 1 would be awkward otherwise.
- The pulled inner knob never pops a pushed page: the trainer evidence of the pop rule covers the outer and the inner
  knob only.
