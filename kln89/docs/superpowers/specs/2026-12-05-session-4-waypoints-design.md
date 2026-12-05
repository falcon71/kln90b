# Session 4: data entry, the VOR, NDB and INT pages, keyboard input

The design of block 4 of [the roadmap](../../roadmap.md), brainstormed with the maintainer on 2026-12-05 on the
branch `kln89-session4-waypoints`. Page numbers are pages of the KLN 89/89B Pilot's Guide. "The trainer" is the
block "2026-12-05, session 4 of the KLN 89" of [the trainer record](../../../../docs/kln89-trainer-record.md) unless
another date is given. Columns are cells of the whole screen, 0 to 22; the page area is cells 7 to 22.

## 1. Intent

The pilot can call up any VOR, NDB or intersection of the database by its ident or by scanning, sees it on the pages
VOR 1 and 2, NDB 1 and 2 and INT 1 and 2 as the real unit shows it, can give the unit its position by an ident, and
can type with the PC keyboard. This is the first session with waypoints: every later session that enters an ident
(Direct To, the flight plans, the calculator pages) uses the editor, the approval and the Duplicate Waypoint page
built here, and every later editor implements `keyboard(key)` as the ones here do.

## 2. Goals, non-goals, anti-goals

**Goals**

- VOR 1, VOR 2, NDB 1, NDB 2, INT 1 and INT 2 replace their placeholders.
- The ident of a waypoint page is entered with the knobs and fills in the first matching ident of the page's type;
  the page follows every click, without ENT.
- Scanning with the pulled inner knob: the whole list with the cursor off, the idents of a typed prefix with the
  cursor on.
- The untyped ident field (`WaypointEditor`) with the fill-in over all types, the two-step approval with ENT on the
  waypoint's page, and the Duplicate Waypoint page. Its users in this session: the ident of SET 1, `WPT:` of the
  Initialization page, `Ref` of INT 2.
- SET 5, kept over a power cycle.
- Magnetic bearings by the unit's own model (`KLNMagvar` in the core), also for the reference of the Initialization
  page.
- Keyboard mode, and `keyboard(key)` on every field that exists after this session.
- The last waypoint of each type is kept over a power cycle (the trainer record, "last viewed waypoint").

**Non-goals**

- **Search by name** (3-24 to 3-26). The maintainer, 2026-12-05: the sim has no search by name, a cache of every
  facility is impractical, and the KLN 90B has the same limit. The names of VOR 1 and NDB 1 are text the cursor
  skips, although the real cursor stops on every name character. This is a deliberate departure and goes into
  CLAUDE.md; block 5 of the roadmap loses the search by airport name and city for the same reason.
- The nearest lists in front of the scan lists (session 7). Until then the scan stops at the first waypoint of the
  list.
- The creation of a user waypoint from an unknown ident (session 6).
- The airport and user waypoint pages (sessions 5 and 6); the approval of such a waypoint shows the placeholder.
- The arrow of the active waypoint in cell 7 (session 8); the cell is kept free.
- The manual magnetic variation (session 13). The KLN 89 passes none.

**Anti-goals**

- A control with one branch per use. The page ident (no ENT, one type) and the untyped field (approval, all types)
  are two classes.
- A KLN 90B text or rule carried over without evidence in the guide or the trainer.
- A change of the KLN 90B's behavior by a cut or a move.

## 3. Evidence

- Guide: 3-13 to 3-16, 3-21 to 3-24, 3-53 to 3-55, 2-1 to 2-4, 3-6, 3-19, appendix C.
- The trainer block of this session (layouts by the dot, cursor stops, scan ends, SET 5, the approval, the Duplicate
  page, `WPT:`, `Ref`), and the earlier blocks of 2026-10-07 to 2026-10-16 and 2026-11-26/28 on ident entry.
- The videos of a real KLN 89 (`vor.md`, `ndb.md` of the index) for the fill-in and the dashed page.
- Not shown by any source, so calls of this design (section 11): `Dup Ident` on a waypoint page, a Duplicate page with
  more than three rows, and the pages without a position fix.

## 4. Approaches

1. **Chosen: the KLN 90B's structure, its engine moved to the core.** `Text`, `DatabaseVor`, `Scanlist` and
   `NearestVorSearch` move as they are; `KLNMagvar` is cut and moved; the pages, the selectors, the editor, the
   approval, the Duplicate page and the keyboard service are the KLN 89's own classes under the KLN 90B's names.
   Whoever knows one unit finds the other, and the engine exists once.
2. *One ident control for both uses.* Rejected: the page ident follows the knob without ENT inside one type, the
   untyped field waits for an approval over all types. One class would be two branches (root CLAUDE.md), and the
   KLN 90B separates `WaypointSelector` and `WaypointEditor` too.
3. *The KLN 89's own small magnetic model now, the move in session 13.* Rejected: written twice, and the cut of
   `KLNMagvar` would still be needed then.

The maintainer handed the choice to the proposal (2026-12-05).

## 5. Stage 1: the core

Each bullet is one commit that changes no behavior; the KLN 90B's tests pass unchanged but for import paths, and
the tests of a file move with it.

- **Move** `data/Text.ts` → `klncore/src/data/Text.ts`.
- **Move** `data/navdata/DatabaseVor.ts`.
- **Move** `data/navdata/Scanlist.ts` (it imports only the SDK, the core and `DatabaseVor`). Its stress test moves
  too if it needs nothing of the KLN 90B's harness; otherwise it stays and says why.
- **Move** `data/navdata/NearestVorSearch.ts`. Its owner `NearestUtils` stays in the KLN 90B.
- **Cut** `KLNMagvar` in `kln90b`: it takes `position: () => LatLonInterface` in place of `Sensors`, and in place of
  `NavPageState` a small state it declares itself:

  ```ts
  export interface MagvarState {
      userMagvar: number;                      // read and reset to 0 by the tick, as today
      obsWaypoint(): LatLonInterface | null;   // the active waypoint while the unit is in an OBS mode, else null
  }
  ```

  The KLN 90B passes an adapter over `memory.navPage` built in `KLN90BCore`. `isMagvarValid` keeps its rule (5-44 of
  the KLN 90B, #190).
- **Move** `KLNMagvar.ts` and `MagvarCoverage.ts`. Comments name the guide of each page number.

Additions in the core, each with its test in `klncore`:

- **`Scanlist` within a prefix.** The pages need "the next ident that starts with this prefix, or none". If
  `getNext` plus a check of the result's ident is enough, nothing is added; the builder decides after reading the
  list's speed jumps (a jump may leave the group, and the page must then land on the group's last or first entry).
- **`MemoryFacilityClient`** needs nothing new.

The KLN 89 builds only the VOR, NDB and INT lists until sessions 5 and 6 add the other two. The class `Scanlists`
builds all five in its constructor, so the unit builds its `FacilityLoaderScanlist`s itself if the class is
exported after the move, or `Scanlists` takes the list of types to build (a commit of its own in the core after the
move). Each list's `init()` is called at power-on and runs in the background. The KLN 90B holds its Turn-On page
until the lists are ready; the KLN 89 has no such gate (a flight that starts with the engine running shows the frame
at once), so:

- Until a type's list has answered and its first waypoint is loaded, the type's pages show a blank ident and the
  dashes of an unknown ident, and the scan does nothing.
- A saved last waypoint that no longer loads falls back to the list's first entry. An empty list leaves the dashes.
- A rejected `init()` goes to `reportErrors`, as every async failure of the unit does.

## 6. Stage 2: the KLN 89's wiring

- `PageProps` gets `scanlists`, `magvar` (`KLNMagvar`) and `nearestVor`: a small class of the KLN 89
  (`data/navdata/NearestVor.ts`) with `find(lat, lon): Promise<VorFacility | null>`, which starts its VOR session at
  the first call (the boot does not wait for the facility database) and runs the core's `NearestVorSearch` over it.
  Radius 1000 NM (#207; trainer 2026-10-16) and the KLN 90B's filter of `NearestUtils`: VOR, VOR-DME and VORTAC,
  so no DME-only station becomes a reference.
- `KLNMagvar` joins the calculation tick after the receiver. Its position is the receiver's.
- `ReferenceAirportSearch` takes `KLNMagvar` and uses `getReferenceMagvar` and `trueToMag` in place of the SDK call.
- **Volatile memory:** per type the waypoint page's state (the facility or the typed ident without a match, the
  last match as the scan's start), and the bearing line's choice (`To` or `Fr`) per page that has one. Reset at a
  power-on, except what the setting below restores.
- **User settings:** `defaultFirstCharacter` (default `A`), and `lastVor`, `lastNdb`, `lastInt` (the ICAO of the
  last waypoint shown, saved format V2 as the KLN 90B does; empty at first). `Storage.test.ts` gets its cases. On
  empty settings a page starts with the first entry of its scan list.
- **Page tree:** `VorPage`, `NdbPage`, `IntPage` take the slots 1 and 2 of their types as one class with two
  sub-pages each, if the tree allows one class for two slots; otherwise a class per slot over a common base. `Set5Page`
  takes slot 5 of SET.

## 7. Stage 2: the controls

### The ident cells

Both ident controls share the rules of a cell (trainer 2026-10-15; this session's block):

- First cell: `A` to `Z`, then `0` to `9`, wrapping, no blank. Later cells: the same with a blank between `9` and
  `A`.
- Every click looks for the first ident that starts with the cells up to the cursor and fills the cells after it;
  without a match the cells after the cursor go blank. A blank cell searches nothing.
- Where an entry starts with the SET 5 character, the first click gives it clockwise and the character before it
  counter-clockwise (`9` for `A`, `J` for `K`). The two controls differ in when that is (the trainer): the
  **selector** of a waypoint page does so only on an empty ident and otherwise steps from the character shown; the
  **editor** of an untyped field does so on every first click of an entry, also when it shows an ident (SET 1,
  `WPT:`, `Ref`), and the ident shown is dropped. So the rule is the control's, not the cell's.
- The outer knob moves the cursor cell by cell and stops at the first and the last cell.
- `keyboard(key)`: a letter or a digit sets the cell under the cursor as a click would, with the fill-in, and the
  cursor moves one cell right (not past the last). A key the cell does not offer returns false.

### `WaypointSelector` and `VorSelector`, `NdbSelector`, `IntersectionSelector` (the page ident)

- Searches only its type; the VOR selector only VORs `isInDatabase` accepts.
- Each cell is a cursor stop of its own, one underlined cell, of which only the character flashes
  (`CursorLook.UnderlineStaysLit`). No `Ent` prompt, and ENT does nothing (#354).
- Every change is given to the page at once: a facility, or the typed ident when nothing matches.
- When a second waypoint of the type has the ident shown, the scratchpad shows `Dup` / `Ident` (C-1), once per
  change to such an ident. The selector shows the nearer one to the present position first (a call, section 11);
  the other is reached by the scan. *As built (2026-12-05):* the message comes when an entry by the knob or a key
  lands on such an ident, not when a scan step does (section 11).
- With the knob pulled and the cursor on cell *n*, the cells from *n* to the field's end are underlined and flash
  together, and the scan runs within the idents that share the cells before *n*; it stops at both ends of the
  group. On cell 0 that is the whole list. Pushing the knob in leaves the waypoint and a one-cell cursor on cell
  *n*.

### `WaypointEditor` (the untyped field)

- One cursor stop of five cells. Closed it shows the value or blanks. An open entry shows the cursor cell in reverse
  video and the others underlined; the flash darkens all but the cursor cell (trainer 2026-12-04).
- Fill-in over all types the unit has pages for or will have: the first ident in alphanumeric order (3-14), digits
  first; of equal idents no particular one. The trainer's cross-type order is not alphabetical; that is taken for
  its own index (section 11). *As built (2026-12-05):* the fill-in reads the first 100 answers of the sim's search
  over all types and sorts them itself (section 11), and it skips every facility of a type the unit has no page for
  (a runway, a visual point): only airports, VORs, NDBs, intersections and user waypoints fill in
  (`data/navdata/WaypointTypes.ts`).
- ENT while open: look the ident up exactly (`findNearestFacilitiesByIdent`, the present position, VORs filtered by
  `isInDatabase`). *As built (2026-12-05):* the look-up is filtered to the same types as the fill-in, and a facility
  of another type that reaches the approval does nothing (the entry stays open). ENT during a fill-in that has not
  answered waits for it and looks up the filled ident, because the real unit's fill-in is immediate; a click, CLR,
  CRSR or a power-off during the wait end it with nothing.
    - One result: go on with it.
    - Several: the Duplicate Waypoint page, then go on with the chosen one.
    - None: what the owner chose by an option that names the behavior: `'creation'` (SET 1, `Ref`; nothing happens
      until session 6 builds it, the entry stays open) or a callback of the owner (the Initialization page, which
      shows `NoSuch` / ` Wpt` itself, section 8).
- "Go on" is again the owner's option: `approval: true` pushes the `WaypointConfirmPage` (SET 1, `Ref`);
  `approval: false` gives the waypoint to the owner at once (`WPT:`).
- CLR while open closes the entry and the old value returns. CRSR does the same and turns the cursor off.
- `isEnterAccepted()` is true while the entry is open.
- *As built (2026-12-05):* the option `empty` gives the five cells of the closed field without a value (default five
  blanks), so that `Ref` of INT 2 keeps its underscores. The options (`WaypointEditorOptions`) are `value`, `empty`,
  `entered`, `approval`, `unknown` and `duplicates`; the field's place on the screen is not one of them (the final
  review of session 4 removed `row` and `column`, which nothing read).

### `WaypointConfirmPage`

A page pushed on the page stack that shows page 1 of the waypoint's type (VOR 1, NDB 1, INT 1; the placeholder for
an airport or a user waypoint) for the given facility, whatever sub-page that type was last on.

- The ident stands in reverse video over the type's whole ident field and flashes as a block; `Ent` flashes; the
  page id is the page's own and the page bar stands under its type.
- ENT approves: the page pops and the editor's callback gets the facility.
- CLR pops; the editor closes with its old value and the cursor stays on it.
- The inner knob turns to the waypoint's other page; the approval stays.
- The outer knob ends the approval and the entry and shows the next page type counted from the approval's type,
  cursor off. CRSR ends both and leaves the unit on that waypoint's page of the tree with the cursor on its ident.
  Both make the waypoint the type's current one.
- The approved waypoint does not become the current one of its type's page (a call; not checked).

### `DuplicateWaypointPage`

Pushed on the page stack; resolves a promise with the chosen facility or null.

```
|BAE   Typ Area  |   ident from 7, Typ 13-15, Area 17-20
| 2  1 USR    ?  |   count right aligned to 8, row number 11, type 13-15, area 17-19, ? 20
|    2 VOR USA?  |
|                |
```

- Rows nearest first. Types `APT`, `VOR`, `NDB`, `INT`, `USR`. The area is the three-letter country of appendix D;
  it needs the KLN 90B's `CountryMap`, which **moves to the core** if the KLN 89's abbreviations are the same list
  (the builder compares appendix D of both guides), and is copied otherwise. A user waypoint has no area.
- The cursor covers cells 10 to 20 of one row and flashes as a prompt (`AllDark`). The outer knob moves it and stops
  at both ends; with more than three waypoints the list scrolls under it (3-16; a call in its details). The inner
  knob and CRSR do nothing.
- Status column: `*CRSR*`, no page bar; `Ent` flashes.
- ENT gives the row's waypoint to the editor, which goes on as above. CLR resolves null; the editor closes with its
  old value. A CLR on the approval that follows returns to the owner's page, not to this page.

### `BearingField` and the displays

- `BearingField`: `>` and six cells (`359°To`), one cursor stop. CLR toggles `To` (magnetic bearing to the
  waypoint, by the variation at the present position) and `Fr` (magnetic radial from it, by `getReferenceMagvar` of
  the waypoint), 3-17. The bearing is three cells, blank padded. It builds on `CyclicField` if that fits.
- The distance: four cells, one decimal below 100 and none from 100 on, clamped at 9999, then the unit of SET 8 from
  `unitFormat`, ending in cell 20.
- `UnitFormat` or a file beside it gets the formats of a latitude (`N 43°07.01'`) and a longitude (`W 88°17.06'`,
  degrees blank padded) for display.
- Without a position fix the line reads `>---°To ----nm` (a call).

### Keyboard on the fields of sessions 2 and 3

`Editor.keyboard` takes a key for the active part when one of the part's values starts with it or is it, as the
KLN 90B's editor does, and opens a closed entry on part 0; the builder reads `kln90b/src/controls/editors/Editor.tsx`
and carries the rule over to the KLN 89's part model. `KnobSelect`, `ZoneSelect` and `CyclicField` take a key that
is the first character of one of their texts and choose the next such text. `Button` takes none. The SET 5
character and the satellite number of OTH 2 take the keys of their value.

*As built (2026-12-05):*

- `CyclicField` takes no key: CLR cycles it (the session's ruling). `BearingField` and the Duplicate list take none
  either.
- `Editor.keyboard`: a closed editor opens on part 0 only when part 0 takes the key. The active part keeps the keys
  typed into it; a key that continues them to the start of a value takes that value. A letter that does not continue
  them gives the next value after the one shown that starts with it (`M`, `M`: MAR, MAY). A digit that does not
  continue them is refused (the session's ruling; `3` `3` on the day stays 30), and a first digit gives the first
  value that starts with it (`1` on the hours: 10). A part whose cells are all typed passes the cursor to the next
  part; on the last part, which keeps the cursor, the next key types the part again from its first cell.
- OTH 2's satellite number: any digit toggles the deselection, as one step of the inner knob does (a call, section
  11); the number itself cannot be typed.

## 8. Stage 2: the pages

Layouts by the trainer. Row 0 of each: the arrow cell 7 (blank), the ident from cell 8.

```
VOR 1   | BAE     116.40 |   frequency 16-21 (re-read on the trainer), MHz with two decimals
        |BADGER          |   name from 7, 14 cells
        |   N 43°07.01'  |   10-20
        |   W 88°17.06'  |
VOR 2   | BAE            |
        |Mag Var  E  2°  |   E/W 16, value right aligned to 19
        |                |
        |>315°To 25.0nm  |
NDB 1   | AIG        347 |   whole kHz, right aligned to 21
        |ANTIGO          |
        |   N 45°09.52'  |
        |   W 89°06.83'  |
NDB 2   | AIG            |
        |                |
        |                |
        |>344°To  149nm  |
INT 1   | ADAME          |
        |   N 41°58.15'  |
        |   W 87°39.62'  |
        |>177°To 53.7nm  |
INT 2   | ADAME          |
        | Ref:    ORD    |   field 16-20
        | Rad:    93.7°  |   right aligned to 19
        | Dis:   11.0nm  |   right aligned to 18, unit of SET 8
```

An ident without a match: the typed characters, and dashes for the rest: `---.--` (VOR frequency), 14 dashes for
the name, `- --°--.--'` and `----°--.--'`, `Mag Var  ----°`, `>---°To ----nm`, `Ref:    _____` with the
underscore glyph, `Rad:   ---.-°`, `Dis:  -----nm`. The NDB frequency dashes as `----.-` in cells 16 to 21 (the trainer, re-read). Leaving the page,
also to the type's other page, brings the last real waypoint back.

- **`WaypointPage`** is the base: the facility or the typed ident from the memory, the selector, the scan handler
  (the KLN 90B's, with its speed-up) over the type's scan list, the saving of the last waypoint.
- **Cursor stops:** the ident cells on both pages of a type; then the bearing field on VOR 2, NDB 2 and INT 1; then
  `Ref` on INT 2. The names are no stops (section 2).
- **Scan with the cursor off:** `scanLeft`/`scanRight` step the list from the waypoint shown, or from the last match
  when the ident has none (#202). It stops at both ends.
- **VOR 2:** the station's published variation, east or west and whole degrees.
- **INT 2:** `Ref` is the nearest VOR to the intersection, searched when the intersection changes and shown when the
  search answers (no 8 s wait as on the KLN 90B: the trainer shows it at once; dashes until the answer). An approved
  `Ref` may be any waypoint; it holds while the page stays and is forgotten when the sub-page, the intersection or
  the page type changes. `Rad` is the magnetic radial from the reference by `getReferenceMagvar`, one decimal; `Dis`
  one decimal. While the entry is open `Rad` and `Dis` show dashes. No VOR within the radius: dashes.
- **`Set5Page`:**

  ```
  |Default First   |
  | Character of   |
  |Wpt Identifier  |
  |   Entry: A     |   cell 17
  ```

  One field, `A` to `Z` then `0` to `9`, wrapping, set at once without ENT.
- **SET 1** (3-19): the ident field in cells 16 to 20, the first cursor stop, with approval and `'creation'`. The
  approved waypoint's position fills the latitude and the longitude, the ident stays shown and the cursor goes to
  `Ok?`. After `Ok?` or cursor off the ident is blank again.
- **Initialization page** (3-6): `WPT:` in cells 6 to 10, the stop between the zone and the latitude, without
  approval. An accepted waypoint sets the position as an entered coordinate does, the field keeps the ident, the
  reference is searched again and the cursor goes to `Ok?`.
    - *Unknown ident.* The page has no status column, so it draws the message itself, as the trainer shows it:
      `NoSuch` over ` Wpt  ` in reverse video in cells 0 to 5 of the latitude and the longitude row. While it shows,
      the latitude and the longitude are hidden (`d-none`; nothing covers), and the rest of both rows stays. It goes
      with the next input of any control, not by time (the trainer: still there after 20 s), and the entry closes
      with the last accepted ident. *As built (2026-12-05):* "any control" is every event of the unit's own controls
      but the power knob: the knobs, the pull and push of the inner knob and its turns while pulled, CRSR and every
      button, MSG among them (`CONTROL_EVENTS` of `MainPage.tsx`). An event of another instrument, one the unit does
      not know, the keyboard toggle and the GPS APR switch do not end it (the final review of session 4). The input
      then acts as it would without the message (`FullScreenPage.beforeControl`).
    - *Duplicate ident.* The page is an overlay, so the list it opens is an overlay too:
      `StartupDuplicateWaypointPage`, a full-screen class of its own over the list control it shares with
      `DuplicateWaypointPage` (two contexts, two classes). Its rows stand in cells 7 to 22 as on the page area, cells
      0 to 6 are blank, and no `Ent` prompt shows. The trainer draws its normal frame with `*CRSR*` there, which
      this unit does not have during the start-up: a call.

## 9. Stage 2: keyboard mode

As on the KLN 90B, with one mode (the maintainer, 2026-12-05).

- **On:** the H event behind a new constant `EVT_KEYBOARD` in `HEvents.ts` (borrowed string
  `KLN90B_RightKeyboard_Toggle`), or a left click on cells 0 to 5 of row 3, where `*CRSR*` stands. Either turns the
  cursor on first if it is off. It needs a page with a cursor.
- **Shown:** `*KYBD*` in place of `*CRSR*`.
- **Not on a full-screen page.** The start-up pages have no status column to show the mode or to click on, and the
  KLN 90B has the same rule (`hasStatusline`). The event does nothing there. Their fields implement
  `keyboard(key)` like every other, and a test calls it through the cursor controller.
- **Off:** the same event or click again, Escape, a right click, any blur of the hidden input, the cursor going
  off, a power-off. *As built (2026-12-05):* a left click while the mode is on does not turn it off, as on the
  KLN 90B, whose code says why: the sim turns repeated Enter keys into left clicks (the maintainer: keep it like the
  KLN 90B). The event turns it off; the click does not.
- *As built (2026-12-05):* the mode cannot start on the approval of a waypoint, which has no cursor, and the event
  and the click do nothing there (no CRSR, which would end the approval); a mode started before continues over the
  approval with `*KYBD*`, so that Enter can approve.
- **Keys:** `PageContainer` owns the hidden input and publishes the key; `KLN89BCore` turns it into events: Enter is
  ENT, Delete is CLR, PgUp and PgDn the inner knob right and left, Home the outer knob right, End and Backspace the
  outer knob left, and a letter, a digit or a numpad digit an internal key event (`KLN89B_Internal_Key:<key>`, the
  unit's own string). *As built (2026-12-05):* no other key is sent, the space bar neither, so the blank of an
  ident cell (section 7) is reached by the knob only.
- **`services/KeyboardService.ts`** routes the key event to the cursor controller of the page shown. The field decides whether the cursor advances (section 7); the service adds no step of its own
  where the field is an ident cell, because the cells are stops of their own on a waypoint page. The builder settles
  the one place for the advance and tests it on both ident controls and one editor.
- The harness `FrontPanel` gets `type(text)` and `keyboard(on)`.

## 10. Tests

At the cheapest stage, each behavior also with an input other than the default (the lesson of sessions 2 and 3).

- **Core, unit:** the moved tests; `KLNMagvar` with the cut state; the prefix scan if the core gets code for it.
- **KLN 89, render:** each page's screen for a waypoint, for an ident without a match, for west and south, for
  distances below 10, below 100 and above, for km; the cursor stops and looks by the mask; the fill-in per click and
  per key; the first click by SET 5 (`A` and another); the scan's ends with and without a prefix; `Dup Ident`; the
  approval's five exits; the Duplicate page (order, ends, scrolling, CLR); SET 1 and `WPT:` with one, several and no
  match; `Ref` and its forgetting; the reference radial by the unit's variation; keyboard mode on and off in each
  way; the storage cases; the last waypoint after a power cycle.
- A throwaway benchmark of the scan lists' build over a large memory database, by the root rule on tick cost; the
  result goes into the plan's close, not into the suite.

## 11. Calls of this design without a source

- The cross-type fill-in is alphanumeric by ident (3-14). The trainer's order (`B` gives the VOR `BAE` before the
  intersection `BADAN`) is taken for its own index.
- `Dup Ident`: nearest first, the other by the scan, the message once per change to such an ident.
- The Duplicate page's scrolling and the count's second digit.
- No fix: `>---°To ----nm`.
- The Duplicate page as an overlay during the start-up.
- An approved waypoint does not change the current waypoint of its type's page, except by the outer knob and CRSR
  exits.
- `'creation'` does nothing until session 6.
- What a waypoint page shows before its scan list has answered.
- How long `NoSuch Wpt` stays on the Initialization page (the trainer's "until the next input" is taken).
- No keyboard mode on the start-up pages.

Added by the build (2026-12-05):

- `Dup Ident` shows when an entry by the knob or a key lands on an ident that several waypoints of the type have, not
  when a scan step does: the guide's figure 3-34 shows it at an entry, a look-up per scan step costs, and the
  trainer cannot show it. If wrong, the scan step gets the check.
- The other waypoint of a duplicated ident is reached by the scan in the list's order (equal idents by their ICAO),
  which may be counter-clockwise from the nearer one.
- Without a fix the duplicate look-up and the look-up at ENT start from the receiver's last known position.
- The count of the Duplicate page stays on the first visible row while the list scrolls.
- OTH 2's satellite number: any digit toggles the deselection, as a step of the knob does.
- The fill-in of the untyped field and of the page ident read the first 100 answers of the sim's search and sort them
  digits first. If the sim cuts a long answer in another order, a digit ident beyond the cut is missed; a sim check
  can settle it.
- ENT waits for a fill-in that has not answered and looks up the filled ident.

## 12. Documents at the close

The roadmap (block 4 done, "Against the plan", block 5 without the name search, "Left for later" emptied of
session 4's entries and filled with what is left: the nearest lists in the scan for 7, the creation for 6, the
airport approval for 5, the arrow for 8, the manual variation for 13), CLAUDE.md (the name search as a departure,
the new props, controls and settings, keyboard mode), `docs/architecture.md`, `klncore/CLAUDE.md` for the moved
files, and the KLN 90B's architecture document where paths changed.

## 13. Left to the builder

- Whether the prefix scan needs code in `Scanlist`.
- One page class for both sub-pages or one per slot.
- Whether `CountryMap` moves or is copied.
- The exact form of `Editor.keyboard` on the part model.
- Where the cursor's advance after a key lives.
- The names of the memory's state types.
