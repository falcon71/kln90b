import {describe, expect, it, vi} from 'vitest';
import {bootUnit, HeadlessUnit, moveAircraft, settle} from '../../../harness/boot';
import {approachWorld, standardRoute} from '../../../harness/fixtures';
import {bootOnStandardRoute} from '../../../harness/worldBoot';
import {angleDiff, finalCourseDeg, pointBefore} from '@klncore/testing/flight/geo';
import {airport, vor} from '@klncore/testing/navdata/builders';
import {savedFlightplan} from '../../../harness/storage';
import {Screen} from '../../../harness/render/screen';
import {APR_ARM_SWITCH, LEG_OBS_SWITCH, NO_OBS, panelXml} from '../../../harness/panelXml';
import {activeIdent} from '../../../harness/readers';
import {NavMode} from '../../../../src/data/VolatileMemory';
import type {MainPage} from '../../../../src/pages/MainPage';

/** The unit cannot read the external indicator, so the OBS course is entered on the unit and OBS shows a colon (5-35) */
const OBS_SOURCE_OFF = panelXml(NO_OBS);

/**
 * A leg from KAAA to the VOR ABC with the aircraft on it and ABC active, boxed in by the callers below. The legs lie on
 * the equator or on a meridian, so their true course is exactly 090 or 000 everywhere, and the variation is 0: the
 * course the unit takes for OBS is that course by construction. The exception is onNearEquatorLeg below
 */
async function onLeg(from: {lat: number, lon: number}, to: {lat: number, lon: number}, position: {lat: number, lon: number}, xml?: string): Promise<HeadlessUnit> {
    const kaaa = airport('KAAA', from.lat, from.lon);
    const abc = vor('ABC', to.lat, to.lon);
    // REAL: the status lines below show the msg of POSITION DIFFERS, which a FAST boot no longer posts (#468)
    const unit = await bootUnit({facilities: [kaaa, abc], position, panelXml: xml, storage: {...savedFlightplan(0, [kaaa, abc]), fastGpsAcquisition: false}});
    await settle(unit);
    expect(activeIdent(unit)).toBe('ABC'); // Precondition
    return unit;
}

/** A leg due east along the equator, KAAA (0, 8) to ABC (0, 9), with the aircraft on it at 8.4 E: OBS 090 */
const onEquatorLeg = (xml?: string) => onLeg({lat: 0, lon: 8}, {lat: 0, lon: 9}, {lat: 0, lon: 8.4}, xml);

/** A leg due north along a meridian, KAAA (0, 8) to ABC (1, 8), with the aircraft on it at 0.4 N: OBS 000 */
const onMeridianLeg = (xml?: string) => onLeg({lat: 0, lon: 8}, {lat: 1, lon: 8}, {lat: 0.4, lon: 8}, xml);

/** A leg just north of east, KAAA (0, 8) to ABC (0.003, 9), the aircraft on it at 8.4 E: the course at ABC is a hair
 * under 090, about 089.83 (the leg climbs 0.003 degrees of latitude over one degree of longitude). Unlike the two
 * helpers above this is not exactly 090, which is the point: it keeps a course just below north in reach */
const onNearEquatorLeg = (xml?: string) => onLeg({lat: 0, lon: 8}, {lat: 0.003, lon: 9}, {lat: 0.0012, lon: 8.4}, xml);

describe('MOD 2 page (characterization)', () => {
    it('shows ACTIVE MODE and the course read from the indicator in ENR-OBS (characterization)', async () => {
        const unit = await onEquatorLeg();
        unit.env.sim.set('Nav OBS:1', 'degrees', 70);
        await unit.panel.obsMode();
        await vi.advanceTimersByTimeAsync(1000);

        const screen = Screen.read();
        expect([...screen.rows('L'), ...screen.maskRows('L')].join('\n')).toMatchInlineSnapshot(`
          "ACTIVE MODE
                     
                     
          OBS 070°   
                     
          CDI:±5.00NM
          ...........
          ...........
          ...........
          ...........
          ...........
          ..........."
        `);
        expect(screen.status().left).toBe('MOD 2');
    });

    // With the default installation the unit reads an indicator it does not drive, so the course cannot be entered on
    // the unit and the colon is left out, in Leg mode too. Whether the real unit shows the colon here is not settled
    it('shows OBS ---° without a colon in ENR-LEG with the default installation (characterization)', async () => {
        const unit = await onEquatorLeg();
        await unit.panel.selectPage('L', 'MOD 2');

        const screen = Screen.read();
        expect(screen.rows('L')[3]).toBe('OBS ---°   ');
        expect(screen.status().mode).toBe('enr-leg ent');
    });
});

describe('MOD 2 page (spec)', () => {
    // 5-33, figure 5-108: in Leg mode MOD 2 offers OBS with PRESS ENT TO ACTIVATE, no course yet (dashes), the CDI scale,
    // and the ent prompt in the status line. The colon is left out of the assertion: its presence in Leg mode is not
    // settled by the figures (the characterization above shows what the unit does)
    it('shows PRESS ENT TO ACTIVATE, OBS ---° and the ent prompt in ENR-LEG (5-33)', async () => {
        const unit = await onEquatorLeg(OBS_SOURCE_OFF);
        await unit.panel.selectPage('L', 'MOD 2');

        const screen = Screen.read();
        const rows = screen.rows('L');
        expect(rows.slice(0, 3)).toEqual(['PRESS ENT  ', 'TO ACTIVATE', '           ']);
        expect(rows[3].slice(0, 3) + rows[3].slice(4)).toBe('OBS---°   ');
        expect(rows.slice(4)).toEqual(['           ', 'CDI:±5.00NM']);
        expect(screen.status().left).toBe('MOD 2');
        expect(screen.status().mode).toBe('enr-leg ent');
    });

    // 5-33 step 3 and figure 5-109: ENT activates OBS; MOD 2 then shows ACTIVE MODE and the course. 5-32: the OBS mode is
    // annunciated with the selected course (ENR:ddd). 5-35 note: the colon shows that the course can be entered on the
    // unit, which is the case when the unit cannot read the indicator. 5-36 rule 2.ii: the course keeps the deviation,
    // which on the leg itself is the leg's course, 090
    it('enters ENR-OBS with ENT and shows OBS:090° and enr:090 (5-32, 5-33, 5-35, 5-36)', async () => {
        const unit = await onEquatorLeg(OBS_SOURCE_OFF);
        await unit.panel.obsMode();
        await vi.advanceTimersByTimeAsync(1000);

        const screen = Screen.read();
        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ENR_OBS);
        expect(screen.rows('L')).toEqual(['ACTIVE MODE', '           ', '           ', 'OBS:090°   ', '           ', 'CDI:±5.00NM']);
        expect(screen.status().mode).toBe('enr:090 msg'); // No ent prompt: the page accepts no ENT in the active mode
    });

    // 5-35 steps b and c: with the colon the cursor goes to the OBS course and the inner knob selects it; 5-38 step 2:
    // the outer knob moves the cursor on to the CDI scale
    it('puts the cursor on the OBS course first and moves it to the CDI scale with the outer knob (5-35, 5-38)', async () => {
        const unit = await onEquatorLeg(OBS_SOURCE_OFF);
        await unit.panel.obsMode();
        await unit.panel.cursor('L');

        expect(unit.panel.focused('L')).toEqual({row: 3, col: 4, text: '090°'});
        await unit.panel.outer('L', 1);
        expect(unit.panel.focused('L')).toEqual({row: 5, col: 5, text: '5.00'});
    });

    // 5-35 note: without the colon the course must be changed on the external indicator. The unit reads the indicator
    // (ObsSource 1 by default) and drives none, so the cursor skips the course and lands on the CDI scale, and the
    // inner knob changes the scale, not the course
    it('reads the course from the indicator without a colon and keeps the cursor off it (5-35)', async () => {
        const unit = await onEquatorLeg();
        unit.env.sim.set('Nav OBS:1', 'degrees', 70);
        await unit.panel.obsMode();
        await vi.advanceTimersByTimeAsync(1000);
        expect(Screen.read().rows('L')[3]).toBe('OBS 070°   ');

        await unit.panel.cursor('L');
        expect(unit.panel.focused('L')).toEqual({row: 5, col: 5, text: '5.00'});
        await unit.panel.inner('L', 1);
        await vi.advanceTimersByTimeAsync(1000);

        expect(unit.props.modeController.getObsMag()).toBe(70);
        expect(Screen.read().rows('L')[3]).toBe('OBS 070°   ');
        expect(['CDI:±0.30NM', 'CDI:±1.00NM']).toContain(Screen.read().rows('L')[5]); // Another of the choices of 5-38
    });

    // 5-33: with an external LEG/OBS switch the MOD pages cannot change the mode. Figure 5-110: MOD 2 then shows PRESS
    // GPS CRS FOR, and the status line has no ent prompt
    it('shows PRESS GPS CRS FOR in ENR-LEG with the external switch, and ENT keeps LEG (5-33)', async () => {
        const unit = await onEquatorLeg(panelXml(LEG_OBS_SWITCH));
        await unit.panel.selectPage('L', 'MOD 2');

        const screen = Screen.read();
        expect(screen.rows('L').slice(0, 2)).toEqual(['PRESS GPS  ', 'CRS FOR    ']);
        expect(screen.status().mode).toBe('enr-leg msg'); // No ent prompt
        const toObs = vi.spyOn(unit.props.modeController, 'switchToEnrObsMode');
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);
        expect(toObs).not.toHaveBeenCalled();
        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ENR_LEG);
        expect(unit.errors).toEqual([]);
    });
});

// 5-35 and its notes: with an indicator the unit reads and can drive (ObsSource 1 by default, ObsTarget 1: an EFIS or
// a KA 90 on VOR 1), OBS shows a colon, the course is entered on MOD 2, and the indicator is slewed to it. Each
// calculation tick first reads the indicator (Sensors) and then ModeController.tick sets the OBS to what it read: a
// course set on the unit has to reach the indicator at once, or the indicator's old course replaces it (#261)
describe('MOD 2 OBS course with a driven indicator', () => {
    /** ObsTarget 1 with the indicator on 090, OBS mode, the cursor on the course. The fake acts on K:VOR1_SET only on
     * request (test/README.md), so it moves Nav OBS:1 here, as the sim does */
    async function drivenIndicatorOn90() {
        const unit = await onEquatorLeg(panelXml({'Output.ObsTarget': 1}));
        unit.env.sim.applyObsKeyEvents = true;
        unit.env.sim.set('Nav OBS:1', 'degrees', 90);
        await unit.panel.obsMode();
        await vi.advanceTimersByTimeAsync(1000);
        await unit.panel.cursor('L');
        return unit;
    }

    // 5-35 note: the colon shows that the course can be entered on the unit, and the cursor goes to it
    it('OBS:090° with a colon and the cursor on the course with a driven indicator (5-35)', async () => {
        const unit = await drivenIndicatorOn90();

        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ENR_OBS);
        expect(Screen.read().rows('L')[3]).toBe('OBS:090°   ');
        expect(unit.panel.focused('L')).toEqual({row: 3, col: 4, text: '090°'});
    });

    it('keeps a course turned on MOD 2 and slews the indicator to it (5-35, #261)', async () => {
        const unit = await drivenIndicatorOn90();

        await unit.panel.inner('L', 3);
        await vi.advanceTimersByTimeAsync(2000);

        expect(Math.round(unit.props.modeController.getObsMag())).toBe(93);
        expect(Math.round(unit.env.sim.get('Nav OBS:1', 'degrees'))).toBe(93);
    });

    // 5-36: with an indicator the unit drives, the unit chooses the course on the switch to OBS so that the deviation
    // stays, and 5-35: the indicator is slewed to it. In LEG the unit writes the DTK to the indicator, so MOD 2 is
    // selected first and the indicator is turned to 120 only then, right before the ENT; the equator leg runs 090
    it('slews a driven indicator to the course the unit chooses on the switch to OBS (5-35, 5-36, #261)', async () => {
        const unit = await onEquatorLeg(panelXml({'Output.ObsTarget': 1}));
        unit.env.sim.applyObsKeyEvents = true;
        await unit.panel.selectPage('L', 'MOD 2');
        unit.env.sim.set('Nav OBS:1', 'degrees', 120);

        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(2000);
        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ENR_OBS);

        expect(Math.round(unit.props.modeController.getObsMag())).toBe(90);
        expect(Math.round(unit.env.sim.get('Nav OBS:1', 'degrees'))).toBe(90);
    });
});

describe('MOD 2 OBS course knob (spec)', () => {
    // 5-35: the left inner knob selects the course; the KLN 89 trainer steps one degree per click, and the status line
    // follows with the course (5-32)
    it('steps the OBS course one degree per click (5-35, checked in the KLN 89 trainer, 2026-10-07)', async () => {
        const unit = await onEquatorLeg(OBS_SOURCE_OFF);
        await unit.panel.obsMode();
        await unit.panel.cursor('L');

        await unit.panel.inner('L', 3);
        expect(Screen.read().rows('L')[3]).toBe('OBS:093°   ');
        expect(Screen.read().status().mode).toBe('enr:093 msg');

        await unit.panel.inner('L', -5);
        expect(Screen.read().rows('L')[3]).toBe('OBS:088°   ');
        expect(unit.props.modeController.getObsMag()).toBeCloseTo(88, 3);
    });

    // 5-35: the KLN 89 trainer shows north as 000, never 360, and the course wraps between 000 and 359. A leg due north
    // along a meridian gives a course of exactly 0, so the wrap is seen from a clean 000
    it('shows north as 000° and wraps between 000° and 359° (5-35, checked in the KLN 89 trainer, 2026-10-07)', async () => {
        const unit = await onMeridianLeg(OBS_SOURCE_OFF);
        await unit.panel.obsMode();
        await unit.panel.cursor('L');
        expect(unit.props.modeController.getObsMag()).toBe(0); // Precondition: exactly north
        expect(Screen.read().rows('L')[3]).toBe('OBS:000°   ');

        await unit.panel.inner('L', -1);
        expect(Screen.read().rows('L')[3]).toBe('OBS:359°   ');

        await unit.panel.inner('L', 1);
        expect(Screen.read().rows('L')[3]).toBe('OBS:000°   ');
    });
});

// Checked in the KLN 89 trainer, 2026-10-25 (the second OBS block): one click of the knob sets the course shown plus or
// minus one as a whole magnetic degree, so a held fraction is lost. The standard leg KAAA - ABC, ABC at a variation of
// 0, gives an OBS course with a fraction: the leg's course at ABC, 051.03 (finalCourseDeg)
describe('MOD 2 OBS course knob from a course with a fraction (checked in the KLN 89 trainer, 2026-10-25, #425)', () => {
    const {kaaa, abc} = standardRoute();

    /** OBS mode on the standard leg 5 NM before ABC, the course entered on the unit, the cursor on the course */
    async function onCourse5103() {
        const unit = await bootOnStandardRoute({position: pointBefore(kaaa, abc, 5), panelXml: OBS_SOURCE_OFF});
        await unit.panel.obsMode();
        await unit.panel.cursor('L');
        const course = unit.props.modeController.getObsMag();
        expect(finalCourseDeg(kaaa, abc)).toBeCloseTo(51.03, 2); // Preconditions: the course has a fraction
        expect(Math.abs(course - finalCourseDeg(kaaa, abc))).toBeLessThan(1e-6);
        expect(Screen.read().rows('L')[3]).toBe('OBS:051°   ');
        return unit;
    }

    it('steps 051.03 up to exactly 052 (checked in the KLN 89 trainer, 2026-10-25, #425)', async () => {
        const unit = await onCourse5103();

        await unit.panel.inner('L', 1);

        expect(Math.abs(unit.props.modeController.getObsMag() - 52)).toBeLessThan(1e-6);
    });

    it('steps 051.03 down to exactly 050 (checked in the KLN 89 trainer, 2026-10-25, #425)', async () => {
        const unit = await onCourse5103();

        await unit.panel.inner('L', -1);

        expect(Math.abs(unit.props.modeController.getObsMag() - 50)).toBeLessThan(1e-6);
    });

    // The course 359.6 shows as 000 (checked in the KLN 89 trainer, 2026-10-07), so one click up gives 001
    it('steps 359.6, shown as 000, up to exactly 001 (checked in the KLN 89 trainer, 2026-10-07 and 2026-10-25, #425)', async () => {
        const unit = await onCourse5103();
        unit.props.modeController.setObsOnUnit(359.6);
        await vi.advanceTimersByTimeAsync(1000);
        expect(Screen.read().rows('L')[3]).toBe('OBS:000°   ');

        await unit.panel.inner('L', 1);

        expect(Math.abs(unit.props.modeController.getObsMag() - 1)).toBeLessThan(1e-6);
    });
});

// 5-35 and the KLN 89 trainer (2026-10-07): the OBS course shows 000, never 360. On the near-equator leg the course the
// unit takes is its course at ABC, about 089.83 (finalCourseDeg of the leg). A click of the knob lands on a whole degree
// (checked in the KLN 89 trainer, 2026-10-25, #425), so ninety clicks to the left end on exactly 000, and the knob no
// longer reaches a course just under 360. Such a course (359.83, the leg's course less 90) is set on the unit instead,
// as a Direct To or a change of the variation can leave one; the row shows it as 000 (the 90B pads with zeros). The 89
// trainer also showed a bearing going from 359 to 0 and never 360 (2026-10-08, T34)
describe('MOD 2 OBS course just below north', () => {
    /** The near-equator leg with the course entered on the unit, OBS mode */
    async function onNearEquatorObs() {
        const unit = await onNearEquatorLeg(OBS_SOURCE_OFF);
        await unit.panel.obsMode();
        const course = unit.props.modeController.getObsMag();
        expect(course).toBeGreaterThan(89.5); // Precondition: just below 090
        expect(course).toBeLessThan(90);
        return unit;
    }

    // Before #425 the course kept its fraction over the clicks and ended at 359.83
    it('turns the course 90 degrees left from a leg just north of east to exactly 000 (5-35, checked in the KLN 89 trainer, 2026-10-25, #425)', async () => {
        const unit = await onNearEquatorObs();
        await unit.panel.cursor('L');

        await unit.panel.inner('L', -90);

        expect(Math.abs(angleDiff(unit.props.modeController.getObsMag(), 0))).toBeLessThan(1e-6);
        expect(Screen.read().rows('L')[3]).toBe('OBS:000°   ');
    }, 30_000); // 90 clicks of the knob, 22.5 s of simulated time with every tick running

    it('shows a course just below north as 000° (5-35, checked in the KLN 89 trainer, 2026-10-07, #263)', async () => {
        const unit = await onNearEquatorObs();
        const mc = unit.props.modeController;
        mc.setObsOnUnit(mc.getObsMag() - 90);
        await vi.advanceTimersByTimeAsync(1000);
        expect(mc.getObsMag()).toBeGreaterThanOrEqual(359.5); // Precondition: 359.83, just below north
        expect(mc.getObsMag()).toBeLessThan(360);

        expect(Screen.read().rows('L')[3]).toBe('OBS:000°   ');
    });
});

// With the external LEG/OBS switch OBS mode can end while the left cursor is on the course of MOD 2 (5-33). A course that is
// no field any more loses the cursor (#217), and in LEG mode no knob on MOD 2 may set a course. Each pin has its setup in a
// sibling that passes
describe('MOD 2 when the external switch ends OBS mode with the cursor on the course (#676)', () => {
    /** The switch to OBS or LEG; the unit reads it in the next calculation tick, the page follows in its display ticks */
    async function setSwitch(unit: HeadlessUnit, obs: boolean): Promise<void> {
        unit.env.sim.set('GPS OBS ACTIVE', 'bool', obs);
        await vi.advanceTimersByTimeAsync(2000);
    }

    /** OBS mode by the switch, the course 050 set on the unit, the left cursor on it */
    async function onCourse050(): Promise<HeadlessUnit> {
        const unit = await onEquatorLeg(panelXml({...LEG_OBS_SWITCH, ...NO_OBS}));
        await unit.panel.selectPage('L', 'MOD 2');
        await setSwitch(unit, true);
        await unit.panel.cursor('L');
        await unit.panel.inner('L', -40);
        await vi.advanceTimersByTimeAsync(1000);
        return unit;
    }

    const onMessagePage = (unit: HeadlessUnit): boolean => (unit.props.pageManager.getCurrentPage() as MainPage).isMessagePageShown();

    /** The same, the MSG page over MOD 2, then LEG mode */
    async function legUnderMessagePage(): Promise<HeadlessUnit> {
        const unit = await onCourse050();
        await unit.panel.msg();
        await setSwitch(unit, false);
        return unit;
    }

    const DASHES = {row: 3, col: 4, text: '---°'};

    it('has the cursor on the course in OBS mode, and shows dashes for the course in LEG mode (setup of #676)', async () => {
        const unit = await onCourse050();
        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ENR_OBS);
        expect(unit.panel.focused('L')).toEqual({row: 3, col: 4, text: '050°'});

        await setSwitch(unit, false);

        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ENR_LEG);
        expect(Screen.read().rows('L')[3]).toBe('OBS:---°   ');
        expect(Screen.read().status().left).toBe('CRSR');
        expect(unit.errors).toEqual([]);
    });

    it.fails('moves the cursor off the course field in the display ticks after the switch to LEG (#217, #676)', async () => {
        const unit = await onCourse050();

        await setSwitch(unit, false);

        expect(unit.panel.focused('L')).not.toEqual(DASHES);
    });

    it('closes the MSG page with the inner knob in LEG mode, on the course 050 that was set (setup of #676)', async () => {
        const unit = await legUnderMessagePage();
        const nav = unit.props.memory.navPage;
        expect(onMessagePage(unit)).toBe(true);
        expect(nav.navmode).toBe(NavMode.ENR_LEG);
        expect(nav.desiredTrack).toBeCloseTo(50, 0);
        //36 NM west of ABC with a course of 050 through it: 36 * sin(40) left of the course, which is negative
        expect(Math.abs(nav.xtkToActive! + 36 * Math.sin(40 * Math.PI / 180))).toBeLessThan(0.5);

        await unit.panel.inner('L', 1);
        await vi.advanceTimersByTimeAsync(2000);

        expect(onMessagePage(unit)).toBe(false);
        expect(Screen.read().rows('L')[0]).not.toBe('ACTIVE MODE');
        expect(nav.navmode).toBe(NavMode.ENR_LEG);
        expect(unit.errors).toEqual([]);
    });

    it.fails('changes neither the DTK nor the cross track with that click (#676)', async () => {
        const unit = await legUnderMessagePage();
        const nav = unit.props.memory.navPage;
        const [dtk, xtk] = [nav.desiredTrack!, nav.xtkToActive!];

        await unit.panel.inner('L', 1);
        await vi.advanceTimersByTimeAsync(2000);

        expect([nav.desiredTrack!.toFixed(1), nav.xtkToActive!.toFixed(1)]).toEqual([dtk.toFixed(1), xtk.toFixed(1)]);
    });
});

describe('MOD 2 CDI scale field with an approach armed 40 NM from the airport (#160)', () => {
    /** 40 NM north of KPRC with the approach loaded, armed with the GPS APR switch, MOD 2 in view */
    async function armedAt40WithMod2() {
        const w = approachWorld();
        const unit = await bootUnit({
            facilities: w.facilities, position: w.north(40),
            panelXml: panelXml(APR_ARM_SWITCH),
            storage: {...savedFlightplan(0, [w.enraa, w.kprc]), turnAnticipation: false},
        });
        await settle(unit);
        await unit.panel.loadProcedure('APT 8');
        await vi.advanceTimersByTimeAsync(6000);
        await unit.panel.press('KLN90B_ApprArm_Push');
        await unit.panel.selectPage('L', 'MOD 2');
        await vi.advanceTimersByTimeAsync(1000);
        return unit;
    }

    // 6-1: the control for the #160 test below. Armed beyond 30 NM the scale stays at 5 NM, and MOD 2 is in view
    it('armed 40 NM from the airport by the switch, MOD 2 shown (6-1)', async () => {
        const unit = await armedAt40WithMod2();

        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ARM_LEG);
        expect(unit.props.memory.navPage.xtkScale).toBe(5);
        expect(Screen.read().status().left).toBe('MOD 2');
    });

    // 5-38, 6-1: armed beyond 30 NM the scale stays 5 NM, and MOD 2 shows the scale in use (5-38)
    it('shows CDI:±5.00NM when armed by the switch 40 NM from the airport (5-38, 6-1, #160)', async () => {
        const unit = await armedAt40WithMod2();

        expect(Screen.read().rows('L')[5]).toBe('CDI:±5.00NM');
    });
});

// 5-38 note: as on MOD 1 (Mod1Page.test.ts): MOD 2 is in view while the unit arms within 30 NM and ramps to 1 NM; a knob
// click to the wider side then leaves 1 NM, and the CDI output stays a number
describe('MOD 2 CDI scale when the unit arms with the page in view', () => {
    /** MOD 2 in view 40 NM north, then the aircraft moves to 25 NM: the unit arms and ramps to 1 NM; the cursor on the scale */
    async function armedWithMod2InView() {
        const w = approachWorld();
        const unit = await bootUnit({
            facilities: w.facilities, position: w.north(40),
            panelXml: panelXml(APR_ARM_SWITCH),
            storage: {...savedFlightplan(0, [w.enraa, w.kprc]), turnAnticipation: false},
        });
        await settle(unit);
        await unit.panel.loadProcedure('APT 8');
        await unit.panel.selectPage('L', 'MOD 2');
        await moveAircraft(unit, w.north(25), {groundspeedKt: 120, trackTrue: 180});
        await vi.advanceTimersByTimeAsync(40_000); // The unit arms within 30 NM and ramps the scale to 1 NM in 30 s (6-1, 6-3)
        await unit.panel.cursor('L');
        await unit.panel.cursorTo('L', '1.00');
        return unit;
    }

    it('keeps a valid CDI scale when the knob turns after the unit armed with MOD 2 in view (5-38, #260)', async () => {
        const unit = await armedWithMod2InView();
        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ARM_LEG); // Preconditions
        expect(unit.panel.focused('L').text).toBe('1.00');

        await unit.panel.inner('L', 1);
        await vi.advanceTimersByTimeAsync(2000);

        expect(unit.props.memory.navPage.xtkScale).toBe(1);
        expect(unit.env.sim.get('GPS CDI SCALING', 'meters')).toBeCloseTo(1852, 6);
    });

    // The design of 2026-12-29, 5.4 and 5.5 (#660), as on MOD 1 (Mod1Page.test.ts)
    it('shows the scale in use on the ramp to 1 NM, and the knob sets 1.00 and goes back to the ramp', async () => {
        const w = approachWorld();
        const unit = await bootUnit({
            facilities: w.facilities, position: w.north(40),
            panelXml: panelXml(APR_ARM_SWITCH),
            storage: {...savedFlightplan(0, [w.enraa, w.kprc]), turnAnticipation: false},
        });
        await settle(unit);
        await unit.panel.loadProcedure('APT 8');
        await unit.panel.selectPage('L', 'MOD 2');
        await moveAircraft(unit, w.north(25), {groundspeedKt: 120, trackTrue: 180});
        for (let i = 0; i < 24 && Screen.read().rows('L')[5] !== 'CDI:±4.60NM'; i++) {
            await vi.advanceTimersByTimeAsync(250);
        }
        expect(Screen.read().rows('L')[5]).toBe('CDI:±4.60NM'); // 3 s into the ramp

        await unit.panel.cursor('L');
        await unit.panel.inner('L', -1);
        expect(unit.panel.focused('L').text).toBe('1.00');
        await vi.advanceTimersByTimeAsync(3750); // With the cursor and the click before it 4.25 s, so four calculations
        await unit.panel.inner('L', 1);

        //7.3 s into it, 5 - 4 x 7.3 / 30: the ramp moves ten times a second since #643 (the design of 2026-12-29, 4.2)
        expect(unit.panel.focused('L').text).toBe('4.03');
    });
});
