import {afterEach, describe, expect, it, vi} from 'vitest';
import {MemoryFacilityClient} from '@klncore/testing/navdata/MemoryFacilityClient';
import {flashLooks, mainPage, poweredUnitWithoutFix, START_UP_MS} from '../../../harness/pages';
import {BootOptions, HeadlessUnit} from '../../../harness/boot';
import {testDatabase} from '../../../harness/navdata';
import {GatedFacilityClient} from '../../../harness/GatedFacilityClient';
import {SET5_KEY, typeIdent} from '../../../harness/identEntry';
import {PageProps} from '../../../../src/pages/Page';
import {Set1Page} from '../../../../src/pages/Set1Page';
import {WaypointConfirmPage} from '../../../../src/pages/WaypointConfirmPage';
import {UserWaypointCreationPage} from '../../../../src/pages/UserWaypointCreationPage';
import {WaypointEditor, WaypointEditorOptions} from '../../../../src/controls/editors/WaypointEditor';
import {testFacility} from '../../../harness/waypointPages';
import {Facility, ICAO} from '@microsoft/msfs-sdk';
import {intersection, vor} from '@klncore/testing/navdata/builders';

/** The ENT prompt in cells 0 and 1 of row 2 (StatusColumn) */
const ENT_PROMPT = '\uE010\uE011';
/** The ident field of SET 1: row 0, cells 16 to 20 */
const ROW = 0;
const FIELD = 16;

afterEach(() => {
    vi.restoreAllMocks();
});

/** A unit without a fix on the test database at SET 1, with the SET 5 character given, the cursor off */
async function set1Unit(set5 = 'A', options: BootOptions = {}): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const booted = await poweredUnitWithoutFix({facilities: testDatabase(), storage: {[SET5_KEY]: set5}, ...options});
    booted.unit.panel.outer(3);
    await booted.unit.ticks();
    expect(mainPage(booted.unit).getPage()).toBeInstanceOf(Set1Page);
    return booted;
}

/** The five cells of the field */
function field(unit: HeadlessUnit): string {
    return unit.screen.text()[ROW].substring(FIELD, FIELD + 5);
}

/** The looks of the field's cells on the lit and on the dark tick, and whether the ENT prompt shows and flashes */
async function fieldLooks(unit: HeadlessUnit): Promise<{ text: string, lit: string, dark: string, ent: boolean }> {
    const looks = await flashLooks(unit);
    return {
        text: looks.text[ROW].substring(FIELD, FIELD + 5),
        lit: looks.lit[ROW].substring(FIELD, FIELD + 5),
        dark: looks.dark[ROW].substring(FIELD, FIELD + 5),
        ent: looks.text[2].substring(0, 2) === ENT_PROMPT && looks.lit[2].substring(0, 2) === '..'
            && looks.dark[2].substring(0, 2) === 'BB',
    };
}

/** Runs the start-up after a power-on by the knob and closes its pages with ENT */
async function toFrame(unit: HeadlessUnit): Promise<void> {
    await unit.advance(START_UP_MS);
    for (let page = 0; page < 3; page++) {
        unit.panel.ent();
        await unit.ticks();
    }
}

describe('the untyped ident field on SET 1', () => {
    it('opens at the SET 5 character A with the fill-in over all types, the cursor cell inverted', async () => {
        const {unit} = await set1Unit('A');
        unit.panel.crsr();
        await unit.ticks();
        expect(field(unit)).toBe('     ');
        unit.panel.inner(1);
        await unit.ticks();
        //ADAME (an intersection) before AIG (an NDB)
        expect(await fieldLooks(unit)).toEqual({text: 'ADAME', lit: 'IUUUU', dark: 'Buuuu', ent: true});
        unit.panel.inner(1);
        await unit.ticks();
        //BADAN (an intersection) before the VOR BAE: alphanumeric, not the trainer's own order
        expect(field(unit)).toBe('BADAN');
        expect(unit.errors).toEqual([]);
    });

    it('opens at K clockwise and at J counter-clockwise with SET 5 at K', async () => {
        const {unit} = await set1Unit('K');
        unit.panel.crsr();
        unit.panel.inner(1);
        await unit.ticks();
        expect(field(unit)).toBe('KAIG ');
        unit.panel.clr();
        unit.panel.inner(-1);
        await unit.ticks();
        expect(field(unit)).toBe('J    ');
    });

    it('puts digits first: 0 gives 02OBK', async () => {
        const {unit} = await set1Unit('A');
        unit.panel.crsr();
        unit.panel.inner(-1); // 9
        await unit.ticks();
        expect(field(unit)).toBe('9A   '); // the NDB 9A
        unit.panel.inner(-9); // 0
        await unit.ticks();
        expect(field(unit)).toBe('02OBK');
    });

    it('orders the fill-in itself, whatever order the search answers in', async () => {
        const {unit, props} = await set1Unit('A');
        const search = props.facilityLoader.searchByIdentWithIcaoStructs.bind(props.facilityLoader);
        vi.spyOn(props.facilityLoader, 'searchByIdentWithIcaoStructs')
            .mockImplementation(async (filter, ident, max) => (await search(filter, ident, max)).reverse());
        unit.panel.crsr();
        unit.panel.inner(1);
        await unit.ticks();
        expect(field(unit)).toBe('ADAME');
        unit.panel.inner(1);
        await unit.ticks();
        expect(field(unit)).toBe('BADAN');
    });

    it('skips a VOR that is not in the database in the fill-in', async () => {
        const {unit} = await set1Unit('I');
        unit.panel.crsr();
        unit.panel.inner(1);
        await unit.ticks();
        expect(field(unit)).toBe('I    '); // the localizer ILS is no waypoint
    });

    it('starts the first click of every entry at SET 5, also on a field that shows an approved ident', async () => {
        for (const [set5, clockwise, counter] of [['A', 'ADAME', '9A   '], ['K', 'KAIG ', 'J    ']]) {
            const {unit} = await set1Unit(set5);
            unit.panel.crsr();
            await typeIdent(unit, 'BAE', ROW, FIELD);
            unit.panel.ent();
            await unit.ticks();
            unit.panel.ent(); // approves
            await unit.ticks();
            unit.panel.outer(-3); // from Ok? back to the ident
            await unit.ticks();
            expect(field(unit)).toBe('BAE  ');
            unit.panel.inner(1);
            await unit.ticks();
            expect(field(unit)).toBe(clockwise);
            unit.panel.clr();
            await unit.ticks();
            expect(field(unit)).toBe('BAE  ');
            unit.panel.inner(-1);
            await unit.ticks();
            expect(field(unit)).toBe(counter);
        }
    });

    it('moves the cursor within the five cells with the outer knob and stops at both ends', async () => {
        const {unit} = await set1Unit('A');
        unit.panel.crsr();
        unit.panel.inner(1);
        unit.panel.outer(-1);
        await unit.ticks();
        expect((await fieldLooks(unit)).lit).toBe('IUUUU');
        const lits: string[] = [];
        for (let i = 0; i < 5; i++) {
            unit.panel.outer(1);
            lits.push((await fieldLooks(unit)).lit);
        }
        expect(lits).toEqual(['UIUUU', 'UUIUU', 'UUUIU', 'UUUUI', 'UUUUI']);
        unit.panel.outer(-5);
        expect(await fieldLooks(unit)).toEqual({text: 'ADAME', lit: 'IUUUU', dark: 'Buuuu', ent: true});
    });

    it('steps a later cell and fills the cells after it; a blank cell searches nothing', async () => {
        const {unit, props} = await set1Unit('K');
        unit.panel.crsr();
        unit.panel.inner(1);
        await unit.ticks();
        unit.panel.outer(1);
        unit.panel.inner(11); // KL: the airport KLIT sorts before the VOR KLO
        await unit.ticks();
        expect(field(unit)).toBe('KLIT ');
        unit.panel.inner(-11); // KA
        await unit.ticks();
        expect(field(unit)).toBe('KAIG ');
        const search = vi.spyOn(props.facilityLoader, 'searchByIdentWithIcaoStructs');
        unit.panel.inner(-1); // K and a blank
        await unit.ticks();
        expect(field(unit)).toBe('K    ');
        unit.panel.outer(1);
        unit.panel.inner(1); // K, a blank, A
        await unit.ticks();
        expect(field(unit)).toBe('K A  ');
        expect(search).not.toHaveBeenCalled();
    });

    it('closes the entry with the old value at CLR and keeps the cursor', async () => {
        const {unit} = await set1Unit('A');
        unit.panel.crsr();
        unit.panel.inner(1);
        await unit.ticks();
        unit.panel.clr();
        expect(await fieldLooks(unit)).toEqual({text: '     ', lit: 'UUUUU', dark: 'uuuuu', ent: false});
        expect(unit.screen.text()[3].substring(0, 6)).toBe('*CRSR*');
    });

    it('closes the entry and turns the cursor off at CRSR', async () => {
        const {unit} = await set1Unit('A');
        unit.panel.crsr();
        unit.panel.inner(1);
        await unit.ticks();
        unit.panel.crsr();
        expect(await fieldLooks(unit)).toEqual({text: '     ', lit: '.....', dark: '.....', ent: false});
        expect(unit.screen.text()[3].substring(0, 6)).toBe('SET 1 ');
        //The next entry starts afresh
        unit.panel.crsr();
        unit.panel.inner(1);
        await unit.ticks();
        expect(field(unit)).toBe('ADAME');
    });

    it('starts the creation of a user waypoint at ENT on an ident without a waypoint, without a message', async () => {
        const {unit} = await set1Unit('K');
        unit.panel.crsr();
        unit.panel.inner(-1); // J: no waypoint
        await unit.ticks();
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(UserWaypointCreationPage);
        expect(unit.screen.text()[0].substring(7)).toBe(' J     USR at:  ');
        expect(unit.screen.mask().map(row => row.substring(0, 6))).not.toContain('IIIIII');
        expect(unit.errors).toEqual([]);
        //A localizer is no waypoint either
        unit.panel.clr();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Set1Page);
        await typeIdent(unit, 'ILS', ROW, FIELD);
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(UserWaypointCreationPage);
        expect(unit.screen.text()[0].substring(7)).toBe(' ILS   USR at:  ');
        expect(unit.errors).toEqual([]);
    });

    it('drops a fill-in that answers after a newer click (review focus 1)', async () => {
        const gate = new GatedFacilityClient(new MemoryFacilityClient(testDatabase()));
        const {unit} = await set1Unit('A', {facilityClient: gate.asClient()});
        await unit.ticks(4); //The nearest lists make their first search and load their facilities, before the gate closes
        unit.panel.crsr();
        gate.close();
        unit.panel.inner(1); // A
        await unit.ticks();
        unit.panel.inner(1); // B
        await unit.ticks();
        expect(gate.descriptions()).toEqual(['search A', 'search B']);
        gate.release('search B');
        await gate.drain(() => unit.ticks(0));
        await unit.ticks();
        expect(field(unit)).toBe('BADAN');
        gate.open();
        await unit.ticks();
        expect(field(unit)).toBe('BADAN');
        expect(unit.errors).toEqual([]);
    });

    it('drops a fill-in whose VOR loads answer after a newer click, and loads nothing for an older one', async () => {
        const gate = new GatedFacilityClient(new MemoryFacilityClient(testDatabase()));
        const {unit} = await set1Unit('T', {facilityClient: gate.asClient()});
        await unit.ticks(4); //The nearest lists make their first search and load their facilities, before the gate closes
        unit.panel.crsr();
        gate.close();
        unit.panel.inner(1); // T: the TACAN TAC first, which is loaded and skipped, then TRA
        await unit.ticks();
        gate.release('search T');
        await unit.ticks(0);
        expect(gate.descriptions()).toEqual(['get TAC']);
        unit.panel.inner(1); // U: no waypoint
        await unit.ticks();
        gate.release('get TAC');
        await unit.ticks(0);
        //firstInDatabase loads its next chunk; the answer is dropped after it
        expect(gate.descriptions()).toEqual(['search U', 'get TRA']);
        gate.release('get TRA');
        gate.release('search U');
        await gate.drain(() => unit.ticks(0));
        await unit.ticks();
        expect(field(unit)).toBe('U    ');
        //A search that answers after a newer click loads nothing
        gate.close();
        unit.panel.inner(-1); // T
        await unit.ticks();
        unit.panel.inner(1); // U
        await unit.ticks();
        gate.release('search T');
        await unit.ticks(0);
        expect(gate.descriptions()).toEqual(['search U']);
        gate.open();
        await unit.ticks();
        expect(field(unit)).toBe('U    ');
        expect(unit.errors).toEqual([]);
    });

    it('gives several waypoints with the ident to the owner\'s choice, nearest first, and closes on none', async () => {
        const {unit} = await set1Unit('A');
        const editor = (mainPage(unit).getPage() as Set1Page).children.get('ident') as WaypointEditor;
        const options = (editor as unknown as { options: WaypointEditorOptions }).options;
        const vorBz = testFacility('BZ', 'V');
        const choose = vi.spyOn(options, 'duplicates').mockResolvedValue(vorBz);
        unit.panel.crsr();
        await typeIdent(unit, 'BZ', ROW, FIELD);
        unit.panel.ent();
        await unit.ticks();
        expect(choose).toHaveBeenCalledTimes(1);
        const [ident, facilities] = choose.mock.calls[0];
        expect(ident).toBe('BZ');
        //The NDB of LS, the NDB of ED, the VOR, by their distance from HOME
        expect(facilities.map(f => `${f.icaoStruct.type}${f.icaoStruct.region}`)).toEqual(['NLS', 'NED', 'VLI']);
        expect(unit.screen.text()[3].substring(0, 6)).toBe('VOR 1 ');
        unit.panel.clr();
        await unit.ticks();
        //None chosen: the entry closes with the old value, the cursor stays
        choose.mockResolvedValue(null);
        await typeIdent(unit, 'BZ', ROW, FIELD);
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Set1Page);
        expect(await fieldLooks(unit)).toEqual({text: '     ', lit: 'UUUUU', dark: 'uuuuu', ent: false});
    });

    it('drops a look-up at ENT that answers after a power cycle (review focus 2)', async () => {
        const gate = new GatedFacilityClient(new MemoryFacilityClient(testDatabase()));
        const {unit} = await set1Unit('A', {facilityClient: gate.asClient()});
        unit.panel.crsr();
        await typeIdent(unit, 'BAE', ROW, FIELD);
        gate.close();
        unit.panel.ent();
        await unit.ticks();
        expect(gate.descriptions()).toEqual(['search BAE']);
        unit.panel.power();
        unit.panel.power();
        gate.open();
        await toFrame(unit);
        await unit.ticks();
        expect(mainPage(unit).getPage()).not.toBeInstanceOf(WaypointConfirmPage);
        expect(unit.screen.text()[3].substring(0, 6)).toBe('NAV 1 ');
        expect(unit.errors).toEqual([]);
    });

    describe('ENT while a search has not answered', () => {
        /** A unit on the gated client at SET 1, the cursor on the ident; SET 5 at A */
        async function gatedSet1(): Promise<{ unit: HeadlessUnit, gate: GatedFacilityClient }> {
            const gate = new GatedFacilityClient(new MemoryFacilityClient(testDatabase()));
            const {unit} = await set1Unit('A', {facilityClient: gate.asClient()});
            unit.panel.crsr();
            await unit.ticks();
            return {unit, gate};
        }

        /** Clicks A, lets it fill in, closes the gate and clicks B: the fill-in of B is held */
        async function clickBHeld(unit: HeadlessUnit, gate: GatedFacilityClient): Promise<void> {
            unit.panel.inner(1);
            await unit.ticks();
            gate.close();
            unit.panel.inner(1);
            await unit.ticks();
            expect(gate.descriptions()).toEqual(['search B']);
        }

        it('waits for the fill-in and looks up the filled ident', async () => {
            const {unit, gate} = await gatedSet1();
            await clickBHeld(unit, gate);
            unit.panel.ent();
            await unit.ticks();
            expect(gate.descriptions()).toEqual(['search B']);
            await gate.drain(() => unit.ticks(0));
            await unit.ticks();
            expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
            expect(unit.screen.text()[0].substring(7)).toBe(' BADAN          ');
            expect(unit.screen.text()[3].substring(0, 6)).toBe('INT 1 ');
            expect(unit.errors).toEqual([]);
        });

        it('shows one approval for two ENTs while the fill-in waits', async () => {
            const {unit, gate} = await gatedSet1();
            await clickBHeld(unit, gate);
            unit.panel.ent();
            unit.panel.ent();
            await unit.ticks();
            await gate.drain(() => unit.ticks(0));
            await unit.ticks();
            expect(unit.screen.text()[3].substring(0, 6)).toBe('INT 1 ');
            unit.panel.clr();
            await unit.ticks();
            expect(mainPage(unit).getPage()).toBeInstanceOf(Set1Page);
            expect(field(unit)).toBe('     ');
            expect(unit.errors).toEqual([]);
        });

        it('starts no approval when CLR closed the entry while the fill-in waited', async () => {
            const {unit, gate} = await gatedSet1();
            await clickBHeld(unit, gate);
            unit.panel.ent();
            await unit.ticks();
            unit.panel.clr();
            await gate.drain(() => unit.ticks(0));
            await unit.ticks();
            expect(mainPage(unit).getPage()).toBeInstanceOf(Set1Page);
            expect(await fieldLooks(unit)).toEqual({text: '     ', lit: 'UUUUU', dark: 'uuuuu', ent: false});
            expect(unit.errors).toEqual([]);
        });

        it('starts no approval when CLR came while the fill-in of an ident that is a waypoint waited', async () => {
            const {unit, gate} = await gatedSet1();
            unit.panel.inner(2); // B: BADAN
            await unit.ticks();
            unit.panel.outer(1);
            gate.close();
            unit.panel.inner(-12); // A, blank, 9 to 0, Z: BZ, a VOR and two NDBs
            await unit.ticks();
            unit.panel.ent();
            await unit.ticks();
            unit.panel.clr();
            await gate.drain(() => unit.ticks(0));
            await unit.ticks();
            expect(mainPage(unit).getPage()).toBeInstanceOf(Set1Page);
            expect(await fieldLooks(unit)).toEqual({text: '     ', lit: 'UUUUU', dark: 'uuuuu', ent: false});
            //The same without CLR looks up BZ
            gate.open();
            unit.panel.inner(2);
            await unit.ticks();
            unit.panel.outer(1);
            unit.panel.inner(-12);
            await unit.ticks();
            expect(field(unit)).toBe('BZ   ');
            unit.panel.ent();
            await unit.ticks();
            //The Duplicate Waypoint page, its first row the nearest
            expect(unit.screen.text()[0].substring(7)).toBe('BZ    Typ Area  ');
            unit.panel.ent();
            await unit.ticks();
            expect(unit.screen.text()[3].substring(0, 6)).toBe('NDB 1 ');
            expect(unit.errors).toEqual([]);
        });

        for (const key of ['CLR', 'CRSR']) {
            it(`starts no approval when ${key} came while the look-up of the ident waited`, async () => {
                const {unit, gate} = await gatedSet1();
                await typeIdent(unit, 'BAE', ROW, FIELD);
                gate.close();
                unit.panel.ent();
                await unit.ticks();
                expect(gate.descriptions()).toEqual(['search BAE']);
                if (key === 'CLR') {
                    unit.panel.clr();
                } else {
                    unit.panel.crsr();
                }
                await gate.drain(() => unit.ticks(0));
                await unit.ticks();
                expect(mainPage(unit).getPage()).toBeInstanceOf(Set1Page);
                expect(await fieldLooks(unit)).toEqual(key === 'CLR'
                    ? {text: '     ', lit: 'UUUUU', dark: 'uuuuu', ent: false}
                    : {text: '     ', lit: '.....', dark: '.....', ent: false});
                expect(unit.screen.text()[3].substring(0, 6)).toBe(key === 'CLR' ? '*CRSR*' : 'SET 1 ');
                expect(unit.errors).toEqual([]);
            });
        }
    });

    describe('facilities the unit has no page for', () => {
        /** A visual point AAVIS, which sorts before every other A ident */
        function visualPoint(): Facility {
            return {...intersection('AAVIS', 47.1, 8.1, {region: 'LS'}), icaoStruct: ICAO.value('S', 'LS', '', 'AAVIS')};
        }

        it('leaves a visual point out of the fill-in and the look-up', async () => {
            const {unit} = await set1Unit('A', {facilities: [...testDatabase(), visualPoint()]});
            unit.panel.crsr();
            unit.panel.inner(1);
            await unit.ticks();
            expect(field(unit)).toBe('ADAME');
            unit.panel.clr();
            await typeIdent(unit, 'AAVIS', ROW, FIELD);
            expect(field(unit)).toBe('AAVIS');
            unit.panel.ent();
            await unit.ticks();
            //No waypoint has the ident: its creation starts
            expect(mainPage(unit).getPage()).toBeInstanceOf(UserWaypointCreationPage);
            expect(unit.screen.text()[0].substring(7)).toBe(' AAVIS USR at:  ');
            expect(unit.errors).toEqual([]);
        });

        it('shows no approval for a facility of another type and says so', async () => {
            const {unit} = await set1Unit('A');
            const editor = (mainPage(unit).getPage() as Set1Page).children.get('ident') as WaypointEditor;
            const result = {approved: vi.fn(), cleared: vi.fn()};
            expect(mainPage(unit).showWaypointConfirmation(visualPoint(), editor, result)).toBe(false);
            await unit.ticks();
            expect(mainPage(unit).getPage()).toBeInstanceOf(Set1Page);
            expect(unit.errors).toEqual([]);
        });

        it('approves a user waypoint made as a VOR on USR 1 (Usr1Page)', async () => {
            const userVor = {...vor('MYVOR', 47.2, 8.2), icaoStruct: ICAO.value('V', 'XX', '', 'MYVOR')};
            const {unit} = await set1Unit('A', {facilities: [...testDatabase(), userVor]});
            unit.panel.crsr();
            await typeIdent(unit, 'MYVOR', ROW, FIELD);
            unit.panel.ent();
            await unit.ticks();
            expect(unit.screen.text()[0].substring(7)).toBe(' MYVOR          ');
            expect(unit.screen.text()[3].substring(0, 6)).toBe('USR 1 ');
        });
    });
});

describe('the end of an entry told to the owner (closed)', () => {
    /** SET 1 with the cursor on, and a spy on the option closed of its ident field */
    async function withClosedSpy(set5 = 'A'): Promise<{ unit: HeadlessUnit, closed: ReturnType<typeof vi.fn> }> {
        const {unit} = await set1Unit(set5);
        const editor = (mainPage(unit).getPage() as Set1Page).children.get('ident') as WaypointEditor;
        const closed = vi.fn();
        (editor as unknown as { options: WaypointEditorOptions }).options.closed = closed;
        unit.panel.crsr();
        await unit.ticks();
        return {unit, closed};
    }

    it('at CLR and at CRSR during the entry, once each; not for a closed field', async () => {
        const {unit, closed} = await withClosedSpy();
        unit.panel.clr();
        await unit.ticks();
        expect(closed).not.toHaveBeenCalled();
        unit.panel.inner(1);
        await unit.ticks();
        unit.panel.clr();
        await unit.ticks();
        expect(closed).toHaveBeenCalledTimes(1);
        unit.panel.inner(1);
        await unit.ticks();
        unit.panel.crsr();
        await unit.ticks();
        expect(closed).toHaveBeenCalledTimes(2);
        unit.panel.crsr();
        await unit.ticks();
        expect(closed).toHaveBeenCalledTimes(2);
    });

    it('at the CLR of the approval, and not after an approved waypoint', async () => {
        const {unit, closed} = await withClosedSpy();
        unit.panel.inner(1);
        await unit.ticks();
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        expect(closed).not.toHaveBeenCalled();
        unit.panel.clr();
        await unit.ticks();
        expect(closed).toHaveBeenCalledTimes(1);
        unit.panel.inner(1);
        await unit.ticks();
        unit.panel.ent();
        await unit.ticks();
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Set1Page);
        expect(closed).toHaveBeenCalledTimes(1);
    });

    it('at the CLR of the creation', async () => {
        const {unit, closed} = await withClosedSpy('K');
        unit.panel.inner(-1); // J: no waypoint
        await unit.ticks();
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(UserWaypointCreationPage);
        expect(closed).not.toHaveBeenCalled();
        unit.panel.clr();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Set1Page);
        expect(closed).toHaveBeenCalledTimes(1);
    });
});

describe('the untyped ident field and the keyboard', () => {
    /** A key to the page's cursor, then a display tick */
    async function key(unit: HeadlessUnit, typed: string): Promise<boolean> {
        const taken = mainPage(unit).getPage().cursorController.keyboard(typed);
        await unit.ticks();
        return taken;
    }

    it('takes B, A, E with the fill-in, the cursor moving a cell right each time, and ENT opens the approval of BAE', async () => {
        const {unit} = await set1Unit('K');
        unit.panel.crsr();
        await unit.ticks();
        expect(await key(unit, 'B')).toBe(true);
        expect((await fieldLooks(unit)).lit).toBe('UIUUU');
        expect(await key(unit, 'A')).toBe(true);
        expect(await key(unit, 'E')).toBe(true);
        const looks = await fieldLooks(unit);
        expect([looks.text, looks.lit]).toEqual(['BAE  ', 'UUUIU']);
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        expect(unit.screen.text()[0].substring(7)).toBe(' BAE     116.40 ');
        expect(unit.errors).toEqual([]);
    });

    it('stops the cursor at the last cell and refuses a blank on the first cell', async () => {
        const {unit} = await set1Unit('A');
        unit.panel.crsr();
        await unit.ticks();
        expect(await key(unit, ' ')).toBe(false);
        expect((await fieldLooks(unit)).lit).toBe('UUUUU'); // still closed
        for (const typed of 'CANNE') {
            expect(await key(unit, typed)).toBe(true);
        }
        expect(await key(unit, 'X')).toBe(true);
        const looks = await fieldLooks(unit);
        expect([looks.text, looks.lit]).toEqual(['CANNX', 'UUUUI']);
    });

    it('starts a new entry with the first key on a field that shows an ident, not with the SET 5 character', async () => {
        const {unit} = await set1Unit('K');
        unit.panel.crsr();
        await typeIdent(unit, 'BAE', ROW, FIELD);
        unit.panel.ent();
        await unit.ticks();
        unit.panel.ent(); // approves
        await unit.ticks();
        unit.panel.outer(-3); // from Ok? back to the ident
        await unit.ticks();
        expect(field(unit)).toBe('BAE  ');
        expect(await key(unit, 'T')).toBe(true);
        const looks = await fieldLooks(unit);
        expect([looks.text, looks.lit]).toEqual(['TRA  ', 'UIUUU']);
        // A blank on a later cell blanks the cells from there
        expect(await key(unit, ' ')).toBe(true);
        expect(field(unit)).toBe('T    ');
        unit.panel.clr();
        await unit.ticks();
        expect(field(unit)).toBe('BAE  ');
    });

    it('refuses a blank on the closed field also after an entry that ended with the cursor on a later cell', async () => {
        const {unit} = await set1Unit('A');
        unit.panel.crsr();
        await unit.ticks();
        expect(await key(unit, 'T')).toBe(true);
        expect(await key(unit, 'R')).toBe(true);
        unit.panel.clr();
        await unit.ticks();
        expect(await key(unit, ' ')).toBe(false);
        const looks = await fieldLooks(unit);
        expect([looks.text, looks.lit]).toEqual(['     ', 'UUUUU']);
    });
});
