# The display's backdrop: a halo from the lit dots, and unlit cells

A short design, decided with the maintainer on 2026-12-07 over a prototype and three look tests in the sim.

## Why

The sim takes every pixel an instrument draws as emitted light. The KLN 89's display drew a static backdrop, a dark
red with a haze and faint dot columns, tuned against the reference photo (`89 pics/kln89b_dbid.jpg`). At night that
backdrop glowed with the unit switched off, and a page with a few lit dots was as bright behind them as a full one.

## What the photo shows

Measured on the reference photo, in linear light, as a part of the level at which the camera clips:

- **The background light comes from the lit dots.** Its red level is about 0.66 right beside lit dots, 0.34 at five
  dot pitches, 0.13 at ten and 0.03 to 0.05 at fifteen to twenty, which is the level of the bezel beside the window.
  A fit of the background as blurred copies of the lit dots plus a constant leaves a constant of that same level.
- **The photo exaggerates.** The yellow cores are a clipped red channel, and the red veil reaches the bezel above and
  below the window, where the display's light can hardly land: that part is the camera's glare.
- **The uniform dark red of the daylight photos is reflected room light** through the display's filter: it is even
  across the window, far from lit dots too. An aircraft's material gives a reflection; an instrument's pixels cannot.
- **The unlit backdrop of the photo is mostly columns**: a ripple of about 2.6 % at the column pitch against 0.5 % at
  the row pitch, measured in small windows of unlit backdrop. The lit dots of the same photo are round and apart in
  both directions, so the camera resolves rows.

## Goals

- Nothing is drawn where nothing is lit: the unit is dark when it is off, and a page with few lit dots is dark away
  from them.
- A page full of lit dots keeps about the backdrop brightness it had.
- The backdrop follows what is lit at every moment, a flashing field included, with no script.

Not a goal: the dark red window of a real unit by day. It is reflected light and belongs to the aircraft's material.

It would be a failure if a change of the display cost a frame the pilot feels on a slow machine, or if the dots of a
glyph ran together.

## Approaches

1. **Hide the static backdrop while the unit is off.** One line, but a page with few lit dots stays as bright as a
   full one, which is what the photo does not show.
2. **A halo drawn by script on a small canvas under the dots,** one soft blob per lit cell from the number of its lit
   dots. About 0.09 ms of script per update in the sim, and no cost for the renderer. It needs a table of dot counts
   from the font build, a read of the screen in every display tick, and a way of its own for the NAV 4 map. In the
   sim the canvas was drawn at its own pixel size, not at its CSS size.
3. **A halo by CSS: one more wide `drop-shadow` in the filter of the lit layer.** No script; everything lit casts it,
   whatever draws it. A redraw of the layer costs more (below).
4. **A black backdrop and no halo,** as the KLN 90B has.

The maintainer chose 3: it looked right in the sim, and it needs no code. 4 stays the fallback if the cost ever
shows on a machine that can be measured.

## The design

- **The backdrop is black.** `$unlit`, `$unlit-column` and `$haze` go, and `.screen` has no background.
- **The halo is a fourth shadow** after the three of the glow: `drop-shadow(0 0 60px rgba(255, 30, 0, 0.85))`. Two
  shadows of 50 and 120 pixels looked the same in the sim as one of 80 pixels and cost twice as much; the maintainer
  preferred 60 pixels over 80 and 40.
- **The lit layer has the panel's size.** The filter is on `.glow`, which now lies around `.screen` instead of
  inside it, so the halo runs past the dot matrix into the panel's margin and ends at the panel's edge. The pages
  are rendered into `.screen`. `.screen` has no clip either, as in the test builds the maintainer chose from. The
  review found that in Chromium a clip of `.screen` would not cut the halo; whether it may come back, to hold
  stray content inside the matrix, is a look in the sim.
- **The unlit cells are a dark pattern over the dot matrix,** an element `.cells` after `.glow` and so above it: a
  radial gradient per dot of the lattice, clear where the font's dot is (an ellipse of 0.8 of the pitch) and 40 %
  black in the corners between four dots. It lies over the lit dots too, where it darkens the gaps between them. It
  shows only where the halo lights it. The maintainer first chose plain columns, found them odd, and chose round
  cells over a square grid and over columns with faint row lines: a plasma panel has cells, and the round cells are
  close enough to the right part of the photo. The sim draws the gradient the same as a picture of it of 5 by 6
  pixels (the maintainer compared both).

## What it costs

Measured in the sim on the maintainer's PC (`docs/font.md` gets the numbers): an idle layer costs nothing, because
Coherent GT caches it; a redraw of the lit layer costs at most about 1.4 ms with the three shadows and at most about
2.6 ms with the fourth. The cost of a shadow grows with its width. A redraw happens when what is lit changes, a few
times a second at most.

## Left to the builder

- The names of the Sass variables and the order of the rules.
- Tests at the cheapest stage: the stylesheet test pins that no rule of the display has a backdrop, the filter, the
  box and the tile of the cells; the harness finds the display inside the lit layer, which holds the DOM of every
  render test.
- `docs/font.md` ("The look"), the DOM tree of `docs/architecture.md` and the display section of `CLAUDE.md`.
- The look is judged in the sim, on a screenshot of the popped-out panel (`docs/font.md`).
