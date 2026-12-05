import {FSComponent, VNode} from '@microsoft/msfs-sdk';
import {FourLinePage} from '../../src/pages/FourLinePage';
import {NO_CHILDREN, PageProps, UIElementChildren} from '../../src/pages/Page';
import {CursorController, NO_CURSOR_CONTROLLER} from '../../src/pages/CursorController';
import {CyclicField} from '../../src/controls/selects/CyclicField';
import {TextDisplay} from '../../src/controls/displays/TextDisplay';
import {Button} from '../../src/controls/Button';
import {FullScreenPage} from '../../src/pages/FullScreenPage';
import {KLN89BCore, PropsReadyEvent} from '../../src/KLN89BCore';
import {MainPage} from '../../src/pages/MainPage';
import {COLUMNS, PAGE_COLUMNS} from '../../src/Screen';
import {BootOptions, bootUnit, HeadlessUnit} from './boot';

// Pages for the tests of the page area, outside the page tree. A file of .ts without JSX: the pages build their
// elements with FSComponent.buildComponent, as the JSX of the units compiles to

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
 * Boots a unit with the engine running, which powers it on with the frame at NAV 1 and no start-up, waits one display
 * tick, and returns it with the props the core published
 */
export async function poweredUnit(options: BootOptions = {}): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const booted = await bootWithProps({...options, engineRunning: true});
    await booted.unit.ticks();
    return booted;
}

/**
 * Boots a unit that is off, powers it on by the knob and runs the start-up to its end: the unit shows the Self Test
 * page over the hidden frame
 */
export async function startedUnit(options: BootOptions = {}): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const booted = await bootWithProps({...options, engineRunning: false});
    booted.unit.panel.power();
    await booted.unit.advance(START_UP_MS);
    return booted;
}

/**
 * Turns a powered unit off and on by the knob, runs the start-up and closes the start-up pages with ENT, then waits one
 * display tick: the unit shows the frame at NAV 1, as after a power-on
 */
export async function powerCycleToFrame(unit: HeadlessUnit): Promise<void> {
    unit.panel.power();
    unit.panel.power();
    await unit.advance(START_UP_MS);
    // One ENT per start-up page: Self Test, then Initialization
    unit.panel.ent();
    await unit.ticks();
    unit.panel.ent();
    await unit.ticks();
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

/** A button that records the turns of the inner knob it gets, and takes them */
export class InnerKnobButton extends Button {
    /** +1 for a clockwise click, -1 for a counterclockwise one */
    public readonly turns: number[] = [];

    innerLeft(): boolean {
        this.turns.push(-1);
        return true;
    }

    innerRight(): boolean {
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
    numPages = 2;
    /** +1 for a clockwise click of the pulled knob, -1 for a counterclockwise one */
    public readonly scans: number[] = [];

    constructor(props: PageProps) {
        super(props);
        this.children = new UIElementChildren({field: new InnerKnobButton('Field', () => undefined)});
        this.cursorController = new CursorController(this.children);
    }

    public scanLeft(): boolean {
        this.scans.push(-1);
        return true;
    }

    public scanRight(): boolean {
        this.scans.push(1);
        return true;
    }

    render(): VNode {
        return pre(this.children.get('field').render(), rest(5));
    }
}

/** A page without a field */
export class NoFieldTestPage extends FourLinePage {
    readonly pageType = 'CAL';
    readonly pageNumber = 1;
    readonly children = NO_CHILDREN;
    readonly cursorController = NO_CURSOR_CONTROLLER;

    render(): VNode {
        return pre(`No field${rest(8)}`);
    }
}

/** A page of three screens, as number 4 of APT, so that its page id has the "+" (3-11) */
export class ScreensTestPage extends FourLinePage {
    readonly pageType = 'APT';
    readonly pageNumber = 4;
    readonly children = NO_CHILDREN;
    readonly cursorController = NO_CURSOR_CONTROLLER;
    numPages = 3;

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

    public statusRow(): string | null {
        return 'DTK123';
    }

    render(): VNode {
        return pre(this.children.get('button').render(), rest(6));
    }
}

/** A page of a type that has a bar, which says it shows none */
export class NoBarTestPage extends FourLinePage {
    readonly pageType = 'NAV';
    readonly pageNumber = 3;
    readonly children = NO_CHILDREN;
    readonly cursorController = NO_CURSOR_CONTROLLER;

    public hasPageBar(): boolean {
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
    readonly cursorController = NO_CURSOR_CONTROLLER;
    /** +1 for a clockwise click, -1 for a counterclockwise one */
    public readonly turns: number[] = [];

    public innerLeft(): boolean {
        this.turns.push(-1);
        return true;
    }

    public innerRight(): boolean {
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

    public scanLeft(): boolean {
        this.scans.push(-1);
        return true;
    }

    public scanRight(): boolean {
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
