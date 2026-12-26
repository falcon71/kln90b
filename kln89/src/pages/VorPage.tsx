import {FSComponent, VNode, VorFacility} from "@microsoft/msfs-sdk";
import {Scanlist} from "@klncore/data/navdata/Scanlist";
import {PageProps, UIElementChildren} from "./Page";
import {CursorController} from "./CursorController";
import {ActContext, WaypointPage} from "./WaypointPage";
import {RankField} from "../controls/RankField";
import {NearestType} from "../data/navdata/NearestLists";
import {WaypointPageState} from "../data/VolatileMemory";
import {VorSelector} from "../controls/selects/VorSelector";
import {TextDisplay} from "../controls/displays/TextDisplay";
import {BearingField} from "../controls/BearingField";
import {DEGREE} from "../data/Format";
import {BLANK_ROW, formatName, showPosition} from "./WaypointRows";
import {NearestLayout} from "./NearestLayout";

/**
 * The base of VOR 1 and VOR 2 (3-53; spec of session 4, section 8). Two classes and not one with two sub-pages:
 * a page with two screens has the "+" in its page id (3-11), and these pages read `VOR 1` and `VOR 2`. The two pages
 * share the type's state, its scan list and the last VOR.
 *
 * Row 0 of both pages: cell 7 holds the active arrow (`WaypointPage.arrowCell`), the ident from cell 8.
 */
export abstract class VorPage extends WaypointPage<VorFacility> {
    readonly pageType = 'VOR';

    protected newSelector(): VorSelector {
        return this.withLook(new VorSelector(this.props, this.state(), (facility, ident) => this.selected(facility, ident)));
    }

    protected scanlist(): Scanlist {
        return this.props.scanlists.vorScanlist;
    }

    protected typeState(): WaypointPageState {
        return this.props.memory.vorPage;
    }

    protected lastSetting(): 'lastVor' {
        return 'lastVor';
    }

    public nearestType(): NearestType {
        return 'VOR';
    }

    /** The frequency right aligned to cell 22 of the ACT row (KLN 89 4-11, figure 4-39), on ACT 1 and ACT 2 alike */
    protected actValue(facility: VorFacility): string {
        return facility.freqMHz.toFixed(2).padStart(7, ' ');
    }
}

type Vor1Children = {
    ident: VorSelector,
    rank: RankField,
    frequency: TextDisplay,
    name: TextDisplay,
    latitude: TextDisplay,
    longitude: TextDisplay,
    bearing: BearingField,
};

/**
 * VOR 1 (3-53; the KLN 89 trainer, 2026-12-05). Cells of the whole screen:
 *
 * ```
 * | BAE     116.40 |   ident 8-10, the frequency in MHz with two decimals
 * |BADGER          |   the name from 7, 14 cells
 * |   N 43<deg>07.01'  |   10-20
 * |   W 88<deg>17.06'  |   10-20
 * ```
 *
 * Without a waypoint: `---.--`, 14 dashes, `- --<deg>--.--'` and `----<deg>--.--'`. The cursor stops on the ident's cells only:
 * the real unit stops on every character of the name too, for its search by name, which this unit does not have (spec
 * of session 4, section 2).
 *
 * **Nearest** (3-49; the KLN 89 trainer, 2026-12-06; spec of session 7a, section 8.4), while the VOR shows with its rank
 * in cell 14: row 2 blank and the bearing line (BearingField, CLR toggles To and Fr) on row 3, in place of the
 * position. The cursor stops on the ident's cells and then on the bearing field (section 8.5).
 */
export class Vor1Page extends VorPage {
    readonly pageNumber = 1;
    readonly children: UIElementChildren<Vor1Children>;
    readonly cursorController: CursorController;
    private readonly layout = new NearestLayout(() => this.isNearestShown());

    /**
     * @param props the services
     * @param approval the waypoint to show for its approval, outside the type's state (WaypointConfirmPage)
     * @param act makes the page an ACT page (ActPage)
     */
    constructor(props: PageProps, approval: VorFacility | null = null, act: ActContext | null = null) {
        super(props, approval, null, act);
        const bearingTo = props.memory.bearingTo;
        this.children = new UIElementChildren<Vor1Children>({
            ident: this.newSelector(),
            rank: this.newRankField(),
            frequency: new TextDisplay(''),
            name: new TextDisplay(''),
            latitude: new TextDisplay(''),
            longitude: new TextDisplay(''),
            bearing: new BearingField(props, {get: () => bearingTo.vor, set: to => bearingTo.vor = to}, () => this.facility,
                () => this.isNearestShown()),
        });
        this.cursorController = new CursorController(this.children);
        this.sendVanishedCursorToIdent();
        this.redraw();
    }

    protected selector(): VorSelector {
        return this.children.get('ident');
    }

    render(): VNode {
        const c = this.children;
        const l = this.layout;
        return (
            <pre>
                {this.rowZero(<span>{this.arrowCell()}{c.get('ident').render()}{'   '}{c.get('rank').render()}{' '}{c.get('frequency').render()}{' '}</span>)}{'\n'}
                {c.get('name').render()}{'  \n'}
                {l.plain('latitude', ['   ', c.get('latitude').render(), '  '])}
                {l.nearestPart('blank', BLANK_ROW)}{'\n'}
                {l.plain('longitude', ['   ', c.get('longitude').render(), '  '])}
                {l.nearestPart('bearing', [c.get('bearing').render(), '  '])}
            </pre>
        );
    }

    protected override redraw(): void {
        this.layout.show();
        const facility = this.facility;
        const c = this.children;
        c.get('frequency').text = facility === null ? '---.--' : facility.freqMHz.toFixed(2).padStart(6, ' ');
        c.get('name').text = formatName(facility);
        showPosition(c.get('latitude'), c.get('longitude'), facility);
    }
}

type Vor2Children = {
    ident: VorSelector,
    rank: RankField,
    magvar: TextDisplay,
    bearing: BearingField,
};

/**
 * VOR 2 (3-53, 3-17 for the bearing line; the KLN 89 trainer, 2026-12-05). Cells of the whole screen:
 *
 * ```
 * | BAE            |   ident 8-10
 * |Mag Var  E  2<deg>  |   E or W in 16, the whole degrees right aligned to 19, the degree sign in 20
 * |                |
 * |>315<deg>To 25.0nm  |   the bearing line (BearingField)
 * ```
 *
 * The variation is the station's published one. Without a waypoint: `Mag Var  ----<deg>`. The cursor stops on the ident's
 * cells and then on the bearing field.
 */
export class Vor2Page extends VorPage {
    readonly pageNumber = 2;
    readonly children: UIElementChildren<Vor2Children>;
    readonly cursorController: CursorController;

    /**
     * @param props the services
     * @param approval the waypoint to show for its approval, outside the type's state (WaypointConfirmPage)
     * @param act makes the page an ACT page (ActPage)
     */
    constructor(props: PageProps, approval: VorFacility | null = null, act: ActContext | null = null) {
        super(props, approval, null, act);
        const bearingTo = props.memory.bearingTo;
        this.children = new UIElementChildren<Vor2Children>({
            ident: this.newSelector(),
            rank: this.newRankField(),
            magvar: new TextDisplay(''),
            bearing: new BearingField(props, {get: () => bearingTo.vor, set: to => bearingTo.vor = to}, () => this.facility),
        });
        this.cursorController = new CursorController(this.children);
        this.redraw();
    }

    protected selector(): VorSelector {
        return this.children.get('ident');
    }

    render(): VNode {
        const c = this.children;
        return (
            <pre>
                {this.rowZero(<span>{this.arrowCell()}{c.get('ident').render()}{'   '}{c.get('rank').render()}{' '.repeat(8)}</span>)}{'\nMag Var  '}{c.get('magvar').render()}{'  \n'}
                {' '.repeat(16)}{'\n'}
                {c.get('bearing').render()}{'  '}
            </pre>
        );
    }

    protected override redraw(): void {
        this.children.get('magvar').text = formatStationVariation(this.facility);
    }
}

/**
 * The published variation of a station: E or W, a blank and the whole degrees right aligned in three cells, the
 * degree sign; `----<deg>` without a station. The sim keeps the variation west positive
 */
function formatStationVariation(facility: VorFacility | null): string {
    if (facility === null) {
        return `----${DEGREE}`;
    }
    const east = Math.round(-facility.magneticVariation);
    return `${east < 0 ? 'W' : 'E'}${String(Math.abs(east)).padStart(3, ' ')}${DEGREE}`;
}
