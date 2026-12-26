import {Facility, FSComponent, VNode} from '@microsoft/msfs-sdk';
import {SixLineHalfPage} from "../FiveSegmentPage";
import {PageProps, UIElementChildren} from "../Page";
import {CursorController} from "../CursorController";
import {SelectField} from "../../controls/selects/SelectField";
import {TimeStamp, TIMEZONES} from "@klncore/data/Time";
import {WaypointEditor} from "../../controls/editors/WaypointEditor";
import {DateEditor} from "../../controls/editors/DateEditor";
import {TimeDisplay} from "../../controls/displays/TimeDisplay";
import {calculateSunrise, calculateSunset} from "@klncore/data/Sun";


type Cal7PageTypes = {
    wpt: WaypointEditor,
    date: DateEditor,
    zone: SelectField,
    rise: TimeDisplay,
    set: TimeDisplay,
}

/**
 * 5-15
 */
export class Cal7Page extends SixLineHalfPage {

    public readonly cursorController;
    readonly children: UIElementChildren<Cal7PageTypes>;

    readonly name: string = "CAL 7";

    /** The waypoint the page shows: the pilot's entry, or the destination until there is one */
    private wpt: Facility | null;

    constructor(props: PageProps) {
        super(props);


        let zone = this.props.memory.calPage.cal7Timezone;
        if (zone === null) {
            zone = this.props.userSettings.getSetting("timezone").get();
            this.props.memory.calPage.cal7Timezone = zone;
        }

        let date = this.props.memory.calPage.cal7Date;
        if (date === null) {
            //5-15: the date defaults to today, in the zone the page shows
            const now = this.props.sensors.in.gps.timeZulu.atTimezone(TIMEZONES[zone]);
            date = TimeStamp.createDate(now.getYear(), now.getMonth(), now.getDate());
            this.props.memory.calPage.cal7Date = date;
        }


        //5-15 names only the first view after the power-on. The KLN 89 trainer (2026-11-26, CAL 8) showed the current
        //destination until the pilot entered a waypoint, then kept the entry over a destination change, and an empty
        //field once the entry was deleted (#487). A power-on forgets the entry
        this.wpt = this.props.memory.calPage.cal7WptEntered
            ? this.props.memory.calPage.cal7Wpt
            : this.props.memory.navPage.activeWaypoint.getDestination();
        const wpt = this.wpt;

        this.children = new UIElementChildren<Cal7PageTypes>({
            wpt: new WaypointEditor({
                ...this.props,
                enterCallback: this.saveWpt.bind(this),
                value: wpt,
                parent: this,
            }),
            date: new DateEditor(this.props.bus, date, this.saveDate.bind(this)),
            zone: new SelectField(TIMEZONES.map(t => t.code), zone, this.saveZone.bind(this)),
            //#543: without a time (no waypoint, or the sun does not rise or set there that day) the times show NEVER, as on
            //CAL 8 of the KLN 89 trainer (2026-11-26). Upper case, since the font has no small v
            rise: new TimeDisplay(null, "NEVER"),
            set: new TimeDisplay(null, "NEVER"),
        });

        this.cursorController = new CursorController(this.children);
    }


    public render(): VNode {
        return (<pre>
            SUNRISE/SET<br/>
            {this.children.get("wpt").render()}<br/>
            &nbsp&nbsp{this.children.get("date").render()}<br/>
            &nbsp&nbsp&nbsp&nbsp&nbsp&nbsp&nbsp&nbsp{this.children.get("zone").render()}<br/>
            RISE&nbsp&nbsp{this.children.get("rise").render()}<br/>
            SET&nbsp&nbsp&nbsp{this.children.get("set").render()}
        </pre>);
    }

    protected override redraw(): void {
        if (this.wpt === null) {
            this.children.get("rise").time = null;
            this.children.get("set").time = null;
        } else {
            const timeZone = TIMEZONES[this.props.memory.calPage.cal7Timezone!];
            //#166: the times are for the date shown, in the selected zone. #390: the date is a calendar date that stays
            //as entered, so a zone change does not move it
            const d = this.props.memory.calPage.cal7Date!;
            const date = TimeStamp.createDate(d.getYear(), d.getMonth(), d.getDate(), timeZone);
            const sunrise = calculateSunrise(date, this.wpt);
            const sunset = calculateSunset(date, this.wpt);
            this.children.get("rise").time = sunrise?.atTimezone(timeZone) ?? null;
            this.children.get("set").time = sunset?.atTimezone(timeZone) ?? null;
        }
    }

    private saveWpt(wpt: Facility | null): void {
        this.wpt = wpt;
        this.props.memory.calPage.cal7Wpt = wpt;
        this.props.memory.calPage.cal7WptEntered = true;
        this.requiresRedraw = true;
    }

    private saveDate(date: TimeStamp): void {
        this.props.memory.calPage.cal7Date = TimeStamp.createDate(date.getYear(), date.getMonth(), date.getDate());
        this.requiresRedraw = true;
    }

    private saveZone(tzTo: number): void {
        this.props.memory.calPage.cal7Timezone = tzTo;
        this.requiresRedraw = true;
    }
}