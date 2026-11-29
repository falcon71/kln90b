# ACT pages show the waypoint read-only (#546) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On every ACT page no waypoint data field takes the cursor; the APT 5 remarks and the ACT 7/ACT 8 lists stay usable, and the waypoint's own pages are unchanged.

**Architecture:** `WaypointPage` gets `protected isActPage(): boolean` (`activeIdx !== -1`, which also holds for a Direct To outside FPL 0). Each page that makes a data field editable for a user waypoint ANDs that with `!isActPage()`; the two shared coordinate views get the same information from their page.

**Tech Stack:** TypeScript, MSFS Avionics Framework, Vitest render stage (happy-dom).

**Spec:** `docs/superpowers/specs/2026-11-29-act-read-only-design.md`

## Global Constraints

- One commit, `fixes #546 …`, holding the code, the tests, the trainer record block, this plan and the spec.
- Comments cite 4-10 and the KLN 89 trainer check of 2026-11-29 (#546). Never copy manual text.
- `IN ACT LIST` (`VorPage.setMagvar`) stays as it is.
- The ident fields are already read-only on ACT; leave them.

## Review Focus

- A Direct To to a user waypoint outside FPL 0 (ACT `activeIdx` 0, no number): locked too. Test in Task 1.
- The own page of an active user waypoint stays editable (the 89 moved an active USR on its own page): a lock keyed on "is active" instead of "is on ACT" would break it. Test in Task 1.
- The APT 5 remarks on ACT stay editable. Test in Task 1.
- The waypoint confirmation page (D-> approval, `WaypointConfirmPage`) deletes `idx`, so it is not ACT; existing tests hold it.
- The existing test `shows the DME arc entry as a terminal waypoint with no position field under the cursor…` stays green unchanged.

---

### Task 1: Lock every waypoint data field on ACT

**Files:**
- Modify: `kln90b/pages/right/WaypointPage.tsx` (add `isActPage`)
- Modify: `kln90b/pages/right/IntPage.tsx`, `SupPage.tsx` (REF, RAD, DIS, lat, lon in `redraw`, stored-facility branch)
- Modify: `kln90b/pages/right/VorPage.tsx` (freq, magvar), `NdbPage.tsx` (freq)
- Modify: `kln90b/controls/CoordOrNearestView.tsx` (lat/lon; used by VOR and NDB), `kln90b/controls/AirportCoordOrNearestView.tsx` (lat/lon; used by APT 1)
- Modify: `kln90b/pages/right/Apt2Page.tsx` (elevation), `kln90b/pages/right/Apt3UserPage.tsx` (length, surface)
- Modify: `docs/kln89-trainer-record.md` (append the 2026-11-29 block)
- Test: `test/render/pages/right/ActPage.test.ts`

**Interfaces:**
- Produces: `protected isActPage(): boolean` on `WaypointPage`. How the coordinate views and `Apt3UserPage` learn it (constructor flag or a `() => boolean`) is the implementer's call; keep it one mechanism for both views.

- [ ] **Step 1: Write the tests**

In `ActPage.test.ts`, turn the pin `it.fails('takes no cursor on REF of an intersection on the ACT page (the KLN 89 trainer, 2026-11-28, #546)'` into `it(`, and update its comment (the fix, the 2026-11-29 check; drop "Here IntPage.redraw leaves REF editable").

Add a describe `ACT pages show the waypoint read-only (4-10, the KLN 89 trainer, 2026-11-29, #546)` with a helper:

```ts
/** CRSR on the right; with no field to take it the status line keeps the page name (as in the #492 test) */
async function expectNoCursor(unit: HeadlessUnit, pageName: string): Promise<void> {
    await unit.panel.cursor('R');
    expect(Screen.read().status().right).toBe(pageName);
}
```

Tests, each booting with `bootOnAct([kaaa, <wpt>], [kaaa], {storage: {...savedFlightplan(0, [kaaa, <wpt>]), ...savedUserWaypoints([...])}})` as the existing `shows S for a supplemental waypoint` does (the user waypoint is waypoint 2 and active), first asserting the ACT row as a precondition:
- `takes no cursor on ACT of a supplemental waypoint` — `{kind: 'sup', ident: 'SUPA', lat: 47.5, lon: 10.0}` → `expectNoCursor(unit, 'ACT')`.
- `takes no cursor on ACT of a user intersection` — `{kind: 'int', …}`, stub `ICAO.value('W', 'XX', '', ident)`.
- `takes no cursor on ACT of a user VOR` — `{kind: 'vor', ident: 'QQV', lat: 47.5, lon: 10.0, freqMHz: 113.9, magvar: 12}`, stub type `'V'`.
- `takes no cursor on ACT of a user NDB` — `{kind: 'ndb', ident: 'QQN', lat: 47.5, lon: 10.0, freqKHz: 328.0}`, stub type `'N'`.
- `takes no cursor on ACT 1, ACT 2 and ACT 3 of a user airport` — `{kind: 'apt', ident: 'UAPT', lat: 47.5, lon: 10.0, elevationFt: 1250, runwayLengthFt: 3000, surface: 'H'}`, stub type `'A'`; `expectNoCursor` on `ACT 1`, then inner knob +1 (knob pushed in, as in the scan test) → `ACT 2`, +1 → `ACT 3`. Turn the cursor off isn't needed: it never came on.
- `takes no cursor on ACT of a supplemental waypoint reached by a Direct To outside FPL 0` — plan `[kaaa, abc]`, SUPA stored but not in the plan; D-> SUPA (see `shows no number for a Direct To waypoint outside the flight plan` for how), then ACT → precondition row has no number → `expectNoCursor`.
- `takes the cursor on the remarks of ACT 5` — plan `[kaaa, kbbb]` from `dtWorld()` booted so KBBB is active, inner +4 to `ACT 5`; CRSR → status right `'CRSR'` and `unit.panel.focused('R').row` is the first remark row (check the row index against `Apt5Page.render`).
- `keeps the fields of an active supplemental waypoint editable on its own SUP page` — the SUPA setup above (active), `selectPage('R', 'SUP')`, CRSR, walk the outer knob and assert the visited rows include the latitude row (check its index in `SupPage.render`).

- [ ] **Step 2: Run, expect the new lock tests to fail**

Run: `npx vitest run --project render test/render/pages/right/ActPage.test.ts -t "#546"`
Expected: the REF test and every `takes no cursor` test fail (status right shows `CRSR`); the remarks and own-page tests pass. Each lock test must fail before the fix; one that passes tests nothing and needs another setup.

- [ ] **Step 3: Implement**

Add `isActPage()` with a doc comment (4-10, 2026-11-29 check). In each listed page, where a data field gets `isReadonly = !isUserWpt` (or `= false` for REF on a stored facility), make it read-only on ACT as well. Leave the creation branches (`facility === null`) alone. Do not touch `Apt5Page`, `Apt7Page`, `Apt8Page`.

- [ ] **Step 4: Run the file, the type check, everything**

Run: `npx vitest run --project render test/render/pages/right/ActPage.test.ts` → all pass, the DME arc test included.
Run: `npx tsc --noEmit` → clean. Run: `npm test` → all pass.

- [ ] **Step 5: Trainer record**

Append to `docs/kln89-trainer-record.md` the block from section 6 of the agent report (`act-cursor-report.md` in the session scratchpad), as the last 2026-11-29 entry; keep its wording, which already follows the file's style.

- [ ] **Step 6: Commit**

```bash
git add kln90b test/render/pages/right/ActPage.test.ts docs/kln89-trainer-record.md docs/superpowers/specs/2026-11-29-act-read-only-design.md docs/superpowers/plans/2026-11-29-act-read-only.md
git commit -m "fixes #546 the ACT pages show every waypoint read-only, as the KLN 89 does (checked in the trainer, 2026-11-29); the remarks and the ACT 7/8 procedure lists stay usable"
```
