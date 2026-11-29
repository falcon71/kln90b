# NAV 4: the sign of a typed VNAV angle comes from the altitudes (#515)

Date: 2026-11-29. Size: a small change.

## Intent

An angle typed on NAV 4 takes its sign from the copied sign of the field's old value. When the field shows `0.0`
(a computed angle of exactly 0) or dashes (10° or more, #501), that sign is `+`, so a descent is programmed as a climb:
VNAV arms and its countdown never reaches the start. The opposite happens to a climb after a computed `-0.0`. Climbs
must work as descents do (5-7: VNAV programs an ascent or a descent).

## Evidence

- The maintainer, AVsoftech KLN 90B trainer (unreliable, but the only 90B source for this), 2026-11-29:
  - the sign of the entered angle follows from the altitude difference: `+` for a climb, `-` for a descent;
  - an angle that rounds to 0.0 always shows `+0.0`;
  - a programmed angle keeps its value and sign when the aircraft crosses SEL, also when it no longer matches the
    geometry (checked at a distance where VNAV never started).
- Pilot's Guide 5-39/5-40: CAL 4 shows a positive angle with a blank sign. No NAV 4 figure shows a positive angle.
- `Vnav` itself is already symmetric for climbs (arming distance, advisory altitude, end of path); `Vnav.test.ts`
  covers a climb.

## Goals

- A typed NAV 4 angle is negative when SEL/TO is below IND (or FR without an altitude input), positive when above or
  equal. This holds whatever the field showed before: a computed angle, 0.0, dashes or a programmed angle.
- NAV 4 shows `+` for a positive angle and for any angle that rounds to 0.0; `-` only for an angle that rounds to 0.1
  or more below zero.
- CAL 4 keeps its rule (an edit keeps the old sign, a positive angle has a blank sign), except that it never shows
  `-0.0` either.

## Non-goals

- No change to how `Vnav` arms, counts down, guides or ends a path.
- A programmed angle is not re-signed when the geometry changes later (trainer: it keeps its sign).

## Approaches

1. **`Vnav` signs the angle (chosen).** `Vnav.setAngle` takes the typed size and applies the sign from SEL against
   IND/FR. NAV 4 and CAL 4 each get their own angle field class over a shared abstract base: the NAV 4 field passes the
   unsigned value and shows `+`; the CAL 4 field keeps the old sign and the blank. The rule lives in the service and is
   unit-testable; distinct classes per context follow the project's convention.
2. The shared field gets a sign callback and a `+` option. Fewer classes, but mode flags in the field and the rule is
   testable only through a page.
3. Use the geometry only when the old value is 0 or dashes (the issue's suggestion). Smallest, but a computed `-0.04`
   would still hand its hidden minus to a typed angle, and it contradicts the trainer's rule.

The maintainer picked 1.

## Design

- `Vnav.setAngle(size: Degrees)`: `nav4VnavAngle = SEL < from ? -|size| : |size|`, where `from` is the indicated
  altitude, else `nav4FromAlt` (the same `from` that `getAngle` and `calcDistWithAngle` use). Then as today: state
  Inactive and `armVnav()`.
- `VnavFieldsets.tsx`: an abstract angle field holding the digits, the dashes (#314) and the `-0.0` rule; it asks its
  subclass for the positive sign character and for the sign of an edit. `Nav4AngleFieldset`: `+`, an edit reports the
  unsigned value. `Cal4AngleFieldset`: blank, an edit keeps the old sign. A field showing dashes shows a blank sign on
  both pages, as today.
- The font must have a `+` glyph in the sign cell; check it on the render screen.

## Tests

- Unit (`Vnav.test.ts`): typed descents and climbs over a computed 0, a 10°+ computed angle, and a programmed angle of
  the other sign; equal altitudes give `+`; the FR altitude without an altitude input.
- Render: NAV 4 shows `+3.0`, `+0.0`, `-0.0` never; the issue's reproduction (a descent typed over a dashed or 0.0
  angle counts down and starts); CAL 4 unchanged, blank sign, and no `-0.0`.
- Record the trainer check as a dated block in `docs/kln89-trainer-record.md`.

## Left to the builder

The exact class names, and whether the existing render tests that read a blank positive NAV 4 sign are updated or
replaced.
