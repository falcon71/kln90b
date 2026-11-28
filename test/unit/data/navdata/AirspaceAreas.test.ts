import {describe, expect, it} from 'vitest';
import {BoundaryAltitudeType, BoundaryFacility, BoundaryType, BoundaryVectorType, LodBoundary} from '@microsoft/msfs-sdk';
import {airspace, AirspaceOptions, circularAirspace} from '../../../harness/navdata/airspaces';
import {AirspaceAreas, airspaceAreaKey, groupAirspaceAreas} from '../../../../kln90b/data/navdata/AirspaceAreas';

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
        expect(grouped.map(a => ({key: a.key, name: a.name, sectors: a.sectors}))).toEqual([{key: airspaceAreaKey(long.facility), name: 'R-4711', sectors: [short]}]);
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

        expect(groupAirspaceAreas([a, aCopy, b]).map(shape)).toEqual([{name: 'SEA', type: BoundaryType.ClassB, sectors: [aCopy, b]}]);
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

        expect(areas.map(a => ({key: a.key, name: a.name, sectors: a.sectors}))).toEqual([{key: airspaceAreaKey(long.facility), name: 'R-4711', sectors: [short]}]);
    });
});
