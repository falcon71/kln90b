# OTH 1: the nearest flight service stations (#534)

**Intent.** OTH 1 always shows `NO NEAREST FSS`, because the sim was thought to have no FSS data. It has: airports
carry FSS-type frequencies (type 11, the US FSS and the European and Canadian RDO services), and AFIS arrives as a
Unicom whose name ends in `INFORMATION` (#481). OTH 1 should show the two nearest points of contact, as the Pilot's
Guide describes on 3-52 (figures 3-160, 3-161).

**Goals.**
- OTH 1 shows up to two contacts, one per page, nearest first: the station's name with its service type on lines 1
  and 2, and one to four frequencies on lines 3 to 6.
- FSS, RDO and INF services count, as the note on 3-52 says (maintainer, 2026-11-27).
- No extra navdata search and no extra tick cost while OTH 1 is not shown.

**Non-goals.**
- VOR duplex contacts (`TX 122.10` / `REC` on a VOR, figure 3-161) and stand-alone remote outlets: the sim has
  neither, so a contact is always an airport frequency at the airport's position.
- Independence from the SET 6 criteria and the 9-airport limit (below).

**Approaches.**
- *Chosen (maintainer):* `Oth1Page` derives the contacts on each display tick from the airports already in the
  airport nearest list (`props.nearestLists.aptNearestList.getNearestList()`), through a pure function. The list holds
  full `AirportFacility` objects with their frequencies, so nothing is loaded. The work is a loop over at most 9
  airports, and only while the page is shown.
- *Rejected:* a separate calculation tickable that keeps a contact list next to the airport nearest list: more wiring,
  work done while the page is hidden, and nothing else needs the data.
- *Rejected:* computing inside `AirportNearestList.search()`: it runs every 10 s, but the ranking by distance changes
  in between, so it would have to be redone at 1 Hz anyway.
- *Rejected:* an own nearest search for FSS airports (the issue's point 2): the extra search the reuse avoids.

**Consequence of the reuse (accepted).** Only the 9 nearest airports that pass the SET 6 criteria are looked at. In
the real AIRAC 2607, the nearest airport with an FSS/RDO frequency was among the 9 nearest airports at about 30 of
40 random positions each in the US and Europe, and at 37 or more in Canada and Alaska. The sim has more small fields,
so the rate there is somewhat lower, and the second page appears less often. With SET 6 on HRD, a contact at a
soft-surface field is not found. Outside the 9 airports the page says `NO NEAREST FSS`.

## Design

**The function** (`kln90b/data/navdata/NearestFss.ts`, the builder may pick the name): takes the nearest airport list
and returns the contacts ranked by the airport's distance.
- An airport frequency counts when its type is `FacilityFrequencyType.FSS`, or when it is a `Unicom` whose name ends
  in `INFORMATION` (the #481 rule on APT 4).
- *Grouping:* entries with the same name are one contact. A name at several airports counts once, at the nearest of
  them, with that airport's frequencies of that name only. Within the airport, its frequencies keep the sim's order,
  without duplicates, at most four (3-52).
- *Name and service type:*
  - a name ending in ` RADIO` drops that word and gets `RDO`;
  - a name ending in ` INFORMATION` drops that word and gets `INF`;
  - any other name gets `FSS` at a US airport and `RDO` elsewhere, where US is `getCountry(airport) === "USA"`
    from `data/CountryMap.ts` (maintainer, 2026-11-27, for consistency with the country rule used elsewhere).
  
  Sim samples: `COLUMBUS` (KONL) → `COLUMBUS FSS`, `OLANDA` (ESMZ) → `OLANDA RDO`, `LONDON RADIO` (CYXL) →
  `LONDON RDO`, `LAVAL INFORMATION` (LFOV) → `LAVAL INF`.
- *Frequencies* are formatted as on APT 4: two decimals for VHF, kHz without a decimal point for HF (3-45, 3-52).
  Move `Apt4Page.freqString` to a shared place rather than copy it.

**The page** (`Oth1Page`):
- *Layout:* the name and service type are wrapped word by word over lines 1 and 2 (11 columns, left-aligned):
  `AUSTIN FSS` on one line, `FT DODGE` / `FSS` on two (figures 3-160, 3-161). The frequencies are right-aligned on
  lines 3 to 6. Claude's call: when the name does not fit in two lines, the station part is cut so that the service
  type stays visible; a single word longer than 11 columns is cut to 11.
- *No contact:* one page with today's `NO NEAREST` / `FSS` text.
- *Page count:* `numPages` is the number of contacts, at most 2, at least 1. With two pages `MainPage.leftPageName`
  shows `OTH+1` already.
- *Changes while shown:* the contacts are derived again on each display tick, as CTR 2 does with its waypoints
  (#301). The page count follows, and the current page is clamped when the second contact goes. The page redraws when
  its text changes.
- The TODO comment goes; the class comment cites 3-52 and this sim check.

**Tests** (cheapest stage that sees it):
- Unit: the function, covering the type filter (FSS, `INFORMATION` Unicom counted; a plain Unicom and other types
  not), the ranking, the grouping by name across airports and within one, the four-frequency limit, the suffix rules
  including US vs. non-US for a bare name, and HF formatting.
- Render: OTH 1 with no contact, one contact, two contacts (`OTH+1`, both pages), a two-line name, and a contact going
  away while the second page is shown. Test facilities are invented, not copied from navdata.

**Constraints.** No public contract is touched. `es2017`. Display text stays within `data/Text.ts` characters (the
names come from the sim's database and already are). One commit `fixes #534` with the tests.

**Left to the builder.** File and function names, how the render tests feed the nearest list, and how the page
detects that its text changed.
