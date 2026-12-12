# Session 22: configurable names, release preparation and the documents

Dated 2026-12-12. Approved by the maintainer in the session's brainstorm.

## Intent

The KLN 89 gets ready for its first version. An aircraft developer was found, but the aircraft will take time, so
**the first version of the KLN 89 keeps the KLN 90B's identity** (package paths, file names, custom element, H events,
LVar names). The identity change of the roadmap's block 22 is not done here; it becomes a GitHub issue. After this
session the maintainer works on open issues and then starts session 23, the final review, which ends the initial
implementation. From then on the KLN 89 is worked on through GitHub issues.

In place of the identity change the session takes issue #578 in both units: an aircraft that uses the attachment
system wants to read either KLN unit by one set of names, and an aircraft that hot swaps wants a set per unit.

## Goals

1. **#578 in the KLN 90B and the KLN 89.** Two `panel.xml` keys directly under `<Instrument>`:
   - `LVarPrefix`: every LVar of the unit is `L:<prefix><name>`. Default `KLN90B_` in both units (the KLN 89 borrows
     it; its own default comes with the identity change).
   - `FlightPlannerId`: the id of the SDK flight planner that mirrors FPL 0. Default `kln90b` and `kln89`.
   - A value is letters, digits and `_`, at least one. Anything else is rejected as every other key is: the default is
     used and the problem is listed.
   - H events are not configurable: they are part of the attachment (the issue).
2. **A sample `panel.xml` for the KLN 89** (`kln89/cfg/panel.xml`), held by a test as the KLN 90B's is, and the
   `panel.cfg` entry in the KLN 89's README.
3. **The KLN 89's README for human visitors,** in the structure of the KLN 90B's.
4. **The three `CLAUDE.md` files slimmed:** what an agent does not need for every task moves to reference files that
   are linked and loaded on demand.
5. **A GitHub issue for the identity change,** with what the roadmap left for it.

## Non-goals

- No identity change, and no test version under another name.
- No new documentation for aircraft developers or pilots: it is written in the home page project.
  `kln89/docs/aircraft-interface.md` exists and stays true to the code, nothing more.
- No split of the session into 22a and 22b (the maintainer).

## Approaches for #578

- **A. The names as an object built once from the prefix, carried by the plane settings** (chosen). `LVars.ts` of each
  unit exports `lvarNames(prefix)`; the parser builds `settings.lvars` and `settings.flightPlannerId`; every class
  reads the names from the settings or gets the object passed in. No module state, so two units booted in one test
  process, or one after the other, cannot see each other's prefix.
- **B. A module-level prefix set at boot.** The smallest diff, since the constants could stay. Rejected: mutable module
  state leaks between tests and hides which code runs before the parse.
- **C. In the core.** Rejected: the two units' LVar lists differ, and nothing in the core writes a unit LVar by name
  (the core's classes take a name or a sink from the unit already).

Consequences of A that the builder must handle:

- `Hardware` is built before `panel.xml` is parsed and wrote the scan LVar in its constructor. It now gets the names
  from the boot right after the parse (`setLVars`) and writes the knob's position then; a knob pulled earlier is kept
  and written at that moment.
- The parser seeds the runtime overrides under the prefix it has just read.
- Tests hold the default names by their literals, as before, and new tests hold that a unit with another prefix
  writes and reads nothing under the default one.

## The documents

- **`kln89/CLAUDE.md`** keeps: what the unit is in a few lines, the target and the order of its sources, how it is
  developed, the conventions, the bug rule, the borrowed identity in short, the display's rules in short, and an index
  that says which reference file to read before touching which area.
- **Moved, verbatim where possible so that nothing is lost:** the list of what is built to `docs/features.md`, the
  rulings on the target to `docs/decisions.md`, "Architecture in brief" to `docs/architecture-brief.md`, the test
  harness to `docs/testing.md`, the borrowed identity's detail to `docs/borrowed-identity.md`.
- **The root file** loses the long list of what the KLN 89 has; `kln90b/CLAUDE.md` and `klncore/CLAUDE.md` get the same
  pass, each with a reference file for what moves.
- **The roadmap:** block 22 is marked done with what it did and what it left; "Left for later" entries of session 22
  go to the identity issue (the bus topic) or stay for the final review (the bulk `addAll`).

## Left to the builder

The exact names of helper functions, the wording of the documents, and which sentences of a `CLAUDE.md` count as
needed for every task, by the question: does an agent need this to work effectively in this project on an average
task?
