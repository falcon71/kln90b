import {describe, expect, it} from 'vitest';
import {GeoPoint, BoundaryAltitudeType, BoundaryFacility, BoundaryType, BoundaryVectorType, LodBoundary} from '@microsoft/msfs-sdk';
import {airspace, AirspaceOptions, circularAirspace} from '../../../../testing/navdata/airspaces';
import {AirspaceAreas, airspaceAreaKey, DEFAULT_SECTOR_KEY, groupAirspaceAreas, groupAreasWithBoundaries, isInsideArea, nearestEdgePointOfArea} from '../../../../src/data/navdata/AirspaceAreas';
import {boardmanLowMoa, boxCopy, r6714e, seattleClassB, spokaneFairchildClassC} from '../../../../testing/navdata/airspaceCopies';

// #410: the sim holds most airspaces more than once, as boundaries with the same type, limits and vectors but other
// names and ids. These are the project's own rules for one area per group of copies; no manual page covers them. The
// polygons are invented.
const polygon: [number, number][] = [[47.1, 7.9], [47.1, 8.1], [46.9, 8.1], [46.9, 7.9]];

const copy = (name: string, o: AirspaceOptions = {}, corners: [number, number][] = polygon, type: BoundaryType = BoundaryType.Restricted) =>
    airspace(name, type, corners, o);
const boundary = (name: string, o: AirspaceOptions = {}, corners: [number, number][] = polygon, type: BoundaryType = BoundaryType.Restricted) =>
    new LodBoundary(copy(name, o, corners, type));
const names = (areas: AirspaceAreas) => areas.areas().map(b => b.facility.name);

/** The facility with the type of one vector changed, its position kept */
const withVectorType = (facility: BoundaryFacility, index: number, type: BoundaryVectorType): BoundaryFacility =>
    ({...facility, vectors: facility.vectors.map((v, i) => i === index ? {...v, type} : v)});

describe('airspaceAreaKey (#410)', () => {
    it('is the same for copies with another name and id', () => {
        expect(airspaceAreaKey(copy('R-4711 ALPHA'))).toBe(airspaceAreaKey(copy('R-4711')));
    });

    it.each([
        ['another ceiling', copy('R-4711', {maxFt: 12000})],
        ['another floor', copy('R-4711', {minFt: 500})],
        ['another floor type', copy('R-4711', {minType: BoundaryAltitudeType.AGL})],
        ['another ceiling type', copy('R-4711', {maxType: BoundaryAltitudeType.AGL})],
        ['another type', copy('R-4711', {}, polygon, BoundaryType.Danger)],
        ['a corner moved by 0.001 degrees of latitude', copy('R-4711', {}, [[47.101, 7.9], ...polygon.slice(1)])],
        ['a corner moved by 0.001 degrees of longitude', copy('R-4711', {}, [[47.1, 7.901], ...polygon.slice(1)])],
        ['an arc instead of a line to the same point', withVectorType(copy('R-4711'), 1, BoundaryVectorType.ArcCW)],
    ])('differs for %s', (_what, other) => {
        expect(airspaceAreaKey(other)).not.toBe(airspaceAreaKey(copy('R-4711 ALPHA')));
    });

    it('differs for another radius of a circle, in whole meters', () => {
        const key = (nm: number) => airspaceAreaKey(circularAirspace('R-CIRCLE', BoundaryType.Restricted, [47, 8], nm));

        expect(key(5.0)).not.toBe(key(5.001));
        expect(key(5.0)).toBe(key(5.0));
    });
});

describe('AirspaceAreas (#410)', () => {
    it('returns the copy with the shortest name for two copies of an area', () => {
        const areas = new AirspaceAreas();
        areas.add(boundary('R-4711 ALPHA'));
        areas.add(boundary('R-4711'));

        expect(names(areas)).toEqual(['R-4711']);
    });

    it('returns the copy with the lowest id when the names are equally long', () => {
        const first = boundary('R-4711 A');
        const second = boundary('R-4711 B');
        const areas = new AirspaceAreas();
        areas.add(second);
        areas.add(first);

        expect(areas.areas()).toEqual([first]);
    });

    it('keeps areas that differ apart', () => {
        const areas = new AirspaceAreas();
        areas.add(boundary('R-4711'));
        areas.add(boundary('R-4712', {maxFt: 12000}));

        expect(names(areas).sort()).toEqual(['R-4711', 'R-4712']);
    });

    it('lets the next copy take over when the shortest one is removed, and returns nothing once all are removed', () => {
        const long = boundary('R-4711 ALPHA');
        const short = boundary('R-4711');
        const areas = new AirspaceAreas();
        areas.add(long);
        areas.add(short);

        areas.remove(short.facility.id);
        expect(areas.areas()).toEqual([long]);

        areas.remove(long.facility.id);
        expect(areas.areas()).toEqual([]);
    });

    it('groups the held copies into one area keyed by their airspaceAreaKey, and hands out every copy', () => {
        const long = boundary('R-4711 ALPHA');
        const short = boundary('R-4711');
        const areas = new AirspaceAreas();
        areas.add(long);
        areas.add(short);

        const grouped = areas.groupedAreas();
        expect(grouped.map(a => ({key: a.key, name: a.name, sectors: a.sectors}))).toEqual([{key: airspaceAreaKey(long.facility), name: 'R-4711', sectors: [long]}]);
        expect(areas.copies()).toEqual([long, short]);
    });

    it('ignores the removal of an id it does not hold', () => {
        const areas = new AirspaceAreas();
        areas.add(boundary('R-4711'));

        areas.remove(-1);

        expect(names(areas)).toEqual(['R-4711']);
    });
});

// #523: the sim holds a Class B or C area as several sectors, each its own boundary with the same name and type but other
// limits and vectors. They are one area, together with the copies of each sector (#410). The sectors are invented; the
// project's own rule, no manual page.
describe('groupAirspaceAreas (#523)', () => {
    const west: [number, number][] = [[47.1, 7.9], [47.1, 8.0], [46.9, 8.0], [46.9, 7.9]];
    const east: [number, number][] = [[47.1, 8.0], [47.1, 8.1], [46.9, 8.1], [46.9, 8.0]];
    const shape = (a: { name: string, type: BoundaryType, sectors: LodBoundary[] }) => ({name: a.name, type: a.type, sectors: a.sectors});

    it('joins two Class B sectors of the same name into one area (#523)', () => {
        const a = boundary('SEATTLE', {maxFt: 7000}, west, BoundaryType.ClassB);
        const b = boundary('SEATTLE', {maxFt: 10000}, east, BoundaryType.ClassB);

        const areas = groupAirspaceAreas([a, b]);

        expect(areas.map(shape)).toEqual([{name: 'SEATTLE', type: BoundaryType.ClassB, sectors: [a, b]}]);
    });

    it('joins two Class C sectors of the same name into one area (#523)', () => {
        const a = boundary('BOEING', {maxFt: 4000}, west, BoundaryType.ClassC);
        const b = boundary('BOEING', {maxFt: 5000}, east, BoundaryType.ClassC);

        expect(groupAirspaceAreas([a, b]).map(shape)).toEqual([{name: 'BOEING', type: BoundaryType.ClassC, sectors: [a, b]}]);
    });

    // A name join over empty names would make one area of every nameless Class B around
    it('keeps two Class B boundaries without a name apart (#523)', () => {
        const a = boundary('', {}, west, BoundaryType.ClassB);
        const b = boundary('', {}, east, BoundaryType.ClassB);

        expect(groupAirspaceAreas([a, b]).map(shape)).toEqual([
            {name: '', type: BoundaryType.ClassB, sectors: [a]},
            {name: '', type: BoundaryType.ClassB, sectors: [b]},
        ]);
        expect(groupAirspaceAreas([a, b]).map(x => x.key)).toEqual([airspaceAreaKey(a.facility), airspaceAreaKey(b.facility)]);
    });

    // The alert remembers its messages by the key: a sector entering or leaving the search of the alert must not re-key
    // the area
    it('keys a Class B area the same with one or both of its sectors (#523)', () => {
        const a = boundary('SEATTLE', {maxFt: 7000}, west, BoundaryType.ClassB);
        const b = boundary('SEATTLE', {maxFt: 10000}, east, BoundaryType.ClassB);
        const key = groupAirspaceAreas([a, b])[0].key;

        expect(groupAirspaceAreas([a])[0].key).toBe(key);
        expect(groupAirspaceAreas([b])[0].key).toBe(key);
    });

    // The alert remembers its messages by the key, and the search may hand out the same sectors in another order
    it('keys an area of two sectors the same whichever sector comes first (#523)', () => {
        const a = boundary('SEATTLE', {maxFt: 7000}, west, BoundaryType.ClassB);
        const b = boundary('SEATTLE', {maxFt: 10000}, east, BoundaryType.ClassB);

        expect(groupAirspaceAreas([b, a])[0].key).toBe(groupAirspaceAreas([a, b])[0].key);
    });

    // The representative of sector A is its copy SEA, whose name differs from sector B's; the grouping must see the other
    // copy of A, which shares B's name
    it('joins a renamed copy of one sector with the other sector (#410, #523)', () => {
        const a = boundary('SEATTLE CLASS B', {}, west, BoundaryType.ClassB);
        const aCopy = boundary('SEA', {}, west, BoundaryType.ClassB);
        const b = boundary('SEATTLE CLASS B', {maxFt: 7000}, east, BoundaryType.ClassB);

        expect(groupAirspaceAreas([a, aCopy, b]).map(shape)).toEqual([{name: 'SEA', type: BoundaryType.ClassB, sectors: [a, b]}]);
    });

    // Generic names such as AIRSPACE CLASS C occur at unrelated airports, while the sectors of one area touch: boundaries
    // of the same type and name join only when their bounding boxes are within 10 NM of each other. The second box lies
    // 100 NM (1.667 degrees of latitude) north of the first
    it('keeps two Class C areas of the same name 100 NM apart (#523)', () => {
        const north = (corners: [number, number][]) => corners.map(([lat, lon]) => [lat + 100 / 60, lon] as [number, number]);
        const a = boundary('AIRSPACE CLASS C', {maxFt: 4000}, west, BoundaryType.ClassC);
        const b = boundary('AIRSPACE CLASS C', {maxFt: 4000}, north(west), BoundaryType.ClassC);

        const areas = groupAirspaceAreas([a, b]);

        expect(areas.map(shape)).toEqual([
            {name: 'AIRSPACE CLASS C', type: BoundaryType.ClassC, sectors: [a]},
            {name: 'AIRSPACE CLASS C', type: BoundaryType.ClassC, sectors: [b]},
        ]);
        // The alert remembers its messages by the key, so the two areas must not share one
        expect(areas[0].key).not.toBe(areas[1].key);
    });

    // The east box starts 9 NM (0.15 degrees of latitude) north of the west box: within 10 NM, so one area; at 11 NM two
    it.each([
        [9, 1],
        [11, 2],
    ])('joins two Class B sectors of the same name whose boxes are %i NM apart into %i area(s) (#523)', (gapNm, count) => {
        const a = boundary('SEATTLE', {maxFt: 7000}, west, BoundaryType.ClassB);
        const b = boundary('SEATTLE', {maxFt: 10000}, [[47.4 + gapNm / 60, 7.9], [47.4 + gapNm / 60, 8.1], [47.1 + gapNm / 60, 8.1], [47.1 + gapNm / 60, 7.9]], BoundaryType.ClassB);

        expect(groupAirspaceAreas([a, b])).toHaveLength(count);
    });

    // The box distance takes the short way round the globe, and a box wider than 180 degrees is one across the date line,
    // as in BoundaryUtils.isInside (#9). At 51 N a tenth of a degree of longitude is 3.8 NM
    describe('across the date line (#523, #583)', () => {
        const box = (west: number, east: number): [number, number][] => [[51.1, west], [51.1, east], [50.9, east], [50.9, west]];

        it('joins two Class C sectors of the same name on either side of 180 degrees, 3.8 NM apart', () => {
            const a = boundary('ADAK', {maxFt: 4000}, box(179.7, 179.95), BoundaryType.ClassC);
            const b = boundary('ADAK', {maxFt: 5000}, box(-179.95, -179.7), BoundaryType.ClassC);

            expect(groupAirspaceAreas([a, b]).map(shape)).toEqual([{name: 'ADAK', type: BoundaryType.ClassC, sectors: [a, b]}]);
        });

        // The first sector's box runs from 179.9 E across the date line to 179.9 W, stored from -179.9 to 179.9; the
        // second starts 1.9 NM east of it
        it('joins a sector whose box crosses the date line with the sector east of it', () => {
            const a = boundary('ADAK', {maxFt: 4000}, box(179.9, -179.9), BoundaryType.ClassC);
            const b = boundary('ADAK', {maxFt: 5000}, box(-179.85, -179.6), BoundaryType.ClassC);
            expect(a.facility.bottomRight.long - a.facility.topLeft.long).toBeGreaterThan(180); // Precondition

            expect(groupAirspaceAreas([a, b]).map(shape)).toEqual([{name: 'ADAK', type: BoundaryType.ClassC, sectors: [a, b]}]);
        });

        // The control: the same crossing sector and one 34 NM east of it stay two areas
        it('keeps a sector 34 NM east of a box across the date line apart', () => {
            const a = boundary('ADAK', {maxFt: 4000}, box(179.9, -179.9), BoundaryType.ClassC);
            const b = boundary('ADAK', {maxFt: 5000}, box(-179.0, -178.8), BoundaryType.ClassC);

            expect(groupAirspaceAreas([a, b])).toHaveLength(2);
        });
    });

    it('keeps two restricted areas of the same name apart (#523)', () => {
        const a = boundary('R-4711', {}, west);
        const b = boundary('R-4711', {}, east);

        expect(groupAirspaceAreas([a, b]).map(shape)).toEqual([
            {name: 'R-4711', type: BoundaryType.Restricted, sectors: [a]},
            {name: 'R-4711', type: BoundaryType.Restricted, sectors: [b]},
        ]);
    });

    it('keeps a Class B and a Class C of the same name apart', () => {
        const b = boundary('SEATTLE', {}, west, BoundaryType.ClassB);
        const c = boundary('SEATTLE', {}, east, BoundaryType.ClassC);

        expect(groupAirspaceAreas([b, c]).map(shape)).toEqual([
            {name: 'SEATTLE', type: BoundaryType.ClassB, sectors: [b]},
            {name: 'SEATTLE', type: BoundaryType.ClassC, sectors: [c]},
        ]);
    });

    it('keys a single copy group by its airspaceAreaKey (#410)', () => {
        const long = boundary('R-4711 ALPHA');
        const short = boundary('R-4711');

        const areas = groupAirspaceAreas([long, short]);

        expect(areas.map(a => ({key: a.key, name: a.name, sectors: a.sectors}))).toEqual([{key: airspaceAreaKey(long.facility), name: 'R-4711', sectors: [long]}]);
    });
});

// #548: in the MSFS 2024 navdata (sim check 2026-11-28) the copies of one airspace differ slightly: other vector counts,
// bounding boxes about 0.001 degrees apart and limits a foot apart. Two boundaries are copies when they have the same type,
// limits within 50 ft (floor and ceiling apart, altitude types ignored) and boxes within 0.01 degrees on each edge. The
// project's own rule, no manual page.
describe('copies that differ slightly (#548)', () => {
    const shape = (a: { name: string, type: BoundaryType, sectors: LodBoundary[] }) => ({name: a.name, type: a.type, sectors: a.sectors});
    const lod = (facilities: BoundaryFacility[]) => facilities.map(f => new LodBoundary(f));

    it('makes one area SEATTLE of two Class B sectors held three times each (#548)', () => {
        const s = lod(seattleClassB());

        expect(groupAirspaceAreas(s).map(shape)).toEqual([{name: 'SEATTLE', type: BoundaryType.ClassB, sectors: [s[1], s[4]]}]);
    });

    it('keeps Spokane and Fairchild AFB, adjacent Class C areas, apart (#548)', () => {
        const s = lod(spokaneFairchildClassC());

        expect(groupAirspaceAreas(s).map(shape)).toEqual([
            {name: 'SPOKANE', type: BoundaryType.ClassC, sectors: [s[0]]},
            {name: 'FAIRCHILD AFB', type: BoundaryType.ClassC, sectors: [s[4]]},
        ]);
    });

    it('makes one area of a restricted area held twice with other vector counts (#548)', () => {
        const r = lod(r6714e());

        expect(groupAirspaceAreas(r).map(shape)).toEqual([{name: 'R-6714E', type: BoundaryType.Restricted, sectors: [r[0]]}]);
    });

    it('makes one area of a MOA whose copies have ceilings of 3999 and 4000 ft and another floor type (#548)', () => {
        const m = lod(boardmanLowMoa());

        expect(groupAirspaceAreas(m).map(shape)).toEqual([{name: 'BOARDMAN LOW MOA', type: BoundaryType.MOA, sectors: [m[1]]}]);
    });

    const box = {top: 46.75, left: -120.30, bottom: 46.55, right: -120.05};
    // Outward and inward: the difference counts in either direction
    it.each([
        ['top', 'outward', {...box, top: box.top + 0.02}],
        ['left', 'outward', {...box, left: box.left - 0.02}],
        ['bottom', 'outward', {...box, bottom: box.bottom - 0.02}],
        ['right', 'outward', {...box, right: box.right + 0.02}],
        ['top', 'inward', {...box, top: box.top - 0.02}],
        ['left', 'inward', {...box, left: box.left + 0.02}],
        ['bottom', 'inward', {...box, bottom: box.bottom + 0.02}],
        ['right', 'inward', {...box, right: box.right - 0.02}],
    ])('keeps two boundaries apart whose %s edges are 0.02 degrees apart, %s (#548)', (_edge, _direction, other) => {
        const a = new LodBoundary(boxCopy('R-ONE', BoundaryType.Restricted, box, 8));
        const b = new LodBoundary(boxCopy('R-ONE COPY', BoundaryType.Restricted, other, 12));

        expect(groupAirspaceAreas([a, b]).map(shape)).toEqual([
            {name: 'R-ONE', type: BoundaryType.Restricted, sectors: [a]},
            {name: 'R-ONE COPY', type: BoundaryType.Restricted, sectors: [b]},
        ]);
    });

    // Top edges 0.015 degrees apart fall into neighboring buckets of 0.01 degrees, so the two are compared, and the top
    // edges keep them apart, whichever comes first
    it.each([
        ['higher', false, 0.015],
        ['lower', false, -0.015],
        ['higher', true, 0.015],
        ['lower', true, -0.015],
    ])('keeps two boundaries apart whose top edges are 0.015 degrees apart, the second %s (reversed: %s) (#548)', (_what, reversed, shift) => {
        const a = new LodBoundary(boxCopy('R-ONE', BoundaryType.Restricted, box, 8));
        const b = new LodBoundary(boxCopy('R-ONE COPY', BoundaryType.Restricted, {...box, top: box.top + shift}, 12));

        expect(groupAirspaceAreas(reversed ? [b, a] : [a, b])).toHaveLength(2);
    });

    // The top edges, 46.745 and 46.754, lie on both sides of 46.75: the copies are found across a multiple of 0.01 degrees,
    // whichever comes first
    it.each([false, true])('joins two boundaries whose edges are all 0.009 degrees apart (reversed: %s) (#548)', (reversed) => {
        const low = {...box, top: 46.745};
        const a = new LodBoundary(boxCopy('R-ONE', BoundaryType.Restricted, low, 8));
        const b = new LodBoundary(boxCopy('R-ONE COPY', BoundaryType.Restricted,
            {top: low.top + 0.009, left: low.left - 0.009, bottom: low.bottom + 0.009, right: low.right - 0.009}, 12));

        expect(groupAirspaceAreas(reversed ? [b, a] : [a, b]).map(shape)).toEqual([{name: 'R-ONE', type: BoundaryType.Restricted, sectors: [b]}]);
    });

    // The copy with the shortest name is a coarse diamond inside the box; the detailed copy fills the box. A point near
    // the north-east corner is inside the detailed outline only, so the area holds it, under the shortest name
    it('uses the copy with the most vectors as the geometry of a sector, and the shortest name as the name (#548)', () => {
        const midLat = (box.top + box.bottom) / 2;
        const midLon = (box.left + box.right) / 2;
        const coarse = new LodBoundary(airspace('R-ONE', BoundaryType.Restricted,
            [[box.top, midLon], [midLat, box.right], [box.bottom, midLon], [midLat, box.left]]));
        const detailed = new LodBoundary(boxCopy('R-ONE DETAILED', BoundaryType.Restricted, box, 12));

        for (const input of [[coarse, detailed], [detailed, coarse]]) {
            const areas = groupAirspaceAreas(input);
            expect(areas.map(shape)).toEqual([{name: 'R-ONE', type: BoundaryType.Restricted, sectors: [detailed]}]);
            expect(isInsideArea(areas[0], box.top - 0.01, box.right - 0.01)).toBe(true);
        }
    });

    it.each([
        ['floors 100 ft apart', 2, {minFt: 1100, maxFt: 5000}],
        ['ceilings 100 ft apart', 2, {minFt: 1000, maxFt: 5100}],
        ['floors and ceilings 49 ft apart', 1, {minFt: 1049, maxFt: 4951}],
    ])('makes two boundaries with %s into %i area(s) (#548)', (_what, count, limits) => {
        const a = new LodBoundary(boxCopy('R-ONE', BoundaryType.Restricted, box, 8, {minFt: 1000, maxFt: 5000}));
        const b = new LodBoundary(boxCopy('R-ONE COPY', BoundaryType.Restricted, box, 12, limits));

        expect(groupAirspaceAreas([a, b])).toHaveLength(count);
    });

    it('keeps a restricted area and a danger area with the same box and limits apart (#548)', () => {
        const a = new LodBoundary(boxCopy('R-ONE', BoundaryType.Restricted, box, 8));
        const b = new LodBoundary(boxCopy('R-ONE', BoundaryType.Danger, box, 8));

        expect(groupAirspaceAreas([a, b])).toHaveLength(2);
    });

    // The alert remembers its messages by the key: the copies coming in another order, or a sector of the Class B leaving
    // the search, must not re-key the area. The ANM names differ per sector, so the key takes the shortest name
    it('keys the Seattle Class B the same with one or both sectors and in any order (#548)', () => {
        const s = lod(seattleClassB());
        const key = groupAirspaceAreas(s)[0].key;

        expect(groupAirspaceAreas(s.slice(0, 3))[0].key).toBe(key);
        expect(groupAirspaceAreas(s.slice(3))[0].key).toBe(key);
        expect(groupAirspaceAreas([...s].reverse())[0].key).toBe(key);
    });

    it('keys a restricted area held twice the same whichever copy comes first (#548)', () => {
        const r = lod(r6714e());

        expect(groupAirspaceAreas([r[1], r[0]])[0].key).toBe(groupAirspaceAreas(r)[0].key);
    });
});

describe('AirspaceAreas with copies that differ slightly (#548)', () => {
    it('returns one boundary for a restricted area held twice with other vector counts, under the shortest name (#548)', () => {
        const [yakima, plain] = r6714e().map(f => new LodBoundary(f));
        const areas = new AirspaceAreas();
        areas.add(yakima);
        areas.add(plain);

        expect(areas.areas()).toEqual([plain]);

        areas.remove(plain.facility.id);
        expect(areas.areas()).toEqual([yakima]);
    });

    it('returns one boundary per sector of the Seattle Class B (#548)', () => {
        const s = seattleClassB().map(f => new LodBoundary(f));
        const areas = new AirspaceAreas();
        s.forEach(b => areas.add(b));

        expect(areas.areas()).toEqual([s[2], s[5]]);
    });
});

describe('a name key from the caller (session 7b of the KLN 89)', () => {
    const tmaKey = (f: BoundaryFacility) => f.name.startsWith('LONDON TMA') ? 'TMA|LONDON' : null;
    const west: [number, number][] = [[47.1, 7.9], [47.1, 8.1], [46.9, 8.1], [46.9, 7.9]];
    const adjacent: [number, number][] = [[47.1, 8.1], [47.1, 8.3], [46.9, 8.3], [46.9, 8.1]];
    const far: [number, number][] = [[47.1, 8.9], [47.1, 9.1], [46.9, 9.1], [46.9, 8.9]];

    it('joins two sectors of different classes whose keys are equal within 10 NM', () => {
        const sectors = [
            new LodBoundary(airspace('LONDON TMA 1', BoundaryType.ClassA, west)),
            new LodBoundary(airspace('LONDON TMA 2', BoundaryType.ClassD, adjacent)),
        ];

        const areas = groupAirspaceAreas(sectors, undefined, tmaKey);

        expect(areas.length).toBe(1);
        expect(areas[0].key).toBe('TMA|LONDON');
        expect(areas[0].sectors.length).toBe(2);
    });

    it('keeps them apart beyond 10 NM', () => {
        const sectors = [
            new LodBoundary(airspace('LONDON TMA 1', BoundaryType.ClassA, west)),
            new LodBoundary(airspace('LONDON TMA 2', BoundaryType.ClassD, far)),
        ];

        expect(groupAirspaceAreas(sectors, undefined, tmaKey).length).toBe(2);
    });

    it('the default key keeps today\'s keys', () => {
        const sectors = [
            new LodBoundary(airspace('KANSAS CITY AREA A', BoundaryType.ClassB, west)),
            new LodBoundary(airspace('KANSAS CITY', BoundaryType.ClassB, west)),
        ];

        const areas = groupAirspaceAreas(sectors);

        expect(areas.length).toBe(1);
        expect(areas[0].key).toBe(`${BoundaryType.ClassB}|KANSAS CITY`);
    });

    it('takes the key through AirspaceAreas.groupedAreas', () => {
        const held = new AirspaceAreas();
        held.add(new LodBoundary(airspace('LONDON TMA 1', BoundaryType.ClassA, west)));
        held.add(new LodBoundary(airspace('LONDON TMA 2', BoundaryType.ClassD, adjacent)));

        expect(held.groupedAreas(tmaKey).map(a => a.key)).toEqual(['TMA|LONDON']);
        expect(held.groupedAreas().length).toBe(2);
    });
});

describe('groupAreasWithBoundaries (#699)', () => {
    it('gives every area with all its boundaries, every copy included, in the order of the input', () => {
        const west: [number, number][] = [[47.1, 7.9], [47.1, 8.0], [46.9, 8.0], [46.9, 7.9]];
        const east: [number, number][] = [[47.1, 8.0], [47.1, 8.1], [46.9, 8.1], [46.9, 8.0]];
        const first = boundary('ALPHA', {}, west, BoundaryType.ClassB);
        const restricted = boundary('R-4711');
        const second = boundary('ALPHA', {}, east, BoundaryType.ClassB);
        const secondCopy = boundary('ALPHA', {}, east, BoundaryType.ClassB);
        const input = [first, restricted, second, secondCopy];

        const groups = groupAreasWithBoundaries(input, DEFAULT_SECTOR_KEY);

        expect(groups.map(g => g.boundaries)).toEqual([[first, second, secondCopy], [restricted]]);
        expect(groups.map(g => g.area)).toEqual(groupAirspaceAreas(input));
        expect(groups[0].area.sectors).toEqual([first, second]);
    });

    it('joins by the sector key it is given', () => {
        const west: [number, number][] = [[47.1, 7.9], [47.1, 8.0], [46.9, 8.0], [46.9, 7.9]];
        const east: [number, number][] = [[47.1, 8.0], [47.1, 8.1], [46.9, 8.1], [46.9, 8.0]];
        const input = [boundary('ALPHA 1', {}, west), boundary('ALPHA 2', {}, east)];

        expect(groupAreasWithBoundaries(input, () => 'ALPHA').map(g => g.boundaries)).toEqual([input]);
        expect(groupAreasWithBoundaries(input, () => null).map(g => g.boundaries)).toEqual([[input[0]], [input[1]]]);
    });
});

describe('nearestEdgePointOfArea (session 7b of the KLN 89)', () => {
    it('nearestEdgePointOfArea takes the nearest sector', () => {
        const near = boundary('SECTOR A', {}, [[47.1, 8.1], [47.1, 8.2], [46.9, 8.2], [46.9, 8.1]]);
        const far = boundary('SECTOR B', {}, [[47.1, 7.5], [47.1, 7.6], [46.9, 7.6], [46.9, 7.5]]);
        const area = {key: null, name: 'AREA', type: BoundaryType.Restricted, sectors: [far, near]} as unknown as Parameters<typeof nearestEdgePointOfArea>[0];
        const out = new GeoPoint(0, 0);
        const distance = nearestEdgePointOfArea(area, 47.0, 8.0, out);

        expect(out.lat).toBeCloseTo(47.0, 6);
        expect(out.lon).toBeCloseTo(8.1, 6);
        expect(distance).toBeCloseTo(0.1 * 60 * Math.cos(47 * Math.PI / 180), 1);
    });
});
