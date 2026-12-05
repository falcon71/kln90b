import {DefaultLodBoundaryCache, FacilityLoader, FlightPlanner} from '@microsoft/msfs-sdk';

/**
 * Sets a private static singleton field back to undefined. A required field that does not exist throws, so a renamed
 * singleton fails here instead of leaking into the next unit. With TypeScript's class fields for es2017 a declared but
 * never assigned static does not exist, so a boot that failed early passes required = false.
 */
export function clearStatic(owner: Function, field: string, required: boolean): void {
    if (!Object.prototype.hasOwnProperty.call(owner, field)) {
        if (!required) return;
        throw new Error(`clearStatic: ${owner.name}.${field} does not exist. Was it renamed? Update the test support that names it`);
    }
    (owner as any)[field] = undefined;
}

/**
 * Clears the static caches of the SDK, so the next unit builds fresh ones on its own bus and the next data base read
 * sees the navdata cycle the test sets. FlightPlanner keeps its planners by id; without this the next unit would get a
 * planner bound to the old bus.
 */
export function clearStaticCaches(): void {
    // Keyed by airspace id: the next unit would get the old boundary for a reused id. Created on the first airspace search
    clearStatic(DefaultLodBoundaryCache, 'INSTANCE', false);
    // The SDK caches the cycle of the first call for the life of the module
    clearStatic(FacilityLoader, 'databaseCycleCache', false);
    const planners = (FlightPlanner as any).instances;
    if (!(planners instanceof Map)) {
        throw new Error('clearStaticCaches: FlightPlanner.instances is not a Map. Did the SDK change? Update klncore/testing/sim/staticCaches.ts');
    }
    planners.clear();
}
