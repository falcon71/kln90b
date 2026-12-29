import {describe, expect, it, vi} from 'vitest';
import {bootUnit, HeadlessUnit, moveAircraft, settle} from '../../../harness/boot';
import {approachWorld, standardRoute} from '../../../harness/fixtures';
import {pointBefore} from '@klncore/testing/flight/geo';
import {savedFlightplan} from '../../../harness/storage';
import {Screen} from '../../../harness/render/screen';
import {APR_ARM_SWITCH, LEG_OBS_SWITCH, panelXml} from '../../../harness/panelXml';
import {bootOnStandardRoute} from '../../../harness/worldBoot';
import {NavMode, NavPageState} from '../../../../src/data/VolatileMemory';
import {CdiScaleField} from '../../../../src/controls/selects/CdiScaleField';
import {CdiScale} from '@klncore/data/navdata/CdiScale';
import {mount, mountedText} from '../../../harness/render/mount';

/** Boots 40 NM north of KPRC with the approach loaded from APT 8, so the unit is in ENR at +-5 */
const approachLoaded40 = () => approachLoaded(40);

/** Boots `nm` NM north of KPRC with the approach loaded from APT 8 */
async function approachLoaded(nm: number): Promise<HeadlessUnit> {
    const w = approachWorld();
    const unit = await bootUnit({
        facilities: w.facilities, position: w.north(nm),
        panelXml: panelXml(APR_ARM_SWITCH),
        storage: {...savedFlightplan(0, [w.enraa, w.kprc]), turnAnticipation: false},
    });
    await settle(unit);
    await unit.panel.loadProcedure('APT 8');
    return unit;
}

describe('MOD 1 CDI scale field with an approach loaded 40 NM from the airport', () => {
    // 5-38 (figure 5-120): MOD 1 shows the CDI scale. The control for the #160 test below: in ENR the field reads +-5.00
    it('shows CDI:±5.00NM in ENR 40 NM from the airport (5-38)', async () => {
        const unit = await approachLoaded40();
        await unit.panel.selectPage('L', 'MOD 1');
        await vi.advanceTimersByTimeAsync(1000);

        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ENR_LEG);
        expect(Screen.read().rows('L')[5]).toBe('CDI:±5.00NM');
    });

    // The other control for that test: the switch arms the unit at 40 NM and leaves the scale at +-5
    it('is armed at +-5 after the switch 40 NM from the airport (6-1)', async () => {
        const unit = await approachLoaded40();
        await vi.advanceTimersByTimeAsync(6000);
        await unit.panel.press('KLN90B_ApprArm_Push');
        await vi.advanceTimersByTimeAsync(1000);

        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ARM_LEG);
        expect(unit.props.memory.navPage.xtkScale).toBe(5);
    });

    // 6-1: armed with the switch beyond 30 NM the scale stays +-5, and MOD 1 shows the scale in use (5-38)
    it('shows CDI:±5.00NM when armed by the switch 40 NM from the airport (5-38, 6-1, #160)', async () => {
        const unit = await approachLoaded40();
        await vi.advanceTimersByTimeAsync(6000);
        await unit.panel.press('KLN90B_ApprArm_Push');
        await unit.panel.selectPage('L', 'MOD 1');
        await vi.advanceTimersByTimeAsync(1000);

        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ARM_LEG);
        expect(Screen.read().rows('L')[5]).toBe('CDI:±5.00NM');
    });

    // 6-1: the unit keeps 5 NM while it is armed beyond 30 NM. The note of 5-38 forbids a scale less sensitive than the one the unit has chosen,
    // which is 5 NM there, so 5 NM can be chosen again (the design of 2026-12-29, 5.1 and 5.4, by the KLN 89 trainer's program: read, not
    // flown; before it, 5.00 was gone once the pilot had left it, #160)
    it('offers 5.00, 1.00 and 0.30 while armed beyond 30 NM, also after the pilot left 5.00 (5-38, 6-1, #660)', async () => {
        const unit = await approachLoaded40();
        await vi.advanceTimersByTimeAsync(6000);
        await unit.panel.press('KLN90B_ApprArm_Push');
        await unit.panel.selectPage('L', 'MOD 1');
        await vi.advanceTimersByTimeAsync(1000);
        await unit.panel.cursor('L');
        expect(unit.panel.focused('L').text).toBe('5.00'); // Precondition: armed at 5 NM

        await unit.panel.inner('L', -1);
        await vi.advanceTimersByTimeAsync(500);
        expect(unit.props.memory.navPage.xtkScale).toBe(1);

        const seen: string[] = [];
        for (let i = 0; i < 4; i++) {
            await unit.panel.inner('L', 1);
            await vi.advanceTimersByTimeAsync(500);
            seen.push(unit.panel.focused('L').text);
        }
        expect(seen).toEqual(['5.00', '0.30', '1.00', '5.00']);
        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ARM_LEG);
    });
});

/** The standard route KAAA, ABC, KBBB, 5 NM before ABC with ABC active, in ENR-LEG */
async function onStandardRoute(xml?: string): Promise<HeadlessUnit> {
    const {kaaa, abc} = standardRoute();
    // REAL: the status lines below show the msg of POSITION DIFFERS, which a FAST boot no longer posts (#468)
    return bootOnStandardRoute({position: pointBefore(kaaa, abc, 5), panelXml: xml, storage: {fastGpsAcquisition: false}});
}

describe('MOD 1 page (characterization)', () => {
    it('shows PRESS ENT TO ACTIVATE in ENR-OBS (characterization)', async () => {
        const unit = await onStandardRoute();
        await unit.panel.obsMode();
        await unit.panel.selectPage('L', 'MOD 1');

        const screen = Screen.read();
        expect([...screen.rows('L'), ...screen.maskRows('L')].join('\n')).toMatchInlineSnapshot(`
          "PRESS ENT  
          TO ACTIVATE
                     
          LEG        
                     
          CDI:±5.00NM
          ...........
          ...........
          ...........
          ...........
          ...........
          ..........."
        `);
        expect(screen.status().left).toBe('MOD 1');
    });
});

describe('MOD 1 page (spec)', () => {
    // 5-32, figure 5-107: in Leg mode MOD 1 shows that Leg is the active mode and the CDI scale, default +-5 NM (5-33
    // item 1). The page accepts no ENT, so the status line shows the msg prompt of the boot messages and no ent
    it('shows ACTIVE MODE, LEG and CDI:±5.00NM in ENR-LEG, without the ent prompt (5-32)', async () => {
        const unit = await onStandardRoute();
        await unit.panel.selectPage('L', 'MOD 1');

        const screen = Screen.read();
        expect(screen.rows('L')).toEqual(['ACTIVE MODE', '           ', '           ', 'LEG        ', '           ', 'CDI:±5.00NM']);
        expect(screen.status().left).toBe('MOD 1');
        expect(screen.status().mode).toBe('enr-leg msg');
    });

    // 5-38, figures 5-120 and 5-121: the cursor goes to the CDI scale and the left inner knob selects 5, 1 or 0.3 NM
    it('selects ±5.00, ±1.00 and ±0.30 NM with the cursor on the CDI scale (5-38)', async () => {
        const unit = await onStandardRoute();
        await unit.panel.selectPage('L', 'MOD 1');
        await unit.panel.cursor('L');
        expect(unit.panel.focused('L')).toEqual({row: 5, col: 5, text: '5.00'});

        // One full turn of the choices, whatever their order: each row with the scale the unit then navigates with
        const seen: [string, number][] = [];
        for (let i = 0; i < 3; i++) {
            await unit.panel.inner('L', 1);
            seen.push([Screen.read().rows('L')[5], unit.props.memory.navPage.xtkScale]);
        }

        expect(seen.sort()).toEqual([['CDI:±0.30NM', 0.3], ['CDI:±1.00NM', 1], ['CDI:±5.00NM', 5]]);
    });

    // 5-38 note: in the approach-arm mode the unit chooses +-1 NM and a less sensitive scale cannot be selected, so the
    // knob offers 1 and 0.3 only. 10 NM north of the airport the unit arms by itself (within 30 NM) and ramps to 1 in 30 s. At 1 a click
    // to the wider side does nothing, where it wrapped around to 0.3 before the design of 2026-12-29 (5.4; the KLN 89 trainer's program)
    it('offers only ±1.00 and ±0.30 NM in the approach-arm mode (5-38)', async () => {
        const w = approachWorld();
        const unit = await bootUnit({
            facilities: w.facilities, position: w.north(10),
            panelXml: panelXml(APR_ARM_SWITCH),
            storage: {...savedFlightplan(0, [w.enraa, w.kprc]), turnAnticipation: false},
        });
        await settle(unit);
        await unit.panel.loadProcedure('APT 8');
        await vi.advanceTimersByTimeAsync(35_000); // The unit arms within 30 NM and ramps the scale to 1 NM in 30 s
        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ARM_LEG); // Precondition
        await unit.panel.selectPage('L', 'MOD 1');
        await unit.panel.cursor('L');

        const seen: string[] = [];
        for (const clicks of [-1, -1, -1, 1, 1]) {
            await unit.panel.inner('L', clicks);
            seen.push(Screen.read().rows('L')[5]);
        }

        expect(seen).toEqual(['CDI:±0.30NM', 'CDI:±1.00NM', 'CDI:±0.30NM', 'CDI:±1.00NM', 'CDI:±1.00NM']);
    });

    // 5-33: with an external LEG/OBS switch the MOD pages cannot change the mode; they show PRESS GPS CRS FOR (figure
    // 5-110) and ENT does nothing
    it('shows PRESS GPS CRS FOR in OBS with the external switch, and ENT keeps OBS (5-33)', async () => {
        const unit = await onStandardRoute(panelXml(LEG_OBS_SWITCH));
        unit.env.sim.set('Nav OBS:1', 'degrees', 70);
        unit.env.sim.set('GPS OBS ACTIVE', 'bool', true);
        await vi.advanceTimersByTimeAsync(2000);
        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ENR_OBS); // Precondition: the switch selected OBS
        await unit.panel.selectPage('L', 'MOD 1');

        const screen = Screen.read();
        expect(screen.rows('L').slice(0, 2)).toEqual(['PRESS GPS  ', 'CRS FOR    ']);
        expect(screen.status().mode).toBe('enr:070 msg'); // No ent prompt
        // The switch would put the unit back into OBS at the next tick, so the mode alone cannot show a change by ENT
        const toLeg = vi.spyOn(unit.props.modeController, 'switchToEnrLegMode');
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);
        expect(toLeg).not.toHaveBeenCalled();
        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ENR_OBS);
        expect(unit.errors).toEqual([]);
    });
});

// The CDI scale field once kept the choices of the time the page was created. When the unit armed with MOD 1 in view (here by
// itself, inside 30 NM), the third one was past the two ARM choices: the scale became undefined and the CDI output NaN (#260)
describe('MOD 1 CDI scale when the unit arms with the page in view', () => {
    /** MOD 1 in view 40 NM north, then the aircraft moves to 25 NM: the unit arms and ramps to 1 NM */
    async function armedWithMod1InView() {
        const w = approachWorld();
        const unit = await bootUnit({
            facilities: w.facilities, position: w.north(40),
            panelXml: panelXml(APR_ARM_SWITCH),
            storage: {...savedFlightplan(0, [w.enraa, w.kprc]), turnAnticipation: false},
        });
        await settle(unit);
        await unit.panel.loadProcedure('APT 8');
        await unit.panel.selectPage('L', 'MOD 1');
        await moveAircraft(unit, w.north(25), {groundspeedKt: 120, trackTrue: 180});
        await vi.advanceTimersByTimeAsync(40_000); // The unit arms within 30 NM and ramps the scale to 1 NM in 30 s (6-1, 6-3)
        await unit.panel.cursor('L');
        return unit;
    }

    // 5-38 note: the control for the #260 test below. The unit armed with the page in view, and the field shows 1.00 NM
    it('armed at 25 NM with MOD 1 in view, the field shows ±1.00 NM (5-38)', async () => {
        const unit = await armedWithMod1InView();

        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ARM_LEG);
        expect(unit.props.memory.navPage.xtkScale).toBe(1);
        expect(unit.panel.focused('L')).toEqual({row: 5, col: 5, text: '1.00'});
    });

    // 5-38 note: in ARM within 30 NM nothing less sensitive than 1 NM can be selected, so a click to the wider side leaves 1 NM (the design of
    // 2026-12-29, 5.4), and the CDI output stays a number
    it('keeps a valid CDI scale when the knob turns after the unit armed with MOD 1 in view (5-38, #260)', async () => {
        const unit = await armedWithMod1InView();

        await unit.panel.inner('L', 1);
        await vi.advanceTimersByTimeAsync(2000);

        expect(unit.props.memory.navPage.xtkScale).toBe(1);
        expect(unit.env.sim.get('GPS CDI SCALING', 'meters')).toBeCloseTo(1852, 6);
    });
});

// The design of 2026-12-29 (docs/superpowers/specs/2026-12-29-643-fast-xtk-and-cdi-scale-design.md, 5.4 and 5.5; the KLN 89 trainer,
// 2026-12-29) replaces the characterizations of #160, whose field showed the step and not the ramp: 1.00 all along the ARM ramp, and 0.30
// all along APR. The guide shows no value for a ramp
describe('the CDI scale field shows the scale in use (#660)', () => {
    /** The field over a scale of its own, on which the test makes the changes of the ModeController */
    const field = () => {
        const cdiScale = new CdiScale();
        return {cdiScale, element: new CdiScaleField({cdiScale} as unknown as NavPageState)};
    };

    it('shows 1.00 in APR with the scale still exactly 1, at the activation (#160)', () => {
        const {cdiScale, element} = field();
        cdiScale.click(true); // ARM at 1 NM before the activation
        cdiScale.setUnitStep(0.3);
        cdiScale.updateLaw(1, 120);
        cdiScale.latchShown();
        expect(mountedText(element)).toBe('1.00');
    });

    it('shows the scale of the calculation during the change of APR, with two decimals (#160)', () => {
        const {cdiScale, element} = field();
        cdiScale.click(true);
        cdiScale.setUnitStep(0.3);
        cdiScale.updateLaw(1, 120);
        cdiScale.advance(4);
        expect(cdiScale.inUse).toBeCloseTo(0.673, 3); // Precondition: on the 5 s from 1 to 0.592
        const field4s = mount(element);
        expect(field4s.text()).toBe('1.00'); // Not before the calculation has latched it
        cdiScale.latchShown();
        field4s.tick();
        expect(field4s.text()).toBe('0.67');
    });

    it('shows 3.00 in the middle of the ARM ramp from 5 to 1 NM (#160)', () => {
        const {cdiScale, element} = field();
        cdiScale.setUnitStep(1);
        cdiScale.advance(15);
        cdiScale.latchShown();
        expect(mountedText(element)).toBe('3.00');
    });

    // The CRT's picture changes with a display tick only (TickController)
    it.each([['innerLeft', '1.00'], ['innerRight', '0.30']] as const)('a click changes the text at the next display tick, not before: %s', (click, text) => {
        const {element} = field();
        const mounted = mount(element);
        mounted.tick();
        expect(mounted.text()).toBe('5.00');

        element[click]();

        expect(mounted.text()).toBe('5.00');
        mounted.tick();
        expect(mounted.text()).toBe(text);
    });

    it('takes no keyboard entry', () => {
        const {cdiScale, element} = field();
        for (const key of ['1', '0.30', 'A', '']) {
            expect(element.keyboard(key)).toBe(false);
        }
        expect(cdiScale.inUse).toBe(5);
    });

    // The mode changes with the 1 Hz calculation or a key, the field redraws at the 4 Hz display tick. Until #660 a click in between stepped in
    // the choices of the old mode (#260), so it could set 1 NM past the FAF and 5 NM in ARM
    it('a click before the next display tick sets nothing wider than the new mode allows: past the FAF', () => {
        for (const click of ['innerLeft', 'innerRight'] as const) {
            const {cdiScale, element} = field();
            cdiScale.click(true);
            cdiScale.latchShown();
            expect(mountedText(element)).toBe('1.00'); // The pilot sees the scale of ARM
            cdiScale.setUnitStep(0.3);
            cdiScale.updateLaw(null, 120);

            expect(element[click]()).toBe(true);

            expect(cdiScale.chosenStep).toBe(0.3);
            cdiScale.advance(5);
            expect(cdiScale.inUse).toBe(0.3);
        }
    });

    it('a click before the next display tick sets nothing wider than the new mode allows: ARM within 30 NM', async () => {
        const unit = await approachLoaded(20);
        const scale = unit.props.memory.navPage.cdiScale;
        await unit.panel.press('KLN90B_ApprArm_Push'); // Disarmed, the ramp back to 5
        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ENR_LEG);
        await unit.panel.selectPage('L', 'MOD 1');
        await unit.panel.cursor('L');
        await unit.panel.inner('L', -1);
        await vi.advanceTimersByTimeAsync(31_000);
        expect(unit.panel.focused('L').text).toBe('1.00'); // Preconditions: 1 chosen en route, and settled
        expect(scale.settled).toBe(true);

        unit.send('KLN90B_ApprArm_Push');
        unit.send('KLN90B_LeftSmallKnob_Right');

        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ARM_LEG);
        expect(scale.inUse).toBe(1);
        await vi.advanceTimersByTimeAsync(2000);
        expect(scale.inUse).toBe(1);
        expect(unit.panel.focused('L').text).toBe('1.00');
        expect(unit.env.sim.get('GPS CDI SCALING', 'meters')).toBeCloseTo(1852, 6);
        expect(unit.errors).toEqual([]);
    });
});

describe('the knob on MOD 1 during a change of the scale (5-38, 6-3, #660)', () => {
    /** The field at each display tick of `ticks`, without repeats */
    async function shownDuring(unit: HeadlessUnit, ticks: number): Promise<string[]> {
        const shown: string[] = [];
        for (let i = 0; i < ticks; i++) {
            await vi.advanceTimersByTimeAsync(250);
            const row = Screen.read().rows('L')[5];
            if (shown[shown.length - 1] !== row) {
                shown.push(row);
            }
        }
        return shown;
    }

    it('shows the ARM ramp calculation by calculation, and the knob sets 1.00 and goes back to the ramp', async () => {
        const w = approachWorld();
        const unit = await approachLoaded(40);
        await unit.panel.selectPage('L', 'MOD 1');
        await moveAircraft(unit, w.north(25), {groundspeedKt: 120, trackTrue: 180});
        const shown = await shownDuring(unit, 24);
        const from = shown.indexOf('CDI:±4.87NM');
        expect(from).toBeGreaterThanOrEqual(0);
        expect(shown.slice(from, from + 3)).toEqual(['CDI:±4.87NM', 'CDI:±4.73NM', 'CDI:±4.60NM']);

        await unit.panel.cursor('L');
        await unit.panel.inner('L', -1);
        expect(unit.panel.focused('L').text).toBe('1.00');
        await vi.advanceTimersByTimeAsync(5000);
        expect(unit.panel.focused('L').text).toBe('1.00');
        expect(unit.env.sim.get('GPS CDI SCALING', 'meters')).toBeCloseTo(1852, 6);

        await unit.panel.inner('L', 1); // Clockwise is wider on the KLN 90B
        const back = Number(unit.panel.focused('L').text);
        expect(back).toBeLessThan(4.2); // The ramp went on behind the 1.00
        expect(back).toBeGreaterThan(2.5);
        expect(unit.props.memory.navPage.cdiScale.held).toBe(false);
    });

    // 1.6 NM before the FAF the law gives 0.30 + 0.35 x 1.6 = 0.86, and the aircraft stands there
    it('in APR before the FAF a tighter click gives 0.30, and the next click the scale of the distance again', async () => {
        const w = approachWorld();
        const unit = await approachLoaded(7.5);
        await vi.advanceTimersByTimeAsync(31_000);
        await unit.panel.selectPage('L', 'MOD 1');
        await moveAircraft(unit, w.north(5 + 1.6), {groundspeedKt: 120, trackTrue: 180});
        await vi.advanceTimersByTimeAsync(8000);
        const nav = unit.props.memory.navPage;
        expect(nav.navmode).toBe(NavMode.APR_LEG); // Precondition
        expect(Screen.read().rows('L')[5]).toBe('CDI:±0.86NM');
        await unit.panel.cursor('L');

        const seen: [number, string][] = [];
        for (const clicks of [-1, 1, -1, -1, 1]) {
            await unit.panel.inner('L', clicks);
            await vi.advanceTimersByTimeAsync(3000); // The step stays until the next click
            seen.push([clicks, unit.panel.focused('L').text]);
        }

        expect(seen).toEqual([[-1, '0.30'], [1, '0.86'], [-1, '0.30'], [-1, '0.86'], [1, '0.86']]);
        expect(nav.navmode).toBe(NavMode.APR_LEG);
        expect(unit.errors).toEqual([]);
    });
});
