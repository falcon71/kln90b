import {describe, expect, it, vi} from 'vitest';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {HeadlessUnit} from '../harness/boot';
import {mainPage, poweredUnit, pressKeys} from '../harness/pages';
import {savedFlightplan} from '../harness/flightplan';
import {addUserWaypoint} from '../harness/userWaypoints';
import {CALC_TICK} from '../harness/nearest';
import {sidStarWorld} from '../harness/sidStars';
import {testDatabase} from '../harness/navdata';
import {buildPageTree, PAGE_TREE} from '../../src/pages/PageTrees';
import {WaypointPage} from '../../src/pages/WaypointPage';
import {PageSlot, PageTree} from '../../src/pages/PageTreeController';
import {FUEL_PAGES} from '../../src/pages/FuelPages';
import {Airdata1Page, Airdata2Page} from '../../src/pages/AirdataPages';
import {ActPage} from '../../src/pages/ActPage';
import {Oth2Page} from '../../src/pages/Oth2Page';
import {Set2Page} from '../../src/pages/Set2Page';

//The text of an unbuilt unit is longer than the row of OTH 6
vi.mock('../../src/Version', () => ({VERSION: '1.0'}));

/*
 * A page that another one covered is drawn anew when it shows again, and must look as before (#754). The test walks the page
 * tree itself, so a new page is swept as soon as it has its slot, in the state this world gives it. It reads the text rows
 * only: not NAV 4's map, nor a screen that needs more than the world has, as the later screens of OTH 3 (Oth3Page.test.ts)
 */

/** More screens than any slot has */
const MAX_SCREENS = 12;

/** Every optional page: APT 8, the fuel and the air data pages, and the second screen of SET 10 */
const EVERY_PAGE = '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Input><ElectricitySimVar>L:TEST_CIRCUIT</ElectricitySimVar>'
    + '<EmergencyBattery><ElectricitySimVar>L:TEST_BATTERY</ElectricitySimVar></EmergencyBattery>'
    + '<Airdata><IsInterfaced>true</IsInterfaced></Airdata>'
    + '<FuelComputer><IsInterfaced>true</IsInterfaced><Unit>GAL</Unit></FuelComputer></Input></Instrument></PlaneHTMLConfig>';

const slots = (tree: PageTree) => tree.reduce<PageSlot[]>((all, group) => all.concat(group), []);
const SLOTS = [...slots(PAGE_TREE), ...FUEL_PAGES, Airdata1Page, Airdata2Page];

/** A unit with every optional page, beside an airport with procedures, with a flight plan to it and a user waypoint */
async function unitWithEveryPage(): Promise<HeadlessUnit> {
    const world = sidStarWorld();
    const plan = [world.kmke, world.kugn];
    const {unit, props} = await poweredUnit({
        facilities: [...testDatabase(), ...world.facilities],
        position: {lat: world.kmke.lat - 0.2, lon: world.kmke.lon},
        panelXml: EVERY_PAGE,
        storage: {...savedFlightplan(0, plan), ...savedFlightplan(3, plan)},
        beforeInit: () => coreSimEnv().sim.set('L:TEST_CIRCUIT', 'bool', 1),
    });
    addUserWaypoint(props, 'USER1', world.kmke.lat - 0.1, world.kmke.lon);
    await unit.ticks(CALC_TICK * 6);
    return unit;
}

/** Pages with a clock or the signals of the satellites, which move on meanwhile: there the digits may differ */
const LIVE: PageSlot[] = [Oth2Page, Set2Page];

const withoutDigits = (rows: string[]) => rows.map(row => row.replace(/\d/g, '#'));

/** Covers the page with the NRST menu and uncovers it, and returns the screen before and after */
async function coverAndUncover(unit: HeadlessUnit): Promise<{ before: string[], after: string[] }> {
    const main = mainPage(unit);
    const element = () => document.querySelector('[data-column="7"]');
    await unit.ticks(CALC_TICK);
    const before = unit.screen.text();
    const covered = main.getPage();
    const drawn = element()!.firstChild;
    await pressKeys('nrst')(unit);
    expect(main.getPage()).not.toBe(covered);
    await pressKeys('nrst')(unit);
    expect(main.getPage()).toBe(covered);
    await unit.ticks(CALC_TICK);
    expect(element()!.firstChild).not.toBe(drawn); //Else the page was not drawn anew, and the test shows nothing
    return {before, after: unit.screen.text()};
}

describe('every page looks the same after another page was over it (#754)', () => {
    it('has every page of a unit with everything installed', async () => {
        const unit = await unitWithEveryPage();
        const built = slots(buildPageTree(unit.props()));
        expect(built.filter(slot => !SLOTS.includes(slot))).toEqual([]);
        expect(SLOTS.filter(slot => !built.includes(slot))).toEqual([]);
    });

    it.each(SLOTS.map(slot => [slot.name, slot] as const))('%s', async (_, Slot) => {
        const unit = await unitWithEveryPage();
        const main = mainPage(unit);
        main.setPage(new Slot(unit.props()));
        const page = main.getPage();
        if (page instanceof WaypointPage && page.pageType === 'APT') {
            page.showWaypoint(sidStarWorld().kmke); //With SIDs, STARs and approaches
        }
        await unit.ticks();
        const before: Record<string, string[]> = {};
        const after: Record<string, string[]> = {};
        for (let i = 0; i < MAX_SCREENS && main.getPage().slotClass() === Slot; i++) {
            const screen = `screen ${main.getPage().currentPage + 1}`;
            if (screen in before) {
                break;
            }
            const texts = await coverAndUncover(unit);
            before[screen] = LIVE.includes(Slot) ? withoutDigits(texts.before) : texts.before;
            after[screen] = LIVE.includes(Slot) ? withoutDigits(texts.after) : texts.after;
            if (Slot === ActPage) {
                break; //NRST takes ACT back to its first page (#719)
            }
            unit.panel.inner(1);
            await unit.ticks();
        }
        expect(Object.keys(before)).not.toHaveLength(0);
        expect(after).toEqual(before);
        expect(unit.errors).toEqual([]);
    });
});
