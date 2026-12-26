import {Facility, FSComponent, NodeReference, VNode, VorFacility} from "@microsoft/msfs-sdk";
import {TICK_TIME_DISPLAY, TickController} from "@klncore/TickController";
import {reportErrors} from "@klncore/ErrorEvent";
import {PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController, EnterResult} from "./CursorController";
import {SaveWaypointPage} from "./SaveWaypointPage";
import {CyclicField} from "../controls/selects/CyclicField";
import {WaypointEditor} from "../controls/editors/WaypointEditor";
import {TextDisplay} from "../controls/displays/TextDisplay";
import {DEGREE, formatBearing3, formatDistance4, formatLatitude, formatLongitude} from "../data/Format";
import {measureFromReference} from "../data/ReferenceMeasure";

/** The title, the same text in both formats; CLR on it switches the format (the KLN 89 trainer, 2026-12-06) */
const TITLE = 'PRESENT POSN';
/** The format of the position by reference to a waypoint, NAV 2's first (VolatileMemory.nav2Format) */
const REF_FORMAT = 0;
/**
 * The nearest VOR is looked up again every 10 s while the page shows: the KLN 90B's period (#204; design of session 8b,
 * section 8.1). The trainer switched within 1 to 7 s of the aircraft's move
 */
const LOOKUP_PERIOD_TICKS = 10000 / TICK_TIME_DISPLAY;

type Nav2Children = {
    title: CyclicField,
    reference: WaypointEditor,
    radial: TextDisplay,
    latitude: TextDisplay,
    longitude: TextDisplay,
};

/**
 * NAV 2, the present position (3-39; the KLN 89 trainer, 2026-12-06,
 * docs/kln89-trainer-data/2026-12-06/report-session-8b-nav.md, question 1 a and g; design of session 8b, section 8.1).
 * The page area's cells, the Ref format and the lat/lon format:
 *
 * ```
 *         0000000000111111
 *         0123456789012345
 * row 0  | >PRESENT POSN  |   the marker 1 (cell 8 of the screen), the title 2-13 (cells 9 to 20)
 * row 1  |                |
 * row 2  | Ref:   LJT     |   `Ref:` 1-4, the ident 8-12 (cells 15 to 19)      |   N 43o00.00'  |   from 3 (cell 10)
 * row 3  | 168oFr  6.8nm  |   the radial 1-3, the degree 4, `Fr` 5-6, the       |   W 88o00.00'  |
 *                             distance right-aligned in 8-11, its unit 12-13
 * ```
 *
 * - **The title** is a cyclic field whose CLR switches the format; the format is kept in the volatile memory over a page
 *   change (the trainer) and goes back to the Ref format at a power-on (a call of the design).
 * - **The Ref format.** `Ref` is the untyped ident field of INT 2 and USR 2 (WaypointEditor): an ident entered is
 *   approved on its waypoint's page, an unknown one offers the creation of a user waypoint, and the approved waypoint
 *   is the reference while the page shows, with the cursor staying on `Ref` (the trainer). Unentered, the reference is
 *   the nearest VOR (`props.nearestVor`) to the present position, looked up when the page is built and every 10 s
 *   while it shows. Row 3 is the radial from the reference to the aircraft, magnetic by the reference's variation, as
 *   INT 2 and USR 2 measure it (measureFromReference), in whole degrees, and the distance in the unit of SET 8. While
 *   an entry of `Ref` is open, row 3 is dashed (the trainer). Leaving the page forgets the entered reference: a new
 *   visit builds a new page (the trainer).
 * - **The lat/lon format** shows the present position as SET 1 writes it. `Ref` is no cursor stop there (the trainer).
 * - **Without a fix** the nearest VOR's ident is blank and row 3 dashed (the trainer, at N 0 E 0); the lat/lon format
 *   is dashed. An entered reference keeps its ident (a call).
 * - The cursor lands on the title. The page does not show the active waypoint, so the status column shows its ident
 *   in row 1 (the trainer).
 * - CLR with the cursor off does nothing: no field has the cursor, and the format stays (a call: the trainer was not
 *   checked for it). ENT with the cursor off pushes the Save page of the present position (SaveWaypointPage), in
 *   either format (the trainer), with a fix only (a call of the design, section 8.2: without one it does nothing). ENT
 *   with the cursor on is the field's: nothing on the title (the trainer).
 */
export class Nav2Page extends FourLinePage {
    readonly pageType = 'NAV';
    readonly pageNumber = 2;
    readonly children: UIElementChildren<Nav2Children>;
    readonly cursorController: CursorController;

    /** The nearest VOR to the present position; null until the look-up has answered and without one */
    private nearest: VorFacility | null = null;
    /** The reference the pilot entered and approved; null until then */
    private enteredReference: Facility | null = null;
    /** Counts the look-ups, so that an answer for an older one, or after the page was left, changes nothing */
    private lookUpCount = 0;
    private ticksToLookUp = LOOKUP_PERIOD_TICKS;

    private readonly refFormatRow2: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly refFormatRow3: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly latLonRow2: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly latLonRow3: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();

    constructor(props: PageProps) {
        super(props);
        const memory = props.memory;
        this.children = new UIElementChildren<Nav2Children>({
            title: new CyclicField([TITLE, TITLE], memory.nav2Format, index => {
                memory.nav2Format = index === REF_FORMAT ? 0 : 1;
                this.children.get('reference').isReadonly = !this.isRefFormat();
            }),
            reference: new WaypointEditor(props, {
                value: () => this.shownReference(),
                entered: facility => {
                    this.enteredReference = facility;
                },
                approval: true,
                unknown: 'creation',
                duplicates: (ident, facilities) => props.pageManager.getMainPage()!.selectDuplicateWaypoint(ident, facilities),
            }),
            radial: new TextDisplay(this.dashedRadialRow()),
            latitude: new TextDisplay(''),
            longitude: new TextDisplay(''),
        });
        this.children.get('reference').isReadonly = !this.isRefFormat();
        this.cursorController = new CursorController(this.children);
        this.lookUp();
    }

    private isRefFormat(): boolean {
        return this.props.memory.nav2Format === REF_FORMAT;
    }

    /** The reference shown: the entered one, else the nearest VOR while the unit has a fix */
    private shownReference(): Facility | null {
        return this.enteredReference ?? (this.props.gps.isValid() ? this.nearest : null);
    }

    render(): VNode {
        const c = this.children;
        const ref = this.isRefFormat();
        return (
            <pre>
                {' '}{c.get('title').render()}{'  \n'}
                {' '.repeat(16)}{'\n'}
                <span ref={this.refFormatRow2} class={ref ? '' : 'd-none'}>{' Ref:   '}{c.get('reference').render()}{'   '}</span>
                <span ref={this.latLonRow2} class={ref ? 'd-none' : ''}>{'   '}{c.get('latitude').render()}{'  '}</span>{'\n'}
                <span ref={this.refFormatRow3} class={ref ? '' : 'd-none'}>{' '}{c.get('radial').render()}{'  '}</span>
                <span ref={this.latLonRow3} class={ref ? 'd-none' : ''}>{'   '}{c.get('longitude').render()}{'  '}</span>
            </pre>
        );
    }

    override tick(blink: boolean): void {
        this.ticksToLookUp--;
        if (this.ticksToLookUp <= 0) {
            this.lookUp();
        }
        //The values follow the aircraft at every display tick; the texts change the DOM only when they change
        const c = this.children;
        c.get('radial').text = this.radialRow();
        const valid = this.props.gps.isValid();
        const coords = this.props.gps.coords;
        c.get('latitude').text = formatLatitude(valid ? coords.lat : null);
        c.get('longitude').text = formatLongitude(valid ? coords.lon : null);
        super.tick(blink);
        if (!TickController.checkRef(this.refFormatRow2, this.refFormatRow3, this.latLonRow2, this.latLonRow3)) {
            return;
        }
        const ref = this.isRefFormat();
        this.refFormatRow2.instance.classList.toggle('d-none', !ref);
        this.refFormatRow3.instance.classList.toggle('d-none', !ref);
        this.latLonRow2.instance.classList.toggle('d-none', ref);
        this.latLonRow3.instance.classList.toggle('d-none', ref);
    }

    /**
     * Row 3 of the Ref format without its first and last cells: `168\u00B0Fr  6.8nm`. Dashed without a fix, without a
     * reference and while an entry of Ref is open (the trainer)
     */
    private radialRow(): string {
        const unitFormat = this.props.unitFormat;
        const reference = this.shownReference();
        if (reference === null || this.children.get('reference').isEntered || !this.props.gps.isValid()) {
            return this.dashedRadialRow();
        }
        const coords = this.props.gps.coords;
        const {radial, distance} = measureFromReference(this.props.magvar, reference, coords.lat, coords.lon);
        return `${formatBearing3(radial)}${DEGREE}Fr ${formatDistance4(unitFormat.distance(distance))}${unitFormat.distanceUnit()}`;
    }

    private dashedRadialRow(): string {
        return `${formatBearing3(null)}${DEGREE}Fr ${formatDistance4(null)}${this.props.unitFormat.distanceUnit()}`;
    }

    public override enter(): Promise<EnterResult> {
        if (this.isCursorActive()) {
            return super.enter();
        }
        if (this.props.gps.isValid()) {
            const coords = this.props.gps.coords;
            const mainPage = this.props.pageManager.getMainPage()!;
            mainPage.pushPage(new SaveWaypointPage(this.props, mainPage, coords.lat, coords.lon));
        }
        return Promise.resolve(EnterResult.Handled_Keep_Focus);
    }

    /** Looks the nearest VOR to the present position up; one that answers after a newer one or the page's end is dropped */
    private lookUp(): void {
        this.ticksToLookUp = LOOKUP_PERIOD_TICKS;
        const count = ++this.lookUpCount;
        const coords = this.props.gps.coords;
        reportErrors(this.props.nearestVor.find(coords.lat, coords.lon).then(found => {
            if (count === this.lookUpCount) {
                this.nearest = found;
            }
        }), this.props.bus);
    }

    /** Leaving the page or a power-off: a look-up still to come changes nothing, and an open entry of Ref is dropped */
    public override destroy(): void {
        this.lookUpCount++;
        this.children.get('reference').cancel();
        super.destroy();
    }
}
