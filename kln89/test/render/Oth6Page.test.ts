import {describe, expect, it, vi} from 'vitest';
import {poweredUnit} from '../harness/pages';
import {HeadlessUnit} from '../harness/boot';

//The version the build injects is a placeholder in the tests
vi.mock('../../src/Version', () => ({VERSION: '0.0.1'}));

/** From the frame at NAV 1 to OTH 6: the outer knob four types on, the inner knob on */
async function toOth6(unit: HeadlessUnit): Promise<void> {
    unit.panel.outer(4);
    await unit.ticks();
    for (let i = 0; i < 12 && unit.screen.text()[3].substring(0, 6) !== 'OTH 6 '; i++) {
        unit.panel.inner(1);
        await unit.ticks();
    }
    expect(unit.screen.text()[3].substring(0, 6)).toBe('OTH 6 ');
}

/** The page area's rows: 16 cells each, right of the status column and the divider */
function page(unit: HeadlessUnit): string[] {
    return unit.screen.text().map(row => row.substring(7));
}

describe('OTH 6', () => {
    //Figure 3-196 (Rev 4) draws the layout and the receiver number; the host and DB numbers are the maintainer's (design 9)
    it('shows the software status of the data base cycle of the sim range (figure 3-196 layout; design 9 numbers)', async () => {
        const {unit} = await poweredUnit({navdataRange: 'MAY15JUN12/26'});
        await toOth6(unit);

        expect(page(unit)).toEqual([' SW REVISION    ', ' Host 000000-0-1', ' Rcvr 01621-0001', ' DB 23-0882605  ']);
    });

    it('dashes the data base cycle when it is unknown (design 9)', async () => {
        const {unit, props} = await poweredUnit();
        Object.defineProperty(props.database, 'cycleIdent', {value: null});
        await toOth6(unit);

        expect(page(unit)[3]).toBe(' DB 23-088----  ');
    });
});
