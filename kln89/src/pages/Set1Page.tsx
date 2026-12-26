import {Facility, FSComponent, NodeReference, VNode} from "@microsoft/msfs-sdk";
import {TickController} from "@klncore/TickController";
import {PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController} from "./CursorController";
import {Button} from "../controls/Button";
import {LatitudeEditor} from "../controls/editors/LatitudeEditor";
import {LongitudeEditor} from "../controls/editors/LongitudeEditor";
import {WaypointEditor} from "../controls/editors/WaypointEditor";

type Set1Children = {
    ident: WaypointEditor,
    latitude: LatitudeEditor,
    longitude: LongitudeEditor,
    ok: Button,
};

/**
 * SET 1, the position the receiver starts from (3-19, 3-20; spec of session 3, section 8). The page area's cells
 * (columns from 1):
 *
 * ```
 * row 1  INIT POS:BAE        the label 1-9, the ident of a waypoint 10-14 (cells 16 to 20 of the screen)
 * row 2     N 51<deg>12.00'      the latitude 4-14
 * row 3     W115<deg>51.11'      the longitude 4-14
 * row 4            Ok?     `Ok?` 12-14, only while the cursor is on
 * ```
 *
 * - The ident field (WaypointEditor) is the first cursor stop. An ident is looked up at ENT and shown for its approval
 *   (WaypointConfirmPage); the approved waypoint's position fills the latitude and the longitude, its ident stays shown
 *   and the cursor goes to `Ok?` (3-19; the KLN 89 trainer, 2026-12-05). An ident without a waypoint opens the
 *   creation of a user waypoint (UserWaypointCreationPage), which ends in the approval. Of several waypoints with
 *   the ident the pilot chooses one on the Duplicate Waypoint page (DuplicateWaypointPage), which comes before the
 *   approval; CLR there returns to SET 1 with the old ident (the trainer).
 * - The latitude and the longitude are the editors of session 2. They show the receiver's coordinates until the pilot
 *   enters one, and then the entered value. An entry changes nothing in the receiver: ENT on `Ok?` gives the pair shown
 *   to GPS.initializePosition and turns the cursor off (3-20). Without a fix the search starts again from the pair; with
 *   a fix the next calculation tick puts the measured position back, as the KLN 90B does.
 * - The cursor turned on lands on the ident. Turning it off any other way, with CRSR, forgets the entered values and
 *   the ident (a call: no source shows what the real unit does with them). After `Ok?` the ident is blank again (the
 *   trainer).
 * - No ground speed and heading row: those are take-home fields, which the KLN 89B does not have (4-48).
 */
export class Set1Page extends FourLinePage {
    readonly pageType = 'SET';
    readonly pageNumber = 1;
    readonly children: UIElementChildren<Set1Children>;
    readonly cursorController: CursorController;
    /** The latitude and the longitude the pilot entered and has not yet given to the receiver; null until entered */
    private enteredLat: number | null = null;
    private enteredLon: number | null = null;
    /** The approved waypoint whose ident the field shows; null until one is approved */
    private waypoint: Facility | null = null;
    private readonly okRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly noOkRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();

    constructor(props: PageProps) {
        super(props);
        this.children = new UIElementChildren<Set1Children>({
            ident: new WaypointEditor(props, {
                value: () => this.waypoint,
                entered: facility => {
                    this.waypoint = facility;
                    this.enteredLat = facility.lat;
                    this.enteredLon = facility.lon;
                    this.cursorController.focusField(this.children.get('ok'));
                },
                approval: true,
                unknown: 'creation',
                duplicates: (ident, facilities) => props.pageManager.getMainPage()!.selectDuplicateWaypoint(ident, facilities),
            }),
            latitude: new LatitudeEditor(() => this.shownLat(), value => {
                this.enteredLat = value;
            }),
            longitude: new LongitudeEditor(() => this.shownLon(), value => {
                this.enteredLon = value;
            }),
            ok: new Button('Ok?', () => {
                props.gps.initializePosition(this.shownLat(), this.shownLon());
                //The listener forgets the entered values, which the receiver holds now
                this.cursorController.setCursorActive(false);
            }),
        });
        this.cursorController = new CursorController(this.children, active => {
            if (!active) {
                this.waypoint = null;
                this.enteredLat = null;
                this.enteredLon = null;
            }
        });
    }

    private shownLat(): number {
        return this.enteredLat ?? this.props.gps.coords.lat;
    }

    private shownLon(): number {
        return this.enteredLon ?? this.props.gps.coords.lon;
    }

    render(): VNode {
        const c = this.children;
        return (
            <pre>
                {'INIT POS:'}{c.get('ident').render()}{'  \n   '}{c.get('latitude').render()}{'  \n   '}{c.get('longitude').render()}{'  \n           '}
                <span ref={this.okRef} class="d-none">{c.get('ok').render()}</span>
                <span ref={this.noOkRef}>{'   '}</span>
                {'  '}
            </pre>
        );
    }

    override tick(blink: boolean): void {
        super.tick(blink);
        if (!TickController.checkRef(this.okRef, this.noOkRef)) {
            return;
        }
        //Ok? shows while the cursor is on; its cells are blank otherwise
        const active = this.cursorController.cursorActive;
        this.okRef.instance.classList.toggle('d-none', !active);
        this.noOkRef.instance.classList.toggle('d-none', active);
    }

    /** Leaving the page or a power-off: an answer still to come for the ident changes nothing */
    public override destroy(): void {
        this.children.get('ident').cancel();
        super.destroy();
    }
}
