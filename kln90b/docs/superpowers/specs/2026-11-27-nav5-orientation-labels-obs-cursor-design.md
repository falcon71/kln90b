# NAV 5 / Super NAV 5: heading failure, direct-to label, hidden OBS course (#498, #499, #500)

Short design, worked out with the maintainer on 2026-11-27. Three independent fixes, one `fixes #NN`
commit each, each with its tests and doc changes.

## #498: the map orientation with a failed heading input

**Intent.** Two cases that the code treats alike today must be told apart:

- **Hot swap**: the heading input is switched on or off at runtime through `L:KLN90B_HeadingInput` (#368). This does
  not happen in a normal flight; the current behavior (HDG up falls back to north up, the choices drop HDG, the field
  catches up at the next page build) is adequate and stays.
- **Failure**: the input is configured but does not receive (failed RS-232 input, #458). The unit shows dashes for an
  invalid state, so it keeps offering HDG up and, with HDG up selected, draws no map and shows dashes, exactly as with
  TK up and no track (3-35).

**Design.**

- `effectiveMapOrientation` is called with the *configured* flag `options.input.headingInput` instead of
  `sensors.in.isHeadingAvailable()` in `Nav5Page`, `SuperNav5Page`, `MapOrientationSelector` and `SuperNav5Right`
  (value, choices and the shown orientation).
- In the HDG-up branch of both maps, a null `headingGyro` clears the canvas and returns, like the TK-up branch.
- The orientation fields need no change of their own: `MapOrientationSelector.formatDegrees` and `BearingDisplay`
  already show dashes for null.
- The choices stay built at page construction; they now change only on a hot swap, which is accepted.
- `docs/failures.md` (RS-232 input section) and the tests in `test/render/failures/FailedInputs.test.ts` that pin
  "a failed RS-232 heading draws north up" change to the new behavior. The #368 hot-swap characterization tests in
  `test/render/HeadingInput.test.ts` stay.

**Non-goals.** No live update of the choices on a hot swap. Other heading consumers (CAL 3, OTH 9, roll steering)
are unchanged.

## #499: the identifier of the active waypoint outside FPL 0 on Super NAV 5

**Intent.** The direct-to waypoint, and the OBS waypoint, outside FPL 0 carry their identifier like every other
waypoint on the map (3-37, 3-38), and every waypoint is drawn and labeled once.

**Design.**

- `SuperNav5Page.drawObs` and `drawDirectTo` add `ctx.drawLabel(actWpt, ident)` next to the star.
- **The star wins (maintainer's decision):** the VOR and NDB nearest lists and the airports skip the active
  waypoint when it is drawn as the star, by ICAO, as they already skip FPL 0 legs. A direct-to airport therefore
  shows the star, not its airport symbol, and also not its runway diagram at the 1 and 2 NM scales.
- The label is drawn only when the waypoint is not in FPL 0 by ICAO, because `drawFlightplanLabels` already labels
  every FPL 0 waypoint (also in OBS mode). This guards against a double label should the active index be -1 for a
  waypoint that is in FPL 0.
- NAV 5 (not Super) is out of scope.

## #500: the hidden OBS course field on Super NAV 5

**Intent.** The pilot can change the selected course on Super NAV 5 only while the page shows it in place of the
desired track (5-35).

**Design.**

- The OBS course element (`ObsDtkElement` in `SuperNav5Field2Selector`) is read-only unless field 2 is set to DTK, in
  addition to the existing `canObsBeEntered` condition.
- It keys on field 2's *value*, not on the element's visibility: the course is also hidden while field 2 itself is
  focused, and keying on visibility would stop the cursor from moving from field 2 onto the course.
- The condition is evaluated when the cursor collects its fields, not one display tick later, because the
  reproduction turns the outer knob right after the inner one. How (a getter or an update from the selector's
  callback) is left to the builder.
- NAV 3's use of `ObsDtkElement` is unchanged.

## Approaches considered

- #498: deriving "offer HDG" from `isHeadingAvailable()` live on every render (the issue's suggestion) was dropped:
  it would make the failure behave like the hot swap, which is what the maintainer does not want.
- #499: keeping the nearest symbol and drawing nothing extra for it was the alternative; the maintainer chose the
  star.
- #500: skipping invisible fields in `CursorController` was dropped, for the field 2 focus reason above, and because
  it would change every page.

## Tests

Render tests at the cheapest stage, one set per commit; the review checks them by mutation.
