import {FSComponent, NdbFacility, VNode} from "@microsoft/msfs-sdk";
import {Scanlist} from "@klncore/data/navdata/Scanlist";
import {PageProps, UIElementChildren} from "./Page";
import {CursorController} from "./CursorController";
import {ActContext, WaypointPage} from "./WaypointPage";
import {RankField} from "../controls/RankField";
import {NearestType} from "../data/navdata/NearestLists";
import {WaypointPageState} from "../data/VolatileMemory";
import {NdbSelector} from "../controls/selects/NdbSelector";
import {TextDisplay} from "../controls/displays/TextDisplay";
import {BearingField} from "../controls/BearingField";
import {BLANK_ROW, formatName, showPosition} from "./WaypointRows";
import {NearestLayout} from "./NearestLayout";

/**
 * The base of NDB 1 and NDB 2 (3-54; spec of session 4, section 8): two classes, as VOR 1 and VOR 2. The two pages
 * share the type's state, its scan list and the last NDB.
 */
export abstract class NdbPage extends WaypointPage<NdbFacility> {
    readonly pageType = 'NDB';

    protected newSelector(): NdbSelector {
        return this.withLook(new NdbSelector(this.props, this.state(), (facility, ident) => this.selected(facility, ident)));
    }

    protected scanlist(): Scanlist {
        return this.props.scanlists.ndbScanlist;
    }

    protected typeState(): WaypointPageState {
        return this.props.memory.ndbPage;
    }

    protected lastSetting(): 'lastNdb' {
        return 'lastNdb';
    }

    public nearestType(): NearestType {
        return 'NDB';
    }

    /** The frequency right aligned to cell 22 of the ACT row (KLN 89 4-11), as NDB 1 shows it, on ACT 1 and ACT 2 alike */
    protected actValue(facility: NdbFacility): string {
        return formatNdbFrequency(facility).padStart(7, ' ');
    }
}

type Ndb1Children = {
    ident: NdbSelector,
    rank: RankField,
    frequency: TextDisplay,
    name: TextDisplay,
    latitude: TextDisplay,
    longitude: TextDisplay,
    bearing: BearingField,
};

/**
 * NDB 1 (3-54; the KLN 89 trainer, 2026-12-05). Cells of the whole screen:
 *
 * ```
 * | AIG        347 |   ident 8-10, the frequency in kHz right aligned to cell 21
 * |ANTIGO          |   the name from 7, 14 cells
 * |   N 45<deg>09.00'  |   10-20
 * |   W 89<deg>06.60'  |   10-20
 * ```
 *
 * Without a waypoint the frequency reads `----.-` in cells 16-21, the name and the position are dashed as on VOR 1.
 * The cursor stops on the ident's cells only (the name search is not built, as on VOR 1).
 *
 * **Nearest** (3-51; the KLN 89 trainer, 2026-12-06; spec of session 7a, section 8.4), while the NDB shows with its rank
 * in cell 14: row 2 blank and the bearing line (BearingField, CLR toggles To and Fr) on row 3, in place of the
 * position. The cursor stops on the ident's cells and then on the bearing field (section 8.5).
 */
export class Ndb1Page extends NdbPage {
    readonly pageNumber = 1;
    readonly children: UIElementChildren<Ndb1Children>;
    readonly cursorController: CursorController;
    private readonly layout = new NearestLayout(() => this.isNearestShown());

    /**
     * @param props the services
     * @param approval the waypoint to show for its approval, outside the type's state (WaypointConfirmPage)
     * @param act makes the page an ACT page (ActPage)
     */
    constructor(props: PageProps, approval: NdbFacility | null = null, act: ActContext | null = null) {
        super(props, approval, null, act);
        const bearingTo = props.memory.bearingTo;
        this.children = new UIElementChildren<Ndb1Children>({
            ident: this.newSelector(),
            rank: this.newRankField(),
            frequency: new TextDisplay(''),
            name: new TextDisplay(''),
            latitude: new TextDisplay(''),
            longitude: new TextDisplay(''),
            bearing: new BearingField(props, {get: () => bearingTo.ndb, set: to => bearingTo.ndb = to}, () => this.facility,
                () => this.isNearestShown()),
        });
        this.cursorController = new CursorController(this.children);
        this.sendVanishedCursorToIdent();
        this.redraw();
    }

    protected selector(): NdbSelector {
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
        c.get('frequency').text = formatNdbFrequency(facility);
        c.get('name').text = formatName(facility);
        showPosition(c.get('latitude'), c.get('longitude'), facility);
    }
}

/**
 * The frequency in kHz, six cells right aligned: whole kHz without decimals (`   347`), a half kHz with one (` 347.5`);
 * `----.-` without a waypoint or without a frequency. The sim keeps an NDB's frequency in kHz in `freqMHz`, and -1 for none
 */
function formatNdbFrequency(facility: NdbFacility | null): string {
    if (facility === null || !(facility.freqMHz >= 0)) {
        return '----.-';
    }
    const kHz = Math.round(facility.freqMHz * 10) / 10;
    return (Number.isInteger(kHz) ? String(kHz) : kHz.toFixed(1)).padStart(6, ' ');
}

type Ndb2Children = {
    ident: NdbSelector,
    rank: RankField,
    bearing: BearingField,
};

/**
 * NDB 2 (3-54, 3-17 for the bearing line; the KLN 89 trainer, 2026-12-05): the ident on row 1, rows 2 and 3 blank, the
 * bearing line on row 4. The cursor stops on the ident's cells and then on the bearing field.
 */
export class Ndb2Page extends NdbPage {
    readonly pageNumber = 2;
    readonly children: UIElementChildren<Ndb2Children>;
    readonly cursorController: CursorController;

    /**
     * @param props the services
     * @param approval the waypoint to show for its approval, outside the type's state (WaypointConfirmPage)
     * @param act makes the page an ACT page (ActPage)
     */
    constructor(props: PageProps, approval: NdbFacility | null = null, act: ActContext | null = null) {
        super(props, approval, null, act);
        const bearingTo = props.memory.bearingTo;
        this.children = new UIElementChildren<Ndb2Children>({
            ident: this.newSelector(),
            rank: this.newRankField(),
            bearing: new BearingField(props, {get: () => bearingTo.ndb, set: to => bearingTo.ndb = to}, () => this.facility),
        });
        this.cursorController = new CursorController(this.children);
        this.redraw();
    }

    protected selector(): NdbSelector {
        return this.children.get('ident');
    }

    render(): VNode {
        const c = this.children;
        return (
            <pre>
                {this.rowZero(<span>{this.arrowCell()}{c.get('ident').render()}{'   '}{c.get('rank').render()}{' '.repeat(8)}</span>)}{'\n'}
                {' '.repeat(16)}{'\n'}
                {' '.repeat(16)}{'\n'}
                {c.get('bearing').render()}{'  '}
            </pre>
        );
    }
}
