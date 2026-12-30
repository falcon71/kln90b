import {describe, expect, it, vi} from 'vitest';
import {FlightPlan, FlightPlanner, FlightPlannerOptions} from '@microsoft/msfs-sdk';
import {bootUnit, HeadlessUnit} from '../harness/boot';
import {panelXml} from '../harness/panelXml';
import {bootOnStandardRoute} from '../harness/worldBoot';

// #578, public contract: the prefix of the unit's LVars and the id of its SDK flight planner are keys of panel.xml, so
// that an aircraft that takes either KLN unit as an attachment reads both by one set of names. The defaults are the
// names every aircraft knows, which the other tests hold by their literals

const plannerOf = (unit: HeadlessUnit, id: string): FlightPlanner => FlightPlanner.getPlanner(id, unit.core.bus, {} as FlightPlannerOptions);
const identsOf = (plan: FlightPlan): string[] => [...plan.legs()].map(l => l.leg.fixIcaoStruct.ident);

/** The names of the LVars the unit wrote so far that start with the prefix, without it, sorted */
const writtenLVars = (unit: HeadlessUnit, prefix: string): string[] =>
    [...new Set(unit.env.sim.writes.map(w => w.name).filter(name => name.startsWith(prefix)).map(name => name.slice(prefix.length)))].sort();

/** What a unit on the standard route writes within 5 s of its boot, as the fake sim holds the names: in upper case.
 * Without HEADINGINPUT and OBSTARGET, whose start value here is 0, which is not written (#706) */
const WRITTEN = [
    'ALERTVOLUME', 'ALTALERT', 'ANNUNTEST', 'ARINC429OUTPUTTRANSMITTED', 'BRIGHTNESS', 'GPS_WP_BEARING',
    'HSI_TF_FLAGS', 'INTEGRITYWARN', 'MSGLIGHT', 'OBSSOURCE', 'POWER', 'RIGHTSCAN', 'ROLLCOMMAND',
    'RS232OUTPUTTRANSMITTED', 'WPTLIGHT', 'WRITEGPSSIMVARS', 'XTK',
];

describe('LVarPrefix (#578)', () => {
    it('writes these LVars under KLN90B_ without the key (precondition of the next test)', async () => {
        const unit = await bootOnStandardRoute();
        await vi.advanceTimersByTimeAsync(5000);

        expect(writtenLVars(unit, 'L:KLN90B_')).toEqual(WRITTEN);
    });

    it('writes every LVar under the prefix and none under KLN90B_', async () => {
        const unit = await bootOnStandardRoute({panelXml: panelXml({LVarPrefix: 'GPS_'})});
        await vi.advanceTimersByTimeAsync(5000);

        expect(unit.errors).toEqual([]);
        expect(writtenLVars(unit, 'L:KLN90B_')).toEqual([]);
        expect(writtenLVars(unit, 'L:GPS_')).toEqual(WRITTEN);
    });

    it('reads the runtime overrides under the prefix: the unit is disabled by L:GPS_Disabled, not by L:KLN90B_Disabled', async () => {
        const unit = await bootOnStandardRoute({panelXml: panelXml({LVarPrefix: 'GPS_'})});
        const sim = unit.env.sim;
        const writes = () => sim.writeCount('L:GPS_HSI_TF_FLAGS');

        sim.set('L:KLN90B_Disabled', 'bool', true);
        await vi.advanceTimersByTimeAsync(300);
        const before = writes();
        await vi.advanceTimersByTimeAsync(5000);
        expect(writes() - before).toBe(5); // Still running: one write per calculation tick

        sim.set('L:GPS_Disabled', 'bool', true);
        await vi.advanceTimersByTimeAsync(300);
        const frozenAt = writes();
        await vi.advanceTimersByTimeAsync(5000);
        expect(writes()).toBe(frozenAt);
    });

    // The boot reads the LVar on its own, before the poll (#609)
    it.each([
        {lvar: 'L:GPS_Disabled', claims: false},
        {lvar: 'L:KLN90B_Disabled', claims: true},
    ])('$lvar set before the load: the boot claims the GPS: $claims (#609)', async ({lvar, claims}) => {
        const unit = await bootUnit({
            engineRunning: false, panelXml: panelXml({LVarPrefix: 'GPS_'}), simVars: [{name: lvar, unit: 'bool', value: true}],
        });

        expect(unit.env.sim.writes.some(w => w.name === 'GPS OVERRIDDEN' && w.value === 1)).toBe(claims);
    });
});

describe('FlightPlannerId (#578)', () => {
    it('mirrors FPL 0 into the planner of that id and leaves "kln90b" without a plan', async () => {
        const unit = await bootOnStandardRoute({panelXml: panelXml({FlightPlannerId: 'gps'})});

        expect(unit.errors).toEqual([]);
        expect(identsOf(plannerOf(unit, 'gps').getFlightPlan(0))).toEqual(['KAAA', 'ABC', 'KBBB']);
        expect(plannerOf(unit, 'kln90b').hasFlightPlan(0)).toBe(false);
    });
});
