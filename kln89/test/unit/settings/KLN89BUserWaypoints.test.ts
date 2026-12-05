import {describe, expect, it} from 'vitest';
import {MAX_USER_WAYPOINTS} from '../../../src/settings/KLN89BUserWaypoints';

describe('MAX_USER_WAYPOINTS', () => {
    it('is the 500 user waypoints of the KLN 89 (2-3, 2-8)', () => {
        expect(MAX_USER_WAYPOINTS).toBe(500);
    });
});
