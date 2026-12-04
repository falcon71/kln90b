# klncore

Code that the [KLN 90B](../kln90b/README.md) and the [KLN 89B](../kln89/README.md) share. It is not a package of
its own: each unit compiles these sources into its own bundle.

- `src/`: the shared code. The units import it as `@klncore/…`. It holds the tick loops (`TickController`), the
  power supply (`PowerSupply`) with the power event, the error event, the settings type the core reads
  (`settings/CoreUserSettings`), the reader of a unit's `panel.xml` instrument (`settings/PanelXmlReader`), and
  helpers for time, the sun and units (`data/`).
- `testing/`: test support for all projects (fakes of the simulator's globals). It is never shipped.
- `tools/`: build helpers both units use.
- `test/`: the tests of the shared code.

Code moves here from the KLN 90B only when the KLN 89B needs it, and only when it is the same in both units.

## Building and testing

There is nothing to build. From the repository root:

```bash
npm test -w klncore
npm run typecheck -w klncore
```

The type check fails if this project imports from one of the units.
