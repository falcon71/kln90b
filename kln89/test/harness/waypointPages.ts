import {Facility} from '@microsoft/msfs-sdk';
import {PageType} from '../../src/Screen';
import {HeadlessUnit} from './boot';
import {mainPage} from './pages';
import {testDatabase} from './navdata';

/**
 * Turns the knobs with the cursor off until the page of the tree with the type and the number shows, and waits one
 * display tick after each turn. The outer knob first, clockwise, then the inner knob, clockwise
 * @throws Error if the page is not reached
 */
export async function showPage(unit: HeadlessUnit, type: PageType, number: number | null): Promise<void> {
    for (let i = 0; i < 12 && mainPage(unit).getPage().pageType !== type; i++) {
        unit.panel.outer(1);
        await unit.ticks();
    }
    for (let i = 0; i < 30 && mainPage(unit).getPage().pageNumber !== number; i++) {
        unit.panel.inner(1);
        await unit.ticks();
    }
    const page = mainPage(unit).getPage();
    if (page.pageType !== type || page.pageNumber !== number) {
        throw new Error(`showPage: ${type} ${number} not reached, the unit shows ${page.pageType} ${page.pageNumber}`);
    }
}

/** The four rows of the page area, cells 7 to 22 */
export function pageRows(unit: HeadlessUnit): string[] {
    return unit.screen.text().map(row => row.substring(7));
}

/**
 * The four rows of the cell looks of the page area, cells 7 to 22. A cell whose underline stays lit on the dark tick of
 * the flash (u) reads as underlined (U), so that the cursor's place reads the same at every tick; flashLooks tells the
 * ticks apart
 */
export function pageMask(unit: HeadlessUnit): string[] {
    return unit.screen.mask().map(row => row.substring(7).replace(/u/g, 'U'));
}

/**
 * The facility of the test database with the ident, of the ICAO type letter when given (V VOR, N NDB, W intersection,
 * A airport); the first one found
 * @throws Error if there is none
 */
export function testFacility(ident: string, type?: 'V' | 'N' | 'W' | 'A'): Facility {
    const found = testDatabase().find(f => f.icaoStruct.ident === ident && (type === undefined || f.icaoStruct.type === type));
    if (found === undefined) {
        throw new Error(`testFacility: no ${ident} in the test database`);
    }
    return found;
}
