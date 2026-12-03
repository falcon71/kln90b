# The 5° elevation mask acts on the receiver (#477)

Short design, approved by the maintainer on 2026-11-25.

## Intent

The unit names a 5° elevation mask (`MASK_ZENITH_RAD` in `GpsSignal.ts`, `ELEVATION_MASK_DEG` in `GpsSearch.ts`), and
the Pilot's Guide (5-30) gives STA 1's elevations as 5 to 90. But which satellites are tracked and used is decided by
the SDK's line of sight (`GPSSat.ts`: `signalStrength > 0.05` from `1 - zenith / (horizonAngle + 90°)`), which lets a
satellite in from about 4.5° at sea level and about 1.4° at FL350. At altitude the unit tracks, uses and lists in use
satellites below 5°. The named mask should be the one that acts.

## Goals

- No satellite below 5° elevation (zenith angle 85° or more) gets a channel, is acquired or is used in the solution.
- A satellite that sets through 5° drops out of the solution at once and frees its channel.
- A rising satellite gets a channel once it is above 5°.
- The RAIM prediction (STA 5, the ACTV gate) uses the same mask as the live solution.

## Non-goals and anti-goals

- The SNR model and the lock rule of #467 are not changed; the mask is geometry, not signal.
- The #470 endless search of a lost satellite that is up is not changed. It must not hold a satellite below the mask
  in its channel.
- No new rule for the time a setting satellite stays searched: it follows the SDK's acquisition timeout (see Design).
- The prediction contexts' own satellites are not wrapped.

## Approaches considered

- **B (chosen): the mask in the SDK's line of sight.** Each satellite of the unit's computer has its
  `calculateSignalStrength` wrapped, as `wrapReachability` wraps `updateState`: after the SDK's own computation, a
  satellite at a zenith angle of 85° or more gets a strength of 0 (both the private `data.signalStrength` and the
  `signalStrength` subject). The SDK then treats it as out of sight in all three places that read the strength: the
  channel assignment (`losSatelliteFilter`, `losSatelliteFilterOmniscient`), `updateStateTracked` and the forced
  acquisition. The #470 clock clear checks the strength itself and so lets a satellite below the mask time out.
- **A: a satellite below the mask counts as lost in the lock rule.** One line in `SatelliteSignals.compute`. Rejected:
  through #470 a setting satellite stays searched in its channel until it falls under the SDK's line of sight (minutes
  at FL350), a rising one takes a channel from 1.4°, channels are spent on satellites under the mask, and STA 1 keeps
  showing elevations under 05.
- **B with an immediate release** of a satellite that sets through the mask (instead of the SDK's timeout). Not chosen:
  an extra rule with no evidence from the real unit.

## Design

- `KLNGPSSatComputer` (`Gps.ts`) wraps `calculateSignalStrength` of each of its satellites, next to `wrapReachability`
  and called from the same places, with the same rules: safe to call again (wraps the SDK's own method, never a wrapper),
  allocates nothing per call, throws if the private `data.signalStrength` moved in an SDK upgrade. The mask constant is
  `MASK_ZENITH_RAD`.
- The known trade-off: a satellite that sets through 5° drops to `None` in its channel and is searched until the SDK's
  acquisition timeout (4 minutes), then becomes `Unreachable` and frees the channel. For those minutes STA 1 shows it as
  `*PP 00` at elevation 04 or 03. It is not in the solution, and STA 1's `ACQ` state already ignores a lost satellite
  under the mask.
- `predictRaim` (`GpsSolution.ts`) counts only predicted satellites in use at a zenith angle under `MASK_ZENITH_RAD`.
- The doc comments of `MASK_ZENITH_RAD`, `wrapReachability` and `predictRaim` say where the mask acts.

## Tests

- Render stage, with the unit at FL350: a satellite between the SDK's line of sight and 5° has no channel and is not in
  the solution or in use on STA 1; one above 5° is used.
- A satellite that sets through 5° leaves the solution at the next update and frees its channel after the timeout.
- A satellite that rises through 5° gets a channel and is used.
- `predictRaim` leaves out a satellite in use between 4.5° and 5° at sea level.

## Left to the builder

How a test puts a satellite at a chosen elevation (a time and position search, or a stubbed position), and where the
tests live (`test/render/SatelliteReachability.test.ts` and `test/unit/GpsSolution.test.ts` are the natural homes).
