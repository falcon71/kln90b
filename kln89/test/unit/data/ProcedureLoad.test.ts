import {describe, expect, it} from 'vitest';
import {AirportFacility, Facility} from '@microsoft/msfs-sdk';
import {fakeNav} from '@klncore/testing/nav/fakeNav';
import {airport, intersection, ndb, vor} from '@klncore/testing/navdata/builders';
import {KLNFlightplanLeg, KLNLegType} from '@klncore/data/flightplan/Flightplan';
import {MessageHandler} from '@klncore/data/MessageHandler';
import {KLN89B_FLIGHTPLAN_SIZES} from '../../../src/data/flightplan/KLN89BFlightplanSizes';
import {PageProps} from '../../../src/pages/Page';
import {
    adjacentDuplicate,
    loadSidStar,
    planSidStarLoad,
    postLoadMessages,
    ProcedureLoadEvents,
    SidStarLoadPlan,
} from '../../../src/data/ProcedureLoad';
import {loadApproach, planApproachLoad} from '../../../src/data/ApproachLoad';

// The plan and the load of a SID or STAR (design of session 20, section 7; the trainer, 2026-12-11, report of session 20,
// sections 4, F2 to F5 and G1 to G3), on facilities of their own around Milwaukee and Waukegan

const kmke = airport('KMKE', 42.9472, -87.8966);
const kugn = airport('KUGN', 42.4222, -87.8679);
const c29 = airport('C29', 43.1000, -88.4000);
const bae = vor('BAE', 43.1172, -88.2242);
const adame = intersection('ADAME', 43.3000, -88.5000);
const trudo = intersection('TRUDO', 42.6000, -88.2000);
const veena = intersection('VEENA', 42.6500, -88.1300);
const matru = intersection('MATRU', 42.7000, -88.0600);
const bukki = intersection('BUKKI', 42.7500, -88.0000);
const cappy = intersection('CAPPY', 42.8000, -87.9300);
const mk = ndb('MK', 42.8700, -87.9000);
const ug = ndb('UG', 42.4628, -87.8170);
const volon = intersection('VOLON', 42.4800, -87.9700);
const kenos = intersection('KENOS', 42.5000, -87.9500);

const en = (wpt: Facility): KLNFlightplanLeg => ({wpt, type: KLNLegType.USER});
const proc = (type: KLNLegType, parent: AirportFacility) => (wpt: Facility): KLNFlightplanLeg => ({wpt, type, parentFacility: parent});
/** TRUDO1 to RW01L as the trainer shows it (section 1, F2) */
const trudo1 = (): KLNFlightplanLeg[] => [trudo, veena, matru, bukki, cappy].map(proc(KLNLegType.STAR, kmke));
/** NDB 01L of KMKE as idents: MK MK BAE (the suffixes do not matter here) */
const ndb01l = (): KLNFlightplanLeg[] => [mk, mk, bae].map(proc(KLNLegType.APP, kmke));
const ndb23 = (): KLNFlightplanLeg[] => [ug, ug].map(proc(KLNLegType.APP, kugn));
const ugn7 = (): KLNFlightplanLeg[] => [volon, kenos].map(proc(KLNLegType.SID, kugn));

/** The engine over FPL 0 of the KLN 89's sizes, holding the legs */
function rig(legs: KLNFlightplanLeg[]) {
    const nav = fakeNav({lat: 43, lon: -88, groundspeed: 0, trackTrue: 0, sizes: KLN89B_FLIGHTPLAN_SIZES});
    const fpl0 = nav.state.activeWaypoint.fpl0;
    fpl0.loadLegs(legs);
    const handler = new MessageHandler();
    const props = {memory: {flightplans: [fpl0]}, messageHandler: handler, bus: nav.bus} as unknown as PageProps;
    return {nav, fpl0, handler, props};
}

const plan = (legs: KLNFlightplanLeg[], type: KLNLegType.SID | KLNLegType.STAR, at: AirportFacility, procedure: KLNFlightplanLeg[]) => {
    const r = rig(legs);
    return planSidStarLoad(r.fpl0, r.nav.state.activeWaypoint, at, type, procedure);
};

const idents = (legs: KLNFlightplanLeg[]): string[] => legs.map(leg => leg.wpt.icaoStruct.ident);

describe('where a STAR goes (design of session 20, section 7.1)', () => {
    it('in front of the airport (the trainer, F3)', () => {
        expect(plan([en(bae), en(kmke)], KLNLegType.STAR, kmke, trudo1()))
            .toEqual({insertAt: 1, addAirport: null, adjacentDuplicate: null, room: [], redundant: false});
    });

    it('in front of the last occurrence of the airport on a round trip (#480)', () => {
        expect(plan([en(kmke), en(bae), en(kmke)], KLNLegType.STAR, kmke, trudo1())?.insertAt).toBe(2);
    });

    it('in front of the approach standing in front of the airport (the trainer, F4)', () => {
        expect(plan([en(bae), ...ndb01l(), en(kmke)], KLNLegType.STAR, kmke, trudo1()))
            .toEqual({insertAt: 1, addAirport: null, adjacentDuplicate: null, room: [], redundant: false});
    });

    it('behind an approach to another airport standing right before the airport (design 7.1: the approach that ends there)', () => {
        //The approach to KUGN went to the end (#536), and the pilot appended KMKE after it
        expect(plan([en(bae), ...ndb23(), en(kmke)], KLNLegType.STAR, kmke, trudo1()))
            .toEqual({insertAt: 3, addAirport: null, adjacentDuplicate: null, room: [], redundant: false});
    });

    it('in front of an approach to the airport when FPL 0 lacks the airport, adding none (the trainer, G1)', () => {
        expect(plan([en(adame), en(bae), ...ndb01l()], KLNLegType.STAR, kmke, trudo1()))
            .toEqual({insertAt: 2, addAirport: null, adjacentDuplicate: null, room: [], redundant: false});
    });

    it('an approach to another airport does not stand for the STAR\'s: appended with its airport (a call of the design, 7.1)', () => {
        expect(plan([en(bae), ...ndb23()], KLNLegType.STAR, kmke, trudo1()))
            .toEqual({insertAt: 3, addAirport: 'end', adjacentDuplicate: null, room: [], redundant: false});
    });

    it('appended with the airport after it when FPL 0 lacks both (the trainer, section 4), also onto an empty FPL 0 (F2)', () => {
        expect(plan([en(adame), en(bae)], KLNLegType.STAR, kmke, trudo1()))
            .toEqual({insertAt: 2, addAirport: 'end', adjacentDuplicate: null, room: [], redundant: false});
        expect(plan([], KLNLegType.STAR, kmke, trudo1()))
            .toEqual({insertAt: 0, addAirport: 'end', adjacentDuplicate: null, room: [], redundant: false});
    });

    it('counts without the old STAR, which the load replaces (F5)', () => {
        const old = [trudo, veena].map(proc(KLNLegType.STAR, kmke));
        expect(plan([en(bae), ...old, en(kmke)], KLNLegType.STAR, kmke, trudo1()))
            .toEqual({insertAt: 1, addAirport: null, adjacentDuplicate: null, room: [], redundant: false});
    });
});

describe('where a SID goes (design of session 20, section 7.1)', () => {
    it('right after the first occurrence of its airport (#480, 5-31)', () => {
        expect(plan([en(kugn), en(bae), en(kugn)], KLNLegType.SID, kugn, ugn7()))
            .toEqual({insertAt: 1, addAirport: null, adjacentDuplicate: null, room: [], redundant: false});
    });

    it('the airport at the start and the SID after it when FPL 0 lacks the airport (a call of the design, 7.1)', () => {
        expect(plan([en(bae), en(c29)], KLNLegType.SID, kugn, ugn7()))
            .toEqual({insertAt: 0, addAirport: 'start', adjacentDuplicate: null, room: [], redundant: false});
    });

    it('a STAR does not count as the SID\'s old procedure', () => {
        expect(plan([en(kugn), en(bae), ...trudo1(), en(kmke)], KLNLegType.SID, kugn, ugn7())?.insertAt).toBe(1);
    });
});

describe('the duplicates (design of session 20, section 7.2; the trainer, F3, G3)', () => {
    it('the en route copy of the STAR\'s first fix right in front of the airport', () => {
        expect(plan([en(bae), en(trudo), en(kmke)], KLNLegType.STAR, kmke, trudo1()))
            .toEqual({insertAt: 2, addAirport: null, adjacentDuplicate: 1, room: [], redundant: false});
    });

    it('right in front of the end, with the airport question', () => {
        expect(plan([en(bae), en(trudo)], KLNLegType.STAR, kmke, trudo1()))
            .toEqual({insertAt: 2, addAirport: 'end', adjacentDuplicate: 1, room: [], redundant: false});
    });

    it('right in front of the approach that stands for the airport (G3)', () => {
        expect(plan([en(adame), en(bae), en(trudo), ...ndb01l()], KLNLegType.STAR, kmke, trudo1()))
            .toEqual({insertAt: 3, addAirport: null, adjacentDuplicate: 2, room: [], redundant: false});
    });

    it('a copy anywhere else stays and is redundant; the STAR\'s last fix right before the airport too', () => {
        expect(plan([en(trudo), en(bae), en(kmke)], KLNLegType.STAR, kmke, trudo1()))
            .toEqual({insertAt: 2, addAirport: null, adjacentDuplicate: null, room: [], redundant: true});
        expect(plan([en(bae), en(cappy), en(kmke)], KLNLegType.STAR, kmke, trudo1()))
            .toEqual({insertAt: 2, addAirport: null, adjacentDuplicate: null, room: [], redundant: true});
    });

    it('only an en route leg is a duplicate: a SID\'s leg with the STAR\'s first fix in front of the airport is neither', () => {
        const sidLegs = [volon, trudo].map(proc(KLNLegType.SID, kugn));
        expect(plan([en(kugn), ...sidLegs, en(kmke)], KLNLegType.STAR, kmke, trudo1()))
            .toEqual({insertAt: 3, addAirport: null, adjacentDuplicate: null, room: [], redundant: false});
    });

    it('adjacentDuplicate: the en route leg right before the place with the ICAO of the first leg, else null', () => {
        const legs = trudo1();
        expect(adjacentDuplicate([en(bae), en(trudo)], 2, legs)).toBe(1);
        expect(adjacentDuplicate([en(trudo), en(bae)], 2, legs)).toBeNull();
        expect(adjacentDuplicate([en(trudo), en(bae)], 0, legs)).toBeNull();
        expect(adjacentDuplicate([proc(KLNLegType.APP, kmke)(trudo)], 1, legs)).toBeNull();
        expect(adjacentDuplicate([en(trudo)], 1, [])).toBeNull();
    });
});

/** 20 en route waypoints from ADAME, the last `last`, then `appLegs` approach legs of KMKE */
function fullPlan(first: Facility, last: Facility, appLegs: number): KLNFlightplanLeg[] {
    const middle = Array.from({length: 18}, (_, i) => en(intersection(`WP${String(i).padStart(3, '0')}`, 43 + i / 100, -88)));
    const app = Array.from({length: appLegs}, () => proc(KLNLegType.APP, kmke)(mk));
    return [en(first), ...middle, ...app, en(last)];
}

describe('room (design of session 20, section 7.4)', () => {
    const names = (planned: SidStarLoadPlan | null) => planned && {...planned, room: idents(planned.room)};

    it('a STAR of five legs onto 35: the first five en route waypoints go', () => {
        expect(names(plan(fullPlan(adame, kmke, 15), KLNLegType.STAR, kmke, trudo1())))
            .toEqual({insertAt: 14, addAirport: null, adjacentDuplicate: null, room: ['ADAME', 'WP000', 'WP001', 'WP002', 'WP003'], redundant: false});
    });

    it('the airport the question adds counts toward the 20 en route waypoints', () => {
        expect(names(plan(fullPlan(adame, c29, 0), KLNLegType.STAR, kmke, trudo1())))
            .toEqual({insertAt: 19, addAirport: 'end', adjacentDuplicate: null, room: ['ADAME'], redundant: false});
    });

    //The trainer, 2027-01-01: KAUW goes and is added again, which takes one more waypoint than the SID needs
    it('a SID whose airport is the first to go: the airport is added again, and one more waypoint goes for it (#739)', () => {
        expect(names(plan(fullPlan(kugn, kmke, 15), KLNLegType.SID, kugn, ugn7())))
            .toEqual({insertAt: 0, addAirport: 'start', adjacentDuplicate: null, room: ['KUGN', 'WP000', 'WP001'], redundant: false});
    });

    //The trainer, 2027-01-01
    it('a SID whose airport goes while a later copy of it stays: behind that copy, without the airport question (#739)', () => {
        expect(names(plan(fullPlan(kugn, kugn, 15), KLNLegType.SID, kugn, ugn7())))
            .toEqual({insertAt: 33, addAirport: null, adjacentDuplicate: null, room: ['KUGN', 'WP000'], redundant: false});
    });

    it('null where the waypoints to delete reach the target of a Direct To, which as the next one stays (#739)', () => {
        const target = (index: number) => {
            const r = rig(fullPlan(adame, kmke, 15));
            r.nav.state.activeWaypoint.directToFlightplanIndex(c29, index);
            return planSidStarLoad(r.fpl0, r.nav.state.activeWaypoint, kmke, KLNLegType.STAR, trudo1());
        };
        expect(target(4)).toBeNull();
        expect(names(target(5))?.room).toEqual(['ADAME', 'WP000', 'WP001', 'WP002', 'WP003']);
    });

    it('null where the other procedures and this one pass the 35 by themselves', () => {
        const app = Array.from({length: 32}, () => proc(KLNLegType.APP, kmke)(mk));
        expect(plan([en(adame), ...app, en(kmke)], KLNLegType.STAR, kmke, trudo1())).toBeNull();
    });
});

describe('loadSidStar (design of session 20, section 7)', () => {
    function load(legs: KLNFlightplanLeg[], type: KLNLegType.SID | KLNLegType.STAR, at: AirportFacility, procedure: KLNFlightplanLeg[]) {
        const r = rig(legs);
        const planned = planSidStarLoad(r.fpl0, r.nav.state.activeWaypoint, at, type, procedure) as SidStarLoadPlan;
        let published = 0;
        r.nav.bus.getSubscriber<{ flightplanChanged: unknown }>().on('flightplanChanged').handle(() => published++);
        let loaded = 0;
        r.nav.bus.getSubscriber<ProcedureLoadEvents>().on('procedureLoaded').handle(() => loaded++);
        //The bus hands a new subscriber the last publish at once
        published = 0;
        loadSidStar(r.props, type, at, procedure, planned);
        return {...r, published, loaded, texts: r.handler.getMessages().map(m => m.message.join('/'))};
    }

    it('a STAR and its airport appended, the adjacent duplicate deleted with its message, in one publish (F3)', () => {
        const r = load([en(bae), en(trudo)], KLNLegType.STAR, kmke, trudo1());
        expect(idents(r.fpl0.getLegs())).toEqual(['BAE', 'TRUDO', 'VEENA', 'MATRU', 'BUKKI', 'CAPPY', 'KMKE']);
        expect(r.fpl0.getLegs().map(leg => leg.type)).toEqual([KLNLegType.USER, ...Array(5).fill(KLNLegType.STAR), KLNLegType.USER]);
        expect(r.texts).toEqual(['TRUDO Deleted/From FPL 0']);
        expect(r.published).toBe(1);
        expect(r.loaded).toBe(1);
    });

    it('a SID with its airport at the start (a call of the design, 7.1)', () => {
        const r = load([en(bae), en(c29)], KLNLegType.SID, kugn, ugn7());
        expect(idents(r.fpl0.getLegs())).toEqual(['KUGN', 'VOLON', 'KENOS', 'BAE', 'C29']);
        expect(r.texts).toEqual([]);
    });

    it('a SID and its airport at the start of 20 en route waypoints: the first one goes, the SID stays in front (a call of the design, 7.1, 7.4)', () => {
        const wpts = Array.from({length: 20}, (_, i) => intersection(`WP${String(i).padStart(3, '0')}`, 43 + i / 100, -88));
        const r = load(wpts.map(en), KLNLegType.SID, kugn, ugn7());
        expect(idents(r.fpl0.getLegs())).toEqual(['KUGN', 'VOLON', 'KENOS', ...wpts.slice(1).map(w => w.icaoStruct.ident)]);
        expect(r.fpl0.getLegs().length).toBe(22);
        expect(r.fpl0.getLegs().map(leg => leg.type).slice(0, 3)).toEqual([KLNLegType.USER, KLNLegType.SID, KLNLegType.SID]);
    });

    it('a replace drops the old STAR with a waypoint inserted into it (F5)', () => {
        const old = [trudo, veena, c29, matru].map(proc(KLNLegType.STAR, kmke));
        const r = load([en(bae), ...old, en(kmke)], KLNLegType.STAR, kmke, trudo1());
        expect(idents(r.fpl0.getLegs())).toEqual(['BAE', 'TRUDO', 'VEENA', 'MATRU', 'BUKKI', 'CAPPY', 'KMKE']);
    });

    it('the room\'s waypoints go, the STAR in front of the approach', () => {
        const r = load(fullPlan(adame, kmke, 15), KLNLegType.STAR, kmke, trudo1());
        const legs = r.fpl0.getLegs();
        expect(legs.length).toBe(35);
        expect(idents(legs).slice(0, 2)).toEqual(['WP004', 'WP005']);
        expect(idents(legs.slice(14, 19))).toEqual(['TRUDO', 'VEENA', 'MATRU', 'BUKKI', 'CAPPY']);
        expect(legs[19].type).toBe(KLNLegType.APP);
        expect(r.texts).toEqual([]);
    });

    //The trainer, 2027-01-01, with an approach: three were asked for where the duplicate would have saved one
    it('the adjacent duplicate frees no room: as many go as without it, and FPL 0 is left at 34 (#739)', () => {
        //18 en route waypoints, TRUDO, 14 approach legs, KMKE: 34 legs, and five STAR legs need four to go
        const middle = Array.from({length: 18}, (_, i) => en(intersection(`WP${String(i).padStart(3, '0')}`, 43 + i / 100, -88)));
        const app = Array.from({length: 14}, () => proc(KLNLegType.APP, kmke)(mk));
        const r = load([...middle, en(trudo), ...app, en(kmke)], KLNLegType.STAR, kmke, trudo1());
        const wps = ['WP004', 'WP005', 'WP006', 'WP007', 'WP008', 'WP009', 'WP010', 'WP011', 'WP012', 'WP013',
            'WP014', 'WP015', 'WP016', 'WP017'];
        expect(idents(r.fpl0.getLegs())).toEqual([...wps, 'TRUDO', 'VEENA', 'MATRU', 'BUKKI', 'CAPPY', ...Array(14).fill('MK'), 'KMKE']);
        expect(r.fpl0.getLegs()[14].type).toBe(KLNLegType.STAR);
        expect(r.fpl0.getLegs().length).toBe(34);
        expect(r.texts).toEqual(['TRUDO Deleted/From FPL 0']);
    });

    it('Redundant WPTs In FPL for a copy that stays', () => {
        const r = load([en(trudo), en(bae), en(kmke)], KLNLegType.STAR, kmke, trudo1());
        expect(r.texts).toEqual(['Redundant WPTs In FPL/Edit Enroute WPTs/As Necessary']);
    });
});

describe('a load that needs room behind a procedure at the start of FPL 0', () => {
    /** 14 waypoints of a STAR, KMKE and 19 more en route, 34 in all, and the four waypoints of an approach to KMKE loaded */
    function loadBehindStar(): string[] {
        const wpts = (name: string, count: number, lat: number) =>
            Array.from({length: count}, (_, i) => intersection(`${name}${String(i).padStart(3, '0')}`, lat + i / 100, -88));
        const r = rig([...wpts('ST', 14, 42).map(proc(KLNLegType.STAR, kmke)), en(kmke), ...wpts('WP', 19, 44).map(en)]);
        const approach = [mk, mk, mk, bae].map(proc(KLNLegType.APP, kmke));
        loadApproach(r.props, approach, planApproachLoad(r.fpl0, r.nav.state.activeWaypoint, kmke, approach)!);
        expect(r.fpl0.getLegs().length).toBe(35);
        return idents(r.fpl0.getLegs());
    }

    //The trainer, 2027-01-01: KMKE and the two en route waypoints behind it go, and the approach goes to the end
    it('deletes the first en route waypoints and leaves the STAR whole (#739)', () => {
        const loaded = loadBehindStar();
        expect(loaded.slice(0, 15)).toEqual([...Array.from({length: 14}, (_, i) => `ST${String(i).padStart(3, '0')}`), 'WP002']);
        expect(loaded.slice(31)).toEqual(['MK', 'MK', 'MK', 'BAE']);
    });

    //The trainer, 2027-01-01: BAE, a waypoint of the approach, right behind KMKE goes with the room; further back it stays
    it.each([['goes with the room: no message', 1, []], ['stays: Redundant', 18, ['Redundant WPTs In FPL/Edit Enroute WPTs/As Necessary']]])(
        'an en route copy of a waypoint of the approach that %s (#739)', (_, index, texts) => {
            const enRoute: Facility[] = [kmke, ...Array.from({length: 18}, (_, i) => intersection(`WP${String(i).padStart(3, '0')}`, 44 + i / 100, -88))];
            enRoute.splice(index, 0, bae);
            const star = Array.from({length: 14}, (_, i) => proc(KLNLegType.STAR, kmke)(intersection(`ST${i}`, 42 + i / 100, -88)));
            const r = rig([...star, ...enRoute.map(en)]);
            const approach = [mk, mk, mk, bae].map(proc(KLNLegType.APP, kmke));
            loadApproach(r.props, approach, planApproachLoad(r.fpl0, r.nav.state.activeWaypoint, kmke, approach)!);
            expect(r.handler.getMessages().map(m => m.message.join('/'))).toEqual(texts);
        });

    //The trainer, 2027-01-01: NDB 01L with MK in front of KMKE, a Direct To to that MK
    it('the adjacent duplicate with the Direct To on it loads, and the Direct To goes to the approach\'s copy (#739)', () => {
        const wps = Array.from({length: 17}, (_, i) => intersection(`WP${String(i).padStart(3, '0')}`, 44 + i / 100, -88));
        const star = Array.from({length: 14}, (_, i) => proc(KLNLegType.STAR, kmke)(intersection(`ST${i}`, 42 + i / 100, -88)));
        const r = rig([...star, ...[kmke, ...wps, mk, kmke].map(en)]);
        const active = r.nav.state.activeWaypoint;
        active.directToFlightplanIndex(c29, 32);
        const approach = [mk, mk, mk, bae].map(proc(KLNLegType.APP, kmke));
        const planned = planApproachLoad(r.fpl0, active, kmke, approach)!;
        expect(idents(planned.room)).toEqual(['KMKE', 'WP000', 'WP001']);
        loadApproach(r.props, approach, planned);
        expect(idents(r.fpl0.getLegs()).slice(28)).toEqual(['WP016', 'MK', 'MK', 'MK', 'BAE', 'KMKE']);
        expect([active.isDctNavigation(), active.getActiveLeg()]).toEqual([true, approach[0]]);
    });
});

describe('postLoadMessages', () => {
    it('the deleted ident left-aligned in five cells, then Redundant (the program\'s %-5.5s)', () => {
        const r = rig([]);
        postLoadMessages(r.props, 'UG', true);
        expect(r.handler.getMessages().map(m => m.message.join('/')))
            .toEqual(['UG    Deleted/From FPL 0', 'Redundant WPTs In FPL/Edit Enroute WPTs/As Necessary']);
    });

    it('nothing for no duplicate', () => {
        const r = rig([]);
        postLoadMessages(r.props, null, false);
        expect(r.handler.getMessages()).toEqual([]);
    });
});
