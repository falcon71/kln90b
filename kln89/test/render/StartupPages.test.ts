import {describe, expect, it} from 'vitest';
import {TimeStamp} from '@klncore/data/Time';
import {flashLooks, powerCycleToFrame, startedUnit, START_UP_MS, NAV1_EMPTY} from '../harness/pages';
import {bootUnit, HeadlessUnit} from '../harness/boot';
import {PageProps} from '../../src/pages/Page';
import {VfrPage} from '../../src/pages/startup/VfrPage';
import {DataBasePage} from '../../src/pages/startup/DataBasePage';
import {InitializationPage} from '../../src/pages/startup/InitializationPage';
import {SelfTestPage} from '../../src/pages/startup/SelfTestPage';
import {FuelOnBoardPage} from '../../src/pages/startup/FuelOnBoardPage';

const panel = (approval: string) => `<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Approval>${approval}</Approval></Instrument></PlaneHTMLConfig>`;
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

const fuelPanel = (fobTransmitted: boolean, extra = '') => '<PlaneHTMLConfig><Instrument><Name>KLN89</Name>'
    + `<Input><FuelComputer><IsInterfaced>true</IsInterfaced><Unit>GAL</Unit><FOBTransmitted>${fobTransmitted}</FOBTransmitted>${extra}</FuelComputer></Input>`
    + '</Instrument></PlaneHTMLConfig>';
const FOB_KEY = 'KLN89.TEST.profile_1.fuelOnBoard';

async function fuelUnit(extra = '<FullFuel>68</FullFuel>'): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const started = await dataBaseUnit({panelXml: fuelPanel(false, extra), storage: {[FOB_KEY]: 42}});
    started.unit.panel.ent();
    await started.unit.ticks();
    return started;
}

// Sources: 3-7 and figure 3-21 (the page and its condition); the KLN 89 trainer, 2026-12-05 and 2026-12-09 (cells, cursor
// start, outer knob stops, entry, ENT on the value, kept value shown first, Full?); the unit label's cells and the
// engine-running absence are calls of the design (section 12)
describe('the Fuel on Board page', () => {
    it('follows the Data Base page with a fuel computer that does not send the fuel, showing the kept value (3-7, trainer)', async () => {
        const {unit} = await fuelUnit();
        const looks = await flashLooks(unit);
        expect(looks.text).toEqual([
            '    Enter Total FOB    ',
            '        0042 GAL       ',
            '    Full?              ',
            '                Ok?    ',
        ]);
        expect(overlayPage(unit)).toBeInstanceOf(FuelOnBoardPage);
        expect(unit.errors).toEqual([]);
    });

    it('starts the cursor on Ok? (trainer)', async () => {
        const {unit} = await fuelUnit();
        expect((await flashLooks(unit)).lit[3]).toBe('................UUU....');
    });

    it('the outer knob counter-clockwise goes Ok? to Full? to the value and stays; clockwise goes back (trainer)', async () => {
        const {unit} = await fuelUnit();
        unit.panel.outer(-1);
        await unit.ticks();
        expect((await flashLooks(unit)).lit[2]).toBe('....UUUUU..............');
        unit.panel.outer(-1);
        await unit.ticks();
        expect((await flashLooks(unit)).lit[1]).toBe('........UUUU...........');
        unit.panel.outer(-1);
        await unit.ticks();
        expect((await flashLooks(unit)).lit[1]).toBe('........UUUU...........');
        unit.panel.outer(1);
        unit.panel.outer(1);
        await unit.ticks();
        expect((await flashLooks(unit)).lit[3]).toBe('................UUU....');
    });

    it('the inner knob steps the value from the value shown and enters it at once (trainer)', async () => {
        const {unit, props} = await fuelUnit();
        unit.panel.outer(-2);
        unit.panel.inner(1);
        await unit.ticks();
        expect(unit.screen.text()[1]).toBe('        0043 GAL       ');
        expect(props.fuelComputer.fob).toBe(43);
        unit.panel.inner(-2);
        await unit.ticks();
        expect(props.fuelComputer.fob).toBe(41);
    });

    it('the value wraps 0000 and 9999 (trainer)', async () => {
        const {unit, props} = await fuelUnit();
        props.fuelComputer.enterFob(0);
        unit.panel.outer(-2);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(unit.screen.text()[1]).toBe('        9999 GAL       ');
        unit.panel.inner(1);
        await unit.ticks();
        expect(props.fuelComputer.fob).toBe(0);
    });

    it('ENT on the value moves the cursor to Ok? (trainer)', async () => {
        const {unit} = await fuelUnit();
        unit.panel.outer(-2);
        await unit.ticks();
        unit.panel.ent();
        await unit.ticks();
        expect((await flashLooks(unit)).lit[3]).toBe('................UUU....');
        expect(overlayPage(unit)).toBeInstanceOf(FuelOnBoardPage);
    });

    it('Full? loads the configured full fuel and moves the cursor to Ok? (trainer; the amount is a call)', async () => {
        const {unit, props} = await fuelUnit();
        unit.panel.outer(-1);
        await unit.ticks();
        unit.panel.ent();
        await unit.ticks();
        expect(props.fuelComputer.fob).toBe(68);
        expect(unit.screen.text()[1]).toBe('        0068 GAL       ');
        expect((await flashLooks(unit)).lit[3]).toBe('................UUU....');
    });

    it('ENT on Ok? shows the frame (3-7)', async () => {
        const {unit} = await fuelUnit();
        unit.panel.ent();
        await unit.ticks();
        expect(overlayPage(unit)).toBeNull();
        expect(unit.screen.text()[3]).toBe(`NAV 1 |${NAV1_EMPTY[3]}`);
    });

    it('CRSR turns the cursor off and a second CRSR lands on the value (trainer, 2026-12-05)', async () => {
        const {unit} = await fuelUnit();
        unit.panel.crsr();
        await unit.ticks();
        expect((await flashLooks(unit)).lit[3]).toBe('.......................');
        unit.panel.crsr();
        await unit.ticks();
        expect((await flashLooks(unit)).lit[1]).toBe('........UUUU...........');
    });

    it('is not shown with FOBTransmitted true (3-7)', async () => {
        const {unit} = await dataBaseUnit({panelXml: fuelPanel(true)});
        unit.panel.ent();
        await unit.ticks();
        expect(overlayPage(unit)).toBeNull();
    });

    it('is not shown without a fuel computer (3-7)', async () => {
        const {unit} = await dataBaseUnit();
        unit.panel.ent();
        await unit.ticks();
        expect(overlayPage(unit)).toBeNull();
    });

    it('is not shown in an engine-running start (a call, design 12)', async () => {
        const unit = await bootUnit({panelXml: fuelPanel(false), engineRunning: true});
        await unit.ticks(4);
        expect(overlayPage(unit)).toBeNull();
    });
});

// A call of the design (section 12): IsInterfaced false with FOBTransmitted false, which the parser reports as a problem
describe('the Fuel on Board page with IsInterfaced false', () => {
    it('is not shown although FOBTransmitted is false (a call, design 12)', async () => {
        const panelXml = '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Input><FuelComputer><IsInterfaced>false</IsInterfaced>'
            + '<FOBTransmitted>false</FOBTransmitted></FuelComputer></Input></Instrument></PlaneHTMLConfig>';
        const {unit} = await dataBaseUnit({panelXml});
        expect(overlayPage(unit)).toBeInstanceOf(DataBasePage);
        unit.panel.ent();
        await unit.ticks();
        expect(overlayPage(unit)).toBeNull();
        expect(unit.screen.text()[3]).toBe(`NAV 1 |${NAV1_EMPTY[3]}`);
    });
});
