import {AirportClass, AirportFacility, AirportPrivateType, AirportRunway, FSComponent, MagVar, UnitType, VNode} from "@microsoft/msfs-sdk";
import {Scanlist} from "@klncore/data/navdata/Scanlist";
import {AirportNameFormatter} from "@klncore/data/AirportNameFormatter";
import {convertTextToKLNCharset} from "@klncore/data/Text";
import {PageProps, UIElementChildren} from "./Page";
import {CursorController} from "./CursorController";
import {ActContext, WaypointPage} from "./WaypointPage";
import {RankField} from "../controls/RankField";
import {NearestType} from "../data/navdata/NearestLists";
import {WaypointPageState} from "../data/VolatileMemory";
import {AirportSelector} from "../controls/selects/AirportSelector";
import {TextDisplay} from "../controls/displays/TextDisplay";
import {BearingField} from "../controls/BearingField";
import {UnitFormat} from "../data/UnitFormat";
import {regionOrCountryOf} from "../data/Countries";
import {BLANK_ROW, NO_MATCH_ROWS, showPosition} from "./WaypointRows";
import {
    approachTexts, ENVIRONMENT_BOUNDARY_FLAGS, environmentText, frequencyRows, longestDay, RunwayRows, runwayRows, zoneText,
} from "./AirportRows";
import {TimezoneService} from "@klncore/services/TimezoneService";
import {reportErrors} from "@klncore/ErrorEvent";

/** APT 5 of an airport without comm frequencies: the program's strings, 16 cells each (the KLN 89 trainer, 2026-12-13, #598). */
const NO_COMM_ROWS: readonly string[] = ['  COMM Freq     ', '  Data Not      ', '  Available     '];
import {RemarkEditor} from "../controls/editors/RemarkEditor";
import {RemarkRows} from "./RemarkRows";
import {NearestLayout} from "./NearestLayout";

/**
 * The base of APT 1 to APT 8 (3-45 to 3-52; spec of session 5, section 6; Apt7Page.tsx, Apt8Page.tsx). One class per
 * page and not one with sub-pages, as for the VOR pages: the page tree finds a slot by its class. The pages share the
 * type's state, its scan list and the last airport. A heliport is an airport like any other (section 6a).
 *
 * Row 0 of every page: cell 7 holds the active arrow (`WaypointPage.arrowCell`), the ident in cells 8 to
 * 11 (AirportSelector).
 */
export abstract class AptPage extends WaypointPage<AirportFacility> {
    readonly pageType = 'APT';

    protected newSelector(): AirportSelector {
        return this.withLook(new AirportSelector(this.props, this.state(), (facility, ident) => this.selected(facility, ident)));
    }

    protected scanlist(): Scanlist {
        return this.props.scanlists.aptScanlist;
    }

    protected typeState(): WaypointPageState {
        return this.props.memory.aptPage;
    }

    protected lastSetting(): 'lastApt' {
        return 'lastApt';
    }

    public nearestType(): NearestType {
        return 'APT';
    }

    /**
     * `A` in cell 18 of the ACT row on ACT 2 to ACT 6 (KLN 89 4-11, figure 4-41; the video of the ACT pages at 06:50 to
     * 08:25); ACT 1 shows the elevation (Apt1Page)
     */
    protected actValue(facility: AirportFacility): string {
        return '  A    ';
    }
}

/** The cells of the name and of the city on APT 1 (the KLN 89 trainer, 2026-12-05: cells 7 to 20) */
const APT1_TEXT_CELLS = 14;
/** The cells of the elevation with its unit, right aligned to cell 22 */
const ELEVATION_CELLS = 7;
/** The cells of the state, province or country on row 3 */
const REGION_CELLS = 3;
/** The cells of HELIPORT, MILITARY or PRIVATE on row 3, from cell 13 */
const USE_CELLS = 8;

type Apt1Children = {
    ident: AirportSelector,
    rank: RankField,
    elevation: TextDisplay,
    name: TextDisplay,
    city: TextDisplay,
    region: TextDisplay,
    use: TextDisplay,
    runway: TextDisplay,
    bearing: BearingField,
};

/** The row of APT 4 for an airport without runways (3-48), the longest runway's row of nearest APT 1 for one */
const NO_RUNWAY_DATA = '*No Runway Data ';

/**
 * The variation of the unit's model at a runway, east positive, for the small t of a runway numbered by true heading
 * (3-48). It is the model's, never a manual variation: a runway's number is a fact of the data base, and the KLN 89
 * trainer kept the runway numbers of APT 4 with a manual 20 E (2026-12-08; design of session 13, sections 3b and 10.2)
 */
function runwayMagvar(runway: AirportRunway): number {
    return MagVar.get(runway.latitude, runway.longitude);
}

/**
 * APT 1 (3-45, figures 3-136 and 3-137; the KLN 89 trainer, 2026-12-05). Cells of the whole screen:
 *
 * ```
 * | KLIT      260ft|   ident 8-11, the elevation right aligned to 22
 * |ADAMS FIELD     |   the name, shortened by the rules of 3-26, 7-20
 * |LITTLE ROCK     |   the city, 7-20
 * |AR    MILITARY  |   the state, province or country from 7 (appendix D); the use from 13
 * ```
 *
 * The elevation in 10 ft steps, or 1 m steps by SET 8. Row 3 names one use: HELIPORT before MILITARY before PRIVATE when
 * more than one applies (a call, spec section 11). Without an airport: `-----ft` in 16 to 22, 14 dashes on rows 1 and
 * 2, `---` and `--------` on row 3 (the trainer). The cursor stops on the ident's cells only: the real unit stops on
 * every character of the name and the city too, for its search by name, which this unit does not have (kln89/CLAUDE.md).
 *
 * **Nearest** (3-45, figure 3-138; the KLN 89 trainer, 2026-12-06; spec of session 7a, section 8.4), while the airport
 * shows with its rank:
 *
 * ```
 * | KLIT  1   260ft|   ident 8-11, the rank 14, the elevation right aligned to 22
 * |ADAMS FIELD     |   the name, 7-20
 * | 3500ft  HRD LPC|   the longest runway as APT 4 writes its row (AirportRows.runwayRows), 7-22
 * |>103<deg>To 14.5nm  |   the bearing line (BearingField), CLR toggles To and Fr
 * ```
 *
 * The longest runway is the one of the greatest length. An airport without runways shows APT 4's `*No Runway Data`
 * there (the builder's call of section 8.4, no source: a heliport is no nearest airport, so it should not happen). The
 * cursor stops on the ident's cells, on the rank at rank 1 only, and on the bearing field (section 8.5; the trainer).
 * An ident without a match typed over a nearest airport keeps the layout: the elevation, the name and the bearing line
 * dashed as above, and `-----ft  --- ---` for the runway (the trainer, 2026-12-31, #714).
 */
export class Apt1Page extends AptPage {
    readonly pageNumber = 1;
    readonly children: UIElementChildren<Apt1Children>;
    readonly cursorController: CursorController;
    private readonly layout = new NearestLayout(() => this.isNearestShown());

    /**
     * @param props the services
     * @param approval the airport to show for its approval, outside the type's state (WaypointConfirmPage)
     * @param act makes the page an ACT page (ActPage)
     */
    constructor(props: PageProps, approval: AirportFacility | null = null, act: ActContext | null = null) {
        super(props, approval, null, act);
        const bearingTo = props.memory.bearingTo;
        this.children = new UIElementChildren<Apt1Children>({
            ident: this.newSelector(),
            rank: this.newRankField(),
            elevation: new TextDisplay(''),
            name: new TextDisplay(''),
            city: new TextDisplay(''),
            region: new TextDisplay(''),
            use: new TextDisplay(''),
            runway: new TextDisplay(''),
            bearing: new BearingField(props, {get: () => bearingTo.apt, set: to => bearingTo.apt = to}, () => this.facility,
                () => this.isNearestShown()),
        });
        this.cursorController = new CursorController(this.children);
        this.sendVanishedCursorToIdent();
        this.redraw();
    }

    protected selector(): AirportSelector {
        return this.children.get('ident');
    }

    /** The rank is a stop at rank 1 only (3-29; the KLN 89 trainer, 2026-12-06) */
    protected override rankIsStop(): boolean {
        return this.rank() === 1;
    }

    /** The cursor parked on the rank stop follows the nearest airport (3-29; spec of session 7a, section 8.6) */
    protected override followingRankField(): RankField | null {
        return this.children.get('rank');
    }

    /** The elevation on ACT 1, as this page shows it (KLN 89 4-11, figures 4-38 and 4-40; the video at 06:12) */
    protected override actValue(facility: AirportFacility): string {
        return formatElevation(this.props.unitFormat, facility);
    }

    render(): VNode {
        const c = this.children;
        const l = this.layout;
        return (
            <pre>
                {this.rowZero(<span>{this.arrowCell()}{c.get('ident').render()}{'  '}{c.get('rank').render()}{' '}{c.get('elevation').render()}</span>)}{'\n'}
                {c.get('name').render()}{'  \n'}
                {l.plain('city', [c.get('city').render(), '  '])}
                {l.nearestPart('runway', c.get('runway').render())}{'\n'}
                {l.plain('region', [c.get('region').render(), '   ', c.get('use').render(), '  '])}
                {l.nearestPart('bearing', [c.get('bearing').render(), '  '])}
            </pre>
        );
    }

    protected override redraw(): void {
        this.layout.show();
        const facility = this.facility;
        const c = this.children;
        c.get('elevation').text = formatElevation(this.props.unitFormat, facility);
        c.get('runway').text = facility === null ? `-----${this.props.unitFormat.altitudeUnit().padEnd(2, ' ')}  --- ---` : this.longestRunway(facility);
        if (facility === null) {
            c.get('name').text = '-'.repeat(APT1_TEXT_CELLS);
            c.get('city').text = '-'.repeat(APT1_TEXT_CELLS);
            c.get('region').text = '-'.repeat(REGION_CELLS);
            c.get('use').text = '-'.repeat(USE_CELLS);
            return;
        }
        c.get('name').text = fit(AirportNameFormatter.format(Utils.Translate(facility.name), APT1_TEXT_CELLS), APT1_TEXT_CELLS);
        c.get('city').text = fit(formatCity(facility), APT1_TEXT_CELLS);
        c.get('region').text = fit(regionOrCountryOf(facility), REGION_CELLS);
        c.get('use').text = fit(useOf(facility), USE_CELLS);
    }

    /** The row of the longest runway as APT 4 writes it, `*No Runway Data` without runways */
    private longestRunway(facility: AirportFacility): string {
        const rows = runwayRows(facility, this.props.unitFormat, runwayMagvar);
        return rows.length === 0 ? NO_RUNWAY_DATA : rows[0].details;
    }
}

/** The text cut and blank padded to the cells */
function fit(text: string, cells: number): string {
    return text.substring(0, cells).padEnd(cells, ' ');
}

/**
 * The elevation and its unit of SET 8, right aligned in seven cells, the `m` with a blank after it so that the digits stand
 * where they stand in feet (3-45; the KLN 89 trainer, 2026-12-31, APT 1 and ACT 1, #716): the unit holds it in tens of feet, so to the
 * nearest 10 ft, or in meters those tens converted and rounded to the single meter (the KLN 89 trainer, 2026-12-29).
 * `-----ft` without an airport (the trainer, 2026-12-05) and for an airport of unknown elevation. The sim gives the
 * elevation in meters, so a whole number of feet comes back a little off (815 ft as 814.99...): it is rounded to the
 * whole foot first, then to the 10 ft
 */
function formatElevation(unitFormat: UnitFormat, facility: AirportFacility | null): string {
    const unit = unitFormat.altitudeUnit().padEnd(2, ' ');
    //The sim's unknown elevation is -1 m; the KLN 90B shows dashes for it as well
    if (facility === null || facility.altitude === -1) {
        return `-----${unit}`.padStart(ELEVATION_CELLS, ' ');
    }
    const feet = Math.round(Math.round(UnitType.METER.convertTo(facility.altitude, UnitType.FOOT)) / 10) * 10;
    return `${Math.round(unitFormat.altitude(feet))}${unit}`.padStart(ELEVATION_CELLS, ' ');
}

/** The city: the part of the sim's city before ", ", which the state follows (spec section 4) */
function formatCity(facility: AirportFacility): string {
    return convertTextToKLNCharset(Utils.Translate(facility.city.split(', ')[0]));
}

/** HELIPORT, MILITARY or PRIVATE (3-45, 3-46), or blank; the sim marks a heliport by its class (spec section 4) */
function useOf(facility: AirportFacility): string {
    if (facility.airportClass === AirportClass.HeliportOnly) {
        return 'HELIPORT';
    }
    switch (facility.airportPrivateType) {
        case AirportPrivateType.Military:
            return 'MILITARY';
        case AirportPrivateType.Private:
            return 'PRIVATE';
        default:
            return '';
    }
}

type Apt2Children = {
    ident: AirportSelector,
    rank: RankField,
    latitude: TextDisplay,
    longitude: TextDisplay,
    city: TextDisplay,
    region: TextDisplay,
    use: TextDisplay,
    bearing: BearingField,
};

/**
 * APT 2 (3-46, figure 3-139, 3-17 for the bearing line; the KLN 89 trainer, 2026-12-05). Cells of the whole screen:
 *
 * ```
 * | KLIT           |   ident 8-11
 * |   N 34<deg>43.74'  |   10-20, as VOR 1
 * |   W 92<deg>13.47'  |   10-20
 * |>103<deg>To 14.5nm  |   the bearing line (BearingField)
 * ```
 *
 * Without an airport: `- --<deg>--.--'`, `----<deg>--.--'` and `>---<deg>To ----nm`. The cursor stops on the ident's cells
 * and then on the bearing field.
 *
 * **Nearest** (3-46, figure 3-140; the KLN 89 trainer, 2026-12-06; spec of session 7a, section 8.4), while the airport
 * shows with its rank:
 *
 * ```
 * | KLIT  1        |   ident 8-11, the rank 14
 * |LITTLE ROCK     |   the city, 7-20, as on plain APT 1
 * |AR    MILITARY  |   the state, province or country from 7, the use from 13, as on plain APT 1
 * |>103<deg>To 14.5nm  |   the bearing line
 * ```
 *
 * The cursor stops on the ident's cells, on the rank at rank 1 only, and on the bearing field (section 8.5; the
 * trainer). The city is text the cursor skips, as on APT 1. With an ident without a match typed over a nearest airport the
 * three texts are dashes (the trainer, 2026-12-31, #714).
 */
export class Apt2Page extends AptPage {
    readonly pageNumber = 2;
    readonly children: UIElementChildren<Apt2Children>;
    readonly cursorController: CursorController;
    private readonly layout = new NearestLayout(() => this.isNearestShown());

    /**
     * @param props the services
     * @param approval the airport to show for its approval, outside the type's state (WaypointConfirmPage)
     * @param act makes the page an ACT page (ActPage)
     */
    constructor(props: PageProps, approval: AirportFacility | null = null, act: ActContext | null = null) {
        super(props, approval, null, act);
        const bearingTo = props.memory.bearingTo;
        this.children = new UIElementChildren<Apt2Children>({
            ident: this.newSelector(),
            rank: this.newRankField(),
            latitude: new TextDisplay(''),
            longitude: new TextDisplay(''),
            city: new TextDisplay(''),
            region: new TextDisplay(''),
            use: new TextDisplay(''),
            bearing: new BearingField(props, {get: () => bearingTo.apt, set: to => bearingTo.apt = to}, () => this.facility),
        });
        this.cursorController = new CursorController(this.children);
        this.sendVanishedCursorToIdent();
        this.redraw();
    }

    protected selector(): AirportSelector {
        return this.children.get('ident');
    }

    /** The rank is a stop at rank 1 only (3-29; the KLN 89 trainer, 2026-12-06) */
    protected override rankIsStop(): boolean {
        return this.rank() === 1;
    }

    /** The cursor parked on the rank stop follows the nearest airport (3-29; spec of session 7a, section 8.6) */
    protected override followingRankField(): RankField | null {
        return this.children.get('rank');
    }

    render(): VNode {
        const c = this.children;
        const l = this.layout;
        return (
            <pre>
                {this.rowZero(<span>{this.arrowCell()}{c.get('ident').render()}{'  '}{c.get('rank').render()}{' '.repeat(8)}</span>)}{'\n'}
                {l.plain('latitude', ['   ', c.get('latitude').render(), '  '])}
                {l.nearestPart('city', [c.get('city').render(), '  '])}{'\n'}
                {l.plain('longitude', ['   ', c.get('longitude').render(), '  '])}
                {l.nearestPart('region', [c.get('region').render(), '   ', c.get('use').render(), '  '])}{'\n'}
                {c.get('bearing').render()}{'  '}
            </pre>
        );
    }

    protected override redraw(): void {
        this.layout.show();
        const facility = this.facility;
        const c = this.children;
        showPosition(c.get('latitude'), c.get('longitude'), facility);
        c.get('city').text = facility === null ? '-'.repeat(APT1_TEXT_CELLS) : fit(formatCity(facility), APT1_TEXT_CELLS);
        c.get('region').text = facility === null ? '-'.repeat(REGION_CELLS) : fit(regionOrCountryOf(facility), REGION_CELLS);
        c.get('use').text = facility === null ? '-'.repeat(USE_CELLS) : fit(useOf(facility), USE_CELLS);
    }
}

/** The cells of the environment, right aligned to cell 22 */
const ENVIRONMENT_CELLS = 4;
/** The cells of the zone from cell 7, `UTC-06(-05DT)` */
const ZONE_CELLS = 13;
/** The cells of the approach type from cell 7 */
const APPROACH_CELLS = 7;

type Apt3Children = {
    ident: AirportSelector,
    rank: RankField,
    environment: TextDisplay,
    zone: TextDisplay,
    fuel: TextDisplay,
    approach: TextDisplay,
    gps: TextDisplay,
    radar: TextDisplay,
};

/**
 * APT 3 (3-47 to 3-48, figure 3-141; the KLN 89 trainer, 2026-12-05; spec of session 5, section 6). Cells of the whole
 * screen:
 *
 * ```
 * | KLIT       CL C|   ident 8-11, the environment right aligned to 22 (19-22)
 * |UTC-06(-05DT)   |   the zone, 7-19
 * |                |   the fuel: always blank, the sim has no fuel (spec section 4)
 * |ILS      GPS    |   the approaches 7-13, GPS 16-18; (R) never, the sim has no radar (section 4): 20-22 blank
 * ```
 *
 * The environment and the zone come from the sim and stay blank until it has answered. An airspace search that fails,
 * as it does before the boot's NearestUtils.init() has answered, leaves the environment blank; the page asks again at
 * its next airport, or when it is built again. A counter drops the answers, and the errors, for an airport the page no
 * longer shows or of a page left.
 * Without an airport: `----` in 19 to 22, `UTC---(---DT)`, 16 dashes on row 2 and `-------  --- ---` on row 3 (the
 * trainer). The cursor stops on the ident's cells only.
 */
export class Apt3Page extends AptPage {
    readonly pageNumber = 3;
    readonly children: UIElementChildren<Apt3Children>;
    readonly cursorController: CursorController;
    /** Counts the airports the page has asked the sim for, so that an answer for an earlier one changes nothing */
    private loadCount = 0;
    /** The airport the page has asked for last; undefined before the first */
    private loadedFor: AirportFacility | null | undefined = undefined;
    /** The sim's answers for loadedFor; blank until they come */
    private environment = '';
    private zone = '';

    /**
     * @param props the services
     * @param approval the airport to show for its approval, outside the type's state (WaypointConfirmPage)
     * @param act makes the page an ACT page (ActPage)
     */
    constructor(props: PageProps, approval: AirportFacility | null = null, act: ActContext | null = null) {
        super(props, approval, null, act);
        this.children = new UIElementChildren<Apt3Children>({
            ident: this.newSelector(),
            rank: this.newRankField(),
            environment: new TextDisplay(''),
            zone: new TextDisplay(''),
            fuel: new TextDisplay(''),
            approach: new TextDisplay(''),
            gps: new TextDisplay(''),
            radar: new TextDisplay(''),
        });
        this.cursorController = new CursorController(this.children);
        this.redraw();
    }

    protected selector(): AirportSelector {
        return this.children.get('ident');
    }

    render(): VNode {
        const c = this.children;
        return (
            <pre>
                {this.rowZero(<span>{this.arrowCell()}{c.get('ident').render()}{'  '}{c.get('rank').render()}{'    '}{c.get('environment').render()}</span>)}{'\n'}
                {c.get('zone').render()}{'   \n'}
                {c.get('fuel').render()}{'\n'}
                {c.get('approach').render()}{'  '}{c.get('gps').render()}{' '}{c.get('radar').render()}
            </pre>
        );
    }

    protected override redraw(): void {
        const facility = this.facility;
        if (facility !== this.loadedFor) {
            this.askSim(facility);
        }
        const c = this.children;
        if (facility === null) {
            c.get('environment').text = '-'.repeat(ENVIRONMENT_CELLS);
            c.get('zone').text = 'UTC---(---DT)';
            c.get('fuel').text = '-'.repeat(16);
            c.get('approach').text = '-'.repeat(APPROACH_CELLS);
            c.get('gps').text = '---';
            c.get('radar').text = '---';
            return;
        }
        const approaches = approachTexts(facility.approaches);
        c.get('environment').text = this.environment.padStart(ENVIRONMENT_CELLS, ' ');
        c.get('zone').text = this.zone.padEnd(ZONE_CELLS, ' ');
        c.get('fuel').text = ' '.repeat(16);
        c.get('approach').text = approaches.left.padEnd(APPROACH_CELLS, ' ');
        c.get('gps').text = approaches.gps ? 'GPS' : '   ';
        c.get('radar').text = '   ';
    }

    /** Asks the sim for the airport's environment and zone; the answers of an earlier airport are dropped */
    private askSim(facility: AirportFacility | null): void {
        this.loadedFor = facility;
        this.environment = '';
        this.zone = '';
        const count = ++this.loadCount;
        if (facility === null) {
            return;
        }
        //A search that fails has no answer yet: the boundary session has not opened, and the environment stays blank.
        //An error of the page's own code is reported
        const search = this.props.nearestUtils.getAirspacesAt(facility.lat, facility.lon, 100, ENVIRONMENT_BOUNDARY_FLAGS)
            .catch(() => null);
        reportErrors(search.then(airspaces => {
            if (airspaces !== null && count === this.loadCount) {
                this.environment = environmentText(airspaces);
                this.requiresRedraw = true;
            }
        }), this.props.bus);
        const now = this.props.clock.now();
        const zone = Promise.all([
            TimezoneService.getTimezoneInfo(now.getTimestamp(), facility.lat, facility.lon),
            TimezoneService.getTimezoneInfo(longestDay(now, facility.lat).getTimestamp(), facility.lat, facility.lon),
        ]).then(([zoneNow, zoneLongestDay]) => {
            if (count === this.loadCount) {
                this.zone = zoneText(zoneNow, zoneLongestDay);
                this.requiresRedraw = true;
            }
        });
        //A call of an airport the page no longer shows, or of a page left, reports nothing
        reportErrors(zone.catch(error => {
            if (count === this.loadCount) {
                throw error;
            }
        }), this.props.bus);
    }

    /** Leaving the page: the sim's answers that are still to come change nothing and report nothing */
    public override destroy(): void {
        this.loadCount++;
        super.destroy();
    }
}

/**
 * The base of APT 4 and APT 5, whose list of runways or frequencies fills sub-pages (spec of session 5, section 6). The
 * page sets `numPages` from the airport's list in its display tick, as OTH 2 does, and a new airport, also a typed ident
 * without a match, starts at the first sub-page; the page tree controller reads `numPages` and `currentPage` at every
 * step of the inner knob, and the status column the page id's `+` at every tick. Without an airport the page has one
 * sub-page with `No Matching` / `Waypoint` (the trainer, 2026-12-05; also before the list answered, a call)
 */
abstract class AptListPage<R> extends AptPage {
    /** The airport the list was built for; undefined before the first draw */
    private listFor: AirportFacility | null | undefined = undefined;
    /** The list of the airport shown */
    private entries: R[] = [];

    /** How many entries one sub-page shows */
    protected abstract readonly entriesPerSubPage: number;

    /** The airport's list, in the order of the sub-pages */
    protected abstract listOf(facility: AirportFacility): R[];

    /** Draws the entries of the sub-page shown; none for an airport whose list is empty */
    protected abstract drawEntries(entries: R[]): void;

    /** Draws the rows for an ident without a match, or before the list answered */
    protected abstract drawNoMatch(): void;

    /**
     * Entered from the page after it before its list has the airport: the page tree builds it before the page left gives
     * up its ident without a match (WaypointPage.destroy), so the airport comes only at the next draw, and then its
     * last sub-page shows, as it does when the airport was there already. Only that next draw: an airport that comes
     * later, by a click, starts at the first sub-page
     */
    private lastForNextAirport = false;

    public override showLastPage(): void {
        super.showLastPage();
        this.lastForNextAirport = this.facility === null || this.facility !== this.listFor;
    }

    protected override redraw(): void {
        const facility = this.facility;
        if (facility !== this.listFor) {
            this.listFor = facility;
            this.entries = facility === null ? [] : this.listOf(facility);
            this.numPages = Math.max(1, Math.ceil(this.entries.length / this.entriesPerSubPage));
            this.currentPage = this.lastForNextAirport && facility !== null ? this.numPages - 1 : 0;
        }
        this.lastForNextAirport = false;
        if (facility === null) {
            this.drawNoMatch();
            return;
        }
        const first = this.currentPage * this.entriesPerSubPage;
        this.drawEntries(this.entries.slice(first, first + this.entriesPerSubPage));
    }
}

type Apt4Children = {
    ident: AirportSelector,
    rank: RankField,
    designation: TextDisplay,
    row1: TextDisplay,
    row2: TextDisplay,
    row3: TextDisplay,
};

/**
 * APT 4 (3-48 to 3-49, figure 3-142; the video at 07:28; the KLN 89 trainer, 2026-12-05). Cells of the whole screen:
 *
 * ```
 * | KORD    14R/32L|   ident 8-11, the first runway's designation 16-22
 * |13000ft  HRD L  |   the length right aligned to 11, ft or m from 12; surface 16-18; lighting 20-22
 * |         09R/27L|   the second runway
 * |10141ft  HRD L  |
 * ```
 *
 * Every runway, longest first, two per sub-page: the guide (3-48) says up to five, the trainer lists all seven of KORD
 * on four sub-pages, and the trainer wins (the maintainer, 2026-12-05). A runway numbered by true heading has the small
 * t in place of the `/` (3-48), by the variation of the unit's model at the runway (AirportRows.runwayRows). An airport
 * without runways shows `*No Runway Data` on row 1 (3-48; the row is a call). The cursor stops on the ident's cells only.
 */
export class Apt4Page extends AptListPage<RunwayRows> {
    readonly pageNumber = 4;
    readonly children: UIElementChildren<Apt4Children>;
    readonly cursorController: CursorController;
    protected readonly entriesPerSubPage = 2;

    /**
     * @param props the services
     * @param approval the airport to show for its approval, outside the type's state (WaypointConfirmPage)
     * @param act makes the page an ACT page (ActPage)
     */
    constructor(props: PageProps, approval: AirportFacility | null = null, act: ActContext | null = null) {
        super(props, approval, null, act);
        this.children = new UIElementChildren<Apt4Children>({
            ident: this.newSelector(),
            rank: this.newRankField(),
            designation: new TextDisplay(''),
            row1: new TextDisplay(''),
            row2: new TextDisplay(''),
            row3: new TextDisplay(''),
        });
        this.cursorController = new CursorController(this.children);
        this.redraw();
    }

    protected selector(): AirportSelector {
        return this.children.get('ident');
    }

    render(): VNode {
        const c = this.children;
        return (
            <pre>
                {this.rowZero(<span>{this.arrowCell()}{c.get('ident').render()}{'  '}{c.get('rank').render()}{' '}{c.get('designation').render()}</span>)}{'\n'}
                {c.get('row1').render()}{'\n'}
                {c.get('row2').render()}{'\n'}
                {c.get('row3').render()}
            </pre>
        );
    }

    protected listOf(facility: AirportFacility): RunwayRows[] {
        return runwayRows(facility, this.props.unitFormat, runwayMagvar);
    }

    protected drawEntries(entries: RunwayRows[]): void {
        const c = this.children;
        const [first, second] = entries;
        if (first === undefined) {
            c.get('designation').text = ' '.repeat(7);
            c.get('row1').text = NO_RUNWAY_DATA;
            c.get('row2').text = BLANK_ROW;
            c.get('row3').text = BLANK_ROW;
            return;
        }
        c.get('designation').text = first.designation;
        c.get('row1').text = first.details;
        c.get('row2').text = second === undefined ? BLANK_ROW : ' '.repeat(9) + second.designation;
        c.get('row3').text = second === undefined ? BLANK_ROW : second.details;
    }

    protected drawNoMatch(): void {
        const c = this.children;
        c.get('designation').text = ' '.repeat(7);
        c.get('row1').text = NO_MATCH_ROWS[0];
        c.get('row2').text = NO_MATCH_ROWS[1];
        c.get('row3').text = BLANK_ROW;
    }
}

type Apt5Children = {
    ident: AirportSelector,
    rank: RankField,
    row1: TextDisplay,
    row2: TextDisplay,
    row3: TextDisplay,
};

/**
 * APT 5 (3-49 to 3-50, figure 3-143; the video at 07:40 to 08:10; the KLN 89 trainer, 2026-12-05). Cells of the whole
 * screen:
 *
 * ```
 * | KLIT           |   ident 8-11
 * |ATIS   125.65   |   the type 7-10, the frequency 14-19
 * |PTAX   118.95   |
 * |GRND   121.90   |
 * ```
 *
 * Three frequencies per sub-page, in the sim's order (AirportRows.frequencyRows). The trainer's part-time `*` in cell 11
 * and the sector and use texts on a row of their own are not shown: the sim has neither (spec section 4). An airport
 * without comm frequencies shows a three-line notice, as the trainer and its program do (NO_COMM_ROWS; the KLN 89
 * trainer, 2026-12-13, #598). The cursor stops on the ident's cells only.
 */
export class Apt5Page extends AptListPage<string> {
    readonly pageNumber = 5;
    readonly children: UIElementChildren<Apt5Children>;
    readonly cursorController: CursorController;
    protected readonly entriesPerSubPage = 3;

    /**
     * @param props the services
     * @param approval the airport to show for its approval, outside the type's state (WaypointConfirmPage)
     * @param act makes the page an ACT page (ActPage)
     */
    constructor(props: PageProps, approval: AirportFacility | null = null, act: ActContext | null = null) {
        super(props, approval, null, act);
        this.children = new UIElementChildren<Apt5Children>({
            ident: this.newSelector(),
            rank: this.newRankField(),
            row1: new TextDisplay(''),
            row2: new TextDisplay(''),
            row3: new TextDisplay(''),
        });
        this.cursorController = new CursorController(this.children);
        this.redraw();
    }

    protected selector(): AirportSelector {
        return this.children.get('ident');
    }

    render(): VNode {
        const c = this.children;
        return (
            <pre>
                {this.rowZero(<span>{this.arrowCell()}{c.get('ident').render()}{'  '}{c.get('rank').render()}{' '.repeat(8)}</span>)}{'\n'}
                {c.get('row1').render()}{'\n'}
                {c.get('row2').render()}{'\n'}
                {c.get('row3').render()}
            </pre>
        );
    }

    protected listOf(facility: AirportFacility): string[] {
        return frequencyRows(facility);
    }

    protected drawEntries(entries: string[]): void {
        const c = this.children;
        if (entries.length === 0) {
            c.get('row1').text = NO_COMM_ROWS[0];
            c.get('row2').text = NO_COMM_ROWS[1];
            c.get('row3').text = NO_COMM_ROWS[2];
            return;
        }
        c.get('row1').text = entries[0] ?? BLANK_ROW;
        c.get('row2').text = entries[1] ?? BLANK_ROW;
        c.get('row3').text = entries[2] ?? BLANK_ROW;
    }

    protected drawNoMatch(): void {
        const c = this.children;
        c.get('row1').text = NO_MATCH_ROWS[0];
        c.get('row2').text = NO_MATCH_ROWS[1];
        c.get('row3').text = BLANK_ROW;
    }
}

type Apt6Children = {
    ident: AirportSelector,
    rank: RankField,
    line1: RemarkEditor,
    line2: RemarkEditor,
    line3: RemarkEditor,
};

/**
 * APT 6 (3-50 to 3-51, figures 3-145 to 3-149; the KLN 89 trainer, 2026-12-05; spec of session 5, sections 6 and 8).
 * The remark lines are RemarkRows, which USR 3 shares. Cells of the whole screen:
 *
 * ```
 * | KLIT           |   ident 8-11
 * |  [Remarks]     |   without a remark: [Remarks] 9-17; with one, its three lines of 16 cells, 7-22
 * |                |
 * |                |
 * ```
 *
 * - The cursor stops on the ident's cells, then on each line as one field (RemarkEditor), all three also while
 *   `[Remarks]` shows, which the cursor underlines with the rest of row 1 (a call); the outer knob stops at line 3.
 * - ENT stores the line at once and the cursor moves to the next line; on line 3 it stays. A remark whose lines are all
 *   blank stays stored and shows blank lines, not `[Remarks]` (#567); only the list of OTH 5 deletes it (session 6).
 * - A new airport's remark when the store holds 100 is refused: the scratchpad shows `Remrks` / `Full` (appendix C),
 *   and the line shows what it showed before and keeps the cursor (a call).
 * - An open line is dropped, unsaved, when the airport changes under it (a late answer of a click or a scan step); a
 *   power-off drops it with the page.
 * - Without an airport the page shows `No Matching` / `Waypoint` as APT 4 and 5 do, and the lines are no cursor stops.
 */
export class Apt6Page extends AptPage {
    readonly pageNumber = 6;
    readonly children: UIElementChildren<Apt6Children>;
    readonly cursorController: CursorController;
    private readonly remarkRows: RemarkRows;

    /**
     * @param props the services
     * @param approval the airport to show for its approval, outside the type's state (WaypointConfirmPage)
     * @param act makes the page an ACT page (ActPage)
     */
    constructor(props: PageProps, approval: AirportFacility | null = null, act: ActContext | null = null) {
        super(props, approval, null, act);
        this.remarkRows = new RemarkRows(props, () => this.facility);
        const [line1, line2, line3] = this.remarkRows.lines();
        this.children = new UIElementChildren<Apt6Children>({
            ident: this.newSelector(),
            rank: this.newRankField(),
            line1,
            line2,
            line3,
        });
        this.cursorController = new CursorController(this.children);
        this.redraw();
    }

    protected selector(): AirportSelector {
        return this.children.get('ident');
    }

    render(): VNode {
        const c = this.children;
        return (
            <pre>
                {this.rowZero(<span>{this.arrowCell()}{c.get('ident').render()}{'  '}{c.get('rank').render()}{' '.repeat(8)}</span>)}{'\n'}
                {c.get('line1').render()}{'\n'}
                {c.get('line2').render()}{'\n'}
                {c.get('line3').render()}
            </pre>
        );
    }

    /**
     * A new airport drops an open line: nothing half typed is stored for either airport. An ident without a match (a
     * click's late answer) leaves no line to edit: the cursor on a line goes to the first ident cell, where it lands at
     * CRSR (the KLN 89 trainer, 2026-12-05), and not to the last cell, as the cursor's rule for a field gone would put it
     */
    protected override changeFacility(facility: AirportFacility | null, ident: string): void {
        this.remarkRows.dropOpenLines();
        if (facility === null && this.remarkRows.lines().some(line => line.isFocused)) {
            this.cursorController.focusField(this.selector().cell(0));
        }
        super.changeFacility(facility, ident);
    }

    protected override redraw(): void {
        this.remarkRows.setReadonly(this.facility === null);
    }
}
