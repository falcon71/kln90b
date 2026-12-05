# Test ephemeris (2022)

The tests fly on the ephemeris generated from the two files in this folder (`TEST_EPHEMERIS_DIR` in
`klncore/testing/sim/FakeXhr.ts`), not on the shipped data in `klncore/ephemeris/` (#550). Many behavior tests were built around
the sky of these files: the satellites in view at a given time, a bad geometry, a satellite setting through the mask.
**These files never change.** An update of the shipped data goes to `klncore/ephemeris/` only, and touches no behavior test.

- `brdc1820.22n` is the daily GPS broadcast ephemeris (RINEX 2 navigation file) of 2022-07-01, day 182, which the unit
  shipped until #550. We acknowledge CDDIS (NASA's Crustal Dynamics Data Information System) as its source.
- `igs_satellite_metadata.snx` is release 2441 of the IGS satellite metadata file, as published by the International
  GNSS Service (IGS) and its contributing organizations. It was prepared by DLR (Steigenberger & Montenbruck, IGS
  Satellite Metadata File Description 1.10, doi:10.57677/metadata-sinex) and is used under the IGS Data and Product
  Disclaimer and Terms of Use of 5 August 2020. A copy of its own keeps the blocks of 2022 fixed even if a later release
  corrects the history.

PRN 28 is marked unhealthy all day in this file. The SDK ignores the health flag, so the tests fly it as a healthy
satellite; the check of the shipped data (`checkEphemerisSources` in `klncore/tools/ephemeris.mts`) would reject this
file.

Both files are committed byte for byte (`.gitattributes` turns line-ending conversion off for them).
