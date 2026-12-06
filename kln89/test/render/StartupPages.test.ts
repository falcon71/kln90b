import {describe, expect, it} from 'vitest';
import {TimeStamp} from '@klncore/data/Time';
import {flashLooks, powerCycleToFrame, startedUnit, START_UP_MS, NAV1_EMPTY} from '../harness/pages';
import {bootUnit, HeadlessUnit} from '../harness/boot';
import {PageProps} from '../../src/pages/Page';
import {VfrPage} from '../../src/pages/startup/VfrPage';
import {DataBasePage} from '../../src/pages/startup/DataBasePage';
import {InitializationPage} from '../../src/pages/startup/InitializationPage';
import {SelfTestPage} from '../../src/pages/startup/SelfTestPage';

const panel = (approval: string) => `<PlaneHTMLConfig><Instrument><Name>KLN89B</Name><Approval>${approval}</Approval></Instrument></PlaneHTMLConfig>`;
const BLANK = ' '.repeat(23);
const DOTS = '.'.repeat(23);
/** DEFAULT_NAVDATA_RANGE ends at 2026-06-12T00:00:00Z, the moment the next cycle takes effect */
const EXPIRATION = Date.UTC(2026, 5, 12);

function overlayPage(unit: HeadlessUnit): unknown {
    return unit.core.pageManager.getMainPage()!.getOverlayPage();
}

/** Runs the start-up to the Data Base page; the clock is set before it shows */
async function dataBaseUnit(options: Parameters<typeof startedUnit>[0] = {}, clock?: number): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const started = await startedUnit(options);
    started.unit.panel.ent();
    await started.unit.ticks();
    if (clock !== undefined) {
        started.props.clock.set(TimeStamp.create(clock));
    }
    started.unit.panel.ent();
    await started.unit.ticks();
    return started;
}

describe('the Data Base page', () => {
    it('shows the name, the last valid day of the cycle, no approach line and the prompt', async () => {
        const {unit} = await dataBaseUnit();
        const looks = await flashLooks(unit);
        expect(looks.text).toEqual([
            'INTERNATIONAL Data Base',
            '   Expires 11 JUN 2026 ',
            BLANK,
            '      Acknowledge?     ',
        ]);
        expect(looks.lit).toEqual([DOTS, DOTS, DOTS, '......UUUUUUUUUUUU.....']);
        expect(looks.dark).toEqual([DOTS, DOTS, DOTS, '......BBBBBBBBBBBB.....']);
        expect(overlayPage(unit)).toBeInstanceOf(DataBasePage);
        expect(unit.errors).toEqual([]);
    });

    it('takes the date from the cycle of the navdata', async () => {
        const {unit} = await dataBaseUnit({navdataRange: 'JUN12JUL10/26'});
        expect(unit.screen.text()[1]).toBe('   Expires 09 JUL 2026 ');
    });

    it('reads Expires before the moment the next cycle takes effect and Expired after it', async () => {
        // The clock runs on while the page is drawn, so the page is tested one second before and one second after the
        // expiry; the instant itself is held by the core's Database test
        const beforeEnd = await dataBaseUnit({}, EXPIRATION - 1000);
        expect(beforeEnd.unit.screen.text()[1]).toBe('   Expires 11 JUN 2026 ');
        const past = await dataBaseUnit({}, EXPIRATION + 1000);
        expect(past.unit.screen.text()[1]).toBe('   Expired 11 JUN 2026 ');
    });

    it('shows the approach line only with the approval EnRoute', async () => {
        expect((await dataBaseUnit({panelXml: panel('EnRoute')})).unit.screen.text()[2]).toBe('GPS Approaches Disabled');
        expect((await dataBaseUnit({panelXml: panel('Approach')})).unit.screen.text()[2]).toBe(BLANK);
    });

    it('shows no approach line after the VFR page', async () => {
        const {unit} = await startedUnit({panelXml: panel('VFR')});
        for (let page = 0; page < 3; page++) {
            unit.panel.ent();
            await unit.ticks();
        }
        expect(overlayPage(unit)).toBeInstanceOf(DataBasePage);
        expect(unit.screen.text()[2]).toBe(BLANK);
    });

    it('ignores CRSR and keeps the cursor on the prompt', async () => {
        const {unit} = await dataBaseUnit();
        unit.panel.crsr();
        await unit.ticks();
        expect((await flashLooks(unit)).lit[3]).toBe('......UUUUUUUUUUUU.....');
        expect(overlayPage(unit)).toBeInstanceOf(DataBasePage);
    });

    it('shows the frame with NAV 1 and its page bar after ENT', async () => {
        const {unit} = await dataBaseUnit();
        unit.panel.ent();
        await unit.ticks();
        expect(overlayPage(unit)).toBeNull();
        expect(unit.screen.text()[3]).toBe(`NAV 1 |${NAV1_EMPTY[3]}`);
        expect(unit.screen.pageBarColumn()).toBe(91);
    });
});

describe('the VFR page', () => {
    async function vfrUnit(): Promise<HeadlessUnit> {
        const {unit} = await startedUnit({panelXml: panel('VFR')});
        unit.panel.ent();
        await unit.ticks();
        unit.panel.ent();
        await unit.ticks();
        return unit;
    }

    it('shows its text and the prompt under the cursor', async () => {
        const unit = await vfrUnit();
        const looks = await flashLooks(unit);
        expect(looks.text).toEqual([
            BLANK,
            '  GPS For VFR Use Only ',
            'GPS Approaches Disabled',
            '      Acknowledge?     ',
        ]);
        expect(looks.lit[3]).toBe('......UUUUUUUUUUUU.....');
        expect(overlayPage(unit)).toBeInstanceOf(VfrPage);
    });

    it('ignores CRSR, and ENT goes on to the Data Base page', async () => {
        const unit = await vfrUnit();
        unit.panel.crsr();
        await unit.ticks();
        expect(overlayPage(unit)).toBeInstanceOf(VfrPage);
        unit.panel.ent();
        await unit.ticks();
        expect(overlayPage(unit)).toBeInstanceOf(DataBasePage);
        expect(unit.screen.text()[0]).toBe('INTERNATIONAL Data Base');
    });

    it('is not shown with the approval EnRoute or Approach', async () => {
        for (const approval of ['EnRoute', 'Approach']) {
            const {unit} = await startedUnit({panelXml: panel(approval)});
            unit.panel.ent();
            await unit.ticks();
            unit.panel.ent();
            await unit.ticks();
            expect(overlayPage(unit)).toBeInstanceOf(DataBasePage);
        }
    });
});

describe('the whole start-up', () => {
    it('runs from the knob to the frame by time and ENT, with the VFR page for the approval VFR', async () => {
        const unit = await bootUnit({panelXml: panel('VFR')});
        unit.panel.power();
        await unit.ticks();
        expect(unit.screen.text()).toEqual([BLANK, BLANK, BLANK, BLANK]);
        await unit.advance(START_UP_MS - 250);
        expect(overlayPage(unit)).toBeInstanceOf(SelfTestPage);
        expect(unit.screen.text()[3]).toBe('ANNUN ON     Pass  Ok? ');
        unit.panel.ent();
        await unit.ticks();
        expect(overlayPage(unit)).toBeInstanceOf(InitializationPage);
        expect(unit.screen.text()[1].substring(1, 5)).toBe('WPT:');
        unit.panel.ent();
        await unit.ticks();
        expect(unit.screen.text()[1]).toBe('  GPS For VFR Use Only ');
        unit.panel.ent();
        await unit.ticks();
        expect(unit.screen.text()[1]).toBe('   Expires 11 JUN 2026 ');
        unit.panel.ent();
        await unit.ticks();
        expect(overlayPage(unit)).toBeNull();
        expect(unit.screen.text()[3]).toBe(`NAV 1 |${NAV1_EMPTY[3]}`);
        expect(unit.screen.pageBarColumn()).toBe(91);
        expect(unit.errors).toEqual([]);
    });

    it('is closed by powerCycleToFrame for a panel that is not VFR', async () => {
        const {unit} = await dataBaseUnit();
        await powerCycleToFrame(unit);
        expect(unit.screen.text()[3]).toBe(`NAV 1 |${NAV1_EMPTY[3]}`);
    });
});
