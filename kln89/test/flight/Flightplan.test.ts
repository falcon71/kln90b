import {describe, expect, it} from 'vitest';
import {Facility} from '@microsoft/msfs-sdk';
import {vor} from '@klncore/testing/navdata/builders';
import {World} from '@klncore/testing/flight/World';
import {angleBetween, angleDiff, courseDeg, crossTrackNm, distanceNm, finalCourseDeg, LatLon, pointFrom} from '@klncore/testing/flight/geo';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {Flight, UNREAD_COURSE_PANEL} from '../harness/flight/Flight';
import {TurnPlan} from '@klncore/data/flightplan/ActiveWaypoint';
import {savedFlightplan} from '../harness/flightplan';
import {pageRows, showPage} from '../harness/waypointPages';
import {mainPage} from '../harness/pages';
import {DEFAULT_LVARS} from '../../src/LVars';
import {Set4Page} from '../../src/pages/Set4Page';

/*
 * Flights of FPL 0 (design of session 10, section 11.5): a plan of three legs with a right turn of 60 degrees at FPB and
 * one of 90 degrees at FPC, flown at 120 kt on navModeAutopilot with turn anticipation on and off (SET 4, 4-10), and a
 * Direct To to a later waypoint of the plan (4-12). The engine is the core's, which the KLN 90B's flight tests hold; these
 * flights hold the KLN 89's use of it: SET 4, the course message (B-3), FPL 0's arrow, NAV 1's leg line, the status
 * column and the WPT lamp. Every expected distance, course and time comes from klncore/testing/flight/geo.ts and the
 * rules of the trainer record (docs/kln89-trainer-record.md, 2026-10-20: the lead r * tan(turn / 2), capped at 60 s of
 * groundspeed and half the shorter leg; the alert about 21 s before the turn with anticipation on, 36 s before the
 * waypoint with it off), not from the unit's code. The world has no magnetic variation, so magnetic courses are the true ones.
 */

const DEG = Math.PI / 180;
const GS = 120;
const ARROW = '\u25B6';
const DIRECT_TO = '\u0110';
/** The lower leg glyph beside the active waypoint of a plan leg on FPL 0 */
const LEG_TO = '\u2514';
const DEGREE = '\u00B0';

const FPA: LatLon = {lat: 47, lon: 8};
/** 10 NM north of FPA: the plan arrives on 000 */
const FPB = pointFrom(FPA, 0, 10);
/** 60 degrees right at FPB: the leg FPB to FPC is 5 NM on 060 */
const FPC = pointFrom(FPB, 60, 5);
/** 90 degrees right at FPC: the leg FPC to FPD is 4 NM on 150 */
const FPD = pointFrom(FPC, 150, 4);
/** The aircraft starts on the first leg, 3 NM before FPB, which is the waypoint the engine activates */
const START = pointFrom(FPA, 0, 7);

/** A turn of the plan: at `ident`, from the leg arriving on `inbound` onto the leg leaving on `next`, both true */
interface Turn {
    ident: string;
    at: LatLon;
    nextIdent: string;
    inbound: number;
    next: number;
    /** The length of the leg arriving at the waypoint, for the cap at half of it */
    inboundLegNm: number;
}

const TURNS: Turn[] = [
    {ident: 'FPB', at: FPB, nextIdent: 'FPC', inbound: finalCourseDeg(FPA, FPB), next: courseDeg(FPB, FPC), inboundLegNm: distanceNm(FPA, FPB)},
    {ident: 'FPC', at: FPC, nextIdent: 'FPD', inbound: finalCourseDeg(FPB, FPC), next: courseDeg(FPC, FPD), inboundLegNm: distanceNm(FPB, FPC)},
];

const turnDeg = (turn: Turn): number => Math.abs(angleDiff(turn.next, turn.inbound));

/** The standard-rate bank limited to 25 degrees (the pilot's formula, as the KLN 90B's turnLead.test.ts derives it) */
function bankDeg(groundspeedKt: number): number {
    return Math.min(Math.atan(groundspeedKt / 362.1) / DEG, 25);
}

/**
 * The lead of a turn by the trainer record (2026-10-20): r * tan(turn / 2) with r the radius at the standard-rate bank
 * (r = V^2 / (11.26 * tan(bank)) ft, V in knots), capped at 60 s of groundspeed and half the shorter leg
 */
function leadNm(groundspeedKt: number, turn: Turn): number {
    const r = groundspeedKt ** 2 / (11.26 * Math.tan(bankDeg(groundspeedKt) * DEG)) / 6076.12;
    return Math.min(r * Math.tan(turnDeg(turn) / 2 * DEG), groundspeedKt * 60 / 3600, turn.inboundLegNm / 2);
}

/**
 * The distance the sim adds on top of the lead to roll in (a deliberate departure from the trainer, NavCalculator):
 * the bank reached at 5 degrees per second, flown at the groundspeed. 0.122 NM at 120 kt
 */
function rollInNm(groundspeedKt: number): number {
    return bankDeg(groundspeedKt) / 5 * groundspeedKt / 3600;
}

/** One calculation tick of flight: the unit starts a turn within the tick before it is due, and sequences within the tick after */
const TICK_NM = GS / 3600;
/** The aircraft's position against the GPS position of the calculation, and the 0.25 s step of the samples */
const POSITION_TOLERANCE_NM = 0.02;

/** The signed distance of `p` past the line through `at` perpendicular to `course`: negative before it */
function pastLine(p: LatLon, at: LatLon, course: number): number {
    return distanceNm(at, p) * Math.cos((courseDeg(at, p) - course) * DEG);
}

/** The course halfway between the inbound and the next leg: the bisector of the turn is the line perpendicular to it */
const meanCourse = (turn: Turn): number => turn.inbound + angleDiff(turn.next, turn.inbound) / 2;

/** Boots the unit over FPL 0 FPA FPB FPC FPD, the aircraft 3 NM before FPB on the first leg, FPB active */
async function startPlan(panelXml?: string): Promise<Flight> {
    const legs: Facility[] = [vor('FPA', FPA.lat, FPA.lon), vor('FPB', FPB.lat, FPB.lon), vor('FPC', FPC.lat, FPC.lon), vor('FPD', FPD.lat, FPD.lon)];
    const flight = await Flight.start({
        world: new World().add(...legs),
        storage: savedFlightplan(0, legs),
        aircraft: {lat: START.lat, lon: START.lon, altitudeFt: 3000, groundspeedKt: GS, trackTrue: 0},
        panelXml,
    });
    await flight.flyUntil(() => flight.nav.activeIdent !== null, {timeout: 5, description: 'a waypoint active'});
    expect(flight.nav.activeIdent).toBe('FPB');
    expect(isDirectTo(flight)).toBe(false);
    return flight;
}

/** SET 4 by the panel: CRSR, the inner knob to DISABLED, CRSR (4-10) */
async function disableAnticipation(flight: Flight): Promise<void> {
    await showPage(flight.unit, 'SET', 4);
    expect(mainPage(flight.unit).getPage()).toBeInstanceOf(Set4Page);
    flight.unit.panel.crsr();
    await flight.unit.ticks();
    flight.unit.panel.inner(1);
    await flight.unit.ticks();
    expect(pageRows(flight.unit)[2]).toBe('   DISABLED     ');
    flight.unit.panel.crsr();
    await flight.unit.ticks();
    expect(flight.props.userSettings.getSetting('turnAnticipation').get()).toBe(false);
}

/** Shows FPL 0, a page that does not show the active waypoint, so that the status column shows its ident */
async function showFpl0(flight: Flight): Promise<void> {
    await showPage(flight.unit, 'FPL', 0);
}

function turnStack(flight: Flight): number {
    return flight.props.memory.nav.activeWaypoint.turnStack.length;
}

function isDirectTo(flight: Flight): boolean {
    return flight.props.memory.nav.activeWaypoint.isDctNavigation();
}

function lamp(): number {
    return Number(coreSimEnv().sim.lastWrite(DEFAULT_LVARS.WPT_LIGHT)?.value ?? NaN);
}

/** The status column's row 1: the active ident from cell 0 on a page that does not show the active waypoint */
function statusIdent(flight: Flight): { text: string, dark: boolean } {
    return {text: flight.screen.text()[1].substring(0, 5), dark: flight.screen.mask()[1].substring(0, 5).includes('B')};
}

function courseMessages(flight: Flight): string[] {
    return flight.props.messageHandler.getMessages().map(m => m.message.join('/')).filter(text => text.startsWith('GPS Course'));
}

/** The ident of FPL 0's active row, marked in cell 7 by the leg's lower glyph on a plan leg */
function fpl0ActiveIdent(flight: Flight): string | null {
    const row = pageRows(flight.unit).find(r => r.charAt(0) === LEG_TO);
    return row === undefined ? null : row.substring(4, 9).trim();
}

/** What a flight through one turn of the plan with turn anticipation on did, in s of the flight and NM */
interface TurnRecord {
    /** The start of the alert of the waypoint, once the alert of the turn before had ended */
    onset: number;
    /** Lamp values and the looks of the status column's ident, sampled from a second after the onset to the turn start */
    lampsBefore: Set<number>;
    identDarkBefore: Set<boolean>;
    /** Whether the lamp was lit or the ident dark in the samples before the onset */
    signBeforeOnset: string[];
    turnStart: number;
    /** The straight distance from the aircraft to the waypoint at the turn start */
    distAtTurnStart: number;
    dtkAtTurnStart: number | null;
    activeAtTurnStart: string | null;
    messagesAtTurnStart: string[];
    sequencing: number;
    /** The aircraft past the bisector of the turn at the sequencing, NM; negative before it */
    pastBisector: number;
    stackAtSequencing: number;
    turnEnd: number;
    alertEnd: number;
    /** Whether the alert dropped between its onset and the end of the turn */
    alertDropped: boolean;
}

/**
 * Flies through the turn at `turn.ident`, which must be active, with turn anticipation on, at 4 Hz (the display tick).
 * The status column is read on the page that shows, which must not show the active waypoint
 */
async function flyTurn(flight: Flight, turn: Turn): Promise<TurnRecord> {
    expect(flight.nav.activeIdent).toBe(turn.ident);
    // The turn before, and its alert, end first
    await flight.flyUntil(() => turnStack(flight) === 0 && !flight.nav.waypointAlert, {timeout: 120, description: `the alert before ${turn.ident} off`});
    const signBeforeOnset: string[] = [];
    const quietFrom = flight.t + 1;
    await flight.flyUntil(() => {
        if (flight.nav.waypointAlert || turnStack(flight) > 0) {
            return true;
        }
        // The lamp is written by the display tick: a second after the alert of the turn before has ended
        if (flight.t > quietFrom && (lamp() !== 0 || statusIdent(flight).dark)) {
            signBeforeOnset.push(`lamp ${lamp()}, ident dark ${statusIdent(flight).dark} at ${flight.t.toFixed(2)}`);
        }
        return false;
    }, {timeout: 300, description: `the alert of ${turn.ident}`});
    const onset = flight.t;
    const lampsBefore = new Set<number>();
    const identDarkBefore = new Set<boolean>();
    let alertDropped = false;
    await flight.flyUntil(() => {
        alertDropped ||= !flight.nav.waypointAlert;
        if (turnStack(flight) > 0) {
            return true;
        }
        if (flight.t > onset + 1) {
            lampsBefore.add(lamp());
            const ident = statusIdent(flight);
            expect(ident.text.trim()).toBe(turn.ident);
            identDarkBefore.add(ident.dark);
        }
        return false;
    }, {timeout: 60, description: `the turn start at ${turn.ident}`});
    const turnStart = flight.t;
    const distAtTurnStart = distanceNm(flight.aircraft, turn.at);
    const dtkAtTurnStart = flight.nav.dtkTrue;
    const activeAtTurnStart = flight.nav.activeIdent;
    const messagesAtTurnStart = courseMessages(flight);

    await flight.flyUntil(() => {
        alertDropped ||= !flight.nav.waypointAlert;
        return flight.nav.activeIdent !== turn.ident;
    }, {timeout: 60, description: `the sequencing of ${turn.ident}`});
    const sequencing = flight.t;
    const pastBisector = pastLine(flight.aircraft, turn.at, meanCourse(turn));
    const stackAtSequencing = turnStack(flight);
    expect(flight.nav.activeIdent).toBe(turn.nextIdent);

    // The alert ends with the turn, in the same calculation: it is judged only while the turn is on the stack
    await flight.flyUntil(() => {
        if (turnStack(flight) === 0) {
            return true;
        }
        alertDropped ||= !flight.nav.waypointAlert;
        return false;
    }, {timeout: 60, description: `the end of the turn at ${turn.ident}`});
    const turnEnd = flight.t;
    await flight.flyUntil(() => !flight.nav.waypointAlert, {timeout: 5, description: `the end of the alert of ${turn.ident}`});
    return {
        onset, lampsBefore, identDarkBefore, signBeforeOnset, turnStart, distAtTurnStart, dtkAtTurnStart, activeAtTurnStart,
        messagesAtTurnStart, sequencing, pastBisector, stackAtSequencing, turnEnd, alertEnd: flight.t, alertDropped,
    };
}

/** Flies the plan from the start through both turns with turn anticipation on, FPL 0 shown */
async function flyPlan(flight: Flight): Promise<TurnRecord[]> {
    await showFpl0(flight);
    const records: TurnRecord[] = [];
    for (const turn of TURNS) {
        records.push(await flyTurn(flight, turn));
    }
    return records;
}

describe('FPL 0 flown with turn anticipation on (4-10; the trainer record, 2026-10-20)', () => {
    it('sequences every waypoint of the plan', async () => {
        const flight = await startPlan();
        await showFpl0(flight);
        const order: string[] = [flight.nav.activeIdent!];
        const arrows: (string | null)[] = [fpl0ActiveIdent(flight)];
        flight.monitor('the order of the active waypoints', f => {
            const active = f.nav.activeIdent!;
            if (active !== order[order.length - 1]) {
                order.push(active);
            }
            return true;
        });
        const records: TurnRecord[] = [];
        for (const turn of TURNS) {
            records.push(await flyTurn(flight, turn));
            // FPL 0's auto-scroll and arrow follow the sequencing
            arrows.push(fpl0ActiveIdent(flight));
        }
        await flight.fly(30);
        expect(order).toEqual(['FPB', 'FPC', 'FPD']);
        expect(arrows).toEqual(['FPB', 'FPC', 'FPD']);
        for (const r of records) {
            // Sequenced in the turn, where the aircraft crosses the bisector (the trainer, 2026-10-20; #375)
            expect(r.stackAtSequencing).toBeGreaterThan(0);
            expect(r.pastBisector).toBeGreaterThanOrEqual(-POSITION_TOLERANCE_NM);
            expect(r.pastBisector).toBeLessThanOrEqual(TICK_NM + POSITION_TOLERANCE_NM);
            expect(r.sequencing).toBeGreaterThan(r.turnStart);
            expect(r.sequencing).toBeLessThan(r.turnEnd);
        }
        // The last leg is flown: the aircraft established on FPC to FPD, FPD still active
        expect(Math.abs(crossTrackNm(flight.aircraft, FPC, TURNS[1].next))).toBeLessThan(0.1);
        expect(angleBetween(flight.aircraft.trackTrue, courseDeg(flight.aircraft, FPD))).toBeLessThan(3);
        expect(flight.nav.activeIdent).toBe('FPD');
        expect(flight.unit.errors).toEqual([]);
    });

    it('starts the turn at the lead distance with anticipation on', async () => {
        const flight = await startPlan();
        const records = await flyPlan(flight);
        // The literals of the rule at 120 kt, so that a wrong derivation cannot move both sides: r = 0.635 NM, the lead
        // 0.367 NM for 60 degrees and 0.635 NM for 90 degrees, the roll-in 0.122 NM
        expect(leadNm(GS, TURNS[0])).toBeCloseTo(0.367, 2);
        expect(leadNm(GS, TURNS[1])).toBeCloseTo(0.635, 2);
        expect(rollInNm(GS)).toBeCloseTo(0.122, 3);
        TURNS.forEach((turn, i) => {
            const r = records[i];
            const due = leadNm(GS, turn) + rollInNm(GS);
            // Within the brief's 0.2 NM of the lead, and tighter: within the tick before the due point
            expect(Math.abs(r.distAtTurnStart - leadNm(GS, turn))).toBeLessThan(0.2);
            expect(r.distAtTurnStart, turn.ident).toBeGreaterThanOrEqual(due - POSITION_TOLERANCE_NM);
            expect(r.distAtTurnStart, turn.ident).toBeLessThanOrEqual(due + TICK_NM + POSITION_TOLERANCE_NM);
            // The waypoint stays active at the turn start, and the DTK shows the next leg (#407)
            expect(r.activeAtTurnStart).toBe(turn.ident);
            expect(angleBetween(r.dtkAtTurnStart, turn.next)).toBeLessThan(1);
        });
    });

    it('the alert flashes about 20 s before the turn start with anticipation on', async () => {
        const flight = await startPlan();
        const records = await flyPlan(flight);
        TURNS.forEach((turn, i) => {
            const r = records[i];
            expect(r.turnStart - r.onset, turn.ident).toBeGreaterThanOrEqual(17);
            expect(r.turnStart - r.onset, turn.ident).toBeLessThanOrEqual(25);
            // Before the onset neither the lamp nor the status column's ident; from it to the turn start both flash
            expect(r.signBeforeOnset, turn.ident).toEqual([]);
            expect([...r.lampsBefore].sort(), turn.ident).toEqual([0, 1]);
            expect([...r.identDarkBefore].sort(), turn.ident).toEqual([false, true]);
            // Its length: on without a break from the onset to the end of the turn, off within a calculation after it
            expect(r.alertDropped, turn.ident).toBe(false);
            expect(r.alertEnd - r.turnEnd, turn.ident).toBeLessThanOrEqual(1.25);
        });
    });

    it('posts the course message at each turn', async () => {
        // Named, though it is the flights' default: `GPS Course is` only while the course is not read (B-3)
        const flight = await startPlan(UNREAD_COURSE_PANEL);
        expect(courseMessages(flight)).toEqual([]);
        await showFpl0(flight);
        const first = await flyTurn(flight, TURNS[0]);
        // In the calculation that starts the turn, with the course of the next leg (B-3; the trainer, 2026-10-26)
        expect(first.messagesAtTurnStart).toEqual([`GPS Course is 60${DEGREE}`]);
        // MSG shows it, and MSG again returns to FPL 0; the message read is dropped
        flight.unit.panel.msg();
        await flight.fly(0.25);
        expect(flight.screen.text()[0]).toBe(`*GPS Course is 60${DEGREE}`.padEnd(23, ' '));
        flight.unit.panel.msg();
        await flight.fly(1.25);
        expect(flight.screen.text()[3].substring(0, 6)).toBe('FPL 0 ');
        expect(courseMessages(flight)).toEqual([]);

        const second = await flyTurn(flight, TURNS[1]);
        expect(second.messagesAtTurnStart).toEqual([`GPS Course is 150${DEGREE}`]);
        // Nothing more on the straight last leg
        await flight.fly(30);
        expect(courseMessages(flight)).toEqual([`GPS Course is 150${DEGREE}`]);
    });
});

describe('FPL 0 flown with turn anticipation off (SET 4, 4-10; the trainer record, 2026-10-20)', () => {
    /** What a flight past one waypoint without turn anticipation did */
    interface PassRecord {
        onset: number;
        /** The geo passage: the aircraft abeam the waypoint on the inbound course */
        passage: number;
        sequencing: number;
        pastAbeam: number;
        dtkAtSequencing: number | null;
        alertDropped: boolean;
        alertEnd: number;
    }

    /** Flies past the waypoint of `turn`, which must be active; a turn on the stack at any time fails the flight */
    async function flyPass(flight: Flight, turn: Turn): Promise<PassRecord> {
        expect(flight.nav.activeIdent).toBe(turn.ident);
        await flight.flyUntil(() => !flight.nav.waypointAlert, {timeout: 120, description: `the alert before ${turn.ident} off`});
        await flight.flyUntil(() => flight.nav.waypointAlert, {timeout: 300, description: `the alert of ${turn.ident}`});
        const onset = flight.t;
        let passage: number | null = null;
        let alertDropped = false;
        await flight.flyUntil(() => {
            if (passage === null && pastLine(flight.aircraft, turn.at, turn.inbound) >= 0) {
                passage = flight.t;
            }
            if (flight.nav.activeIdent !== turn.ident) {
                return true;
            }
            alertDropped ||= !flight.nav.waypointAlert;
            return false;
        }, {timeout: 120, description: `the sequencing of ${turn.ident}`});
        const record = {
            onset, passage: passage ?? flight.t, sequencing: flight.t, pastAbeam: pastLine(flight.aircraft, turn.at, turn.inbound),
            dtkAtSequencing: flight.nav.dtkTrue, alertDropped, alertEnd: 0,
        };
        expect(flight.nav.activeIdent).toBe(turn.nextIdent);
        await flight.flyUntil(() => !flight.nav.waypointAlert, {timeout: 5, description: `the end of the alert of ${turn.ident}`});
        record.alertEnd = flight.t;
        return record;
    }

    async function startWithoutAnticipation(): Promise<Flight> {
        const flight = await startPlan();
        await disableAnticipation(flight);
        await showFpl0(flight);
        flight.monitor('no turn without turn anticipation', f => turnStack(f) === 0 || `a turn on the stack, ${f.nav.activeIdent} active`);
        return flight;
    }

    it('sequences at the abeam line with anticipation off', async () => {
        const flight = await startWithoutAnticipation();
        for (const turn of TURNS) {
            const r = await flyPass(flight, turn);
            // Sequenced in the calculation that finds the waypoint abeam (FROM): past it within a tick of flight, and the
            // DTK the next leg's in that calculation (#407; the trainer, 2026-10-27, run a12)
            expect(r.pastAbeam, turn.ident).toBeGreaterThanOrEqual(-POSITION_TOLERANCE_NM);
            expect(r.pastAbeam, turn.ident).toBeLessThanOrEqual(TICK_NM + POSITION_TOLERANCE_NM);
            expect(angleBetween(r.dtkAtSequencing, turn.next), turn.ident).toBeLessThan(1);
        }
        expect(flight.nav.activeIdent).toBe('FPD');
        expect(flight.unit.errors).toEqual([]);
    });

    it('the alert comes about 36 s before the waypoint with anticipation off', async () => {
        const flight = await startWithoutAnticipation();
        for (const turn of TURNS) {
            const r = await flyPass(flight, turn);
            expect(r.passage - r.onset, turn.ident).toBeGreaterThanOrEqual(33);
            expect(r.passage - r.onset, turn.ident).toBeLessThanOrEqual(40);
            // On to the sequencing, off within a calculation after it
            expect(r.alertDropped, turn.ident).toBe(false);
            expect(r.alertEnd - r.sequencing, turn.ident).toBeLessThanOrEqual(1.25);
        }
    });
});

describe('a scrolled FPL 0 and a turn that starts without an alert before it (#659)', () => {
    //The report of 2026-12-28 (docs/kln89-trainer-data/2026-12-28/report-fpl-window.md), "Entry and alert on FPL 0", point 3
    it('goes back to the active leg as the turn starts', async () => {
        //FPB is 10 NM north of FPA, and the rest of the plan goes east from there: a right turn of 90 degrees at FPB
        const eastOf = (nm: number): LatLon => pointFrom(FPB, 90, nm);
        const legs: Facility[] = [vor('FPA', FPA.lat, FPA.lon), vor('FPB', FPB.lat, FPB.lon),
            ...[10, 20, 30, 40, 50, 60, 70].map((nm, i) => vor(`E${i + 3}`, eastOf(nm).lat, eastOf(nm).lon))];
        const before = (nm: number): LatLon => pointFrom(FPA, 0, distanceNm(FPA, FPB) - nm);
        const start = before(9);
        const flight = await Flight.start({
            world: new World().add(...legs),
            storage: savedFlightplan(0, legs),
            aircraft: {lat: start.lat, lon: start.lon, altitudeFt: 3000, groundspeedKt: GS, trackTrue: 0},
        });
        await flight.flyUntil(() => flight.nav.activeIdent !== null, {timeout: 5, description: 'a waypoint active'});
        await showFpl0(flight);
        flight.unit.panel.crsr();
        await flight.unit.ticks();
        for (let i = 0; i < 8; i++) {
            flight.unit.panel.outer(1);
            await flight.unit.ticks();
        }
        flight.unit.panel.crsr();
        await flight.fly(2);
        const numbers = () => pageRows(flight.unit).map(row => row.substring(1, 3).trim());
        expect(numbers()).toEqual(['6', '7', '8', '9']);
        expect([flight.nav.activeIdent, flight.nav.waypointAlert, turnStack(flight)]).toEqual(['FPB', false, 0]);

        await flight.flyUntil(() => flight.props.memory.nav.activeWaypoint.turnPlan === TurnPlan.AT_LEAD, {timeout: 60, description: 'a turn at the lead planned'});
        expect(flight.nav.waypointAlert).toBe(false);
        //A jump over the 20 s of the alert before the turn, to a place inside the lead of 0.63 NM
        flight.teleport(before(0.6));
        const alertWithoutTurn: number[] = [];
        await flight.flyUntil(() => {
            if (flight.nav.waypointAlert && turnStack(flight) === 0) {
                alertWithoutTurn.push(flight.t);
            }
            return turnStack(flight) > 0;
        }, {timeout: 10, description: 'the turn at FPB', stepSeconds: 1 / 16});
        expect(alertWithoutTurn).toEqual([]);
        await flight.fly(0.5);
        //The turn, not the sequencing: FPB is still active
        expect([flight.nav.activeIdent, flight.nav.waypointAlert]).toEqual(['FPB', true]);
        expect(numbers()).toEqual(['1', '2', '3', '9']);
    });
});

describe('a Direct To to a later waypoint of FPL 0 (3-32, 4-12)', () => {
    it('a Direct To to a later waypoint of the plan continues the plan after it', async () => {
        const flight = await startPlan();
        await flight.fly(10);
        // FPC typed on the Direct To page: the plan holds it, so the Direct To flies its leg of the plan (4-12)
        await flight.panel.directTo('FPC');
        const from = {lat: flight.aircraft.lat, lon: flight.aircraft.lon};
        expect(isDirectTo(flight)).toBe(true);
        expect(flight.props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(2);
        await flight.fly(2);
        expect(pageRows(flight.unit)[0]).toBe(`       ${DIRECT_TO}${ARROW} FPC   `);
        expect(angleBetween(flight.nav.dtkTrue, courseDeg(from, FPC))).toBeLessThan(1);

        // FPC is not skipped and FPB is not flown: the turn at FPC onto the plan's next leg is anticipated
        flight.monitor('FPC or FPD active', f => f.nav.activeIdent === 'FPC' || f.nav.activeIdent === 'FPD' || `${f.nav.activeIdent} active`);
        await flight.flyUntil(() => turnStack(flight) > 0, {timeout: 300, description: 'the turn at FPC'});
        expect(flight.nav.activeIdent).toBe('FPC');
        expect(angleBetween(flight.nav.dtkTrue, TURNS[1].next)).toBeLessThan(1);
        await flight.flyUntil(() => flight.nav.activeIdent !== 'FPC', {timeout: 60, description: 'the sequencing of FPC'});

        // The plan continues: FPD active on the leg FPC to FPD, no longer a Direct To, NAV 1's leg line
        expect(flight.nav.activeIdent).toBe('FPD');
        expect(isDirectTo(flight)).toBe(false);
        expect(flight.props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(3);
        await flight.fly(1);
        expect(pageRows(flight.unit)[0]).toBe(` FPC    ${ARROW} FPD   `);
        await flight.flyUntil(() => distanceNm(flight.aircraft, FPD) < 2, {timeout: 120, description: '2 NM before FPD'});
        expect(Math.abs(crossTrackNm(flight.aircraft, FPC, TURNS[1].next))).toBeLessThan(0.1);
        expect(Math.abs(flight.nav.xtkNm!)).toBeLessThan(0.1);
        expect(flight.unit.errors).toEqual([]);
    });
});
