# The Display's Halo and Unlit Cells Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The KLN 89's display draws nothing where nothing is lit; the lit dots cast a halo, and the unlit cells show
in it.

**Architecture:** Pure CSS. The lit layer `.glow` moves around the display `.screen` and gets the panel's size and a
fourth, wide drop shadow; `.screen` loses its backdrop and its clipping; a new element `.cells` lies over the dot
matrix with a radial gradient per dot.

**Tech Stack:** Sass, the MSFS Avionics Framework's JSX, Vitest with happy-dom.

**Spec:** `kln89/docs/superpowers/specs/2026-12-08-display-halo-design.md`

## Global Constraints

- The halo is `drop-shadow(0 0 60px rgba(255, 30, 0, 0.85))`, after the three shadows the glow has. No `blur(`.
- The cells are `radial-gradient(ellipse 2px 2.4px at center, transparent 0, transparent 85%, rgba(0, 0, 0, 0.4) 125%)`
  with `background-size: 5px 6px`, written with the dot variables of the stylesheet.
- No rule of the display has a backdrop: the panel is black, `.screen` and `.glow` have no background.
- The stylesheet names no element, only classes and the two attributes of a cell (an existing test holds it).
- Commands run in `kln89/`: `npx vitest run --project unit test/unit/Screen.test.ts`, `npm test`, `npm run typecheck`,
  `npm run build`.
- The look is judged in the sim, never in Chromium alone (`docs/font.md`).

## Review Focus

- A click on `*CRSR*` must still reach the hidden input: the new `.cells` element lies under `.keyboard` (Task 1's
  render test holds the order of the layers).
- The two error pages must still cover everything, the cells included (the same test).
- The unit off: the lit layer holds only the `NullPage`, so nothing casts a halo; with no backdrop in the stylesheet
  the panel is black (Task 1's stylesheet test, and the existing `Power.test.ts`).
- The page bar's cell reaches below the display's box; without the clipping of `.screen` nothing of it may show
  there. Its glyph has dots only in its upper rows: no test can see pixels, so this is for the sim check.
- Coherent GT draws filters and gradients its own way: the maintainer saw this exact CSS in the sim on 2026-12-07 in
  a patched build, but not this build. Ask for a pop-out screenshot after Task 1.

---

### Task 1: The stylesheet and the display's layers

**Files:**
- Modify: `kln89/KLN89B.scss`
- Modify: `kln89/src/controls/PageContainer.tsx` (`render()` and the class comment)
- Modify: `kln89/tools/font/font.mts` (export `DOT_DIAMETER`)
- Modify: `kln89/test/harness/boot.ts` (the selector of the display), `kln89/test/harness/render/screen.ts` (its comment)
- Test: `kln89/test/unit/Screen.test.ts`, `kln89/test/render/Display.test.ts` (new)

**Interfaces:**
- Produces: the DOM `div.kln89b > [div.glow > div.screen, div.cells, input.keyboard, the two error pages]`; the pages
  are rendered into `div.screen`. `DOT_DIAMETER` (0.8) exported from `tools/font/font.mts`.

- [ ] **Step 1: Write the failing tests of the stylesheet** in `test/unit/Screen.test.ts`, in `describe('the stylesheet')`

Replace the test `glows: …` and add three:

```ts
it('glows: the lit layer has three shadows around every dot and a fourth, wide one as the halo, and no blur', () => {
    expect(rule(css, '.glow').filter).toBe('drop-shadow(0 0 1px #ff4a00) drop-shadow(0 0 3px #ff2200) '
        + 'drop-shadow(0 0 12px rgba(255, 30, 0, 0.6)) drop-shadow(0 0 60px rgba(255, 30, 0, 0.85))');
    expect(css).not.toContain('blur(');
});

it('gives the lit layer the panel\'s size and clips at the panel alone, so that the halo can leave the dot matrix', () => {
    expect(rule(css, '.glow')).toMatchObject({position: 'absolute', left: '0', top: '0', width: '100%', height: '100%'});
    expect(rule(css, '.screen').overflow).toBeUndefined();
    expect(rule(css, '.kln89b').overflow).toBe('hidden');
});

it('draws nothing where no dot is lit: outside the error pages only these rules have a background, and none emits light', () => {
    expect(backgrounds(css)).toEqual([
        ['.kln89b', 'background-color', 'black'],
        ['.cells', 'background-image', 'radial-gradient(ellipse 2px 2.4px at center, transparent 0, transparent 85%, rgba(0, 0, 0, 0.4) 125%)'],
        ['.cells', 'background-size', '5px 6px'],
        ['.keyboard', 'background-color', 'transparent'],
        ['.keyboard::selection', 'background', 'transparent'],
    ]);
});

it('lays the unlit cells over the dot matrix: the display\'s box, a tile of one dot, clear where the font\'s dot is', () => {
    const screen = rule(css, '.screen');
    expect(rule(css, '.cells')).toMatchObject({position: 'absolute', left: screen.left, top: screen.top, width: screen.width, height: screen.height});
    expect(rule(css, '.cells')['background-size']).toBe(`${DOT_WIDTH_PX}px ${DOT_HEIGHT_PX}px`);
    const radius = (pitch: number) => `${Math.round(pitch * DOT_DIAMETER / 2 * 1000) / 1000}px`;
    expect(rule(css, '.cells')['background-image']).toContain(`ellipse ${radius(DOT_WIDTH_PX)} ${radius(DOT_HEIGHT_PX)} at center`);
});
```

`backgrounds(css)` is a new helper beside `rule`: every declaration whose property starts with `background`, as
`[selector, property, value]` in the order of the stylesheet, of every rule whose selector does not contain `error`.

- [ ] **Step 2: Write the failing test of the layers**, `test/render/Display.test.ts`

```ts
it('lays the display\'s layers over each other: the lit layer with the display in it, the unlit cells, the hidden input, the error pages', async () => {
    await poweredUnit();
    const root = document.querySelector('.kln89b')!;
    expect(Array.from(root.children).map(child => child.className))
        .toEqual(['glow', 'cells', 'keyboard', 'panelxmlerrorpage d-none', 'errorpage d-none']);
    expect(Array.from(root.querySelector('.glow')!.children).map(child => child.className)).toEqual(['screen']);
    expect(root.querySelector('.cells')!.childNodes).toHaveLength(0);
    // The page is rendered into the display, inside the lit layer
    expect(root.querySelectorAll('.glow > .screen [data-row]').length).toBeGreaterThan(0);
    expect(root.querySelectorAll('[data-row]').length).toBe(root.querySelectorAll('.glow > .screen [data-row]').length);
});
```

- [ ] **Step 3: Run both and see them fail** for the right reasons (the old filter, the backdrop of `.screen`, no
  `.cells`, the old nesting).

- [ ] **Step 4: Change `KLN89B.scss`**

Remove `$unlit`, `$unlit-column`, `$haze`, and the background and `overflow` of `.screen`. Add `$halo: rgba(255, 30, 0, 0.85)`,
`$halo-width: 60px`, the fourth shadow in `$glow`, `$dot-diameter: 0.8` and `$cell-gap: rgba(0, 0, 0, 0.4)`. A mixin
gives `.screen` and `.cells` the same box. Comments say why: the sim takes every pixel as emitted light; the halo's
evidence and cost are in `docs/font.md`.

- [ ] **Step 5: Change `PageContainer.render()`** to the DOM of the Interfaces block; `containerRef` moves to
  `div.screen`. Update the class comment.

- [ ] **Step 6: Export `DOT_DIAMETER`** from `tools/font/font.mts`, and change the harness' selector to
  `.kln89b > .glow > .screen` (and the comment in `render/screen.ts`).

- [ ] **Step 7: Run** `npm run typecheck` and `npm test` in `kln89/`: all green.

- [ ] **Step 8: Update the documents**: "The look" and the files table in `docs/font.md` (the evidence of the photo,
  the sim's cost numbers, the rule that the display has no backdrop), the DOM tree in `docs/architecture.md`, the
  display section of `CLAUDE.md`.

- [ ] **Step 9: `npm run build`**, compare the built stylesheet's look in Chromium with the prototype's look 13, and
  commit.

### Task 2: The sim check

- [ ] **Step 1:** Build into the Community folder (`communityDir`, `npm run build -w kln89`), ask the maintainer for a
  pop-out screenshot of a dense page, a sparse page and the unit off at night.
