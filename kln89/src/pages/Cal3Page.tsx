import {FSComponent, VNode} from "@microsoft/msfs-sdk";
import {PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController} from "./CursorController";
import {ZoneSelect} from "../controls/selects/ZoneSelect";
import {StepField} from "../controls/selects/StepField";
import {ClrField} from "../controls/selects/ClrField";
import {TextDisplay} from "../controls/displays/TextDisplay";
import {padInt} from "@klncore/data/NumberFormat";
import {formatElapsed, zoneMinuteOfDay} from "../data/CalFormat";

/** The cells of `Elapsed` and the blanks before its value, the page area's cells 7 to 14 */
const ELAPSED_VALUE_CELLS = 8;

type Cal3Children = {
    zone: ZoneSelect,
    time: TextDisplay,
    alarmHours: StepField,
    alarmMinutes: StepField,
    inHours: StepField,
    inMinutes: StepField,
    elapsedPad: TextDisplay,
    elapsed: ClrField,
};

/**
 * CAL 3, the alarm and the elapsed time (4-25, 4-26; the KLN 89 trainer, 2026-12-09, report-session-15-cal.md, section 4;
 * design of session 15, sections 3a and 9). The page area's cells:
 *
 * ```
 *         0000000000111111
 *         0123456789012345
 * row 0  |Time  UTC  1520 |   `Time` 0-3, the zone 6-8 (SET 2's, as NAV 3's), the clock 11-14, hhmm truncated
 * row 1  |Alarm at:  1522 |   `Alarm at:` 0-8, the alarm hours 11-12 and minutes 13-14, `----` with no alarm
 * row 2  |      in:  0:02 |   `in:` 6-8, the in hours 11, `:` 12, the in minutes 13-14, `-:--` with no alarm
 * row 3  |Elapsed    0:39 |   `Elapsed` 0-6, h:mm right aligned in 11-14, from 10:00 on from 10
 * ```
 *
 * The times are shown in the system zone, the alarm kept in UTC. The alarm's four fields are StepFields over the one
 * value of `props.calTimers`, which owns every rule; CLR and ENT do nothing on them. `Elapsed` is a ClrField: CLR resets
 * it, the knobs do nothing; its underline covers the value shown (11-14, from 10:00 on 10-14, a call). The cursor walks
 * `Leg`, the zone, the alarm hours, the alarm minutes, the in hours, the in minutes and `Elapsed`; CRSR lands on the zone.
 */
export class Cal3Page extends FourLinePage {
    readonly pageType = 'CAL';
    readonly pageNumber = 3;
    readonly children: UIElementChildren<Cal3Children>;
    readonly cursorController: CursorController;

    constructor(props: PageProps) {
        super(props);
        //props.calTimers is not read in the constructor: the page tree's test builds the pages without it
        //The order of the fields is the cursor's
        this.children = new UIElementChildren<Cal3Children>({
            zone: new ZoneSelect(props.timezones),
            time: new TextDisplay(this.timeText()),
            alarmHours: new StepField(2, () => this.alarmText().substring(0, 2), direction => this.props.calTimers.stepAlarmHours(direction)),
            alarmMinutes: new StepField(2, () => this.alarmText().substring(2), direction => this.props.calTimers.stepAlarmMinutes(direction)),
            inHours: new StepField(1, () => this.inText().substring(0, 1), direction => this.props.calTimers.stepInHours(direction)),
            inMinutes: new StepField(2, () => this.inText().substring(2), direction => this.props.calTimers.stepInMinutes(direction)),
            elapsedPad: new TextDisplay(this.elapsedPad()),
            elapsed: new ClrField(() => this.elapsedText(), () => this.props.calTimers.resetElapsed()),
        });
        this.cursorController = new CursorController(this.children);
    }

    render(): VNode {
        const c = this.children;
        return (
            <pre>
                {'Time  '}{c.get('zone').render()}{'  '}{c.get('time').render()}{' \n'}
                {'Alarm at:  '}{c.get('alarmHours').render()}{c.get('alarmMinutes').render()}{' \n'}
                {'      in:  '}{c.get('inHours').render()}{':'}{c.get('inMinutes').render()}{' \n'}
                {'Elapsed'}{c.get('elapsedPad').render()}{c.get('elapsed').render()}{' '}
            </pre>
        );
    }

    override tick(blink: boolean): void {
        const c = this.children;
        c.get('time').text = this.timeText();
        c.get('elapsedPad').text = this.elapsedPad();
        super.tick(blink);
    }

    /** The clock in the zone, hhmm with the minutes truncated, as NAV 3 */
    private timeText(): string {
        const zoned = this.props.timezones.toZone(this.props.clock.now());
        return padInt(zoned.getHours(), 2) + padInt(zoned.getMinutes(), 2);
    }

    /** The alarm in the zone, hhmm, or `----` with none */
    private alarmText(): string {
        const alarm = this.props.memory.cal.alarmMinute;
        if (alarm === null) {
            return '----';
        }
        const zoned = zoneMinuteOfDay(alarm, this.props.timezones.current().offsetMinutes());
        return padInt(Math.floor(zoned / 60), 2) + padInt(zoned % 60, 2);
    }

    /** The time to the alarm, h:mm, or `-:--` */
    private inText(): string {
        const minutes = this.props.calTimers.inMinutes();
        return minutes === null ? '-:--' : `${Math.floor(minutes / 60)}:${padInt(minutes % 60, 2)}`;
    }

    private elapsedText(): string {
        return formatElapsed(this.props.memory.cal.elapsedMinutes);
    }

    /** The blanks between `Elapsed` and its value, which grows into cell 10 from 10:00 on */
    private elapsedPad(): string {
        return ' '.repeat(ELAPSED_VALUE_CELLS - this.elapsedText().length);
    }
}
