# CLAUDE.md of klncore

Read the root [CLAUDE.md](../CLAUDE.md) first; its section "What belongs in which project" is the rule set of this
project. This file adds what is specific to working inside the core.

## What this is

The logic that the KLN 90B and the KLN 89B both use. It is not a package of its own: each unit compiles the core's
sources into its bundle. It grows on demand, when the KLN 89 needs something the KLN 90B already has.

- `src/` is what the units import as `@klncore/…`. It ships in both units.
- `testing/` is test support for all three projects, imported as `@klncore/testing/…`: the fakes of the sim globals
  (`testing/sim/`), without which the SDK does not even load in Node. It never ships: the rollup alias does not
  resolve it.
- `tools/` is build tooling both units use: the rollup alias plugin and the generator of a package's `layout.json`.
- `test/` holds the core's own tests, one Vitest project in Node.

## Rules

- **The core knows no unit.** No import from `kln90b` or `kln89`; `rootDir` in `tsconfig.json` makes the type check
  fail on one. No unit name in a condition, a parameter or an option: pass the wanted behavior.
- **Core code is tested here.** A file that moves in brings its tests, and they must pass with `npm test -w klncore`
  alone. A test here must not need a unit's harness. If it does, the harness part it needs is shared too and moves to
  `testing/`, or the code is not ready to move.
- After a change here, run the tests of both units as well: they compile these sources.
- Both units are bound to their real counterparts, so a change of behavior in the core changes two units. Check it
  against both Pilot's Guides, and when the units differ, the difference goes to the units (subclass, strategy or
  copy), not into a branch here.
- The tools in `tools/` are loaded by the rollup configs through Node's type stripping: erasable TypeScript syntax
  only, and no imports from `src/`.
