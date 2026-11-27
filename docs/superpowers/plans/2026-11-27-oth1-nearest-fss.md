# OTH 1 Nearest FSS Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** OTH 1 shows the two nearest FSS/RDO/INF points of contact from the airports of the nearest airport list,
instead of always `NO NEAREST FSS` (#534).

**Architecture:** A pure function turns `aptNearestList.getNearestList()` into ranked, grouped contacts. `Oth1Page`
calls it on every display tick and in its constructor, sets `numPages` (1 or 2) and redraws when its text changes.
APT 4's frequency formatting and AFIS test move to a shared module that both pages use.

**Tech Stack:** TypeScript (es2017), MSFS Avionics Framework (FSComponent), Vitest (unit and render stages).

**Spec:** `docs/superpowers/specs/2026-11-27-oth1-nearest-fss-design.md`

## Global Constraints

- One commit for the whole fix, message starting `fixes #534`, with its tests (CLAUDE.md: one commit per issue). Task 1
  does not commit; Task 2 commits both tasks.
- Branch `oth1-nearest-fss` (exists, holds the design commit).
- `target: es2017`: no newer runtime features.
- No public contract changes (H events, LVars, panel.xml keys, SimVars, persisted data).
- Manual references stay and are added: 3-52 (OTH 1, figures 3-160, 3-161), 3-45 (frequency format). Never copy
  manual text.
- Test facilities are invented, never copied from navdata. A test without manual backing says `characterization` in
  its title (test/README.md).
- Run `npx tsc --noEmit` and the full `npm test` before the commit.

## Review Focus

1. Turning the inner knob backwards from OTH 2 into OTH 1 with two contacts should land on the second contact (OTH+1,
   page 2). This needs `numPages` set in the constructor, because `PageTreeController.moveSubpage` calls
   `setCurrentPage(numPages - 1)` right after creating the page. Test in Task 2.
2. Just after power-on, before the first nearest search, the list is empty: the page must show `NO NEAREST FSS`
   without an error. Covered by Task 2's "no contact" test, which reads the page before any search, and the unit test
   with an empty list.
3. The sim may list the same frequency twice under one name, or more than four frequencies: listed once each, at most
   four. Unit test in Task 1.
4. A station name too long for two lines must keep its service type visible. Unit test of the wrap in Task 1.
5. A frequency with an empty name is a contact named by its service type alone (`FSS`), not a crash. Unit test in
   Task 1.

---

### Task 1: Contacts from the nearest airports

**Files:**
- Create: `kln90b/data/navdata/Frequencies.ts`
- Create: `kln90b/data/navdata/NearestFss.ts`
- Modify: `kln90b/pages/right/Apt4Page.tsx` (remove `freqString`, use the shared functions; the `Unicom` case calls
  `isAfis`)
- Test: `test/unit/data/navdata/NearestFss.test.ts` (create), `test/unit/data/navdata/Frequencies.test.ts` (create)

**Interfaces:**
- Produces, in `Frequencies.ts`:
  - `formatFrequency(freqMHz: number): string`: the body of today's `Apt4Page.freqString`, unchanged (3-45: at or
    below 30 MHz the kHz value without a decimal point, otherwise `padFixed(freqMHz, 3, 2)`).
  - `isAfis(freq: FacilityFrequency): boolean`: `freq.type === FacilityFrequencyType.Unicom &&
    freq.name.endsWith("INFORMATION")` (#481).
- Produces, in `NearestFss.ts`:
  - `export type FssService = "FSS" | "RDO" | "INF";`
  - `export interface FssContact { station: string; service: FssService; frequencies: string[]; }`.
    `frequencies` holds formatted texts, 1 to 4 of them.
  - `nearestFssContacts(airports: NearestWpt<AirportFacility>[]): FssContact[]`: all contacts, nearest first.
  - `fssNameLines(contact: FssContact): [string, string]`: lines 1 and 2, each at most 11 characters, not padded.

- [ ] **Step 1: Write the failing unit tests**

  Build the airports with `airport(ident, lat, lon, {region})` from `test/harness/navdata/builders.ts` (its default
  region `K1` is US) and add `frequencies` as `Apt4Page.test.ts` does with its `freq()` helper. Wrap each airport in
  `{facility, distance, bearingToTrue: 0, index}` in the order of distance. Cite 3-52 in the `describe`.

  `nearestFssContacts`:
  - A US airport (K1) with FSS `COLUMBUS` 122.6 and 122.2 gives
    `[{station: "COLUMBUS", service: "FSS", frequencies: ["122.60", "122.20"]}]`.
  - Region `ES` with FSS `OLANDA` 123.65 gives `{station: "OLANDA", service: "RDO", frequencies: ["123.65"]}`.
  - FSS `LONDON RADIO` (region `CY`) gives station `LONDON`, service `RDO`. Unicom `LAVAL INFORMATION` (region `LF`)
    gives station `LAVAL`, service `INF`.
  - Not counted: a Unicom `KAAA AIRPORT`, and a Tower, CTAF and ATIS frequency. An airport with only these gives `[]`.
    An empty list gives `[]`.
  - Grouping within an airport: FSS `KENAI` 122.2, `KENAI` 123.6, `ILIAMNA` 134.95 at one airport gives two contacts
    in that order, KENAI with `["122.20", "123.60"]`.
  - Grouping across airports: `KENAI` 122.2 at the nearer airport and `KENAI` 123.6 at the farther one gives one
    contact, with `["122.20"]` only.
  - Ranking: the contact of the nearer airport comes first, whatever the order of frequencies.
  - Same name, same frequency twice: listed once. Six different frequencies under one name: the first four in the
    sim's order.
  - An FSS frequency with the empty name at a US airport gives `{station: "", service: "FSS", ...}`.
  - HF: FSS `ARCTIC` 5.68 MHz gives frequency `"5680"`.

  `fssNameLines`:
  - `AUSTIN` FSS → `["AUSTIN FSS", ""]`.
  - `FT DODGE` FSS → `["FT DODGE", "FSS"]`.
  - `SIOUX LOOKOUT` RDO → `["SIOUX", "LOOKOUT RDO"]`.
  - `GRAND JUNCTION` FSS → `["GRAND", "JUNCTIO FSS"]` (overflow: the station part is cut, the service stays).
  - `NORTHWESTERNLY` RDO → `["NORTHWESTER", "RDO"]` (a word longer than 11 is cut to 11).
  - empty station, FSS → `["FSS", ""]`.

  `formatFrequency`: `122.6` → `"122.60"`, `123.655` → `"123.66"` (as APT 4 rounds today), `5.68` → `"5680"`.
  `isAfis`: true for Unicom `LAVAL INFORMATION`, false for Unicom `KAAA AIRPORT` and for FSS `LAVAL INFORMATION`.

- [ ] **Step 2: Run them to see them fail**

  Run: `npx vitest run test/unit/data/navdata/NearestFss.test.ts test/unit/data/navdata/Frequencies.test.ts`
  Expected: FAIL, the modules do not exist.

- [ ] **Step 3: Implement `Frequencies.ts` and switch `Apt4Page` to it**

- [ ] **Step 4: Implement `NearestFss.ts`**

  - A frequency counts when `type === FacilityFrequencyType.FSS` or `isAfis(freq)`.
  - Go through the airports in list order (the list is sorted by distance). Within one airport, group by the
    frequency's full name in order of first appearance. A name already taken by a nearer airport is skipped.
  - Service and station, from the full name: ends in `" RADIO"` → station without it, `RDO`; ends in
    `" INFORMATION"` → station without it, `INF`; otherwise the whole name, `FSS` if
    `getCountry(airport) === "USA"` (`data/CountryMap.ts`), else `RDO`.
  - `fssNameLines`: greedy word wrap of the station words plus the service word into two lines of 11, each word cut
    to 11 first. If the words do not fit, line 2 becomes the station text not on line 1, cut to
    `11 - 1 - service.length` characters and right-trimmed, then `" "` and the service.
  - Class comment: 3-52, the sim check (spec), and the reuse of the nearest airport list (no search of its own).

- [ ] **Step 5: Run the unit tests and APT 4's render tests**

  Run: `npx vitest run test/unit/data/navdata test/render/pages/right/Apt4Page.test.ts`
  Expected: PASS.

### Task 2: OTH 1 page

**Files:**
- Modify: `kln90b/pages/left/Oth1Page.tsx`
- Test: `test/render/pages/left/Oth1Page.test.ts` (rewrite; the characterization test goes)

**Interfaces:**
- Consumes: `nearestFssContacts`, `fssNameLines`, `FssContact` from Task 1;
  `this.props.nearestLists.aptNearestList.getNearestList()`.

- [ ] **Step 1: Write the failing render tests**

  Boot with invented airports near the default position (47 N, 8 E), e.g. 0.1° and 0.2° north. Wait
  `NEAREST_SEARCH_WAIT_MS` (`test/harness/boot.ts`), then `unit.panel.selectPage('L', 'OTH 1')`. Read rows with
  `Screen.read().rows('L')` and the name with `Screen.read().leftName()`. Every test also expects
  `unit.errors` to equal `[]`. The `describe` cites 3-52.

  - **No contact:** an airport with only a Tower frequency. Rows `["NO NEAREST ", "FSS        ", "", "", "", ""]`
    (padded to 11), name `OTH 1`. The same rows right after boot, before the first search.
  - **One contact:** KAAA (K1) with FSS `FT DODGE` 122.2 and 122.55. Rows
    `["FT DODGE   ", "FSS        ", "     122.20", "     122.55", "           ", "           "]`, name `OTH 1`.
  - **Two contacts:** the nearer airport (region `ES`) with FSS `OLANDA` 123.65, the farther (region `LF`) with Unicom
    `LAVAL INFORMATION` 118.5. Name `OTH+1`, rows 1–3 `"OLANDA RDO "`, `"           "`, `"     123.65"`. After
    `unit.panel.inner('L', 1)`: name `OTH+1`, row 1 `"LAVAL INF  "`, row 3 `"     118.50"`. One more inner step
    shows `OTH 2`.
  - **Backwards into OTH 1:** with the two contacts, select `OTH 2`, then `inner('L', -1)`: row 1 `"LAVAL INF  "`.
  - **A contact goes while page 2 is shown:** two contacts, page 2 shown. Move the second airport out of the list,
    for example by setting SET 6 to hard surfaces with the second airport on grass (`airport(…, {surface:
    RunwaySurfaceType.Grass})`) and calling `unit.props.nearestLists.aptNearestList.updateFilters()`, then wait
    `NEAREST_SEARCH_WAIT_MS`. Expected: name `OTH 1`, row 1 the first contact (`"OLANDA RDO "`).

- [ ] **Step 2: Run them to see them fail**

  Run: `npx vitest run test/render/pages/left/Oth1Page.test.ts`
  Expected: FAIL. The page shows `NO NEAREST FSS` for every case except "no contact".

- [ ] **Step 3: Implement `Oth1Page`**

  - Six `TextDisplay` rows as children. Rows 1 and 2 are `fssNameLines` padded to 11. Rows 3 to 6 are the
    frequencies, `padStart(11)`, empty rows padded. With no contact, rows 1 and 2 are `NO NEAREST` and `FSS`.
  - `private contacts: FssContact[]`, refreshed by a private method that also sets
    `numPages = Math.min(Math.max(contacts.length, 1), 2)` and clamps `currentPage` to `numPages - 1`. Call it in the
    constructor (Review Focus 1) and at the start of `tick(blink)`. Set `requiresRedraw` when the shown text differs
    from the last drawn text or the page changed; `setCurrentPage` already sets it.
  - `redraw()` writes the texts of `contacts[currentPage]`.
  - Class comment: 3-52, figures 3-160 and 3-161, and the design doc. The TODO goes; the YouTube link stays as the
    source of the empty page's text.

- [ ] **Step 4: Run the page tests**

  Run: `npx vitest run test/render/pages/left/Oth1Page.test.ts test/render/pages/left/pageNames.test.ts`
  Expected: PASS.

- [ ] **Step 5: Full verification**

  Run: `npx tsc --noEmit` then `npm test`
  Expected: no type errors; all tests pass.

- [ ] **Step 6: Commit**

  ```bash
  git add kln90b/data/navdata/Frequencies.ts kln90b/data/navdata/NearestFss.ts kln90b/pages/right/Apt4Page.tsx \
          kln90b/pages/left/Oth1Page.tsx test/unit/data/navdata/NearestFss.test.ts \
          test/unit/data/navdata/Frequencies.test.ts test/render/pages/left/Oth1Page.test.ts
  git commit -m "fixes #534 OTH 1 shows the nearest FSS, RDO and INF contacts from the nearest airports"
  ```
  End the message with the `Co-Authored-By` line.
