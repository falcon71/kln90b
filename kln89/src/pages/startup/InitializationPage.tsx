import {Facility, FSComponent, NodeReference, VNode} from "@microsoft/msfs-sdk";
import {TickController} from "@klncore/TickController";
import {PageProps, UIElementChildren} from "../Page";
import {FullScreenPage} from "../FullScreenPage";
import {CursorController} from "../CursorController";
import {Button} from "../../controls/Button";
import {TextDisplay} from "../../controls/displays/TextDisplay";
import {DateEditor} from "../../controls/editors/DateEditor";
import {TimeEditor} from "../../controls/editors/TimeEditor";
import {LatitudeEditor} from "../../controls/editors/LatitudeEditor";
import {LongitudeEditor} from "../../controls/editors/LongitudeEditor";
import {WaypointEditor} from "../../controls/editors/WaypointEditor";
import {ZoneSelect} from "../../controls/selects/ZoneSelect";
import {Reference} from "../../data/navdata/ReferenceAirport";
import {Approval} from "../../settings/KLN89BPlaneSettings";
import {VfrPage} from "./VfrPage";
import {DataBasePage} from "./DataBasePage";
import {lockWhileFix} from "../ClockLock";
import {StartupDuplicateWaypointPage} from "./StartupDuplicateWaypointPage";
import {DEGREE} from "../../data/Format";

const BLANKS = (n: number) => ' '.repeat(n);
/** The cells of the ident, from cell 18 to the end of the row */
const IDENT_CELLS = 5;
/** The cells of the radial with its degree sign and `Fr` (16-21), and of the distance with its unit (16-21) */
const REFERENCE_CELLS = 6;
/** The index of `Ok?` among the fields */
const OK_FIELD = 6;
/** The message for an ident without a waypoint, over the latitude and the longitude (the KLN 89 trainer, 2026-12-05) */
const NO_SUCH = 'NoSuch';
const WPT = ' Wpt  ';
/** The cells of a row the message's part hides: the blank before the latitude or the longitude, and the coordinate */
const COORDINATE_CELLS = 12;

type InitializationChildren = {
    date: DateEditor,
    time: TimeEditor,
    zone: ZoneSelect,
    waypoint: WaypointEditor,
    latitude: LatitudeEditor,
    longitude: LongitudeEditor,
    ok: Button,
    ident: TextDisplay,
    radial: TextDisplay,
    distance: TextDisplay,
};

/**
 * The Initialization page, the second start-up page (3-3 to 3-6, figures 3-8 to 3-18; spec of session 2, sections 5
 * and 7). It shows and sets the date, the time, the zone and the position the receiver starts from, and shows the
 * nearest airport as the reference of the position. The cells and the rules are the KLN 89 trainer's (2026-12-05,
 * docs/kln89-trainer-data/2026-12-05/report-startup-pages.md) unless a source is named.
 *
 * ```
 *         0000000000111111111122
 *         01234567890123456789012
 * row 0  | 04 DEC 26   2252 UTC  |   date 1-9, time 13-16, zone 18-20
 * row 1  | WPT: KLO     Ref KMRJ |   `WPT:` 1-4, its field 6-10, `Ref` 14-16, the ident from 18
 * row 2  | N 42<deg>56.92'     78<deg>Fr |   latitude 1-11; the radial right aligned in 16-18, the degree sign 19, `Fr` 20-21
 * row 3  | W 89<deg>55.09' Ok?  14nm |   longitude 1-11; `Ok?` 13-15; the distance right aligned to cell 19, its unit 20-21
 * ```
 *
 * - The fields in order: date, time, zone, `WPT:`, latitude, longitude, `Ok?`. The cursor is on `Ok?` when the page
 *   appears; turned off and on again it is on the date. The outer knob stops at both ends.
 * - The date and the time are the clock's in the selected zone, and run; the time shows hours and minutes only.
 * - `WPT:` takes the position of a waypoint (3-6; spec of session 4, section 8; the trainer, 2026-12-05): an untyped ident
 *   field (WaypointEditor) whose waypoint is taken with one ENT, without approval. The waypoint's position becomes the
 *   page's as an entered coordinate does, the reference is searched again, the field keeps the ident and the cursor
 *   goes to `Ok?`. The field is blank at every start.
 *     - Of several waypoints with the ident the pilot chooses one on a full-screen Duplicate Waypoint page
 *       (StartupDuplicateWaypointPage), pushed over this page, which keeps its state under it; ENT there takes the row's
 *       waypoint at once, CLR returns with the old ident.
 *     - An ident without a waypoint: the page has no scratchpad, so it shows `NoSuch` over ` Wpt` itself, in reverse
 *       video in cells 0 to 5 of the latitude's and the longitude's rows, the two coordinates hidden; the rest of both
 *       rows stays. The message stays until the next input of any of the unit's controls but the power knob
 *       (beforeControl: a knob, the pull of the inner knob, CRSR or any button; an event of another instrument does not
 *       end it), not by time; that input ends the entry, the field showing the last waypoint taken, and then acts as it
 *       would without the message (the trainer: the message went when the cursor moved).
 * - The position is the page's own (#639; the trainer and its program, 2026-12-30): the unit's when the page appears,
 *   changed by the pilot's entries only. A fix that comes while the page shows moves neither the coordinates nor the
 *   reference, so both always describe the same position. `Ok?` gives an entered position to the receiver, whose search
 *   then starts again from there; with a fix the satellites' position replaces it at the next calculation tick.
 *     - The trainer hands the position over also without an entry. That is left out: the receiver has that position
 *       already, or a fix, and its search would start again for nothing.
 * - While the receiver has a fix, the date and the time are read-only and the cursor skips them; the zone stays a field
 *   (3-60; spec of session 3, section 8). The lock is read in each display tick. It does not take a field from under
 *   the cursor: it reaches the field once the cursor has left it, and an entry finished after the fix came is accepted
 *   and replaced by the satellites' time at the next calculation tick.
 * - The reference is the nearest airport (3-6; ReferenceAirportSearch). The search runs when the page appears and after
 *   each accepted waypoint, latitude or longitude (the trainer). While it runs, the ident, the radial and the distance are blank:
 *   the 89B videos show them appear 0.7 to 2 s after the page (the trainer fills them at once). Without an airport in
 *   reach they stay blank, an assumption (spec, section 7). The radial is `---` at the airport itself (figure 3-18, the
 *   trainer). The distance is a whole number in the unit of SET 8 (the trainer).
 * - Assumptions where no source shows the row without a reference: the degree sign and `Fr` show only with a reference,
 *   and the distance's unit too; without one these cells are blank.
 */
export class InitializationPage extends FullScreenPage {
    readonly children: UIElementChildren<InitializationChildren>;
    readonly cursorController: CursorController;
    /** The position shown, in degrees */
    private lat: number;
    private lon: number;
    /** Whether the pilot entered the position shown, so that `Ok?` gives it to the receiver */
    private isPositionEntered = false;
    /** The latest reference found; null while a search runs and without an airport in reach */
    private reference: Reference | null = null;
    /**
     * Counts the searches, so that the result of an older search than the latest is dropped. Leaving the page counts
     * too, so that a search that ends later changes nothing
     */
    private searchCount = 0;
    /** The waypoint `WPT:` took last; null until one is taken */
    private waypoint: Facility | null = null;
    /** Whether `NoSuch` / ` Wpt` shows */
    private noSuchWaypoint = false;
    private readonly latitudeRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly longitudeRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly noSuchRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly wptRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();

    constructor(props: PageProps) {
        super(props);
        const zoneNow = () => props.timezones.toZone(props.clock.now());
        this.lat = props.gps.coords.lat;
        this.lon = props.gps.coords.lon;
        this.children = new UIElementChildren<InitializationChildren>({
            //A date and a time entered are taken in the selected zone (the trainer)
            //An assumption: an invalid date closes the entry with the old date and shows no message, because this page has
            //no scratchpad. The trainer was not checked for this case on this page (on SET 2 it shows Invald / Ent).
            date: new DateEditor(zoneNow, date => props.clock.set(props.timezones.withZoneDate(props.clock.now(), date.year, date.month, date.day))),
            time: new TimeEditor(zoneNow, (hours, minutes) => props.clock.set(props.timezones.withZoneTime(props.clock.now(), hours, minutes))),
            zone: new ZoneSelect(props.timezones),
            waypoint: new WaypointEditor(props, {
                value: () => this.waypoint,
                entered: facility => {
                    this.waypoint = facility;
                    this.enterPosition(facility.lat, facility.lon);
                    this.cursorController.focusField(this.children.get('ok'));
                },
                approval: false,
                unknown: () => this.noSuchWaypoint = true,
                duplicates: (ident, facilities) => new Promise<Facility | null>(resolve => {
                    const main = props.pageManager.getMainPage()!;
                    main.pushOverlayPage(new StartupDuplicateWaypointPage(props, main, ident, facilities, resolve));
                }),
            }),
            latitude: new LatitudeEditor(() => this.lat, value => this.enterPosition(value, this.lon)),
            longitude: new LongitudeEditor(() => this.lon, value => this.enterPosition(this.lat, value)),
            ok: new Button('Ok?', () => {
                if (this.isPositionEntered) {
                    props.gps.initializePosition(this.lat, this.lon);
                }
                //B-5: the date approved is the date of the power-on that SET 2's entries are measured against (design of
                //session 17, section 9)
                props.memory.dbEffectiveAtPowerOn = props.database.isEffective();
                //Replaces itself with the next start-up page; both take effect at the next display tick. The VFR page
                //shows only with the approval VFR (3-6; spec of session 2, section 12)
                const main = props.pageManager.getMainPage()!;
                main.popOverlayPage();
                main.pushOverlayPage(props.planeSettings.approval === Approval.VFR ? new VfrPage(props) : new DataBasePage(props));
            }),
            ident: new TextDisplay(BLANKS(IDENT_CELLS)),
            radial: new TextDisplay(BLANKS(REFERENCE_CELLS)),
            distance: new TextDisplay(BLANKS(REFERENCE_CELLS)),
        });
        this.cursorController = new CursorController(this.children);
        //The cursor is on the prompt when the page appears; CRSR turns it on again on the date (the trainer)
        this.cursorController.setCursorActive(true);
        this.cursorController.focusIndex(OK_FIELD);
        this.search();
    }

    /** The pilot entered a position, or one half of it: the page takes it, the receiver only with `Ok?` */
    private enterPosition(lat: number, lon: number): void {
        this.lat = lat;
        this.lon = lon;
        this.isPositionEntered = true;
        this.search();
    }

    /** Searches the reference of the position shown; the reference is blank until the search ends */
    private search(): void {
        const count = ++this.searchCount;
        this.reference = null;
        this.props.referenceAirport.find(this.lat, this.lon).then(
            reference => {
                if (count === this.searchCount) {
                    this.reference = reference;
                }
            },
            error => console.error('The reference airport of the Initialization page could not be searched', error),
        );
    }

    /** The ident, left aligned in its five cells, or blanks */
    private identText(): string {
        return this.reference === null ? BLANKS(IDENT_CELLS) : this.reference.ident.padEnd(IDENT_CELLS, ' ').substring(0, IDENT_CELLS);
    }

    /** `78\u00B0Fr`, `---\u00B0Fr` at the airport, or blanks */
    private radialText(): string {
        if (this.reference === null) {
            return BLANKS(REFERENCE_CELLS);
        }
        const radial = this.reference.radialMag === null ? '---' : String(this.reference.radialMag).padStart(3, ' ');
        return `${radial}${DEGREE}Fr`;
    }

    /** ` 14nm`, the whole number right aligned in four cells and the unit of SET 8, or blanks */
    private distanceText(): string {
        if (this.reference === null) {
            return BLANKS(REFERENCE_CELLS);
        }
        const unitFormat = this.props.unitFormat;
        return `${String(Math.round(unitFormat.distance(this.reference.distanceNm))).padStart(4, ' ')}${unitFormat.distanceUnit()}`;
    }

    render(): VNode {
        const c = this.children;
        return (
            <pre>
                {' '}{c.get('date').render()}{BLANKS(3)}{c.get('time').render()}{' '}{c.get('zone').render()}{`${BLANKS(2)}\n`}
                {' WPT: '}{c.get('waypoint').render()}{`${BLANKS(3)}Ref `}{c.get('ident').render()}{'\n'}
                <span ref={this.latitudeRef}>{' '}{c.get('latitude').render()}</span>
                <span ref={this.noSuchRef} class="d-none"><span class="inverted">{NO_SUCH}</span>{BLANKS(COORDINATE_CELLS - NO_SUCH.length)}</span>
                {BLANKS(4)}{c.get('radial').render()}{' \n'}
                <span ref={this.longitudeRef}>{' '}{c.get('longitude').render()}</span>
                <span ref={this.wptRef} class="d-none"><span class="inverted">{WPT}</span>{BLANKS(COORDINATE_CELLS - WPT.length)}</span>
                {' '}{c.get('ok').render()}{c.get('distance').render()}{' '}
            </pre>
        );
    }

    override tick(blink: boolean): void {
        lockWhileFix(this.props, this.children.get('date'), this.children.get('time'));
        super.tick(blink);
        //The displays draw their text in their own tick, which follows this one
        this.children.get('ident').text = this.identText();
        this.children.get('radial').text = this.radialText();
        this.children.get('distance').text = this.distanceText();
        if (TickController.checkRef(this.latitudeRef, this.longitudeRef, this.noSuchRef, this.wptRef)) {
            //The message hides the coordinates: nothing covers
            const message = this.noSuchWaypoint;
            this.latitudeRef.instance.classList.toggle('d-none', message);
            this.longitudeRef.instance.classList.toggle('d-none', message);
            this.noSuchRef.instance.classList.toggle('d-none', !message);
            this.wptRef.instance.classList.toggle('d-none', !message);
        }
    }

    /** The next input of a control ends the message and the entry of `WPT:`, and then acts as it would without them */
    public override beforeControl(): void {
        if (this.noSuchWaypoint) {
            this.noSuchWaypoint = false;
            this.children.get('waypoint').cancel();
        }
    }

    public override destroy(): void {
        this.searchCount++;
        this.children.get('waypoint').cancel();
        super.destroy();
    }
}
