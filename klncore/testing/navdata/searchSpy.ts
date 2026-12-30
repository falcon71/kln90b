import {vi} from 'vitest';
import {MemoryFacilityClient} from './MemoryFacilityClient';

/** The nearest searches that reached the sim, of every session started after the call */
export interface SearchSpy {
    count: number;
    /** The searches with an argument that is no number, as text: the sim hangs on one (#708) */
    readonly invalid: string[];
}

const startSession = MemoryFacilityClient.prototype.startNearestSearchSessionWithIcaoStructs;

/** Records what the unit hands to the sim's nearest search. Call it before the boot; vi.restoreAllMocks ends it */
export function spyOnSearches(): SearchSpy {
    const spy: SearchSpy = {count: 0, invalid: []};
    vi.spyOn(MemoryFacilityClient.prototype, 'startNearestSearchSessionWithIcaoStructs').mockImplementation(async function (this: MemoryFacilityClient, type) {
        const session = await startSession.call(this, type);
        const search = session.searchNearest.bind(session);
        session.searchNearest = (...args: unknown[]) => {
            spy.count++;
            if (!args.every(Number.isFinite)) {
                spy.invalid.push(`type ${type}: ${args.map(String).join(', ')}`);
            }
            return search(...args);
        };
        return session;
    });
    return spy;
}
