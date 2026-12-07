import {afterEach, beforeEach, describe, expect, it} from 'vitest';
import {EventBus, Facility, ICAO, UserFacility, UserFacilityType} from '@microsoft/msfs-sdk';
import {KLNFacilityRepository} from '@klncore/data/navdata/KLNFacilityRepository';
import {clearStatic} from '@klncore/testing/sim/staticCaches';
import {USER_WAYPOINT} from '@klncore/data/navdata/IcaoBuilder';
import {MAX_USER_WAYPOINTS} from '../../../src/settings/KLN89BUserWaypoints';
import {lowestFreeUsrIdent} from '../../../src/data/UserWaypointCreation';

/*
 * The default ident of the Save page of NAV 2: the lowest free USR01 to USR99 (the KLN 89 trainer, 2026-12-06,
 * docs/kln89-trainer-data/2026-12-06/report-session-8b-nav.md, question 1 c; design of session 8b, section 8.2).
 */

function userWaypoint(ident: string): UserFacility {
    const icaoStruct = ICAO.value('U', USER_WAYPOINT, '', ident);
    return {
        icao: ICAO.valueToStringV2(icaoStruct), icaoStruct, name: '', lat: 47, lon: 8, region: USER_WAYPOINT, city: '',
        isTemporary: false, userFacilityType: UserFacilityType.LAT_LONG,
    };
}

/** A VOR of the ident in the repository, as the KLN 90B's user VORs are: no user waypoint */
function vor(ident: string): Facility {
    const icaoStruct = ICAO.value('V', 'LS', '', ident);
    return {icao: ICAO.valueToStringV2(icaoStruct), icaoStruct, name: '', lat: 47, lon: 8, region: 'LS', city: ''};
}

describe('lowestFreeUsrIdent', () => {
    let repo: KLNFacilityRepository;

    beforeEach(() => {
        clearStatic(KLNFacilityRepository, 'INSTANCE', false);
        repo = KLNFacilityRepository.getRepository(new EventBus(), MAX_USER_WAYPOINTS);
    });

    afterEach(() => {
        clearStatic(KLNFacilityRepository, 'INSTANCE', false);
    });

    it('is USR01 with no user waypoint (the trainer)', () => {
        expect(lowestFreeUsrIdent(repo)).toBe('USR01');
    });

    it('is USR02 with USR01 and USR03 stored (the trainer)', () => {
        repo.add(userWaypoint('USR01'));
        repo.add(userWaypoint('USR03'));
        expect(lowestFreeUsrIdent(repo)).toBe('USR02');
    });

    it('is USR04 with USR01 to USR03 stored (the trainer)', () => {
        repo.add(userWaypoint('USR01'));
        repo.add(userWaypoint('USR02'));
        repo.add(userWaypoint('USR03'));
        expect(lowestFreeUsrIdent(repo)).toBe('USR04');
    });

    it('is USR01 again after USR01 was removed (the trainer)', () => {
        const usr01 = userWaypoint('USR01');
        repo.add(usr01);
        repo.add(userWaypoint('USR02'));
        repo.remove(usr01);
        expect(lowestFreeUsrIdent(repo)).toBe('USR01');
    });

    it('counts only user waypoints: a VOR USR01 leaves USR01 free (design 8.2)', () => {
        repo.add(vor('USR01'));
        expect(lowestFreeUsrIdent(repo)).toBe('USR01');
    });

    it('is USR10 with USR01 to USR09 stored: two digits, zero padded (characterization)', () => {
        for (let i = 1; i <= 9; i++) {
            repo.add(userWaypoint(`USR0${i}`));
        }
        expect(lowestFreeUsrIdent(repo)).toBe('USR10');
    });

    it('is USR99 with only it free, and null with all 99 taken (a call of the design, section 8.2)', () => {
        for (let i = 1; i <= 98; i++) {
            repo.add(userWaypoint(`USR${String(i).padStart(2, '0')}`));
        }
        expect(lowestFreeUsrIdent(repo)).toBe('USR99');
        repo.add(userWaypoint('USR99'));
        expect(lowestFreeUsrIdent(repo)).toBeNull();
    });
});
