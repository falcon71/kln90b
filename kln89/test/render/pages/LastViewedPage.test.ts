import {afterEach, describe, expect, it, vi} from 'vitest';
import {airport, vor} from '@klncore/testing/navdata/builders';
import {HOME, mainPage, pageId, poweredUnit, poweredUnitWithoutFix} from '../../harness/pages';
import {CALC_TICK, NM} from '../../harness/nearest';
import {HeadlessUnit} from '../../harness/boot';
import {testDatabase} from '../../harness/navdata';
import {pageRows, showPage, testFacility} from '../../harness/waypointPages';
import {icaoV2} from '../../harness/GatedFacilityClient';
import {SET5_KEY, typeIdent} from '../../harness/identEntry';
import {addUserWaypoint} from '../../harness/userWaypoints';
import {WaypointConfirmPage} from '../../../src/pages/WaypointConfirmPage';
import {UserWaypointCreationPage} from '../../../src/pages/UserWaypointCreationPage';

/**
 * A page type comes back on the page of it that was viewed last (KLN 89 3-12), and the approval of a waypoint and the
 * forms of a user waypoint's creation are views of their type's pages (the KLN 89 trainer, 2026-12-29, #692). Every
 * expectation is a reading of the trainer unless its test says otherwise
 */

const LAST_VOR = 'KLN89.TEST.profile_1.lastVor';

afterEach(() => {
    vi.restoreAllMocks();
});

/** A unit without a fix on the test database; the VOR type's waypoint is KLO; SET 5 at A */
async function bootedUnit(): Promise<HeadlessUnit> {
    const {unit, props} = await poweredUnitWithoutFix({
        facilities: testDatabase(),
        storage: {[SET5_KEY]: 'A', [LAST_VOR]: icaoV2(testFacility('KLO', 'V'))},
    });
    addUserWaypoint(props, 'ZZA', 47, 8);
    return unit;
}

async function press(unit: HeadlessUnit, ...keys: ('ent' | 'clr' | 'crsr' | 'directTo' | 'nrst')[]): Promise<void> {
    for (const key of keys) {
        unit.panel[key]();
        await unit.ticks();
    }
}

async function turn(unit: HeadlessUnit, knob: 'inner' | 'outer', clicks: number): Promise<void> {
    unit.panel[knob](clicks);
    await unit.ticks();
}

/** Turns the outer knob clockwise to the page type, a click a time */
async function toType(unit: HeadlessUnit, type: string): Promise<void> {
    for (let clicks = 0; !pageId(unit).startsWith(type); clicks++) {
        expect(clicks).toBeLessThan(11);
        await turn(unit, 'outer', 1);
    }
}

/** Types an ident on the Direct To page and presses ENT */
async function directTo(unit: HeadlessUnit, ident: string): Promise<void> {
    await press(unit, 'directTo');
    await typeIdent(unit, ident, 2, 11);
    await press(unit, 'ent');
}

/** The approval of the ident on the Direct To page, over NAV 1, with the page of its type it was left on */
async function approvalOver(unit: HeadlessUnit, type: 'APT' | 'VOR' | 'USR', leftOn: number, ident: string): Promise<void> {
    await showPage(unit, type, leftOn);
    await showPage(unit, 'NAV', 1);
    await directTo(unit, ident);
    expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
    expect(pageId(unit).substring(0, 3)).toBe(type);
}

describe('the page a type comes back on after the approval of a waypoint (#692)', () => {
    it.each([
        ['approved', 'ent'],
        ['dropped', 'clr'],
    ] as const)('is the one the approval was on when it is %s, with the type\'s own waypoint', async (_, key) => {
        for (const [leftOn, clicks, expected] of [[2, 0, 'VOR 1 '], [1, 1, 'VOR 2 ']] as const) {
            const unit = await bootedUnit();
            await approvalOver(unit, 'VOR', leftOn, 'BAE');
            await turn(unit, 'inner', clicks);
            await press(unit, key);
            if (key === 'clr') {
                await press(unit, 'clr');
            }
            expect(pageId(unit)).toBe('NAV 1 ');
            await toType(unit, 'VOR');
            expect(pageId(unit)).toBe(expected);
            expect(pageRows(unit)[0].substring(1, 4)).toBe('KLO');
            expect(unit.errors).toEqual([]);
        }
    });

    it('is the one the approval was on after the outer knob, on its first sub-page', async () => {
        const unit = await bootedUnit();
        await approvalOver(unit, 'APT', 2, 'ZBAA');
        await turn(unit, 'inner', 4); // APT 2, APT 3, the first two sub-pages of APT 4
        expect(pageRows(unit)[0]).toBe(' ZBAA    09R/27L');
        await turn(unit, 'outer', 1);
        expect(pageId(unit)).toBe('VOR 1 ');
        await turn(unit, 'outer', -1);
        expect(pageId(unit)).toBe('APT+4 ');
        expect(pageRows(unit)[0]).toBe(' ZBAA    18L/36R');
        //The knob goes on from the page shown
        await turn(unit, 'inner', -1);
        expect(pageId(unit)).toBe('APT 3 ');
    });

    it('is the page of the type beneath the approval once that one shows again', async () => {
        const unit = await bootedUnit();
        await showPage(unit, 'APT', 3);
        await directTo(unit, 'ZBAA');
        expect(pageId(unit)).toBe('APT 1 ');
        await press(unit, 'clr', 'clr');
        expect(pageId(unit)).toBe('APT 3 ');
        await turn(unit, 'outer', 1);
        await turn(unit, 'outer', -1);
        expect(pageId(unit)).toBe('APT 3 ');
        //The inner knob counts from it as well, also when it comes in the same display tick as the CLR
        await directTo(unit, 'ZBAA');
        unit.panel.clr();
        unit.panel.clr();
        unit.panel.inner(-1);
        await unit.ticks();
        expect(pageId(unit)).toBe('APT 2 ');
    });

    it('is the page beneath too when NRST drops the Direct To page over it for the menu', async () => {
        const {unit} = await poweredUnit({
            facilities: [
                airport('AAA', HOME.lat + NM(3), HOME.lon), airport('BBB', HOME.lat + NM(6), HOME.lon),
                vor('VVV', HOME.lat + NM(4), HOME.lon),
            ],
            storage: {[SET5_KEY]: 'A'},
        });
        await unit.ticks(CALC_TICK);
        await showPage(unit, 'APT', 3);
        await directTo(unit, 'BBB');
        expect(pageId(unit)).toBe('APT 1 ');
        await press(unit, 'clr', 'nrst');
        await turn(unit, 'outer', 1); // VOR?
        await press(unit, 'ent');
        expect(pageId(unit)).toBe('VOR 1 ');
        await turn(unit, 'outer', -1);
        expect(pageId(unit)).toBe('APT 3 ');
        expect(unit.errors).toEqual([]);
    });

    it('is the approval\'s when the Direct To leaves the page of the type beneath it', async () => {
        const unit = await bootedUnit();
        await showPage(unit, 'APT', 3);
        await directTo(unit, 'ZBAA');
        await press(unit, 'ent');
        expect(pageId(unit)).toBe('NAV 1 ');
        await toType(unit, 'APT');
        expect(pageId(unit)).toBe('APT 1 ');
    });

    it('stays INT 2 after an intersection was approved for its Ref', async () => {
        const unit = await bootedUnit();
        await showPage(unit, 'INT', 2);
        await press(unit, 'crsr');
        await turn(unit, 'outer', 5);
        await typeIdent(unit, 'ADAME', 1, 16);
        await press(unit, 'ent');
        expect(pageId(unit)).toBe('INT 1 ');
        await press(unit, 'ent', 'crsr');
        expect(pageId(unit)).toBe('INT 2 ');
        await turn(unit, 'outer', 1);
        await turn(unit, 'outer', -1);
        expect(pageId(unit)).toBe('INT 2 ');
        expect(unit.errors).toEqual([]);
    });

    it('does not change by the Direct To page alone', async () => {
        const unit = await bootedUnit();
        await showPage(unit, 'VOR', 2);
        await showPage(unit, 'NAV', 1);
        await press(unit, 'directTo', 'clr');
        expect(pageId(unit)).toBe('NAV 1 ');
        await toType(unit, 'VOR');
        expect(pageId(unit)).toBe('VOR 2 ');
    });

    it('is a user waypoint\'s USR 1 too', async () => {
        const unit = await bootedUnit();
        await approvalOver(unit, 'USR', 3, 'ZZA');
        await turn(unit, 'outer', 1);
        await turn(unit, 'outer', -1);
        expect(pageId(unit)).toBe('USR 1 ');
    });
});

describe('the page USR comes back on after the creation of a user waypoint (#692)', () => {
    /** The creation of ZZB from the Direct To page, over NAV 1, with USR left on USR 3; the cursor on `User Pos L/L?` */
    async function creation(): Promise<HeadlessUnit> {
        const unit = await bootedUnit();
        await showPage(unit, 'USR', 3);
        await showPage(unit, 'NAV', 1);
        await directTo(unit, 'ZZB');
        expect(mainPage(unit).getPage()).toBeInstanceOf(UserWaypointCreationPage);
        return unit;
    }

    it('is the one it was left on when only the choices showed', async () => {
        for (const leave of ['outer', 'clr']) {
            const unit = await creation();
            if (leave === 'clr') {
                await press(unit, 'clr', 'clr');
            } else {
                await press(unit, 'crsr');
                expect(pageId(unit)).toBe('USR 0 ');
                await turn(unit, 'outer', 1);
            }
            await toType(unit, 'USR');
            expect(pageId(unit)).toBe('USR 3 ');
            expect(unit.errors).toEqual([]);
        }
    });

    it.each([['L/L', 0, 'USR 1 '], ['R/D', 1, 'USR 2 ']])('is the one of the %s form when that showed', async (_, clicks, expected) => {
        const unit = await creation();
        await turn(unit, 'outer', clicks);
        await press(unit, 'ent', 'crsr');
        expect(pageId(unit)).toBe(expected);
        await turn(unit, 'outer', 1);
        await toType(unit, 'USR');
        expect(pageId(unit)).toBe(expected);
        expect(unit.errors).toEqual([]);
    });
});
