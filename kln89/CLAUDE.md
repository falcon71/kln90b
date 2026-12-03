# CLAUDE.md of kln89

Read the root [CLAUDE.md](../CLAUDE.md) first: the monorepo rules, the commands and what goes into the shared core.

## What this is

A simulation of the Bendix/King **KLN 89B with ORS 02** for Microsoft Flight Simulator 2024. It is at its very
beginning: a hello world that shows a few lines of plain text and prints the H events it receives to the console. It
exists to prove the project structure.

## The target

- **The KLN 89B, ORS 02.** Not the VFR-only KLN 89, and not ORS 01. Where the Pilot's Guide describes ORS 01 and
  ORS 02 differently, ORS 02 holds; where it describes the KLN 89 and the KLN 89B differently, the KLN 89B holds.
- The spec is the *KLN 89/89B Pilot's Guide* (006-08786-0000) and the KLN 89 trainer, whose dated checks are in
  [docs/kln89-trainer-record.md](../docs/kln89-trainer-record.md). Page numbers in comments (`3-12`) refer to this
  guide. The trainer has known limits, recorded with the checks; its VNAV is not reliable.
- The goal is faithful emulation, as for the KLN 90B. **The KLN 90B is not the spec for the KLN 89:** the units share
  much, but an assumption carried over from the KLN 90B needs its own evidence in the KLN 89 guide or the trainer.

## How it is developed

- Work forks from the branch `kln89` and merges back into it.
- Take from the KLN 90B what the KLN 89 needs, when it needs it, by the rules of the root file: move it to `klncore`
  when it is the same or nearly the same in both units, otherwise subclass, pass a strategy, or copy the class here
  and change it.
- The KLN 89 has no test harness of its own yet. The KLN 90B's harness (`kln90b/test/harness/`) moves to
  `klncore/testing/` piece by piece as the KLN 89 needs it; the sim fakes are already there.
- The screen is not researched yet (grid, font, aspect ratio). The hello world is plain text without a stylesheet.

## Temporary: borrowed from the KLN 90B

There is no aircraft with a KLN 89 yet. So that the maintainer can load and operate the unit in an aircraft built
for the KLN 90B, the unit borrows what such an aircraft refers to:

- **The package content.** The community folder is `falcon71-kln89`, but inside it the instrument has the KLN 90B's
  path and file names (`…/NavSystems/GPS/KLN90B/KLN90B.html`, `KLN90B.js`). Only one of the two packages can be in
  the Community folder at a time.
- **The H events.** `src/HEvents.ts` has one constant per control of the KLN 89B, named for the KLN 89B, and each
  holds a KLN 90B event string. The single knob pair and the CRSR button are the KLN 90B's right ones. OBS is on
  `KLN90B_LeftLargeKnob_Left` and NRST on `KLN90B_LeftLargeKnob_Right`.
- **The names in the sim** (`src/BorrowedIdentity.ts`): the custom element `kln-90b` and the template id `KLN90B`.
  Many aircraft do not load the unit's template file but bring a bridge page of their own (the KLN 90B wiki, "Hot
  Swapping and Package Detection"). It holds the template itself, loads only `KLN90B.js` and expects that script to
  register `kln-90b`.
- **Two files for that bridge page:** `Assets/gps_ephemeris.json`, an empty object, because the bridge page takes this
  file as the sign that the package is installed and shows "package not found" without it; and an empty
  `KLN90B.css`, which the bridge page links.
- The screen is stretched, because the aircraft's panel has the KLN 90B's aspect ratio.

Once there is a KLN 89 aircraft, the event strings in `HEvents.ts`, the names in `BorrowedIdentity.ts`, the folder
and file names in `resources/` and the output path in `rollup.config.mjs` change, the two bridge files go, and
nothing else should have to. So:

- **Code uses the constants of `HEvents.ts`, never an event string.**
- **Code uses the constants of `BorrowedIdentity.ts`, never the names.**
- **Everything the aircraft does not refer to is the KLN 89's own from the start:** class names, console output, and
  every id the unit will register in the sim (a flight planner id, LVars of its own).
- **Its own storage.** The KLN 89 never reads or writes a storage key, a setting or a saved flight plan of the
  KLN 90B. Every key the KLN 89 saves starts with `KLN89B.`; the KLN 90B's keys start with the aircraft's ATC model.
  A pilot can swap one unit for the other in the same aircraft model, and the KLN 90B data must survive that.

## No public contract yet

Nothing here is stable until an aircraft uses it: H events, LVars, panel.xml keys and saved data may all still
change. That ends with the first release; from then on the rules of the KLN 90B's public contract apply here too.
