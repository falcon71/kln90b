import {describe, expect, it, vi} from 'vitest';
import {HeadlessUnit} from '../harness/boot';
import {poweredUnit} from '../harness/pages';

//The version the build injects is a placeholder in the tests; OTH 6 lies on the way
vi.mock('../../src/Version', () => ({VERSION: '0.0.1'}));

function panel(fuel: boolean, airdata: boolean): string {
    return '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Input>'
        + (airdata ? '<Airdata><IsInterfaced>true</IsInterfaced></Airdata>' : '')
        + (fuel ? '<FuelComputer><IsInterfaced>true</IsInterfaced><Unit>GAL</Unit></FuelComputer>' : '')
        + '</Input></Instrument></PlaneHTMLConfig>';
}

/** The ids of the inner knob's walk from OTH 1, one click a step, until the walk is back at OTH 1 */
async function walk(unit: HeadlessUnit): Promise<string[]> {
    unit.panel.outer(4);
    await unit.ticks();
    const idOf = () => unit.screen.text()[3].substring(0, 6).trim();
    while (idOf() !== 'OTH 1') {
        unit.panel.inner(-1);
        await unit.ticks();
    }
    const ids = [idOf()];
    for (let i = 0; i < 20; i++) {
        unit.panel.inner(1);
        await unit.ticks();
        if (idOf() !== ids[ids.length - 1]) {
            ids.push(idOf()); //OTH 2 has sub-pages: the id repeats while they are walked
        }
        if (idOf() === 'OTH 1') {
            break;
        }
    }
    return ids;
}

// Source: design 10 of session 16 (4-42, 4-45, IM 2-62, 2-63); the wrap from the last page to OTH 1 is the trainer's (report-session-16-oth.md, section 1)
describe('the OTH pages by the configuration', () => {
    const OTH_1_TO_6 = ['OTH 1', 'OTH+2', 'OTH 3', 'OTH 4', 'OTH 5', 'OTH 6'];

    it('neither computer: OTH 1 to 6, then back to OTH 1', async () => {
        const {unit} = await poweredUnit({panelXml: panel(false, false)});
        expect(await walk(unit)).toEqual([...OTH_1_TO_6, 'OTH 1']);
    });

    it('air data computer only: OTH 7 and OTH 8 follow OTH 6, then back to OTH 1', async () => {
        const {unit} = await poweredUnit({panelXml: panel(false, true)});
        expect(await walk(unit)).toEqual([...OTH_1_TO_6, 'OTH 7', 'OTH 8', 'OTH 1']);
    });

    it('fuel computer only: fuel pages OTH 7 to OTH 10, then back to OTH 1', async () => {
        const {unit} = await poweredUnit({panelXml: panel(true, false)});
        expect(await walk(unit)).toEqual([...OTH_1_TO_6, 'OTH+7', 'OTH 8', 'OTH 9', 'OTH 10', 'OTH 1']);
    });

    it('both: OTH 1 to 6, the fuel pages OTH 7 to OTH 10, the air data pages OTH 11 and OTH 12, then back to OTH 1', async () => {
        const {unit} = await poweredUnit({panelXml: panel(true, true)});
        expect(await walk(unit)).toEqual([...OTH_1_TO_6, 'OTH+7', 'OTH 8', 'OTH 9', 'OTH 10', 'OTH 11', 'OTH 12', 'OTH 1']);
    });
});
