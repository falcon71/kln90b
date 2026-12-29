# Keyboard mode only where the pilot can see it (#636): design

Date: 2026-12-29. Branch: `keyboard-mode-visible-636`, forked from `kln89`. Approved by the maintainer on 2026-12-29. Size: a small change; this is the
short design. Both units.

## Intent

Keyboard mode takes every input device of the simulator away, so the pilot must see that it is on. The rule (the maintainer): **the H event does not
start keyboard mode where the pilot could not start it with the mouse.** Every place without a visible `CRSR` field is such a place.

## What happens today (throwaway tests, 2026-12-29)

- **KLN 89, NAV 4:** the event starts the mode, and the page's own field covers `*KYBD*` (#636).
- **KLN 89, onto NAV 4 with the mode on:** NAV 4 with its cursor on, D->, the event (`*KYBD*` shows), then CLR or ENT: NAV 4 is back with its cursor
  and the mode on, and nothing shows it. The same through the ALT pages.
- **KLN 90B:** the mode is never on unseen. Where it is refused, the event still presses CRSR: Super NAV 5 opens its menu or gets its cursor, and the
  Turn-On page gets its cursor, which holds the start-up back until it is turned off.

## Behavior

1. Where the click cannot start the mode even with the cursor on, the event does nothing at all: no CRSR, no page closed. These places are NAV 4 and
   every full-screen page of the KLN 89, and Super NAV 5, the Turn-On page, the dark unit and the message page of the KLN 90B.
2. **The KLN 90B's message page stays open** at the event, as the KLN 89's does (the maintainer, 2026-12-29). This replaces the rule of #83, by which
   the event closed it and acted on the page beneath.
3. KLN 89: a mode that is on ends in the first display tick in which NAV 4 shows. NAV 4 keeps its cursor.
4. Unchanged: on every other page the event turns a cursor that is off on first, and pressed again it ends the mode. The mode stays on over the
   approval of a waypoint (KLN 89).

**Not a goal:** a scratchpad message of the KLN 89 covers `*KYBD*` for 5 seconds. That is acceptable, because it passes (the maintainer, 2026-12-29).

## Approaches

- **One rule in each unit for "the CRSR field shows", asked before CRSR is pressed, and in the KLN 89 also for staying on (chosen).** The click and the
  event cannot differ, and the KLN 89's click needs no check of its own any more.
- `*KYBD*` covers NAV 4's field while the mode is on (the issue's other suggestion). Rejected: the event would start the mode where the click cannot.
- A check in the event handler alone. Rejected: it misses the mode that is carried onto NAV 4.

No code moves to the core: the two units ask different pages, and each check is one condition.

## Left to the builder

The names of the methods, and the wording of the changed comments and reference files. One commit, `fixes #636`, for both units; the issue gets the
label `KLN 90B` beside `KLN 89`.
