# Smaller APT page fixes (#474, #475, #476, #481, #486) — design

Date: 2026-11-25. Short design for a small change; approved by the maintainer in the brainstorming session.

## Intent

Five small, independent bugs on the APT pages, each fixed in its own `fixes #NN` commit with its test. They make the
pages show the right airport, the right sub-page and the right frequency labels. The labels follow the real unit's
database where the sim's data allows it (Pilot's Guide 3-45).

## Goals and non-goals

- Goal: each issue's reproduction behaves as the issue expects, held by a render test.
- Non-goal: redesigning the APT 3 sub-page model, the APT 7 nested page or the frequency list beyond these fixes.
- Anti-goal: the page moving out from under an active cursor, or changing how scanning behaves with the cursor off
  (except where an issue asks for it).

## Approaches considered

- **#475** (APT 3 jumps to the diagram while the identifier is being entered):
  - (a) Remember that the list was shown and keep it in every case. This also changes scanning with the cursor off,
    which today goes back to the diagram.
  - (b) Remember the pilot's choice of diagram or list. This needs extra state, and it still needs a cursor guard.
  - (c) **Chosen:** while the cursor is on, stay on the runway list; otherwise keep today's clamp. This is the
    smallest change that fixes the report, and it leaves scanning as it is. (Claude's call, stated to the maintainer.)
- **#486** (APT 7 keeps the previous airport after a scan): rebuilding the nested `Apt7ProcedurePage` in
  `Apt7Page.changeFacility` would lose the cursor when the identifier is changed on the nested page itself, because
  that path also calls the parent. **Chosen:** a method on `Apt7ProcedurePage` that sets the airport and the procedure
  type together (identifier field, active arrow, procedure list). `Apt7Page.changeFacility` calls it.
- **#481** (FSS labeled AFIS): the issue offered (1) always `RDO` or (2) choosing by the frequency name. The sim check
  below shows that the name never says AFIS for the FSS type, so (2) has nothing to go on. **Chosen by the
  maintainer:** FSS → `RDO`, plus AFIS for the Unicom entries that are really AFIS (below).

## Sim check (2026-11-25, MSFS 2024, sim-debugger `facility`)

The AIRAC 2607 types were compared with what the sim delivers. Type 11 is the SDK's `FacilityFrequencyType.FSS`, and
type 3 is `Unicom`.

- AIRAC `FSS` at US airports (KONL, PAIL) → type 11, named after the station (`COLUMBUS`, `KENAI`).
- AIRAC `RDO` in Europe (ESMZ, EDEM, EHHV) and Canada (CYDA, CYXL, CYKJ) → type 11 (`OLANDA`, `… RADIO`).
- AIRAC `INF` (AFIS) in Europe, Africa and Indonesia (LFOV, LGML, EDFE, LFPN, GASO, WAGB, WAFK) → **type 3**, with a
  name ending in `INFORMATION` (`LAVAL INFORMATION`).
- US Unicom (KOSH, KSEZ, KHAF, 0S9) → type 3, named after the airport. None ends in `INFORMATION`.

## Design

- **#474:** `Apt4Page.changeFacility` goes back to frequency page 0 after `buildFreqList()`, as APT 3 does.
- **#475:** in `Apt3Page.changeFacility`, while the cursor is active and a list page is shown, the target stays the
  first list page (`mapPage.numPages` after the change). With the cursor off, today's
  `Math.min(currentPage, mapPage.numPages)` stays.
- **#476:** `Apt3MapPage.redraw` and `SuperNav5Page.drawRunways` skip one-way runway arrays with fewer than two ends
  (a designation without `-`), in both the line loop and the label loop. The other runways are drawn. The bounding
  box may still include the lone end. The `//todo … heliports` comment is replaced with a note on this.
- **#481:** `Apt4Page.freqTypeString` maps `FSS` to `RDO `. A `Unicom` whose name ends in `INFORMATION` shows as
  `AFIS`; every other Unicom stays `UNIC`. The label therefore depends on the frequency's name and not only its type.
  The code comment cites 3-45 and this sim check. The existing test that expects `AFIS 122.20` changes to
  `RDO  122.20`, and new cases cover the AFIS Unicom and a plain Unicom.
- **#486:** a new `Apt7ProcedurePage` method sets the airport and the procedure type together (the base
  `changeFacility`, the identifier field, the active arrow, a redraw). `Apt7Page.changeFacility` calls it in place of
  `setProcedureType` alone. The nested page's own identifier callback must not be disturbed: the cursor and the
  identifier being entered stay.

## Constraints

- One commit per issue, each with its test and doc changes (CLAUDE.md). Manual page references stay, and new ones
  are added (3-44, 3-45, 3-24).
- Tests at the cheapest stage that observes the behavior: render tests in `test/render/pages/…`.
- No public contract is touched.

## Left to the builder

- The exact shape of the #486 method and how `Apt7Page` decides whether the nested page needs it.
- How the #475 test drives the identifier to a non-matching value and back (the existing `Apt3Page.test.ts` helpers).
- Whether the #476 test uses a fake airport with a `H1` runway in the render harness's navdata fixtures.
