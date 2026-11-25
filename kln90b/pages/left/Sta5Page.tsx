import {
    DebounceTimer,
    Facility,
    FSComponent,
    UserSetting,
    VNode,
} from '@microsoft/msfs-sdk';
import {SixLineHalfPage} from "../FiveSegmentPage";
import {PageProps, UIElementChildren} from "../Page";
import {CursorController} from "../CursorController";
import {WaypointEditor} from "../../controls/editors/WaypointEditor";
import {TimeEditor} from "../../controls/editors/TimeEditor";
import {SelectField} from "../../controls/selects/SelectField";
import {TextDisplay} from "../../controls/displays/TextDisplay";
import {TimeStamp, TIMEZONES, UTC} from "../../data/Time";
import {HOURS_TO_SECONDS} from "../../services/KLNNavmath";
import {predictRaim} from "../../GpsSolution";
import {halForMode} from "../../services/ModeController";
import {NavMode} from "../../data/VolatileMemory";


type Sta5PageTypes = {
    dest: WaypointEditor,
    eta: TimeEditor,
    timezone: SelectField;
    result: TextDisplay,
}

const RAIM_CALCULATION_TIME = 10 * 1000; //No idea, the manual mentions a few seconds

/**
 * 6-20
 */
export class Sta5Page extends SixLineHalfPage {

    public readonly cursorController;
    readonly children: UIElementChildren<Sta5PageTypes>;

    readonly name: string = "STA 5";

    private wpt: Facility | null = this.props.memory.navPage.activeWaypoint.getDestination();
    private etaZulu: TimeStamp | null = null;
    private timezoneSetting: UserSetting<number>;

    private refDebounce = new DebounceTimer();

    constructor(props: PageProps) {
        super(props);

        this.timezoneSetting = this.props.userSettings.getSetting("timezone");

        const futureLegs = this.props.memory.navPage.activeWaypoint.getFutureLegs();
        this.wpt = futureLegs.length > 0 ? futureLegs[futureLegs.length - 1].wpt : null;

        if (this.props.memory.navPage.eteToDest !== null) {
            this.etaZulu = this.props.sensors.in.gps.timeZulu.addSeconds(this.props.memory.navPage.eteToDest);
        }

        this.children = new UIElementChildren<Sta5PageTypes>({
            dest: new WaypointEditor({
                ...this.props,
                value: this.wpt,
                enterCallback: this.setWpt.bind(this),
                parent: this,
            }),
            eta: new TimeEditor(this.props.bus, this.etaZulu?.atTimezone(TIMEZONES[this.timezoneSetting.get()]) ?? null, this.saveTime.bind(this)),
            timezone: new SelectField(TIMEZONES.map(t => t.code), this.timezoneSetting.get(), this.saveTimezone.bind(this)),
            result: new TextDisplay("  ççççççç"),
        });

        this.cursorController = new CursorController(this.children);
        this.calculateRaim();
    }

    public render(): VNode {
        return (<pre>
            RAIM STATUS<br/>
            DEST: {this.children.get("dest").render()}<br/>
            ETA:&nbsp&nbsp{this.children.get("eta").render()}<br/>
            &nbsp&nbsp&nbsp&nbsp&nbsp&nbsp&nbsp&nbsp{this.children.get("timezone").render()}<br/>
            {this.children.get("result").render()}<br/>
            -15&nbsp&nbsp0&nbsp&nbsp•15
        </pre>);
    }

    private setWpt(waypoint: Facility | null) {
        this.wpt = waypoint;
        this.calculateRaim();
    }

    private saveTimezone(tzIndex: number): void {
        this.props.userSettings.getSetting("timezone").set(tzIndex);
        this.children.get("eta").setValue(this.etaZulu?.atTimezone(TIMEZONES[this.timezoneSetting.get()]) ?? null);
    }

    /**
     * 6-20: the pilot enters the ETA in the time zone shown under it (#472). The editor hands over the hours and minutes
     * of the field, in a stamp whose zone is the shown one only when the field had a value, so the zone is taken from
     * the setting and the entry converted to UTC here
     */
    private saveTime(time: TimeStamp): void {
        this.etaZulu = TimeStamp.createTime(time.getHours(), time.getMinutes(), TIMEZONES[this.timezoneSetting.get()]).atTimezone(UTC);
        this.calculateRaim();
    }

    private calculateRaim() {
        this.refDebounce.clear();
        if (this.wpt === null || this.etaZulu === null) {
            this.children.get("result").text = "  ççççççç";
            return;
        }

        let actualTimeStamp = this.props.sensors.in.gps.timeZulu.withTime(this.etaZulu.getHours(), this.etaZulu.getMinutes()).getTimestamp();
        if (actualTimeStamp < this.props.sensors.in.gps.timeZulu.getTimestamp()) {
            actualTimeStamp += 24 * HOURS_TO_SECONDS * 1000;
        }


        this.children.get("result").text = " COMPUTING";

        const wpt = this.wpt;
        const prediction = this.props.sensors.in.gps.raimPrediction;

        this.refDebounce.schedule(async () => { //we need to simulate the calculation time anyway
            await prediction.awaitInit();
            let result = "";
            //#453, 6-20: RAIM for the approach limit, with the altitude input when the unit has one (design 5.2, 5.5).
            //#471: the altitude input reaches the receiver over the host's link, which rcvrInit (IM C-4, 0400) blocks for the
            //power-on, so the receiver has no altitude aiding (5-29), and the prediction must not assume it either
            const altitudeAided = this.props.sensors.in.airdata.pressureAltitude !== null
                && !this.props.sensors.in.gps.failures.receiverErrors.hostBlocked;
            for (let timeOffset = -15; timeOffset <= 15; timeOffset += 5) {
                //6-19, 6-20: the satellite geometry at the destination at the ETA and around it (#214)
                const isRaimAvailable = predictRaim(prediction, wpt.lat, wpt.lon, actualTimeStamp + timeOffset * 60 * 1000, altitudeAided, halForMode(NavMode.APR_LEG));

                result += isRaimAvailable ? "è" : "é";
            }

            this.children.get("result").text = "  " + result;
        }, RAIM_CALCULATION_TIME);
    }

}