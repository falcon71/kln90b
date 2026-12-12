# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A monorepo with simulations of two Bendix/King GPS units for **Microsoft Flight Simulator 2024**, written in
TypeScript on the MSFS Avionics Framework (`@microsoft/msfs-sdk`, FSComponent JSX). Each unit runs as an HTML gauge in
the Coherent GT browser and ships as its own community package. The repository has these projects:

| Project | What it is | Rules |
|---|---|---|
| `kln90b/` | The **KLN 90B**, released and used by many third-party aircraft | [kln90b/CLAUDE.md](kln90b/CLAUDE.md) |
| `kln89/` | The **KLN 89B with ORS 02**, in development; for now the start-up, the GPS receiver with OTH 1, OTH 2, SET 1 and SET 12, SET 2, SET 8, the VOR, NDB and INT pages with ident entry, scanning, SET 5 and keyboard input, the airport pages APT 1 to 6 with their remarks, the user waypoints with USR 0 to 3, OTH 4 and OTH 5, the NRST menu with the nearest airports, VORs, NDBs, intersections and user waypoints, the SUA, FSS and CTR pages and SET 6, the navigation engine of the core with the Direct To page, the live status column, NAV 1 and the waypoint alert, the messages with the M prompt and the message page, NAV 2 with its Save page, NAV 3, NAV 4 (the moving map with its range and AUTO, its menu with the nearest VORs, airports and airspaces, the declutter, its status row 3 and its scan through FPL 0), the arrow and the refusal of the active waypoint on OTH 4, the Direct To kept over a short power-off, the first page by the last active waypoint, a boot that waits for it under the Power-On page and fails its self test when it hangs, the outputs to the aircraft (the TO/FROM output, the RMI bearing, the WPT and MSG lamps, the self test's values), the aircraft's power, hot swapping and the runtime overrides, its own identity `KLN89` for its `panel.xml` name and storage, the flight plans FPL 0 to FPL 25 with their pages, their storage in the core's flight plan store and the waypoint type question, the ACT pages, SET 4, flying the plan (sequencing, turn anticipation, the alert and the course message at a turn, NAV 1's leg line, the Direct To to a plan waypoint), Leg and OBS mode (the OBS button, the mode field of the status column as a cursor stop on nearly every page, the OBS course read from the indicator or set on the unit, the Direct To and ACTIVATE in OBS mode, NAV 1, FPL 0 and NAV 4 in OBS mode), NAV 1's CDI scale, the magnetic variation of ORS 02 on SET 2 with its manual value used anywhere, the messages of the modes and the variation, the ALT button with ALT 1 (the barometer, the MSA and the ESA) and ALT 2 (VNAV by vertical speed and groundspeed), NAV 1's VNAV line and the VNAV alert, SET 9 and the altitude alert with its tones and its lamp output, the Self Test page's barometer and tones, `Altitude Fail`, the calculator pages CAL 1 to CAL 8 (the trip and its fuel between waypoints or along a plan, the alarm and the elapsed time, the pressure and density altitude, the TAS, the wind, sunrise and sunset), SET 3 (the data base update as far as `Data Loader Not Ready`), SET 10 with the bus voltage monitor and `Low Bus Voltage`, SET 11 and the display's brightness by its photocell, OTH 6, the fuel computer of the core with the fuel pages OTH 7 to 10 and the Fuel on Board page of the start-up, the air data pages, the OTH pages by the aircraft's computers, the heading input with NAV 4's heading up, CAL 7's heading and the wind, the `panel.xml` keys of the fuel computer, the air data computer, the heading input and the bus monitor, the airspace alert with SET 7, the messages of the data base and of RAIM en route, its message texts checked against the trainer's program, loading approaches (APT 8 and ACT 8 with the steps of the selection, the approach in FPL 0 with its header, suffixes and fence, the messages of the load, its loss after more than 5 minutes off, ALT 1's ESA to the missed approach point, and the core's approach modes running, a Direct To canceling APR ACTV), flying approaches (the GPS APR switch, the approach lamps and FCS LOC ENG, the six approach messages in the core, the approach's variation with its message, OTH 1's `DEGRD` and NAV 1's scale by the mode, the Direct To past the missed approach point and the page that asks how an approach fix is used, flight tests of the approach to the missed approach's first waypoint), the DME arcs (`MOVE?` on FPL 0 and on NAV 4 by the core's `moveArcEntry`, `No` / `Intcpt`, flight tests of an approach by its arc), NAV 4's drawing of an approach (the arc dashed before its entry, no line from the missed approach point on, AUTO down to 1 NM, `ARC` with its radial and the forced DTK), OTH 3 with its RAIM prediction by the core's prediction series, APT 7 and ACT 7 with the steps of a SID's and a STAR's selection (the runway and transition lists, the preview, the questions that replace a procedure, add the airport and make room), the SIDs and STARs in FPL 0 (their load, a STAR in front of an approach that stands for its airport, the adjacent duplicate, their headers with `CHANGE` and `DELETE`, the waypoints added to and deleted from them, `MOVE?` on their DME arcs, the use page's `SID` and `STAR`, a flight test of a SID, a STAR and an approach from end to end), the mirror of FPL 0 in the flight planner `kln89` (the window of its RS-232 flight plan output in plan 0, a Direct To in plan 1, both empty in OBS mode, by the core's writer), the EFB route (the import into FPL 0 with its SID, STAR and approach at the KLN 89's sizes, the answer to the EFB's route request, the temporary waypoints of its lat/lon legs, hidden from OTH 4 and deleted at a power event when unused, all by the KLN 90B's classes moved to the core), and the frame of its screen, every page of it built | [kln89/CLAUDE.md](kln89/CLAUDE.md) |
| `klncore/` | Logic that both units use | [klncore/CLAUDE.md](klncore/CLAUDE.md) |

**Read the project's `CLAUDE.md` before you work in a project.** This file holds only what is true for all of them.

- Goal of both units: **faithful emulation of the real unit, including its quirks and limits.** "Improving" behavior
  beyond the real unit is usually wrong.
- License is LGPL-3.0-or-later. The repository keeps the name `kln90b` until the KLN 89 is at an advanced stage.
- The KLN 90B and the KLN 89 are packaged by hand and released as two separate artifacts.

## Branches

- `master` (local) and `main` (GitHub's default branch) carry the released KLN 90B, the 2.x line for MSFS 2024, **in
  the layout before the monorepo**. Until the KLN 89 work is done they get only version bumps and critical fixes.
- **`kln89` is the integration branch of the monorepo and of all KLN 89 work.** A session forks its development branch
  from `kln89` and merges back into `kln89`, never into `master`/`main`.
- **"Merge to master" is questioned, not carried out.** While the KLN 89 roadmap is open, the maintainer who says
  "merge back to master" or "to main" usually means `kln89` (the maintainer, 2026-12-05). Ask which branch is meant
  before any merge into `master`/`main`, also when the instruction is explicit; the only work that belongs there is a
  version bump or a critical fix of the released KLN 90B.
- `fs2020` holds the 1.x MSFS 2020 line. `switch-to-wt-flightplan`, `fuzzy-gps` and `analog-xtk-filter` are abandoned
  experiments.
- **Merging `master` into `kln89`:** git follows the renamed files. A version bump on `master` edits the root
  `package.json`, which has no version on `kln89`, so the merge conflicts on that line. That is wanted: move the new
  version to `kln90b/package.json` by hand. If `package-lock.json` conflicts too, regenerate it with `npm install`.
- **When `kln89` is merged to `main` one day,** the links in the wiki and in `kln90b/README.md` that point to
  `blob/main/kln90b/HEvents.ts` and similar files need the new paths (`kln90b/src/…`).

## Commands

```bash
npm install                 # once, in the repository root; one node_modules for all projects
npm run build               # all units → build/falcon71-kln90b and build/falcon71-kln89
npm run typecheck           # tsc --noEmit in every project
npm test                    # all tests of all projects, one project after the other
npm test -w klncore         # one project (klncore | kln90b | kln89); the same with build, typecheck, coverage
```

- Every command also runs inside a project folder (`cd kln90b`, then `npm test` or `npx vitest run --project flight`).
  A project's commands expect the project folder as the working directory, which npm sets.
- **A project's test run does not run another project's tests.** Core code is tested in `klncore`; after a change in
  the core, run the tests of both units too, because they compile the core's sources.
- Set the env var `communityDir` to the sim's Community folder to build straight into it
  (`<communityDir>/falcon71-kln90b`, `<communityDir>/falcon71-kln89`). Without it the packages go to `build/` in the
  repository root, which is gitignored.
- **Build into the Community folder one unit at a time** (`npm run build -w kln89`), never with the root
  `npm run build`. The KLN 89 still has the file names of the KLN 90B, so with both packages installed the sim loads
  one unit's files over the other's. Remove the other unit's folder from the Community folder first.
- The build needs Node 22.18 or newer (23.6+), because the rollup configs import `.mts` files through Node's default
  type stripping.
- The root `package.json` is never built or released and has no version. It names the workspaces, holds **all**
  dependencies (one lockfile, one version of the SDK, TypeScript, Vitest and rollup for every project) and runs a
  script in every project. A project's `package.json` holds its name, the unit's version and its scripts.
- `layout.json` of a package is generated by the build from the files of the package
  (`klncore/tools/packageLayout.mts`). Nothing is entered by hand. The build does not empty its target folder, so a
  file that was removed from a project stays there, and in the layout, until the folder is deleted.
- There is no linter. The type check, the tests and the build are separate checks; the GitHub Actions workflow
  `.github/workflows/ci.yml` runs all three for all projects on every push and pull request.
- `target: es2017` is chosen for Coherent GT; don't rely on newer runtime features. Coherent GT has no built-in newer
  than ES2017 (`flatMap`, `trimEnd`, `Object.fromEntries`, `Promise.prototype.finally`; read in the sim, #560), and
  Node has them all, so no test sees such a call. The type check does: each project's `typecheck` also compiles
  `tsconfig.src.json`, the shipped sources alone against the es2017 lib and without the Node types, which would
  declare the newer methods for every file. It cannot see a DOM API that Coherent GT lacks.
- **Coherent GT runs nothing of a script it cannot parse,** and its engine (AppleWebKit/604.1.38) refuses more than
  the syntax newer than ES2017, which TypeScript lowers anyway: an `await` right after a prefix operator (`!await x`;
  write `!(await x)`), `new.target` after one, and in a regular expression a named group, a lookbehind and a Unicode
  property escape, which TypeScript does not lower. One `!await` kept the KLN 89 from loading, and the aircraft's
  tablet and several of its avionics stayed dark or in their self tests with it (the maintainer in the Black Square
  Duke, 2026-12-08; why they did was not looked into). **Each unit's build fails on such a construct in its bundle**
  (`klncore/tools/coherentSyntax.mts`); the tool's test has every construct with what the sim's engine did with it.
  A new rule there needs its reading in the sim: `new Function(snippet)` in an instrument page, through the
  `sim-debugger` skill.

## What belongs in which project

- **`kln90b` and `kln89` depend on `klncore`. Nothing else.** The core imports from no unit, and the units do not
  import from each other. `klncore/tsconfig.json` sets `rootDir`, so an import from a unit fails the core's type check.
- The units import the core through the alias `@klncore/…` (`klncore/src/…`), and tests import its test support
  through `@klncore/testing/…`. The alias is set in `tsconfig.base.json`, in each project's Vitest config and by the
  rollup plugin in `klncore/tools/rollupKlncore.mjs`. It resolves inside the checkout, never through `node_modules`,
  so a git worktree compiles its own core.
- **Code moves to the core on demand, never in advance:** when the KLN 89 needs something the KLN 90B has. Until then
  it stays in `kln90b`.
- **Only what is the same or nearly the same in both units goes into the core.**
- **How the units differ.** Choose what fits: a subclass in the unit, a strategy object passed in, or a copy of the
  class in `kln89` that is then changed. A copy is a legitimate choice, not a failure.
    - No class full of `if` statements, and no class that mainly consists of two branches, one per unit.
    - A simple `if` is allowed, **but it never takes the unit type** (`if (type === "KLN90B")`). Its condition is the
      wanted behavior, passed in by the unit (an option that names what should happen), so that the core stays
      independent of which units exist.
- A class that is part of an import cycle cannot move without its cycle partners. The KLN 90B's build fails on an
  import cycle in its sources (#557), so its classes have none.
- A move to the core is a commit of its own that changes no behavior: the tests move with the code, and the KLN 90B's
  tests pass unchanged.

## Conventions for all projects

- **Manual references are the spec.** Comments like `3-29` are page numbers in the Pilot's Guide of the unit the code
  belongs to; each project's `CLAUDE.md` names its guide. Comments may also cite the install or maintenance manual, a
  YouTube timestamp, or the KLN 89 trainer. Keep these references and add one when you implement or change behavior.
- **In the core a comment may cite both guides, and names the guide of every page number** (`KLN 90B 3-29`,
  `KLN 89 3-33`). Where both guides describe a behavior, cite both, so that a difference between the units is easy to
  look up later. [klncore/CLAUDE.md](klncore/CLAUDE.md) has the rule.
- Dated KLN 89 trainer checks are recorded in [docs/kln89-trainer-record.md](docs/kln89-trainer-record.md); a new
  check adds a block there. The trainer is evidence for both units: it is the unit itself for the KLN 89, and the
  closest running relative for the KLN 90B. A check's longer report and its text readings may go to
  `docs/kln89-trainer-data/<date>/`. **Its screenshots never go into the repository** (the maintainer, 2026-12-06):
  they go to the maintainer's local library of trainer screenshots, one folder per date and check, which Claude's local
  memory names, and a report names them by their file names there.
- **Tick cost is the sim's frame time.** The sim stalls while instrument JS runs, so a long calculation tick is a
  freeze the pilot feels. Users run much slower PCs than the maintainer's, and Xbox Series S and PlayStation, none of
  which can be measured. The working bar: the worst case of one tick's work, assumed 10× slower than Node on the
  maintainer's PC, stays well under one 30 fps frame (33 ms). Measure with a throwaway benchmark. Throttle expensive
  work, and reuse cached objects in hot paths instead of allocating, as the SDK's geo classes do.
- Angles are stored **true** unless the name says `Mag`.
- Behavior changes come with a test at the cheapest stage that can observe them.
- Commit messages are `fixes #NN <description>` or `references #NN <description>` for GitHub issues, and plain
  sentences otherwise. A commit that fixes an issue always says `fixes #NN`, because GitHub then closes the issue
  when the maintainer pushes. **Never close an issue manually**, neither through the API nor with a comment.
- **One commit per issue.** When a session fixes several issues, each fix is its own `fixes #NN` commit, with its test
  and its doc changes in the same commit, so that every fix can be reviewed and reverted on its own. Do not bundle two
  issues into one commit, and do not spread one fix over several.
- Designs and plans of a session go to the `docs/superpowers/` of the project they concern, and to the root
  `docs/superpowers/` when they concern more than one project.
- With the sim running, the `sim-debugger` skill (`.claude/skills/sim-debugger/`) reads SimVars, the unit's screen and
  the sim's navdata through the Coherent GT debugger; ask the developer before using it, since they have to start the
  sim.

## Bugs go to GitHub issues

Every time you spot a bug, whether in code you read, in a test or during a review, report it on GitHub
(https://github.com/falcon71/kln90b/issues):

- **Check first whether it is already known.** Search open *and* closed issues with a few different wordings. A closed
  issue can be a partial fix: #98 was the unfixed half of the closed #78.
- **If it is not known, create a new issue with the `bug` label.** State which unit it concerns, what is wrong, a
  concrete reproduction (input and observed vs. expected values), the file and line, the impact on the user, and a
  suggested fix. If it continues a closed issue, reference that issue instead of reopening it.
- **Every issue names its unit, by a label and in its text.** The labels are `KLN 90B` and `KLN 89`; an issue that
  concerns both units, as a bug in core code both run does, gets both. This holds for every issue, not only for
  bugs, and from now on, although the KLN 89's bugs are still handled locally (below): a list of issues can then be
  read per unit. An issue without a unit label is incomplete.
- **Do not fix it on the side** of unrelated work. Pin it with an `it.fails('… (#NN)')` test where a test can observe it
  (see [kln90b/test/README.md](kln90b/test/README.md)), so the pin turns red once the bug is fixed.
- Cite manual pages in issues; never copy manual text into them (see below).

**The KLN 89 is the exception while it is being built.** Until its roadmap is done, a bug of the KLN 89 gets no
issue: it is fixed on the side when that is cheap, and otherwise entered in the roadmap
([kln89/CLAUDE.md](kln89/CLAUDE.md), "Bugs while the roadmap is open"). A bug in the KLN 90B, also one in core code
that the KLN 90B runs, is handled as this section says.

## Reference material (copyrighted — never commit)

The maintainer has the Pilot's Guides of both units, the Installation Manual, the Component Maintenance Manual and
photos of real units locally. **These are copyrighted: never copy their text, tables, schematics or images into the
repo,** whether as code comments, docs or commit messages. Cite page numbers and paraphrase the behavior in your own
words. When it exists, Claude's local memory for this project holds a page index for these documents and their
location.
