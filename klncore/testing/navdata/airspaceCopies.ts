import {BoundaryAltitudeType, BoundaryFacility, BoundaryType} from '@microsoft/msfs-sdk';
import {airspace, AirspaceOptions} from './airspaces';

/**
 * #548: copies of one airspace as the MSFS 2024 navdata holds them, from the sim check of 2026-11-28. The copies of a
 * sector carry other names, other vector counts, bounding boxes that differ by about 0.001 degrees and limits that differ
 * by a foot. Each fixture says which of its names, boxes, limits and vector counts were read in the sim and which are
 * invented; the outlines between the box corners are always invented (each copy is its box, with the given number of
 * corners spread along the edges).
 */
export interface Box {
    top: number,
    left: number,
    bottom: number,
    right: number,
}

/** The box as a polygon of `corners` corners (at least 4): the four box corners, the rest spread along the edges */
export function boxPolygon(box: Box, corners: number): [number, number][] {
    if (corners < 4) {
        throw new Error('a box needs four corners');
    }
    const edges: [[number, number], [number, number]][] = [
        [[box.top, box.left], [box.top, box.right]],
        [[box.top, box.right], [box.bottom, box.right]],
        [[box.bottom, box.right], [box.bottom, box.left]],
        [[box.bottom, box.left], [box.top, box.left]],
    ];
    const extra = corners - 4;
    const ring: [number, number][] = [];
    for (let e = 0; e < 4; e++) {
        const [from, to] = edges[e];
        ring.push(from);
        //The extra corners go to the edges in turn
        const onEdge = Math.floor(extra / 4) + (e < extra % 4 ? 1 : 0);
        for (let k = 1; k <= onEdge; k++) {
            const f = k / (onEdge + 1);
            ring.push([from[0] + (to[0] - from[0]) * f, from[1] + (to[1] - from[1]) * f]);
        }
    }
    return ring;
}

/** One copy: a box with `corners` corners */
export function boxCopy(name: string, type: BoundaryType, box: Box, corners: number, o: AirspaceOptions = {}): BoundaryFacility {
    return airspace(name, type, boxPolygon(box, corners), o);
}

/**
 * Two sectors of the Seattle Class B, each held three times. From the sim: sector N's three names, its boxes and its
 * limits of 4000/10000 ft MSL, and the vector counts of sector F's copies (35, 37, 15). Invented: sector N's vector
 * counts, sector F's names (made on the pattern of N's), its box (south of N, touching) and its limits of
 * 3000/10000 ft, and the foot of difference in one copy of each sector.
 */
export function seattleClassB(): BoundaryFacility[] {
    const n: Box = {top: 47.155, left: -122.46, bottom: 47.105, right: -122.135};
    const f: Box = {top: 47.105, left: -122.46, bottom: 47.0, right: -122.135};
    return [
        boxCopy('ANM WA B SEATTLE (N)', BoundaryType.ClassB, n, 20, {minFt: 4000, maxFt: 10000}),
        boxCopy('SEATTLE AREA N', BoundaryType.ClassB, n, 22, {minFt: 4001, maxFt: 9999}),
        boxCopy('SEATTLE', BoundaryType.ClassB, {...n, bottom: 47.104}, 8, {minFt: 4000, maxFt: 10000}),
        boxCopy('ANM WA B SEATTLE (F)', BoundaryType.ClassB, f, 35, {minFt: 3000, maxFt: 10000}),
        boxCopy('SEATTLE AREA F', BoundaryType.ClassB, {...f, right: -122.136}, 37, {minFt: 3000, maxFt: 10001}),
        boxCopy('SEATTLE', BoundaryType.ClassB, {...f, top: 47.104}, 15, {minFt: 2999, maxFt: 10000}),
    ];
}

/**
 * Spokane Intl and Fairchild AFB, two distinct Class C areas whose outlines touch, each held more than once. From the
 * sim: Spokane's two names and boxes, Fairchild's short name and its three left edges (-117.781, -117.782, -117.779).
 * Invented: Fairchild's other names and the rest of its box (west of Spokane, touching), all limits (a foot off in one
 * copy) and all vector counts.
 */
export function spokaneFairchildClassC(): BoundaryFacility[] {
    const fairchild: Box = {top: 47.70, left: -117.781, bottom: 47.55, right: -117.534};
    return [
        boxCopy('ANM WA C SPOKANE INTL (C)', BoundaryType.ClassC, {top: 47.674, left: -117.534, bottom: 47.479, right: -117.287}, 24, {minFt: 0, maxFt: 6400}),
        boxCopy('SPOKANE', BoundaryType.ClassC, {top: 47.673, left: -117.535, bottom: 47.479, right: -117.288}, 10, {minFt: 0, maxFt: 6401}),
        boxCopy('ANM WA C FAIRCHILD AFB (A)', BoundaryType.ClassC, fairchild, 18, {minFt: 0, maxFt: 6500}),
        boxCopy('FAIRCHILD AFB', BoundaryType.ClassC, {...fairchild, left: -117.782}, 9, {minFt: 0, maxFt: 6499}),
        boxCopy('FAIRCHILD AFB AREA A', BoundaryType.ClassC, {...fairchild, left: -117.779}, 21, {minFt: 1, maxFt: 6500}),
    ];
}

/** The box of R-6714E in this fixture (invented, near Yakima) */
export const R6714E_BOX: Box = {top: 46.75, left: -120.30, bottom: 46.55, right: -120.05};

/**
 * A restricted area held twice, boxes 0.001 degrees and limits a foot apart. Only the vector counts (81 and 33) are the
 * sim's. The name R-6714E YAKIMA, the box and the limits (0/29000 and 1/28999 ft) are invented: the real R-6714E is not
 * these limits, so do not read them as sim data.
 */
export function r6714e(): BoundaryFacility[] {
    return [
        boxCopy('R-6714E YAKIMA', BoundaryType.Restricted, R6714E_BOX, 80, {minFt: 0, maxFt: 29000}),
        boxCopy('R-6714E', BoundaryType.Restricted, {...R6714E_BOX, top: 46.751}, 32, {minFt: 1, maxFt: 28999}),
    ];
}

/**
 * The Boardman Low MOA held three times. From the sim: the three names, the ceilings of 3999 and 4000 ft, the floor of
 * 500 in all copies and that one copy's floor has another altitude type. Invented: which type that is (AGL here), the
 * box and the vector counts.
 */
export function boardmanLowMoa(): BoundaryFacility[] {
    const box: Box = {top: 45.90, left: -119.90, bottom: 45.60, right: -119.40};
    return [
        boxCopy('BOARDMAN LOW MOA', BoundaryType.MOA, box, 12, {minFt: 500, maxFt: 3999}),
        boxCopy('BOARDMAN LOW MOA, OR', BoundaryType.MOA, {...box, left: -119.901}, 14, {minFt: 500, maxFt: 4000}),
        boxCopy('BOARDMANL* (BOARDMAN LOW)', BoundaryType.MOA, box, 6, {minFt: 500, maxFt: 4000, minType: BoundaryAltitudeType.AGL}),
    ];
}
