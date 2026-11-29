# SET 1 follows the live position; ground speed and heading are page values (#521)

Approved by the maintainer on 2026-11-29.

## Intent

SET 1 copied the position, ground speed and track once, when the page was built (#521). The maintainer checked the
page in both trainers and in a video of a real unit (https://www.youtube.com/watch?v=8esFTk7Noj8):

- The AVsoftech KLN 90B trainer updated nothing. It is rated unreliable.
- In the KLN 89 trainer the coordinates follow the unit's position. They stop following once the pilot enters any
  editor (including speed or heading) or changes any value. A changed value keeps them stopped until it is confirmed.
  Leaving the page discards unconfirmed changes. After a power cycle GS is 0 and the heading is the DTK, or 0° true
  shown as magnetic when there is no DTK. The heading is stored as the magnetic number, so a position update or a
  change of the variation does not change it.
- In the video the coordinates change to the fix's position when the fix arrives, and GS and heading stay as they
  were. CONFIRM? shows only while there is no fix. After the fix it shows only once a value has been changed.

Both trainers run in take-home mode. The reading for a unit with GPS is: the coordinates follow the live GPS position.
GS and heading are values the pilot can set and nothing changes them, and they have no effect. Take-home mode stays
unsupported, and its use of these values is not simulated. The KLN 89 trainer also steered the heading towards the
flight plan, so its DTK default is taken to be part of the take-home behavior and is left out.

## Design

- **Position.** On each display tick, latitude and longitude take `gps.coords`, also with the cursor on, unless
  updating is held. It is held while any editor is entered (WPT, latitude, longitude, GS, heading, including a waypoint
  that awaits approval), and from the first changed value until CONFIRM?. Entering an editor and leaving it without a
  change releases it again. Leaving the page discards unconfirmed changes (the page is rebuilt).
- **CONFIRM?** is visible while `!gps.isValid() || changed`. If it hides while it has the cursor, the cursor moves to
  the WPT field (builder's call: a hidden field cannot keep the cursor).
- **GS and heading** live in `VolatileMemory`, not in the GPS. The power-on reset sets GS to 0 and the heading to
  0° true converted to magnetic with the variation at the stored position at the power-on. Inside the variation's
  coverage that is the model's variation at `gps.coords`. Outside it is the pilot's variation that the reset keeps.
  The stored heading is the magnetic number and is never converted again.
- **CONFIRM?** sends the position to the GPS as before. It stores GS and heading in `VolatileMemory`, and no longer
  writes `gps.groundspeed` or `gps.trackTrue`.
- **Take-home mode**: the dead reckoning in `Gps.ts` that flew the SET 1 values is removed, so the take-home position
  stays where it was initialized. The panel.xml option is unchanged (public contract).

## Approaches

Only one fit: the rule lives in `Set1Page`, and the values live in `VolatileMemory`. A user setting would keep the
values over a power cycle, which the trainer does not. Keeping them in the GPS is what made them drive the take-home
dead reckoning.

## Left to the builder

- The coverage check (N 74 / S 60) moves into a module with no imports. `VolatileMemory` can then compute the variation
  without an import cycle through `KLNMagvar`.
- Tests at the render stage for each rule above. They replace the old tests that expected the live track to be offered.
