import {clearStatic, clearStaticCaches} from '@klncore/testing/sim/staticCaches';
import {KLNFacilityRepository} from '../../src/data/navdata/KLNFacilityRepository';
import {KLN90BUserWaypointsSettings} from '../../src/settings/KLN90BUserWaypoints';
import {KLN90BUserFlightplansSettings} from '../../src/settings/KLN90BUserFlightplans';
import {KLN90BUserRemarkSettings} from '../../src/settings/KLN90BUserRemarkSettings';
import {KLN90BFailureSettings} from '../../src/settings/KLN90BFailureSettings';
import {KLN90BEepromSettings} from '../../src/settings/KLN90BEepromSettings';

export {clearStatic};

/**
 * Clears the singletons a booted unit creates, so the next bootUnit builds fresh ones on its own bus. The SDK's own caches
 * are cleared by clearStaticCaches.
 */
export function resetSingletons(required: boolean): void {
    clearStatic(KLNFacilityRepository, 'INSTANCE', required);
    clearStatic(KLN90BUserWaypointsSettings, 'INSTANCE', required);
    clearStatic(KLN90BUserFlightplansSettings, 'INSTANCE', required);
    clearStatic(KLN90BUserRemarkSettings, 'INSTANCE', required);
    clearStatic(KLN90BFailureSettings, 'INSTANCE', required);
    clearStatic(KLN90BEepromSettings, 'INSTANCE', required);
    clearStaticCaches();
}
