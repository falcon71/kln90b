# KLN 89 trainer: what a relaunch keeps on the SET pages and NAV 4 (2026-12-09, session 15)

The report of the agent that checked the KLN 89 trainer (`Kln89.exe`, `KLN 89B GPS ORS 02`) in the VM "Windows 98" for
session 15, after the CAL check of the same day (`report-session-15-cal.md`, section 11) had seen SET 9's `Alert` come
back OFF at every start. The maintainer's rule: what the trainer keeps over a relaunch is the real unit's non-volatile
memory. Every screen was read dot by dot from lossless COM screenshots with `screen.py`
(`D:/from7/x-plane/KLN90/claude-index/tools/kln89-trainer/`). The screenshots are in the maintainer's local library of
trainer screenshots, `2026-12-09/session-15-set9/`, outside the repository; this report names them by file name
(`<name>-<n>.png`). The VM was not started, stopped, reset or paused; the trainer program was closed (title-bar X) and
started (double-click on `Kln89` in `C:\kln89sim`) four times. About 60 minutes, mouse only.

## Found state

The trainer was maximized at the take-home `WARNING` page (`a00-found`): someone had launched it after the CAL agent left
it running on NAV 4. After the five start-up pages (warning, self test with `No Altitude Input` and `Pass`, Initialization
at N 0°00.00' E 0°00.00' and `1623 UTC`, `OSHKOSH DEMO` expired, FOB `0008`) it came up on NAV 1 with no active
waypoint (the CAL agent's Direct To `02OBK` was gone), no message (`a05`). The SET pages and NAV 4 as found (`b00`-`b013`,
`b021`-`b024`):

| Page | Found |
|---|---|
| SET 1 | N 0°00.00' E 0°00.00', `0kt`, heading `5°` |
| SET 2 | `09 DEC 26`, UTC (`Cord Univers/Z`), `Mag Var: >Auto` |
| SET 3 | `Update DB on ground only`, key, `Update pub DB?` (nothing to set) |
| SET 4 | turn anticipation `DISABLED` |
| SET 5 | first character `A` |
| SET 6 | `Length: 1000ft`, `Surface: ANY` |
| SET 7 | SUA alert `DISABLED` |
| SET 8 | `"` / `ft` / `nm-kt` (not touched) |
| SET 9 | `Alert: ON`, `Warn: ±200ft`, `Volume: 00` |
| SET 10 | `Bus Volt 28.0V`, `Alert Volt OFF` |
| SET 11 | `MIN DISPLAY BRIGHTNESS ADJ`, `0` |
| NAV 4 | range AUTO (shows `500` with the cursor off, `AUTO` under the cursor), `SUA:off`, `VOR:off`, `APT:off`, `N↑`, row 3 of the status column the groundspeed `>  0kt` |

**There is no SET 12 in the trainer:** the inner knob goes SET 11 → SET 1, in three walks (`b012`, `d11`→`f12`,
`k12`). High.

**SET 9 was found ON after a relaunch** that was not mine, while the CAL agent had seen it come back OFF at each of its
starts. This start already disagrees with that observation.

## 1. SET 9 over three relaunches

| Run | Set before the close | After the relaunch | Verdict |
|---|---|---|---|
| 1 | `Alert: ON` (left ON as found, not toggled), `Warn: ±600ft`, `Volume: 37` (`c22`, `d09`) | `ON`, `±600ft`, `37` (`f10-after1`) | all kept (high) |
| 2 | Alert toggled OFF and back ON in the session, then `Warn: ±400ft`, `Volume: 12`; closed on SET 9 with the cursor off (`g02`-`g05`) | `ON`, **`±500ft`**, `12` (`h02-set9-after2`, two shots) | Alert and Volume kept (high); Warn came back one step higher than shown at the close (see below) |
| 3 | `Warn: ±300ft`, `Volume: 05`, then **`Alert: OFF`** (`h03`, `h04`, `h05`) | `OFF`; turned ON: `±300ft`, `05` (`i02`, `i03`) | OFF kept; Warn and Volume kept behind the OFF (high) |

- **SET 9 is non-volatile as a whole:** `Alert` ON and OFF, `Warn` and `Volume` all came back as set (high: three
  relaunches, both states of `Alert`). The CAL agent's "always back OFF" was not reproduced. A possible cause there,
  inferred only: its relaunches followed the metric excursion that spoiled the trainer's saved data, and it read a
  `*User Data Lost` message after one of them.
- **Run 2's Warn anomaly:** the screen showed `±400ft` from the last click until the close (`g04` two shots, `g05`
  with the cursor off), and the start showed `±500ft`. Runs 1 and 3 came back exact (600, 300). One reading, cause not
  known (a click the trainer applied to the screen but not to its stored value is a guess). Low for the anomaly itself;
  it does not change the verdict that Warn is kept.
- With `Alert: OFF` the `Warn` and `Volume` rows are blank (`g02`, `h04`). Turning it ON shows the values kept behind it
  (`g03`, `i03`). High.
- Steps: Warn 100 ft per inner click (200 → 300 → 600; 600 → 400; 500 → 300), Volume 1 per click (00 → 01 → 37,
  37 → 12, 12 → 05, 05 → 00), both at once, no ENT. High.

## 2. The other SET pages and NAV 4 over the first relaunch

Before the close of run 1 every settable value was changed to something recognizable (`c01`-`c31`, snapshot `d01`-`d11`,
NAV 4 `b025`-`b027`, `d21`, `d24`). Read again after the relaunch (`f01`-`f12-after1`, NAV 4 `f36`-`f38`):

| Value | Set before | After the relaunch | Verdict |
|---|---|---|---|
| SET 2 zone | `GDT` (`Greenland Day`) | `GDT`; also the Initialization page showed `1441 GDT` (`e06`) | kept (high) |
| SET 2 Mag Var | manual `7°E` | `> 7°E` | kept (high) |
| SET 4 turn anticipation | `ENABLED` | `ENABLED` | kept (high) |
| SET 5 first character | `K` | `K` | kept (high) |
| SET 6 length | `2500ft` | `2500ft` | kept (high) |
| SET 6 surface | `HRD` | `HRD` | kept (high) |
| SET 7 SUA alert | `ENABLED` | `ENABLED` | kept (high) |
| SET 7 buffer | `±00700ft` | `±00700ft` | kept (high) |
| SET 9 | see section 1 | | kept (high) |
| SET 10 alert volt | `10.0V`, `Alert Delay 15S` | `10.0V`, `15S` | kept (high) |
| SET 11 minimum brightness | `7` | `7` | kept (high) |
| SET 1 heading | not set (shown `353°`, see section 4) | `353°` | not tested beyond the CAL agent's reading |
| NAV 4 range | `10` | `10` (`f36`) | kept (high) |
| NAV 4 `SUA` / `VOR` / `APT` | `on` / `on` / `on` | `on` / `on` / `on` (`f37`) | kept (high) |
| NAV 4 orientation | `DTK↑` | `DTK↑` (`f38`; shown `---°` with the cursor on another item) | kept (high) |
| NAV 4 row 3 | cross-track `--.--` (two CLR from the groundspeed) | `--.--` (`f36`) | kept (high) |

Everything set was kept; nothing came back reset. The restore of NAV 4 (section 5) was itself kept over relaunches 2
and 3 (AUTO, layers off, `N↑`, groundspeed on `k20`). SET 1's position (not touched) stayed N 0° E 0° through all
starts. The date stayed today's and the start page was NAV 1 every time.

## 3. Messages after a relaunch

- **No message at any of the three starts** (no `M` in the status column on NAV 1: `e09`, `g13`, `h13`), although the
  manual magnetic variation was kept through all three. In the running session the switch to the manual variation raised
  `*Nav Data Referenced To User-Defined Mag Var` at once (`c03`, read on `c32`); after a start it was not raised again.
  High for "no M prompt"; the message page itself was not opened after a start.
- No `*User Data Lost` in this session.

## 4. Seen on the way

- **SET 2 manual variation:** CLR on `Auto` gives ` 0°E` with the cursor on it and raises the message above; the first
  inner click opens the entry `0_°_` with the Ent prompt; the outer knob goes to the ones digit (first click 0, digit
  plus one clicks) and then the hemisphere (one click gave `E`); ENT accepted `7°E` (`c03`-`c06`). CLR on the manual
  value goes back to `Auto` at once (`j11`). High.
- **SET 1's heading is shown magnetic:** with the variation changed from Auto to 7°E the same stored heading showed
  `353°` instead of `5°` (`d01`), and `5°` again after Auto was restored (`k12`). Inferred: about 359° true, Auto
  variation about 6° W at 0/0 in the demo data. Medium.
- **SET 2 zone:** two inner clicks from UTC gave `GDT` / `Greenland Day` and the time on the page shifted by −2 h at once
  (`c02`). High.
- **SET 10:** with the cursor on `Alert Volt` the inner knob only toggled `OFF` ↔ `10.0V` (five single clicks,
  `c24`-`c26`); `Alert Delay 15S` appears in row 3 when it is not OFF; the outer knob found no second stop (`c27`,
  `c28`). Whether other voltages exist was not found out. Medium.
- **SET 11:** the value 4 is labeled `4 Default` (`c30`); 0 and 7 show without the label. So the trainer's factory value
  is 4, and the found 0 had been set by someone. High.
- **SET 6:** length 100 ft per click (1000 → 1100 → 2500), surface `ANY` ↔ `HRD`. **SET 7:** `ENABLED` shows
  `Buffer:±00300ft`, 100 ft per click. **SET 5:** one letter per click, at once. High.
- **NAV 4 in `DTK↑` with no active waypoint does not redraw with the cursor off** (medium-high, seen before and after a
  relaunch): with the cursor on, the text is drawn (`Menu?`, the range, the menu); with the cursor off the trainer keeps
  showing whatever was on the screen before (the last NAV 4 cursor state, NAV 3, the message page), and every key
  pressed on NAV 4 seems lost although it acts (CRSR then turned the cursor on; the outer knob seemed to move two page
  groups at once). It cost about 15 minutes before it was understood: NAV 3 → NAV 4 → NAV 1 looked like one lost and one
  doubled click (`d24`-`d48`, `f23`-`f35`). With `N↑` restored NAV 4 drew normally (`f42`, `k20`). Inferred: the
  trainer's map cannot be drawn without a desired track in DTK-up. How the real unit shows DTK-up with no DTK is not
  shown by this.
- **`user.dat` is written at the close:** after the first close Explorer showed `user.dat` modified at that minute
  (5:40 PM VM time), `userBak.dat` modified 12/6/26 (`e01`, `e02`); after the last close 5:59 PM (`l00`). High.

## 5. Left behind

Restored to the found values before the last close (`j01`-`j12`, verified on every page `k00`-`k12`, NAV 4 `k20`): SET 2
UTC and `Auto`; SET 4 `DISABLED`; SET 5 `A`; SET 6 `1000ft` `ANY`; SET 7 `DISABLED` (buffer back at 300 behind it); SET 9
`ON` `±200ft` `00`; SET 10 `OFF`; SET 11 `0`; NAV 4 AUTO, all layers off, `N↑`, groundspeed in row 3. SET 8 and SET 1's
position, date and time were never touched. The trainer was then closed once more, so that `user.dat` holds the restored
values (written 5:59 PM), and started again. That start showed the zone as `GST`, not UTC (section 6), so the
zone was set again during the follow-up check; the trainer is left **maximized at the take-home `WARNING` page**, as
found, with UTC and `Auto` read back after a relaunch (`m53`, `m57`).

Different from the found state:
- The trainer was relaunched four times; `user.dat` was rewritten at each close.
- Nothing else is known to differ. FPL 0 and the numbered plans were not looked at.

## 6. Follow-up: the M prompt and the message page after a start with a manual variation

Asked afterwards: after a start with the manual 7°E kept, was the `M` prompt shown, and what did MSG show?

**From the screenshots of the first three starts:** (a) the `M` prompt was absent on the first page after the start-up
(NAV 1): `e09-ent5` (two shots 0.35 s apart, run 1), `g13-e5`, `h13-e5` (one shot each), and absent on every page read
after them (`f01`-`f12` after run 1, about 30 s of SET pages; `h01`-`h02` after run 2). The `M` flashes about 1.4 s on
and 0.7 s off, so two shots or a series of a few seconds would have caught it. (b) MSG was **not** pressed after those
starts. Also, in run 1 the message had been viewed (`c32`) before the close; in runs 2 and 3 it had not been raised in
those sessions at all (the variation was already manual at their starts).

**New check (one more relaunch):** the zone was first set back to UTC (see below), then the variation was set to manual
`7°E` (`m21`, `m22`); the message was raised (the `M` flashing in status cells 0-1: `m25` shot 1 dark, shot 2 lit) and
**not** viewed before the close. After the relaunch (`m31`-`m35`, Initialization at `1706 UTC`):
- (a) **No `M` prompt** on NAV 1, the first page after the start-up, in a burst of six shots over about 3 s
  (`m36-first-1`..`6`). High.
- (b) MSG showed **` No Message`** (`m37-msg`, two shots). High.
- SET 2 still showed `Mag Var: > 7°E` and UTC (`m39-set2`): the manual variation was kept, its message was not.

So the trainer keeps the manual variation over a power cycle but neither raises its message again nor keeps a pending
one. Restored afterwards: CLR on the variation gave `Auto` (`m41`), the trainer was closed and started, and the start
showed UTC (`m53`) and SET 2 `Mag Var: >Auto` (`m57`); then closed and started once more, left at the `WARNING` page
(`m61`).

**A second stored-value anomaly, found at this check's start (`m02`, `m10`-`m111`):** the restore at the end of section
5 had set the zone from `GDT` to UTC with two inner clicks and the page showed `UTC` / `Cord Univers/Z` (`j12`, two
shots), but the next start showed `1402 GST` and SET 2 `GST` / `Greenland Std`, the value one click before UTC. Every
other restored value came back right. With run 2's Warn (two clicks from ±600, shown ±400, came back ±500) this is
twice that the value kept was the one before the last click of a quick series. Not every time: run 1's Warn (three
clicks) and run 3's Warn (two clicks) came back exact. In both bad cases the last click was followed by the outer knob
or CRSR within about 1-2 s; the cause is not known. Medium that the trainer sometimes stores the value one click short;
a check that rests on a kept value should read the page after a relaunch rather than trust the screen before the close.
The zone was then set back to UTC with one inner click and came back UTC after two relaunches (`m33`, `m53`).

While on SET 2 a CRSR press after ENT on the variation did not turn the cursor off but put it back on the date, and the
next inner clicks opened a date entry `31 ___ __` (`m23`); CLR cancelled it and the date stayed `09 DEC 26` (`m24`).
Nothing was entered.