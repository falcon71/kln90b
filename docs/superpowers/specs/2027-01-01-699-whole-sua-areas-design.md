# Whole special use airspace areas for the SUA list (#699)

Approved by the maintainer on 2027-01-01. Branch `699-whole-sua-areas`.

## Intent

NAV 4 outlines the whole of each of the five nearest areas (KLN 89 3-44: only the outer lateral boundary of a Class B, Class C, CTA or TMA), and SUA 1
takes its ceiling from the whole area. Today the list holds only the sectors its own circle found, 25 NM where five areas are near. A pilot can read the
missing part as free airspace.

The airspace alert has the same need and already completes its areas by a second search (#573). That search becomes a class of the core which the alert
and the list share.

**Goals:** whole areas in the list. One completion per area, whoever needs it. Never two answers of these searches in one frame.

**Non-goals:** any change of what the alert warns of in either unit, of the ranking of the list or of its adaptive radius. A cheaper completion of a
single area (below, "Left out").

**KLN 90B:** not affected by the bug. Its alert completes its areas, and its TRI lists show no limits and no outline. It takes the shared class with the
alert as its only user.

## What the sim's navdata shows

Read in MSFS 2024 on 2027-01-01 through the Coherent GT debugger, with the grouping rebuilt in a script. "Held" is what a circle of 25 NM gives.

| Area, from | Boundaries held / found | Steps of 5 NM | Data | Longest frame gap |
|---|---|---|---|---|
| Seattle Class B, the position of the issue | 54 / 60 | 9 | 0.45 MB | 65 ms |
| New York Class B, N 40.2 W 74.6 | 41 / 47 | 12 | 1.25 MB | not measured |
| London TMA, N 51.4 W 1.3 | 30 / 40 | 23 | 12 MB | 116 ms |
| Paris TMA, N 48.5 E 2.9 | 23 / 28 | 23 | 10 MB | 74 ms |
| Milan CTA, N 45.3 E 9.6 | 46 / 77, stopped at 130 of 173 NM | 26 | 26 MB | 235 ms |

| Madrid CTA, N 40.8 W 3.9 | 1 / 1, stopped at 150 of 420 NM | 30 | 9 MB | 93 ms |

- **`MADRID CTA` is one sector over all of Spain and the sea west of it,** so the search for the rest of it runs to 420 NM and finds nothing. Every
  measured area of several sectors has its target at 173 NM or less and its last new sector at 75 NM or less (Stockholm, Toronto and Sydney looked at too).
- A normal frame of the instrument took 40 to 57 ms. The list's own first answer of 25 NM took 93 to 194 ms at these places.
- TMAs and CTAs are affected as Class B and C are.
- The ranking and the distances are right today: a sector the circle misses lies farther away than its radius.
- No place showed a ceiling that the missing sectors changed. That effect of the issue stays possible and is fixed with the rest.

## Approaches

1. **One completion shared by the alert and the list (chosen).** An area both need is loaded and held once, and one place decides which search runs next.
   It changes the alert's code in both units, which the tests hold.
2. The same class, one instance each. The alert stays closer to what it is, but an area near both is loaded twice, and two searches can answer in the
   same frame.
3. Only Class B and C. Cheap, and enough in the US, but the European outlines stay wrong.

Ruled out: widening the list's own circle. It loads every class around, 40 MB and a stall of about half a second at 100 NM around London (the design of
session 7b).

## The design

### `AreaCompletion` (core, `klncore/src/data/navdata/`)

It takes over from `AirspaceAlert`: the area searches, their session, the steps of `STEP_RADIUS_NM`, the class masks, the target radius and the joining
of what was found with what the user holds. The rules of #573 and #583 stay as they are.

- **Users.** The alert and the list each register once, with a priority. A user hands over the areas it wants, in its order, each with its boundaries. It
  gets back every area with all sectors known so far, and whether the area is whole. The area keeps the key, the name and the type the user gave it, so
  that messages and ranks keep their identity. Areas that are no cylinder (MOA, restricted and so on) come back as they are, always whole.
- **Which area is searched.** One step per calculation tick. The alert's areas come first, then the list's, nearest first. A search that has begun goes on
  while its area is wanted, unless a user of a higher priority wants one: a switch starts the circle at 5 NM again.
- **The limit.** No circle is larger than 200 NM, and an area whose search has reached it counts as whole. The alert gains by it in both units: it searched
  to 420 NM for `MADRID CTA`, at least 84 s in which it gave no message of that area.
- **How long an area is kept.** As long as one user wants it.
- **A paused user.** While the alert is off, inhibited by an approach mode or without a fix, its areas are kept but not searched, as now. What the list
  wants goes on.
- **Matching.** Two requests mean the same area if they share a boundary of it, whatever their keys (changed while planning, 2027-01-01: the key had to
  be equal too). A boundary is in exactly one area. Unrelated airports can have areas of one name (`AIRSPACE CLASS C`), and the key of one area differs
  between two users when only one of them sees a second area of that name.
- **One search at a time.** The users' own circle searches go through the same gate: none starts while another search waits for its answer. When several are
  due in one tick, the alert's circle goes first, then the list's, then a completion step. For that the KLN 89 ticks the list after the alert, and the
  completion after both.
- **Progress.** After each answer the users of that area are told. The alert judges its areas again, as now.
- **Failure.** A failed step is reported through the tick and repeated in the next one, as now (#584).

### `AirspaceAlert` (core)

It keeps its circle, its messages and its judgement, and asks the completion for its areas. It still judges a cylinder area only when it is whole.

### `NearestSuaList` (KLN 89)

- After each of its searches it hands the five areas to the completion. An area is in the list at once, with its rank and distance, and **its sectors grow
  until it is whole**: for about 9 s at Seattle, about a minute for the three large areas west of London, and longer while the alert's areas come first.
  Hiding the outline until then would show less than today.
- The order of the list still changes only with a search.
- If two entries turn out to be parts of one area, which no measured place showed, the next search lists it once.

### `NearestSuaPage` (KLN 89)

SUA 1 holds the area object it was opened with. It follows the list's present one of the same key, so that the ceiling and the distance use the sectors
that have come in. NAV 4 reads the list at every redraw and needs no change.

## Tests

- The alert's tests of both units keep their assertions; only the set-up builds and ticks the completion too.
- The completion gets tests of its own in the core: sharing, priority, pausing, release, equal names at two airports, one search at a time, failure.
- The list (render stage): with five areas within 25 NM, an area whose sectors lie beyond has all of them, for a Class B and for a TMA; the ranks and the
  radius stay as they are.
- SUA 1: the ceiling follows a sector that comes in while the page shows. NAV 4: no border inside the area, and the outline of the far sector.

## Tick cost

A throwaway benchmark in Node over dense synthetic data of the measured size, by the bar of the root CLAUDE.md: the grouping after an answer with the areas
of both users, the refresh of the distances each second, and a redraw of NAV 4 with five whole areas. If one fails the bar, the joined area is kept until
its boundaries change, or the work is spread over frames as the alert's is.

## Commits

1. `references #699`: `AreaCompletion` with its tests, not used yet.
2. `references #699`: the alert of both units on it, no change of behavior but the limit of 200 NM.
3. `fixes #699`: the list and SUA 1 on the completion, with the tests and the documents (`kln89/docs/architecture.md` and its brief,
   `kln90b/docs/architecture.md`, `klncore/docs/contents.md`, `kln89/docs/decisions.md` for the growing outline).

## Left out

- **The worst frame gap stays** (235 ms in one step at Milan). The alert has it today in both units. A circle around the middle of the known sectors
  instead of the first one would need a smaller radius (72 in place of 103 NM for the London TMA, before the margin); whether it saves the large steps
  was not measured.
- **A look in the sim** is not needed for the fix. The maintainer may want to see the outlines on NAV 4 afterwards.

## Left to the builder

Names, the shape of the interface between the completion and its users, and the wording of the documents.
