import {FSComponent, VNode} from "@microsoft/msfs-sdk";
import {calculateWindDirection, calculateWindspeed} from "@klncore/data/Wind";
import {pressureAlt2DensityAlt} from "@klncore/data/Conversions";
import {Knots} from "@klncore/data/Units";
import {PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController} from "./CursorController";
import {TextDisplay} from "../controls/displays/TextDisplay";
import {DEGREE} from "../data/Format";
import {SPEED_FIELD_MAX} from "../data/UnitFormat";
import {resultValue} from "./CalAirPages";

/** The cells of a page row */
const ROW = 16;
const HEADINGS = 360;

/**
 * A value right-aligned so that it ends at the cell `last`, in the cells from `first`; dashed over its cells when it does
 * not fit or is missing (a call, design 14 of session 16: the trainer dashed the missing values over their cells)
 * @param value the text of the value, null when missing
 * @param first the first cell
 * @param last the last cell
 */
function cells(value: string | null, first: number, last: number): string {
    const width = last - first + 1;
    return value === null || value.length > width ? '-'.repeat(width) : value.padStart(width, ' ');
}

/** A row of 16 cells: the label from cell 0, and each text placed at its first cell */
export function row(label: string, ...placed: [number, string][]): string {
    const chars = label.padEnd(ROW, ' ').split('');
    for (const [at, text] of placed) {
        for (let i = 0; i < text.length; i++) {
            chars[at + i] = text[i];
        }
    }
    return chars.join('');
}

/** A whole number as text, null where it is missing, no number or outside 0 to max */
function whole(value: number | null, max: number): string | null {
    if (value === null || !Number.isFinite(value)) {
        return null;
    }
    const rounded = Math.round(value);
    return rounded < 0 || rounded > max ? null : String(rounded);
}

/** The four rows of an air data page, each one text of 16 cells that the display tick sets */
abstract class AirdataPage extends FourLinePage {
    readonly pageType = 'OTH';
    readonly pageNumber: number;
    readonly children: UIElementChildren<{ row0: TextDisplay, row1: TextDisplay, row2: TextDisplay, row3: TextDisplay }>;
    readonly cursorController: CursorController;

    /**
     * @param props the services of the unit
     * @param numberWithoutFuel the page number without a fuel computer; with one, the pages come after the four fuel pages
     */
    protected constructor(props: PageProps, numberWithoutFuel: number) {
        super(props);
        //Real unit: MNT 1, third page, fuel computer yes or no (IM 2-62, 2-63): the fuel pages are OTH 7 to 10 and the
        //air data pages follow them (4-45)
        this.pageNumber = props.planeSettings.input.fuelComputer.isInterfaced ? numberWithoutFuel + 4 : numberWithoutFuel;
        this.children = new UIElementChildren({
            row0: new TextDisplay(' '.repeat(ROW)),
            row1: new TextDisplay(' '.repeat(ROW)),
            row2: new TextDisplay(' '.repeat(ROW)),
            row3: new TextDisplay(' '.repeat(ROW)),
        });
        //No field of its own: CRSR puts the cursor on the mode field, the page's one stop, while the course is not read from the indicator
        this.cursorController = new CursorController(new UIElementChildren<Record<string, never>>({}));
    }

    /** The four rows' texts, 16 cells each */
    protected abstract rows(): [string, string, string, string];

    render(): VNode {
        const c = this.children;
        return (
            <pre>
                {c.get('row0').render()}{'\n'}{c.get('row1').render()}{'\n'}{c.get('row2').render()}{'\n'}{c.get('row3').render()}
            </pre>
        );
    }

    override tick(blink: boolean): void {
        const c = this.children;
        const rows = this.rows();
        c.get('row0').text = rows[0];
        c.get('row1').text = rows[1];
        c.get('row2').text = rows[2];
        c.get('row3').text = rows[3];
        super.tick(blink);
    }
}

/**
 * The first air data page: OTH 11 with a fuel computer, OTH 7 without (4-45, figures 4-139 and 4-140; the KLN 89
 * trainer, 2026-12-09, report-session-16-oth.md, section 4; design of session 16, sections 10 and 14). The page area's
 * cells, with a heading available:
 *
 * ```
 *         0000000000111111
 *         0123456789012345
 * row 0  |TAS        225kt |   `TAS` 0-2, the TAS right-aligned 11-13, the speed unit of SET 8 14-15
 * row 1  |Mach      0.28  |   `Mach` 0-3, the Mach number 11-14 in two decimals, cell 15 blank
 * row 2  |Tailwind    36kt |   `Headwind` or `Tailwind` 0-7, the value right-aligned 11-13, the unit 14-15
 * row 3  |Wind 135dt 110kt |   `Wind` 0-3, the direction 5-7 zero padded, the degree sign 8 (d here), `t` 9, the speed 11-13, the unit 14-15
 * ```
 *
 * The unit is `kt`, or the glyph for k/h that fills the two cells (UnitFormat.speedUnit, as CAL 6 and CAL 7 lay it out).
 * A value that does not fit its cells, or that is missing, is dashed over its cells (the trainer; a call for the value
 * too wide). Without a heading rows 2 and 3 are blank (the trainer: no heading input), and the layout follows the heading
 * from tick to tick (a call, design 14). With a heading the wind is the core's triangle of the true heading (the input's
 * magnetic heading made true by the variation) and the TAS shown against the GPS track and groundspeed, as CAL 7 does;
 * `Headwind` / `Tailwind` is the groundspeed less the TAS, `Tailwind` when it is 0 or more (a call, as CAL 7). Without a
 * fix the wind and the value are dashed, with `Headwind` (CAL 7's rule). No field of its own.
 */
export class Airdata1Page extends AirdataPage {
    constructor(props: PageProps) {
        super(props, 7);
    }

    protected rows(): [string, string, string, string] {
        const props = this.props;
        const unitFormat = props.unitFormat;
        const unit = unitFormat.speedUnit();
        const airdata = props.airdata;
        const tasShown = airdata.tas === null || !Number.isFinite(airdata.tas) ? null : Math.round(unitFormat.speed(airdata.tas));
        const mach = airdata.mach !== null && Number.isFinite(airdata.mach) && airdata.mach >= 0 && airdata.mach < 10 ? airdata.mach.toFixed(2) : null;
        const row0 = row('TAS', [11, cells(whole(tasShown, SPEED_FIELD_MAX), 11, 13)], [14, unit]);
        const row1 = row('Mach', [11, cells(mach, 11, 14)]);
        const heading = props.indicator.headingGyro;
        if (!props.indicator.isHeadingAvailable() || heading === null) {
            return [row0, row1, ' '.repeat(ROW), ' '.repeat(ROW)];
        }
        let headOrTail = 'Headwind';
        let headOrTailValue: string | null = null;
        let direction = '---';
        let speed: string | null = null;
        const gps = props.gps;
        if (gps.isValid() && tasShown !== null) {
            const tasKt: Knots = unitFormat.speedToKt(tasShown);
            const headingTrue = props.magvar.magToTrue(heading);
            const groundspeed = gps.groundspeed;
            const track = gps.getTrackTrueRespectingGroundspeed() ?? headingTrue;
            const windSpeed = Math.round(unitFormat.speed(calculateWindspeed(tasKt, groundspeed, headingTrue, track)));
            const windDirection = windSpeed === 0 ? 0 : Math.round(calculateWindDirection(tasKt, groundspeed, headingTrue, track)) % HEADINGS;
            const difference = Math.round(unitFormat.speed(groundspeed) - tasShown);
            headOrTail = difference >= 0 ? 'Tailwind' : 'Headwind';
            headOrTailValue = whole(Math.abs(difference), SPEED_FIELD_MAX);
            direction = String(windDirection).padStart(3, '0');
            speed = whole(windSpeed, SPEED_FIELD_MAX);
        }
        const row2 = row(headOrTail, [11, cells(headOrTailValue, 11, 13)], [14, unit]);
        const row3 = row('Wind', [5, direction], [8, DEGREE], [9, 't'], [11, cells(speed, 11, 13)], [14, unit]);
        return [row0, row1, row2, row3];
    }
}

/**
 * The second air data page: OTH 12 with a fuel computer, OTH 8 without (4-46, figure 4-141; the KLN 89 trainer,
 * 2026-12-09, report-session-16-oth.md, section 4; design of session 16, section 14). The page area's cells:
 *
 * ```
 *         0000000000111111
 *         0123456789012345
 * row 0  |SAT          5dC |   `SAT` 0-2, the value right-aligned 11-13, the degree sign 14 (d here), `C` 15
 * row 1  |TAT          8dC |   the same
 * row 2  |Prs       8700ft |   `Prs` 0-2, the value right-aligned 9-13, `ft` or `m` 14-15
 * row 3  |Den      10500ft |   the same
 * ```
 *
 * Prs and Den are rounded to the nearest 100 ft (4-46), or in meters of SET 8 the unrounded feet are converted to the
 * nearest 10 m (the KLN 89 trainer, 2026-12-29), unlike the CAL pages' results (resultValue), which round the feet first.
 * Den is the density altitude of the pressure altitude and the SAT by the core's arithmetic that CAL 5 uses. A value that
 * does not fit its cells, or that is missing, is dashed over its cells. No field of its own.
 */
export class Airdata2Page extends AirdataPage {
    constructor(props: PageProps) {
        super(props, 8);
    }

    protected rows(): [string, string, string, string] {
        const props = this.props;
        const airdata = props.airdata;
        const unitFormat = props.unitFormat;
        const unit = unitFormat.altitudeUnit();
        const temperature = (value: number | null) => cells(whole(value === null ? null : Math.abs(value), 999) === null ? null : String(Math.round(value as number)), 11, 13);
        //In feet resultValue's rounding; in meters not by way of the hundreds of feet
        const value = (feet: number) => unit === 'm' ? Math.round(unitFormat.altitude(feet) / 10) * 10 : resultValue(feet, unitFormat);
        const altitude = (feet: number | null) => cells(feet === null || !Number.isFinite(feet) ? null : String(value(feet)), 9, 13);
        const pressure = airdata.pressureAltitude;
        const density = pressure === null || airdata.sat === null ? null : pressureAlt2DensityAlt(pressure, airdata.sat);
        return [
            row('SAT', [11, temperature(airdata.sat)], [14, `${DEGREE}C`]),
            row('TAT', [11, temperature(airdata.tat)], [14, `${DEGREE}C`]),
            row('Prs', [9, altitude(pressure)], [14, unit]),
            row('Den', [9, altitude(density)], [14, unit]),
        ];
    }
}
