import {Facility, FSComponent, VNode} from "@microsoft/msfs-sdk";
import {NO_CHILDREN, PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController, EnterResult, NO_CURSOR_CONTROLLER} from "./CursorController";
import {Button} from "../controls/Button";
import {CursorLook} from "../controls/FieldLook";
import {showScratchpad} from "../controls/StatusColumn";
import {NearestType} from "../data/navdata/NearestLists";
import {PAGE_COLUMNS} from "../Screen";
import type {WaypointPage} from "./WaypointPage";
import type {MainPage} from "./MainPage";

/** The choices of the menu that are not built yet; session 7b builds them (the roadmap) */
type LaterChoice = 'SUA' | 'FSS' | 'CTR';
type NearestChoice = NearestType | LaterChoice;

/** The choices in reading order, which the outer knob walks; three to a row */
const CHOICES: readonly NearestChoice[] = ['APT', 'VOR', 'NDB', 'INT', 'USR', 'SUA', 'FSS', 'CTR'];
const CHOICES_PER_ROW = 3;

const WAYPOINT_TYPES: readonly NearestChoice[] = ['APT', 'VOR', 'NDB', 'INT', 'USR'];

/**
 * A choice of the menu: ENT leaves the cursor where it is, so that it stays on the choice after `No Nrst` (the trainer,
 * 2026-12-06). It has the data field's look: the text goes dark, the underline stays (the trainer, 2026-12-06)
 */
class MenuChoice extends Button {
    constructor(choice: NearestChoice, private readonly chosen: () => void) {
        super(`${choice}?`, () => {
        }, CursorLook.UnderlineStaysLit);
    }

    enter(): Promise<EnterResult> {
        this.chosen();
        return Promise.resolve(EnterResult.Handled_Keep_Focus);
    }
}

/**
 * The NRST menu (KLN 89 3-26, 3-27; spec of session 7a, section 8.1; the KLN 89 trainer, 2026-12-06), a page of the page
 * area pushed on the page stack by NRST (MainPage). The page area's cells 7 to 22:
 *
 * ```
 *    NEAREST         NEAREST in cells 10-16
 * APT? VOR? NDB?     the choices in cells 7-10, 12-15 and 17-20
 * INT? USR? SUA?
 * FSS? CTR?
 * ```
 *
 * - The cursor is on from the start, on `APT?` every time: the status column shows `*CRSR*` and the Ent prompt flashes.
 *   No page bar.
 * - The outer knob walks the choices in reading order and stops at `CTR?` and, counter-clockwise, at `APT?`: the trainer
 *   goes on from there to the mode field, which comes with session 13.
 * - The inner knob, pushed or pulled, and CRSR do nothing; the page takes them, so that MainPage never pops it for them.
 * - CLR pops the menu: the page before shows with its cursor off. NRST again does the same (MainPage).
 * - ENT on a waypoint type: with the type's nearest list empty (also before its first search has answered) `No Nrst`
 *   shows in the scratchpad (3-11; 5 s, the trainer measured about 5.5 s) and the menu stays with the cursor on the
 *   choice. Otherwise the menu goes and page 1 of the type shows the list's rank 1 as a nearest waypoint, the cursor
 *   off, whatever page of the type was shown last.
 * - ENT on `SUA?`, `FSS?` or `CTR?`: the placeholder of session 7b in the menu's place; its CLR returns to the page
 *   before the menu (the builder's call, spec section 8.1; the trainer did not show these choices).
 * - In keyboard mode no key does anything on a choice, as on any Button; Enter is ENT and Home, End and Backspace the
 *   outer knob, as everywhere (the trainer has no keyboard; the builder's call).
 */
export class NearestMenuPage extends FourLinePage {
    readonly pageType = null;
    readonly pageNumber = null;
    readonly children: UIElementChildren<any>;
    readonly cursorController: CursorController;
    private readonly choices: MenuChoice[];

    /**
     * @param props the services
     * @param mainPage the page that shows this one
     */
    constructor(props: PageProps, private readonly mainPage: MainPage) {
        super(props);
        this.choices = CHOICES.map(choice => new MenuChoice(choice, () => this.choose(choice)));
        this.children = UIElementChildren.forList(this.choices);
        this.cursorController = new CursorController(this.children);
        this.cursorController.setCursorActive(true);
    }

    render(): VNode {
        const rows: (VNode | string)[] = ['   NEAREST      \n'];
        for (let row = 0; row * CHOICES_PER_ROW < this.choices.length; row++) {
            const inRow = this.choices.slice(row * CHOICES_PER_ROW, (row + 1) * CHOICES_PER_ROW);
            inRow.forEach((choice, index) => {
                if (index > 0) {
                    rows.push(' ');
                }
                rows.push(choice.render());
            });
            const used = inRow.length * 5 - 1;
            rows.push(' '.repeat(PAGE_COLUMNS - used) + (row < 2 ? '\n' : ''));
        }
        return (<pre>{rows}</pre>);
    }

    /** CRSR does nothing; the cursor stays on (the trainer, 2026-12-06) */
    public cursorPressed(): boolean {
        return true;
    }

    /** CLR returns to the page before, with its cursor off (the trainer, 2026-12-06) */
    public clear(): boolean {
        this.mainPage.popPage(this);
        return true;
    }

    public hasPageBar(): boolean {
        return false;
    }

    private choose(choice: NearestChoice): void {
        if (WAYPOINT_TYPES.indexOf(choice) === -1) {
            this.mainPage.popPage(this);
            this.mainPage.pushPage(new NearestPlaceholderPage(this.props, this.mainPage));
            return;
        }
        const type = choice as NearestType;
        const list = this.props.nearestLists.list(type);
        if (list.length === 0) {
            showScratchpad(this.props.bus, ['No', 'Nrst']);
            return;
        }
        const nearest = list[0].facility;
        //This page is destroyed here; its cursor only refocuses the choice afterwards, which does no harm
        this.mainPage.popPage(this);
        this.mainPage.showFirstPage(type, page => (page as WaypointPage<Facility>).showNearest(nearest));
    }
}

/** The rows of the placeholder of session 7b */
const PLACEHOLDER_ROWS = ['', '', 'Not built yet', 'Session 7b'].map(row => row.padEnd(PAGE_COLUMNS, ' ')).join('\n');

/**
 * What ENT on `SUA?`, `FSS?` or `CTR?` of the NRST menu shows until session 7b builds those pages: a page pushed in the
 * menu's place, without a field and without a page bar. CLR pops it; a knob pops it and acts on the page beneath, as on
 * every pushed page that does not take the knob (MainPage)
 */
export class NearestPlaceholderPage extends FourLinePage {
    readonly pageType = null;
    readonly pageNumber = null;
    readonly children = NO_CHILDREN;
    readonly cursorController = NO_CURSOR_CONTROLLER;

    constructor(props: PageProps, private readonly mainPage: MainPage) {
        super(props);
    }

    render(): VNode {
        return (<pre>{PLACEHOLDER_ROWS}</pre>);
    }

    public clear(): boolean {
        this.mainPage.popPage(this);
        return true;
    }

    public hasPageBar(): boolean {
        return false;
    }
}
