# Ephemeris update and data-independent tests (#550)

## Intent

The shipped GPS ephemeris is the CDDIS broadcast file of 2022-07-01. #550 replaces it with the current one
(`brdc3330.26n`, 2026-11-29, day 333) and the IGS satellite metadata release 2446. The maintainer expects to update the
data more often from now on, so two things must hold for every future update:

1. **Unusual data is caught.** Whatever is in the file stays in the unit until the next update: a satellite marked
   unhealthy that day would be a dead satellite the unit uses forever, because the SDK ignores `svHealth`. The 2022 file
   had exactly that (PRN 28, `svHealth` 63, all day). When the check finds something, the maintainer takes the file of
   another, normal day instead.
2. **An update touches no behavior test.** With the new data, 27 behavior tests in 11 files fail (elevation mask,
   acquisition, solution geometry, faulty satellite, jamming, spoofing, antenna gain, STA 1), because they were built
   around the exact 2022 sky; the SDK uses only the time of week, so a new file changes which satellites are up at any
   test time. `ephemeris.test.ts` fails too, because it reads `brdc1820.22n` by name.

## Goals, non-goals

- Goals: ship the new data; a check for unusual data in `tools/ephemeris/ephemeris.mts` that the build prints and a test
  enforces; behavior tests that run on frozen 2022 data; a few targeted tests that the shipped data loads and gives a
  working receiver.
- Non-goals: honoring `svHealth` in the receiver model (the check keeps unhealthy satellites out of the shipped data
  instead); rewriting the sky-dependent tests; automating the download.
- Anti-goal: a check whose warning is lost among the build's existing warnings, so that unusual data ships anyway.

## Approaches

1. **Pin the 2022 data for tests** (chosen by the maintainer). The 2022 RINEX and the release 2441 metadata move into a
   test fixture folder; the harness and the generator tests read them. The shipped data gets its own checks.
2. Retune the 27 tests to the new data: cheap once, the same cost at every update. Ruled out by the maintainer.
3. Make the tests data-independent (search for a time with the wanted geometry): several tests need a specific
   geometry, so a large and fragile rewrite.

## Design

- **Fixture.** `brdc1820.22n` moves (`git mv`) to `test/fixtures/ephemeris-2022/`, with a copy of the release 2441
  `igs_satellite_metadata.snx` from git `HEAD`, byte for byte, and a `.gitattributes` that turns line-ending conversion
  off as in `ephemeris/`. Its own metadata copy keeps the fixture frozen even if a later SINEX corrects history.
- **Harness.** `FakeXhr` serves the ephemeris generated from the fixture by default. A test that wants the shipped data
  opts in (a field or option on `FakeXhr`, set before the boot; builder's call how). `GpsAcquisition.test.ts`, which
  overrides the ephemeris response itself, is checked to still read the right data.
- **Generator tests.** `ephemeris.test.ts` reads the fixture folder; its 2022 value pins (PRN 1, blocks of PRN 2, 4, 5,
  13, 28) stay as they are.
- **The check**, in `ephemeris.mts`: a pure function over the RINEX and metadata text that returns warnings, one line
  each, naming the PRN, the epoch and what is unusual. It looks at every record of the day, not only the first one:
  - a health flag other than 0;
  - a PRN of 1 to 32 without a record;
  - eccentricity above 0.03;
  - inclination outside 55 ± 4°;
  - √A more than 5 m½ from 5153.7 (a satellite being repositioned);
  - an accuracy (URA) of 8 m or worse.

  The thresholds are constants with a comment on what nominal is. The new file passes all of them; the 2022 file warns
  for PRN 28.
- **Build.** `rollup.config.mjs` prints the warnings of the shipped data, prominently, with a line saying to take the
  file of another day (see `ephemeris/README.md`). The build does not fail on them.
- **Targeted tests of the shipped data** (unit stage unless noted):
  - the check returns no warnings for `ephemeris/`; this is what makes the warning impossible to miss, in `npm test`
    and in CI;
  - the known-block guard (`GpsSignalBlocks.test.ts`) keeps reading `ephemeris/`;
  - one boot on the shipped data (render or flight stage, the cheapest that can): the unit gets a fix with a sane HDOP.
- **Docs.** `ephemeris/README.md`: the RINEX comes straight from CDDIS (the Avionics Framework line goes), the new file
  and date, release 2446 downloaded 2026-11-29, the check and what to do when it warns, and that tests use the fixture.
  `docs/architecture.md` and `test/README.md` say where the tests' ephemeris comes from. `CLAUDE.md` gets a line if its
  ephemeris paragraph needs one.
- One commit, `fixes #550`, with this document.

## Left to the builder

The opt-in mechanism on `FakeXhr`; the stage, place and HDOP bound of the boot test; the wording of the warnings; the
fixture's README line, if any.
