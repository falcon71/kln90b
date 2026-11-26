# OBS mode and the activation of FPL 0 (#495, #496, #537, #503) — design

Date: 2026-11-26. Short design for a small change; approved by the maintainer in the brainstorming session.

## Intent

The unit gets into states where the course it shows is not the course it navigates, and a `USE?` during a Direct To
does not do what the KLN 89 trainer does. All four issues come from one cause: `ActiveWaypoint.activateFpl0` makes a
plan leg active without regard to the navigation mode. The fixes make OBS mode and the activation of FPL 0 follow the
trainer checks of 2026-11-25 (docs/kln89-trainer-record.md, the block of that date on OBS mode).

## Evidence

- KLN 89 trainer, 2026-11-25 (all in the record):
    - In OBS mode, D->, CLR, ENT changes nothing: the active waypoint, the course and the deviation from the OBS line all
      stay, with no message (high).
    - OBS mode with no active waypoint: as soon as FPL 0 has a leg, the TO waypoint of the leg nearest the aircraft
      becomes active, still in OBS mode, with the course set to the leg's course at that waypoint. The old course is
      dropped (high, three runs).
    - In Leg mode, `Use?` during a Direct To drops the Direct To and activates the leg of the new FPL 0 nearest the
      aircraft, whether or not the target is in the new plan (three runs). In OBS mode the same activation keeps the
      active waypoint, the course and the deviation.
    - Cutting FPL 0 down or emptying it never drops a Direct To.
    - NAV 1 in OBS mode shows only the arrow and the active waypoint. After OBS back to Leg on the TO side it shows
      `→ GRB` with nothing before the arrow, not the Direct To symbol (3 times).
- Pilot's Guide 3-7 (figure 3-23), 5-34 (5.9.3 item 2), 5-36 (item 3), 5-37, C-1; figures 5-113, 5-115, 5-119.
  None says which course is used when a leg is activated in OBS mode, or what happens to a Direct To at `USE?`
  (4-3..4-4).

## Goals, non-goals, anti-goals

- Goal: in OBS mode the shown course and the measured deviation are always the same line.
- Goal: `USE?`, `USE? INVRT?` and an EFB route load during a Leg-mode Direct To behave as in the trainer.
- Goal: NAV 1 after OBS to Leg on the TO side shows no Direct To symbol.
- Non-goal: modeling the 89's way into OBS mode without an active waypoint (its OBS key with `No Act Wpt`); on the 90B
  that state comes only from the external GPS CRS switch.
- Non-goal: the 89's cursor jumping onto the course field when the leg is activated in OBS mode. The 90B has no
  equivalent page for it (the designer's call).
- Anti-goal: a change of the OBS-mode behavior for edits, deletes and emptying of FPL 0, which already match the trainer.

## Approaches

How #503 learns that FPL 0 was replaced (the other three issues have one sensible way each):

- A. A "replaced" counter bumped by `Flightplan.load`, `loadInverted` and `loadLegs`, noticed in the calculation tick.
  Catches every caller, but `ActiveWaypoint` cannot tell OBS mode from a Leg-mode Direct To (in OBS mode every active
  waypoint is a Direct To, made by `setObsTrue`), so the check would live in `NavCalculator` and act a tick late.
- **B. The caller says so (chosen by the maintainer).** After a replacement of FPL 0, the caller checks the mode and, in
  Leg mode during a Direct To, calls the existing `cancelDirectTo()`, which already drops the Direct To and activates the
  nearest leg. In OBS mode nothing is done. Synchronous and explicit, the same pattern as the cancel on `DirectToPage`;
  the cost is that a new caller must remember it.

## The design

One commit per issue, in this order, each with its test at the cheapest stage that observes it.

1. **#496** — `DirectToPage.performDirectTo` with no waypoint (D->, CLR, ENT): in OBS mode it only pops the page (the
   left page comes back with the cursor off, as now) and does not call `cancelDirectTo`. Leg mode is unchanged.
2. **#537** — `ModeController` gets one method that lays the OBS course for the active leg, extracted from
   `forceSwitchToEnrObsMode`: the indicator's course where the unit reads an indicator it cannot drive (5-37, #435: the
   indicator wins, which answers the issue's open question), otherwise the path's course at the active waypoint, with
   the existing fallbacks, through `setObsTrueOnUnit(…, true)`. `forceSwitchToEnrObsMode` calls it, and so does
   `NavCalculator.updateActiveLeg` when it activates FPL 0 (no active leg before) while in OBS mode. This also covers a
   power-on that dropped a Direct To in OBS mode (#422).
3. **#495** — `ModeController.switchToEnrLegMode` builds the from waypoint of the TO-side Direct To with an empty ident
   instead of `d`, so NAV 1 (and NAV 3, Super NAV 1, which use the same helper) show nothing before the arrow. Tests pin
   NAV 1 in OBS mode on a plan leg, after a Direct To in OBS mode, and after OBS back to Leg.
4. **#503** — `FplPage.useFpl` and `useInvertedFpl`, and `KlnEfbLoader` after a loaded route: in Leg mode during a
   Direct To, `cancelDirectTo()`. In OBS mode nothing (the trainer kept everything). An EFB route load counts as `USE?`
   (the maintainer: the closest analogy).

## Calls left to the builder (the designer's calls, correct me)

- An EFB route of `null` empties FPL 0 and keeps a Direct To, as emptying FPL 0 does in the trainer. Only a loaded
  route counts as `USE?`.
- `USE?` of a plan with no leg (one waypoint) during a Leg-mode Direct To follows `cancelDirectTo`, which then leaves no
  active waypoint, as the cancel with FPL 0 empty does in the trainer. Not checked in the trainer.
- Where the shared "drop the Direct To after a replacement" check lives (a small method on `ModeController` or a helper
  next to `FlightplanUtils`) is left to the plan.
- The wiki pages on flight plans and the EFB sync get the `USE?` rule if they describe a Direct To during `USE?`.
