import {FSComponent, MagVar, NodeReference, VNode} from "@microsoft/msfs-sdk";
import {TickController} from "@klncore/TickController";
import {NauticalMiles} from "@klncore/data/Units";
import {NavMode} from "@klncore/data/NavState";
import {PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController} from "./CursorController";
import {CyclicField} from "../controls/selects/CyclicField";
import {deviationText} from "../controls/displays/DeviationIndicator";
import {ACTIVE_ARROW, DEGREE, DIRECT_TO, formatBearing3, formatEte} from "../data/Format";
import {UnitFormat} from "../data/UnitFormat";
import {isPilotDirectTo} from "../data/PilotDirectTo";
import {isDtkFlashing, shownDtkMag} from "../data/DesiredTrack";
import {VnavState} from "../data/Vnav";
import {shownAdvisory, splitCountdown} from "./AltPage";
import {KLNLegType} from "@klncore/data/flightplan/Flightplan";
import {approachSuffix} from "../data/navdata/ApproachTexts";

/** The cells before the Direct To symbol in line 1, which hold the from ident of a plan leg: the symbol is in cell 14 of the screen */
const LEAD_CELLS = 7;
/** The cells right of the arrow: a blank, the ident of five cells and a blank */
const IDENT_CELLS = 7;

/** The index of the CDI scale among line 2's choices: the indicator, `Fly`, the scale */
const CDI_SCALE_CHOICE = 2;
/** Line 3's cells of `DTK ` and of the DTK's value with its degree sign, blank in OBS mode */
const DTK_CELLS = 4;
/** The six cells of the value of `Fly` without a cross track distance */
const INVALID_FLY = '  --.-';
/** The cells of the ETE in line 4: right-aligned to the last cell */
const ETE_CELLS = 6;
/** The largest number the six cells of `Fly` show as a whole number */
const MAX_FLY = 9999;

type Nav1Children = {
    line2: CyclicField,
    line4: CyclicField,
};

/**
 * The value of `Fly`, six cells right-aligned: two decimals below 10, one from 10 on, whole numbers from 100 on (the
 * trainer showed 0.00, 0.01 and 26.2; the thresholds are a call of the design of session 8a, section 10, in the unit
 * shown). The threshold is taken on the rounded value, so that 9.996 reads 10.0 and not 10.00
 * @param value the distance in the unit of SET 8, or null
 */
export function formatFly(value: number | null): string {
    if (value === null || !Number.isFinite(value)) {
        return INVALID_FLY;
    }
    const distance = Math.abs(value);
    let text: string;
    if (Math.round(distance * 100) / 100 < 10) {
        text = distance.toFixed(2);
    } else if (Math.round(distance * 10) / 10 < 100) {
        text = distance.toFixed(1);
    } else {
        text = String(Math.min(Math.round(distance), MAX_FLY));
    }
    return text.padStart(6, ' ');
}

/**
 * NAV 1, the navigation to the active waypoint (KLN 89 3-36 to 3-38; the KLN 89 trainer, 2026-12-06,
 * docs/kln89-trainer-data/2026-12-06/report-direct-to.md, sections 5 and 6; the design of session 8a, section 7.4).
 * The page area's cells:
 *
 * ```
 *         0000000000111111
 *         0123456789012345
 * row 0  |       DA KHXF  |   a Direct To: the Direct To symbol 7 (D), the arrow 8 (A), the ident from 10
 *        | KBGR   A KAUG  |   a plan leg: the from ident from 1, the arrow 8, the to ident from 10; blank if none
 * row 1  |>  ++++???++++  |   cyclic: the indicator 3-13, `> Fly L  0.00nm `, `>CDI Scale:5.0nm`
 * row 2  |DTK 347o TK 331o|   magnetic (o: the degree sign); TK dashed at GS 0 and with nothing active
 * row 3  |>347oTo     0:04|   cyclic: `To`, `Fr`, `Vnv Off`; the ETE right-aligned to 15
 * ```
 *
 * - The cursor lands on line 2 and underlines cells 1 to 15; the outer knob moves to line 4 (cells 1 to 9) and stops
 *   there, and counter-clockwise from line 2 it goes on to the mode field `Leg` of the status column and stops (design
 *   of session 13, section 8.3).
 * - CLR steps the line under the cursor; with the cursor off it steps line 2. The choices are kept in the volatile
 *   memory over a page change, and a power-on resets them to the first (a call, the design, section 10).
 * - Line 1 of a plan leg (3-36, figure 3-111; the trainer, 2026-11-25 and 2026-11-29, `BAE \u2192 OSH`, and its
 *   screen logs of 2026-10-20, docs/kln89-trainer-data/2026-10-20/q2b.csv, which read the from ident in cells 1 to 5
 *   and the arrow in cell 8, as for a Direct To): the leg's symbol is the arrow before the to ident, and cell 7 is
 *   blank. A Direct To of the pilot, also to a plan waypoint, shows the Direct To symbol and no from ident (3-36, 4-11).
 *   In OBS mode, and after OBS back to Leg on the TO side, line 1 is the arrow and the ident only: the engine flies a
 *   Direct To of its own there, which has no symbol (design of session 13, section 7.3; the trainer, 2026-11-25, #495,
 *   and 2026-12-08, report-session-13-obs.md, section 6; `isPilotDirectTo`).
 * - Line 3 in OBS mode: cells 0 to 8 blank, only `TK` and its value (figure 4-120; the trainer, 2026-12-08, section 6).
 *   In Leg mode the DTK's value and its degree sign flash, dark on the dark tick, while the course read from the
 *   indicator is more than 10 degrees off it (5-12; design of session 13, section 11; the KLN 90B's
 *   `ObsDtkElement.isFlashing`; which cells flash is a call: the value, as on the KLN 90B). The rule is
 *   data/DesiredTrack.ts, which NAV 4's status row 3 shares.
 * - The CDI scale of line 2 (4-41; design of session 13, section 9; the trainer, 2026-12-08, section 10): with the
 *   cursor on it, the inner knob, pushed or pulled (a call for pulled), steps it, clockwise 5.0, 1.0, `.30` and around,
 *   counter-clockwise back, by the rule of the core's `CdiScale.click`, which also goes back to a change under way (#660;
 *   the trainer, 2026-12-29). It shows the scale in use, once a second and at a click, in the distance unit of SET 8
 *   (`9.3km`, `1.9km`, `.56km`). On the indicator and on `Fly` the knob does nothing.
 * - During the waypoint alert the arrow in cell 8 flashes, dark on the dark tick; the symbol and the idents stay lit.
 * - Without a fix the engine flags the navigation: the indicator shows FLAG and the values dashes, as with nothing
 *   active, and the alert is off. The ident stays, because the waypoint stays active (a call, the design, section 10).
 * - The page shows the active waypoint, so the status column shows the groundspeed in its row 1, also with nothing
 *   active.
 */
export class Nav1Page extends FourLinePage {
    readonly pageType = 'NAV';
    readonly pageNumber = 1;
    readonly children: UIElementChildren<Nav1Children>;
    readonly cursorController: CursorController;

    private readonly fromRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly symbolRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly arrowRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly identRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly dtkLabelRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly dtkRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly trackRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly eteRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();

    constructor(props: PageProps) {
        super(props);
        const memory = props.memory;
        this.children = new UIElementChildren<Nav1Children>({
            line2: new CyclicField([() => this.indicator(), () => this.fly(), () => this.cdiScale()], memory.nav1Line2,
                index => memory.nav1Line2 = index,
                (index, step) => index === CDI_SCALE_CHOICE && this.clickScale(step)),
            line4: new CyclicField([() => this.bearingTo(), () => this.radialFrom(), () => this.vnavLine()], memory.nav1Line4,
                index => memory.nav1Line4 = index),
        });
        this.cursorController = new CursorController(this.children);
    }

    render(): VNode {
        const line1 = this.line1();
        const line3 = this.line3();
        return (
            <pre>
                <span ref={this.fromRef}>{line1.from}</span><span ref={this.symbolRef}>{line1.symbol}</span><span ref={this.arrowRef}>{line1.arrow}</span>
                <span ref={this.identRef}>{line1.ident}</span>{'\n'}
                {this.children.get('line2').render()}{'\n'}
                <span ref={this.dtkLabelRef}>{line3.label}</span><span ref={this.dtkRef}>{line3.dtk}</span>
                <span ref={this.trackRef}>{line3.track}</span>{'\n'}
                {this.children.get('line4').render()}<span ref={this.eteRef}>{this.ete()}</span>
            </pre>
        );
    }

    override tick(blink: boolean): void {
        super.tick(blink);
        if (!TickController.checkRef(this.fromRef, this.symbolRef, this.arrowRef, this.identRef, this.dtkLabelRef,
            this.dtkRef, this.trackRef, this.eteRef)) {
            return;
        }
        const line1 = this.line1();
        setText(this.fromRef.instance, line1.from);
        setText(this.symbolRef.instance, line1.symbol);
        setText(this.arrowRef.instance, line1.arrow);
        setText(this.identRef.instance, line1.ident);
        const line3 = this.line3();
        setText(this.dtkLabelRef.instance, line3.label);
        setText(this.dtkRef.instance, line3.dtk);
        setText(this.trackRef.instance, line3.track);
        setText(this.eteRef.instance, this.ete());
        //The arrow flashes during the alert; the symbol and the ident stay lit (the trainer, 2026-12-06)
        const nav = this.props.memory.nav;
        const flashes = nav.waypointAlert && nav.activeWaypoint.getActiveWpt() !== null;
        this.arrowRef.instance.classList.toggle('blink', flashes && blink);
        this.dtkRef.instance.classList.toggle('blink', isDtkFlashing(this.props) && blink);
    }

    /** CLR steps the line under the cursor; with the cursor off it does nothing (the trainer, 2026-12-06) */
    public override clear(): boolean {
        return this.cursorController.cursorActive ? super.clear() : false;
    }

    public override showsActiveWaypoint(): boolean {
        return true;
    }

    /**
     * Line 1: for a Direct To the arrow and the ident, after the Direct To symbol only for a Direct To of the pilot; for a
     * plan leg the from ident, the arrow and the to ident; blanks with nothing active. The to ident of an approach
     * waypoint carries its suffix right after it (`UGi`; the trainer, 2026-12-10, report follow-up A, for a plan leg and
     * a Direct To; design of session 18, section 8.3; no figure of chapter 5 shows NAV 1), only while the active leg is
     * in FPL 0: a Direct To kept off the plan after its approach was deleted or replaced (core #67) shows the bare ident,
     * as ACT row 0 does (a call of session 18's final review; no trainer reading). The from ident has none: no figure or
     * reading shows an approach waypoint there
     */
    private line1(): { from: string, symbol: string, arrow: string, ident: string } {
        const activeWaypoint = this.props.memory.nav.activeWaypoint;
        const active = activeWaypoint.getActiveLeg();
        if (active === null) {
            return {from: ' '.repeat(LEAD_CELLS), symbol: ' ', arrow: ' ', ident: ' '.repeat(IDENT_CELLS)};
        }
        const suffix = active.type === KLNLegType.APP && activeWaypoint.getActiveFplIdx() !== -1 ? approachSuffix(active.fixType) : '';
        const ident = padIdent(active.wpt.icaoStruct.ident + suffix, IDENT_CELLS);
        if (activeWaypoint.isDctNavigation()) {
            const symbol = isPilotDirectTo(activeWaypoint) ? DIRECT_TO : ' ';
            return {from: ' '.repeat(LEAD_CELLS), symbol, arrow: ACTIVE_ARROW, ident};
        }
        const from = activeWaypoint.getFromWpt();
        return {from: padIdent(from === null ? '' : from.icaoStruct.ident, LEAD_CELLS), symbol: ' ', arrow: ACTIVE_ARROW, ident};
    }

    /**
     * Line 2's indicator, fifteen cells: two blanks, the eleven cells of the indicator, two blanks. The bar and `Fly` show the cross track
     * carried forward between the calculations (the trainer, 2026-12-29, #643); NAV 4's text the calculated one
     */
    private indicator(): string {
        const nav = this.props.memory.nav;
        return `  ${deviationText(nav.xtkCarried, nav.toFrom, nav.xtkScale)}  `;
    }

    /**
     * Line 2's `Fly`, fifteen cells: `L` with the aircraft right of the course (the way to fly), `R` left of it, the
     * letter kept at zero (the trainer), `-` without a value; the value in the unit of SET 8
     */
    private fly(): string {
        const xtk: NauticalMiles | null = this.props.memory.nav.xtkCarried;
        const unitFormat: UnitFormat = this.props.unitFormat;
        const direction = xtk === null ? '-' : xtk >= 0 ? 'L' : 'R';
        const value = formatFly(xtk === null ? null : unitFormat.distance(Math.abs(xtk)));
        return ` Fly ${direction}${value}${unitFormat.distanceUnit()} `;
    }

    /**
     * Line 2's CDI scale, fifteen cells: the scale in use in the distance unit of SET 8, three cells, `5.0`, `1.0`, `.30`
     * in NM and `9.3`, `1.9`, `.56` in km (the trainer, 2026-12-08, section 10), and `4.6` or `.97` during a change. In approach
     * active the colon is gone once the scale has settled at 0.30 or the knob has put it there: `CDI Scale .30nm` (the
     * trainer, 2026-12-29). The scale of the distance to the FAF stays above 0.30, also where it reads `.30`
     */
    private cdiScale(): string {
        const nav = this.props.memory.nav;
        const scale = nav.cdiScale.shown;
        const unitFormat: UnitFormat = this.props.unitFormat;
        const separator = nav.navmode === NavMode.APR_LEG && scale === 0.3 ? ' ' : ':';
        return `CDI Scale${separator}${formatScale(unitFormat.distance(scale))}${unitFormat.distanceUnit()}`;
    }

    /** One click of the inner knob on the CDI scale: clockwise is the tighter side (the trainer, 2026-12-08, section 10) */
    private clickScale(step: 1 | -1): boolean {
        this.props.memory.nav.cdiScale.click(step === 1);
        return true;
    }

    /** Line 3: the desired track and the track, magnetic; in OBS mode only the track */
    private line3(): { label: string, dtk: string, track: string } {
        const active = this.props.memory.nav.activeWaypoint.getActiveWpt();
        const modeController = this.props.modeController;
        const track = active === null || !this.props.gps.isValid() ? null : modeController.getTrackMag();
        const trackText = ` TK ${formatBearing3(track)}${DEGREE}`;
        if (modeController.isObsModeActive()) {
            return {label: ' '.repeat(DTK_CELLS), dtk: ' '.repeat(DTK_CELLS), track: trackText};
        }
        return {label: 'DTK ', dtk: `${formatBearing3(shownDtkMag(this.props))}${DEGREE}`, track: trackText};
    }

    /** Line 4's bearing to the active waypoint, magnetic, nine cells */
    private bearingTo(): string {
        return `${formatBearing3(this.props.modeController.getBearingToActiveMag())}${DEGREE}To   `;
    }

    /**
     * Line 4's radial from the active waypoint to the aircraft, nine cells: the reciprocal of the course at the
     * waypoint, by the waypoint's own variation, as the bearing line of the waypoint pages measures `Fr` (BearingField;
     * a call: the trainer showed only the reciprocal, 347 To and 167 Fr)
     */
    private radialFrom(): string {
        const nav = this.props.memory.nav;
        const active = nav.activeWaypoint.getActiveWpt();
        const radial = active === null || nav.bearingAtActive === null
            ? null
            : MagVar.trueToMagnetic(nav.bearingAtActive + 180, this.props.magvar.referenceMagvar(active));
        return `${formatBearing3(radial)}${DEGREE}Fr   `;
    }

    /**
     * Line 4's VNAV, nine cells (4-20, 4-21; design of session 14, section 10; the trainer, section D): `Vnv Off`,
     * `Vnv Armed`, the countdown `Vnv mm:ss` with the minutes blank padded and no `in`, the advisory altitude
     * right-aligned in five cells without a unit. Dashes while the navigation is flagged (#514; a call)
     */
    private vnavLine(): string {
        const props = this.props;
        const vnav = props.vnav;
        switch (props.memory.vnav.state) {
            case VnavState.Inactive:
                return 'Vnv Off  ';
            case VnavState.Armed: {
                const time = vnav.timeToStart;
                if (time === null) {
                    return 'Vnv --:--';
                }
                const split = splitCountdown(time);
                if (split === null) {
                    return 'Vnv Armed';
                }
                return `Vnv ${String(split.minutes).padStart(2, ' ')}:${String(split.seconds).padStart(2, '0')}`;
            }
            case VnavState.Active: {
                const advisory = vnav.advisoryAltitude;
                if (advisory === null) {
                    return 'Vnv -----';
                }
                return `Vnv ${String(shownAdvisory(advisory, props.unitFormat.altitudeUnit() === 'm')).padStart(5, ' ')}`;
            }
        }
    }

    /** The ETE right-aligned in its six cells */
    private ete(): string {
        return formatEte(this.props.memory.nav.eteToActive).padStart(ETE_CELLS, ' ');
    }
}

/**
 * A CDI scale in three cells: one decimal from 1 on (`5.0`, `9.3`), below 1 two decimals without the leading zero
 * (`.30`, `.56`; the trainer, 2026-12-08, section 10; `.97` on 2026-12-29). The threshold is taken on the value rounded to two
 * decimals, so that 0.996 reads 1.0
 * @param value the scale in the unit of SET 8
 */
function formatScale(value: number): string {
    if (Math.round(value * 100) >= 100) {
        return value.toFixed(1).padStart(3, ' ');
    }
    return `.${String(Math.round(value * 100)).padStart(2, '0')}`;
}

/** An ident in its cells: a blank, the ident left-aligned in five cells, and blanks to the width */
function padIdent(ident: string, cells: number): string {
    return ` ${ident}`.padEnd(cells, ' ');
}

function setText(element: HTMLElement, text: string): void {
    if (element.textContent !== text) {
        element.textContent = text;
    }
}
