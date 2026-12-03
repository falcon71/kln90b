# The antenna loss lowers the transmitters' levels too (#484)

Short design, approved by the maintainer on 2026-11-25.

## Intent

`antennaGain` (`ANT GAIN`, #471) is a loss of sensitivity in the antenna, the coax or the receiver module. The code
takes the loss off every satellite's SNR and off the spoofer's fake signals, but computes the transmitters' rise of the
noise floor (`GPS.currentNoiseRiseDb`, `fakeSnr` in `FakeReceiver.updateSnrs`) from the jammer's and the spoofer's levels
as if the antenna were whole. With `ANT GAIN` and `JAMMING` or `SPOOFING` active together, the satellites lose more than
the model's own physics gives, by up to the loss.

## Physics

- The jammer and the spoofer enter through the same antenna, coax and front end as the satellites, and the model gives
  every level over the same thermal noise of the receiver. A linear fault that lowers the satellites' signal-to-noise
  ratio by a factor D lowers a transmitter's level over that noise by the same D, wherever the fault sits: in front of
  the antenna's preamplifier, in the coax behind it, or in the receiver's front end (Friis). The fix therefore holds for
  all three places `docs/failures.md` names, not only for a loss in front of the receiver.
- With a jammer 20 dB over the noise and a loss of 10 dB, the satellites lose `10 log10(1 + 100/10) + 10 = 20.4` dB, not
  `10 log10(1 + 100) + 10 = 30` dB.
- **Consequence for the spoofer:** near a spoofer, a fake satellite's noise is mostly the other fake signals. The loss
  lowers that noise and the fake signal alike, so a fake satellite there loses little of the loss, and the real
  satellites lose about what they lose without `ANT GAIN`. Far from the spoofer, where the fake signals are below the
  thermal noise, the fake satellites lose nearly the whole loss, so the spoofer captures the receiver at a shorter
  distance.
- Not modeled and out of scope: the front end's saturation or AGC under a strong jammer.

## Goals

- The noise rise of the real satellites is computed from the transmitters' levels lowered by the loss; the loss itself
  is still subtracted from every real satellite.
- The fake satellites' SNR is `fakeSnr` of the levels lowered by the loss.
- Each failure alone behaves as before.

## Non-goals

- No change to the transmitters' levels themselves (`Transmitters`), their calibration (`jammerPowerDb`,
  `spooferPowerDb`) or the spoofer's slant range.
- No change to the loss's draw, its persistence or its repair.

## Approaches considered

- **Chosen: convert once in `Gps`.** `Gps` divides the transmitters' ratios by the linear loss, uses the lowered ratios
  for `currentNoiseRiseDb` and passes them to the fake receiver. `FakeReceiver` calls `fakeSnr` with them, which already
  carries the loss in the fake signal's own level, so `FakeReceiverInputs.antennaLossDb` goes. The fake receiver's
  inputs then mean the levels at the receiver.
- **The issue's split:** `Gps` lowers the ratios for the noise rise, and `FakeReceiver` keeps `antennaLossDb` and lowers
  its ratios itself. Not chosen: the conversion would live in two places.
- **Lower the levels in `Transmitters`:** would tie the transmitter service to the receiver's failures and change the
  level every other reader sees. Not chosen.

## Tests and docs

- A render test with a jammer and the loss together, expecting a literal value worked out from the formula.
- The existing test `lowers a spoofer's fake satellites by the loss` expects the old double count; its expectation
  becomes the formula's.
- Each new or changed expectation is checked to fail with the fix reverted.
- `docs/failures.md` (antenna sensitivity) and `docs/architecture.md` follow. The #471 design is a dated record and stays.
- One commit `fixes #484`.
