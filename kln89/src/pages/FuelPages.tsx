import {FSComponent, VNode} from "@microsoft/msfs-sdk";
import {PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController} from "./CursorController";
import {PageSlot} from "./PageTreeController";
import {TextDisplay} from "../controls/displays/TextDisplay";
import {StepField} from "../controls/selects/StepField";
import {ACTIVE_ARROW} from "../data/Format";
import {
    efficiency, enduranceSeconds, extraFuel, formatEfficiency, formatEndurance, formatFuel, fuelRequired, landingFuel,
    rangeDistance,
} from "../data/FuelPlanning";
import {row} from "./AirdataPages";
import {sameWaypoint} from "@klncore/data/navdata/WaypointIdentity";

/** The cells of a page row */
const ROW = 16;
/** The blank row */
const BLANK = ' '.repeat(ROW);
/** The cells of the fuel on board and the reserve: the field, in cells 12 to 15 */
const FIELD_CELLS = 4;
const FIELD_AT = 12;
/** The fuel entries run 0 to 9999 and wrap (the trainer, report-session-16-oth.md, section 3) */
const FIELD_STEPS = 10000;
/** The cells of the computed fuel values */
const VALUE_CELLS = 5;
/**
 * The groundspeed above which the range and the efficiency have a value: the navigation engine's own threshold for an ETE
 * (NavCalculator, `groundspeed > 2`; KLN 90B 3-35). A call for the fuel pages
 */
const MIN_GROUNDSPEED_KT = 2;

/**
 * The destination of OTH 7's row 0 (4-42; the trainer, section 3): the last waypoint of FPL 0 or the off-plan Direct To
 * target, with the active arrow in cell 0 only while it is the active waypoint; ` -----` without one
 */
function destinationRow(props: PageProps): string {
    const activeWaypoint = props.memory.nav.activeWaypoint;
    const destination = activeWaypoint.getDestination();
    const unit = props.planeSettings.input.fuelComputer.unit;
    if (destination === null) {
        return row('', [1, '-----'], [ROW - unit.length, unit]);
    }
    const active = activeWaypoint.getActiveWpt();
    const isActive = active !== null && sameWaypoint(destination.icaoStruct, active.icaoStruct);
    return row('', [0, isActive ? ACTIVE_ARROW : ' '], [1, destination.icaoStruct.ident], [ROW - unit.length, unit]);
}

/** A whole value stepped by one a click, wrapping 0 to 9999 and back */
function stepped(value: number, direction: 1 | -1): number {
    return (Math.round(value) + direction + FIELD_STEPS) % FIELD_STEPS;
}

/** The reserve as a field: four digits with leading zeros, one setting for OTH 7 and OTH 8 */
function reserveField(props: PageProps, readonly: () => boolean = () => false): StepField {
    const setting = props.userSettings.getSetting('fuelReserve');
    return new StepField(FIELD_CELLS, () => String(Math.round(setting.get())).padStart(FIELD_CELLS, '0'),
        direction => setting.set(stepped(setting.get(), direction)), readonly);
}

/** The total fuel flow when the page can use it, else null */
function flow(props: PageProps): number | null {
    return props.fuelComputer.getTotalFuelFlow();
}

type Oth7Children = {
    row0: TextDisplay,
    label: TextDisplay,
    value: StepField,
    row2: TextDisplay,
    row3: TextDisplay,
};

/**
 * OTH 7, the fuel planning, two screens (4-41, 4-42, 4-43; figures 4-131 and 4-132; the KLN 89 trainer, 2026-12-09,
 * report-session-16-oth.md, section 3; design of session 16, section 11). The page area's cells:
 *
 * ```
 *         0000000000111111          0000000000111111
 *         0123456789012345          0123456789012345
 * row 0  | -----       GAL |        | -----       GAL |   the arrow 0 (only while the destination is active), the ident 1-5, the unit ends in 15
 * row 1  |Fuel OB:       8 |        |Fuel Reserv:0000 |   the label, the field in 12-15
 * row 2  |Fuel Req   -----|        |Extra Fuel  -----|   the value right-aligned in 11-15
 * row 3  |Ldg Fuel OB-----|        |                 |
 * ```
 *
 * - **One field, on both screens:** screen 1 the fuel on board (`Fuel OB:` with the colon only when the aircraft's
 *   fuel computer does not transmit it, `Input.FuelComputer.FOBTransmitted` false; 4-43, IM 2-62; otherwise `Fuel OB ` and
 *   no field), screen 2 the reserve. The inner knob steps the value by 1 from the value shown, 0 to 9999 wrapping, at
 *   once; ENT and CLR do nothing (the trainer). The fuel on board goes through `FuelComputer.enterFob`, the reserve into
 *   the setting `fuelReserve`.
 * - **Fuel Req** is the total flow times the ETE to the destination, **Ldg Fuel OB** the fuel on board less that, **Extra
 *   Fuel** that less the reserve (4-41). The formats of the computed values are calls (design 11): the trainer showed
 *   dashes only. The unit label's place is the guide's figure, the trainer's was blank.
 * - Turning back into OTH 7 lands on screen 2 (the trainer).
 */
export class Oth7Page extends FourLinePage {
    readonly pageType = 'OTH';
    readonly pageNumber = 7;
    readonly children: UIElementChildren<Oth7Children>;
    readonly cursorController: CursorController;

    constructor(props: PageProps) {
        super(props);
        this.numPages = 2;
        const fuel = props.fuelComputer;
        const transmitted = () => props.planeSettings.input.fuelComputer.fobTransmitted;
        const reserveSetting = props.userSettings.getSetting('fuelReserve');
        this.children = new UIElementChildren<Oth7Children>({
            row0: new TextDisplay(BLANK),
            label: new TextDisplay(' '.repeat(FIELD_AT)),
            value: new StepField(FIELD_CELLS, () => this.valueText(),
                direction => {
                    if (this.currentPage === 0) {
                        fuel.enterFob(stepped(fuel.fob ?? 0, direction));
                    } else {
                        reserveSetting.set(stepped(reserveSetting.get(), direction));
                    }
                },
                () => this.currentPage === 0 && transmitted()),
            row2: new TextDisplay(BLANK),
            row3: new TextDisplay(BLANK),
        });
        this.cursorController = new CursorController(this.children);
    }

    /** The field's text: the fuel on board right-aligned, or the reserve with leading zeros */
    private valueText(): string {
        const props = this.props;
        if (this.currentPage === 1) {
            return String(Math.round(props.userSettings.getSetting('fuelReserve').get())).padStart(FIELD_CELLS, '0');
        }
        return formatFuel(props.fuelComputer.fob, FIELD_CELLS);
    }

    render(): VNode {
        const c = this.children;
        return (
            <pre>
                {c.get('row0').render()}{'\n'}{c.get('label').render()}{c.get('value').render()}{'\n'}{c.get('row2').render()}{'\n'}{c.get('row3').render()}
            </pre>
        );
    }

    override tick(blink: boolean): void {
        const props = this.props;
        const c = this.children;
        const fuel = props.fuelComputer;
        const reserve = props.userSettings.getSetting('fuelReserve').get();
        const required = props.memory.nav.activeWaypoint.getDestination() === null ? null : fuelRequired(flow(props), props.memory.nav.eteToDest);
        const landing = landingFuel(fuel.fob, required);
        c.get('row0').text = destinationRow(props);
        if (this.currentPage === 0) {
            const colon = props.planeSettings.input.fuelComputer.fobTransmitted ? ' ' : ':';
            c.get('label').text = row(`Fuel OB${colon}`).substring(0, FIELD_AT);
            c.get('row2').text = row('Fuel Req', [11, formatFuel(required, VALUE_CELLS)]);
            c.get('row3').text = row('Ldg Fuel OB', [11, formatFuel(landing, VALUE_CELLS)]);
        } else {
            c.get('label').text = row('Fuel Reserv:').substring(0, FIELD_AT);
            c.get('row2').text = row('Extra Fuel', [11, formatFuel(extraFuel(landing, reserve), VALUE_CELLS)]);
            c.get('row3').text = BLANK;
        }
        super.tick(blink);
    }
}

type Oth8Children = {
    label: TextDisplay,
    value: StepField,
    row1: TextDisplay,
    row2: TextDisplay,
    row3: TextDisplay,
};

/**
 * OTH 8, the endurance (4-43, 4-44; figure 4-134; the trainer, section 3; design of session 16, section 11). The page
 * area's cells:
 *
 * ```
 *         0000000000111111
 *         0123456789012345
 * row 0  |Fuel Reserv:0000 |   the reserve, the field of OTH 7's screen 2 (one setting), 12-15
 * row 1  |Endurance  -:--- |   `H:MM` right-aligned in 11-15, `--:--` without a value
 * row 2  |Range     ----nm |   four digits right-aligned in 10-13, the distance unit of SET 8 in 14-15
 * row 3  |NM/GAL        6.2|   `NM/` 0-2, the fuel unit from 3, the efficiency right-aligned in 12-15
 * ```
 *
 * Endurance is the fuel on board less the reserve over the total flow, Range the endurance at the groundspeed, the
 * efficiency the groundspeed over the flow (4-43, 4-44), the distance in the unit of SET 8 (`km/` in km: a call). Range
 * and efficiency need a groundspeed above the threshold the navigation engine takes for an ETE (a call). The unit label
 * of row 3 is left-aligned from cell 3 (a call: the trainer's was blank).
 */
export class Oth8Page extends FourLinePage {
    readonly pageType = 'OTH';
    readonly pageNumber = 8;
    readonly children: UIElementChildren<Oth8Children>;
    readonly cursorController: CursorController;

    constructor(props: PageProps) {
        super(props);
        this.children = new UIElementChildren<Oth8Children>({
            label: new TextDisplay('Fuel Reserv:'),
            value: reserveField(props),
            row1: new TextDisplay(BLANK),
            row2: new TextDisplay(BLANK),
            row3: new TextDisplay(BLANK),
        });
        this.cursorController = new CursorController(this.children);
    }

    render(): VNode {
        const c = this.children;
        return (
            <pre>
                {c.get('label').render()}{c.get('value').render()}{'\n'}{c.get('row1').render()}{'\n'}{c.get('row2').render()}{'\n'}{c.get('row3').render()}
            </pre>
        );
    }

    override tick(blink: boolean): void {
        const props = this.props;
        const c = this.children;
        const unitFormat = props.unitFormat;
        const totalFlow = flow(props);
        const gps = props.gps;
        const groundspeed = gps.isValid() && gps.groundspeed > MIN_GROUNDSPEED_KT ? gps.groundspeed : null;
        const endurance = enduranceSeconds(props.fuelComputer.fob, props.userSettings.getSetting('fuelReserve').get(), totalFlow);
        const range = rangeDistance(endurance, groundspeed);
        const perUnit = efficiency(groundspeed, totalFlow);
        const efficiencyShown = perUnit === null ? null : unitFormat.distance(perUnit);
        const fuelUnit = props.planeSettings.input.fuelComputer.unit;
        c.get('row1').text = row('Endurance', [11, formatEndurance(endurance)]);
        c.get('row2').text = row('Range', [10, formatFuel(range === null ? null : unitFormat.distance(range), FIELD_CELLS)], [14, unitFormat.distanceUnit()]);
        c.get('row3').text = row(unitFormat.distanceUnit() === 'km' ? 'km/' : 'NM/', [3, fuelUnit], [FIELD_AT, formatEfficiency(efficiencyShown)]);
        super.tick(blink);
    }
}

type FlowChildren = { row0: TextDisplay, row1: TextDisplay, row2: TextDisplay, row3: TextDisplay };

/** The two layouts of the flow and the used pages: a twin lists its engines, any other aircraft shows the total only */
abstract class TotalsPage extends FourLinePage {
    readonly pageType = 'OTH';
    abstract override readonly pageNumber: number;
    readonly children: UIElementChildren<FlowChildren>;
    readonly cursorController: CursorController;

    protected constructor(props: PageProps) {
        super(props);
        this.children = new UIElementChildren<FlowChildren>({
            row0: new TextDisplay(BLANK),
            row1: new TextDisplay(BLANK),
            row2: new TextDisplay(BLANK),
            row3: new TextDisplay(BLANK),
        });
        //No field of its own: CRSR puts the cursor on the mode field, the page's one stop, while the course is not read from the indicator
        this.cursorController = new CursorController(new UIElementChildren<Record<string, never>>({}));
    }

    /** The heading row */
    protected abstract heading(): string;

    /** The values of engine 1, engine 2 and the total; null where missing */
    protected abstract values(): [number | null, number | null, number | null];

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
        const [engine1, engine2, total] = this.values();
        const cell = (value: number | null) => formatFuel(value, VALUE_CELLS);
        c.get('row0').text = this.heading();
        if (this.props.fuelComputer.numberOfEngines === 2) {
            c.get('row1').text = row('Engine 1', [11, cell(engine1)]);
            c.get('row2').text = row('Engine 2', [11, cell(engine2)]);
            c.get('row3').text = row('Total', [11, cell(total)]);
        } else {
            c.get('row1').text = BLANK;
            c.get('row2').text = BLANK;
            c.get('row3').text = row('', [11, cell(total)]);
        }
        super.tick(blink);
    }
}

/**
 * OTH 9, the fuel flow (4-44; figures 4-135 and 4-136; the trainer, section 3; design of session 16, section 11):
 * `FUEL FLOW` 0-8, the unit right-aligned in 9-12, `/HR` 13-15. A twin lists `Engine 1`, `Engine 2` and `Total`, the
 * values right-aligned in 11-15; any other aircraft has rows 1 and 2 blank and the total in row 3 (the trainer's layout;
 * four engines show the sum). Whole units, rounded (a call).
 */
export class Oth9Page extends TotalsPage {
    readonly pageNumber = 9;

    constructor(props: PageProps) {
        super(props);
    }

    protected heading(): string {
        const unit = this.props.planeSettings.input.fuelComputer.unit;
        return row('FUEL FLOW', [13 - unit.length, unit], [13, '/HR']);
    }

    protected values(): [number | null, number | null, number | null] {
        const fuel = this.props.fuelComputer;
        return [fuel.fuelFlow1, fuel.fuelFlow2, fuel.getTotalFuelFlow()];
    }
}

/**
 * OTH 10, the fuel used (4-44; figures 4-137 and 4-138; the trainer, section 3; design of session 16, section 11):
 * `FUEL USED` 0-8, the unit right-aligned to cell 15, the layouts of OTH 9. Dashes while the fuel computer sends no fuel
 * used (`Input.FuelComputer.FuelUsedTransmitted` false, 4-44).
 */
export class Oth10Page extends TotalsPage {
    readonly pageNumber = 10;

    constructor(props: PageProps) {
        super(props);
    }

    protected heading(): string {
        const unit = this.props.planeSettings.input.fuelComputer.unit;
        return row('FUEL USED', [ROW - unit.length, unit]);
    }

    protected values(): [number | null, number | null, number | null] {
        const fuel = this.props.fuelComputer;
        if (!this.props.planeSettings.input.fuelComputer.fuelUsedTransmitted) {
            return [null, null, null];
        }
        return [fuel.fuelUsed1, fuel.fuelUsed2, fuel.getTotalFuelUsed()];
    }
}

/** The fuel slots of the OTH page type, in the order the inner knob walks them (design 10 of session 16) */
export const FUEL_PAGES: PageSlot[] = [Oth7Page, Oth8Page, Oth9Page, Oth10Page];
