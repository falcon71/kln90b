import {Facility, FSComponent, IntersectionFacility, VNode, VorFacility} from "@microsoft/msfs-sdk";
import {Scanlist} from "@klncore/data/navdata/Scanlist";
import {reportErrors} from "@klncore/ErrorEvent";
import {isCodedTerminalIntersection} from "@klncore/data/navdata/IcaoBuilder";
import {PageProps, UIElementChildren} from "./Page";
import {CursorController} from "./CursorController";
import {ActContext, WaypointPage} from "./WaypointPage";
import {RankField} from "../controls/RankField";
import {NearestType} from "../data/navdata/NearestLists";
import {WaypointPageState} from "../data/VolatileMemory";
import {IntersectionSelector} from "../controls/selects/IntersectionSelector";
import {TextDisplay} from "../controls/displays/TextDisplay";
import {BearingField} from "../controls/BearingField";
import {WaypointEditor} from "../controls/editors/WaypointEditor";
import {DEGREE, formatDistance4, formatRadial} from "../data/Format";
import {showPosition} from "./WaypointRows";
import {measureFromReference} from "../data/ReferenceMeasure";

/** The glyph of a cell that is not entered: the underscore of the editors */
const NOT_ENTERED = '_';

/**
 * The base of INT 1 and INT 2 (3-55; spec of session 4, section 8): two classes, as VOR 1 and VOR 2, over the type's
 * state, scan list and last intersection.
 */
export abstract class IntPage extends WaypointPage<IntersectionFacility> {
    readonly pageType = 'INT';

    protected newSelector(): IntersectionSelector {
        return this.withLook(new IntersectionSelector(this.props, this.state(), (facility, ident) => this.selected(facility, ident)));
    }

    protected scanlist(): Scanlist {
        return this.props.scanlists.intScanlist;
    }

    protected typeState(): WaypointPageState {
        return this.props.memory.intPage;
    }

    protected lastSetting(): 'lastInt' {
        return 'lastInt';
    }

    public nearestType(): NearestType {
        return 'INT';
    }

    /**
     * `I` in cell 18 of the ACT row (KLN 89 4-11; the video of the ACT pages at 01:00 and 04:20; the trainer, Q6), `T` for
     * a fix that exists only inside a procedure: a coded terminal fix (CF12, MA12, D104U, also the arc entry D028U the
     * conversion builds) and a runway fix (RW36m, RW23m). A named fix shows `I`, also as an approach row (HENNI). The
     * KLN 89 trainer, 2026-11-28 (#542) and 2026-11-29 (#546), docs/kln89-trainer-record.md, and 2026-12-10, report
     * follow-up B (`4 RW23m T`)
     */
    protected actValue(facility: IntersectionFacility): string {
        const icao = facility.icaoStruct;
        return icao.type === 'R' || isCodedTerminalIntersection(icao) ? '  T    ' : '  I    ';
    }
}

type Int1Children = {
    ident: IntersectionSelector,
    rank: RankField,
    latitude: TextDisplay,
    longitude: TextDisplay,
    bearing: BearingField,
};

/**
 * INT 1 (3-55; the KLN 89 trainer, 2026-12-05). Cells of the whole screen:
 *
 * ```
 * | ADAME          |   ident 8-12
 * |   N 47<deg>43.20'  |   10-20
 * |   E  8<deg>24.00'  |   10-20
 * |>315<deg>To 25.0nm  |   the bearing line (BearingField)
 * ```
 *
 * The cursor stops on the ident's cells and then on the bearing field.
 */
export class Int1Page extends IntPage {
    readonly pageNumber = 1;
    readonly children: UIElementChildren<Int1Children>;
    readonly cursorController: CursorController;

    /**
     * @param props the services
     * @param approval the waypoint to show for its approval, outside the type's state (WaypointConfirmPage)
     * @param act makes the page an ACT page (ActPage)
     */
    constructor(props: PageProps, approval: IntersectionFacility | null = null, act: ActContext | null = null) {
        super(props, approval, null, act);
        const bearingTo = props.memory.bearingTo;
        this.children = new UIElementChildren<Int1Children>({
            ident: this.newSelector(),
            rank: this.newRankField(),
            latitude: new TextDisplay(''),
            longitude: new TextDisplay(''),
            bearing: new BearingField(props, {get: () => bearingTo.int, set: to => bearingTo.int = to}, () => this.facility),
        });
        this.cursorController = new CursorController(this.children);
        this.redraw();
    }

    protected selector(): IntersectionSelector {
        return this.children.get('ident');
    }

    render(): VNode {
        const c = this.children;
        return (
            <pre>
                {this.rowZero(<span>{this.arrowCell()}{c.get('ident').render()}{' '}{c.get('rank').render()}{' '.repeat(8)}</span>)}{'\n   '}
                {c.get('latitude').render()}{'  \n   '}
                {c.get('longitude').render()}{'  \n'}
                {c.get('bearing').render()}{'  '}
            </pre>
        );
    }

    protected override redraw(): void {
        showPosition(this.children.get('latitude'), this.children.get('longitude'), this.facility);
    }
}

type Int2Children = {
    ident: IntersectionSelector,
    rank: RankField,
    reference: WaypointEditor,
    radial: TextDisplay,
    distance: TextDisplay,
};

/**
 * INT 2 (3-55; the KLN 89 trainer, 2026-12-05). Cells of the whole screen:
 *
 * ```
 * | ADAME          |   ident 8-12
 * | Ref:    KLO    |   the reference's ident left aligned from cell 16
 * | Rad:    93.7<deg>  |   the radial from the reference, right aligned to 19, the degree sign in 20
 * | Dis:   11.0nm  |   the distance, right aligned to 18, the unit of SET 8 in 19 and 20
 * ```
 *
 * The reference is the nearest VOR of the database to the intersection (the automatic one), searched again whenever
 * the intersection changes, whoever changed it (a click, a scan, INT 1, the first load). The radial is magnetic by the
 * reference's variation (KLNMagvar.referenceMagvar: a VOR's own, the variation model's for any other waypoint).
 * Until the search has answered, and when there is no VOR, the three values are dashed: `_____`, `---.-` and `-----`.
 * A late answer for a former intersection changes nothing.
 *
 * - The cursor stops on the ident's cells and then on `Ref` (the trainer, 2026-12-05).
 * - `Ref` is an untyped ident field (WaypointEditor) that takes any waypoint through its approval
 *   (WaypointConfirmPage), pushed over this page; an ident without a waypoint opens the creation of a user
 *   waypoint (UserWaypointCreationPage), which ends in the approval. While the entry is open, Rad and Dis are dashed. The
 *   approved reference replaces the automatic one, and the cursor stays on `Ref` (spec of session 4, section 8; the
 *   trainer).
 * - The entered reference holds while this page stays, also with the cursor off; an answer of the nearest VOR's search
 *   that comes after it does not replace it. It is forgotten when the intersection changes, and with the page: the other
 *   sub-page, another page type and the outer knob and CRSR of the approval each leave it, and a new INT 2 searches the
 *   nearest VOR again (the trainer).
 *
 * This class is the one place that holds the reference's state.
 */
export class Int2Page extends IntPage {
    readonly pageNumber = 2;
    readonly children: UIElementChildren<Int2Children>;
    readonly cursorController: CursorController;
    /** The automatic reference, the nearest VOR to the intersection; null while it is searched for and without one */
    private reference: VorFacility | null = null;
    /** The reference the pilot entered and approved for the intersection shown; null until then */
    private enteredReference: Facility | null = null;
    /** Whether Rad and Dis were drawn for an open entry of the reference */
    private drawnEntry = false;
    /** Counts the searches, so that an answer for a former intersection is dropped */
    private referenceSearch = 0;
    /** The intersection the last search was for, so that one that changed without changeFacility is searched in the tick */
    private searchedFacility: Facility | null = null;

    /**
     * @param props the services
     * @param approval the waypoint to show for its approval, outside the type's state (WaypointConfirmPage)
     * @param act makes the page an ACT page (ActPage)
     */
    constructor(props: PageProps, approval: IntersectionFacility | null = null, act: ActContext | null = null) {
        super(props, approval, null, act);
        this.children = new UIElementChildren<Int2Children>({
            ident: this.newSelector(),
            rank: this.newRankField(),
            reference: new WaypointEditor(props, {
                value: () => this.shownReference(),
                empty: NOT_ENTERED.repeat(5),
                entered: facility => {
                    this.enteredReference = facility;
                    this.requiresRedraw = true;
                },
                approval: true,
                unknown: 'creation',
                duplicates: (ident, facilities) => props.pageManager.getMainPage()!.selectDuplicateWaypoint(ident, facilities),
            }),
            radial: new TextDisplay(''),
            distance: new TextDisplay(''),
        });
        //Ref takes no cursor on ACT 2 (the KLN 89 trainer, 2026-11-29, #546)
        this.children.get('reference').isReadonly = this.isAct();
        this.cursorController = new CursorController(this.children);
        this.searchReference();
        this.redraw();
    }

    protected selector(): IntersectionSelector {
        return this.children.get('ident');
    }

    protected override changeFacility(facility: IntersectionFacility | null, ident: string): void {
        super.changeFacility(facility, ident);
        this.searchReference();
    }

    /** The reference shown: the entered one, else the automatic one */
    private shownReference(): Facility | null {
        return this.enteredReference ?? this.reference;
    }

    /**
     * Searches the reference of the intersection shown; the former one's value never shows for the new intersection,
     * and an entered reference is forgotten
     */
    private searchReference(): void {
        const facility = this.facility;
        const search = ++this.referenceSearch;
        this.searchedFacility = facility;
        this.reference = null;
        this.enteredReference = null;
        this.requiresRedraw = true;
        if (facility !== null) {
            reportErrors(this.findReference(facility, search), this.props.bus);
        }
    }

    private async findReference(facility: IntersectionFacility, search: number): Promise<void> {
        const found = await this.props.nearestVor.find(facility.lat, facility.lon);
        if (search !== this.referenceSearch) {
            return;
        }
        this.reference = found;
        this.requiresRedraw = true;
    }

    render(): VNode {
        const c = this.children;
        return (
            <pre>
                {this.rowZero(<span>{this.arrowCell()}{c.get('ident').render()}{' '}{c.get('rank').render()}{' '.repeat(8)}</span>)}{'\n Ref:    '}
                {c.get('reference').render()}{'  \n Rad:   '}
                {c.get('radial').render()}{'  \n Dis:  '}
                {c.get('distance').render()}{'  '}
            </pre>
        );
    }

    /**
     * The intersection given back when the page before was left on an ident without a match changes the state after
     * this page was built, without changeFacility (WaypointPage.tick): it is searched here
     */
    override tick(blink: boolean): void {
        if (this.facility !== this.searchedFacility) {
            this.searchReference();
        }
        const entry = this.children.get('reference').isEntered;
        if (entry !== this.drawnEntry) {
            this.drawnEntry = entry;
            this.requiresRedraw = true;
        }
        super.tick(blink);
    }

    /** Rad and Dis; the field Ref draws itself */
    protected override redraw(): void {
        const c = this.children;
        const facility = this.facility;
        const reference = this.shownReference();
        if (facility === null || reference === null || this.drawnEntry) {
            c.get('radial').text = `---.-${DEGREE}`;
            c.get('distance').text = `-----${this.props.unitFormat.distanceUnit()}`;
            return;
        }
        const {radial, distance: distanceNm} = measureFromReference(this.props.magvar, reference, facility.lat, facility.lon);
        c.get('radial').text = formatRadial(radial ?? NaN);
        const unitFormat = this.props.unitFormat;
        c.get('distance').text = `${formatDistance4(unitFormat.distance(distanceNm)).padStart(5, ' ')}${unitFormat.distanceUnit()}`;
    }

    /** Leaving the page or a power-off: an answer still to come for the reference changes nothing */
    public override destroy(): void {
        this.referenceSearch++;
        this.children.get('reference').cancel();
        super.destroy();
    }
}
