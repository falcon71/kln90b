# KLN 89 trainer: which day's sunrise and sunset CAL 8 shows far from the zone's meridian (2026-12-13, #581)

The report of the agent that checked the KLN 89 trainer (`Kln89.exe`, `KLN 89B GPS ORS 02`) in the VM "Windows 98" for
#581. Every screen was read dot by dot from lossless COM screenshots with `screen.py`
(`D:/from7/x-plane/KLN90/claude-index/tools/kln89-trainer/`), every state from two shots about 0.4 s apart because the
field under the cursor flashes (one of the two often catches the zone field blank; the other shows it). The screenshots
are in the maintainer's local library of trainer screenshots, `2026-12-13/581-sun/`, outside the repository; this
report names them by file name without the shot suffix (`<name>-1.png`, `<name>-2.png`; a `-pend` shot shows the date
entry typed but not yet applied). The VM was not started, stopped, reset or paused, and the trainer program was not
closed or relaunched. Driven by mouse only.

This report records readings only. It draws no conclusion about which day's events the unit shows and computes no
almanac values.

## Found state

Running maximized on CAL 8, cursor off: `BAE` / `13 DEC 26  UTC` / `SUNRISE   1316` / `SUNSET    2218`; the status
column showed `BAE` as the active waypoint and `134nm` in large digits (`s00-found.png`). The USR page group was on a
USR 0 creation page with the ident `0` in its ident field (`u01-usr`). The knob was pushed. The other pages were not
looked at.

## Steps

1. **User waypoints** through the USR page group (OL four times from CAL): CRSR on USR 0, the ident typed (from `0`
   the inner knob stepped `1`, and back `0`, `Z`, `Y`, `X`, `W`; the next empty cell stepped back from blank to `9`,
   `8`, ...), the outer knob past the ident to `User Pos L/L?`, ENT, then the latitude and the longitude entered digit by
   digit and accepted with ENT each (`u02`..`u19`). The second one was started from USR 1 of the first by typing over
   its ident (`u21`..`u28`). The trainer accepted both positions at once, with no message:

   | Ident | Position shown on USR 1 | Screenshot |
   |---|---|---|
   | `W64` | `N 64°00.00'` / `W165°00.00'` | `u19-lonent` |
   | `E64` | `N 64°00.00'` / `E165°00.00'` | `u28-eent` |

   The fallback positions (N 60° W 150° / E 150°) were not needed.
2. **CAL 8 waypoint:** CRSR (lands on the waypoint), ident entry (first inner click `A` with autofill `ADAME`; for
   `W64` IL fifteen times gave `V` (`VEENA`), IR once `W` (`W19`), then `W64` by autofill after the `6`; for `E64` IR
   five times gave `E64` by autofill at once), ENT showed USR 1 of the waypoint as the approval page, ENT again
   returned to CAL 8 with the cursor on the date (`c02`..`c08`, `e01`..`e03`).
3. **Date:** the first inner click on the date opened the entry with the day `01`; the day was set with the inner
   knob, the outer knob moved to the month (first click `JAN`, three clicks `MAR`) and then to the two year digits
   (first click `0` each), `2` and `6` typed. ENT applied it and moved the cursor to the zone. Each entry was read
   before ENT (`-pend` shots show `<dd> MAR 26`) and after (the table rows).
4. **Zone:** the inner knob on the zone, one click per step, read after each click.

## The year

- Found: `13 DEC 26`. Selecting `W64` as the waypoint turned the date row into `13 DEC 00` at once (`c08-w64`).
- **Every date entered with the year `26` showed `00` after ENT.** The entry before ENT showed `26`.
- Side check at `W64`, 21 MAR, UTC: the year entered as `00` (`w-utc-0321-y00`) and as `99` (`w-utc-0321-y99`, the
  entry shown as `21 MAR 99` before ENT) both showed `21 MAR 00` after ENT and gave the same times as the year `26`:
  `SUNRISE   1655`, `SUNSET    0518`.

## Readings in UTC, 17 to 24 MAR

`W64` (N 64°00.00' W165°00.00'), zone `UTC`:

| Date row shown | SUNRISE | SUNSET | Screenshot |
|---|---|---|---|
| `17 MAR 00  UTC` | `1709` | `0506` | `w-utc-0317` |
| `18 MAR 00  UTC` | `1706` | `0509` | `w-utc-0318` |
| `19 MAR 00  UTC` | `1702` | `0512` | `w-utc-0319` |
| `20 MAR 00  UTC` | `1659` | `0515` | `w-utc-0320`, again `w-z20-utc` |
| `21 MAR 00  UTC` | `1655` | `0518` | `w-utc-0321`, again `w-z21b-09`, `w-back-2` |
| `22 MAR 00  UTC` | `1652` | `0521` | `w-utc-0322` |
| `23 MAR 00  UTC` | `1648` | `0524` | `w-utc-0323` |
| `24 MAR 00  UTC` | `1645` | `0527` | `w-utc-0324` |

`E64` (N 64°00.00' E165°00.00'), zone `UTC`:

| Date row shown | SUNRISE | SUNSET | Screenshot |
|---|---|---|---|
| `17 MAR 00  UTC` | `1909` | `0706` | `e-utc-0317` |
| `18 MAR 00  UTC` | `1906` | `0709` | `e-utc-0318` |
| `19 MAR 00  UTC` | `1902` | `0712` | `e-utc-0319` |
| `20 MAR 00  UTC` | `1859` | `0715` | `e-utc-0320`, again `e-z20-utc`, `e-z20b-10` |
| `21 MAR 00  UTC` | `1855` | `0718` | `e-utc-0321`, again `e-z21-utc`, `e-z21-20` |
| `22 MAR 00  UTC` | `1852` | `0721` | `e-utc-0322` |
| `23 MAR 00  UTC` | `1848` | `0724` | `e-utc-0323` |
| `24 MAR 00  UTC` | `1845` | `0727` | `e-utc-0324` |

Observed in the readings as shown: on every date the `E64` times are the `W64` times plus 2 h 00 min. A repeated
reading of the same date (after other dates in between) gave the same values every time.

## The zone list

The inner knob on CAL 8's zone steps through this list, in this order, and wraps (from `LCL` to `UTC`, and from `UTC`
backwards to `LCL`):

`UTC`, `GST`, `GDT`, `ATS`, `ATD`, `EST`, `EDT`, `CST`, `CDT`, `MST`, `MDT`, `PST`, `PDT`, `AKS`, `AKD`, `HAS`, `HAD`,
`SST`, `SDT`, `LCL`

The list has no zone east of UTC. `LCL` gave the `UTC` values at both waypoints on both dates; its offset was not
looked up on SET 2.

## Readings per zone, 20 and 21 MAR

`W64`, 20 MAR (date row `20 MAR 00` in every zone):

| Zone | SUNRISE | SUNSET | Screenshot |
|---|---|---|---|
| `UTC` | `1659` | `0515` | `w-z20-utc`, `w-z20b-08` |
| `GST` | `1359` | `0215` | `w-z20-01`, `w-z20b-09` |
| `GDT` | `1459` | `0315` | `w-z20-02`, `w-z20b-10` |
| `ATS` | `1259` | `0115` | `w-z20-03` |
| `ATD` | `1359` | `0215` | `w-z20-04` |
| `EST` | `1159` | `0015` | `w-z20-05` |
| `EDT` | `1259` | `0115` | `w-z20-06` |
| `CST` | `1059` | `2315` | `w-z20-07` |
| `CDT` | `1159` | `0015` | `w-z20-08` |
| `MST` | `0959` | `2215` | `w-z20-09` |
| `MDT` | `1059` | `2315` | `w-z20-10` |
| `PST` | `0859` | `2115` | `w-z20-11` |
| `PDT` | `0959` | `2215` | `w-z20-12` |
| `AKS` | `0759` | `2015` | `w-z20b-01` |
| `AKD` | `0859` | `2115` | `w-z20b-02` |
| `HAS` | `0659` | `1915` | `w-z20b-03` |
| `HAD` | `0759` | `2015` | `w-z20b-04` |
| `SST` | `0559` | `1815` | `w-z20b-05` |
| `SDT` | `0659` | `1915` | `w-z20b-06` |
| `LCL` | `1659` | `0515` | `w-z20b-07` |

`W64`, 21 MAR (date row `21 MAR 00` in every zone):

| Zone | SUNRISE | SUNSET | Screenshot |
|---|---|---|---|
| `UTC` | `1655` | `0518` | `w-z21b-09`, `w-back-2` |
| `GST` | `1355` | `0218` | `w-z21b-10`, `w-back-1` |
| `GDT` | `1455` | `0318` | `w-z21-gdt`, `w-z21b-11` |
| `ATS` | `1255` | `0118` | `w-z21-1` |
| `ATD` | `1355` | `0218` | `w-z21-2` |
| `EST` | `1155` | `0018` | `w-z21-3` |
| `EDT` | `1255` | `0118` | `w-z21-4` |
| `CST` | `1055` | `2318` | `w-z21-5` |
| `CDT` | `1155` | `0018` | `w-z21-6` |
| `MST` | `0955` | `2218` | `w-z21-7` |
| `MDT` | `1055` | `2318` | `w-z21-8` |
| `PST` | `0855` | `2118` | `w-z21-9` |
| `PDT` | `0955` | `2218` | `w-z21b-01` |
| `AKS` | `0755` | `2018` | `w-z21b-02` |
| `AKD` | `0855` | `2118` | `w-z21b-03` |
| `HAS` | `0655` | `1918` | `w-z21b-04` |
| `HAD` | `0755` | `2018` | `w-z21b-05` |
| `SST` | `0555` | `1818` | `w-z21b-06` |
| `SDT` | `0655` | `1918` | `w-z21b-07` |
| `LCL` | `1655` | `0518` | `w-z21b-08` |

`E64`, 20 MAR (date row `20 MAR 00` in every zone):

| Zone | SUNRISE | SUNSET | Screenshot |
|---|---|---|---|
| `UTC` | `1859` | `0715` | `e-z20-utc`, `e-z20b-10` |
| `GST` | `1559` | `0415` | `e-z20-01` |
| `GDT` | `1659` | `0515` | `e-z20-02` |
| `ATS` | `1459` | `0315` | `e-z20-03` |
| `ATD` | `1559` | `0415` | `e-z20-04` |
| `EST` | `1359` | `0215` | `e-z20-05` |
| `EDT` | `1459` | `0315` | `e-z20-06` |
| `CST` | `1259` | `0115` | `e-z20-07` |
| `CDT` | `1359` | `0215` | `e-z20-08` |
| `MST` | `1159` | `0015` | `e-z20-09` |
| `MDT` | `1259` | `0115` | `e-z20-10` |
| `PST` | `1059` | `2315` | `e-z20b-01` |
| `PDT` | `1159` | `0015` | `e-z20b-02` |
| `AKS` | `0959` | `2215` | `e-z20b-03` |
| `AKD` | `1059` | `2315` | `e-z20b-04` |
| `HAS` | `0859` | `2115` | `e-z20b-05` |
| `HAD` | `0959` | `2215` | `e-z20b-06` |
| `SST` | `0759` | `2015` | `e-z20b-07` |
| `SDT` | `0859` | `2115` | `e-z20b-08` |
| `LCL` | `1859` | `0715` | `e-z20b-09` |

`E64`, 21 MAR (date row `21 MAR 00` in every zone):

| Zone | SUNRISE | SUNSET | Screenshot |
|---|---|---|---|
| `UTC` | `1855` | `0718` | `e-z21-utc`, `e-z21-20` |
| `GST` | `1555` | `0418` | `e-z21-01` |
| `GDT` | `1655` | `0518` | `e-z21-02` |
| `ATS` | `1455` | `0318` | `e-z21-03` |
| `ATD` | `1555` | `0418` | `e-z21-04` |
| `EST` | `1355` | `0218` | `e-z21-05` |
| `EDT` | `1455` | `0318` | `e-z21-06` |
| `CST` | `1255` | `0118` | `e-z21-07` |
| `CDT` | `1355` | `0218` | `e-z21-08` |
| `MST` | `1155` | `0018` | `e-z21-09` |
| `MDT` | `1255` | `0118` | `e-z21-10` |
| `PST` | `1055` | `2318` | `e-z21-11` |
| `PDT` | `1155` | `0018` | `e-z21-12` |
| `AKS` | `0955` | `2218` | `e-z21-13` |
| `AKD` | `1055` | `2318` | `e-z21-14` |
| `HAS` | `0855` | `2118` | `e-z21-15` |
| `HAD` | `0955` | `2218` | `e-z21-16` |
| `SST` | `0755` | `2018` | `e-z21-17` |
| `SDT` | `0855` | `2118` | `e-z21-18` |
| `LCL` | `1855` | `0718` | `e-z21-19` |

Observed: in every zone, at both waypoints and on both dates, the two times were the `UTC` times shifted by the same
whole number of hours, the minutes unchanged, and the date row did not change with the zone. The shifts read from the
tables: `GST` -3, `GDT` -2, `ATS` -4, `ATD` -3, `EST` -5, `EDT` -4, `CST` -6, `CDT` -5, `MST` -7, `MDT` -6, `PST` -8,
`PDT` -7, `AKS` -9, `AKD` -8, `HAS` -10, `HAD` -9, `SST` -11, `SDT` -10, `LCL` 0 h.

## Never, blanks, dashes

None. No reading showed `Never`, dashes or blank times. The only blanks seen were the flashing zone field under the
cursor in one of each pair of shots.

## Odd things

- The year: shown `26` only in the found, never-entered default date; any waypoint selection or date entry made it
  `00`, and the years `26`, `00` and `99` gave the same times (section "The year").
- On the USR page group the found page was a USR 0 creation page with the ident `0`; its ident cell stepped from `0`
  (IR to `1`, IL `0`, `Z`, `Y`). On CAL 8's ident field the first click gave `A` and fifteen IL clicks gave `V`, not
  `W`: the backwards step from `A` did not pass a blank there.
- OTH 4 listed only `E64` and `W64` after they were created, so the trainer held no other user waypoints.

## Restored and left behind

- CAL 8 set back to `BAE`, 13 DEC, `UTC`: it shows `BAE` / `13 DEC 00  UTC` / `SUNRISE   1316` / `SUNSET    2218`
  (`r04-bae`, `r11-final`), the same times as found. **Not restored:** the year shows `00` instead of the found `26`
  (an entered date always shows `00`), and `BAE` is now an entered waypoint, not the default one (a relaunch resets
  CAL 8; it was not done).
- `E64` and `W64` deleted on OTH 4 (CLR, `Del  E64    ?`, ENT; the same for `W64`); OTH 4 then empty (`r07`..`r10`).
- The USR page group no longer shows the found USR 0 creation page with the ident `0`.
- Left: trainer running maximized on CAL 8, cursor off, knob pushed; not closed, so `user.dat` was not written in this
  session.
