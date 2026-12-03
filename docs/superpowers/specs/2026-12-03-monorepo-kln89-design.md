# Monorepo for the KLN 90B and the KLN 89B: design

Date: 2026-12-03. Branch: `kln89-monorepo`, forked from `kln89` and merged back into `kln89` locally once the
maintainer approves.

## Intent

The repository gets a second unit, the Bendix/King **KLN 89B with ORS 02**, developed beside the KLN 90B. The two
units share a lot of logic, so the repository becomes a monorepo of three projects. This session only prepares the
structure and proves that it works; it starts no KLN 89 development.

## Goals

- Three projects: `kln90b`, `kln89` and `klncore`. Everything that belongs only to the KLN 90B is in `kln90b`.
- `klncore` holds `Sun.ts` with its test, plus what `Sun.ts` needs, as the proof that the core is tested on its own
  and that both units use it.
- `kln89` is a hello world that an existing KLN 90B aircraft loads: a plain text screen, and every recognized H event
  printed to the console.
- Each project builds, type checks and tests on its own, and all of them together from the root. GitHub keeps
  running everything.
- The documentation and the rules are moved to the project they belong to, and the rules for the core and for KLN 89
  development are written down. Each project has a short README for humans.
- **Done means:** the maintainer builds the KLN 89, loads an aircraft that has the KLN 90B, sees the hello world
  screen, and sees the H events in the Coherent GT console.

## Non-goals

- KLN 89 development beyond the hello world, and a plan for it.
- Research of the KLN 89 screen (grid, font, aspect ratio). The hello world is unstyled text.
- Moving anything else to the core. Code moves on demand, when the KLN 89 needs it.
- Fixing the circular dependencies inside `kln90b`. They get an issue (see below).
- Renaming the repository, a KLN 89 aircraft integration, release packaging. Releases stay manual, one artifact per
  unit.

## Anti-goals

- A behavior change of the KLN 90B. Its package content, its public contract and its test results stay the same.
- A core class that knows which unit it runs in.

## Constraints

- **Dependency direction:** `kln90b → klncore` and `kln89 → klncore`. The core imports from no unit, and the units do
  not import from each other.
- **Temporary KLN 89 packaging.** There is no KLN 89 aircraft yet. The KLN 89 package is the folder `falcon71-kln89`,
  and inside it the paths and file names of the KLN 90B package (`…/NavSystems/GPS/KLN90B/KLN90B.html`, `.js`,
  `.css`), so that an aircraft's `panel.cfg` loads it. It listens to the KLN 90B H event names. Only one of the two
  packages can be in the Community folder at a time.
- **Correction after the sim test of 2026-12-03:** the custom element and the template id are borrowed too
  (`kln-90b`, `KLN90B`), and the package ships an empty `Assets/gps_ephemeris.json` and `KLN90B.css`. Aircraft bring a
  bridge page that detects the package by the ephemeris file, holds the template itself and expects the bundle to
  register `kln-90b`. The Black Square Turbine Duke reported "package not found" without this.
- **Own identity where the aircraft does not see it.** Whatever the aircraft does not reference is named for the
  KLN 89 from the start: the custom element (`kln-89b`), the template id, class names, and later every storage key.
  The KLN 89 never reads or writes a storage key of the KLN 90B.
- `master` gets only a version bump and, at most, a critical fix until the KLN 89 work is done, so the rename of
  every file on `kln89` is acceptable.
- Worktrees must keep working: a unit must resolve the core of its own checkout, not through a link in
  `node_modules`.

## Approaches

**How the projects are tied together**

1. *npm workspaces, the core imported as a package through `node_modules`.* The standard way, but the link in
   `node_modules` points to one checkout. A worktree that shares `node_modules` through a junction would compile the
   main checkout's core. Rejected.
2. *npm workspaces for scripts and dependencies, the core resolved through a path alias `@klncore/…`.* One lockfile
   and one `node_modules`; the alias is set in tsconfig, Vitest and rollup and always points into the same checkout.
   **Chosen.**
3. *Relative imports into the core (`../../../klncore/src/…`).* No configuration, but long fragile paths in many
   files. Rejected.

**Where the KLN 90B sources go**

1. *`kln90b/src/`, the same layout in all three projects.* Every source file is renamed once. **Chosen** by the
   maintainer; `master` is quiet, and git follows directory renames in the rare merge.
2. *Leave the sources directly in `kln90b/`.* Far fewer renames and stable GitHub links, but sources mixed with
   `test/` and `resources/`. Rejected.

**Test fakes of the sim for the core** (my call, see "Sim fakes")

`Sun.ts` imports `NavMath` from the SDK, and the SDK does not load in Node without the sim globals (`SimVar is not
defined`). Either the core gets a second, minimal fake, or the existing fakes move to the core. They are the same for
both units, so they move.

## Structure

```
package.json            workspaces: klncore, kln90b, kln89; all dependencies; scripts that run every project
package-lock.json       tsconfig.base.json   CLAUDE.md   README.md   LICENSE   .github/   .claude/
docs/                   what serves both units (see "Documentation")
klncore/
  package.json  tsconfig.json  vitest.config.mts  README.md  CLAUDE.md
  src/data/     Sun.ts, Time.ts, Units.ts
  testing/sim/  the sim fakes, used by the tests of all three projects
  test/unit/    Sun.test.ts, Time.test.ts
kln90b/
  package.json (name, version 2.3B3, scripts)  tsconfig.json  vitest.config.mts  rollup.config.mjs
  README.md  CLAUDE.md  KLN90B.scss
  src/          today's kln90b/
  test/  resources/  ephemeris/  tools/  cfg/  docs/
kln89/
  package.json (name, own version)  tsconfig.json  vitest.config.mts  rollup.config.mjs  README.md  CLAUDE.md
  src/          KLN89B.tsx, HEvents.ts, Version.ts
  test/unit/    resources/
```

### Tooling

- **npm workspaces.** Dependencies stay in the root `package.json`, so there is one version of the SDK, TypeScript,
  Vitest and rollup. A project's `package.json` holds its name, its version (the unit's on-screen version, at most 6
  characters) and its scripts: `build` (units only), `typecheck`, `test`, `coverage`.
- **Root scripts** run the same script in every workspace (`npm run build`, `npm run typecheck`, `npm test`). One
  project: `npm test -w kln90b`, or the command inside the project folder. The stage selection of the KLN 90B stays:
  `npx vitest run --project flight` inside `kln90b/`.
- **Alias `@klncore/*` → `klncore/src/*`**, and `@klncore/testing/*` → `klncore/testing/*` for tests. Set in
  `tsconfig.base.json` (`paths`), in each Vitest config and in each rollup config.
- **TypeScript.** `tsconfig.base.json` has today's compiler options. Each project's `tsconfig.json` extends it and
  includes its own files and the MSFS types. `klncore/tsconfig.json` sets `rootDir` to the core, so an import from a
  unit fails the type check. This is the guard of the dependency direction.
- **Vitest.** One config per project. A unit's test run does not run the core's tests. Tests that read files
  (`resources/`, the flight output folder) resolve them from the project folder instead of `process.cwd()`, so they
  work from the root and from the project.
- **Build output.** `communityDir` set: `<communityDir>/falcon71-kln90b` and `<communityDir>/falcon71-kln89`. Not
  set: `build/falcon71-kln90b` and `build/falcon71-kln89` in the repository root (gitignored). `buildTargetDir` is
  removed.
- **CI.** One job as today: `npm ci`, type check, test and build, each for all projects.
- **`layout.json` is generated** for both units by one build helper in `klncore/tools/` (not in a root
  `tools/`, so that its test has a home in the core): after the bundle and the
  resources are written, it lists every file of the package with its size and date. The hand-kept
  `resources/layout.json` of the KLN 90B is deleted, and with it the rule to edit it by hand and the special step
  that enters the ephemeris size. The generated KLN 90B layout must list the same paths as the hand-kept one; sizes
  and dates may differ. The dates are 18-digit file times, more than a JavaScript number holds, so they are written
  as text and not through `JSON.stringify`.
- **Root `package.json`.** It is `private`, has no `version` and is never built or released. It does three things:
  it names the workspaces, it holds all dependencies (one lockfile, one `node_modules`, one version of each tool for
  every project), and its scripts run the same script in each project.
- **Versions and `master`.** The root `package.json` has no `version`; the KLN 90B's is in `kln90b/package.json`. A
  version bump on `master` edits the root file, so merging `master` into `kln89` conflicts on that line. That is
  wanted: the conflict is resolved by hand by moving the new version to `kln90b/package.json`. The root `CLAUDE.md`
  says so. (My call.)
- **Rollup and the core.** `@rollup/plugin-typescript` compiles only files under its filter root, so a unit's rollup
  config must widen the filter to include `klncore/src`.
- **License.** Every `package.json` says `LGPL-3.0-or-later`, matching `LICENSE` and the file headers.

### kln90b

A move without a behavior change. `kln90b/*` goes to `kln90b/src/`, and `test/`, `resources/`, `ephemeris/`,
`tools/`, `cfg/` and `KLN90B.scss` go into `kln90b/`. Imports of `Sun`, `Time` and `Units` change to the alias. The
moves are done with `git mv`, in a commit that changes paths only, so that `git log --follow` keeps working.

Proof that nothing changed: the tests of `kln90b` and `klncore` together pass in the same number as the suite before
the move (the `Sun` and `Time` tests are counted in the core; the new `kln89` tests are counted apart), and the built
`falcon71-kln90b` has the same file list as today's `build/`, with a `KLN90B.js` that differs at most in module paths
of the source map.

### klncore

- `Sun.ts`, `Time.ts` and `Units.ts` in `src/data/`, with `Sun.test.ts` and `Time.test.ts`.
- **Sim fakes.** `test/harness/sim/` of the KLN 90B moves to `klncore/testing/sim/`, except `FakeXhr.ts`, which
  serves the KLN 90B's `resources/` and ephemeris and stays. The core's `installSimFakes()` installs everything but
  the XHR fake. The KLN 90B keeps `test/harness/sim/install.ts` as a thin layer that calls the core's installer, adds
  its XHR fake and exposes the same `simEnv()` as today, so no KLN 90B test changes beyond an import path.
- `testing/` is outside `src/`, and no unit build includes it.

### kln89

- **`KLN89B.tsx`**: a `BaseInstrument` registered as `kln-89b`. It renders plain unstyled text, no CSS grid and no
  custom font:
  ```
  KLN 89B  ORS 02
  HELLO WORLD
  VERSION <version>
  SUNRISE KOJC 2026-12-03 <hh:mm> UTC
  ```
  The sunrise line is computed with the core's `Sun.ts` for a fixed position and date. It is the visible proof in the
  sim that the built KLN 89 bundle contains the core. It is not a clock and reads no sim state.
- **`HEvents.ts`**: the KLN 89B's own controls as constants with KLN 89 names, each holding the event string the
  aircraft sends. For now the strings are the KLN 90B's; a KLN 89 aircraft later changes only these values.

  | KLN 89B control | Constant | Temporary event string |
  |---|---|---|
  | Power knob | `EVT_POWER`, `EVT_POWER_ON`, `EVT_POWER_OFF` | `KLN90B_Power_Toggle`, `_On`, `_Off` |
  | MSG, ALT, D→, CLR, ENT | `EVT_MSG`, `EVT_ALT`, `EVT_DCT`, `EVT_CLR`, `EVT_ENT` | the same KLN 90B buttons |
  | OBS | `EVT_OBS` | `KLN90B_LeftLargeKnob_Left` |
  | NRST | `EVT_NRST` | `KLN90B_LeftLargeKnob_Right` |
  | CRSR | `EVT_CURSOR` | `KLN90B_RightCursor_Toggle` |
  | Outer knob | `EVT_OUTER_LEFT`, `EVT_OUTER_RIGHT` | `KLN90B_RightLargeKnob_Left`, `_Right` |
  | Inner knob | `EVT_INNER_LEFT`, `EVT_INNER_RIGHT` | `KLN90B_RightSmallKnob_Left`, `_Right` |
  | Inner knob pulled (scan) | `EVT_SCAN` | `KLN90B_RightScan_Toggle` |
  | External GPS APR switch | `EVT_APPR_ARM` | `KLN90B_ApprArm_Push` |

  The KLN 89B has no brightness knob (a photocell, with the minimum on SET 11) and one knob pair, so the brightness
  events, the remaining left-side events and the keyboard events of the KLN 90B have no constant. A function maps an
  incoming event string to the name of its constant, or to nothing.
- **Console.** Every recognized event is logged with its KLN 89 name and its event string. An event that is not
  recognized is logged as ignored, so the maintainer sees in the sim what the aircraft sends.
- **Package.** `kln89/resources/` holds the HTML file (named `KLN90B.html`, with the KLN 89's template id), a
  `manifest.json` titled "KLN 89B" and `ContentInfo/falcon71-kln89/`. `layout.json` is generated (see
  "Tooling").
- **Tests.** A unit test of the event mapping (the two remapped buttons by literal string, an unmapped KLN 90B event,
  an unknown event) and one of the sunrise line, which proves the alias and the core's sim fakes work from `kln89`.
- **Version.** Starts at `0.0.1`, injected into `Version.ts` and the manifest like the KLN 90B's.

## Rules to write down

**Root `CLAUDE.md`** (monorepo, both units):

- The three projects, the dependency direction and the commands.
- The branch model: KLN 89 work forks from `kln89` and merges into `kln89`, not into `main`/`master`.
- **What goes into the core:** only what is the same or nearly the same in both units, and only when the KLN 89 needs
  it; nothing moves in advance.
- **How units differ:** subclass, a strategy object, or a copy of the class in `kln89` that is then changed. No class
  full of `if`s and no class that is mainly two branches, one per unit. A simple `if` is allowed, but its condition
  is a behavior passed in (an option that names what should happen), never the unit type.
- The rules that hold for both units and are in today's `CLAUDE.md`: manual references as the spec, copyright, bugs
  to GitHub issues, commit messages, one commit per issue, tick cost.

**`kln90b/CLAUDE.md`**: today's content that is about the KLN 90B (public contract, architecture, conventions), with
the paths updated, and the build warning about circular dependencies pointing to #557. (Correction of 2026-12-03:
the build prints 16 cycles. An earlier version of this design said three, because rollup lists three and then
"...and 13 more".)

**`kln89/CLAUDE.md`**:

- The target is the KLN 89B with ORS 02. The spec is the KLN 89/89B Pilot's Guide, the KLN 89 trainer and the
  differences to the KLN 90B already recorded. Where the guide describes ORS 01 and ORS 02 differently, ORS 02 holds.
- The temporary packaging and event mapping, and that only `HEvents.ts` and the package folder change once there is
  an aircraft.
- Its own storage namespace, its own ids, and no public contract yet: nothing in the KLN 89 is stable until an
  aircraft uses it.

**`klncore/CLAUDE.md`**: what the core is, the two rules above, the `rootDir` guard, and that core code is tested in
the core.

## Documentation

| Today | Goes to |
|---|---|
| `docs/kln89-trainer-record.md`, `docs/kln89-trainer-data/` | stay in the root `docs/` (evidence for both units) |
| `docs/architecture.md`, `failures.md`, `sim-flight-record.md`, `test-coverage-record.md`, `test-next-steps.md`, the infographic | `kln90b/docs/` |
| `docs/superpowers/` (dated specs and plans of the KLN 90B) | `kln90b/docs/superpowers/`; this design and its plan stay in the root `docs/superpowers/` |
| `test/README.md`, `ephemeris/README.md` | move with their folders |
| `README.md` | root: what the repository is and a link to each project; today's content goes to `kln90b/README.md` |
| `.claude/skills/` | stay in the root. The paths in the changelog skill and in both files of the sim-debugger skill are updated: `simdbg.mjs` reads `test/harness/render/screen.ts` by path, and no test can see that it broke, so it is an explicit step |

Dated records keep their text. Links between documents are updated to the new paths.

The READMEs and the wiki link to files on GitHub's `main` (`blob/main/kln90b/HEvents.ts`). These links stay correct
until `kln89` is merged to `main`; updating the wiki is a task of that merge, not of this session.

## Follow-ups outside this session

- An issue (no `bug` label, filed in this session once the maintainer says yes) for the circular dependencies in `kln90b` (#557). They do not get worse from the split,
  but a class inside a cycle cannot move to the core without its partners, so they are to be fixed before the first
  UI class moves.

## Left to the builder

- The exact npm script names, the rollup alias mechanism and how the layout file is generated.
- The order of the commits, as long as the pure move is its own commit.
- The wording of the READMEs and rule files within the content above.
