import {describe, expect, it} from 'vitest';
import {Facility} from '@microsoft/msfs-sdk';
import {KLNLegType} from '@klncore/data/flightplan/Flightplan';
import {intersection} from '@klncore/testing/navdata/builders';
import {World} from '@klncore/testing/flight/World';
import {angleBetween, courseDeg, distanceNm, finalCourseDeg, LatLon, pointFrom} from '@klncore/testing/flight/geo';
import {NavMode} from '@klncore/data/NavState';
import {Flight} from '../harness/flight/Flight';
import {loadApproachByPanel} from '../harness/approaches';
import {loadSidStarByPanel, sidStarWorld} from '../harness/sidStars';
import {testDatabase} from '../harness/navdata';
import {savedFlightplan} from '../harness/flightplan';
import {typeIdent} from '../harness/identEntry';
import {pageMask, pageRows, showPage} from '../harness/waypointPages';
import {mainPage} from '../harness/pages';
import {isPilotDirectTo} from '../../src/data/PilotDirectTo';
import {DirectToPage} from '../../src/pages/DirectToPage';
import {WaypointConfirmPage} from '../../src/pages/WaypointConfirmPage';

/*
 * A flight of the KLN 89B through a SID, an en route part, a STAR and an approach (5-29 to 5-33, 5-2 to 5-4; design of
 * session 20, section 11), all three loaded into FPL 0 by the front panel (APT 7, APT 8), flown at 120 kt on
 * navModeAutopilot from the departure runway to the missed approach point. The world is sidStarWorld(): KUGN's `UGN7`
 * (`RW05 VOLON KENOS DUBOK`, VOLON flown over), KMKE's `TRUDO1` to RW01L (`TRUDO VEENA MATRU BUKKI CAPPY`) and KMKE's
 * `NDB 01L` (`MKi MKf RW01Lm BAEh`), flown straight in from CAPPY. The engine, its sequencing and its approach modes are
 * the core's; this flight holds that the plan the KLN 89 builds of the three procedures by the panel is flown, and that
 * FPL 0's STAR rows take an entry and a Direct To that are flown.
 *
 * The world has no magnetic variation, so magnetic courses are the true ones. Every expected distance and course comes
 * from klncore/testing/flight/geo.ts, not from the unit's code.
 */

const GS = 120;

/** The SID screen of KUGN lists KENOS3, then UGN7; the STAR screen of KMKE RYDER4, then TRUDO1 (Apt7Page) */
const UGN7 = 2;
const TRUDO1 = 2;
/** TRUDO1's runway step: RW01L first */
const RW01L = 1;
/** NDB 01L, the first approach of KMKE on APT 8 */
const NDB_01L = 1;

/** The screen column of the first cell of FPL 0's ident field: page cell 4 */
const FPL_IDENT_COLUMN = 11;

type SidStarWorld = ReturnType<typeof sidStarWorld>;

/** The type of each leg as a letter before its ident: `:` en route, `S` SID, `T` STAR, `A` approach */
const TYPE_LETTER = {[KLNLegType.USER]: ':', [KLNLegType.SID]: 'S', [KLNLegType.STAR]: 'T', [KLNLegType.APP]: 'A'};

function plan(flight: Flight): string[] {
    return flight.props.memory.flightplans[0].getLegs().map(leg => TYPE_LETTER[leg.type] + leg.wpt.icaoStruct.ident);
}

function mode(flight: Flight): NavMode {
    return flight.props.memory.nav.navmode;
}

function activeIdx(flight: Flight): number {
    return flight.props.memory.nav.activeWaypoint.getActiveFplIdx();
}

/** The active waypoint with the letter of its leg's type, null for none */
function activeTyped(flight: Flight): string | null {
    const leg = flight.props.memory.nav.activeWaypoint.getActiveLeg();
    return leg === null ? null : TYPE_LETTER[leg.type] + leg.wpt.icaoStruct.ident;
}

/** A change of the active waypoint: the new one with its type, and the aircraft's distance to the one before */
interface ActiveChange {
    active: string | null;
    previousNm: number;
}

/** A change of the mode, with the active waypoint and the aircraft's distances to KMKE and to MK, the FAF */
interface ModeChange {
    mode: NavMode;
    active: string | null;
    kmkeNm: number;
    mkNm: number;
}

/**
 * The flight's record of every change of the active waypoint and of the mode, observed at every step of the flight's
 * flyUntil (0.25 s, 0.008 NM at 120 kt): a change is seen at most one step after the calculation that made it
 */
class Trace {
    public readonly actives: ActiveChange[] = [];
    public readonly modes: ModeChange[] = [];
    private lastActive: string | null = null;
    private lastAt: LatLon | null = null;
    private lastMode: NavMode;

    constructor(private readonly flight: Flight, private readonly world: SidStarWorld) {
        this.lastMode = mode(flight);
        this.observe();
    }

    /** Flies until the predicate holds, observing every step */
    public async until(predicate: () => boolean, timeout: number, description: string): Promise<void> {
        await this.flight.flyUntil(() => {
            this.observe();
            return predicate();
        }, {timeout, description});
    }

    /** Flies until the active waypoint is the ident */
    public async untilActive(ident: string, timeout: number = 900): Promise<void> {
        await this.until(() => this.flight.nav.activeIdent === ident, timeout, `${ident} active`);
    }

    /** Flies the seconds, observing every step */
    public async fly(seconds: number): Promise<void> {
        const t0 = this.flight.t;
        await this.until(() => this.flight.t - t0 >= seconds, seconds + 1, `${seconds} s`);
    }

    /** The change that made the typed ident active */
    public change(typedIdent: string): ActiveChange {
        const change = this.actives.find(c => c.active === typedIdent);
        if (change === undefined) {
            throw new Error(`Trace: ${typedIdent} was never active`);
        }
        return change;
    }

    private observe(): void {
        const f = this.flight;
        const active = activeTyped(f);
        if (active !== this.lastActive) {
            this.actives.push({active, previousNm: this.lastAt === null ? NaN : distanceNm(f.aircraft, this.lastAt)});
            this.lastActive = active;
            const wpt = f.props.memory.nav.activeWaypoint.getActiveWpt();
            this.lastAt = wpt === null ? null : {lat: wpt.lat, lon: wpt.lon};
        }
        if (mode(f) !== this.lastMode) {
            this.lastMode = mode(f);
            this.modes.push({mode: this.lastMode, active, kmkeNm: distanceNm(f.aircraft, this.world.kmke), mkNm: distanceNm(f.aircraft, this.world.mk)});
        }
    }
}

/**
 * Shows FPL 0 and walks the cursor clockwise to the row of the ident: its cells 11 to 15 underlined (a STAR row has its
 * `.` in cell 10 and the bare ident from 11; the trainer, 2026-12-11, section 7)
 * @returns the row on the screen
 */
async function cursorOnRow(flight: Flight, ident: string): Promise<number> {
    await showPage(flight.unit, 'FPL', 0);
    flight.unit.panel.crsr();
    await flight.unit.ticks();
    for (let i = 0; i < 30; i++) {
        const r = pageRows(flight.unit).findIndex(row => row.substring(4, 10) === ident.padEnd(6));
        if (r !== -1 && pageMask(flight.unit)[r].substring(4, 9) === 'UUUUU') {
            return r;
        }
        flight.unit.panel.outer(1);
        await flight.unit.ticks();
    }
    throw new Error(`cursorOnRow: no cursor on ${ident}\n${pageRows(flight.unit).join('\n')}`);
}

describe('a plan with a SID, a STAR and an approach, flown (5-2 to 5-4, 5-29 to 5-33; design of session 20, section 11)', () => {
    it('UGN7 over VOLON, ENRTE, TRUDO1 with DOGLG added and D-> BUKKI, NDB 01L to the MAP', async () => {
        const world = sidStarWorld();
        // The en route waypoint: 1 NM right of the middle between DUBOK, the SID's last fix, and TRUDO, the STAR's first
        const dubokToTrudo = courseDeg(world.dubok, world.trudo);
        const enrteAt = pointFrom(pointFrom(world.dubok, dubokToTrudo, distanceNm(world.dubok, world.trudo) / 2), dubokToTrudo + 90, 1);
        const enrte = intersection('ENRTE', enrteAt.lat, enrteAt.lon);
        // The waypoint added to the STAR: 1.5 NM left of the middle between VEENA and MATRU
        const veenaToMatru = courseDeg(world.veena, world.matru);
        const doglgAt = pointFrom(pointFrom(world.veena, veenaToMatru, distanceNm(world.veena, world.matru) / 2), veenaToMatru - 90, 1.5);
        const doglg = intersection('DOGLG', doglgAt.lat, doglgAt.lon);

        // On the threshold of runway 05, on its heading
        const flight = await Flight.start({
            world: new World().add(...testDatabase(), ...world.facilities, enrte, doglg),
            storage: savedFlightplan(0, [world.kugn, enrte, world.kmke] as Facility[]),
            aircraft: {lat: world.rw05.lat, lon: world.rw05.lon, altitudeFt: 3000, groundspeedKt: GS, trackTrue: 50},
        });
        // Beyond 30 NM of KMKE at the start: en route, ARM comes in flight
        expect(distanceNm(flight.aircraft, world.kmke)).toBeGreaterThan(31);
        expect(mode(flight)).toBe(NavMode.ENR_LEG);

        await loadSidStarByPanel(flight.unit, world.kugn, KLNLegType.SID, UGN7);
        await loadSidStarByPanel(flight.unit, world.kmke, KLNLegType.STAR, TRUDO1, RW01L);
        await loadApproachByPanel(flight.unit, world.kmke, NDB_01L);
        // The SID after KUGN, the STAR in front of the approach, the approach in front of KMKE (design 7.1)
        expect(plan(flight)).toEqual([
            ':KUGN', 'SRW05', 'SVOLON', 'SKENOS', 'SDUBOK', ':ENRTE', 'TTRUDO', 'TVEENA', 'TMATRU', 'TBUKKI', 'TCAPPY',
            'AMK', 'AMK', 'ARW01L', 'ABAE', ':KMKE',
        ]);
        const trace = new Trace(flight, world);
        await trace.fly(1);
        // The engine's nearest leg after the loads (#551): KUGN to the runway fix, on which the aircraft stands
        expect(activeTyped(flight)).toBe('SRW05');
        expect(flight.props.memory.nav.activeWaypoint.isDctNavigation()).toBe(false);
        expect(mode(flight)).toBe(NavMode.ENR_LEG);

        // The fly-over fix VOLON: no turn in its last NM, the DTK on the leg from RW05 up to its sequencing
        const toVolon = finalCourseDeg(world.rw05, world.volon);
        const volonChecks = {count: 0};
        flight.monitor('no turn before VOLON', f => {
            if (f.nav.activeIdent !== 'VOLON' || distanceNm(f.aircraft, world.volon) > 1) {
                return true;
            }
            volonChecks.count++;
            const turns = f.props.memory.nav.activeWaypoint.turnStack.length;
            return turns === 0 && angleBetween(f.nav.dtkTrue, toVolon) < 1
                || `${turns} turn(s), the DTK ${f.nav.dtkTrue?.toFixed(1)} ${distanceNm(f.aircraft, world.volon).toFixed(2)} NM from VOLON`;
        });
        await trace.untilActive('KENOS');
        // Sequenced when passed: within 0.2 NM of VOLON
        expect(trace.change('SKENOS').previousNm).toBeLessThan(0.2);
        // About 30 s of the last NM at 120 kt
        expect(volonChecks.count).toBeGreaterThan(25);

        // ARM on the SID, 30 NM from KMKE (5-2)
        expect(trace.modes).toHaveLength(1);
        expect(trace.modes[0].mode).toBe(NavMode.ARM_LEG);
        expect(trace.modes[0].active).toBe('SVOLON');
        expect(trace.modes[0].kmkeNm).toBeLessThanOrEqual(30);
        expect(trace.modes[0].kmkeNm).toBeGreaterThan(29.9);

        // The SID's last fix, the en route leg to ENRTE and the STAR's first leg
        await trace.untilActive('TRUDO');
        // KENOS, a turn of 104 degrees, anticipated: sequenced at the turn's bisector, well before the fix
        expect(trace.change('SDUBOK').previousNm).toBeGreaterThan(0.3);
        expect(trace.change(':ENRTE').previousNm).toBeLessThan(1);
        expect(trace.change('TTRUDO').previousNm).toBeLessThan(1);

        // On the way to TRUDO: DOGLG added to the STAR in front of MATRU by the panel, the inner knob on MATRU's `.` row,
        // the ident turned in, ENT ENT (5-33; design 8.3)
        const r = await cursorOnRow(flight, 'MATRU');
        await typeIdent(flight.unit, 'DOGLG', r, FPL_IDENT_COLUMN);
        expect(pageRows(flight.unit)[r].substring(3, 9)).toBe('.DOGLG');
        flight.unit.panel.ent();
        await flight.unit.ticks();
        expect(mainPage(flight.unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        flight.unit.panel.ent();
        await flight.unit.ticks();
        flight.unit.panel.crsr();
        await flight.unit.ticks();
        expect(plan(flight)).toEqual([
            ':KUGN', 'SRW05', 'SVOLON', 'SKENOS', 'SDUBOK', ':ENRTE', 'TTRUDO', 'TVEENA', 'TDOGLG', 'TMATRU', 'TBUKKI', 'TCAPPY',
            'AMK', 'AMK', 'ARW01L', 'ABAE', ':KMKE',
        ]);
        // The edit keeps the leg to TRUDO (#551: the nearest leg)
        expect(activeTyped(flight)).toBe('TTRUDO');

        // DOGLG flown in its place: the leg from VEENA to it, and the aircraft past it within the lead of its turn
        await trace.untilActive('DOGLG');
        await trace.fly(5);
        expect(angleBetween(flight.nav.dtkTrue, courseDeg(world.veena, doglgAt))).toBeLessThan(1);
        let nearestDoglg = Infinity;
        await trace.until(() => {
            nearestDoglg = Math.min(nearestDoglg, distanceNm(flight.aircraft, doglgAt));
            return flight.nav.activeIdent !== 'DOGLG';
        }, 900, 'DOGLG sequenced');
        expect(activeTyped(flight)).toBe('TMATRU');
        expect(nearestDoglg).toBeLessThan(0.5);

        // On the way to MATRU: a Direct To to the STAR row BUKKI by FPL 0, the cursor on the row, D->, ENT (3-32, 4-12)
        await trace.fly(30);
        expect(flight.nav.activeIdent).toBe('MATRU');
        await cursorOnRow(flight, 'BUKKI');
        flight.unit.panel.directTo();
        await flight.unit.ticks();
        expect(mainPage(flight.unit).getPage()).toBeInstanceOf(DirectToPage);
        flight.unit.panel.ent();
        await flight.unit.ticks(2);
        const active = flight.props.memory.nav.activeWaypoint;
        expect(activeTyped(flight)).toBe('TBUKKI');
        expect(activeIdx(flight)).toBe(10);
        expect(isPilotDirectTo(active)).toBe(true);
        await trace.fly(5);
        expect(angleBetween(flight.nav.dtkTrue, courseDeg(flight.aircraft, world.bukki))).toBeLessThan(1);

        // The plan continues after BUKKI: CAPPY on the STAR's leg from BUKKI, no Direct To
        await trace.untilActive('CAPPY');
        expect(trace.change('TCAPPY').previousNm).toBeLessThan(1);
        expect(active.isDctNavigation()).toBe(false);
        expect(activeIdx(flight)).toBe(11);
        await trace.fly(5);
        expect(angleBetween(flight.nav.dtkTrue, courseDeg(world.bukki, world.cappy))).toBeLessThan(1);

        // Into the approach: ACTV within 2 NM of MK, the IAF copy active, which the core counts as the FAF (5-3; #129)
        await trace.until(() => mode(flight) === NavMode.APR_LEG, 900, 'APR ACTV');
        expect(trace.modes.map(m => m.mode)).toEqual([NavMode.ARM_LEG, NavMode.APR_LEG]);
        expect(trace.modes[1].active).toBe('AMK');
        expect(activeIdx(flight)).toBe(12);
        expect(trace.modes[1].mkNm).toBeLessThanOrEqual(2);
        expect(trace.modes[1].mkNm).toBeGreaterThan(1.9);

        // The MAP, and nothing sequenced past it in a minute (5-4)
        await trace.until(() => flight.nav.toFrom === 'FROM' && flight.nav.activeIdent === 'RW01L', 600, 'past the MAP');
        const pastAt = distanceNm(flight.aircraft, world.rw01l);
        await trace.fly(60);
        expect(activeIdx(flight)).toBe(14);
        expect(flight.nav.toFrom).toBe('FROM');
        expect(distanceNm(flight.aircraft, world.rw01l)).toBeGreaterThan(pastAt + 1.9);
        expect(mode(flight)).toBe(NavMode.APR_LEG);

        // The whole flight's active waypoints in order: the SID, the en route leg, the STAR with DOGLG and without MATRU's
        // sequencing (the Direct To), MKi and the MAP, the copy MKf passed over (#129)
        expect(trace.actives.map(c => c.active)).toEqual([
            'SRW05', 'SVOLON', 'SKENOS', 'SDUBOK', ':ENRTE', 'TTRUDO', 'TVEENA', 'TDOGLG', 'TMATRU', 'TBUKKI', 'TCAPPY', 'AMK',
            'ARW01L',
        ]);
        expect(trace.modes).toHaveLength(2);
    });
});
