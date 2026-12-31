import {afterEach, describe, expect, it, vi} from 'vitest';
import {FlightPlan, FlightPlanner, FlightPlannerOptions} from '@microsoft/msfs-sdk';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {pointBefore} from '@klncore/testing/navdata/geometry';
import {bootUnit, HeadlessUnit} from '../harness/boot';
import {poweredUnit} from '../harness/pages';
import {testDatabase} from '../harness/navdata';
import {setFlightplan} from '../harness/flightplan';
import {sidStarWorld} from '../harness/sidStars';

// #578: the prefix of the unit's LVars and the id of its SDK flight planner are keys of panel.xml (LVarPrefix,
// FlightPlannerId), so that an aircraft that takes either KLN unit as an attachment reads both by one set of names. The
// defaults are the names the other tests hold by their literals

/** One calculation tick of 1 s, in display ticks */
const CALCULATION = 4;

const panel = (keys: string) => `<PlaneHTMLConfig><Instrument><Name>KLN89</Name>${keys}</Instrument></PlaneHTMLConfig>`;

/** What a powered unit writes within 5 s of its boot, as the fake sim holds the names: in upper case.
 * Without HEADINGINPUT, whose start value here is 0, which is not written (#706) */
const WRITTEN = [
    'ALERTVOLUME', 'ALTALERT', 'EMERGENCYBATTERYINUSE', 'FCSLOCENG', 'GPS_WP_BEARING', 'HSI_TF_FLAGS', 'MSGLIGHT', 'OBSSOURCE', 'POWER',
    'RIGHTSCAN', 'RS232OUTPUTTRANSMITTED', 'WPTLIGHT', 'WRITEGPSSIMVARS',
];

afterEach(() => {
    vi.restoreAllMocks();
});

/** The names of the LVars the unit wrote so far that start with the prefix, without it, sorted */
function writtenLVars(prefix: string): string[] {
    const names = coreSimEnv().sim.writes.map(write => write.name).filter(name => name.startsWith(prefix));
    return [...new Set(names.map(name => name.slice(prefix.length)))].sort();
}

function identsOf(plan: FlightPlan): string[] {
    return [...plan.legs()].map(l => l.leg.fixIcaoStruct.ident);
}

function planner(unit: HeadlessUnit, id: string): FlightPlanner {
    return FlightPlanner.getPlanner(id, unit.core.bus, {} as FlightPlannerOptions);
}

describe('LVarPrefix (#578)', () => {
    it('writes these LVars under KLN90B_ without the key (precondition of the next test)', async () => {
        const {unit} = await poweredUnit();
        await unit.ticks(5 * CALCULATION);

        expect(writtenLVars('L:KLN90B_')).toEqual(WRITTEN);
    });

    it('writes every LVar under the prefix and none under KLN90B_', async () => {
        const {unit} = await poweredUnit({panelXml: panel('<LVarPrefix>GPS_</LVarPrefix>')});
        await unit.ticks(5 * CALCULATION);

        expect(writtenLVars('L:KLN90B_')).toEqual([]);
        expect(writtenLVars('L:GPS_')).toEqual(WRITTEN);
    });

    it('reads the runtime overrides under the prefix: the unit is disabled by L:GPS_Disabled, not by L:KLN90B_Disabled', async () => {
        const {unit, props} = await poweredUnit({panelXml: panel('<LVarPrefix>GPS_</LVarPrefix>')});
        const sim = coreSimEnv().sim;

        sim.set('L:KLN90B_Disabled', 'bool', true);
        await unit.advance(100);
        expect(props.hardware.isDisabled).toBe(false);

        sim.set('L:GPS_Disabled', 'bool', true);
        await unit.advance(100);
        expect(props.hardware.isDisabled).toBe(true);
    });

    // The boot reads the LVar on its own, before the poll (the KLN 90B's #609)
    it.each([
        {lvar: 'L:GPS_Disabled', claims: false},
        {lvar: 'L:KLN90B_Disabled', claims: true},
    ])('$lvar set before the load: the boot claims the GPS: $claims (#609)', async ({lvar, claims}) => {
        await bootUnit({
            panelXml: panel('<LVarPrefix>GPS_</LVarPrefix>'),
            beforeInit: () => coreSimEnv().sim.set(lvar, 'bool', true),
        });

        expect(coreSimEnv().sim.writes.some(w => w.name === 'GPS OVERRIDDEN' && w.value === 1)).toBe(claims);
    });
});

describe('FlightPlannerId (#578)', () => {
    it('mirrors FPL 0 into the planner of that id and leaves "kln89" without a plan', async () => {
        vi.spyOn(console, 'log').mockImplementation(() => undefined);
        const world = sidStarWorld();
        const {unit, props} = await poweredUnit({
            facilities: [...testDatabase(), ...world.facilities], position: pointBefore(world.keepr, world.geebo, 4),
            panelXml: panel('<FlightPlannerId>gps</FlightPlannerId>'),
        });
        setFlightplan(props, 0, [world.kugn, world.keepr, world.geebo]);
        await unit.ticks(CALCULATION);

        expect(identsOf(planner(unit, 'gps').getFlightPlan(0))).toEqual(['KUGN', 'KEEPR', 'GEEBO']);
        expect(planner(unit, 'kln89').hasFlightPlan(0)).toBe(false);
    });
});
