import {afterEach, describe, expect, it, vi} from 'vitest';
import {bootUnit} from '../harness/boot';

afterEach(() => {
    vi.restoreAllMocks();
});

/** What the KLN 90B saved for the same aircraft model (its keys start with the ATC model, kln90b/CLAUDE.md) */
const KLN90B_STORAGE = {
    'TEST.profile_1.powercycles': 41,
    'TEST.profile_1.activeWaypoint': 'A      KXYZ ',
};

describe('the storage of the KLN 89B', () => {
    it('keeps its own power cycle count under KLN89B. and leaves the KLN 90B data of the aircraft alone', async () => {
        const read = vi.spyOn(globalThis as any, 'GetStoredData');
        const unit = await bootUnit({storage: KLN90B_STORAGE});
        unit.panel.power();
        await unit.ticks(4);
        unit.panel.power();
        await unit.ticks(4);

        const storage = unit.storage();
        const written = Object.keys(storage).filter(key => !(key in KLN90B_STORAGE));
        for (const key of written) {
            expect(key).toMatch(/^KLN89B\./);
        }
        expect(storage['TEST.profile_1.powercycles']).toBe(41);
        expect(storage['TEST.profile_1.activeWaypoint']).toBe('A      KXYZ ');
        expect(storage['KLN89B.TEST.profile_1.powercycles']).toBe(1);
        // It does not even read a key of the KLN 90B
        for (const [key] of read.mock.calls) {
            expect(key).toMatch(/^persistent-setting\.KLN89B\./);
        }
    });

    it('counts on from what it saved itself at the next start', async () => {
        const first = await bootUnit({storage: KLN90B_STORAGE});
        first.panel.power();
        await first.ticks(4);
        first.panel.power();
        const saved = first.storage();

        const second = await bootUnit({storage: saved});
        second.panel.power();
        await second.ticks(4);
        expect(second.storage()['KLN89B.TEST.profile_1.powercycles']).toBe(2);
        expect(second.storage()['TEST.profile_1.powercycles']).toBe(41);
    });
});
