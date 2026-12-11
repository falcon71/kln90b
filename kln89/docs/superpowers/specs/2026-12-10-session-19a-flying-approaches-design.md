# Session 19a of the KLN 89: flying approaches

Written on 2026-12-10 on the branch `kln89-session-19a`, from the brainstorming with the maintainer on 2026-12-10. Page
numbers are pages of the *KLN 89/89B Pilot's Guide*; a page of the *KLN 90B Pilot's Guide* is written `KLN 90B 6-3`. A
file named without a project (`PersistentMessages.ts`) is a file of the KLN 90B in `kln90b/src/`. Cells are counted 0
to 22 across the screen, the page area is cells 7 to 22, rows 0 to 3. "The trainer check" is the check of 2026-12-10
for this session: its block in [the trainer record](../../../../docs/kln89-trainer-record.md) and its report
`docs/kln89-trainer-data/2026-12-10/report-session-19a-approaches.md`, which has every screen with its cells. "The
check of session 18" is `docs/kln89-trainer-data/2026-12-10/report-session-18-approaches.md`.

## 1. Intent

The roadmap's block 19, **the approach modes with their integrity checks**, split by the maintainer on 2026-12-10 into
19a and 19b. **19a flies a loaded approach:** the pilot arms and disarms it with the external GPS APR switch, the
aircraft sees ARM and ACTV on its lamps and the final-approach output of P892-17, the unit reminds the pilot of what
the approach needs (`Press ALT To Set Baro`, `If Required Select OBS`, `Arm GPS Approach`) and tells of lost integrity,
an approach waypoint uses the approach's own magnetic variation, the unit does not sequence past the missed approach
point and offers the missed approach at the next D->, and a Direct To to a fix the approach uses more than once asks
which use is meant. Flight tests fly the whole approach. **19b** then builds the DME arcs (`MOVE ?`, `No Intcpt`, the
intercept's recomputation), NAV 4's approach drawing and OTH 3's RAIM prediction.

The core's `ModeController` has armed and activated an approach in FPL 0 since session 18, with the scale changes and
the integrity gate, and the core's `NavCalculator` already stops at the MAP. What is missing is what the pilot touches
and sees, the messages, and the tests that fly it.

## 2. Goals, non-goals, anti-goals

**Goals**

- The GPS APR switch (`EVT_APPR_ARM`) and `No Apr` / `In Fpl` (section 5).
- The ARM and ACTV lamps held in flight, and the FCS LOC ENG output as `L:KLN90B_FcsLocEng` (section 6).
- The six approach messages in the core, after behavior-neutral cuts in the KLN 90B (sections 4 and 7).
- The magnetic variation of an approach and `Mag Var for Published` / `Approach Being Used` (section 8).
- The Direct To default past the MAP, and the page that asks which use of an approach fix is meant (section 9).
- OTH 1's `DEGRD` by the alert limit of the mode, NAV 1's CDI scale under the modes (section 10).
- The roadmap's "Left for later" under session 19 that belongs to 19a (section 13).
- **Done when:** flight tests cover a full approach with a missed approach, arming, activation and the cancel cases
  (section 12). The arc of the block's "Done when" goes to 19b.

**Non-goals**

- **19b:** the DME arcs (`MOVE ?` on FPL 0 and NAV 4, `No` / `Intcpt`, the intercept's recomputation, `moveArcEntry`),
  NAV 4's approach behavior (the arc drawn, dashed before the entry, no lines past the MAP, the suffixes on its labels,
  `ARC` and the forced DTK of row 3, AUTO down to 1 NM), OTH 3's RAIM prediction with its tick cost, the TO/FROM band
  on an arc, and the course message after a load as far as an arc is concerned.
- The failure system (CLAUDE.md, "The target"): `APR Annunciator Fail`, `Check APR ARM Annunciator` and the rest wait
  for it. `RAIM Position Error` too.
- APT 7, SIDs and STARs (session 20). The use page's labels `SID/STAR`, `SID` and `STAR` are not offered here.
- A choice of the CDI scale in the modes beyond the core's `selectableScales` (section 10).

**Anti-goals**

- A visible change to the released KLN 90B. Every cut and move is behavior-neutral, and the KLN 90B's tests pass
  unchanged but for their imports (the root CLAUDE.md).
- A core class that branches on the unit. What differs (the texts, how a unit knows its ALT page shows) is passed in.
- A variation the pilot would read as a bug (section 8): the maintainer's reason for option 1.
- A KLN 89 text carried over from the KLN 90B without its evidence: every text here is the trainer program's
  (section 11).

## 3. Evidence and decisions

- **The guide:** 5-2 to 5-4 (the modes, the scale, the GPS APR switch, the conditions of ACTV, the cancels), 5-10 to
  5-21 (the examples: `Press ALT To Set Baro`, `If Required Select OBS`, the missed approach), 5-27 to 5-29 (approach
  problems and their messages), 3-32 and 3-33 (the Direct To's default rules, rule 4 past the MAP, and the note on the
  page that asks how a waypoint is used), 4-46 and 4-47 (the published variation of an approach), appendices B and C.
- **The installation manual:** P891-17 and P891-18, the approach lamps (IM 1-3, 2-5); P892-17, FCS LOC ENG, active
  while the CDI scale is ±0.3 NM and already during the change from 1.0 to 0.3 (IM 2-7).
- **The trainer check of this session** (2026-12-10), what it settled:
    - **The use page exists** (high), titled with the bare ident and `Used as:`, with the number of entries and one
      entry per use, `IAF`, `FAF`, `MAHP` and `En Route` (the last only when FPL 0 also holds the fix en route); the
      cells, the keys and every way in are in section 9.2.
    - **An approach copy has a variation of its own, in Auto too** (high on the readings): 3 to 8 degrees below the en
      route copy at the same position, different per copy, cause unknown; a manual value on SET 2 leaves it unchanged
      and lists `Mag Var for Published` / `Approach Being Used`, and `Nav Data Referenced To` / `User-Defined Mag Var`
      is not listed while an approach copy is active. In Auto the approach message never listed. This is also what
      explains the 7 degrees of ruling R4 of session 18.
    - **Past the MAP the default of D-> is the first missed approach waypoint** (`UGh`), before it the MAP (medium).
    - **`If Required Select OBS`** came between 4.0 and 3.8 NM before the IAF on a Direct To to it (medium).
    - **`Press ALT To Set Baro`** came once, when the aircraft came within reach of the approach's airport, and not again
      at later Direct Tos (medium). The trainer has no GPS APR switch and never showed ARM, so `No Apr` / `In Fpl`,
      `Arm GPS Approach` and the cancels cannot be checked there (the roadmap's "What the trainer cannot show").
    - At the IAF of `UGi UGf RW23m`, where IAF and FAF are one fix, the unit went straight to the leg `UGf` to `RW23m`
      (section 12).
    - The program's texts (section 11).
- **The sim check of 2026-12-10** (the maintainer started the sim): the airports' own `magvar` of the sim's navdata
  against the SDK's `MagVar` (the variation the sim uses) at 44 airports, among them northern Canada, Alaska, Greenland
  and New Zealand. More than half were 2 degrees or more off or broken: 0 for KORD, KDEN, EDDF, NZAA and BGGH, the sign
  flipped for KLAX, NZQN and SAWH, wrong for UUEE and ZBAA, an old epoch for BGSF (12 degrees), PANC and PASC. Loads
  with the airport's whole data gave the same values.
- **The maintainer's decisions** of 2026-12-10:
    - Session 19 is split into 19a (the modes, lamps, messages, variation and flight tests; the Direct To around an
      approach) and 19b (DME arcs and NAV 4; OTH 3).
    - The six approach messages move to the core (approach A, section 4).
    - FCS LOC ENG is built as the LVar `L:KLN90B_FcsLocEng` (section 6).
    - The approach's variation is the SDK's `MagVar` at the approach's airport (option 1 of the sim check, section 8),
      because it can never be wrong.

## 4. Approaches

- **A. Move all six approach messages to the core, the texts passed in. Chosen** by the maintainer. The receiver's
  three (`Bad Satellite Geometry` / `And RAIM Not Available`, `RAIM Not Available` / `APR Mode Inhibited` / `Predict
  RAIM on OTH 3`, `Press GPS APR for NAV`) join the en route ones in `klncore/src/data/ReceiverIntegrityMessages.ts`;
  the three reminders (`Arm GPS Approach`, `If Required Select OBS`, `Press ALT To Set Baro`) go to a new core file.
  One rule for both units; a later fix (#369, #417 and #513 were fixes of these) lands once. The cost: cuts and moves in
  the released KLN 90B.
- **B. The receiver's three to the core, the reminders written in the KLN 89's `ModeMessages.ts`.** The KLN 90B's
  reminders untouched, but two copies of rules both guides describe alike, which drift. Rejected.
- **C. Copy all six into the KLN 89.** Rejected: the root CLAUDE.md wants what is the same in both units in the core.

## 5. The GPS APR switch

- `EVT_APPR_ARM` (`HEvents.ts`, the KLN 90B's `KLN90B_ApprArm_Push`, borrowed) calls the core's
  `ModeController.armApproachPressed()`, which does what 5-2 and 5-3 say: in en route mode with an approach in FPL 0 it
  arms (at any distance; the scale changes only inside 30 NM), in ARM it disarms to en route with the scale 5.0 and keeps
  the approach disarmed until the next press (#139), in ACTV it returns to ARM with the scale 1.0. In OBS mode the same
  between ENR and ARM.
- With no approach in FPL 0 the controller reports `noApproach`, which `KLN89BCore` shows in the scratchpad as
  `No Apr` / `In Fpl` (the program's text), as it shows `noActiveWaypoint`. On a unit not approved for approaches no
  approach can be in FPL 0, so the switch always answers that.
- *A call:* the switch acts whenever the frame shows, over any page and the pushed ones, and does nothing during the
  start-up pages, as the OBS button. It is not a key of the page: `MainPage` (or the core of the unit) routes it to the
  mode controller without asking the page.

## 6. The lamps and FCS LOC ENG

- **The lamps:** `GPS APPROACH MODE` (`NavOutputs.setMode`, the `approachLamps` port, P891-17 and -18) is 1 in ARM, 2
  in ACTV and 3 during the self test since session 9. 19a adds the tests that hold it in ARM and ACTV in flight. Nothing
  else changes.
- **FCS LOC ENG** (P892-17, IM 2-7): a new port of `Interconnect`, `fcsLocEng`, and a new output
  `L:KLN90B_FcsLocEng` in `LVars.ts`, 1 while the mode is approach active (the scale then ramps from its value at the
  activation to 0.3 and stays there, which is the manual's "already during the change from 1.0"), 0 otherwise.
  Written with the mode (`setMode`), 0 in the null state of every power change, like the other `L:KLN90B_*` outputs
  (a hot swap stops the ticks and writes it no more, as it does them), whatever `Output.WriteGPSSimVars` says. *A call:* 0 during the self test, since no source
  names a self-test value for it. The borrowed prefix follows the rule of `LVars.ts`; the identity change renames it
  with the rest. `docs/aircraft-interface.md` gets its row; the KLN 90B has no such LVar.

## 7. The approach messages

### 7.1 The core: cuts and moves

Each step a commit of its own, in this order, each with the KLN 90B's tests green and unchanged but for imports.

1. **Cut the texts.** The six classes of `PersistentMessages.ts` (`ArmGPSApproachMessage`,
   `IfRequiredSelectObsMessage`, `PressAltToSetBaroMessage`, `BadGeometryApproachMessage`, `AprModeInhibitedMessage`,
   `PressGpsAprMessage`) take their text as a constructor argument, as the en route ones of session 17 do; the KLN 90B
   passes its texts from where it keeps the others.
2. **Cut the units' state.** They read the core's `NavState` instead of `NavPageState`, and the core's `ModeController`.
   `PressAltToSetBaroMessage` takes two functions in place of `PageManager`, `MainPage`, `AltPage` and the plane
   settings: whether the unit's ALT page shows now, and whether an air data computer sends the barometer. The KLN 90B
   passes `getLeftPage() instanceof AltPage` on its main page and its `isBaroTransmitted(planeSettings)`.
3. **Make them flag messages.** As session 17 did for the en route RAIM messages: each computes its condition in a
   `tick()` of the calculation tick, which the unit runs right before its message handler, and `isConditionValid()`
   answers from the flag (the KLN 89's rule that a condition is pure and cheap; klncore/CLAUDE.md). A `SustainedCondition`
   or the arming edge of `Press ALT To Set Baro` moves into the tick with its state; `onPowerOff` stays. For the
   KLN 90B the condition is then evaluated once per calculation tick, before its handler asks, which gives the same
   result in the same tick.
4. **Move** the three receiver messages into `klncore/src/data/ReceiverIntegrityMessages.ts` and the three reminders
   into a new `klncore/src/data/ApproachMessages.ts`, with core unit tests of their rules (over the core's fake
   navigation, `klncore/testing/nav/fakeNav.ts`). The KLN 90B's render tests of these messages stay in the KLN 90B and
   pass unchanged: they test the unit's wiring. Comments get their guide names, both guides where both describe it
   (`KLN 90B B-1`, `KLN 89 B-1`, `KLN 89 5-10`).

Should a cut meet another dependency on the unit, the builder cuts it the same way and says so in the commit.

### 7.2 The rules (the KLN 90B's, unchanged)

- **`Arm GPS Approach`** (B-1): the FAF active (or the IAF copy of a fix that is IAF and FAF, #369), the mode en route
  (the approach disarmed by the switch, or not yet armed), and the distance to it 3 NM or less, never without a position
  (#417).
- **`If Required Select OBS`** (B-2, 5-15): the active leg is marked for a course reversal (`askObs`, set by the core's
  `SidStar` for an IAF with a procedure turn or a hold, and a hold of the missed approach), the mode is not OBS, and the
  distance 4 NM or less.
- **`Press ALT To Set Baro`** (B-3, 5-10): set at the arming, the change from an en route mode into an arm mode (not
  between the arm modes, not from ACTV back to ARM, #513), and gone once the ALT page shows; never while an air data
  computer sends the barometer (5-10's note). The KLN 89's ALT page is ALT 1 pushed in the page area, or ALT 2.
- **`Bad Satellite Geometry` / `And RAIM Not Available`** (B-1): in ACTV only, RAIM for the approach limit lost for more
  than `RAIM_MESSAGE_DELAY`.
- **`RAIM Not Available` / `APR Mode Inhibited` / `Predict RAIM on OTH 3`** (B-5, 5-27): the last check of the ACTV gate
  refused (`aprIntegrityInhibit`). OTH 3 itself comes in 19b; until then the message names a placeholder page.
- **`Press GPS APR for NAV`** (B-5, 5-29): the navigation flagged in ACTV for integrity (`integrityFlag`).

The KLN 89 ticks the six, with the program's texts (section 11), among the core's messages right before its handler in
`KLN89BCore`.

## 8. The variation of an approach

- **While the active waypoint is a waypoint of an approach in FPL 0** (its leg's type is the approach's, so the missed
  approach included; a Direct To to the approach's copy too, but not a Direct To kept off the plan after its approach
  was deleted), the unit navigates by **the approach's variation: the SDK's `MagVar` at the approach's airport**, taken
  when the approach is the active one, and held while it stays so. It applies in Auto and over a manual value of SET 2,
  and outside the model's coverage (N 74, S 60).
- **Where it applies: navigation only, a closed list** (*a call*, from 4-46's "used for navigation" and the trainer,
  whose NDB page followed the manual value while the approach copy kept its own): what the engine computes for the
  active waypoint, its DTK, the bearing to it, the track shown beside them (NAV 1, NAV 4's row 3, the status column's
  pages), the OBS course to it (`getMagvarForObs`), and what it writes from them (the RMI bearing, the GPS SimVars).
  **Everything else keeps the variation at the present position or the manual value:** the waypoint pages' bearing line,
  CAL 7's heading and wind, the air data page's wind, NAV 4's heading-up turn, the SUA page's bearing, SET 2's editor
  and the messages' test of the pilot's manual value.
- **How:** `getCurrentMagvar` is read through `trueToMag` and `magToTrue` by many callers outside navigation, so it
  keeps its meaning. **A behavior-neutral core change** gives the engine a hook of its own: `KLNMagvar` gets an
  overridable `getNavigationMagvar()`, which returns `getCurrentMagvar()` and which the KLN 90B never overrides; the
  core's `NavCalculator` and `ModeController` ask it where they ask the variation of the active waypoint's navigation.
  `KLN89BMagvar` overrides it with the approach's variation. A commit of its own, before the KLN 89's code, the KLN 90B's
  tests unchanged.
- **FPL 0's DTK column** (*a call*): the rows of an approach's legs show their DTK with the approach's variation
  whenever the approach is in FPL 0, active or not, since the approach's courses are published with it and FPL 0 shows
  the plan; the en route rows keep the rule they have (the variation at the previous waypoint, or the manual value). So
  FPL 0 agrees with NAV 1 on the active approach leg. The core's `flightplanColumn` gives the variation source only the
  previous waypoint's facility, which an approach copy shares with an en route copy, so **a second behavior-neutral core
  change** passes the leg too: the source gets an overridable `getMagvarForLeg(leg, prev)` that returns
  `getMagvarForCoordinates(prev.wpt)`, and the KLN 89 overrides it for a leg of the approach. A commit of its own.
- **Why the airport's `MagVar` and not the airport's published value:** the sim check (section 3) found the airports'
  own `magvar` 0, sign-flipped, wrong or of an old epoch at more than half of the airports, which a pilot would read as a
  bug; the sim's `MagVar` is the variation the sim itself uses. The trainer's different values per copy have no known
  cause and are not modeled: near the airport the approach's variation differs from the aircraft's own only by a
  fraction of a degree.
- **Messages:** `Mag Var for Published` / `Approach Being Used` (4-46, 4-47) is listed while a manual value is set
  since the power-on (session 15's `setSincePowerOn`) and an approach waypoint is active; `Nav Data Referenced To` /
  `User-Defined Mag Var` is not listed then (the trainer check). *Calls:* with an approach waypoint that is a VOR in OBS
  mode, the approach's message is listed and not `Mag Var for Published` / `VOR Being Used`, since the approach's
  variation is the one used; `Magnetic Var Invalid` (Auto outside the coverage) is not listed while an approach waypoint
  is active, since the navigation then is not referenced to true north. All in `ModeMessages.ts`.
- **The course message after a load** (ruling R4 of session 18, the "Left for later" entry): the trainer posted `GPS
  Course is` when a load moved a pilot's Direct To to the approach's copy (cases 1 and 3 of the check of session 18),
  and not when it moved a plan leg (case 2). Both fit the rules the unit has: a pilot's Direct To moved to the
  approach's copy is judged as a Direct To, which posts when the DTK changed by more than 5 degrees (the trainer's 7);
  a plan leg posts only at a sequencing. With the airport's `MagVar` the DTK of a load near the airport changes by a
  fraction of a degree, so no message comes there, as `ApproachLoad.test.ts` holds now; far from the airport, where
  the approach's variation differs from the aircraft's by more than 5 degrees, a moved Direct To posts it. A test holds
  both; should the load not arm the course message for a moved Direct To, that is built here.

## 9. The Direct To around an approach

### 9.1 The default past the MAP

Rule 4 of 3-33 (5-4 step 6): when the active waypoint is the MAP and the aircraft has passed it (`toFrom` FROM), the
Direct To page's default is the waypoint after the MAP in FPL 0, with its index, so that ENT flies that copy and the
plan continues after it. Before the MAP it is the MAP. The KLN 90B's `DirectToPage` has the rule (#493 for the index);
the KLN 89's `DirectToPage` gets it in its rule 4. The trainer check showed both cases (`RW23m` before, `UGh` after).

### 9.2 The page that asks how an approach fix is used

A new page, `ApproachWaypointUsePage`, pushed on the page stack from the Direct To page (3-33 note; the trainer check,
which has every screen):

```
 cells 7-22, rows 0-3
 UG     Used as:      the bare ident from cell 7, `Used as:` from cell 13
  3 1 IAF     ?       the count of entries right-aligned in cell 8; an entry `%1d %8.8s?` from cell 10
    2 FAF     ?
    3 MAHP    ?
```

- **When it comes:** an ident entered into the Direct To field resolves to one facility (after the Duplicate Waypoint
  page, if that came), and FPL 0's approach uses that fix in two or more ways, counting an en route copy of FPL 0 as a
  use. It comes before the approval. It comes for a typed ident and for the page's default when that is a bare ident
  without an index in FPL 0 (from a waypoint page); never for a default that names its copy (FPL 0's row, an ACT page,
  NAV 4's scan, the active waypoint). No other field asks: an FPL 0 insert, CAL 1's ends, a waypoint page's ident and
  SET 1 do not (the trainer check; SET 1 not tried, a call).
- **The entries:** one per use, in the program's order of its labels: `IAF`, `FAF`, `MAP`, `MAHP`, then `En Route`
  when FPL 0 holds the fix en route. *Calls:* a copy of the approach without one of the four fix types (an intermediate
  fix with no suffix) is not a use of its own and is not offered; the `En Route` entry flies the first en route copy of
  FPL 0.
- **A fix used once** (by the approach, with no en route copy): no page; the Direct To goes to that copy (`BAE` to
  `BAEh`). **A fix the approach does not use:** today's rule.
- **The keys:** the cursor is on from the start, on entry 1, always (also when another copy is active), with the look
  of a prompt (`Button`: the whole entry goes dark on the dark tick, its underline over cells 10 to 20 too), and the Ent
  prompt flashes. The outer knob moves one entry per click and stops at the last; *a call:* it stops at the first
  counter-clockwise (not tried). The list scrolls to keep the cursor's entry in view, rows 1 to 3, the count staying in
  row 1. The inner knob does nothing. **ENT** on an entry: after a typed ident the approval follows (the waypoint page of
  the bare ident, no suffix), and its ENT flies the Direct To to the chosen copy by its index; after a default from a
  waypoint page the Direct To flies at once. **CLR** returns to the Direct To page with a blank field. *Calls:* CRSR,
  NRST, MSG, D->, OBS and ALT act as on the Duplicate Waypoint page, its closest relative; a page destroyed otherwise
  answers nothing.
- **A distinct page:** the fly-over question of 4-3 (`WaypointTypePage`) is the same page of the program (`Used as:`,
  the same entry format, the labels `En Route` and `SID/STAR`), but a question of another flow, so a page class of its
  own (the maintainer's rule of distinct pages per context); an abstract base for the layout is fine. *A call:* the
  fly-over page takes the program's title `Used as:` too, where it shows the figure's `used as` now: the program holds
  one string for the title (0x5D0DC), and the program's texts beat the guide's figures (CLAUDE.md, "The target").

## 10. OTH 1 and NAV 1 under the modes

- **OTH 1's `DEGRD`** is judged by the alert limit of the mode (`halForMode(memory.nav.navmode)`: 2 NM en route, 1 NM
  armed, 0.3 NM active), where it is judged against the en route 2 NM now (`EN_ROUTE_HAL_NM`).
- **NAV 1's CDI scale:** the inner knob steps the core's `selectableScales` of the mode, taken at the click, and finds
  the scale shown by `shownScale` (`Nav1Page.stepScale`), as since session 13. In ARM and ACTV the core restricts the
  list (4-41: the unit sets the scale; a less sensitive one cannot be chosen). Render tests hold NAV 1's scale in ARM
  and ACTV. *A call:* the KLN 89 keeps no list the pilot saw (the KLN 90B's #260): no source says it does, and the
  trainer cannot arm.

## 11. Texts

From the program's tables (`Kln89.exe`, the trainer program texts; the leading digit of a message is its priority):

| Text | Where |
|---|---|
| `Arm GPS Approach` | section 7 |
| `If Required Select OBS` | section 7 |
| `Press ALT To Set Baro` | section 7 |
| `Bad Satellite Geometry` / `And RAIM Not Available` | section 7 |
| `RAIM Not Available` / `APR Mode Inhibited` / `Predict RAIM on OTH 3` | section 7 |
| `Press GPS APR for NAV` (lowercase `for`, as B-5 writes it; only 5-29 writes `For`) | section 7 |
| `Mag Var for Published` / `Approach Being Used` | section 8 |
| `No Apr` / `In Fpl` (scratchpad) | section 5 |
| `Used as:`, `IAF`, `FAF`, `MAP`, `MAHP`, `En Route` in eight cells, the entry `%1d %8.8s?` | section 9.2 |

The audit table of block 17 marks these rows built (19a); `No` / `Intcpt` stays with 19b.

## 12. Tests

At the cheapest stage that sees each behavior:

- **Core unit tests** of the moved messages' rules (section 7.1), over the core's fake navigation.
- **Render tests:** the switch and `No Apr` / `In Fpl` (with and without an approach, on a unit not approved for
  approaches, during the start-up pages); `L:KLN90B_FcsLocEng` and `GPS APPROACH MODE` against the mode, the null state
  and hot swap; the use page (its cells, every key, every way in and every way it does not come, a fix used once, the
  `En Route` entry and the scroll); the fly-over page's title; the Direct To default before and after the MAP; the
  variation of an approach (NAV 1's DTK with a manual value, the messages, FPL 0's DTK column) against `MagVar` at the
  airport computed independently; OTH 1's `DEGRD` by the mode; NAV 1's scale in ARM and ACTV; the course message after a
  load that moves a Direct To; `Storage.test.ts` if anything is saved (nothing is planned).
- **Flight tests** (`test/flight/`, over the approach world of session 18 placed in the flight's `World`):
    - **A full approach:** en route toward the airport, ARM at 30 NM with `Press ALT To Set Baro` and the scale ramp from
      5.0 to 1.0 over 30 s, `If Required Select OBS` before an IAF with a course reversal, ACTV 2 NM before the FAF with
      the ramp to 0.3 at the FAF and FCS LOC ENG, the lamps throughout, no sequencing at the MAP, D-> past it offering the
      missed approach, ENT flying it, the plan sequencing on through the missed approach.
    - **The cancels:** the switch in ARM (en route, scale 5.0, `Arm GPS Approach` within 3 NM of the FAF), the switch
      again (ARM), the switch in ACTV (ARM, scale 1.0), D-> in ACTV (ARM), OBS in ACTV (ARM, OBS), deleting the approach
      in ARM and in ACTV (en route, 5.0).
    - **The integrity cases:** the gate refused by RAIM (`RAIM Not Available` / `APR Mode Inhibited`, ARM kept), RAIM
      lost in ACTV (`Bad Satellite Geometry` / `And RAIM Not Available`, then the flag and `Press GPS APR for NAV`, the
      switch restoring the navigation in ARM); by the means of `RaimMessages.test.ts`.
    - **The airspace alert's silence** in the approach modes (3-71), the entry left by session 17.
    - **An IAF that is also the FAF:** the trainer went from the IAF straight to the leg FAF to MAP. The core's
      `getActiveFafLeg` treats the IAF copy of such a fix as the FAF for the gate (#129); the flight test holds what the
      unit does at the IAF. If the core sequences otherwise than the trainer showed, that is a finding of the core, which
      the KLN 90B runs too: a GitHub issue, not a fix on the side.
- **Tick cost:** the ACTV gate runs two RAIM predictions at most every 10 s while it refuses (`APR_INTEGRITY_RETRY`);
  measure that tick with a throwaway benchmark (the root CLAUDE.md). OTH 3's prediction is 19b's.

## 13. "Left for later" under session 19

19a takes: `DEGRD` by the flight phase; the lamps, the GPS APR switch and FCS LOC ENG; the CDI scale under the modes;
`noApproach` and `Mag Var for Published Approach Being Used`; `Press ALT To Set Baro`; the modes running without the
switch (built with the switch, the lamps and the flight tests together, as the entry asks); the course message after a
load (section 8); the approach messages of the receiver to the core; the airspace alert's silence. 19b keeps: the TO/FROM
band on an arc, NAV 4's approach legs, `MOVE ?`.

The roadmap gets rows 19a and 19b in place of 19, a block for each (19b's from the parts of block 19 this design leaves
out), and the "Left for later" entries split under them.

## 14. The commits

As the roadmap's "The commits of a session" says: the design and the plan; the cuts of section 7.1, each a commit in
`kln90b`; the moves, each a commit; the two variation hooks of section 8 in the core, each a commit; the KLN 89's code with its tests, in a few commits by what they build (the switch,
the lamps and FCS LOC ENG; the variation; the Direct To and the use page; the flight tests); the documents (CLAUDE.md,
`docs/architecture.md`, `docs/aircraft-interface.md`, the roadmap).

## 15. Calls of the design and left to the builder

**Calls of the design** (marked *a call* above): the switch doing nothing during the start-up pages; FCS LOC ENG 0
during the self test; the approach's variation for navigation only, by two behavior-neutral core hooks; FPL 0's DTK
column with the approach's variation on the approach's rows whenever it is loaded; the approach's message over the VOR's and over
`Magnetic Var Invalid`; the use page's entries without an intermediate fix, the first en route copy for `En Route`, the
outer knob stopping at the first entry, the keys as on the Duplicate Waypoint page, SET 1 without the page; the
fly-over page's title `Used as:`; no list of scales the pilot saw.

**Left to the builder:** how the Direct To page hands an entry to the use page and the approval (the editor's
`duplicates` hook is the pattern); matching an approach fix to the ident by ICAO equality, as session 18's load does;
whether the switch closes the message page, as OBS does; the pin of an IAF that is also the FAF, should the core
differ from the trainer (section 12); where `KLN89BMagvar` learns the approach's airport (the core's `ModeController`
finds the first approach leg's `parentFacility`; the active leg's `parentFacility` is the same airport); the flight
world's approach and the aircraft's route for the full approach; how the core's message tests drive the fake
navigation.
