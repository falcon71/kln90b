# AVsoftech KLN 90B trainer v1.3: place of the aircraft on the map in Leg and OBS mode (2027-01-01, #738)

Third-party trainer, unreliable. Pictures: `D:\from7\x-plane\KLN90\89 trainer pics\2027-01-01\avsoftech-obs-map\`, unscaled screens in its folder `raw`.

## Short answer
- **The aircraft stands in the same pixel row in Leg and in OBS mode**, for every orientation, on NAV 5 and on Super NAV 5. Only the orientation moves it: the middle of the map in north up, 70 % down from the top in DTK up and TK up.
- The mode does not change the scale of the drawing either.
- The distance from the aircraft to the top edge is not the map scale in this trainer, in neither mode. That contradicts the Pilot's Guide (3-35), so the trainer is weak evidence for the geometry of the real unit's map.

## Method
- Screen 1024x768, one trainer pixel = one picture pixel. Rows are screen rows.
- Map on Super NAV 5: rows 413 to 562, 150 high. Map on NAV 5: rows 413 to 532, 120 high (the bottom is where the course line is cut; the bar of the status line starts at row 537). The course line is cut at row 413 on both pages.
- The center is the middle of the symbol's bounding box: a diamond of 8x8 pixels in north up and DTK up, an aircraft of 8x9 pixels in TK up.
- Scale 40, GS 151 kt, trainer paused (the speed stays), so that the same position is compared.
- NAV 5 left: direct-to OTH, 35.9 NM. Super NAV 5: direct-to KOTH, 37.8 NM and less. OTH was not usable there: a direct-to outside FPL 0 is neither named nor drawn on Super NAV 5 (`super-nav5-off-plan-direct-to-not-shown.png`).
- A run is one picture of the state. Between the runs of a pair the OBS/LEG switch was pressed.

## 1 and 2. Row of the aircraft
| Page | Orientation | Leg: row, fraction from the top (runs) | OBS: row, fraction from the top (runs) |
|---|---|---|---|
| Super NAV 5 | north up | 487.5, 0.50 (3) | 487.5, 0.50 (2) |
| Super NAV 5 | DTK up | 517.5, 0.70 (2, and more in `sn3`) | 517.5, 0.70 (2, and more in `h2`, `h3`) |
| Super NAV 5 | TK up | 517, 0.70 (2, and more in the AUTO runs) | 517, 0.70 (3) |
| NAV 5 left | north up | 472.5, 0.50 (3) | 472.5, 0.50 (2) |
| NAV 5 left | DTK up | 497.5, 0.71 (3) | 497.5, 0.71 (2) |
| NAV 5 left | TK up | 497, 0.70 (4) | 497, 0.70 (3) |

- The column is the same in all states too (569.5 on Super NAV 5, 430.5 on NAV 5 left).
- In two of the three Leg runs of NAV 5 north up, the leg line touches the diamond. There only the third run was measured by the symbol alone; the other two look the same.
- NAV 5, OBS, north up: both pictures are from one stay in OBS mode, with the orientation turned once around between them.
- Pictures: `nav5-run1-six-states.png`, `nav5-run2-leg-obs-toggles.png`, `super-nav5-north-leg-obs-toggles.png`, `super-nav5-tk-dtk-leg-obs-toggles.png`.

## 3. Scale of the drawing
| Page, orientation | Mode | Aircraft to waypoint | Pixels per NM |
|---|---|---|---|
| Super NAV 5, TK up, 37.8 NM | Leg (2) and OBS (2) | 68.2 px in all | 1.80 |
| Super NAV 5, DTK up, 37.8 NM | Leg (2) and OBS (2) | 68.2 px in all | 1.80 |
| Super NAV 5, north up, 37.8 NM | Leg (3) and OBS (2) | 67.9 px in all | 1.80 |
| NAV 5, north up, 35.9 NM | Leg | 64.6 px | 1.80 |
| NAV 5, TK up, 35.9 NM | Leg | 64.9 px | 1.81 |

- NAV 5 in OBS mode draws the waypoint as an arrow tip without the star, so its center was not measured. Its number stands at exactly the same pixels as in Leg mode, in north up and in TK up.
- 72 pixels are therefore 40 NM on both pages, in every orientation and mode.
- From the aircraft to the top edge, with the scale at 40:

| | north up | DTK up, TK up |
|---|---|---|
| Super NAV 5 | 75 px = 42 NM | 105 px = 58 NM |
| NAV 5 | 60 px = 33 NM | 85 px = 47 NM |

## 4. What turns the map in OBS mode
- **TK up: the track**, as in Leg mode. With TK 330 the course line leans 30 degrees left at OBS 300 and 17 degrees left at OBS 313, the latter also while flying.
- **DTK up: the DTK of the leg, not the OBS course.** The right menu shows the value that is used.

| State | Value in the menu | OBS course | Course line on the map |
|---|---|---|---|
| Flying | 266 | 265 | straight up (3 pictures) |
| Flying | 266 | 313 | 47 degrees right (1) |
| Paused | 300 | 300 | straight up (3) |
| Paused | 300 | 335 | 35 degrees right (1) |
| Paused | 300 | 265 | 35 degrees left (2) |
| Paused | 300 | 313 | 13 degrees right (2) |

- 266 was the bearing to the waypoint. While paused the trainer puts 300 in its place in both modes; 300 was the course the HSI had first. That is an artifact of the pause.
- With the direct-to OTH outside the plan, DTK up used 073 in both modes, which is neither the DTK (268) nor the OBS course (300): the active leg pointed down on the map. A defect.
- NAV 5 left in OBS at 300 is not turned by the OBS course either (2).
- Pictures: `super-nav5-dtk-obs335-obs265-paused.png`, `super-nav5-dtk-obs265-obs313-running.png`, `super-nav5-tk-obs313-running.png`.

## 5. AUTO in TK up, Leg mode, KOTH the only waypoint of the plan
| Waypoint | Distance | AUTO chooses | Waypoint on the map |
|---|---|---|---|
| straight ahead (TK 267, bearing 267) | 40.4 NM | 40 (2 runs) | yes, 72 px above the aircraft |
| 18 degrees right of ahead | 40.3 to 39.5 NM | 40 (2 runs) | yes |
| straight behind (TK 087) | 40.4 NM | 60 (2 runs) | only the top two rows of the symbol, at the bottom edge |
| 18 degrees off behind | 40.4 to 42.2 NM | 60 (2 runs) | cut at the bottom edge, its name is not drawn |
| about 60 to 70 degrees left | 40.1 to 39.5 NM and 36.2 to 35.1 NM | 30 (2 runs) | yes |

- So AUTO depends on the direction of the waypoint, and takes a larger scale for one behind.
- At scale 30 the waypoint ahead would be about 97 px above the aircraft, and 104 px are there. The trainer takes 40 all the same.
- At scale 60 the waypoint behind is about 48 px below the aircraft, and 45 px are there. Its center is just off the map.
- AUTO showed 60 when flying started and did not go higher when the distance grew to 42.2 NM.
- Scale steps seen: 1, 2, 3, 5, 7, 10, 15, 20, 30, 40, 60, then AUTO below 1.
- Pictures: `auto-ahead-run1.png`, `auto-ahead-run2.png`, `auto-behind-run1.png`, `auto-behind-run2.png`, `auto-wpt-left-36nm.png`, `auto-wpt-left-40nm.png`.

## Other things on the screen
- In OBS mode Super NAV 5 shows dashes for the distance, the cross-track error and the track, and no ident, although NAV 1 shows the distance. They come back in Leg mode.
- In Leg mode no leg line is drawn on Super NAV 5 to the single waypoint of a direct-to. In OBS mode the course line is drawn.
- A direct-to from Super NAV 5 with a blank field does nothing but dash the left side.

## Uncertain
- Whether the aircraft's row is a decision of the trainer's authors or just one drawing routine for both modes. The trainer cannot tell.
- HDG up was not tried. NAV 5 on the right side was not measured.

## State left
- VM running. Trainer program open as found: GPS off, aircraft stopped, overlays closed. The window was moved from (563,303) to (111,87).
- Restored: Leg mode, scale 15, north up, VOR LH, NDB ON, APT ON, HSI course about 300, SET 1 heading 027.
- FPL 0 is KOTH, as found.
- Not restored: no direct-to is active, and both sides are on NAV 5. The unit had started with NAV 2 left and a SUP page right.

## Driving notes
- The pointer landed 27 px off after the first homing. Writing the position read from a picture into `mousepos.txt` fixed it.
- The HSI overlay also opens with the GPS panel open (click 334,377). CRS 553 and 567, HDG 721 and 737, all at y 357.
- Flying with a waypoint straight behind: SET 1 heading, ENT, CONFIRM?, toolbar STOP with Yes, direct-to, then RUN. The aircraft starts on that heading.
- STOP seems to put the HSI course back to 300 (seen once).
- OBS/LEG was pressed only while paused, because of the crashes of 2026-10-26. There was no crash.
