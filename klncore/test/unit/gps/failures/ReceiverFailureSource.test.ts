import {describe, expect, it} from 'vitest';
import {NO_RECEIVER_FAILURES, ReceiverFailureKey} from '../../../../src/gps/failures/ReceiverFailureSource';

const KEYS: ReceiverFailureKey[] = ['gpsAntenna', 'gpsReceiver', 'gpsJamming', 'gpsSpoofing', 'faultySatellite',
    'rcvrMemory', 'rcvrHardware', 'rcvrInit', 'rcvrEeprom', 'antennaGain'];

describe('NO_RECEIVER_FAILURES', () => {
    it.each(KEYS)('%s is never effective and stores nothing', (key) => {
        expect(NO_RECEIVER_FAILURES.isEffective(key)).toBe(false);
        expect(NO_RECEIVER_FAILURES.values(key)).toEqual({});
        NO_RECEIVER_FAILURES.setValues(key, {prn: 5});
        NO_RECEIVER_FAILURES.repair(key);
        expect(NO_RECEIVER_FAILURES.isEffective(key)).toBe(false);
        expect(NO_RECEIVER_FAILURES.values(key)).toEqual({});
    });
});
