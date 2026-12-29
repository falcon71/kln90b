import {Facility} from '@microsoft/msfs-sdk';
import {vi} from 'vitest';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {destination, Position} from './geo';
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

/**
 * Moves the aircraft to the position on the true track at the ground speed, two seconds of flight after a jump with their calculations, and returns right after the
 * second one, up to one display tick after it: the cross track is then carried forward for the 750 ms to the next one (#643), which sees the
 * position held, as in a paused sim, and carries it no further
 */
export async function moveUntilCalcTick(unit: HeadlessUnit, props: PageProps, to: Position, groundspeedKt: number, trackTrue: number): Promise<void> {
    coreSimEnv().sim.set('GROUND VELOCITY', 'knots', groundspeedKt);
    for (const secondsBefore of [2, 1]) {
        const before = destination(to, trackTrue + 180, secondsBefore * groundspeedKt / 3600);
        moveAircraft(before.lat, before.lon);
        await unit.ticks(CALC_TICK);
    }
    moveAircraft(to.lat, to.lon);
    const calculation = vi.spyOn(props.modeController, 'tick');
    for (let i = 0; calculation.mock.calls.length === 0; i++) {
        if (i >= CALC_TICK) {
            throw new Error('moveUntilCalcTick: no calculation tick within one second');
        }
        await unit.ticks();
    }
    calculation.mockRestore();
}
