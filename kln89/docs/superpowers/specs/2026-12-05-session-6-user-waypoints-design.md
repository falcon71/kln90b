# Session 6: user waypoints

The design of block 6 of [the roadmap](../../roadmap.md), brainstormed with the maintainer on 2026-12-05 on the
branch `kln89-session6-user-waypoints`. Page numbers are pages of the KLN 89/89B Pilot's Guide. Columns are cells of
the whole screen, 0 to 22; the page area is cells 7 to 22; rows are 1 to 4. "The trainer" is the KLN 89 trainer; its
dated checks are in [the trainer record](../../../../docs/kln89-trainer-record.md), and the check of this session
(2026-12-05, "the check") is added there.

## 1. Intent

The pilot makes waypoints of their own: by latitude and longitude, by radial and distance from another waypoint, or
at the present position. They give one an ident of up to five characters, see it on USR 1 to USR 3, change its
position, write remarks for it, use it as the reference of INT 2 or the position of SET 1, and delete it on OTH 4. The
unit keeps them over a power cycle and a restart of the sim, in its own storage, without touching the KLN 90B's data.
OTH 5 lists every waypoint with remarks and deletes a remark, which until now could not be removed at all. Later
sessions build on this: saving the present position from NAV 2, the arrow of the active waypoint and the refusal to
delete it (session 8), the nearest user waypoints (session 7), and the flight plan number on OTH 4 with the refusal
to delete a waypoint used in a plan (session 10).

## 2. Goals, non-goals, anti-goals

**Goals**

- USR 1, USR 2 and USR 3 replace their placeholders, on the base of the other waypoint pages (`WaypointPage`): the
  page ident, the scan, the type's state in the volatile memory, the last waypoint kept over a power cycle, the
  bearing line. USR 0 shows the creation choices for an ident no user waypoint has.
- The three ways to create a user waypoint on the USR pages (4-30 to 4-35), and the creation started from an ident no
  waypoint has in the untyped ident fields of SET 1 and of `Ref` of INT 2 (4-30 note; the check, Q11).
- A stored waypoint's position changed on USR 1 (latitude, longitude) and on USR 2 (Ref, Rad, Dis).
- The user waypoint scan list, built at every power-on with the others; the approval of a user waypoint on USR 1 to
  USR 3.
- Remarks on USR 3, through the core's store, the same 100 slots as the airports.
- OTH 4, the list of user waypoints, with deletion; OTH 5, the list of waypoints with remarks, with deletion.
- The storage of the user waypoints in the KLN 89's own format under `KLN89B.` keys, up to 500 (2-3).
- The session-6 entries of "Left for later" (section 10).
- **#563, for both units** (the maintainer, 2026-12-05): a remark goes with its user waypoint when the waypoint is
  deleted, and a remark whose database airport no longer exists is dropped without a message (section 9a).

**Non-goals**

- NAV 2's `Save WPT at` (4-31) and the `USR##` name it proposes: NAV 2 is session 8's.
- The arrow of the active waypoint on USR 1 to 3 and OTH 4, and the refusal `Active` / `Wpt` on OTH 4: session 8.
- The flight plan number on OTH 4 and the refusal `Used` / `In Fpl`: session 10.
- The nearest list in front of the user waypoint scan (the check, Q13): session 7, with the nearest lists of the other
  types (already in "Left for later").
- Any change of the KLN 90B beyond #563, and any change of the core's repository.

**Anti-goals**

- Dropping a remark on a call that failed. A remark is dropped only when the facility data base has answered that
  its waypoint does not exist; a rejected or unanswered call keeps it (#563's worry: a navdata load that has not
  finished must not cost the pilot a remark).
- Storing the KLN 90B's way: one setting per slot rewritten for every change in sorted order. With 500 slots that is up
  to 500 writes for one new waypoint.
- A text of our own where the unit shows none.

## 3. Evidence

- The guide: USR 0 to USR 3 (3-56, 3-57), the creation (4-30 to 4-35), OTH 4 and OTH 5 (3-65, 3-66), the messages
  `USR DB` / `Full` and `Remrks` / `Full` (appendix C). Its figures are inexact as always.
- The trainer record: USR 2 in detail (#286, #207, #490 and the two checks of 2026-11-26: the R/D creation order,
  edits of a stored waypoint, the nearest VOR coming back), the delete question of OTH 4 (T22 to T25), the deleted
  waypoint on USR (2026-11-26, #487), the first character of an ident without a blank (2026-10-15), ENT that moves the
  cursor on from the latitude (2026-10-11), the creation from D-> and FPL (2026-10-15, #262).
- **The check of 2026-12-05** (an agent, about two hours; Q1 to Q13), which settles USR 0, the creation forms, the
  cells of every page, OTH 4 and OTH 5, the creation from SET 1 and INT 2, the approval and the scan. Its one gap,
  the USR page without any user waypoint, the maintainer filled from the trainer: USR 0 for the ident `0`, with the
  creation choices; the record of 2026-11-26 shows the same `0` after the waypoint shown was deleted.
- The maintainer, 2026-12-05, in the trainer: OTH 4 without user waypoints shows only its header (a screenshot);
  on an empty OTH 4 or OTH 5 CRSR puts the cursor on row 2, ENT, CLR and the inner knob do nothing, and the outer knob
  moves it to rows 3 and 4; the creation page pushed from SET 1 moves the page bar to USR, and with the cursor off the
  outer knob leaves it to INT or ACT, the normal page order, after which USR shows its old waypoint and everything
  entered is lost; a change of the ident cancels a creation, and going back to the ident brings nothing back.
- The guides on remarks and the data base (#563): neither says what becomes of a remark whose waypoint leaves the
  data base. The KLN 89's messages of a data base update name only the waypoints of flight plans and the active one
  (`WPT _____ Deleted`, `Other WPTs Deleted`, appendix B), and the KLN 90B's guide says nothing either. Nothing
  contradicts dropping such a remark.
- **A trainer defect:** after ENT on a USR 3 remark line the trainer's display freezes, and USR 3 of a waypoint with a
  remark never shows. The remark is stored (OTH 5 lists it). So USR 3 with a remark is built like APT 6, whose remark
  lines the trainer showed (session 5).
- The KLN 90B's SUP page (`kln90b/src/pages/right/SupPage.tsx`) has the same logic on one page: the creation choices,
  the R/D order, the nearest VOR, the creation at the present position.

## 4. The decisions of the maintainer

- **`Present Pos?` without a fix** stores the receiver's last position, as the KLN 90B does (2026-12-05). No source
  shows a unit without a fix; the waypoint look-ups without a fix already use the last position.
- **#563 in this session, for both units** (2026-12-05): a deleted user waypoint's remark is deleted with it, as the
  trainer shows (the check, Q9), on the KLN 89 and on the KLN 90B; a remark whose database airport no longer exists is
  deleted without a message, a case the maintainer expects to be rare. (An earlier answer of the same day, to keep the
  remark, was replaced once the check had shown the trainer's behavior.)
- **USR 0 is a page class of its own,** swapped in for the USR page shown (section 5, approach 1).

## 5. Approaches considered

1. **USR 0 a page class of its own, swapped in (chosen by the maintainer).** `Usr0Page` stands outside the inner
   knob's walk; the page tree holds USR 1 to USR 3. A USR page whose ident loses its match replaces itself with a
   `Usr0Page`, which remembers the page it replaced; an ident that matches again shows that page number. A creation in
   progress lives in the volatile memory, so USR 1 to USR 3 show its forms as the knob turns. The creation started
   from SET 1 or INT 2 is a second page class on the same base, pushed over the field's page, because the same-looking
   question in two flows is two page classes (the maintainer's rule from #380).
2. *A mode inside USR 1 to USR 3:* each page draws the creation choices itself and reports page number 0. No swap, but
   every USR page carries two layouts, and the pushed creation needs its own page anyway. Not chosen.

**Storage.** The KLN 89 gets a small persistor of its own that stores position waypoints only, one fixed slot per
waypoint. Moving the KLN 90B's `UserWaypointPersistor` to the core was considered and rejected: it serializes five
facility types the KLN 89 never makes and rewrites every slot on each change; neither unit would gain.

## 6. The USR pages

The pages share a base, `UsrPage`, on `WaypointPage<UserFacility>`, as the INT pages share `IntPage`: the type `USR`,
the user waypoint scan list, `memory.usrPage`, the setting `lastUsr`, and the ident `UserSelector`, a
`WaypointSelector` of the user type that searches only the user waypoints (the check, Q2: `OSH` and even `O` find
nothing on USR). Each page has the constructor `(props, approval = null)` (section 8).

### 6.1 The type's state

`memory.usrPage` is a `WaypointPageState` with one addition, `creation`: null, or the creation in progress with the
values entered so far (`latitude`, `longitude`, `reference`, `radial`, `distance`, each null until entered). Which
page shows:

| State | Page shown |
|---|---|
| a waypoint | USR 1, 2 or 3 of it, the page number of the type |
| an ident without a match, `creation` null | USR 0 |
| an ident without a match, `creation` set | USR 1: the L/L template; USR 2: the R/D form; USR 3: `No Matching` / `Waypoint` |

- `creation` is set by ENT on `User Pos L/L?` or `User Pos R/D?` and cleared by a creation, by a click on the ident,
  and by leaving the type. Both forms belong to one creation: a latitude and a longitude on USR 1 create the waypoint
  also after `User Pos R/D?`, and the other way round (the check, Q4, Q6).
- Leaving the USR type with the outer knob forgets the typed ident and the creation, and the type shows USR 1 of the
  last waypoint it really showed, as every waypoint page does (`WaypointPage.destroy`; the check, Q2: also a waypoint
  shown only as a fill-in while typing counts, which `lastReal` already does). The page number the type remembers is
  the page USR 0 replaced, so the type comes back on that page number.
- **No user waypoint at all** (the maintainer): the type shows USR 0 for the ident `0`, the creation choices, without
  a message; the KLN 90B's `NO SUP WPTS` has no counterpart. The same when the waypoint shown is deleted (OTH 4), also
  while others exist (2026-11-26, #487). At a power-on the saved last waypoint comes back, or the list's first one
  (the check, Q9: after a relaunch the first waypoint showed); with an empty list the ident `0`.

### 6.2 USR 0 (3-56; the check, Q2, Q3)

```
| 9C    USR at:  |   ident 8-12, `USR at:` 14-20
| User Pos L/L?  |   8-20
| User Pos R/D?  |   8-20
| Present Pos?   |   8-19
```

- **It appears** on the very click that leaves the typed ident without a match, from USR 1, 2 or 3; with the cursor
  off the page id is `USR 0` at once (with the cursor on, the column shows `*CRSR*`). A click that makes the ident
  match a user waypoint again shows it on the page number USR 0 replaced (the check: `9` on a USR 0 from USR 2 showed
  9A's USR 2).
- **The ident cells** keep the page ident's rules (one stop per cell, the first click from the SET 5 character, no
  blank in the first cell), but a click blanks the cells after it, with no fill-in, while there is no match (the
  check). A fill-in that matches shows the waypoint, as on every waypoint page.
- **The cursor** stops on the five ident cells, then on the three prompts; `Present Pos?` is the end, and the outer
  knob from `User Pos L/L?` back goes to the last ident cell. A prompt is a `Button`: underlined over cells 8 to 20,
  the whole of it flashing, and the `Ent` prompt flashes in the status column while one is under the cursor.
- **The inner knob** does nothing on USR 0, with the cursor off as with it on a prompt (the check: four clicks both
  ways). The pulled inner knob scans from the last match, as on every waypoint page (#202).
- **ENT on `User Pos L/L?`:** USR 1 with the L/L template, the cursor on the latitude.
- **ENT on `User Pos R/D?`:** USR 2 with the R/D form, the cursor on `Ref`.
- **ENT on `Present Pos?`:** the waypoint is created at the receiver's position (with a fix the present one, without
  it the last one, section 4) and USR 1 shows it with the cursor off (the check, Q5).

### 6.3 USR 1 (3-56; 4-32; the check, Q4, Q7)

```
| ZQA            |   ident 8-12
|   N 44<deg>00.00'  |   10-20
|   W 88<deg>30.00'  |   10-20
|>355<deg>To 53.8nm  |   the bearing line (BearingField), cells 7-20
```

- **A stored waypoint:** the cursor stops on the ident cells, the latitude, the longitude and the bearing line, which
  is the end. The latitude and the longitude are the editors of SET 1 (`LatitudeEditor`, `LongitudeEditor`): opening
  one clears it, ENT on a changed latitude moves the waypoint and the cursor to the longitude, ENT on a changed
  longitude moves it and the cursor to the bearing line, which keeps the cursor on. CLR during an entry brings the old
  value back. The bearing line is the other pages' `BearingField`, To and Fr by CLR, with a choice of its own in
  `memory.bearingTo.usr`.
- **The L/L template** of a creation: the latitude `_ __<deg>__.__'` and the longitude `____<deg>__.__'` underscored,
  the bearing line `>---<deg>To ----nm` (the unit of SET 8). The cursor stops on the ident cells, the latitude and the
  longitude; the bearing line is no stop. ENT after the degrees alone takes the zero fill (`N 44<deg>00.00'`). ENT on
  the latitude moves the cursor to the longitude; nothing is created after the latitude alone. ENT on the longitude
  with a latitude entered creates the waypoint: USR 1 shows it, the cursor off. CLR without an open entry does
  nothing; during one it brings back the template. A latitude entered stays while the knob visits USR 2 and USR 3.
  The order "longitude first" follows the same rule as the R/D form: the ENT that completes both creates.

### 6.4 USR 2 (3-56, 3-57; 4-33, 4-34; the record of 2026-11-26; the check, Q6)

```
| FCTRY          |   ident 8-12
| Ref:    OJC    |   the reference's ident from cell 16 (as INT 2)
| Rad:   313.3<deg>  |   radial right aligned to 19, the degree sign in 20
| Dis:    3.7nm  |   distance right aligned to 18, the unit of SET 8 in 19 and 20
```

The cells are INT 2's (session 5's check); the trainer's R/D form shows `Ref:    _____`, `Rad:   ___._<deg>` and
`Dis:  ___._nm` in them.

- **A stored waypoint** shows the nearest VOR (`props.nearestVor`) with the magnetic radial from it, by the VOR's own
  variation (`KLNMagvar.getReferenceMagvar`), and the distance. The VOR is searched again whenever the page is built
  and whenever the waypoint moves, never while the page stays for another reason (the record: the entered values
  stayed 31 s). Until the search answers, and without a VOR within 1000 NM (#207), the three values are dashed and the
  cursor reaches all three.
- **Its fields:** `Ref` is the untyped ident field of INT 2 (`WaypointEditor` with the approval, any waypoint type,
  including user waypoints). A new Ref keeps the position and recomputes Rad and Dis from it; the cursor goes to Rad;
  while Ref is typed, Rad and Dis keep the old numbers (unlike INT 2, which dashes them: the record of 2026-11-26).
  `Rad` is a radial editor (`___._<deg>`, 0.1 degree, 0.0 to 359.9): a new radial moves the waypoint along it at the
  shown distance, the cursor goes to Dis. `Dis` is a distance editor (`___._nm`, 0.1 of the SET 8 unit, up to 999.9,
  #288): a new distance moves the waypoint along the shown radial, the cursor stays on Dis. CLR without an open entry
  does nothing; during one it brings the old value back; ENT on a closed field does nothing. Without a VOR (dashed
  values) a typed Rad or Dis is accepted, the cursor moves on, but the waypoint does not move (#286).
- **The values entered stay while the page stays** (also with the cursor off), and a later answer of the nearest VOR
  search does not replace them; a new page (USR 1 and back, another type) searches the nearest VOR again. The
  approval's USR 2 shows the nearest VOR too (the record of 2026-11-26).
- **The R/D form** of a creation: `Ref` blank (`_____`), Rad and Dis underscored, the cursor on Ref. The approval of a
  Ref blanks Rad and Dis and puts the cursor on Rad, whatever was entered before; Rad and Dis never blank each other;
  the ENT that fills the last of the three creates the waypoint, in any order (the second check of 2026-11-26, high).
  The waypoint is placed at the radial (magnetic by the reference's variation, turned true) and distance from the
  reference. Then the cursor turns off and USR 2 shows the entered Ref, Rad and Dis, which stay while the page stays;
  USR 1 and back shows the nearest VOR. With the cursor on Ref the inner knob opens the Ref entry; with it off the
  inner knob walks USR 3, USR 1 (the L/L template) and USR 2.

### 6.5 USR 3 (3-57; the check, Q8)

```
| WPTX           |   ident 8-12
|  [Remarks]     |   9-17, when the waypoint has no remark
|                |
|                |
```

- The three remark lines are APT 6's: `RemarkEditor` over 16 cells (7 to 22, the trainer over the guide's 14), the
  store `props.remarks` keyed by the ICAO, the refusal of a new waypoint's remark when 100 are stored (`Remrks` /
  `Full`), a remark cleared to blank lines kept until OTH 5 deletes it. The row code of APT 6 moves to a helper both
  pages use; the cursor stops on the ident cells, then lines 1, 2 and 3.
- During a creation USR 3 shows `  No Matching   ` / `   Waypoint     ` in rows 2 and 3 (the check), the lines are
  read-only, and the cursor stops only on the ident cells.

### 6.6 The page tree and the swap

- The tree's USR slots are `Usr1Page`, `Usr2Page`, `Usr3Page`. `Usr0Page` is no slot: it tells the tree controller
  which slot it stands in (the page it replaced), so that `PageTreeController.getPageIndices` finds the type and the
  type remembers that page number. How it tells is the builder's (a method of `FourLinePage` that a page may override,
  the default its own class).
- A USR page swaps by `MainPage.setPage`: USR 1 to 3 to USR 0 when the ident loses its match and no creation runs, USR
  0 back to the remembered page when the ident matches, and to USR 1 or USR 2 at the ENT of a choice. The swap happens
  in the input handler that changes the state, and the new page is drawn by the next display tick, as every page
  change is.

## 7. The creation from SET 1 and `Ref` of INT 2 (4-30 note; the check, Q11, Q12)

- `WaypointEditorOptions.unknown` `'creation'` becomes real: ENT on an ident no waypoint has pushes the creation page
  over the field's page, a class of its own (`UserWaypointCreationPage`) on the base of `Usr0Page`, with the ident and
  the cursor on `User Pos L/L?`. It is a page of the USR type: the page id is `USR 0` and the page bar stands under
  USR (the maintainer). The outer knob back reaches the ident cells.
- Its ident cells edit the ident to create. A click that makes the ident one a user waypoint already has ends the
  creation and goes on to that waypoint's approval, as the field would have found it (a call, section 11).
- `Present Pos?` creates the waypoint and shows its approval at once. `User Pos L/L?` and `User Pos R/D?` turn the
  pushed page into its L/L template or R/D form (pushed variants of USR 1 and USR 2, same fields and rules); the ENT
  that completes the form creates the waypoint and shows its approval.
- **The approval** is the `WaypointConfirmPage` of every untyped field, with the waypoint's USR 1, 2 and 3 (section 8):
  the ident reversed and flashing, `Ent` flashing, page id `USR 1`. ENT gives the field the waypoint: SET 1 fills its
  ident and position, the cursor goes to `Ok?` (the check: as for any approved waypoint); INT 2 takes it as Ref, the
  cursor on Ref. CLR on the approval returns to the field with its old value, and **the waypoint stays stored** (the
  record of 2026-10-15, #262).
- CLR on the creation choices returns to the field with its old value (SET 1: blank; INT 2: the Ref before), the
  cursor on the field; nothing is created.
- **CRSR** turns the cursor off and leaves the pushed page shown; with the cursor off the inner knob acts as on the USR
  type's own creation (nothing on USR 0, the forms on USR 1 to 3 once a choice is made). **The outer knob** with the
  cursor off ends the creation and the field's entry and shows the next page type counted from USR, INT or ACT, as an
  approval's outer knob does (`MainPage.movePageTypeFrom`). Nothing is created; the USR type shows the waypoint it had
  before, not the ident typed on SET 1 (the maintainer, in the trainer).
- `WPT:` of the Initialization page keeps its own `unknown` (`NoSuch Wpt`); it never creates.

## 8. The scan list and the approval

- `SCANLIST_TYPES` gains `sup`, the core's user waypoint list (`FacilitySearchType.User`), built at every power-on with
  the others. It follows the repository through its sync topic, so a created, moved or deleted waypoint is in the list
  at once. Its order is alphanumeric with digits first (the check, Q13); the scan stops at both ends.
- `WaypointConfirmPage.viewsOf` shows a user waypoint on `Usr1Page`, `Usr2Page` and `Usr3Page`, built with the
  approval; the inner knob walks USR 1 to USR 3 and around, never USR 0, and ENT on any of them approves (the check,
  Q12). `placeholderClass` and `USER_IDENT_CELLS` go when no caller is left.
- **The Duplicate Waypoint page:** a user waypoint's area is blank (`DuplicateList.tsx`, the trainer); a test holds it
  with a waypoint the KLN 89 made, and `isUserWaypoint` is checked against it ("Left for later").

## 9. OTH 4 and OTH 5 (3-65, 3-66; the record T22 to T25; the check, Q9, Q10)

```
|User Waypoints  |   header 7-20          |Wpts w/Remarks  |   header 7-20
|     LAKE       |   ident 13-17           |     FARM U     |   ident 13-17, A or U in 19
|     MYRWY      |                         |     KISM A     |
|     WPTX       |                         |     K57  A     |
```

Both pages are one class each on a shared list base, which session 10 extends with the plan number:

- **The list:** OTH 4 every user waypoint, OTH 5 every waypoint with a remark (the store's
  `getWaypointsWithRemarks`, `A` for an airport, `U` for a user waypoint, by `waypointTypeOfIcao`), both sorted by
  ident in the scan list's order. Three rows show. Without an entry the header stands alone (the maintainer's
  screenshot of OTH 4; the check, Q10). Each list follows its store while it shows (the repository's sync topic, the
  store's `changed` event).
- **The cursor:** the three rows are cursor stops whether or not they hold an entry (the maintainer: an empty list
  takes the cursor on row 2, and the outer knob moves it to rows 3 and 4; the check: a blank row left by the last
  deletion stays a stop). CRSR lands on the top visible row. The outer knob moves down to row 4, then scrolls one entry
  per click while entries follow and stops at the last; up, it scrolls up and stops at the top (the trainer's next
  stop, the `Leg` mode field, comes with session 13, as on SET 2 and SET 8). A list scrolled stays scrolled when the
  cursor turns off, and the cursor comes back on the top visible row (T23). On a blank row ENT, CLR and the inner knob
  do nothing.
- **The delete question:** CLR on an entry replaces the row with `Del  ZQD    ?` (OTH 4: `Del` 8-10, the ident 13-17,
  `?` 20) or `Del  ZQC   U?` (OTH 5: the letter 19, `?` 20), a prompt underlined over 8 to 20 that flashes as a
  whole, with `Ent` flashing. ENT deletes; the entries below move up into the row and the cursor stays there;
  deleting the last entry leaves a blank row that keeps the cursor and stays a stop. A second CLR drops the question,
  the outer knob drops it and moves the cursor to the entry above (#317), the inner knob is ignored (T22). No waypoint
  page shows during a deletion (T24).
- **OTH 4 deletes the waypoint** from the repository, which the persistor, the scan list and the remark store follow:
  its remark goes with it (section 9a). A type state that shows the deleted waypoint goes to the ident `0` (section 6.1). **OTH 5 deletes the
  remark** (`RemarksManager.deleteRemarks`); the waypoint stays, and USR 3 or APT 6 shows `[Remarks]` again.
- What session 8 and 10 add (the arrow, the refusals, the plan number in the row) has no cell yet; the comments say
  where they go.
- **No other page holds a user waypoint across OTH 4 yet.** An entered Ref of INT 2, a Ref of USR 2 and an ident
  approved on SET 1 live only while their page stays (the trainer: SET 1 came back blank, INT 2 with its nearest VOR),
  and OTH 4 can only be reached by leaving that page, so a deletion leaves no stale reference behind and OTH 4 needs no
  check against them. A move on USR 1 or USR 2 changes the repository's facility object in place
  (`KLNFacilityRepository.update`), which every holder sees. The holders that outlive a page come with later sessions
  (the active waypoint and the flight plans, 8 and 10), and with them their refusals.

## 9a. #563: remarks whose waypoint no longer exists (both units)

The remark store is the core's `RemarksManager`, which both units run, so the change is the core's, in one
`fixes #563` commit with its tests in `klncore` and a test in each unit:

- **A deleted user waypoint:** the store follows the repository's sync topic (`KLNFacilityRepository.SYNC_TOPIC`) and
  deletes the remark of every ICAO a `Remove` names, saving and publishing `changed` as `deleteRemarks` does. That
  covers the KLN 89's OTH 4 and the KLN 90B's deletion of a user waypoint on its OTH 3, whatever its type (a user
  airport keeps a remark there). A waypoint replaced by one of the same ICAO is an `Add`, not a `Remove`, and keeps
  its remark. At a lost user memory (#461) the KLN 90B's persistor removes the user waypoints from a handler it
  subscribed before the store existed, so the removals reach the store before its own loss handler and write the
  remarks it still holds back into the wiped slots; the store's loss handler therefore empties the slots again, which
  makes the order of the handlers irrelevant. The KLN 89 loses no user memory yet (its power supply reports no failed
  battery).
- **A remark whose waypoint no longer exists:** once after the boot, in the background, the store checks every
  remark: a user waypoint's ICAO (`isUserWaypoint`) against the repository, which both units restore before the
  check; any other ICAO by a search of the facility data base for its ident (`searchByIdentWithIcaoStructs`, as
  `migrate` searches), dropping the remark when the answer does not hold the ICAO. A search that rejects keeps the
  remark, and so does a check that a lost user memory or a newer save overtook. On the KLN 90B the check runs after
  `migrate`, whose fallback (an old remark kept under an ICAO without a region when no airport of its ident exists)
  the check then drops: the airport is gone. No message on either unit (the maintainer).
- **Tests:** in `klncore`, the store drops a remark on a repository removal and keeps the others, drops a missing
  database airport's remark at the check, keeps one whose search rejects, and keeps a present airport's and a stored
  user waypoint's. In `kln89`, OTH 4's deletion removes the remark from OTH 5 (with OTH 4, section 9). In `kln90b`, the
  deletion of a user airport with a remark removes it from its OTH 4 list. CLAUDE.md of the core names the rule.

## 10. State, settings, storage, and "Left for later"

- **Volatile memory:** `usrPage` (section 6.1) and `bearingTo.usr`, reset at a power-on.
- **The setting `lastUsr`,** the type's last waypoint as a V2 ICAO, saved by the core's `SavedWaypoint`, as
  `lastApt` to `lastInt`.
- **The user waypoints** (`settings/KLN89BUserWaypoints.ts`): 500 settings `usr0` to `usr499` (2-3; the one place that
  names the number stays `MAX_USER_WAYPOINTS`), saved by `KLN89BSettingSaveManager` under the save key with the other
  settings, so every key starts with `KLN89B.`. A slot is empty or one waypoint: its V2 ICAO and its latitude and
  longitude in degrees, at a precision that brings back the stored position within well under the 0.01' the pages
  show (the format is the builder's; a format version like `remarkFormat` makes a later change possible).
- **The persistor** (`settings/UserWaypointPersistor.ts`, the KLN 89's own): at the boot, before the scan lists are
  built, it restores the slots into the core's repository (its own adds not written back); then it follows the
  repository's sync topic and writes only the slot of the waypoint added, moved or removed. A waypoint keeps its slot;
  a new one takes the first free slot.
- **The limit:** the repository holds `MAX_USER_WAYPOINTS`; a creation beyond it is refused with `USR DB` / `Full` in
  the scratchpad (appendix C) and nothing is created. A test stores 500 and is refused the 501st ("Left for later":
  pin the repository's limit by a behavior test).
- **Storage test:** `Storage.test.ts` gains the case of this session: user waypoints and `lastUsr` are written under
  `KLN89B.` keys, the KLN 90B's `wpt` slots of the same aircraft are neither read nor written, and a unit booted over
  the storage of a former boot has the waypoints back (the sim restart of "Done when").
- **"Left for later" of session 6,** each closed by this design: the creation from SET 1 and `Ref` (section 7); the
  approval on the real pages and the scan list (section 8); the Duplicate page's area (section 8); the constructor
  `(props, approval = null)` (section 6); OTH 5 (section 9); USR 3's remarks (section 6.5); the limit's test (above).
  **`ReferenceAirportSearch` and user airports** does not apply to the KLN 89: its user waypoints are positions only,
  never airports, so no user airport can be nearer than the nearest airport of the data base. The entry is closed
  with that reason; the KLN 90B's own search is not touched.

## 11. Calls without a source

The builder's calls, which stay as built until a source says otherwise, and go to the roadmap's list of calls:

- The order "longitude first" on the L/L template creates at the ENT that completes both, as the R/D form does.
- On the creation page pushed from SET 1 or INT 2, a typed ident that a user waypoint already has goes to that
  waypoint's approval.
- With the cursor off, the inner knob on the pushed creation page acts as on the USR type's own creation.
- The values a stored waypoint's USR 2 shows after an edit of Rad or Dis keep the reference shown; the nearest VOR
  comes back only with a new page.

## 12. Left to the builder

- The names and the files of the new classes, within the KLN 90B's structure (`pages/UsrPage.tsx` as `IntPage.tsx`,
  `controls/editors/RadialEditor.tsx` and `DistanceEditor.tsx` on `Editor`, `controls/selects/UserSelector.tsx`).
- How `Usr0Page` names its slot to the tree controller (section 6.6).
- The slot format and its precision (section 10).
- How the list base of OTH 4 and OTH 5 is cut.
- The tests at the cheapest stage that sees each behavior; the harness gains a helper that creates user waypoints for
  a test.
- **Tick cost:** measure with a throwaway benchmark the boot's restore of 500 slots and the user scan list's build
  over 500 waypoints, against the root CLAUDE.md's bar.
