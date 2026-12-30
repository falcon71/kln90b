import {NearestSearchResults, NearestSearchSession} from "@microsoft/msfs-sdk";

/**
 * Whether a latitude and a longitude in degrees are a position. What the sim gives for its SimVars can be NaN, null or undefined (#708). The bound
 * of the longitude leaves room for one that is not wrapped to +-180
 */
export function isUsablePosition(lat: unknown, lon: unknown): boolean {
    return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat as number) <= 90 && Math.abs(lon as number) <= 360;
}

/**
 * Keeps every search the sim cannot answer from a session of the sim (#708). With a NaN position its main thread loops forever, adding 360 to
 * the longitude, and the whole sim freezes until the user ends it (seen in the sim, 2026-12-30, with the VOR search; the other types were not
 * tried). KLNFacilityLoader puts every session of the sim through here, and nothing else may start one.
 *
 * A refused search changes nothing: no facility is added or removed, and the next good search goes on from the results before it.
 * @param session the session of the sim, which is changed in place, so that it keeps its class and its filters
 */
export function guardNearestSearch<S extends NearestSearchSession<any, any>>(session: S): S {
    const search = session.searchNearest.bind(session);
    session.searchNearest = (lat: number, lon: number, radius: number, maxItems: number): Promise<NearestSearchResults<any, any>> => {
        if (!isUsablePosition(lat, lon) || !Number.isFinite(radius) || radius < 0 || !Number.isFinite(maxItems)) {
            console.warn(`Nearest search refused: ${lat}, ${lon}, radius ${radius}, maximum ${maxItems}`);
            return Promise.resolve({sessionId: -1, searchId: -1, added: [], removed: []});
        }
        return search(lat, lon, radius, maxItems);
    };
    return session;
}
