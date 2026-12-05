import {describe, expect, it, vi} from 'vitest';
import {TimeStamp} from '@klncore/data/Time';
import {GPS} from '@klncore/gps/Gps';
import {ReceiverClock} from '../../../src/data/ReceiverClock';

/** The two members of the receiver the clock uses */
function fakeReceiver(timestamp: number): { gps: GPS, setClock: ReturnType<typeof vi.fn> } {
    const setClock = vi.fn();
    const gps = {timeZulu: TimeStamp.create(timestamp), setClock} as unknown as GPS;
    return {gps, setClock};
}

describe('ReceiverClock', () => {
    it('reads the receiver\'s time', () => {
        const {gps} = fakeReceiver(Date.UTC(2026, 11, 4, 22, 33, 14));
        expect(new ReceiverClock(gps).now().getTimestamp()).toBe(Date.UTC(2026, 11, 4, 22, 33, 14));
        //The receiver replaces its time object at a fix
        gps.timeZulu = TimeStamp.create(Date.UTC(2027, 0, 1));
        expect(new ReceiverClock(gps).now().getTimestamp()).toBe(Date.UTC(2027, 0, 1));
    });

    it('gives a time that stands while the receiver steps its own in place', () => {
        const {gps} = fakeReceiver(Date.UTC(2026, 11, 4, 22, 33, 14));
        const clock = new ReceiverClock(gps);
        const read = clock.now();
        gps.timeZulu.setTimestamp(gps.timeZulu.getTimestamp() + 1000);
        expect(read.getTimestamp()).toBe(Date.UTC(2026, 11, 4, 22, 33, 14));
        expect(clock.now().getTimestamp()).toBe(Date.UTC(2026, 11, 4, 22, 33, 15));
    });

    it('sets the receiver\'s clock once with the time given', () => {
        const {gps, setClock} = fakeReceiver(0);
        const utc = TimeStamp.create(Date.UTC(2031, 0, 15, 8, 30, 0));
        new ReceiverClock(gps).set(utc);
        expect(setClock).toHaveBeenCalledTimes(1);
        expect((setClock.mock.calls[0][0] as TimeStamp).getTimestamp()).toBe(Date.UTC(2031, 0, 15, 8, 30, 0));
    });
});
