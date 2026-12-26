import {FSComponent, UnitType, VNode} from "@microsoft/msfs-sdk";
import {Feet} from "@klncore/data/Units";
import {PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController, Field} from "./CursorController";
import type {MainPage} from "./MainPage";
import {StepField} from "../controls/selects/StepField";
import {TextDisplay} from "../controls/displays/TextDisplay";
import {STATUS_COLUMNS} from "../Screen";
import {EVT_SCAN_LEFT, EVT_SCAN_RIGHT} from "../HEvents";
import {METERS_PER_FOOT, safeAltitude, stepBaro} from "../data/UnitFormat";
import {VnavState} from "../data/Vnav";
import {isBaroTransmitted} from "../settings/KLN89BPlaneSettings";

/** The top of the altitude fields: five digits of feet, by 100 (design of session 14, section 9.1: a call) */
const MAX_ALTITUDE_FT = 99900;
/** The same top in meters, on the grid of 10: the largest 10 m whose feet stay within MAX_ALTITUDE_FT (a call) */
const MAX_ALTITUDE_M = Math.floor(MAX_ALTITUDE_FT * METERS_PER_FOOT / 10) * 10;
/** The top of the groundspeed: three digits (a call) */
const MAX_GROUNDSPEED = 999;
/** The largest vertical speed of the field in fpm (the trainer, 2026-12-09, C2; #501) */
const MAX_VS_FPM = 9900;
/** The same in meters a minute, on the grid of 10, so that it never shows a rate above 9900 fpm (a call) */
const MAX_VS_MPM = Math.floor(MAX_VS_FPM * METERS_PER_FOOT / 10) * 10;
/** The largest offset either way in the two cells of its digits */
const MAX_OFFSET = 99;
/** The countdown shows `Vnv Armed` above this: a time that would round to 60:00 is Armed (design, section 9.4) */
const COUNTDOWN_LIMIT_S = 3599.5;

/**
 * The two pages the ALT button shows over the page area (3-58, 4-15 step 8; design of session 14, sections 7 to 9; the
 * KLN 89 trainer, 2026-12-09, report-session-14-alt.md, section A). They are pushed over the page shown, as the Direct To
 * page is: no slot of the page tree, no page bar (no page type), the page id `ALT 1` / `ALT 2` in status row 3 while the cursor is off,
 * the active waypoint's ident in status row 1. Both take the mode field's stop. MainPage.altPressed opens them, swaps
 * them and closes them.
 *
 * - **Each page opens with the cursor on** (openWithCursor), ALT 1 on the barometer, ALT 2 on the selected altitude,
 *   whatever it was before. CRSR from off lands on the page's first own field, by the cursor's rules (A4).
 * - **With the cursor off** the inner knob, pushed, either way, swaps ALT 1 and ALT 2, the new one with its cursor off
 *   (A4). The outer knob is not handled, so MainPage pops the page and the knob acts on the page beneath (A4). The pulled
 *   inner knob acts on the page beneath too (a call: not tried). CLR and ENT do nothing.
 * - NRST drops the page (closesForNearestMenu, A5); MSG keeps it beneath the message page with its cursor as it is
 *   (closesForMessagePage false, MainPage.messagePressed; A5). Nothing closes it by itself.
 */
export abstract class AltPage extends FourLinePage {
    readonly pageType = null;
    readonly pageNumber = null;

    constructor(props: PageProps, protected readonly mainPage: MainPage) {
        super(props);
    }

    /** `ALT 1` or `ALT 2`, in status row 3 while the cursor is off (A2) */
    protected abstract pageId(): string;

    /** The field ALT puts the cursor on (A1) */
    protected abstract openingField(): Field;

    /** The other ALT page, which the inner knob with the cursor off swaps in */
    protected abstract otherPage(): AltPage;

    /**
     * ALT opens the page with the cursor on its opening field (A1: also after the cursor had been elsewhere or off), also
     * in OBS mode, where the cursor would start on the course (a call: the trainer opened the pages in Leg mode only).
     * A page without any stop opens with the cursor off: ALT 1 with the barometer from an air data computer while the
     * unit reads the course from the indicator, so that `Leg` is no stop either (the maintainer, 2026-12-13)
     */
    public openWithCursor(): void {
        if (!this.cursorController.cursorActive && !this.cursorController.toggleCursor()) {
            return;
        }
        this.cursorController.focusField(this.openingField());
    }

    public override statusRow(): string | null {
        return this.isCursorActive() ? null : this.pageId().padEnd(STATUS_COLUMNS, ' ');
    }

    /** NRST drops the page, so that CLR on the menu returns to the page beneath (A5); ALT over it, MainPage.altPressed */
    public override closesForNearestMenu(): boolean {
        return true;
    }

    /** MSG keeps the page beneath the message page, whose second MSG returns to it (A5) */
    public override closesForMessagePage(): boolean {
        return false;
    }

    /** MSG leaves the cursor on, so that the second MSG returns to the page with its cursor on its field (A5) */
    public override keepsCursorUnderMessagePage(): boolean {
        return true;
    }

    /** The inner knob with the cursor off swaps the two pages, either way (A4) */
    public override innerLeft(): boolean {
        this.swap();
        return true;
    }

    public override innerRight(): boolean {
        this.swap();
        return true;
    }

    private swap(): void {
        this.mainPage.popPage(this);
        this.mainPage.pushPage(this.otherPage());
    }

    /**
     * The pulled inner knob with the cursor off closes the page and acts on the page beneath, as the outer knob does (a
     * call). With the cursor on the turn goes to the field as the pushed knob's (MainPage; the trainer, B: the barometer)
     */
    public override scanLeft(): boolean {
        return !this.isCursorActive() && this.mainPage.popAndDispatch(EVT_SCAN_LEFT);
    }

    public override scanRight(): boolean {
        return !this.isCursorActive() && this.mainPage.popAndDispatch(EVT_SCAN_RIGHT);
    }

    /** Whether the altitudes are in meters (SET 8, 3-58) */
    protected inMeters(): boolean {
        return this.props.unitFormat.altitudeUnit() === 'm';
    }
}

type Alt1Children = {
    baro: StepField,
    baroPad: TextDisplay,
    baroUnit: TextDisplay,
    msa: TextDisplay,
    msaUnit: TextDisplay,
    esa: TextDisplay,
    esaUnit: TextDisplay,
};

/**
 * ALT 1 (3-58, 3-59; design of session 14, section 8; the trainer, 2026-12-09, section B). The page area's cells:
 *
 * ```
 *         0000000000111111
 *         0123456789012345
 * row 0  |  BARO:29.92"   |   the value 7-11, " 12; in mB and hP right-aligned 8-11, the unit 12-13
 * row 1  |                |
 * row 2  |  MSA   2800ft  |   the value right-aligned 7-11 (dashes 7-11), the unit from 12
 * row 3  |  ESA   3200ft  |
 * ```
 *
 * - The barometer is one value (stepBaro): 0.01" or one whole mB or hP a click, at once, wrapping; ENT and CLR do nothing.
 *   It is the core's Airdata.barometer, whose tick saves it. It is no field while an air data computer sends the
 *   barometer (`Input.Airdata.IsInterfaced` with a `BaroSource` other than 0), as on the KLN 90B's ALT page (a call).
 * - The MSA and the ESA come from AltitudeMinimums, computed in the calculation tick while the page asks; dashes for
 *   null. In meters (the trainer, 2026-12-05: `1040m`) the value is rounded up to 10 m (a call: a minimum altitude
 *   never shown below its feet).
 */
export class Alt1Page extends AltPage {
    readonly children: UIElementChildren<Alt1Children>;
    readonly cursorController: CursorController;

    constructor(props: PageProps, mainPage: MainPage) {
        super(props, mainPage);
        const baroTransmitted = isBaroTransmitted(props.planeSettings);
        const airdata = props.airdata;
        this.children = new UIElementChildren<Alt1Children>({
            baro: new StepField(() => this.baroMetric() ? 4 : 5, () => this.baroText(),
                direction => airdata.barometer = stepBaro(airdata.barometer, props.unitFormat.baroUnit(), direction),
                () => baroTransmitted),
            baroPad: new TextDisplay(''),
            baroUnit: new TextDisplay('"   '),
            msa: new TextDisplay('-----'),
            msaUnit: new TextDisplay('ft  '),
            esa: new TextDisplay('-----'),
            esaUnit: new TextDisplay('ft  '),
        });
        this.cursorController = new CursorController(this.children);
    }

    protected pageId(): string {
        return 'ALT 1';
    }

    protected openingField(): Field {
        return this.children.get('baro');
    }

    protected otherPage(): AltPage {
        return new Alt2Page(this.props, this.mainPage);
    }

    private baroMetric(): boolean {
        return this.props.unitFormat.baroUnit() !== 'inHg';
    }

    /** The value shown: `29.92` in inHg, the whole mB or hP right-aligned in four cells */
    private baroText(): string {
        const inHg = this.props.airdata.barometer;
        if (!this.baroMetric()) {
            return (Math.round(inHg * 100) / 100).toFixed(2);
        }
        return String(Math.round(UnitType.IN_HG.convertTo(inHg, UnitType.HPA))).padStart(4, ' ');
    }

    /** An MSA or ESA right-aligned in five cells, or dashes */
    private altitudeText(feet: Feet | null): string {
        if (feet === null) {
            return '-----';
        }
        return String(safeAltitude(feet, this.props.unitFormat)).padStart(5, ' ');
    }

    render(): VNode {
        const c = this.children;
        return (
            <pre>
                {'  BARO:'}{c.get('baroPad').render()}{c.get('baro').render()}{c.get('baroUnit').render()}{'\n'}
                {' '.repeat(16)}{'\n'}
                {'  MSA  '}{c.get('msa').render()}{c.get('msaUnit').render()}{'\n'}
                {'  ESA  '}{c.get('esa').render()}{c.get('esaUnit').render()}
            </pre>
        );
    }

    override tick(blink: boolean): void {
        super.tick(blink);
        const c = this.children;
        const metric = this.baroMetric();
        c.get('baroPad').text = metric ? ' ' : '';
        c.get('baroUnit').text = metric ? `${this.props.unitFormat.baroUnit()}  ` : '"   ';
        const minimums = this.props.altitudeMinimums;
        const unit = `${this.props.unitFormat.altitudeUnit()}  `.padEnd(4, ' ');
        c.get('msa').text = this.altitudeText(minimums.msa());
        c.get('msaUnit').text = unit;
        c.get('esa').text = this.altitudeText(minimums.esa());
        c.get('esaUnit').text = unit;
    }
}

type Alt2Children = {
    indicated: StepField,
    selected: StepField,
    waypoint: StepField,
    offset: StepField,
    groundspeed: StepField,
    verticalSpeed: StepField,
    state: TextDisplay,
    indicatedColon: TextDisplay,
    offsetUnit: TextDisplay,
    verticalSpeedUnit: TextDisplay,
};

/**
 * ALT 2, VNAV (4-17 to 4-20; design of session 14, sections 9.1, 9.2 and 9.4; the trainer, 2026-12-09, section C).
 * The page area's cells:
 *
 * ```
 *         0000000000111111
 *         0123456789012345
 * row 0  |Vnv Inactive    |   the state (9.4)
 * row 1  |:08000 to :01900|   ':' 0 while the indicated altitude is a field; the indicated 1-5; the selected 11-15
 * row 2  |KDBQ  :  -02nm  |   the waypoint 0-4 (underline 0-5); ':' 6 always, no field; the offset 9-11; the unit 12-13
 * row 3  |GS:130  -0800fpm|   the groundspeed 3-5; the vertical speed 8-12; the unit 13-15
 * ```
 *
 * The page owns no VNAV rule: every field calls the engine (data/Vnav.ts), whose state is `memory.vnav`. The fields,
 * in cursor order, each a StepField that applies at every click, ENT and CLR doing nothing (C2):
 *
 * - **Indicated altitude:** without an altitude input the entered one (the kept setting vnavFromAltitude), 100 ft a
 *   click, floor 0, with `:`; with an input the indicated altitude rounded to 100 ft, no `:` and no field (4-17 note).
 *   While VNAV is armed or active the entered one is no field either and loses its `:` (C1, A3).
 * - **Selected altitude:** 100 ft a click, floor 0, top 99900 (a call); the altitude the alert watches (4-15 step 7).
 * - **Waypoint:** the engine's selector over the active waypoint and the later FPL 0 waypoints; blank with nothing
 *   active, still a stop (C2).
 * - **Offset:** 1 NM a click, -99 to the engine's cap, `+00` at 0 (C2).
 * - **Groundspeed:** 1 kt a click, floor 0, top 999 (a call); kept (vnavGroundspeed).
 * - **Vertical speed:** 100 fpm a click, 0 to 9900 in size; turned away from 0 the path steepens: counter-clockwise in
 *   a descent (C2), clockwise in a climb (a call). The sign is the path's direction. Inactive it shows the required
 *   rate (9.2) or dashes; **the cursor moved onto it** while VNAV is inactive starts VNAV (Vnav.startByCursor, 4-18
 *   figure 4-63), once: a cursor that rests there starts nothing again (the KLN 90B's Nav4Page, #73, #194). With the
 *   cursor on it while inactive it shows `+0000`: on dashes, at a required rate of 0, after it was turned to 0; there
 *   the knob can only lay a path where the required rate is a number other than 0 (a call: the trainer showed only
 *   that +0000 does not turn further towards a positive rate in a descent). Armed or active at an entered groundspeed
 *   of 0 it shows `+0000`, which the knob cannot change.
 *
 * **In metric** (SET 8; 4-15, 4-18; the trainer, 2026-12-05): the altitudes in meters, 10 m a click; the offset in km,
 * 1 km a click, up to 99 km and the cap; the groundspeed in k/h, 1 a click; the vertical speed in meters a minute, 10 a
 * click, up to 3010 (9900 fpm). The engine keeps feet, NM, knots and fpm: a click steps the value shown and stores the
 * stored unit's value of it, which shows as that value again, so that no click stalls on a rounding (Review Focus 2).
 */
export class Alt2Page extends AltPage {
    readonly children: UIElementChildren<Alt2Children>;
    readonly cursorController: CursorController;
    /** Whether the cursor was on the vertical speed at the last display tick */
    private verticalSpeedWasFocused = false;

    constructor(props: PageProps, mainPage: MainPage) {
        super(props, mainPage);
        const vnav = props.vnav;
        const entered = props.userSettings.getSetting('vnavFromAltitude');
        this.children = new UIElementChildren<Alt2Children>({
            indicated: new StepField(5, () => this.indicatedText(),
                direction => vnav.setFromAltitude(this.stepAltitude(entered.get(), direction)),
                () => !this.indicatedIsField()),
            selected: new StepField(5, () => this.altitudeText(this.props.memory.vnav.selectedAltitude),
                direction => vnav.setSelectedAltitude(this.stepAltitude(this.props.memory.vnav.selectedAltitude, direction))),
            waypoint: new StepField(6, () => vnav.shownWaypoint()?.icaoStruct.ident ?? '', direction => vnav.stepWaypoint(direction)),
            offset: new StepField(3, () => this.offsetText(), direction => this.stepOffset(direction)),
            groundspeed: new StepField(3, () => String(this.shownGroundspeed()).padStart(3, '0'), direction => this.stepGroundspeed(direction)),
            verticalSpeed: new StepField(5, () => this.verticalSpeedText(), direction => this.stepVerticalSpeed(direction)),
            state: new TextDisplay(' '.repeat(16)),
            indicatedColon: new TextDisplay(':'),
            offsetUnit: new TextDisplay('nm  '),
            verticalSpeedUnit: new TextDisplay('fpm'),
        });
        this.cursorController = new CursorController(this.children);
    }

    protected pageId(): string {
        return 'ALT 2';
    }

    protected openingField(): Field {
        return this.children.get('selected');
    }

    protected otherPage(): AltPage {
        return new Alt1Page(this.props, this.mainPage);
    }

    private isInactive(): boolean {
        return this.props.memory.vnav.state === VnavState.Inactive;
    }

    /** The entered indicated altitude is a field without an altitude input while VNAV is inactive (4-17 note; C1) */
    private indicatedIsField(): boolean {
        return this.props.airdata.getIndicatedAlt() === null && this.isInactive();
    }

    private indicatedText(): string {
        const input = this.props.airdata.getIndicatedAlt();
        if (input === null) {
            return this.altitudeText(this.props.userSettings.getSetting('vnavFromAltitude').get());
        }
        //4-17 note: the indicated altitude of the input, rounded to 100 ft (to 10 m in meters)
        return this.altitudeText(this.inMeters() ? input : Math.round(input / 100) * 100);
    }

    /** An altitude in five digits, zero padded, in the unit of SET 8: whole feet, or meters rounded to 10 */
    private altitudeText(feet: Feet): string {
        return fiveDigits(this.inMeters() ? roundTo10(feet * METERS_PER_FOOT) : Math.round(feet));
    }

    /**
     * One click of an altitude field: the next hundred feet in the direction, also from a value off the grid (feet stored
     * from meters, the selected altitude copied at the end of a path), floor 0; in meters the shown value plus or minus
     * 10, stored as its whole feet
     */
    private stepAltitude(feet: Feet, direction: 1 | -1): Feet {
        if (this.inMeters()) {
            const meters = clamp(roundTo10(feet * METERS_PER_FOOT) + 10 * direction, 0, MAX_ALTITUDE_M);
            return Math.round(meters / METERS_PER_FOOT);
        }
        const next = direction === 1 ? Math.floor(feet / 100) * 100 + 100 : Math.ceil(feet / 100) * 100 - 100;
        return clamp(next, 0, MAX_ALTITUDE_FT);
    }

    private inKm(): boolean {
        return this.props.unitFormat.distanceUnit() === 'km';
    }

    /** The offset shown in whole NM or km */
    private shownOffset(): number {
        const nm = this.props.memory.vnav.offsetNm;
        return noNegativeZero(Math.round(this.inKm() ? UnitType.NMILE.convertTo(nm, UnitType.KILOMETER) : nm));
    }

    private offsetText(): string {
        const offset = this.shownOffset();
        return (offset < 0 ? '-' : '+') + String(Math.abs(offset)).padStart(2, '0');
    }

    /** One click of the offset: the engine clamps it to -99 and its cap; in km the cap is the whole km of it, at most 99 */
    private stepOffset(direction: 1 | -1): void {
        const vnav = this.props.vnav;
        const next = this.shownOffset() + direction;
        if (!this.inKm()) {
            vnav.setOffset(next);
            return;
        }
        const capKm = Math.min(MAX_OFFSET, Math.floor(UnitType.NMILE.convertTo(vnav.offsetCap(), UnitType.KILOMETER)));
        const km = clamp(next, -MAX_OFFSET, capKm);
        if (km !== this.shownOffset()) {
            vnav.setOffset(UnitType.KILOMETER.convertTo(km, UnitType.NMILE));
        }
    }

    /** The entered groundspeed in whole knots or k/h */
    private shownGroundspeed(): number {
        return Math.round(this.props.unitFormat.speed(this.props.userSettings.getSetting('vnavGroundspeed').get()));
    }

    private stepGroundspeed(direction: 1 | -1): void {
        const shown = this.shownGroundspeed();
        const next = clamp(shown + direction, 0, MAX_GROUNDSPEED);
        if (next !== shown) {
            this.props.vnav.setGroundspeed(this.inKm() ? UnitType.KPH.convertTo(next, UnitType.KNOT) : next);
        }
    }

    private verticalSpeedFocused(): boolean {
        return this.isCursorActive() && this.children.get('verticalSpeed').isFocused;
    }

    /**
     * The vertical speed shown, signed, in fpm or meters a minute; null for dashes. With the cursor on it `+0000` where it
     * would show dashes, and while VNAV is inactive (9.1)
     */
    private shownVerticalSpeed(): number | null {
        const vnav = this.props.vnav;
        const focused = this.verticalSpeedFocused();
        if (focused && this.isInactive()) {
            return 0;
        }
        const rate = vnav.shownRate();
        if (rate === null) {
            return focused ? 0 : null;
        }
        return this.inMeters() ? noNegativeZero(roundTo10(rate * METERS_PER_FOOT)) : vnav.shownVerticalSpeed();
    }

    private verticalSpeedText(): string {
        const shown = this.shownVerticalSpeed();
        if (shown === null) {
            return '-----';
        }
        return (shown < 0 ? '-' : '+') + String(Math.abs(shown)).padStart(4, '0');
    }

    /**
     * One click of the vertical speed (4-19 step 6, 4-20; 9.1): away from 0 in the path's direction steepens, towards it
     * flattens, 0 makes VNAV inactive and stops there. The path's direction is the laid one, or while inactive the
     * direction of the required rate; nothing turns while no path can be laid or the rate shows dashes
     */
    private stepVerticalSpeed(direction: 1 | -1): void {
        const vnav = this.props.vnav;
        const shown = this.shownVerticalSpeed();
        let sign: number;
        if (this.isInactive()) {
            const required = vnav.requiredVerticalSpeed();
            if (required === null || required === 0) {
                return;
            }
            sign = Math.sign(required);
        } else {
            if (vnav.shownRate() === null) {
                return;
            }
            sign = Math.sign(this.props.memory.vnav.verticalSpeedFpm);
        }
        const metric = this.inMeters();
        const size = Math.abs(shown ?? 0);
        const step = metric ? 10 : 100;
        const next = clamp(size + (direction === sign ? step : -step), 0, metric ? MAX_VS_MPM : MAX_VS_FPM);
        if (next !== size) {
            vnav.setVerticalSpeed(metric ? next / METERS_PER_FOOT : next);
        }
    }

    /** Row 0 (9.4; the trainer, C3) */
    private stateText(): string {
        const vnav = this.props.vnav;
        switch (this.props.memory.vnav.state) {
            case VnavState.Inactive:
                return 'Vnv Inactive';
            case VnavState.Armed: {
                const time = vnav.timeToStart;
                if (time === null) {
                    return 'Vnv in --:--'; //#514: the navigation flagged (the KLN 90B's form; a call)
                }
                const split = splitCountdown(time);
                if (split === null) {
                    return 'Vnv Armed';
                }
                return `Vnv in ${String(split.minutes).padStart(2, '0')}:${String(split.seconds).padStart(2, '0')}`;
            }
            case VnavState.Active: {
                //The apostrophe of feet in cell 20; in meters the unit's m (a call)
                const unit = this.inMeters() ? 'm' : "'";
                const advisory = vnav.advisoryAltitude;
                if (advisory === null) {
                    return `Vnv Alt -----${unit}`;
                }
                const shown = shownAdvisory(advisory, this.inMeters());
                return `Vnv Alt ${fiveDigits(shown)}${unit}`;
            }
        }
    }

    render(): VNode {
        const c = this.children;
        return (
            <pre>
                {c.get('state').render()}{'\n'}
                {c.get('indicatedColon').render()}{c.get('indicated').render()}{' to :'}{c.get('selected').render()}{'\n'}
                {c.get('waypoint').render()}{':  '}{c.get('offset').render()}{c.get('offsetUnit').render()}{'\n'}
                {'GS:'}{c.get('groundspeed').render()}{'  '}{c.get('verticalSpeed').render()}{c.get('verticalSpeedUnit').render()}
            </pre>
        );
    }

    override tick(blink: boolean): void {
        //4-18 figure 4-63: the cursor brought onto the vertical speed starts VNAV; resting there does not (the KLN 90B's
        //Nav4Page.tick). Here, before anything is drawn, so that this tick shows the started path
        const focused = this.verticalSpeedFocused();
        if (focused && !this.verticalSpeedWasFocused) {
            this.props.vnav.startByCursor();
        }
        this.verticalSpeedWasFocused = focused;

        super.tick(blink);
        const c = this.children;
        c.get('state').text = this.stateText().padEnd(16, ' ');
        c.get('indicatedColon').text = this.indicatedIsField() ? ':' : ' ';
        c.get('offsetUnit').text = `${this.props.unitFormat.distanceUnit()}  `;
        c.get('verticalSpeedUnit').text = this.inMeters() ? 'mpm' : 'fpm';
    }
}

function clamp(value: number, min: number, max: number): number {
    return Math.min(Math.max(value, min), max);
}

/**
 * The countdown of an armed VNAV as minutes and seconds, rounded to whole seconds before the split so that 8:60 never
 * shows (the KLN 90B's formatDuration); null when the start is more than 3599.5 s away: `Armed` (design, section 9.4).
 * ALT 2 and NAV 1 share the split and format it each in their own cells
 */
export function splitCountdown(time: number): { minutes: number, seconds: number } | null {
    if (time > COUNTDOWN_LIMIT_S) {
        return null;
    }
    const seconds = Math.round(time);
    return {minutes: Math.floor(seconds / 60), seconds: seconds % 60};
}

/** The advisory altitude as the line shows it: to 100 ft, or in meters to 10 (a call) */
export function shownAdvisory(advisory: number, inMeters: boolean): number {
    return inMeters ? roundTo10(advisory * METERS_PER_FOOT) : Math.round(advisory / 100) * 100;
}

/** Rounded to the nearest 10, never -0 */
function roundTo10(value: number): number {
    return noNegativeZero(Math.round(value / 10) * 10);
}

function noNegativeZero(value: number): number {
    return value === 0 ? 0 : value;
}

/** Five digits, zero padded; a negative value has its sign and four digits */
function fiveDigits(value: number): string {
    return value < 0 ? '-' + String(-value).padStart(4, '0') : String(value).padStart(5, '0');
}
