import {describe, expect, it} from 'vitest';
import {Facility, ICAO} from '@microsoft/msfs-sdk';
import {airport, intersection} from '@klncore/testing/navdata/builders';
import {Leg, star, withProcedures} from '@klncore/testing/navdata/procedures';
import {MemoryFacilityClient} from '@klncore/testing/navdata/MemoryFacilityClient';
import {encodeFlyOverTrailer} from '@klncore/data/flightplan/FlyOverTrailer';
import {BootOptions, HeadlessUnit} from '../../harness/boot';
import {flashLooks, mainPage, powerCycleToFrame, poweredUnit} from '../../harness/pages';
import {testDatabase} from '../../harness/navdata';
import {pageMask, pageRows, showPage} from '../../harness/waypointPages';
import {blankEndRow, setFlightplan} from '../../harness/flightplan';
import {typeIdent} from '../../harness/identEntry';
import {GatedFacilityClient} from '../../harness/GatedFacilityClient';
import {PageProps} from '../../../src/pages/Page';
import {FplPage} from '../../../src/pages/FplPage';
import {WaypointConfirmPage} from '../../../src/pages/WaypointConfirmPage';
import {WaypointTypePage} from '../../../src/pages/WaypointTypePage';
import {NearestMenuPage} from '../../../src/pages/NearestMenuPage';
import {DirectToPage} from '../../../src/pages/DirectToPage';

// The waypoint type page (KLN 89 4-3, figure 4-6; design of session 10, section 8): a fix that a SID or STAR flies over
// (the core's isSidStarFlyOver, #77) asks after the second ENT of an entry how it is flown. The trainer cannot show the
// page; its cells are the figure's

const ENT_PROMPT = '\uE010\uE011';
/** A terminal fix of LSZH that its STAR flies as an ordinary fix, not over it */
const ZTRM = intersection('ZTRM', 47.06, 8.0, {region: 'LS', airport: 'LSZH'});

/** The test database with LSZH, whose STAR flies over its terminal fix ZNAMD, and ZTRM */
function database(): Facility[] {
    const facilities = testDatabase();
    const znamd = facilities.find(f => f.icaoStruct.ident === 'ZNAMD')!;
    const lszh = withProcedures(airport('LSZH', 47.46, 8.55, {region: 'LS'}), {
        arrivals: [star('ARR1', {common: [Leg.TF(ZTRM), Leg.TF(znamd, 0, true)]})],
    });
    return [...facilities, ZTRM, lszh];
}

/** The waypoints of FPL 0 before the entry; the entry appends a third */
const TWO = ['KLO', 'TRA'];
/** The page area while the question shows for ZNAMD as waypoint 3 */
const QUESTION = ['ZNAMD Used as:  ', ' 3 1 En Route?  ', '   2 SID/STAR?  ', ' '.repeat(16)];

function facility(props: PageProps, ident: string): Facility {
    return testDatabase().find(f => f.icaoStruct.ident === ident)!;
}

/** A unit whose FPL 0 holds KLO and TRA, on FPL 0 with the cursor on the blank end position 3 */
async function onBlankEnd(options: BootOptions = {}): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const {unit, props} = await poweredUnit({facilities: database(), ...options});
    setFlightplan(props, 0, TWO.map(ident => facility(props, ident)));
    await unit.ticks(4);
    await showPage(unit, 'FPL', 0);
    unit.panel.crsr();
    //CRSR goes to the label on FPL 0 with waypoints; then row 2 and the blank end
    unit.panel.outer(2);
    await unit.ticks();
    expect(pageRows(unit)[2]).toBe(blankEndRow(3));
    expect(looks(unit)[2]).toBe('....UUUUU.......');
    return {unit, props};
}

/** Types the ident into the blank end position and presses ENT twice: the look-up with the approval, and its ENT */
async function enterTwice(unit: HeadlessUnit, ident: string): Promise<void> {
    await typeIdent(unit, ident, 2, 11);
    unit.panel.ent();
    await unit.ticks();
    expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
    unit.panel.ent();
    await unit.ticks();
}

/** FPL 0 on the blank end position, ZNAMD typed and approved: the question shows */
async function asked(options: BootOptions = {}): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const {unit, props} = await onBlankEnd(options);
    await enterTwice(unit, 'ZNAMD');
    expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointTypePage);
    return {unit, props};
}

/** The page area's cell looks, a prompt under the cursor read as underlined also on the dark tick of its flash */
function looks(unit: HeadlessUnit): string[] {
    return pageMask(unit).map(row => row.replace(/B/g, 'U'));
}

function idents(props: PageProps): string[] {
    return props.memory.flightplans[0].getLegs().map(leg => leg.wpt.icaoStruct.ident);
}

/** FPL 0's slot in the storage, as the unit wrote it */
function stored(unit: HeadlessUnit): unknown {
    return unit.storage()['KLN89.TEST.profile_1.fpl0'];
}

/** The slot of FPL 0 with the idents, computed here from the test database */
function storedAs(props: PageProps, list: string[], trailer: string = ''): string {
    return list.map(ident => ICAO.valueToStringV2(facility(props, ident).icaoStruct)).join('') + trailer;
}

/** Back on FPL 0 after the entry dropped: KLO and TRA, the blank end with the cursor on it */
function expectEntryDropped(unit: HeadlessUnit, props: PageProps): void {
    expect(mainPage(unit).getPage()).toBeInstanceOf(FplPage);
    expect(idents(props)).toEqual(TWO);
    expect(stored(unit)).toBe(storedAs(props, TWO));
    expect(pageRows(unit)[2]).toBe(blankEndRow(3));
    expect(unit.errors).toEqual([]);
}

describe('the waypoint type page (4-3, figure 4-6; design 8)', () => {
    it('asks for a SID/STAR fly-over fix after the second ENT, the cursor on 1 En Route?', async () => {
        const {unit, props} = await asked();
        const looks = await flashLooks(unit);
        expect(looks.text.map(row => row.substring(7))).toEqual(QUESTION);
        //Both choices in cells 10 to 20; the cursor on the first as a prompt: underlined, dark as a whole on the dark tick
        expect(looks.lit.map(row => row.substring(7))).toEqual(['.'.repeat(16), '...UUUUUUUUUUU..', '.'.repeat(16), '.'.repeat(16)]);
        expect(looks.dark[1].substring(7)).toBe('...BBBBBBBBBBB..');
        expect(looks.text[2].substring(0, 2)).toBe(ENT_PROMPT);
        expect(looks.text[3].substring(0, 6)).toBe('*CRSR*');
        expect(unit.screen.pageBarColumn()).toBeNull();
        //Nothing is in the plan while the question shows
        expect(idents(props)).toEqual(TWO);
    });

    it('SID/STAR? stores the leg as a fly-over, kept in the slot\'s trailer', async () => {
        const {unit, props} = await asked();
        unit.panel.outer(1);
        await unit.ticks();
        expect(looks(unit).slice(1, 3)).toEqual(['................', '...UUUUUUUUUUU..']);
        //The outer knob does not wrap: another click clockwise stays on SID/STAR?
        unit.panel.outer(1);
        await unit.ticks();
        expect(looks(unit)[2]).toBe('...UUUUUUUUUUU..');
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplPage);
        const legs = props.memory.flightplans[0].getLegs();
        expect(idents(props)).toEqual([...TWO, 'ZNAMD']);
        expect(legs[2].flyOver).toBe(true);
        expect(stored(unit)).toBe(storedAs(props, [...TWO, 'ZNAMD'], encodeFlyOverTrailer([false, false, true])));
        //The cursor on the new blank end, as after any append (4-2)
        expect(pageRows(unit)[3]).toBe(blankEndRow(4));
        expect(looks(unit)[3]).toBe('....UUUUU.......');
        expect(unit.errors).toEqual([]);
    });

    it('En Route? stores a plain leg', async () => {
        const {unit, props} = await asked();
        //Clockwise to SID/STAR? and back
        unit.panel.outer(1);
        unit.panel.outer(-1);
        await unit.ticks();
        expect(looks(unit)[1]).toBe('...UUUUUUUUUUU..');
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplPage);
        expect(idents(props)).toEqual([...TWO, 'ZNAMD']);
        expect(props.memory.flightplans[0].getLegs()[2].flyOver).toBeFalsy();
        expect(stored(unit)).toBe(storedAs(props, [...TWO, 'ZNAMD']));
        expect(pageRows(unit)[3]).toBe(blankEndRow(4));
    });

    it('CLR drops the entry', async () => {
        const {unit, props} = await asked();
        unit.panel.clr();
        await unit.ticks();
        expectEntryDropped(unit, props);
        expect(looks(unit)[2]).toBe('....UUUUU.......');
        //The next ENT adds nothing
        unit.panel.ent();
        await unit.ticks();
        expect(idents(props)).toEqual(TWO);
    });

    it('a fix no procedure flies over is not asked about', async () => {
        //ZTRM is a terminal fix of LSZH, which its STAR flies as an ordinary fix
        const {unit, props} = await onBlankEnd();
        await enterTwice(unit, 'ZTRM');
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplPage);
        expect(idents(props)).toEqual([...TWO, 'ZTRM']);
        expect(props.memory.flightplans[0].getLegs()[2].flyOver).toBeFalsy();
        expect(stored(unit)).toBe(TWO.map(ident => ICAO.valueToStringV2(facility(props, ident).icaoStruct)).join('')
            + ICAO.valueToStringV2(ZTRM.icaoStruct));
    });

    it('the inner knob, pushed or pulled, does nothing and keeps the page and the cursor', async () => {
        const {unit} = await asked();
        unit.panel.inner(1);
        unit.panel.inner(-1);
        unit.panel.pullScan();
        unit.panel.inner(1);
        unit.panel.pushScan();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointTypePage);
        expect(pageRows(unit)).toEqual(QUESTION);
        expect(looks(unit)[1]).toBe('...UUUUUUUUUUU..');
    });

    it('the outer knob counter-clockwise from En Route? stays there: the question has no stop at Leg (design of session 13, section 8.2)', async () => {
        const {unit} = await asked();
        unit.panel.outer(-1);
        let flash = await flashLooks(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointTypePage);
        expect(flash.lit[1].substring(7)).toBe('...UUUUUUUUUUU..');
        expect(flash.lit[2].substring(3, 6)).toBe('...');
        unit.panel.outer(1);
        unit.panel.outer(-2);
        flash = await flashLooks(unit);
        expect(flash.lit[1].substring(7)).toBe('...UUUUUUUUUUU..');
        expect(flash.lit[2].substring(3, 6)).toBe('...');
        expect(unit.errors).toEqual([]);
    });

    it('keyboard mode: Delete drops the entry as CLR, Enter answers as ENT, and a letter does nothing', async () => {
        const {unit, props} = await onBlankEnd();
        unit.panel.keyboard();
        await unit.ticks();
        unit.panel.type('ZNAMD');
        await unit.ticks();
        unit.panel.key('Enter');
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        unit.panel.key('Enter');
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointTypePage);
        expect(unit.screen.text()[3].substring(0, 6)).toBe('*KYBD*');
        unit.panel.type('A');
        await unit.ticks();
        expect(pageRows(unit)).toEqual(QUESTION);
        unit.panel.key('Delete');
        await unit.ticks();
        expectEntryDropped(unit, props);

        unit.panel.type('ZNAMD');
        await unit.ticks();
        unit.panel.key('Enter');
        await unit.ticks();
        unit.panel.key('Enter');
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointTypePage);
        unit.panel.key('Enter');
        await unit.ticks();
        expect(idents(props)).toEqual([...TWO, 'ZNAMD']);
        expect(props.memory.flightplans[0].getLegs()[2].flyOver).toBeFalsy();
    });
});

describe('the question ended otherwise inserts nothing', () => {
    it('CRSR drops the entry, as on the make-room question', async () => {
        const {unit, props} = await asked();
        unit.panel.crsr();
        await unit.ticks();
        expectEntryDropped(unit, props);
    });

    it('NRST drops the entry before it opens the menu', async () => {
        const {unit, props} = await asked();
        unit.panel.nrst();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(NearestMenuPage);
        unit.panel.clr();
        await unit.ticks();
        expectEntryDropped(unit, props);
    });

    it('D-> pushes the Direct To page over the question; a Direct To flown closes it, and nothing is inserted', async () => {
        const {unit, props} = await asked();
        unit.panel.directTo();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(DirectToPage);
        expect(idents(props)).toEqual(TWO);
        //ENT on the default, the active waypoint, flies it: every pushed page closes
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).not.toBeInstanceOf(WaypointTypePage);
        expect(idents(props)).toEqual(TWO);
        expect(stored(unit)).toBe(storedAs(props, TWO));
        expect(unit.errors).toEqual([]);
    });

    it('a power-off while it shows inserts nothing', async () => {
        const {unit, props} = await asked();
        await powerCycleToFrame(unit);
        expect(idents(props)).toEqual(TWO);
        expect(stored(unit)).toBe(storedAs(props, TWO));
        expect(unit.errors).toEqual([]);
    });

    it('an edit of the plan while it shows drops the entry: its index may name another place now', async () => {
        const {unit, props} = await asked();
        //The plan changes beneath the question: TRA goes, so that index 2 is past the end
        props.memory.flightplans[0].deleteLeg(1);
        unit.panel.outer(1);
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplPage);
        expect(idents(props)).toEqual(['KLO']);
        expect(unit.errors).toEqual([]);
    });

    it('an entry that ended while the airport loaded, another one open now, asks nothing and inserts nothing', async () => {
        const gate = new GatedFacilityClient(new MemoryFacilityClient(database()));
        const {unit, props} = await onBlankEnd({facilityClient: gate.asClient()});
        await typeIdent(unit, 'ZNAMD', 2, 11);
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        gate.close();
        unit.panel.ent();
        await unit.ticks();
        expect(gate.descriptions()).toEqual(['get LSZH']);
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplPage);
        //CRSR ends the entry, CRSR and the knob to the blank end, and the inner knob opens a new one there
        unit.panel.crsr();
        unit.panel.crsr();
        unit.panel.outer(2);
        await unit.ticks();
        unit.panel.inner(1);
        await unit.ticks(2);
        //The new entry row, its fill-in held by the gate too
        expect(pageRows(unit)[2]).toBe('  3:A       ----');
        expect(gate.descriptions()).toEqual(['get LSZH', 'search A']);
        gate.open();
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplPage);
        expect(idents(props)).toEqual(TWO);
        //The new entry is still open, with its fill-in
        expect(pageRows(unit)[2]).toBe('  3:ADAME   ----');
        expect(unit.errors).toEqual([]);
    });
});

describe('the rows of figure 4-6', () => {
    it('the title is the program\'s Used as: in cells 13 to 20, where the figure shows used as (design of session 19a, section 9.2)', async () => {
        const {unit} = await asked();
        const row0 = unit.screen.text()[0];
        expect(row0.substring(7, 13)).toBe('ZNAMD ');
        expect(row0.substring(13, 21)).toBe('Used as:');
        expect(row0.substring(21)).toBe('  ');
    });

    it('a two-digit number fills cells 7 and 8', async () => {
        const {unit, props} = await poweredUnit({facilities: database()});
        const answer = WaypointTypePage.ask(props, mainPage(unit), facility(props, 'ZNAMD'), 12);
        await unit.ticks();
        expect(pageRows(unit).slice(0, 3)).toEqual(['ZNAMD Used as:  ', '12 1 En Route?  ', '   2 SID/STAR?  ']);
        unit.panel.clr();
        expect(await answer).toBeNull();
    });

    it('a page destroyed otherwise, by a power-off, answers null', async () => {
        const {unit, props} = await poweredUnit({facilities: database()});
        const answer = WaypointTypePage.ask(props, mainPage(unit), facility(props, 'ZNAMD'), 3);
        await unit.ticks();
        unit.panel.power();
        await unit.ticks();
        expect(await answer).toBeNull();
    });
});
