import {afterEach, describe, expect, it} from 'vitest';
import {Facility, VorFacility} from '@microsoft/msfs-sdk';
import {COVERS, flashLooks, mainPage, poweredUnit, START_UP_MS, pageId} from '../../harness/pages';
import {BootOptions, HeadlessUnit} from '../../harness/boot';
import {testDatabase} from '../../harness/navdata';
import {pageMask, pageRows, showPage, testFacility} from '../../harness/waypointPages';
import {GatedFacilityClient, icaoV2} from '../../harness/GatedFacilityClient';
import {MemoryFacilityClient} from '@klncore/testing/navdata/MemoryFacilityClient';
import {SET5_KEY, typeIdent} from '../../harness/identEntry';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {Int2Page} from '../../../src/pages/IntPage';
import {WaypointConfirmPage} from '../../../src/pages/WaypointConfirmPage';
import {UserWaypointCreationPage} from '../../../src/pages/UserWaypointCreationPage';
import {expectedRows, heldReferenceSearches, SIM_EARTH_NM} from '../../harness/geo';

const D = '\u00B0';
const KEY = 'KLN89.TEST.profile_1.';
const LAST_INT = KEY + 'lastInt';
const BEARING_LINE = new RegExp(`^>[ \\d]{3}${D}To [ \\d.]{4}nm  $`);

/** KLO as navdata.ts gives it: N 47 27.42 E 8 32.73, the variation 3 E (stored as -3, west positive) */
const KLO = {lat: 47 + 27.42 / 60, lon: 8 + 32.73 / 60, eastVariation: 3};
/** TRA: N 47 41.37 E 8 26.22, the variation 2 W (stored as 2) */
const TRA = {lat: 47 + 41.37 / 60, lon: 8 + 26.22 / 60, eastVariation: -2};
const BADAN = {lat: 47.50, lon: 8.45};
const ADAME = {lat: 47.72, lon: 8.40};

const DASHED_INT2 = [' Ref:    _____  ', ` Rad:   ---.-${D}  `, ' Dis:  -----nm  '];

async function intUnit(last: string | null = null, number: 1 | 2 = 1, options: BootOptions = {}): Promise<HeadlessUnit> {
    const storage = last === null ? {} : {[LAST_INT]: icaoV2(testFacility(last, 'W'))};
    const {unit} = await poweredUnit({facilities: testDatabase(), storage, ...options});
    await showPage(unit, 'INT', number);
    await unit.ticks();
    return unit;
}

describe('INT 1', () => {
    it('shows the ident, the position and the bearing line', async () => {
        const unit = await intUnit('ADAME');
        const rows = pageRows(unit);
        expect(rows.slice(0, 3)).toEqual([' ADAME          ', `   N 47${D}43.20'  `, `   E  8${D}24.00'  `]);
        expect(rows[3]).toMatch(BEARING_LINE);
        expect(pageId(unit)).toBe('INT 1 ');
        expect(unit.errors).toEqual([]);
    });

    it('starts with the first entry of the list', async () => {
        const unit = await intUnit();
        expect(pageRows(unit)[0]).toBe(' 02OBK          ');
    });

    it('stops the cursor on the five cells of the ident and then on the bearing field', async () => {
        const unit = await intUnit('ADAME');
        unit.panel.crsr();
        const looks = await flashLooks(unit);
        expect(looks.lit[0]).toBe('.......' + '.U..............');
        expect(looks.dark[0]).toBe('.......' + '.u..............');
        unit.panel.outer(4);
        await unit.ticks();
        expect(pageMask(unit)[0]).toBe('.....U..........');
        unit.panel.outer(1);
        await unit.ticks();
        expect(pageMask(unit)[0]).toBe('.'.repeat(16));
        expect(pageMask(unit)[3]).toBe('.UUUUUU.........');
        unit.panel.outer(1);
        await unit.ticks();
        expect(pageMask(unit)[3]).toBe('.UUUUUU.........');
    });

    it('dashes the position for an ident without a match', async () => {
        const unit = await intUnit('ADAME');
        unit.panel.crsr();
        unit.panel.inner(3); //A to D: no intersection starts with D
        await unit.ticks();
        expect(pageRows(unit).slice(0, 3)).toEqual([' D              ', `   - --${D}--.--'  `, `   ----${D}--.--'  `]);
        expect(pageRows(unit)[3]).toBe(`>---${D}To ----nm  `);
    });
});

describe('INT 2', () => {
    it('shows the nearest VOR as the reference, the radial by its variation and the distance', async () => {
        const unit = await intUnit('BADAN', 2);
        expect(pageRows(unit)).toEqual([' BADAN          ', ...expectedRows(KLO, 'KLO', BADAN)]);
        expect(pageId(unit)).toBe('INT 2 ');
        expect(unit.errors).toEqual([]);
    });

    it('takes the radial by a variation west with the reference TRA', async () => {
        const unit = await intUnit('ADAME', 2);
        expect(pageRows(unit)).toEqual([' ADAME          ', ...expectedRows(TRA, 'TRA', ADAME)]);
    });

    it('shows kilometers with the distance unit km', async () => {
        const unit = await intUnit('BADAN', 2, {storage: {[KEY + 'distanceUnit']: 'km', [LAST_INT]: icaoV2(testFacility('BADAN', 'W'))}});
        expect(pageRows(unit).slice(1)).toEqual(expectedRows(KLO, 'KLO', BADAN, 'km'));
        expect(pageRows(unit)[3]).toMatch(/^ Dis: +\d+\.\dkm {2}$/);
    });

    it('dashes the three values before the search has answered, then fills them', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase(), storage: {[LAST_INT]: icaoV2(testFacility('BADAN', 'W'))}});
        const calls = heldReferenceSearches(props);
        await showPage(unit, 'INT', 2);
        await unit.ticks(2);
        expect(pageRows(unit)).toEqual([' BADAN          ', ...DASHED_INT2]);
        expect(calls.length).toBe(1);
        calls[0].answer(testFacility('KLO', 'V') as VorFacility);
        await unit.ticks();
        expect(pageRows(unit)).toEqual([' BADAN          ', ...expectedRows(KLO, 'KLO', BADAN)]);
    });

    it('dashes the three values over a database without VORs', async () => {
        const facilities = testDatabase().filter((f: Facility) => f.icaoStruct.type !== 'V');
        const unit = await intUnit('BADAN', 2, {facilities});
        expect(pageRows(unit)).toEqual([' BADAN          ', ...DASHED_INT2]);
        expect(unit.errors).toEqual([]);
    });

    it('dashes the three values for an ident without a match', async () => {
        const unit = await intUnit('ADAME', 2);
        unit.panel.crsr();
        unit.panel.inner(3);
        await unit.ticks();
        expect(pageRows(unit)).toEqual([' D              ', ...DASHED_INT2]);
    });

    it('searches again for the intersection a scan arrives at, and not on every tick', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase(), storage: {[LAST_INT]: icaoV2(testFacility('BADAN', 'W'))}});
        const calls = heldReferenceSearches(props);
        await showPage(unit, 'INT', 2);
        await unit.ticks(5);
        expect(calls.length).toBe(1);
        expect(calls[0].lat).toBeCloseTo(BADAN.lat, 6);
        calls[0].answer(testFacility('KLO', 'V') as VorFacility);
        await unit.ticks(5);
        expect(calls.length).toBe(1);
        unit.panel.pullScan();
        unit.panel.inner(-1); //ADAME
        await unit.ticks(3);
        expect(calls.length).toBe(2);
        expect(calls[1].lat).toBeCloseTo(ADAME.lat, 6);
        //The search for ADAME has not answered: the new ident shows with the dashes, never the former reference's values
        expect(pageRows(unit)).toEqual([' ADAME          ', ...DASHED_INT2]);
        calls[1].answer(testFacility('TRA', 'V') as VorFacility);
        await unit.ticks();
        expect(pageRows(unit)).toEqual([' ADAME          ', ...expectedRows(TRA, 'TRA', ADAME)]);
    });

    //The core's nearest search serializes its calls, so a gated client cannot reorder two answers: the test holds
    //`nearestVor.find` itself, and answers the later search first
    it('drops the late answer for a former intersection', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase(), storage: {[LAST_INT]: icaoV2(testFacility('BADAN', 'W'))}});
        const calls = heldReferenceSearches(props);
        await showPage(unit, 'INT', 2);
        await unit.ticks();
        unit.panel.pullScan();
        unit.panel.inner(-1); //ADAME, while the search for BADAN has not answered
        await unit.ticks(3);
        expect(calls.length).toBe(2);
        expect(pageRows(unit)).toEqual([' ADAME          ', ...DASHED_INT2]);
        calls[1].answer(testFacility('TRA', 'V') as VorFacility);
        await unit.ticks();
        calls[0].answer(testFacility('KLO', 'V') as VorFacility); //the answer for BADAN comes last
        await unit.ticks(2);
        expect(pageRows(unit)).toEqual([' ADAME          ', ...expectedRows(TRA, 'TRA', ADAME)]);
        expect(unit.errors).toEqual([]);
    });

    it('searches for the intersection INT 1 changed, when INT 2 shows afterwards', async () => {
        const unit = await intUnit('BADAN', 1);
        unit.panel.pullScan();
        unit.panel.inner(-1);
        await unit.ticks(3);
        unit.panel.pushScan();
        expect(pageRows(unit)[0]).toBe(' ADAME          ');
        await showPage(unit, 'INT', 2);
        await unit.ticks(2);
        expect(pageRows(unit)).toEqual([' ADAME          ', ...expectedRows(TRA, 'TRA', ADAME)]);
    });

    it('searches for the intersection INT 1 gives back when it is left on an ident without a match', async () => {
        const unit = await intUnit('BADAN', 1);
        unit.panel.crsr();
        unit.panel.inner(3); //B to E: no intersection starts with E
        await unit.ticks(2);
        expect(pageRows(unit)[0]).toBe(' E              ');
        unit.panel.crsr();
        unit.panel.inner(1); //INT 2 is built before INT 1 gives BADAN back
        await unit.ticks(2);
        expect(pageRows(unit)).toEqual([' BADAN          ', ...expectedRows(KLO, 'KLO', BADAN)]);
        expect(unit.errors).toEqual([]);
    });

    // The KLN 89 trainer, 2026-12-31, #715: INT 2 with the cursor on and off, all four keys
    it.each(COVERS.flatMap(c => [true, false].map(cursor => ({...c, cursor}))))(
        '$name brings back BADAN with its reference for an ident without a match (cursor on: $cursor)', async ({cover, cursor}) => {
            const unit = await intUnit('BADAN', 2);
            const off = await flashLooks(unit);
            expect(off.text.map(row => row.substring(7))).toEqual([' BADAN          ', ...expectedRows(KLO, 'KLO', BADAN)]);
            unit.panel.crsr();
            unit.panel.outer(3);
            const on = await flashLooks(unit);
            unit.panel.inner(1); //A to B
            await unit.ticks();
            if (!cursor) {
                unit.panel.crsr();
                await unit.ticks();
            }
            expect(pageRows(unit)).toEqual([' BADB           ', ...DASHED_INT2]);
            await cover(unit);
            await unit.ticks();
            expect(await flashLooks(unit)).toEqual(cursor ? on : off);
            expect(unit.errors).toEqual([]);
        });

    it('has the reference of the first entry when the list loads it', async () => {
        const unit = await intUnit(null, 2);
        expect(pageRows(unit)[0]).toBe(' 02OBK          ');
        expect(pageRows(unit)[1]).toBe(' Ref:    BAE    ');
    });
});

/** A VOR on the test database's KLO with another position and variation (given as the sim stores it, west positive) */
function vorAt(lat: number, lon: number, magneticVariation: number): VorFacility {
    return {...(testFacility('KLO', 'V') as VorFacility), lat, lon, magneticVariation};
}

describe('the radial and the distance of INT 2', () => {
    /** INT 2 for ADAME (N 47.72 E 8.40) whose reference is the VOR given, due south of it unless the test says otherwise */
    async function adameWith(vor: VorFacility, options: BootOptions = {}): Promise<HeadlessUnit> {
        const {unit, props} = await poweredUnit({facilities: testDatabase(), storage: {[LAST_INT]: icaoV2(testFacility('ADAME', 'W')), ...options.storage}});
        props.nearestVor.find = async () => vor;
        await showPage(unit, 'INT', 2);
        await unit.ticks(2);
        return unit;
    }

    // Due south of ADAME on its meridian, the true radial is 0: the variation alone makes the magnetic radial
    it('wraps a radial that rounds up to 360 to 0.0', async () => {
        const unit = await adameWith(vorAt(47.0, 8.40, -0.04)); //0.04 E: 359.96 magnetic
        expect(pageRows(unit)).toEqual([' ADAME          ', ' Ref:    KLO    ', ` Rad:     0.0${D}  `, ' Dis:   43.3nm  ']);
    });

    it('pads a radial of two digits and of one digit to cell 19', async () => {
        const unit = await adameWith(vorAt(47.0, 8.40, 156));
        expect(pageRows(unit)[2]).toBe(` Rad:   156.0${D}  `);
        const twoDigits = await adameWith(vorAt(47.0, 8.40, 56));
        expect(pageRows(twoDigits)[2]).toBe(` Rad:    56.0${D}  `);
        const second = await adameWith(vorAt(47.0, 8.40, 2.4));
        expect(pageRows(second)[2]).toBe(` Rad:     2.4${D}  `);
        const third = await adameWith(vorAt(47.0, 8.40, -2.4)); //2.4 E: 357.6
        expect(pageRows(third)[2]).toBe(` Rad:   357.6${D}  `);
    });

    //An intersection on its reference has no radial: the trainer showed the dashed radial and 0.0nm for a user
    //waypoint on the VOR BAE on USR 2 (the check of 2026-12-05, Q12), the cells INT 2 shares
    it('dashes the radial and shows 0.0 for an intersection on its reference', async () => {
        const unit = await adameWith(vorAt(ADAME.lat, ADAME.lon, 0));
        expect(pageRows(unit)).toEqual([' ADAME          ', ' Ref:    KLO    ', ` Rad:   ---.-${D}  `, ' Dis:    0.0nm  ']);
        expect(unit.errors).toEqual([]);
    });

    it('shows a distance of 100 or more without a decimal, in nm and in km', async () => {
        const unit = await adameWith(vorAt(45.5, 8.40, 0)); //2.22 degrees of latitude: 133.3 nm
        expect(pageRows(unit)[3]).toBe(' Dis:    133nm  ');
        const km = await adameWith(vorAt(45.5, 8.40, 0), {storage: {[KEY + 'distanceUnit']: 'km'}});
        expect(pageRows(km)[3]).toBe(' Dis:    247km  ');
    });
});

describe('a failing search for the reference', () => {
    it('leaves the dashes with one error, and the next change of the intersection searches again', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase(), storage: {[LAST_INT]: icaoV2(testFacility('BADAN', 'W'))}});
        props.nearestVor.find = () => Promise.reject(new Error('no answer'));
        await showPage(unit, 'INT', 2);
        await unit.ticks(3);
        expect(pageRows(unit)).toEqual([' BADAN          ', ...DASHED_INT2]);
        expect(unit.errors.length).toBe(1);
        props.nearestVor.find = async () => testFacility('TRA', 'V') as VorFacility;
        unit.panel.pullScan();
        unit.panel.inner(-1); //ADAME
        await unit.ticks(3);
        expect(pageRows(unit)).toEqual([' ADAME          ', ...expectedRows(TRA, 'TRA', ADAME)]);
        expect(unit.errors.length).toBe(1);
    });
});

/** The Ref field of INT 2: row 1, cells 16 to 20 of the screen */
const REF_ROW = 1;
const REF_COLUMN = 16;
/** The rows of INT 2 for BADAN with its automatic reference KLO */
const BADAN_KLO = [' BADAN          ', ...expectedRows(KLO, 'KLO', BADAN)];
/** Rad and Dis dashed, as while the entry of the reference is open */
const DASHED_VALUES = [` Rad:   ---.-${D}  `, ' Dis:  -----nm  '];
const AIG = {lat: 45.15, lon: -89.11};
const BV1 = {lat: 44.0, lon: -88.5};
const ZUE = {lat: 47.59, lon: 8.82, eastVariation: 0};

describe('the reference of INT 2 as a field', () => {
    afterEach(() => {
        coreSimEnv().magvar = () => 0;
    });

    /** INT 2 of the intersection, its automatic reference shown, the cursor on Ref; SET 5 at the character given */
    async function refUnit(ident = 'BADAN', set5 = 'A'): Promise<HeadlessUnit> {
        const {unit} = await poweredUnit({facilities: testDatabase(), storage: {[LAST_INT]: icaoV2(testFacility(ident, 'W')), [SET5_KEY]: set5}});
        await showPage(unit, 'INT', 2);
        await unit.ticks(2);
        unit.panel.crsr();
        unit.panel.outer(5);
        await unit.ticks();
        return unit;
    }

    /** Types the ident into Ref and presses ENT */
    async function enterRef(unit: HeadlessUnit, ident: string): Promise<void> {
        await typeIdent(unit, ident, REF_ROW, REF_COLUMN);
        unit.panel.ent();
        await unit.ticks();
    }

    /** Approves the waypoint shown for its approval with ENT */
    async function approve(unit: HeadlessUnit): Promise<void> {
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        unit.panel.ent();
        await unit.ticks();
    }

    it('stops the cursor on the five ident cells, then on Ref as one field, and stops there', async () => {
        const unit = await intUnit('BADAN', 2);
        unit.panel.crsr();
        await unit.ticks();
        expect(pageMask(unit)[0]).toBe('.U..............');
        unit.panel.outer(4);
        await unit.ticks();
        expect(pageMask(unit)[0]).toBe('.....U..........');
        expect(pageMask(unit)[1]).toBe('.'.repeat(16));
        unit.panel.outer(1);
        await unit.ticks();
        expect(pageMask(unit)[0]).toBe('.'.repeat(16));
        expect(pageMask(unit)[1]).toBe('.........UUUUU..');
        unit.panel.outer(1);
        await unit.ticks();
        expect(pageMask(unit)[1]).toBe('.........UUUUU..');
        expect(pageMask(unit).slice(2)).toEqual(['.'.repeat(16), '.'.repeat(16)]);
        expect(pageRows(unit)).toEqual(BADAN_KLO);
    });

    it('starts the first click at the SET 5 character although KLO shows, and dashes Rad and Dis while the entry is open', async () => {
        const unit = await refUnit('BADAN', 'T');
        expect(pageRows(unit)).toEqual(BADAN_KLO);
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)).toEqual([' BADAN          ', ' Ref:    TRA    ', ...DASHED_VALUES]);
        expect(pageMask(unit)[1]).toBe('.........IUUUU..');
    });

    it('starts a counter-clockwise first click at the character before SET 5', async () => {
        const unit = await refUnit('BADAN', 'C');
        unit.panel.inner(-1);
        await unit.ticks();
        expect(pageRows(unit)).toEqual([' BADAN          ', ' Ref:    BADAN  ', ...DASHED_VALUES]);
    });

    it('takes TRA through its approval: Rad by the variation of TRA, and the cursor stays on Ref', async () => {
        const unit = await refUnit();
        await enterRef(unit, 'TRA');
        expect(pageId(unit)).toBe('VOR 1 ');
        await approve(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Int2Page);
        expect(pageRows(unit)).toEqual([' BADAN          ', ...expectedRows(TRA, 'TRA', BADAN)]);
        expect(pageMask(unit)[1]).toBe('.........UUUUU..');
        expect(pageId(unit)).toBe('*CRSR*');
        expect(unit.errors).toEqual([]);
    });

    it('takes the NDB AIG, with the radial by the variation model at the NDB', async () => {
        //9 east at AIG; the automatic reference BAE has its own published variation
        coreSimEnv().magvar = lat => lat > 45 && lat < 45.3 ? 9 : 1;
        const unit = await refUnit('BV1');
        await enterRef(unit, 'AIG');
        expect(pageId(unit)).toBe('NDB 1 ');
        await approve(unit);
        expect(pageRows(unit)).toEqual([' BV1            ', ...expectedRows({...AIG, eastVariation: 9}, 'AIG', BV1, 'nm', SIM_EARTH_NM)]);
    });

    it('takes the intersection ADAME, with the radial by the variation model at the intersection', async () => {
        coreSimEnv().magvar = lat => lat > 47.6 ? -7 : 1; //7 west at ADAME
        const unit = await refUnit('BADAN');
        await enterRef(unit, 'ADAME');
        expect(pageId(unit)).toBe('INT 1 ');
        await approve(unit);
        expect(pageRows(unit)).toEqual([' BADAN          ', ...expectedRows({...ADAME, eastVariation: -7}, 'ADAME', BADAN, 'nm', SIM_EARTH_NM)]);
    });

    it('keeps the old Ref after CLR on the approval', async () => {
        const unit = await refUnit();
        await enterRef(unit, 'TRA');
        unit.panel.clr();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Int2Page);
        expect(pageRows(unit)).toEqual(BADAN_KLO);
        expect(pageMask(unit)[1]).toBe('.........UUUUU..');
    });

    it('starts the creation of a user waypoint at ENT on an ident without a waypoint (spec of session 6, section 7)', async () => {
        const unit = await refUnit();
        await enterRef(unit, 'Q');
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBeInstanceOf(UserWaypointCreationPage);
        expect(pageRows(unit)[0]).toBe(' Q     USR at:  ');
        expect(unit.errors).toEqual([]);
    });

    it('keeps the entered Ref with the cursor off, and forgets it on INT 1 and back, on another page type and back', async () => {
        const unit = await refUnit();
        await enterRef(unit, 'ZUE');
        await approve(unit);
        const badanZue = [' BADAN          ', ...expectedRows(ZUE, 'ZUE', BADAN, 'nm', SIM_EARTH_NM)];
        expect(pageRows(unit)).toEqual(badanZue);
        unit.panel.crsr();
        await unit.ticks(2);
        expect(pageRows(unit)).toEqual(badanZue);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(pageId(unit)).toBe('INT 1 ');
        unit.panel.inner(1);
        await unit.ticks(2);
        expect(pageRows(unit)).toEqual(BADAN_KLO);

        unit.panel.crsr();
        unit.panel.outer(5);
        await enterRef(unit, 'ZUE');
        await approve(unit);
        expect(pageRows(unit)).toEqual(badanZue);
        unit.panel.crsr();
        unit.panel.outer(1);
        await unit.ticks();
        expect(pageId(unit)).not.toBe('INT 2 ');
        unit.panel.outer(-1);
        await unit.ticks(2);
        expect(pageId(unit)).toBe('INT 2 ');
        expect(pageRows(unit)).toEqual(BADAN_KLO);
    });

    it('leaves INT 2 with the outer knob on the approval, and INT 2 shows the nearest VOR again', async () => {
        const unit = await refUnit();
        await enterRef(unit, 'TRA');
        unit.panel.outer(1);
        await unit.ticks();
        expect(pageId(unit)).toBe('NDB 1 ');
        unit.panel.outer(1); //INT, on its page 2
        await unit.ticks(2);
        expect(pageId(unit)).toBe('INT 2 ');
        expect(pageRows(unit)).toEqual(BADAN_KLO);
    });

    it('forgets the entered Ref when the intersection changes', async () => {
        const unit = await refUnit();
        await enterRef(unit, 'ZUE');
        await approve(unit);
        unit.panel.crsr();
        unit.panel.pullScan();
        unit.panel.inner(-1); //ADAME, whose nearest VOR is TRA
        await unit.ticks(3);
        unit.panel.pushScan();
        expect(pageRows(unit)).toEqual([' ADAME          ', ...expectedRows(TRA, 'TRA', ADAME)]);
        unit.panel.pullScan();
        unit.panel.inner(1); //BADAN again: its nearest VOR, not the Ref entered before
        await unit.ticks(3);
        unit.panel.pushScan();
        expect(pageRows(unit)).toEqual(BADAN_KLO);
    });

    it('drops a look-up of Ref at ENT that answers after a power cycle', async () => {
        const gate = new GatedFacilityClient(new MemoryFacilityClient(testDatabase()));
        const {unit} = await poweredUnit({facilities: testDatabase(), facilityClient: gate.asClient(), storage: {[LAST_INT]: icaoV2(testFacility('BADAN', 'W')), [SET5_KEY]: 'A'}});
        await showPage(unit, 'INT', 2);
        await unit.ticks(2);
        unit.panel.crsr();
        unit.panel.outer(5);
        await typeIdent(unit, 'TRA', REF_ROW, REF_COLUMN);
        gate.close();
        unit.panel.ent();
        await unit.ticks();
        expect(gate.descriptions()).toEqual(['search TRA']);
        unit.panel.power();
        unit.panel.power();
        gate.open();
        await unit.advance(START_UP_MS);
        for (let page = 0; page < 3; page++) {
            unit.panel.ent();
            await unit.ticks();
        }
        await unit.ticks();
        expect(mainPage(unit).getPage()).not.toBeInstanceOf(WaypointConfirmPage);
        expect(pageId(unit)).toBe('NAV 1 ');
        expect(unit.errors).toEqual([]);
    });

    it('keeps an entered Ref when the search for the nearest VOR answers after it', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase(), storage: {[LAST_INT]: icaoV2(testFacility('BADAN', 'W')), [SET5_KEY]: 'A'}});
        const calls = heldReferenceSearches(props);
        await showPage(unit, 'INT', 2);
        await unit.ticks(2);
        expect(pageRows(unit)).toEqual([' BADAN          ', ...DASHED_INT2]);
        unit.panel.crsr();
        unit.panel.outer(5);
        await enterRef(unit, 'ZUE');
        await approve(unit);
        expect(pageRows(unit)).toEqual([' BADAN          ', ...expectedRows(ZUE, 'ZUE', BADAN, 'nm', SIM_EARTH_NM)]);
        expect(calls.length).toBe(1);
        calls[0].answer(testFacility('KLO', 'V') as VorFacility);
        await unit.ticks(2);
        expect(pageRows(unit)).toEqual([' BADAN          ', ...expectedRows(ZUE, 'ZUE', BADAN, 'nm', SIM_EARTH_NM)]);
    });
});
