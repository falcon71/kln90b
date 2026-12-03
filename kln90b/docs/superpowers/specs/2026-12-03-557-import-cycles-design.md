# Remove the import cycles of the UI (#557)

Short design, approved approach A (2026-12-03).

## Intent

The build of the KLN 90B prints a "Circular dependencies" warning: the issue lists the cycles, all closed by four edges where a
lower layer imports a page. They are harmless today, but a class inside a cycle cannot move to `klncore` without its
cycle partners, so the waypoint editor would drag the confirm page, `PageTreeController` and most pages with it. The
fix breaks the four edges before the first UI class moves.

- **Goal:** the build of the KLN 90B prints no "Circular dependencies" warning; the note about it leaves
  `kln90b/CLAUDE.md`.
- **Non-goal:** making any control ready for the core. The controls keep their `MainPage` type casts; replacing them
  with an interface is the work of the move itself.
- **Anti-goal:** any change the pilot can see. Knobs, pages, the confirmation and the APT 7/8 jumps behave exactly as
  before.

## Approaches

- **A. `MainPage` builds the pages for the controls (picked).** The controls call methods of `MainPage`, as
  `Set10Page` already does with `openFailurePages()` (#458). The controls refer to `MainPage` only as a type, which
  TypeScript removes, so no runtime import remains. Smallest change, and the controls already reach `MainPage` this
  way everywhere.
- **B. Callbacks in `PageProps`,** wired up by `KLN90BCore`. Keeps these calls free of `MainPage`, but puts page
  factories into the services bag, and the controls still cast to `MainPage` elsewhere, so it buys nothing for the
  core yet.

## Design

1. **The trees leave `PageTreeController.ts`.** The module keeps the class, `CustomPageTreeController` and
   `isCustomPageTreeController`, and imports no page. `LEFT_PAGE_TREE`, `RIGHT_PAGE_TREE` and the filter of the
   installation (no OTH 9/10 without airdata, no OTH 5–8 without a fuel computer, no APT 8 without the approach arm
   switch) move to a module of their own, which `MainPage` and the tests import. Every controller still gets its own
   filtered copy (#90).
2. **A waypoint page tree for ACT and the confirmation.** `ActPagePage` and `WaypointConfirmPage` use their controller
   only for `moveSubpage` and `setPage`: the inner knob within the waypoint's own group. They get a tree of only those
   groups (APT 1–8, VOR, NDB, INT, SUP), defined in its own module and reused by `RIGHT_PAGE_TREE`, with the same
   APT 8 filter. It does not contain `ActPagePage`, so the `ActPage ↔ PageTreeController` cycle ends. The inner knob
   walks the same pages as before, wrapping the same way.
3. **`MainPage` opens the confirmation.** `WaypointConfirmPage.showWaypointconfirmation` becomes a `MainPage` method;
   `WaypointEditor` and `WaypointDeleteListItem` call it. `WaypointEditor`'s `instanceof WaypointConfirmPage` becomes a
   `MainPage` query, so the editor no longer imports the page.
4. **`MainPage` opens APT 7 and APT 8 for the flight plan.** `FlightplanList.changeProcedure` calls a `MainPage`
   method that builds `Apt7Page` (SID on page 0, STAR on page 1) or `Apt8Page`, as today.
5. **Docs.** The warning note leaves `kln90b/CLAUDE.md`; its line on where the trees are defined, `docs/architecture.md`
   and comments that name `PageTreeController` as the home of the trees follow the move.

## Builder's calls (the maintainer may overrule)

- **The build fails on a new cycle.** The KLN 90B's rollup config turns the `CIRCULAR_DEPENDENCY` warning into an
  error, so CI holds the result instead of the note "just don't add new cycles". Only warnings of that code; the Sass
  warning stays a warning.
- One commit, `fixes #557`: one issue, one commit (root `CLAUDE.md`).
- No new behavior test, since nothing changes for the pilot. The existing render and flight tests of the ACT inner
  knob, the waypoint confirmation, the delete question and the FPL procedure jumps are the safety net; the plan checks
  that they exist and adds one where a path has none.
- Module and method names are left to the plan.
