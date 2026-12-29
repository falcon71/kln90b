import {describe, expect, it, vi} from 'vitest';
import {airport} from '@klncore/testing/navdata/builders';
import {bootUnit, HeadlessUnit} from '../../harness/boot';
import {Screen} from '../../harness/render/screen';
import {EVT_CLR, EVT_R_INNER_RIGHT} from '../../../src/HEvents';

/**
 * A page type comes back on the page of it that was viewed last (3-12). The guide does not say whether a waypoint page
 * shown for approval counts; in the KLN 89 trainer it does, however the approval ends (2026-12-29, #692), and the KLN 90B
 * follows it (the maintainer, 2026-12-29). Only APT has several pages among the waypoint types (3-13)
 */

const right = () => Screen.read().status().right;

/** The right side on the APT page given, then on NAV 1 unless it stays there; the approval of KBBB for TRI 3 on the left */
async function approval(aptPage: string, stays = false): Promise<HeadlessUnit> {
    const unit = await bootUnit({
        facilities: [airport('KAAA', 47.2, 10.5), airport('KBBB', 47.3, 10.6)], position: {lat: 46.8, lon: 10.5},
    });
    await unit.panel.selectPage('R', aptPage);
    if (!stays) {
        await unit.panel.selectPage('R', 'NAV 1');
    }
    await unit.panel.selectPage('L', 'TRI 3');
    await unit.panel.cursor('L');
    await unit.panel.enterIdent('L', 'KBBB');
    await unit.panel.ent();
    expect(right()).toBe('APT 1'); // Precondition
    return unit;
}

describe('the page APT comes back on after an airport was shown for approval (#692)', () => {
    it.each([
        ['on APT 1', 0, 'APT 1'],
        ['turned to APT 2', 1, 'APT 2'],
    ])('is the approval\'s, %s, when it was approved', async (_, clicks, expected) => {
        const unit = await approval('APT 5');
        await unit.panel.inner('R', clicks);
        await unit.panel.ent();
        expect(right()).toBe('NAV 1');
        await unit.panel.outer('R', 1);
        expect(right()).toBe(expected);
        expect(Screen.read().rows('R')[0]).toBe(' KAAA      '); // the type's own airport
        await unit.panel.inner('R', 1); // the knob goes on from there
        expect(right()).toBe(expected === 'APT 1' ? 'APT 2' : 'APT+3');
        expect(unit.errors).toEqual([]);
    });

    it('is the approval\'s when it was rejected with CLR', async () => {
        const unit = await approval('APT 5');
        await unit.panel.clr();
        expect(right()).toBe('NAV 1');
        await unit.panel.outer('R', 1);
        expect(right()).toBe('APT 1');
    });

    it('is the approval\'s when the right outer knob closed it', async () => {
        const unit = await approval('APT 5');
        await unit.panel.outer('R', 1); // closes the approval and turns NAV 1 on to APT
        expect(right()).toBe('APT 1');
        expect(Screen.read().rows('R')[0]).toBe(' KAAA      ');
    });

    it('is the APT page beneath once that one shows again', async () => {
        const unit = await approval('APT 5', true);
        await unit.panel.ent();
        expect(right()).toBe('APT 5');
        await unit.panel.outer('R', 1);
        await unit.panel.outer('R', -1);
        expect(right()).toBe('APT 5');
        await unit.panel.inner('R', 1);
        expect(right()).toBe('APT 6');
    });

    // NAV 4 beside the ALT page is no page the right side was turned to. APT 5 beneath, since NAV 1 there would count again
    it('is NAV 1 for NAV after NAV 4 showed beside the ALT page', async () => {
        const unit = await approval('APT 5', true);
        await unit.panel.clr();
        await unit.panel.alt();
        expect(Screen.read().rows('R')[0]).toContain('VNV'); // Precondition: NAV 4
        await unit.panel.alt();
        expect(right()).toBe('APT 5');
        await unit.panel.outer('R', -1);
        expect(right()).toBe('NAV 1');
    });

    it('is the APT page beneath also for a knob in the same display tick as the CLR that uncovers it', async () => {
        const unit = await approval('APT 5', true);
        unit.send(EVT_CLR);
        unit.send(EVT_R_INNER_RIGHT);
        await vi.advanceTimersByTimeAsync(1000);
        expect(right()).toBe('APT 6');
    });

    it('is the approval\'s when the Direct To puts NAV 1 in the place of the APT page beneath', async () => {
        const unit = await bootUnit({
            facilities: [airport('KAAA', 47.2, 10.5), airport('KBBB', 47.3, 10.6)], position: {lat: 46.8, lon: 10.5},
        });
        await unit.panel.selectPage('L', 'TRI 3');
        await unit.panel.selectPage('R', 'APT 5');
        await unit.panel.dct();
        await unit.panel.enterIdent('L', 'KBBB');
        await unit.panel.ent();
        expect(right()).toBe('APT 1');
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);
        expect(right()).toBe('NAV 1');
        await unit.panel.outer('R', 1);
        expect(right()).toBe('APT 1');
        expect(unit.errors).toEqual([]);
    });
});
