import {FSComponent, MagVar, NodeReference, VNode} from "@microsoft/msfs-sdk";
import {TickController} from "@klncore/TickController";
import {KLNMagvar} from "@klncore/data/navdata/KLNMagvar";
import {NauticalMiles, Seconds} from "@klncore/data/Units";
import {PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController} from "./CursorController";
import {CyclicField} from "../controls/selects/CyclicField";
import {deviationText} from "../controls/displays/DeviationIndicator";
import {ACTIVE_ARROW, DEGREE, formatBearing3, formatEte} from "../data/Format";
import {UnitFormat} from "../data/UnitFormat";

/** The left cell of the Direct To symbol and the arrow before the active waypoint (docs/font.md) */
const DIRECT_TO = '\u0110';
/** The cells before the Direct To symbol in line 1, which hold the from ident of a plan leg: the symbol is in cell 14 of the screen */
const LEAD_CELLS = 7;
/** The cells right of the arrow: a blank, the ident of five cells and a blank */
const IDENT_CELLS = 7;

/** The scale of line 2, a fixed text until session 13 makes it a field (the design of session 8a, section 7.4) */
const CDI_SCALE = 'CDI Scale:5.0nm';
/** Line 4's VNAV, a fixed text until session 14 (the design, section 7.4) */
const VNAV_OFF = 'Vnv Off  ';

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
 *   at both ends. The stop at `Leg` of the status column comes with session 13.
 * - CLR steps the line under the cursor; with the cursor off it steps line 2. The choices are kept in the volatile
 *   memory over a page change, and a power-on resets them to the first (a call, the design, section 10).
 * - Line 1 of a plan leg (3-36, figure 3-111; the trainer, 2026-11-25 and 2026-11-29, `BAE \u2192 OSH`, and its
 *   screen logs of 2026-10-20, docs/kln89-trainer-data/2026-10-20/q2b.csv, which read the from ident in cells 1 to 5
 *   and the arrow in cell 8, as for a Direct To): the leg's symbol is the arrow before the to ident, and cell 7 is
 *   blank. A Direct To, also to a plan waypoint, shows the Direct To symbol and no from ident (3-36, 4-11).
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
    private readonly line3Ref: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly eteRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();

    constructor(props: PageProps) {
        super(props);
        const memory = props.memory;
        this.children = new UIElementChildren<Nav1Children>({
            line2: new CyclicField([() => this.indicator(), () => this.fly(), CDI_SCALE], memory.nav1Line2,
                index => memory.nav1Line2 = index),
            line4: new CyclicField([() => this.bearingTo(), () => this.radialFrom(), VNAV_OFF], memory.nav1Line4,
                index => memory.nav1Line4 = index),
        });
        this.cursorController = new CursorController(this.children);
    }

    render(): VNode {
        const line1 = this.line1();
        return (
            <pre>
                <span ref={this.fromRef}>{line1.from}</span><span ref={this.symbolRef}>{line1.symbol}</span><span ref={this.arrowRef}>{line1.arrow}</span>
                <span ref={this.identRef}>{line1.ident}</span>{'\n'}
                {this.children.get('line2').render()}{'\n'}
                <span ref={this.line3Ref}>{this.line3()}</span>{'\n'}
                {this.children.get('line4').render()}<span ref={this.eteRef}>{this.ete()}</span>
            </pre>
        );
    }

    tick(blink: boolean): void {
        super.tick(blink);
        if (!TickController.checkRef(this.fromRef, this.symbolRef, this.arrowRef, this.identRef, this.line3Ref, this.eteRef)) {
            return;
        }
        const line1 = this.line1();
        setText(this.fromRef.instance, line1.from);
        setText(this.symbolRef.instance, line1.symbol);
        setText(this.arrowRef.instance, line1.arrow);
        setText(this.identRef.instance, line1.ident);
        setText(this.line3Ref.instance, this.line3());
        setText(this.eteRef.instance, this.ete());
        //The arrow flashes during the alert; the symbol and the ident stay lit (the trainer, 2026-12-06)
        const nav = this.props.memory.nav;
        const flashes = nav.waypointAlert && nav.activeWaypoint.getActiveWpt() !== null;
        this.arrowRef.instance.classList.toggle('blink', flashes && blink);
    }

    /** CLR steps the line under the cursor; with the cursor off it does nothing (the trainer, 2026-12-06) */
    public clear(): boolean {
        return this.cursorController.cursorActive ? super.clear() : false;
    }

    public showsActiveWaypoint(): boolean {
        return true;
    }

    /**
     * Line 1: for a Direct To the Direct To symbol, the arrow and the ident; for a plan leg the from ident, the arrow and
     * the to ident; blanks with nothing active
     */
    private line1(): { from: string, symbol: string, arrow: string, ident: string } {
        const activeWaypoint = this.props.memory.nav.activeWaypoint;
        const active = activeWaypoint.getActiveWpt();
        if (active === null) {
            return {from: ' '.repeat(LEAD_CELLS), symbol: ' ', arrow: ' ', ident: ' '.repeat(IDENT_CELLS)};
        }
        const ident = padIdent(active.icaoStruct.ident, IDENT_CELLS);
        if (activeWaypoint.isDctNavigation()) {
            return {from: ' '.repeat(LEAD_CELLS), symbol: DIRECT_TO, arrow: ACTIVE_ARROW, ident};
        }
        const from = activeWaypoint.getFromWpt();
        return {from: padIdent(from === null ? '' : from.icaoStruct.ident, LEAD_CELLS), symbol: ' ', arrow: ACTIVE_ARROW, ident};
    }

    /** Line 2's indicator, fifteen cells: two blanks, the eleven cells of the indicator, two blanks */
    private indicator(): string {
        const nav = this.props.memory.nav;
        return `  ${deviationText(nav.xtkToActive, nav.toFrom, nav.xtkScale)}  `;
    }

    /**
     * Line 2's `Fly`, fifteen cells: `L` with the aircraft right of the course (the way to fly), `R` left of it, the
     * letter kept at zero (the trainer), `-` without a value; the value in the unit of SET 8
     */
    private fly(): string {
        const xtk: NauticalMiles | null = this.props.memory.nav.xtkToActive;
        const unitFormat: UnitFormat = this.props.unitFormat;
        const direction = xtk === null ? '-' : xtk >= 0 ? 'L' : 'R';
        const value = formatFly(xtk === null ? null : unitFormat.distance(Math.abs(xtk)));
        return ` Fly ${direction}${value}${unitFormat.distanceUnit()} `;
    }

    /** Line 3: the desired track and the track, magnetic */
    private line3(): string {
        const active = this.props.memory.nav.activeWaypoint.getActiveWpt();
        const modeController = this.props.modeController;
        const dtk = active === null ? null : modeController.getDtkOrObsMagnetic();
        const track = active === null || !this.props.gps.isValid() ? null : modeController.getTrackMag();
        return `DTK ${formatBearing3(dtk)}${DEGREE} TK ${formatBearing3(track)}${DEGREE}`;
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
            : MagVar.trueToMagnetic(nav.bearingAtActive + 180, KLNMagvar.getReferenceMagvar(active));
        return `${formatBearing3(radial)}${DEGREE}Fr   `;
    }

    /** The ETE right-aligned in its six cells */
    private ete(): string {
        return formatEte(this.props.memory.nav.eteToActive).padStart(ETE_CELLS, ' ');
    }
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
