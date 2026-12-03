# Advisory VNAV: steep angle, NAV flag, VNV ALERT (#501, #514, #517), and #516 kept

Short design, worked out with the maintainer on 2026-11-27 after two trainer checks (the KLN 89 trainer, whose VNAV the
maintainer then found broken, and the AVsoftech KLN 90B trainer, which could not show VNV ALERT). Three independent fixes, one `fixes #NN` commit each with its
tests, plus a characterization commit for #516 and the trainer record.

## Trainer record

The two dated blocks of 2026-11-27 (KLN 89: #516, #514, #517, #501; AVsoftech: #517) go into
`docs/kln89-trainer-record.md` in their own commit, before the fixes, so that the code comments can cite them.

## #516: kept as it is (not planned)

**Intent.** The KLN 89 trainer does the same as the simulation: with offset 0 to a waypoint the unit does not
sequence past (OBS after a Direct To, the last waypoint of FPL 0), VNAV stays active past the waypoint and the advisory
altitude rises again. A non-zero offset ends normally. The 90B takes only offsets before the waypoint, so the simulation
already matches every case it can program. The maintainer closes the issue as not planned; the trainer result is
posted on it.

**Design.** A characterization test pins the behavior and cites the trainer check: offset 0, OBS or Direct To, the
advisory altitude past the waypoint rises with the distance and VNAV stays active. Commit `references #516 …`.

## #501: a computed angle the field cannot show

**Intent.** A computed angle that does not fit ANGLE shows dashes, and the cursor on it starts nothing. The KLN 89 has
no angle limit: its vertical speed field showed every value up to its width (10, 15, 30, 39 degrees) and dashes beyond
it, and the cursor on the dashes started nothing.

**Design.**

- `Vnav.getAngle` drops the `>= 10 → 0` special case and returns the computed angle (or null, see #514).
  `VnavAngleFieldset.setValue` already shows dashes for anything that does not fit (more than 9.9 after rounding), for
  NaN and for null (#314).
- `armVnav` starts VNAV only on an angle the field shows as a non-zero value: rounded to tenths, 0.1 to 9.9 in either
  sign. The 0.0 rule (#73) stays.
- The two characterization tests "gives 0 for an angle (a climb) of 10 degrees or more" change to the new behavior.
  An entered angle stays limited to 9.9 by the field.

## #514: VNAV holds while the navigation is flagged

**Intent.** A NAV flag (lost fix, or the approach integrity flag in APR, `NavCalculator.ts:177`) suspends VNAV instead
of ending it. State and inputs stay; when the position returns, VNAV goes on along its stored path. The KLN 89 trainer
cannot lose its position, but it showed VNAV as a stored path measured against the position: after a jump back before
the waypoint, an active VNAV counted down to its original start point again.

**Design.**

- `Vnav.getDistanceToTarget` returns null while `distToActive` is null, instead of computing `null - offset`.
- `Vnav.tick`: after the existing waypoint check, a null distance leaves the state, the angle, the waypoint, the offset
  and the from altitude as they are, sets `timeToVnav` and `advisoryAltitude` to null and returns. When the distance is
  back, the next tick goes on as usual: an armed VNAV past its start goes active, an active one past its end ends.
- `getAngle` returns null for a computed angle without a distance; ANGLE shows dashes, and the cursor on it starts
  nothing (the #501 rule). A programmed angle still shows, and an angle entered while flagged still arms.
- Display while flagged (the design's call): NAV 4 shows `VNV IN--:--` while armed and `VNV -----ft` while active;
  Super NAV 5 shows `V--:--` and `V-----`. `VNV INACTV` / `V OFF` are unchanged. The title code must not compute
  with the null time or altitude (today `null / 60 > 10` happens to pick the countdown branch; make it explicit).
- No VNV ALERT while the time is null (`null <= 90` is true in JavaScript, the trap of #417).

## #517: VNV ALERT as a one-time message, skipped when NAV 4 is in view

**Intent (the maintainer's decision, 2026-11-27).** B-4 and 5-8 say the alert comes about 90 s before the start of the
descent and not while NAV 4 is in view. The maintainer's reading: NAV 4 matters only at the moment the alert falls due.
A pilot on NAV 4 then is watching the VNAV countdown and needs no alert; a pilot who later browses through the pages,
NAV 4 included, does not lose an alert that was posted. The KLN 89 trainer gives no evidence here: its VNAV turned out
to be broken (the maintainer checked it himself and reset its user data without effect), and the AVsoftech trainer
never reaches a countdown.

**Design.**

- `VnavAlertMessage` leaves `buildPersistentMessages`. The alert falls due once per arming, at the first calculation
  tick that finds VNAV armed with a time of 90 s or less (not null). At that tick, if NAV 4 is on screen on either side
  (`Nav4LeftPage` / `Nav4RightPage`, as today), nothing is posted and the alert is done for this arming; otherwise a
  `OneTimeMessage(["VNV ALERT"])` is added, which stays until read whatever pages are shown afterwards.
- Where the check lives is the builder's call; it needs the page manager, which `Vnav` should not depend on (a small
  calculation tickable after `Vnav` is one way).
- "Done for this arming" is a flag on the nav state in `VolatileMemory` (services keep no state), reset in
  `VolatileMemory.reset` and whenever a tick finds VNAV inactive. A new angle on an armed VNAV (#418) passes through
  Inactive only inside `setAngle`, between ticks, so it does not count as a new arming.
- Arming already inside the 90 s makes the alert due at that tick, so it is posted unless NAV 4 is shown, which it
  usually is, since VNAV is armed there. Arming past the start goes straight to active and posts nothing.
- The design's calls: only NAV 4 counts as in view, not the VNAV line of Super NAV 5 (the guide names NAV 4); the
  message stays until read also after the descent starts or VNAV ends (what a one-time message does); a time that
  rises above 90 s and falls again in the same arming makes no second alert due.
- The tests that pin the latch and the NAV 4 hold-back (`PersistentMessages.test.ts` "VNV ALERT",
  `Nav4Vnav.test.ts` "posts no VNV ALERT while NAV 4 is in view") change to the new behavior.

## Approaches considered

- #516: a signed along-track distance would have ended VNAV at the waypoint through the existing end test; dropped
  because the KLN 89 trainer keeps the rising advisory altitude with offset 0.
- #514: keeping the end-and-reset (today's behavior) was never a real option, it comes from `null - offset`; freezing
  the last shown values instead of dashes was the alternative display, dropped because the unit shows dashes for
  values it does not have.
- #517: posting on any page (the KLN 89 trainer's behavior) was chosen first and dropped once the trainer's VNAV
  proved broken. Holding the alert back while NAV 4 is shown and posting it once NAV 4 is left was the other
  alternative; the maintainer chose to skip it when NAV 4 is shown at the moment it falls due. The per-tick persistent
  message the issue suggests was dropped: it would flash the MSG prompt again after every glance at NAV 4.

## Tests

Unit tests for `Vnav` and render tests for NAV 4, Super NAV 5 and the MSG page, at the cheapest stage, one set per
commit; the review checks them by mutation.
