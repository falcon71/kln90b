import {ComponentProps, FSComponent, VNode} from '@microsoft/msfs-sdk';
import {FourLinePage} from '../../src/pages/FourLinePage';
import {NO_CHILDREN, PageProps, UIElementChildren} from '../../src/pages/Page';
import {CursorController, Field, NO_CURSOR_CONTROLLER} from '../../src/pages/CursorController';
import {CyclicField} from '../../src/controls/selects/CyclicField';
import {TextDisplay} from '../../src/controls/displays/TextDisplay';
import {Button} from '../../src/controls/Button';
import {FullScreenPage} from '../../src/pages/FullScreenPage';
import {KLN89BCore, PropsReadyEvent} from '../../src/KLN89BCore';
import {MainPage} from '../../src/pages/MainPage';
import {COLUMNS, PAGE_COLUMNS} from '../../src/Screen';
import {BootOptions, bootUnit, HeadlessUnit} from './boot';
import {CalendarDate, DateEditor} from '../../src/controls/editors/DateEditor';
import {TimeEditor} from '../../src/controls/editors/TimeEditor';
import {LatitudeEditor} from '../../src/controls/editors/LatitudeEditor';
import {LongitudeEditor} from '../../src/controls/editors/LongitudeEditor';
import {OffsetEditor} from '../../src/controls/editors/OffsetEditor';
import {ZoneSelect} from '../../src/controls/selects/ZoneSelect';
import {RadialEditor} from '../../src/controls/editors/RadialEditor';
import {DistanceEditor} from '../../src/controls/editors/DistanceEditor';

// Pages for the tests of the page area, outside the page tree. A file of .ts without JSX: the pages build their
// elements with FSComponent.buildComponent, as the JSX of the units compiles to

/** Presses the keys in turn, a display tick after each, the last one included */
export function pressKeys(...names: ('msg' | 'nrst' | 'directTo' | 'clr' | 'crsr' | 'alt')[]): (unit: HeadlessUnit) => Promise<void> {
    return async unit => {
        for (const name of names) {
            unit.panel[name]();
            await unit.ticks();
        }
    };
}

/**
 * The keys that cover a page of the page tree with another one and uncover it again, to the first display tick that shows
 * it. For D-> the Direct To page needs a default, which the first CLR blanks and the second one leaves the page with
 */
export const COVERS: readonly { name: string, cover: (unit: HeadlessUnit) => Promise<void> }[] = [
    {name: 'MSG MSG', cover: pressKeys('msg', 'msg')},
    {name: 'NRST NRST', cover: pressKeys('nrst', 'nrst')},
    {name: 'NRST CLR', cover: pressKeys('nrst', 'clr')},
    {name: 'D-> CLR CLR', cover: pressKeys('directTo', 'clr', 'clr')},
    {name: 'D-> MSG MSG', cover: pressKeys('directTo', 'msg', 'msg')},
    {name: 'D-> NRST NRST', cover: pressKeys('directTo', 'nrst', 'nrst')},
    {name: 'ALT ALT ALT', cover: pressKeys('alt', 'alt', 'alt')},
];

/** The time from a power-on by the knob to the Self Test page, in ms: the end of the start-up (StartupTiming.ts) */
export const START_UP_MS = 24340;

/** Boots a unit and returns it with the props the core published, from which a test builds its pages */
async function bootWithProps(options: BootOptions): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    let props: PageProps | undefined;
    const unit = await bootUnit({
        ...options,
        beforeInit: (core: KLN89BCore) => {
            core.bus.getSubscriber<PropsReadyEvent>().on('propsReady').handle(p => props = p);
            options.beforeInit?.(core);
        },
    });
    return {unit, props: props!};
}

/**
 * Where poweredUnit and startedUnit put the aircraft, and the last position they store: any place works on the frozen
 * sky of the tests, this is the KLN 90B harness's
 */
export const HOME = {lat: 47, lon: 8};

/**
 * NAV 1 with nothing active, the four rows of its page area (Nav1Page): blank, the indicator's FLAG, the dashed DTK and
 * TK, the dashed bearing and ETE. The page every power-on shows first
 */
export const NAV1_EMPTY: readonly string[] = [
    ' '.repeat(16),
    '>  \uE030\uE030F\uE030L A\uE031G\uE031\uE031  ',
    'DTK ---\u00B0 TK ---\u00B0',
    '>---\u00B0To    --:--',
];

/**
 * The screen of a powered unit at NAV 1 with nothing active: the status column with the groundspeed in row 1, which
 * NAV 1 shows, and the page area
 * @param groundspeed the six cells of row 1: `   0kt` with a fix at rest, `  --kt` without a fix
 */
export function nav1Frame(groundspeed: string): string[] {
    return [`--.-nm|${NAV1_EMPTY[0]}`, `${groundspeed}|${NAV1_EMPTY[1]}`, `   Leg|${NAV1_EMPTY[2]}`, `NAV 1 |${NAV1_EMPTY[3]}`];
}

/**
 * The receiver's memory of a warm start: the aircraft at HOME, stored there, and a current almanac. The start is warm
 * only with the stored fastGpsAcquisition at Real; the default, Fast, makes every power-on a hot start
 */
const WARM: BootOptions = {position: HOME, almanac: true};

/**
 * Boots a unit with the engine running, which powers it on with the frame at NAV 1 and no start-up, waits one display
 * tick, and returns it with the props the core published. The receiver has its fix: the forced acquisition of the
 * engine-running start runs once the ephemeris is loaded, within that tick, and before any calculation tick. By default
 * the aircraft is at HOME with a stored position there and a current almanac
 */
export async function poweredUnit(options: BootOptions = {}): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const booted = await bootWithProps({...WARM, ...options, engineRunning: true});
    await booted.unit.ticks();
    return booted;
}

/**
 * A powered unit as poweredUnit gives it, whose receiver then loses its fix and its memory: the almanac and the ephemeris
 * are erased and the search starts again from the stored position, an almanac search of many minutes. The stored
 * fastGpsAcquisition is Real unless the test gives it, so that a power cycle does not bring the fix back. For the tests of what a unit without a fix does at the frame. The clock is the receiver's as the fix left
 * it, the sim's time: a test that needs another time sets it. Returns before the first calculation tick
 */
export async function poweredUnitWithoutFix(options: BootOptions = {}): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const booted = await poweredUnit({fastGps: false, ...options});
    loseFix(booted.props);
    return booted;
}

/**
 * Takes the receiver's fix away at once: the receiver is reset, its almanac and ephemeris are erased and its search
 * starts again from the stored position, an almanac search of many minutes
 * @throws Error if the receiver still has its fix
 */
export function loseFix(props: PageProps): void {
    const gps = props.gps;
    gps.reset();
    gps.gpsSatComputer.eraseAlamanac();
    gps.gpsSatComputer.eraseCachedEphemeris();
    gps.search.start(gps.coords);
    if (gps.isValid()) {
        throw new Error('loseFix: the receiver still has its fix');
    }
}

/**
 * Boots a unit that is off, powers it on by the knob and runs the start-up to its end: the unit shows the Self Test
 * page over the hidden frame. By default the aircraft is at HOME with a stored position there and a current almanac:
 * the receiver searches warm and has no fix yet
 */
export async function startedUnit(options: BootOptions = {}): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const booted = await bootWithProps({...WARM, ...options, engineRunning: false});
    booted.unit.panel.power();
    await booted.unit.advance(START_UP_MS);
    return booted;
}

/**
 * Turns a powered unit off and on by the knob, runs the start-up and closes the start-up pages with ENT, then waits one
 * display tick: the unit shows the frame at its first page (NAV 1, or APT 5 of an airport with comm frequencies that was
 * active at the power-off), as after a power-on
 * @param offMs how long the unit stays off on the fake clock, between the two presses of the knob. Default 0
 */
export async function powerCycleToFrame(unit: HeadlessUnit, offMs: number = 0): Promise<void> {
    unit.panel.power();
    if (offMs > 0) {
        await unit.advance(offMs);
    }
    unit.panel.power();
    await unit.advance(START_UP_MS);
    // One ENT per start-up page: Self Test, Initialization, then Data Base (the approval of the panel.xml is not VFR)
    for (let page = 0; page < 3; page++) {
        unit.panel.ent();
        await unit.ticks();
    }
}

/** A push of the button, and a display tick */
export async function press(unit: HeadlessUnit, key: 'clr' | 'ent' | 'crsr'): Promise<void> {
    unit.panel[key]();
    await unit.ticks();
}

/** Status rows 2 and 3, cells 0 to 5: the scratchpad */
export function scratchpad(unit: HeadlessUnit): string[] {
    return unit.screen.text().slice(2).map(row => row.substring(0, 6));
}

/** Status row 3, cells 0 to 5: the page's name, or what stands in its place */
export function pageId(unit: HeadlessUnit): string {
    return unit.screen.text()[3].substring(0, 6);
}

/** The main page of a powered unit */
export function mainPage(unit: HeadlessUnit): MainPage {
    const main = unit.core.pageManager.getMainPage();
    if (main === null) {
        throw new Error('mainPage: the unit is off');
    }
    return main;
}

/**
 * Pushes a page over the page shown and waits one display tick, so that the page shows. A page outside the page tree
 * is shown by pushing it: the base page is always a page of the tree
 */
export async function showTestPage(unit: HeadlessUnit, page: FourLinePage): Promise<void> {
    mainPage(unit).pushPage(page);
    await unit.ticks();
}

/** Pushes a full-screen page over the frame and waits one display tick, so that the page shows */
export async function showOverlayTestPage(unit: HeadlessUnit, page: FullScreenPage): Promise<void> {
    mainPage(unit).pushOverlayPage(page);
    await unit.ticks();
}

/** The cells after an element of the given width in a row of the page area */
function rest(width: number): string {
    return ' '.repeat(PAGE_COLUMNS - width);
}

/** The rows of a page: elements and strings, joined into one <pre> */
function pre(...content: (VNode | string)[]): VNode {
    return FSComponent.buildComponent('pre', null, ...content)!;
}

/**
 * A page with fields of every kind, one per row: a cyclic field; a text display and a readonly button, neither of which
 * the cursor takes; and two buttons. The buttons call {@link onEnter} with their number, 1 or 2
 */
export class FieldsTestPage extends FourLinePage {
    readonly pageType = 'OTH';
    readonly pageNumber = 1;
    readonly children: UIElementChildren<{ cyclic: CyclicField, text: TextDisplay, locked: Button, button1: Button, button2: Button }>;
    readonly cursorController: CursorController;
    /** What ENT on a button does; a test replaces it */
    public onEnter: (button: number) => void = () => undefined;
    /** The choice of the cyclic field */
    public choice = 0;

    constructor(props: PageProps) {
        super(props);
        this.children = new UIElementChildren({
            cyclic: new CyclicField(['One', 'Two'], 0, index => this.choice = index),
            text: new TextDisplay('Text'),
            locked: new Button('Locked', () => this.onEnter(0)),
            button1: new Button('Button 1', () => this.onEnter(1)),
            button2: new Button('Button 2', () => this.onEnter(2)),
        });
        this.children.get('locked').isReadonly = true;
        this.cursorController = new CursorController(this.children);
    }

    render(): VNode {
        return pre(
            this.children.get('cyclic').render(), `${rest(4)}\n`,
            this.children.get('text').render(), ' ', this.children.get('locked').render(), `${rest(11)}\n`,
            this.children.get('button1').render(), `${rest(8)}\n`,
            this.children.get('button2').render(), rest(8),
        );
    }
}

/** The texts of {@link PlaceholderTestPage}'s field, as wide as the longer: the page shows the first at the start */
const PLACEHOLDER_TEXTS = ['Not built yet', 'Session 20   '];

/**
 * The page every slot of the page tree had until its session built it, outside the tree since session 20 built the last
 * one (APT 7), for the generic tests of the cursor and the page stacks: blank rows and one cyclic field in row 2,
 * `>Not built yet` or after CLR `>Session 20` (3-17 for the cyclic field), the choice the page's own. Its page id is
 * `APT 1`, so that the bar stands over APT, as it did over the placeholder of APT 7
 */
export class PlaceholderTestPage extends FourLinePage {
    readonly pageType = 'APT';
    readonly pageNumber = 1;
    readonly children: UIElementChildren<{ field: CyclicField }>;
    readonly cursorController: CursorController;
    /** The choice of the field */
    public choice = 0;

    constructor(props: PageProps) {
        super(props);
        this.children = new UIElementChildren({
            field: new CyclicField(PLACEHOLDER_TEXTS, 0, index => this.choice = index),
        });
        this.cursorController = new CursorController(this.children);
    }

    render(): VNode {
        return pre(
            `${rest(0)}\n${rest(0)}\n`,
            this.children.get('field').render(), `${rest(14)}\n`,
            rest(0),
        );
    }
}

/** A button that records the turns of the inner knob it gets, and takes them */
export class InnerKnobButton extends Button {
    /** +1 for a clockwise click, -1 for a counterclockwise one */
    public readonly turns: number[] = [];

    override innerLeft(): boolean {
        this.turns.push(-1);
        return true;
    }

    override innerRight(): boolean {
        this.turns.push(1);
        return true;
    }
}

/** A page of two screens with a scan handler that records its calls, and one field that records the inner knob */
export class ScanTestPage extends FourLinePage {
    readonly pageType = 'VOR';
    readonly pageNumber = 1;
    readonly children: UIElementChildren<{ field: InnerKnobButton }>;
    readonly cursorController: CursorController;
    override numPages = 2;
    /** +1 for a clockwise click of the pulled knob, -1 for a counterclockwise one */
    public readonly scans: number[] = [];
    /** `pulled` or `pushed` for each call of scanPulled and scanPushed, with the knob's position the hardware had then */
    public readonly knob: string[] = [];
    /** For each call of shownAgain, the number of scans the page had taken before it */
    public readonly shownAgainAt: number[] = [];
    /** For each call of uncovered, the number of scans the page had taken before it */
    public readonly uncoveredAt: number[] = [];

    constructor(props: PageProps) {
        super(props);
        this.children = new UIElementChildren({field: new InnerKnobButton('Field', () => undefined)});
        this.cursorController = new CursorController(this.children);
    }

    public override scanPulled(): void {
        this.knob.push(`pulled ${this.props.hardware.isScanPulled}`);
    }

    public override scanPushed(): void {
        this.knob.push(`pushed ${this.props.hardware.isScanPulled}`);
    }

    public override shownAgain(): void {
        this.shownAgainAt.push(this.scans.length);
    }

    public override uncovered(): void {
        this.uncoveredAt.push(this.scans.length);
    }

    /** Scans with the cursor off; with the cursor on it refuses, as a page without a scan of its own there */
    public override scanLeft(): boolean {
        return this.scan(-1);
    }

    public override scanRight(): boolean {
        return this.scan(1);
    }

    private scan(direction: number): boolean {
        if (this.isCursorActive()) {
            return false;
        }
        this.scans.push(direction);
        return true;
    }

    render(): VNode {
        return pre(this.children.get('field').render(), rest(5));
    }
}

/**
 * A page with one button that does not take the mode field of the status column as a cursor stop
 * (FourLinePage.hasModeStop), as the Direct To page (design of session 13, section 8.2)
 */
export class NoModeStopTestPage extends FourLinePage {
    readonly pageType = 'NAV';
    readonly pageNumber = 3;
    readonly children: UIElementChildren<{ button: Button }>;
    readonly cursorController: CursorController;

    constructor(props: PageProps) {
        super(props);
        this.children = new UIElementChildren({button: new Button('Button', () => undefined)});
        this.cursorController = new CursorController(this.children);
    }

    public override hasModeStop(): boolean {
        return false;
    }

    render(): VNode {
        return pre(this.children.get('button').render(), rest(6));
    }
}

/**
 * A page without a field and without the stop at the mode field of the frame, as the approval of a waypoint
 * (FourLinePage.hasModeStop; design of session 13, section 8.2): it has no cursor
 */
export class NoFieldTestPage extends FourLinePage {
    readonly pageType = 'CAL';
    readonly pageNumber = 1;
    readonly children = NO_CHILDREN;
    readonly cursorController = NO_CURSOR_CONTROLLER;

    public override hasModeStop(): boolean {
        return false;
    }

    render(): VNode {
        return pre(`No field${rest(8)}`);
    }
}

/** A page of three screens, as number 4 of APT, so that its page id has the "+" (3-11) */
export class ScreensTestPage extends FourLinePage {
    readonly pageType = 'APT';
    readonly pageNumber = 4;
    readonly children = NO_CHILDREN;
    readonly cursorController = new CursorController(NO_CHILDREN);
    override numPages = 3;

    render(): VNode {
        return pre(`Screens${rest(7)}`);
    }
}

/** A page with a row of its own in the status column, and one button so that the cursor can be on */
export class StatusRowTestPage extends FourLinePage {
    readonly pageType = 'NAV';
    readonly pageNumber = 4;
    readonly children: UIElementChildren<{ button: Button }>;
    readonly cursorController: CursorController;

    constructor(props: PageProps) {
        super(props);
        this.children = new UIElementChildren({button: new Button('Button', () => undefined)});
        this.cursorController = new CursorController(this.children);
    }

    public override statusRow(): string | null {
        return 'DTK123';
    }

    render(): VNode {
        return pre(this.children.get('button').render(), rest(6));
    }
}

/**
 * A page that lends a field to row 3 of the status column, as NAV 4 does (design of session 12, section 8.6): a cyclic
 * field `>One  ` / `>Two  ` after a button in the page area. The field is the page's child after the button, so the
 * cursor reaches it from the button by the outer knob clockwise; the page does not render it, the status column does
 */
export class StatusFieldTestPage extends FourLinePage {
    readonly pageType = 'NAV';
    readonly pageNumber = 4;
    readonly children: UIElementChildren<{ button: Button, row3: CyclicField }>;
    readonly cursorController: CursorController;
    /** The choice of the field */
    public choice = 0;

    constructor(props: PageProps) {
        super(props);
        this.children = new UIElementChildren({
            button: new Button('Button', () => undefined),
            row3: new CyclicField(['One  ', 'Two  '], 0, index => this.choice = index),
        });
        this.cursorController = new CursorController(this.children);
    }

    public override statusRowField(): Field | null {
        return this.children.get('row3');
    }

    render(): VNode {
        return pre(this.children.get('button').render(), rest(6));
    }
}

/**
 * A page with text on the shifted grid of the map (design of session 12, section 7), as NAV 4 has it: nothing in the
 * page area, `Range` from cell 7 of shifted row 3 and `Id` from cell 17 of shifted row 0
 */
export class MapGridTestPage extends FourLinePage {
    readonly pageType = 'NAV';
    readonly pageNumber = 4;
    readonly children = NO_CHILDREN;
    readonly cursorController = new CursorController(NO_CHILDREN);

    public override hasPageBar(): boolean {
        return false;
    }

    render(): VNode {
        return pre();
    }

    public override renderMapLayer(): VNode | null {
        // The attributes as the JSX of a page passes them
        const shifted = (row: string, column: string, text: string) => FSComponent.buildComponent('pre',
            {'data-grid': 'map', 'data-row': row, 'data-column': column} as unknown as ComponentProps, text);
        return FSComponent.buildComponent('div', null, shifted('3', '7', 'Range'), shifted('0', '17', 'Id'))!;
    }
}

/** A page that says it shows the active waypoint's ident, as NAV 1 does: the status column shows the groundspeed */
export class ActiveWaypointTestPage extends FourLinePage {
    readonly pageType = 'NAV';
    readonly pageNumber = 1;
    readonly children = NO_CHILDREN;
    readonly cursorController = new CursorController(NO_CHILDREN);

    public override showsActiveWaypoint(): boolean {
        return true;
    }

    render(): VNode {
        return pre(`Active wpt${rest(10)}`);
    }
}

/** A page of a type that has a bar, which says it shows none */
export class NoBarTestPage extends FourLinePage {
    readonly pageType = 'NAV';
    readonly pageNumber = 3;
    readonly children = NO_CHILDREN;
    readonly cursorController = new CursorController(NO_CHILDREN);

    public override hasPageBar(): boolean {
        return false;
    }

    render(): VNode {
        return pre(`No bar${rest(6)}`);
    }
}

/** A page without a field that takes the inner knob with the cursor off, and records the turns */
export class InnerKnobTestPage extends FourLinePage {
    readonly pageType = 'INT';
    readonly pageNumber = 2;
    readonly children = NO_CHILDREN;
    readonly cursorController = new CursorController(NO_CHILDREN);
    /** +1 for a clockwise click, -1 for a counterclockwise one */
    public readonly turns: number[] = [];

    public override innerLeft(): boolean {
        this.turns.push(-1);
        return true;
    }

    public override innerRight(): boolean {
        this.turns.push(1);
        return true;
    }

    render(): VNode {
        return pre(`Inner knob${rest(10)}`);
    }
}

/** The four rows of {@link FullScreenTestPage}; the button stands in row 3 after "Press " */
export const FULL_SCREEN_ROWS = [
    'Full screen test page A',
    '                       ',
    'Press Button           ',
    'Z                     Z',
];

/** A page over the whole screen, 23 cells by 4 rows, with one button in row 3 */
export class FullScreenTestPage extends FullScreenPage {
    readonly children: UIElementChildren<{ button: Button }>;
    readonly cursorController: CursorController;

    constructor(props: PageProps) {
        super(props);
        this.children = new UIElementChildren({button: new Button('Button', () => undefined)});
        this.cursorController = new CursorController(this.children);
    }

    render(): VNode {
        return pre(
            `${FULL_SCREEN_ROWS[0]}
${FULL_SCREEN_ROWS[1]}
Press `,
            this.children.get('button').render(),
            `${' '.repeat(COLUMNS - 12)}
${FULL_SCREEN_ROWS[3]}`,
        );
    }
}

/**
 * A page over the whole screen with fields: a cyclic field in row 1 and two buttons in rows 2 and 3. The buttons call
 * {@link onEnter} with their number, and the pulled knob with the cursor off is recorded
 */
export class FullScreenFieldsTestPage extends FullScreenPage {
    readonly children: UIElementChildren<{ cyclic: CyclicField, button1: Button, button2: Button }>;
    readonly cursorController: CursorController;
    /** The buttons whose ENT was pressed, by their number */
    public readonly entered: number[] = [];
    /** +1 for a clockwise click of the pulled knob, -1 for a counterclockwise one */
    public readonly scans: number[] = [];

    constructor(props: PageProps) {
        super(props);
        this.children = new UIElementChildren({
            cyclic: new CyclicField(['One', 'Two'], 0, () => undefined),
            button1: new Button('Button 1', () => this.entered.push(1)),
            button2: new Button('Button 2', () => this.entered.push(2)),
        });
        this.cursorController = new CursorController(this.children);
    }

    public override scanLeft(): boolean {
        this.scans.push(-1);
        return true;
    }

    public override scanRight(): boolean {
        this.scans.push(1);
        return true;
    }

    render(): VNode {
        const rest = (width: number) => ' '.repeat(COLUMNS - width);
        return pre(
            this.children.get('cyclic').render(), `${rest(4)}\n`,
            this.children.get('button1').render(), `${rest(8)}\n`,
            this.children.get('button2').render(), `${rest(8)}\n`,
            rest(0),
        );
    }
}

/** A page over the whole screen with a cyclic field in row 0 that has the cursor from the start, before any render */
export class CursorOnCyclicTestPage extends FullScreenPage {
    readonly children: UIElementChildren<{ cyclic: CyclicField }>;
    readonly cursorController: CursorController;

    constructor(props: PageProps) {
        super(props);
        this.children = new UIElementChildren({cyclic: new CyclicField(['One', 'Two'], 0, () => undefined)});
        this.cursorController = new CursorController(this.children);
        this.cursorController.setCursorActive(true);
    }

    render(): VNode {
        return pre(this.children.get('cyclic').render(), ' '.repeat(COLUMNS - 4));
    }
}

/**
 * A page over the whole screen with one editor of each kind and the zone select, wired as the Initialization page
 * wires them: the date and the time are the clock's in the zone, and an entry sets the clock.
 *
 * ```
 * row 0  |04 DEC 26 2252 UTC     |   date 0-8, time 10-13, zone 15-17
 * row 1  |N 42<deg>56.92'            |   latitude 0-10
 * row 2  |W 89<deg>55.09'            |   longitude 0-10
 * row 3  |+00:00                 |   offset 0-5
 * ```
 *
 * The cursor is off when the page appears; CRSR puts it on the date.
 */
export class EditorsTestPage extends FullScreenPage {
    readonly children: UIElementChildren<{
        date: DateEditor, time: TimeEditor, zone: ZoneSelect, latitude: LatitudeEditor, longitude: LongitudeEditor,
        offset: OffsetEditor
    }>;
    readonly cursorController: CursorController;
    /** The values of the coordinates and the offset, which their editors show and set; a null coordinate is not entered */
    public latitude: number | null = 42 + 56.92 / 60;
    public longitude: number | null = -(89 + 55.09 / 60);
    public offset = 0;
    /** Every date the date editor passed on, and how often it found an invalid date */
    public readonly dates: CalendarDate[] = [];
    public invalidDates = 0;

    constructor(props: PageProps) {
        super(props);
        const zoneNow = () => props.timezones.toZone(props.clock.now());
        this.children = new UIElementChildren({
            date: new DateEditor(zoneNow, date => {
                this.dates.push(date);
                props.clock.set(props.timezones.withZoneDate(props.clock.now(), date.year, date.month, date.day));
            }),
            time: new TimeEditor(zoneNow, (hours, minutes) => props.clock.set(props.timezones.withZoneTime(props.clock.now(), hours, minutes))),
            zone: new ZoneSelect(props.timezones),
            latitude: new LatitudeEditor(() => this.latitude, value => {
                this.latitude = value;
            }),
            longitude: new LongitudeEditor(() => this.longitude, value => {
                this.longitude = value;
            }),
            offset: new OffsetEditor(() => this.offset, value => this.offset = value),
        });
        this.children.get('date').onInvalid = () => this.invalidDates++;
        this.cursorController = new CursorController(this.children);
    }

    render(): VNode {
        const c = this.children;
        return pre(
            c.get('date').render(), ' ', c.get('time').render(), ' ', c.get('zone').render(), `${' '.repeat(5)}\n`,
            c.get('latitude').render(), `${' '.repeat(12)}\n`,
            c.get('longitude').render(), `${' '.repeat(12)}\n`,
            c.get('offset').render(), ' '.repeat(17),
        );
    }
}

/**
 * A page over the whole screen with the radial and the distance editor of USR 2, over values of its own: the radial in
 * degrees and the distance in NM, null for none.
 *
 * ```
 * row 0  |313.3<deg>                 |   radial 0-5
 * row 1  | 10.0nm                |   distance 0-6, the unit of SET 8 in 5 and 6
 * ```
 *
 * The cursor is off when the page appears; CRSR puts it on the radial.
 */
export class MeasureEditorsTestPage extends FullScreenPage {
    readonly children: UIElementChildren<{ radial: RadialEditor, distance: DistanceEditor }>;
    readonly cursorController: CursorController;
    public radial: number | null = null;
    public distance: number | null = null;
    /** Every value the editors passed on, in order */
    public readonly radials: number[] = [];
    public readonly distances: number[] = [];

    constructor(props: PageProps) {
        super(props);
        this.children = new UIElementChildren({
            radial: new RadialEditor(() => this.radial, value => {
                this.radials.push(value);
                this.radial = value;
            }),
            distance: new DistanceEditor(props, () => this.distance, value => {
                this.distances.push(value);
                this.distance = value;
            }),
        });
        this.cursorController = new CursorController(this.children);
    }

    render(): VNode {
        const c = this.children;
        return pre(
            c.get('radial').render(), `${' '.repeat(COLUMNS - 6)}\n`,
            c.get('distance').render(), `${' '.repeat(COLUMNS - 7)}\n`,
            `${' '.repeat(COLUMNS)}\n`,
            ' '.repeat(COLUMNS),
        );
    }
}

/** Boots a powered unit, shows the radial and distance test page and turns the cursor on, which puts it on the radial */
export async function measureEditorsUnit(options: BootOptions = {}): Promise<{ unit: HeadlessUnit, props: PageProps, page: MeasureEditorsTestPage }> {
    const {unit, props} = await poweredUnit(options);
    const page = new MeasureEditorsTestPage(props);
    await showOverlayTestPage(unit, page);
    unit.panel.crsr();
    await unit.ticks();
    return {unit, props, page};
}

/**
 * Types the digits into the editor that has the cursor, part by part: the first click of a part not entered gives 0,
 * so a digit takes one click more than its value; the outer knob moves to the next part
 */
export async function enterDigits(unit: HeadlessUnit, digits: string): Promise<void> {
    for (let i = 0; i < digits.length; i++) {
        if (i > 0) {
            unit.panel.outer(1);
        }
        unit.panel.inner(Number(digits.charAt(i)) + 1);
    }
    await unit.ticks();
}

/** The screen of one flash cycle: the text, the masks of the lit ticks and the mask of the dark tick */
export interface FlashLooks {
    text: string[];
    lit: string[];
    dark: string[];
}

/**
 * Runs four display ticks, one cycle of the flash, and returns the screen. The text must be the same at every tick and
 * the three lit ticks must look the same; the dark tick is the one whose mask has a dark cell or a lone underline, or a
 * lit tick when nothing flashes
 */
export async function flashLooks(unit: HeadlessUnit): Promise<FlashLooks> {
    const reads: { text: string[], mask: string[] }[] = [];
    for (let i = 0; i < 4; i++) {
        await unit.ticks();
        reads.push({text: unit.screen.text(), mask: unit.screen.mask()});
    }
    const isDark = (mask: string[]) => mask.some(row => /[Bu]/.test(row));
    const dark = reads.filter(read => isDark(read.mask));
    const lit = reads.filter(read => !isDark(read.mask));
    if (dark.length > 1 || lit.some(read => read.mask.join('|') !== lit[0].mask.join('|'))
        || reads.some(read => read.text.join('|') !== reads[0].text.join('|'))) {
        throw new Error(`flashLooks: not one flash cycle: ${JSON.stringify(reads)}`);
    }
    return {text: reads[0].text, lit: lit[0].mask, dark: (dark[0] ?? lit[0]).mask};
}

/** Boots a powered unit, shows the editors' test page and turns the cursor on, which puts it on the date */
export async function editorsUnit(options: BootOptions = {}): Promise<{ unit: HeadlessUnit, props: PageProps, page: EditorsTestPage }> {
    //Without a fix, which would replace the time an entry sets by the satellites' at the next calculation tick
    const {unit, props} = await poweredUnitWithoutFix(options);
    const page = new EditorsTestPage(props);
    await showOverlayTestPage(unit, page);
    unit.panel.crsr();
    await unit.ticks();
    return {unit, props, page};
}
