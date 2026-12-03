# Monorepo for the KLN 90B and the KLN 89B Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the repository into three npm workspaces (`klncore`, `kln90b`, `kln89`) that build, type check and test
alone or together, with a KLN 89B hello world that an existing KLN 90B aircraft loads.

**Architecture:** The KLN 90B moves unchanged into `kln90b/` (`src/`, `test/`, resources and tools). `klncore/` holds
`Sun.ts`, `Time.ts`, `Units.ts`, the sim fakes for tests and the shared package-layout build helper; the units reach
it through the alias `@klncore/*`. `kln89/` is a `BaseInstrument` that prints plain text and logs H events.

**Tech Stack:** TypeScript 6, npm workspaces, rollup 4 with `@rollup/plugin-typescript`, Vitest 5, MSFS Avionics
Framework.

**Spec:** `docs/superpowers/specs/2026-12-03-monorepo-kln89-design.md`

## Global Constraints

- Branch `kln89-monorepo`. Never push. No merge into `kln89` before the maintainer's sim test and approval.
- Dependency direction: `kln90b → klncore`, `kln89 → klncore`; nothing else.
- No behavior change of the KLN 90B: no edit inside a `kln90b/src` file other than an import path.
- Moves use `git mv`. The pure move is its own commit.
- All dependencies stay in the root `package.json`, which is `private` and has no `version`.
- Licenses in every `package.json`: `LGPL-3.0-or-later`.
- American English; no counts in prose for things that grow; never copy manual text.
- The baseline is the suite on commit `1d5b3478`: its result is in the session scratchpad as `baseline.json`. Record
  the number of passed tests, expected failures (`it.fails`) and skipped tests from it before Task 1.
- Subagents run on Opus, Sonnet or Haiku, never Fable (maintainer, this session).
- Commit messages are plain sentences, ending with the `Co-Authored-By` line of the session.

## Review Focus

- **A worktree or a second checkout builds its own core.** The alias must resolve relative to the config file, never
  through `node_modules` or an absolute path. Checked in Task 2.
- **A command run from the root and from the project folder gives the same result.** `npm test` at the root and
  `npx vitest run` inside `kln90b/` must both find `resources/`, the ephemeris and the flight output folder. Checked in
  Task 1.
- **A file added to a package later is in `layout.json` without a manual step**, and `layout.json` and `manifest.json`
  never list themselves. Tested in Task 3.
- **An 18-digit file time survives.** The layout dates must not pass through a JavaScript number. Tested in Task 3.
- **An H event the KLN 89B does not use does nothing but log.** The brightness and left-knob events of the aircraft
  arrive constantly; they must not throw. Tested in Task 4.

---

### Task 1: Workspaces and the move of the KLN 90B

**Files:**
- Move (`git mv`): `kln90b/*` → `kln90b/src/`; `test/`, `resources/`, `ephemeris/`, `tools/`, `cfg/`, `KLN90B.scss`,
  `rollup.config.mjs`, `vitest.config.mts` → `kln90b/`; `docs/architecture.md`, `docs/failures.md`,
  `docs/sim-flight-record.md`, `docs/test-coverage-record.md`, `docs/test-next-steps.md`,
  `docs/kln90b-gps-infographic.svg`, and every file of `docs/superpowers/` except this plan and its spec →
  `kln90b/docs/`
- Create: root `tsconfig.base.json`; `kln90b/package.json`, `kln90b/tsconfig.json`
- Modify: root `package.json`, `tsconfig.json` (deleted, replaced by the base), `.gitignore`,
  `.github/workflows/ci.yml`; `kln90b/rollup.config.mjs`, `kln90b/vitest.config.mts`; test files that import
  `../kln90b/…`; the `process.cwd()` users `test/harness/flight/Recorder.ts`, `test/harness/render/canvas.ts`,
  `test/harness/sim/FakeXhr.ts`, `test/render/harness/ephemerisSource.test.ts`

**Interfaces:**
- Produces: `npm run build|typecheck|test|coverage` in `kln90b/` and at the root; `kln90b/package.json` with
  `"name": "kln90b"`, `"version": "2.3B3"`, `"private": true`; `tsconfig.base.json` with today's `compilerOptions`.

- [ ] **Step 1: Record the baseline.** From `baseline.json`: the passed, expected-fail and skipped counts. Build the
  current tree once into a scratchpad folder and keep the sorted file list and the size of `KLN90B.js`.
- [ ] **Step 2: Move.** Because `kln90b/` is both the old source folder and the new project folder, move the sources
  through a temporary name (`git mv kln90b src_tmp`, create `kln90b/`, `git mv src_tmp kln90b/src`), then the other
  folders. Commit: "Move the KLN 90B into its project folder (paths only)".
- [ ] **Step 3: Root `package.json`.** `"private": true`, no `version`, `"workspaces": ["klncore", "kln90b",
  "kln89"]` (the two missing folders are added by their tasks; until then list only what exists), today's
  dependencies, `engines`, license, and the scripts `build`, `typecheck`, `test`, `coverage`, each
  `npm run <name> --workspaces --if-present`. Run `npm install` and check that `package-lock.json` changes only by
  the workspace entries.
- [ ] **Step 4: `kln90b` configs.** `tsconfig.json` extends the base and includes `src`, `test`, `tools` and the three
  MSFS type folders under `../node_modules`. Scripts: `build` = `rollup -c`, `typecheck` = `tsc --noEmit`, `test` =
  `vitest run`, `test:watch`, `coverage`. In `rollup.config.mjs`: input `src/KLN90B.tsx`; the output folder is
  `${process.env.communityDir ?? '../build'}/falcon71-kln90b`; remove `buildTargetDir`. In `vitest.config.mts`:
  coverage `include: ['src/**']`.
- [ ] **Step 5: Paths.** Test imports `…/kln90b/X` become `…/src/X` (one level less, since `test/` is now beside
  `src/`). The four `process.cwd()` users resolve from their own file (`import.meta.dirname`), so they work from any
  working directory. `src/KLN90B.tsx` keeps importing `'../KLN90B.scss'`.
- [ ] **Step 6: `.gitignore` and CI.** Ignore `build`, `coverage` and `.rollup.cache` at any depth and
  `kln90b/test/flight/__output__/`. CI steps: `npm ci`, `npm run typecheck`, `npm test`, `npm run build`.
- [ ] **Step 7: Verify.** `npm run typecheck` clean. `npm test` at the root: the counts equal the baseline.
  `npx vitest run --project unit` inside `kln90b/` passes (working-directory check). `npm run build`: the file list of
  `build/falcon71-kln90b` equals the baseline list, and `KLN90B.js` has the baseline size.
- [ ] **Step 8: Commit** "Make the KLN 90B an npm workspace of the monorepo".

### Task 2: klncore with Sun, Time, Units and the sim fakes

**Files:**
- Create: `klncore/package.json`, `klncore/tsconfig.json`, `klncore/vitest.config.mts`, `klncore/test/setup.ts`
- Move: `kln90b/src/data/{Sun,Time,Units}.ts` → `klncore/src/data/`; `kln90b/test/unit/data/{Sun,Time}.test.ts` →
  `klncore/test/unit/data/`; `kln90b/test/harness/sim/{FakeSim,FakeCoherent,FakeStorage,staticGlobals,clock,random,units}.ts`
  → `klncore/testing/sim/`
- Create: `klncore/testing/sim/install.ts` (the core installer)
- Modify: `kln90b/test/harness/sim/install.ts` (thin layer), `tsconfig.base.json` (`paths`),
  `kln90b/vitest.config.mts` and `kln90b/rollup.config.mjs` (alias), every importer of the moved files

**Interfaces:**
- Produces: alias `@klncore/*` → `klncore/src/*` and `@klncore/testing/*` → `klncore/testing/*` (the longer pattern
  first). Core installer:
  ```ts
  export interface CoreSimEnvironment { sim: FakeSim; coherent: FakeCoherent; storage: FakeStorage;
      magvar: (lat: number, lon: number) => number; }
  export function installCoreSimFakes(): CoreSimEnvironment
  ```
  The KLN 90B's `test/harness/sim/install.ts` keeps `SimEnvironment` (the core's plus `xhr`), `installSimFakes()` and
  `simEnv()` with today's meaning.

- [ ] **Step 1: Move the three sources and two tests**; fix their imports. `klncore/package.json`: `"name":
  "klncore"`, `"private": true`, `"version": "0.0.0"`, scripts `typecheck`, `test`, `coverage` (no `build`).
  `klncore/vitest.config.mts`: one Node project, `include: ['test/**/*.test.ts']`, `setupFiles: ['test/setup.ts']`
  that calls `installCoreSimFakes()`, the same `onConsoleLog` filter.
- [ ] **Step 2: Run the core tests alone**: `npm test -w klncore`. Expected: the `Sun` and `Time` tests pass, and no
  file of `kln90b` is loaded (the run takes seconds).
- [ ] **Step 3: Sim fakes.** Move the files; write `installCoreSimFakes()` from today's `installSimFakes()` without
  the XHR part; make the KLN 90B's `install.ts` call it and add `FakeXhr`. Importers of `clock`, `random`, `FakeSim`
  and `units` in `kln90b/test` change to `@klncore/testing/sim/…`; importers of `install` stay.
- [ ] **Step 4: Alias.** `paths` in `tsconfig.base.json` with a `baseUrl`-free relative mapping per project
  (`kln90b/tsconfig.json` maps to `../klncore/…`). Vitest: `resolve.alias` built from `import.meta.dirname`. Rollup:
  `@rollup/plugin-typescript` resolves `paths` itself; widen its filter so files under `../klncore/src` are compiled
  (`filterRoot: '..'` or an explicit `include`), and confirm with the build. Importers in `kln90b/src` of `Sun`,
  `Time`, `Units` change to `@klncore/data/…`.
- [ ] **Step 5: Direction guard.** `klncore/tsconfig.json`: `rootDir: "."`, includes `src`, `testing`, `test`, `tools`
  and the MSFS types. **Prove it bites:** add `import '../../../kln90b/src/HEvents'` to `klncore/src/data/Units.ts`,
  run `npm run typecheck -w klncore`, expect an error that the file is not under `rootDir`; remove the line and
  confirm `git diff` is empty.
- [ ] **Step 6: Verify.** Root `npm run typecheck` clean. Root `npm test`: `kln90b` + `klncore` counts equal the
  baseline. `npm run build`: same file list; `KLN90B.js` contains `calculateSunrise`. Review-focus check: the alias
  values in the three configs contain no absolute path and no `node_modules`.
- [ ] **Step 7: Commit** "Add klncore with Sun, Time, Units and the sim fakes for tests".

### Task 3: Generated layout.json and communityDir

**Files:**
- Create: `klncore/tools/packageLayout.mts`, `klncore/test/unit/tools/packageLayout.test.ts`
- Modify: `kln90b/rollup.config.mjs`, `kln90b/tools/ephemeris/layout.mts` (drop `withFileSize` and the layout part of
  `writePackagedEphemeris`) and their tests
- Delete: `kln90b/resources/layout.json`
- Modify: the spec, one line: the helper is in `klncore/tools/`, not in a root `tools/`, so that it has a test home.

**Interfaces:**
- Produces (erasable syntax only, no project imports, like the ephemeris tool):
  ```ts
  /** The layout.json text for a packaged folder: every file but layout.json and manifest.json, sorted by path. */
  export function packageLayoutJson(packageDir: string): string
  /** Writes layout.json into the folder. Call it when every other file is written. */
  export function writePackageLayout(packageDir: string): void
  /** A file's modification time as a Windows file time (100 ns since 1601), as decimal digits. */
  export function fileTimeDigits(mtimeMs: number): string
  ```
  Entry format as today: `{"path": "<forward slashes>", "size": <bytes>, "date": <file time digits, unquoted>}` inside
  `{"content": [...]}`.

- [ ] **Step 1: Failing tests** in a temp folder with nested files:
  - lists `a/b.txt` and `c.json` with forward slashes and byte sizes (a file with a multi-byte character has its
    byte size, not its string length);
  - does not list `layout.json` and `manifest.json`, also when an old `layout.json` already exists;
  - entries are sorted by path;
  - `fileTimeDigits(0)` is `'116444736000000000'`, and `fileTimeDigits(1700000000000)` is `'133444736000000000'`;
  - the output parses as JSON and its text holds the date digits unquoted.
- [ ] **Step 2: Run** `npm test -w klncore`; expected: the new tests fail (module missing).
- [ ] **Step 3: Implement** with `BigInt` for the date.
- [ ] **Step 4: Use it in the KLN 90B build.** The helper must run after rollup has written the bundle files, so it
  goes in a `writeBundle` hook (the resources copy stays in `generateBundle`). `writePackagedEphemeris` only writes
  the ephemeris file. Adjust or remove the tests of `withFileSize`.
- [ ] **Step 5: Verify.** Build; the paths in the generated `build/falcon71-kln90b/layout.json` equal the paths of the
  deleted hand-kept file (compare against `git show HEAD:kln90b/resources/layout.json`), and every `size` equals the
  file's size on disk. Root tests and type check pass. With `communityDir` set to a scratchpad folder, both package
  folders appear under it.
- [ ] **Step 6: Commit** "Generate layout.json in the build and build into communityDir".

### Task 4: The kln89 hello world

**Files:**
- Create: `kln89/package.json` (`"name": "kln89"`, `"version": "0.0.1"`), `kln89/tsconfig.json`,
  `kln89/vitest.config.mts`, `kln89/rollup.config.mjs`, `kln89/test/setup.ts`
- Create: `kln89/src/KLN89B.tsx`, `kln89/src/HEvents.ts`, `kln89/src/HelloWorld.ts`, `kln89/src/Version.ts`
- Create: `kln89/resources/manifest.json`, `kln89/resources/ContentInfo/falcon71-kln89/Thumbnail.jpg` (a copy of the
  KLN 90B's for now), `kln89/resources/html_ui/Pages/VCockpit/Instruments/NavSystems/GPS/KLN90B/KLN90B.html`
- Test: `kln89/test/unit/HEvents.test.ts`, `kln89/test/unit/HelloWorld.test.ts`
- Modify: root `package.json` workspaces

**Interfaces:**
- `HEvents.ts`: the constants of the spec's table, grouped by control with a comment per group, and

  ```ts
  /** The name of the constant an event string belongs to ("EVT_OBS"), or null if the KLN 89B does not use it. */
  export function eventName(event: string): string | null
  ```
- `HelloWorld.ts`:
  ```ts
  export const HELLO_POSITION = {lat: 38.8476, lon: -94.7376}; // KOJC
  /** The lines of the hello world screen. */
  export function helloLines(version: string): string[]
  /** The console line for an incoming H event. */
  export function eventLogLine(event: string): string
  ```
  `helloLines` returns `KLN 89B  ORS 02`, `HELLO WORLD`, `VERSION <version>`, `SUNRISE KOJC 2026-12-03 <hh:mm> UTC`.
  `eventLogLine` returns `KLN 89B H event: EVT_OBS (KLN90B_LeftLargeKnob_Left)` or
  `KLN 89B H event ignored: <event>`.

- [ ] **Step 1: Failing tests.**
  - `eventName('KLN90B_LeftLargeKnob_Left')` is `'EVT_OBS'`; `'KLN90B_LeftLargeKnob_Right'` is `'EVT_NRST'`;
    `'KLN90B_RightCursor_Toggle'` is `'EVT_CURSOR'`; `'KLN90B_RightScan_Toggle'` is `'EVT_SCAN'`; `'KLN90B_ENT_Push'`
    is `'EVT_ENT'`.
  - `eventName` is null for `'KLN90B_Brt_Inc'`, `'KLN90B_LeftSmallKnob_Left'`, `'KLN90B_LeftCursor_Toggle'`,
    `'AS1000_PFD_SOFTKEYS_1'` and `''`.
  - No two constants hold the same event string (derived from the module's exports).
  - `helloLines('0.0.1')` equals the four lines as literals. The sunrise minute is taken from the USNO API
    (`https://aa.usno.navy.mil/api/rstt/oneday?date=2026-12-03&coords=38.8476,-94.7376&tz=0`), not from `Sun.ts`; if
    the computed minute differs from USNO's by one, the test holds the computed literal and a comment gives the USNO
    value, as `Sun.test.ts` documents its tolerance.
  - `eventLogLine` for a recognized and an ignored event, as literals.
- [ ] **Step 2: Run** `npm test -w kln89`; expected: fail, modules missing.
- [ ] **Step 3: Implement** `HEvents.ts` and `HelloWorld.ts`. `kln89/test/setup.ts` calls `installCoreSimFakes()`.
- [ ] **Step 4: `KLN89B.tsx`.** `class KLN89B extends BaseInstrument`, `templateID` `'KLN89B'`, `isInteractive` true,
  registered as `'kln-89b'`. `connectedCallback` writes `helloLines(VERSION)` into the instrument's container as one
  `<pre>` with inline white-on-black style and a large font size (no SCSS, no custom font). `onInteractionEvent`
  logs `eventLogLine(args[0])` with `console.log`. The file carries the LGPL header.
  The HTML template has `<script id="KLN89B">`, the `Mainframe`/`Electricity`/`InstrumentsContainer` structure of
  the KLN 90B's, no stylesheet link, and imports `/Pages/VCockpit/Instruments/NavSystems/GPS/KLN90B/KLN90B.js`.
- [ ] **Step 5: Build config.** Output `${communityDir ?? '../build'}/falcon71-kln89/html_ui/…/GPS/KLN90B/KLN90B.js`,
  the resources copy with the version injected into `manifest.json` (title `KLN 89B`), the version injector for
  `Version.ts`, the alias and filter as in the KLN 90B, `writePackageLayout` in `writeBundle`. The two rollup configs
  may share a helper in `klncore/tools/` only if it stays free of unit names.
- [ ] **Step 6: Verify.** `npm test -w kln89`, `npm run typecheck -w kln89`, `npm run build -w kln89`. The package
  folder holds `manifest.json`, `layout.json`, the thumbnail, `KLN90B.html`, `KLN90B.js` and its map; `KLN90B.js`
  contains `HELLO WORLD`, `calculateSunrise` and no `[VI]`. Root `npm test`, `npm run typecheck`, `npm run build` run
  all three.
- [ ] **Step 7: Commit** "Add the kln89 project: a KLN 89B hello world that logs its H events".

### Task 5: Documentation, rules, READMEs and skills

**Files:**
- Create: `kln90b/CLAUDE.md`, `kln89/CLAUDE.md`, `klncore/CLAUDE.md`; `kln90b/README.md`, `kln89/README.md`,
  `klncore/README.md`
- Modify: root `CLAUDE.md`, root `README.md`, `kln90b/test/README.md`, `kln90b/ephemeris/README.md`, the moved docs
  in `kln90b/docs/` (links and paths only; dated records keep their text), `docs/kln89-trainer-record.md` (links),
  `.claude/skills/changelog/SKILL.md`, `.claude/skills/sim-debugger/SKILL.md`,
  `.claude/skills/sim-debugger/simdbg.mjs`

- [ ] **Step 1: Root `CLAUDE.md`** with the content the spec lists under "Rules to write down", including the
  commands table (root and per project, `communityDir`), the branch model, the core rules, the unit-difference rule,
  the version-bump merge rule, and the shared rules moved up from today's file. It points to each project's file.
- [ ] **Step 2: `kln90b/CLAUDE.md`**: today's KLN 90B content with new paths; the layout rule replaced by "generated";
  the circular-dependency note says three cycles and cites #557; the test stages.
- [ ] **Step 3: `kln89/CLAUDE.md` and `klncore/CLAUDE.md`** per the spec.
- [ ] **Step 4: READMEs**, short: what the project is, how it is built and tested, where the output goes. Root: what
  the repository is, the three projects with links, license. `kln90b/README.md`: today's README; its GitHub links to
  `blob/main/kln90b/…` stay until `kln89` reaches `main` (say so in a comment in the root `CLAUDE.md`'s merge notes).
- [ ] **Step 5: Skills.** `simdbg.mjs` reads `kln90b/test/harness/render/screen.ts`; run `node simdbg.mjs` with a
  command that parses that file without the sim if one exists, otherwise check the path with `node -e` and state
  that the sim was not available. Update the paths in both `SKILL.md` files.
- [ ] **Step 6: Link check.** Every relative Markdown link in the changed and moved files resolves to an existing
  file (a throwaway script, not committed).
- [ ] **Step 7: Commit** "Move the documentation to its projects and write the monorepo rules".

### Task 6: Verification and hand-over

- [ ] **Step 1: From committed state** (clean tree): `npm ci`, `npm run typecheck`, `npm test`, `npm run build` at the
  root; then each of the three projects alone. Record the counts against the baseline.
- [ ] **Step 2: Review** by a fresh reviewer (Opus) over `kln89..kln89-monorepo`, with the spec and this plan; the
  reviewer runs its own mutation checks on the new tests.
- [ ] **Step 3: Fix the findings**, each in its own commit.
- [ ] **Step 4: Hand over for the sim test.** Tell the maintainer: set `communityDir`, run `npm run build -w kln89`,
  remove `falcon71-kln90b` from the Community folder, load an aircraft with the KLN 90B; expected screen and console
  lines.
- [ ] **Step 5: After the maintainer's approval only:** merge `kln89-monorepo` into `kln89` locally and delete the
  branch with `git branch -d`.
