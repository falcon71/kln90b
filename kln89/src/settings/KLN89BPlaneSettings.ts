import {SimVarValueType} from "@microsoft/msfs-sdk";
import {PanelXmlReader} from "@klncore/settings/PanelXmlReader";
import {seedRuntimeOverride} from "@klncore/settings/RuntimeOverride";
import {InputSettings} from "@klncore/inputs/InputSettings";
import {FuelComputerSettings, FuelType, FuelUnit} from "@klncore/inputs/FuelComputerSettings";
import {NavPlaneSettings} from "@klncore/settings/NavPlaneSettings";
import {DEFAULT_FLIGHT_PLANNER_ID, DEFAULT_LVAR_PREFIX, LVarNames, lvarNames, NAME_PATTERN} from "../LVars";

/** The name of the instrument in the PlaneHTMLConfig of panel.xml: the unit's own, not borrowed */
export const INSTRUMENT_NAME = "KLN89";

/** What the aircraft's unit is approved for (1-2) */
export enum Approval {
    /** VFR only */
    VFR,
    /** IFR en route and terminal */
    EnRoute,
    /** IFR with approaches */
    Approach,
}

/** The names of the key's values, in the order of the enum */
const APPROVALS = ["VFR", "EnRoute", "Approach"] as const;
const OBS_DEVICES = [0, 1, 2] as const;
const BARO_SOURCES = [0, 1, 2] as const;
const FUEL_UNITS = [FuelUnit.GAL, FuelUnit.IMP, FuelUnit.L, FuelUnit.KG, FuelUnit.LB] as const;
const FUEL_TYPES = [FuelType.AVGAS, FuelType.JET_A1, FuelType.JET_B] as const;

/** The SimVar of the bus voltage when the aircraft names none: the Black Square Duke reads 28.5 V on it */
export const DEFAULT_BUS_VOLTAGE_SIMVAR = 'ELECTRICAL MAIN BUS VOLTAGE';
/** The largest alert voltage and alert delay of MNT 4 (IM 2-64) */
const MAX_BUS_ALERT_VOLTAGE = 33;
const MAX_BUS_ALERT_DELAY = 99;
/** The largest full fuel quantity: four digits (IM 2-62) */
const MAX_FULL_FUEL = 9999;
/** The largest voltage of MNT 1's "Use Bat" (IM 2-63) */
const MAX_EMERGENCY_BATTERY_VOLTAGE = 33;
/** The default of "Use Bat" in the unit's program (Kln89.exe): 102 tenths of a volt */
const DEFAULT_EMERGENCY_BATTERY_VOLTAGE = 10.2;
/** The keys of the fuel computer that mean nothing without Input.FuelComputer.IsInterfaced */
const FUEL_KEYS = ["Unit", "Type", "FOBTransmitted", "FuelUsedTransmitted", "FullFuel"];

/** The heading SimVar of Input.HeadingInput true, as the KLN 90B's default */
const HEADING_SIMVAR = 'PLANE HEADING DEGREES GYRO';

/** The index at the end of the name of Input.ElectricitySimVar, which L:KLN90B_ElectricitySimVarIndex overrides */
export const ELECTRICITY_INDEX = /:(\d+)$/;

/** Every key comes with the function that reads it */
export interface KLN89BPlaneSettings extends InputSettings, NavPlaneSettings, FuelComputerSettings {
    approval: Approval;
    /** The names of the unit's LVars, built from LVarPrefix (#578) */
    lvars: LVarNames;
    /** The id of the SDK flight planner that mirrors FPL 0 (FlightPlannerId, #578) */
    flightPlannerId: string;
    input: InputSettings["input"] & NavPlaneSettings["input"] & FuelComputerSettings["input"] & {
        fuelComputer: {
            /** The full fuel quantity of MNT 1 in the unit's unit; null takes the aircraft's capacity at the boot */
            fullFuel: number | null;
        };
        /**
         * Whether panel.xml configures the heading: Input.HeadingInput and the air data computer both. headingInput is
         * the live flag the core reads: SimVarSync sets it to this and the runtime override
         */
        headingConfigured: boolean;
        /** The SimVar of the bus voltage, read in volts; a trailing `:<index>` is the SimVar's index */
        busVoltageSimVar: string;
        /** The voltage below which the bus monitor alerts, 0 to 33 V */
        busVoltageAlert: number;
        /** The seconds below the alert voltage before the alert, 0 to 99 */
        busVoltageAlertDelay: number;
        /** The bool SimVar of the aircraft's power; empty for none, which leaves the unit on its knob alone */
        electricitySimVar: string;
        /** The aircraft's emergency battery (#711): an aftermarket part, which few aircraft have (IM 2-63) */
        emergencyBattery: {
            /** The bool SimVar that says whether the battery can supply power; empty for no battery */
            electricitySimVar: string;
            /** The bus voltage below which the battery is used, 0 to 33 V */
            useBelowVoltage: number;
        };
    };
    output: NavPlaneSettings["output"] & {
        /** Whether the unit writes the sim's GPS SimVars (Interconnect.gps) */
        writeGPSSimVars: boolean;
        /** Whether altitude alerting is installed: the alert's pins are wired, not strapped to ground */
        altitudeAlertEnabled: boolean;
        /** Which remote lamps the aircraft has (#710). Nothing uses it before the failure system: only an installed lamp can fail */
        externalAnnunciators: {
            msgInstalled: boolean;
            wptInstalled: boolean;
            armInstalled: boolean;
            actvInstalled: boolean;
        };
    };
}

/**
 * Whether the unit receives an altitude: from an encoding altimeter (`Input.AltimeterInterfaced`) or from an air data
 * computer (`Input.Airdata.IsInterfaced`), which makes the altimeter's key irrelevant (#617). Without one the Self Test page
 * shows `No Altitude Input` and a unit approved for IFR lists `Altitude Fail`
 */
export function hasAltitudeInput(settings: KLN89BPlaneSettings): boolean {
    return settings.input.altimeterInterfaced || settings.input.airdata.isInterfaced;
}

/**
 * Whether an air data computer sends the barometer (`Input.Airdata.IsInterfaced` with a `BaroSource` other than 0): ALT 1
 * and the Self Test page then show it read-only, and `Press ALT To Set Baro` is not posted (5-10's note)
 */
export function isBaroTransmitted(settings: KLN89BPlaneSettings): boolean {
    return settings.input.airdata.isInterfaced && settings.input.airdata.baroSource !== 0;
}

export class KLN89BPlaneSettingsParser {

    private reader: PanelXmlReader = new PanelXmlReader(null, INSTRUMENT_NAME);

    /** One line for each invalid value of the last parse, for the aircraft developer */
    public get problems(): readonly string[] {
        return this.reader.problems;
    }

    public parsePlaneSettings(xmlConfig: Document | null): KLN89BPlaneSettings {
        const reader = new PanelXmlReader(xmlConfig, INSTRUMENT_NAME);
        this.reader = reader;
        const headingSimVar = this.getHeadingSimVar("Input.HeadingInput");
        const airdataInterfaced = reader.getBoolean("Input.Airdata.IsInterfaced", false);
        const fuelInterfaced = reader.getBoolean("Input.FuelComputer.IsInterfaced", false);
        //The heading arrives only inside the RS-232 air data formats, which the unit ignores without an air data computer
        const headingConfigured = headingSimVar !== null && airdataInterfaced;
        if (headingSimVar !== null && !airdataInterfaced) {
            reader.problems.push("Input.HeadingInput: the heading comes inside the air data of the RS-232 input, so it needs Input.Airdata.IsInterfaced true. The heading stays off.");
        }
        if (!airdataInterfaced && reader.getText("Input.Airdata.BaroSource") !== undefined) {
            reader.problems.push("Input.Airdata.BaroSource: a key of the air data computer without Input.Airdata.IsInterfaced true. The air data computer is off, so the pilot enters the barometer setting.");
        }
        if (!fuelInterfaced) {
            for (const key of FUEL_KEYS) {
                if (reader.getText(`Input.FuelComputer.${key}`) !== undefined) {
                    reader.problems.push(`Input.FuelComputer.${key}: a key of the fuel computer without Input.FuelComputer.IsInterfaced true. The fuel computer is off.`);
                }
            }
        }
        const electricitySimVar = reader.getString("Input.ElectricitySimVar", "").trim();
        let emergencyBatterySimVar = reader.getString("Input.EmergencyBattery.ElectricitySimVar", "").trim();
        if (emergencyBatterySimVar !== "" && electricitySimVar === "") {
            reader.problems.push("Input.EmergencyBattery.ElectricitySimVar: an emergency battery without Input.ElectricitySimVar. The unit follows only its power knob then, so the battery is never used.");
            emergencyBatterySimVar = "";
        } else if (emergencyBatterySimVar === "" && reader.getText("Input.EmergencyBattery.UseBelowVoltage") !== undefined) {
            reader.problems.push("Input.EmergencyBattery.UseBelowVoltage: a key of the emergency battery without Input.EmergencyBattery.ElectricitySimVar. The aircraft has no emergency battery.");
        }
        const settings: KLN89BPlaneSettings = {
            //1-2: the real unit's factory setting is VFR; the default gives an aircraft without the key the full unit
            approval: Approval[reader.getChoice("Approval", APPROVALS, "Approach")],
            //Fictional, as on the KLN 90B: the prefix of every LVar of the unit and the id of its SDK flight planner, so
            //that an aircraft that takes either KLN unit as an attachment reads both by one set of names (#578)
            lvars: lvarNames(this.getName("LVarPrefix", DEFAULT_LVAR_PREFIX)),
            flightPlannerId: this.getName("FlightPlannerId", DEFAULT_FLIGHT_PLANNER_ID),
            input: {
                //Whether an encoding altimeter is connected (install manual, as the KLN 90B's key)
                altimeterInterfaced: reader.getBoolean("Input.AltimeterInterfaced", true),
                //Which indicator's selected course the unit reads; 0 is none. The default is the KLN 90B's
                obsSource: reader.getChoice("Input.ObsSource", OBS_DEVICES, 1),
                airdata: {
                    //Real unit: MNT 1, third page, air data computer yes or no (IM 2-63). Its data come over RS-232 IN, P891
                    //pin 1, fuel/air data format C or D (IM A-1 to A-7)
                    isInterfaced: airdataInterfaced,
                    //Real unit: only RS-232 IN, format D, the barometric setting (IM A-1 to A-7); the other formats have none,
                    //and the pilot enters the baro. Ignored without an air data computer, as the KLN 90B's key
                    baroSource: reader.getChoice("Input.Airdata.BaroSource", BARO_SOURCES, 0),
                },
                //Real unit: the magnetic heading in RS-232 IN, P891 pin 1, fuel/air data format C or D (IM 2-68, A-1 to A-7);
                //the KLN 89 has no ARINC 429. The live flag: SimVarSync switches it with L:KLN90B_HeadingInput, but only
                //with headingConfigured
                headingInput: headingConfigured,
                headingConfigured,
                //Real unit: fictional, the SimVar that stands for the heading source above
                headingSimVar: headingSimVar ?? HEADING_SIMVAR,
                fuelComputer: {
                    //Real unit: MNT 1, second page, fuel management system yes or no (IM 2-62); its data come over RS-232 IN,
                    //P891 pin 1, fuel/air data formats A to D (IM A-1 to A-7). false: the input is unused (IM 2-4)
                    isInterfaced: fuelInterfaced,
                    //Real unit: RS-232 fuel/air data byte 2, the unit of measure: G, I, L, K or B (IM A-1, A-2)
                    unit: reader.getChoice("Input.FuelComputer.Unit", FUEL_UNITS, FuelUnit.GAL),
                    //Real unit: fictional. The fuel computer sends volume or mass; the type only converts the sim's pounds
                    type: reader.getChoice("Input.FuelComputer.Type", FUEL_TYPES, FuelType.AVGAS),
                    //Real unit: MNT 1, second page, whether the system has its own indicator for entering the fuel on board
                    //(IM 2-62). false = format D with asterisks for the fuel on board, so the pilot enters it (IM A-7)
                    fobTransmitted: reader.getBoolean("Input.FuelComputer.FOBTransmitted", true),
                    //Real unit: false = format A, which has no fuel used; formats B, C and D carry it (IM A-1 to A-7)
                    fuelUsedTransmitted: reader.getBoolean("Input.FuelComputer.FuelUsedTransmitted", true),
                    //Real unit: MNT 1, second page, the full fuel quantity of four digits (IM 2-62). The "Full?" of the fuel
                    //on board page offers it. null = the aircraft's FUEL TOTAL CAPACITY, taken at the boot
                    fullFuel: this.getFullFuel("Input.FuelComputer.FullFuel"),
                },
                //Real unit: P892-19 aircraft power, 11 to 33 V DC, against the ground of P892-20, which the power monitor pin
                //measures (IM 1-1, 1-2, 2-7). Fictional: the SimVar that stands for the voltage
                busVoltageSimVar: reader.getNonEmptyString("Input.BusVoltageSimVar", "a SimVar", DEFAULT_BUS_VOLTAGE_SIMVAR),
                //Real unit: MNT 4, the bus monitor's alert voltage, 0 to 33 V, factory 10.0 (IM 2-64)
                busVoltageAlert: this.getNumber("Input.BusVoltageAlert", 0, MAX_BUS_ALERT_VOLTAGE, 10),
                //Real unit: MNT 4, the bus monitor's alert delay, whole seconds 0 to 99, factory 15 (IM 2-64)
                busVoltageAlertDelay: this.getNumber("Input.BusVoltageAlertDelay", 0, MAX_BUS_ALERT_DELAY, 15, true),
                //Real unit: P892-19 aircraft power, 11 to 33 V DC, against the ground of P892-20 (IM 1-1, 2-7). The poll of
                //SimVarSync reads it. A pretty-printed element ends in whitespace, which would hide the index
                electricitySimVar,
                emergencyBattery: {
                    //Real unit: MNT 1, third page, emergency battery yes or no (IM 2-63). A battery of the aircraft that
                    //supplies the unit when the bus is lost, not available from the unit's manufacturer. Fictional: the
                    //SimVar that stands for its power
                    electricitySimVar: emergencyBatterySimVar,
                    //Real unit: MNT 1, third page, "Use Bat", the bus voltage below which the battery is used (IM 2-63)
                    useBelowVoltage: this.getNumber("Input.EmergencyBattery.UseBelowVoltage", 0, MAX_EMERGENCY_BATTERY_VOLTAGE, DEFAULT_EMERGENCY_BATTERY_VOLTAGE),
                },
                //What the navigation engine reads of the switches; inert while the mode is always Leg (spec of session 8a,
                //section 7.1). Session 13 revisits it with OBS mode
                externalSwitches: {legObsSwitchInstalled: false},
            },
            output: {
                //Real unit: P891-19 ALT ALERT, sampled at power-up. Open or driving a Sonalert or a lamp = an output, and the
                //pilot can use the altitude alert; strapped to ground = an input, and the alert functions are disabled (IM
                //2-62, 2-7). The KLN 90B's key of the same name, and its default
                altitudeAlertEnabled: reader.getBoolean("Output.AltitudeAlertEnabled", false),
                //Fictional, as on the KLN 90B: it switches the sim's GPS SimVars, which stand for the unit's outputs
                writeGPSSimVars: reader.getBoolean("Output.WriteGPSSimVars", true),
                //The unit drives no course pointer; inert while the mode is always Leg. Session 13 revisits it
                obsTarget: 0,
                //Real unit: the remote lamps wired to the annunciator outputs, each pulled low to light its lamp (IM 1-3,
                //2-5). false = no lamp on the pin. The outputs are written either way. The KLN 90B's keys, but without its
                //strap rules: the KLN 89's approval comes from MNT 1 (IM 2-62), and its self test lights every lamp (IM 2-68)
                externalAnnunciators: {
                    //Real unit: P891-16
                    msgInstalled: reader.getBoolean("Output.ExternalAnnunciators.MsgInstalled", false),
                    //Real unit: P891-15
                    wptInstalled: reader.getBoolean("Output.ExternalAnnunciators.WptInstalled", false),
                    //Real unit: P891-17, the ARM lamp of the GPS APR switch/annunciator (IM 1-10)
                    armInstalled: reader.getBoolean("Output.ExternalAnnunciators.ArmInstalled", false),
                    //Real unit: P891-18, the ACTV lamp of the GPS APR switch/annunciator (IM 1-10)
                    actvInstalled: reader.getBoolean("Output.ExternalAnnunciators.ActvInstalled", false),
                },
            },
        };

        //IM A-1 to A-7: only format D leaves out the fuel on board (asterisks), and it carries the fuel used of format B, so no
        //fuel computer sends neither. Reported, not corrected, as on the KLN 90B: without the fuel used, the entered fuel on
        //board is not counted down (#619)
        const fuelComputer = settings.input.fuelComputer;
        if (fuelComputer.isInterfaced && !fuelComputer.fobTransmitted && !fuelComputer.fuelUsedTransmitted) {
            reader.problems.push("Input.FuelComputer.FuelUsedTransmitted: a fuel computer that sends no fuel on board (FOBTransmitted false) sends format D, which always carries the fuel used. The entered fuel on board is not counted down.");
        }

        //Real unit: fictional. The runtime overrides start from the panel.xml values, as KLN90BPlaneSettingsParser seeds
        //its own; SimVarSync reads them back. A real installation's wiring does not change in flight. A value that the
        //aircraft or an EFIS has already set stays (#706)
        settings.input.obsSource = seedRuntimeOverride(settings.lvars.OBS_SOURCE, SimVarValueType.Number, settings.input.obsSource);
        settings.output.writeGPSSimVars = !!seedRuntimeOverride(settings.lvars.GPS_SIMVARS, SimVarValueType.Bool, Number(settings.output.writeGPSSimVars));
        //The heading needs the panel.xml's configuration whatever the LVar says, as in SimVarSync
        settings.input.headingInput = !!seedRuntimeOverride(settings.lvars.HEADING_INPUT, SimVarValueType.Bool, Number(headingConfigured)) && headingConfigured;
        const electricityIndex = ELECTRICITY_INDEX.exec(settings.input.electricitySimVar);
        if (electricityIndex !== null) {
            //SimVarSync puts the index into the name before its first read of the power
            seedRuntimeOverride(settings.lvars.ELECTRICITY_INDEX, SimVarValueType.Number, Number(electricityIndex[1]));
        }

        return settings;
    }

    /**
     * A name the sim takes as part of an LVar or as a flight planner id: letters, digits and the underscore, at least
     * one (#578)
     */
    private getName(key: string, defaultValue: string): string {
        const text = this.reader.getText(key)?.trim();
        if (text === undefined) {
            return defaultValue;
        }
        return NAME_PATTERN.test(text) ? text : this.reader.reject(key, text, "a name of letters, digits and _", defaultValue);
    }

    /**
     * true for the default heading SimVar, false or no key for none, or the name of a SimVar, as the KLN 90B's key (#405). A
     * name starts with a letter and has a space or a prefix, so a misspelled boolean like True or 1 is rejected
     * @returns The SimVar, or null without a heading input
     */
    private getHeadingSimVar(key: string): string | null {
        const text = this.reader.getText(key)?.trim();
        if (text === undefined) {
            return null;
        }
        switch (text) {
            case "true":
                return HEADING_SIMVAR;
            case "false":
                return null;
        }
        if (!/^[A-Za-z]/.test(text) || !/[ :]/.test(text) || text.endsWith(":")) {
            this.reader.reject(key, text, "true, false or a SimVar", false);
            return null;
        }
        return text;
    }

    /** A decimal number (or a whole one with `whole`) from min to max, or the default with a problem; absent is the default */
    private getNumber(key: string, min: number, max: number, defaultValue: number, whole: boolean = false): number {
        const text = this.reader.getText(key)?.trim();
        if (text === undefined) {
            return defaultValue;
        }
        const value = (whole ? /^\d+$/ : /^\d+(\.\d+)?$/).test(text) ? Number(text) : NaN;
        if (!(value >= min && value <= max)) {
            return this.reader.reject(key, text, `a ${whole ? "whole " : ""}number from ${min} to ${max}`, defaultValue);
        }
        return value;
    }

    /** A whole number from 0 to 9999, null for no key or a rejected one */
    private getFullFuel(key: string): number | null {
        const text = this.reader.getText(key)?.trim();
        if (text === undefined) {
            return null;
        }
        const value = /^\d+$/.test(text) ? Number(text) : NaN;
        if (!(value <= MAX_FULL_FUEL)) {
            return this.reader.reject(key, text, `a whole number from 0 to ${MAX_FULL_FUEL}`, null, "The aircraft's fuel capacity");
        }
        return value;
    }

}
