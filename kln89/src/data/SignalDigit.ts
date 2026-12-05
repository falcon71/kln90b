/** The SNR at which the receiver loses a tracked satellite (kln90b/docs/architecture.md, "Satellite signal") */
const LOCK_SNR = 30;
/** The digit at the lock threshold: the install manual's "marginal" */
const LOCK_DIGIT = 4;
/** The dB of SNR per digit */
const STEP_DB = 3;

/**
 * The signal column `Sg` of OTH 2: the receiver's SNR as one digit, 0 to 9 (3-64; spec of session 3, section 8, a call).
 * The KLN 89 install manual's table 2-2 gives the scale's meaning: a healthy unit sees most satellites at 7 to 9, 5 and
 * above is good, 4 marginal, 3 and below unusable. So the lock threshold of SNR 30 reads 4, and a satellite the receiver
 * loses below it reads 3.
 *
 * One digit per 3 dB. Checked against the SNRs the signal model gives the satellites of a clear sky on a booted unit
 * (2026-12-05: 38.9 to 51.2 dB, the weakest two at 10 degrees elevation), which read 6 to 9, seven of eight at 7 to 9
 * (test/unit/data/SignalDigit.test.ts pins them)
 * @param snr the SNR in dB-Hz of the receiver's estimate (SatelliteRow.snr)
 */
export function signalDigit(snr: number): number {
    return Math.min(9, Math.max(0, Math.floor((snr - LOCK_SNR) / STEP_DB) + LOCK_DIGIT));
}
