import {describe, expect, it, vi} from 'vitest';
import {FixTypeFlags, LegTurnDirection} from '@microsoft/msfs-sdk';
import {bootUnit, HeadlessUnit, moveAircraft, NEAREST_SEARCH_WAIT_MS, settle} from '../../../harness/boot';
import {distanceNm, courseDeg, pointFrom} from '@klncore/testing/flight/geo';
import {airport, intersection, vor} from '@klncore/testing/navdata/builders';
import {approach, Leg, withProcedures} from '@klncore/testing/navdata/procedures';
import {arcStarWorld} from '../../../harness/fixtures';
import {recordMap} from '../../../harness/render/mapRecorder';
import {showSuperNav5, SuperNav5} from '../../../harness/render/superNav5';
import {fplIdents} from '../../../harness/readers';
import {APR_ARM_SWITCH, panelXml} from '../../../harness/panelXml';
import {savedFlightplan} from '../../../harness/storage';
import {collectStatusMessages} from '../../../harness/statusLine';
import {bootOnStandardRoute} from '../../../harness/worldBoot';
import {KLNFixType} from '@klncore/data/flightplan/Flightplan';

// A left arc around ABC from the 270 to the 180 radial through the south-west, then FAFAA and the MAP; or a right arc
// from the 180 to the 270 radial through the same quarter, then FAFAA north of its end (#104)
const abc = vor('ABC', 47.3, 8.3);
const at = (bearing: number, nm: number) => pointFrom({lat: abc.lat, lon: abc.lon}, bearing, nm);
const arcbg = intersection('ARCBG', at(270, 10).lat, at(270, 10).lon);
const arcen = intersection('ARCEN', at(180, 10).lat, at(180, 10).lon);
const fafaa = intersection('FAFAA', 47.1, 8.7);
const mapaa = intersection('MAPAA', 47.0, 8.7);
const kprc = withProcedures(airport('KPRC', 47.0, 8.0), {
    approaches: [approach({
        type: ApproachType.APPROACH_TYPE_RNAV, runway: '27',
        transitions: [{
            name: 'ARCBG', legs: [
                Leg.IF(arcbg, FixTypeFlags.IAF),
                Leg.AF(arcen, abc, {radiusNm: 10, fromRadial: 270, toRadial: 180, turn: LegTurnDirection.Left}),
                Leg.TF(fafaa, FixTypeFlags.FAF),
            ],
        }],
        final: [Leg.TF(mapaa, FixTypeFlags.MAP)],
    })],
});

// The right arc starts at ARCBR on the 180 radial and ends at ARCER on the 270 radial, heading north to FAFAR
const arcbgRight = intersection('ARCBR', at(180, 10).lat, at(180, 10).lon);
const arcenRight = intersection('ARCER', at(270, 10).lat, at(270, 10).lon);
const fafaaRight = intersection('FAFAR', 47.6, 8.1);
const kprcRight = withProcedures(airport('KPRC', 47.0, 8.0), {
    approaches: [approach({
        type: ApproachType.APPROACH_TYPE_RNAV, runway: '27',
        transitions: [{
            name: 'ARCBR', legs: [
                Leg.IF(arcbgRight, FixTypeFlags.IAF),
                Leg.AF(arcenRight, abc, {radiusNm: 10, fromRadial: 180, toRadial: 270, turn: LegTurnDirection.Right}),
                Leg.TF(fafaaRight, FixTypeFlags.FAF),
            ],
        }],
        final: [Leg.TF(mapaa, FixTypeFlags.MAP)],
    })],
});

describe.each([
    ['a left-hand arc', kprc, [abc, arcbg, arcen, fafaa, mapaa], 'ARCEN', 'FAFAA'],
    ['a right-hand arc (#104)', kprcRight, [abc, arcbgRight, arcenRight, fafaaRight, mapaa], 'ARCER', 'FAFAR'],
])('Super NAV 5 direct-to window on a DME arc entry of %s', (_name, airportWithArc, arcFacilities, endIdent, fafIdent) => {
    // Spec: Pilot's Guide 6-17 (on Super NAV 5, CLR on the arc's entry waypoint shows MOVE ?, and ENT moves the
    // entry to the intercept of the present track with the arc). 1ef2a35: ENT leaves the MOVE ? state. Without that the
    // window keeps showing MOVE ? after the new entry is calculated.
    it('leaves MOVE ? after ENT and shows the new entry (1ef2a35)', async () => {
        const unit = await bootUnit({
            facilities: [airportWithArc, ...arcFacilities], position: at(225, 10), storage: savedFlightplan(0, [airportWithArc]),
            panelXml: panelXml(APR_ARM_SWITCH),
        });
        await settle(unit);
        await unit.panel.loadProcedure('APT 8');
        expect(fplIdents(unit)).toEqual(['D225J', endIdent, fafIdent, 'MAPAA', 'KPRC']);

        // 15 NM out on the 200 radial, flying 010: the track meets the 10 NM circle in front of the aircraft, inside the
        // arc. A track of 330 would miss the circle and give NO INTRCPT, which hides the subject.
        const start = at(200, 15);
        await moveAircraft(unit, start, {groundspeedKt: 0});
        await moveAircraft(unit, pointFrom(start, 10, 0.05), {groundspeedKt: 120});

        await showSuperNav5(unit, {waitMs: 0});
        await unit.panel.scan();
        await vi.advanceTimersByTimeAsync(250);
        // The window opens on the active leg, the arc: its end shows. The left arc ends heading east, and FAFAA lies east
        // of its end (a turn of a few degrees, so the anticipation does not skip it; with FAFAA west of it the turn is near
        // 180 degrees and the end is sequenced at once, #76); the right arc ends heading north to FAFAR.
        // One step left shows the arc's entry, with the IAF symbol that SidStar gives it.
        expect(SuperNav5.read().directTo).toBe(endIdent.padEnd(6));
        await unit.panel.inner('R', -1);
        await vi.advanceTimersByTimeAsync(250);
        expect(SuperNav5.read().directTo).toBe('D225Jà');

        await unit.panel.clr();
        await vi.advanceTimersByTimeAsync(250);
        expect(SuperNav5.read().directTo).toBe('MOVE ?');

        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);
        // The track from the aircraft meets the circle on the 205.05 radial (stepped along the track on the sphere until
        // the distance to ABC reached 10 NM), so the entry is named D205J and sits there
        expect(SuperNav5.read().directTo).toBe('D205Jà');
        const [entry] = unit.props.memory.fplPage.flightplans[0].getLegs();
        expect(entry.wpt.icaoStruct.ident).toBe('D205J');
        expect(courseDeg(abc, entry.wpt)).toBeCloseTo(205.05, 1);
        expect(distanceNm(abc, entry.wpt)).toBeCloseTo(10, 2);
        expect(fplIdents(unit)).toEqual(['D205J', endIdent, fafIdent, 'MAPAA', 'KPRC']);
        expect(unit.errors).toEqual([]);
    });

    // 6-18: a track that does not meet the arc gives NO INTRCEPT and changes nothing. Pinned for the window as the plan
    // list pins it (test/render/controls/FlightplanList.test.ts)
    it('publishes NO INTRCEPT on ENT when the present track misses the arc, and the entry stays (6-18)', async () => {
        const unit = await bootUnit({
            facilities: [airportWithArc, ...arcFacilities], position: at(225, 10), storage: savedFlightplan(0, [airportWithArc]),
            panelXml: panelXml(APR_ARM_SWITCH),
        });
        await settle(unit);
        await unit.panel.loadProcedure('APT 8');
        expect(fplIdents(unit)).toEqual(['D225J', endIdent, fafIdent, 'MAPAA', 'KPRC']);

        // 15 NM out on the 200 radial, flying 330: the track misses the 10 NM circle
        const start = at(200, 15);
        await moveAircraft(unit, start, {groundspeedKt: 0});
        await moveAircraft(unit, pointFrom(start, 330, 0.05), {groundspeedKt: 120});

        await showSuperNav5(unit, {waitMs: 0});
        await unit.panel.scan();
        await vi.advanceTimersByTimeAsync(250);
        await unit.panel.inner('R', -1);
        await vi.advanceTimersByTimeAsync(250);
        expect(SuperNav5.read().directTo).toBe('D225Jà');
        await unit.panel.clr();
        await vi.advanceTimersByTimeAsync(250);
        expect(SuperNav5.read().directTo).toBe('MOVE ?');

        const seen = collectStatusMessages(unit);
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);

        expect(seen).toEqual(['NO INTRCEPT']);
        expect(SuperNav5.read().directTo).toBe('D225Jà');
        expect(fplIdents(unit)).toEqual(['D225J', endIdent, fafIdent, 'MAPAA', 'KPRC']);
        expect(unit.errors).toEqual([]);
    });
});

// The left arc of kprc with an IAF STEPD on its 225 radial and an unflagged start ARCBG: the conversion drops STEPD and
// gives its IAF to the arc entry (#382)
const stepd = intersection('STEPD', at(225, 10).lat, at(225, 10).lon);
const kprcIafOnArc = withProcedures(airport('KPRC', 47.0, 8.0), {
    approaches: [approach({
        type: ApproachType.APPROACH_TYPE_RNAV, runway: '27',
        transitions: [{
            name: 'ARCBG', legs: [
                Leg.IF(arcbg),
                Leg.AF(stepd, abc, {radiusNm: 10, fromRadial: 270, toRadial: 225, turn: LegTurnDirection.Left, flags: FixTypeFlags.IAF}),
                Leg.AF(arcen, abc, {radiusNm: 10, fromRadial: 225, toRadial: 180, turn: LegTurnDirection.Left}),
                Leg.TF(fafaa, FixTypeFlags.FAF),
            ],
        }],
        final: [Leg.TF(mapaa, FixTypeFlags.MAP)],
    })],
});

describe('Super NAV 5 direct-to window on a DME arc with an IAF on it', () => {
    // 6-17: MOVE ? moves the entry to the intercept of the present track with the arc; the entry stays the IAF that
    // SidStar gave it in place of the dropped STEPD (6-16)
    it('keeps the IAF mark on an entry moved past a dropped IAF (6-17, #382)', async () => {
        const unit = await bootUnit({
            facilities: [kprcIafOnArc, abc, arcbg, stepd, arcen, fafaa, mapaa], position: at(240, 10),
            storage: savedFlightplan(0, [kprcIafOnArc]), panelXml: panelXml(APR_ARM_SWITCH),
        });
        await settle(unit);
        await unit.panel.loadProcedure('APT 8');
        expect(fplIdents(unit)).toEqual(['D240J', 'ARCEN', 'FAFAA', 'MAPAA', 'KPRC']);

        // As in the test above: 15 NM out on the 200 radial, flying 010, the track meets the circle on the 205 radial,
        // past STEPD on the 225 radial
        const start = at(200, 15);
        await moveAircraft(unit, start, {groundspeedKt: 0});
        await moveAircraft(unit, pointFrom(start, 10, 0.05), {groundspeedKt: 120});

        await showSuperNav5(unit, {waitMs: 0});
        await unit.panel.scan();
        await vi.advanceTimersByTimeAsync(250);
        await unit.panel.inner('R', -1);
        await vi.advanceTimersByTimeAsync(250);
        expect(SuperNav5.read().directTo).toBe('D240Jà');

        await unit.panel.clr();
        await vi.advanceTimersByTimeAsync(250);
        expect(SuperNav5.read().directTo).toBe('MOVE ?');

        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);
        expect(SuperNav5.read().directTo).toBe('D205Jà'); // 6-17: the moved entry is still the IAF, past the dropped STEPD
        expect(unit.props.memory.fplPage.flightplans[0].getLegs()[0].fixType).toBe(KLNFixType.IAF);
        expect(unit.errors).toEqual([]);
    });
});

// The KLN 89 trainer, 2026-12-15 (docs/kln89-trainer-record.md): the window offers MOVE ? for the same waypoint as FPL 0 and by
// the same speed rule, the start of an arc that begins an approach or a STAR above 30 kt; on any other fix of an arc CLR
// does what it does on any waypoint
describe('Super NAV 5 direct-to window on the fixes of a DME arc (#603)', () => {
    /**
     * The procedure loaded inside the arc's radials, the aircraft then at `speed` on the 200 radial with a track of 010, which
     * meets the arc at the 205 radial; Super NAV 5 with the knob pulled and the window on the leg `idx` of FPL 0. `map`
     * records the map with ABC, the arc's VOR, which the declutter hides
     */
    async function scannedTo(idx: number, ident: string, o: { speed: number, world?: ReturnType<typeof arcStarWorld> }) {
        const w = o.world ?? arcStarWorld();
        const map = recordMap({ABC: w.abc});
        const unit = await bootUnit({
            facilities: w.facilities, position: w.at(225, 10),
            storage: {...savedFlightplan(0, [w.kprc]), superNav5Vor: 3}, // 3 = TLH: every VOR
        });
        await settle(unit);
        await unit.panel.loadProcedure('APT 7');
        await fly(unit, o.speed);
        await showSuperNav5(unit, {waitMs: NEAREST_SEARCH_WAIT_MS});
        await unit.panel.scan();
        await vi.advanceTimersByTimeAsync(250);
        await unit.panel.inner('R', idx - unit.props.memory.navPage.activeWaypoint.getActiveFplIdx());
        await vi.advanceTimersByTimeAsync(250);
        expect(SuperNav5.read().directTo).toBe(ident.padEnd(6)); // Precondition
        expect(map.drawn).toContain('icon ) ABC'); // Precondition
        return {unit, map, seen: collectStatusMessages(unit)};
    }

    async function fly(unit: HeadlessUnit, speed: number) {
        await moveAircraft(unit, at(200, 15), {groundspeedKt: 0});
        await moveAircraft(unit, pointFrom(at(200, 15), 10, 0.05), {groundspeedKt: speed});
    }

    async function clr(unit: HeadlessUnit) {
        await unit.panel.clr();
        await vi.advanceTimersByTimeAsync(250);
    }

    it('asks MOVE ? at 31 kt for the entry of the arc that begins a STAR', async () => {
        const {unit, seen} = await scannedTo(0, 'D225J', {speed: 31});
        await clr(unit);
        expect(SuperNav5.read().directTo).toBe('MOVE ?');
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);
        expect(fplIdents(unit)).toEqual(['D205J', 'ARCEN', 'FAFAA', 'KPRC']);
        expect(seen).toEqual([]);
    });

    it('answers NO INTRCEPT at once at 30 kt, without a question and without the declutter', async () => {
        const {unit, map, seen} = await scannedTo(0, 'D225J', {speed: 30});
        await clr(unit);
        expect(SuperNav5.read().directTo).toBe('D225J ');
        expect(seen).toEqual(['NO INTRCEPT']);
        expect(map.drawn).toContain('icon ) ABC');
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);
        expect(fplIdents(unit)).toEqual(['D225J', 'ARCEN', 'FAFAA', 'KPRC']);
    });

    it('withdraws MOVE ? on a second CLR when the aircraft has slowed down to 20 kt, without a message', async () => {
        const {unit, seen} = await scannedTo(0, 'D225J', {speed: 120});
        await clr(unit);
        await fly(unit, 20);
        expect(SuperNav5.read().directTo).toBe('MOVE ?'); // Precondition
        await clr(unit);
        expect(SuperNav5.read().directTo).toBe('D225J ');
        expect(seen).toEqual([]);
    });

    it.each([
        ['the start of a STAR\'s later arc', {lead: true}, 1, 'ARCBG', ['WPTAA', 'ARCBG', 'ARCEN', 'FAFAA', 'KPRC']],
        ['the start of a SID\'s arc', {type: 'SID'}, 1, 'ARCBG', ['KPRC', 'ARCBG', 'ARCEN', 'FAFAA']],
        ['the end fix of an arc', {}, 1, 'ARCEN', ['D225J', 'ARCEN', 'FAFAA', 'KPRC']],
    ] as const)('declutters the map on CLR on %s and asks nothing', async (_name, options, idx, ident, plan) => {
        const {unit, map, seen} = await scannedTo(idx, ident, {speed: 120, world: arcStarWorld(options)});
        expect(fplIdents(unit)).toEqual(plan); // Precondition
        await clr(unit);
        await vi.advanceTimersByTimeAsync(250);
        expect(SuperNav5.read().directTo).toBe(ident.padEnd(6));
        expect(map.drawn).not.toContain('icon ) ABC');
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);
        expect(fplIdents(unit)).toEqual(plan);
        expect(seen).toEqual([]);
        expect(unit.errors).toEqual([]);
    });
});

// The standard route of SuperNav5Page.test.ts: KAAA, ABC, KBBB in FPL 0, the aircraft at KAAA, ABC active; Super NAV 5
// with the right inner knob pulled out
async function scanOnStandardRoute() {
    const unit = await bootOnStandardRoute();
    await showSuperNav5(unit, {waitMs: 0});
    await unit.panel.scan();
    await vi.advanceTimersByTimeAsync(250);
    return unit;
}

describe('Super NAV 5 direct-to window', () => {
    // 3-38: the window starts on the active waypoint each time the knob is pulled out: scanned to KBBB, pushed in and
    // pulled out again, it shows ABC
    it('starts on the active waypoint again after the knob is pushed in and pulled out (3-38)', async () => {
        const unit = await scanOnStandardRoute();
        await unit.panel.inner('R', 1);
        expect(SuperNav5.read().directTo).toBe('KBBB  ');
        await unit.panel.scan();
        await unit.panel.scan();
        await vi.advanceTimersByTimeAsync(250);

        expect(SuperNav5.read().directTo).toBe('ABC   ');
    });

    // 6-17: CLR in the window offers MOVE ? only for the entry of a DME arc; on another waypoint the window keeps the
    // waypoint
    it('shows no MOVE ? for CLR on a waypoint that is not an arc entry (6-17)', async () => {
        const unit = await scanOnStandardRoute();
        await unit.panel.clr();
        await vi.advanceTimersByTimeAsync(250);

        expect(SuperNav5.read().directTo).toBe('ABC   ');
    });
});

describe('Super NAV 5 direct-to window (characterization)', () => {
    // An empty FPL 0 (a fresh unit) gives a window of blanks that the knob does not change; the guide does not show
    // the case
    it('shows a blank window with an empty FPL 0 (characterization)', async () => {
        const unit = await bootUnit();
        await settle(unit);
        await showSuperNav5(unit, {waitMs: 0});
        await unit.panel.scan();
        await vi.advanceTimersByTimeAsync(250);

        expect(SuperNav5.read().directTo).toBe('      ');
        await unit.panel.inner('R', 1);
        expect(SuperNav5.read().directTo).toBe('      ');
        expect(unit.errors).toEqual([]);
    });
});
