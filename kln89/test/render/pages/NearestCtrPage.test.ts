import {describe, expect, it, vi} from 'vitest';
import {BitFlags, BoundaryFacility, BoundaryType, FacilitySearchType} from '@microsoft/msfs-sdk';
import {MemoryFacilityClient} from '@klncore/testing/navdata/MemoryFacilityClient';
import {ActualFacilityClient} from '@klncore/data/navdata/KLNFacilityLoader';
import {circularAirspace} from '@klncore/testing/navdata/airspaces';
import {flashLooks, HOME, poweredUnit} from '../../harness/pages';
import {HeadlessUnit} from '../../harness/boot';
import {pageRows, showPage} from '../../harness/waypointPages';
import {CALC_TICK, moveAircraft, NM} from '../../harness/nearest';

// Sectors of one Center are airspaces of different shapes here: the core's areas() keeps one representative of airspaces that are copies of one another (AirspaceAreas)
// The CTR page of the NRST menu (KLN 89 3-32, figure 3-98; spec of session 7b, sections 7.3 and 7.5; the KLN 89
// trainer, 2026-12-06)

const HOME_AT: [number, number] = [HOME.lat, HOME.lon];
/** The look-up period: 10 s in display ticks of 250 ms */
const TEN_SECONDS = 40;
const BLANK = ' '.repeat(16);

function center(name: string, mhz: number, at: [number, number] = HOME_AT, radiusNm = 5): BoundaryFacility {
    return circularAirspace(name, BoundaryType.Center, at, radiusNm, {frequencyMHz: mhz, frequencyName: name});
}

async function unitWith(airspaces: BoundaryFacility[]): Promise<HeadlessUnit> {
    const {unit} = await poweredUnit({airspaces});
    await unit.ticks(CALC_TICK);
    return unit;
}

/** NRST, the choice CTR? (the eighth), ENT: the page is created, and no display tick has run since */
async function chooseCtr(unit: HeadlessUnit): Promise<void> {
    unit.panel.nrst();
    await unit.ticks();
    unit.panel.outer(7);
    unit.panel.ent();
}

/** chooseCtr, and the display ticks until the first look-up has answered */
async function openCtr(unit: HeadlessUnit): Promise<void> {
    await chooseCtr(unit);
    await unit.ticks(3);
}

const CENTER_MASK = BitFlags.createFlag(BoundaryType.Center);


/** A client over the memory navdata whose Center searches reject while `failing` is true; the other boundary searches answer */
function failingCenterClient(airspaces: BoundaryFacility[]): { client: ActualFacilityClient, fail: (on: boolean) => void } {
    const base = new MemoryFacilityClient([], airspaces);
    let failing = false;
    const client = Object.assign(Object.create(base), {
        startNearestSearchSessionWithIcaoStructs: async (type: FacilitySearchType) => {
            const session = await base.startNearestSearchSessionWithIcaoStructs(type);
            if (type === FacilitySearchType.Boundary) {
                const search = (session as any).searchNearest.bind(session);
                let mask = ~0;
                for (const name of ['setFilter', 'setBoundaryFilter']) {
                    const set = (session as any)[name].bind(session);
                    (session as any)[name] = (m: number) => {
                        mask = m;
                        set(m);
                    };
                }
                (session as any).searchNearest = (...args: unknown[]) =>
                    failing && mask === CENTER_MASK ? Promise.reject(new Error('the Center search failed')) : search(...args);
            }
            return session;
        },
    }) as ActualFacilityClient;
    return {client, fail: on => failing = on};
}

function statusRow4(unit: HeadlessUnit): string {
    return unit.screen.text()[3].substring(0, 6);
}

describe('the CTR page', () => {
    it('shows the Center and its frequencies', async () => {
        const unit = await unitWith([center('MEMPHIS 2', 132.85, HOME_AT, 6), center('MEMPHIS', 118.55)]);
        await openCtr(unit);
        expect(pageRows(unit)).toEqual(['MEMPHIS CTR     ', '      118.55    ', '      132.85    ', BLANK]);
        expect(statusRow4(unit)).toBe('CTR   ');
        expect(unit.screen.pageBarColumn()).toBeNull();
        expect(unit.errors).toEqual([]);
    });

    it('shows three frequencies at most', async () => {
        const unit = await unitWith([center('MEMPHIS 4', 134.1, HOME_AT, 8), center('MEMPHIS', 118.55), center('MEMPHIS 3', 132.85, HOME_AT, 7), center('MEMPHIS 2', 120.3, HOME_AT, 6)]);
        await openCtr(unit);
        expect(pageRows(unit)).toEqual(['MEMPHIS CTR     ', '      118.55    ', '      120.30    ', '      132.85    ']);
    });

    it('cuts a long name so that CTR stays', async () => {
        const unit = await unitWith([center('ALBUQUERQUE CENTRAL', 125.9)]);
        await openCtr(unit);
        expect(pageRows(unit)[0]).toBe('ALBUQUERQUE CTR ');
    });

    it('shows blank rows outside every Center', async () => {
        const unit = await unitWith([center('FAR', 125.9, [HOME.lat + 5, HOME.lon])]);
        await openCtr(unit);
        expect(pageRows(unit)).toEqual([BLANK, BLANK, BLANK, BLANK]);
        expect(statusRow4(unit)).toBe('CTR   ');
    });

    it('looks up again 10 s after its creation, not before', async () => {
        const {unit, props} = await poweredUnit({airspaces: [center('HERE', 118.55), center('THERE', 121.5, [HOME.lat + NM(100), HOME.lon])]});
        await unit.ticks(CALC_TICK);
        const asked = vi.spyOn(props.nearestUtils, 'getAirspacesAt');
        const centerLookUps = () => asked.mock.calls.filter(call => call[3] === CENTER_MASK).length;
        await chooseCtr(unit);
        await unit.ticks(3);
        expect(pageRows(unit)[0]).toBe('HERE CTR        ');
        moveAircraft(HOME.lat + NM(100), HOME.lon);
        //The look-up is due in the 40th display tick since the creation (3 so far); its answer shows within 3 ticks
        await unit.ticks(36);
        expect(centerLookUps()).toBe(1);
        expect(pageRows(unit)[0]).toBe('HERE CTR        ');
        await unit.ticks(5);
        expect(centerLookUps()).toBe(2);
        expect(pageRows(unit)).toEqual(['THERE CTR       ', '      121.50    ', BLANK, BLANK]);
    });

    it('runs one look-up at a time, also when an answer is late', async () => {
        const {unit, props} = await poweredUnit({airspaces: [center('HERE', 118.55)], airspaceSearchDelayMs: 15000});
        await unit.ticks(CALC_TICK);
        //The core queues its searches, so the look-ups are counted where the page asks for them
        const asked = vi.spyOn(props.nearestUtils, 'getAirspacesAt');
        const centerLookUps = () => asked.mock.calls.filter(call => call[3] === CENTER_MASK).length;
        await chooseCtr(unit);
        await unit.ticks(1);
        expect(centerLookUps()).toBe(1);
        //The 10 s period passes at tick 40; the answer comes after 15 s, at tick 60
        await unit.ticks(54);
        expect(centerLookUps()).toBe(1);
        expect(pageRows(unit)[0]).toBe(BLANK);
        await unit.ticks(10);
        expect(pageRows(unit)[0]).toBe('HERE CTR        ');
        expect(unit.errors).toEqual([]);
    });

    it('keeps its rows and reports a rejected look-up, and looks up again afterwards', async () => {
        const {client, fail} = failingCenterClient([center('HERE', 118.55), center('THERE', 121.5, [HOME.lat + NM(100), HOME.lon])]);
        const {unit} = await poweredUnit({facilityClient: client});
        await unit.ticks(CALC_TICK);
        await openCtr(unit);
        expect(pageRows(unit)[0]).toBe('HERE CTR        ');
        fail(true);
        moveAircraft(HOME.lat + NM(100), HOME.lon);
        await unit.ticks(TEN_SECONDS + 4);
        //The inner knob takes the page and redraws it, so that a state the rejection had blanked would show
        unit.panel.inner(1);
        await unit.ticks(1);
        expect(pageRows(unit)).toEqual(['HERE CTR        ', '      118.55    ', BLANK, BLANK]);
        expect(unit.errors.map(e => e.message)).toEqual(['the Center search failed']);
        fail(false);
        await unit.ticks(TEN_SECONDS);
        expect(pageRows(unit)).toEqual(['THERE CTR       ', '      121.50    ', BLANK, BLANK]);
        expect(unit.errors.map(e => e.message)).toEqual(['the Center search failed']);
    });

    it('returns to the page before NRST on the outer knob either way, with its page number', async () => {
        for (const turn of [1, -1]) {
            const unit = await unitWith([center('MEMPHIS', 118.55)]);
            await showPage(unit, 'OTH', 2);
            const before = unit.screen.text();
            await openCtr(unit);
            unit.panel.outer(turn);
            await unit.ticks();
            expect(statusRow4(unit), `turn ${turn}`).toBe('OTH+2 ');
            expect(unit.screen.text()[0].substring(0, 6), `turn ${turn}`).toBe(before[0].substring(0, 6));
            expect(unit.screen.pageBarColumn()).not.toBeNull();
            expect(unit.errors, `turn ${turn}`).toEqual([]);
        }
        const unit = await unitWith([center('MEMPHIS', 118.55)]);
        await showPage(unit, 'NAV', 1);
        await openCtr(unit);
        unit.panel.outer(1);
        await unit.ticks();
        expect(statusRow4(unit)).toBe('NAV 1 ');
        expect(unit.errors).toEqual([]);
    });

    it('does nothing on CLR, ENT and the inner knob pushed or pulled', async () => {
        const unit = await unitWith([center('MEMPHIS', 118.55)]);
        await openCtr(unit);
        const shown = unit.screen.text();
        unit.panel.clr();
        unit.panel.ent();
        unit.panel.inner(1);
        unit.panel.inner(-1);
        unit.panel.pullScan();
        unit.panel.inner(1);
        unit.panel.inner(-1);
        unit.panel.pushScan();
        await unit.ticks(2);
        expect(unit.screen.text()).toEqual(shown);
        expect(statusRow4(unit)).toBe('CTR   ');
        expect(unit.errors).toEqual([]);
    });

    it('CRSR puts the cursor on Leg, its one stop, with *CRSR*; the outer knob keeps it there; CRSR again turns it off (the trainer, 2026-12-06)', async () => {
        const unit = await unitWith([center('MEMPHIS', 118.55)]);
        await openCtr(unit);
        const rows = pageRows(unit);
        unit.panel.crsr();
        let looks = await flashLooks(unit);
        expect(looks.text[3].substring(0, 6)).toBe('*CRSR*');
        expect(looks.text[2].substring(3, 6)).toBe('Leg');
        expect(looks.lit[2].substring(3, 6)).toBe('UUU');
        expect(looks.lit.map(row => row.substring(7))).toEqual(Array(4).fill('.'.repeat(16)));
        for (const clicks of [1, -1]) {
            unit.panel.outer(clicks);
            looks = await flashLooks(unit);
            expect(looks.lit[2].substring(3, 6)).toBe('UUU');
            expect(looks.text[3].substring(0, 6)).toBe('*CRSR*');
            expect(pageRows(unit)).toEqual(rows);
        }
        unit.panel.crsr();
        looks = await flashLooks(unit);
        expect(looks.lit[2].substring(3, 6)).toBe('...');
        expect(statusRow4(unit)).toBe('CTR   ');
        expect(unit.errors).toEqual([]);
    });

    it('opens the menu in its place on NRST, and CLR there returns to the page before the first NRST', async () => {
        const unit = await unitWith([center('MEMPHIS', 118.55)]);
        await showPage(unit, 'SET', 8);
        const set8 = unit.screen.text();
        await openCtr(unit);
        unit.panel.nrst();
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe('   NEAREST      ');
        unit.panel.clr();
        await unit.ticks();
        expect(unit.screen.text()).toEqual(set8);
    });

    it('shows the name in the character set of the unit: upper case, no accent or apostrophe', async () => {
        const unit = await unitWith([center("M\u00e9mphis O'Hare", 118.55)]);
        await openCtr(unit);
        expect(pageRows(unit)[0]).toBe('MMPHIS OHARE CTR');
    });
});
