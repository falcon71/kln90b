# Session 7b of the KLN 89: SUA 1 and 2, FSS, CTR

Written on 2026-12-06 on the branch `kln89-session7b-nearest`, from the brainstorming with the maintainer, the sim
checks of the same day (the debugger, around Kansas City, Seattle, Memphis, London and Frankfurt) and the trainer check
of the same day ([docs/kln89-trainer-record.md](../../../../docs/kln89-trainer-record.md), the block "session 7b",
with its full report in `docs/kln89-trainer-data/2026-12-06/report-fss-ctr.md`). Page numbers are pages of the
*KLN 89/89B Pilot's Guide*.

## 1. Intent

The last three choices of the NRST menu (3-29 to 3-32): the five nearest areas of special use airspace on SUA 1 and
SUA 2, the two nearest points of contact with a flight service station on the FSS page, and the frequencies of the
Center of the present position on the CTR page. With them every choice of the menu leads to its list, and the
placeholder of session 7a goes.

## 2. Goals, non-goals, anti-goals

**Goals**

- `SUA?`, `FSS?` and `CTR?` lead to their pages, or to `No Nrst` where the list is empty.
- One list of the five nearest special use airspaces, kept in the background like the waypoint lists of 7a, the
  airspaces chosen as section 4 says.
- SUA 1 with the name, the type, the rank, the limits and either the bearing line to the nearest border point or
  `*A/C INSIDE SUA*`, `*A/C ABOVE SUA*`, `*A/C BELOW SUA*`; SUA 2 as an empty page (section 4).
- The FSS page from the airports of the nearest airport list, as the KLN 90B's OTH 1 does (#534).
- The CTR page from the Center sectors at the present position, as the KLN 90B's OTH 2 does (#251).
- The KLN 90B unchanged in behavior by every move to the core.

**Non-goals**

- The SUA alert, its messages and SET 7 (session 17).
- The vertical buffer of SET 7 on SUA 1: it stretches the alert (3-70), not the page.
- The SUA areas on the NAV 4 map (session 12; it will read the list built here).
- The controlling agency on SUA 2, the primary airport and the CLR jump to its APT 5 (section 4, #210).
- The `Tx` / `Rec` contact through a VOR on the FSS page (figure 3-97): the sim has no such data.

**Anti-goals**

- An en-route block of airspace (the German Class C above FL100, a free-route area, an upper CTA) as a nearest SUA, so
  that SUA 1 tells the pilot over Germany *inside* forever (the maintainer, 2026-12-06).
- A guessed airport or a guessed agency on SUA 2: a wrong one is worse than none (#210).
- A KLN 90B behavior changed by a move (the fixes of #570, #571 and #572 are changes of their own, section 11).
- A search answer large enough to make the sim stutter (section 10).
- An airspace search in a display tick, or a tick that waits for one.

## 3. Evidence

- **The guide:** 3-29 to 3-31 (SUA 1 and 2, figures 3-93 to 3-95), 3-31 (FSS, figures 3-96 and 3-97), 3-32 (CTR,
  figure 3-98), 3-68 to 3-70 (how the unit stores the limits of an area and judges inside, above and below), appendix
  D (the ARTCC codes, which only SUA 2's agency would use).
- **The sim, 2026-12-06** (the debugger, a boundary search session of its own on the unit's page):
    - A Center is held as sectors named after the FIR and a number (`KZKC2979`), floor 0 and ceiling unlimited, no
      layers by altitude, each with one frequency whose name is the Center's (`KANSAS CITY`, `LONDON CONTROL`,
      `FRANKFURT 1`). Several sectors overlap a point, and each sector is held twice (floor types AGL and Unlimited).
    - Special use airspace has no frequency (all zero) and no controlling agency; a `designation` field holds a short
      code (`TRUMAN A`, `4501E`). There is no link to an airport.
    - Every area is held two or three times under other names (`TRUMAN A MOA`, `TRUMAN A MOA, MO`, `TRUMAN A (TRUMAN
      A)`; `KANSAS CITY`, `KANSAS CITY AREA A`, `ACE MO B KANSAS CITY (A)`), as #410 and #548 found.
    - There is no type for CTA, TMA, caution area or TRSA. TMAs and CTAs come as classes A to E with the word in their
      name (`LONDON TMA 1` to `24`, Class A; `FARNBOROUGH CTA 3`, Class D). Germany's airspace above FL100 is Class C
      (`AIRSPACE CLASS C`, `GERMANY WITHOUT ALPINE AREA`), as are free-route areas and upper CTAs up to FL660. An air
      refueling track comes as a Warning Area.
    - The middle of the bounding box of the Kansas City Class B is KMCI's position; the Seattle Class B's misses KSEA by
      about 10 NM (the primary airport research of #210 had scored such rules already).
    - The search returned exactly its maximum of 100 boundaries at 120 NM around Kansas City, not in the order of
      distance (the Class B over the search's center came last).
- **#210** (the research of 2026-10-22): no agency field, no airport link; the best rule for the primary airport is
  right for 96 to 99 % of US areas, but misses the Washington Tri-Area and is right for a quarter of the areas outside
  the US. Not planned, because a wrong airport is worse than none.
- **The trainer:** its demo database holds no special use airspace (#352, 2026-10-17; NRST SUA found nothing at KORD).
  NRST CTR changed by itself from the Chicago to the Minneapolis Center while shown, 0 to about 15 s after the
  crossing (#251, 2026-10-17). The nearest FSS and Center pages have no page bar (2026-12-04). The check of 2026-12-06
  for this session: section 8.

## 4. The decisions of the maintainer

- **The SUA list holds terminal and restrictive airspace only,** the kind a card of the 1990s holds, never the en-route
  blocks the sim also files as Class C or CTA (2026-12-06). Section 6.1 has the rule.
- **SUA 2 stays blank for every type, with no CLR jump,** until #210 is reopened (2026-12-06). The sim names no
  controlling agency and no primary airport, and #210 found no rule good enough. The jump of the roadmap's block is
  dropped. Two comments on #210 record that the KLN 89 needs its SUA 2 lines and the jump too if #210 is reopened, and
  the untested idea of deriving the agency from the Center an area lies in.
- **The adaptive radius of the SUA search** (2026-12-06), after the measurements of section 10, which the maintainer
  confirmed: the camera stuttered while the large searches ran.
- **The KLN 90B's bugs found by the measurements are fixed in this session** (#570, #571, #572; section 11).
- **The builder's picks of the approaches, accepted** (2026-12-06): the SUA list kept in the background; the core
  grouping given the joining of sectors by the unit; the KLN 90B's FSS logic and Center look-up moved to the core;
  the pages pushed in the menu's place.

## 5. Approaches considered

1. **The SUA list kept in the background,** a calculation tickable beside the five lists of 7a: a search every 16 s
   through a boundary session of its own, the copies grouped, the five nearest kept by their border distance. It is
   what the guide describes (the unit "constantly" keeps track of the five, 3-30), answers the menu's `No Nrst` at
   once, and is what the NAV 4 map of session 12 will read. **Chosen.**
2. *A search when `SUA?` is chosen and while the page shows,* as the KLN 90B's OTH 2 does for its Center. Cheaper while
   nobody looks, but ENT would wait for a search, and session 12 would build the background list anyway. Rejected.

For the pages: **pushed on the page stack in the menu's place**, as the placeholder of 7a was. They are no page type of
the tree, have no page bar and no slot. **Chosen.** Slots in the page tree were not considered: the pages belong to no
type the outer knob walks.

## 6. The SUA list

### 6.1 Which airspaces count (the maintainer, 2026-12-06)

The guide's types (3-29) mapped from the sim's:

| Sim | Shown | Kept when |
|---|---|---|
| MOA | `MOA` | always |
| Restricted | `REST` | always |
| Prohibited | `PROH` | always |
| Warning | `WARN` | always |
| Alert | `ALRT` | always |
| Danger | `DNGR` | always |
| Training | `TRNG` | always |
| Class A to E with the word `TMA` in the name | `TMA` | ceiling at or below FL195 |
| Class A to E with the word `CTA` in the name | `CTA` | ceiling at or below FL195 |
| Class B | `CL B` | ceiling at or below FL195 |
| Class C (without the words) | `CL C` | ceiling at or below FL195 |

- **The ceiling limit:** an area is dropped when its ceiling is unlimited or stored MSL above 19 500 ft (FL195). A
  ceiling stored above ground (or of an unknown type) is kept: it is a low terminal ceiling, and dropping it would remove
  real US terminal sectors (corrected in the build, Task 5 of the plan, 2026-12-06; the first wording dropped it). It keeps every US Class B and C and every TMA seen (the London TMA reaches FL195) and drops
  the en-route blocks: `MAGADAN CTA` (FL265), the German upper Class C, the free-route areas, `UPPER CTA`. FL180 was
  first proposed and corrected, because it dropped the London TMA.
- `TMA` is tested before `CTA`, as on APT 3 (session 5), and the words are whole words of the name, so that
  `UTA`, `CTAF` or a word containing the letters is not taken.
- The sim has no caution area and no TRSA; `CAUT` and `TRSA` never show (as on APT 3, CLAUDE.md).
- An air refueling track filed as a Warning Area shows as `WARN`. Nothing in the data tells it apart from a real one
  without guessing from its name; accepted.

### 6.2 Grouping

The sim's copies and sectors are grouped into areas by the core's `groupAirspaceAreas` (#410, #548, #523): copies by
`areCopies`, and the sectors of an area by a name key within 10 NM. Today that name key is the exact name, for Class B
and C only. **The core takes the name key from the caller** (a function from a boundary to its key or null; the KLN 90B
passes none and keeps the exact name for Class B and C, so it changes nothing). The KLN 89 passes:

- a TMA or CTA: the literal word and the words of the name before it (`LONDON TMA 8` → `TMA|LONDON`), whatever the
  sim's class of each sector, so that the numbered sectors of one TMA are one area even when they are filed under
  several classes;
- a Class B or C: the exact name, as now;
- any other type: null (copies only, as now).

- **The key of an area with a name key is that key** (the builder's call), as a Class B or C area's already is, so
  that SUA 1's area and its rank survive sectors entering and leaving the search.
- **The shown type comes from the KLN 89, not from `AirspaceArea.type`:** a function of the unit gives the type of an
  area by section 6.1's table, `TMA` and `CTA` from the name of any of its sectors before the sim's class (the field
  `type` of a joined TMA holds the class of one sector and is not used for it).

The area's name on SUA 1 is the area's name from the grouping (the shortest over its copies), cut as section 7.1 says.

### 6.3 The search and the list

- `NearestSuaList` (`kln89/src/data/navdata/NearestSuaList.ts`), a calculation tickable that runs after the five lists
  of 7a, with a boundary search session of its own (not the shared session of `NearestUtils`, so that APT 3's and the
  CTR page's searches never wait behind it), the filter of section 6.1's types.
- Every 16 s, and at the first calculation tick after every power-on by a request, as the waypoint lists (7a): a search
  around the receiver's position (the last known position without a fix), with the **adaptive radius** below. The sim
  reports the difference to its last search; an `AirspaceAreas` holds the boundaries by id, as the KLN 90B's alert
  does.
- When the answer is in: the boundaries are filtered by section 6.1, grouped by 6.2, and the five areas nearest by
  `distanceToAreaNm` (0 inside) within the radius are the list, nearest first. The order changes only with a search, as
  the waypoint lists' (7a, `resortEachTick` false); bearing and distance of the five are refreshed every calculation
  tick.
- **The adaptive radius** (the maintainer, 2026-12-06, after the measurements of section 10): it starts at 25 NM at
  every power-on. After an answer, when fewer than five areas lie within the radius, the next search doubles it (50,
  100, 200 NM at most) and is requested at the next calculation tick, not after 16 s, so that a sparse region fills its
  list within a few seconds. When the fifth nearest lies within half the radius, the next search halves it, never below
  25 NM. **A jump of the position resets it** (the builder's call, from the builder check): when the position has moved
  more than 10 NM since the last search (a slew, a reposition of the sim, a SET 1 entry without a fix; 16 s at 600 kt
  are 2.7 NM), the next search uses 25 NM again and is requested at the next calculation tick, so that a jump from a
  sparse region at 200 NM into London never hands over a 200 NM answer. The session stays: its next answer is the
  difference to its last search, which at 25 NM is at most the boundaries of the new 25 NM circle. An area found by a
  search counts only within that search's radius, so that every area of the list is one of
  the five truly nearest (an area beyond the radius may be nearer than one the search missed). The list is empty, and
  the menu says `No Nrst`, when no area lies within 200 NM.
- **No binding cap:** the sim cuts an answer at its cap in no order of distance (section 3), so the cap is set far
  above what the radius holds (5000; the densest search measured, London at 100 NM, held 3463 boundaries of the
  searched classes).
- The altitude does not count for the order (3-31, the note: an area below the aircraft is listed as well).
- A search that rejects keeps the list and shows on the error page, as a nearest list's does (#95).

### 6.4 The geometry the page needs

- **The nearest border point.** `BoundaryUtils.distanceToBoundaryNm` finds it and returns only its distance. The core
  gains a function that returns the point too (the distance function then uses it, unchanged in result), so that SUA 1
  can show the bearing to it; for an area, the nearest point of its nearest sector.
- **Vertically inside, above or below** (3-69): Class B, C, CTA and TMA are cylinders below their highest ceiling (as
  the KLN 90B's alert, #352, #523); any other area has its floor and its ceiling, a floor stored above ground counting
  as the surface and a ceiling stored above ground or unlimited as unlimited. Without an altitude input
  (`airdata.getIndicatedAlt()` null) every altitude is inside (3-69). The altitude is the indicated altitude with the
  barometer setting of the unit (3-69), as the Self Test page shows it.

## 7. The pages

### 7.1 SUA 1 (3-30, figure 3-93)

```
KANSAS CITY        row 0: the name, cells 7-22
CL B   1           row 1: the type in cells 7-10, the rank in cell 14, flashing
 Below 8000ft      row 2: the limits from cell 8
 012°  ↑   9.3nm   row 3: bearing in cells 8-11, the arrow in cell 14, the distance right-aligned to cell 22
```

- **The name:** the area's name in the unit's character set (`convertTextToKLNCharset`), cut to 16 cells. A trailing
  word that repeats the type is dropped (`TRUMAN A MOA` → `TRUMAN A`), and for a TMA or CTA the name is the stem of
  6.2 (`LONDON`), so that the type is not shown twice.
- **The rank:** 1 to 5 in cell 14, flashing like the rank of the waypoint pages (`RankField`'s look, no cursor stop).
- **The limits** in the altitude unit of SET 8 (`UnitFormat`):
    - a cylinder: `Below 8000ft` (figure 3-93);
    - floor at the surface, ceiling MSL: `Below 4300ft`;
    - floor MSL, ceiling unlimited: `Above 7000ft`;
    - floor and ceiling MSL: `1000ft-17999ft` (the builder's call: the guide shows no such page, and `1000ft to
      17999ft` of the message page, figure 3-200, does not fit 16 cells);
    - floor at the surface and ceiling unlimited: blank.
- **The bearing line** while the aircraft is laterally outside: the magnetic bearing to the nearest border point
  (`KLNMagvar`, as every bearing of the unit), three digits and the degree sign; the arrow of the relative bearing
  (`←↑→↓`, the font has all four) in cell 14, the bearing relative to the ground track rounded to the nearest of the
  four; the distance in the unit of SET 8, as the waypoint pages' bearing line shows it. Below 2 kt of groundspeed the
  track is not valid and the arrow cell is blank (the builder's call). Without a fix the line is dashed as the waypoint
  pages' (session 4's call), from the last known position.
- **Inside:** laterally inside and vertically inside: `*A/C INSIDE SUA*`; laterally inside but above or below:
  `*A/C ABOVE SUA*` or `*A/C BELOW SUA*` (3-30). Each is 16 cells, the whole row.
- **The area stays while the list changes:** the page holds the area it shows, as a nearest waypoint page holds its
  waypoint (3-29): a new search changes the rank in cell 14, and an area that left the five keeps showing without a
  rank, its bearing and distance still refreshed from the area held (the builder's call, by analogy with 7a).

### 7.2 SUA 2 (3-30)

Rows 0 and 1 as SUA 1 (the name, the type and the rank); rows 2 and 3 blank (section 4).

### 7.3 The keys on the pages of the menu

The SUA pages cannot be seen in the trainer; they take the keys as the FSS and CTR pages do (section 8), but for the
pulled inner knob, which scans the SUA ranks (3-31).

- **The inner knob, pushed:** the pages of the page, wrapping: SUA 1 and SUA 2; the two FSS pages; nothing on CTR,
  which has one page.
- **The inner knob, pulled:** on SUA 1 and 2 the next and the previous rank of the list (3-31, "second nearest through
  fifth"), on the page shown; from an area that left the list, rank 1. It stops at rank 1 and at the last rank (the
  builder's call). On FSS and CTR nothing.
- **The outer knob,** either way: the page closes and the page that was shown when NRST was pressed shows again, with
  its page number and its cursor off (the trainer: six cases). The knob does not then act on that page, unlike other
  pushed pages (MainPage's pop and dispatch again).
- **CLR and ENT:** nothing. CLR does not jump from SUA 2 (section 4).
- **CRSR:** in the trainer the cursor goes to the mode field `Leg`; the mode field comes with session 13, so CRSR does
  nothing until then (as on the NRST menu, 7a), and "Left for later" under session 13 gets the entry.
- **NRST:** the page closes and the menu opens in its place, so that CLR on the menu returns to the page before the
  first NRST (the trainer).
- **The page id:** `SUA 1` and `SUA 2` (figures 3-93 to 3-95), `FSS+1` on both FSS pages (the trainer: no `FSS 2`),
  `CTR`. No page bar on any of them.
- **Every opening starts on the first page** (SUA 1 at rank 1, FSS page 1; the trainer for FSS).

### 7.4 The FSS page (3-31, figures 3-96 and 3-97; the trainer)

```
GREEN BAY FSS      row 0: the station and its service, from cell 7
      118.70       rows 1-3: one to three frequencies in cells 13-18
      122.20
      122.55
```

- **Two pages, one per contact,** both `FSS+1`. With one contact there is one page, and its id is `FSS 1`: the `+`
  shows only with more than one page, as on every page (the builder's call; the trainer always had two).
- **The contacts:** the KLN 90B's `nearestFssContacts` (`NearestFss.ts`, #534), moved to the core: the FSS and AFIS
  frequencies of the airports of the nearest airport list, one contact per name at the nearest airport that has it,
  the two nearest, recomputed in every display tick from the list. The KLN 89's airport list holds the SET 6 criteria,
  as the KLN 90B's holds its own; accepted.
- **The page follows the list** while it shows, and keeps its page number (the trainer: page 2 then shows contact 2 of
  the new list); with one contact left, the page shows page 1.
- **One row for the name:** row 1 belongs to the frequencies of a direct contact (the trainer: three frequencies in
  rows 1 to 3). The core's `fssNameLines` keeps the service type when it cuts the station; the KLN 89 uses one line of
  16 cells (`GREEN BAY FSS`), the KLN 90B two of 11. `RDO` and `INF` (3-31 note) as the KLN 90B derives them.
- **Up to three frequencies** (3-31); a fourth of the sim's is dropped.
- **No contact at all** (no FSS or AFIS frequency at the nine nearest airports): ENT on `FSS?` gives `No Nrst`, as an
  empty list (the builder's call; the trainer always had contacts). When the contacts go while the page shows, the page
  stays with blank rows until a contact comes back (the builder's call).
- **Through a VOR** (`Tx`/`Rec`, figure 3-97): not built, the sim has no such data (section 2).

### 7.5 The CTR page (3-32, figure 3-98; the trainer)

```
CHICAGO CTR        row 0: the name and CTR, from cell 7
      135.55       rows 1-3: the frequencies in cells 13-18
```

- **The Centers:** the Center sectors at the present position (`NearestUtils.getAirspacesAt` with the Center type, the
  shared session), their frequencies without duplicates, sorted, as the KLN 90B's OTH 2 (#251). That look-up moves to
  the core.
- **The name:** the frequency's name (of the first frequency after the sort) and ` CTR` (`LOS ANGELES CTR`, figure
  3-98), the name cut so that ` CTR` stays within 16 cells. Sectors of two Centers at one point (on a boundary): the
  frequencies of both, the name of the first (the builder's call, as the KLN 90B's OTH 2).
- **Up to three frequencies,** rows 1 to 3 (figure 3-98 has two in rows 1 and 2; the trainer one in row 1).
- **A new look-up every 10 s while the page shows,** one at a time, as the KLN 90B's OTH 2 (#251; the trainer changed
  Center 0 to 15 s after the crossing). The first look-up starts when `CTR?` is chosen.
- **Outside every Center, or before the first look-up has answered:** ENT on `CTR?` shows the page, and the page shows
  blank rows until an answer with a Center comes (the builder's call: the trainer was always inside a Center, and ENT
  cannot wait for a search). A search that rejects keeps what is shown and goes to the error page, as the KLN 90B's.

### 7.6 The menu

- `SUA?`: `No Nrst` while the SUA list is empty (also before its first search has answered), as the waypoint types;
  otherwise SUA 1 at rank 1, pushed in the menu's place.
- `FSS?`: `No Nrst` without a contact; otherwise FSS page 1.
- `CTR?`: the CTR page (section 7.5).
- `NearestPlaceholderPage` and its rows are deleted.

## 8. The trainer check of 2026-12-06

The record's block "session 7b" and `docs/kln89-trainer-data/2026-12-06/report-fss-ctr.md`: the cells of the FSS and
CTR pages (sections 7.4 and 7.5); two FSS pages, both `FSS+1`, no page bar; the inner knob pushed toggles and wraps,
pulled does nothing; CLR and ENT do nothing; CRSR goes to the mode field; NRST opens the menu in the page's place; the
outer knob either way returns to the page shown when NRST was pressed; FSS opens on page 1 every time; the FSS page
follows the list in flight and keeps its page number (two changes 16.1 s apart, low to medium); `SUA?` without
airspace gives `No Nrst` and the menu stays. Not seen: a Center with two frequencies, the CTR page changing while
shown, a contact with two frequencies, `INF` or `RDO`.

## 9. The core: cuts and moves

Each a commit of its own with no behavior change, the KLN 90B's tests passing unchanged:

1. **The name key of the grouping** (`AirspaceAreas.ts`): `groupAirspaceAreas` and `AirspaceAreas.groupedAreas` take
   an optional function from a boundary to its sector name key; without it the exact name of a Class B or C, as now.
2. **The nearest border point** (`BoundaryUtils.ts`): a function that returns the nearest point and its distance;
   `distanceToBoundaryNm` and `distanceToAreaNm` built on it with the same results.
3. **`NearestFss.ts` to the core** (`klncore/src/data/navdata/NearestFss.ts`), with the line length as a parameter of
   `fssNameLines`; the KLN 90B's OTH 1 passes 11.
4. **The Center look-up to the core:** the part of the KLN 90B's `Oth2Page` that turns the Center boundaries into
   their sorted frequencies without duplicates, as a function of the core; `Oth2Page` calls it.

The KLN 89's code comes after them, with its tests.

## 10. Tick cost

**Measured in the sim on 2026-12-06** (the maintainer's PC, the debugger, a fresh boundary session with the searched
classes of section 6.1, the gaps between animation frames of the unit's page, normally 50 ms):

| Search around | Boundaries | Answer as JSON | Extra stall of the first answer |
|---|---|---|---|
| London, 25 NM | 592 | 4.9 MB | about 35 to 55 ms |
| London, 50 NM | 880 | 6.5 MB | about 60 to 75 ms |
| London, 100 NM | 3463 | 40 MB | about 440 to 575 ms |
| London, 200 NM | 6000 (the cap) | 107 MB | about 1.2 to 1.6 s |
| Frankfurt, 100 NM | 2982 | | about 1.2 s |

- The stall is the sim's handover of the answer to the page's JavaScript; it grows with the boundaries handed over. The
  maintainer saw the camera stutter while these searches ran.
- **Only the first answer of a session costs:** later searches of the same session report the difference, and 1 NM of
  movement added and removed nothing and stalled nothing (25, 50 and 100 NM). At 150 kt a search every 16 s moves the
  circle by 0.7 NM, which at 50 NM brings a few dozen boundaries.
- **The SDK's `LodBoundary` building** runs in slices of 0.5 ms per frame (`NearestLodBoundarySearchSession`), so it
  spreads and does not stall.
- **Our own handling,** measured in Node on the real London geometry (3463 boundaries, 122 201 vectors, fetched from
  the sim): filter, grouping and the distance of every area under 3 ms at 50 NM (164 areas) and under 10 ms at 100 NM
  (521 areas); the refresh of five areas below 0.1 ms.
- Leaving out classes A, D and E, which are searched only for the TMAs and CTAs, cut the boundaries by about a third
  only; not worth losing the TMAs.
- Coherent GT has no `performance.memory`; the size of the answer is the measure of memory: 4.9 MB at 25 NM, 40 MB at
  100 NM, held as `LodBoundary` objects while the session keeps them.

**Consequence:** the adaptive radius of section 6.3. The handling of an answer stays one step in one calculation tick
(the builder's call): at 25 and 50 NM, where dense regions stay, it measured under 3 ms in Node. The radius grows only
where fewer than five kept areas lie within it, and a region dense in Class D and E is in practice dense in special
use airspace too (London, Frankfurt, Kansas and Utah each held more than a hundred kept boundaries whose boxes reach within 50 NM,
North Dakota at 100 NM). If the
measurement after the build exceeds the bar at a grown radius, the remedy is to cap the growth at 100 NM, not to spread
the work over ticks; the result goes into the roadmap's block either way.
Dense regions stay at 25 NM (a first answer of about 50 ms on the
maintainer's PC, once per power-on and after a jump of the position), sparse regions grow toward 200 NM where few
boundaries make it cheap. **The first answer at 25 NM in Europe is above the bar** of 33 ms at ten times slower, and
no radius avoids it (204 boundaries lie within 10 NM of EGLL); it comes once per power-on and is accepted, to be
written into the roadmap's block. The builder measures again after the build: the handling of an answer in Node, and
in the sim the stall of the first answer at power-on near London.

## 11. The KLN 90B: #570, #571, #572

The measurements of this session found three bugs of the KLN 90B, filed on 2026-12-06 and fixed in this session at the
maintainer's request ("to keep both together"), each in a commit of its own (`fixes #NN`) with its test:

- **#571, the en-route Class C blocks:** the core gains the rule of section 6.1 for Class B and C (dropped with an unlimited
  ceiling or one stored MSL above FL195) as a function both units use. The KLN 90B's alert and `AirspacesAlongRoute` (TRI 2, 4 and 6) drop
  a Class B or C that fails it. Its tests: a Class C of FL100 to FL660 around the aircraft gives no `INSIDE SPC USE
  AIRSPACE`, a Class C of the ground to 4000 ft still does; the same on TRI 2.
- **#570, the alert's search:** instead of 100 NM with a cap of 100, a circle centered halfway along the track of the
  next 10 minutes, with a radius of half the 10-minute distance plus the 2 NM of KLN 90B 3-40 plus the distance flown
  until the next search (10 s at the groundspeed), never below 5 NM; the cap 5000. The #412 cleanup of the warned and
  entered keys of an area that left the search stays as it is: the circle holds the whole region in which an area can
  be warned of or entered (the 10-minute track, the 2 NM, the movement until the next search), so an area that leaves
  it has already lost its condition, and its key was deleted by the check itself; turning back toward an area alerts
  again, as it does today (the builder check's question, answered by the code). Its tests: the search's center,
  radius and cap at a groundspeed and track (the session's call recorded by the fake), and an area the old cap would
  have dropped (a fake session that returns at most `maxItems`, in an order that puts it last) now alerts.
- **#572, the TRI search:** `MAX_SEARCH_RADIUS` from 100 to 25 NM, the cap of each circle from 200 to 5000. Its tests:
  a leg of 100 NM is searched in circles of at most 25 NM, each with the cap 5000; a crossing that a capped fake would
  have dropped is found.

The KLN 90B's other searches stay: APT 1's airspace row (`getAirspacesAt` at radius 0, cap 100) held 41 to 93 boxes at
EGLL, EDDF, KSEA, KORD and KJFK, and OTH 2's Centers (radius 0, cap 20) 2 to 14; both below their caps. The KLN 89's
APT 3 uses the same search as APT 1, and its CTR page the same as OTH 2.

## 12. Calls without a source

The ceiling limit of FL195; the TMA and CTA stems as one area; the
name without its type word; the format of two limits; the blank limits of an area from the surface to unlimited; the
arrow blank below 2 kt; the area kept on SUA 1 after it left the list; the pulled knob stopping at rank 1 and at the
last; a Warning Area that is an air refueling track listed as `WARN`; the SUA pages taking the keys of the FSS and
CTR pages; `FSS 1` with a single contact; `No Nrst` on `FSS?` without a contact; the FSS page left blank when its
contacts go; the CTR page shown blank outside every Center and before its first answer; the name of the first Center at
a boundary; three frequencies at most on FSS and CTR; CRSR doing nothing until the mode field comes; the jump of
10 NM that resets the SUA radius.

## 13. Left to the builder

The builder check of 2026-12-06 asked four questions, settled as calls above: the radius reset at a jump (6.3), the
handling in one tick with growth capped at 100 NM as the remedy (10), the #412 cleanup left as it is for #570 (11),
the TMA key by the literal word with the key as the area's key and the type from the unit (6.2).

- The names of the new classes and files, within the KLN 90B's structure.
- How the pushed pages tell the status column their page id (a pushed page has no page type today).

## 14. Done when

Every entry of the NRST menu leads to its list or to `No Nrst`; the placeholder is gone; the tick cost is measured and
recorded; #570, #571 and #572 are fixed with their tests.
