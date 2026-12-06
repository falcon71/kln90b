import {Facility} from '@microsoft/msfs-sdk';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {HeadlessUnit} from './boot';
import {mainPage} from './pages';
import {showPage} from './waypointPages';
import {NearestType} from '../../src/data/navdata/NearestLists';
import {WaypointPage} from '../../src/pages/WaypointPage';
import {PageProps} from '../../src/pages/Page';

/** One calculation tick in display ticks of 250 ms; the nearest lists search in it */
export const CALC_TICK = 4;

/** A degree of latitude is about 60 NM */
export const NM = (nm: number) => nm / 60;

/**
 * Shows page 1 of the type with the waypoint of the rank in the type's nearest list, as a nearest waypoint, and waits one
 * display tick. It goes there by the knobs and the page's showNearest, as the NRST menu does for rank 1
 * (NearestMenuPage), so that any rank can be shown
 * @param rank the 1-based rank in the list
 * @throws Error if the list has no waypoint of the rank
 */
export async function showNearest(unit: HeadlessUnit, type: NearestType, rank: number = 1): Promise<void> {
    await showPage(unit, type, 1);
    const page = mainPage(unit).getPage() as WaypointPage<Facility>;
    const props = page.props as PageProps;
    const list = props.nearestLists.list(type);
    if (list.length < rank) {
        throw new Error(`showNearest: the ${type} list has no rank ${rank}: ${list.map(w => w.facility.icaoStruct.ident).join(',')}`);
    }
    page.showNearest(list[rank - 1].facility);
    await unit.ticks();
}

/** Moves the aircraft in the sim; the receiver follows at the next calculation tick */
export function moveAircraft(lat: number, lon: number): void {
    coreSimEnv().sim.set('PLANE LATITUDE', 'degrees', lat);
    coreSimEnv().sim.set('PLANE LONGITUDE', 'degrees', lon);
}
