# An entered fuel on board is counted down and kept (#530) — design

Date: 2026-11-25. Short design for a small change; approved by the maintainer in the brainstorming session.

## Intent

With a fuel computer that sends no fuel on board (`Input.FuelComputer.FOBTransmitted` false), the pilot enters the FOB
on OTH 5. Today that value never changes while fuel is burned, and it is reset to 0 at every power change. REQD,
L FOB, EXTRA (OTH 5) and ENDUR and RANGE (OTH 6) are then wrong in flight. The unit must keep the entered FOB current
and keep it over a power cycle.

## Evidence (checked 2026-11-25)

No manual says outright that the unit counts an entered FOB down. The design rests on the following, which leaves the
KLN as the only place that can:

- Pilot's Guide 5-39/5-40: the fuel pages are a "real time" system built on the fuel presently on board; with some
  Shadin computers the FOB is defined on the KLN.
- Installation manual A-13: format D asterisks the fuel remaining when the KLN must supply it. Format D always carries
  fuel used (bytes 31-36, as format B, A-11).
- Installation manual A-4 to A-9: the RS-232 output carries only navigation and self-test data. No fuel item and no
  command go to the fuel computer, so the KLN cannot send it the FOB or reset its fuel used.
- Shadin ADC 2000 installation manual (IM2830 rev T), 2.5.1: fuel remaining is sent only with a DigiFlo display.
  Drawing 4028-947: the KLN's RS-232 out (P901 pin 13) goes to the ADC and the flow meter, as navigation data.
- KLN 900 Pilot's Guide 5-42 (ORS 04): setting FOB to FULL also zeroes the fuel used on OTH 8, which ties the FOB to
  fuel used.
- The power-on message `SET FUEL ON BOARD ON OTH 5 IF NECESSARY` implies the stored value is normally still valid.

A trainer check cannot settle the question: neither the KLN 89 nor the AVsoftech trainer has the fuel pages.

## Goals, non-goals, anti-goals

- Goal: the entered FOB goes down by the fuel used the fuel computer reports, and survives a power cycle and a sim
  restart.
- Goal: the impossible configuration (no FOB and no fuel used transmitted) is reported to the aircraft developer.
- Non-goal: changing OTH 8. It keeps showing the raw fuel used the fuel computer sends.
- Non-goal: any change while `FOBTransmitted` is true.
- Anti-goal: the KLN hiding or reworking received values, or a fuel-used reset (engine start, pilot reset) raising
  the FOB.

## Approaches considered

1. Integrate the received total fuel flow into the FOB each 1 Hz tick. Works with every format, but the KLN would do
   the fuel computer's job, and fuel burned while the KLN is off is lost.
2. **Chosen by the maintainer:** subtract the rise of the received fuel used. The fuel computer does the integration,
   as on the real installation, and fuel burned while the KLN is off is still counted. The KLN 900 guide points this
   way.

A fixed baseline taken at the entry does not work: the fuel used can fall at any moment (an engine start resets the
sim's `GENERAL ENG FUEL USED SINCE START`; a pilot can reset it on the fuel computer). The baseline is therefore the
previous sample, and it moves every tick.

## Design

- `FuelComputer` keeps the FOB and the last fuel-used sample (the total of all engines).
- Each calculation tick with `FOBTransmitted` false and a valid total fuel used:
  - a rise over the last sample is subtracted from the FOB, clamped at 0;
  - a fall (a reset of the fuel computer's counter) changes nothing but the sample;
  - the sample becomes the current value.
- While the fuel used is missing (failed RS-232 input, #458), nothing changes and the last sample is kept; the first
  sample after the input returns covers the gap.
- An entry on OTH 5 sets the FOB and leaves the sample alone.
- The FOB and the last sample are user settings, per aircraft model like every user setting. They are written on an
  entry, when the FOB changes by a whole displayed unit, and at power-off. `FuelComputer.reset()` no longer sets the
  FOB to 0; at power-on both are restored.
- `FOBTransmitted` false together with `FuelUsedTransmitted` false adds a line to `KLN90BPlaneSettingsParser.problems`
  (shown by `PanelXmlErrorPage`). Both values stay as configured; the message says the FOB is not counted down. No
  key is switched to another value.
- `cfg/panel.xml` comments: `FOBTransmitted` false = a Shadin fuel computer without a fuel flow display, the pilot
  enters the FOB on OTH 5; `FuelUsedTransmitted` false = ARNAV, which sends no fuel used; the two are never both false.
- The wiki's panel.xml customization page needs the same note (the maintainer updates the wiki).

## Known limit

After a sim restart the stored sample can be larger than the new session's counter. If the engine has already burned
more than the stored sample before the KLN is powered on, the first difference subtracted is wrong. The FOB of the
previous session is stale after a restart anyway, which the power-on message covers.

## Left to the builder

- Where the setting keys live and their names (new keys with defaults; never repurpose a key).
- How the whole-unit write threshold is tracked.
- Tests at the cheapest stage: unit tests for the countdown, a fall, the gap after a failed input, the clamp at 0,
  keeping the value over a power cycle, and the configuration message.
