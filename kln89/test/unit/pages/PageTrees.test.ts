import {describe, expect, it} from 'vitest';
import {PAGE_TREE} from '../../../src/pages/PageTrees';
import {PlaceholderPageClass} from '../../../src/pages/PlaceholderPage';
import {PageProps} from '../../../src/pages/Page';
import {fakeNav} from '@klncore/testing/nav/fakeNav';
import {VolatileMemory} from '../../../src/data/VolatileMemory';
import {NavState} from '@klncore/data/NavState';
import {PAGE_TYPES} from '../../../src/Screen';
import {EventBus} from '@microsoft/msfs-sdk';
import {KLN89BUserSettings} from '../../../src/settings/KLN89BUserSettings';
import {Timezones} from '../../../src/data/Timezones';
import {UnitFormat} from '../../../src/data/UnitFormat';
import {Set2Page} from '../../../src/pages/Set2Page';
import {Set3Page} from '../../../src/pages/Set3Page';
import {Set9Page} from '../../../src/pages/Set9Page';
import {Set10Page} from '../../../src/pages/Set10Page';
import {Set11Page} from '../../../src/pages/Set11Page';
import {Set8Page} from '../../../src/pages/Set8Page';
import {Set4Page} from '../../../src/pages/Set4Page';
import {Set5Page} from '../../../src/pages/Set5Page';
import {Set6Page} from '../../../src/pages/Set6Page';
import {Set7Page} from '../../../src/pages/Set7Page';
import {Oth1Page} from '../../../src/pages/Oth1Page';
import {Oth2Page} from '../../../src/pages/Oth2Page';
import {Oth3Page} from '../../../src/pages/Oth3Page';
import {Set1Page} from '../../../src/pages/Set1Page';
import {Set12Page} from '../../../src/pages/Set12Page';
import {Apt1Page, Apt2Page, Apt3Page, Apt4Page, Apt5Page, Apt6Page} from '../../../src/pages/AptPage';
import {Apt8Page} from '../../../src/pages/Apt8Page';
import {Vor1Page, Vor2Page} from '../../../src/pages/VorPage';
import {Ndb1Page, Ndb2Page} from '../../../src/pages/NdbPage';
import {Int1Page, Int2Page} from '../../../src/pages/IntPage';
import {Usr1Page, Usr2Page, Usr3Page} from '../../../src/pages/UsrPage';
import {Nav1Page} from '../../../src/pages/Nav1Page';
import {Nav2Page} from '../../../src/pages/Nav2Page';
import {Nav3Page} from '../../../src/pages/Nav3Page';
import {Nav4Page} from '../../../src/pages/Nav4Page';
import {Oth4Page} from '../../../src/pages/Oth4Page';
import {Oth5Page} from '../../../src/pages/Oth5Page';
import {Oth6Page} from '../../../src/pages/Oth6Page';
import {TimeStamp} from '@klncore/data/Time';
import {Flightplan} from '@klncore/data/flightplan/Flightplan';
import {Fpl0Page, NUMBERED_FPL_PAGES} from '../../../src/pages/FplPage';
import {ActPage} from '../../../src/pages/ActPage';
import {Cal1Page, Cal2Page} from '../../../src/pages/CalTripPage';
import {Cal3Page} from '../../../src/pages/Cal3Page';
import {Cal4Page, Cal5Page, Cal6Page} from '../../../src/pages/CalAirPages';
import {Cal7Page} from '../../../src/pages/Cal7Page';
import {Cal8Page} from '../../../src/pages/Cal8Page';
import {KLN89B_FLIGHTPLAN_SIZES} from '../../../src/data/flightplan/KLN89BFlightplanSizes';

/** A memory over a navigation state, with its FPL 0 and empty numbered plans, which the FPL pages show */
function memoryOver(nav: NavState): VolatileMemory {
    const bus = new EventBus();
    const numbered = range(1, 25).map(idx => new Flightplan(idx, [], bus, KLN89B_FLIGHTPLAN_SIZES));
    return new VolatileMemory(nav, [nav.activeWaypoint.fpl0, ...numbered]);
}

function range(first: number, last: number): number[] {
    const numbers: number[] = [];
    for (let n = first; n <= last; n++) {
        numbers.push(n);
    }
    return numbers;
}

const NUMBERS: Record<string, (number | null)[]> = {
    APT: range(1, 8), VOR: [1, 2], NDB: [1, 2], INT: [1, 2], USR: range(1, 3), ACT: [null],
    NAV: [1, 2, 3, 4], FPL: range(0, 25), CAL: range(1, 8), SET: range(1, 12), OTH: range(1, 6),
};

/** The pages that are built, by the page id without padding */
const BUILT: Record<string, unknown> = {
    'SET 1': Set1Page,
    'SET 2': Set2Page,
    'SET 3': Set3Page,
    'SET 4': Set4Page,
    'SET 5': Set5Page,
    'SET 6': Set6Page,
    'SET 7': Set7Page,
    'OTH 1': Oth1Page,
    'OTH 2': Oth2Page,
    'OTH 3': Oth3Page,
    'OTH 4': Oth4Page,
    'OTH 5': Oth5Page,
    'OTH 6': Oth6Page,
    'SET 8': Set8Page,
    'SET 9': Set9Page,
    'SET 10': Set10Page,
    'SET 11': Set11Page,
    'SET 12': Set12Page,
    'APT 1': Apt1Page,
    'APT 2': Apt2Page,
    'APT 3': Apt3Page,
    'APT 4': Apt4Page,
    'APT 5': Apt5Page,
    'APT 6': Apt6Page,
    'APT 8': Apt8Page,
    'VOR 1': Vor1Page,
    'VOR 2': Vor2Page,
    'NDB 1': Ndb1Page,
    'NDB 2': Ndb2Page,
    'INT 1': Int1Page,
    'INT 2': Int2Page,
    'USR 1': Usr1Page,
    'USR 2': Usr2Page,
    'USR 3': Usr3Page,
    'NAV 1': Nav1Page,
    'NAV 2': Nav2Page,
    'NAV 3': Nav3Page,
    'NAV 4': Nav4Page,
    'ACT': ActPage,
    'FPL 0': Fpl0Page,
    'CAL 1': Cal1Page,
    'CAL 2': Cal2Page,
    'CAL 3': Cal3Page,
    'CAL 4': Cal4Page,
    'CAL 5': Cal5Page,
    'CAL 6': Cal6Page,
    'CAL 7': Cal7Page,
    'CAL 8': Cal8Page,
    ...Object.fromEntries(NUMBERED_FPL_PAGES.map((cls, i) => ['FPL ' + (i + 1), cls])),
};

/** The session that builds each slot that is still a placeholder, by the page id without padding */
const SESSIONS: Record<string, number> = {
    'APT 7': 20,
};

const SETTINGS = new KLN89BUserSettings(new EventBus());
/** What the pages of the tree read when they are built */
const PROPS = {
    memory: memoryOver(fakeNav({lat: 47, lon: 8, groundspeed: 0, trackTrue: 0}).state),
    userSettings: SETTINGS,
    //SET 9 reads whether altitude alerting is installed and SET 10 the alert voltage when it is built
    planeSettings: {output: {altitudeAlertEnabled: true}, input: {busVoltageAlert: 10, busVoltageAlertDelay: 15}},
    timezones: new Timezones(SETTINGS),
    unitFormat: new UnitFormat(SETTINGS),
    clock: {now: () => TimeStamp.create(0), set: () => undefined},
    //OTH 2 reads the receiver's rows when it is built, to count its sub-pages: a failed receiver has none
    gps: {failures: {receiverFailed: true}, coords: {lat: 47, lon: 8}, isValid: () => false},
    //NAV 2 looks the nearest VOR up when it is built
    nearestVor: {find: () => Promise.resolve(null)},
    //NAV 4 reads the inner knob's position when it is built, for its scan field
    hardware: {isScanPulled: false},
    //NAV 4's row 3 asks whether a DME arc forces its DTK when it is built, which it does not in OBS mode
    modeController: {isObsModeActive: () => false},
    //CAL 7 asks whether a heading arrives when it is built
    indicator: {isHeadingAvailable: () => false},
    //OTH 4 and OTH 5 read their lists and follow their stores when they are built
    bus: new EventBus(),
    facilityRepository: {forEach: () => undefined},
    remarks: {getWaypointsWithRemarks: () => []},
    database: {cycleIdent: '2605'},
    //OTH 3 starts its RAIM prediction when it is built, or stops it without a destination
    raimSeries: {start: () => undefined, cancel: () => undefined, isRunning: () => false, isDone: () => false, results: () => []},
} as unknown as PageProps;

describe('PAGE_TREE', () => {
    it('has the page types in bezel order with their slot numbers', () => {
        expect(PAGE_TREE.length).toBe(PAGE_TYPES.length);
        PAGE_TREE.forEach((group, i) => {
            const pages = group.map(cls => new cls(PROPS));
            expect(pages.map(p => p.pageType)).toEqual(group.map(() => PAGE_TYPES[i]));
            expect(pages.map(p => p.pageNumber)).toEqual(NUMBERS[PAGE_TYPES[i]]);
        });
    });

    it('has a class of its own for every slot', () => {
        const all = PAGE_TREE.flat();
        expect(new Set(all).size).toBe(all.length);
    });

    it('has the built pages in their slots, and names the session that builds every other slot', () => {
        const sessions: Record<string, number> = {};
        const built: Record<string, unknown> = {};
        for (const cls of PAGE_TREE.flat()) {
            const page = new cls(PROPS);
            const id = page.pageType + (page.pageNumber === null ? '' : ' ' + page.pageNumber);
            if ('session' in cls) {
                sessions[id] = (cls as PlaceholderPageClass).session;
            } else {
                built[id] = cls;
            }
        }
        expect(built).toEqual(BUILT);
        expect(sessions).toEqual(SESSIONS);
    });
});
