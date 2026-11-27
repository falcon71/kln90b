import {describe, expect, it} from 'vitest';
import {VnavAlert} from '../../../kln90b/services/VnavAlert';
import {Vnav, VnavState} from '../../../kln90b/services/Vnav';
import {MessageHandler} from '../../../kln90b/data/MessageHandler';
import {MainPage} from '../../../kln90b/pages/MainPage';
import {Nav4LeftPage, Nav4RightPage} from '../../../kln90b/pages/left/Nav4Page';
import {Nav2Page} from '../../../kln90b/pages/left/Nav2Page';
import {NavPageState} from '../../../kln90b/data/VolatileMemory';
import {PageManager} from '../../../kln90b/pages/PageManager';

/** A page object that passes the instanceof checks without being rendered */
const pageOf = <T extends object>(cls: { prototype: T }): T => Object.create(cls.prototype);

/**
 * VnavAlert with stubs of what it reads. Each test begins from Inactive unless stated: VNAV is armed on NAV 4, so the
 * unit ticks with VNAV inactive first.
 */
function setup() {
    const vnav = {state: VnavState.Inactive, timeToVnav: null as number | null};
    const navState = {vnavAlertDone: false};
    const pages = {left: pageOf(Nav2Page) as object, right: pageOf(Nav2Page) as object};
    const mainPage = Object.create(MainPage.prototype);
    mainPage.getLeftPage = () => pages.left;
    mainPage.getRightPage = () => pages.right;
    const handler = new MessageHandler();
    const alert = new VnavAlert(
        vnav as unknown as Vnav,
        navState as unknown as NavPageState,
        {getCurrentPage: () => mainPage} as unknown as PageManager,
        handler,
    );

    const t = {
        navState, pages, handler,
        texts: (): string[] => handler.getMessages().map(m => m.message.join(' ')),
        /** One calculation tick, then the message handler's; returns the texts on the MSG page */
        tick(state: VnavState, seconds: number | null): string[] {
            vnav.state = state;
            vnav.timeToVnav = seconds;
            alert.tick();
            handler.tick();
            return t.texts();
        },
        armed(seconds: number | null): string[] {
            return t.tick(VnavState.Armed, seconds);
        },
        /** The pilot reads the message */
        read(): void {
            handler.getMessages()[0].seen = true;
            handler.tick();
        },
    };
    t.tick(VnavState.Inactive, null);
    return t;
}

describe('VnavAlert', () => {
    it('posts VNV ALERT when it falls due 90 s before the start, NAV 4 not on screen (5-8, B-4)', () => {
        expect(setup().armed(90)).toEqual(['VNV ALERT']);
    });

    // The manual says about 90 s, so the exact cut-off at 91 s is the code's choice
    it('posts nothing 91 s before the start (characterization)', () => {
        expect(setup().armed(91)).toEqual([]);
    });

    it('posts nothing when NAV 4 is on the left as it falls due, also after NAV 4 is left (#517)', () => {
        const s = setup();
        s.pages.left = pageOf(Nav4LeftPage);
        expect(s.armed(85)).toEqual([]);
        s.pages.left = pageOf(Nav2Page);
        expect(s.armed(80)).toEqual([]);
    });

    it('posts nothing when NAV 4 is on the right as it falls due, also after NAV 4 is left (#517)', () => {
        const s = setup();
        s.pages.right = pageOf(Nav4RightPage);
        expect(s.armed(85)).toEqual([]);
        s.pages.right = pageOf(Nav2Page);
        expect(s.armed(80)).toEqual([]);
    });

    it('keeps a posted alert, unread, when NAV 4 is shown and left again (#517)', () => {
        const s = setup();
        expect(s.armed(80)).toEqual(['VNV ALERT']);
        s.pages.left = pageOf(Nav4LeftPage);
        s.armed(79);
        s.pages.left = pageOf(Nav2Page);
        expect(s.armed(78)).toEqual(['VNV ALERT']);
        expect(s.handler.getMessages()[0].seen).toBe(false);
    });

    it('keeps the alert until read after the descent starts and after VNAV ends (design)', () => {
        const s = setup();
        expect(s.armed(60)).toEqual(['VNV ALERT']);
        expect(s.tick(VnavState.Active, 0)).toEqual(['VNV ALERT']);
        expect(s.tick(VnavState.Inactive, null)).toEqual(['VNV ALERT']);
        s.read();
        expect(s.texts()).toEqual([]);
    });

    it('posts once per arming, also when the time rises above 90 s and falls again (design)', () => {
        const s = setup();
        expect(s.armed(60)).toEqual(['VNV ALERT']);
        s.read();
        expect(s.armed(100)).toEqual([]);
        expect(s.armed(80)).toEqual([]);
    });

    // Vnav.setAngle re-arms synchronously (Vnav.test.ts, "re-arms an armed VNAV at a new angle (5-8, #418)"), so no
    // tick sees VNAV Inactive in between. This shows only that an arming that stays Armed gets one alert.
    it('posts once for an arming that stays Armed across ticks, after the alert was read (#418)', () => {
        const s = setup();
        expect(s.armed(60)).toEqual(['VNV ALERT']);
        s.read();
        expect(s.armed(70)).toEqual([]);
    });

    it('posts again for a new arming after VNAV was inactive (design)', () => {
        const s = setup();
        expect(s.armed(60)).toEqual(['VNV ALERT']);
        s.read();
        s.tick(VnavState.Inactive, null);
        expect(s.armed(60)).toEqual(['VNV ALERT']);
    });

    it('posts at once when armed already inside the 90 s (design)', () => {
        expect(setup().armed(2)).toEqual(['VNV ALERT']);
    });

    it('a flagged tick does not start a new arming after the alert was read (#514, #517)', () => {
        const s = setup();
        expect(s.armed(60)).toEqual(['VNV ALERT']);
        s.read();
        expect(s.armed(null)).toEqual([]);
        expect(s.armed(60)).toEqual([]);
    });

    it('a flagged tick does not clear a skipped alert, NAV 2 later shows nothing (#514, #517)', () => {
        const s = setup();
        s.pages.left = pageOf(Nav4LeftPage);
        expect(s.armed(85)).toEqual([]);
        s.pages.left = pageOf(Nav2Page);
        expect(s.armed(null)).toEqual([]);
        expect(s.armed(60)).toEqual([]);
    });

    it('posts nothing while flagged and posts once the time is back inside the 90 s (#514)', () => {
        const s = setup();
        expect(s.armed(null)).toEqual([]);
        expect(s.navState.vnavAlertDone).toBe(false);
        expect(s.armed(60)).toEqual(['VNV ALERT']);
    });

    it('posts nothing when VNAV goes straight to active (design)', () => {
        expect(setup().tick(VnavState.Active, 0)).toEqual([]);
    });
});
