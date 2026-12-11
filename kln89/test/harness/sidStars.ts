import {AirportFacility, AirportRunway, Facility, LegTurnDirection, Procedure, RunwayUtils, VorFacility} from '@microsoft/msfs-sdk';
import {KLNFlightplanLeg, KLNLegType} from '@klncore/data/flightplan/Flightplan';
import {SidStar} from '@klncore/data/navdata/SidStar';
import {intersection} from '@klncore/testing/navdata/builders';
import {pointFrom} from '@klncore/testing/navdata/geometry';
import {Leg, sid, star, withProcedures} from '@klncore/testing/navdata/procedures';
import {PageProps} from '../../src/pages/Page';
import {Apt7Page} from '../../src/pages/Apt7Page';
import {SidStarPreviewPage, SidStarRunwayPage, SidStarTransitionPage} from '../../src/pages/SidStarSteps';
import {ProcedureStepPage} from '../../src/pages/ProcedureStepPage';
import {approachWorld} from './approaches';
import {HeadlessUnit} from './boot';
import {mainPage} from './pages';
import {showPage} from './waypointPages';

/**
 * The SIDs and STARs of the tests of session 20 (design of session 20, section 11), on the world of the approaches
 * (`approachWorld()`), whose airports and fixes it reuses: every airport it changes is a `withProcedures` copy that keeps
 * the approaches. The positions are plausible places around Milwaukee and Waukegan, not the trainer's (they are not
 * known). The trainer's names and routes of KMKE `TRUDO1` are its own (the trainer, 2026-12-11, section 1); the rest is
 * a call of the design. Not added to `testDatabase()`; fresh objects on every call.
 *
 * - **KMKE** arrivals: `TRUDO1`, a route to each of the runways 01L (`TRUDO VEENA MATRU BUKKI CAPPY`, which ends south of
 *   `MK`, so that one plan flies it into `NDB 01L`), 07R (`TRUDO VEENA BONOT TEELS`), 19R and 25L, no transition and no
 *   common legs; and `RYDER4`, two transitions (`RBELL` with a DME arc of 20 NM around BAE, `KEEPR`) and no runway legs.
 *   Departures: `MKE5`, whose runway transitions 01L and 01R hold the same legs and so do 19L and 19R (`RW01B`, `RW19B`),
 *   with one transition `GEEBO`. The airport has the third runway 01R/19L for them.
 * - **KUGN** departures: `KENOS3`, runways 05 and 23 of different routes and the transitions `LEESR` and `WAUKE`; and
 *   `UGN7`, the SID that is flown: the one runway 05 and the one transition `DUBOK`, whose route has the fly-over fix
 *   `VOLON` and ends toward `TRUDO`. Arrivals: `UGN2`, so that the airport has both types (APT 7).
 * - **KRAC**: a SID `RAC7` and a STAR `RAC2` of which every leg is a heading (`CA`, `VM`), which the unit cannot fly
 *   (Review Focus 1); the core converts them to no legs and does not recognize them.
 * - **KNOA** without SIDs and STARs, as in the approach world.
 */
export function sidStarWorld() {
    const base = approachWorld();

    const trudo = intersection('TRUDO', 42.6000, -88.2000);
    const veena = intersection('VEENA', 42.6500, -88.1300);
    const matru = intersection('MATRU', 42.7000, -88.0600);
    const bukki = intersection('BUKKI', 42.7500, -88.0000);
    const cappy = intersection('CAPPY', 42.8000, -87.9300);
    const bonot = intersection('BONOT', 42.8500, -88.1000);
    const teels = intersection('TEELS', 42.9100, -88.0300);
    const rusen = intersection('RUSEN', 43.0300, -88.0500);
    const heman = intersection('HEMAN', 42.9800, -87.9500);

    const rbell = pointFrom(base.bae, 90, 20);
    const rbellFix = intersection('RBELL', rbell.lat, rbell.lon);
    const arcEnd = pointFrom(base.bae, 150, 20);
    const arcEndFix = intersection('D150K', arcEnd.lat, arcEnd.lon, {airport: 'KMKE'});
    const keepr = intersection('KEEPR', 43.2000, -88.4000);
    const ryder = intersection('RYDER', 42.8300, -88.0000);

    const geebo = intersection('GEEBO', 43.2000, -88.2000);
    const pewak = intersection('PEWAK', 43.1000, -88.0000);
    const hartl = intersection('HARTL', 43.0500, -87.9000);
    const briwy = intersection('BRIWY', 42.8000, -87.8500);

    const daren = intersection('DAREN', 42.4400, -87.8000);
    const morde = intersection('MORDE', 42.4000, -87.9500);
    const kenos = intersection('KENOS', 42.5000, -87.9500);
    const volon = intersection('VOLON', 42.4800, -87.9700);
    const dubok = intersection('DUBOK', 42.5600, -88.1500);

    const kmkeRunways: AirportRunway[] = [...base.kmke.runways, {
        ...base.kmke.runways[0],
        designatorCharPrimary: RunwayDesignator.RUNWAY_DESIGNATOR_RIGHT,
        designatorCharSecondary: RunwayDesignator.RUNWAY_DESIGNATOR_LEFT,
    } as AirportRunway];
    const kmkeBase = {...base.kmke, runways: kmkeRunways} as AirportFacility;
    const mke01 = () => [Leg.CA(10), Leg.TF(hartl)];
    const mke19 = () => [Leg.CA(190), Leg.TF(briwy)];
    const kmke = withProcedures(kmkeBase, {
        approaches: [...base.kmke.approaches],
        arrivals: [
            star('TRUDO1', {
                runways: [
                    {runway: '01L', legs: [Leg.TF(trudo), Leg.TF(veena), Leg.TF(matru), Leg.TF(bukki), Leg.TF(cappy)]},
                    {runway: '07R', legs: [Leg.TF(trudo), Leg.TF(veena), Leg.TF(bonot), Leg.TF(teels)]},
                    {runway: '19R', legs: [Leg.TF(trudo), Leg.TF(veena), Leg.TF(rusen)]},
                    {runway: '25L', legs: [Leg.TF(trudo), Leg.TF(veena), Leg.TF(heman)]},
                ],
            }),
            star('RYDER4', {
                transitions: [
                    {name: 'RBELL', legs: [Leg.IF(rbellFix), Leg.AF(arcEndFix, base.bae as VorFacility, {radiusNm: 20, fromRadial: 90, toRadial: 150, turn: LegTurnDirection.Right})]},
                    {name: 'KEEPR', legs: [Leg.IF(keepr), Leg.TF(ryder)]},
                ],
                common: [Leg.TF(ryder)],
            }),
        ],
        departures: [
            sid('MKE5', {
                runways: [
                    {runway: '01L', legs: mke01()}, {runway: '01R', legs: mke01()},
                    {runway: '19L', legs: mke19()}, {runway: '19R', legs: mke19()},
                ],
                common: [Leg.TF(pewak)],
                transitions: [{name: 'GEEBO', legs: [Leg.TF(geebo)]}],
            }),
        ],
    });

    const kugn = withProcedures(base.kugn, {
        approaches: [...base.kugn.approaches],
        departures: [
            sid('KENOS3', {
                runways: [
                    {runway: '05', legs: [Leg.TF(base.rw05), Leg.TF(daren)]},
                    {runway: '23', legs: [Leg.TF(base.rw23), Leg.TF(morde)]},
                ],
                common: [Leg.TF(kenos)],
                transitions: [{name: 'LEESR', legs: [Leg.TF(base.leesr)]}, {name: 'WAUKE', legs: [Leg.TF(base.wauke)]}],
            }),
            sid('UGN7', {
                runways: [{runway: '05', legs: [Leg.TF(base.rw05), Leg.TF(volon, 0, true)]}],
                common: [Leg.TF(kenos)],
                transitions: [{name: 'DUBOK', legs: [Leg.TF(dubok)]}],
            }),
        ],
        arrivals: [
            star('UGN2', {
                transitions: [{name: 'LEESR', legs: [Leg.IF(base.leesr)]}],
                common: [Leg.TF(base.ff05)],
            }),
        ],
    });

    const krac = withProcedures(base.krac, {
        approaches: [...base.krac.approaches],
        departures: [sid('RAC7', {runways: [{runway: '04', legs: [Leg.CA(40)]}], common: [Leg.VM(90)]})],
        arrivals: [star('RAC2', {common: [Leg.VM(220)]})],
    });

    const fixes = [
        trudo, veena, matru, bukki, cappy, bonot, teels, rusen, heman, rbellFix, arcEndFix, keepr, ryder,
        geebo, pewak, hartl, briwy, daren, morde, kenos, volon, dubok,
    ];
    const replaced = new Set<Facility>([base.kmke, base.kugn, base.krac]);
    return {
        ...base, kmke, kugn, krac,
        trudo, veena, matru, bukki, cappy, bonot, teels, rusen, heman, rbellFix, arcEndFix, keepr, ryder,
        geebo, pewak, hartl, briwy, daren, morde, kenos, volon, dubok,
        /** Every facility of the world but BAE, which testDatabase() holds: add them to it */
        facilities: [
            ...base.facilities.filter(f => !replaced.has(f)), kmke, kugn, krac, ...fixes,
        ] as Facility[],
    };
}

/**
 * The legs of a SID or STAR as the unit converts them (the core's SidStar, `props.sidstar`), as APT 7 would load them
 * @param airport the airport, with its procedures (sidStarWorld)
 * @param name the procedure's name in the navdata (`TRUDO1`)
 * @param runway the runway transition as the navdata names it (`01L`), null for none
 * @param transition the name of the en route transition, null for none
 */
export async function sidStarLegs(props: PageProps, airport: AirportFacility, name: string, type: KLNLegType.SID | KLNLegType.STAR,
                                  runway: string | null, transition: string | null): Promise<KLNFlightplanLeg[]> {
    const proc: Procedure | undefined = (type === KLNLegType.SID ? airport.departures : airport.arrivals).find(p => p.name === name);
    if (proc === undefined) {
        throw new Error(`sidStarLegs: ${airport.icaoStruct.ident} has no ${type === KLNLegType.SID ? 'SID' : 'STAR'} ${name}`);
    }
    const rwy = runway === null ? null : proc.runwayTransitions.find(r => RunwayUtils.getRunwayNameString(r.runwayNumber, r.runwayDesignation, true) === runway);
    if (rwy === undefined) {
        throw new Error(`sidStarLegs: ${name} has no runway ${runway}`);
    }
    const trans = transition === null ? null : proc.enRouteTransitions.find(t => t.name === transition);
    if (trans === undefined) {
        throw new Error(`sidStarLegs: ${name} has no transition ${transition}`);
    }
    return props.sidstar.getKLNProcedureLegList(airport, proc, type, rwy, trans);
}

/**
 * Shows APT 7 of the airport by the knobs with the cursor off, the airport made the APT type's waypoint as a waypoint
 * called up is (WaypointPage.showWaypoint), on the screen given: the pushed inner knob walks to it, as a pilot does
 * @param screen 0 for the first screen (the SIDs of an airport with both types), 1 for the second (its STARs)
 * @returns the page
 * @throws Error when the screen does not show
 */
export async function showApt7(unit: HeadlessUnit, airport: AirportFacility, screen: 0 | 1 = 0): Promise<Apt7Page> {
    await showPage(unit, 'APT', 7);
    const page = mainPage(unit).getPage() as Apt7Page;
    page.showWaypoint(airport);
    await unit.ticks();
    //The page may show the airport already, on its other screen
    const clicks = screen - page.currentPage;
    for (let i = 0; i < Math.abs(clicks); i++) {
        unit.panel.inner(Math.sign(clicks));
        await unit.ticks();
    }
    if (mainPage(unit).getPage() !== page || page.currentPage !== screen) {
        throw new Error(`showApt7: screen ${screen} of APT 7 does not show`);
    }
    return page;
}

/**
 * Loads a SID or STAR by the front panel, as a pilot does (5-30 to 5-32): APT 7 of the airport on the type's screen,
 * CRSR, the outer knob to the procedure, ENT, the runway or transition step when it shows, in the type's order, ENT on
 * `ADD TO FPL 0?`, and ENT on a replace or airport question. A room question (not a step page of the procedure) stays for
 * the test
 * @param number the procedure's number on the type's list, from 1
 * @param runwayNumber the entry of the runway step, from 1, for a procedure that asks the runway
 * @param transitionNumber the entry of the transition step, from 1, for a procedure that asks the transition
 * @throws Error when a step shows whose number is not given, or the preview does not show
 */
export async function loadSidStarByPanel(unit: HeadlessUnit, airport: AirportFacility, type: KLNLegType.SID | KLNLegType.STAR,
                                         number: number, runwayNumber?: number, transitionNumber?: number): Promise<void> {
    const bothTypes = airport.departures.some(p => SidStar.isProcedureRecognized(p)) && airport.arrivals.some(p => SidStar.isProcedureRecognized(p));
    await showApt7(unit, airport, bothTypes && type === KLNLegType.STAR ? 1 : 0);
    unit.panel.crsr();
    unit.panel.outer(number - 1);
    unit.panel.ent();
    await unit.ticks();
    for (let steps = 0; steps < 2; steps++) {
        const page = mainPage(unit).getPage();
        const choice = page instanceof SidStarRunwayPage ? runwayNumber : page instanceof SidStarTransitionPage ? transitionNumber : null;
        if (choice === null) {
            break;
        }
        if (choice === undefined) {
            throw new Error(`loadSidStarByPanel: the ${page instanceof SidStarRunwayPage ? 'runway' : 'transition'} step shows without its number`);
        }
        unit.panel.outer(choice - 1);
        unit.panel.ent();
        await unit.ticks();
    }
    if (!(mainPage(unit).getPage() instanceof SidStarPreviewPage)) {
        throw new Error('loadSidStarByPanel: the preview does not show');
    }
    unit.panel.ent();
    await unit.ticks();
    //The replace and the airport question are steps of the procedure under its header
    for (let questions = 0; questions < 2 && isQuestion(mainPage(unit).getPage()); questions++) {
        unit.panel.ent();
        await unit.ticks();
    }
}

/** A question after `ADD TO FPL 0?` under the procedure's header: a step page of the procedure other than its lists */
function isQuestion(page: unknown): boolean {
    return page instanceof ProcedureStepPage && !(page instanceof SidStarRunwayPage || page instanceof SidStarTransitionPage
        || page instanceof SidStarPreviewPage);
}
