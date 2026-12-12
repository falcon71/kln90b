import {afterEach, describe, expect, it} from 'vitest';
import {AirportFacility, Facility} from '@microsoft/msfs-sdk';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {pointBefore} from '@klncore/testing/navdata/geometry';
import {KLNLegType} from '@klncore/data/flightplan/Flightplan';
import {HeadlessUnit} from '../harness/boot';
import {mainPage, powerCycleToFrame, poweredUnit} from '../harness/pages';
import {testDatabase} from '../harness/navdata';
import {pageRows, showPage} from '../harness/waypointPages';
import {setFlightplan} from '../harness/flightplan';
import {clearMessages, temporary} from '../harness/navigation';
import {fromTo, Position} from '../harness/geo';
import {CALC_TICK} from '../harness/nearest';
import {approachWorld, deleteApproachByPanel, setApproach} from '../harness/approaches';
import {PageProps} from '../../src/pages/Page';
import {NdbPage} from '../../src/pages/NdbPage';
import {DEFAULT_LVARS} from '../../src/LVars';

afterEach(() => {
    coreSimEnv().magvar = () => 0;
});

/*
 * The variation of an approach (design of session 19a, section 8): while the active waypoint is a waypoint of an approach
 * in FPL 0, the unit navigates by the approach's variation, everything else keeps the variation at the aircraft or the
 * manual value. The trainer (2026-12-10, docs/kln89-trainer-data/2026-12-10/report-session-19a-approaches.md, section 2)
 * showed that an approach copy has a variation of its own, kept over a manual value, and its messages; that the variation
 * is the SDK's MagVar at the approach's airport is the maintainer's call of 2026-12-10 (design sections 3 and 8), so every
 * expected course here is computed from the world's variation function below at the airport, never by the unit.
 */

/**
 * The world's variation, east positive: 8 degrees per degree of longitude, so that the approach's airport, the aircraft
 * and the waypoints all differ. KUGN about 1 E, the aircraft at AWAY 8 E, C29 about 12 W, KAUW about 13 W
 */
const VARIATION = (lat: number, lon: number): number => 8 * (lon + 88);
/** About 38 NM east of KUGN: outside the 30 NM in which an approach arms (5-10) */
const AWAY: Position = {lat: 42.4222, lon: -87.0};
/** SET 2's manual value of these tests, east positive (4 W) */
const MANUAL = -4;

const DEGREE = '\u00B0';
const ARROW = '\u25B6';
const APPROACH = ['Mag Var for Published', 'Approach Being Used'];
const USER_DEFINED = ['Nav Data Referenced To', 'User-Defined Mag Var'];
const TRUE_NORTH = ['Nav Data Referenced', 'To True North'];
const PUBLISHED_VOR = ['Mag Var for Published', 'VOR Being Used'];
const INVALID = ['Magnetic Var Invalid', 'Nav Data Referenced', 'To True North'];

type World = ReturnType<typeof approachWorld>;

const at = (facility: Facility): Position => ({lat: facility.lat, lon: facility.lon});
const variationAt = (p: Position): number => VARIATION(p.lat, p.lon);

/** A magnetic course in whole degrees, three cells blank padded, from a true course and a variation; computed here */
function course3(trueDeg: number, variationEast: number): string {
    const mag = Math.round((((trueDeg - variationEast) % 360) + 360) % 360) % 360;
    return String(mag).padStart(3, ' ');
}

function texts(props: PageProps): string[] {
    return props.messageHandler.getMessages().map(m => m.message.join('/'));
}

/**
 * A unit at the position on the test database and the approach world, the world's variation set before the boot, FPL 0
 * holding the en route waypoints and the approach in front of the airport's last occurrence (else at the end), and a
 * calculation tick
 */
async function approachUnit(position: Position, enRoute: (w: World) => Facility[], airport: (w: World) => AirportFacility,
                            name: string, transition: string | null) {
    coreSimEnv().magvar = VARIATION;
    const world = approachWorld();
    const {unit, props} = await poweredUnit({facilities: [...testDatabase(), ...world.facilities], position});
    const plan = enRoute(world);
    setFlightplan(props, 0, plan);
    const apt = airport(world);
    const index = plan.map(f => f.icaoStruct.ident).lastIndexOf(apt.icaoStruct.ident);
    await setApproach(props, apt, name, transition, index === -1 ? undefined : index);
    await unit.ticks(CALC_TICK);
    return {unit, props, world};
}

/** `UG UGi UGf RW23m UGh KUGN`: the en route UG at 0, the approach's copies UGi at 1 and UGf at 2 */
async function kugnUnit(position: Position = AWAY) {
    return approachUnit(position, w => [w.ug, w.kugn], w => w.kugn, 'NDB 23', 'UG');
}

/** A Direct To from the position to the leg of FPL 0 at the index, two calculation ticks, and no message listed */
async function directToLeg(unit: HeadlessUnit, props: PageProps, from: Position, idx: number): Promise<void> {
    props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(from), idx);
    await unit.ticks(2 * CALC_TICK);
    clearMessages(props);
}

/** NAV 1's DTK (line 3) and its bearing To (line 4), each three cells */
async function nav1(unit: HeadlessUnit): Promise<{ dtk: string, bearing: string }> {
    await showPage(unit, 'NAV', 1);
    await unit.ticks(CALC_TICK);
    const rows = pageRows(unit);
    expect(rows[2].substring(0, 4)).toBe('DTK ');
    expect(rows[3].substring(4, 7)).toBe(`${DEGREE}To`);
    return {dtk: rows[2].substring(4, 7), bearing: rows[3].substring(1, 4)};
}

describe('NAV 1 by the approach\'s variation (design of session 19a, section 8)', () => {
    it('NAV 1\'s DTK and bearing use the approach\'s variation in Auto with an approach copy active, the variation at the aircraft with the en route UG', async () => {
        const {unit, props, world} = await kugnUnit();
        const bearingTrue = fromTo(AWAY, at(world.ug)).bearing;
        const approach = course3(bearingTrue, variationAt(at(world.kugn)));
        const aircraft = course3(bearingTrue, variationAt(AWAY));
        //The two differ, so that the test tells them apart
        expect(approach).not.toBe(aircraft);

        await directToLeg(unit, props, AWAY, 2);
        expect(await nav1(unit)).toEqual({dtk: approach, bearing: approach});

        await directToLeg(unit, props, AWAY, 0);
        expect(await nav1(unit)).toEqual({dtk: aircraft, bearing: aircraft});
        expect(unit.errors).toEqual([]);
    });

    it('over a manual value the approach copy keeps the approach\'s variation and the en route UG takes the manual value', async () => {
        const {unit, props, world} = await kugnUnit();
        props.magvar.setManualMagvar(MANUAL);
        const bearingTrue = fromTo(AWAY, at(world.ug)).bearing;

        await directToLeg(unit, props, AWAY, 2);
        const approach = course3(bearingTrue, variationAt(at(world.kugn)));
        expect(await nav1(unit)).toEqual({dtk: approach, bearing: approach});

        await directToLeg(unit, props, AWAY, 0);
        const manual = course3(bearingTrue, MANUAL);
        expect(manual).not.toBe(approach);
        expect(await nav1(unit)).toEqual({dtk: manual, bearing: manual});
        expect(unit.errors).toEqual([]);
    });

    it('an approach at another airport loaded in its place takes the variation at that airport', async () => {
        const {unit, props, world} = await kugnUnit();
        await directToLeg(unit, props, AWAY, 2);
        expect((await nav1(unit)).dtk).toBe(course3(fromTo(AWAY, at(world.ug)).bearing, variationAt(at(world.kugn))));

        //KAUW VOR/D 12 by HENNI appended in KUGN NDB 23's place: UG KUGN HENNIi CF12 HENNIf MA12m AUWh
        props.memory.flightplans[0].removeProcedure(KLNLegType.APP);
        await setApproach(props, world.kauw, 'VOR/D 12', 'HENNI');
        await directToLeg(unit, props, AWAY, 2);
        expect(props.memory.nav.activeWaypoint.getActiveWpt()).toBe(world.henni);
        const bearingTrue = fromTo(AWAY, at(world.henni)).bearing;
        const kauw = course3(bearingTrue, variationAt(at(world.kauw)));
        expect(kauw).not.toBe(course3(bearingTrue, variationAt(at(world.kugn))));
        expect((await nav1(unit)).dtk).toBe(kauw);
        expect(unit.errors).toEqual([]);
    });

    it('a STAR\'s waypoint is no approach waypoint: the variation at the aircraft', async () => {
        coreSimEnv().magvar = VARIATION;
        const world = approachWorld();
        const {unit, props} = await poweredUnit({facilities: [...testDatabase(), ...world.facilities], position: AWAY});
        //A STAR leg carries its airport as an approach's leg does
        props.memory.flightplans[0].loadLegs([
            {wpt: world.mk, type: KLNLegType.STAR, parentFacility: world.kmke},
            {wpt: world.kmke, type: KLNLegType.USER},
        ]);
        await directToLeg(unit, props, AWAY, 0);
        const bearingTrue = fromTo(AWAY, at(world.mk)).bearing;
        const aircraft = course3(bearingTrue, variationAt(AWAY));
        expect(aircraft).not.toBe(course3(bearingTrue, variationAt(at(world.kmke))));
        expect((await nav1(unit)).dtk).toBe(aircraft);
        expect(unit.errors).toEqual([]);
    });

    it('outside the coverage (N 75) in Auto the approach copy keeps the approach\'s variation, the en route UG true north', async () => {
        const north: Position = {lat: 75, lon: -87};
        const {unit, props, world} = await kugnUnit(north);
        const bearingTrue = fromTo(north, at(world.ug)).bearing;

        await directToLeg(unit, props, north, 2);
        expect((await nav1(unit)).dtk).toBe(course3(bearingTrue, variationAt(at(world.kugn))));

        await directToLeg(unit, props, north, 0);
        expect((await nav1(unit)).dtk).toBe(course3(bearingTrue, 0));
    });

    it('the approach\'s variation ends with the approach: deleted under a Direct To to its copy, the Direct To kept off the plan takes the variation at the aircraft (Review Focus 3)', async () => {
        //The approach alone, so that the deletion leaves no other copy of UG for the Direct To to move to (#544)
        const {unit, props, world} = await approachUnit(AWAY, () => [], w => w.kugn, 'NDB 23', 'UG');
        props.magvar.setManualMagvar(MANUAL);
        await directToLeg(unit, props, AWAY, 1);
        const bearingTrue = fromTo(AWAY, at(world.ug)).bearing;
        expect((await nav1(unit)).dtk).toBe(course3(bearingTrue, variationAt(at(world.kugn))));
        expect(texts(props)).toEqual([APPROACH.join('/')]);

        await deleteApproachByPanel(unit);
        await unit.ticks(CALC_TICK);
        const active = props.memory.nav.activeWaypoint;
        expect(props.memory.flightplans[0].getLegs()).toEqual([]);
        expect(active.getActiveFplIdx()).toBe(-1);
        expect(active.getActiveWpt()!.icaoStruct.ident).toBe('UG');
        expect((await nav1(unit)).dtk).toBe(course3(bearingTrue, MANUAL));
        expect(texts(props)).toEqual([USER_DEFINED.join('/')]);
        expect(unit.errors).toEqual([]);
    });
});

describe('the outputs by the approach\'s variation (design of session 19a, section 8)', () => {
    /** The last value the unit wrote to a SimVar or an LVar in radians, as degrees from 0 to 360 */
    function writtenDegrees(name: string): number {
        const value = coreSimEnv().sim.lastWrite(name)?.value;
        expect(typeof value).toBe('number');
        return (((value as number) * 180 / Math.PI) % 360 + 360) % 360;
    }

    /** The difference of two angles in degrees, from 0 to 180 */
    function angleBetween(a: number, b: number): number {
        const d = Math.abs(a - b) % 360;
        return d > 180 ? 360 - d : d;
    }

    /** A magnetic course in degrees from 0 to 360, from a true course and a variation; computed here */
    function magnetic(trueDeg: number, variationEast: number): number {
        return ((trueDeg - variationEast) % 360 + 360) % 360;
    }

    it('the RMI bearing and GPS WP DESIRED TRACK are magnetic by the approach\'s variation with an approach copy active, by the variation at the aircraft with the en route UG', async () => {
        const {unit, props, world} = await kugnUnit();
        const bearingTrue = fromTo(AWAY, at(world.ug)).bearing;
        const approach = magnetic(bearingTrue, variationAt(at(world.kugn)));
        const aircraft = magnetic(bearingTrue, variationAt(AWAY));
        //About 7 degrees apart, so that the tolerance below tells them apart
        expect(angleBetween(approach, aircraft)).toBeGreaterThan(5);

        await directToLeg(unit, props, AWAY, 2);
        expect(angleBetween(writtenDegrees(DEFAULT_LVARS.GPS_WP_BEARING), approach)).toBeLessThan(0.5);
        expect(angleBetween(writtenDegrees('GPS WP DESIRED TRACK'), approach)).toBeLessThan(0.5);

        await directToLeg(unit, props, AWAY, 0);
        expect(angleBetween(writtenDegrees(DEFAULT_LVARS.GPS_WP_BEARING), aircraft)).toBeLessThan(0.5);
        expect(angleBetween(writtenDegrees('GPS WP DESIRED TRACK'), aircraft)).toBeLessThan(0.5);
        expect(unit.errors).toEqual([]);
    });
});

describe('the messages of the approach\'s variation (the trainer, 2026-12-10, report section 2)', () => {
    it('with a manual value and an approach copy active Mag Var for Published / Approach Being Used lists and Nav Data Referenced To does not; with the en route UG the other way round', async () => {
        const {unit, props} = await kugnUnit();
        props.magvar.setManualMagvar(MANUAL);
        await directToLeg(unit, props, AWAY, 2);
        await unit.ticks(CALC_TICK);
        expect(texts(props)).toEqual([APPROACH.join('/')]);

        await directToLeg(unit, props, AWAY, 0);
        await unit.ticks(CALC_TICK);
        expect(texts(props)).toEqual([USER_DEFINED.join('/')]);

        await directToLeg(unit, props, AWAY, 1);
        await unit.ticks(CALC_TICK);
        expect(texts(props)).toEqual([APPROACH.join('/')]);
        expect(unit.errors).toEqual([]);
    });

    it('in Auto none, with an approach copy or the en route UG active', async () => {
        const {unit, props} = await kugnUnit();
        await directToLeg(unit, props, AWAY, 2);
        await unit.ticks(CALC_TICK);
        expect(texts(props)).toEqual([]);
        await directToLeg(unit, props, AWAY, 0);
        await unit.ticks(CALC_TICK);
        expect(texts(props)).toEqual([]);
    });
});

describe('the messages of the approach\'s variation, the design\'s calls (design of session 19a, section 8)', () => {
    it('an approach VOR active in OBS mode with a manual value: the approach\'s message and not the VOR\'s, and the OBS course by the approach\'s variation', async () => {
        //KAUW VOR/D 12 by HENNI: HENNIi CF12 HENNIf MA12m AUWh, the MAHP the VOR AUW
        const position: Position = {lat: 44.5, lon: -89};
        const {unit, props, world} = await approachUnit(position, () => [], w => w.kauw, 'VOR/D 12', 'HENNI');
        const legs = props.memory.flightplans[0].getLegs();
        expect(legs[4].wpt).toBe(world.auw);
        props.magvar.setManualMagvar(MANUAL);
        await directToLeg(unit, props, position, 4);
        unit.panel.obs();
        await unit.ticks(CALC_TICK);
        clearMessages(props);
        expect(props.modeController.isObsModeActive()).toBe(true);
        await unit.ticks(CALC_TICK);
        expect(texts(props)).toEqual([APPROACH.join('/')]);
        expect(texts(props)).not.toContain(PUBLISHED_VOR.join('/'));
        //The mode field shows the OBS course, laid from the true course the engine holds; AUW's own published variation
        //is 0 and the manual value 4 W, so the approach's (about 13 W) is told apart from both
        const obsTrue = props.modeController.getObsTrue();
        const expected = course3(obsTrue, variationAt(at(world.kauw))).replace(/ /g, '0');
        expect(expected).not.toBe(course3(obsTrue, 0).replace(/ /g, '0'));
        expect(expected).not.toBe(course3(obsTrue, MANUAL).replace(/ /g, '0'));
        expect(unit.screen.text()[2].substring(3, 6)).toBe(expected);
        expect(unit.errors).toEqual([]);
    });

    it('a manual value kept over a short power-off raises no approach message until one is set again', async () => {
        //The KLN 89's rule of a kept manual value: it raises no message of its own (the trainer, 2026-12-09; design of
        //session 15, section 16a). That the approach's message follows it is the call of design of session 19a, section 8
        const {unit, props} = await kugnUnit();
        props.magvar.setManualMagvar(MANUAL);
        await directToLeg(unit, props, AWAY, 2);
        await unit.ticks(CALC_TICK);
        expect(texts(props)).toEqual([APPROACH.join('/')]);

        //One minute off: the approach, the Direct To to its copy and the manual value are kept (4-47; 5-7)
        await powerCycleToFrame(unit, 60 * 1000);
        await unit.ticks(2 * CALC_TICK);
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(2);
        expect(props.magvar.isManual()).toBe(true);
        expect(props.magvar.usesApproachVariation()).toBe(true);
        expect(texts(props)).toEqual([]);

        props.magvar.setManualMagvar(MANUAL);
        await unit.ticks(CALC_TICK);
        expect(texts(props)).toEqual([APPROACH.join('/')]);
        expect(unit.errors).toEqual([]);
    });

    it('a manual 0 with an approach copy active: the approach\'s message and not Nav Data Referenced / To True North', async () => {
        const {unit, props} = await kugnUnit();
        props.magvar.setManualMagvar(0);
        await directToLeg(unit, props, AWAY, 2);
        await unit.ticks(CALC_TICK);
        expect(texts(props)).toEqual([APPROACH.join('/')]);
        await directToLeg(unit, props, AWAY, 0);
        await unit.ticks(CALC_TICK);
        expect(texts(props)).toEqual([TRUE_NORTH.join('/')]);
    });

    it('Magnetic Var Invalid is not listed while an approach copy is active outside the coverage, and lists with the en route UG', async () => {
        const north: Position = {lat: 75, lon: -87};
        const {unit, props} = await kugnUnit(north);
        await directToLeg(unit, props, north, 2);
        await unit.ticks(CALC_TICK);
        expect(texts(props)).toEqual([]);
        await directToLeg(unit, props, north, 0);
        await unit.ticks(CALC_TICK);
        expect(texts(props)).toEqual([INVALID.join('/')]);
    });
});

describe('the waypoint pages keep the variation at the present position (the trainer, 2026-12-10, report section 2)', () => {
    it('NDB 2\'s bearing line of UG takes the manual value while an approach copy is active', async () => {
        const {unit, props, world} = await kugnUnit();
        props.magvar.setManualMagvar(MANUAL);
        await directToLeg(unit, props, AWAY, 2);
        await showPage(unit, 'NDB', 2);
        (mainPage(unit).getPage() as NdbPage).showWaypoint(world.ug);
        await unit.ticks(CALC_TICK);
        const bearingTrue = fromTo(AWAY, at(world.ug)).bearing;
        expect(course3(bearingTrue, MANUAL)).not.toBe(course3(bearingTrue, variationAt(at(world.kugn))));
        //Row 0: the active arrow in cell 7 beside UG, the active waypoint's fix (WaypointPage.arrowCell)
        expect(pageRows(unit)[0].substring(1, 4)).toBe('UG ');
        expect(pageRows(unit)[3].substring(0, 7)).toBe(`>${course3(bearingTrue, MANUAL)}${DEGREE}To`);
    });
});

describe('FPL 0\'s DTK column (design of session 19a, section 8)', () => {
    /**
     * FPL 0 with the column on Dtk, shown with the cursor off; then CRSR and the outer knob, a click at a time, `clicks`
     * counter-clockwise and twice as many clockwise, the rows read after each; then CRSR again, the cursor off
     */
    async function fpl0Views(unit: HeadlessUnit, props: PageProps, clicks: number): Promise<string[][]> {
        props.memory.fplColumn.fpl0 = 'dtk';
        await showPage(unit, 'FPL', 0);
        await unit.ticks(CALC_TICK);
        const views = [pageRows(unit)];
        if (clicks === 0) {
            return views;
        }
        unit.panel.crsr();
        await unit.ticks();
        for (const direction of [-1, 1]) {
            for (let i = 0; i < (direction < 0 ? clicks : 2 * clicks); i++) {
                unit.panel.outer(direction);
                await unit.ticks();
                views.push(pageRows(unit));
            }
        }
        unit.panel.crsr();
        await unit.ticks();
        return views;
    }

    /**
     * The value cells of the row of the ident (cells 18 to 22 of the screen) in any of the views where the column's label
     * does not stand over them; fails without one
     */
    function valueOf(views: string[][], identAndSuffix: string): string {
        for (const view of views) {
            for (const row of view) {
                if (row.substring(4, 10).trim() === identAndSuffix && !row.includes('>')) {
                    return row.substring(11);
                }
            }
        }
        throw new Error(`valueOf: no row ${identAndSuffix} in ${JSON.stringify(views)}`);
    }

    function dtk(trueDeg: number, variationEast: number): string {
        return `${course3(trueDeg, variationEast)}${DEGREE}`.padStart(5, ' ');
    }

    it('the approach rows show the approach\'s variation with an en route leg active, the en route rows keep theirs, in Auto and over a manual value', async () => {
        const world0 = approachWorld();
        //10 NM before C29 on the leg from BAE: the engine activates that leg (#551)
        const position = pointBefore(at(world0.bae), at(world0.c29), 10);
        const {unit, props, world} = await approachUnit(position, w => [w.bae, w.c29, w.kugn], w => w.kugn, 'NDB 23', 'UG');
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(1);
        const kugn = variationAt(at(world.kugn));
        const ugToKugn = fromTo(at(world.ug), at(world.kugn)).bearing;
        const approachRows = {
            UGi: dtk(fromTo(at(world.c29), at(world.ug)).bearing, kugn),
            RW23m: dtk(fromTo(at(world.ug), at(world.rw23)).bearing, kugn),
            UGh: dtk(fromTo(at(world.rw23), at(world.ug)).bearing, kugn),
        };
        //The en route rule at UGi's row would be the variation at C29, about 12 W: told apart
        expect(approachRows.UGi).not.toBe(dtk(fromTo(at(world.c29), at(world.ug)).bearing, variationAt(at(world.c29))));

        let views = await fpl0Views(unit, props, 8);
        expect(valueOf(views, 'UGi')).toBe(approachRows.UGi);
        //UGf is UGi's fix: a leg to the same point shows the row before's DTK
        expect(valueOf(views, 'UGf')).toBe(approachRows.UGi);
        expect(valueOf(views, 'RW23m')).toBe(approachRows.RW23m);
        expect(valueOf(views, 'UGh')).toBe(approachRows.UGh);
        //The en route KUGN after the approach: the variation at the waypoint before, UG
        expect(valueOf(views, 'KUGN')).toBe(dtk(ugToKugn, variationAt(at(world.ug))));

        props.magvar.setManualMagvar(MANUAL);
        views = await fpl0Views(unit, props, 8);
        expect(valueOf(views, 'UGi')).toBe(approachRows.UGi);
        expect(valueOf(views, 'RW23m')).toBe(approachRows.RW23m);
        expect(valueOf(views, 'UGh')).toBe(approachRows.UGh);
        expect(valueOf(views, 'KUGN')).toBe(dtk(ugToKugn, MANUAL));
        expect(unit.errors).toEqual([]);
    });

    it('a STAR\'s rows keep the en route rule: the manual value', async () => {
        coreSimEnv().magvar = VARIATION;
        const world = approachWorld();
        const {unit, props} = await poweredUnit({facilities: [...testDatabase(), ...world.facilities], position: AWAY});
        //STAR legs carry their airport as an approach's legs do
        props.memory.flightplans[0].loadLegs([
            {wpt: world.mk, type: KLNLegType.STAR, parentFacility: world.kmke},
            {wpt: world.gm, type: KLNLegType.STAR, parentFacility: world.kmke},
            {wpt: world.kmke, type: KLNLegType.USER},
        ]);
        props.magvar.setManualMagvar(MANUAL);
        await directToLeg(unit, props, AWAY, 0);
        //The STAR's header and the empty row above it take two rows (design of session 20, 8.1): GM shows once the cursor scrolls
        const views = await fpl0Views(unit, props, 2);
        const bearingTrue = fromTo(at(world.mk), at(world.gm)).bearing;
        expect(dtk(bearingTrue, MANUAL)).not.toBe(dtk(bearingTrue, variationAt(at(world.kmke))));
        expect(valueOf(views, 'GM')).toBe(dtk(bearingTrue, MANUAL));
        expect(unit.errors).toEqual([]);
    });

    it('with an approach copy active, its row and the later approach rows show the approach\'s variation; FPL 0 agrees with NAV 1', async () => {
        const {unit, props, world} = await approachUnit(AWAY, () => [], w => w.kugn, 'NDB 23', 'UG');
        props.magvar.setManualMagvar(MANUAL);
        await directToLeg(unit, props, AWAY, 1);
        const kugn = variationAt(at(world.kugn));
        const views = await fpl0Views(unit, props, 0);
        expect(views[0][1]).toBe(`${ARROW} 2 UGf    ${dtk(fromTo(AWAY, at(world.ug)).bearing, kugn)}`);
        expect(valueOf(views, 'RW23m')).toBe(dtk(fromTo(at(world.ug), at(world.rw23)).bearing, kugn));
        expect(valueOf(views, 'UGh')).toBe(dtk(fromTo(at(world.rw23), at(world.ug)).bearing, kugn));
        expect((await nav1(unit)).dtk).toBe(course3(fromTo(AWAY, at(world.ug)).bearing, kugn));
        expect(unit.errors).toEqual([]);
    });
});
