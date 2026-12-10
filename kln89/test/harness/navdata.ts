import {
    AirportFacility, AirportPrivateType, AirportRunway, ApproachProcedure, Facility, FacilityFrequency, FacilityFrequencyType, ICAO,
    RnavTypeFlags, RunwayLightingType, RunwaySurfaceType, VorType,
} from '@microsoft/msfs-sdk';
import {airport, intersection, ndb, vor} from '@klncore/testing/navdata/builders';

/** Degrees and minutes as decimal degrees: dm(43, 7.01) is N 43 07.01' (negate for south and west) */
function dm(degrees: number, minutes: number): number {
    return degrees + minutes / 60;
}

/**
 * Approaches of the types given, as a reader of the airport's list sees them: a name and the type (APT 3), and the rest
 * of a circling approach without legs, lettered from A, so that APT 8 lists the types it recognizes
 */
function approaches(...types: number[]): ApproachProcedure[] {
    return types.map((approachType, i) => ({
        name: 'APPROACH', approachType, runway: '', approachSuffix: String.fromCharCode(65 + i), runwayNumber: 0,
        runwayDesignator: RunwayDesignator.RUNWAY_DESIGNATOR_NONE, rnavTypeFlags: RnavTypeFlags.LNAV, rnpAr: false,
        missedApproachRnpAr: false, transitions: [], finalLegs: [], missedLegs: [],
    }) as unknown as ApproachProcedure);
}

/** A frequency of an airport as the sim gives it: the type, the frequency in MHz and the name */
function frequency(type: FacilityFrequencyType, freqMHz: number, name: string = ''): FacilityFrequency {
    return {icao: '', icaoStruct: ICAO.emptyValue(), name, freqMHz, freqBCD16: 0, type} as FacilityFrequency;
}

/** The airport with what the builder does not set changed on its runways, one change for each runway in its order */
function withRunways(facility: AirportFacility, changes: Partial<AirportRunway>[]): AirportFacility {
    const runways = facility.runways.map((runway, i) => ({...runway, ...changes[i]}) as AirportRunway);
    return {...facility, runways} as AirportFacility;
}

const LEFT = RunwayDesignator.RUNWAY_DESIGNATOR_LEFT;
const RIGHT = RunwayDesignator.RUNWAY_DESIGNATOR_RIGHT;

/**
 * The test database of the waypoint pages: the names the tests of the KLN 89's waypoint pages use. HOME (pages.ts) is
 * N 47 E 8. Add to it rather than building facilities in a test.
 *
 * - The VORs of the database in their scan order: BAE, BAL, BZ, KLO, TRA, ZUE. KLO is the nearest VOR to HOME.
 * - A localizer ILS and a TACAN TAC lie nearer to HOME than KLO, but no VOR page and no nearest VOR may find them
 *   (DatabaseVor.isInDatabase, the filter of NearestVor).
 * - The NDB BZ twice: the one in region LS is the nearer to HOME, the one in ED the farther.
 * - The intersection BADAN lies near KLO, with TRA the second nearest VOR; ADAME lies near TRA. 02OBK is the first
 *   entry of the intersection list.
 * - The variation of a VOR is given as the sim stores it, west positive (VorOptions.magneticVariation).
 * - The NDB KLO, far from HOME in region LW (the KLN 89's own abbreviation MCD), shares its ident with the VOR.
 * - The airports in their scan order: KAIG, KFWA, KHEL, KHML, KHPV, KLIT, KPRV, LWSK, YSRI. KLIT is the trainer's
 *   example of APT 1 (ADAMS FIELD, LITTLE ROCK, Arkansas, 263 ft); KFWA's name is shortened by the rules of 3-26; YSRI
 *   (south and east, Australia) is military, KPRV private; KHEL, KHML and KHPV are heliports (no runway, the SDK's class
 *   HeliportOnly, as the sim marks one), KHML military and KHPV private too; LWSK in region LW is in Macedonia (MCD).
 *   Every one sorts after KAIG, so the fill-in of K stays KAIG; that of KL is KLIT. KLIT has an ILS and an RNAV
 *   approach, YSRI a VOR approach, the others none (APT 3).
 * - After YSRI, so that the scans and fill-ins above stay: ZBAA, ZSSS, ZYTL (APT 4 and APT 5). ZBAA has seven runways,
 *   given in no order, with each surface word, lighting and designators, and seven comm frequencies (one HF, an AFIS,
 *   an FSS) with an ILS frequency (type 0) among them; ZSSS one runway 14-32 of 3300 ft at a heading of 144 true, and
 *   three frequencies; ZYTL two runways and only an ILS frequency. KLIT and the other airports have one runway of
 *   5000 ft and no frequency.
 * - Near HOME, for the nearest lists: the airports ZZHP (heliport, 0.6 NM), ZZAA (hard 5000 ft, 6 NM), ZZTF (turf, 12 NM)
 *   and ZZSH (hard 800 ft, 18 NM), and the intersections ZCD12 (a coded terminal point, 0.6 NM), ZNAMD (a named
 *   terminal fix, 2.4 NM) and ZNEAR (4.8 NM). The airports sort after ZYTL and the intersections after CANNE, so no scan
 *   or fill-in above changes. No VOR lies near HOME: ten VORs within 200 NM would change the VOR scans, so the tests of
 *   the lists build their own VORs.
 * - duplicateWaypoints() adds the five DUP of the Duplicate Waypoint page's scrolling; they are kept apart, because a
 *   VOR and an intersection more would change the scans and the matches the tests of the waypoint pages rely on.
 * - mapWaypoints() adds the waypoints of NAV 4's map around MAP_HOME, kept apart for the same reason.
 */
export function testDatabase(): Facility[] {
    return [
        vor('BAE', dm(43, 7.01), -dm(88, 17.06), {frequencyMHz: 116.40, magneticVariation: -2, name: 'BADGER'}),
        vor('BAL', 47.6, 7.15, {frequencyMHz: 113.20, region: 'LF', name: 'BALE'}),
        vor('BZ', 46.46, 11.33, {frequencyMHz: 112.50, region: 'LI', name: 'BOLZANO'}),
        vor('KLO', dm(47, 27.42), dm(8, 32.73), {frequencyMHz: 114.85, magneticVariation: -3, region: 'LS', name: 'KLOTEN'}),
        vor('TRA', dm(47, 41.37), dm(8, 26.22), {frequencyMHz: 114.30, magneticVariation: 2, region: 'LS', name: 'TRASADINGEN'}),
        vor('ZUE', 47.59, 8.82, {frequencyMHz: 110.05, region: 'LS', name: 'ZURICH EAST'}),
        vor('ILS', 47.02, 8.01, {frequencyMHz: 109.90, region: 'LS', type: VorType.ILS}),
        vor('TAC', 47.01, 8.02, {frequencyMHz: 108.00, region: 'LS', type: VorType.TACAN}),

        ndb('AIG', 45.15, -89.11, {frequencyKHz: 347, name: 'ANTIGO'}),
        ndb('BZ', 46.9, 7.6, {frequencyKHz: 330, region: 'LS'}),
        ndb('BZ', 48.6, 10.2, {frequencyKHz: 392, region: 'ED'}),
        ndb('9A', 40.1, -100.2, {frequencyKHz: 278}),
        ndb('KLO', 41.95, 21.6, {frequencyKHz: 375, region: 'LW'}),

        intersection('02OBK', 41.9, -87.9),
        intersection('ADAME', 47.72, 8.40, {region: 'LS'}),
        intersection('BADAN', 47.50, 8.45, {region: 'LS'}),
        intersection('BURNT', 43.5, -88.0),
        intersection('BV1', 44.0, -88.5),
        intersection('CANNE', 43.55, 7.0, {region: 'LF'}),
        intersection('ZCD12', 47.01, 8.0, {region: 'LS', airport: 'LSZH'}),
        intersection('ZNAMD', 47.04, 8.0, {region: 'LS', airport: 'LSZH'}),
        intersection('ZNEAR', 47.08, 8.0, {region: 'LS'}),

        airport('KAIG', 45.15, -89.11, {name: 'LANGLADE CO', city: 'ANTIGO'}),
        airport('KFWA', 40.98, -85.19, {name: 'FORT WAYNE INTERNATIONAL', city: 'FORT WAYNE, Indiana', region: 'K5', elevationFt: 815}),
        airport('KHEL', 44.36, -89.84, {name: 'RIVERVIEW HELIPORT', city: 'WISCONSIN RAPIDS, Wisconsin', region: 'K5', elevationFt: 1015, runways: []}),
        airport('KHML', 31.28, -85.71, {name: 'ARMY HELIPAD', city: 'FORT RUCKER, Alabama', region: 'K7', elevationFt: 301, runways: [], privateType: AirportPrivateType.Military}),
        airport('KHPV', 39.74, -104.99, {name: 'HOSPITAL HELIPAD', city: 'DENVER, Colorado', region: 'K2', elevationFt: 5280, runways: [], privateType: AirportPrivateType.Private}),
        airport('KLIT', dm(34, 43.74), -dm(92, 13.47), {
            name: 'ADAMS FIELD', city: 'LITTLE ROCK, Arkansas', region: 'K7', elevationFt: 263,
            approaches: approaches(ApproachType.APPROACH_TYPE_ILS, ApproachType.APPROACH_TYPE_RNAV),
        }),
        airport('KPRV', 30.5, -97.5, {name: 'BIG NORTH FIELD', city: 'ANYTOWN, Texas', region: 'K4', elevationFt: 704, privateType: AirportPrivateType.Private}),
        airport('LWSK', dm(41, 57.67), dm(21, 37.27), {name: 'SKOPJE', city: 'SKOPJE', region: 'LW', elevationFt: 781}),
        airport('YSRI', -dm(33, 36.0), dm(150, 46.83), {name: 'RAAF BASE RICHMOND', city: 'RICHMOND, New South Wales', region: 'YM', elevationFt: 67, privateType: AirportPrivateType.Military, approaches: approaches(ApproachType.APPROACH_TYPE_VOR)}),
        withRunways(airport('ZBAA', 40.08, 116.58, {
            name: 'CAPITAL', city: 'BEIJING', region: 'ZB', elevationFt: 116,
            runways: [
                {heading: 180, lengthFt: 12467, surface: RunwaySurfaceType.Concrete},
                {heading: 40, lengthFt: 8000, surface: RunwaySurfaceType.Grass},
                {heading: 180, lengthFt: 13000},
                {heading: 90, lengthFt: 10141},
                {heading: 140, lengthFt: 7500, surface: RunwaySurfaceType.Gravel},
                {heading: 100, lengthFt: 2500, surface: RunwaySurfaceType.WaterFSX},
                {heading: 120, lengthFt: 600, surface: RunwaySurfaceType.Dirt},
            ],
            frequencies: [
                frequency(FacilityFrequencyType.ATIS, 127.6, 'ATIS'),
                frequency(FacilityFrequencyType.None, 110.3, 'ILS 36R'),
                frequency(FacilityFrequencyType.Unicom, 122.8, 'BEIJING INFORMATION'),
                frequency(FacilityFrequencyType.Ground, 121.7, 'GROUND'),
                frequency(FacilityFrequencyType.Tower, 118.5, 'TOWER'),
                frequency(FacilityFrequencyType.Clearance, 121.95, 'DELIVERY'),
                frequency(FacilityFrequencyType.Approach, 120.3, 'APPROACH'),
                frequency(FacilityFrequencyType.FSS, 8.867, 'BEIJING RADIO'),
            ],
        }), [
            {lighting: RunwayLightingType.FullTime},
            {},
            {lighting: RunwayLightingType.Frequency, designatorCharPrimary: LEFT, designatorCharSecondary: RIGHT},
            {lighting: RunwayLightingType.PartTime, designatorCharPrimary: RIGHT, designatorCharSecondary: LEFT},
            {lighting: RunwayLightingType.FullTime},
        ]),
        airport('ZSSS', 31.2, 121.33, {
            name: 'HONGQIAO', city: 'SHANGHAI', region: 'ZS', elevationFt: 10, runways: [{heading: 144, lengthFt: 3300}],
            frequencies: [
                frequency(FacilityFrequencyType.ATIS, 132.25),
                frequency(FacilityFrequencyType.Ground, 121.65),
                frequency(FacilityFrequencyType.Tower, 118.1),
            ],
        }),
        airport('ZYTL', 38.97, 121.54, {
            name: 'ZHOUSHUIZI', city: 'DALIAN', region: 'ZY', elevationFt: 107,
            runways: [{heading: 100, lengthFt: 3000}, {heading: 280, lengthFt: 10827}],
            frequencies: [frequency(FacilityFrequencyType.None, 109.5, 'ILS 10')],
        }),
        airport('ZZHP', 47.01, 8.0, {name: 'NEAR HELIPORT', region: 'LS', runways: []}),
        airport('ZZAA', 47.10, 8.0, {name: 'NEAR FIELD', region: 'LS'}),
        airport('ZZTF', 47.20, 8.0, {name: 'NEAR TURF', region: 'LS', runways: [{surface: RunwaySurfaceType.Grass}]}),
        airport('ZZSH', 47.30, 8.0, {name: 'NEAR SHORT', region: 'LS', runways: [{lengthFt: 800}]}),
    ];
}

/**
 * Five waypoints DUP, one of each type, north of HOME and nearest to it first: the user waypoint (whose facility names
 * the region LS, so that only its type blanks its area), the VOR (LS), the NDB (LF), the intersection and the airport
 * (both ED). Add them to testDatabase()
 */
export function duplicateWaypoints(): Facility[] {
    return [
        userWaypoint(intersection('DUP', 50.0, 8.0, {region: 'LS'})),
        vor('DUP', 50.5, 8.0, {frequencyMHz: 111.00, region: 'LS'}),
        ndb('DUP', 51.0, 8.0, {frequencyKHz: 300, region: 'LF'}),
        intersection('DUP', 51.5, 8.0, {region: 'ED'}),
        airport('DUP', 52.0, 8.0, {region: 'ED'}),
    ];
}

/** The facility as a user waypoint (region XX of its ICAO); its own region field stays */
function userWaypoint<T extends Facility>(facility: T): T {
    const icaoStruct = ICAO.value(facility.icaoStruct.type, 'XX', '', facility.icaoStruct.ident);
    return {...facility, icaoStruct, icao: ICAO.valueToStringV1(icaoStruct)};
}

/**
 * Where the tests of NAV 4's map put the aircraft: far from every other waypoint of the test database, near the
 * equator, so that a degree of longitude is nearly a degree of latitude
 */
export const MAP_HOME = {lat: 1, lon: 30};

/**
 * The point that NAV 4's map puts on its pixel (x, y) at a range of 10 NM north up, with the aircraft at MAP_HOME on its
 * pixel (56, 20): 10 NM is 20 pixels, so a pixel is 0.5 NM (the KLN 89 trainer, 2026-12-08, report section 1). Pixels
 * may be fractions, for a boundary between two pixels
 */
export function mapPixelPoint(x: number, y: number): { lat: number, lon: number } {
    const nmPerPixel = 0.5;
    const lat = MAP_HOME.lat + (20 - y) * nmPerPixel / 60;
    const lon = MAP_HOME.lon + (x - 56) * nmPerPixel / 60 / Math.cos(MAP_HOME.lat * Math.PI / 180);
    return {lat, lon};
}

/** The pixels of the VORs V1 to V9 and the airports A1 to A9 on NAV 4's map (mapPixelPoint), nearest first but two ties */
export const MAP_NEAREST_PIXELS: readonly [number, number][] = [
    [60, 8], [60, 32], [40, 32], [40, 8], [78, 8], [78, 32], [22, 8], [96, 8], [96, 32],
];
/** The pixel of the tenth VOR V0 and the tenth airport A0, farther than the nine: inside the map at 10 NM */
export const MAP_TENTH_PIXEL: [number, number] = [106, 20];

/**
 * The waypoints of the tests of NAV 4's map, each on a pixel of mapPixelPoint (a range of 10 NM, north up), around
 * MAP_HOME, which no other waypoint of the test database lies near. Add them to testDatabase()
 *
 * - NB 10 NM due north on (56, 0), EB 10 NM due east on (76, 20).
 * - The legs LA (26, 10), LB (66, 10), LC (66, 30): a leg along row 10 and one along column 66. FA (36, 30) a target
 *   off that plan. HB (26, 20) and FF (112, 20), one pixel off the map. FS (96, 36) in the box of the scan field.
 *   BOX (70, 38) in the scan field's box, on its first column. OL (-1, 30), OT (30, -1) and OB (30, 40), one pixel off
 *   the left, top and bottom edges.
 *   HF (61, 8), one pixel beside V1 and A1. KE (60, 21), touching the aircraft, as the trainer's KMKE (+4, -1).
 * - The trainer's single waypoints of its follow-up (F1), by their offsets from the aircraft in dots, right and up:
 *   NE (+12, +13), NW (-12, +10), SW (-9, -12), SE (+9, -11), EL (+6, 0), NC (0, +5), NL (-1, +11).
 * - WA (64, 11) and WB (65, 11), one pixel apart, as the trainer's KMWC and LJT (FD6).
 * - The VORs V1 to V9 and the airports A1 to A9 on MAP_NEAREST_PIXELS, V0 and A0 on MAP_TENTH_PIXEL.
 */
export function mapWaypoints(): Facility[] {
    const at = (ident: string, x: number, y: number) => {
        const point = mapPixelPoint(x, y);
        return intersection(ident, point.lat, point.lon, {region: 'HK'});
    };
    const nearest: [number, number][] = [...MAP_NEAREST_PIXELS, MAP_TENTH_PIXEL];
    const ident = (prefix: string, i: number) => prefix + (i === 9 ? '0' : String(i + 1));
    return [
        at('NB', 56, 0), at('EB', 76, 20),
        at('LA', 26, 10), at('LB', 66, 10), at('LC', 66, 30), at('FA', 36, 30), at('HB', 26, 20), at('FF', 112, 20),
        at('FS', 96, 36), at('HF', 61, 8), at('KE', 60, 21), at('BOX', 70, 38),
        at('OL', -1, 30), at('OT', 30, -1), at('OB', 30, 40),
        at('NE', 68, 7), at('NW', 44, 10), at('SW', 47, 32), at('SE', 65, 31), at('EL', 62, 20), at('NC', 56, 15),
        at('NL', 55, 9),
        at('WA', 64, 11), at('WB', 65, 11),
        ...nearest.map(([x, y], i) => {
            const point = mapPixelPoint(x, y);
            return vor(ident('V', i), point.lat, point.lon, {frequencyMHz: 110.0 + i / 10, region: 'HK'});
        }),
        ...nearest.map(([x, y], i) => {
            const point = mapPixelPoint(x, y);
            return airport(ident('A', i), point.lat, point.lon, {name: 'MAP FIELD', region: 'HK'});
        }),
    ];
}
