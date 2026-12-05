# Ephemeris sources

The build of each unit generates its `gps_ephemeris.json` from the two files in this folder
(`klncore/tools/ephemeris.mts`). Nothing else here is read.

- `brdc3330.26n` is the daily GPS broadcast ephemeris (RINEX 2 navigation file) of 2026-11-29, day 333, downloaded
  from the CDDIS archive on 2026-11-29. We acknowledge CDDIS (NASA's Crustal Dynamics Data Information System) as its
  source. New files are in the CDDIS daily GNSS data archive, https://cddis.nasa.gov/archive/gnss/data/daily/
  (broadcast ephemeris `brdcDDD0.YYn` files).
- `igs_satellite_metadata.snx` is the IGS satellite metadata file as published by the International GNSS Service
  (IGS) and its contributing organizations. It was prepared by DLR (Steigenberger & Montenbruck, IGS Satellite
  Metadata File Description 1.10, doi:10.57677/metadata-sinex) and is used under the IGS Data and Product
  Disclaimer and Terms of Use of 5 August 2020. It gives the satellite block (GPS-IIA, GPS-IIR, ...) of the
  satellite that carried each PRN at the epoch of the ephemeris. This copy is release 2446, downloaded on
  2026-11-29 from https://files.igs.org/pub/station/general/igs_satellite_metadata.snx.

Both files are committed byte for byte (`.gitattributes` turns line-ending conversion off for them).

## Updating

Replace the RINEX file with a `brdcDDD0.YYn` file. Exactly one such file may be in this folder, or the build
fails. Fetch a current SINEX file when satellites were launched since the last copy; otherwise the build fails
naming the PRN whose satellite is missing. The next build regenerates the JSON.

Whatever the file holds stays in the unit until the next update, and the receiver model ignores the health flag: a
satellite marked unhealthy that day would be used as a healthy one for good. So the file is checked for unusual data
(`checkEphemerisSources` in `klncore/tools/ephemeris.mts`, #550): a health flag other than 0, a missing PRN, an orbit
off its nominal shape (a satellite being moved) and a degraded accuracy, in every record of the day. The build prints
what it finds in a banner, and `klncore/test/unit/ShippedEphemeris.test.ts` fails. Then take the file of another, normal day.

The behavior tests do not read this folder: they fly the frozen 2022 data in `klncore/testing/fixtures/ephemeris-2022/`, so an
update touches none of them. Only the tests of the shipped data read it: the check above, the known-block guard
(`klncore/test/unit/gps/GpsSignalBlocks.test.ts`) and a boot that must get a fix (`kln90b/test/render/ShippedEphemeris.test.ts`). Run
`npm test` after an update.
