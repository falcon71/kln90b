# PRESS ALT TO SET BARO once per arming (#513)

**Intent.** `PRESS ALT TO SET BARO` asks for a baro check when the approach arms (6-8, B-3). Today it comes back at
every change between the arm modes and at the return from approach active mode, so the pilot answers it several times
in the busiest phase of the flight.

**Goal.** The message is raised once on the change from an en route mode (`ENR_LEG`, `ENR_OBS`) into an arm mode
(`ARM_LEG`, `ARM_OBS`). A disarm and re-arm, with en route in between, asks again.

**Non-goals.** No change to how the message is answered (showing the ALT page), to the air data suppression (#174,
#360), or to `ModeController`.

**Approaches.**
- *Chosen:* in `PressAltToSetBaroMessage`, reset `altShown` only when `lastMode` is an en route mode and the new mode
  is an arm mode. One condition in the class that owns the state.
- *Rejected:* a "baro answered for this approach" flag in `VolatileMemory`: the same fact held in a second place.
- *Rejected:* changing `ModeController` to signal an arming: touches mode logic unrelated to the message.

**Tests.** Unit tests in `test/unit/data/PersistentMessages.test.ts`: after answering at arming, `ARM_LEG` → `ARM_OBS` →
`ARM_LEG` stays quiet; `APR_LEG` → `ARM_LEG` stays quiet; en route → `ARM_LEG` asks again.
