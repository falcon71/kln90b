import {
    DebounceTimer,
    Facility,
    FSComponent,
    ICAO,
    UnitType,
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
import {TimeStamp, TIMEZONES, UTC} from "@klncore/data/Time";
import {HOURS_TO_SECONDS} from "@klncore/services/KLNNavmath";
import {halForMode} from "@klncore/services/ModeController";
import {NavMode} from "../../data/VolatileMemory";
import {sameWaypoint} from "@klncore/data/navdata/WaypointIdentity";


type Sta5PageTypes = {
    dest: WaypointEditor,
    eta: TimeEditor,
    timezone: SelectField;
    result: TextDisplay,
}

const RAIM_CALCULATION_TIME = 10 * 1000; //No idea, the manual mentions a few seconds
/** #473: the default ETA jumps to the current one once it is off by more than this. KLN 89 trainer, 2026-11-25 */
const ETA_REFRESH_THRESHOLD = 2 * 60 * 1000;

/**
 * 6-20
 */
export class Sta5Page extends SixLineHalfPage {

    public readonly cursorController;
    readonly children: UIElementChildren<Sta5PageTypes>;

    readonly name: string = "STA 5";

    private wpt: Facility | null = this.props.memory.navPage.activeWaypoint.getDestination();
    private etaZulu: TimeStamp | null = null;
    /** The pilot entered the DEST or the ETA, so the ETA is no longer kept up to date (#473). A new page starts without */
    private pilotEntered = false;
    private timezoneSetting: UserSetting<number>;

    private refDebounce = new DebounceTimer();
    /** The calculation time of the running prediction is up (#589) */
    private timeUp = false;
    private showingResult = false;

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

    override tick(blink: boolean): void {
        this.refreshDefaultEta();
        this.showBars();
        super.tick(blink);
    }

    /** The bars appear once the calculation time is up and the series is done (#589). The results are read each time */
    private showBars(): void {
        if (this.showingResult || !this.timeUp || !this.props.raimSeries.isDone()) {
            return;
        }
        this.showingResult = true;
        this.children.get("result").text = "  " + this.props.raimSeries.results().map(available => available ? "è" : "é").join("");
    }

    /**
     * 6-20: the unit keeps the default ETA up to date. The KLN 89 trainer's OTH 3 (2026-11-25, #473) refreshed it while the
     * page was shown, but only in jumps: it kept its ETA while the current one drifted about 2 minutes and jumped to it
     * after that, while NAV 3 moved on in steps of one minute. It refreshed only while the DEST and the ETA were still the
     * defaults, and every refresh starts a new prediction, since the bars are for the ETA shown (6-20).
     * Not observed: a blank ETA fills in like any other refresh. A missing ETA (no groundspeed) keeps the one shown, and
     * a change of the default destination while the page is shown stops the refresh, since the ETA would then belong to
     * another waypoint than the DEST shown
     */
    private refreshDefaultEta(): void {
        if (this.pilotEntered) {
            return;
        }
        const destination = this.props.memory.navPage.activeWaypoint.getDestination();
        if (this.wpt === null || destination === null || !sameWaypoint(this.wpt.icaoStruct, destination.icaoStruct)) {
            return;
        }
        const eteToDest = this.props.memory.navPage.eteToDest;
        if (eteToDest === null) {
            return;
        }
        const eta = this.props.sensors.in.gps.timeZulu.addSeconds(eteToDest);
        if (this.etaZulu !== null && Math.abs(eta.getTimestamp() - this.etaZulu.getTimestamp()) <= ETA_REFRESH_THRESHOLD) {
            return;
        }
        this.setEta(eta);
        this.calculateRaim();
    }

    /**
     * 6-20: the pilot may enter any waypoint. The KLN 89 trainer (2026-11-25, #473) then showed the ETA direct from the
     * present position to it and moved the cursor on to the ETA; that ETA was not refreshed while the page was shown
     */
    private setWpt(waypoint: Facility | null) {
        this.wpt = waypoint;
        this.pilotEntered = true;
        if (waypoint !== null) {
            this.setEta(this.directEta(waypoint));
        }
        this.calculateRaim();
    }

    /**
     * The ETA direct from the present position, or null without a groundspeed. The ETE uses the minimum groundspeed of the
     * ETEs that NavCalculator computes
     */
    private directEta(waypoint: Facility): TimeStamp | null {
        const groundspeed = this.props.sensors.in.gps.groundspeed;
        if (groundspeed <= 2) {
            return null;
        }
        const distance = UnitType.GA_RADIAN.convertTo(this.props.sensors.in.gps.coords.distance(waypoint), UnitType.NMILE);
        return this.props.sensors.in.gps.timeZulu.addSeconds(distance / groundspeed * HOURS_TO_SECONDS);
    }

    private setEta(eta: TimeStamp | null): void {
        this.etaZulu = eta;
        this.children.get("eta").setValue(this.etaZulu?.atTimezone(TIMEZONES[this.timezoneSetting.get()]) ?? null);
    }

    private saveTimezone(tzIndex: number): void {
        this.props.userSettings.getSetting("timezone").set(tzIndex);
        this.setEta(this.etaZulu);
    }

    /**
     * 6-20: the pilot enters the ETA in the time zone shown under it (#472). The editor hands over the hours and minutes
     * of the field, in a stamp whose zone is the shown one only when the field had a value, so the zone is taken from
     * the setting and the entry converted to UTC here
     */
    private saveTime(time: TimeStamp): void {
        this.etaZulu = TimeStamp.createTime(time.getHours(), time.getMinutes(), TIMEZONES[this.timezoneSetting.get()]).atTimezone(UTC);
        this.pilotEntered = true;
        this.calculateRaim();
    }

    private calculateRaim() {
        this.refDebounce.clear();
        if (this.wpt === null || this.etaZulu === null) {
            this.children.get("result").text = "  ççççççç";
            this.props.raimSeries.cancel();
            this.timeUp = false;
            return;
        }

        let actualTimeStamp = this.props.sensors.in.gps.timeZulu.withTime(this.etaZulu.getHours(), this.etaZulu.getMinutes()).getTimestamp();
        if (actualTimeStamp < this.props.sensors.in.gps.timeZulu.getTimestamp()) {
            actualTimeStamp += 24 * HOURS_TO_SECONDS * 1000;
        }


        this.children.get("result").text = " COMPUTING";

        const wpt = this.wpt;

        //#453, 6-20: RAIM for the approach limit, with the altitude input when the unit has one (design 5.2, 5.5).
        //#471: the altitude input reaches the receiver over the host's link, which rcvrInit (IM C-4, 0400) blocks for the
        //power-on, so the receiver has no altitude aiding (5-29), and the prediction must not assume it either
        const altitudeAided = this.props.sensors.in.airdata.pressureAltitude !== null
            && !this.props.sensors.in.gps.failures.receiverErrors.hostBlocked;
        //#589: the seven predictions run one per calculation tick; the page still shows COMPUTING for its calculation time
        //6-19, 6-20: the satellite geometry at the destination at the ETA and around it (#214)
        this.props.raimSeries.start(wpt.lat, wpt.lon, actualTimeStamp, altitudeAided, halForMode(NavMode.APR_LEG));
        this.showingResult = false;
        this.timeUp = false;

        this.refDebounce.schedule(() => { //we need to simulate the calculation time anyway
            this.timeUp = true;
        }, RAIM_CALCULATION_TIME);
    }

}