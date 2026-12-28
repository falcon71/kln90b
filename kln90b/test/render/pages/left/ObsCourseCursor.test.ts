import {describe, expect, it, vi} from 'vitest';
import {HeadlessUnit} from '../../../harness/boot';
import {bootOnStandardRoute} from '../../../harness/worldBoot';
import {Screen} from '../../../harness/render/screen';
import {showSuperNav5, SuperNav5} from '../../../harness/render/superNav5';
import {NavMode} from '../../../../src/data/VolatileMemory';
import type {MainPage} from '../../../../src/pages/MainPage';
import type {SuperNav5Page} from '../../../../src/pages/left/SuperNav5Page';
import {SuperNav5Field2} from '../../../../src/settings/KLN90BUserSettings';

// The cursor on the OBS course of NAV 3, MOD 2 and Super NAV 5 when the unit begins to read the course from the indicator
// (5-35: it is set there then). The cursor stays, on a course that can no longer be turned on the unit (the KLN 89 trainer,
// 2026-12-28; the maintainer, 2026-12-28: this unit follows it, #675). The indicator can be read while the GPS is the
// aircraft's navigation source, so the switch from NAV to GPS brings it about

/** OBS mode on the standard route, the course entered on the unit: the indicator shows another source */
async function obsMode(): Promise<HeadlessUnit> {
    const unit = await bootOnStandardRoute();
    unit.env.sim.set('GPS DRIVES NAV1', 'bool', false);
    unit.env.sim.set('Nav OBS:1', 'degrees', 300);
    await vi.advanceTimersByTimeAsync(1000);
    await unit.panel.obsMode();
    expect(unit.props.memory.navPage.navmode).toBe(NavMode.ENR_OBS); // Precondition
    return unit;
}

/** The GPS drives the indicator, or no longer does; the sensors read it in the next calculation tick */
async function setReadable(unit: HeadlessUnit, readable: boolean): Promise<void> {
    unit.env.sim.set('GPS DRIVES NAV1', 'bool', readable);
    await vi.advanceTimersByTimeAsync(1000);
    expect(unit.props.modeController.isObsReadFromIndicator()).toBe(readable); // Precondition
}

interface ObsPage {
    page: string;
    /** Shows the page in OBS mode, with the cursor on the course */
    open: (unit: HeadlessUnit) => Promise<void>;
    /** The row of the course */
    row: () => string;
    /** The text under the cursor, null with the cursor off */
    focused: (unit: HeadlessUnit) => string | null;
    /** The course can be entered on the unit; `course` has three digits */
    entered: (course: string) => string;
    /** The course is read from the indicator */
    read: (course: string) => string;
    /** The field to the right of the course and the one to the left; null where the page ends */
    right: string | null;
    left: string | null;
    /** Where CRSR puts the cursor while the course is read; null when it has no field to go to */
    start: string | null;
    /** Where the cursor goes when OBS mode ends; on MOD 2 with the next key only, a click that turns the scale there */
    afterObs: string | null;
}

function leftFocused(unit: HeadlessUnit): string | null {
    return Screen.read().status().left === 'CRSR' ? unit.panel.focused('L').text : null;
}

const PAGES: ObsPage[] = [{
    page: 'NAV 3',
    open: async unit => {
        await unit.panel.selectPage('L', 'NAV 3');
        await unit.panel.cursor('L');
    },
    row: () => Screen.read().rows('L')[1],
    focused: leftFocused,
    entered: course => `OBS:   ${course}°`,
    read: course => `OBS    ${course}°`,
    right: null, left: null, start: null, afterObs: null,
}, {
    page: 'MOD 2',
    open: unit => unit.panel.cursor('L'),
    row: () => Screen.read().rows('L')[3],
    focused: leftFocused,
    entered: course => `OBS:${course}°   `,
    read: course => `OBS ${course}°   `,
    right: '5.00', left: null, start: '5.00', afterObs: '0.30',
}, {
    page: 'Super NAV 5',
    open: async unit => {
        await showSuperNav5(unit);
        await unit.panel.cursor('L');
        await unit.panel.outer('L', -2); // The scale, field 3, the course
    },
    row: () => SuperNav5.read().left[5],
    focused: () => SuperNav5.focused()[0] ?? null,
    // #396: a colon without a degree sign while the course can be entered
    entered: course => `Ù:${course}`,
    read: course => `Ù${course}°`,
    right: ' TK   ', left: 'DTK   ', start: '40  ', afterObs: ' TK   ',
}];

describe.each(PAGES)('the OBS course of $page, read from the indicator under the cursor (#675)', p => {
    /** The cursor on the course, which has become readable, 300 on the indicator */
    async function onReadCourse(): Promise<HeadlessUnit> {
        const unit = await obsMode();
        await p.open(unit);
        expect(p.row()).toBe(p.entered('051')); // Preconditions
        expect(p.focused(unit)).toMatch(/^051/);

        await setReadable(unit, true);
        return unit;
    }

    const expectOnCourse = (unit: HeadlessUnit): void => {
        expect(p.row()).toBe(p.read('300'));
        expect(p.focused(unit)).toBe('300°');
    };

    it('keeps the cursor on the course, which shows the value of the indicator', async () => {
        const unit = await onReadCourse();

        expectOnCourse(unit);
        unit.env.sim.set('Nav OBS:1', 'degrees', 299);
        await vi.advanceTimersByTimeAsync(1000);
        expect(p.row()).toBe(p.read('299'));
        expect(p.focused(unit)).toBe('299°');
        expect(unit.errors).toEqual([]);
    });

    it('takes the inner knob and changes nothing', async () => {
        const unit = await onReadCourse();
        const setObs = vi.spyOn(unit.props.modeController, 'setObsOnUnit');
        const page = (unit.props.pageManager.getCurrentPage() as MainPage).getLeftPage();

        for (const click of [1, 1, -1, -1, -1]) {
            await unit.panel.inner('L', click);
            expectOnCourse(unit);
        }

        expect(setObs).not.toHaveBeenCalled();
        expect((unit.props.pageManager.getCurrentPage() as MainPage).getLeftPage()).toBe(page);
    });

    it('takes neither CLR nor ENT from the course, and shows no ent prompt', async () => {
        const unit = await onReadCourse();
        if (p.page !== 'Super NAV 5') { // It has no status line, and CLR declutters its map
            expect(Screen.read().status().mode).not.toContain('ent');
            await unit.panel.clr();
            expectOnCourse(unit);
        }

        await unit.panel.ent();

        expectOnCourse(unit);
        expect(unit.props.modeController.getObsMag()).toBe(300);
    });

    it.each([
        ['clockwise', 1, p.right, p.left],
        ['counterclockwise', -1, p.left, p.right],
    ] as const)('leaves the course %s for the field next to it and does not come back', async (_name, dir, next, opposite) => {
        const unit = await onReadCourse();

        await unit.panel.outer('L', dir);
        if (next === null) {
            expectOnCourse(unit); // The page ends here (4-3, #218)
            return;
        }
        expect(p.focused(unit)).toBe(next);

        await unit.panel.outer('L', -dir);
        expect(p.focused(unit)).toBe(opposite ?? next); // Past the course, or no further
    });

    it('starts the cursor elsewhere after CRSR off and on', async () => {
        const unit = await onReadCourse();

        await unit.panel.cursor('L');
        expect(p.focused(unit)).toBeNull();
        await unit.panel.cursor('L');

        expect(p.focused(unit)).toBe(p.start);
        expect(unit.errors).toEqual([]);
    });

    it('turns the course again once the indicator is no longer read', async () => {
        const unit = await onReadCourse();

        await setReadable(unit, false);
        expect(p.row()).toBe(p.entered('300')); // The course read last is kept (5-36)
        await unit.panel.inner('L', 2);

        expect(p.row()).toBe(p.entered('302'));
        expect(p.focused(unit)).toMatch(/^302/);
    });

    it('moves the cursor on when OBS mode ends', async () => {
        const unit = await onReadCourse();

        unit.props.modeController.switchToEnrLegMode();
        await vi.advanceTimersByTimeAsync(1000);
        if (p.page === 'MOD 2') {
            await unit.panel.inner('L', 1);
        }

        expect(p.focused(unit)).toBe(p.afterObs);
        expect(unit.errors).toEqual([]);
    });

    it('is still under the cursor when the MSG page closes', async () => {
        const unit = await onReadCourse();
        await unit.panel.msg();
        expect((unit.props.pageManager.getCurrentPage() as MainPage).isMessagePageShown()).toBe(true); // Precondition

        await unit.panel.inner('L', 1); // Closes it and acts on the page beneath (#333)

        expectOnCourse(unit);
    });

    // The page beneath had no display tick since the course became readable when the key that closes the MSG page acts on
    // it. The right knob turns the page on the right, which ends Super NAV 5
    it.each([
        ['the left inner knob clockwise', (unit: HeadlessUnit) => unit.panel.inner('L', 1)],
        ['the left inner knob counterclockwise', (unit: HeadlessUnit) => unit.panel.inner('L', -1)],
        ...(p.page === 'Super NAV 5' ? [] : [['the right outer knob', (unit: HeadlessUnit) => unit.panel.outer('R', 1)] as const]),
    ] as const)('is still under the cursor, and not set, when it became readable under the MSG page and %s closes that', async (_name, close) => {
        const unit = await obsMode();
        await p.open(unit);
        await unit.panel.msg();
        await setReadable(unit, true);
        expect((unit.props.pageManager.getCurrentPage() as MainPage).isMessagePageShown()).toBe(true); // Precondition
        const setObs = vi.spyOn(unit.props.modeController, 'setObsOnUnit');

        await close(unit);

        expect((unit.props.pageManager.getCurrentPage() as MainPage).isMessagePageShown()).toBe(false);
        expectOnCourse(unit);
        expect(setObs).not.toHaveBeenCalled();
        expect(unit.errors).toEqual([]);
    });
});

describe('the OBS course of Super NAV 5, hidden while it is read under the cursor (#500, #675)', () => {
    // The pilot turns field 2 with the cursor on it, so no key hides the course under the cursor; the test sets the field
    it('moves the cursor on to field 3', async () => {
        const unit = await obsMode();
        await showSuperNav5(unit);
        await unit.panel.cursor('L');
        await unit.panel.outer('L', -2);
        await setReadable(unit, true);
        expect(SuperNav5.focused()).toEqual(['300°']); // Precondition

        (unit.overlay() as SuperNav5Page).children.get('left').children.get('field2').value = SuperNav5Field2.BRG;
        await vi.advanceTimersByTimeAsync(1000);

        expect(SuperNav5.focused()).toEqual([' TK   ']);
    });
});

describe.each(PAGES.filter(p => p.page !== 'Super NAV 5'))('D-> over the OBS course of $page, read under the cursor (#675)', p => {
    async function underDirectTo(): Promise<HeadlessUnit> {
        const unit = await obsMode();
        await p.open(unit);
        await setReadable(unit, true);
        await unit.panel.dct();
        expect(Screen.read().rows('L')[0]).toBe('DIRECT TO: '); // Precondition
        return unit;
    }

    // 3-29, #607: the page beneath comes back with its cursor on the same field
    it('comes back with the cursor on the course when CLR closes the Direct To page', async () => {
        const unit = await underDirectTo();

        for (let i = 0; i < 3 && Screen.read().rows('L')[0] === 'DIRECT TO: '; i++) {
            await unit.panel.clr();
        }

        expect(p.row()).toBe(p.read('300'));
        expect(p.focused(unit)).toBe('300°');
    });

    // 4-11, figure 4-42: the left page comes back with its cursor off
    it('comes back with the cursor off after a Direct To, the course of the indicator unchanged', async () => {
        const unit = await underDirectTo();

        await unit.panel.enterIdent('L', 'KBBB');
        await unit.panel.ent();
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);

        expect(p.row()).toBe(p.read('300'));
        expect(p.focused(unit)).toBeNull();
        expect(unit.errors).toEqual([]);
    });
});

describe('the OBS course of NAV 3 on the right side, read from the indicator under the cursor (#675)', () => {
    // With the cursor on, the pulled knob acts as the pushed one (the KLN 89 trainer)
    it('takes the pulled inner knob too', async () => {
        const unit = await obsMode();
        await unit.panel.selectPage('R', 'NAV 3');
        await unit.panel.cursor('R');
        expect(unit.panel.focused('R').text).toBe('051°'); // Precondition
        await setReadable(unit, true);
        await unit.panel.scan();

        await unit.panel.inner('R', 1);
        expect(unit.panel.focused('R').text).toBe('300°');
        await unit.panel.inner('R', -1);

        expect(unit.panel.focused('R').text).toBe('300°');
        expect(Screen.read().status().right).toBe('CRSR');
        expect(unit.errors).toEqual([]);
    });
});
