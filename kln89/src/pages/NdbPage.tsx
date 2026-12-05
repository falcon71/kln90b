import {FSComponent, NdbFacility, VNode} from "@microsoft/msfs-sdk";
import {Scanlist} from "@klncore/data/navdata/Scanlist";
import {PageProps, UIElementChildren} from "./Page";
import {CursorController} from "./CursorController";
import {WaypointPage} from "./WaypointPage";
import {WaypointPageState} from "../data/VolatileMemory";
import {NdbSelector} from "../controls/selects/NdbSelector";
import {TextDisplay} from "../controls/displays/TextDisplay";
import {BearingField} from "../controls/BearingField";
import {formatName, showPosition} from "./WaypointRows";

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
}

type Ndb1Children = {
    ident: NdbSelector,
    frequency: TextDisplay,
    name: TextDisplay,
    latitude: TextDisplay,
    longitude: TextDisplay,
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
 */
export class Ndb1Page extends NdbPage {
    readonly pageNumber = 1;
    readonly children: UIElementChildren<Ndb1Children>;
    readonly cursorController: CursorController;

    /**
     * @param props the services
     * @param approval the waypoint to show for its approval, outside the type's state (WaypointConfirmPage)
     */
    constructor(props: PageProps, approval: NdbFacility | null = null) {
        super(props, approval);
        this.children = new UIElementChildren<Ndb1Children>({
            ident: this.newSelector(),
            frequency: new TextDisplay(''),
            name: new TextDisplay(''),
            latitude: new TextDisplay(''),
            longitude: new TextDisplay(''),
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
                {' '}{c.get('ident').render()}{'     '}{c.get('frequency').render()}{' \n'}
                {c.get('name').render()}{'  \n   '}
                {c.get('latitude').render()}{'  \n   '}
                {c.get('longitude').render()}{'  '}
            </pre>
        );
    }

    protected redraw(): void {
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
     */
    constructor(props: PageProps, approval: NdbFacility | null = null) {
        super(props, approval);
        const bearingTo = props.memory.bearingTo;
        this.children = new UIElementChildren<Ndb2Children>({
            ident: this.newSelector(),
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
                {' '}{c.get('ident').render()}{' '.repeat(12)}{'\n'}
                {' '.repeat(16)}{'\n'}
                {' '.repeat(16)}{'\n'}
                {c.get('bearing').render()}{'  '}
            </pre>
        );
    }
}
