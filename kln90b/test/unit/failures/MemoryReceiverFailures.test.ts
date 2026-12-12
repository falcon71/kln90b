import {DEFAULT_FLIGHT_PLANNER_ID, DEFAULT_LVARS} from "../../../src/LVars";
import {describe, expect, it} from 'vitest';
import {EventBus} from '@microsoft/msfs-sdk';
import {Failures} from '../../../src/failures/Failures';
import {ReceiverFailureChangedEvents, ReceiverFailureKey} from '@klncore/gps/failures/ReceiverFailureSource';
import {KLN90BFailureSettings} from '../../../src/settings/KLN90BFailureSettings';
import {DataInterface, KLN90PlaneSettings, ObsInterface, RmiInterface} from '../../../src/settings/KLN90BPlaneSettings';
import {clearStatic} from '../../harness/singletons';
import {MemoryReceiverFailures} from '@klncore/testing/gps/MemoryReceiverFailures';

const KEYS: ReceiverFailureKey[] = ['gpsAntenna', 'gpsReceiver', 'gpsJamming', 'gpsSpoofing', 'faultySatellite',
    'rcvrMemory', 'rcvrHardware', 'rcvrInit', 'rcvrEeprom', 'antennaGain'];

function plane(): KLN90PlaneSettings {
    return {
        takeHomeMode: false, basePath: '', debugMode: false, vfrOnly: false,
        lvars: DEFAULT_LVARS,
        flightPlannerId: DEFAULT_FLIGHT_PLANNER_ID,
        input: {
            altimeterInterfaced: true, obsSource: 1, headingInput: false, headingSimVar: '', electricitySimVar: '',
            airdata: {isInterfaced: false, baroSource: 0, interface: DataInterface.RS232},
            obsInterface: ObsInterface.ANALOG, headingInterface: DataInterface.ARINC429,
            fuelComputer: {isInterfaced: false} as KLN90PlaneSettings['input']['fuelComputer'],
            externalSwitches: {legObsSwitchInstalled: false, appArmSwitchInstalled: false},
        },
        output: {
            obsTarget: 0, altitudeAlertEnabled: false, writeGPSSimVars: true, rmiInterface: RmiInterface.OBI, rmiInstalled: false,
            dataInterface: DataInterface.ARINC429,
            externalAnnunciators: {msgInstalled: false, wptInstalled: false, armInstalled: false, actvInstalled: false},
        },
    };
}

/** The real Failures and the double, each on a bus of its own; what each shows is compared */
function harness() {
    clearStatic(KLN90BFailureSettings, 'INSTANCE', false);
    const realBus = new EventBus();
    const settings = KLN90BFailureSettings.getManager(realBus);
    const real = new Failures(realBus, settings, plane());
    const memBus = new EventBus();
    const memory = new MemoryReceiverFailures(memBus);
    const realEvents: unknown[] = [];
    const memEvents: unknown[] = [];
    realBus.getSubscriber<ReceiverFailureChangedEvents>().on("failureChanged").handle(e => realEvents.push({...e}));
    memBus.getSubscriber<ReceiverFailureChangedEvents>().on("failureChanged").handle(e => memEvents.push({...e}));
    return {
        real, memory, memEvents,
        setText: (key: ReceiverFailureKey, text: string) => {
            settings.getSetting(`failure_${key}`).set(text);
            memory.setText(key, text);
        },
        expectSame(key: ReceiverFailureKey) {
            expect(memory.isEffective(key)).toBe(real.isEffective(key));
            expect(memory.values(key)).toEqual(real.values(key));
            expect(memory.text(key)).toBe(settings.getSetting(`failure_${key}`).get());
            expect(memEvents).toEqual(realEvents);
        },
    };
}

describe('MemoryReceiverFailures behaves as Failures does', () => {
    describe.each(KEYS)('%s', key => {
        it('nothing stored', () => {
            const h = harness();
            h.expectSame(key);
            expect(h.memory.isEffective(key)).toBe(false);
        });

        it('fail with values, setValues while active, repair', () => {
            const h = harness();
            h.real.fail(key);
            h.real.setValues(key, {a: 1, b: 2.5});
            h.memory.fail(key, {a: 1, b: 2.5});
            h.expectSame(key);
            expect(h.memory.values(key)).toEqual({a: 1, b: 2.5});
            expect(h.memEvents).toEqual([{key, active: true}]);

            h.real.setValues(key, {c: 3});
            h.memory.setValues(key, {c: 3});
            h.expectSame(key);
            expect(h.memory.values(key)).toEqual({c: 3});

            h.real.repair(key);
            h.memory.repair(key);
            h.expectSame(key);
            expect(h.memEvents).toEqual([{key, active: true}, {key, active: false}]);
        });

        it('fail without values, and a second fail', () => {
            const h = harness();
            h.real.fail(key);
            h.memory.fail(key);
            h.real.fail(key);
            h.memory.fail(key, {x: 9});
            h.expectSame(key);
            expect(h.memEvents.length).toBe(1);
        });

        it('setValues and repair while inactive do nothing and publish nothing', () => {
            const h = harness();
            h.real.setValues(key, {a: 1});
            h.memory.setValues(key, {a: 1});
            h.real.repair(key);
            h.memory.repair(key);
            h.expectSame(key);
            expect(h.memory.isEffective(key)).toBe(false);
            expect(h.memEvents).toEqual([]);
        });

        it.each(['{}', '{"a":4}', 'garbage', '[1]', '7', 'null'])('stored text %s', text => {
            const h = harness();
            h.setText(key, text);
            h.expectSame(key);
            expect(h.memory.isEffective(key)).toBe(true);
            h.real.setValues(key, {a: 1});
            h.memory.setValues(key, {a: 1});
            h.expectSame(key);
            expect(h.memory.values(key)).toEqual({a: 1});
            expect(h.memEvents).toEqual([]);
        });

        it('stored text "" is not active', () => {
            const h = harness();
            h.real.fail(key);
            h.memory.fail(key);
            h.setText(key, "");
            h.expectSame(key);
            expect(h.memory.isEffective(key)).toBe(false);
        });
    });
});
