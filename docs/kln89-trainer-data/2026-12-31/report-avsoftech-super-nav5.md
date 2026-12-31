# AVsoftech KLN 90B trainer v1.3: status line on Super NAV 5 (2026-12-31)

Third-party trainer, unreliable. Aircraft stopped the whole time. Pictures: D:\from7\x-plane\KLN90\89 trainer pics\2026-12-31\avsoftech-super-nav5\

Columns are 0-based, 23 per screen, 15 px each. Times come from bursts of screenshots 200-500 ms apart.

## Short answer
It is a special case of `D-> CRS nnn`, not a general rule. The trainer draws that one message on Super NAV 5 and draws neither of the two others that could be brought there (`NO APPROACH`, `INVALID ADD`).

## 1. Special case or general?
| Message | On an ordinary page | On Super NAV 5 | Runs |
|---|---|---|---|
| `D-> CRS nnn` | drawn, 5 s | drawn, 5 s | every D-> ENT in OBS mode, more than 10 |
| `NO APPROACH`, GPS APR pressed on Super NAV 5 (ENR to ARM, no approach) | drawn at once, 5 s | not drawn, watched for 2.6, 5.7 and 8.1 s | 3 |
| `NO APPROACH`, posted on NAV 1, then Super NAV 5 after 3.1 s | drawn | gone at once, not drawn in the remaining 2 s, not back on NAV 1 afterwards | 1 |
| `INVALID ADD`, inner knob on an approach waypoint in FPL 0, then Super NAV 5 after 3 s | drawn, also goes on from FPL 0 to NAV 1 | gone at once, not drawn in the remaining 2 s | 2 |
| `D-> CRS`, posted on Super NAV 5, then NAV 1 | goes on, ends 5 s after ENT | | 1 |
| `D-> CRS`, Super NAV 5, NAV 1, back to Super NAV 5 | goes on | drawn again on return, ends about 5 s after ENT | 2 |

- The last row shows that the course is drawn from the message state, not only at the moment of the ENT. `INVALID ADD` under the same conditions is not drawn.
- `NO APPROACH` is also an entry on the trainer's message page, and the MSG prompt works on Super NAV 5. So its missing status text alone would be weak evidence. `INVALID ADD` was seen only in the status line (the message page was not opened right after it).
- `NO APPROACH` posted on Super NAV 5 is kept back: it appears on the next ordinary page, once more than a minute later on the DIRECT TO page (3 runs, one of them on the message page). It looks more like a side effect than a design.
- OBS/LEG with no active waypoint posts nothing in this trainer, neither on Super NAV 5 (3 presses) nor on NAV 1 (1 press). It does not model `NO ACTV WPT`, so nothing follows from it.
- D-> in LEG mode posts no course message (1 run).
- `NO INTRCEPT` was not reached: KOWA VOR 12 with ALMAY was loaded, but CLR on ALMAY in the scan window only toggles declutter, and on FPL 0 gives `INVALID DEL`, never `MOVE?`.
- Not tested: any status message other than `NO APPROACH` that is posted while Super NAV 5 is already showing.

Confidence: high for what the trainer shows. It looks deliberate for `D-> CRS`, which has its own position there. Whether the others are left out on purpose or forgotten cannot be told from the trainer, so it is weak evidence about the real unit.

## 2. How it is drawn
- Super NAV 5: x 527-691, y 538-557: columns 12 to 22, the last 11 columns, right-aligned.
- Ordinary page: x 437-601, y 544-563: columns 6 to 16. Same 11 columns wide, same text, 6 px lower.
- Text: one blank, `D->` (2 cells), blank, `CRS`, blank, three digits. No degree sign. It fills the 11 columns exactly, and `NO APPROACH`, `INVALID ADD` and `INVALID DEL` are 11 characters too. So a fixed width cannot be told from a width that follows the text.
- Inverse, steady, does not flash (the MSG prompt beside it does).
- Row: the row of the map scale, below the MSG prompt row. Scale and MSG prompt stay visible.
- It covers the map under it completely. A waypoint symbol at the lower right shows only the tip that reaches below the box.
- Duration from ENT: 4.8-5.0 and 5.0-5.3 s on Super NAV 5, 4.8-5.2 s on NAV 1. `NO APPROACH` on CAL 1: 5.0-5.5 s. In one run the course lasted only 2.1-2.8 s: `NO APPROACH` had been showing on the DIRECT TO page just before, and the new text seems to run on the old timer. The same with `INVALID ADD` right after `INVALID DEL`.
- The first picture after ENT shows another course (067, then 188 within 250 ms); the same on NAV 1. A trainer artifact.

## 3. Sharing the place
- Scan window: columns 16 to 21, same row, inverse. The message covers it completely. When the message ends, the scan window is back with its waypoint (2 runs, one with an empty window).
- Right menu: top right, does not touch the bottom row. Menu and message show together, the menu's cursor stays (1 run).
- Left cursor on the scale: inverse box in columns 7 to 10, stays beside the message with one free column (3 runs).
- Nothing else of the status line was ever seen on Super NAV 5: no page names, no `CRSR`, no `ENT`. The mode is in the left block.

## 4. Right inner knob on the message page
- Pulling out and pushing in both leave the message page open. Over CAL 1/VOR: pull and push 1 run each, over APT 8 the same; pull again over INT and NDB. Over Super NAV 5: pull 3 runs, push 1.
- D-> then, over an ordinary page with INT FARM or NDB BAJ on the right, active waypoint ALS: offers ALS, the active one (1 run each). Without a pull it is the same (INT FARM and SUP). Without the message page, D-> on NDB BAJ offers BAJ.
- Over Super NAV 5 with the knob already out and D314M scanned: MSG, D-> offers D314M (1 run).
- Over Super NAV 5 with the knob pulled out on the message page: D-> offers BAJ (2 runs). BAJ was the active waypoint and is also where the scan window would start, so this does not separate the two.
- A pull on the message page has no effect later: back on Super NAV 5 the knob is drawn out but there is no scan window (1 run after MSG, 2 after D-> ENT). A push does have an effect: the scan window is gone afterwards (1 run). It looks like a trainer defect.

## 5. What Super NAV 5 keeps
| | MSG, MSG | ALT, ALT | D->, ENT | D->, CLR, CLR |
|---|---|---|---|---|
| (a) left cursor on the scale | kept (2) | kept (2) | kept (4) | see below |
| (b) declutter | kept (1) | kept (1) | kept (2) | not read |
| (c) right menu and its field | kept (1) | kept (1) | kept (1) | see below |

- D->, CLR, CLR does not return to Super NAV 5: the trainer goes to CAL 1 with its cursor on (4 runs). A defect. After turning back to NAV by hand, the scale cursor (1 run) and the menu on its field (1 run) were still there.
- With an empty DIRECT TO field one CLR does return to Super NAV 5, with the scale cursor kept (1 run).
- Declutter also survived changes of the page. Opening the right menu ended it.

## Not found out
- Whether messages other than `D-> CRS` are left out on purpose.
- `NO ACTV WPT`, `MOVE ?`, `NO INTRCEPT`: not reached in this trainer.
- Declutter after D->, CLR, CLR.

## State left
- VM and trainer running, aircraft stopped, OBS mode, Super NAV 5 showing, overlay open, declutter on, right knob in.
- **Changed: FPL 0 was KABR FARM KORD with FARM active. It is now ALS, BAJ, approach V12-KOWA (via ALMAY), KOWA, with D-> BAJ active. It was not restored.** The APT page is on KOWA.
- The message `OBS WPT > 200NM` stays pending.

## Driving notes
- Window at (113,87), 1024x768. MSG 354,606; ALT 437; D-> 519; CLR 601; ENT 684. CRSR left 224,495, right 804,495. Left knob: inner 208/242, outer 184/265, y 583. Right knob: inner 791/825, outer 769/848, pull/push 808,578 (807,574 turns the inner ring instead). GPS APR 158,214; OBS/LEG 158,264.
- 4 px steps need `Start-Sleep 20`; with 15 the pointer moves 1.66 times too far.
- Knob pulled = yellow ring. Red letters only mean that the pointer is on it.
- After D->, CLR, CLR the left page can stop reacting to the left knob. ALT, ALT, then CRSR twice freed it.
- An unknown ident on the DIRECT TO page opens the create page; CLR does not leave it. Left CRSR off, then the left outer knob does.
- About one click in ten to fifteen is lost.
- Scripts av.ps1 (keys and timed screenshots in one call, tiled) and box.py are in the session's scratchpad folder avsoft.

## Follow-up: NO INTRCEPT
**The trainer cannot answer it.** It posts `NO INTRCEPT` nowhere, not on FPL 0 either, because it does not model DME arcs. Nothing follows for Super NAV 5 in either direction.

- KOWA: VOR 12 offers only ALMAY, FOW, MKT and PEPPR as IAF, not D040L or D220L. VORD 30 offers D111T and GOLES. (`q6-kowa-...`)
- KOTH VOR-B does offer the arc ends D164J and D346J (10 NM arc around OTH to COOSE). Loaded twice with D164J from KRBG, radial about 092 of OTH and inside the arc: at 0 kt and at about 150 kt. Both times the first waypoint stayed `D164J-i`; no intercept such as D092J was computed.
- The leg D164J to COOSE is drawn as a straight line, not an arc (`q6-arc-drawn-as-straight-line-zoom3.png`).
- CLR on D164J, then ENT:

| Case | FPL 0 | Super NAV 5, scan window on D164J |
|---|---|---|
| 0 kt, COOSE active | `INVALID DEL`, then `INVALID ADD` | CLR toggles declutter, ENT does nothing (1) |
| 150-170 kt, COOSE active | the same | the same (1) |
| 152 kt, D-> D164J active | the same | the same (2) |

- `MOVE ?` never appeared, and the message page held only `PRESS ALT TO SET BARO` and `ADJ NAV IND CRS TO 250`.
- The track away from the arc was not tried, since `MOVE ?` never came.
- D346J and a STAR were not tried.

State left (replaces the one above): aircraft stopped about 23 NM east of D164J, Super NAV 5, ARM-LEG, D-> D164J active, right knob in, FPL 0 is KOTH VOR-B via D164J plus KOTH. SET 1 is KRBG, GS 100, HDG 027.
