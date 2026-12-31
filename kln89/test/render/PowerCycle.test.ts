import {afterEach, describe, expect, it, vi} from 'vitest';
import {HOME, mainPage, powerCycleToFrame, poweredUnit, poweredUnitWithoutFix, START_UP_MS} from '../harness/pages';
import {testDatabase} from '../harness/navdata';
import {showPage, testFacility} from '../harness/waypointPages';
import {directTo, activeIdent, waypointAt} from '../harness/navigation';
import {icaoV2} from '../harness/GatedFacilityClient';
import {PageProps} from '../../src/pages/Page';
import {HeadlessUnit} from '../harness/boot';
import {RESET_TIME} from '@klncore/PowerEvent';
import {CALC_TICK, moveAircraft} from '../harness/nearest';
import {nearestRank} from '../../src/data/navdata/NearestStates';
import {Apt5Page} from '../../src/pages/AptPage';
import {intersection} from '@klncore/testing/navdata/builders';
import {approachLegs, approachWorld, deleteApproachByPanel, setApproach} from '../harness/approaches';
import {sidStarLegs, sidStarWorld} from '../harness/sidStars';
import {KLNLegType} from '@klncore/data/flightplan/Flightplan';
import {setFlightplan, insertLegs} from '../harness/flightplan';
import {destination, fromTo} from '../harness/geo';
import {Facility, FacilityFrequency, FacilityFrequencyType, ICAO} from '@microsoft/msfs-sdk';

afterEach(() => {
    vi.restoreAllMocks();
});

const MINUTE = 60 * 1000;
const KEY = 'KLN89.TEST.profile_1.';
const LEG_FROM = '\u250C';
const LEG_BAR = '\u2502';
const LEG_TO = '\u2514';

/** A powered unit with a Direct To to the facility, from HOME */
async function unitWithDirectTo(ident: string, type: 'V' | 'A' | 'N' | 'W'): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const booted = await poweredUnit({facilities: testDatabase()});
    directTo(booted.props, HOME, testFacility(ident, type));
    await booted.unit.ticks(2);
    return booted;
}

/** A frequency of an airport: a comm frequency, or with the type None an ILS frequency, which APT 5 leaves out */
function frequency(type: FacilityFrequencyType): FacilityFrequency {
    return {icao: '', icaoStruct: ICAO.emptyValue(), name: '', freqMHz: 118.5, freqBCD16: 0, type} as FacilityFrequency;
}

/** The airport with one frequency of the type */
function withFrequency<T extends Facility>(facility: T, type: FacilityFrequencyType = FacilityFrequencyType.Tower): T {
    return {...facility, frequencies: [frequency(type)]};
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

// #641: APT 5 of the airport that was active at the power-off, or of the airport of an active approach waypoint, when it has
// comm frequencies; NAV 1 in every other case (3-7; checked in the KLN 89 trainer, 2026-12-31)
describe('the first page after a power-on (3-7; the KLN 89 trainer, 2026-12-31, #641)', () => {
    it('the first page after a power cycle is APT 5 of an airport target', async () => {
        const {unit, props} = await unitWithDirectTo('ZSSS', 'A');
        await powerCycleToFrame(unit, 6 * MINUTE);
        expect(firstPage(unit)).toBe('APT 5');
        expect(props.memory.aptPage.ident).toBe('ZSSS');
        expect(props.memory.aptPage.facility?.icaoStruct.ident).toBe('ZSSS');
        expect(props.memory.aptPage.nearest).toBe(false);
    });

    it('APT 5 of the target, not the page that was shown at the power-off', async () => {
        const {unit} = await unitWithDirectTo('ZSSS', 'A');
        await showPage(unit, 'SET', 4);
        await powerCycleToFrame(unit, 6 * MINUTE);
        expect(firstPage(unit)).toBe('APT 5');
    });

    it('APT 5 of the airport of the active leg of FPL 0', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        setFlightplan(props, 0, [testFacility('ZBAA', 'A'), testFacility('ZSSS', 'A')]);
        await unit.ticks(2 * CALC_TICK);
        expect(activeIdent(props)).toBe('ZSSS'); // The precondition
        await powerCycleToFrame(unit, 6 * MINUTE);
        expect(firstPage(unit)).toBe('APT 5');
        expect(props.memory.aptPage.ident).toBe('ZSSS');
    });

    it('NAV 1 for an airport without frequencies', async () => {
        const {unit} = await unitWithDirectTo('KLIT', 'A');
        await powerCycleToFrame(unit, 6 * MINUTE);
        expect(firstPage(unit)).toBe('NAV 1');
    });

    it('NAV 1 for an airport with only an ILS frequency, which is no comm frequency of APT 5', async () => {
        const {unit} = await unitWithDirectTo('ZYTL', 'A');
        await powerCycleToFrame(unit, 6 * MINUTE);
        expect(firstPage(unit)).toBe('NAV 1');
    });

    it('NAV 1 after the Direct To to an airport was canceled and nothing was active at the power-off', async () => {
        const {unit, props} = await unitWithDirectTo('ZSSS', 'A');
        props.memory.nav.activeWaypoint.cancelDirectTo();
        await unit.ticks(2);
        expect(activeIdent(props)).toBeNull(); // The precondition
        await powerCycleToFrame(unit, 6 * MINUTE);
        expect(firstPage(unit)).toBe('NAV 1');
    });

    it('APT 5 again when the unit is cycled a second time before it has a fix', async () => {
        const {unit, props} = await poweredUnitWithoutFix({facilities: testDatabase()});
        directTo(props, HOME, testFacility('ZSSS', 'A'));
        await unit.ticks(2);
        await powerCycleToFrame(unit, 6 * MINUTE);
        expect(firstPage(unit)).toBe('APT 5'); // The preconditions
        expect(props.gps.isValid()).toBe(false);
        await powerCycleToFrame(unit, MINUTE);
        expect(firstPage(unit)).toBe('APT 5');
    });

    it('NAV 1 at the second power-on when the first one dropped the Direct To to the airport', async () => {
        const {unit, props} = await unitWithDirectTo('ZSSS', 'A');
        await powerCycleToFrame(unit, 6 * MINUTE);
        expect(firstPage(unit)).toBe('APT 5'); // The precondition
        expect(activeIdent(props)).toBeNull();
        await unit.ticks(2 * CALC_TICK);
        await powerCycleToFrame(unit, 6 * MINUTE);
        expect(firstPage(unit)).toBe('NAV 1');
    });

    it('APT 5 of an airport among the nearest shows it plain, with no rank (the state is not a nearest one)', async () => {
        // ZZAA lies 6 NM from HOME: the nearest airports list holds it, so a wrongly nearest state would show rank 1
        const zzaa = withFrequency(testFacility('ZZAA', 'A'));
        const {unit, props} = await poweredUnit({facilities: testDatabase().map(f => f.icaoStruct.ident === 'ZZAA' ? zzaa : f)});
        directTo(props, HOME, zzaa);
        await unit.ticks(2);
        await powerCycleToFrame(unit, 6 * MINUTE);
        await unit.ticks(CALC_TICK);
        expect(nearestRank(props.nearestLists, 'APT', testFacility('ZZAA', 'A').icaoStruct)).not.toBeNull();
        const page = mainPage(unit).getPage() as Apt5Page;
        expect(firstPage(unit)).toBe('APT 5');
        expect(props.memory.aptPage.ident).toBe('ZZAA');
        expect(props.memory.aptPage.nearest).toBe(false);
        expect(page.rank()).toBeNull();
        expect(page.isNearestShown()).toBe(false);
    });

    it.each([['VOR', 'KLO', 'V'], ['NDB', 'AIG', 'N']] as const)('NAV 1 after a %s target', async (_, ident, type) => {
        const {unit, props} = await unitWithDirectTo(ident, type);
        expect(activeIdent(props)).toBe(ident); // The precondition
        await powerCycleToFrame(unit, 6 * MINUTE);
        expect(firstPage(unit)).toBe('NAV 1');
    });

    it.each([
        ['an intersection', () => intersection('HENNI', HOME.lat + 0.1, HOME.lon)],
        ['a user waypoint', () => waypointAt('USR02', {lat: HOME.lat + 0.1, lon: HOME.lon})],
    ])('NAV 1 after %s as the target', async (_, target) => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        directTo(props, HOME, target());
        await unit.ticks(2);
        expect(activeIdent(props)).toBe(target().icaoStruct.ident); // The precondition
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
            storage: {[`${KEY}activeWaypoint`]: icaoV2(testFacility('ZSSS', 'A'))},
        });
        expect(firstPage(unit)).toBe('APT 5');
        expect(props.memory.aptPage.ident).toBe('ZSSS');
    });

    it('forgets the stored airport once nothing is active after the start, also for the next start of the sim', async () => {
        const {unit, props} = await poweredUnit({
            facilities: testDatabase(),
            storage: {[`${KEY}activeWaypoint`]: icaoV2(testFacility('ZSSS', 'A'))},
        });
        await unit.ticks(2 * CALC_TICK);
        expect(activeIdent(props)).toBeNull(); // The precondition
        expect(props.userSettings.getSetting('activeWaypoint').get()).toBe('');
    });
});

describe('the approach over a power cycle (5-7; the KLN 90B 6-5, #94, #423; design of session 18, section 9)', () => {
    /**
     * FPL 0 `ENRZZ BAE [UGi UGf RW23m UGh] KUGN`, ENRZZ 90 NM north of BAE, KUGN NDB 23 by the UG transition; the
     * aircraft halfway from BAE to UG, the leg BAE - UGi active
     * @param frequencies whether KUGN has a comm frequency
     */
    async function approachLoaded(frequencies: boolean = false) {
        const plain = approachWorld();
        const kugn = frequencies ? withFrequency(plain.kugn) : plain.kugn;
        const world = {...plain, kugn, facilities: plain.facilities.map(f => f === plain.kugn ? kugn : f)};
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

    /** The rows of FPL 0 with the approach, the leg BAE - UGi active (the view the page opens on; the header's cell 7: #655) */
    const WITH_APPROACH = [`${LEG_BAR}NDB   23  `, `${LEG_TO} 3 UGi    `, '  4 UGf    ', '  7:KUGN   '];

    it('keeps the approach over 1 minute off', async () => {
        const {unit, props} = await approachLoaded();
        expect(await fpl0Rows(unit)).toEqual(WITH_APPROACH);
        await powerCycleToFrame(unit, MINUTE);
        expect(legIdents(props)).toEqual(['ENRZZ', 'BAE', 'UG', 'UG', 'RW23', 'UG', 'KUGN']);
        expect(await fpl0Rows(unit)).toEqual(WITH_APPROACH);
        expect(unit.errors).toEqual([]);
    });

    it.each([['a short', MINUTE], ['a long', 6 * MINUTE]])(
        'starts on APT 5 of the approach\'s airport after %s time off with an approach waypoint active, and stores the airport (#641)', async (_, off) => {
            const {unit, props} = await approachLoaded(true);
            expect(props.userSettings.getSetting('activeWaypoint').get()).toBe(icaoV2(approachWorld().kugn));
            await powerCycleToFrame(unit, off);
            expect(firstPage(unit)).toBe('APT 5');
            expect(props.memory.aptPage.ident).toBe('KUGN');
            expect(unit.errors).toEqual([]);
        });

    it('starts on APT 5 of the approach\'s airport after a Direct To to a waypoint of the approach (#641)', async () => {
        const {unit, props, world} = await approachLoaded(true);
        directTo(props, HOME, world.ug);
        await unit.ticks(2);
        expect(props.memory.nav.activeWaypoint.isDctNavigation()).toBe(true); // The precondition
        expect(activeIdent(props)).toBe('UG');
        await powerCycleToFrame(unit, 6 * MINUTE);
        expect(firstPage(unit)).toBe('APT 5');
        expect(props.memory.aptPage.ident).toBe('KUGN');
    });

    // The KLN 89 trainer, 2026-12-31: the Direct To goes on, but nothing was remembered, 4 of 4 starts
    it('starts on NAV 1 when the approach was deleted under a Direct To to one of its waypoints (#641)', async () => {
        const {unit, props, world} = await approachLoaded(true);
        directTo(props, HOME, world.ug);
        await unit.ticks(2);
        await deleteApproachByPanel(unit);
        await unit.ticks(2 * CALC_TICK);
        expect(activeIdent(props)).toBe('UG'); // The preconditions
        expect(legIdents(props)).toEqual(['ENRZZ', 'BAE', 'KUGN']);
        await powerCycleToFrame(unit, MINUTE);
        expect(firstPage(unit)).toBe('NAV 1');
    });

    it('starts on NAV 1 when the approach\'s airport has no frequencies (#641)', async () => {
        const {unit} = await approachLoaded();
        await powerCycleToFrame(unit, MINUTE);
        expect(firstPage(unit)).toBe('NAV 1');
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

describe('a SID, a STAR and an approach over a power cycle (5-32; design of session 20, section 8.5)', () => {
    /** The idents of FPL 0 with the type of each leg (`:` en route, `S` SID, `T` STAR, `A` approach), read from the legs here */
    function plan(props: PageProps): string[] {
        const types = {[KLNLegType.USER]: ':', [KLNLegType.SID]: 'S', [KLNLegType.STAR]: 'T', [KLNLegType.APP]: 'A'};
        return props.memory.flightplans[0].getLegs().map(leg => types[leg.type] + leg.wpt.icaoStruct.ident);
    }

    /**
     * FPL 0 `KUGN [KENOS3 RW05 LEESR] BAE [TRUDO1 01L, C29 inserted in front of MATRU] [NDB 01L by MK] KMKE`; C29 is a STAR
     * leg, with the type, the procedure and the airport of the row it stands in front of (design 8.3)
     */
    async function threeLoaded() {
        const world = sidStarWorld();
        const {unit, props} = await poweredUnit({facilities: [...testDatabase(), ...world.facilities]});
        setFlightplan(props, 0, [world.kugn, world.bae, world.kmke]);
        insertLegs(props, 2, await approachLegs(props, world.kmke, 'NDB 01L', 'MK'));
        insertLegs(props, 2, await sidStarLegs(props, world.kmke, 'TRUDO1', KLNLegType.STAR, '01L', null));
        insertLegs(props, 1, await sidStarLegs(props, world.kugn, 'KENOS3', KLNLegType.SID, '05', 'LEESR'));
        const matru = props.memory.flightplans[0].getLegs()[8];
        expect(matru.wpt.icaoStruct.ident).toBe('MATRU');
        insertLegs(props, 8, [{wpt: world.c29, type: KLNLegType.STAR, procedure: matru.procedure, parentFacility: matru.parentFacility}]);
        await unit.ticks(2 * CALC_TICK);
        return {unit, props};
    }

    const ALL = [
        ':KUGN', 'SRW05', 'SDAREN', 'SKENOS', 'SLEESR', ':BAE', 'TTRUDO', 'TVEENA', 'TC29', 'TMATRU', 'TBUKKI', 'TCAPPY',
        'AMK', 'AMK', 'ARW01L', 'ABAE', ':KMKE',
    ];

    it('keeps all three over 1 minute off', async () => {
        const {unit, props} = await threeLoaded();
        expect(plan(props)).toEqual(ALL);
        await powerCycleToFrame(unit, MINUTE);
        expect(plan(props)).toEqual(ALL);
        expect(unit.errors).toEqual([]);
    });

    // The KLN 89 trainer, 2026-12-31: only a waypoint of an approach counts as its airport
    it('starts on NAV 1 with a waypoint of a STAR active, though its airport has frequencies (#641)', async () => {
        const world = sidStarWorld();
        const kmke = withFrequency(world.kmke);
        const {unit, props} = await poweredUnit({facilities: [...testDatabase(), ...world.facilities.map(f => f === world.kmke ? kmke : f)]});
        setFlightplan(props, 0, [world.bae, kmke]);
        insertLegs(props, 1, await sidStarLegs(props, kmke, 'TRUDO1', KLNLegType.STAR, '01L', null));
        const star = props.memory.flightplans[0].getLegs()[1];
        expect(star.type).toBe(KLNLegType.STAR); // The preconditions
        expect(star.parentFacility?.frequencies.length).toBe(1);
        directTo(props, HOME, star.wpt);
        await unit.ticks(2);
        expect(props.memory.nav.activeWaypoint.getActiveLeg()).toBe(star);
        await powerCycleToFrame(unit, MINUTE);
        expect(firstPage(unit)).toBe('NAV 1');
    });

    it('drops all three with the inserted STAR row after 6 minutes off: only the en route waypoints stay', async () => {
        const {unit, props} = await threeLoaded();
        expect(plan(props)).toEqual(ALL);
        await powerCycleToFrame(unit, 6 * MINUTE);
        expect(plan(props)).toEqual([':KUGN', ':BAE', ':KMKE']);
        expect(unit.errors).toEqual([]);
    });
});
