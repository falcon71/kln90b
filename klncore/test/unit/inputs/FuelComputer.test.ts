import {beforeEach, describe, expect, it} from 'vitest';
import {DefaultUserSettingManager, EventBus, UnitType, UserSettingManager} from '@microsoft/msfs-sdk';
import {FuelComputer} from '../../../src/inputs/FuelComputer';
import {FuelComputerSettings, FuelType, FuelUnit} from '../../../src/inputs/FuelComputerSettings';
import {AircraftInputPorts, SimVarInput} from '../../../src/inputs/InputPort';
import {CoreUserSettingsTypes} from '../../../src/settings/CoreUserSettings';
import {coreSimEnv} from '../../../testing/sim/install';

/**
 * The fuel computer's unit and fuel type come from the unit's plane settings (the KLN 90B's panel.xml keys
 * Input.FuelComputer.Unit and Input.FuelComputer.Type): the type selects the weight of a volume of fuel, so the same
 * pounds on board read as a different volume for each type. The expectations use the definitions of the units, not the
 * SDK's fuel units: a US gallon is 3.785411784 liters, an imperial gallon is 1.20095042 US gallons.
 */

const POUNDS_ON_BOARD = 1000;
const LITERS_PER_US_GALLON = 3.785411784;
const US_GALLONS_PER_IMP_GALLON = 1.20095042;
const TYPES = ['Avgas', 'JetA1', 'JetB'] as const;

function settingsFor(unit: string, type: string, fob = true, fuelUsed = true): FuelComputerSettings {
    return {
        input: {
            fuelComputer: {
                isInterfaced: true,
                unit: unit as FuelUnit,
                type: type as FuelType,
                fobTransmitted: fob,
                fuelUsedTransmitted: fuelUsed,
            },
        },
    };
}

function newUserSettings(): DefaultUserSettingManager<CoreUserSettingsTypes> {
    return new DefaultUserSettingManager<CoreUserSettingsTypes>(new EventBus(), [
        {name: 'fuelOnBoard', defaultValue: 0},
        {name: 'fuelUsedSample', defaultValue: -1},
    ] as any);
}

function newPorts(isFailed: () => boolean = () => false): AircraftInputPorts {
    const unused = new SimVarInput('unused');
    return {
        grayCode: unused,
        rs232In: new SimVarInput('RS-232 IN', isFailed),
        airdata: unused,
        obs: unused,
        heading: unused,
        gpsDisplayed: unused,
    };
}

/** The fob the fuel computer reads for one fuel unit and type */
function fobFor(unit: string, type: string): number {
    const settings = settingsFor(unit, type);
    // The fuel computer reads the number of engines in its constructor, so the sim has them before it is built
    coreSimEnv().sim.set('NUMBER OF ENGINES', 'number', 1);
    coreSimEnv().sim.set('FUEL TOTAL QUANTITY WEIGHT EX1', 'pounds', POUNDS_ON_BOARD);
    const computer = new FuelComputer(settings, newPorts(), newUserSettings(), {maxFob: 99999});
    computer.tick();
    return computer.fob!; //Not null: nothing fails here
}

// Source: the panel.xml contract, cfg/panel.xml (Unit: GAL, IMP, L, KG or LB; Type: Avgas, JetA1 or JetB)
describe('FuelComputer fob in the fuel unit of panel.xml', () => {
    beforeEach(() => coreSimEnv().sim.reset());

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
    let panel: FuelComputerSettings;
    let userSettings: UserSettingManager<CoreUserSettingsTypes>;
    let rs232Failed: boolean;
    let computer: FuelComputer;

    const ports = () => newPorts(() => rs232Failed);
    const build = (fob = false, fuelUsed = true) => {
        panel = settingsFor('LB', 'Avgas', fob, fuelUsed);
        return new FuelComputer(panel, ports(), userSettings, {maxFob: 99999});
    };
    const used = (pounds: number) => {
        coreSimEnv().sim.set('GENERAL ENG FUEL USED SINCE START:1', 'pounds', pounds);
        computer.tick();
    };
    const power = (isPowered: boolean) => computer.reset({isPowered, timeSincePowerChange: 0});
    const storedFob = () => userSettings.getSetting('fuelOnBoard').get();

    beforeEach(() => {
        coreSimEnv().sim.set('NUMBER OF ENGINES', 'number', 1);
        userSettings = newUserSettings();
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
        coreSimEnv().sim.set('GENERAL ENG FUEL USED SINCE START:1', 'pounds', 50); //Burned while the unit was off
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
        const small = new FuelComputer(panel, ports(), userSettings, {maxFob: 500});
        small.enterFob(1000);
        expect(small.fob).toBe(500);
    });

    // #530: a countdown that lowered the fuel on board by less than a whole unit since the last write has not stored it,
    // so the write at power-off is what keeps it
    it('stores the counted-down fuel on board and sample at power-off (#530)', () => {
        computer.enterFob(500);
        used(0);
        used(0.4);
        expect(computer.fob).toBeCloseTo(499.6, 6);
        expect(storedFob()).toBe(500); //Not written since the entry
        power(false);
        expect(storedFob()).toBeCloseTo(499.6, 6);
        expect(userSettings.getSetting('fuelUsedSample').get()).toBeCloseTo(0.4, 6);
        computer = build();
        expect(computer.fob).toBeCloseTo(499.6, 6);
    });

    // #458: a transmitted value is missing while the input fails, and comes back with it
    it('reads a transmitted fuel on board as missing while the input fails (#458)', () => {
        computer = build(true);
        coreSimEnv().sim.set('FUEL TOTAL QUANTITY WEIGHT EX1', 'pounds', 300);
        computer.tick();
        expect(computer.fob).toBe(300);
        rs232Failed = true;
        computer.tick();
        expect(computer.fob).toBeNull();
        rs232Failed = false;
        computer.tick();
        expect(computer.fob).toBe(300);
    });

    it('leaves a transmitted fuel on board alone', () => {
        computer = build(true);
        coreSimEnv().sim.set('FUEL TOTAL QUANTITY WEIGHT EX1', 'pounds', 300);
        used(0);
        used(30);
        expect(computer.fob).toBe(300);
    });
});

describe('FuelComputer, the maximum of the unit', () => {
    // A call: the option of the core class, so that each unit passes its own limit (design 16)
    it("enterFob clamps to the option's maxFob", () => {
        coreSimEnv().sim.set('NUMBER OF ENGINES', 'number', 1);
        const computer = new FuelComputer(settingsFor('LB', 'Avgas', false), newPorts(), newUserSettings(), {maxFob: 9999});
        computer.enterFob(12345);
        expect(computer.fob).toBe(9999);
        computer.enterFob(-1);
        expect(computer.fob).toBe(0);
    });
});

// Source: a call of the design (session 16): the conversion of the sim's pounds the fuel computer applies is public, for a
// unit that enters the aircraft's fuel as the pilot's entry
describe('FuelComputer.convertFromPounds', () => {
    beforeEach(() => coreSimEnv().sim.reset());

    it('converts 100 lb of Avgas into gallons as the SDK does', () => {
        coreSimEnv().sim.set('NUMBER OF ENGINES', 'number', 1);
        const computer = new FuelComputer(settingsFor('GAL', 'Avgas'), newPorts(), newUserSettings(), {maxFob: 99999});
        expect(computer.convertFromPounds(100)).toBeCloseTo(UnitType.POUND.convertTo(100, UnitType.GALLON_AUTOGAS_FUEL), 9);
    });

    it('leaves pounds as they are in LB', () => {
        coreSimEnv().sim.set('NUMBER OF ENGINES', 'number', 1);
        const computer = new FuelComputer(settingsFor('LB', 'Avgas'), newPorts(), newUserSettings(), {maxFob: 99999});
        expect(computer.convertFromPounds(100)).toBe(100);
    });
});
