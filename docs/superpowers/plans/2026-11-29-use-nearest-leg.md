# USE? Nearest Leg (#538) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** After `USE?`/`USE? INVRT?` in Leg mode without a Direct To, the leg of the new FPL 0 nearest the aircraft becomes active, however the numbered plan was made.

**Architecture:** `ModeController.onFpl0Replaced` gains an `else` branch that calls `activeWaypoint.activateFpl0()` when not in OBS mode and not on a Direct To. Its three callers (`FplPage.useFpl`, `FplPage.useInvertedFpl`, `KlnEfbLoader`) are unchanged.

**Tech Stack:** TypeScript, Vitest (render stage).

**Spec:** `docs/superpowers/specs/2026-11-29-use-nearest-leg-design.md`

## Global Constraints

- One commit, message `fixes #538 …`, with test and docs in it.
- Cite the KLN 89 trainer check of 2026-11-29 and Pilot's Guide 4-3/4-4 in comments; no manual text.
- OBS mode behavior unchanged (#503 tests stay green).

## Review Focus

- `USE? INVRT?` of a copied plan: not discriminating as a test, because the inverted legs never match the old from/to pair and the edit check already falls back to the nearest leg. Covered by the existing #503 inverted test for the wiring; no new test.
- FPL 0 replaced by a plan of fewer than two waypoints: `activateFpl0` flags (no active leg), as the edit check's fallback already did. No new test.
- EFB sync: same result as before (new legs → nearest leg); the existing `KlnEfbLoader.test.ts` #503 tests stay green.

---

### Task 1: Nearest leg after USE? without a Direct To

**Files:**
- Modify: `kln90b/services/ModeController.ts:121-133` (`onFpl0Replaced` and its doc comment)
- Test: `test/render/pages/left/FplPage.test.ts:1337-1379` (describe `USE? without a Direct To (#538)`)
- Modify: `docs/kln89-trainer-record.md` (new dated block from the agent's report)

**Interfaces:** `ModeController.onFpl0Replaced(): void` (unchanged signature); uses `ActiveWaypoint.activateFpl0()`.

- [ ] **Step 1:** Turn `it.fails('activates the nearest leg after USE? of a plan copied with LOAD FPL 0? (#538)'` into `it(...)`; update the describe comment to cite the trainer check (2026-11-29, three runs: copied and hand-entered plans both took the nearest leg).
- [ ] **Step 2:** Run `npx vitest run --project render test/render/pages/left/FplPage.test.ts -t "#538"`. Expected: the copied case FAILS (`ABC` instead of `KBBB`).
- [ ] **Step 3:** In `onFpl0Replaced`: OBS → nothing; Direct To → `cancelDirectTo()`; else → `activateFpl0()`. Rewrite the comment (no more reliance on the edit check).
- [ ] **Step 4:** Rerun Step 2's command. Expected: both #538 tests PASS.
- [ ] **Step 4b:** In `test/render/services/KlnEfbLoader.test.ts` add `describe('an EFB route without a Direct To (as USE?, #538)')` with `it('activates the nearest leg of the synced route (#538)')`: FPL 0 KAAA ABC KBBB, aircraft 20 NM before ABC (ABC active), `moveAircraft` to 5 NM before KBBB at GS 0 (ABC still active), sync the same route → `activeIdent === 'KBBB'`, active index 2. Comment: the standing rule (EFB load = USE?, spec).
- [ ] **Step 5:** Add the 2026-11-29 block to `docs/kln89-trainer-record.md` (setup, runs, caveat that the stale leg was a last leg flown past, not checked: inverted and a different plan containing the TO waypoint; side observations; left behind).
- [ ] **Step 6:** `npx tsc --noEmit` clean; `npm test` all green.
- [ ] **Step 7:** Commit spec, plan, code, test, record: `fixes #538 USE? in Leg mode always activates the nearest leg of the new FPL 0, also for a plan copied from FPL 0 (checked in the KLN 89 trainer)`.
