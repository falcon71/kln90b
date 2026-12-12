import {afterEach, describe, expect, it, vi} from 'vitest';
import {HeadlessUnit} from '../harness/boot';
import {poweredUnit, startedUnit, HOME, showOverlayTestPage, FullScreenTestPage} from '../harness/pages';
import {recordSounds} from '../harness/sounds';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {PageProps} from '../../src/pages/Page';
import {clearMessages, directTo, waypointAt} from '../harness/navigation';
import {testDatabase} from '../harness/navdata';
import {destination} from '../harness/geo';
import {Message} from '@klncore/data/MessageHandler';
import {SimVarOutput} from '../../src/Interconnect';
import {DEFAULT_LVARS} from '../../src/LVars';

afterEach(() => {
    vi.restoreAllMocks();
});

/** The writes to an LVar in each of the next display ticks: one array of values per tick, 0 or 1 */
async function lampPerTick(unit: HeadlessUnit, name: string, ticks: number = 4): Promise<number[][]> {
    const perTick: number[][] = [];
    for (let i = 0; i < ticks; i++) {
        const before = coreSimEnv().sim.writes.length;
        await unit.ticks();
        perTick.push(coreSimEnv().sim.writes.slice(before).filter(write => write.name === name.toUpperCase()).map(write => Number(write.value)));
    }
    return perTick;
}

/** The values written in the ticks, flattened */
function values(perTick: number[][]): number[] {
    return ([] as number[]).concat(...perTick);
}

function lastValue(name: string): number | undefined {
    const write = coreSimEnv().sim.lastWrite(name);
    return write === undefined ? undefined : Number(write.value);
}

function lasting(seen: boolean): Message {
    return {seen, message: ['Lasting'], isConditionValid: () => true};
}

/** A Direct To 0.5 NM ahead at 180 kt: 10 s to go, within the alert */
async function inAlert(): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const {unit, props} = await poweredUnit({facilities: testDatabase()});
    coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 180);
    const here = {lat: props.gps.coords.lat, lon: props.gps.coords.lon};
    directTo(props, here, waypointAt('ALRT', destination(here, 0, 0.5)));
    await unit.ticks(8);
    clearMessages(props);
    await unit.ticks();
    return {unit, props};
}

describe('the MSG lamp', () => {
    it('flashes with the prompt while a message is unread and is steady once it is read', async () => {
        const {unit, props} = await poweredUnit();
        const message = lasting(false);
        props.messageHandler.addMessage(message);
        // The lamp is dark exactly in the tick where the prompt's two cells are dark (reverse video, dark: 'B')
        const lamp: number[] = [];
        const promptDark: boolean[] = [];
        for (let i = 0; i < 4; i++) {
            lamp.push(...values(await lampPerTick(unit, DEFAULT_LVARS.MSG_LIGHT, 1)));
            promptDark.push(unit.screen.mask()[2].startsWith('BB'));
        }
        expect(promptDark.filter(dark => dark)).toHaveLength(1);
        expect(lamp).toEqual(promptDark.map(dark => dark ? 0 : 1));
        message.seen = true;
        expect(values(await lampPerTick(unit, DEFAULT_LVARS.MSG_LIGHT))).toEqual([1, 1, 1, 1]);
    });

    it('is steady with only read messages whose condition holds', async () => {
        const {unit, props} = await poweredUnit();
        props.messageHandler.addMessage(lasting(true));
        expect(values(await lampPerTick(unit, DEFAULT_LVARS.MSG_LIGHT))).toEqual([1, 1, 1, 1]);
    });

    it('is off without a message', async () => {
        const {unit} = await poweredUnit();
        expect(values(await lampPerTick(unit, DEFAULT_LVARS.MSG_LIGHT))).toEqual([0, 0, 0, 0]);
    });

    it('is steady under a full-screen page, where the column is hidden', async () => {
        const {unit, props} = await poweredUnit();
        props.messageHandler.addMessage(lasting(true));
        await showOverlayTestPage(unit, new FullScreenTestPage(props));
        expect(values(await lampPerTick(unit, DEFAULT_LVARS.MSG_LIGHT))).toEqual([1, 1, 1, 1]);
    });

    it('is steady during the self test, with no message', async () => {
        const {unit, props} = await poweredUnit();
        props.memory.nav.isSelfTestActive = true;
        expect(values(await lampPerTick(unit, DEFAULT_LVARS.MSG_LIGHT))).toEqual([1, 1, 1, 1]);
        props.memory.nav.isSelfTestActive = false;
        expect(values(await lampPerTick(unit, DEFAULT_LVARS.MSG_LIGHT))).toEqual([0, 0, 0, 0]);
    });
});

describe('the WPT lamp', () => {
    it('flashes during the waypoint alert', async () => {
        const {unit, props} = await inAlert();
        expect(props.memory.nav.waypointAlert).toBe(true);
        const reads = values(await lampPerTick(unit, DEFAULT_LVARS.WPT_LIGHT));
        expect(reads).toContain(0);
        expect(reads).toContain(1);
    });

    it('is off without the alert', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        const wpt = testDatabase().find(facility => facility.icaoStruct.ident === 'ZZSH')!;
        directTo(props, HOME, wpt);
        await unit.ticks(8);
        expect(props.memory.nav.waypointAlert).toBe(false);
        expect(values(await lampPerTick(unit, DEFAULT_LVARS.WPT_LIGHT))).toEqual([0, 0, 0, 0]);
    });

    it('is steady during the self test while the alert is on', async () => {
        const {unit, props} = await inAlert();
        props.memory.nav.isSelfTestActive = true;
        expect(values(await lampPerTick(unit, DEFAULT_LVARS.WPT_LIGHT))).toEqual([1, 1, 1, 1]);
    });
});

describe('the ports of the lamps', () => {
    it('each lamp is written on its own port: WPT on P891-15, MSG on P891-16', async () => {
        const ports: Record<string, string[]> = {};
        const write = SimVarOutput.prototype.write;
        vi.spyOn(SimVarOutput.prototype, 'write').mockImplementation(function (this: SimVarOutput, simVar, unit, value) {
            (ports[simVar] = ports[simVar] ?? []).push(this.name);
            write.call(this, simVar, unit, value);
        });
        const {unit, props} = await inAlert();
        props.messageHandler.addMessage(lasting(false));
        await unit.ticks(4);
        expect(new Set(ports[DEFAULT_LVARS.WPT_LIGHT])).toEqual(new Set(['WPT annunciator']));
        expect(new Set(ports[DEFAULT_LVARS.MSG_LIGHT])).toEqual(new Set(['MSG annunciator']));
    });
});

describe('both lamps', () => {
    it('go dark at a power-off', async () => {
        const {unit, props} = await inAlert();
        props.memory.nav.isSelfTestActive = true;
        await unit.ticks(4);
        expect(lastValue(DEFAULT_LVARS.MSG_LIGHT)).toBe(1);
        expect(lastValue(DEFAULT_LVARS.WPT_LIGHT)).toBe(1);
        unit.panel.power();
        expect(lastValue(DEFAULT_LVARS.MSG_LIGHT)).toBe(0);
        expect(lastValue(DEFAULT_LVARS.WPT_LIGHT)).toBe(0);
    });
});

describe('the altitude alert lamp during the self test (IM 2-66; design of session 14, section 12)', () => {
    const PANEL_WITH_ALERT = '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Output><AltitudeAlertEnabled>true</AltitudeAlertEnabled></Output></Instrument></PlaneHTMLConfig>';
    const PANEL_WITHOUT_ALERT = '<PlaneHTMLConfig><Instrument><Name>KLN89</Name></Instrument></PlaneHTMLConfig>';

    it('is lit while the Self Test page shows with alerting installed', async () => {
        const {unit} = await startedUnit({panelXml: PANEL_WITH_ALERT});
        await unit.ticks(4);
        expect(lastValue(DEFAULT_LVARS.ALT_ALERT)).toBe(1);
        expect(lastValue(DEFAULT_LVARS.MSG_LIGHT)).toBe(1);
    });

    it('stays dark without alerting installed, while the MSG lamp is lit', async () => {
        const {unit} = await startedUnit({panelXml: PANEL_WITHOUT_ALERT});
        await unit.ticks(4);
        expect(lastValue(DEFAULT_LVARS.MSG_LIGHT)).toBe(1);
        expect(lastValue(DEFAULT_LVARS.ALT_ALERT) ?? 0).toBe(0);
    });

    it('goes dark with the approval of Ok? and lights again only for the five tones', async () => {
        const {unit} = await startedUnit({panelXml: PANEL_WITH_ALERT});
        await unit.ticks(4);
        const sounds = recordSounds(unit);
        unit.panel.ent();
        await unit.ticks();
        // The tones sound: the lamp follows the pattern
        expect(lastValue(DEFAULT_LVARS.ALT_ALERT)).toBe(1);
        sounds.finishAll();
        await unit.ticks(2);
        expect(lastValue(DEFAULT_LVARS.ALT_ALERT)).toBe(0);
    });

    it('goes dark at a power-off during the self test', async () => {
        const {unit} = await startedUnit({panelXml: PANEL_WITH_ALERT});
        await unit.ticks(4);
        unit.panel.power();
        expect(lastValue(DEFAULT_LVARS.ALT_ALERT)).toBe(0);
    });
});
