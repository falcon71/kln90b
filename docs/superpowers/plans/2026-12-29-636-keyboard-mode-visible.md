# Keyboard mode only where the pilot can see it (#636): implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan
> task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The keyboard H event does nothing where the pilot cannot start keyboard mode with the mouse, and on the KLN 89 the mode ends when NAV 4 shows.

**Architecture:** Each unit asks one question before it presses CRSR: does the page show the `CRSR` field? The KLN 89 asks `MainPage`, which also uses
the answer for starting and for staying on. The KLN 90B asks the current `Page` in `KLN90BCore.toggleKeyboard`.

**Tech stack:** TypeScript, FSComponent JSX, Vitest (render stage).

**Spec:** [2026-12-29-636-keyboard-mode-visible-design.md](../specs/2026-12-29-636-keyboard-mode-visible-design.md)

## Global constraints

- **One commit for both tasks,** at the end of Task 2: `fixes #636 …`. Never push, never close the issue.
- American English; no manual text in the repository. A member that overrides one of its base class carries `override`.
- Comments keep their references (`#83`, `#636`, page numbers). No code moves to `klncore`.
- Unchanged: on a normal page the event turns the cursor on and starts the mode; pressed again it ends it; the mode stays on over the KLN 89's approval
  page; a scratchpad message covers `*KYBD*`.

## Review focus

1. The mode ends on NAV 4 but the hidden input keeps the focus, so the simulator does not get its devices back (Task 1, test 2).
2. The mode comes back by itself when the pilot leaves NAV 4 again (Task 1, test 2).
3. The event on NAV 4 with the cursor already on moves the cursor or turns it off (Task 1, test 1).
4. The event on the KLN 90B's message page over a page whose cursor is on starts the mode beneath it (Task 2, test 2).
5. A stray event during the KLN 90B's Turn-On page holds the start-up back, on either side (Task 2, test 4).

---

### Task 1: KLN 89

**Files:**
- Modify: `kln89/src/pages/MainPage.tsx` (`canStartKeyboard`, `isKeyboardAvailable`), `kln89/src/KLN89BCore.ts` (`onKeyboardClick`, `toggleKeyboard`,
  the constructor's `keyboardClick` handler)
- Modify, comments only: `kln89/src/controls/PageContainer.tsx` (the props, the class comment, `toggleKeyboard`)
- Docs: `kln89/docs/architecture.md` (UI 1 "Keyboard mode", UI 11 "On" and "Off"), `kln89/docs/architecture-brief.md` ("Keyboard mode"),
  `kln89/docs/roadmap.md` (the call "keyboard mode on NAV 4 only by `EVT_KEYBOARD`")
- Test: `kln89/test/render/pages/Nav4Page.test.ts` (replace the `describe('NAV 4: keyboard mode …')`)

**Interfaces:**
- Produces: `MainPage.showsKeyboardMode(): boolean`: no full-screen page shows, and `getPage().statusRowField() === null`.

- [ ] **Step 1: Replace the keyboard test of NAV 4 with three tests**

```ts
describe('NAV 4: no keyboard mode, its row 3 field hides *CRSR* and *KYBD* (#636)', () => {
    /** The mode is off, and the sim has its input devices back */
    function expectKeyboardOff(unit: HeadlessUnit): void {
        expect(unit.core.pageManager.isKeyboardActive()).toBe(false);
        expect(document.activeElement).not.toBe(document.querySelector('input.keyboard'));
    }

    it.each(['the H event', 'the click'])('%s does nothing, with the cursor off and on', async by => {
        const {unit} = await nav4();
        const start = () => by === 'the click' ? unit.panel.clickCell(3, 2) : unit.panel.keyboard();
        start();
        await unit.ticks();
        expectKeyboardOff(unit);
        expect(mainPage(unit).getPage().isCursorActive()).toBe(false);

        unit.panel.crsr();
        await unit.ticks();
        const focused = mainPage(unit).getPage().cursorController.getCurrentFocusedField();
        expect(focused).not.toBeNull();
        start();
        await unit.ticks();
        expectKeyboardOff(unit);
        expect(mainPage(unit).getPage().cursorController.getCurrentFocusedField()).toBe(focused);
        expect(row3(unit)).toBe('>  0kt');
        expect(unit.errors).toEqual([]);
    });

    it.each(['Delete', 'Enter'] as const)('ends when %s on the Direct To page returns to NAV 4, and stays off', async key => {
        const {unit} = await nav4();
        unit.panel.crsr();
        unit.panel.directTo();
        await unit.ticks();
        unit.panel.keyboard();
        await unit.ticks();
        expect(row3(unit)).toBe('*KYBD*'); // Precondition
        unit.panel.key(key);
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav4Page);
        expectKeyboardOff(unit);
        expect(mainPage(unit).getPage().isCursorActive()).toBe(true);

        unit.panel.directTo();
        await unit.ticks();
        expect(row3(unit)).toBe('*CRSR*');
        expectKeyboardOff(unit);
        expect(unit.errors).toEqual([]);
    });

    it('ends when ALT on the ALT 2 page returns to NAV 4', async () => {
        const {unit} = await nav4();
        unit.panel.crsr();
        unit.panel.alt();
        await unit.ticks();
        unit.panel.keyboard();
        unit.panel.alt();
        await unit.ticks();
        expect(row3(unit)).toBe('*KYBD*'); // Precondition: ALT 2
        unit.panel.alt();
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav4Page);
        expectKeyboardOff(unit);
    });
});
```

- [ ] **Step 2: Run them and see them fail**

Run in `kln89`: `npx vitest run test/render/pages/Nav4Page.test.ts -t "no keyboard mode"`
Expected: `the H event`, `Delete`, `Enter` and the ALT test fail on `isKeyboardActive()`; `the click` passes, as it is the behavior of today.

- [ ] **Step 3: Implement**
    - `MainPage.showsKeyboardMode()` as in the interface. Its comment says why: the status column shows `*CRSR*` and `*KYBD*` only there, and the mode
      takes the sim's input devices (#636).
    - `canStartKeyboard()` and `isKeyboardAvailable()` ask it in place of their own `getOverlayPage()` check.
    - `KLN89BCore.toggleKeyboard()` returns when there is no main page or `!showsKeyboardMode()`, before anything else. The `continuesEntry()` check stays.
    - Remove `onKeyboardClick()`: the `keyboardClick` handler calls `this.onInteractionEvent([EVT_KEYBOARD])`.
- [ ] **Step 4: Run the KLN 89's tests:** `npm test -w kln89`, `npm run typecheck -w kln89`. Expected: all pass. A changed expectation outside
  `Nav4Page.test.ts` is a finding to report, not to adapt.
- [ ] **Step 5: Docs and comments,** as listed under Files. `grep -rn "onKeyboardClick" kln89/src kln89/docs/architecture*.md` finds nothing. Dated
  specs, plans and the roadmap's record of session 12's files stay. No commit yet.

---

### Task 2: KLN 90B, and the commit

**Files:**
- Modify: `kln90b/src/KLN90BCore.ts` (`toggleKeyboard`), `kln90b/src/pages/PageManager.ts` (remove `closeMessagePage`)
- Modify, comments only: `kln90b/src/pages/MainPage.tsx` (`tellShownLeftPage` names the keyboard event as a cause), `kln90b/src/HEvents.ts` (the
  comment of the two events: nothing happens where no `CRSR` field shows)
- Docs: `kln90b/docs/architecture.md`, "Keyboard mode (PC keyboard input)": the H events and the rule
- Test: `kln90b/test/render/controls/PageContainer.test.ts`, `kln90b/test/render/pages/WelcomePage.test.ts`,
  `kln90b/test/render/controls/FlightplanList.test.ts`

**Interfaces:**
- Consumes: `Page.hasStatusline()`, `Page.isMessagePageShown()` (both exist).

- [ ] **Step 1: Tests in `PageContainer.test.ts`, `describe('keyboard mode H events (#83)')`.** Replace the two message page tests and the Super NAV 5
  test by these (`L_KEYBOARD`, `R_KEYBOARD` and `input()` exist there):

```ts
    /** The message page over APT 1 on the right */
    async function messagePageOverApt1(cursor: boolean) {
        const unit = await bootUnit({position: {lat: 74.5, lon: 8.0}}); // MAGNETIC VAR INVALID
        await settle(unit);
        await unit.panel.selectPage('R', 'APT 1');
        if (cursor) await unit.panel.cursor('R');
        await unit.panel.msg();
        const main = unit.props.pageManager.getCurrentPage() as MainPage;
        expect(main.isMessagePageShown()).toBe(true); // Precondition
        return {unit, main};
    }

    // Test 1 and 2: no CRSR field shows there, so the mouse cannot start the mode either (the maintainer, 2026-12-29, #636)
    it.each([
        {cursor: false, evt: L_KEYBOARD}, {cursor: false, evt: R_KEYBOARD}, {cursor: true, evt: R_KEYBOARD},
    ])('the H event $evt does nothing on the MSG page, the cursor beneath on: $cursor (#636)', async ({cursor, evt}) => {
        const {unit, main} = await messagePageOverApt1(cursor);

        await unit.panel.press(evt);

        expect(main.isMessagePageShown()).toBe(true);
        expect(unit.props.pageManager.isLeftKeyboardActive()).toBe(false);
        expect(unit.props.pageManager.isRightKeyboardActive()).toBe(false);
        expect(document.activeElement).not.toBe(input());
        await unit.panel.msg(); // closes the MSG page
        expect(main.isMessagePageShown()).toBe(false);
        expect(Screen.read().status()).toMatchObject({left: 'NAV 2', right: cursor ? 'CRSR' : 'APT 1'});
        expect(unit.errors).toEqual([]);
    });

    // Test 3: Super NAV 5 has no status line
    it.each([L_KEYBOARD, R_KEYBOARD])('the H event %s does nothing on Super NAV 5, not even turn the cursor on (#636)', async evt => {
        const unit = await bootUnit();
        await showSuperNav5(unit, {waitMs: 0});
        const main = unit.props.pageManager.getCurrentPage() as MainPage;

        await unit.panel.press(evt);

        expect([main.isLeftCursorActive(), main.isRightCursorActive()]).toEqual([false, false]);
        expect(unit.props.pageManager.isLeftKeyboardActive()).toBe(false);
        expect(unit.props.pageManager.isRightKeyboardActive()).toBe(false);
        expect(document.activeElement).not.toBe(input());
        expect(unit.errors).toEqual([]);
    });
```

  If the message list needs more than one MSG press to close, or the page id reads `APT+1`, adapt only that precondition text to what the unit shows.

- [ ] **Step 2: Test 4 in `WelcomePage.test.ts`:**

```ts
    // The cursor holds the page (5-28), so an event that turned it on would hold the start-up back (#636)
    it.each(['KLN90B_LeftKeyboard_Toggle', 'KLN90B_RightKeyboard_Toggle'])('is not held by %s (#636)', async evt => {
        const unit = await powerOnCold();
        await unit.panel.press(evt);
        expect(isTurnOnPage()).toBe(true); // Precondition

        await vi.advanceTimersByTimeAsync(19_000);

        expect(isTurnOnPage()).toBe(false);
        expect(unit.errors).toEqual([]);
    });
```

- [ ] **Step 3: `FlightplanList.test.ts`:** remove the two tests of `(#83, #674)` that close the message page with the keyboard event. Their subject is
  gone; the tests of CRSR and MSG beside them hold the rule of #674.
- [ ] **Step 4: Run and see them fail:** in `kln90b`,
  `npx vitest run test/render/controls/PageContainer.test.ts test/render/pages/WelcomePage.test.ts -t "#636"`.
  Expected: all fail but the right event on the Turn-On page, which has no right cursor today either.
- [ ] **Step 5: Implement.** `toggleKeyboard(side)` first reads the current page and returns when `!page.hasStatusline() || page.isMessagePageShown()`.
  The call of `closeMessagePage` and the method go; the rest stays. Rewrite the method's comment: the rule, #83 and #636.
- [ ] **Step 6: Comments and docs,** as listed under Files.
- [ ] **Step 7: Run everything from the root:** `npm test`, `npm run typecheck`, `npm run build`. Expected: all pass, no new warning.
- [ ] **Step 8: Commit both tasks,** by path:
  `fixes #636 Keyboard mode starts and stays on only where the pilot can see it, in both units`

After the review: add the label `KLN 90B` to #636.
