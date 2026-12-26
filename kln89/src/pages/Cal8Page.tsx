import {Facility, FSComponent, VNode} from "@microsoft/msfs-sdk";
import {TimeStamp} from "@klncore/data/Time";
import {calculateSunrise, calculateSunset} from "@klncore/data/Sun";
import {padInt} from "@klncore/data/NumberFormat";
import {PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController} from "./CursorController";
import {WaypointEditor} from "../controls/editors/WaypointEditor";
import {CalendarDate, DateEditor, INVALID_ENTRY_MESSAGE} from "../controls/editors/DateEditor";
import {ZoneSelect, ZoneSetting} from "../controls/selects/ZoneSelect";
import {TextDisplay} from "../controls/displays/TextDisplay";
import {showScratchpad} from "../controls/StatusColumn";
import {Zone} from "../data/Timezones";
import {CalMemory} from "../data/VolatileMemory";
import {EMPTY_IDENT, MINUTE_MS, zoneMinuteOfDay} from "../data/CalFormat";
import {heldUserWaypoint} from "../data/Trip";

/**
 * A time the page has none of, five cells (the KLN 89 trainer, 2026-11-26: both rows showed `Never` once the waypoint was
 * deleted, #543). Right-aligned with the times, cells 16 to 20 (a call: the record has no cell map of it)
 */
const NEVER = 'Never';

type Cal8Children = {
    wpt: WaypointEditor,
    date: DateEditor,
    zone: ZoneSelect,
    rise: TextDisplay,
    set: TextDisplay,
};

/**
 * CAL 8's zone of its own over `memory.cal.cal8Zone`, an index of the unit's list; LCL with the pilot's offset of SET 2
 * (the KLN 89 trainer, 2026-12-09: the same list as CAL 3, and SET 2 and CAL 3 stayed in their zone)
 */
class Cal8Zone implements ZoneSetting {
    constructor(private readonly props: PageProps) {
    }

    /** The index; the system zone while none is set, as at the first view after a power-on (4-29) */
    public index(): number {
        return this.props.memory.cal.cal8Zone ?? this.props.timezones.index();
    }

    public setIndex(index: number): void {
        this.props.memory.cal.cal8Zone = index;
    }

    public current(): Zone {
        return this.props.timezones.zoneAt(this.index());
    }
}

/** The hhmm of a time in a zone, the minutes truncated as the other clocks of the unit, or `Never` without a time */
function zoneTimeText(time: TimeStamp | null, offsetMinutes: number): string {
    if (time === null) {
        return NEVER;
    }
    const minutes = zoneMinuteOfDay(Math.floor(time.getTimestamp() / MINUTE_MS), offsetMinutes);
    return ' ' + padInt(Math.floor(minutes / 60), 2) + padInt(minutes % 60, 2);
}

/**
 * CAL 8, sunrise and sunset (4-29, 4-30, figures 4-93 to 4-96; the KLN 89 trainer, 2026-12-09, report-session-15-cal.md,
 * section 9, and 2026-10-17 and 2026-11-26; design of session 15, sections 3a and 12). The page area's cells:
 *
 * ```
 *         0000000000111111
 *         0123456789012345
 * row 0  |GRB             |   the waypoint 0-4
 * row 1  |21 JUN 00  GDT  |   the date 0-8, the zone 11-13
 * row 2  |SUNRISE   0807  |   `SUNRISE` 0-6, hhmm 10-13, or `Never` 9-13
 * row 3  |SUNSET    2341  |   `SUNSET` 0-5, hhmm 10-13, or `Never` 9-13
 * ```
 *
 * The rules of the KLN 90B's CAL 7 (5-15), which came from the KLN 89 trainer:
 *
 * - **The waypoint** is the one the pilot entered, else the destination (`getDestination()`: the last waypoint of FPL 0,
 *   or a Direct To off the plan), followed live while none is entered (the trainer, 2026-11-26; 4-29 names only the
 *   first view after the power-on). An entered waypoint stays over a change of the destination; an entered user
 *   waypoint deleted on OTH 4 leaves the field `_____` and both times `Never`, also over a new destination (#487, #543),
 *   and one moved on USR 1 is followed: each display tick asks the repository for it, as `Trip` does for CAL 1. The
 *   field is the KLN 89's `WaypointEditor` with the fill-in, the approval, the Duplicate Waypoint page and the creation
 *   of a user waypoint (4-30); the approval's ENT moves the cursor to the date (the trainer, 2026-12-09).
 * - **The date** is the KLN 89's `DateEditor`: it applies at ENT, and ENT moves the cursor to the zone (the trainer,
 *   2026-12-09); a date that does not exist keeps the old one with SET 2's `Invald` / `Ent` (a call: not tried on
 *   CAL 8). It is a calendar date that a zone change does not move (#390). The trainer turned the year 26 into 00, its
 *   year 2000 defect; the unit does not.
 * - **The zone** is CAL 8's own (the trainer, 2026-12-09: SET 2 and CAL 3 stayed in theirs), a `ZoneSelect` over the
 *   unit's list, wrapping, at once. The times are for the date in that zone and shift by its offset (#166; the
 *   trainer, 2026-10-17).
 * - **The times** are the core's sunrise and sunset at the standard zenith, computed in each display tick, the minutes
 *   truncated (the KLN 90B's; the trainer's GRB of 2026-12-09 fits it, its KIMT of 2026-10-17 the rounding, both within
 *   the algorithm's minute). `Never` where the sun does not rise or set that day, and without a waypoint (#543).
 * - **All three are volatile** (`memory.cal`): the first view after a power-on sets the system zone and today in it
 *   (4-29), and a power-on brings back the destination (the trainer, 2026-11-26 and 2026-12-09).
 *
 * The cursor walks `Leg`, the waypoint, the date and the zone; CRSR lands on the waypoint.
 */
export class Cal8Page extends FourLinePage {
    readonly pageType = 'CAL';
    readonly pageNumber = 8;
    readonly children: UIElementChildren<Cal8Children>;
    readonly cursorController: CursorController;
    private readonly zone: Cal8Zone;

    constructor(props: PageProps) {
        super(props);
        const cal = props.memory.cal;
        this.zone = new Cal8Zone(props);
        //4-29: the first view after the power-on takes the system zone and today in it
        if (cal.cal8Zone === null) {
            cal.cal8Zone = this.zone.index();
        }
        if (cal.cal8Date === null) {
            cal.cal8Date = this.today();
        }
        const date = new DateEditor(() => this.shownDate(), entered => {
            this.props.memory.cal.cal8Date = entered;
        });
        date.onInvalid = () => showScratchpad(props.bus, INVALID_ENTRY_MESSAGE);
        //The order of the fields is the cursor's
        this.children = new UIElementChildren<Cal8Children>({
            wpt: new WaypointEditor(props, {
                value: () => this.waypoint(),
                empty: EMPTY_IDENT,
                entered: (facility: Facility) => {
                    const memory = this.props.memory.cal;
                    memory.cal8Wpt = facility;
                    memory.cal8Entered = true;
                    //The approval's ENT moves the cursor to the date (the trainer, 2026-12-09)
                    this.cursorController.outerRight();
                },
                approval: true,
                unknown: 'creation',
                duplicates: (ident, facilities) => this.props.pageManager.getMainPage()!.selectDuplicateWaypoint(ident, facilities),
            }),
            date,
            zone: new ZoneSelect(this.zone),
            rise: new TextDisplay(NEVER),
            set: new TextDisplay(NEVER),
        });
        this.cursorController = new CursorController(this.children);
    }

    render(): VNode {
        const c = this.children;
        return (
            <pre>
                {c.get('wpt').render()}{' '.repeat(11)}{'\n'}
                {c.get('date').render()}{'  '}{c.get('zone').render()}{'  \n'}
                {'SUNRISE  '}{c.get('rise').render()}{'  \n'}
                {'SUNSET   '}{c.get('set').render()}{'  '}
            </pre>
        );
    }

    override tick(blink: boolean): void {
        this.followUserWaypoint();
        const c = this.children;
        const wpt = this.waypoint();
        if (wpt === null) {
            c.get('rise').text = NEVER;
            c.get('set').text = NEVER;
        } else {
            //The date as entered, whatever the zone (#390); the core takes its calendar date in the stamp's zone
            const date = this.shownDate();
            const offset = this.zone.current().offsetMinutes();
            c.get('rise').text = zoneTimeText(calculateSunrise(date, wpt), offset);
            c.get('set').text = zoneTimeText(calculateSunset(date, wpt), offset);
        }
        super.tick(blink);
    }

    /** The waypoint shown: the entered one, else the destination; null for none */
    private waypoint(): Facility | null {
        const cal = this.props.memory.cal;
        return cal.cal8Entered ? cal.cal8Wpt : this.props.memory.nav.activeWaypoint.getDestination();
    }

    /**
     * An entered user waypoint that the repository no longer holds empties the field; one it holds as another object
     * (moved on USR 1) replaces it, as the trip follows its ends (heldUserWaypoint)
     */
    private followUserWaypoint(): void {
        const cal: CalMemory = this.props.memory.cal;
        const wpt = cal.cal8Wpt;
        if (!cal.cal8Entered || wpt === null) {
            return;
        }
        const held = heldUserWaypoint(wpt, this.props.facilityRepository);
        if (held !== wpt) {
            cal.cal8Wpt = held;
        }
    }

    /** The date of the page as a stamp of that calendar date in UTC */
    private shownDate(): TimeStamp {
        const date = this.props.memory.cal.cal8Date ?? this.today();
        return TimeStamp.createDate(date.year, date.month, date.day);
    }

    /** Today in the zone the page shows */
    private today(): CalendarDate {
        const zoned = TimeStamp.create(this.props.clock.now().getTimestamp() + this.zone.current().offsetMinutes() * MINUTE_MS);
        return {year: zoned.getYear(), month: zoned.getMonth(), day: zoned.getDate()};
    }

    /** Leaving the page or a power-off: an answer still to come for the waypoint changes nothing */
    public override destroy(): void {
        this.children.get('wpt').cancel();
        super.destroy();
    }
}
