import {BoundaryType, Facility, FixTypeFlags, LegTurnDirection} from '@microsoft/msfs-sdk';
import {distanceNm, LatLon, pointFrom} from '@klncore/testing/flight/geo';
import {airspace} from '@klncore/testing/navdata/airspaces';
import {airport, intersection, ndb, vor} from '@klncore/testing/navdata/builders';
import {approach, Leg, sid, star, withProcedures} from '@klncore/testing/navdata/procedures';

/** Where the default navdata lies: the South Pacific, far beyond the 200 NM nearest search and the 1000 NM reference VOR search of every test position */
export const DEFAULT_NAVDATA_POSITION = {lat: -45, lon: -150};

/**
 * One airport, VOR, NDB and intersection that bootUnit adds to every world (BootOptions.defaultNavdata), because a real
 * unit always has a database: without them, the APT, VOR, NDB and INT pages of a world that lacks the type post NO APT
 * WPTS, NO VOR WPTS, ... on the status line, a state no real unit shows. There is no user waypoint: NO SUP WPTS is real.
 *
 * The idents start with ZZ, so they sort after the idents tests use: the scan lists are in ident order, and the APT, VOR,
 * NDB and INT pages open on the first entry. A test ident that sorts after its type's default would put the default
 * first; bootUnit only refuses an exact clash. The idents are unique across the types, so no DUPLICATE page appears.
 * They lie far from every test position, so the nearest lists, the maps and the INT reference VOR are unchanged.
 */
export function defaultNavdata(): Facility[] {
    const {lat, lon} = DEFAULT_NAVDATA_POSITION;
    return [
        airport('ZZXA', lat, lon),
        vor('ZZV', lat, lon + 0.1),
        ndb('ZZN', lat, lon + 0.2),
        intersection('ZZXIN', lat, lon + 0.3),
    ];
}

/**
 * The world many tests use: KAAA (47.0, 8.0), the VOR ABC (47.5, 8.9) and KBBB (48.2, 9.2). The legs are 47.5 NM
 * (course 050°) and 43.8 NM (course 016°), a left turn of 34.4° at ABC (measured with geo.ts). Fresh objects on every
 * call, so a test may change them.
 */
export function standardRoute() {
    return {kaaa: airport('KAAA', 47.0, 8.0), abc: vor('ABC', 47.5, 8.9), kbbb: airport('KBBB', 48.2, 9.2)};
}

/**
 * An RNAV approach to KPRC (47.0, 8.0) from the north, final course 180: IAFAA 10 NM and IFAAA 5 NM north of the FAF,
 * the FAF FAFAA 5 NM north of the MAP, a step-down fix SDFAA 2.5 NM north of the MAP, the MAP MAPAA at the airport, and
 * an enroute fix ENRAA 60 NM north of KPRC. Unlike the IAF = FAF worlds of ModeController.test.ts and HEvents.test.ts
 * (#129), the FAF is a fix of its own here, and the step-down fix lets a test check that APR does not come back past the
 * FAF. Store [enraa, kprc] in FPL 0 and load the approach with unit.panel.loadProcedure('APT 8'). Fresh objects on
 * every call. `center` moves KPRC and the whole world with it.
 */
export function approachWorld(center: LatLon = {lat: 47.0, lon: 8.0}) {
    const kprcBase = airport('KPRC', center.lat, center.lon);
    const mapaa = intersection('MAPAA', center.lat, center.lon);
    const at = (nmNorthOfMap: number) => pointFrom(mapaa, 0, nmNorthOfMap);
    const fafaa = intersection('FAFAA', at(5).lat, at(5).lon);
    const sdfaa = intersection('SDFAA', at(2.5).lat, at(2.5).lon);
    const ifaaa = intersection('IFAAA', at(10).lat, at(10).lon);
    const iafaa = intersection('IAFAA', at(15).lat, at(15).lon);
    const enraa = intersection('ENRAA', at(60).lat, at(60).lon);
    const kprc = withProcedures(kprcBase, {
        approaches: [approach({
            type: ApproachType.APPROACH_TYPE_RNAV, runway: '18',
            transitions: [{name: 'IAFAA', legs: [Leg.IF(iafaa, FixTypeFlags.IAF), Leg.TF(ifaaa)]}],
            final: [Leg.IF(ifaaa), Leg.TF(fafaa, FixTypeFlags.FAF), Leg.TF(sdfaa), Leg.TF(mapaa, FixTypeFlags.MAP)],
        })],
    });
    return {
        kprc, enraa, iafaa, ifaaa, fafaa, sdfaa, mapaa,
        /** Every facility the world needs, for bootUnit({facilities}) */
        facilities: [kprc, enraa, iafaa, ifaaa, fafaa, sdfaa, mapaa],
        /** The point nm NM north of KPRC on the final course line */
        north: (nm: number) => pointFrom(kprcBase, 0, nm),
    };
}

/**
 * KPRC of approachWorld() with invented SIDs and STARs to the east of it, and every fix the procedures use. FPL 0 stays
 * empty and the aircraft is 40 NM north of KPRC, so the APT pages open on KPRC (the nearest airport) and the unit asks to
 * add KPRC on LOAD IN FPL. KPRC and ENRAA are the first two facilities. Fresh objects on every call.
 * - a SID has the runway transitions 09 and 27L, the common leg to SIDAB and the enroute transitions TRNAA and TRNAB;
 * - ARR1 has no transition and no runway transition; ARR2 has the transitions TRNAA and TRNAB and the runways 09 and 27L.
 * - 09 flies to SIDAA and 27L to SIDAC, so the unit tells the two runways apart and asks for one (#409).
 */
export function sidStarWorld(o: { sids: string[], stars: boolean, rf?: boolean }) {
    const w = approachWorld();
    const east = (nm: number) => pointFrom(w.mapaa, 90, nm);
    const sidaa = intersection('SIDAA', east(8).lat, east(8).lon);
    const sidab = intersection('SIDAB', east(20).lat, east(20).lon);
    const sidac = intersection('SIDAC', east(12).lat, east(12).lon);
    const trnaa = intersection('TRNAA', east(30).lat, east(30).lon);
    const trnab = intersection('TRNAB', east(35).lat, east(35).lon);
    const departures = o.sids.map(name => sid(name, {
        runways: [{runway: '09', legs: [Leg.CA(90), Leg.DF(sidaa)]}, {runway: '27L', legs: [Leg.CA(270), Leg.DF(sidac)]}],
        common: [Leg.TF(sidab)],
        transitions: [{name: 'TRNAA', legs: [Leg.TF(trnaa)]}, {name: 'TRNAB', legs: [Leg.TF(trnab)]}],
    }));
    const arrivals = o.stars ? [
        star('ARR1', {common: [Leg.IF(trnaa), Leg.TF(sidab)]}),
        star('ARR2', {
            transitions: [{name: 'TRNAA', legs: [Leg.IF(trnaa)]}, {name: 'TRNAB', legs: [Leg.IF(trnab)]}],
            common: [Leg.TF(sidab)],
            runways: [{runway: '09', legs: [Leg.TF(sidaa)]}, {runway: '27L', legs: [Leg.TF(sidac)]}],
        }),
    ] : [];
    if (o.rf) {
        // A procedure with an RF leg is one the unit leaves out (SidStar.isProcedureRecognized); it stands first in the data
        departures.unshift(sid('DEPRF', {runways: [{runway: '09', legs: [Leg.CA(90), Leg.RF(sidaa)]}], common: [Leg.TF(sidab)]}));
        arrivals.unshift(star('ARRRF', {common: [Leg.IF(trnaa), Leg.RF(sidab)]}));
    }
    const kprc = withProcedures(w.kprc, {approaches: [...w.kprc.approaches], departures, arrivals});
    return {facilities: [kprc, w.enraa, w.iafaa, w.ifaaa, w.fafaa, w.sdfaa, w.mapaa, sidaa, sidab, sidac, trnaa, trnab], position: w.north(40)};
}

/**
 * Four waypoints half a degree of latitude apart on one meridian, 10 E: the airport KAAA (47.0 N), the VOR ABC (47.5 N),
 * the intersection DEF (48.0 N) and the airport KBBB (48.5 N). Every leg is about 30 NM long (30.05 NM on the unit's
 * sphere, geo.ts), so an aircraft that flies north at a ground speed of 120 kt takes 15 minutes per leg. East longitudes
 * of 10 and more keep the coordinate rows clear of the zero of #230. Fresh objects on every call.
 */
export function dtWorld() {
    return {
        kaaa: airport('KAAA', 47.0, 10.0),
        abc: vor('ABC', 47.5, 10.0),
        def: intersection('DEF', 48.0, 10.0),
        kbbb: airport('KBBB', 48.5, 10.0),
    };
}

/**
 * The world of the CTR pages (the Center airspaces along a route): the airports KAAA (40 N), KBBB (45 N) and KCCC (50 N)
 * 5 degrees apart on 100 W, and three Center airspaces stacked south to north along the same meridian that share their
 * boundaries at 42.75 N and 47.75 N. The VOR BGD lies half a degree north of the first boundary and GCK half a degree
 * north of the second, so each is the closest VOR to its crossing. The Centers are named after the idents
 * KZFW, KZAB and KZDV, and each carries a frequency: OTH 2 throws without one, and selectPage may pass OTH 2.
 *
 * The legs of a plan through the airports should be 300 NM long, as KAAA to KBBB is: the route search splits a leg and
 * searches circles of about 75 NM radius at 0, 75 and 225 NM along it, so each Center is met by a search whose center
 * lies inside it. (Until #102 was fixed, a Center that the shared search session first returned from outside it was
 * dropped for good, which the long legs hid.) Fresh objects on every call, airspaces included.
 */
export function centerWorld() {
    /** A box of Center airspace from latitude s to n and longitude w to e, as [lat, lon] corners */
    const box = (s: number, n: number, w: number, e: number): [number, number][] => [[n, w], [n, e], [s, e], [s, w]];
    return {
        kaaa: airport('KAAA', 40.0, -100.0),
        kbbb: airport('KBBB', 45.0, -100.0),
        kccc: airport('KCCC', 50.0, -100.0),
        bgd: vor('BGD', 43.25, -100.0),
        gck: vor('GCK', 48.25, -100.0),
        centers: [
            airspace('KZFW TEST', BoundaryType.Center, box(38, 42.75, -102, -98), {frequencyMHz: 120.0}),
            airspace('KZAB TEST', BoundaryType.Center, box(42.75, 47.75, -102, -98), {frequencyMHz: 121.0}),
            airspace('KZDV TEST', BoundaryType.Center, box(47.75, 52, -102, -98), {frequencyMHz: 122.0}),
        ],
    };
}

/**
 * The leg world of the NAV 3 and NAV 4 pages and the Super NAV 5 selectors: an invented KDDD (47.0 N, 9.0 E), KAAA
 * 200 NM west of it on the great circle that leaves KDDD on 270 true, and KEEE 30 NM east of KDDD on 090, so that the
 * leg KAAA to KDDD is not the last one (the last leg: Nav3Esa.test.ts). FPL 0 is KAAA, KDDD, KEEE (store it with
 * savedFlightplan(0, [kaaa, kddd, keee])); an eastbound aircraft on the first leg has KDDD active. `west(nm)` is the
 * point nm NM west of KDDD on that line. Fresh objects on every call.
 */
export function legWorld() {
    const kddd = airport('KDDD', 47.0, 9.0);
    const at = (bearing: number, nm: number) => pointFrom(kddd, bearing, nm);
    return {
        kddd,
        kaaa: airport('KAAA', at(270, 200).lat, at(270, 200).lon),
        keee: airport('KEEE', at(90, 30).lat, at(90, 30).lon),
        west: (nm: number) => at(270, nm),
    };
}

/**
 * A variation model for BootOptions.magvar: `degrees` east (negative: west) within 1 NM of `place`, 0 everywhere else.
 * It makes the variation at a waypoint differ from the one at the aircraft, which a uniform model cannot.
 */
export function variationNear(place: LatLon, degrees: number): (lat: number, lon: number) => number {
    return (lat, lon) => distanceNm({lat, lon}, place) < 1 ? degrees : 0;
}

/**
 * The DME arc of arcWorld in a STAR or a SID instead of an approach (#509, #603): KPRC carries ARCS1 with one transition
 * (ARCBG, the left arc of 10 NM around ABC to ARCEN, then FAFAA) and no approach. With `lead` the waypoint WPTAA, 25 NM west
 * of ABC, is in front of ARCBG, so that the arc does not begin the procedure. Store [kprc] in FPL 0 and load the
 * procedure with unit.panel.loadProcedure('APT 7'). Fresh objects on every call.
 */
export function arcStarWorld(o: { lead?: boolean, type?: 'STAR' | 'SID' } = {}) {
    const abc = vor('ABC', 47.3, 8.3);
    const at = (bearing: number, nm: number) => pointFrom(abc, bearing, nm);
    const wptaa = intersection('WPTAA', at(270, 25).lat, at(270, 25).lon);
    const arcbg = intersection('ARCBG', at(270, 10).lat, at(270, 10).lon);
    const arcen = intersection('ARCEN', at(180, 10).lat, at(180, 10).lon);
    const fafaa = intersection('FAFAA', 47.1, 8.7);
    const transitions = [{
        name: 'ARCBG', legs: [
            ...(o.lead ? [Leg.IF(wptaa), Leg.TF(arcbg)] : [Leg.IF(arcbg)]),
            Leg.AF(arcen, abc, {radiusNm: 10, fromRadial: 270, toRadial: 180, turn: LegTurnDirection.Left}),
            Leg.TF(fafaa),
        ],
    }];
    const kprc = withProcedures(airport('KPRC', 47.0, 8.0),
        o.type === 'SID' ? {departures: [sid('ARCS1', {transitions})]} : {arrivals: [star('ARCS1', {transitions})]});
    return {
        abc, at, wptaa, arcbg, arcen, fafaa, kprc,
        /** Every facility the world needs, for bootUnit({facilities}) */
        facilities: [kprc, abc, wptaa, arcbg, arcen, fafaa],
    };
}

/**
 * A DME arc world: the VOR ABC (47.3 N, 8.3 E, its own variation 0) with a left arc of 10 NM around it from the 270
 * to the 180 radial through the south-west, from ARCBG to ARCEN, then FAFAA (47.1, 8.7) and the MAP MAPAA (47.0, 8.7),
 * in an RNAV approach to runway 27 of KPRC (47.0, 8.0) with the transition ARCBG. `at(bearing, nm)` is the point nm NM
 * from ABC on that true bearing, so `at(225, 10)` is on the arc. Store [kprc] in FPL 0 and load the approach with
 * unit.panel.loadProcedure('APT 8'); the arc is the active leg then. With `lead` the IAF is WPTAA, 25 NM west of ABC, in
 * front of ARCBG, so that the arc does not begin the approach. `startNm` is the distance of ARCBG from ABC (default 10,
 * on the circle), and `startRadial` its radial, with the arc published from the 270 radial all the same. Fresh objects on
 * every call.
 */
export function arcWorld(o: { lead?: boolean, startNm?: number, startRadial?: number } = {}) {
    const abc = vor('ABC', 47.3, 8.3);
    const at = (bearing: number, nm: number) => pointFrom(abc, bearing, nm);
    const start = at(o.startRadial ?? 270, o.startNm ?? 10);
    const arcbg = intersection('ARCBG', start.lat, start.lon);
    const arcen = intersection('ARCEN', at(180, 10).lat, at(180, 10).lon);
    const fafaa = intersection('FAFAA', 47.1, 8.7);
    const mapaa = intersection('MAPAA', 47.0, 8.7);
    const wptaa = intersection('WPTAA', at(270, 25).lat, at(270, 25).lon);
    const kprc = withProcedures(airport('KPRC', 47.0, 8.0), {
        approaches: [approach({
            type: ApproachType.APPROACH_TYPE_RNAV, runway: '27',
            transitions: [{
                name: 'ARCBG', legs: [
                    ...(o.lead ? [Leg.IF(wptaa, FixTypeFlags.IAF), Leg.TF(arcbg)] : [Leg.IF(arcbg, FixTypeFlags.IAF)]),
                    Leg.AF(arcen, abc, {radiusNm: 10, fromRadial: 270, toRadial: 180, turn: LegTurnDirection.Left}),
                    Leg.TF(fafaa, FixTypeFlags.FAF),
                ],
            }],
            final: [Leg.TF(mapaa, FixTypeFlags.MAP)],
        })],
    });
    return {
        abc, at, arcbg, arcen, fafaa, mapaa, kprc,
        /** Every facility the world needs, for bootUnit({facilities}) */
        facilities: [kprc, abc, ...(o.lead ? [wptaa] : []), arcbg, arcen, fafaa, mapaa],
    };
}
