import {afterEach, describe, expect, it, vi} from 'vitest';
import {HOME, mainPage, powerCycleToFrame, poweredUnit} from '../harness/pages';
import {testDatabase} from '../harness/navdata';
import {testFacility} from '../harness/waypointPages';
import {directTo} from '../harness/navigation';
import {icaoV2} from '../harness/GatedFacilityClient';
import {PageProps} from '../../src/pages/Page';
import {HeadlessUnit} from '../harness/boot';
import {RESET_TIME} from '@klncore/PowerEvent';
import {CALC_TICK} from '../harness/nearest';
import {nearestRank} from '../../src/data/navdata/NearestStates';
import {Apt5Page} from '../../src/pages/AptPage';

afterEach(() => {
    vi.restoreAllMocks();
});

const MINUTE = 60 * 1000;
const KEY = 'KLN89B.TEST.profile_1.';

/** A powered unit with a Direct To to the facility, from HOME */
async function unitWithDirectTo(ident: string, type: 'V' | 'A'): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const booted = await poweredUnit({facilities: testDatabase()});
    directTo(booted.props, HOME, testFacility(ident, type));
    await booted.unit.ticks(2);
    return booted;
}

function activeIdent(props: PageProps): string | null {
    return props.memory.nav.activeWaypoint.getActiveWpt()?.icaoStruct.ident ?? null;
}

function firstPage(unit: HeadlessUnit): string {
    const page = mainPage(unit).getPage();
    return `${page.pageType} ${page.pageNumber}`;
}

describe('the Direct To over a power cycle (a call of the design of session 8b, section 7.6; the 5 minutes are KLN 89 4-47)', () => {
    it('a power-off of 4 min keeps the Direct To', async () => {
        expect(RESET_TIME).toBe(5 * MINUTE);
        const {unit, props} = await unitWithDirectTo('KLO', 'V');
        await powerCycleToFrame(unit, 4 * MINUTE);
        expect(props.memory.nav.activeWaypoint.isDctNavigation()).toBe(true);
        expect(activeIdent(props)).toBe('KLO');
    });

    it('a power-off of 6 min drops it: no active waypoint, the status column dashes the distance', async () => {
        const {unit, props} = await unitWithDirectTo('KLO', 'V');
        await powerCycleToFrame(unit, 6 * MINUTE);
        expect(props.memory.nav.activeWaypoint.isDctNavigation()).toBe(false);
        expect(activeIdent(props)).toBeNull();
        expect(unit.screen.text()[0].substring(0, 6)).toBe('--.-nm');
        expect(unit.screen.text()[0].substring(7)).toBe(' '.repeat(16));
    });
});

describe('the first page after a power-on (characterization of the design of session 8b, section 7.6)', () => {
    it('the first page after a power cycle is APT 5 of an airport target', async () => {
        const {unit, props} = await unitWithDirectTo('KLIT', 'A');
        await powerCycleToFrame(unit, 6 * MINUTE);
        expect(firstPage(unit)).toBe('APT 5');
        expect(props.memory.aptPage.ident).toBe('KLIT');
        expect(props.memory.aptPage.facility?.icaoStruct.ident).toBe('KLIT');
        expect(props.memory.aptPage.nearest).toBe(false);
    });

    it('APT 5 of an airport among the nearest shows it plain, with no rank (the state is not a nearest one)', async () => {
        // ZZAA lies 6 NM from HOME: the nearest airports list holds it, so a wrongly nearest state would show rank 1
        const {unit, props} = await unitWithDirectTo('ZZAA', 'A');
        await powerCycleToFrame(unit, 6 * MINUTE);
        await unit.ticks(CALC_TICK);
        expect(nearestRank(props.nearestLists, 'APT', testFacility('ZZAA', 'A'))).not.toBeNull();
        const page = mainPage(unit).getPage() as Apt5Page;
        expect(firstPage(unit)).toBe('APT 5');
        expect(props.memory.aptPage.ident).toBe('ZZAA');
        expect(props.memory.aptPage.nearest).toBe(false);
        expect(page.rank()).toBeNull();
        expect(page.isNearestShown()).toBe(false);
    });

    it('NAV 1 after a VOR target', async () => {
        const {unit} = await unitWithDirectTo('KLO', 'V');
        await powerCycleToFrame(unit, 6 * MINUTE);
        expect(firstPage(unit)).toBe('NAV 1');
    });

    it('NAV 1 with nothing ever active', async () => {
        const {unit} = await poweredUnit({facilities: testDatabase()});
        await powerCycleToFrame(unit);
        expect(firstPage(unit)).toBe('NAV 1');
    });

    it('engine running with a stored airport starts on its APT 5', async () => {
        const {unit, props} = await poweredUnit({
            facilities: testDatabase(),
            storage: {[`${KEY}activeWaypoint`]: icaoV2(testFacility('KLIT', 'A'))},
        });
        expect(firstPage(unit)).toBe('APT 5');
        expect(props.memory.aptPage.ident).toBe('KLIT');
    });
});
