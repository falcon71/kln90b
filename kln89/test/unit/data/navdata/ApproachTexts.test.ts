import {describe, expect, it} from 'vitest';
import {AirportFacility, ApproachProcedure, Procedure} from '@microsoft/msfs-sdk';
import {KLNFixType, KLNLegType} from '@klncore/data/flightplan/Flightplan';
import {
    approachHeaderName,
    approachListName,
    approachSuffix,
    KLN89B_PROCEDURE_NAMES,
    sidStarSelectionHeader,
} from '../../../../src/data/navdata/ApproachTexts';

function app(approachType: ApproachType, runwayNumber: number, designator: RunwayDesignator, suffix = ''): ApproachProcedure {
    return {
        approachType,
        runwayNumber,
        runwayDesignator: designator,
        runway: runwayNumber === 0 ? '' : String(runwayNumber),
        approachSuffix: suffix,
    } as unknown as ApproachProcedure;
}

function airport(ident: string): AirportFacility {
    return {icaoStruct: {ident}} as unknown as AirportFacility;
}

const NONE = RunwayDesignator.RUNWAY_DESIGNATOR_NONE;

describe('the KLN 89 approach names', () => {
    it('lists an approach with its type in 6 cells and its runway', () => {
        expect(approachListName(app(ApproachType.APPROACH_TYPE_NDB, 23, NONE))).toBe('NDB   23');
        expect(approachListName(app(ApproachType.APPROACH_TYPE_VORDME, 12, NONE))).toBe('VOR/D 12');
        expect(approachListName(app(ApproachType.APPROACH_TYPE_RNAV, 5, NONE))).toBe('RNAV  05');
        expect(approachListName(app(ApproachType.APPROACH_TYPE_NDBDME, 35, NONE))).toBe('NDB/D 35');
        expect(approachListName(app(ApproachType.APPROACH_TYPE_GPS, 12, RunwayDesignator.RUNWAY_DESIGNATOR_RIGHT))).toBe('GPS   12R');
        expect(approachListName(app(ApproachType.APPROACH_TYPE_VOR, 9, NONE))).toBe('VOR   09');
    });

    it('shows no suffix letter for an approach with a runway', () => {
        expect(approachListName(app(ApproachType.APPROACH_TYPE_RNAV, 17, RunwayDesignator.RUNWAY_DESIGNATOR_LEFT, 'X'))).toBe('RNAV  17L');
    });

    it('lists a circling approach with a hyphen and its letter', () => {
        expect(approachListName(app(ApproachType.APPROACH_TYPE_VOR, 0, NONE, 'A'))).toBe('VOR-  A');
        expect(approachListName(app(ApproachType.APPROACH_TYPE_NDB, 0, NONE, 'B'))).toBe('NDB-  B');
        //The DME forms are a call of session 18 (no trainer reading)
        expect(approachListName(app(ApproachType.APPROACH_TYPE_VORDME, 0, NONE, 'A'))).toBe('VOR/D-A');
        expect(approachListName(app(ApproachType.APPROACH_TYPE_NDBDME, 0, NONE, 'B'))).toBe('NDB/D-B');
    });

    it('writes the header with the runway in 5 cells and the airport', () => {
        expect(approachHeaderName(app(ApproachType.APPROACH_TYPE_NDB, 23, NONE), airport('KUGN'))).toBe('NDB   23   KUGN');
        expect(approachHeaderName(app(ApproachType.APPROACH_TYPE_VORDME, 12, NONE), airport('KAUW'))).toBe('VOR/D 12   KAUW');
        expect(approachHeaderName(app(ApproachType.APPROACH_TYPE_RNAV, 5, NONE), airport('KUGN'))).toBe('RNAV  05   KUGN');
        expect(approachHeaderName(app(ApproachType.APPROACH_TYPE_NDB, 1, RunwayDesignator.RUNWAY_DESIGNATOR_LEFT), airport('KMKE'))).toBe('NDB   01L  KMKE');
        expect(approachHeaderName(app(ApproachType.APPROACH_TYPE_VOR, 0, NONE, 'A'), airport('KUGN'))).toBe('VOR-  A    KUGN');
        expect(approachHeaderName(app(ApproachType.APPROACH_TYPE_VORDME, 0, NONE, 'A'), airport('KAUW'))).toBe('VOR/D-A    KAUW');
        expect(approachHeaderName(app(ApproachType.APPROACH_TYPE_NDBDME, 0, NONE, 'B'), airport('KUGN'))).toBe('NDB/D-B    KUGN');
    });

    it('throws for a type that is never listed', () => {
        expect(() => approachListName(app(ApproachType.APPROACH_TYPE_ILS, 5, NONE))).toThrow();
    });

    it('gives the small letter of each approach fix type', () => {
        expect(approachSuffix(KLNFixType.IAF)).toBe('i');
        expect(approachSuffix(KLNFixType.FAF)).toBe('f');
        expect(approachSuffix(KLNFixType.MAP)).toBe('m');
        expect(approachSuffix(KLNFixType.MAHP)).toBe('h');
        expect(approachSuffix(undefined)).toBe('');
    });

    it('names procedures and approaches for the core', () => {
        expect(KLN89B_PROCEDURE_NAMES.procedureName({name: 'TRUDO1'} as Procedure, KLNLegType.STAR)).toBe('TRUDO1-STAR');
        expect(KLN89B_PROCEDURE_NAMES.procedureName({name: 'ABC2'} as Procedure, KLNLegType.SID)).toBe('  ABC2-SID');
        expect(KLN89B_PROCEDURE_NAMES.approachName(app(ApproachType.APPROACH_TYPE_NDB, 23, NONE), airport('KUGN'))).toBe('NDB   23   KUGN');
    });

    it('names a SID or STAR cut to six and right-aligned in six cells', () => {
        const name = (n: string, type: KLNLegType) => KLN89B_PROCEDURE_NAMES.procedureName({name: n} as Procedure, type);
        expect(name('TRUDO1', KLNLegType.STAR)).toBe('TRUDO1-STAR');
        expect(name('PORTE9', KLNLegType.SID)).toBe('PORTE9-SID');
        expect(name('AQN4', KLNLegType.STAR)).toBe('  AQN4-STAR');
        expect(name('ABCDEFG1', KLNLegType.SID)).toBe('ABCDEF-SID');
    });

    it('writes row 0 of a SID or STAR step with the name in 12 cells and the airport in 4', () => {
        expect(sidStarSelectionHeader('TRUDO1-STAR', airport('KMKE'))).toBe('TRUDO1-STAR KMKE');
        expect(sidStarSelectionHeader('PORTE9-SID', airport('KSFO'))).toBe('PORTE9-SID  KSFO');
        expect(sidStarSelectionHeader('PORTE9-SID', airport('C29'))).toBe('PORTE9-SID  C29 ');
    });
});
