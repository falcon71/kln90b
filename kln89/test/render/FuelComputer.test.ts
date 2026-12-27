import {describe, expect, it} from 'vitest';
import {bootUnit} from '../harness/boot';
import {powerCycleToFrame} from '../harness/pages';
import {coreSimEnv} from '@klncore/testing/sim/install';

/** A panel.xml with an interfaced fuel computer; FOBTransmitted and the unit as the test gives them */
function panel(unit: string, fobTransmitted: boolean, extra = ''): string {
    return '<PlaneHTMLConfig><Instrument><Name>KLN89</Name>'
        + `<Input><FuelComputer><IsInterfaced>true</IsInterfaced><Unit>${unit}</Unit><FOBTransmitted>${fobTransmitted}</FOBTransmitted>${extra}</FuelComputer></Input>`
        + '</Instrument></PlaneHTMLConfig>';
}

const sim = () => coreSimEnv().sim;

// Source: the design of session 16, sections 5, 12 and 13 (calls of the design; the entry stands for the pilot's)
describe('the fuel computer of the KLN 89', () => {
    it("an engine-running start enters the aircraft's fuel (a call)", async () => {
        sim().set('NUMBER OF ENGINES', 'number', 1);
        sim().set('FUEL TOTAL QUANTITY WEIGHT EX1', 'pounds', 600);
        const unit = await bootUnit({panelXml: panel('LB', false), engineRunning: true});
        expect(unit.props().fuelComputer.fob).toBe(600);
        expect(unit.storage()['KLN89.TEST.profile_1.fuelOnBoard']).toBe(600);
    });

    it('an engine-running start takes the fuel from the EX1 variable, as the received fuel on board (#618)', async () => {
        sim().set('NUMBER OF ENGINES', 'number', 1);
        sim().set('FUEL TOTAL QUANTITY WEIGHT', 'pounds', 600);
        sim().set('FUEL TOTAL QUANTITY WEIGHT EX1', 'pounds', 300);
        const unit = await bootUnit({panelXml: panel('LB', false), engineRunning: true});
        expect(unit.props().fuelComputer.fob).toBe(300);
        expect(unit.storage()['KLN89.TEST.profile_1.fuelOnBoard']).toBe(300);
    });

    it("an engine-running start converts the aircraft's fuel to the configured unit (a call)", async () => {
        sim().set('NUMBER OF ENGINES', 'number', 1);
        sim().set('FUEL TOTAL QUANTITY WEIGHT EX1', 'pounds', 600);
        const unit = await bootUnit({panelXml: panel('KG', false), engineRunning: true});
        //600 lb * 0.45359237 kg per lb, independent of convertFromPounds
        expect(unit.props().fuelComputer.fob).toBeCloseTo(272.155422, 4);
        expect(unit.storage()['KLN89.TEST.profile_1.fuelOnBoard']).toBeCloseTo(272.155422, 4);
    });

    it('an engine-running start clears the fuel used sample of an earlier flight (a call)', async () => {
        sim().set('NUMBER OF ENGINES', 'number', 1);
        sim().set('FUEL TOTAL QUANTITY WEIGHT EX1', 'pounds', 600);
        sim().set('GENERAL ENG FUEL USED SINCE START:1', 'pounds', 60);
        const unit = await bootUnit({
            panelXml: panel('LB', false), engineRunning: true,
            storage: {'KLN89.TEST.profile_1.fuelUsedSample': 50, 'KLN89.TEST.profile_1.fuelOnBoard': 42},
        });
        await unit.ticks(8);
        expect(unit.props().fuelComputer.fob).toBe(600);
    });

    it('a start by the knob keeps the stored fuel on board (a call)', async () => {
        sim().set('NUMBER OF ENGINES', 'number', 1);
        sim().set('FUEL TOTAL QUANTITY WEIGHT EX1', 'pounds', 600);
        const unit = await bootUnit({panelXml: panel('LB', false), storage: {'KLN89.TEST.profile_1.fuelOnBoard': 42}});
        unit.panel.power();
        await unit.ticks(4);
        expect(unit.props().fuelComputer.fob).toBe(42);
    });

    it("fullFuel defaults to the aircraft's capacity (a call)", async () => {
        sim().set('NUMBER OF ENGINES', 'number', 1);
        sim().set('FUEL TOTAL CAPACITY', 'gallons', 100);
        sim().set('FUEL WEIGHT PER GALLON', 'pounds', 6);
        const unit = await bootUnit({panelXml: panel('GAL', false)});
        expect(unit.props().planeSettings.input.fuelComputer.fullFuel).toBe(100);
    });

    it('a configured fullFuel is kept (a call)', async () => {
        sim().set('NUMBER OF ENGINES', 'number', 1);
        sim().set('FUEL TOTAL CAPACITY', 'gallons', 100);
        sim().set('FUEL WEIGHT PER GALLON', 'pounds', 6);
        const unit = await bootUnit({panelXml: panel('GAL', false, '<FullFuel>77</FullFuel>')});
        expect(unit.props().planeSettings.input.fuelComputer.fullFuel).toBe(77);
    });

    it('a capacity over four digits is capped at 9999 (a call)', async () => {
        sim().set('NUMBER OF ENGINES', 'number', 1);
        sim().set('FUEL TOTAL CAPACITY', 'gallons', 5000);
        sim().set('FUEL WEIGHT PER GALLON', 'pounds', 6);
        const big = await bootUnit({panelXml: panel('LB', false)});
        expect(big.props().planeSettings.input.fuelComputer.fullFuel).toBe(9999);
    });

    it('FOBTransmitted true reads the received fuel at a calculation tick (a call)', async () => {
        sim().set('NUMBER OF ENGINES', 'number', 1);
        sim().set('FUEL TOTAL QUANTITY WEIGHT EX1', 'pounds', 600);
        const unit = await bootUnit({panelXml: panel('LB', true), engineRunning: true});
        await unit.ticks(8);
        expect(unit.props().fuelComputer.fob).toBe(600);
    });

    it('without a fuel computer the fob is not read (a call)', async () => {
        sim().set('FUEL TOTAL QUANTITY WEIGHT EX1', 'pounds', 600);
        const unit = await bootUnit({engineRunning: true});
        expect(unit.props().fuelComputer.fob).toBe(0);
    });

    it('rounds the capacity to the nearest whole unit, not down or up (a call)', async () => {
        sim().set('NUMBER OF ENGINES', 'number', 1);
        sim().set('FUEL TOTAL CAPACITY', 'gallons', 16.6);
        sim().set('FUEL WEIGHT PER GALLON', 'pounds', 6);
        const up = await bootUnit({panelXml: panel('GAL', false)});
        expect(up.props().planeSettings.input.fuelComputer.fullFuel).toBe(17);
    });

    it('rounds a capacity below the half down (a call)', async () => {
        sim().set('NUMBER OF ENGINES', 'number', 1);
        sim().set('FUEL TOTAL CAPACITY', 'gallons', 16.4);
        sim().set('FUEL WEIGHT PER GALLON', 'pounds', 6);
        const down = await bootUnit({panelXml: panel('GAL', false)});
        expect(down.props().planeSettings.input.fuelComputer.fullFuel).toBe(16);
    });

    it('keeps the counted-down fuel on board over a power cycle (a call)', async () => {
        sim().set('NUMBER OF ENGINES', 'number', 1);
        sim().set('FUEL TOTAL QUANTITY WEIGHT EX1', 'pounds', 600);
        sim().set('GENERAL ENG FUEL USED SINCE START:1', 'pounds', 0);
        const unit = await bootUnit({panelXml: panel('LB', false), engineRunning: true});
        await unit.ticks(8);
        sim().set('GENERAL ENG FUEL USED SINCE START:1', 'pounds', 10.5);
        await unit.ticks(8);
        expect(unit.props().fuelComputer.fob).toBe(589.5);
        await powerCycleToFrame(unit, 0);
        expect(unit.storage()['KLN89.TEST.profile_1.fuelOnBoard']).toBe(589.5);
        expect(unit.props().fuelComputer.fob).toBe(589.5);
    });

    it('an engine-running start with a transmitted fuel on board enters nothing (a call)', async () => {
        sim().set('NUMBER OF ENGINES', 'number', 1);
        sim().set('FUEL TOTAL QUANTITY WEIGHT', 'pounds', 600);
        sim().set('FUEL TOTAL QUANTITY WEIGHT EX1', 'pounds', 300);
        const unit = await bootUnit({panelXml: panel('LB', true), engineRunning: true, storage: {'KLN89.TEST.profile_1.fuelOnBoard': 42}});
        expect(unit.storage()['KLN89.TEST.profile_1.fuelOnBoard']).toBe(42);
    });
});
