import {FSComponent, VNode} from "@microsoft/msfs-sdk";
import {receiverState, ReceiverState} from "@klncore/gps/ReceiverStatus";
import {PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController} from "./CursorController";
import {TextDisplay} from "../controls/displays/TextDisplay";
import {halForMode} from "@klncore/services/ModeController";

const DASHES = '-----';
/** The cells of the value: the altitude in 9 to 13, the error in 8 to 12 */
const VALUE_CELLS = 5;

/** Above this converted error the page shows the mark before the value, which stays at it */
const ERROR_LIMIT = 99.99;

/** The GPS altitude is a signed number of 16 bits: it wraps at 32768 (the KLN 89 trainer, 2026-12-29) */
const INT16_VALUES = 65536;
const INT16_HALF = INT16_VALUES / 2;

/** The value as a signed 16-bit integer holds it */
function toInt16(value: number): number {
    return (((value + INT16_HALF) % INT16_VALUES) + INT16_VALUES) % INT16_VALUES - INT16_HALF;
}

/** The texts of the states, right-aligned in the five cells 11 to 15. The guide draws only `NAV D` (3-62), a call */
const STATE_TEXTS: Record<ReceiverState, string> = {
    [ReceiverState.Failed]: 'FAILR',
    [ReceiverState.Degraded]: 'DEGRD',
    [ReceiverState.NavData]: 'NAV D',
    [ReceiverState.NavAltitude]: 'NAV A',
    [ReceiverState.Nav]: 'NAV',
    [ReceiverState.Transition]: 'TRAN',
    [ReceiverState.Acquisition]: 'ACQ',
    [ReceiverState.Init]: 'INIT',
};

type Oth1Children = {
    state: TextDisplay,
    altitude: TextDisplay,
    errorMark: TextDisplay,
    error: TextDisplay,
};

/**
 * OTH 1, the receiver's state, the GPS altitude and the position error (3-62, 3-63; spec of session 3, section 8). The
 * page area's cells (columns from 1):
 *
 * ```
 * row 1  State     NAV D     the state right-aligned in 11-15
 * row 2  GPS Alt  1450ft     the altitude right-aligned in 9-13, the unit from 14
 * row 3  Estimated Posn
 * row 4   Error  0.02nm      `>` or blank in 7, the error right-aligned in 8-12, the unit from 13
 * ```
 *
 * - The state is the receiver's own decision with the alert limit of the mode, `halForMode`: 2 NM en route, 1 NM armed,
 *   0.3 NM active (ReceiverStatus.ts; design of session 19a, section 10). `FAILR` needs a failure
 *   and cannot show until the unit has a failure system.
 * - The altitude and the error show dashes without a fix (the video of a real unit). The units come from SET 8 through
 *   UnitFormat; `m` is padded to the two cells of `ft`.
 * - The altitude is in whole feet, the fraction cut off, or in meters of those whole feet to the nearest 10 m (the KLN 89
 *   trainer, 2026-12-29; 3-63 names the altitude only).
 * - The altitude's overflow is the unit's own and no bug of ours, copied on purpose (the maintainer, 2026-12-29): the
 *   number is a signed one of 16 bits in either unit, so that 55540 ft show `-9996`, and one whose text is longer than
 *   the five cells shows five dashes (the KLN 89 trainer, 2026-12-29).
 * - The error is limited to `99.99`, with `>` before it while the error in the unit shown is above that (the KLN 89
 *   trainer, 2026-12-29).
 * - No field of its own: CRSR puts the cursor on the mode field `Leg` of the frame, its only stop (the KLN 89 trainer,
 *   2026-12-08; design of session 13, section 8.2), while the course is not read from the indicator. The page is redrawn in each display tick.
 */
export class Oth1Page extends FourLinePage {
    readonly pageType = 'OTH';
    readonly pageNumber = 1;
    readonly children: UIElementChildren<Oth1Children>;
    readonly cursorController: CursorController;

    constructor(props: PageProps) {
        super(props);
        this.children = new UIElementChildren<Oth1Children>({
            state: new TextDisplay(' '.repeat(VALUE_CELLS)),
            altitude: new TextDisplay(' '.repeat(VALUE_CELLS + 2)),
            errorMark: new TextDisplay(' '),
            error: new TextDisplay(' '.repeat(VALUE_CELLS + 2)),
        });
        this.cursorController = new CursorController(this.children);
    }

    /** The altitude in the unit of SET 8, five cells right-aligned, or dashes, and the unit's two cells */
    private altitudeText(): string {
        const unitFormat = this.props.unitFormat;
        const gps = this.props.gps;
        const unit = unitFormat.altitudeUnit().padEnd(2, ' ');
        if (!gps.isValid()) {
            return `${DASHES}${unit}`;
        }
        const feet = Math.trunc(gps.gpsAltitudeFt);
        const value = toInt16(unitFormat.altitudeUnit() === 'm' ? Math.round(unitFormat.altitude(feet) / 10) * 10 : feet);
        const text = String(value);
        return `${text.length > VALUE_CELLS ? DASHES : text.padStart(VALUE_CELLS, ' ')}${unit}`;
    }

    /** The position error in the unit of SET 8, or null without one */
    private shownError(): number | null {
        const gps = this.props.gps;
        const epe = gps.solution.epeNm;
        return !gps.isValid() || !Number.isFinite(epe) ? null : this.props.unitFormat.distance(epe);
    }

    /** The error with two decimals, limited, and the unit's two cells */
    private errorText(error: number | null): string {
        const unit = this.props.unitFormat.distanceUnit();
        if (error === null) {
            return `${DASHES}${unit}`;
        }
        //Rounded, then limited: a value that rounds past 99.99 shows 99.99
        const value = Math.min(ERROR_LIMIT, Math.round(error * 100) / 100);
        return `${value.toFixed(2).padStart(VALUE_CELLS, ' ')}${unit}`;
    }

    render(): VNode {
        const c = this.children;
        return (
            <pre>
                {'State     '}{c.get('state').render()}{' \nGPS Alt '}{c.get('altitude').render()}{' \nEstimated Posn  \n Error'}{c.get('errorMark').render()}{c.get('error').render()}{'  '}
            </pre>
        );
    }

    override tick(blink: boolean): void {
        super.tick(blink);
        const c = this.children;
        //receiverState allocates its rows on each call; judged small: at most eight rows, four times a second, only while OTH 1 shows
        c.get('state').text = STATE_TEXTS[receiverState(this.props.gps, halForMode(this.props.memory.nav.navmode))].padStart(VALUE_CELLS, ' ');
        c.get('altitude').text = this.altitudeText();
        const error = this.shownError();
        c.get('errorMark').text = error !== null && error > ERROR_LIMIT ? '>' : ' ';
        c.get('error').text = this.errorText(error);
    }
}
