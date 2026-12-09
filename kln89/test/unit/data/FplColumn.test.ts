// @vitest-environment happy-dom
import {describe, expect, it} from 'vitest';
import {EventBus} from '@microsoft/msfs-sdk';
import {TimeStamp, TIMEZONES} from '@klncore/data/Time';
import {FlightplanColumnValue} from '@klncore/data/flightplan/FlightplanColumn';
import {columnCells, columnLabel, FPL0_COLUMN, fpl0CellKind, NUMBERED_COLUMN, nextChoice} from '../../../src/data/flightplan/FplColumn';
import {UnitFormat} from '../../../src/data/UnitFormat';
import {KLN89BUserSettings} from '../../../src/settings/KLN89BUserSettings';

function formatOver(km = false): UnitFormat {
    const settings = new KLN89BUserSettings(new EventBus());
    if (km) {
        settings.getSetting('distanceUnit').set('km');
    }
    return new UnitFormat(settings);
}

const NOW = TimeStamp.createTime(18, 35, TIMEZONES[0]);

function value(partial: Partial<FlightplanColumnValue>): FlightplanColumnValue {
    return {dis: null, ete: null, dtkMag: null, ...partial};
}

describe('nextChoice', () => {
    it('steps through the choices and wraps', () => {
        expect(nextChoice(FPL0_COLUMN, 'dis')).toBe('ete');
        expect(nextChoice(FPL0_COLUMN, 'dtk')).toBe('dis');
        expect(nextChoice(NUMBERED_COLUMN, 'dis')).toBe('dtk');
        expect(nextChoice(NUMBERED_COLUMN, 'dtk')).toBe('dis');
    });
});

describe('columnLabel', () => {
    it('names the choices', () => {
        expect(columnLabel('dis', false, 'GST')).toBe('Dis');
        expect(columnLabel('ete', false, 'GST')).toBe('ETE');
        expect(columnLabel('eta', false, 'GST')).toBe('GST');
        expect(columnLabel('dtk', false, 'UTC')).toBe('Dtk');
        expect(columnLabel('dtk', true, 'UTC')).toBe('OBS');
        expect(columnLabel('dis', true, 'UTC')).toBe('Dis');
    });
});

describe('fpl0CellKind', () => {
    //legIdx, activeIdx, isDirectTo, obsMode, flagged, entryFrom, choice
    it('a Direct To off the plan: dashes in Leg mode, blank in OBS mode', () => {
        expect(fpl0CellKind(0, -1, true, false, false, null, 'dis')).toBe('dashes');
        expect(fpl0CellKind(0, -1, true, true, false, null, 'dis')).toBe('blank');
    });

    it('nothing active dashes, also in OBS mode (a Direct To off the plan blanks there)', () => {
        expect(fpl0CellKind(0, -1, false, false, false, null, 'dis')).toBe('dashes');
        expect(fpl0CellKind(0, -1, false, true, false, null, 'dis')).toBe('dashes');
    });

    it('legs before the active leg are blank, even while flagged or beyond entryFrom', () => {
        expect(fpl0CellKind(1, 2, false, false, false, null, 'dis')).toBe('blank');
        expect(fpl0CellKind(1, 2, false, false, true, 1, 'dis')).toBe('blank');
        expect(fpl0CellKind(2, 2, false, false, false, null, 'dis')).toBe('value');
    });

    it('legs from entryFrom on are dashed, those before it show values', () => {
        expect(fpl0CellKind(3, 1, false, false, false, 3, 'dis')).toBe('dashes');
        expect(fpl0CellKind(4, 1, false, false, false, 3, 'dis')).toBe('dashes');
        expect(fpl0CellKind(2, 1, false, false, false, 3, 'dis')).toBe('value');
    });

    it('the active and later legs are dashed while flagged', () => {
        expect(fpl0CellKind(1, 1, false, false, true, null, 'dis')).toBe('dashes');
        expect(fpl0CellKind(2, 1, false, false, true, null, 'ete')).toBe('dashes');
        expect(fpl0CellKind(1, 1, false, false, false, null, 'dis')).toBe('value');
    });

    it('in OBS mode only the active leg has a value, in every choice; the legs after it are blank, not dashed (the trainer, 2026-12-08, follow-up)', () => {
        for (const choice of ['dis', 'ete', 'eta', 'dtk'] as const) {
            expect(fpl0CellKind(1, 1, false, true, false, null, choice)).toBe('value');
            expect(fpl0CellKind(2, 1, false, true, false, null, choice)).toBe('blank');
            expect(fpl0CellKind(7, 1, false, true, false, null, choice)).toBe('blank');
            expect(fpl0CellKind(0, 1, false, true, false, null, choice)).toBe('blank');
        }
    });

    it('Leg mode is unchanged: the legs after the active one have values in every choice, the OBS course is only in OBS mode', () => {
        for (const choice of ['dis', 'ete', 'eta', 'dtk'] as const) {
            expect(fpl0CellKind(1, 1, false, false, false, null, choice)).toBe('value');
            expect(fpl0CellKind(2, 1, false, false, false, null, choice)).toBe('value');
            expect(fpl0CellKind(0, 1, false, false, false, null, choice)).toBe('blank');
        }
    });

    it('the active leg of OBS mode still dashes while flagged', () => {
        expect(fpl0CellKind(1, 1, false, true, true, null, 'dis')).toBe('dashes');
        expect(fpl0CellKind(2, 1, false, true, true, null, 'dis')).toBe('blank');
    });
});

describe('columnCells', () => {
    it('dis is whole units, right aligned', () => {
        expect(columnCells('dis', 'value', value({dis: 17.9}), formatOver(), NOW)).toBe('   18');
        expect(columnCells('dis', 'value', value({dis: 17.9}), formatOver(true), NOW)).toBe('   33');
        expect(columnCells('dis', 'value', value({dis: 1006}), formatOver(), NOW)).toBe(' 1006');
    });

    it('ete is NAV 1\'s text, dashed for none', () => {
        expect(columnCells('ete', 'value', value({ete: 3780}), formatOver(), NOW)).toBe(' 1:03');
        expect(columnCells('ete', 'value', value({ete: null}), formatOver(), NOW)).toBe('--:--');
    });

    it('eta is the zone time plus the ETE', () => {
        expect(columnCells('eta', 'value', value({ete: 240}), formatOver(), NOW)).toBe(' 1839');
        expect(columnCells('eta', 'value', value({ete: null}), formatOver(), NOW)).toBe(' ----');
    });

    it('dtk is the course with the degree sign', () => {
        expect(columnCells('dtk', 'value', value({dtkMag: 93.4}), formatOver(), NOW)).toBe('  93\u00B0');
        expect(columnCells('dtk', 'value', value({dtkMag: 270}), formatOver(), NOW)).toBe(' 270\u00B0');
    });

    it('eta pads the hour before 10:00 and wraps past midnight', () => {
        expect(columnCells('eta', 'value', value({ete: 120}), formatOver(), TimeStamp.createTime(7, 5, TIMEZONES[0]))).toBe(' 0707');
        expect(columnCells('eta', 'value', value({ete: 3600}), formatOver(), TimeStamp.createTime(23, 30, TIMEZONES[0]))).toBe(' 0030');
    });

    it('eta is dashed where the ETE is dashed by 100 hours', () => {
        expect(columnCells('eta', 'value', value({ete: 360000}), formatOver(), NOW)).toBe(' ----');
        expect(columnCells('ete', 'value', value({ete: 360000}), formatOver(), NOW)).toBe('--:--');
    });

    it('a missing figure of a value cell is dashed', () => {
        expect(columnCells('dtk', 'value', value({dtkMag: null}), formatOver(), NOW)).toBe(' ----');
        expect(columnCells('dis', 'value', value({dis: null}), formatOver(), NOW)).toBe(' ----');
        expect(columnCells('dis', 'value', null, formatOver(), NOW)).toBe(' ----');
        expect(columnCells('ete', 'value', null, formatOver(), NOW)).toBe('--:--');
    });

    it('dashes are four dashes, and for the ETE five with the colon', () => {
        for (const choice of ['dis', 'eta', 'dtk'] as const) {
            expect(columnCells(choice, 'dashes', null, formatOver(), NOW)).toBe(' ----');
        }
        expect(columnCells('ete', 'dashes', null, formatOver(), NOW)).toBe('--:--');
    });

    it('blank is five blanks', () => {
        expect(columnCells('dtk', 'blank', value({dtkMag: 93}), formatOver(), NOW)).toBe('     ');
    });
});
