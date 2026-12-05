import {vi} from 'vitest';
import {PageProps} from '../../src/pages/Page';

/**
 * How long the SDK takes to release an inhibited satellite from its channel: up to its next position update, 5 s (the
 * receiver's comment on #460). A test that inhibits waits this long before it reads the rows
 */
export const RELEASE_MS = 5000;

/**
 * Takes every satellite but the given ones away from the receiver, by the SDK's inhibit, as the KLN 90B harness's
 * inhibitAllBut does. The receiver's search sets its own inhibits while it searches, so call it on a unit with a fix.
 * The rows change at the SDK's next position update: wait RELEASE_MS
 * @param prns the PRNs that stay
 */
export function keepSatellites(props: PageProps, prns: readonly number[]): void {
    const computer = props.gps.gpsSatComputer;
    for (const sat of computer.getSatellites()) {
        if (!prns.includes(sat.prn)) {
            computer.setSatelliteInhibit(sat.prn, true);
        }
    }
}

/** Takes one satellite away from the receiver; it leaves the rows within RELEASE_MS */
export function removeSatellite(props: PageProps, prn: number): void {
    props.gps.gpsSatComputer.setSatelliteInhibit(prn, true);
}

/** Gives a satellite taken away back to the receiver, which acquires it again */
export function restoreSatellite(props: PageProps, prn: number): void {
    props.gps.gpsSatComputer.setSatelliteInhibit(prn, false);
}

/**
 * Fixes the SNR the receiver reports for the given PRNs; every other PRN keeps its own. The SNR is only read for the
 * rows (the signal model decides the loss from its own values), so this changes the pages and nothing else.
 * vi.restoreAllMocks removes it
 */
export function fixSnrs(props: PageProps, snrs: Readonly<Record<number, number>>): void {
    const signals = props.gps.signals;
    const original = signals.snr.bind(signals);
    vi.spyOn(signals, 'snr').mockImplementation((prn: number) => snrs[prn] ?? original(prn));
}
