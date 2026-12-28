import {AirportFacility, AirportRunway, Facility, FixTypeFlags, LegTurnDirection, VorFacility} from '@microsoft/msfs-sdk';
import {KLNFlightplanLeg} from '@klncore/data/flightplan/Flightplan';
import {airport, intersection, ndb, vor} from '@klncore/testing/navdata/builders';
import {pointFrom} from '@klncore/testing/navdata/geometry';
import {approach, Leg, runwayFix, withProcedures} from '@klncore/testing/navdata/procedures';
import {PageProps} from '../../src/pages/Page';
import {Apt8Page} from '../../src/pages/Apt8Page';
import {ApproachIafPage, ApproachPreviewPage, ApproachReplacePage} from '../../src/pages/ApproachSteps';
import {testDatabase} from './navdata';
import {HeadlessUnit} from './boot';
import {mainPage} from './pages';
import {showPage} from './waypointPages';

/** Degrees and minutes as decimal degrees: dm(43, 7.01) is N 43 07.01' (negate for south and west) */
function dm(degrees: number, minutes: number): number {
    return degrees + minutes / 60;
}

/** The airport with the designator letters of its runways set, one pair for each runway in its order */
function withDesignators(facility: AirportFacility, designators: [RunwayDesignator, RunwayDesignator][]): AirportFacility {
    const runways = facility.runways.map((runway, i) => ({
        ...runway, designatorCharPrimary: designators[i][0], designatorCharSecondary: designators[i][1],
    }) as AirportRunway);
    return {...facility, runways} as AirportFacility;
}

const NONE = RunwayDesignator.RUNWAY_DESIGNATOR_NONE;
const LEFT = RunwayDesignator.RUNWAY_DESIGNATOR_LEFT;
const RIGHT = RunwayDesignator.RUNWAY_DESIGNATOR_RIGHT;

/**
 * The approaches of the KLN 89 trainer's demo database around Chicago (the trainer, 2026-12-10; the report of session
 * 18, sections 2, 3 and 5), at plausible real positions, built with the core's procedure builders. Add `facilities` to
 * testDatabase(), whose VOR BAE the missed approaches of KMKE fly to; they are kept apart from it, as mapWaypoints()
 * is, so that no other test's scans and fill-ins change. Fresh objects on every call.
 *
 * - **KUGN** `NDB 23`: the transition `UG` (the IAF), the final from `UG` (the FAF) to the runway fix `RW23` (the MAP),
 *   the missed approach to a hold at `UG` (the MAHP): the trainer's `UGi UGf RW23m *NO WPT SEQ UGh`, the IAF and the FAF
 *   two rows of one fix. `RNAV 05`: one transition `LEESR`, `FF05` the FAF, `RW05` the MAP, a hold at `WAUKE`.
 * - **KMKE** `NDB 01L` (`MKi MKf RW01Lm BAEh`) and `NDB 07R` (`GMi GMf RW07Rm BAEh`), each with one transition.
 * - **KAUW** `VOR/D 12` with three transitions: `D104U` and `D271U`, each a DME arc of 21 NM around the VOR `AUW` to
 *   `CF12`, and `HENNI`; the final `CF12`, `HENNI` the FAF, `MA12` the MAP, a hold at `AUW`. The circling `NDB-B` and
 *   `VOR-A`, without transitions. The coded fixes `D104U`, `D271U`, `CF12` and `MA12` are terminal fixes of KAUW (the
 *   airport in their ICAO, as the sim's procedure fixes have it); `HENNI` is a named intersection.
 * - **KENW**: `RNAV 25`, whose last leg is its MAP: no missed approach, so FPL 0 ends with the fence (Review Focus 1 of
 *   the plan of session 18; a test airport, not the trainer's).
 * - **KRAC**: `RNAV 04`, whose IAF `RACIA` has a hold (an `IF` and an `HF` at the fix), which the conversion drops and
 *   whose reminder it keeps on the IAF (`askObs`, KLN 89 5-15, B-3), the FAF `RACFF`, the MAP `RW04`, no missed approach
 *   (a test airport for the flight of `If Required Select OBS`, not the trainer's).
 * - **KNOA**: an airport without approaches. **C29** an airport for an en route waypoint, as the trainer's plans.
 */
export function approachWorld() {
    const bae = testDatabase().find(f => f.icaoStruct.ident === 'BAE' && f.icaoStruct.type === 'V')!;

    const kugnBase = airport('KUGN', 42.4222, -87.8679, {name: 'WAUKEGAN NATIONAL', city: 'WAUKEGAN, Illinois', runwayHeading: 50});
    const ug = ndb('UG', 42.4628, -87.8170, {frequencyKHz: 379, name: 'WAUKE'});
    const rw23 = runwayFix(kugnBase, '23');
    const rw05 = runwayFix(kugnBase, '05');
    const leesr = intersection('LEESR', 42.3300, -87.9800);
    const ff05 = intersection('FF05', 42.3800, -87.9250);
    const wauke = intersection('WAUKE', 42.5000, -87.7800);
    const kugn = withProcedures(kugnBase, {
        approaches: [
            approach({
                type: ApproachType.APPROACH_TYPE_NDB, runway: '23', name: 'NDB 23',
                transitions: [{name: 'UG', legs: [Leg.IF(ug, FixTypeFlags.IAF)]}],
                final: [Leg.IF(ug, FixTypeFlags.FAF), Leg.TF(rw23, FixTypeFlags.MAP)],
                missed: [Leg.CA(230), Leg.DF(ug), Leg.HM(ug, 230)],
            }),
            approach({
                type: ApproachType.APPROACH_TYPE_RNAV, runway: '05', name: 'RNAV 05',
                transitions: [{name: 'LEESR', legs: [Leg.IF(leesr, FixTypeFlags.IAF)]}],
                final: [Leg.TF(ff05, FixTypeFlags.FAF), Leg.TF(rw05, FixTypeFlags.MAP)],
                missed: [Leg.DF(wauke), Leg.HM(wauke, 50)],
            }),
        ],
    });

    const kmkeBase = withDesignators(airport('KMKE', 42.9472, -87.8966, {
        name: 'GENERAL MITCHELL INTL', city: 'MILWAUKEE, Wisconsin', runways: [{heading: 10, lengthFt: 9690}, {heading: 70, lengthFt: 8012}],
    }), [[LEFT, RIGHT], [RIGHT, LEFT]]);
    const mk = ndb('MK', 42.8600, -87.9200, {frequencyKHz: 375});
    const gm = ndb('GM', 42.9200, -87.9900, {frequencyKHz: 242});
    const rw01l = runwayFix(kmkeBase, '01L');
    const rw07r = runwayFix(kmkeBase, '07R');
    const kmke = withProcedures(kmkeBase, {
        approaches: [
            approach({
                type: ApproachType.APPROACH_TYPE_NDB, runway: '01L', name: 'NDB 01L',
                transitions: [{name: 'MK', legs: [Leg.IF(mk, FixTypeFlags.IAF)]}],
                final: [Leg.IF(mk, FixTypeFlags.FAF), Leg.TF(rw01l, FixTypeFlags.MAP)],
                missed: [Leg.DF(bae), Leg.HM(bae, 10)],
            }),
            approach({
                type: ApproachType.APPROACH_TYPE_NDB, runway: '07R', name: 'NDB 07R',
                transitions: [{name: 'GM', legs: [Leg.IF(gm, FixTypeFlags.IAF)]}],
                final: [Leg.IF(gm, FixTypeFlags.FAF), Leg.TF(rw07r, FixTypeFlags.MAP)],
                missed: [Leg.DF(bae), Leg.HM(bae, 70)],
            }),
        ],
    });

    const kauwBase = airport('KAUW', dm(44, 55.57), -dm(89, 37.62), {name: 'WAUSAU DOWNTOWN', city: 'WAUSAU, Wisconsin', runwayHeading: 120});
    const auw: VorFacility = vor('AUW', dm(44, 50.87), -dm(89, 35.68), {frequencyMHz: 116.8, name: 'WAUSAU'});
    const onArc = (radial: number) => pointFrom(auw, radial, 21);
    const d104u = intersection('D104U', onArc(104).lat, onArc(104).lon, {airport: 'KAUW'});
    const d271u = intersection('D271U', onArc(271).lat, onArc(271).lon, {airport: 'KAUW'});
    const cf12 = intersection('CF12', onArc(300).lat, onArc(300).lon, {airport: 'KAUW'});
    const henniAt = pointFrom(auw, 300, 7);
    const henni = intersection('HENNI', henniAt.lat, henniAt.lon);
    const ma12 = intersection('MA12', kauwBase.lat, kauwBase.lon, {airport: 'KAUW'});
    const arcTo = (fromRadial: number, turn: LegTurnDirection) => Leg.AF(cf12, auw, {radiusNm: 21, fromRadial, toRadial: 300, turn});
    const circling = (type: ApproachType, suffix: string) => approach({
        type, runway: '', suffix, name: `${suffix} CIRCLING`,
        final: [Leg.IF(cf12, FixTypeFlags.IAF), Leg.TF(henni, FixTypeFlags.FAF), Leg.TF(ma12, FixTypeFlags.MAP)],
        missed: [Leg.DF(auw), Leg.HM(auw, 120)],
    });
    const kauw = withProcedures(kauwBase, {
        approaches: [
            approach({
                type: ApproachType.APPROACH_TYPE_VORDME, runway: '12', name: 'VOR/D 12',
                transitions: [
                    {name: 'D104U', legs: [Leg.IF(d104u, FixTypeFlags.IAF), arcTo(104, LegTurnDirection.Left)]},
                    {name: 'D271U', legs: [Leg.IF(d271u, FixTypeFlags.IAF), arcTo(271, LegTurnDirection.Right)]},
                    {name: 'HENNI', legs: [Leg.IF(henni, FixTypeFlags.IAF)]},
                ],
                final: [Leg.IF(cf12), Leg.TF(henni, FixTypeFlags.FAF), Leg.TF(ma12, FixTypeFlags.MAP)],
                missed: [Leg.DF(auw), Leg.HM(auw, 120)],
            }),
            circling(ApproachType.APPROACH_TYPE_NDB, 'B'),
            circling(ApproachType.APPROACH_TYPE_VOR, 'A'),
        ],
    });

    const kenwBase = airport('KENW', 42.5953, -87.9278, {name: 'KENOSHA REGIONAL', city: 'KENOSHA, Wisconsin', runwayHeading: 250});
    const rw25 = runwayFix(kenwBase, '25');
    const enwia = intersection('ENWIA', 42.6200, -87.7600);
    const enwff = intersection('ENWFF', 42.6050, -87.8500);
    const kenw = withProcedures(kenwBase, {
        approaches: [approach({
            type: ApproachType.APPROACH_TYPE_RNAV, runway: '25', name: 'RNAV 25',
            transitions: [{name: 'ENWIA', legs: [Leg.IF(enwia, FixTypeFlags.IAF)]}],
            final: [Leg.TF(enwff, FixTypeFlags.FAF), Leg.TF(rw25, FixTypeFlags.MAP)],
        })],
    });

    const kracBase = airport('KRAC', 42.7613, -87.8139, {name: 'BATTEN INTL', city: 'RACINE, Wisconsin', runwayHeading: 40});
    const rw04 = runwayFix(kracBase, '04');
    const raciaAt = pointFrom(kracBase, 220, 10);
    const racia = intersection('RACIA', raciaAt.lat, raciaAt.lon);
    const racffAt = pointFrom(kracBase, 220, 5);
    const racff = intersection('RACFF', racffAt.lat, racffAt.lon);
    const krac = withProcedures(kracBase, {
        approaches: [approach({
            type: ApproachType.APPROACH_TYPE_RNAV, runway: '04', name: 'RNAV 04',
            transitions: [{name: 'RACIA', legs: [Leg.IF(racia, FixTypeFlags.IAF), Leg.HF(racia, 40)]}],
            final: [Leg.TF(racff, FixTypeFlags.FAF), Leg.TF(rw04, FixTypeFlags.MAP)],
        })],
    });

    const knoa = airport('KNOA', 43.3000, -88.0000, {name: 'NO APPROACH FIELD'});
    const c29 = airport('C29', dm(43, 6.95), -dm(89, 31.87), {name: 'MIDDLETON MUNI', city: 'MIDDLETON, Wisconsin'});

    return {
        bae, kugn, ug, rw23, rw05, leesr, ff05, wauke, kmke, mk, gm, rw01l, rw07r,
        kauw, auw, d104u, d271u, cf12, henni, ma12, kenw, rw25, enwia, enwff, krac, rw04, racia, racff, knoa, c29,
        /** Every facility of the world but BAE, which testDatabase() holds: add them to it */
        facilities: [
            kugn, ug, rw23, rw05, leesr, ff05, wauke, kmke, mk, gm, rw01l, rw07r,
            kauw, auw, d104u, d271u, cf12, henni, ma12, kenw, rw25, enwia, enwff, krac, rw04, racia, racff, knoa, c29,
        ] as Facility[],
    };
}

/**
 * The legs of an approach as the unit converts them (the core's SidStar, `props.sidstar`), as APT 8 would load them
 * @param airport the airport, with its approaches (approachWorld)
 * @param name the approach's name in the navdata (`NDB 23`)
 * @param transition the name of the transition, null for none
 */
export async function approachLegs(props: PageProps, airport: AirportFacility, name: string, transition: string | null): Promise<KLNFlightplanLeg[]> {
    const app = airport.approaches.find(a => a.name === name);
    if (app === undefined) {
        throw new Error(`approachLegs: ${airport.icaoStruct.ident} has no approach ${name}`);
    }
    const iaf = transition === null ? null : app.transitions.find(t => t.name === transition);
    if (iaf === undefined) {
        throw new Error(`approachLegs: ${name} has no transition ${transition}`);
    }
    return props.sidstar.getKLNApproachLegList(airport, app, iaf);
}

/**
 * Puts an approach into FPL 0 without APT 8: its converted legs (approachLegs) inserted one by one by the core's
 * `Flightplan.insertLeg`, in one batch, so that the plan publishes once, and counted as an edit, after which the engine
 * activates the nearest leg (#551)
 * @param at the index of FPL 0 the approach goes in front of: the airport's, or the end by default
 * @returns the legs inserted
 */
export async function setApproach(props: PageProps, airport: AirportFacility, name: string, transition: string | null,
                                  at?: number): Promise<KLNFlightplanLeg[]> {
    const legs = await approachLegs(props, airport, name, transition);
    const fpl = props.memory.flightplans[0];
    const start = at ?? fpl.getLegs().length;
    fpl.startBatchInsert();
    legs.forEach((leg, i) => fpl.insertLeg(start + i, leg));
    fpl.finishBatchInsert();
    return legs;
}

/**
 * Shows APT 8 of the airport by the knobs with the cursor off, the airport made the APT type's waypoint as a waypoint
 * called up is (WaypointPage.showWaypoint)
 * @returns the page
 */
export async function showApt8(unit: HeadlessUnit, airport: AirportFacility): Promise<Apt8Page> {
    await showPage(unit, 'APT', 8);
    const page = mainPage(unit).getPage() as Apt8Page;
    page.showWaypoint(airport);
    await unit.ticks();
    return page;
}

/**
 * Loads an approach by the front panel, as a pilot does (5-5): APT 8 of the airport (showApt8), CRSR, the outer knob to
 * the approach, ENT; on the IAF list the outer knob to the IAF and ENT; ENT on `ADD TO FPL 0?`, and ENT on the replace
 * question when FPL 0 holds an approach. A question for room stays for the test to answer
 * @param approachNumber the approach's number on APT 8, from 1
 * @param iafNumber the IAF's number on the IAF list, from 1, for an approach with two transitions or more
 * @throws Error when a step does not show where the panel expects it
 */
export async function loadApproachByPanel(unit: HeadlessUnit, airport: AirportFacility, approachNumber: number,
                                          iafNumber?: number): Promise<void> {
    await showApt8(unit, airport);
    const step = async (keys: () => void, expected: abstract new (...args: never[]) => unknown, what: string) => {
        keys();
        await unit.ticks();
        if (!(mainPage(unit).getPage() instanceof expected)) {
            throw new Error(`loadApproachByPanel: ${what} does not show`);
        }
    };
    unit.panel.crsr();
    unit.panel.outer(approachNumber - 1);
    if (iafNumber !== undefined) {
        await step(() => unit.panel.ent(), ApproachIafPage, 'the IAF list');
        unit.panel.outer(iafNumber - 1);
    }
    await step(() => unit.panel.ent(), ApproachPreviewPage, 'the preview');
    unit.panel.ent();
    await unit.ticks();
    if (mainPage(unit).getPage() instanceof ApproachReplacePage) {
        unit.panel.ent();
        await unit.ticks();
    }
}

/**
 * Deletes the approach of FPL 0 by the front panel, as a pilot does (5-9): FPL 0, CRSR, the outer knob to the header,
 * CLR to `DELETE APPR?` and ENT. The cursor is turned off again after it
 * @throws Error when the header or its question does not show where the panel expects it
 */
export async function deleteApproachByPanel(unit: HeadlessUnit): Promise<void> {
    await showPage(unit, 'FPL', 0);
    unit.panel.crsr();
    await unit.ticks();
    //From cell 8: cell 7 has the middle piece of the leg symbol while the leg into the approach is active (#655)
    const onHeader = () => unit.screen.text().some(row => row.substring(8) === 'CHANGE APPR?   ');
    for (let i = 0; i < 20 && !onHeader(); i++) {
        unit.panel.outer(-1);
        await unit.ticks();
    }
    for (let i = 0; i < 40 && !onHeader(); i++) {
        unit.panel.outer(1);
        await unit.ticks();
    }
    if (!onHeader()) {
        throw new Error('deleteApproachByPanel: the header does not show CHANGE APPR?');
    }
    unit.panel.clr();
    await unit.ticks();
    if (!unit.screen.text().some(row => row.substring(8) === 'DELETE APPR?   ')) {
        throw new Error('deleteApproachByPanel: DELETE APPR? does not show');
    }
    unit.panel.ent();
    await unit.ticks();
    unit.panel.crsr();
    await unit.ticks();
}
