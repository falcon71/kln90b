# What a covering page leaves of the page beneath (#668, #715, #718, #719, #720)

Approved by the maintainer on 2026-12-31, with #720 added to the session. Branch `covered-pages-715-718-668`. Evidence: the block "2026-12-31,
what a covered page looks like once it shows again" of [the trainer record](../../kln89-trainer-record.md) and
[its report](../../kln89-trainer-data/2026-12-31/report-overlay-pages.md).

## 1. Intent

A pilot reads a message, or looks at a nearest list, and goes on where they were. The unit leaves the page beneath as the real unit does, with
the places where the real unit does not leave it alone. In the KLN 89 our rules were calls made before there was a reading.

**Goals:** the KLN 89 follows the trainer for all four covering keys (MSG, NRST, D->, ALT); the KLN 90B is pinned where it is right, and #720 fixed.

**Non-goals:** #697, #673, #693, #696. A change of the KLN 90B under MSG, ALT or D->. A rebuild of either `MainPage`.

**Anti-goals:** a list of page classes in `MainPage`; a changed Direct To page, approval (#694) or flight plan page (#665).

## 2. The rules of the KLN 89

"Covered" is the moment a key puts a page over the one shown. The page is put in order at that moment, not when it shows again, because a key
on the message page already acts on the restored page and D-> already offers the restored waypoint (seen).

| Page beneath | MSG | D-> | NRST | ALT | Issue |
|---|---|---|---|---|---|
| Any page: the cursor | stays on its field | same | same | same | #668 |
| Any page: an open entry or `Del XXX ?` | closed, old value, cursor on the field | same | same | same | #668 |
| `Delete FPL?` | closed, cursor off (as now) | same | same | same | |
| APT, VOR, NDB, INT: ident without a match | last waypoint matched, with its nearest state; page, cursor and its cell stay | same | same | same | #715 |
| USR, no user waypoint stored: new ident on the choices | ident `0`, choices and cursor stay | same | same | same | #715 |
| USR, no user waypoint stored: a form | stays, with what was entered | same | same | same | #715 |
| USR, a user waypoint stored: choices or a form | stay | creation ends, last user waypoint matched | same as D-> | same as D-> | #715 |
| NRST menu | stays, cursor on its choice | stays | closes (as now) | dropped (as now) | #718 |
| SUA, FSS, CTR | stay, screen, rank and cursor | stay | the menu in its place (as now) | dropped (as now) | #718 |
| Save page of NAV 2 | stays; a typed ident is kept, closed; the question stays live | same | dropped, NAV 2 | dropped, NAV 2 | #718 |
| Creation started from an ident field | the entry ends; the page becomes the USR type's own, to which the USR rows apply | same | same | same | #718 |
| ACT | stays | ACT 1 of the active waypoint, cursor off, once it shows again; D-> still offers the waypoint shown | same | same | #719 |
| Direct To page | dropped (as now) | its own key | dropped (as now) | dropped (as now) | |
| ALT 1, ALT 2 | stay (as now) | stay (as now) | dropped (as now) | the next in the cycle | |

- Under the Direct To page: NRST and ALT drop it and every page beneath it that NRST drops; NRST opens one new menu, ALT starts at ALT 1 (the trainer, 2026-12-31, after the
  final review).
- Back from the choices of USR with NRST, D-> or ALT, the cursor stands on the first ident cell; from a form it stays on the same field.
- A procedure's steps, `CHANGE APPR?`, `DELETE APPR?`, NAV 4's open menu and the make-room question stay live (the last by analogy, not raised in the trainer).
- OBS covers nothing, so it restores nothing. It closes an open entry as before.
- A user waypoint counts as stored as on the empty USR page: a temporary waypoint of an EFB route does not count.

**Not followed,** taken for trainer defects, for `kln89/docs/decisions.md`: with no user waypoint stored a cover erases a latitude already entered in the form while an
entered Ref stays; the Direct To page with its cursor off ignores NRST, ALT, D-> and CLR.

## 3. The KLN 90B

- **Under a cover nothing changes** (the maintainer, 2026-12-31; the third-party trainer the same day): the ident without a match, the creation page and the cursor stay
  under MSG, ALT and D->, on APT, VOR, NDB, INT and SUP. The ALT page stays under MSG. These get pins with #715 and #718.
- **Left as it is:** MSG ends the approval of a waypoint (#694, the maintainer's ruling), which the third-party trainer keeps; a half typed entry stays open under MSG and
  ALT, as in that trainer.
- **Leaving the page (#720):** an ident without a match gives way to the last waypoint matched, with its place in the nearest list, when the page is left by a knob or by
  another page of the tree taking its place. A type without a last match comes back on its empty ident.
  This follows the KLN 89 trainer on every page. The third-party KLN 90B trainer agrees on VOR and NDB, keeps the typed ident on SUP, and is defective on APT. The maintainer
  ruled for the KLN 89 trainer, SUP included (2026-12-31): it is based on the real unit, and the other one has proven unreliable before.

## 4. Approaches

1. **`MainPage` tells the page that it is covered, and by which kind of key** (picked): the page keeps its own rule, `MainPage` has one path for the four keys.
2. More yes/no methods on the page and a restore when it shows again: the restore comes too late for the keys on the message page.
3. Close the page and build a new one, as leaving does: loses the cursor's cell and the creation form.

For #720 the page gives the match back when it is left, before the next page is built. Doing it in `destroy()`, as the KLN 89, is too late here: the type's next page is
built from the memory before that.

## 5. Parts

- `FourLinePage.covered(by: CoverKind)`, `CoverKind = 'message' | 'page'` (MSG, or NRST, D-> and ALT). The default does nothing.
- `MainPage.coverPage(page, by)`: tells the page, then closes an open entry of the page then shown. All four keys use it. `keepsCursorWhenCovered` goes.
- `closesForMessagePage` answers false by default; only the Direct To page says yes.
- `UserWaypointCreationPage.endEntry`, as the approval's.
- The KLN 90B: `WaypointPageState.showLastMatch()` and `SixLineHalfPage.left()`.

The builder decides: names inside the classes, how a page over a state is handed on, the split of the tests.
