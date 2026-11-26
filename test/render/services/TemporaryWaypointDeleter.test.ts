import {Facility, FacilityType, FixTypeFlags, ICAO, LegTurnDirection} from '@microsoft/msfs-sdk';
import {describe, expect, it, vi} from 'vitest';
import {bootUnit, HeadlessUnit, settle} from '../../harness/boot';
import {efbRoute} from '../../harness/platform';
import {airport, intersection, vor} from '../../harness/navdata/builders';
import {approach, Leg, withProcedures} from '../../harness/navdata/procedures';
import {APR_ARM_SWITCH, NO_GPS_SIMVARS, panelXml} from '../../harness/panelXml';
import {savedFlightplan, savedUserWaypoints} from '../../harness/storage';
import {activeIdent, fplIdents, userWaypoints} from '../../harness/readers';
import {Screen} from '../../harness/render/screen';
import {pointFrom} from '../../harness/flight/geo';

const kaaa = airport('KAAA', 47.0, 8.0);
const kbbb = airport('KBBB', 47.4, 8.0);

/** The user waypoints (type USR) in the facility repository, as "ident region", sorted */
const userWaypointNames = (unit: HeadlessUnit): string[] =>
    userWaypoints(unit, FacilityType.USR).map(f => `${f.icaoStruct.ident} ${f.icaoStruct.region}`).sort();

/**
 * A temporary user waypoint (region XY) as an earlier session saved it, in the V2 format (docs/architecture.md, Core 7):
 * type U, region XY, 8 blanks, the ident padded to 8, then +DDMM.mm and +DDDMM.mm. Laid out by hand, like
 * savedUserWaypoints, which writes region XX only.
 */
const savedTemporary = (ident: string, latMin: string, lonMin: string) => `UXY        ${ident.padEnd(8, ' ')}+47${latMin}+008${lonMin}`;
/** The ICAO of that waypoint, for savedFlightplan, which reads only the ICAO */
const temporaryIcao = (ident: string) => ({icaoStruct: ICAO.value('U', 'XY', '', ident)}) as unknown as Facility;

// The unit treats every temporary waypoint (region XY: reference, center, EFB lat/lon and DME arc entry waypoints) alike.
// The spec tests cite their pages; the tests labeled characterization pin what the code does beyond the manual.
describe('TemporaryWaypointDeleter', () => {
    // 5-22 and 5-26: reference and center waypoints that no flight plan holds any more are deleted from the user waypoint
    // list when the unit is turned off. The waypoint stays as long as the unit is on, and is gone once it is turned off
    it('deletes a temporary waypoint that no flight plan holds when the unit is turned off', async () => {
        const unit = await bootUnit({facilities: [kaaa, kbbb], efb: true});
        await settle(unit);
        unit.efb!.sync(efbRoute({departure: kaaa, destination: kbbb, enroute: [{lat: 47.1, lon: 8.1}]}));
        await vi.advanceTimersByTimeAsync(2000);
        expect(userWaypointNames(unit)).toEqual(['CUST XY']); // Precondition: the lat/lon leg is a temporary waypoint
        unit.efb!.sync(efbRoute({departure: kaaa, destination: kbbb})); // FPL 0 no longer holds CUST
        await vi.advanceTimersByTimeAsync(2000);
        expect(fplIdents(unit)).toEqual(['KAAA', 'KBBB']);
        expect(userWaypointNames(unit)).toEqual(['CUST XY']); // Not before the unit is turned off

        await unit.panel.powerOff();

        expect(userWaypointNames(unit)).toEqual([]);
    });

    // 5-22 and 5-26: a reference waypoint that is part of a flight plan stays, and OTH 3 lists it with the number of that
    // plan (5-20). FPL 0 is plan number 0, which a truthiness check of the plan number would count as "not held"
    it('keeps a temporary waypoint that FPL 0 holds, over a power cycle', async () => {
        const unit = await bootUnit({facilities: [kaaa, kbbb], efb: true});
        await settle(unit);
        unit.efb!.sync(efbRoute({departure: kaaa, destination: kbbb, enroute: [{lat: 47.1, lon: 8.1}]}));
        await vi.advanceTimersByTimeAsync(2000);
        expect(fplIdents(unit)).toEqual(['KAAA', 'CUST', 'KBBB']); // Precondition

        await unit.panel.powerCycle();
        await unit.panel.approveSelfTest();

        expect(userWaypointNames(unit)).toEqual(['CUST XY']);
        await unit.panel.selectPage('L', 'OTH 3');
        expect(Screen.read().rows('L').slice(0, 2)).toEqual([' USER WPTS ', 'CUST  S   0']);
    });

    // 5-22 and 5-26: the same for a numbered plan, which OTH 3 lists by its number (5-20). Plan 3, so that a check of FPL 0
    // alone cannot keep it
    it('keeps a temporary waypoint that a numbered flight plan holds, over a power cycle', async () => {
        const unit = await bootUnit({
            facilities: [kaaa],
            storage: {userDataFormat: 2, wpt0: savedTemporary('TMPB', '07.00', '07.00'), ...savedFlightplan(3, [kaaa, temporaryIcao('TMPB')])},
        });
        await settle(unit);
        expect(fplIdents(unit, 3)).toEqual(['KAAA', 'TMPB']); // Precondition

        await unit.panel.powerCycle();
        await unit.panel.approveSelfTest();

        expect(userWaypointNames(unit)).toEqual(['TMPB XY']);
        await unit.panel.selectPage('L', 'OTH 3');
        expect(Screen.read().rows('L').slice(0, 2)).toEqual([' USER WPTS ', 'TMPB  S   3']);
    });

    // 5-20: a user waypoint (region XX) is deleted only by the pilot, on OTH 3; the purge of 5-22 is for reference and
    // center waypoints
    it('keeps a user waypoint that no flight plan holds, over a power cycle', async () => {
        const unit = await bootUnit({facilities: [kaaa], storage: savedUserWaypoints([{kind: 'sup', ident: 'FARM', lat: 47.2, lon: 8.1}])});
        await settle(unit);
        expect(userWaypointNames(unit)).toEqual(['FARM XX']); // Precondition: restored

        await unit.panel.powerCycle();

        expect(userWaypointNames(unit)).toEqual(['FARM XX']);
    });

    /**
     * D-> CUST, a temporary waypoint of an EFB route, then CUST deleted from FPL 0: CUST stays the target, no plan holds it
     * (a deleted Direct To target stays a Direct To, #67). A re-sync without CUST would drop the Direct To, as USE? does
     * (#503)
     */
    async function directToCustNoPlanHolds() {
        const unit = await bootUnit({facilities: [kaaa, kbbb], efb: true});
        await settle(unit);
        unit.efb!.sync(efbRoute({departure: kaaa, destination: kbbb, enroute: [{lat: 47.1, lon: 8.1}]}));
        await vi.advanceTimersByTimeAsync(2000);
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L');
        await unit.panel.outer('L', 1); // CUST
        await unit.panel.dct();
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(2000);
        await unit.panel.cursor('L'); // 4-11 figure 4-42: the approval turns the cursor off
        await unit.panel.cursorTo('L', 'CUST');
        await unit.panel.clr();
        await unit.panel.ent(); // DEL CUST ?: FPL 0 no longer holds CUST
        await unit.panel.cursor('L');
        await vi.advanceTimersByTimeAsync(2000);
        expect(activeIdent(unit)).toBe('CUST'); // Precondition: CUST is still the direct-to target
        expect(fplIdents(unit)).toEqual(['KAAA', 'KBBB']);
        expect(userWaypointNames(unit)).toEqual(['CUST XY']);
        return unit;
    }

    // A short power-off keeps the Direct To (#422), so the purge spares the active waypoint, at the power-off and at the
    // power-on, as OTH 3 refuses to delete it (ACTIVE WPT, C-1)
    it('keeps a temporary waypoint that is the active Direct To target over a power cycle of 5 minutes or less, also when no plan holds it (C-1, #193)', async () => {
        const unit = await directToCustNoPlanHolds();

        await unit.panel.powerCycle();
        await unit.panel.approveSelfTest();
        await vi.advanceTimersByTimeAsync(2000);

        expect(userWaypointNames(unit)).toEqual(['CUST XY']);
        expect(activeIdent(unit)).toBe('CUST');
    });

    // A long power-off drops the Direct To in VolatileMemory.reset, which runs before the purge (#422), so the former
    // target is purged at that power-on
    it('deletes the former Direct To target at the power-on after more than 5 minutes off, once the Direct To is dropped (5-22, 5-26, #422, #193)', async () => {
        const unit = await directToCustNoPlanHolds();

        await unit.panel.powerCycle({offSeconds: 600});
        await unit.panel.approveSelfTest();
        await vi.advanceTimersByTimeAsync(2000);

        expect(userWaypointNames(unit)).toEqual([]);
        expect(unit.props.memory.navPage.activeWaypoint.isDctNavigation()).toBe(false);
    });

    // The sim can be left with the unit on, which is no power-off, so the unit also purges at power-on: a temporary
    // waypoint saved by the last session that no saved flight plan holds is gone after the boot. TMPB, held by FPL 3, is
    // the control. The power-on run is how the deletion "when turned off" of 5-22 and 5-26 takes effect: a cut of the
    // power runs no logic (#193)
    it('deletes a saved temporary waypoint that no saved flight plan holds at the boot (#193)', async () => {
        const unit = await bootUnit({
            facilities: [kaaa],
            storage: {
                userDataFormat: 2,
                wpt0: savedTemporary('TMPA', '06.00', '06.00'),
                wpt1: savedTemporary('TMPB', '07.00', '07.00'),
                ...savedFlightplan(3, [kaaa, temporaryIcao('TMPB')]),
            },
        });
        await settle(unit);

        expect(userWaypointNames(unit)).toEqual(['TMPB XY']);
    });

    /**
     * An RNAV approach to KPRC with a DME arc: right, 10 NM around ABC from the 180 to the 270 radial. A unit on the 190
     * radial gets the entry waypoint D190J
     */
    function arcWorld() {
        const abc = vor('ABC', 47.3, 8.3);
        const at = (radial: number, nm: number) => pointFrom(abc, radial, nm);
        const arcbg = intersection('ARCBG', at(180, 10).lat, at(180, 10).lon);
        const arcen = intersection('ARCEN', at(270, 10).lat, at(270, 10).lon);
        const mapaa = intersection('MAPAA', at(270, 1).lat, at(270, 1).lon);
        const kprc = withProcedures(airport('KPRC', at(270, 1).lat, at(270, 1).lon), {
            approaches: [approach({
                type: ApproachType.APPROACH_TYPE_RNAV, runway: '27',
                transitions: [{
                    name: 'ARCBG', legs: [
                        Leg.IF(arcbg, FixTypeFlags.IAF),
                        Leg.AF(arcen, abc, {radiusNm: 10, fromRadial: 180, toRadial: 270, turn: LegTurnDirection.Right}),
                    ],
                }],
                final: [Leg.TF(mapaa, FixTypeFlags.MAP)],
            })],
        });
        return {at, kprc, facilities: [kprc, abc, arcbg, arcen, mapaa]};
    }

    // The entry waypoint of a DME arc (SidStar) is a temporary waypoint in the repository while the approach is in FPL 0.
    // A power cycle of more than 5 minutes removes the procedures from FPL 0 (6-5, VolatileMemory.reset) before the purge
    // runs, so the entry is gone after it (#193)
    it('deletes the entry waypoint of a DME arc at a power cycle of more than 5 minutes that removes the approach (#193)', async () => {
        const w = arcWorld();
        const unit = await bootUnit({
            facilities: w.facilities, position: w.at(190, 10), storage: savedFlightplan(0, [w.kprc]),
            panelXml: panelXml(APR_ARM_SWITCH),
        });
        await settle(unit);
        await unit.panel.loadProcedure('APT 8');
        expect(userWaypointNames(unit)).toEqual(['D190J XY']); // Precondition: the entry waypoint exists

        await unit.panel.powerCycle({offSeconds: 6 * 60});
        await unit.panel.approveSelfTest();

        expect(fplIdents(unit)).toEqual(['KPRC']);
        expect(userWaypointNames(unit)).toEqual([]);
    });

    // The plan leg to D190J is active (no Direct To). The power-on removes its approach, so the leg is gone: the purge
    // must not take the entry waypoint of that removed leg for the active waypoint. With the GPS SimVars the flight planner
    // mirror resolves the removed leg before the purge runs; without them only the purge's own lookup does
    it.each([
        {simVars: 'with', options: APR_ARM_SWITCH},
        {simVars: 'without', options: {...APR_ARM_SWITCH, ...NO_GPS_SIMVARS}},
    ])('does not spare the entry waypoint of a DME arc on a plan leg that the power-on removed with its approach, $simVars the GPS SimVars (5-22, #193)', async ({options}) => {
        const w = arcWorld();
        const enr = intersection('ENRAA', w.at(190, 30).lat, w.at(190, 30).lon);
        const unit = await bootUnit({
            facilities: [...w.facilities, enr], position: w.at(190, 20), storage: savedFlightplan(0, [enr, w.kprc]),
            panelXml: panelXml(options),
        });
        await settle(unit);
        await unit.panel.loadProcedure('APT 8');
        expect(userWaypointNames(unit)).toEqual(['D190J XY']); // Precondition: the entry waypoint exists
        expect(activeIdent(unit)).toBe('D190J'); // and the leg to it is active
        expect(unit.props.memory.navPage.activeWaypoint.isDctNavigation()).toBe(false);

        await unit.panel.powerCycle({offSeconds: 6 * 60});
        await unit.panel.approveSelfTest();

        expect(fplIdents(unit)).toEqual(['ENRAA', 'KPRC']);
        expect(userWaypointNames(unit)).toEqual([]);
    });
});
