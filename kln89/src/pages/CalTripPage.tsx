import {Facility, FSComponent, NodeReference, VNode} from "@microsoft/msfs-sdk";
import {TickController} from "@klncore/TickController";
import {PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController} from "./CursorController";
import {ClrToggleField} from "../controls/selects/ClrToggleField";
import {StepField} from "../controls/selects/StepField";
import {WaypointEditor} from "../controls/editors/WaypointEditor";
import {TextDisplay} from "../controls/displays/TextDisplay";
import {DEGREE, formatBearing3} from "../data/Format";
import {EMPTY_IDENT, formatDistance4Whole, formatFuel, formatTripEte} from "../data/CalFormat";
import {safeAltitude, speedFieldValue, stepSpeedField} from "../data/UnitFormat";
import {
    fuelRequired, gsUsedKt, NO_PLAN_IDENT, PPOS_IDENT, TripEnd, TripValues, tripEteSeconds,
} from "../data/Trip";

/** The largest fuel flow and reserve, three digits (4-24) */
const FUEL_VALUES = 1000;

/** The fields and texts both trip pages have */
type TripChildren = {
    mode: ClrToggleField,
    plan: StepField,
    from: WaypointEditor,
    first: TextDisplay,
    to: WaypointEditor,
    last: TextDisplay,
    toMarker: TextDisplay,
    gs: StepField,
    gsUnit: TextDisplay,
};

/**
 * The trip of CAL 1 and CAL 2 (4-21 to 4-25; the KLN 89 trainer, 2026-12-09, report-session-15-cal.md, sections 1 to 3
 * and 10; design of session 15, sections 3a, 8 and 13). Both pages show one set, kept in the settings and computed by
 * `props.trip`: the mode, the plan, Fr, To and the GS, which either page changes for both.
 *
 * Row 0 is the same on both pages, in the page area's cells: `>` 0, `Wpt` or `Fpl` 1-3 (a CLR toggle); in Wpt mode `Fr`
 * 6-7, `>` 8 and the From field 9-13; in Fpl mode `:` 4, the plan number 6-7 blank padded and the plan's first waypoint
 * 9-13. Fr and To are the KLN 89's `WaypointEditor` with the fill-in, the approval, the Duplicate Waypoint page and the
 * creation of a user waypoint; the approval's ENT moves the cursor to the next field. CLR on a closed Fr or To puts
 * `P.Pos` in and takes it out again, the waypoint kept behind it. In Fpl mode Fr and To are no stops and the plan's
 * waypoints show in their cells; in Wpt mode the plan number is no stop and blank. The GS is a speed field of SET 8's
 * unit, 000 to 999 wrapping (UnitFormat.stepSpeedField). ENT does nothing on the knob's fields (#354).
 */
abstract class TripPage extends FourLinePage {
    readonly pageType = 'CAL';
    protected readonly shared: TripChildren;
    private readonly wptHeadRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly fplHeadRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly fromRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly firstRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly toRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly lastRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();

    protected constructor(props: PageProps) {
        super(props);
        const trip = props.trip;
        const settings = props.userSettings;
        const plan = settings.getSetting('calTripPlan');
        const gs = settings.getSetting('calTripGs');
        this.shared = {
            mode: new ClrToggleField(['Wpt', 'Fpl'], () => this.isFpl(), () => {
                trip.toggleMode();
                this.syncModeStops();
            }),
            plan: new StepField(2, () => this.isFpl() ? String(plan.get()).padStart(2, ' ') : '', direction => trip.stepPlan(direction),
                () => !this.isFpl()),
            from: this.endEditor('from'),
            first: new TextDisplay(NO_PLAN_IDENT),
            to: this.endEditor('to'),
            last: new TextDisplay(NO_PLAN_IDENT),
            toMarker: new TextDisplay('>'),
            gs: new StepField(3, () => String(speedFieldValue(gs.get(), props.unitFormat)).padStart(3, '0'),
                direction => gs.set(stepSpeedField(gs.get(), props.unitFormat, direction))),
            gsUnit: new TextDisplay('kt'),
        };
        this.syncModeStops();
    }

    private isFpl(): boolean {
        return this.props.userSettings.getSetting('calTripFpl').get();
    }

    /** Fr or To, the field of an end of Wpt mode */
    private endEditor(end: TripEnd): WaypointEditor {
        const trip = this.props.trip;
        return new WaypointEditor(this.props, {
            value: () => trip.isPresentPosition(end) ? null : trip.waypoint(end),
            empty: () => trip.isPresentPosition(end) ? PPOS_IDENT : EMPTY_IDENT,
            entered: (facility: Facility) => {
                trip.setWaypoint(end, facility);
                //The approval's ENT moves the cursor to the next field (the trainer, 2026-12-09, section 1.2)
                this.cursorController.outerRight();
            },
            approval: true,
            unknown: 'creation',
            duplicates: (ident, facilities) => this.props.pageManager.getMainPage()!.selectDuplicateWaypoint(ident, facilities),
            clearClosed: () => {
                trip.togglePresentPosition(end);
                return true;
            },
        });
    }

    /** Fr and To are stops in Wpt mode only; the mode is shared with the other page, so it is read again at each tick */
    private syncModeStops(): void {
        const fpl = this.isFpl();
        this.shared.from.isReadonly = fpl;
        this.shared.to.isReadonly = fpl;
    }

    /** Row 0, without its line break: `>Wpt  Fr>OBK  ` or `>Fpl:  1 OBK  ` */
    protected renderRow0(): VNode {
        const c = this.shared;
        const fpl = this.isFpl();
        return (
            <span>
                {'>'}{c.mode.render()}
                <span ref={this.wptHeadRef} class={fpl ? 'd-none' : ''}>{'  Fr>'}</span>
                <span ref={this.fplHeadRef} class={fpl ? '' : 'd-none'}>{': '}{c.plan.render()}{' '}</span>
                <span ref={this.fromRef} class={fpl ? 'd-none' : ''}>{c.from.render()}</span>
                <span ref={this.firstRef} class={fpl ? '' : 'd-none'}>{c.first.render()}</span>
                {'  '}
            </span>
        );
    }

    /** The To part of row 1: `To`, the marker, the To field or the plan's last waypoint, two blanks */
    protected renderTo(): VNode {
        const c = this.shared;
        const fpl = this.isFpl();
        return (
            <span>
                {'To'}{c.toMarker.render()}
                <span ref={this.toRef} class={fpl ? 'd-none' : ''}>{c.to.render()}</span>
                <span ref={this.lastRef} class={fpl ? '' : 'd-none'}>{c.last.render()}</span>
                {'  '}
            </span>
        );
    }

    override tick(blink: boolean): void {
        super.tick(blink);
        if (!TickController.checkRef(this.wptHeadRef, this.fplHeadRef, this.fromRef, this.firstRef, this.toRef, this.lastRef)) {
            return;
        }
        const values = this.props.trip.values();
        const fpl = this.isFpl();
        this.syncModeStops();
        this.wptHeadRef.instance.classList.toggle('d-none', fpl);
        this.fplHeadRef.instance.classList.toggle('d-none', !fpl);
        this.fromRef.instance.classList.toggle('d-none', fpl);
        this.firstRef.instance.classList.toggle('d-none', !fpl);
        this.toRef.instance.classList.toggle('d-none', fpl);
        this.lastRef.instance.classList.toggle('d-none', !fpl);
        const c = this.shared;
        c.first.text = values.from.padEnd(5, ' ');
        c.last.text = values.to.padEnd(5, ' ');
        //4-23: Fpl mode has no `>` after `To`
        c.toMarker.text = fpl ? ' ' : '>';
        c.gsUnit.text = this.props.unitFormat.speedUnit();
        this.showValues(values, fpl);
    }

    /** The values of the page's own rows, in its display tick */
    protected abstract showValues(values: TripValues, fpl: boolean): void;

    /** The groundspeed the values are computed from: the shown one (design, section 13) */
    protected gsKt(): number {
        return gsUsedKt(this.props.userSettings, this.props.unitFormat);
    }

    /** Leaving the page or a power-off: an answer still to come for Fr or To changes nothing */
    public override destroy(): void {
        this.shared.from.cancel();
        this.shared.to.cancel();
        super.destroy();
    }
}

type Cal1Children = TripChildren & {
    bearing: TextDisplay,
    distance: TextDisplay,
    distanceUnit: TextDisplay,
    esa: TextDisplay,
    esaUnit: TextDisplay,
    ete: TextDisplay,
};

/**
 * CAL 1, the trip (4-21 to 4-23). The page area's cells:
 *
 * ```
 *         0000000000111111
 *         0123456789012345
 * row 0  |>Wpt  Fr>OBK    |   row 0 of TripPage
 * row 1  |  1(U+00B0) To>GRB    |   the bearing 1-3 blank padded, the degree sign 4; `To` 6-7, `>` 8, the To field 9-13
 * row 2  | 140nm ESA 3500'|   the distance 0-3 whole, the unit 4-5; `ESA` 7-9, the value 10-14, `'` or `m` 15
 * row 3  | 021kt ETE 6:41 |   the GS 1-3 zero padded, `kt` or kph 4-5; `ETE` 7-9, h:mm 11-14
 * ```
 *
 * Fpl mode: row 1 has six blanks before `To` and the plan's last waypoint after a blank. The cursor walks `Leg`, `Wpt`, Fr,
 * To, GS, or in Fpl mode `Leg`, `Fpl`, the plan number, GS; CRSR lands on `Wpt`/`Fpl`.
 */
export class Cal1Page extends TripPage {
    readonly pageNumber = 1;
    readonly children: UIElementChildren<Cal1Children>;
    readonly cursorController: CursorController;

    constructor(props: PageProps) {
        super(props);
        const s = this.shared;
        //The order of the fields is the cursor's
        this.children = new UIElementChildren<Cal1Children>({
            mode: s.mode,
            plan: s.plan,
            from: s.from,
            first: s.first,
            bearing: new TextDisplay(' '.repeat(6)),
            to: s.to,
            last: s.last,
            toMarker: s.toMarker,
            distance: new TextDisplay('----'),
            distanceUnit: new TextDisplay('nm'),
            esa: new TextDisplay('-----'),
            esaUnit: new TextDisplay("'"),
            gs: s.gs,
            gsUnit: s.gsUnit,
            ete: new TextDisplay('-:--'),
        });
        this.cursorController = new CursorController(this.children);
    }

    render(): VNode {
        const c = this.children;
        return (
            <pre>
                {this.renderRow0()}{'\n'}
                {c.get('bearing').render()}{this.renderTo()}{'\n'}
                {c.get('distance').render()}{c.get('distanceUnit').render()}{' ESA'}{c.get('esa').render()}{c.get('esaUnit').render()}{'\n'}
                {' '}{c.get('gs').render()}{c.get('gsUnit').render()}{' ETE '}{c.get('ete').render()}{' '}
            </pre>
        );
    }

    protected showValues(values: TripValues, fpl: boolean): void {
        const c = this.children;
        const unitFormat = this.props.unitFormat;
        c.get('bearing').text = fpl ? ' '.repeat(6) : ` ${formatBearing3(values.bearingMag)}${DEGREE} `;
        c.get('distance').text = formatDistance4Whole(values.distanceNm === null ? null : unitFormat.distance(values.distanceNm));
        c.get('distanceUnit').text = unitFormat.distanceUnit();
        c.get('esa').text = values.esa === null ? '-----' : String(safeAltitude(values.esa, unitFormat)).padStart(5, ' ');
        c.get('esaUnit').text = unitFormat.altitudeUnit() === 'm' ? 'm' : "'";
        c.get('ete').text = formatTripEte(tripEteSeconds(values.distanceNm, this.gsKt()));
    }
}

type Cal2Children = TripChildren & {
    fuelFlow: StepField,
    reserve: StepField,
    fuel: TextDisplay,
};

/**
 * CAL 2, the fuel of the trip (4-23 to 4-25). The page area's cells:
 *
 * ```
 *         0000000000111111
 *         0123456789012345
 * row 0  |>Wpt  Fr>OBK    |   row 0 of TripPage
 * row 1  |021kt To>GRB    |   the GS 0-2 zero padded, `kt` or kph 3-4; `To` 6-7, `>` 8, the To field 9-13
 * row 2  |FF:999 Res:000  |   `FF:` 0-2, the flow 3-5; `Res:` 7-10, the reserve 11-13
 * row 3  |Fuel Req  6672  |   `Fuel Req` 0-7, the fuel 10-13 right aligned
 * ```
 *
 * FF and Res are 000 to 999, wrapping both ways, at once; fuel has no unit (4-23). Fuel Req is the ETE in exact hours
 * times FF plus Res, to the unit; `----` above 9999, at GS 0 and without a trip, but not for an ETE above 9:59 (the
 * trainer, 2026-10-17). The cursor walks in reading order: `Leg`, `Wpt`, Fr, GS, To, FF, Res, or in Fpl mode `Leg`,
 * `Fpl`, the plan number, GS, FF, Res.
 */
export class Cal2Page extends TripPage {
    readonly pageNumber = 2;
    readonly children: UIElementChildren<Cal2Children>;
    readonly cursorController: CursorController;

    constructor(props: PageProps) {
        super(props);
        const s = this.shared;
        const flow = props.userSettings.getSetting('calFuelFlow');
        const reserve = props.userSettings.getSetting('calReserve');
        const step = (value: number, direction: 1 | -1) => (Math.round(value) + direction + FUEL_VALUES) % FUEL_VALUES;
        //The order of the fields is the cursor's
        this.children = new UIElementChildren<Cal2Children>({
            mode: s.mode,
            plan: s.plan,
            from: s.from,
            first: s.first,
            gs: s.gs,
            gsUnit: s.gsUnit,
            to: s.to,
            last: s.last,
            toMarker: s.toMarker,
            fuelFlow: new StepField(3, () => String(flow.get()).padStart(3, '0'), direction => flow.set(step(flow.get(), direction))),
            reserve: new StepField(3, () => String(reserve.get()).padStart(3, '0'), direction => reserve.set(step(reserve.get(), direction))),
            fuel: new TextDisplay('----'),
        });
        this.cursorController = new CursorController(this.children);
    }

    render(): VNode {
        const c = this.children;
        return (
            <pre>
                {this.renderRow0()}{'\n'}
                {c.get('gs').render()}{c.get('gsUnit').render()}{' '}{this.renderTo()}{'\n'}
                {'FF:'}{c.get('fuelFlow').render()}{' Res:'}{c.get('reserve').render()}{'  \n'}
                {'Fuel Req  '}{c.get('fuel').render()}{'  '}
            </pre>
        );
    }

    protected showValues(values: TripValues): void {
        const settings = this.props.userSettings;
        const fuel = fuelRequired(values.distanceNm, this.gsKt(), settings.getSetting('calFuelFlow').get(), settings.getSetting('calReserve').get());
        this.children.get('fuel').text = formatFuel(fuel);
    }
}
