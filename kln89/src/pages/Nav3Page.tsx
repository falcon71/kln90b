import {FSComponent, VNode} from "@microsoft/msfs-sdk";
import {TimeStamp} from "@klncore/data/Time";
import {Seconds} from "@klncore/data/Units";
import {PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController} from "./CursorController";
import {formatEte, INVALID_ETE} from "../data/Format";
import {ZoneSelect} from "../controls/selects/ZoneSelect";
import {TextDisplay} from "../controls/displays/TextDisplay";

/** A time of day without a value, four cells */
const INVALID_TIME = '----';
/** The ETA's ident with nothing active, six cells (the trainer) */
const INVALID_IDENT = '------';
/** The cells of the ETA's ident: cells 11 to 16 of the screen */
const IDENT_CELLS = 6;
/** The flight time without a value, five cells (the trainer) */
const INVALID_FLIGHT = '--:--';
/** The cells of the flight time, right-aligned: cells 17 to 21 of the screen */
const FLIGHT_CELLS = 5;

type Nav3Children = {
    zone: ZoneSelect,
    time: TextDisplay,
    depart: TextDisplay,
    ident: TextDisplay,
    eta: TextDisplay,
    flight: TextDisplay,
};

/**
 * The flight time of NAV 3, H:MM right-aligned in five cells with the minutes truncated (the trainer, 2026-12-06:
 * `0:00` at once, `0:01` a minute later). Dashes from 100 hours on, as NAV 1's ETE (a call)
 * @param seconds the flight time, or null before the departure
 */
export function formatFlightTime(seconds: Seconds | null): string {
    if (seconds === null) {
        return INVALID_FLIGHT;
    }
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    if (hours >= 100) {
        return INVALID_FLIGHT;
    }
    return `${hours}:${String(minutes % 60).padStart(2, '0')}`.padStart(FLIGHT_CELLS, ' ');
}

/**
 * NAV 3, the times (3-40; the KLN 89 trainer, 2026-12-06, docs/kln89-trainer-data/2026-12-06/report-session-8b-nav.md,
 * question 2; design of session 8b, sections 3 and 9). The page area's cells:
 *
 * ```
 *         0000000000111111
 *         0123456789012345
 * row 0  |Time  UTC  2222 |   `Time` 0-3, the zone 6-8 (cells 13 to 15), the time 11-14 (cells 18 to 21)
 * row 1  |Depart     2224 |   the departure 11-14
 * row 2  |ETA OBK    2325 |   the ident 4-9 (cells 11 to 16), the ETA 11-14
 * row 3  |Flight     0:00 |   H:MM right-aligned in 10-14 (cells 17 to 21)
 * ```
 *
 * - **The zone** is SET 2's setting and the only field: the cursor lands on it, and the inner knob changes it at once,
 *   with no ENT; SET 2 shows the new zone (the trainer). Every time on the page is in that zone, HHMM with the minutes
 *   truncated, as SET 2 shows the clock.
 * - **`Depart` and `Flight`** are the flight timer's (data/FlightTimer.ts), dashed before the departure.
 * - **`ETA`** names the destination (dashes with none) and its time of arrival, the time now plus the engine's ETE to
 *   it, and dashes where the ETE is dashed (the trainer: `----` at a groundspeed of 0). The minute is truncated (a call:
 *   the trainer was not read on a minute's edge). The destination is the last waypoint of FPL 0 while a plan leg is
 *   active, also during a Direct To to a waypoint of the plan, and the Direct To's target when it is off the plan (the
 *   trainer; design of session 10, section 12). Its ETE runs along the legs, so that it equals NAV 1's with one leg to go
 *   (a ruling of the plan: the time belongs to the name).
 * - The time follows the clock with or without a fix (a call: the trainer was read with a fix only).
 */
export class Nav3Page extends FourLinePage {
    readonly pageType = 'NAV';
    readonly pageNumber = 3;
    readonly children: UIElementChildren<Nav3Children>;
    readonly cursorController: CursorController;

    constructor(props: PageProps) {
        super(props);
        this.children = new UIElementChildren<Nav3Children>({
            zone: new ZoneSelect(props.timezones),
            time: new TextDisplay(this.timeText()),
            depart: new TextDisplay(this.departText()),
            ident: new TextDisplay(this.identText()),
            eta: new TextDisplay(this.etaText()),
            flight: new TextDisplay(this.flightText()),
        });
        this.cursorController = new CursorController(this.children);
    }

    render(): VNode {
        const c = this.children;
        return (
            <pre>
                {'Time  '}{c.get('zone').render()}{'  '}{c.get('time').render()}{' \n'}
                {'Depart     '}{c.get('depart').render()}{' \n'}
                {'ETA '}{c.get('ident').render()}{' '}{c.get('eta').render()}{' \n'}
                {'Flight    '}{c.get('flight').render()}{' '}
            </pre>
        );
    }

    override tick(blink: boolean): void {
        const c = this.children;
        c.get('time').text = this.timeText();
        c.get('depart').text = this.departText();
        c.get('ident').text = this.identText();
        c.get('eta').text = this.etaText();
        c.get('flight').text = this.flightText();
        super.tick(blink);
    }

    /** HHMM of a time in the zone of line 1 */
    private hhmm(utc: TimeStamp | null): string {
        if (utc === null) {
            return INVALID_TIME;
        }
        const zoned = this.props.timezones.toZone(utc);
        return String(zoned.getHours()).padStart(2, '0') + String(zoned.getMinutes()).padStart(2, '0');
    }

    private timeText(): string {
        return this.hhmm(this.props.clock.now());
    }

    private departText(): string {
        return this.hhmm(this.props.memory.flightTimer.departure);
    }

    private identText(): string {
        const destination = this.props.memory.nav.activeWaypoint.getDestination();
        return destination === null ? INVALID_IDENT : destination.icaoStruct.ident.padEnd(IDENT_CELLS, ' ');
    }

    /** The ETA at the destination, dashed with nothing active and wherever the ETE is dashed */
    private etaText(): string {
        const nav = this.props.memory.nav;
        const ete = nav.eteToDest;
        if (nav.activeWaypoint.getDestination() === null || ete === null || formatEte(ete) === INVALID_ETE) {
            return INVALID_TIME;
        }
        return this.hhmm(this.props.clock.now().addSeconds(ete));
    }

    private flightText(): string {
        const timer = this.props.memory.flightTimer;
        return formatFlightTime(timer.departure === null ? null : timer.flightSeconds);
    }
}
