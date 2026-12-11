// @vitest-environment happy-dom
import {describe, expect, it} from 'vitest';
import {Procedure} from '@microsoft/msfs-sdk';
import {KLNLegType} from '@klncore/data/flightplan/Flightplan';
import {SidStar} from '@klncore/data/navdata/SidStar';
import {identsOf} from '@klncore/testing/navdata/idents';
import {testDatabase} from '../../harness/navdata';
import {poweredUnit} from '../../harness/pages';
import {sidStarLegs, sidStarWorld} from '../../harness/sidStars';

// The SID and STAR world of session 20 and its conversion by the unit's SidStar

async function worldUnit() {
    const world = sidStarWorld();
    const {props} = await poweredUnit({facilities: [...testDatabase(), ...world.facilities]});
    return {world, props};
}

describe('the SID and STAR world', () => {

    it('converts TRUDO1 to the trainer\'s routes of KMKE', async () => {
        const {world, props} = await worldUnit();
        expect(identsOf(await sidStarLegs(props, world.kmke, 'TRUDO1', KLNLegType.STAR, '01L', null)))
            .toEqual(['TRUDO', 'VEENA', 'MATRU', 'BUKKI', 'CAPPY']);
        expect(identsOf(await sidStarLegs(props, world.kmke, 'TRUDO1', KLNLegType.STAR, '07R', null)))
            .toEqual(['TRUDO', 'VEENA', 'BONOT', 'TEELS']);
    });

    it('offers the parallel runways of the KMKE SID as RW01B and RW19B', async () => {
        const {world, props} = await worldUnit();
        const mke5 = world.kmke.departures.find(p => p.name === 'MKE5')!;
        expect(props.sidstar.getRunwayChoices(mke5, KLNLegType.SID, null).map(c => c.name)).toEqual(['RW01B', 'RW19B']);
    });

    it('offers the runways 05 and 23 of the KUGN SID apart and one runway of the flown SID', async () => {
        const {world, props} = await worldUnit();
        const kenos = world.kugn.departures.find(p => p.name === 'KENOS3')!;
        expect(props.sidstar.getRunwayChoices(kenos, KLNLegType.SID, null).map(c => c.name)).toEqual(['RW05', 'RW23']);
        const ugn7 = world.kugn.departures.find(p => p.name === 'UGN7')!;
        expect(props.sidstar.getRunwayChoices(ugn7, KLNLegType.SID, null).map(c => c.name)).toEqual(['RW05']);
        expect(ugn7.enRouteTransitions.map(t => t.name)).toEqual(['DUBOK']);
    });

    it('flies a fly-over fix in the KUGN SID and ends it toward TRUDO', async () => {
        const {world, props} = await worldUnit();
        const legs = await sidStarLegs(props, world.kugn, 'UGN7', KLNLegType.SID, '05', 'DUBOK');
        expect(identsOf(legs)).toEqual(['RW05', 'VOLON', 'KENOS', 'DUBOK']);
        expect(legs.map(l => l.flyOver === true)).toEqual([false, true, false, false]);
    });

    it('keeps a DME arc in the KMKE STAR with transitions', async () => {
        const {world, props} = await worldUnit();
        const legs = await sidStarLegs(props, world.kmke, 'RYDER4', KLNLegType.STAR, null, 'RBELL');
        expect(legs.some(l => l.arcData !== undefined)).toBe(true);
        expect(identsOf(legs).slice(-1)).toEqual(['RYDER']);
    });

    it('converts a procedure of headings to no legs, which the unit does not recognize', async () => {
        const {world, props} = await worldUnit();
        expect(await sidStarLegs(props, world.krac, 'RAC7', KLNLegType.SID, '04', null)).toEqual([]);
        expect(await sidStarLegs(props, world.krac, 'RAC2', KLNLegType.STAR, null, null)).toEqual([]);
        for (const proc of [...world.krac.departures, ...world.krac.arrivals]) {
            expect(SidStar.isProcedureRecognized(proc)).toBe(false);
        }
    });

    it('recognizes every other procedure of the world and keeps the approaches', () => {
        const world = sidStarWorld();
        const procedures: Procedure[] = [
            ...world.kmke.departures, ...world.kmke.arrivals, ...world.kugn.departures, ...world.kugn.arrivals,
        ];
        expect(procedures.map(p => p.name)).toEqual(['MKE5', 'TRUDO1', 'RYDER4', 'KENOS3', 'UGN7', 'UGN2']);
        for (const proc of procedures) {
            expect(SidStar.isProcedureRecognized(proc), proc.name).toBe(true);
        }
        expect(world.kmke.approaches.map(a => a.name)).toEqual(['NDB 01L', 'NDB 07R']);
        expect(world.kugn.approaches.map(a => a.name)).toEqual(['NDB 23', 'RNAV 05']);
        expect(world.krac.approaches.map(a => a.name)).toEqual(['RNAV 04']);
        expect(world.knoa.departures).toEqual([]);
        expect(world.knoa.arrivals).toEqual([]);
    });

    it('is fresh on every call and lists its replaced airports once', () => {
        const a = sidStarWorld();
        const b = sidStarWorld();
        expect(a.kmke).not.toBe(b.kmke);
        expect(a.facilities.filter(f => f.icaoStruct.ident === 'KMKE' && f.icaoStruct.type === 'A')).toEqual([a.kmke]);
        expect(a.facilities.filter(f => f.icaoStruct.ident === 'KUGN')).toEqual([a.kugn]);
    });
});
