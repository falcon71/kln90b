import {FSComponent, VNode} from "@microsoft/msfs-sdk";
import {PageProps, UIElementChildren} from "../Page";
import {FullScreenPage} from "../FullScreenPage";
import {CursorController} from "../CursorController";
import {Button} from "../../controls/Button";
import {TextDisplay} from "../../controls/displays/TextDisplay";
import {DateEditor} from "../../controls/editors/DateEditor";
import {TimeEditor} from "../../controls/editors/TimeEditor";
import {LatitudeEditor} from "../../controls/editors/LatitudeEditor";
import {LongitudeEditor} from "../../controls/editors/LongitudeEditor";
import {ZoneSelect} from "../../controls/selects/ZoneSelect";
import {Reference} from "../../data/navdata/ReferenceAirport";
import {Approval} from "../../settings/KLN89BPlaneSettings";
import {VfrPage} from "./VfrPage";
import {DataBasePage} from "./DataBasePage";

const DEGREE = '\u00B0';
const BLANKS = (n: number) => ' '.repeat(n);
/** The cells of the ident, from cell 18 to the end of the row */
const IDENT_CELLS = 5;
/** The cells of the radial with its degree sign and `Fr` (16-21), and of the distance with its unit (16-21) */
const REFERENCE_CELLS = 6;
/** The index of `Ok?` among the fields */
const OK_FIELD = 5;

type InitializationChildren = {
    date: DateEditor,
    time: TimeEditor,
    zone: ZoneSelect,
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
 * row 1  | WPT:         Ref KMRJ |   `WPT:` 1-4, its field 6-10, `Ref` 14-16, the ident from 18
 * row 2  | N 42<deg>56.92'     78<deg>Fr |   latitude 1-11; the radial right aligned in 16-18, the degree sign 19, `Fr` 20-21
 * row 3  | W 89<deg>55.09' Ok?  14nm |   longitude 1-11; `Ok?` 13-15; the distance right aligned to cell 19, its unit 20-21
 * ```
 *
 * - The fields in order: date, time, zone, latitude, longitude, `Ok?`. The cursor is on `Ok?` when the page appears;
 *   turned off and on again it is on the date. The outer knob stops at both ends.
 * - The date and the time are the clock's in the selected zone, and run; the time shows hours and minutes only.
 * - The WPT field, whose entry fills in the position of a waypoint (3-6), comes with session 4: until then its cells
 *   are blank and the cursor does not stop there.
 * - The position is the unit's last position, the user settings lastLatitude and lastLongitude; an accepted latitude
 *   or longitude is saved at once.
 * - The reference is the nearest airport (3-6; ReferenceAirportSearch). The search runs when the page appears and after
 *   each accepted latitude or longitude (the trainer). While it runs, the ident, the radial and the distance are blank:
 *   the 89B videos show them appear 0.7 to 2 s after the page (the trainer fills them at once). Without an airport in
 *   reach they stay blank, an assumption (spec, section 7). The radial is `---` at the airport itself (figure 3-18, the
 *   trainer). The distance is a whole number in the unit of SET 8 (the trainer).
 * - Assumptions where no source shows the row without a reference: the degree sign and `Fr` show only with a reference,
 *   and the distance's unit too; without one these cells are blank.
 */
export class InitializationPage extends FullScreenPage {
    readonly children: UIElementChildren<InitializationChildren>;
    readonly cursorController: CursorController;
    /** The latest reference found; null while a search runs and without an airport in reach */
    private reference: Reference | null = null;
    /**
     * Counts the searches, so that the result of an older search than the latest is dropped. Leaving the page counts
     * too, so that a search that ends later changes nothing
     */
    private searchCount = 0;

    constructor(props: PageProps) {
        super(props);
        const zoneNow = () => props.timezones.toZone(props.clock.now());
        const latitude = props.userSettings.getSetting('lastLatitude');
        const longitude = props.userSettings.getSetting('lastLongitude');
        this.children = new UIElementChildren<InitializationChildren>({
            //A date and a time entered are taken in the selected zone (the trainer)
            //An assumption: an invalid date closes the entry with the old date and shows no message, because this page has
            //no scratchpad. The trainer was not checked for this case on this page (on SET 2 it shows Invald / Ent).
            date: new DateEditor(zoneNow, date => props.clock.set(props.timezones.withZoneDate(props.clock.now(), date.year, date.month, date.day))),
            time: new TimeEditor(zoneNow, (hours, minutes) => props.clock.set(props.timezones.withZoneTime(props.clock.now(), hours, minutes))),
            zone: new ZoneSelect(props.timezones),
            latitude: new LatitudeEditor(() => latitude.get(), value => {
                latitude.set(value);
                this.search();
            }),
            longitude: new LongitudeEditor(() => longitude.get(), value => {
                longitude.set(value);
                this.search();
            }),
            ok: new Button('Ok?', () => {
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

    /** Searches the reference of the position shown; the reference is blank until the search ends */
    private search(): void {
        const count = ++this.searchCount;
        this.reference = null;
        const settings = this.props.userSettings;
        this.props.referenceAirport.find(settings.getSetting('lastLatitude').get(), settings.getSetting('lastLongitude').get()).then(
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
                {` WPT:${BLANKS(6)}${BLANKS(3)}Ref `}{c.get('ident').render()}{'\n'}
                {' '}{c.get('latitude').render()}{BLANKS(4)}{c.get('radial').render()}{' \n'}
                {' '}{c.get('longitude').render()}{' '}{c.get('ok').render()}{c.get('distance').render()}{' '}
            </pre>
        );
    }

    tick(blink: boolean): void {
        super.tick(blink);
        //The displays draw their text in their own tick, which follows this one
        this.children.get('ident').text = this.identText();
        this.children.get('radial').text = this.radialText();
        this.children.get('distance').text = this.distanceText();
    }

    public destroy(): void {
        this.searchCount++;
        super.destroy();
    }
}
