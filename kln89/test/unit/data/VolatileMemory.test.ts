import {ICAO} from '@microsoft/msfs-sdk';
import {describe, expect, it} from 'vitest';
import {VolatileMemory} from '../../../src/data/VolatileMemory';

describe('VolatileMemory', () => {
    it('forgets a placeholder choice at reset, in the same Map', () => {
        const memory = new VolatileMemory();
        const choices = memory.placeholderChoice;
        choices.set('NAV 4', 2);
        expect(memory.placeholderChoice.get('NAV 4')).toBe(2);

        memory.reset({isPowered: true, timeSincePowerChange: 0});

        expect(memory.placeholderChoice).toBe(choices);
        expect(choices.size).toBe(0);
    });

    it('resets aptPage and bearingTo.apt at a power-on', () => {
        const memory = new VolatileMemory();
        const page = memory.aptPage;
        expect(memory.bearingTo.apt).toBe(true);
        expect(page).toEqual({facility: null, ident: '', lastMatch: null, nearest: false});
        page.ident = 'KAIG';
        page.nearest = true;
        page.lastMatch = ICAO.value('A', 'K1', '', 'KAIG');
        memory.bearingTo.apt = false;
        memory.bearingTo.vor = false;

        memory.reset({isPowered: true, timeSincePowerChange: 0});

        expect(memory.aptPage).toBe(page);
        expect(page).toEqual({facility: null, ident: '', lastMatch: null, nearest: false});
        expect(memory.bearingTo).toEqual({vor: true, ndb: true, int: true, apt: true, usr: true});
    });

    it('resets usrPage with its creation and bearingTo.usr at a power-on, in the same object', () => {
        const memory = new VolatileMemory();
        const page = memory.usrPage;
        expect(memory.bearingTo.usr).toBe(true);
        expect(page).toEqual({facility: null, ident: '', lastMatch: null, nearest: false, creation: null});
        page.ident = 'ZQA';
        page.nearest = true;
        page.lastMatch = ICAO.value('U', 'XX', '', 'ZQA');
        page.creation = {latitude: 44, longitude: null, reference: null, radial: null, distance: null};
        memory.bearingTo.usr = false;

        memory.reset({isPowered: true, timeSincePowerChange: 0});

        expect(memory.usrPage).toBe(page);
        expect(page).toEqual({facility: null, ident: '', lastMatch: null, nearest: false, creation: null});
        expect(memory.bearingTo.usr).toBe(true);
    });
});
