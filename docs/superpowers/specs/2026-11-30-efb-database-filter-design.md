# The EFB route import loads only fixes of the unit's database (#556) — short design

**Intent.** The EFB must not create a route the pilot could not have entered on the unit. Since #489 the database holds
no localizers, VOTs or TACAN-only stations (`isInDatabase`), and since #542 no ident search finds a coded terminal
intersection (`isCodedTerminalIntersection`: CF12, IF11). The import loads every fix by its ICAO through
`EfbRouteResolver.loadFacility`, past both filters. Sim check of 2026-11-30: an EFB route with the en-route fixes CF12
and IF11 put both into FPL 0 (ACT `1:CF12`, `2:IF11`); the sim's CF12 exists only as terminal fixes of airports.

**Spec.** 2-2 (the database's VORs, #489); 3-50 and 6-5 with the KLN 89 trainer checks of 2026-11-26 and 2026-11-28
(the coded terminal fixes are found by no ident, #542). A pilot enters every en-route fix, and the reference of a user
waypoint, as an ident, so neither kind can reach FPL 0 outside a procedure.

**Goals.** A fix that `loadFacility` loads is refused when it is a VOR facility outside the database or a coded terminal
intersection, and the import reports it as missing (WAYPOINT xxx DELETED), as a fix the database lacks. That covers the
fix of an en-route leg, the VORs and NDBs of an airway, and the reference of a point-bearing-distance leg (that leg is
then dropped, as for a reference not in the database). The intersections of an airway, which are taken from the airway
without a load, get the same check. A refused fix is no entry of a following airway, which then flies direct to its exit
fix, as for a missing entry.

**Non-goals.** The fixes of a SID, STAR or approach go through SidStar and stay terminal points. A named terminal fix
(PEENA) is found by the unit and stays. Departure and destination airports pass both filters already.

**Anti-goals.** Filtering in `KLNFacilityLoader.getFacility`: procedures, the active waypoint and the user's own loads
need terminal fixes.

**Approaches.**
1. *One check in `EfbRouteResolver.loadFacility` plus the airway intersections (picked).* Every lookup of the import
   passes there; one place to hold.
2. *A check at each call site (leg fix, airway, reference).* Same effect, three places to keep in step. Rejected.
3. *Filter in the facility loader.* See anti-goals. Rejected.

**Tests.** Render tests in `test/render/services/KlnEfbLoader.test.ts`: an en-route leg naming a localizer, a VOT and a
coded terminal fix is reported deleted and not loaded; a named terminal fix is loaded; a localizer on an airway is
reported deleted; a coded terminal intersection on an airway is reported deleted; a point-bearing-distance leg whose
reference is a coded terminal fix is dropped.
