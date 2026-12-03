# The antenna loss lowers the transmitters' levels too (#484) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** With `ANT GAIN` and `JAMMING` or `SPOOFING` together, the transmitters' levels are lowered by the antenna loss
before the noise rise and the fake satellites' SNR are computed, so the loss is no longer counted twice.

**Architecture:** `GPS` converts the loss to a linear factor once and divides the jammer's and the spoofer's ratios by it.
The lowered ratios feed `currentNoiseRiseDb` (which still adds the loss for the real satellites) and the fake receiver's
inputs. `FakeReceiver` drops its `antennaLossDb` input, as `fakeSnr` of the lowered ratios carries the loss.

**Tech Stack:** TypeScript, Vitest (render stage).

**Spec:** `docs/superpowers/specs/2026-11-25-antenna-loss-transmitters-design.md`

## Global Constraints

- `target: es2017`; no newer runtime features.
- `Transmitters`, `jammerPowerDb`, `spooferPowerDb` and the spoofer's slant range are not changed.
- Each failure alone behaves as before (the existing `AntennaGain`, `GpsJamming` and `GpsSpoofing` tests stay green
  unchanged, except the one spoofer expectation named in Task 1).
- One commit `fixes #484 …` with code, tests and docs together.

## Review Focus

- Loss 0 (failure repaired or never active): the factor is 1, every ratio unchanged.
- The receiver failed: the spoofer ratio passed to the fake receiver stays 0 (the existing `receiverFailed` guard runs
  before or after the division, either way 0).
- A jammer well below the thermal noise: the satellites still lose nearly the whole loss (the existing first test of
  `AntennaGain.test.ts` holds this with no transmitter).
- A strong spoofer: the fake satellites lose little of the loss (Task 1's changed spoofer test).
- Jammer and spoofer together with the loss: both ratios are divided (the division is one expression per ratio, held by
  the jammer test and the spoofer test separately).

---

### Task 1: Lower the transmitters' levels by the antenna loss

**Files:**
- Modify: `kln90b/Gps.ts` (`readFakeInputs` ~745-751, `currentNoiseRiseDb` ~769-777)
- Modify: `kln90b/failures/FakeReceiver.ts` (`FakeReceiverInputs` 30-45, `updateSnrs` ~410)
- Modify: `test/unit/failures/FakeReceiver.test.ts:73` (fixture drops `antennaLossDb`)
- Test: `test/render/failures/AntennaGain.test.ts`
- Modify: `docs/failures.md` ("Antenna sensitivity", ~390-398), `docs/architecture.md` (~376, ~423-424)

**Interfaces:**
- Consumes: `dbToRatio(db)`, `noiseRiseDb(jammerRatio, fakeRatio)`, `fakeSnr(perSatelliteRatio, fakeCount, jammerRatio)`
  from `kln90b/GpsTransmitter.ts`; `gps.transmitters.jammerRatio`, `gps.transmitters.spooferRatio`,
  `gps.fakeReceiver.fakeSkyCount`, `gps.failures.receiverErrors.antennaLossDb`.
- Produces: `FakeReceiverInputs` without `antennaLossDb`; its `spooferRatio` and `jammerRatio` docs say "at the
  receiver, after the antennaGain loss (#484)".

- [ ] **Step 1: Write the failing tests in `test/render/failures/AntennaGain.test.ts`**

Update the header comment: the loss lowers everything the antenna picks up, the transmitters' levels too (#484).

New test `'with a jammer, lowers the jammer\'s level by the loss too (#484)'`: boot as the spoofer test does (FL350,
`SIM ON GROUND` false, `PLANE ALT ABOVE GROUND` 35,000) with `jammerAt({lat, lon, powerDb: jammerPowerDb(300), refAglFt: JET_FT})`
at `pointFrom(HOME, 90, 258)`; freeze fades and jitter; one calculation tick; read `J = gps.transmitters.jammerRatio` and
the real SNRs; fail `antennaGain` with `random` 0.5; one calculation tick.

```ts
const D = Math.pow(10, LOSS / 10);
expect(10 * Math.log10(1 + J)).toBeGreaterThan(5); // Precondition: the jammer dominates the noise floor
for (const [prn, snr] of before) {
    expect(after.get(prn)).toBeCloseTo(snr - LOSS - 10 * Math.log10(1 + J / D) + 10 * Math.log10(1 + J), 6);
}
```

Change `'lowers a spoofer\'s fake satellites by the loss'` to `'lowers a spoofer\'s fake satellites and its noise rise
by the loss (#484)'`: before the failure also read the real SNRs, `F = gps.transmitters.spooferRatio` and
`n = gps.fakeReceiver.fakeSkyCount`. With `p = F / n`:

```ts
expect(10 * Math.log10(1 + (n - 1) * p)).toBeGreaterThan(5); // Precondition: the fake signals dominate their own noise
fake.forEach((prn, i) => expect(gps.fakeReceiver.snr(prn))
    .toBeCloseTo(before[i] - LOSS - 10 * Math.log10(1 + (n - 1) * p / D) + 10 * Math.log10(1 + (n - 1) * p), 6));
for (const [prn, snr] of realBefore) {
    expect(gps.signals.snr(prn)).toBeCloseTo(snr - LOSS - 10 * Math.log10(1 + F / D) + 10 * Math.log10(1 + F), 6);
}
```

If a precondition fails at the given site, move the site closer (and say so in the commit); do not weaken the precondition.

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run --project render test/render/failures/AntennaGain.test.ts`
Expected: the two #484 tests FAIL (the SNRs are lower than expected by several dB); the other two PASS.

- [ ] **Step 3: Implement**

- `Gps.ts`: one private helper, e.g. `private transmitterLoss(): number` returning
  `dbToRatio(this.failures.receiverErrors.antennaLossDb)`. `currentNoiseRiseDb` returns
  `noiseRiseDb(jammerRatio / d, spooferRatio / d) + antennaLossDb`. `readFakeInputs` sets `jammerRatio` and
  `spooferRatio` divided by the same factor (keeping the `receiverFailed ? 0` guard) and no longer sets
  `antennaLossDb`; drop it from the inputs' initializer (~519). Update both doc comments with the Friis reason in one
  sentence and `#484`.
- `FakeReceiver.ts`: remove `antennaLossDb` from `FakeReceiverInputs`; `updateSnrs` computes
  `fakeSnr(inputs.spooferRatio / n, n, inputs.jammerRatio)`; update the comment at ~88 if it mentions the loss.
- `FakeReceiver.test.ts:73`: drop `antennaLossDb: 0`.

- [ ] **Step 4: Run to verify they pass, then the type check**

Run: `npx vitest run --project render test/render/failures/AntennaGain.test.ts` → 4 passed.
Run: `npx tsc --noEmit` → no output.

- [ ] **Step 5: Docs**

- `docs/failures.md`, "Antenna sensitivity": replace "which itself is unchanged" and the fake-satellite sentence: the
  loss lowers the jammer's and the spoofer's levels as well, since they come through the same antenna, coax and front
  end and a linear fault lowers every signal's level over the thermal noise by the same factor (#484); near a spoofer
  the fake satellites therefore lose little of it, far from it nearly all.
- `docs/architecture.md` ~376 and ~423-424: say the loss lowers the transmitters' ratios before the noise rise and is
  passed to the fake receiver in the lowered ratios (no more `antennaLossDb` input).

- [ ] **Step 6: Full suite**

Run: `npm test` → all green. Run `npm run build` → completes (the usual circular-dependency and Sass warnings only).

- [ ] **Step 7: Commit**

```bash
git add kln90b/Gps.ts kln90b/failures/FakeReceiver.ts test/unit/failures/FakeReceiver.test.ts test/render/failures/AntennaGain.test.ts docs/failures.md docs/architecture.md docs/superpowers/plans/2026-11-25-antenna-loss-transmitters.md
git commit -m "fixes #484 the antennaGain loss lowers the jammer's and the spoofer's levels too, so it is no longer counted twice"
```
