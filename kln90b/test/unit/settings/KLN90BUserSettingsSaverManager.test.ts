import {describe, expect, it} from 'vitest';
import {EventBus} from '@microsoft/msfs-sdk';
import {KLN90BUserSettings} from '../../../src/settings/KLN90BUserSettings';
import {KLN90BSettingSaveManager} from '../../../src/settings/KLN90BUserSettingsSaverManager';
import {simEnv} from '../../harness/sim/install';

// Persisted user data, CLAUDE.md "Public contract with aircraft" ("Persisted user data": setting keys are never
// renamed or repurposed, users keep their data across versions) and docs/architecture.md Core 7: every key that
// `KLN90BSettingSaveManager.save` writes, with its default. Users' saved profiles are keyed by these names, so a
// rename or a changed default loses or changes what they stored.
//
// An exact pin on purpose: adding, renaming or removing a key, or changing a default, has to touch this list. #92 added
// the remark slots rmk10 to rmk99 (3-47: the remarks of 100 airports).
const PREFIX = 'persistent-setting.KLN TEST.profile_1.';

const DEFAULTS: Record<string, unknown> = {
    welcome1: ' '.repeat(23),
    welcome2: ' '.repeat(23),
    welcome3: ' '.repeat(23),
    welcome4: ' '.repeat(23),
    powercycles: 0,
    totalTime: 0,
    timezone: 0,
    barounit: true,
    barosetting: 29.92,
    lastLatitude: 0,
    lastLongitude: 0,
    lastAlmanacDownload: 0,
    lastEphemeris: '',
    clockOffset: 0, // #461
    nearestAptSurface: true,
    nearestAptMinRunwayLength: 1000,
    activeWaypoint: '',
    airspaceAlertEnabled: true,
    airspaceAlertBuffer: 500,
    altAlertVolume: 99,
    altAlertEnabled: false, // #259
    altAlertWarn: 300, // #259
    htAboveAptEnabled: false,
    htAboveAptOffset: 800,
    turnAnticipation: true,
    nav5MapOrientation: 0,
    nav5MapRange: 40,
    superNav5MapOrientation: 0,
    superNav5MapRange: 40,
    superNav5Field1: 0,
    superNav5Field2: 0,
    superNav5Field3: 0,
    superNav5Vor: 0,
    superNav5Ndb: false,
    superNav5Apt: false,
    flightTimer: false,
    fastGpsAcquisition: true,
    cal12IndicatedAltitude: 0,
    cal12Barometer: 29.92,
    cal1SAT: 0,
    cal2Cas: 0,
    cal2TAT: 0,
    cal3Tas: 0,
    cal3HeadingMag: 0,
    cal4GS: 0,
    cal4Fpm: 0,
    cal4Angle: 0,
    cal5TempC: 0,
    cal5TempF: 32,
    cal5SpeedKt: 0,
    cal5SpeedMph: 0,
    triTas: 150, // #192
    triWindDirTrue: 0, // #192
    triWindSpeed: 0, // #192
    triFuelFlow: 0, // #192
    triReserve: 0, // #192
    tri5Fpl: 0, // #192
    othReserve: 0, // #192
    fuelOnBoard: 0, // #530
    fuelUsedSample: -1, // #530, none yet
    aptPageWpt: '', // #192
    vorPageWpt: '', // #192
    ndbPageWpt: '', // #192
    intPageWpt: '', // #192
    supPageWpt: '', // #192
    tri1To: '', // #192
    tri3From: '', // #192
    tri3To: '', // #192
    userDataFormat: 2, // #575: V2 is the only format
};

describe('persisted user setting keys', () => {
    it('saves every key under persistent-setting.<ATC MODEL>.profile_1 with its default', () => {
        // The unit stage has no teardown, and autosave never stores a default, so the save manager is asked for all
        const data = simEnv().storage.data;
        data.clear();
        const bus = new EventBus();
        const manager = new KLN90BSettingSaveManager(bus, new KLN90BUserSettings(bus));

        manager.save('KLN TEST.profile_1');

        const expected: Record<string, string> = {};
        for (const [name, value] of Object.entries(DEFAULTS)) {
            expected[PREFIX + name] = JSON.stringify(value);
        }
        // 250 user waypoint slots (docs/architecture.md Core 7), FPL 0 to FPL 25 and the remark slots, empty
        for (let i = 0; i < 250; i++) expected[`${PREFIX}wpt${i}`] = '""';
        for (let i = 0; i <= 25; i++) expected[`${PREFIX}fpl${i}`] = '""';
        for (let i = 0; i < 100; i++) expected[`${PREFIX}rmk${i}`] = '""';
        // #562: the format of the remark slots, 0 = the ident format of the versions before
        expected[`${PREFIX}remarkFormat`] = '0';
        // The failure simulation (#458): the MTBF in hours, off, and one text for each failure, empty = working
        expected[`${PREFIX}failureMtbf`] = '0';
        // The internal battery (#461): its charge in percent and the sim date of the last session, 0 = never run
        expected[`${PREFIX}batteryHealth`] = '100';
        expected[`${PREFIX}batteryDate`] = '0';
        for (const key of ['arinc429Out', 'rs232Out', 'rmiOutput', 'obsResolver', 'rs232In', 'rs232Data', 'airdata429', 'altitude', 'eeprom', 'superflag', 'msgBulb', 'wptBulb', 'armBulb', 'actvBulb', 'msgWiring', 'wptWiring', 'armWiring', 'actvWiring', 'msgDriver', 'wptDriver', 'armDriver', 'actvDriver', 'gpsAntenna', 'gpsReceiver', 'gpsJamming', 'gpsSpoofing', 'faultySatellite', 'battery', 'rcvrMemory', 'rcvrHardware', 'rcvrInit', 'rcvrEeprom', 'antennaGain']) expected[`${PREFIX}failure_${key}`] = '""';
        // The unit's EEPROM (#459): the CRT centering and the D-bar calibration points, 0 = not drawn yet
        for (const key of ['eepromCrtCenterX', 'eepromCrtCenterY', 'eepromDbarCalPlus', 'eepromDbarCalMinus']) expected[`${PREFIX}${key}`] = '0';

        expect(Object.fromEntries(data)).toEqual(expected);
    });
});
