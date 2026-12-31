import {coreSimEnv} from '@klncore/testing/sim/install';
import {PageProps} from '../../src/pages/Page';
import {BootOptions, HeadlessUnit} from './boot';
import {poweredUnit, startedUnit} from './pages';

/** The aircraft's electrical system: the unit's circuit, the emergency battery and the voltage of the bus */
export interface Electricity {
    circuit?: boolean;
    battery?: boolean;
    volts?: number;
}

export interface BatteryUnit {
    unit: HeadlessUnit;
    props: PageProps;
    /** Changes what the aircraft supplies. The unit's poll sees it within 100 ms, its calculation within a second */
    set(electricity: Electricity): void;
}

/** A panel.xml with an emergency battery, and what else the test needs in Input */
export function batteryXml(input: string = ''): string {
    return '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Input><ElectricitySimVar>L:TEST_CIRCUIT</ElectricitySimVar>'
        + '<EmergencyBattery><ElectricitySimVar>L:TEST_BATTERY</ElectricitySimVar></EmergencyBattery>'
        + `${input}</Input></Instrument></PlaneHTMLConfig>`;
}

function set(electricity: Electricity): void {
    const sim = coreSimEnv().sim;
    if (electricity.circuit !== undefined) {
        sim.set('L:TEST_CIRCUIT', 'bool', electricity.circuit);
    }
    if (electricity.battery !== undefined) {
        sim.set('L:TEST_BATTERY', 'bool', electricity.battery);
    }
    if (electricity.volts !== undefined) {
        sim.set('ELECTRICAL MAIN BUS VOLTAGE', 'volts', electricity.volts);
    }
}

function bootOptions(options: BootOptions & Electricity): BootOptions {
    return {
        panelXml: batteryXml(),
        ...options,
        beforeInit: core => {
            set({circuit: options.circuit ?? true, battery: options.battery ?? true, volts: options.volts ?? 28});
            options.beforeInit?.(core);
        },
    };
}

/** A powered unit at NAV 1 (poweredUnit) in an aircraft with an emergency battery, on its circuit at 28 V unless given */
export async function batteryUnit(options: BootOptions & Electricity = {}): Promise<BatteryUnit> {
    return {...await poweredUnit(bootOptions(options)), set};
}

/** The same, switched on by the knob and at its Self Test page (startedUnit) */
export async function startedBatteryUnit(options: BootOptions & Electricity = {}): Promise<BatteryUnit> {
    return {...await startedUnit(bootOptions(options)), set};
}

/** Advances the clock until the prompt shows the number, at most 40 s; throws if it never does */
export async function untilPrompt(unit: HeadlessUnit, seconds: number): Promise<void> {
    for (let ms = 0; ms < 40_000; ms += 50) {
        if (unit.props().emergencyBattery.promptSeconds === seconds) {
            return;
        }
        await unit.advance(50);
    }
    throw new Error(`untilPrompt: the prompt never showed ${seconds}`);
}
