// @vitest-environment happy-dom
import {beforeEach, describe, expect, it} from 'vitest';
import {EventBus, UserSettingManager} from '@microsoft/msfs-sdk';
import {FuelComputer} from '../../src/Sensors';
import {Interconnect, NO_FAILURES, PortFailureSource} from '../../src/Interconnect';
import {KLN90BPlaneSettingsParser, KLN90PlaneSettings} from '../../src/settings/KLN90BPlaneSettings';
import {KLN90BUserSettings, KLN90BUserSettingsTypes} from '../../src/settings/KLN90BUserSettings';
import {fuelComputer, panelXml} from '../harness/panelXml';
import {simEnv} from '../harness/sim/install';

/**
 * The fuel computer's unit and fuel type come from panel.xml (Input.FuelComputer.Unit and Input.FuelComputer.Type, the
 * contract of cfg/panel.xml and the wiki page panel.xml customization): the type selects the weight of a volume of
 * fuel, so the same pounds on board read as a different volume for each type. The expectations use the definitions of
 * the units, not the SDK's fuel units: a US gallon is 3.785411784 liters, an imperial gallon is 1.20095042 US gallons.
 */

const POUNDS_ON_BOARD = 1000;
const LITERS_PER_US_GALLON = 3.785411784;
const US_GALLONS_PER_IMP_GALLON = 1.20095042;
const TYPES = ['Avgas', 'JetA1', 'JetB'] as const;

/** The fob the fuel computer reads for one panel.xml fuel unit and type, built through the parser as the unit does */
function fobFor(unit: string, type: string): number {
    const settings = new KLN90BPlaneSettingsParser().parsePlaneSettings(
        new DOMParser().parseFromString(panelXml(fuelComputer({unit, type})), 'text/xml'));
    // The fuel computer reads the number of engines in its constructor, so the sim has them before it is built
    simEnv().sim.set('NUMBER OF ENGINES', 'number', 1);
    simEnv().sim.set('FUEL TOTAL QUANTITY WEIGHT EX1', 'pounds', POUNDS_ON_BOARD);
    //Through the interface, as SensorsIn does: only it widens to the core's settings
    const userSettings: UserSettingManager<KLN90BUserSettingsTypes> = new KLN90BUserSettings(new EventBus());
    const computer = new FuelComputer(settings, new Interconnect(settings), userSettings, {maxFob: 99999});
    computer.tick();
    return computer.fob!; //Not null: nothing fails here
}

// Source: the panel.xml contract, cfg/panel.xml (Unit: GAL, IMP, L, KG or LB; Type: Avgas, JetA1 or JetB)
describe('FuelComputer fob in the fuel unit of panel.xml', () => {
    // The parser writes LVars, and the fake sim keeps what a test of the file wrote
    beforeEach(() => simEnv().sim.reset());

    it.each(TYPES)('reads %s in liters as the gallons times the liters of a US gallon', type => {
        const gallons = fobFor('GAL', type);
        expect(gallons).toBeGreaterThan(0);

        // Avgas and Jet A are exact; the JetB gallon and liter are 4-digit densities, 2e-5 off the definition
        expect(fobFor('L', type)).toBeCloseTo(gallons * LITERS_PER_US_GALLON, 1);
    });

    // Pounds per US gallon of each fuel type, the nominal densities as commonly published for aviation fuel: avgas
    // 6.0, Jet A 6.7, Jet B 6.5 (about 0.78 kg/L). Avgas and Jet A are also the values of the SDK's fuel units, but the
    // test does not read them from there. These are not a manual source; the volume is the pounds on board divided by them
    const POUNDS_PER_US_GALLON = {Avgas: 6.0, JetA1: 6.7, JetB: 6.5};

    it.each(TYPES)('reads %s in US gallons as the pounds on board divided by its weight per gallon', type => {
        expect(fobFor('GAL', type)).toBeCloseTo(POUNDS_ON_BOARD / POUNDS_PER_US_GALLON[type], 1);
    });

    // #93: the type chooses the weight of an imperial gallon too, so each type reads its own volume
    it.each(TYPES)('reads %s in imperial gallons as the pounds on board divided by its weight per imperial gallon (#93)', type => {
        const poundsPerImperialGallon = POUNDS_PER_US_GALLON[type] * US_GALLONS_PER_IMP_GALLON;
        expect(fobFor('IMP', type)).toBeCloseTo(POUNDS_ON_BOARD / poundsPerImperialGallon, 1);
    });

    it.each(TYPES)('reads %s in imperial gallons as the US gallons divided by 1.20095042 (#93)', type => {
        const usGallons = fobFor('GAL', type);
        expect(usGallons).toBeGreaterThan(0);

        expect(fobFor('IMP', type) * US_GALLONS_PER_IMP_GALLON).toBeCloseTo(usGallons, 1);
    });

    it('reads a different imperial volume for each fuel type (#93)', () => {
        const volumes = TYPES.map(type => fobFor('IMP', type));
        expect(new Set(volumes.map(v => v.toFixed(1))).size).toBe(TYPES.length);
    });
});

/**
 * #530: with FOBTransmitted false the pilot enters the fuel on board on OTH 5 (5-40). Nothing outside the unit knows it
 * (Installation manual A-4 to A-13), so the unit counts it down by each rise of the fuel used the fuel computer sends; a
 * fall is a reset of the fuel computer's counter (an engine start, the pilot) and only moves the sample. The fuel on
 * board and the last sample are user settings, kept over a power cycle. Unit LB, so the pounds of the sim pass unchanged
 */
describe('FuelComputer, an entered fuel on board (#530)', () => {
    let panel: KLN90PlaneSettings;
    let userSettings: KLN90BUserSettings;
    let rs232Failed: boolean;
    let computer: FuelComputer;

    const failures: PortFailureSource = {...NO_FAILURES, isInputFailed: () => rs232Failed};
    const build = (fob = false, fuelUsed = true) => {
        panel = new KLN90BPlaneSettingsParser().parsePlaneSettings(
            new DOMParser().parseFromString(panelXml(fuelComputer({unit: 'LB', fob, fuelUsed})), 'text/xml'));
        return new FuelComputer(panel, new Interconnect(panel, failures), userSettings as UserSettingManager<KLN90BUserSettingsTypes>, {maxFob: 99999});
    };
    const used = (pounds: number) => {
        simEnv().sim.set('GENERAL ENG FUEL USED SINCE START:1', 'pounds', pounds);
        computer.tick();
    };
    const power = (isPowered: boolean) => computer.reset({isPowered, timeSincePowerChange: 0});
    const storedFob = () => userSettings.getSetting('fuelOnBoard').get();

    beforeEach(() => {
        simEnv().sim.set('NUMBER OF ENGINES', 'number', 1);
        userSettings = new KLN90BUserSettings(new EventBus());
        rs232Failed = false;
        computer = build();
    });

    it('takes the first sample without subtracting', () => {
        computer.enterFob(500);
        used(40);
        expect(computer.fob).toBe(500);
    });

    it('counts down by the rise of the fuel used', () => {
        computer.enterFob(500);
        used(0);
        used(30);
        expect(computer.fob).toBe(470);
    });

    it('ignores a fall of the fuel used and counts on from the new value', () => {
        used(30);
        computer.enterFob(500);
        used(0);
        expect(computer.fob).toBe(500);
        used(10);
        expect(computer.fob).toBe(490);
    });

    it('counts the fuel burned during a failed input once it returns', () => {
        used(0);
        computer.enterFob(500);
        rs232Failed = true;
        used(20);
        expect(computer.fob).toBe(500); //An entered value is not a received one: never missing
        rs232Failed = false;
        computer.tick();
        expect(computer.fob).toBe(480);
    });

    it('stops at 0', () => {
        computer.enterFob(10);
        used(0);
        used(25);
        expect(computer.fob).toBe(0);
    });

    it('does not count down without the fuel used', () => {
        computer = build(false, false);
        computer.enterFob(500);
        used(0);
        used(30);
        expect(computer.fob).toBe(500);
    });

    it('keeps the fuel on board and the sample over a power cycle', () => {
        computer.enterFob(500);
        used(0);
        power(false);
        simEnv().sim.set('GENERAL ENG FUEL USED SINCE START:1', 'pounds', 50); //Burned while the unit was off
        power(true);
        expect(computer.fob).toBe(500);
        computer.tick();
        expect(computer.fob).toBe(450);
    });

    it('restores the fuel on board from the user settings at power-on', () => {
        computer.enterFob(500);
        used(0);
        //As a lost user memory leaves them (#461)
        userSettings.getSetting('fuelOnBoard').set(0);
        userSettings.getSetting('fuelUsedSample').set(-1);
        power(true);
        expect(computer.fob).toBe(0);
        used(30); //No sample: the first one subtracts nothing
        expect(computer.fob).toBe(0);
    });

    it('restores the stored fuel on board in a new unit (a sim restart)', () => {
        computer.enterFob(500);
        used(0);
        power(false);
        computer = build();
        expect(computer.fob).toBe(500);
    });

    // Every write is saved and synced, so the countdown writes only when the value has crossed a whole unit, and at most
    // once a minute. The stored fuel on board and sample are always written together, so an older pair counts on to the
    // same value: the throttle loses nothing
    it('writes the fuel on board setting only when it crosses a whole unit, at most once a minute', () => {
        computer.enterFob(500);
        expect(storedFob()).toBe(500);
        used(0);
        used(0.5); //Crossed, but within the minute
        for (let i = 0; i < 58; i++) {
            computer.tick();
        }
        expect(storedFob()).toBe(500);
        computer.tick(); //60 ticks after the last write
        expect(storedFob()).toBeCloseTo(499.5, 6);
        for (let i = 0; i < 70; i++) {
            used(0.9); //499.1: no whole unit crossed
        }
        expect(storedFob()).toBeCloseTo(499.5, 6);
        used(1.6);
        expect(storedFob()).toBeCloseTo(498.4, 6);
    });

    it('writes at most once a minute with a high fuel flow', () => {
        computer.enterFob(5000);
        used(0);
        for (let i = 1; i <= 59; i++) {
            used(i * 2); //A whole unit every tick
        }
        expect(storedFob()).toBe(5000);
        used(120);
        expect(storedFob()).toBe(4880);
    });

    it('a stored pair that is older counts on to the same fuel on board', () => {
        computer.enterFob(500);
        used(0);
        used(30); //Not written yet: within the minute
        computer = build(); //A sim restart from the older pair
        used(30);
        expect(computer.fob).toBe(470);
    });

    it('clamps an entry to 0 and 99999 (#531)', () => {
        computer.enterFob(-1);
        expect(computer.fob).toBe(0);
        expect(storedFob()).toBe(0);
        computer.enterFob(100000);
        expect(computer.fob).toBe(99999);
        expect(storedFob()).toBe(99999);
    });

    it('clamps an entry to the maximum its unit passes in, not to a fixed value (a call: the option of the core class)', () => {
        const small = new FuelComputer(panel, new Interconnect(panel, failures), userSettings as UserSettingManager<KLN90BUserSettingsTypes>, {maxFob: 500});
        small.enterFob(1000);
        expect(small.fob).toBe(500);
    });

    it('leaves a transmitted fuel on board alone', () => {
        computer = build(true);
        simEnv().sim.set('FUEL TOTAL QUANTITY WEIGHT EX1', 'pounds', 300);
        used(0);
        used(30);
        expect(computer.fob).toBe(300);
    });
});
