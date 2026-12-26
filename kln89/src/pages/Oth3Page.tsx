import {Facility, FSComponent, NodeReference, UnitType, VNode} from "@microsoft/msfs-sdk";
import {TickController} from "@klncore/TickController";
import {TimeStamp, UTC} from "@klncore/data/Time";
import {KLNLegType} from "@klncore/data/flightplan/Flightplan";
import {NavMode} from "@klncore/data/NavState";
import {halForMode} from "@klncore/services/ModeController";
import {PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController} from "./CursorController";
import {WaypointEditor} from "../controls/editors/WaypointEditor";
import {TimeEditor} from "../controls/editors/TimeEditor";
import {ZoneSelect} from "../controls/selects/ZoneSelect";
import {TextDisplay} from "../controls/displays/TextDisplay";
import {showScratchpad} from "../controls/StatusColumn";
import {INVALID_ENTRY_MESSAGE} from "../controls/editors/DateEditor";
import {approachSuffix} from "../data/navdata/ApproachTexts";
import {formatEte, INVALID_ETE} from "../data/Format";
import {RaimInterval, raimIntervals} from "../data/RaimIntervals";
import {sameWaypoint} from "@klncore/data/navdata/WaypointIdentity";

const MINUTE_MS = 60000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
/** #473: the default ETA jumps to the current one once it is off by more than this (the trainer, 2026-11-25) */
const ETA_REFRESH_THRESHOLD = 2 * MINUTE_MS;
/** The groundspeed in knots up to which the navigation engine computes no ETE; a direct ETA takes the same (#473) */
const MIN_GROUNDSPEED = 2;
const PAGE_COLUMNS = 16;
const BLANK = ' '.repeat(PAGE_COLUMNS);

/** Rows 2 and 3 while the series runs (the trainer program's text, `Kln89.exe` 0x61FE9) */
const CALC: readonly [string, string] = ['   RAIM Calc    ', '  In Progress   '];
/** Rows 2 and 3 without a destination or an ETA (the program's text, 0x6200B; design 8.4: a call) */
const NO_INFO: readonly [string, string] = ['   RAIM Info  '.padEnd(PAGE_COLUMNS, ' '), ' Not Available'.padEnd(PAGE_COLUMNS, ' ')];
/** An interval's first row (the program's texts, 0x61FB0 and 0x61F99) */
const AVAILABLE = '     Available  ';
const NOT_AVAILABLE = ' Not Available  ';

type Oth3Children = {
    dest: WaypointEditor,
    eta: TimeEditor,
    zone: ZoneSelect,
    alt0: TextDisplay,
    alt1: TextDisplay,
    row2: TextDisplay,
    row3: TextDisplay,
};

/** A destination as the page shows it: the waypoint and the suffix of an approach copy */
interface Destination {
    facility: Facility;
    suffix: string;
}

/** A time stamp to its whole minute */
function floorMinute(ms: number): number {
    return Math.floor(ms / MINUTE_MS) * MINUTE_MS;
}

/**
 * OTH 3, the RAIM prediction at the destination (5-27, 5-28, figures 5-27 to 5-30; the KLN 89 trainer, 2026-12-11,
 * docs/kln89-trainer-data/2026-12-11/report-session-19b.md, section B, and 2026-11-25; design of session 19b, section
 * 8). The page area's cells:
 *
 * ```
 *         0000000000111111
 *         0123456789012345
 * row 0  |RAIM @Dest:MA12m|   `RAIM @Dest:` 0-10 (cells 7 to 17), the destination 11-15 (cells 18 to 22)
 * row 1  | ETA: 14:15 UTC |   `ETA:` 1-4, the ETA 6-10 (cells 13 to 17, `%2u:%02u`), the zone 12-14 (cells 19 to 21)
 * row 2  |   RAIM Calc    |   the state, or the first interval: `Available` or `Not Available`
 * row 3  |  In Progress   |   over its times 4-14 (cells 11 to 21), `14:00-14:20`, hours `%2u`
 * ```
 *
 * - **The destination** is a `WaypointEditor` over all types with the approval, no use page and no creation (the trainer:
 *   `AUW` gave VOR 1's approval, not the use page); an ident nothing has gives `Invald` / `Ent` and the old value (a
 *   call). The default is the engine's destination (`getDestination()`: the MAP of an approach, else the last waypoint
 *   of FPL 0, or a Direct To target off the plan) with an approach copy's suffix, which stays lit while the ident flashes
 *   (`MA12m`). An entered one takes the ETA direct from the present position (#473) and moves the cursor to the ETA.
 * - **The ETA** is `TimeEditor` with the colon: `00:__` at the first click, ENT to the zone; an entered time earlier than
 *   now is for the next day, at most 24 hours ahead (5-27). The default is NAV 3's (`eteToDest`), dashes without one; it
 *   is refreshed while the destination and the ETA are both defaults, by #473's rule: once the current one is more than
 *   2 minutes off, it jumps to it. The default destination follows the engine the same way, while an ETE exists: at 0 kt
 *   the trainer kept a stale destination and ETA (2026-12-11, B3, medium).
 * - **The zone** is SET 2's system zone; a change shows the ETA in it and starts no series.
 * - **The series** (the core's `RaimPredictionSeries`, one prediction per calculation tick) starts at the build, at each
 *   entry and at each refresh, for the destination at the ETA, with the ACTV gate's altitude aiding and the approach's
 *   limit (design 8.3). Rows 2 and 3 show `RAIM Calc` / `In Progress` while it runs, `RAIM Info` / `Not Available`
 *   without a destination or an ETA, and when it is done its samples merged into intervals (`RaimIntervals.ts`): the
 *   first in rows 2 and 3, each further screen two, `OTH+3` while there is more than one screen, the pushed inner knob
 *   walking them; a new series goes back to the first screen. The fields are on the first screen only (calls of design
 *   8.4): a later screen has the mode field's stop alone.
 * - **The page keeps nothing:** shown again it has the defaults and starts a new series (the trainer); leaving it stops
 *   the series.
 */
export class Oth3Page extends FourLinePage {
    readonly pageType = 'OTH';
    readonly pageNumber = 3;
    readonly children: UIElementChildren<Oth3Children>;
    readonly cursorController: CursorController;

    private destination: Destination | null;
    /**
     * The ETA in UTC, null for none: a default one to the millisecond, so that the refresh compares it as the KLN 90B's
     * STA 5 does (#473); shown, and predicted, to its whole minute
     */
    private etaMs: number | null;
    /** The pilot entered the destination or the ETA: no refresh any more (#473) */
    private pilotEntered = false;
    /** Whether a series runs or is done for what the page shows; false without a destination or an ETA */
    private seriesStarted = false;
    /** The intervals of the done series, merged once */
    private intervals: RaimInterval[] | null = null;
    /** The screen the fields' rows show for: the first one shows the fields, a later one two intervals */
    private fieldsShown = true;

    private readonly fieldsRefs: NodeReference<HTMLSpanElement>[] = [FSComponent.createRef<HTMLSpanElement>(), FSComponent.createRef<HTMLSpanElement>()];

    constructor(props: PageProps) {
        super(props);
        this.destination = this.defaultDestination();
        this.etaMs = this.defaultEta();
        this.children = new UIElementChildren<Oth3Children>({
            dest: new WaypointEditor(props, {
                value: () => this.destination?.facility ?? null,
                suffix: () => this.destination?.suffix ?? '',
                steadySuffix: true,
                entered: facility => this.enterDestination(facility),
                approval: true,
                unknown: () => {
                    //An ident nothing has, which the page cannot create: SET 2's scratchpad of a refused entry (design 8.2: a call)
                    showScratchpad(this.props.bus, INVALID_ENTRY_MESSAGE);
                    this.children.get('dest').cancel();
                },
                duplicates: (ident, facilities) => this.props.pageManager.getMainPage()!.selectDuplicateWaypoint(ident, facilities),
            }),
            eta: new TimeEditor(() => this.etaMs === null ? null : this.props.timezones.toZone(TimeStamp.create(this.etaMs, UTC)),
                (hours, minutes) => this.enterEta(hours, minutes), {colon: true}),
            zone: new ZoneSelect(props.timezones),
            alt0: new TextDisplay(''),
            alt1: new TextDisplay(''),
            row2: new TextDisplay(BLANK),
            row3: new TextDisplay(BLANK),
        });
        this.cursorController = new CursorController(this.children);
        this.startSeries();
        this.showRows();
    }

    render(): VNode {
        const c = this.children;
        return (
            <pre>
                <span ref={this.fieldsRefs[0]}>{'RAIM @Dest:'}{c.get('dest').render()}</span>{c.get('alt0').render()}{'\n'}
                <span ref={this.fieldsRefs[1]}>{' ETA: '}{c.get('eta').render()}{' '}{c.get('zone').render()}{' '}</span>{c.get('alt1').render()}{'\n'}
                {c.get('row2').render()}{'\n'}
                {c.get('row3').render()}
            </pre>
        );
    }

    override tick(blink: boolean): void {
        this.refreshDefaults();
        this.showRows();
        const fieldsShown = this.currentPage === 0;
        if (fieldsShown !== this.fieldsShown && TickController.checkRef(...this.fieldsRefs)) {
            this.fieldsShown = fieldsShown;
            for (const ref of this.fieldsRefs) {
                ref.instance.classList.toggle('d-none', !fieldsShown);
            }
        }
        super.tick(blink);
    }

    /** The texts of the four rows by the state of the series and the screen; the fields are stops on the first screen only */
    private showRows(): void {
        const c = this.children;
        const firstScreen = this.currentPage === 0;
        c.get('dest').isReadonly = !firstScreen;
        c.get('eta').isReadonly = !firstScreen;
        c.get('zone').isReadonly = !firstScreen;

        const series = this.props.raimSeries;
        let state: readonly [string, string] | null = null;
        if (!this.seriesStarted) {
            state = NO_INFO;
        } else if (!series.isDone()) {
            state = CALC;
        } else if (this.intervals === null) {
            this.intervals = raimIntervals(series);
            this.numPages = 1 + Math.ceil((this.intervals.length - 1) / 2);
        }

        if (state !== null || this.intervals === null) {
            c.get('alt0').text = '';
            c.get('alt1').text = '';
            [c.get('row2').text, c.get('row3').text] = state ?? CALC;
            return;
        }
        const top = firstScreen ? null : this.intervals[2 * this.currentPage - 1];
        const bottom = this.intervals[firstScreen ? 0 : 2 * this.currentPage];
        [c.get('alt0').text, c.get('alt1').text] = top === null || top === undefined ? ['', ''] : this.intervalRows(top);
        [c.get('row2').text, c.get('row3').text] = bottom === undefined ? [BLANK, BLANK] : this.intervalRows(bottom);
    }

    /** An interval's two rows: its answer, and its times in the zone shown */
    private intervalRows(interval: RaimInterval): [string, string] {
        return [interval.available ? AVAILABLE : NOT_AVAILABLE, `    ${this.hoursMinutes(interval.fromMs)}-${this.hoursMinutes(interval.toMs)} `];
    }

    /** `%2u:%02u` of a time in the zone shown */
    private hoursMinutes(utcMs: number): string {
        const zoned = this.props.timezones.toZone(TimeStamp.create(utcMs, UTC));
        return `${String(zoned.getHours()).padStart(2, ' ')}:${String(zoned.getMinutes()).padStart(2, '0')}`;
    }

    /** The engine's destination with the suffix of an approach copy of FPL 0 (`MA12m`), null for none */
    private defaultDestination(): Destination | null {
        const activeWaypoint = this.props.memory.nav.activeWaypoint;
        const legs = activeWaypoint.getFutureLegs();
        if (legs.length === 0) {
            return null;
        }
        const leg = legs[legs.length - 1];
        //As the status column: a suffix only while the leg is FPL 0's, not for a Direct To kept off the plan
        const suffix = leg.type === KLNLegType.APP && activeWaypoint.getActiveFplIdx() !== -1 ? approachSuffix(leg.fixType) : '';
        return {facility: leg.wpt, suffix};
    }

    /** NAV 3's ETA, the time now plus the engine's ETE to the destination; null where NAV 3 dashes it */
    private defaultEta(): number | null {
        const ete = this.props.memory.nav.eteToDest;
        if (ete === null || formatEte(ete) === INVALID_ETE) {
            return null;
        }
        return this.props.clock.now().getTimestamp() + ete * 1000;
    }

    /** The ETA direct from the present position at the groundspeed; null without a groundspeed (#473) */
    private directEta(facility: Facility): number | null {
        const gps = this.props.gps;
        if (gps.groundspeed <= MIN_GROUNDSPEED) {
            return null;
        }
        const distance = UnitType.GA_RADIAN.convertTo(gps.coords.distance(facility), UnitType.NMILE);
        return this.props.clock.now().getTimestamp() + distance / gps.groundspeed * HOUR_MS;
    }

    /**
     * #473: while the destination and the ETA are both defaults, the destination follows the engine's and the ETA jumps
     * to the current one once that is more than 2 minutes off, each with a new series. Without an ETE both stay as shown
     * (the trainer at 0 kt, 2026-12-11, B3, medium; a dashed ETA fills in once there is one)
     */
    private refreshDefaults(): void {
        if (this.pilotEntered) {
            return;
        }
        const destination = this.defaultDestination();
        const eta = this.defaultEta();
        if (destination === null || eta === null) {
            return;
        }
        const shown = this.destination;
        const sameDestination = shown !== null && sameWaypoint(shown.facility.icaoStruct, destination.facility.icaoStruct)
            && shown.suffix === destination.suffix;
        if (sameDestination && this.etaMs !== null && Math.abs(eta - this.etaMs) <= ETA_REFRESH_THRESHOLD) {
            return;
        }
        this.destination = destination;
        this.etaMs = eta;
        this.startSeries();
    }

    /** The approval's ENT: the destination with the ETA direct to it, and the cursor on to the ETA (the trainer) */
    private enterDestination(facility: Facility): void {
        this.destination = {facility, suffix: ''};
        this.pilotEntered = true;
        this.etaMs = this.directEta(facility);
        this.startSeries();
        this.cursorController.outerRight();
    }

    /**
     * The ETA entered in the zone shown, on the zone's date; a time earlier than this minute is for the next day, so
     * that it is at most 24 hours ahead (5-27)
     */
    private enterEta(hours: number, minutes: number): void {
        const now = this.props.clock.now();
        let eta = this.props.timezones.withZoneTime(now, hours, minutes).getTimestamp();
        if (eta < floorMinute(now.getTimestamp())) {
            eta += DAY_MS;
        }
        this.etaMs = eta;
        this.pilotEntered = true;
        this.startSeries();
    }

    /**
     * Starts the series for the destination at the ETA (design 8.3), or stops the one that runs without either, and goes
     * back to the first screen. The altitude aiding is the ACTV gate's (ModeController.checkApproachIntegrity, #471), the
     * limit the approach's, as STA 5 of the KLN 90B (#453)
     */
    private startSeries(): void {
        this.intervals = null;
        this.numPages = 1;
        this.setCurrentPage(0);
        const series = this.props.raimSeries;
        if (this.destination === null || this.etaMs === null) {
            series.cancel();
            this.seriesStarted = false;
            return;
        }
        const gps = this.props.gps;
        const altitudeAided = this.props.airdata.pressureAltitude !== null && !gps.failures.receiverErrors.hostBlocked;
        const facility = this.destination.facility;
        //The ETA as shown, its minute truncated as NAV 3 shows it, so that the intervals' times fit it (figure 5-29)
        series.start(facility.lat, facility.lon, floorMinute(this.etaMs), altitudeAided, halForMode(NavMode.APR_LEG));
        this.seriesStarted = true;
    }

    /** Leaving the page or a power-off: the series stops, and an answer still to come for the destination changes nothing */
    public override destroy(): void {
        this.children.get('dest').cancel();
        this.props.raimSeries.cancel();
        super.destroy();
    }
}
