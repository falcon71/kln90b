import {
    AirportFacility, AirportPrivateType, AirportRunway, ApproachProcedure, Facility, FacilityFrequency, FacilityFrequencyType, ICAO,
    RunwayLightingType, RunwaySurfaceType, VorType,
} from '@microsoft/msfs-sdk';
import {airport, intersection, ndb, vor} from '@klncore/testing/navdata/builders';

/** Degrees and minutes as decimal degrees: dm(43, 7.01) is N 43 07.01' (negate for south and west) */
function dm(degrees: number, minutes: number): number {
    return degrees + minutes / 60;
}

/** Approaches of the types given, as a reader of the airport's list sees them: a name and the type */
function approaches(...types: number[]): ApproachProcedure[] {
    return types.map(approachType => ({name: 'APPROACH', approachType}) as unknown as ApproachProcedure);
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
