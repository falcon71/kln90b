# klncore

Code that the [KLN 90B](../kln90b/README.md) and the [KLN 89B](../kln89/README.md) share. It is not a package of
its own: each unit compiles these sources into its own bundle.

- `src/`: the shared code. The units import it as `@klncore/…`. It holds the tick loops (`TickController`), the
  power supply (`PowerSupply`) with the power event, the error event, the settings type the core reads
  (`settings/CoreUserSettings`), the reader of a unit's `panel.xml` instrument (`settings/PanelXmlReader`), the
  aircraft inputs and their ports (`inputs/`), the access to the navdata with the user waypoint repository and the
  data base cycle (`data/navdata/`), the list of pending facility calls (`services/PendingCalls`), helpers for
  time, the sun, units and the air data conversions (`data/`), and the GPS receiver with its failure partners
  (`gps/`).
- `ephemeris/`: the satellite data both units ship, which their builds turn into `gps_ephemeris.json`.
- `testing/`: test support for all projects: fakes of the simulator's globals, navdata fakes (a facility client in
  memory and builders of facilities), and the receiver's test support (`gps/`). It is never shipped.
- `tools/`: build helpers both units use, among them the generator of the ephemeris file.
- `test/`: the tests of the shared code.

Code moves here from the KLN 90B only when the KLN 89B needs it, and only when it is the same in both units.

## Building and testing

There is nothing to build. From the repository root:

```bash
npm test -w klncore
npm run typecheck -w klncore
```

The type check fails if this project imports from one of the units.
