# klncore

Code that the [KLN 90B](../kln90b/README.md) and the [KLN 89B](../kln89/README.md) share. It is not a package of
its own: each unit compiles these sources into its own bundle.

- `src/`: the shared code. The units import it as `@klncore/…`.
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
