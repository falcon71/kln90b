import {afterEach, describe, expect, it, vi} from 'vitest';
import {HOME, mainPage, powerCycleToFrame, poweredUnit, START_UP_MS} from '../harness/pages';
import {testDatabase} from '../harness/navdata';
import {showPage, testFacility} from '../harness/waypointPages';
import {directTo} from '../harness/navigation';
import {icaoV2} from '../harness/GatedFacilityClient';
import {PageProps} from '../../src/pages/Page';
import {HeadlessUnit} from '../harness/boot';
import {RESET_TIME} from '@klncore/PowerEvent';
import {CALC_TICK, moveAircraft} from '../harness/nearest';
import {nearestRank} from '../../src/data/navdata/NearestStates';
import {Apt5Page} from '../../src/pages/AptPage';
import {intersection} from '@klncore/testing/navdata/builders';
import {approachWorld, setApproach} from '../harness/approaches';
import {setFlightplan} from '../harness/flightplan';
import {destination, fromTo} from '../harness/geo';

afterEach(() => {
    vi.restoreAllMocks();
});

const MINUTE = 60 * 1000;
const KEY = 'KLN89.TEST.profile_1.';
const LEG_FROM = '\u250C';
const LEG_TO = '\u2514';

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

describe('the approach over a power cycle (5-7; the KLN 90B 6-5, #94, #423; design of session 18, section 9)', () => {
    /**
     * FPL 0 `ENRZZ BAE [UGi UGf RW23m UGh] KUGN`, ENRZZ 90 NM north of BAE, KUGN NDB 23 by the UG transition; the
     * aircraft halfway from BAE to UG, the leg BAE - UGi active
     */
    async function approachLoaded() {
        const world = approachWorld();
        const enrzzAt = destination(world.bae, 0, 90);
        const enrzz = intersection('ENRZZ', enrzzAt.lat, enrzzAt.lon);
        const halfway = destination(world.bae, fromTo(world.bae, world.ug).bearing, fromTo(world.bae, world.ug).nm / 2);
        const {unit, props} = await poweredUnit({facilities: [...testDatabase(), ...world.facilities, enrzz], position: halfway});
        setFlightplan(props, 0, [enrzz, world.bae, world.kugn]);
        await setApproach(props, world.kugn, 'NDB 23', 'UG', 2);
        await unit.ticks(2 * CALC_TICK);
        expect(activeIdent(props)).toBe('UG'); // The precondition: the leg BAE - UGi is active
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(2);
        return {unit, props, world, enrzzAt};
    }

    const legIdents = (props: PageProps) => props.memory.flightplans[0].getLegs().map(leg => leg.wpt.icaoStruct.ident);

    /** FPL 0's page area, cells 7 to 17 of its rows: the mark, the number, the separator, the ident with its suffix */
    async function fpl0Rows(unit: HeadlessUnit): Promise<string[]> {
        await showPage(unit, 'FPL', 0);
        await unit.ticks(CALC_TICK);
        return unit.screen.text().map(row => row.substring(7, 18));
    }

    /** The rows of FPL 0 with the approach, the leg BAE - UGi active (the view the page opens on) */
    const WITH_APPROACH = [`${LEG_FROM}NDB   23  `, `${LEG_TO} 3 UGi    `, '  4 UGf    ', '  7:KUGN   '];

    it('keeps the approach over 1 minute off', async () => {
        const {unit, props} = await approachLoaded();
        expect(await fpl0Rows(unit)).toEqual(WITH_APPROACH);
        await powerCycleToFrame(unit, MINUTE);
        expect(legIdents(props)).toEqual(['ENRZZ', 'BAE', 'UG', 'UG', 'RW23', 'UG', 'KUGN']);
        expect(await fpl0Rows(unit)).toEqual(WITH_APPROACH);
        expect(unit.errors).toEqual([]);
    });

    it('keeps the approach over 299 s off, just under the 5 minutes', async () => {
        const {unit, props} = await approachLoaded();
        await powerCycleToFrame(unit, 299 * 1000);
        expect(legIdents(props)).toEqual(['ENRZZ', 'BAE', 'UG', 'UG', 'RW23', 'UG', 'KUGN']);
        expect(await fpl0Rows(unit)).toEqual(WITH_APPROACH);
    });

    it('deletes the approach after 6 minutes off; the leg nearest the aircraft becomes active', async () => {
        const {unit, props} = await approachLoaded();
        await powerCycleToFrame(unit, 6 * MINUTE);
        expect(legIdents(props)).toEqual(['ENRZZ', 'BAE', 'KUGN']);
        expect(await fpl0Rows(unit)).toEqual(['  1:ENRZZ  ', `${LEG_FROM} 2:BAE    `, `${LEG_TO} 3:KUGN   `, '  4:_____  ']);
        expect(unit.errors).toEqual([]);
    });

    // #423 of the KLN 90B: the removal must not activate the leg nearest the position stored at the power-off
    it('comes back on the leg nearest the position after the power-on when the aircraft moved while off (#423)', async () => {
        const {unit, props, world} = await approachLoaded();
        unit.panel.power();
        const moved = destination(world.bae, 0, 45);
        moveAircraft(moved.lat, moved.lon);
        await unit.advance(10 * MINUTE);
        unit.panel.power();
        await unit.advance(START_UP_MS);
        for (let page = 0; page < 3; page++) {
            unit.panel.ent();
            await unit.ticks();
        }
        for (let s = 0; s < 600 && !props.gps.isValid(); s++) {
            await unit.advance(1000);
        }
        expect(props.gps.isValid()).toBe(true);
        await unit.ticks(2 * CALC_TICK);
        expect(legIdents(props)).toEqual(['ENRZZ', 'BAE', 'KUGN']);
        // ENRZZ - BAE, not BAE - KUGN, which is the nearest leg to where the aircraft was turned off
        expect(activeIdent(props)).toBe('BAE');
        expect(props.memory.nav.activeWaypoint.isDctNavigation()).toBe(false);
    });
});
