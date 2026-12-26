import {describe, expect, it} from 'vitest';
import {GeoCircle, LegTurnDirection, UnitType} from '@microsoft/msfs-sdk';
import {ArcData} from '../../../../src/data/flightplan/ArcData';
import {Flightplan, KLNFlightplanLeg, KLNLegType} from '../../../../src/data/flightplan/Flightplan';
import {FakeNav, fakeNav} from '../../../../testing/nav/fakeNav';
import {vor} from '../../../../testing/navdata/builders';
import {pointFrom} from '../../../../testing/navdata/geometry';
import {coreSimEnv} from '../../../../testing/sim/install';

const B_POS = {lat: 47, lon: 9};

interface TurnOptions {
    gs: number;
    /** The turn at BBB, positive to the right, from the course 090 */
    turn: number;
    /** NM, 30 by default */
    inbound?: number;
    outbound?: number;
    turnAnticipation?: boolean;
    /** Changes the legs AAA, BBB, CCC */
    legs?: (legs: KLNFlightplanLeg[]) => void;
}

/** AAA, BBB and CCC with the turn at BBB, the aircraft `before` NM before BBB on course, BBB active, nothing calculated yet */
function beforeTurn(before: number, o: TurnOptions): FakeNav {
    coreSimEnv().magvar = () => 0;
    const a = pointFrom(B_POS, 270, o.inbound ?? 30);
    const c = pointFrom(B_POS, 90 + o.turn, o.outbound ?? 30);
    const legs: KLNFlightplanLeg[] = [vor('AAA', a.lat, a.lon), vor('BBB', B_POS.lat, B_POS.lon), vor('CCC', c.lat, c.lon)].map(wpt => ({wpt, type: KLNLegType.USER}));
    o.legs?.(legs);
    const pos = pointFrom(B_POS, 270, before);
    const nav = fakeNav({lat: pos.lat, lon: pos.lon, groundspeed: o.gs, trackTrue: 90, turnAnticipation: o.turnAnticipation ?? true});
    const fpl0 = (nav.state.activeWaypoint as unknown as { fpl0: Flightplan }).fpl0;
    legs.forEach((leg, i) => fpl0.insertLeg(i, leg));
    nav.state.activeWaypoint.activateFpl0();
    expect(nav.state.activeWaypoint.getActiveWpt()!.icaoStruct.ident).toBe('BBB');
    return nav;
}

/** Flies toward BBB one calculation a second: how far before it the alert and the turn are first on, null for one that never is */
function fly(from: number, o: TurnOptions): { alertNm: number | null, turnNm: number | null } {
    const nav = beforeTurn(from, o);
    let alertNm: number | null = null;
    for (let nm = from; nm > 0; nm -= o.gs / 3600) {
        const pos = pointFrom(B_POS, 270, nm);
        nav.move(pos.lat, pos.lon);
        nav.tick();
        if (nav.state.waypointAlert && alertNm === null) {
            alertNm = nm;
        }
        if (nav.state.activeWaypoint.ownTurnStarted) {
            return {alertNm, turnNm: nm};
        }
    }
    return {alertNm, turnNm: null};
}

/** The roll-in in front of a turn: the time to a bank at 5 degrees a second */
const rollIn = (bank: number, gs: number) => bank / 5 * gs / 3600;

/** The standard-rate bank limited to 25 degrees */
const standardBank = (gs: number) => Math.min(Math.atan(gs / 362.1) * 180 / Math.PI, 25);

/** The turn starts in the last calculation before its turn point, so at most the distance of one calculation early */
function expectStart(nm: number | null, turnPoint: number, gs: number): void {
    expect(nm).not.toBeNull();
    expect(nm!).toBeGreaterThan(turnPoint - 0.01);
    expect(nm!).toBeLessThan(turnPoint + gs / 3600 + 0.01);
}

// KLN 90B 4-8, KLN 89 4-9; the KLN 89 trainer, 2026-12-26 (docs/kln89-trainer-data/2026-12-26/report-straight-turns.md)
describe('the start of a turn before a short leg (#612)', () => {
    it.each([[120, 90, 1, 0.5], [240, 120, 4, 2.0], [240, 90, 2, 1.0]])('at %d kt a turn of %d degrees before a leg of %d NM has a lead of %f NM', (gs, turn, outbound, lead) => {
        const {turnNm} = fly(4, {gs, turn, outbound});
        expectStart(turnNm, lead + rollIn(standardBank(gs), gs), gs);
    });

    it('takes the length along the arc where an aircraft too fast for its circle turns onto a DME arc (#605)', () => {
        // A right arc of 5 NM and 40 degrees, 3.49 NM along it, that starts at BBB on the course 180: its VOR lies west of BBB. The
        // circle would need about 60 degrees of bank at 240 kt. Uncapped the lead of 90 degrees is 1.80 NM
        const station = pointFrom(B_POS, 270, 5);
        const end = pointFrom(station, 130, 5);
        const legs = (l: KLNFlightplanLeg[]) => {
            l[2] = {...l[2], wpt: vor('CCC', end.lat, end.lon)};
            l[1].arcData = {
                beginRadial: 90, beginPoint: B_POS, entryPoint: B_POS, entryFacility: l[1].wpt, endRadial: 130, endFacility: l[2].wpt, endPoint: end,
                turnDirection: LegTurnDirection.Right, vor: vor('STN', station.lat, station.lon), entryTerminal: true, movable: false,
                circle: GeoCircle.createFromPoint(station, UnitType.NMILE.convertTo(5, UnitType.GA_RADIAN)).reverse(),
            } as unknown as ArcData;
        };
        expectStart(fly(4, {gs: 240, turn: 90, legs}).turnNm, 1.745 + rollIn(25, 240), 240);
    });
});

// KLN 90B 4-8, KLN 89 4-9; the KLN 89 trainer, 2026-12-26. The bank is at most the turn angle, and the roll-in is that of this bank
describe('the start of a small turn (#615)', () => {
    it.each([[240, 10, 0.418], [240, 5, 0.421], [120, 10, 0.105], [240, -10, 0.418]])('at %d kt a turn of %d degrees has a lead of %f NM and a short roll-in', (gs, turn, lead) => {
        const {turnNm} = fly(3, {gs, turn});
        expectStart(turnNm, lead + rollIn(Math.abs(turn), gs), gs);
    });
});
