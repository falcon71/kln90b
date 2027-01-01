import {
    AprModeInhibitedMessage,
    BadGeometryApproachMessage,
    BadGeometryMessage,
    PressGpsAprMessage,
    RaimNotAvailableMessage,
} from '@klncore/data/ReceiverIntegrityMessages';
import {DatabaseOutOfDateMessage} from '@klncore/data/navdata/DatabaseOutOfDateMessage';
import {ArmGPSApproachMessage, IfRequiredSelectObsMessage, PressAltToSetBaroMessage} from '@klncore/data/ApproachMessages';
import {FailureTrigger} from '../../src/failures/FailureTrigger';
import {FailureDetector} from '../../src/failures/FailureDetector';
import {readFileSync} from 'node:fs';
import {ICAO, IcaoValue} from '@microsoft/msfs-sdk';
import {describe, expect, it, onTestFinished, vi} from 'vitest';
import {bootUnit, MINIMAL_PANEL_XML, startUnit} from '../harness/boot';
import {defaultNavdata} from '../harness/fixtures';
import {MemoryFacilityClient} from '@klncore/testing/navdata/MemoryFacilityClient';
import {PropsReadyEvent} from '../../src/KLN90BCore';
import {WelcomePage} from '../../src/pages/WelcomePage';
import {NavCalculator} from '@klncore/data/navdata/NavCalculator';
import {AirspaceAlert} from '@klncore/data/navdata/AirspaceAlert';
import {AreaCompletion} from '@klncore/data/navdata/AreaCompletion';
import {HtAboveAirportAlert} from '../../src/services/HtAboveAirportAlert';
import {AltAlert} from '@klncore/services/AltAlert';
import {VnavAlert} from '../../src/services/VnavAlert';
import {Timers} from '../../src/services/Timers';
import {RollSteeringController} from '../../src/services/RollSteeringController';
import {SignalOutputFillterTick} from '@klncore/services/SignalOutputFillterTick';

const SAMPLE_PANEL_XML = readFileSync('cfg/panel.xml', 'utf8');

/**
 * The members of PageProps, the services bag every page and control receives, as docs/architecture.md (Core 1) lists
 * them, in that order. Sorted for the comparison
 */
const PAGE_PROPS = ['ref', 'bus', 'userSettings', 'planeSettings', 'failures', 'battery', 'failureDetector', 'eepromCalibration', 'sensors', 'raimSeries', 'pageManager', 'messageHandler',
    'hardware', 'memory', 'facilityLoader', 'facilityRepository', 'nearestLists', 'nearestUtils', 'remarksManager',
    'scanLists', 'msa', 'vnav', 'modeController', 'database', 'magvar', 'sidstar', 'pendingCalls'];

// Public contract: cfg/panel.xml is the documented sample that aircraft developers copy (CLAUDE.md, "Public contract
// with aircraft"; the wiki page panel.xml customization), and docs/architecture.md (Core 1) lists what KLN90BCore.init
// builds into PageProps. The sample sets ElectricitySimVar CIRCUIT ON:1, so its circuit is closed, or the unit would
// lose power at the first SimVarSync tick and stop its ticks.
describe('KLN90BCore.init, sample and minimal panel.xml (spec: public contract, docs/architecture.md Core 1)', () => {
    const cases = [
        {name: 'the sample cfg/panel.xml', panelXml: SAMPLE_PANEL_XML},
        {name: 'the minimal panel.xml', panelXml: MINIMAL_PANEL_XML},
    ];

    it.each(cases)('builds every member of PageProps with $name', async ({panelXml}) => {
        const unit = await bootUnit({panelXml, simVars: [{name: 'CIRCUIT ON:1', unit: 'bool', value: true}]});

        expect(Object.keys(unit.props).sort()).toEqual([...PAGE_PROPS].sort());
        const props = unit.props as any;
        const unset = PAGE_PROPS.filter(key => props[key] === undefined || props[key] === null);
        expect(unset).toEqual([]);
    });

    it.each(cases)('starts and runs ten seconds with $name without an error or a console.error', async ({panelXml}) => {
        const unit = await bootUnit({panelXml, simVars: [{name: 'CIRCUIT ON:1', unit: 'bool', value: true}]});

        // Ten seconds, as the title says: ten calculation ticks, and the first SimVarSync tick (above) and the first
        // nearest search have run
        await vi.advanceTimersByTimeAsync(10_000);

        expect(unit.errors).toEqual([]);
        expect(unit.consoleErrors).toEqual([]);
        // Still powered and on a main page (a powered-off unit shows the NullPage, whose name is blank)
        expect(unit.env.sim.get('L:KLN90B_Power', 'bool')).toBe(1);
        expect(unit.props.pageManager.getCurrentPage().leftPageName()).toBe('NAV 2');
    });
});

// docs/architecture.md, Core 2: the calculation tickables run in the order sensors, magvar, the NDB, APT and VOR
// nearest lists, modeController, NavCalculator, airspaceAlert, areaCompletion, HtAboveAirportAlert, AltAlert, Timers, vnav,
// messageHandler, RollSteeringController, and "the order matters"; the signal loop runs SignalOutputFillterTick alone.
// The order is read from the TickController that KLN90BCore.init built; the services in PageProps are compared by
// identity, the others by class.
describe('the order of the calculation tickables (spec, docs/architecture.md Core 2)', () => {
    it('runs the calculation tickables in the documented order', async () => {
        const unit = await bootUnit();
        const p = unit.props;
        // Coupling to a private member: KLN90BCore keeps its TickController in the private
        // field tickManager and exposes no accessor. A rename of the field fails this test with a TypeError, not
        // with a wrong order
        const tickController = (unit.core as any).tickManager;

        const name = (t: unknown): string => {
            const byIdentity: [unknown, string][] = [
                [p.sensors, 'sensors'], [p.raimSeries, 'raimSeries'], [p.magvar, 'magvar'],
                [p.nearestLists.ndbNearestList, 'ndbNearestList'], [p.nearestLists.aptNearestList, 'aptNearestList'],
                [p.nearestLists.vorNearestList, 'vorNearestList'], [p.modeController, 'modeController'],
                [p.vnav, 'vnav'], [p.messageHandler, 'messageHandler'],
            ];
            const known = byIdentity.find(([service]) => service === t);
            if (known !== undefined) return known[1];
            const byClass: [Function, string][] = [
                [NavCalculator, 'NavCalculator'], [AirspaceAlert, 'airspaceAlert'], [AreaCompletion, 'areaCompletion'],
                [HtAboveAirportAlert, 'HtAboveAirportAlert'], [AltAlert, 'AltAlert'], [FailureTrigger, 'FailureTrigger'], [FailureDetector, 'FailureDetector'], [Timers, 'Timers'],
                [RollSteeringController, 'RollSteeringController'],
                [SignalOutputFillterTick, 'SignalOutputFillterTick'], [VnavAlert, 'VnavAlert'],
                [DatabaseOutOfDateMessage, 'DatabaseOutOfDateMessage'], [RaimNotAvailableMessage, 'RaimNotAvailableMessage'], [BadGeometryMessage, 'BadGeometryMessage'],
                [ArmGPSApproachMessage, 'ArmGPSApproachMessage'], [IfRequiredSelectObsMessage, 'IfRequiredSelectObsMessage'],
                [PressAltToSetBaroMessage, 'PressAltToSetBaroMessage'], [BadGeometryApproachMessage, 'BadGeometryApproachMessage'],
                [AprModeInhibitedMessage, 'AprModeInhibitedMessage'], [PressGpsAprMessage, 'PressGpsAprMessage'],
            ];
            return byClass.find(([cls]) => t instanceof cls)?.[1] ?? 'unknown';
        };

        expect(tickController.calcTickables.map(name)).toEqual([
            'sensors', 'raimSeries', 'FailureTrigger', 'FailureDetector', 'magvar', 'ndbNearestList', 'aptNearestList', 'vorNearestList', 'modeController',
            'NavCalculator', 'airspaceAlert', 'areaCompletion', 'HtAboveAirportAlert', 'AltAlert', 'Timers', 'vnav', 'VnavAlert',
            'DatabaseOutOfDateMessage', 'RaimNotAvailableMessage', 'BadGeometryMessage',
            'ArmGPSApproachMessage', 'IfRequiredSelectObsMessage', 'PressAltToSetBaroMessage', 'BadGeometryApproachMessage',
            'AprModeInhibitedMessage', 'PressGpsAprMessage', 'messageHandler',
            'RollSteeringController',
        ]);
        expect(tickController.signalTickables.map(name)).toEqual(['SignalOutputFillterTick']);
        expect(tickController.displayTickables).toEqual([p.pageManager]);
    });
});

// #416: a lookup of the boot that never answers must not leave the Turn-On page frozen. The page's self-test reports it,
// so the page must tick while the boot is still waiting (docs/architecture.md, Core 2).
describe('the Turn-On page during a boot that waits (#416)', () => {
    it('ticks the Turn-On page while the boot waits on its first lookup (#416)', async () => {
        const waypoint = defaultNavdata()[1]; // The VOR ZZV
        const original = MemoryFacilityClient.prototype.getFacility;
        const getFacility = vi.spyOn(MemoryFacilityClient.prototype, 'getFacility');
        onTestFinished(() => getFacility.mockRestore());
        getFacility.mockImplementation(function (this: MemoryFacilityClient, type: any, icao: IcaoValue, ...rest: any[]) {
            if (icao.ident === waypoint.icaoStruct.ident) {
                return new Promise(() => undefined); // The sim's database that never answers
            }
            return (original as any).call(this, type, icao, ...rest);
        } as any);
        const welcomeTick = vi.spyOn(WelcomePage.prototype, 'tick');
        onTestFinished(() => welcomeTick.mockRestore());

        const unit = await startUnit({
            engineRunning: true,
            storage: {activeWaypoint: ICAO.valueToStringV2(waypoint.icaoStruct)},
        });
        let propsReady = false;
        unit.core.bus.getSubscriber<PropsReadyEvent>().on('propsReady').handle(() => propsReady = true);
        await vi.advanceTimersByTimeAsync(1000);

        expect(welcomeTick.mock.calls.length).toBeGreaterThanOrEqual(1);
        // A unit that is force-ready leaves the Turn-On page as soon as its props are ready: it is still on it
        expect(unit.core.pageManager.getCurrentPage()).toBeInstanceOf(WelcomePage);
        expect(propsReady).toBe(false);
        expect(unit.errors).toEqual([]);
    });
});
