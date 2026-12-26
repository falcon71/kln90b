import {FSComponent, NodeReference, Subscription, VNode} from "@microsoft/msfs-sdk";
import {PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController} from "./CursorController";
import {DateEditor, INVALID_ENTRY_MESSAGE} from "../controls/editors/DateEditor";
import {TimeEditor} from "../controls/editors/TimeEditor";
import {OffsetEditor} from "../controls/editors/OffsetEditor";
import {MagvarEditor} from "../controls/editors/MagvarEditor";
import {ZoneSelect} from "../controls/selects/ZoneSelect";
import {TextDisplay} from "../controls/displays/TextDisplay";
import {showScratchpad} from "../controls/StatusColumn";
import {LCL_INDEX} from "../data/Timezones";
import {TimeStamp} from "@klncore/data/Time";
import {TickController} from "@klncore/TickController";
import {lockWhileFix} from "./ClockLock";
import {OneTimeMessage} from "@klncore/data/MessageHandler";
import {RECYCLE_POWER_TEXT, recycleMessageNeeded} from "../data/RecycleMessage";

/** The cells of LCL's name line before its offset: `Local=UTC` (the trainer) */
const LCL_PREFIX = 'Local=UTC';
/** The seconds while a time entry is open: they read 00 and stand still (the trainer) */
const SECONDS_OF_ENTRY = '00';
/** The magnetic variation's line before its field, `>` in page cell 9 (the KLN 89 trainer, 2026-12-08) */
const MAG_VAR_LABEL = 'Mag Var: >';

type Set2Children = {
    date: DateEditor,
    time: TimeEditor,
    seconds: TextDisplay,
    zone: ZoneSelect,
    offset: OffsetEditor,
    magvar: MagvarEditor,
};

/**
 * SET 2, the date, the time and the zone (3-60, 3-61, 4-47; spec of session 2, sections 3, 8 and 10). Built as the
 * ORS 02 units show it, Rev 3's figures, the KLN 89 trainer (2026-12-05,
 * docs/kln89-trainer-data/2026-12-05/report-startup-pages.md, section 4) and the SET video, not Rev 4's figures, which
 * show ORS 01 (spec, section 3). The page area's cells:
 *
 * ```
 *         0000000000111111
 *         0123456789012345
 * row 0  |DATE 04 DEC 26  |   the date 5-13
 * row 1  |TIME 2233:14 UTC|   hours and minutes 5-8, `:` 9, the seconds 10-11, the zone 13-15
 * row 2  |Cord Univers/Z  |   the zone's name line; with LCL `Local=UTC` and the offset 9-14
 * row 3  |Mag Var: >Auto  |   `>` 9, the field 10-13: `Auto`, or manual ` 0\u00B0E`, `12\u00B0W`
 * ```
 *
 * - The fields in order: the date, the time (hours and minutes; the seconds are no field), the zone, with LCL the
 *   offset in the name line, and the magnetic variation (MagvarEditor; design of session 13, section 10.3). CRSR puts
 *   the cursor on the date. Counter-clockwise from the date the outer knob goes on to the mode field `Leg` of the status
 *   column and stops there (the trainer; design of session 13, section 8.3). It stops at the last field, the variation,
 *   and stays there after ENT on it (#218).
 * - The date and the time are the clock's in the selected zone. ENT on a date sets the date in the zone; ENT on a time
 *   starts the clock at the entered hour and minute with the seconds at 00 (3-61; the trainer).
 * - A date or a time entered that takes the date to the other side of the data base's effective date than the date of
 *   the power-on posts `Recycle Power to Use` (B-5; design of session 17, section 9, `data/RecycleMessage.ts`); an entry
 *   back to the side of the power-on posts nothing. Only these entries post it, not the receiver's date.
 * - The freeze: while the cursor is on the date or on the time, the date and the time shown stand still, the seconds
 *   too, and show the clock again when the cursor goes on to the zone or is turned off. The clock itself runs on. The SET
 *   video on a real unit at 02:40 to 02:49 freezes on both fields; the trainer freezes on the date only, and the real unit
 *   wins (spec, section 3). The freeze starts in the first display tick with the cursor on one of the two, the first
 *   time the pilot sees the field under the cursor. An accepted date shows at once: the freeze starts over from the
 *   set clock.
 * - While a time entry is open the seconds read 00 and stand still (the trainer).
 * - ENT on a date that does not exist keeps the old date and the cursor on the closed field, and the scratchpad shows
 *   `Invald` / ` Ent  ` (the trainer).
 * - The zone is a select (spec, section 8); the name line follows it at once. The offset of LCL is kept while another
 *   zone is selected (the trainer).
 * - While the receiver has a fix, the date and the time are read-only and the cursor skips them; the zone and the offset
 *   of LCL stay fields (3-60; spec of session 3, section 8). The guide locks them from the first satellite received;
 *   this receiver sets the clock at the fix, so an earlier lock would refuse an entry that still helps the search. No
 *   source shows a locked page: it looks as it does unlocked, as the KLN 90B's SET 2 does. The lock is read in each
 *   display tick and does not take a field from under the cursor (ClockLock.ts).
 * - An assumption: the Pilot's Guide says on 3-61 that hours and minutes appear in inverse video when the cursor is on
 *   the time. The trainer shows them underlined, with only the active part of an open entry in reverse video (the
 *   Editor's look). The guide's sentence is taken for loose wording.
 */
export class Set2Page extends FourLinePage {
    readonly pageType = 'SET';
    readonly pageNumber = 2;
    readonly children: UIElementChildren<Set2Children>;
    readonly cursorController: CursorController;

    /** The time shown while the cursor is on the date or the time, in UTC; null while the time shown runs */
    private frozen: TimeStamp | null = null;
    private readonly nameRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly lclRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly zoneSubscription: Subscription;

    constructor(props: PageProps) {
        super(props);
        const shownInZone = () => props.timezones.toZone(this.shownTime());
        const date = new DateEditor(shownInZone, entered => {
            //A date entered is taken in the selected zone (the trainer). The freeze starts over, so that it shows
            this.setClock(props.timezones.withZoneDate(props.clock.now(), entered.year, entered.month, entered.day));
        });
        date.onInvalid = () => showScratchpad(props.bus, INVALID_ENTRY_MESSAGE);
        this.children = new UIElementChildren<Set2Children>({
            date,
            time: new TimeEditor(shownInZone, (hours, minutes) => {
                this.setClock(props.timezones.withZoneTime(props.clock.now(), hours, minutes));
            }),
            seconds: new TextDisplay(this.secondsText(false)),
            zone: new ZoneSelect(props.timezones),
            offset: new OffsetEditor(() => props.timezones.localOffsetMinutes(), minutes => props.timezones.setLocalOffsetMinutes(minutes)),
            magvar: new MagvarEditor(props.magvar),
        });
        //The offset is a field only with LCL. Set when the zone changes, so that the next turn of the outer knob finds it
        this.zoneSubscription = props.userSettings.getSetting('timezone').sub(() => {
            this.children.get('offset').isReadonly = !this.isLcl();
        }, true);
        this.cursorController = new CursorController(this.children);
    }

    /**
     * Sets the clock to an entered date or time, starts the freeze over and posts `Recycle Power to Use` when the entry
     * takes the date to the other side of the effective date than the power-on (B-5). One that is listed unread is not
     * listed twice, after an entry back and another one over again: the project's own choice, as RemarkRows'
     * listFullMessage makes it, not a sourced behavior
     */
    private setClock(utc: TimeStamp): void {
        const props = this.props;
        const before = props.database.isEffective();
        props.clock.set(utc);
        this.frozen = null;
        if (recycleMessageNeeded(props.memory.dbEffectiveAtPowerOn, before, props.database.isEffective())
            && !props.messageHandler.getMessages().some(m => !m.seen && m.message[0] === RECYCLE_POWER_TEXT[0])) {
            props.messageHandler.addMessage(new OneTimeMessage([...RECYCLE_POWER_TEXT]));
        }
    }

    private isLcl(): boolean {
        return this.props.timezones.index() === LCL_INDEX;
    }

    /** The time shown, in UTC: the frozen time, or the clock's */
    private shownTime(): TimeStamp {
        return this.frozen ?? this.props.clock.now();
    }

    /**
     * Two digits of the seconds shown, or 00 while a time entry is open
     * @param timeEntered whether a time entry is open
     */
    private secondsText(timeEntered: boolean): string {
        if (timeEntered) {
            return SECONDS_OF_ENTRY;
        }
        return String(this.props.timezones.toZone(this.shownTime()).getSeconds()).padStart(2, '0');
    }

    render(): VNode {
        const c = this.children;
        const lcl = this.isLcl();
        return (
            <pre>
                {'DATE '}{c.get('date').render()}{'  \nTIME '}{c.get('time').render()}{':'}{c.get('seconds').render()}{' '}{c.get('zone').render()}{'\n'}
                <span ref={this.nameRef} class={lcl ? 'd-none' : ''}>{this.props.timezones.current().name}</span>
                <span ref={this.lclRef} class={lcl ? '' : 'd-none'}>{LCL_PREFIX}{c.get('offset').render()}{' '}</span>
                {`\n${MAG_VAR_LABEL}`}{c.get('magvar').render()}{'  '}
            </pre>
        );
    }

    override tick(blink: boolean): void {
        lockWhileFix(this.props, this.children.get('date'), this.children.get('time'));
        super.tick(blink);
        //Decided before the children tick, which read the time shown after this
        const c = this.children;
        if (c.get('date').isFocused || c.get('time').isFocused) {
            this.frozen ??= this.props.clock.now();
        } else {
            this.frozen = null;
        }
        c.get('seconds').text = this.secondsText(c.get('time').isEntered);

        if (!TickController.checkRef(this.nameRef, this.lclRef)) {
            return;
        }
        const lcl = this.isLcl();
        if (!lcl) {
            const name = this.props.timezones.current().name;
            if (this.nameRef.instance.textContent !== name) {
                this.nameRef.instance.textContent = name;
            }
        }
        this.nameRef.instance.classList.toggle('d-none', lcl);
        this.lclRef.instance.classList.toggle('d-none', !lcl);
    }

    public override destroy(): void {
        this.zoneSubscription.destroy();
        super.destroy();
    }
}
