import {describe, expect, it, vi} from 'vitest';
import {moveArcEntry} from '@klncore/data/flightplan/ArcEntryMove';
import {LatLon, pointFrom} from '@klncore/testing/flight/geo';
import {intersection} from '@klncore/testing/navdata/builders';
import {bootUnit, HeadlessUnit, moveAircraft, settle} from '../../../harness/boot';
import {arcWorld} from '../../../harness/fixtures';
import {APR_ARM_SWITCH, panelXml} from '../../../harness/panelXml';
import {fplIdents} from '../../../harness/readers';
import {recordMap} from '../../../harness/render/mapRecorder';
import {showSuperNav5} from '../../../harness/render/superNav5';
import {savedFlightplan} from '../../../harness/storage';

const PAGES: [string, (unit: HeadlessUnit) => Promise<void>][] = [
    ['NAV 5', unit => unit.panel.selectPage('L', 'NAV 5')],
    ['Super NAV 5', unit => showSuperNav5(unit)],
];
const STARTS: [string, number][] = [['on the circle', 10], ['0.2 NM off the circle', 10.2]];

// #603, the KLN 89 trainer, 2026-12-15 (docs/kln89-trainer-record.md): loaded outside the arc's radials the published start fix
// is the entry, so the whole arc is solid; after MOVE ? (6-17) the part in front of the entry is dashed. A published fix can
// lie slightly off the arc's circle, where the arc is drawn from the point next to it
describe.each(PAGES)('the DME arc on %s', (_page, show) => {
    describe.each(STARTS)('with the start fix %s (#603)', (_start, startNm) => {
        /**
         * The arcs the page draws of arcWorld()'s approach, loaded on the 280 radial, just outside the arc's radials, with the arc active. ON is the arc's
         * beginning on the circle. `move` moves the entry to ENTRY, on the aircraft's track; `directTo` makes a Direct To to
         * the entry, so that the arc lies ahead of it; `past` sequences past the arc, so that it lies behind the aircraft
         */
        async function arcsDrawn(o: { move?: boolean, directTo?: boolean, past?: boolean } = {}): Promise<string[]> {
            const w = arcWorld({startNm});
            const names: Record<string, LatLon> = {ON: w.at(270, 10), ARCEN: w.arcen};
            const map = recordMap(names);
            const unit = await bootUnit({
                facilities: w.facilities, position: w.at(280, 10), panelXml: panelXml(APR_ARM_SWITCH), storage: savedFlightplan(0, [w.kprc]),
            });
            await settle(unit);
            await unit.panel.loadProcedure('APT 8');
            expect(fplIdents(unit)).toEqual(['ARCBG', 'ARCEN', 'FAFAA', 'MAPAA', 'KPRC']); // Precondition
            const fpl0 = unit.props.memory.fplPage.flightplans[0];
            const active = unit.props.memory.navPage.activeWaypoint;
            const gps = unit.props.sensors.in.gps;
            expect(active.getActiveFplIdx()).toBe(1); // Precondition: the arc
            if (o.move) {
                await moveAircraft(unit, w.at(200, 15), {groundspeedKt: 0});
                await moveAircraft(unit, pointFrom(w.at(200, 15), 10, 0.05), {groundspeedKt: 120});
                expect(moveArcEntry(fpl0, 0, active, gps)).toBe('moved'); // Precondition
                names.ENTRY = fpl0.getLegs()[0].wpt;
            }
            if (o.directTo) {
                active.directToFlightplanIndex(intersection('DCT', gps.coords.lat, gps.coords.lon), 0);
                await vi.advanceTimersByTimeAsync(1000);
                expect(active.isDctNavigation()).toBe(true); // Precondition
            }
            if (o.past) {
                active.sequenceToNextWaypoint();
            }
            await show(unit);
            if (o.past) {
                expect(active.getActiveFplIdx()).toBe(2); // Precondition
            }
            await vi.advanceTimersByTimeAsync(1000);
            expect(unit.errors).toEqual([]);
            return map.drawn.filter(d => /^(arc|arcarrow|dashed) /.test(d));
        }

        it('draws the whole arc solid while the start fix is the entry', async () => {
            expect(await arcsDrawn()).toEqual(['arcarrow ON ARCEN']);
        });

        it('draws the whole arc solid behind a Direct To to the start fix', async () => {
            expect(await arcsDrawn({directTo: true})).toEqual(['arc ON ARCEN']);
        });

        it('draws the whole arc solid, without its arrow, once it is flown', async () => {
            expect(await arcsDrawn({past: true})).toEqual(['arc ON ARCEN']);
        });

        it('draws the arc dashed from its beginning to a moved entry, and solid from there', async () => {
            expect(await arcsDrawn({move: true})).toEqual(['dashed ON ENTRY', 'arcarrow ENTRY ARCEN']);
        });

        it('draws the dashed part behind a Direct To to a moved entry too', async () => {
            expect(await arcsDrawn({move: true, directTo: true})).toEqual(['dashed ON ENTRY', 'arc ENTRY ARCEN']);
        });
    });
});

// #603: the start fix of an arc can lie off its published beginning radial, by rounding and the VOR's variation. The aircraft
// loads the approach 0.2 degrees off the published 270 radial. The dashed part runs in the arc's direction, left round ABC, so
// with the start fix after the aircraft it would be the whole circle but 0.2 degrees, far longer than the arc itself
describe.each(PAGES)('the DME arc on %s, loaded between its start fix and its published beginning (#603)', (_page, show) => {
    it.each<[number, number, string[], string[]]>([
        [269.6, 269.8, ['ARCBG', 'ARCEN'], ['arcarrow ON ARCEN']],
        [270.4, 270.2, ['D270J', 'ARCEN'], ['dashed ON ENTRY', 'arcarrow ENTRY ARCEN']],
    ])('the start fix on the radial %d, the aircraft on %d: no dashed part longer than the arc', async (startRadial, radial, idents, drawn) => {
        const w = arcWorld({startRadial});
        const map = recordMap({ON: w.at(startRadial, 10), ENTRY: w.at(radial, 10), ARCEN: w.arcen});
        const unit = await bootUnit({
            facilities: w.facilities, position: w.at(radial, 11), panelXml: panelXml(APR_ARM_SWITCH), storage: savedFlightplan(0, [w.kprc]),
        });
        await settle(unit);
        await unit.panel.loadProcedure('APT 8');
        expect(fplIdents(unit).slice(0, 2)).toEqual(idents);
        expect(unit.props.memory.navPage.activeWaypoint.getActiveFplIdx()).toBe(1); // Precondition: the arc
        await show(unit);
        await vi.advanceTimersByTimeAsync(1000);
        expect(unit.errors).toEqual([]);
        expect(map.drawn.filter(d => /^(arc|arcarrow|dashed) /.test(d))).toEqual(drawn);
    });
});
