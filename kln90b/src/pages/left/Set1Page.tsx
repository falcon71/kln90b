import {Facility, FSComponent, VNode} from '@microsoft/msfs-sdk';
import {SixLineHalfPage} from "../FiveSegmentPage";
import {PageProps, UIElementChildren} from "../Page";
import {CursorController} from "../CursorController";
import {LatitudeEditor} from "../../controls/editors/LatitudeEditor";
import {LongitudeEditor} from "../../controls/editors/LongitudeEditor";
import {WaypointEditor} from "../../controls/editors/WaypointEditor";
import {Button} from "../../controls/Button";
import {Degrees, Knots, Latitude, Longitude} from "@klncore/data/Units";
import {RadialEditor} from "../../controls/editors/RadialEditor";
import {BearingEditor} from "../../controls/editors/BearingEditor";
import {SpeedEditor} from "../../controls/editors/SpeedEditor";


type Set1PageTypes = {
    wpt: WaypointEditor,
    lat: LatitudeEditor,
    lon: LongitudeEditor,
    groundspeed: SpeedEditor,
    track: RadialEditor,
    confirm: Button,
}

export class Set1Page extends SixLineHalfPage {

    public readonly cursorController;
    readonly children: UIElementChildren<Set1PageTypes>;

    readonly name: string = "SET 1";

    private lat: Latitude;
    private lon: Latitude;
    private groundspeed: Knots;
    private track: Degrees;
    /**
     * #521: a value was entered and not yet confirmed. It holds the coordinates and shows CONFIRM? until CONFIRM?; a page
     * change discards it with the page (checked in the KLN 89 trainer, 2026-11-29)
     */
    private changed = false;

    constructor(props: PageProps) {
        super(props);

        const gps = this.props.sensors.in.gps;
        this.lat = gps.coords.lat;
        this.lon = gps.coords.lon;
        //#521: page values, not the GPS's (VolatileMemory.set1Page)
        this.groundspeed = this.props.memory.set1Page.groundspeed;
        this.track = this.props.memory.set1Page.headingMag;

        this.children = new UIElementChildren<Set1PageTypes>({
            wpt: new WaypointEditor({
                ...this.props,
                enterCallback: this.setWpt.bind(this),
                parent: this,
                clearBlanks: false, // Checked in the KLN 89 trainer, 2026-10-12: CLR keeps the ident (#244)
            }),
            lat: new LatitudeEditor(this.props.bus, this.lat, this.setLat.bind(this)),
            lon: new LongitudeEditor(this.props.bus, this.lon, this.setLon.bind(this)),
            groundspeed: new SpeedEditor(this.props.bus, this.groundspeed, this.setGroundspeed.bind(this)),
            track: new BearingEditor(this.props.bus, this.track, this.setTrack.bind(this)),
            //The video of a real unit (https://youtu.be/8esFTk7Noj8) shows CONFIRM? before the fix and, once there is a
            //fix, only after a changed value, as the KLN 89 trainer does (#521). The visibility is set in tick
            confirm: new Button("CONFIRM?", this.confirmPosition.bind(this)),
        });

        this.cursorController = new CursorController(this.children);
        this.children.get("confirm").setVisible(this.isConfirmShown());
    }

    public tick(blink: boolean): void {
        //#521: the coordinates follow the GPS position, also with the cursor on, until the pilot enters an editor or changes
        //a value (the KLN 89 trainer, 2026-11-29; the video of a real unit shows them change to the fix's position)
        const held = this.changed || this.cursorController.hasEnteredField() || this.children.get("wpt").isWaitingForConfirmation();
        if (!held) {
            const coords = this.props.sensors.in.gps.coords;
            this.lat = coords.lat;
            this.lon = coords.lon;
            this.children.get("lat").setValue(this.lat);
            this.children.get("lon").setValue(this.lon);
        }

        const confirm = this.children.get("confirm");
        const shown = this.isConfirmShown();
        if (shown !== confirm.isVisible) {
            const hadCursor = confirm.isFocused;
            confirm.setVisible(shown);
            if (hadCursor && !shown) {
                //A hidden field cannot keep the cursor
                confirm.setFocused(false);
                this.cursorController.focusField(this.children.get("wpt"));
            }
        }
        super.tick(blink);
    }

    /** The state only: CONFIRM? becomes a cursor field at once (setWpt moves the cursor there), its DOM follows in tick */
    private markChanged(): void {
        this.changed = true;
        this.children.get("confirm").setVisible(true);
    }

    private isConfirmShown(): boolean {
        return !this.props.sensors.in.gps.isValid() || this.changed;
    }

    public render(): VNode {
        return (<pre>
            INIT POSN<br/>
            WPT: {this.children.get("wpt").render()}<br/>
            {this.children.get("lat").render()}'<br/>
            {this.children.get("lon").render()}'<br/>
            {this.children.get("groundspeed").render()} KT {this.children.get("track").render()}°<br/>
            {this.children.get("confirm").render()}
        </pre>);
    }

    private setWpt(waypoint: Facility | null) {
        if (waypoint === null) {
            return; //SET 1 does not blank its ident (#244), but no waypoint must not move the position either
        }
        this.markChanged();
        this.lat = waypoint.lat;
        this.lon = waypoint.lon;
        this.children.get("lat").setValue(this.lat);
        this.children.get("lon").setValue(this.lon);
        //3-18 step 8 and the KLN 89 trainer (2026-10-07, 2026-10-12): the cursor goes straight to CONFIRM?. It is the
        //last field, so the move CursorController.enter makes after the approval leaves it there (#248)
        if (this.cursorController.cursorActive) {
            this.cursorController.focusField(this.children.get("confirm"));
        }
    }

    private setLat(lat: Latitude | null) {
        this.markChanged();
        this.lat = lat!;
    }

    private setLon(lon: Longitude | null) {
        this.markChanged();
        this.lon = lon!;
    }

    private setGroundspeed(groundspeed: Knots) {
        this.markChanged();
        this.groundspeed = groundspeed;
    }

    private setTrack(track: Degrees) {
        this.markChanged();
        this.track = track;
    }

    private confirmPosition(): void {
        const gps = this.props.sensors.in.gps;
        gps.coords.set(this.lat, this.lon);
        //#521: GS and heading stay on the page and never reach the GPS. The heading is kept as the magnetic number shown
        //and entered (3-19, #309)
        this.props.memory.set1Page.groundspeed = this.groundspeed;
        this.props.memory.set1Page.headingMag = this.track;
        if (!gps.failures.receiverErrors.hostBlocked) {
            gps.gpsSatComputer.syncLastKnownPosition(gps.coords); //#471: with 0400 the position reaches only the unit (IM C-4)
        }
        gps.reinitializeSearch(); //3-17..3-19: the position corrected during a search speeds it up (#357)
        this.changed = false;
        this.cursorController.setCursorActive(false);
    }

}