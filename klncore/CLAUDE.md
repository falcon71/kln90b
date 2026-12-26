# CLAUDE.md of klncore

Read the root [CLAUDE.md](../CLAUDE.md) first; its section "What belongs in which project" is the rule set of this
project. This file adds what is specific to working inside the core.

## What this is

The logic that the KLN 90B and the KLN 89B both use. It is not a package of its own: each unit compiles the core's
sources into its bundle. It grows on demand, when the KLN 89 needs something the KLN 90B already has.

- `src/` is what the units import as `@klncore/…`. It ships in both units.
- `testing/` is test support for all projects, imported as `@klncore/testing/…`: the fakes of the sim globals, the
  navdata fakes and builders, the receiver's boot, the unit-independent part of the flight tests, the navigation
  engine without a unit, procedure builders and the EFB's side. It never ships: the rollup alias does not resolve it.
- `tools/` is build tooling both units use: the rollup alias plugin, the TypeScript compiler as a rollup plugin, the
  injection of a unit's version, the glyph and font tools, the generator of a package's `layout.json`, the check of a bundle for syntax the sim's engine cannot parse and the ephemeris
  generator. `ephemeris/` holds the ephemeris sources, and its README says how to update them.
- `test/` holds the core's own tests, one Vitest project in Node.

**[docs/contents.md](docs/contents.md) lists what is in each folder, file by file,** with what every class takes from
the unit. Read it before you move a class here or write test support, so that you use what exists, and add to it
when something moves in.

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
- **Manual references name their guide, and both guides may be cited.** Core code serves two units with two Pilot's
  Guides, so a page number here always says whose it is: `KLN 90B 3-29` for the *KLN 90B Pilot's Guide*
  (006-08773-0000), `KLN 89 3-33` for the *KLN 89/89B Pilot's Guide* (006-08786-0000). When you write or change a
  behavior that both guides describe, cite the page of each, also when they agree: whoever asks later whether the
  units differ there finds both places at once. The same holds for the other sources (the KLN 90B's installation and
  maintenance manuals, a video, the KLN 89 trainer): say which unit the evidence is from. A page number without a
  guide in code that moved in from the KLN 90B is a page of the KLN 90B's guide; give it its name when you touch the
  comment. Naming a unit's manual in a comment is not the unit knowledge the first rule forbids: that rule is about
  what the code does.
- **Settings.** `settings/CoreUserSettings.ts` declares `CoreUserSettingsTypes`: the user settings that code in the
  core reads, with their value types. A core class takes the SDK's `UserSettingManager` of that type. Each unit
  defines the settings (name, default) in its own settings class, whose type includes the core's, and keeps its own
  storage and save key; a unit whose name for a setting differs maps it with the SDK's aliasing. A class that moves
  here adds the settings it reads to the type, and nothing else. A unit passes its manager through a variable typed
  as the SDK's `UserSettingManager` of the unit's settings types: that interface widens to the core's type, while
  the unit's class does not (a direct assignment fails on `tryGetSetting`).
- **Engine state.** An engine class (one that does a unit's calculations) keeps no state that a power-on forgets in
  itself. It declares that state as a type of its own, together with its rule for a power-on, and takes the state
  object in its constructor. The unit's `VolatileMemory` holds these objects beside the state of its pages and
  resets all of them at a power-on, so no engine class imports a unit's memory. The first case is `KLNMagvar`: it
  declares `MagvarState` (the pilot's variation, which the core's tick resets while the model is valid, and the
  waypoint of an OBS mode), the KLN 89's memory holds one, widened by its subclass's manual mode
  (`KLN89BMagvarState`, which a long interruption resets), and the KLN 90B passes an adapter over its
  `memory.navPage`, so that its `VolatileMemory` did not change. **Exempt: the GPS receiver (`src/gps/`).** It keeps and
  resets the state of the receiver module itself, on the power event (maintainer's decision, 2026-12-05).
- **Input ports.** A class here that reads the aircraft reads through an `InputPort` (`inputs/InputPort.ts`), never
  `SimVar` directly, and asks the ports by an interface that names them, `AircraftInputPorts`. Each unit's
  `Interconnect`, the wiring of its own connector, implements that interface and decides which physical input carries
  what. The plane settings such a class reads are declared as a type here too, `InputSettings`, which each unit's
  plane settings satisfy structurally. **Exempt: the GPS receiver (`src/gps/`).** It reads the sim's time, position,
  velocity, altitude and attitude directly, as the truth its simulated measurement starts from, and not as an input of
  the unit's connector (maintainer's decision, 2026-12-05).
- **Unit limits are parameters.** A class here takes a unit's limit from the unit, never a constant of the KLN 90B:
  `KLNFacilityRepository.getRepository(bus, maxUserWaypoints)` takes the limit of the user waypoints. The repository
  is a singleton, so the first call's limit holds, and a later call with another limit throws.
- **The time from the unit.** A class here that needs the present time takes a function that gives it, as
  `Database` does: the KLN 90B passes its GPS time, the KLN 89 its clock.
- **Failure hooks.** What can fail is passed in by the unit, as a function or an object: `PowerSupply` takes
  `batteryFailed`, and a `SimVarInput` takes the function that says whether its part has failed. The KLN 90B passes
  its failure system; the KLN 89 passes a source in which nothing fails, until its failure system comes after its
  first release. No move removes a hook.
- **Waypoints are compared with `sameWaypoint` and keyed with `waypointKey`** (`src/data/navdata/WaypointIdentity.ts`),
  never with `ICAO.valueEquals` or `ICAO.getUid`: a user airport and a database airport of one ident are two waypoints,
  while one database airport arrives with and without its region (#564). A test in each project enforces it.
- The tools in `tools/` are loaded by the rollup configs through Node's type stripping: erasable TypeScript syntax
  only, and no imports from `src/`.
  `tsconfig.base.json` sets `module: es2020`, so that the tools and the test support may use `import.meta`; the type
  check therefore no longer flags it in shipped code, which Coherent GT (es2017) cannot run. A test
  (`test/unit/tools/shippedSource.test.ts`) fails on `import.meta` and on a dynamic `import()` outside comments in any
  source file of `klncore/src`, `kln90b/src` and `kln89/src`.
- **`tools/coherentSyntax.mts` holds what the sim's engine cannot parse,** and its rollup plugin fails a unit's build
  on any of it in the bundle: a script Coherent GT cannot parse is not run at all (the root CLAUDE.md, Commands).
  Every rule there was read in the sim, and `test/unit/tools/coherentSyntax.test.ts` lists each snippet with what
  the sim's engine did with it. Add a rule only with its reading, and a snippet the sim has not seen never.
