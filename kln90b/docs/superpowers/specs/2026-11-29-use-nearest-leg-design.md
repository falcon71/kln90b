# USE? activates the nearest leg without a Direct To (#538) — short design

**Intent.** After `USE?` or `USE? INVRT?` (4-3, 4-4) the unit must pick the active leg the same way no matter how the
numbered plan was made. Today a plan copied with `LOAD FPL 0?` shares its leg objects with FPL 0, so the edit check in
`ActiveWaypoint` (`assertToMatchesFplIdx`) sees nothing changed and keeps the active leg. A restored or hand-entered plan
has new leg objects and gets the leg nearest the aircraft.

**Spec.** The KLN 89 trainer, 2026-11-29 (three runs, `docs/kln89-trainer-record.md`): in Leg mode with a plan leg
active and no Direct To, `Use?` activates the leg of the new FPL 0 nearest the aircraft, for a copied plan and a
hand-entered plan alike, even when the waypoints are identical. Together with #503 (2026-11-25, during a Direct To):
in Leg mode `USE?` always re-orients on the new FPL 0; in OBS mode the active waypoint, course and deviation stay.

**Standing rule: an EFB route load is a USE?.** A route synced from the EFB (`KlnEfbLoader`) must always behave exactly as
if the pilot had pressed `USE?` on a numbered plan holding that route, under every rule `USE?` follows, now and in any
later change (the maintainer, 2026-11-26 and 2026-11-29). Both go through `ModeController.onFpl0Replaced`, which is
where that rule lives; a change to the `USE?` behavior goes there, never into one caller only. Today the EFB load already
lands on the nearest leg, because it always builds new leg objects, so this fix changes nothing observable for it; the
explicit call makes that independent of leg identity. (A cleared route, `null`, is no `USE?`: it only empties FPL 0,
which keeps a Direct To, as in the trainer on 2026-11-25.)

**Goals.** Nearest leg after every FPL 0 replacement in Leg mode, by `USE?`, `USE? INVRT?` or an EFB route. **Non-goals:** OBS mode (unchanged); the edit check
and leg identity elsewhere (unchanged). **Anti-goal:** changing the EFB sync's observable result (it already builds new
legs and lands on the nearest leg).

**Approaches.**
1. *Explicit call (picked by the maintainer).* `ModeController.onFpl0Replaced` calls `activateFpl0` in Leg mode when
   there is no Direct To (the Direct To branch already does so through `cancelDirectTo`). One place covers `USE?`,
   `USE? INVRT?` and the EFB sync.
2. *Copy the legs in `Flightplan.load`/`loadInverted`.* Relies on the edit check's fallback as a side effect and
   changes leg identity for every load; rejected.

**Design.** In `onFpl0Replaced`: if OBS mode, do nothing; else if Direct To, `cancelDirectTo()`; else, if a leg is
active, `activateFpl0()`. Without an active leg (no fix yet, or a route synced before the power-on) nothing is
activated: the first calculation tick with a valid GPS takes the nearest leg from the real position, not from the
position stored at the power-off (#422, #423). Found by the review; the trainer check covered only a plan leg active.
Update its doc comment with the 2026-11-29 trainer check.

**Tests (render stage, `FplPage.test.ts`).** The `it.fails` pin for the copied plan becomes a plain `it`; update the
describe comment to cite the trainer check. No new `USE? INVRT?` test: inverted legs never match the old from/to pair,
so the edit check already lands on the nearest leg and such a test could not tell the fix from the bug; the #503
inverted test covers the wiring. In `KlnEfbLoader.test.ts`, a test that pins the EFB = `USE?` rule for a plain plan
leg: ABC active, aircraft moved to 5 NM before KBBB at GS 0, the same route synced → KBBB active. It is green before the
fix too (new leg objects); it holds the rule against a later change, such as an EFB load that reuses legs.

**Left to the builder.** Wording of comments; the trainer record block from the agent's report.
