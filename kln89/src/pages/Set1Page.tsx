import {FSComponent, NodeReference, VNode} from "@microsoft/msfs-sdk";
import {TickController} from "@klncore/TickController";
import {PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController} from "./CursorController";
import {Button} from "../controls/Button";
import {LatitudeEditor} from "../controls/editors/LatitudeEditor";
import {LongitudeEditor} from "../controls/editors/LongitudeEditor";

type Set1Children = {
    latitude: LatitudeEditor,
    longitude: LongitudeEditor,
    ok: Button,
};

/**
 * SET 1, the position the receiver starts from (3-19, 3-20; spec of session 3, section 8). The page area's cells
 * (columns from 1):
 *
 * ```
 * row 1  INIT POS:          the label 1-9, the cells 10-14 are the ident of a waypoint
 * row 2     N 51<deg>12.00'      the latitude 4-14
 * row 3     W115<deg>51.11'      the longitude 4-14
 * row 4            Ok?     `Ok?` 12-14, only while the cursor is on
 * ```
 *
 * - The ident field, whose entry fills in the position of a waypoint (3-19), comes with session 4: until then its cells
 *   are blank and no field stands there, as on the Initialization page.
 * - The latitude and the longitude are the editors of session 2. They show the receiver's coordinates until the pilot
 *   enters one, and then the entered value. An entry changes nothing in the receiver: ENT on `Ok?` gives the pair shown
 *   to GPS.initializePosition and turns the cursor off (3-20). Without a fix the search starts again from the pair; with
 *   a fix the next calculation tick puts the measured position back, as the KLN 90B does.
 * - The cursor turned on lands on the latitude. Turning it off any other way, with CRSR, forgets the entered values
 *   (a call: no source shows what the real unit does with them).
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
    private readonly okRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly noOkRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();

    constructor(props: PageProps) {
        super(props);
        this.children = new UIElementChildren<Set1Children>({
            latitude: new LatitudeEditor(() => this.shownLat(), value => this.enteredLat = value),
            longitude: new LongitudeEditor(() => this.shownLon(), value => this.enteredLon = value),
            ok: new Button('Ok?', () => {
                props.gps.initializePosition(this.shownLat(), this.shownLon());
                //The listener forgets the entered values, which the receiver holds now
                this.cursorController.setCursorActive(false);
            }),
        });
        this.cursorController = new CursorController(this.children, active => {
            if (!active) {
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
                {'INIT POS:       \n   '}{c.get('latitude').render()}{'  \n   '}{c.get('longitude').render()}{'  \n           '}
                <span ref={this.okRef} class="d-none">{c.get('ok').render()}</span>
                <span ref={this.noOkRef}>{'   '}</span>
                {'  '}
            </pre>
        );
    }

    tick(blink: boolean): void {
        super.tick(blink);
        if (!TickController.checkRef(this.okRef, this.noOkRef)) {
            return;
        }
        //Ok? shows while the cursor is on; its cells are blank otherwise
        const active = this.cursorController.cursorActive;
        this.okRef.instance.classList.toggle('d-none', !active);
        this.noOkRef.instance.classList.toggle('d-none', active);
    }
}
